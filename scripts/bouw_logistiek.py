"""Laden logistiek: wagenpark per buurt (CBS rustplaatsen 2024), distributiecentra, truckparkings,
snelladers en hoofdwegen, alleen Drenthe.

Gebruik:
  py bouw_logistiek.py <rustplaatsen_deel1.xlsx> <rustplaatsen_deel2.xlsx> <distributioncenters2021NL_repo.gpkg>
                       <Truckparking_Parking_Table.xml> <charging_point_locations.geojson.gz>
                       <DF1_5_major_road_source.gpkg> <omgevingswarmte.gpkg> [data]
Schrijft data/logistiek.json. Benodigd: py -m pip install openpyxl geopandas pyogrio shapely pyproj

Koppeling CBS-buurtcodes 2024 -> buurten van de site (CBS 2025, sleutel gemeente|wijk|buurt):
  1. buurtnaam uit de WarmteAtlas-buurten (2014, met code) gelijk aan een buurtnaam in dezelfde gemeente;
  2. anders volgorde binnen de wijk, als het aantal buurten in de wijk gelijk is (codes oplopend = volgorde in geo.json);
  3. lukt dat niet, dan telt het voertuig alleen mee op wijk- of gemeenteniveau.
"""
import collections, gzip, json, re, sys
from pathlib import Path
import openpyxl, pyogrio
from shapely.geometry import Polygon, Point, shape
from shapely.ops import unary_union, transform

D1, D2, DCG, TPX, CPG, ROAD, OMG = sys.argv[1:8]
WEB = Path(sys.argv[8]) if len(sys.argv) > 8 else Path(__file__).resolve().parent.parent / "data"
minx, maxy, cx, K = 6.11982, 53.20382, 0.6030964789214034, 17042.608828571065
ll2s = lambda lon, lat: ((lon - minx) * cx * K, (maxy - lat) * K)
def g2s(g): return transform(lambda x, y, z=None: ll2s(x, y), g)

def path2poly(p):
    polys = []
    for part in re.findall(r"M[^M]*", p):
        n = list(map(float, re.findall(r"-?\d+(?:\.\d+)?", part)))
        x, y = n[0], n[1]; pts = [(x, y)]
        for i in range(2, len(n) - 1, 2):
            x += n[i]; y += n[i + 1]; pts.append((x, y))
        if len(pts) >= 3: polys.append(Polygon(pts).buffer(0))
    return unary_union(polys)
def ring(c, close=True):
    c = [(round(a), round(b)) for a, b in c]
    c = [p for i, p in enumerate(c) if i == 0 or p != c[i - 1]]
    if len(c) < (4 if close else 2): return ""
    q = c[:-1] if close else c
    return f"M{q[0][0]} {q[0][1]}l" + " ".join(f"{b[0]-a[0]} {b[1]-a[1]}" for a, b in zip(q, q[1:])) + ("z" if close else "")
def polypath(g): return "".join(ring(p.exterior.coords) for p in getattr(g, "geoms", [g]) if p.geom_type == "Polygon")
def linepath(g): return "".join(ring(l.coords, False) for l in getattr(g, "geoms", [g]) if l.geom_type == "LineString")

GEO = json.load(open(WEB / "geo.json", encoding="utf-8"))
DR = unary_union([path2poly(p) for p in GEO["g"].values()]).buffer(0)
DRb = DR.buffer(600)  # ca. 4 km marge voor punten net over de grens
GM = {'Assen':'0106','Coevorden':'0109','Emmen':'0114','Hoogeveen':'0118','Meppel':'0119','Aa en Hunze':'1680','Borger-Odoorn':'1681','De Wolden':'1690','Noordenveld':'1699','Westerveld':'1701','Tynaarlo':'1730','Midden-Drenthe':'1731'}
GMn = {v: k for k, v in GM.items()}

# ---------- CBS-tabellen ----------
def val(v):
    if v is None: return None
    if isinstance(v, (int, float)): return float(v)
    s = str(v); m = re.match(r"\[(\d+),\s*(\d+)\]", s)
    if m: return (int(m[1]) + int(m[2])) / 2
    m = re.match(r"(\d+) tot (\d+)", s)          # "1 tot 11" = 1 t/m 10: midden van de klasse
    if m: return (int(m[1]) + int(m[2]) - 1) / 2
    return None
def rows(f, sh):
    for r in openpyxl.load_workbook(f, read_only=True)[sh].iter_rows(values_only=True):
        if len(r) > 2 and r[2] and str(r[2]).startswith("BU"):
            cs = re.findall(r"BU\d{8}", str(r[2]))
            if cs and cs[0][2:6] in GMn: yield cs, r
T1 = list(rows(D2, "Tabel 1")); T11 = list(rows(D1, "Tabel 11"))
codes = sorted({c for cs, _ in T1 + T11 for c in cs} | {c for cs, _ in rows(D1, "Tabel 10") for c in cs})

# ---------- koppeling codes -> buurten site ----------
low = lambda s: re.sub(r"\s+", " ", str(s).strip().lower())
site = collections.defaultdict(list)
for g in GM:  # wijknummer uit de naam, anders volgorde van de wijken
    ks = [k for k in GEO["b"] if k.split("|")[0] == g]
    if all(re.match(r"Wijke?\s+\d+", k.split("|")[1]) for k in ks):
        for k in ks: site[(GM[g], re.match(r"Wijke?\s+(\d+)", k.split("|")[1])[1])].append(k)
    else:
        wl = list(dict.fromkeys(k.split("|")[1] for k in ks))
        wc = sorted({c[6:8] for c in codes if c[2:6] == GM[g]})
        if len(wl) == len(wc):
            for k in ks: site[(GM[g], wc[wl.index(k.split("|")[1])])].append(k)
        else: print("LET OP: wijken niet te koppelen voor", g, len(wl), len(wc))
dc_ = collections.defaultdict(list)
for c in codes: dc_[(c[2:6], c[6:8])].append(c)
ob = pyogrio.read_dataframe(OMG, layer="omgevingswarmte_buurt", where="provincie='Drenthe'", read_geometry=False)
n14 = dict(zip(ob.cbs_buurtcode_1, ob.buurtnaam))
byname = collections.defaultdict(list)
for k in GEO["b"]: byname[(GM[k.split("|")[0]], low(k.split("|")[2]))].append(k)
wkey = {key: ks[0].split("|")[0] + "|" + ks[0].split("|")[1] for key, ks in site.items()}
M = {}
for c in codes:
    if c in n14:
        L = [k for k in byname.get((c[2:6], low(n14[c])), []) if k in site.get((c[2:6], c[6:8]), [])] or byname.get((c[2:6], low(n14[c])), [])
        if len(L) == 1: M[c] = L[0]
for key, ks in site.items():
    cs = dc_.get(key, [])
    if len(ks) == len(cs):
        for k, c in zip(ks, cs):
            if c not in M and k not in M.values(): M[c] = k
print("codes", len(codes), "gekoppeld aan buurt", len(M))

# ---------- voertuigen optellen ----------
F = ["vr", "va", "tr", "be"]
B = collections.defaultdict(lambda: [0.0] * 4); W = collections.defaultdict(lambda: [0.0] * 4); Gm = collections.defaultdict(lambda: [0.0] * 4)
def add(cs, i, v):
    if not v: return
    for c in cs:
        part = v / len(cs); g = GMn[c[2:6]]; Gm[g][i] += part
        wk = M[c].rsplit("|", 1)[0] if c in M else wkey.get((c[2:6], c[6:8]))
        if wk: W[wk][i] += part
        if c in M: B[M[c]][i] += part
lost = [0.0] * 4; tot = [0.0] * 4
for cs, r in T1:
    for i, col in ((0, 3), (1, 5), (2, 7)):
        v = val(r[col]); add(cs, i, v); tot[i] += v or 0
        if v and not any(c in M for c in cs): lost[i] += v
for cs, r in T11:
    v = val(r[3]); add(cs, 3, v); tot[3] += v or 0
    if v and not any(c in M for c in cs): lost[3] += v
print("totaal Drenthe", [round(x) for x in tot], "niet op buurtniveau", [round(x) for x in lost])
rnd = lambda a: [round(x, 1) for x in a]

# ---------- distributiecentra (TU Delft / 4TU, LISA 2020) ----------
d = pyogrio.read_dataframe(DCG, layer="buildings2021NL", where="Province='Drenthe'").to_crs(4326)
FN = {"Transport and logistic services": "t", "Trade, Import, Export": "h", "Logistic co-activity": "m"}
dcs = []
for r in d.itertuples():
    if r.Function not in FN: continue  # XXL-retail (winkels op bedrijventerreinen) weggelaten
    g = g2s(r.geometry).simplify(1.5)
    c = g.representative_point()
    dcs.append([round(c.x), round(c.y), round(r.Footprint), FN[r.Function], int(r.Constr_yea or 0), r.Name or "", polypath(g)])
print("distributiecentra", len(dcs))

# ---------- truckparkings (NDW) ----------
x = open(TPX, encoding="utf-8").read(); tps = []
for rec in re.findall(r"<parkingRecord .*?</parkingRecord>", x, re.S):
    nm = re.search(r"<parkingName><values><value[^>]*>(.*?)</value>", rec)
    la = re.search(r"<latitude>([\d.]+)</latitude>", rec); lo = re.search(r"<longitude>([\d.]+)</longitude>", rec)
    cap = re.search(r"<parkingNumberOfSpaces>(\d+)</parkingNumberOfSpaces>", rec)
    if not (la and lo): continue
    px, py = ll2s(float(lo[1]), float(la[1]))
    if DRb.contains(Point(px, py)):
        tps.append([round(px), round(py), nm[1] if nm else "Truckparking", int(cap[1]) if cap else None, "electricChargingStation" in rec])
print("truckparkings", len(tps))

# ---------- snelladers (NDW, >= 50 kW) ----------
cp = json.load(gzip.open(CPG)); cps = {}
for f in cp["features"]:
    lon, lat = f["geometry"]["coordinates"][:2]
    if not (6.0 < lon < 7.3 and 52.5 < lat < 53.3): continue
    px, py = ll2s(lon, lat)
    if not DRb.contains(Point(px, py)): continue
    av = f["properties"].get("availabilities") or []
    pw = max([a.get("power_max") or 0 for a in av] or [0]) / 1000
    if pw < 50: continue
    n = sum(a.get("total") or 0 for a in av)
    k = (round(px / 15), round(py / 15))  # zelfde plek samenvoegen
    o = cps.setdefault(k, [round(px), round(py), 0, 0, f["properties"].get("operator_name") or ""])
    o[2] = max(o[2], round(pw)); o[3] += n
print("snellaadlocaties", len(cps))

# ---------- hoofdwegen (geluidbron hoofdwegen, IenW 2023) ----------
rd = pyogrio.read_dataframe(ROAD, layer="MajorRoadSource", bbox=(4000000, 3250000, 4200000, 3400000)).to_crs(4326)
ways = collections.defaultdict(list)
for r in rd.itertuples():
    g = g2s(r.geometry)
    if not g.intersects(DRb): continue
    g = g.intersection(DRb)
    ways[(r.roadNationalCode or r.roadName_localName or "?", int(round((r.annualTrafficFlow or 0) / 365 / 2000)) * 2000)].append(g)
wg = []
for (nm, f), gs in ways.items():
    p = linepath(unary_union(gs).simplify(6))
    if p and f >= 4000: wg.append([nm, f, p])
wg.sort(key=lambda w: w[1])
print("wegvakken", len(wg))

# ---------- elektrisch nu ----------
evb = {GMn[re.search(r"GM(\d{4})", str(r[2]))[1]]: val(r[3]) for r in openpyxl.load_workbook(D2, read_only=True)["Tabel 5"].iter_rows(values_only=True)
       if len(r) > 3 and r[2] and re.fullmatch(r"GM\d{4}", str(r[2])) and str(r[2])[2:] in GMn}

out = {"b": {k: rnd(v) for k, v in B.items()}, "w": {k: rnd(v) for k, v in W.items()}, "g": {k: rnd(v) for k, v in Gm.items()},
       "tot": rnd(tot), "lost": rnd(lost), "dc": dcs, "tp": tps, "cp": list(cps.values()), "wg": wg, "evb": evb,
       "bron": "CBS Rustplaatsen bedrijfsvoertuigen 2024 (deel 1 en 2); TU Delft Dutch Distribution Centres 2021; NDW; IenW Geluidbronnen hoofdwegen 2023"}
(WEB / "logistiek.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print("logistiek.json", round((WEB / "logistiek.json").stat().st_size / 1024), "KB")
