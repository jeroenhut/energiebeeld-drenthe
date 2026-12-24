"""Bouwt data/gebied.json: alle cijfers per gebied, voor Drenthe, de energieclusters, gemeenten, wijken en buurten.

Elke kolom staat hieronder met naam, eenheid, jaar en bron. De website leest die uitleg mee, zodat bij elk cijfer
dezelfde naam en bron staan. De volgorde van de gebieden is die van gemeen.indeling().
"""
import json
from collections import defaultdict

import numpy as np
import shapely
from shapely.geometry import shape

from gemeen import (BRON, METER, POCKETS, gebiedsreeksen, getal, indeling, kwartierdata, leden, lees, naar_kaart,
                    schrijf, tabel)

LIJST = indeling()
LEDEN = leden(LIJST)
N = len(LIJST)
B0 = N - len(LEDEN[0])                                  # nummer van de eerste buurt
OP_SLEUTEL = {x["sleutel"]: i for i, x in enumerate(LIJST)}
OP_CODE = {x["code"]: i for i, x in enumerate(LIJST) if x["code"]}
GEMEENTEN = [i for i, x in enumerate(LIJST) if x["soort"] == "gemeente"]
KOL, W = {}, {}


def kolom(k, naam, eenheid, jaar, bron, waarden, d=0, **extra):
    """Legt een kolom vast. d is het aantal decimalen; niveau is het kleinste gebied waarvoor het cijfer bestaat."""
    KOL[k] = {"naam": naam, "eenheid": eenheid, "jaar": jaar, "bron": bron, "d": d, **extra}
    W[k] = [None if v is None or v != v else (round(v, d) if d else round(v)) if not isinstance(v, str) else v for v in waarden]
    if len(W[k]) != N:
        raise SystemExit(f"kolom {k} heeft {len(W[k])} waarden")


def omhoog(waarden, soort=None):
    """Telt waarden op naar de grotere gebieden waarvoor nog niets bekend is."""
    uit = list(waarden)
    for i in range(N - 1, 0, -1):
        o = LIJST[i]["ouder"]
        if uit[i] is not None and waarden[o] is None and (soort is None or LIJST[i]["soort"] == soort or LIJST[o]["soort"] in ("cluster", "provincie")):
            uit[o] = (uit[o] or 0) + uit[i]
    return uit


def gemiddeld(waarden, gewicht):
    """Vult clusters en Drenthe aan met het gemiddelde van de gemeenten, gewogen naar bijvoorbeeld woningen."""
    uit = list(waarden)
    for i, x in enumerate(LIJST):
        if uit[i] is None and x["soort"] in ("cluster", "provincie"):
            p = [(waarden[g], gewicht[g]) for g in GEMEENTEN if (x["soort"] == "provincie" or LIJST[g]["ouder"] == i)]
            p = [(a, b) for a, b in p if a is not None and b]
            uit[i] = sum(a * b for a, b in p) / sum(b for _, b in p) if p else None
    return uit


def cbs(pad, veld, filt=None):
    """Kolom uit een wijk- en buurttabel van het CBS, op code."""
    uit = [None] * N
    for r in tabel(pad):
        if filt and not filt(r):
            continue
        i = OP_CODE.get(r["WijkenEnBuurten"].strip())
        if i is not None:
            uit[i] = getal(r[veld])
    return uit


def per_gemeente(d):
    """Van {gemeentenaam: waarde} naar een kolom, opgeteld voor clusters en Drenthe."""
    uit = [None] * N
    for g, v in d.items():
        uit[OP_SLEUTEL[g]] = v
    return omhoog(uit)


def per_buurt(d):
    """Van {buurtnummer: waarde} naar een kolom, opgeteld naar alle grotere gebieden. Geen waarde telt als 0."""
    return [sum(d.get(b, 0) for b in LEDEN[i]) for i in range(N)]


def genoeg(aantal, deel=.6):
    """Geldt een cijfer van één netbeheerder voor een heel gebied? Alleen als de aansluitingen daar het grootste deel van de huishoudens dekken."""
    return [a >= 10 and a >= deel * (h or 0) for a, h in zip(aantal, W["hh"])]


def punten_per_buurt(pad):
    """Koppelt punten uit een geojson aan de buurt waarin ze liggen."""
    feats = [f for f in json.loads((BRON / pad).read_text(encoding="utf-8"))["features"]]
    p = shapely.points([f["geometry"]["coordinates"][:2] for f in feats])
    per, boom = defaultdict(list), shapely.STRtree(VORM)
    for q, b in zip(*boom.query(p, predicate="intersects")):
        per[int(b)].append(feats[q]["properties"])
    return per


VORM = [shape(x["vorm"]) for x in LIJST[B0:]]


# ---------------------------------------------------------------- basis
KERN = "cbs/kerncijfers-buurten-2025.csv"
inwoners = omhoog(cbs(KERN, "AantalInwoners_5"))
huishoudens = omhoog(cbs(KERN, "HuishoudensTotaal_29"))
woningen = omhoog(cbs(KERN, "Woningvoorraad_35"))
kolom("inw", "Inwoners", "", 2025, "cbs-kerncijfers", inwoners)
kolom("hh", "Huishoudens", "", 2025, "cbs-kerncijfers", huishoudens)
kolom("won", "Woningen", "", 2025, "cbs-kerncijfers", woningen)
kolom("land", "Oppervlakte land", "ha", 2025, "cbs-kerncijfers", omhoog(cbs(KERN, "OppervlakteLand_116")))
kolom("corp", "Woningen van een corporatie", "%", 2025, "cbs-kerncijfers", gemiddeld(cbs(KERN, "InBezitWoningcorporatie_49"), woningen))

# ---------------------------------------------------------------- het net: kwartierdata okt 2025 t/m sep 2026
kw, tijd = kwartierdata()
som, heeft = gebiedsreeksen()
af, tl = som[:, 0], som[:, 1]
PER = "okt 2025 – sep 2026"
NB = "netbeheerders-kwartierdata"


def meet(waarde, welke):
    return [float(v) if h else None for v, h in zip(waarde, heeft[:, welke] if welke is not None else heeft.all(axis=1))]


def moment(i):
    return tijd[i].strftime("%Y-%m-%dT%H:%M")


piek_af, piek_tl = af.max(axis=1), tl.max(axis=1)
overschot = np.maximum(tl - af, 0)
kolom("af", "Afname van het net", "MWh", PER, NB, meet(af.sum(axis=1) / 4000, 0))
kolom("tl", "Teruglevering aan het net", "MWh", PER, NB, meet(tl.sum(axis=1) / 4000, 1))
kolom("paf", "Hoogste afname", "MW", PER, NB, meet(piek_af / 1000, 0), 2)
kolom("ptl", "Hoogste teruglevering", "MW", PER, NB, meet(piek_tl / 1000, 1), 2)
kolom("tpaf", "Moment van de hoogste afname", "", PER, NB, [moment(i) if h else None for i, h in zip(af.argmax(axis=1), heeft[:, 0])])
kolom("tptl", "Moment van de hoogste teruglevering", "", PER, NB, [moment(i) if h else None for i, h in zip(tl.argmax(axis=1), heeft[:, 1])])
kolom("nuren", "Uren met meer teruglevering dan afname", "uur per jaar", PER, NB, meet((tl > af).sum(axis=1) / 4, None))
kolom("over", "Overschot: teruglevering boven de eigen afname", "MWh", PER, NB, meet(overschot.sum(axis=1) / 4000, None))
kolom("gelijk", "Teruglevering die op hetzelfde moment in het gebied wordt gebruikt", "%", PER, NB,
      meet(100 * np.minimum(af, tl).sum(axis=1) / np.maximum(tl.sum(axis=1), 1), None))
kolom("u90af", "Uren dat de afname boven 90% van de piek ligt", "uur per jaar", PER, NB, meet((af > .9 * piek_af[:, None]).sum(axis=1) / 4, 0), 1)
kolom("u90tl", "Uren dat de teruglevering boven 90% van de piek ligt", "uur per jaar", PER, NB, meet((tl > .9 * piek_tl[:, None]).sum(axis=1) / 4, 1), 1)


def batterij(reeks, piek, deel=.1):
    """Opslag in MWh om de piek met een deel te verlagen: het vat loopt vol boven de grens en leeg eronder."""
    grens, vat, hoogst = piek * (1 - deel), np.zeros(len(piek)), np.zeros(len(piek))
    for t in range(reeks.shape[1]):
        vat = np.maximum(vat + (reeks[:, t] - grens) / 4, 0)
        np.maximum(hoogst, vat, out=hoogst)
    return hoogst / 1000


kolom("bataf", "Opslag om de afnamepiek 10% te verlagen", "MWh", PER, NB, meet(batterij(af, piek_af), 0), 1)
kolom("battl", "Opslag om de terugleverpiek 10% te verlagen", "MWh", PER, NB, meet(batterij(tl, piek_tl), 1), 1)
gemeten = {b: huishoudens[B0 + b] or 0 for b in range(N - B0) if heeft[B0 + b, 0]}
kolom("dek", "Huishoudens in buurten met meetgegevens", "%", PER, NB,
      [100 * v / huishoudens[i] if huishoudens[i] else None for i, v in enumerate(per_buurt(gemeten))])

NET = lees("data/net.json")


def netstatus(veld):
    uit, gew = [None] * N, {}
    for soort, d in (("buurt", NET["b"]), ("wijk", NET["w"]), ("gemeente", NET["g"])):
        for k, v in d.items():
            i = OP_SLEUTEL.get(k)
            if i is not None and LIJST[i]["soort"] == soort:
                uit[i], gew[i] = v.get(veld), (v.get(veld + "d"), v.get("npc") or 0)
    for i, x in enumerate(LIJST):                      # cluster en provincie: de status die het vaakst voorkomt
        if x["soort"] in ("cluster", "provincie"):
            t = [0.0] * 4
            for g in GEMEENTEN:
                if x["soort"] == "provincie" or LIJST[g]["ouder"] == i:
                    for s, deel in enumerate(gew[g][0] or []):
                        t[s] += deel * gew[g][1]
            uit[i] = t.index(max(t))
    return uit


STATUS = ["Ruimte, geen wachtrij", "Beperkte ruimte, geen wachtrij", "In onderzoek, met wachtrij", "Tekort, met wachtrij"]
kolom("naf", "Ruimte op het net voor afname", "", "dec 2026", "capaciteitskaart", netstatus("af"), klassen=STATUS)
kolom("nop", "Ruimte op het net voor opwek", "", "dec 2026", "capaciteitskaart", netstatus("op"), klassen=STATUS)
hoofd = [None] * N
for soort in ("b", "w", "g"):
    for k, v in NET[soort].items():
        if k in OP_SLEUTEL:
            hoofd[OP_SLEUTEL[k]] = v.get("vg")
kolom("vg", "Voedingsgebied", "", "dec 2026", "capaciteitskaart", hoofd)

# ---------------------------------------------------------------- wonen
kolom("gasw", "Aardgas per woning", "m³ per jaar", 2025, "cbs-kerncijfers", gemiddeld(cbs(KERN, "GemiddeldAardgasverbruik_55"), woningen))
kolom("elw", "Stroom per woning", "kWh per jaar", 2025, "cbs-kerncijfers", gemiddeld(cbs(KERN, "GemiddeldeElektriciteitslevering_53"), woningen))
arm, armhh = [None] * N, [None] * N
for r in tabel("cbs/energiearmoede-buurten-2019-2024.csv"):
    i = OP_CODE.get(r["Regiocode"])
    if r["Jaar"] == "2024" and i is not None:
        arm[i] = getal(r["Energiearmoede volgens LIHE en/of LILEK (%)"])
        armhh[i] = getal(next(v for k, v in r.items() if k.startswith("Totaal huishoudens")))
kolom("arm", "Huishoudens in energiearmoede", "%", 2024, "cbs-energiearmoede", gemiddeld(arm, armhh), 1)
geb = {OP_CODE[r["I01_buurtcode"]] - B0: r for r in tabel("pbl/startanalyse-2026-gebouwen-buurten.csv") if r["I01_buurtcode"] in OP_CODE}
LABELS = ["Label_A_en_beter", "Label_B", "Label_C", "Label_D", "Label_E", "Label_F", "Label_G"]
JAREN = ["Voor_1930", "1930_1945", "1946_1965", "1966_1975", "1976_1992", "1993_1996", "1997_2000", "2001_2006", "2007_2011", "2012_2014", "2015_2020"]


def aandeel(teller, noemer, minimaal=10):
    a = per_buurt({b: sum(float(r[k]) for k in teller) for b, r in geb.items()})
    n = per_buurt({b: sum(float(r[k]) for k in noemer) for b, r in geb.items()})
    return [100 * x / y if y >= minimaal else None for x, y in zip(a, n)]


kolom("lab", "Woningen met label E, F of G", "% van de gelabelde woningen", 2026, "pbl-startanalyse", aandeel(LABELS[4:], LABELS))
kolom("oud", "Woningen van vóór 1976", "%", 2026, "pbl-startanalyse", aandeel(JAREN[:4], JAREN))
WB = lees("data/woningbouw.json")["t"]


def plannen(kies):
    """Telt plannen op zo laag mogelijk niveau: in de buurten waar ze liggen, anders in de wijk of gemeente."""
    uit = [0.0] * N
    for p in WB:
        v = kies(p)
        if not v:
            continue
        deel = [(OP_SLEUTEL[k], f) for k, f, *_ in p.get("b") or [] if k in OP_SLEUTEL and f] or [(OP_SLEUTEL[p["gem"]], 1.0)]
        totaal = sum(f for _, f in deel)
        for i, f in deel:
            while i >= 0:
                uit[i] += v * f / totaal
                i = LIJST[i]["ouder"]
    return uit


kolom("wbn", "Geplande woningen", "", "voorjaar 2026", "woningbouwkaart", plannen(lambda p: p["netto"]))
kolom("wbh", "Geplande woningen in harde plannen", "", "voorjaar 2026", "woningbouwkaart", plannen(lambda p: p["netto"] if p["hz"] == "Hard" else 0))

# ---------------------------------------------------------------- werken
kolom("bedr", "Bedrijfsvestigingen", "", 2025, "cbs-kerncijfers", omhoog(cbs(KERN, "BedrijfsvestigingenTotaal_95")))
lev = {}
for r in tabel("cbs/levering-bedrijven-gemeenten-2010-2025.csv"):
    if r["Perioden"] == "2025" and r["BedrijfstakkenBranchesSBI2008"].startswith("A-U"):
        lev[r["RegioS"]] = (getal(r["GeleverdeElektriciteit_2"]), getal(r["GeleverdAardgas_1"]))
belec = per_gemeente({LIJST[g]["naam"]: lev[LIJST[g]["naam"]][0] / 1000 for g in GEMEENTEN})
bgas = per_gemeente({LIJST[g]["naam"]: (lev[LIJST[g]["naam"]][1] or 0) / 1000 for g in GEMEENTEN})
for r in tabel("cbs/levering-bedrijven-wijken-2017-2025.csv"):       # dezelfde levering per wijk; wat geheim is, blijft leeg
    if r["jaar"] == "2025":
        for kol, veld in ((belec, "elektriciteit_mwh"), (bgas, "aardgas_1000m3")):
            v = getal(r[veld])
            kol[OP_CODE[r["wijkcode"]]] = None if v is None else v / 1000
kolom("belec", "Stroom geleverd aan bedrijven", "GWh", 2025, "cbs-bedrijven-wijken", belec, 1, niveau="wijk")
kolom("bgas", "Aardgas geleverd aan bedrijven", "miljoen m³", 2025, "cbs-bedrijven-wijken", bgas, 1, niveau="wijk")
groot = {r["gemeente"]: getal(r["adressen_groot"]) + getal(r["adressen_zeer_groot"]) for r in tabel("cbs/verbruiksklassen-bedrijven-gemeenten-2021-2025.csv") if r["jaar"] == "2025"}
kolom("bgroot", "Adressen van grote energiegebruikers", "", 2025, "cbs-verbruiksklassen", per_gemeente(groot), niveau="gemeente")
uitstoot = defaultdict(float)
for r in tabel("nea/uitstoot-installaties-2021-2025.csv"):
    uitstoot[r["gemeente"]] += getal(r["2025"]) or 0
kolom("ets", "Uitstoot van industrie onder de CO₂-heffing", "ton CO₂", 2025, "nea-uitstoot",
      per_gemeente({LIJST[g]["naam"]: uitstoot.get(LIJST[g]["naam"], 0) for g in GEMEENTEN}), niveau="gemeente")
ter, uitg = defaultdict(float), defaultdict(float)
for t in lees("data/ibis.json")["t"]:
    for k, f, *_ in t.get("b") or []:
        b = OP_SLEUTEL[k] - B0
        ter[b] += (t["netto"] or 0) * f
        uitg[b] += (t["uit"] or 0) * f
kolom("ter", "Bedrijventerrein", "ha netto", 2024, "ibis", per_buurt(ter), 1)
kolom("uitg", "Direct uitgeefbaar bedrijventerrein", "ha", 2024, "ibis", per_buurt(uitg), 1)
hub = [None] * N
KOP = lees("data/koppel.json")
for t in KOP["bt"]:
    i = OP_SLEUTEL.get(t["k"])
    while i is not None and i >= 0:
        hub[i] = max(hub[i] or 0, t["hub"])
        i = LIJST[i]["ouder"]
kolom("hub", "Hoogste hubscore van een bedrijventerrein", "van 100", 2026, "eigen-koppelkansen", hub)

# ---------------------------------------------------------------- vervoer
kolom("auto", "Personenauto's", "", 2025, "cbs-voertuigen", omhoog(cbs("cbs/voertuigen-buurten-2025.csv", "Personenauto_1")))
kolom("autohh", "Personenauto's per huishouden", "", 2025, "cbs-voertuigen", [a / h if a is not None and h else None for a, h in zip(W["auto"], huishoudens)], 2)
km = {r["Regio"]: getal(r["GemiddeldJaarkilometrage_1"]) for r in tabel("cbs/personenautos-gemeenten-2025.csv")}
kmk = [None] * N
for g in GEMEENTEN:
    kmk[g] = km.get(LIJST[g]["naam"])
kmk[0] = next(v for k, v in km.items() if k.startswith("Drenthe"))
kolom("km", "Gereden kilometers per auto", "km per jaar", 2025, "cbs-autokilometers", gemiddeld(kmk, W["auto"]), niveau="gemeente")
laad = punten_per_buurt("ndw/laadpunten.geojson")
kolom("laad", "Openbare laadpunten", "", "dec 2026", "ndw-laadpunten", per_buurt({b: sum(p["n"] for p in v) for b, v in laad.items()}))
kolom("snel", "Locaties met een snellader", "", "dec 2026", "ndw-laadpunten", per_buurt({b: sum(1 for p in v if p["dc"]) for b, v in laad.items()}))
LOG = lees("data/logistiek.json")
rust = [None] * N
for soort in ("b", "w", "g"):
    for k, v in LOG[soort].items():
        if k in OP_SLEUTEL:
            rust[OP_SLEUTEL[k]] = v[0] + v[3]          # vrachtvoertuigen (bakwagens en trekkers samen) en bestelauto's
kolom("rust", "Bedrijfsvoertuigen die hier overnachten", "", 2024, "cbs-rustplaatsen", omhoog(rust, "gemeente"))

# ---------------------------------------------------------------- opwek
VER = lees("data/verrijking.json")
kwp = {OP_SLEUTEL[k] - B0: v.get("kwp") or 0 for k, v in VER["b"].items() if k in OP_SLEUTEL}
aansl = {OP_SLEUTEL[k] - B0: v.get("en") or 0 for k, v in VER["b"].items() if k in OP_SLEUTEL}
kolom("kwp", "Zonnepanelen op kleine aansluitingen", "MWp", 2026, "enexis-assetdata", [v / 1000 for v in per_buurt(kwp)], 2)
# In de stad Hoogeveen en omgeving beheert RENDO het stroomnet. Daar is dit niet bekend, dus blijft het leeg.
bekend = genoeg(per_buurt(aansl))
kolom("kwpa", "Zonnepanelen per kleine aansluiting", "kWp", 2026, "enexis-assetdata",
      [a / n if ok else None for a, n, ok in zip(per_buurt(kwp), per_buurt(aansl), bekend)], 2)
met = {OP_SLEUTEL[k] - B0: v.get("kvpv") or 0 for k, v in VER["b"].items() if k in OP_SLEUTEL}
van = {OP_SLEUTEL[k] - B0: v.get("kva") or 0 for k, v in VER["b"].items() if k in OP_SLEUTEL}
kolom("pvd", "Kleine aansluitingen met zonnepanelen", "%", 2026, "enexis-assetdata",
      [min(100, a / n * 100) if ok and n else None for a, n, ok in zip(per_buurt(met), per_buurt(van), bekend)])
zon = defaultdict(dict)
for r in tabel("cbs/zonnestroom-gemeenten-2019-2025.csv"):
    if r["Perioden"] == "2025":
        zon[r["SectorEnVermogensklasse"]][r["RegioS"]] = getal(r["OpgesteldVermogenVanZonnepanelen_2"])
for k, naam, soort in (("zon", "Zonnepanelen, alles samen", "Alle economische activiteit en woningen"), ("zonv", "Zonnepanelen op veld", "Paneelvermogen: groot op veld"),
                       ("zond", "Zonnepanelen op grote daken", "Paneelvermogen: groot op dak")):
    d = zon[soort]
    kolom(k, naam, "MWp", 2025, "cbs-zonnestroom", per_gemeente({LIJST[g]["naam"]: (d.get(LIJST[g]["naam"]) or 0) / 1000 for g in GEMEENTEN}), 1, niveau="gemeente")
    W[k][0] = round(next(v for n, v in d.items() if n.startswith("Drenthe")) / 1000, 1)
turb = punten_per_buurt("rivm/windturbines.geojson")
kolom("wind", "Windmolens", "MW", "dec 2026", "rivm-windturbines", per_buurt({b: sum(p["kw"] for p in v) / 1000 for b, v in turb.items()}), 1)
kolom("windn", "Aantal windmolens", "", "dec 2026", "rivm-windturbines", per_buurt({b: len(v) for b, v in turb.items()}))
OPW = lees("data/opwek.json")
kolom("resh", "Zon en wind voor de RES, gerealiseerd", "GWh per jaar", "dec 2025", "res-projectenlijst", per_gemeente({g: sum(v["h"]) for g, v in OPW["gm"].items()}), 1, niveau="gemeente")
kolom("resp", "Zon en wind voor de RES, in de pijplijn", "GWh per jaar", "dec 2025", "res-projectenlijst", per_gemeente({g: sum(v["p"]) for g, v in OPW["gm"].items()}), 1, niveau="gemeente")

# ---------------------------------------------------------------- warmte en gas
def verwarmd(*velden):
    """Aandeel woningen per gebied; bij meer kolommen opgeteld, en leeg zodra er een ontbreekt."""
    uit = [None] * N
    for r in tabel("cbs/hoofdverwarming-buurten-2025.csv"):
        v = [getal(r[k]) for k in velden]
        uit[OP_CODE[r["code"]]] = None if None in v else sum(v)
    return gemiddeld(uit, woningen)


kolom("cv", "Woningen met een eigen cv-ketel", "%", 2025, "cbs-hoofdverwarming", verwarmd("cv"))
kolom("elv", "Woningen die vooral elektrisch verwarmen", "%", 2025, "cbs-hoofdverwarming", verwarmd("elektrisch_hoog_gas", "elektrisch_laag_gas", "elektrisch_zonder_gas"))
kolom("gasvrij", "Woningen zonder aardgas", "%", 2025, "cbs-hoofdverwarming", verwarmd("zonder_gas"))
gas = {OP_SLEUTEL[k] - B0: v.get("gas") or 0 for k, v in VER["b"].items() if k in OP_SLEUTEL}
# In het zuidwesten beheert RENDO het gasnet. Dat bestand gaat tot de gemeente; per wijk en buurt blijft het daar leeg.
rendo = {OP_SLEUTEL[r["gemeente"]]: r for r in tabel("netbeheer/rendo-gas-gemeenten-2023.csv")}
gn = {OP_SLEUTEL[k] - B0: v.get("gn") or 0 for k, v in VER["b"].items() if k in OP_SLEUTEL}
gasb, dekt, zuidwest = [v / 1e6 for v in per_buurt(gas)], genoeg(per_buurt(gn)), {g for g, r in rendo.items() if getal(r["aansluitingen"]) > 1000}
for g, r in rendo.items():
    i = g
    while i >= 0:                                       # het gemeentetotaal telt ook mee voor het cluster en voor Drenthe
        gasb[i] += getal(r["m3"]) / 1e6
        i = LIJST[i]["ouder"]
for i, x in enumerate(LIJST):
    g = i
    while LIJST[g]["soort"] not in ("gemeente", "cluster", "provincie"):
        g = LIJST[g]["ouder"]
    if x["soort"] in ("wijk", "buurt") and g in zuidwest and not dekt[i]:
        gasb[i] = None
kolom("gasb", "Aardgas via kleine aansluitingen", "miljoen m³", "2023 en 2026", "enexis-assetdata", gasb, 2, ook="rendo-gas")
WAR = lees("data/warmte.json")
wko = [None] * N
for soort in ("b", "w", "g"):
    for k, v in WAR[soort].items():
        if k in OP_SLEUTEL:
            wko[OP_SLEUTEL[k]] = v[0]
kolom("wko", "Warmte uit open bodemenergie", "GJ per ha per jaar", 2014, "rvo-potentie", gemiddeld(wko, W["land"]))
kolom("bio", "Mogelijk biogas uit reststromen", "TJ per jaar", 2014, "rvo-potentie", per_gemeente({g: sum(v["tj"]) for g, v in OPW["bio"].items()}), niveau="gemeente")
WARMTE = ["Elektrische warmtepomp", "Warmtenet, midden- of hoge temperatuur", "Warmtenet, lage temperatuur", "Klimaatneutraal gas, hybride"]
strat = defaultdict(dict)
for r in tabel("pbl/startanalyse-2026-strategie-buurten.csv"):
    if r["buurtcode"] in OP_CODE and r["indicator"][:3] in ("V01", "H18"):
        strat[OP_CODE[r["buurtcode"]] - B0][r["indicator"][:3]] = r
laagst, zonder, verschil = {}, {}, {}
for b, s in strat.items():
    code = s["V01"]["Laagste_Nationale_Kosten"]
    if code[:1] == "s":
        laagst[b] = int(code[1]) - 1
    kosten = sorted((k, i) for i in range(3) if (k := getal(s["H18"][f"Strategie_{i + 1}"])) is not None)
    if len(kosten) > 1 and code[:1] == "s":
        zonder[b], verschil[b] = kosten[0][1], 100 * (kosten[1][0] - kosten[0][0]) / max(kosten[0][0], 1)


def meeste(d):
    """De klasse met de meeste woningen; bij buurten zonder woningen telt elke buurt even zwaar."""
    uit = []
    for i in range(N):
        t = defaultdict(float)
        for b in LEDEN[i]:
            if b in d:
                t[d[b]] += (woningen[B0 + b] or 0) + .01
        uit.append(max(t, key=t.get) if t else None)
    return uit


kolom("pbl", "Warmteoptie met de laagste nationale kosten", "", 2026, "pbl-startanalyse", meeste(laagst), klassen=WARMTE)
kolom("pblz", "Zelfde, als er geen klimaatneutraal gas is", "", 2026, "pbl-startanalyse", meeste(zonder), klassen=WARMTE)
kolom("pbld", "Kostenverschil met de een-na-goedkoopste optie, zonder klimaatneutraal gas", "%", 2026, "pbl-startanalyse",
      [None] * B0 + [verschil.get(b) for b in range(N - B0)])

# ---------------------------------------------------------------- flexibiliteit
kk = {OP_SLEUTEL[k] - B0: len(v) for k, v in KOP["kk"].items() if k in OP_SLEUTEL}
kolom("kk", "Signalen voor koppelkansen", "", 2026, "eigen-koppelkansen", per_buurt(kk))
stroom = [0.0] * N
for van, naar, mwh, *_ in KOP["flows"]:
    a, i = {OP_SLEUTEL[van]}, OP_SLEUTEL[van]
    while (i := LIJST[i]["ouder"]) >= 0:
        a.add(i)
    i = OP_SLEUTEL[naar]
    while i >= 0:
        if i in a:
            stroom[i] += mwh
        i = LIJST[i]["ouder"]
kolom("deel", "Overschot dat een buurt in de buurt op dat moment kan gebruiken", "MWh per jaar", PER, "eigen-koppelkansen", stroom)


# ---------------------------------------------------------------- ruimte
def deel_in(pad):
    """Aandeel van elk gebied dat binnen de vlakken van een laag ligt."""
    p = BRON / pad
    if not p.exists():
        return None
    vlak = shapely.union_all([shapely.make_valid(shape(f["geometry"])) for f in json.loads(p.read_text(encoding="utf-8"))["features"]
                              if "Polygon" in f["geometry"]["type"]])
    raak = {b: shapely.intersection(shapely.make_valid(v), vlak).area for b, v in enumerate(VORM)}
    heel = {b: v.area for b, v in enumerate(VORM)}
    return [100 * a / h for a, h in zip(per_buurt(raak), per_buurt(heel))]


for k, naam, pad, jaar, bron in (("n2k", "Natura 2000", "rvo/natura2000.geojson", 2026, "pdok-natura2000"),
                                 ("nnn", "Natuurnetwerk Nederland", "provincies/natuurnetwerk.geojson", 2026, "provincies-natuur"),
                                 ("gwb", "Grondwaterbescherming", "provincies/grondwaterbescherming.geojson", 2026, "provincies-water")):
    v = deel_in(pad)
    if v:
        kolom(k, naam, "% van het gebied", jaar, bron, v)


# ---------------------------------------------------------------- wegschrijven
def main():
    zwaarte = [v.representative_point() for v in VORM]
    midden = [naar_kaart(p.x, p.y) for p in zwaarte]
    ha = [x["ha"] for x in LIJST[B0:]]
    geb_uit = []
    soorten = ["provincie", "cluster", "gemeente", "wijk", "buurt"]
    for i, x in enumerate(LIJST):
        opp = sum(ha[b] for b in LEDEN[i])
        gew = [((woningen[B0 + b] or 0) + 1 if x["soort"] != "buurt" else 1) for b in LEDEN[i]]
        cx, cy = (sum(midden[b][d] * w for b, w in zip(LEDEN[i], gew)) / sum(gew) for d in (0, 1))
        geb_uit.append([x["id"], x["naam"], soorten.index(x["soort"]), x["ouder"], round(cx), round(cy), round(opp), x["sleutel"]])
    schrijf("gebied.json", {"meter": round(METER, 4), "eerste": B0, "soorten": soorten, "clusters": POCKETS,
                            "gebieden": geb_uit, "kolommen": KOL, "w": W})
    for k, v in KOL.items():
        gevuld = sum(1 for x in W[k][B0:] if x is not None)
        print(f"  {k:7}{v['naam'][:62]:64}{str(W[k][0])[:18]:>18} {v['eenheid'][:18]:20}{gevuld:4} buurten")


if __name__ == "__main__":
    main()
