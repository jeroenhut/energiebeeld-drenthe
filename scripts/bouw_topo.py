"""Bouwt data/topo.json uit EnergieTopo (TOP10NL, Kadaster via WarmteAtlas): zonneparken, windturbineparken,
elektriciteitscentrales en transformatorstations in Drenthe, als vlakken in site-coordinaten.
Koppelt daarna RES-projecten zon op veld en wind (in bedrijf of in aanbouw) aan het dichtstbijzijnde
TOP10NL-vlak van dezelfde soort binnen 5 km (en zelfde gemeente) en schrijft die locatie terug in opwek.json.

Gebruik (na bouw_opwek.py):
  py bouw_topo.py <EnergieTopo.json> [website/data]
Let op: TOP10NL-objecten hebben een bronactualiteit van 2016-2022; nieuwere parken ontbreken.
"""
import json, re, sys, math
from pathlib import Path
from pyproj import Transformer
from shapely.geometry import shape, Polygon, MultiPolygon, Point
from shapely.ops import unary_union, transform as shp_transform

SRC = Path(sys.argv[1])
WEB = Path(sys.argv[2]) if len(sys.argv) > 2 else Path(__file__).resolve().parent.parent / "site" / "data"
minx, maxy, cx, K = 6.11982, 53.20382, 0.6030964789214034, 17042.608828571065
TR = Transformer.from_crs(28992, 4326, always_xy=True)
KM = 153.4  # site-eenheden per km

def to_site_xy(x, y, z=None):
    lon, lat = TR.transform(x, y)
    return ((lon - minx) * cx * K, (maxy - lat) * K)

def path2poly(p):
    polys = []
    for sub in re.findall(r"M[^M]+", p):
        n = list(map(float, re.findall(r"-?\d+\.?\d*", sub)))
        x, y = n[0], n[1]; pts = [(x, y)]
        for i in range(2, len(n) - 1, 2):
            x += n[i]; y += n[i + 1]; pts.append((x, y))
        if len(pts) >= 3: polys.append(Polygon(pts).buffer(0))
    return unary_union(polys)

GEO = json.loads((WEB / "geo.json").read_text(encoding="utf-8"))
GEM = {g: path2poly(p) for g, p in GEO["g"].items()}
DR = unary_union(list(GEM.values())).buffer(150)

def svg(geom):
    s = ""
    for p in (geom.geoms if hasattr(geom, "geoms") else [geom]):
        c = list(p.exterior.coords)[:-1]
        if len(c) < 3: continue
        s += "M" + " L".join(f"{round(x)} {round(y)}" for x, y in c) + "Z"
    return s

TYP = {"zonnepark": "z", "windturbinepark": "w", "elektriciteitscentrale": "c", "transformatorstation": "t"}
src = json.loads(SRC.read_text(encoding="utf-8"))
out = []
for f in src["features"]:
    t = TYP.get(f["properties"].get("type"))
    if not t: continue
    g = shape(f["geometry"])
    b = g.bounds
    if b[2] < 195000 or b[0] > 275000 or b[3] < 500000 or b[1] > 585000: continue
    gs = shp_transform(to_site_xy, g)
    c = gs.centroid
    if not DR.contains(c): continue
    gem = next((n for n, p in GEM.items() if p.contains(c)), None)
    ha = round(f["properties"].get("opp_m2", 0) / 10000, 1)
    jaar = str(f["properties"].get("bronactualiteit", ""))[:4]
    out.append([t, svg(gs.simplify(2)), [round(c.x), round(c.y)], ha, jaar, gem])
print({t: sum(1 for o in out if o[0] == t) for t in TYP.values()})

# ---- RES-projecten koppelen ----
op_p = WEB / "opwek.json"
OP = json.loads(op_p.read_text(encoding="utf-8"))
used, n = set(), 0
cand = []
for i, p in enumerate(OP["pj"]):
    if p[1] not in ("z", "w") or p[2] not in ("h", "b") or not p[7]: continue
    for j, o in enumerate(out):
        if o[0] != p[1] or (o[5] and o[5] != p[3]): continue
        d = math.dist(p[7], o[2]) / KM
        if d > 5: continue
        sc = d
        if p[1] == "z" and p[4]:
            sc += abs(math.log(max(o[3], .1) / max(p[4] * 1.2, .1)))  # ~1,2 ha per MW
        cand.append((sc, i, j))
mt = {}
for sc, i, j in sorted(cand):
    if i in mt or j in used: continue
    mt[i] = j; used.add(j)
for i, j in mt.items():
    p = OP["pj"][i]
    p[7] = out[j][2]
    if not str(p[8]).startswith("t"): p[8] = "t" + str(p[8])
    n += 1
print("RES-projecten aan TOP10NL-vlak gekoppeld:", n, "van", sum(1 for p in OP["pj"] if p[1] in ("z", "w") and p[2] in ("h", "b")))
op_p.write_text(json.dumps(OP, ensure_ascii=False, separators=(",", ":"), allow_nan=False), encoding="utf-8")
(WEB / "topo.json").write_text(json.dumps({"bron": "TOP10NL (Kadaster), via WarmteAtlas EnergieTopo", "t": [o[:5] for o in out], "rp": {str(i): j for i, j in mt.items()}}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print("topo.json", (WEB / "topo.json").stat().st_size)
