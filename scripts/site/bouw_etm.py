"""Maakt van de ruwe ETM-cijfers (bronnen/etm/, zie scripts/bronnen/etm.py) de bestanden voor het onderdeel Vooruitkijken.

data/etm/kern.json        cijfers per gebied: 2023, Koersvaste Middenweg 2040 en 2050, en dezelfde twee op de vaste modelversie
data/etm/stromen.json     energiestromen: van bron via stroom, warmtenet of waterstof naar gebruik
data/etm/uren/<...>.gz    elk uur van het jaar, samengevoegd tot vijftien groepen
data/etm/saldo.gz         per uur over (+) of tekort (-), voor elke provincie en Nederland
data/etm/schuifjes.json   de schuifjes met hun waarden, en wat er lokaal over bekend is
data/etm/groepen.json     schuifjes die samen 100% zijn, met de waarden voor Drenthe in 2040 en 2050
data/etm/warmtenetten.json  aandeel, warmtevraag en bronnen van de warmtenetten, zodat bronnen meegroeien als je het aandeel verandert
data/etm/knoppen.json     verschilmakers: wat er verandert als een keuze anders uitvalt; knoppen.gz heeft het uursaldo erbij
"""
import csv
import gzip
import math
from array import array
from collections import defaultdict
from itertools import combinations

from gemeen import BRON, DATA, getal, lees, schrijf, tabel

SOORTEN = ["nu", "km40", "km50", "km40v", "km50v"]          # v = de vaste modelversie van januari 2025
MET_UREN = ["PV22", "PV20", "PV21", "PV23", "NL"]
UREN = 8760

# Groepen in het uurbestand: naam -> kolommen uit bronnen/etm/uren. Eerst aanbod, dan vraag.
AANBOD = {"zon_dak": ["zon_dak"], "zon_land": ["zon_land"], "wind": ["wind_land", "wind_zee"], "overig": ["overig_aanbod", "tekort"],
          "batterij_uit": ["batterij_uit"], "invoer": ["invoer"]}
VRAAG = {"warmte": ["wonen_warmte", "gebouwen_warmte"], "gebouwen": ["wonen_overig", "gebouwen_overig"], "vervoer": ["vervoer"],
         "bedrijven": ["industrie", "landbouw"], "ict": ["ict"], "omzetting": ["omzetting", "verlies"], "batterij_in": ["batterij_in"],
         "uitvoer": ["uitvoer"], "afgeregeld": ["afgeregeld"]}

# Indeling van de energiestromen. De Engelse namen komen uit de export van het ETM.
SECTOR = {"Households space heating and hot water": "wonen", "Households excl. space heating and hot water": "wonen",
          "Buildings space heating": "gebouwen", "Buildings excl. space heating": "gebouwen", "Agriculture": "landbouw",
          "Industry excl. ICT": "industrie", "Industry excl. ICT and power-to-heat": "industrie", "Industry power-to-heat": "industrie",
          "Industry ICT": "ict", "National transport": "vervoer", "International transport": "vervoer", "Feedstock": "grondstof",
          "Export": "uitvoer", "Energy": "verlies", "Other": "verlies"}
WATERSTOF = ("Hydrogen", "Ammonia", "LOHC", "Liquid hydrogen", "Methanol")


def rond(x, n=4):
    """Vier cijfers die ertoe doen; meer suggereert precisie die een scenario niet heeft."""
    if x is None:
        return None
    y = float(f"{x:.{n}g}")
    return int(y) if y == int(y) else y


def gz(naam, b):
    p = DATA / naam
    p.parent.mkdir(parents=True, exist_ok=True)
    if p.exists() and gzip.decompress(p.read_bytes()) == b:
        return
    with open(p, "wb") as f, gzip.GzipFile(fileobj=f, mode="wb", mtime=0, compresslevel=9, filename="") as z:
        z.write(b)


def gz_tabel(pad):
    with gzip.open(BRON / pad, "rt", encoding="utf-8", newline="") as f:
        return list(csv.reader(f))


# ------------------------------------------------------------ kerncijfers
def kern(config, uren):
    gebieden = {}
    herkomst = defaultdict(dict)
    dag = max(r["opgehaald"] for r in tabel("etm/scenarios.csv"))
    for r in tabel("etm/scenarios.csv"):
        herkomst[r["gebied"]][r["scenario"]] = int(r["etm_scenario"]) if r["etm_scenario"] else 0
    for r in tabel("etm/gebieden.csv"):
        gebieden[r["gebied"]] = {"naam": r["naam"], "etm": r["etm_gebied"], "inw": round(float(r["inwoners"])), "won": round(float(r["woningen"])),
                                 "km2": round(float(r["land_km2"])), "scenarios": herkomst[r["gebied"]]}
    q = {}
    for r in tabel("etm/kerncijfers.csv"):
        w = {}
        for g in gebieden:
            rij = [getal(r.get(f"{g}-{s}")) for s in SOORTEN]
            while rij and rij[-1] is None:
                rij.pop()
            if any(rij):
                w[g] = [rond(x) for x in rij]
        if w:
            q[f"{r['groep']}.{r['cijfer']}"] = {"e": r["eenheid"], "q": r["gquery"], "w": w}
    # De vraag naar stroom uit biomassacentrales slaat de nieuwe centrales in Koersvaste Middenweg over; het totaal per bron telt ze wel.
    centrale, wkk = (q.setdefault("stroomaanbod." + k, {"e": "PJ", "q": "", "w": {}})["w"] for k in ("biomass_power", "biomass_chp"))
    for g, bron in q["bron.biomass"]["w"].items():
        rest = [max(b - (wkk.get(g, [0] * 5)[i] or 0), (centrale.get(g, [0] * 5)[i] or 0)) for i, b in enumerate(bron)]
        if max(rest) > .01:
            centrale[g] = [rond(x) for x in rest]
    return {"opgehaald": dag, "soorten": SOORTEN, "namen": {k: v["naam"] for k, v in config["soorten"].items()},
            "modellen": {k: v["site"] for k, v in config["modellen"].items()}, "motor": config["modellen"]["maandelijks"]["adres"], "gebieden": gebieden, "uren": uren, "q": q}


# ------------------------------------------------------------ energiestromen
def stroom(rijen, afgeregeld):
    """Eén gebied en één jaar: { (van, naar): petajoule }. Van en naar zijn knopen op de site; 'stroom', 'net' en 'h2' zijn tussenstations.

    De export kent per drager wat erin gaat, wat er wordt omgezet en wat er wordt gebruikt, maar niet welke bron bij welk
    gebruik hoort. Brandstoffen gaan daarom rechtstreeks van bron naar gebruik; stroom, warmtenet en waterstof komen eerst samen.
    """
    w = defaultdict(float)
    for groep, drager, cat, _, v in rijen:
        w[groep[:4].strip(), drager, cat] += v

    def eerst(drager, *cats):
        return sum(v for (g, d, c), v in w.items() if g == "Prim" and d == drager and (not cats or c in cats))

    def om(drager, cat):
        return w.get(("Conv", drager, cat), 0)
    uit = defaultdict(float)

    def gebruik(knoop, *dragers):
        for (g, d, c), v in list(w.items()):
            if g == "Fina" and d in dragers:
                uit[knoop, SECTOR.get(c, "verlies")] += v

    def centrales(knoop, erin, eruit):
        """Brandstof naar stroom: het deel dat stroom wordt gaat naar 'stroom', de rest is warmte (wordt later verdeeld) of verlies."""
        uit[knoop, "stroom"] += eruit
        return max(0, erin - eruit)

    # brandstoffen: rechtstreeks gebruik plus wat naar centrales en warmtenetten gaat
    gebruik("gas", "Natural gas")
    gebruik("olie", "Oil", "Coal")
    gebruik("bio", "Biomass", "Waste mix", "Non-biogenic waste")
    gebruik("bodem", "Solar thermal", "Geothermal")
    bio_erin = eerst("Biomass") + eerst("Non-biogenic waste")
    ketel = {"gas": ("Natural gas", "Natural gas central heating"), "olie": ("Oil", "Oil central heating"),
             "bodem": ("Geothermal", "Geothermal central heating")}
    warm = {k: om("Steam hot water", c) for k, (_, c) in ketel.items()}
    warm["bio"] = om("Steam hot water", "Biomass central heating") + om("Steam hot water", "Waste mix central heating")
    warm["bodem"] += sum(om("Steam hot water", c) for c in ("Solar thermal central heating", "Ambient central heating", "Residual heat from industry"))
    ketelverlies = {k: max(0, om(d, c) - om("Steam hot water", c)) for k, (d, c) in ketel.items()}
    ketelverlies["bio"] = max(0, om("Biomass", "Biomass central heating") + om("Waste mix", "Waste mix central heating") - warm["bio"])
    # centrales: van biomassa en afval is alleen de rest van de balans bekend
    rest = {"gas": centrales("gas", om("Natural gas", "Natural gas power plants"), om("Electricity", "Natural gas power plants")),
            "olie": centrales("olie", om("Oil", "Oil power plants") + om("Coal", "Coal power plants"), om("Electricity", "Oil power plants") + om("Electricity", "Coal power plants")),
            "kern": centrales("kern", om("Uranium", "Nuclear power plants"), om("Electricity", "Nuclear power plants")),
            "h2": centrales("h2", om("Hydrogen", "Hydrogen power plants"), om("Electricity", "Hydrogen power plants"))}
    bio_stroom = om("Electricity", "Biomass power plants") + om("Electricity", "Waste mix power plants")
    bio_direct = sum(v for (a, _), v in uit.items() if a == "bio")
    rest["bio"] = centrales("bio", max(bio_stroom, bio_erin - bio_direct - warm["bio"] - ketelverlies["bio"]), bio_stroom)
    # warmte uit centrales: verdeeld naar wat er aan restwarmte is
    totaal = sum(rest.values())
    vraag = sum(v for (g, d, _), v in w.items() if g == "Fina" and d == "Steam hot water") + w.get(("Conv", "Loss", "Steam hot water to steam hot water conversion losses"), 0)
    aanbod = sum(v for (g, d, _), v in w.items() if g == "Conv" and d == "Steam hot water")
    # Warmte van centrales bij bedrijven staat niet in de export; wat er aan aanbod mist komt daarvandaan.
    centralewarmte = min(om("Steam hot water", "Power plants") + max(0, vraag - aanbod), totaal)
    for k, v in rest.items():
        deel = centralewarmte * v / totaal if totaal else 0
        warm[k] = warm.get(k, 0) + deel
        uit[k, "verlies"] += v - deel
    for k, v in warm.items():
        uit[k, "net"] += v
    for k, v in ketelverlies.items():
        uit[k, "verlies"] += v
    # stroom
    uit["zon", "stroom"] += eerst("Electricity", "Solar")
    uit["wind", "stroom"] += eerst("Electricity", "Wind onshore", "Wind inland", "Wind offshore")
    uit["invoer", "stroom"] += eerst("Electricity", "Import")
    gebruik("stroom", "Electricity")
    naar_net = om("Steam hot water", "Electricity central heating") + om("Steam hot water", "Power-to-heat central heating")
    uit["stroom", "net"] += min(naar_net, om("Electricity", "Electricity central heating") + om("Electricity", "Power-to-heat central heating"))
    uit["bodem", "net"] += max(0, naar_net - om("Electricity", "Electricity central heating") - om("Electricity", "Power-to-heat central heating"))
    # waterstof maken: elke omzetting met stroom of aardgas erin en waterstof eruit
    for knoop, drager in (("stroom", "Electricity"), ("gas", "Natural gas")):
        for c in [c for (g, d, c) in w if g == "Conv" and d == drager and om("Hydrogen", c)]:
            uit[knoop, "h2"] += om("Hydrogen", c)
            uit[knoop, "verlies"] += max(0, om(drager, c) - om("Hydrogen", c))
    # waterstof en warmtenet
    uit["h2in", "h2"] += sum(eerst(d) for d in WATERSTOF)
    gebruik("h2", *WATERSTOF)
    gebruik("net", "Steam hot water")
    # De warmte die nu nog ontbreekt komt van warmtekrachtkoppeling bij bedrijven; die draait in Nederland vrijwel altijd op aardgas.
    uit["gas", "net"] += max(0, sum(v for a, v in uit.items() if a[0] == "net") - sum(v for a, v in uit.items() if a[1] == "net"))
    # Wat er bij een tussenstation meer in gaat dan eruit komt, is niet gebruikte zon en wind of verlies (ook in batterijen).
    for k in ("stroom", "net", "h2"):
        erin, eruit = (sum(v for a, v in uit.items() if a[i] == k) for i in (1, 0))
        if k == "stroom" and erin > eruit:
            uit[k, "afgeregeld"] = min(afgeregeld, erin - eruit)
            eruit += uit[k, "afgeregeld"]
        verschil = erin - eruit
        if verschil >= 0:
            uit[k, "verlies"] += verschil
        elif eruit and -verschil / eruit > .02:
            print(f"    let op: uit {k} gaat {-verschil:.2f} PJ meer dan erin")
    return {a: v for a, v in uit.items() if v > .004}


def stromen(config):
    per = defaultdict(list)
    for r in tabel("etm/energiestromen.csv"):
        per[r["gebied"], r["scenario"]].append((r["groep"], r["drager"], r["categorie"], r["soort"], float(r["petajoule"] or 0)))
    beperkt = next(r for r in tabel("etm/kerncijfers.csv") if (r["groep"], r["cijfer"]) == ("stroomvraag", "curtailment"))
    r = gz_tabel("etm/uren/saldo.csv.gz")
    uit = {}
    for g in MET_UREN[:4]:                                         # Nederland niet: raffinaderijen en chemie maken dat beeld onleesbaar
        uit[g] = {}
        for s in SOORTEN[:3]:
            f = stroom(per[g, s], getal(beperkt[f"{g}-{s}"]) or 0)
            if s == "nu":
                # Voor het startjaar geeft het ETM alleen het verschil over het hele jaar. In werkelijkheid komt er op het ene uur
                # stroom binnen en gaat er op het andere uur stroom weg, net als in 2040 en 2050. Dat staat wel in de uurcijfers.
                kol = r[0].index(f"{g}-{s}")
                tekort = sum(max(0, -int(rij[kol])) for rij in r[1:]) * 3.6 / 1e6
                erbij = max(0, tekort - f.get(("invoer", "stroom"), 0))
                for a in (("invoer", "stroom"), ("stroom", "uitvoer")):
                    f[a] = f.get(a, 0) + erbij
            uit[g][s] = [[a, b, rond(v)] for (a, b), v in sorted(f.items())]
            erin = sum(v for (a, _), v in f.items() if a not in ("stroom", "net", "h2"))
            eruit = sum(v for (_, b), v in f.items() if b not in ("stroom", "net", "h2"))
            if abs(erin - eruit) > .03 * erin:
                print(f"    let op: {g} {s}: {erin:.1f} PJ erin, {eruit:.1f} PJ eruit")
    return uit


# ------------------------------------------------------------ uren
def uurbestanden():
    """Per gebied en jaar een bestand met 8.760 uren per groep, na elkaar, in MW (Nederland in tientallen MW)."""
    uit, samenvatting = {}, {}
    for g in MET_UREN:
        for s in SOORTEN[:3]:
            r = gz_tabel(f"etm/uren/{g}-{s}.csv.gz")
            kop, rijen = r[0], [[int(x) for x in rij] for rij in r[1:]]
            if len(rijen) != UREN:
                raise SystemExit(f"{g}-{s}: {len(rijen)} uren in plaats van {UREN}")
            kol = {k: [rij[i] for rij in rijen] for i, k in enumerate(kop)}
            reeksen = {n: [sum(x) for x in zip(*(kol[k] for k in ks if k in kol))] for n, ks in {**AANBOD, **VRAAG}.items() if any(k in kol for k in ks)}
            maat = 10 if max(max(v) for v in reeksen.values()) > 65000 else 1
            b = b"".join(array("H", [round(max(0, x) / maat) for x in v]).tobytes() for v in reeksen.values())
            gz(f"etm/uren/{g}-{s}.gz", b)
            uit[f"{g}-{s}"] = {"k": list(reeksen), "m": maat}
            samenvatting[g, s] = reeksen
    return uit, samenvatting


def saldi():
    """Over (+) of tekort (-) per uur; elk gebied krijgt zijn eigen maat, zodat het in twee bytes past."""
    r = gz_tabel("etm/uren/saldo.csv.gz")
    reeks = {k: [int(rij[i + 1]) for rij in r[1:]] for i, k in enumerate(r[0][1:])}
    return bewaar_saldi("etm/saldo.gz", reeks), reeks


def bewaar_saldi(naam, reeksen):
    """Zet reeksen van 8.760 uren achter elkaar in een bestand. Geeft per reeks de naam en de maat (MW per stap)."""
    delen, b = [], b""
    for k, v in reeksen.items():
        maat = max(1, math.ceil(max(max(v), -min(v)) / 32000))
        b += array("h", [round(x / maat) for x in v]).tobytes()
        delen.append([k, maat])
    gz(naam, b)
    return delen


def teken(d, top=None):
    """Per uur 1 (over), -1 (tekort) of 0. Een klein saldo, minder dan 2% van het hoogste, telt als in balans."""
    grens = .02 * (top or max(map(abs, d)))
    return [(x > grens) - (x < -grens) for x in d]


def tel(d, t):
    """[uren over, uren tekort, GWh over, GWh tekort, langste tekort in uren, hoogste tekort in MW]"""
    langste = nu = 0
    for x in t:
        nu = nu + 1 if x < 0 else 0
        langste = max(langste, nu)
    return [t.count(1), t.count(-1), round(sum(x for x, y in zip(d, t) if y > 0) / 1000), round(-sum(x for x, y in zip(d, t) if y < 0) / 1000), langste, round(-min(d))]


def balans(reeks):
    """Uren met stroom over en tekort per gebied en jaar, en hoe vaak een ander gebied stroom over heeft als Drenthe die over heeft of tekort komt.

    balans[gebied][soort] = wat tel() geeft
    samen[soort][gebied]  = [% van de uren met overschot in Drenthe, % van de uren met tekort in Drenthe]"""
    tekens = {k: teken(d) for k, d in reeks.items()}
    uit, samen = {}, {}
    for k, d in reeks.items():
        g, s = k.split("-")
        t = tekens[k]
        uit.setdefault(g, {})[s] = tel(d, t)
        if g != "PV22":
            dr = tekens[f"PV22-{s}"]
            samen.setdefault(s, {})[g] = [round(100 * sum(x > 0 for x, y in zip(t, dr) if y == kant) / max(1, dr.count(kant))) for kant in (1, -1)]
    return uit, samen


def gemeten():
    """Wat het CBS in 2023 aan zonnestroom en windstroom telde, in PJ, om de startcijfers van het ETM mee te vergelijken."""
    code = {"Groningen (PV)": "PV20", "Fryslân (PV)": "PV21", "Drenthe (PV)": "PV22", "Overijssel (PV)": "PV23", "Nederland": "NL"}
    soort = {"Zonnestroom, totaal": "zon", "Windenergie op land": "wind"}
    uit = {}
    for r in tabel("cbs/zon-en-wind-provincies-2018-2025.csv"):
        if r["RegioS"] in code and r["BronEnTechniek"] in soort and r["Perioden"][:4] == "2023":
            uit.setdefault(code[r["RegioS"]], {})[soort[r["BronEnTechniek"]]] = rond(getal(r["NietGenormaliseerdeProductie_2"]) * .0036, 3)
    return uit


# ------------------------------------------------------------ verschilmakers
# De cijfers die de site laat zien (js/vooruit/verschil.js en UITKOMST in js/vooruit/uitgangspunten.js).
KNOPCIJFERS = ["drager.electricity", "drager.natural_gas_and_derivatives", "stroomaanbod.solar_pv_roof", "stroomaanbod.solar_pv_on_land", "stroomaanbod.wind_onshore",
               "stroomaanbod.import", "stroomvraag.curtailment", "dashboard.import", "dashboard.hernieuwbaar", "net.lv_net_piek", "net.mv_net_piek", "net.hv_net_piek",
               "net.lv_afname", "net.lv_terug", "net.mv_afname", "net.mv_terug", "net.hv_afname", "net.hv_terug"]


# De negen cijfers in de tabel met keuzes (KOLOM in js/vooruit/bouwer.js); alleen die kun je op de site combineren.
TABELCIJFERS = ["stroomaanbod.import", "stroomvraag.curtailment", "drager.natural_gas_and_derivatives", *[f"net.{n}_{k}" for n in ("lv", "mv", "hv") for k in ("afname", "terug")]]


def samen(namen, rijen):
    """Hoe keuzes samen uitpakken: per paar wat er bovenop de twee losse verschillen nog verandert.

    Bij drie of meer keuzes telt de site die paren op, en dat is een schatting. Een paar proefcombinaties zijn wel helemaal doorgerekend.
    Die laten zien hoe zwaar de paren dan het beste kunnen meetellen (een piek verschuift maar één keer naar een ander uur, dus daar telt
    optellen te zwaar) en hoe ver de schatting er in procenten naast zit."""
    paar, proef = ({f"{r['groep']}.{r['cijfer']}": r for r in tabel(f"etm/knoppen_{x}.csv")} for x in ("paren", "proef"))
    nr = {n: i for i, n in enumerate(namen)}
    paren = [k for k in paar[TABELCIJFERS[0]] if "+" in k]
    combinaties = [k.split("+") for k in proef[TABELCIJFERS[0]] if "+" in k]

    def fout(c, gewicht):
        nul, los = getal(rijen[c]["basis"]), {k: getal(rijen[c][k]) for k in namen}
        uit = []
        for ids in combinaties:
            extra = sum(getal(paar[c]["+".join(p)]) for p in combinations(sorted(ids, key=nr.get), 2))
            uit.append(abs(max(0, nul + sum(los[i] - nul for i in ids) + gewicht * extra) - getal(proef[c]["+".join(ids)])) / nul * 100 if nul else 0)
        return uit

    uit = {"n": [[nr[x] for x in p.split("+")] for p in paren], "w": {}, "gewicht": {}, "mis": {}, "proeven": len(combinaties)}
    for soort in ("energie", "net"):
        cijfers = [c for c in TABELCIJFERS if c.startswith("net.") == (soort == "net")]
        g = min((x / 10 for x in range(11)), key=lambda x: sum(sum(fout(c, x)) for c in cijfers))
        for c in cijfers:
            nul, f = abs(getal(rijen[c]["basis"])), fout(c, g)
            uit["w"][c] = {i: rond(getal(paar[c][p])) for i, p in enumerate(paren) if abs(getal(paar[c][p])) > .001 * nul}
            uit["gewicht"][c], uit["mis"][c] = g, [round(sum(f) / len(f), 1), round(max(f), 1)]
    return uit


def knoppen(plaatselijk):
    """Per knop de cijfers, de schuifjes die anders staan en het saldo per uur; steeds eerst het scenario zelf ('basis')."""
    lijst = lees("scripts/etm_knoppen.json")["knoppen"]
    namen = ["basis", *[k["id"] for k in lijst]]
    rijen = {f"{r['groep']}.{r['cijfer']}": r for r in tabel("etm/knoppen.csv")}
    if set(namen) - set(next(iter(rijen.values()))):
        raise SystemExit("bronnen/etm/knoppen.csv mist een knop uit scripts/etm_knoppen.json. Haal ze op met: python scripts/bronnen/etm.py knoppen")
    # Een paar woningen meer of minder verschuift sommige pieken al. Kleinere verschillen dan anderhalf keer die ruis betekenen niets.
    ruis = {}
    for r in tabel("etm/knoppen_ruis.csv"):
        b = getal(r["basis"])
        ruis[f"{r['groep']}.{r['cijfer']}"] = max(abs(getal(v) / b - 1) for k, v in r.items() if k[0] in "+-") if b else 0
    r = gz_tabel("etm/uren/knoppen.csv.gz")
    saldo = {k: [int(rij[r[0].index(k)]) for rij in r[1:]] for k in namen}
    top = max(map(abs, saldo["basis"]))
    gezet = defaultdict(list)
    for x in tabel("etm/knoppen_schuifjes.csv"):
        if x["schuifje"]:
            gezet[x["knop"]].append(x)
    dag = next(x["opgehaald"] for x in tabel("etm/knoppen_schuifjes.csv"))
    uit = []
    for k in lijst:
        # eerst wat de knop zelf doet, dan hoeveel schuifjes er vanzelf meebewegen
        eigen = plaatselijk if k["waarden"] == "lokaal" else k["waarden"]
        zelf = [x for x in gezet[k["id"]] if x["schuifje"] in eigen]
        anders = [x for x in gezet[k["id"]] if x not in zelf and abs(getal(x["was"]) - getal(x["wordt"])) > 1e-9]
        uit.append({**{a: k[a] for a in ("id", "soort", "thema", "naam", "wat")},
                    "schuif": [[x["schuifje"], x["eenheid"], rond(getal(x["was"])), rond(getal(x["wordt"]))] for x in zelf], "mee": len(anders)})
    schrijf("etm/knoppen.json", {
        "opgehaald": dag, "q": {k: [rond(getal(rijen[k][n])) for n in namen] for k in KNOPCIJFERS},
        "ruis": {k: round(150 * ruis[k], 1) for k in KNOPCIJFERS if ruis[k] > .003},
        "balans": [tel(saldo[n], teken(saldo[n], top)) for n in namen], "paar": samen(namen, rijen),
        "delen": bewaar_saldi("etm/knoppen.gz", saldo), "knoppen": uit})


# ------------------------------------------------------------ schuifjes
def warmtenetten(waarde):
    """Aandeel en warmtevraag per soort warmtenet in 2040 en 2050, en de bronnen erachter. waarde(schuifje) -> [2040, 2050]."""
    cijfers = {r["gquery"]: [getal(r[f"PV22-{s}"]) or 0 for s in ("km40", "km50")] for r in tabel("etm/kerncijfers.csv")}
    uit = {}
    for t, net in lees("scripts/etm_schuifjes.json")["warmtenetten"].items():
        uit[t] = {"aandeel": {i: {"deel": waarde(i), "pj": [rond(x) for x in cijfers.get(q, [0, 0])]} for i, q in net["aandeel"].items()},
                  "vast": [rond(sum(cijfers[q][n] for q in net["vast"])) for n in (0, 1)],
                  "bronnen": {i: waarde(i) for i in net["bronnen"] if any(waarde(i))}}
    return uit


def schuifjes(lokaal):
    r = gz_tabel("etm/schuifjes.csv.gz")
    kop = r[0]
    rij = {x[0]: x for x in r[1:]}
    uit = []
    lijst = lees("scripts/etm_schuifjes.json")
    groep = {i: k for k, leden in lijst["groepen"].items() for i in leden}
    drenthe = [kop.index(f"PV22-{x}") for x in ("km40", "km50")]
    schrijf("etm/groepen.json", {k: {i: [float(rij[i][n] or 0) for n in drenthe] for i in leden if i in rij} for k, leden in lijst["groepen"].items()})
    schrijf("etm/warmtenetten.json", warmtenetten(lambda i: [float(rij[i][n] or 0) for n in drenthe] if i in rij else [0, 0]))
    for s in lijst["schuifjes"]:
        if s["id"] not in rij:
            print("    schuifje ontbreekt:", s["id"])
            continue
        w = {}
        for g in [*MET_UREN[:4], "NL"]:
            v = [getal(rij[s["id"]][kop.index(f"{g}-{x}")]) if f"{g}-{x}" in kop else None for x in SOORTEN]
            while v and v[-1] is None:
                v.pop()
            w[g] = [rond(x, 5) for x in v]
        d = {k: s[k] for k in ("id", "toon", "naam", "eenheid", "onderdeel", "soort", "thema")}
        uit.append({**d, "w": w, **({"groep": groep[s["id"]]} if s["id"] in groep else {}), **({"lokaal": lokaal[s["id"]]} if s["id"] in lokaal else {})})
    return uit


def main():
    config = lees("scripts/etm_scenarios.json")
    (DATA / "etm").mkdir(exist_ok=True)
    uren, reeksen = uurbestanden()
    delen, saldo = saldi()
    k = kern(config, uren)
    k["saldo"] = delen
    k["balans"], k["samen"] = balans(saldo)
    k["gemeten"] = gemeten()
    schrijf("etm/kern.json", k)
    schrijf("etm/stromen.json", stromen(config))
    from etm_lokaal import lokaal
    plaatselijk = lokaal()
    schrijf("etm/schuifjes.json", schuifjes(plaatselijk))
    knoppen({i for i, x in plaatselijk.items() if "km50" in x.get("w", {})})
    print(f"data/etm/uren: {sum(p.stat().st_size for p in (DATA / 'etm' / 'uren').iterdir()) / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
