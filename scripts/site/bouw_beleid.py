"""Maakt data/beleid.json en data/lagen/plekken.json.

beleid.json   wat provincie en gemeenten in hun visies over wind, zon en warmte zeggen, en welke regels van Europa, Rijk en
              provincie gelden. Samengevat uit openbare stukken; de bron staat bij elke uitspraak (bronnen/eigen/visies.json
              en regels.json).
plekken.json  punten waar het scenario op de kaart extra windmolens en zonnevelden mag tekenen. Dat zijn geen voorstellen:
              het is een raster van 500 meter, buiten natuur, erfgoed en bebouwing, waaruit punten met genoeg tussenruimte
              zijn gekozen. Per punt staat erbij hoeveel stroom er in de buurt gebruikt wordt.
"""
import json
import math

import numpy as np
import shapely

from bouw_lagen import bewaar, drenthe, feats, natuur_vlakken, op_kaart, waardevol
from gemeen import DATA, METER, indeling, lees, schrijf

STAP = 500 / METER
GROEP = 4                                   # windmolens in een rij, want de provincie wil herkenbare groepen
WIND, ZON = (34, 2600), (170, 1300)         # hoogstens zoveel groepen of velden, en de afstand ertussen in meters
BEREIK = 5000 / METER                       # gebruik binnen vijf kilometer telt als dichtbij
SOORTEN = ("wind", "zon", "warmte", "kern")


def beleid():
    v, r = lees("bronnen/eigen/visies.json"), lees("bronnen/eigen/regels.json")
    namen = {b["naam"] for b in indeling() if b["soort"] == "gemeente"}
    if set(v["gemeenten"]) != namen:
        raise SystemExit(f"visies.json: andere gemeenten dan de kaart: {set(v['gemeenten']) ^ namen}")
    for naam, x in [("provincie", v["provincie"]), *v["gemeenten"].items()]:
        for s in SOORTEN:
            for nr in x.get(s, {}).get("bron", []):
                if nr >= len(x["stukken"]):
                    raise SystemExit(f"visies.json: {naam}, {s} verwijst naar een stuk dat er niet is")
    schrijf("beleid.json", {"peil": v["peil"], "provincie": v["provincie"], "gemeenten": v["gemeenten"], "res": v["res"], "regels": r["regels"], "stikstof": r["stikstof"]})


def vrij_land(buurten, hh):
    """Alles waar op deze kaart geen molen of zonneveld getekend mag worden, als één vlak om te vermijden."""
    dicht = [b["g"] for b, h in zip(buurten, hh) if h / b["ha"] > .45]
    molens = shapely.union_all([op_kaart(g).buffer(450 / METER) for _, g in feats("rivm/windturbines.geojson")])
    parken = [shapely.Polygon([(r[i], r[i + 1]) for i in range(0, len(r), 2)]).buffer(150 / METER) for _, _, vl in lees("data/lagen/osm.json")["zonneparken"] for r in vl[:1] if len(r) > 6]
    erf = shapely.union_all([v for _, s, v in waardevol() if s in ("wereld", "rand", "gezicht")]).buffer(300 / METER)
    n2k, nnn = natuur_vlakken()
    return shapely.union_all([shapely.union_all(dicht).buffer(500 / METER), molens, *parken, erf, n2k.buffer(500 / METER), nnn], grid_size=.01)


def uitdunnen(kandidaten, aantal, afstand):
    """Steeds het punt dat het verst van de vorige ligt, zodat de punten over heel Drenthe verdeeld zijn.

    Een kandidaat begint met zijn plaats in halve rasterstappen. Met hele getallen wint bij gelijke afstand overal hetzelfde punt;
    met kommagetallen hangt dat af van de processor.
    """
    p, uit = np.array([k[:2] for k in kandidaten], np.int64), []
    ver, nu = np.full(len(p), np.iinfo(np.int64).max), int(np.argmin(p.sum(axis=1)))
    while len(uit) < aantal and ver[nu] >= (afstand / 250) ** 2:
        uit.append(kandidaten[nu])
        ver = np.minimum(ver, ((p - p[nu]) ** 2).sum(axis=1))
        nu = int(np.argmax(ver))
    return uit


def plekken():
    g = lees("data/gebied.json")
    eerste, hh, af = g["eerste"] if "eerste" in g else len(g["gebieden"]) - 679, g["w"]["hh"], g["w"]["af"]
    buurten = [{"ha": b["ha"], "g": op_kaart(b["vorm"])} for b in indeling() if b["soort"] == "buurt"]
    hh, af = [x or 0 for x in hh[eerste:]], np.array([x or 0 for x in af[eerste:]], float)
    midden = np.array([[b["g"].representative_point().x, b["g"].representative_point().y] for b in buurten])
    mag, boom = drenthe().buffer(-300 / METER).difference(vrij_land(buurten, hh)), shapely.STRtree([b["g"] for b in buurten])
    shapely.prepare(mag)
    x0, y0, x1, y1 = (round(v) for v in mag.bounds)
    raster = {(i, j) for i in range(math.ceil((x1 - x0) / STAP)) for j in range(math.ceil((y1 - y0) / STAP)) if mag.contains(shapely.Point(x0 + i * STAP, y0 + j * STAP))}

    def plek(i, j):
        x, y = x0 + i * STAP, y0 + j * STAP
        b = next(int(n) for n in boom.query(shapely.Point(x, y), predicate="intersects"))
        return [round(x), round(y), b, round(float(af[np.hypot(*(midden - (x, y)).T) < BEREIK].sum() / 1000))]          # GWh per jaar binnen vijf kilometer

    rijen = []
    for i, j in sorted(raster):
        for a, b in ((1, 0), (0, 1), (1, 1)):
            rij = [(i + a * n, j + b * n) for n in range(GROEP)]
            if raster.issuperset(rij):
                rijen.append((2 * i + 3 * a, 2 * j + 3 * b, rij))
                break
    groepen = uitdunnen(rijen, *WIND)
    bezet = {(i + a, j + b) for *_, rij in groepen for i, j in rij for a in (-1, 0, 1) for b in (-1, 0, 1)}
    velden = uitdunnen([(2 * i, 2 * j, (i, j)) for i, j in sorted(raster - bezet)], *ZON)
    bewaar("plekken", {"wind": [[plek(*c) for c in rij] for *_, rij in groepen], "zon": [plek(*c) for *_, c in velden]})
    print(f"{len(groepen)} groepen van {GROEP} windmolens en {len(velden)} zonnevelden")


if __name__ == "__main__":
    beleid()
    plekken()
