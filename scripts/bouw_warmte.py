"""Warmtepotentie (RVO WarmteAtlas, via PDOK) voor de website: alleen Drenthe.

Gebruik:  py bouw_warmte.py <bodemenergieopslag.gpkg> <omgevingswarmte.gpkg> <reststromen.gpkg> [data]
Schrijft data/warmte.json. Benodigd: py -m pip install geopandas pyogrio shapely pyproj

Invoer (RVO, Potentiekaarten):
  bodemenergieopslag.gpkg  raster 250 m (als vlakken), potentie in GJ/ha per jaar:
                           os_koud_warm (open WKO), gs_warm / gs_koud (gesloten WKO, warmte/koude)
  omgevingswarmte.gpkg     buurten 2014: o.a. diepe geothermie 5500/7500 m (alle lagen bevatten dezelfde tabel)
  reststromen.gpkg         gemeenten 2014: biogas en biomassa (hout)
"""
import json, re, sys
from pathlib import Path
import geopandas as gpd, pyogrio
from pyproj import Transformer
from shapely.geometry import Polygon, MultiPolygon
from shapely.ops import unary_union, transform
from shapely import STRtree

BOD, OMG, REST = sys.argv[1:4]
WEB = Path(sys.argv[4]) if len(sys.argv) > 4 else Path(__file__).resolve().parent.parent / "data"

# kaartprojectie van de website (gelijk aan bouw_ibis.py / bouw_woningbouw.py)
minx, maxy, cx, K = 6.11982, 53.20382, 0.6030964789214034, 17042.608828571065
T = Transformer.from_crs(28992, 4326, always_xy=True)
def rd2site(g):
    def f(x, y, z=None):
        lon, lat = T.transform(x, y)
        return (lon - minx) * cx * K, (maxy - lat) * K
    return transform(f, g)

def path2poly(p):
    polys = []
    for part in re.findall(r"M[^M]*", p):
        n = list(map(float, re.findall(r"-?\d+(?:\.\d+)?", part)))
        x, y = n[0], n[1]; pts = [(x, y)]
        for i in range(2, len(n) - 1, 2):
            x += n[i]; y += n[i + 1]; pts.append((x, y))
        if len(pts) >= 3: polys.append(Polygon(pts).buffer(0))
    return unary_union(polys)

def ring(c):
    c = [(round(a), round(b)) for a, b in c]
    c = [p for i, p in enumerate(c) if i == 0 or p != c[i - 1]]
    if len(c) < 4: return ""
    return f"M{c[0][0]} {c[0][1]}l" + " ".join(f"{b[0]-a[0]} {b[1]-a[1]}" for a, b in zip(c, c[1:-1])) + "z"

def topath(g):  # met gaten; tekenen met fill-rule="evenodd"
    out = []
    for p in getattr(g, "geoms", [g]):
        if p.geom_type != "Polygon" or p.is_empty: continue
        out.append(ring(p.exterior.coords)); out += [ring(i.coords) for i in p.interiors]
    return "".join(out)

GEO = json.load(open(WEB / "geo.json", encoding="utf-8"))
gem = {k: path2poly(v) for k, v in GEO["g"].items()}
DR = unary_union(list(gem.values())).buffer(0)
DRrd_bbox = None

def drenthe(gdf):
    """Alleen objecten die Drenthe raken, omgezet naar websitecoördinaten en bijgeknipt."""
    gdf = gdf.to_crs(4326)
    bx = (minx - .05, 52.55, 7.15, maxy + .05)
    gdf = gdf.cx[bx[0]:bx[2], bx[1]:bx[3]].copy()
    gdf["geometry"] = [transform(lambda x, y, z=None: ((x - minx) * cx * K, (maxy - y) * K), g) for g in gdf.geometry]
    gdf = gdf[gdf.intersects(DR)].copy()
    gdf["geometry"] = gdf.intersection(DR)
    return gdf[~gdf.is_empty]

# ---------- raster bodemenergie ----------
LAY = {"ow": "os_koud_warm", "gw": "gs_warm", "gk": "gs_koud"}
grid, gidx = {}, {}
for k, l in LAY.items():
    d = drenthe(pyogrio.read_dataframe(BOD, layer=l))
    cls = {}
    for c, sub in d.groupby("gridcode"):
        u = unary_union(list(sub.geometry)).buffer(0)
        if u.area > 50: cls[int(c)] = u
    grid[k] = [[c, topath(u.simplify(2.5).buffer(0))] for c, u in sorted(cls.items())]
    gidx[k] = cls
    print(k, LAY[k], len(d), "vlakken ->", {c: round(u.area) for c, u in cls.items()})

# ---------- buurten 2014: diepe geothermie ----------
ob = drenthe(pyogrio.read_dataframe(OMG, layer="omgevingswarmte_buurt", where="provincie='Drenthe'"))
geo_src = [(g, r.potentieel_diepe_geothermie_5500m, r.potentieel_diepe_geothermie_7500m) for g, r in zip(ob.geometry, ob.itertuples())]

def wmean(area_poly, src):
    """Oppervlaktegewogen gemiddelde van [(klasse, vlak)]."""
    tot = s = 0.0
    for v, g in src:
        a = area_poly.intersection(g).area
        if a > 0: tot += a; s += a * v
    return (s / tot, tot / area_poly.area) if tot else (None, 0)

def stats(poly):
    out = []
    for k in ("ow", "gw", "gk"):
        m, cov = wmean(poly, [(c, u) for c, u in gidx[k].items()])
        out.append(None if m is None or cov < .3 else round(m))
    for i in (1, 2):
        m, cov = wmean(poly, [(t[i], t[0]) for t in geo_src if t[i] is not None and t[i] >= 0])
        out.append(None if m is None or cov < .3 else round(m / 10) * 10)
    return out

res = {"b": {}, "w": {}, "g": {}}
for lv, key in (("b", "b"), ("w", "w_"), ("g", "g")):
    for k, p in GEO[key].items():
        res[lv][k] = stats(path2poly(p))
    print(lv, len(res[lv]))

# ---------- gemeenten 2014: biogas, biomassa, geothermie-kans glastuinbouw ----------
rs = pyogrio.read_dataframe(REST, where="provincie='Drenthe'", read_geometry=False)
og = pyogrio.read_dataframe(OMG, layer="omgevingswarmte_gemeente", where="provincie='Drenthe'", read_geometry=False)
zone = dict(zip(og.gemeentenaam, og.kansen_gebruik_geothermie_glastuinbouw))
r1 = lambda v: None if v is None or v < 0 else round(float(v), 1)
gm = {}
for r in rs.itertuples():
    bg = [r1(r.potentieel_biogas_restafval_akkerbouw), r1(r.potentieel_biogas_vloeibaar_mest), r1(r.potentieel_biogas_gft)]
    bm = [r1(r.potentieel_biomassa_huishoudelijke_snoeiafval), r1(r.potentieel_biomassa_hout_uit_bos)]
    z = re.sub(r"\s+", " ", str(zone.get(r.gemeentenaam, "") or "")).strip()
    gm[r.gemeentenaam] = {"bg": bg, "bm": bm, "z": z}   # totalen zelf optellen: bronkolom 'totaal' is soms 0
missing = set(GEO["g"]) - set(gm)
if missing: print("LET OP: geen reststromen voor", missing)

out = {"bron": "RVO Potentiekaarten (WarmteAtlas), via PDOK; peiljaar gebiedsindeling 2014",
       "eenheid": "GJ per hectare per jaar", "grid": grid, **res, "gm": gm}
(WEB / "warmte.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print("warmte.json", round((WEB / "warmte.json").stat().st_size / 1024), "KB")
