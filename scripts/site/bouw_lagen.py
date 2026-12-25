"""Bouwt data/lagen/*.json: punten, lijnen en vlakken die over de kaart heen getekend worden.

Alle coördinaten zijn kaarteenheden (zie gemeen.py). Vlakken zijn vereenvoudigd tot ongeveer 40 meter nauwkeurig,
genoeg om te zien waar iets ligt en te weinig om er een perceel mee te toetsen.
OpenStreetMap staat in een eigen bestand, omdat daar een andere licentie (ODbL) op zit.
"""
import heapq
import json
import math
import re
import sys
from collections import defaultdict

import numpy as np
import shapely
from shapely.geometry import shape

from gemeen import BRON, DATA, METER, indeling, lees, naar_kaart, schrijf, tabel

DREMPEL = 40 / METER


def feats(pad):
    for f in json.loads((BRON / pad).read_text(encoding="utf-8"))["features"]:
        if f["geometry"]:
            yield f["properties"], f["geometry"]


def op_kaart(geom):
    g = shapely.make_valid(shape(geom) if isinstance(geom, dict) else geom)
    return shapely.transform(g, naar_kaart, interleaved=False)


def plat(ring):
    return [round(v) for p in ring.coords for v in p[:2]]


def vlakken(g, drempel=DREMPEL, minimaal=0):
    """Alle ringen van een vlak als [x0,y0,x1,y1,…]; gaten zijn gewoon extra ringen (even-odd vullen)."""
    g = g.simplify(drempel)
    uit = []
    for d in getattr(g, "geoms", [g]):
        if d.geom_type == "Polygon" and d.area * (METER / 100) ** 2 >= minimaal:
            uit += [plat(d.exterior)] + [plat(i) for i in d.interiors if shapely.Polygon(i).area * (METER / 100) ** 2 >= max(minimaal, 1)]
    return uit


def lijnstukken(g, drempel=DREMPEL):
    g = g.simplify(drempel)
    return [plat(d) for d in getattr(g, "geoms", [g]) if d.geom_type == "LineString"]


def punt(geom):
    x, y = naar_kaart(*geom["coordinates"][:2])
    return [round(x), round(y)]


def tekst(s):
    """Herstelt namen die bij de bron dubbel gecodeerd zijn ('ExloÃ«r' wordt 'Exloër')."""
    try:
        return str(s).encode("latin-1").decode("utf-8")
    except (UnicodeEncodeError, UnicodeDecodeError):
        return str(s)


def bewaar(naam, d):
    (DATA / "lagen").mkdir(exist_ok=True)
    schrijf(f"lagen/{naam}.json", d)


def opwek():
    molens = [punt(g) + [p["kw"], p["ashoogte"], p["rotor"]] for p, g in feats("rivm/windturbines.geojson")]
    res = [[p[0], {"z": "zon", "w": "wind"}.get(p[1], "zon"), p[2], p[3], p[4], p[5], *p[7]] for p in lees("data/opwek.json")["pj"] if p[1] in "zw" and p[7] and p[2] in ("b", "r", "h")]
    bewaar("opwek", {"molens": molens, "res": res})


def laden():
    bewaar("laden", {"punten": [punt(g) + [p["n"], round(p["kw"]), int(p["dc"])] for p, g in feats("ndw/laadpunten.geojson")]})


def zuiveringen():
    """Rioolwaterzuiveringen met hun theoretische warmte. Staat dezelfde twee keer in de bron, dan houden we er één."""
    uit = {}
    for p, g in feats("rvo/aquathermie-rwzi.geojson"):
        naam = re.sub(r"^RWZI ", "", tekst(p["naamgeving"]))
        naam = naam.title() if naam.isupper() else naam
        uit.setdefault((naam, p["effluent_w"]), punt(g) + [naam, round(p["effluent_w"] or 0), p["temp_w"], p.get("tp_w_jaar") or 0])
    return list(uit.values())


def warmte():
    kas = shapely.union_all([op_kaart(g).buffer(60 / METER) for _, g in feats("rvo/glastuinbouw.geojson")])
    clusters = [[*map(round, d.centroid.coords[0]), 0.0] for d in getattr(kas, "geoms", [kas])]
    boom = shapely.STRtree(list(getattr(kas, "geoms", [kas])))
    for p, g in feats("rvo/glastuinbouw.geojson"):
        clusters[int(boom.nearest(op_kaart(g).centroid))][2] += p["opp_ha"] or 0
    bewaar("warmte", {
        "rwzi": zuiveringen(),
        "effluent": [l for _, g in feats("rvo/aquathermie-effluentleidingen.geojson") for l in lijnstukken(op_kaart(g))],
        "gemalen": [punt(g) + [tekst(p["naamgeving"]), round(p["tp_w_jaar"])] for p, g in feats("rvo/aquathermie-rioolgemalen.geojson") if (p.get("tp_w_jaar") or 0) > 0],
        "netten": [[p["BU_NAAM"], p["GM_NAAM"], p["WONINGEN"], p["P_STADVERW"], vlakken(op_kaart(g))] for p, g in feats("rvo/warmtenetten.geojson")],
        "plannen": [[p["wijkdorp"], vlakken(op_kaart(g))] for p, g in feats("rvo/warmtenetten-in-ontwikkeling.geojson")],
        "kassen": [[x, y, round(ha, 1)] for x, y, ha in clusters if ha >= .5],
    })


def drenthe():
    """Drenthe als één vlak op de kaart. De bronnen lopen aan de randen niet overal even ver door; hierop afgesneden
    houden alle buurprovincies dezelfde behandeling: ze zijn leeg."""
    if not hasattr(drenthe, "g"):
        drenthe.g = shapely.make_valid(shapely.union_all([op_kaart(b["vorm"]) for b in indeling() if b["soort"] == "buurt"], grid_size=.01).buffer(1).buffer(-1))
    return drenthe.g


def natuur_vlakken():
    """Natura 2000 en het Natuurnetwerk als twee vlakken op de kaart."""
    return tuple(shapely.union_all([op_kaart(g) for _, g in feats(pad)]) for pad in ("rvo/natura2000.geojson", "provincies/natuurnetwerk.geojson"))


def natuur():
    """Van Natura 2000 ook onder welke richtlijn een gebied valt: VR (vogels), HR (leefgebieden) of VR+HR."""
    def laag(pad, minimaal):
        return vlakken(shapely.union_all([op_kaart(g) for _, g in feats(pad)]).intersection(drenthe()), minimaal=minimaal)
    bewaar("natuur", {"n2k": [[p["naam"], vlakken(op_kaart(g).intersection(drenthe()), minimaal=2), p["richtlijn"]] for p, g in feats("rvo/natura2000.geojson")],
                      "nnn": laag("provincies/natuurnetwerk.geojson", 5), "gwb": laag("provincies/grondwaterbescherming.geojson", 2)})


def erfsoort(pad, p):
    """Soort en naam van een waardevol gebied, of None als het niet meetelt."""
    p = {k.lower(): v for k, v in p.items()}
    if "wereld" in pad:
        return ("wereld" if p["waarde"] == "property" else "rand"), p["naam"]
    if "gezichten" in pad:
        naam = next((v for k, v in p.items() if "naam" in k and v), "")
        return ("gezicht", naam) if any(re.match("(rijks)?beschermd", str(v), re.I) for v in p.values()) else None
    return {"Archeologie (N)": ("archeologie", ""), "Kastelen, landhuizen en parken": ("landgoed", "")}.get(p["hoofdcategorie"])


def waardevol():
    """Landschap en erfgoed met een openbare grens: [naam, soort, vlak]. Grote gebieden eerst, zodat een klein gebied er bovenop ligt."""
    uit = []
    for pad in ("rce/werelderfgoed.geojson", "rce/gezichten.geojson", "rce/archeologie.geojson"):
        for p, g in feats(pad):
            v, soort = op_kaart(g).intersection(drenthe()), erfsoort(pad, p)
            if soort and not v.is_empty and v.area * (METER / 100) ** 2 >= .3:
                uit.append((soort[1], soort[0], v))
    return sorted(uit, key=lambda x: -x[2].area)


def veengrond():
    return shapely.union_all([op_kaart(g) for p, g in feats("bro/veen.geojson") if "veen" in p["soort"].lower()], grid_size=.01).intersection(drenthe())


def erfgoed():
    bewaar("erfgoed", {"gebieden": [[n, s, vlakken(v, 25 / METER)] for n, s, v in waardevol()], "veen": vlakken(veengrond(), 60 / METER, 6)})


def pad_naar_ringen(d):
    """SVG-pad 'M1 2 L3 4Z' naar ringen [x,y,x,y,…]."""
    uit = []
    for stuk in filter(None, d.replace("Z", "").split("M")):
        uit.append([int(float(v)) for p in stuk.split("L") for v in p.replace(",", " ").split()])
    return uit


def ruimte():
    wb = [[p["n"], p["gem"], p["netto"], int(p["hz"] == "Hard"), *p["c"], p["lv"]] for p in lees("data/woningbouw.json")["t"] if p.get("c") and p["netto"] > 0]
    ibis = [[t["n"], t["gem"], t["netto"], t["uit"], int(t["mc"] or 0) if str(t["mc"]).isdigit() else 0, *t["c"], pad_naar_ringen(t["p"]), t["id"]] for t in lees("data/ibis.json")["t"]]
    eb = lees("data/energiebeeld.json")
    pj = [[p[0], p[2], p[3], *p[5], p[6], p[7], p[8], p[9]] for p in eb["pj"] if p[5]]
    waterstof = [[soort, pad_naar_ringen(d)] for soort, d in eb["lijn"]]
    bewaar("ruimte", {"woningbouw": wb, "terreinen": ibis, "projecten": pj, "waterstof": waterstof})


def opgaven():
    """Grote opgaven uit openbare stukken (bronnen/eigen/opgaven.json), met hun plek op de kaart en de gemeenten die ze raken."""
    bron, lijst = lees("bronnen/eigen/opgaven.json"), indeling()
    vormen = defaultdict(list)
    for b in lijst:
        if b["soort"] == "buurt":
            vormen[lijst[lijst[b["ouder"]]["ouder"]]["id"]].append(op_kaart(b["vorm"]))
    # Deze twee gebieden zijn voor vogels aangewezen en niet gevoelig voor stikstof; daar komt geen zone omheen.
    natuur = shapely.union_all([op_kaart(g) for p, g in feats("rvo/natura2000.geojson") if not p["naam"].startswith(("Leekstermeer", "Zuidlaardermeer"))])
    zone = natuur.buffer(500 / METER)
    bij_natuur = sorted(g for g, v in vormen.items() if shapely.union_all(v).intersection(zone).area * METER ** 2 > 200_000)
    uit = []
    for o in bron["opgaven"]:
        gem = bij_natuur if o["gemeenten"] == "natuur" else o["gemeenten"]
        if set(gem) - set(vormen):
            raise SystemExit(f"opgave {o['id']}: onbekende gemeente {set(gem) - set(vormen)}")
        lijnen = [[round(v) for i in range(0, len(r), 2) for v in naar_kaart(r[i], r[i + 1])] for r in o.get("lijn", [])]
        if o["id"] == "waterstof":
            lijnen = [r for _, d in lees("data/energiebeeld.json")["lijn"] for r in pad_naar_ringen(d)]
        uit.append({"id": o["id"], "groep": o["groep"], "icoon": o["icoon"], "naam": o["naam"], "wanneer": o["wanneer"], "stand": o["stand"], "wat": o["wat"], "energie": o["energie"], "hindert": o["hindert"], "helpt": o["helpt"], **({"raakt": o["raakt"]} if "raakt" in o else {}),
                    "gem": gem, "plek": [[naam, regel, *(round(v) for v in naar_kaart(lon, lat))] for naam, regel, lon, lat in o["plekken"]], "lijn": lijnen, "vast": o.get("route") == "vast", "bron": o["bronnen"]})
    bewaar("opgaven", {"peil": bron["peil"], "groepen": bron["groepen"], "natuur": vlakken(zone.intersection(drenthe()), 60 / METER, 5), "lijst": uit})


def net():
    bron = lees("data/net.json")
    velden = ["aaf", "baf", "ain", "bin", "waf", "win", "vaf", "vin", "oaf", "oin"]
    vg = {k: {"naam": v["n"].title() if v["n"].isupper() else v["n"], "af": v["af"], "op": v["op"], "gem": v["gem"], **{x: v["cap"].get(x) for x in velden}} for k, v in bron["vg"].items()}
    bewaar("net", {"nieuw": [s[:4] for s in bron["nieuw"]], "vg": vg})


# Stations heten bij de netbeheerder soms anders dan op OpenStreetMap; de andere hebben dezelfde naam.
OSM_NAAM = {"BGMR": "Emmen Bargermeer", "EMW": "Weerdinge", "MAK": "Assen Marsdijk"}
# Verbindingen die volgens TenneT te zwaar belast zijn (congestieonderzoek Drenthe, december 2025).
KNELPUNTEN = [("Bargermeer", "Musselkanaal Zandberg"), ("Hardenberg", "Ommen Dante")]
DICHTBIJ = 400 / METER                         # stationsdelen en lijnen binnen 400 meter horen bij elkaar


def stations(features):
    """Stations vanaf 110 kV: [naam, hoogste spanning, x, y, voedingsgebied of None].

    Een station met drie spanningen staat drie keer op de kaart van OpenStreetMap. Hier wordt dat één punt."""
    gebied = {OSM_NAAM.get(k, v["n"]): (k, v["n"]) for k, v in lees("data/net.json")["vg"].items()}
    los = []
    for p, g in features:
        if p["soort"] == "station" and p["naam"] and p["functie"] != "transition":
            naam = re.sub(r"^\d+ kV ", "", p["naam"])
            vg, naam = gebied.pop(naam, (None, naam)) if p["kv"][-1] == 110 else (None, naam)
            los.append([naam, p["kv"][0], *punt(g), vg])
    if gebied:
        raise SystemExit(f"geen station gevonden voor {sorted(gebied)}")
    uit = []
    for s in sorted(los, key=lambda s: (-s[1], s[4] is None)):
        ander = next((u for u in uit if math.dist(u[2:4], s[2:4]) < DICHTBIJ and not (u[4] and s[4])), None)
        if ander is None:
            uit.append(s)
        elif s[4]:
            ander[0], ander[4] = s[0], s[4]
    return uit


def netwerk(lijnen, punten):
    """Knopen en afstanden van het lijnennet: {punt: {buurpunt: afstand}}.

    Een lijn sluit aan op een station binnen 400 meter, op een lijn waar hij binnen 50 meter van eindigt, en op een
    lijn die hij kruist: daar hangen beide aan dezelfde mast. Of ze echt verbonden zijn, staat niet in de bron."""
    buren = defaultdict(dict)

    def verbind(p, q):
        if p != q:
            buren[p][q] = buren[q][p] = math.dist(p, q)
    knopen = [list(zip(l[::2], l[1::2])) for l in lijnen]
    stukken = [(p, q) for k in knopen for p, q in zip(k, k[1:])]
    for p, q in stukken:
        verbind(p, q)
    lijntjes = [shapely.LineString(s) for s in stukken]
    boom = shapely.STRtree(lijntjes)
    for i, j in boom.query(lijntjes, predicate="crosses").T:
        kruising = shapely.intersection(lijntjes[i], lijntjes[j]).coords[0]
        for p in (*stukken[i], *stukken[j]):
            verbind(kruising, p)
    for eind in {e for k in knopen for e in (k[0], k[-1])}:
        for i in boom.query(shapely.Point(eind), predicate="dwithin", distance=50 / METER):
            for p in stukken[i]:
                verbind(eind, p)
        for s in punten:
            if math.dist(eind, s) < DICHTBIJ:
                verbind(eind, s)
    return buren


def route(buren, a, b):
    """Kortste weg over het net van a naar b (Dijkstra): de punten achter elkaar, en de lengte."""
    rij, klaar = [(0, a, None)], {}
    while rij:
        d, p, vorige = heapq.heappop(rij)
        if p in klaar:
            continue
        klaar[p] = vorige
        if p == b:
            weg = [p]
            while klaar[weg[-1]]:
                weg.append(klaar[weg[-1]])
            return [v for p in reversed(weg) for v in p], d
        for q, stuk in buren[p].items():
            heapq.heappush(rij, (d + stuk, q, p))
    raise SystemExit(f"geen verbinding tussen {a} en {b}")


def hoogspanning():
    """De lijnen per spanning en soort, en de stations, zoals ze op de kaart van OpenStreetMap staan."""
    net_, lijn = list(feats("osm/hoogspanning.geojson")), defaultdict(list)
    for p, g in net_:
        if p["soort"] != "station":
            for kv in {110, 220, 380}.intersection(p["kv"]):
                lijn[kv, p["soort"]] += lijnstukken(op_kaart(g))
    return lijn, stations(net_)


def osm():
    """Hoogspanningsnet in en rond Drenthe en zonneparken. © OpenStreetMap-bijdragers, ODbL: blijft daarom in een eigen bestand."""
    lijn, st = hoogspanning()
    zon, buren = [], netwerk([l for (kv, _), v in lijn.items() if kv == 110 for l in v], [tuple(s[2:4]) for s in st])
    plek = {s[0]: tuple(s[2:4]) for s in st}
    knel = []
    for a, b in KNELPUNTEN:
        weg, lang = route(buren, plek[a], plek[b])
        print(f"  knelpunt {a} - {b}: {lang * METER / 1000:.1f} km over de lijn, {math.dist(plek[a], plek[b]) * METER / 1000:.1f} km hemelsbreed")
        knel.append([a, b, [[round(v) for v in weg]]])
    for p, g in feats("osm/energie.geojson"):
        if p["soort"] == "plant" and p["bron"] == "solar" and "Polygon" in g["type"]:
            v = op_kaart(g)
            zon.append([p["naam"] or "", round(v.area * (METER / 100) ** 2, 1), vlakken(v, 15 / METER)])
    bewaar("osm", {"bron": "© OpenStreetMap-bijdragers, Open Database License (ODbL)",
                   "lijnen": [[kv, s, v] for (kv, s), v in sorted(lijn.items(), reverse=True)], "stations": st, "knel": knel,
                   "zonneparken": [z for z in zon if z[2]]})


# Waar de naam van de provincie komt te staan, in kaarteenheden.
BUURPROVINCIES = {"Groningen": (7000, 300), "Fryslân": (-500, 2300), "Overijssel": (3300, 11300)}
# Hier komt het net van 110 kV samen met het landelijke net van 220 en 380 kV. Station Gasselte is het begin van de windstroom.
KNOOPPUNTEN = ("Meeden", "Vierverlaten", "Zwolle")
WINDSTATION = "GLTK"
# Weerstand tegen het transport van vermogen (reactantie, in procenten bij 100 MVA): per kilometer lijn, en per transformator
# op een station met twee spanningen. Gangbare waarden; die van de echte lijnen en transformatoren zijn hier niet bekend.
REACTANTIE = {110: .33, 220: .066, 380: .019}
TRANSFORMATOR = 3
KORT = 400 / METER                             # knopen die dichter bij elkaar liggen, horen bij hetzelfde station of dezelfde splitsing


def netmodel(st, lijn):
    """Het net als rekenmodel: knopen (spanning, punt), en per paar knopen de punten van de lijn ertussen."""
    stations_, buren = {tuple(s[2:4]) for s in st}, defaultdict(dict)
    for kv in REACTANTIE:
        net_ = netwerk([l for (v, _), ll in lijn.items() if v == kv for l in ll], stations_)
        # De drukte rond een station of een kruising wordt één knoop.
        kern = {p: p for p in net_}

        def hoofd(p):
            while kern[p] != p:
                p = kern[p]
            return p
        for p, naar in net_.items():
            for q, lang in naar.items():
                a, b = sorted((hoofd(p), hoofd(q)), key=lambda k: k not in stations_)
                if a != b and lang < KORT and b not in stations_:
                    kern[b] = a
        for p, naar in net_.items():
            for q in naar:
                a, b = hoofd(p), hoofd(q)
                if a != b and ((kv, b) not in buren[kv, a] or math.dist(p, q) < lengte(buren[kv, a][kv, b])):
                    buren[kv, a][kv, b], buren[kv, b][kv, a] = [a, p, q, b], [b, q, p, a]
    for p in stations_:                                                  # een station met twee spanningen: transformator
        hier = [(kv, p) for kv in REACTANTIE if (kv, p) in buren]
        for a, b in zip(hier, hier[1:]):
            buren[a][b] = buren[b][a] = [p, p]
    # Losse eindjes en gewone masten eruit: alleen stations en splitsingen blijven over.
    rij = list(buren)
    while rij:
        p = rij.pop()
        if p[1] in stations_ or p not in buren or len(buren[p]) > 2:
            continue
        naar = list(buren.pop(p).items())
        for q, _ in naar:
            del buren[q][p]
            rij.append(q)
        if len(naar) == 2:
            (a, heen), (b, terug) = naar
            weg = heen[::-1] + terug[1:]
            if b not in buren[a] or lengte(buren[a][b]) > lengte(weg):
                buren[a][b], buren[b][a] = weg, weg[::-1]
    return buren


def lengte(weg):
    return sum(math.dist(p, q) for p, q in zip(weg, weg[1:]))


def wegen():
    """Hoe stroom zich vanaf station Gasselte over het hoogspanningsnet verdeelt, naar elk voedingsgebied en naar het landelijke net. Ook ODbL.

    Vermogen verdeelt zich over alle wegen, het meeste over de weg met de minste reactantie. Dat is een stelsel lineaire
    vergelijkingen (DC-loadflow). Per bestemming staat er welk deel van het vermogen over elke lijn loopt; negatief is de
    andere kant op. Hoe het net geschakeld is, is niet openbaar: hier staat alles aan."""
    lijn, st = hoogspanning()
    buren = netmodel(st, lijn)
    reactantie = lambda p, q: TRANSFORMATOR if p[0] != q[0] else max(.01, lengte(buren[p][q]) * METER / 1000) * REACTANTIE[p[0]]
    begin = next((110, tuple(s[2:4])) for s in st if s[4] == WINDSTATION)
    nr, rij = {begin: 0}, [begin]
    for p in rij:                                                        # alleen wat aan Gasselte vastzit
        for q in buren[p]:
            if q not in nr:
                nr[q] = len(nr)
                rij.append(q)
    L = np.zeros((len(nr), len(nr)))
    for p in nr:
        for q in buren[p]:
            L[nr[p], nr[p]] += 1 / reactantie(p, q)
            L[nr[p], nr[q]] -= 1 / reactantie(p, q)
    omkeer = lambda M: np.linalg.inv(M + 1 / len(nr))                    # vast vloerniveau, zodat de matrix om te keren is
    omgekeerd = omkeer(L)
    station = {s[4]: (110, tuple(s[2:4])) for s in st if s[4]}
    knoop = {s[0]: (max(kv for kv in REACTANTIE if (kv, tuple(s[2:4])) in nr), tuple(s[2:4])) for s in st if s[0] in KNOOPPUNTEN}
    weerstand = lambda a, b: omgekeerd[nr[a], nr[a]] + omgekeerd[nr[b], nr[b]] - 2 * omgekeerd[nr[a], nr[b]]
    lijst = [(p, q) for p in nr for q in buren[p] if nr[p] < nr[q] and p[0] == q[0]]
    gebruikt = {}

    def delen(spanning):
        """Per lijnstuk welk deel van het vermogen erover loopt, bij deze spanning per knoop."""
        lijn_ = ((i, (spanning[nr[p]] - spanning[nr[q]]) / reactantie(p, q)) for i, (p, q) in enumerate(lijst))
        return {gebruikt.setdefault(i, len(gebruikt)): round(float(v), 2) for i, v in lijn_ if abs(v) >= .03}
    naar = {}
    for d, plek in station.items():
        if plek != begin:
            naar[d] = [round(float(weerstand(begin, plek)), 2), delen(omgekeerd[nr[begin]] - omgekeerd[nr[plek]])]
    # Het landelijke net is zo sterk dat de drie knooppunten er samen één punt van zijn. Elk krijgt een deel van wat Drenthe uit gaat.
    M, k0, vast = L.copy(), nr[knoop[KNOOPPUNTEN[0]]], 1e4
    for k in KNOOPPUNTEN[1:]:
        for a, b in ((k0, nr[knoop[k]]), (nr[knoop[k]], k0)):
            M[a, a] += vast
            M[a, b] -= vast
    samen = omkeer(M)
    spanning = samen[nr[begin]] - samen[k0]
    naar["landelijk"] = [0, delen(spanning)]
    deel = {k: -sum((spanning[nr[p]] - spanning[nr[q]]) / reactantie(p, q) for q in buren[p]) for k, p in knoop.items()}
    km = {p: {q: lengte(weg) for q, weg in naar_.items()} for p, naar_ in buren.items()}
    dichtst = {v: min(KNOOPPUNTEN, key=lambda k: route(km, p, knoop[k])[1]) for v, p in station.items()}
    # Hetzelfde net als rekenmodel voor in de browser: per lijn de knopen aan weerszijden en de reactantie, daarna de transformatoren.
    volgorde = [lijst[i] for i in gebruikt] + [t for i, t in enumerate(lijst) if i not in gebruikt]
    trafo = [(p, q) for p in nr for q in buren[p] if nr[p] < nr[q] and p[0] != q[0]]
    bewaar("osm-wegen", {"bron": "© OpenStreetMap-bijdragers, Open Database License (ODbL)", "van": WINDSTATION,
                         "stations": {v: [*p[1], dichtst[v]] for v, p in station.items()},
                         "knopen": {k: [*p[1], round(float(deel[k]), 2)] for k, p in knoop.items()},
                         "takken": [plat(shapely.LineString(buren[p][q]).simplify(DREMPEL)) for p, q in volgorde],
                         "net": {"knopen": len(nr), "tak": [[nr[p], nr[q], round(reactantie(p, q), 3)] for p, q in volgorde + trafo],
                                 "station": {v: nr[p] for v, p in station.items()}, "knoop": {k: nr[p] for k, p in knoop.items()}},
                         "naar": dict(sorted(naar.items(), key=lambda x: x[1][0]))})


def buren():
    """De drie provincies rond Drenthe, grof getekend: achtergrond voor stroom die de provinciegrens over gaat."""
    delen = [[p["naam"], *BUURPROVINCIES[p["naam"]], vlakken(op_kaart(g), 300 / METER, 3000)]
             for p, g in feats("cbs/provinciegrenzen-2025.geojson") if p["naam"] in BUURPROVINCIES]
    bewaar("buren", {"p": sorted(delen)})


def uitstoot():
    """Installaties van de NEa. De bron noemt geen adres: de plek op de kaart is het midden van de plaats of het dorp."""
    lijst = indeling()
    uit = []
    for r in tabel("nea/uitstoot-installaties-2021-2025.csv"):
        uit.append([r["installatie"], r["plaats"], r["gemeente"], [int(r[str(j)]) if r[str(j)] else None for j in range(2021, 2026)]])
    if {u[2] for u in uit} - {x["naam"] for x in lijst}:
        raise SystemExit("onbekende gemeente bij de NEa-installaties")
    bewaar("uitstoot", {"jaren": list(range(2021, 2026)), "installaties": sorted(uit, key=lambda u: -(u[3][-1] or 0))})


if __name__ == "__main__":
    LAGEN = {f.__name__: f for f in (opwek, laden, warmte, natuur, erfgoed, ruimte, opgaven, net, osm, wegen, buren, uitstoot)}
    for naam in sys.argv[1:] or LAGEN:                               # zonder namen erachter: alle lagen
        LAGEN[naam]()
