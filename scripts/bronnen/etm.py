"""Haalt cijfers uit het Energietransitiemodel (ETM, Quintel) op en zet ze in bronnen/etm/.

Draait zonder extra pakketten in GitHub Actions (.github/workflows/etm.yml, handmatig en elke
eerste van de maand). Lokaal:  python scripts/bronnen/etm.py [knoppen | paren | gebied ...]

Wat er wordt opgehaald staat in vier bestanden:
- scripts/etm_scenarios.json   welke gebieden en welke scenario's (met hun ETM-nummer);
- scripts/etm_vragen.json      welke cijfers, met de Nederlandse naam en de plek in etsource;
- scripts/etm_schuifjes.json   welke schuifjes op de site staan (opgehaald worden ze allemaal);
- scripts/etm_knoppen.json     de verschilmakers: hetzelfde scenario met steeds één knop anders.

Per scenario vraagt het script een kopie op, zodat het gedeelde scenario niet verandert. Resultaat:
- scenarios.csv          per scenario: nummer, modelversie, start- en eindjaar
- gebieden.csv           kenmerken van het gebied in de ETM-dataset (inwoners, woningen, auto's, land)
- kerncijfers.csv        per cijfer een rij, per gebied en scenario een kolom
- schuifjes.csv.gz       alle schuifjes, per gebied en scenario een kolom
- energiestromen.csv     energiestromen in petajoule (de gegevens achter het Sankey-diagram)
- uren/<gebied>-<scenario>.csv.gz   elektriciteit per uur in megawatt, 8.760 uren, in groepen
- knoppen.csv, knoppen_schuifjes.csv en uren/knoppen.csv.gz   cijfers, schuifjes en uursaldo per verschilmaker
- knoppen_ruis.csv    dezelfde cijfers met een paar woningen meer of minder: hoe gevoelig is het model?
- knoppen_paren.csv   alleen met `paren`: wat twee verschilmakers samen meer of minder doen dan los bij elkaar opgeteld
- knoppen_proef.csv   alleen met `paren`: tien combinaties van drie tot vijf verschilmakers, om te zien hoe goed de schatting op de site is

API: https://docs.energytransitionmodel.com/api/intro
"""
import csv
import gzip
import io
import json
import os
import random
import re
import sys
import threading
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
UIT = ROOT / "bronnen" / "etm"
CONFIG = json.loads((ROOT / "scripts/etm_scenarios.json").read_text(encoding="utf-8"))
VRAGEN = json.loads((ROOT / "scripts/etm_vragen.json").read_text(encoding="utf-8"))["groepen"]
GQ = [q for g in VRAGEN for _, q in g["vragen"].values()]
SCHUIFJES = json.loads((ROOT / "scripts/etm_schuifjes.json").read_text(encoding="utf-8"))
KNOPPEN = json.loads((ROOT / "scripts/etm_knoppen.json").read_text(encoding="utf-8"))
TEGELIJK = int(os.environ.get("ETM_TEGELIJK", "6"))

# Kenmerken uit /areas, met de naam die ze in gebieden.csv krijgen.
KENMERKEN = {
    "inwoners": "number_of_inhabitants", "woningen": "present_number_of_residences", "gebouwen_weq": "present_number_of_buildings",
    "personenautos": "number_of_cars", "bestelautos": "number_of_vans", "vrachtwagens": "number_of_trucks", "bussen": "number_of_busses",
    "land_km2": "total_land_area", "akker_km2": "areable_land", "co2_1990_mton": "co2_emission_1990",
    "dak_woningen_km2": "residences_roof_surface_available_for_pv", "dak_gebouwen_km2": "buildings_roof_surface_available_for_pv"}
PERIODEN = {"voor_1945": "before_1945", "1945_1964": "1945_1964", "1965_1984": "1965_1984", "1985_2004": "1985_2004", "na_2005": "2005_present"}
SOORTEN = {"appartement": "apartments", "vrijstaand": "detached_houses", "hoekwoning": "semi_detached_houses", "rijtjeshuis": "terraced_houses"}

# Belasting per uur en per netvlak, voor de hoogste afname en teruglevering.
NETKROMMEN = {"lv": ["network_lv_load_curve"], "mv": ["network_mv_load_curve"], "hv": ["network_hv_demand_curve", "network_hv_supply_curve"]}

# Kolommen van de uurgegevens samengevoegd tot groepen. De eerste regel die past telt.
UURGROEPEN = [
    ("zon_dak", r"^(households|buildings)_solar_pv.*\.output"),
    ("zon_land", r"^energy_(power_solar|battery_solar).*\.output"),
    ("wind_zee", r"^energy_power_(hybrid_)?wind_turbine_offshore.*\.output"),
    ("wind_land", r"^energy_(power_wind_turbine_(inland|coastal)|battery_wind).*\.output"),
    ("invoer", r"^energy_interconnector_\d+_imported.*\.output"),
    ("uitvoer", r"^energy_interconnector_\d+_exported.*\.input"),
    ("batterij_uit", r"(flexibility_(p2p|mv_batteries|flow_batteries|hv_opac|pumped_storage)|dsr_load_shifting).*\.output"),
    ("batterij_in", r"(flexibility_(p2p|mv_batteries|flow_batteries|hv_opac|pumped_storage)|dsr_load_shifting).*\.input"),
    ("afgeregeld", r"curtailment.*\.input"),
    ("overig_aanbod", r"\.output"),
    ("tekort", r"^deficit"),
    ("wonen_warmte", r"^households_(space_heater|water_heater|heater|cooling|collective).*\.input"),
    ("wonen_overig", r"^households_.*\.input"),
    ("gebouwen_warmte", r"^buildings_(space_heater|water_heater|cooling).*\.input"),
    ("gebouwen_overig", r"^buildings_.*\.input"),
    ("vervoer", r"^(transport|bunkers)_.*\.input"),
    ("ict", r"^industry_final_demand_for_other_ict.*\.input"),
    ("omzetting", r"(flexibility_p2h|flexibility_p2g|^energy_heat|^energy_hydrogen|electrolysis|_transformation_|sequestration).*\.input"),
    ("industrie", r"^industry_.*\.input"),
    ("landbouw", r"^agriculture_.*\.input"),
    ("verlies", r"^energy_.*\.input"),
]


# ------------------------------------------------------------ praten met het ETM
class Fout(RuntimeError):
    pass


def roep(basis, pad, body=None, methode=None, soort="application/json", pogingen=4):
    """Eén aanroep. Geeft tekst (csv) of het uitgepakte JSON-antwoord; 4xx-antwoorden met uitleg komen gewoon terug."""
    data = json.dumps(body).encode() if body is not None else None
    fout = ""
    for i in range(pogingen):
        verzoek = urllib.request.Request(basis + "/api/v3" + pad, data=data, method=methode or ("POST" if data else "GET"), headers={
            "Accept": soort, "Content-Type": "application/json", "User-Agent": "etm-cijfers/1.0 (python)"})
        try:
            with urllib.request.urlopen(verzoek, timeout=240) as r:
                b = r.read()
                return json.loads(b) if soort == "application/json" else b.decode("utf-8")
        except urllib.error.HTTPError as e:
            tekst = e.read().decode("utf-8", "replace")
            if e.code < 500 and soort == "application/json":
                try:
                    return json.loads(tekst)
                except ValueError:
                    pass
            fout = f"HTTP {e.code} {tekst[:200]}"
            if e.code in (400, 401, 403, 404, 422):
                break
        except (OSError, ValueError) as e:
            fout = str(e)
        time.sleep(5 * (i + 1))
    raise Fout(f"{pad}: {fout}")


_onbekend, _slot = {}, threading.Lock()


def beantwoord(basis, sid):
    """Stelt alle vragen; een vraag die het model niet kent laat de hele aanroep mislukken en valt dan af."""
    uit = {}
    while True:
        with _slot:
            weg = set(_onbekend.setdefault(basis, set()))
        over = [q for q in GQ if q not in weg]
        r = roep(basis, f"/scenarios/{sid}", {"gqueries": over}, "PUT")
        fouten = r.get("errors") or []
        if fouten:
            woorden = set(re.findall(r"[a-z0-9_]+", " ".join(map(str, fouten if isinstance(fouten, list) else [fouten]))))
            slecht = {q for q in over if q in woorden}
            if not slecht:
                raise Fout(f"vragen aan scenario {sid}: {str(fouten)[:300]}")
            with _slot:
                _onbekend[basis] |= slecht
            continue
        for q, v in (r.get("gqueries") or {}).items():
            if v.get("errors"):
                with _slot:
                    _onbekend[basis].add(q)
            else:
                uit[q] = (v.get("present"), v.get("future"), v.get("unit"))
        return uit


def uren(tekst):
    """De uurkolommen van het ETM samengevoegd tot UURGROEPEN, in hele megawatts."""
    rijen = csv.reader(io.StringIO(tekst))
    kop = [k.strip() for k in next(rijen)]
    hoort, los = {}, {}
    for i, k in enumerate(kop):
        g = next((n for n, p in UURGROEPEN if re.search(p, k)), None)
        if g:
            hoort.setdefault(g, []).append(i)
        elif k.lower() not in ("time", "hour", "datetime", ""):
            los[i] = k
    namen = [n for n, _ in UURGROEPEN if n in hoort]
    uit = []
    for r in rijen:
        uit.append([round(sum(float(r[i] or 0) for i in hoort[n])) for n in namen])
        for i in [i for i in los if float(r[i] or 0)]:
            print("    uurkolom zonder groep:", los.pop(i))
    # groepen die het hele jaar nul zijn vallen weg
    houd = [j for j, n in enumerate(namen) if any(u[j] for u in uit)]
    return [namen[j] for j in houd], [[u[j] for j in houd] for u in uit]


def saldo(namen, w):
    """Per uur over (+) of tekort (-): wat er naar buiten gaat min wat er van buiten komt."""
    uit, invoer = [namen.index(n) if n in namen else None for n in ("uitvoer", "invoer")]
    return [(u[uit] if uit is not None else 0) - (u[invoer] if invoer is not None else 0) for u in w]


def netpieken(basis, sid, nu):
    """Hoogste afname en hoogste teruglevering per netvlak in MW; de hoogste van die twee is de piek waar het ETM zelf mee rekent.

    Op laag- en middenspanning is het per uur vraag min aanbod. Op hoogspanning telt het ETM alle vraag en alle aanbod apart, zonder
    de verbinding naar buiten en zonder wat er wordt afgeregeld."""
    r = roep(basis, f"/scenarios/{sid}", {"gqueries": [q for l in NETKROMMEN.values() for q in l]}, "PUT")
    uit = {}
    for vlak, vragen in NETKROMMEN.items():
        k = [((r.get("gqueries") or {}).get(q) or {}).get("present" if nu else "future") for q in vragen]
        if not all(isinstance(x, list) and x for x in k):
            print(f"    geen uurverloop voor {vlak} in scenario {sid}: {str(r.get('errors') or k)[:120]}")
            continue
        uit[f"{vlak}_afname"], uit[f"{vlak}_terug"] = max(0, max(k[0])), max(0, max(k[1]) if len(k) > 1 else -min(k[0]))
    return uit


def vul_aan(waarden, nu):
    """Schuifjes die samen 100% zijn: wat er overblijft wordt verdeeld zoals in het scenario zelf (net als in js/vooruit/aannames.js)."""
    uit = dict(waarden)
    for leden in SCHUIFJES["groepen"].values():
        eigen, rest = [i for i in leden if i in waarden], [i for i in leden if i not in waarden and i in nu]
        if not eigen:
            continue
        over, som = 100 - sum(waarden[i] for i in eigen), sum(nu[i] for i in rest)
        for i in rest:
            uit[i] = nu[i] / som * over if som else 0
        samen = [*eigen, *rest]
        grootste = max(samen, key=uit.get)                   # het ETM wil precies 100, ook na afronden
        for _ in range(3):
            uit[grootste] += 100 - sum(uit[i] for i in samen)
    return uit


def schaal_warmte(waarden, nu, q):
    """Verandert het aandeel warmtenetten, dan groeien of krimpen de warmtebronnen mee (net als in js/vooruit/aannames.js). q: cijfers van het scenario zelf."""
    uit = dict(waarden)
    for net in SCHUIFJES["warmtenetten"].values():
        if not any(i in waarden for i in net["aandeel"]):
            continue
        pj = {v: q.get(v, (None, None))[1] or 0 for v in [*net["aandeel"].values(), *net["vast"]]}
        eerst = sum(pj.values())
        straks = sum(pj[v] for v in net["vast"]) + sum(pj[v] * waarden.get(i, nu[i]) / nu[i] for i, v in net["aandeel"].items() if nu[i])
        if eerst:
            uit.update({b: nu[b] * straks / eerst for b in net["bronnen"] if nu.get(b)})
    return uit


def haal(taak, waarden=None, eerst=None):
    """Een scenario ophalen. Met waarden: eerst die schuifjes verzetten; eerst is dan hetzelfde scenario zonder die waarden."""
    cbs, soort, basis, bron, gebied, omvang = taak
    t0 = time.time()
    r = roep(basis, "/scenarios", {"scenario": {"scenario_id": bron} if bron else {"area_code": gebied, "end_year": 2050}})
    if not r.get("id"):
        raise Fout(f"kopie maken: {str(r)[:200]}")
    sid = r["id"]
    d = {"cbs": cbs, "soort": soort, "bron": bron, "basis": basis, "gebied": r.get("area_code"), "start": r.get("start_year"), "eind": r.get("end_year")}
    d["schuif"] = {k: (v.get("user") if v.get("user") is not None else v.get("default"), v.get("unit"))
                   for k, v in roep(basis, f"/scenarios/{sid}/inputs").items() if not isinstance(v.get("default"), str)}
    d["etm"], d["gezet"] = sid, {}
    if waarden:
        nu = {k: v[0] for k, v in d["schuif"].items()}
        d["gezet"] = schaal_warmte(vul_aan(waarden, nu), nu, eerst["q"])
        r = roep(basis, f"/scenarios/{sid}", {"scenario": {"user_values": d["gezet"]}}, "PUT")
        if r.get("errors"):
            raise Fout(f"schuifjes zetten: {str(r['errors'])[:300]}")
    d["q"] = beantwoord(basis, sid)
    if omvang not in ("start", "knop"):
        d["stroom"] = list(csv.reader(io.StringIO(roep(basis, f"/scenarios/{sid}/sankey", soort="text/csv"))))[1:]
    if omvang != "start":
        d["uren"] = uren(roep(basis, f"/scenarios/{sid}/curves/merit_order.csv", soort="text/csv"))
        d["net"] = netpieken(basis, sid, soort == "nu")
        d["alle_uren"] = omvang == "vol"
    print(f"  {cbs} {soort}: {len(d['q'])} cijfers, {len(d['schuif'])} schuifjes, {len(d.get('stroom', []))} stromen, {time.time() - t0:.0f} s", flush=True)
    return d


# ------------------------------------------------------------ opslaan
def getal(x, n=6):
    if x is None or isinstance(x, (bool, str)):
        return "" if x is None else x
    return f"{float(x):.{n}g}" if float(x) == float(x) and abs(float(x)) != float("inf") else ""


def bewaar(pad, rijen, sep=","):
    """Schrijft alleen als de inhoud verandert; gz zonder tijdstempel, zodat gelijk ook echt gelijk is."""
    s = io.StringIO()
    csv.writer(s, lineterminator="\n", delimiter=sep).writerows(rijen)
    b = s.getvalue().encode("utf-8")
    p = UIT / pad
    p.parent.mkdir(parents=True, exist_ok=True)
    if pad.endswith(".gz"):
        if p.exists() and gzip.decompress(p.read_bytes()) == b:
            return
        with open(p, "wb") as f, gzip.GzipFile(fileobj=f, mode="wb", mtime=0, compresslevel=9, filename="") as z:
            z.write(b)
    elif not p.exists() or p.read_bytes() != b:
        p.write_bytes(b)


def lokale_waarden():
    """Alle lokale cijfers voor 2050 die op de site staan (scripts/site/etm_lokaal.py)."""
    schuifjes = json.loads((ROOT / "data/etm/schuifjes.json").read_text(encoding="utf-8"))
    return {s["id"]: s["lokaal"]["w"][KNOPPEN["scenario"]] for s in schuifjes
            if s["soort"] != "landelijk" and KNOPPEN["scenario"] in s.get("lokaal", {}).get("w", {})}


def combineerbaar(a, b):
    """Twee knoppen gaan samen als ze niet aan hetzelfde schuifje zitten."""
    schuif = lambda k: set(lokale_waarden() if k["waarden"] == "lokaal" else k["waarden"])
    return not schuif(a) & schuif(b)


def paren(reken, klaar):
    """Rekent elk paar verschilmakers door dat samen kan, en tien grotere combinaties als proef. De site schat een combinatie als
    de som van de losse verschillen plus wat elk paar daar samen nog aan verandert; hier komt dat laatste vandaan."""
    lijst, nul = KNOPPEN["knoppen"], klaar[0]
    los = {k["id"]: d for k, d in zip(lijst, klaar[1:])}
    waarden = lambda ks: {i: w for k in ks for i, w in (lokale_waarden() if k["waarden"] == "lokaal" else k["waarden"]).items()}
    twee = [(a, b) for n, a in enumerate(lijst) for b in lijst[n + 1:] if combineerbaar(a, b)]
    loting, meer = random.Random(2050), []
    while len(meer) < 10:
        groep = loting.sample([k for k in lijst if k["waarden"] != "lokaal"], 3 + len(meer) % 3)
        if all(combineerbaar(a, b) for n, a in enumerate(groep) for b in groep[n + 1:]):
            meer.append(sorted(groep, key=lijst.index))
    print(len(twee), "paren en", len(meer), "proefcombinaties")
    with ThreadPoolExecutor(TEGELIJK) as ex:
        uit = list(ex.map(lambda ks: reken({"id": "+".join(k["id"] for k in ks), "waarden": waarden(ks)}, nul), [*twee, *meer]))
    cijfers = [(v["id"], k, lambda d, q=q: d["q"].get(q, (None, None))[1]) for v in VRAGEN for k, (_, q) in v["vragen"].items() if q in nul["q"]]
    cijfers += [("net", k, lambda d, k=k: d["net"][k]) for k in sorted(nul["net"])]
    rijen = [["groep", "cijfer", *["+".join(k["id"] for k in ks) for ks in twee]]]
    for groep, cijfer, w in cijfers:
        rijen.append([groep, cijfer, *[getal((w(d) or 0) - (w(los[a["id"]]) or 0) - (w(los[b["id"]]) or 0) + (w(nul) or 0), 4) for (a, b), d in zip(twee, uit)]])
    bewaar("knoppen_paren.csv", rijen)
    bewaar("knoppen_proef.csv", [["groep", "cijfer", "basis", *["+".join(k["id"] for k in ks) for ks in meer]]] + [
        [groep, cijfer, getal(w(nul)), *[getal(w(d)) for d in uit[len(twee):]]] for groep, cijfer, w in cijfers])


def knoppen(met_paren=False):
    """Verschilmakers: het scenario voor Drenthe met steeds één knop anders. Elke knop wordt een eigen, openbare kopie in het ETM.
    Daarnaast een paar keer bijna hetzelfde scenario, met een enkele woning meer of minder. Wat dan toch verschuift, is ruis van het model."""
    g, soort = KNOPPEN["gebied"], KNOPPEN["scenario"]
    basis, bron = CONFIG["modellen"]["maandelijks"]["adres"], CONFIG["gebieden"][g]["scenarios"][soort]
    lijst = [{"id": "basis", "waarden": {}}, *KNOPPEN["knoppen"]]
    print(len(lijst), "keer hetzelfde scenario, met steeds een knop anders")

    def reken(k, eerst=None):
        try:
            return haal((g, k["id"], basis, bron, None, "knop"), lokale_waarden() if k["waarden"] == "lokaal" else k["waarden"], eerst)
        except Fout as e:
            raise Fout(f"knop {k['id']}: {e}") from e

    klaar = [reken(lijst[0])]                                      # eerst het scenario zelf, dan is bekend welke vragen het model niet kent
    knop, stappen = KNOPPEN["ruis"]["schuifje"], KNOPPEN["ruis"]["stappen"]
    ruis = [{"id": f"{n:+d}", "waarden": {knop: klaar[0]["schuif"][knop][0] + n}} for n in stappen]
    with ThreadPoolExecutor(TEGELIJK) as ex:
        alles = list(ex.map(lambda k: reken(k, klaar[0]), [*lijst[1:], *ruis]))
    klaar, ruizig = [klaar[0], *alles[:len(lijst) - 1]], [klaar[0], *alles[len(lijst) - 1:]]
    if met_paren:
        paren(reken, klaar)
    dag, namen, nul = datetime.now(timezone.utc).strftime("%Y-%m-%d"), [k["id"] for k in lijst], klaar[0]
    for naam, kop, volg in (("knoppen.csv", namen, klaar), ("knoppen_ruis.csv", ["basis", *[k["id"] for k in ruis]], ruizig)):
        bewaar(naam, [["groep", "cijfer", "gquery", "eenheid", *kop]] + [
            [v["id"], k, q, nul["q"][q][2], *[getal(d["q"].get(q, (None, None))[1]) for d in volg]]
            for v in VRAGEN for k, (_, q) in v["vragen"].items() if q in nul["q"]] + netrijen(volg))
    bewaar("knoppen_schuifjes.csv", [["knop", "etm_scenario", "schuifje", "eenheid", "was", "wordt", "opgehaald"]] + [
        [n, d["etm"], i, d["schuif"].get(i, (None, None))[1], getal(d["schuif"].get(i, (None,))[0]), getal(w), dag]
        for n, d in zip(namen, klaar) for i, w in (d["gezet"] or {"": None}).items()])
    bewaar("uren/knoppen.csv.gz", [["uur", *namen]] + [[i, *r] for i, r in enumerate(zip(*(saldo(*d["uren"]) for d in klaar)))])


def netrijen(volg):
    """Rijen voor de hoogste afname en teruglevering, in dezelfde vorm als de andere cijfers."""
    return [["net", k, NETKROMMEN[k[:2]][-1 if k.endswith("terug") else 0], "MW", *[getal(d.get("net", {}).get(k), 4) for d in volg]] for k in sorted({k for d in volg for k in d.get("net", {})})]


def main():
    alleen = set(sys.argv[1:])
    if alleen in ({"knoppen"}, {"paren"}):
        knoppen(met_paren=alleen == {"paren"})
        return
    modellen = CONFIG["modellen"]
    maand = modellen["maandelijks"]["adres"]
    gebieden = {a["area"]: a for a in roep(maand, "/areas")}
    per = {}
    for a in gebieden.values():
        per.setdefault(str(a["area"]).split("_")[0].upper().replace("NL2023", "NL"), []).append(a)
    taken, plek = [], {}
    for cbs, g in CONFIG["gebieden"].items():
        if alleen and cbs not in alleen:
            continue
        kand = sorted(per.get(cbs.upper(), []), key=lambda a: a.get("analysis_year") or 0, reverse=True)
        if not kand:
            print("geen ETM-gebied voor", cbs)
            continue
        plek[cbs] = kand[0]
        taken.append((cbs, "nu", maand, None, kand[0]["area"], g["omvang"]))
        for soort, s in (g.get("scenarios") or {}).items():
            if not s:
                continue
            sid, model = (s["id"], s["model"]) if isinstance(s, dict) else (s, CONFIG["soorten"][soort].get("model", "maandelijks"))
            taken.append((cbs, soort, modellen[model]["adres"], sid, None, "vol" if g["omvang"] == "start" else g["omvang"]))
    print(len(taken), "scenario's op te halen")

    def probeer(t):
        try:
            return haal(t)
        except Exception as e:                      # één mislukt scenario mag de rest niet tegenhouden
            print(f"  MISLUKT {t[0]} {t[1]}: {e}", flush=True)
            return None

    # eerst één scenario per model, dan is bekend welke vragen dat model niet kent
    voorop = {}
    for t in taken:
        voorop.setdefault(t[2], t)
    klaar = {(t[0], t[1]): probeer(t) for t in voorop.values()}
    rest = [t for t in taken if t not in voorop.values()]
    with ThreadPoolExecutor(TEGELIJK) as ex:
        for t, d in zip(rest, ex.map(probeer, rest)):
            klaar[(t[0], t[1])] = d
    volg = [d for t in taken if (d := klaar.get((t[0], t[1])))]
    if len(volg) < len(taken) * .9 and not alleen:
        sys.exit(f"Te veel scenario's mislukt: {len(volg)} van {len(taken)} gelukt. Er is niets opgeslagen.")
    if alleen:
        print("Alleen een deel opgehaald; er wordt niets opgeslagen.")
        return
    for b, w in _onbekend.items():
        print(f"{b}: {len(w)} vragen onbekend:", ", ".join(sorted(w)))

    naam = {v["adres"]: k for k, v in modellen.items()}
    koppen = [f"{d['cbs']}-{d['soort']}" for d in volg]
    dag = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    bewaar("scenarios.csv", [["gebied", "naam", "scenario", "etm_scenario", "model", "etm_gebied", "startjaar", "eindjaar", "opgehaald"]] + [
        [d["cbs"], CONFIG["gebieden"][d["cbs"]]["naam"], d["soort"], d["bron"] or "", naam[d["basis"]], d["gebied"], d["start"], d["eind"], dag] for d in volg])
    bewaar("gebieden.csv", [["gebied", "naam", "etm_gebied", "basisjaar", *KENMERKEN, *[f"woningen_{p}" for p in PERIODEN], *[f"woningen_{s}" for s in SOORTEN]]] + [
        [c, CONFIG["gebieden"][c]["naam"], a["area"], a.get("analysis_year"), *[getal(a.get(k), 8) for k in KENMERKEN.values()],
         *[getal(sum(a.get(f"present_number_of_{s}_{p}") or 0 for s in SOORTEN.values()), 8) for p in PERIODEN.values()],
         *[getal(sum(a.get(f"present_number_of_{s}_{p}") or 0 for p in PERIODEN.values()), 8) for s in SOORTEN.values()]] for c, a in plek.items()])
    eenheid = {}
    for d in volg:
        for q, v in d["q"].items():
            eenheid.setdefault(q, v[2])
    rijen = [["groep", "cijfer", "gquery", "eenheid", *koppen]]
    for g in VRAGEN:
        for k, (_, q) in g["vragen"].items():
            if q in eenheid:
                rijen.append([g["id"], k, q, eenheid[q], *[getal((d["q"].get(q) or (None, None))[0 if d["soort"] == "nu" else 1]) for d in volg]])
    bewaar("kerncijfers.csv", rijen + netrijen(volg))
    alle = sorted({k for d in volg for k in d["schuif"]})
    eh = {k: v[1] for d in volg for k, v in d["schuif"].items()}
    bewaar("schuifjes.csv.gz", [["schuifje", "eenheid", *koppen]] + [[k, eh[k], *[getal((d["schuif"].get(k) or (None,))[0]) for d in volg]] for k in alle])
    bewaar("energiestromen.csv", [["gebied", "scenario", "groep", "drager", "categorie", "soort", "petajoule"]] + [
        [d["cbs"], d["soort"], r[0], r[1], r[2], r[3], getal(r[4 if d["soort"] == "nu" else 5], 5)]
        for d in volg for r in d.get("stroom", []) if float(r[4 if d["soort"] == "nu" else 5] or 0)])
    saldi = {}
    for d in volg:
        if "uren" in d:
            namen, w = d["uren"]
            if d["alle_uren"]:
                bewaar(f"uren/{d['cbs']}-{d['soort']}.csv.gz", [["uur", *namen]] + [[i, *u] for i, u in enumerate(w)])
            if not d["soort"].endswith("v"):                          # over (+) of tekort (-) per uur, van elk gebied
                saldi[f"{d['cbs']}-{d['soort']}"] = saldo(namen, w)
    bewaar("uren/saldo.csv.gz", [["uur", *saldi]] + [[i, *r] for i, r in enumerate(zip(*saldi.values()))])
    try:
        knoppen()
    except Fout as e:                                              # de vorige verschilmakers blijven dan staan
        print("  VERSCHILMAKERS MISLUKT:", e)
    print(f"Klaar: {len(volg)} scenario's, {sum(f.stat().st_size for f in UIT.rglob('*') if f.is_file()) / 1e6:.1f} MB in bronnen/etm")


if __name__ == "__main__":
    main()
