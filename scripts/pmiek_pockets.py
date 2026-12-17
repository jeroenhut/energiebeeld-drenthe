"""Pocketindeling van het pMIEK 2.0 (provincie Drenthe, 2025) per gemeente, voor de kaartlaag 'Pocket'.

Bron: pMIEK 2.0, figuur 5 (pocketstructuur) en de uitvoeringsagenda pMIEK, figuur 5 (energieclusters).
Een pocket is een deelnet van het hoogspanningsnet dat vanuit één station wordt gevoed; het pMIEK
deelt de gemeenten in vier pockets (energieclusters) A tot en met D in. Dit is een schematische indeling
op gemeenteniveau, geen netgrens.

Los te draaien om data/opwek.json bij te werken:  python scripts/pmiek_pockets.py [data]
bouw_opwek.py gebruikt dezelfde functie.
"""
import json
import re
import sys
from pathlib import Path

from shapely.geometry import Polygon
from shapely.ops import unary_union

POCKETS = {
    "Pocket A": ["Assen", "Midden-Drenthe", "Noordenveld", "Tynaarlo"],
    "Pocket B": ["Aa en Hunze", "Borger-Odoorn"],
    "Pocket C": ["Coevorden", "Emmen"],
    "Pocket D": ["De Wolden", "Hoogeveen", "Meppel", "Westerveld"],
}
JAAR = "pmiek"


def path2poly(p):
    polys = []
    for sub in re.findall(r"M[^M]+", p):
        n = list(map(float, re.findall(r"-?\d+\.?\d*", sub)))
        x, y = n[0], n[1]
        pts = [(x, y)]
        for i in range(2, len(n) - 1, 2):
            x += n[i]
            y += n[i + 1]
            pts.append((x, y))
        if len(pts) > 2:
            polys.append(Polygon(pts).buffer(0))
    return unary_union(polys)


def svg(geom):
    s = ""
    for p in (geom.geoms if hasattr(geom, "geoms") else [geom]):
        if p.is_empty or p.area < 2000:
            continue
        for rg in [p.exterior, *p.interiors]:
            c = list(rg.coords)[:-1]
            if len(c) >= 3:
                s += "M" + " L".join(f"{round(x)} {round(y)}" for x, y in c) + "Z"
    return s


def pockets(geo):
    """Geeft (dn, dnb): dn = {'pmiek': [[naam, svg-pad, middelpunt, aandeel], ...]}, dnb = {buurt: [naam]}."""
    gp = {k: path2poly(p) for k, p in geo["g"].items()}
    drenthe = unary_union(list(gp.values())).area
    lst, per_gem = [], {}
    for nm, gems in POCKETS.items():
        g = unary_union([gp[x] for x in gems]).buffer(1).buffer(-1).simplify(10)
        pt = g.representative_point()
        lst.append([nm, svg(g), [round(pt.x), round(pt.y)], round(g.area / drenthe, 3)])
        for x in gems:
            per_gem[x] = nm
    lst.sort(key=lambda r: r[0])
    dnb = {k: [per_gem.get(k.split("|")[0])] for k in geo["b"] if k.count("|") == 2}
    return {JAAR: lst}, dnb


if __name__ == "__main__":
    web = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent / "data"
    geo = json.loads((web / "geo.json").read_text(encoding="utf-8"))
    op = json.loads((web / "opwek.json").read_text(encoding="utf-8"))
    op["dn"], op["dnb"] = pockets(geo)
    op.pop("nd", None)
    op["dn_bron"] = "pMIEK 2.0 (provincie Drenthe, 2025), pocketstructuur per gemeente"
    (web / "opwek.json").write_text(json.dumps(op, ensure_ascii=False, separators=(",", ":"), allow_nan=False), encoding="utf-8")
    print("opwek.json bijgewerkt:", [(r[0], r[3]) for r in op["dn"][JAAR]])
