# Bouwt data/woningbouw.json: woningbouwplannen in Drenthe (Nationale Woningbouwkaart, planniveau)
# gekoppeld aan de CBS-buurten van de website, zodat ze naast de energieprofielen en de Capaciteitskaart passen.
# Draaien met:  py bouw_woningbouw.py <planniveau.xlsx> <projecten-shapes.geojson> [data]
#   planniveau.xlsx           export 'Planniveau' van nationalewoningbouwkaart.nl (alle provincies, blad 1)
#   projecten-shapes.geojson  plangrenzen van de openbare plannen met locatie (zelfde peilmoment)
# Benodigd:     py -m pip install openpyxl shapely
# Koppeling: plan in de xlsx <-> geometrie via (gemeente, plannaam); buurten via overlap met de buurtgrenzen
# uit data/geo.json (dezelfde kaartcoordinaten als de rest van de site).
import json, math, re, sys
from pathlib import Path
import openpyxl
from shapely.geometry import shape, Polygon, MultiPolygon
from shapely.ops import transform, unary_union
from shapely.strtree import STRtree

XLSX, GJ = sys.argv[1], sys.argv[2]
WEB = Path(sys.argv[3]) if len(sys.argv) > 3 else Path(__file__).resolve().parent.parent / "data"

# kaartprojectie van de website (gelijk aan bouw_ibis.py)
minx, maxy, cx, K = 6.11982, 53.20382, 0.6030964789214034, 17042.608828571065
fx = lambda lon, lat: ((lon - minx) * cx * K, (maxy - lat) * K)

def path2poly(p):
    """SVG-pad uit geo.json ('M x y l dx dy ... z', meerdere delen) -> shapely-vlak."""
    polys = []
    for part in re.findall(r"M[^M]*", p):
        n = list(map(float, re.findall(r"-?\d+(?:\.\d+)?", part)))
        x, y = n[0], n[1]; pts = [(x, y)]
        for i in range(2, len(n) - 1, 2):
            x += n[i]; y += n[i + 1]; pts.append((x, y))
        if len(pts) >= 3: polys.append(Polygon(pts).buffer(0))
    return unary_union(polys)

def topath(g):
    out = []
    for p in getattr(g, "geoms", [g]):
        c = [(round(a), round(b)) for a, b in p.exterior.coords]
        s = f"M{c[0][0]} {c[0][1]}" + "l" + " ".join(f"{b[0]-a[0]} {b[1]-a[1]}" for a, b in zip(c, c[1:])) + "z"
        out.append(s)
    return "".join(out)

GEO = json.load(open(WEB / "geo.json", encoding="utf-8"))
bkeys = list(GEO["b"]); bgeo = [path2poly(GEO["b"][k]) for k in bkeys]; tree = STRtree(bgeo)

# ---------- plannen (xlsx) ----------
wb = openpyxl.load_workbook(XLSX, read_only=True, data_only=True)
rows = list(wb.worksheets[0].iter_rows(values_only=True))
H = rows[1]; R = [dict(zip(H, r)) for r in rows[2:] if r and r[0] and r[2] == "Drenthe"]
peil = R[0]["Peilmoment"] if R else ""
iv = lambda v: int(v or 0)

# ---------- geometrie (geojson) ----------
GJD = json.load(open(GJ, encoding="utf-8"))
geom = {}
for f in GJD["features"]:
    p = f["properties"]
    if p.get("provincie_naam") != "Drenthe" or not f.get("geometry"): continue
    geom[(p["gemeente_naam"], p["Plannaam"])] = (p.get("project_id"), shape(f["geometry"]))

# ---------- plannen zonder plangrens: zo laag mogelijk niveau via de naam ----------
norm = lambda s: re.sub(r"[^a-z0-9]", "", str(s).lower().replace("ë", "e").replace("é", "e"))
SKIP = {"centrum", "buitengebied", "dorp", "oost", "west", "noord", "zuid", "midden"}
wijken = {}
for k in bkeys:
    g_, w_, b_ = k.split("|")[:3]; wijken.setdefault((g_, w_), []).append(k)
def wnaam(w): return re.sub(r"^(Wijk|Wijke)\s+\d+\s+", "", w)
def locate(gem, naam):
    n = norm(naam); best = None
    for k in bkeys:
        g_, w_, b_ = k.split("|")[:3]
        if g_ != gem: continue
        rest = re.match(r"^(Verspreide huizen|Buitengebied|Verspreid gebied)\s+", b_); bn = norm(b_[rest.end():] if rest else b_)
        if len(bn) >= 4 and bn not in SKIP and bn in n and (best is None or len(bn) > best[0]):
            # 'Verspreide huizen X' is het buitengebied rond kern X: dan alleen de wijk, tenzij er een buurt X zelf is
            best = (len(bn), "wijk", g_ + "|" + w_) if rest else (len(bn), "buurt", k)
    if best and best[1] == "wijk":
        kern = [k for k in wijken[tuple(best[2].split("|"))] if norm(k.split("|")[2]) in n and len(norm(k.split("|")[2])) >= 4]
        if kern: best = (best[0], "buurt", kern[0])
    if best: return best[1:]
    for (g_, w_), ks in wijken.items():
        if g_ != gem: continue
        wn_ = norm(wnaam(w_))
        if len(wn_) >= 4 and wn_ not in SKIP and wn_ in n and (best is None or len(wn_) > best[0]): best = (len(wn_), "wijk", g_ + "|" + w_)
    return best[1:] if best else ("gemeente", gem)
def circ(x, y, r): return f"M{x-r} {y}a{r} {r} 0 1 0 {2*r} 0a{r} {r} 0 1 0 {-2*r} 0Z"

out, nogeo, seen = [], 0, {}
for i, r in enumerate(R):
    key = (r["Gemeente"], r["Plannaam"]); gid, g = geom.get(key, (None, None))
    d = dict(id=str(gid) if gid else f"x{i}", n=r["Plannaam"], gem=r["Gemeente"], st=r["Status"], hz=r["Hard of zacht"],
             bruto=iv(r["Bruto Plancapaciteit"]), netto=iv(r["Netto Plancapaciteit"]), sloop=iv(r["Sloop/Onttrekkingen"]),
             f=[iv(r["2026 t/m 2030"]), iv(r["2031 t/m 2035"]), iv(r["2036 t/m 2040"]), iv(r["2041 t/m 2045"])],
             eg=iv(r["Eengezins"]), mg=iv(r["Meergezins"]), tonb=iv(r["Woningtype onbekend"]), tijd=iv(r["Tijdelijke woningen"]),
             oud=sum(iv(r[c]) for c in H[18:22]),
             ps=[iv(r["Sociale huur"]), iv(r["Middenhuur"]), iv(r["Betaalbare koop"]), iv(r["Huur boven betaalbare huurgrens"]),
                 iv(r["Koop boven betaalbare koopgrens"]), iv(r["Huur onbekend"]) + iv(r["Koop onbekend"]) + iv(r["Huur en koop onbekend"])])
    if g is not None:
        lat = g.centroid.y; d["ha"] = round(g.area * 111320 * math.cos(math.radians(lat)) * 110574 / 1e4, 1)
        g = transform(lambda x, y, z=None: fx(x, y), g).buffer(0)
        ov = []
        for j in tree.query(g):
            a = bgeo[j].intersection(g).area
            if a > 0: ov.append((a, bkeys[j], a / bgeo[j].area))
        ov.sort(reverse=True); tot = sum(o[0] for o in ov) or 1
        d["b"] = [[k, round(a / tot, 2), round(sh, 3)] for a, k, sh in ov[:4] if a / tot >= .05]
        if not d["b"]:  # plan valt (net) buiten de buurtgrenzen: dichtstbijzijnde buurt
            j = min(range(len(bgeo)), key=lambda j: bgeo[j].distance(g)); d["b"] = [[bkeys[j], 1.0, 0.0]]
        c = g.representative_point(); d["c"] = [round(c.x), round(c.y)]
        d["p"] = topath(g.simplify(0.6, preserve_topology=True)); d["lv"] = "plan"
    else:
        nogeo += 1; lv, k = locate(r["Gemeente"], r["Plannaam"]); d["lv"] = lv
        if lv == "buurt":
            d["b"] = [[k, 1.0, 0.0]]; pt = bgeo[bkeys.index(k)].representative_point()
        elif lv == "wijk":
            d["wk"] = k; pt = unary_union([bgeo[bkeys.index(x)] for x in wijken[tuple(k.split("|"))]]).representative_point()
        else: pt = None
        if pt is not None:
            j = seen.get((round(pt.x), round(pt.y)), 0); seen[(round(pt.x), round(pt.y))] = j + 1   # plannen op hetzelfde punt iets uit elkaar
            ox, oy = (0, 0) if j == 0 else (round(110 * math.sqrt(j) * math.cos(j * 2.4)), round(110 * math.sqrt(j) * math.sin(j * 2.4)))
            rr = round(min(180, max(35, math.sqrt(max(d["netto"], 1)) * 5))); d["c"] = [round(pt.x) + ox, round(pt.y) + oy]; d["p"] = circ(d["c"][0], d["c"][1], rr)
    out.append(d)

json.dump(dict(peil=peil, bron="Nationale Woningbouwkaart (LMVW, ABF Research in opdracht van BZK)", t=out),
          open(WEB / "woningbouw.json", "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
import collections; print(collections.Counter(o["lv"] for o in out))
for o in out:
    if o["lv"] != "plan": print("  ", o["lv"], "|", o["gem"], "|", o["n"], "->", (o.get("b") or [[o.get("wk", "")]])[0][0])
print(len(out), "plannen;", len(out) - nogeo, "met locatie;", nogeo, "zonder;",
      sum(o["netto"] for o in out), "netto woningen;", round((WEB / "woningbouw.json").stat().st_size / 1024), "kB")
