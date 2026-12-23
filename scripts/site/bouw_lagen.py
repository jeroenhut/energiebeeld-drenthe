"""Bouwt data/lagen/*.json: punten, lijnen en vlakken die over de kaart heen getekend worden.

Alle coördinaten zijn kaarteenheden (zie gemeen.py). Vlakken zijn vereenvoudigd tot ongeveer 40 meter nauwkeurig,
genoeg om te zien waar iets ligt en te weinig om er een perceel mee te toetsen.
OpenStreetMap staat in een eigen bestand, omdat daar een andere licentie (ODbL) op zit.
"""
import json
import re
from collections import defaultdict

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
    return shapely.transform(g, lambda c: shapely.get_coordinates(shapely.points(*naar_kaart(c[:, 0], c[:, 1]))))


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


def natuur():
    def laag(pad, minimaal):
        return vlakken(shapely.union_all([op_kaart(g) for _, g in feats(pad)]), minimaal=minimaal)
    bewaar("natuur", {"n2k": [[p["naam"], vlakken(op_kaart(g), minimaal=2)] for p, g in feats("rvo/natura2000.geojson")],
                      "nnn": laag("provincies/natuurnetwerk.geojson", 5), "gwb": laag("provincies/grondwaterbescherming.geojson", 2)})


def pad_naar_ringen(d):
    """SVG-pad 'M1 2 L3 4Z' naar ringen [x,y,x,y,…]."""
    uit = []
    for stuk in filter(None, d.replace("Z", "").split("M")):
        uit.append([int(float(v)) for p in stuk.split("L") for v in p.replace(",", " ").split()])
    return uit


def ruimte():
    wb = [[p["n"], p["gem"], p["netto"], int(p["hz"] == "Hard"), *p["c"], p["lv"]] for p in lees("data/woningbouw.json")["t"] if p.get("c") and p["netto"] > 0]
    ibis = [[t["n"], t["gem"], t["netto"], t["uit"], int(t["mc"] or 0) if str(t["mc"]).isdigit() else 0, *t["c"], pad_naar_ringen(t["p"])] for t in lees("data/ibis.json")["t"]]
    eb = lees("data/energiebeeld.json")
    pj = [[p[0], p[2], p[3], *p[5], p[6], p[7], p[8], p[9]] for p in eb["pj"] if p[5]]
    waterstof = [[soort, pad_naar_ringen(d)] for soort, d in eb["lijn"]]
    bewaar("ruimte", {"woningbouw": wb, "terreinen": ibis, "projecten": pj, "waterstof": waterstof})


def net():
    bron = lees("data/net.json")
    st = [[s["n"], *s["c"]] for s in bron["st"]]
    velden = ["aaf", "baf", "ain", "bin", "waf", "win", "vaf", "vin", "oaf", "oin"]
    vg = {k: {"naam": v["n"].title() if v["n"].isupper() else v["n"], "af": v["af"], "op": v["op"], "gem": v["gem"], **{x: v["cap"].get(x) for x in velden}} for k, v in bron["vg"].items()}
    bewaar("net", {"stations": st, "vg": vg, "lijnen": [l for _, g in feats("kadaster/hoogspanningslijnen.geojson") for l in lijnstukken(op_kaart(g))]})


def osm():
    """Hoogspanningslijnen met hun spanning, en zonneparken. © OpenStreetMap-bijdragers, ODbL."""
    lijn, zon = defaultdict(list), []
    for p, g in feats("osm/energie.geojson"):
        if p["soort"] in ("line", "cable") and p["spanning"]:
            kv = max(int(v) for v in str(p["spanning"]).split(";") if v.isdigit()) // 1000
            if kv >= 110:
                lijn[kv, p["soort"]] += lijnstukken(op_kaart(g))
        elif p["soort"] == "plant" and p["bron"] == "solar" and "Polygon" in g["type"]:
            v = op_kaart(g)
            zon.append([p["naam"] or "", round(v.area * (METER / 100) ** 2, 1), vlakken(v, 15 / METER)])
    bewaar("osm", {"bron": "© OpenStreetMap-bijdragers, Open Database License (ODbL)", "lijnen": [[kv, s, v] for (kv, s), v in sorted(lijn.items())], "zonneparken": [z for z in zon if z[2]]})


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
    for f in (opwek, laden, warmte, natuur, ruimte, net, osm, uitstoot):
        f()
