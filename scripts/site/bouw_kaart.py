"""Bouwt data/kaart.json: de vorm van elke buurt voor de 3D-kaart.

Bron: CBS Wijk- en Buurtkaart 2025 (bronnen/cbs/buurtgrenzen-2025.geojson). De grenzen worden samen
vereenvoudigd, zodat buurten precies op elkaar blijven aansluiten. Elke ring staat er als getallenrij in:
eerst x en y, daarna de stappen naar het volgende punt.
"""
import shapely
from shapely.geometry import shape
from shapely.ops import transform

from gemeen import METER, indeling, naar_kaart, schrijf

TOLERANTIE = 28 / METER                        # meter


def ring(coords):
    p = [(round(x), round(y)) for x, y in coords]
    uit = [p[0]]
    for q in p[1:]:
        if q != uit[-1]:
            uit.append(q)
    if uit[0] == uit[-1]:
        uit.pop()
    if len(uit) < 3:
        return None
    plat = [*uit[0]]
    for a, b in zip(uit, uit[1:]):
        plat += [b[0] - a[0], b[1] - a[1]]
    return plat


def main():
    buurten = [x for x in indeling() if x["soort"] == "buurt"]
    vormen = [transform(lambda x, y, z=None: naar_kaart(x, y), shape(b["vorm"])).buffer(0) for b in buurten]
    vormen = shapely.coverage_simplify(vormen, TOLERANTIE)
    ringen = []
    for b, v in zip(buurten, vormen):
        delen = sorted(getattr(v, "geoms", [v]), key=lambda d: -d.area)
        # Heel kleine losse stukjes vallen weg, het grootste vlak blijft altijd.
        delen = [d for i, d in enumerate(delen) if i == 0 or d.area * METER ** 2 > 20_000]
        r = [ring(x.coords) for d in delen for x in (d.exterior, *d.interiors)]
        r = [x for x in r if x]
        if not r:
            raise SystemExit(f"buurt zonder vorm: {b['id']}")
        ringen.append(r)
    print("punten:", sum(len(x) // 2 for r in ringen for x in r), "| buurten:", len(ringen))
    schrijf("kaart.json", {"b": 10000, "h": 10083, "ringen": ringen})


if __name__ == "__main__":
    main()
