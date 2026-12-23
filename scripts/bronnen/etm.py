"""Haalt cijfers uit het Energietransitiemodel (ETM, Quintel) op en zet ze in bronnen/etm/.

Draait zonder extra pakketten in GitHub Actions (.github/workflows/etm.yml, handmatig en elke
eerste van de maand). Lokaal:  python scripts/bronnen/etm.py [gebied ...]

Wat er wordt opgehaald staat in drie bestanden:
- scripts/etm_scenarios.json   welke gebieden en welke scenario's (met hun ETM-nummer);
- scripts/etm_vragen.json      welke cijfers, met de Nederlandse naam en de plek in etsource;
- scripts/etm_schuifjes.json   welke schuifjes op de site staan (opgehaald worden ze allemaal).

Per scenario vraagt het script een kopie op, zodat het gedeelde scenario niet verandert. Resultaat:
- scenarios.csv          per scenario: nummer, modelversie, start- en eindjaar
- gebieden.csv           kenmerken van het gebied in de ETM-dataset (inwoners, woningen, auto's, land)
- kerncijfers.csv        per cijfer een rij, per gebied en scenario een kolom
- schuifjes.csv.gz       alle schuifjes, per gebied en scenario een kolom
- energiestromen.csv     energiestromen in petajoule (de gegevens achter het Sankey-diagram)
- uren/<gebied>-<scenario>.csv.gz   elektriciteit per uur in megawatt, 8.760 uren, in groepen

API: https://docs.energytransitionmodel.com/api/intro
"""
import csv
import gzip
import io
import json
import os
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
TEGELIJK = int(os.environ.get("ETM_TEGELIJK", "6"))

# Kenmerken uit /areas, met de naam die ze in gebieden.csv krijgen.
KENMERKEN = {
    "inwoners": "number_of_inhabitants", "woningen": "present_number_of_residences", "gebouwen_weq": "present_number_of_buildings",
    "personenautos": "number_of_cars", "bestelautos": "number_of_vans", "vrachtwagens": "number_of_trucks", "bussen": "number_of_busses",
    "land_km2": "total_land_area", "akker_km2": "areable_land", "co2_1990_mton": "co2_emission_1990",
    "dak_woningen_km2": "residences_roof_surface_available_for_pv", "dak_gebouwen_km2": "buildings_roof_surface_available_for_pv"}
PERIODEN = {"voor_1945": "before_1945", "1945_1964": "1945_1964", "1965_1984": "1965_1984", "1985_2004": "1985_2004", "na_2005": "2005_present"}
SOORTEN = {"appartement": "apartments", "vrijstaand": "detached_houses", "hoekwoning": "semi_detached_houses", "rijtjeshuis": "terraced_houses"}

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


def haal(taak):
    cbs, soort, basis, bron, gebied, omvang = taak
    t0 = time.time()
    r = roep(basis, "/scenarios", {"scenario": {"scenario_id": bron} if bron else {"area_code": gebied, "end_year": 2050}})
    if not r.get("id"):
        raise Fout(f"kopie maken: {str(r)[:200]}")
    sid = r["id"]
    d = {"cbs": cbs, "soort": soort, "bron": bron, "basis": basis, "gebied": r.get("area_code"), "start": r.get("start_year"), "eind": r.get("end_year")}
    d["schuif"] = {k: (v.get("user") if v.get("user") is not None else v.get("default"), v.get("unit"))
                   for k, v in roep(basis, f"/scenarios/{sid}/inputs").items() if not isinstance(v.get("default"), str)}
    d["q"] = beantwoord(basis, sid)
    if omvang != "start":
        d["stroom"] = list(csv.reader(io.StringIO(roep(basis, f"/scenarios/{sid}/sankey", soort="text/csv"))))[1:]
    if omvang != "start":
        d["uren"] = uren(roep(basis, f"/scenarios/{sid}/curves/merit_order.csv", soort="text/csv"))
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


def main():
    alleen = set(sys.argv[1:])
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
    bewaar("kerncijfers.csv", rijen)
    alle = sorted({k for d in volg for k in d["schuif"]})
    eh = {k: v[1] for d in volg for k, v in d["schuif"].items()}
    bewaar("schuifjes.csv.gz", [["schuifje", "eenheid", *koppen]] + [[k, eh[k], *[getal((d["schuif"].get(k) or (None,))[0]) for d in volg]] for k in alle])
    bewaar("energiestromen.csv", [["gebied", "scenario", "groep", "drager", "categorie", "soort", "petajoule"]] + [
        [d["cbs"], d["soort"], r[0], r[1], r[2], r[3], getal(r[4 if d["soort"] == "nu" else 5], 5)]
        for d in volg for r in d.get("stroom", []) if float(r[4 if d["soort"] == "nu" else 5] or 0)])
    saldo = {}
    for d in volg:
        if "uren" in d:
            namen, w = d["uren"]
            if d["alle_uren"]:
                bewaar(f"uren/{d['cbs']}-{d['soort']}.csv.gz", [["uur", *namen]] + [[i, *u] for i, u in enumerate(w)])
            if not d["soort"].endswith("v"):                          # over (+) of tekort (-) per uur, van elk gebied
                uit, invoer = [namen.index(n) if n in namen else None for n in ("uitvoer", "invoer")]
                saldo[f"{d['cbs']}-{d['soort']}"] = [(u[uit] if uit is not None else 0) - (u[invoer] if invoer is not None else 0) for u in w]
    bewaar("uren/saldo.csv.gz", [["uur", *saldo]] + [[i, *r] for i, r in enumerate(zip(*saldo.values()))])
    print(f"Klaar: {len(volg)} scenario's, {sum(f.stat().st_size for f in UIT.rglob('*') if f.is_file()) / 1e6:.1f} MB in bronnen/etm")


if __name__ == "__main__":
    main()
