"""Bouwt data/opwek.json: RES-projecten (opwek), biogaspotentie en deelnetten voor de site.

Gebruik:
  py bouw_opwek.py <RES_projecten.xlsx> <reststromen.gpkg> <map_met_deelnet_shapefiles> [website/data]

- RES-projecten: download projectenlijst RES Drenthe (tabbladen M1..M10, één per monitormoment).
  Geen geodata in de download: projecten worden op naam gekoppeld aan een dorp of buurt (indicatief).
  Projecten in voortraject en vergunningaanvraag zijn volgens het Begrippenkader RES niet openbaar:
  die gaan alleen opgeteld per gemeente mee, zonder naam en zonder locatie.
- Biogas: RVO Potentiekaarten (WarmteAtlas) laag reststromen, per gemeente (2014), GJ/ha * landoppervlak.
- Deelnetten: shapefiles Deelnetten 2025/2035/2045 en 'No Data geaggregeerde PC6 vlakken' (RD New),
  bijgeknipt tot Drenthe.
"""
import json, re, sys, glob, math
from pathlib import Path
import pandas as pd, pyogrio, geopandas as gpd
from shapely.geometry import Polygon, MultiPolygon, Point
from shapely.ops import unary_union

XLS, REST, DN = sys.argv[1], sys.argv[2], Path(sys.argv[3])
WEB = Path(sys.argv[4]) if len(sys.argv) > 4 else Path(__file__).resolve().parent.parent / "site" / "data"
minx, maxy, cx, K = 6.11982, 53.20382, 0.6030964789214034, 17042.608828571065
GEO = json.loads((WEB / "geo.json").read_text(encoding="utf-8"))
NET = json.loads((WEB / "net.json").read_text(encoding="utf-8"))

def path2poly(p):
    polys = []
    for sub in re.findall(r"M[^M]+", p):
        n = list(map(float, re.findall(r"-?\d+\.?\d*", sub)))
        x, y = n[0], n[1]; pts = [(x, y)]
        for i in range(2, len(n) - 1, 2):
            x += n[i]; y += n[i + 1]; pts.append((x, y))
        if len(pts) > 2: polys.append(Polygon(pts).buffer(0))
    return unary_union(polys)

BP = {k: path2poly(p) for k, p in GEO["b"].items()}
GP = {k: path2poly(p) for k, p in GEO["g"].items()}
DRENTHE = unary_union(list(GP.values())).buffer(0)
cen = lambda g: [round(g.representative_point().x), round(g.representative_point().y)]

# ---------------- plaatsnamen-index per gemeente ----------------
norm = lambda s: re.sub(r"[^a-z0-9]", "", s.lower().replace("ë", "e").replace("é", "e").replace("ï", "i"))
IDX = {}
for k in GEO["b"]:
    if k.count("|") != 2: continue
    g, w, b = k.split("|")
    d = IDX.setdefault(g, {})
    bn = re.sub(r"\s+Buitengebied( (Oost|West|Noord|Zuid))?$", "", re.sub(r"^(Verspreide huizen|Buitengebied)\s+", "", b))
    bn = re.sub(r"\s+(kern|Kern)$", "", bn)
    d.setdefault(norm(bn), {}).setdefault("vh" if bn != b and not b.endswith("ern") else "b", k)
    wn = re.sub(r"^Wijke? \d+\s+", "", w)
    d.setdefault(norm(wn), {}).setdefault("w", g + "|" + w)
STOP = {"zonnepark", "zonneweide", "zonnevelden", "zonneveld", "zonneveldje", "zonneakker", "drijvend", "windpark", "windturbine",
        "turbine", "erfmolen", "particulier", "energielandschap", "energietuin", "de", "het", "van", "bv", "b.v.", "maatschap",
        "projecten", "zon", "op", "dak", "land", "wind", "gemeente", "zoekgebied", "zov", "kleine", "agro", "energie", "energy"}
# handmatig: projecten zonder plaatsnaam in de naam (indicatief, op dorp/wijk)
HAND = {"Zonnepark Vloeivelden Hollandia": "Nieuw-Buinen", "Zonnepark Daalkampen": "Nieuw-Buinen",
        "Zonnepark Pottendijk": "Emmen", "Zonnepark Oranjepoort": "Emmen", "Zonnepark Lange Runde": "Emmen",
        "Energietuin Assen-Zuid": "Witten", "Zonnepark XXL TT Circuit Assen": "Witten",
        "Zonnepark Attero Wijster": "Wijster", "Zonnepark energiehub GZI Next": "Emmen",
        "Zonnepark Groningen Airport Eelde": "Eelde", "Drijvend zonnepark de Mussels": "Hijken",
        "Zonnepark Het Oosterveld": "Hoogeveen", "Zonnevelden Dwarspad-Dreef Coevorden": "Coevorden",
        "Zonnepark de Hulteweg": "Coevorden", "Turbine windpark Hulteweg": "Coevorden",
        "Turbine windpark Weijerswold": "Coevorden", "Turbine windpark Pottendijk": "Emmen",
        "Zonnepark Coevorderkanaal": "Coevorden", "Zonnepark Haarstdiek": "Dalen",
"Drijvend zonnepark Paardeweide": "Wapse",
        "Drijvend zonnepark Ubbena": "Ubbena", "Drijvend zonnepark zandwinplas Tynaarlo": "Tynaarlo",
        "Zonnepark Zuidvelde": "Zuidvelde", "Zonnepark Buinerhorn": "Buinen", "Zonnepark Drouwenerzon": "Drouwen",
        "Zonnepark De Dreef": "Borger", "Defensie": "Coevorden", "Windturbine Yard": "Coevorden",
        "Windturbine IAMS, Coevorden": "Coevorden", "Bril": "Coevorden",
        "Windpark De Drentse Monden en Oostermoer, deel Oostermoer": "Gasselterboerveen",
        "Windpark De Drentse Monden en Oostermoer, deel Drouwenermond/Eerste Exloërmond": "Drouwenermond",
        "Windpark De Drentse Monden en Oostermoer, deel Nieuw-Buinen": "Nieuw-Buinen",
        "Zonnepark Klaverblad A28/A37": "Hoogeveen", "Zonnepark A28 afslag Fluitenberg": "Fluitenberg"}

OPENBAAR = ["Zonneroute A37"]   # op verzoek Jeroen (dec 2026) wel tonen, hoewel in voortraject
LOGI = json.loads((WEB / "logistiek.json").read_text(encoding="utf-8"))
def langs_weg(gem, weg):
    pts = [(float(a), float(b)) for nm, _, p in LOGI["wg"] if nm == weg for a, b in
           [(q[0], q[1]) for q in [list(map(float, m)) for m in re.findall(r"M(-?\d+\.?\d*) (-?\d+\.?\d*)", p)]]]
    pts = [q for q in pts if GP.get(gem) is not None and GP[gem].contains(Point(q))]
    if not pts: return None
    pts.sort(); return [round(pts[len(pts) // 2][0]), round(pts[len(pts) // 2][1])]
def find(gem, name, soort):
    d = IDX.get(gem, {})
    def pick(e):
        if soort in "wz" and "vh" in e: return e["vh"], "b"
        if "b" in e: return e["b"], "b"
        if "vh" in e: return e["vh"], "b"
        bg = [k for k in BP if k.startswith(e["w"] + "|") and "uitengebied" in k] if soort in "wz" else []
        return (bg[0], "b") if bg else (e["w"], "w")
    for key, place in HAND.items():
        if name.startswith(key):
            e = d.get(norm(place))
            if e: return (*pick(e), "h")
    tail = name.split(",")[-1].strip() if "," in name else None
    if tail and norm(tail) in d: return (*pick(d[norm(tail)]), "n")
    words = [w for w in re.split(r"[\s/\-(),]+", name) if w]
    for n in (3, 2, 1):
        for i in range(len(words) - n + 1):
            grp = words[i:i + n]
            if n == 1 and grp[0].lower() in STOP: continue
            for cand in (" ".join(grp), "-".join(grp)):
                if norm(cand) in d and len(norm(cand)) > 3: return (*pick(d[norm(cand)]), "n")
    return None, "g", ""

# ---------------- RES-projecten ----------------
xl = pd.ExcelFile(XLS)
SO = {"Wind": "w", "Zon op land": "z", "Zon op dak": "d", "Techniek neutraal": "t"}
def fase(f):
    f = str(f).strip().lower()
    return {"huidig": "h", "subsidiebeschikking en bouw": "b", "vergunningverlening": "l", "vergunningaanvraag": "a",
            "voortraject": "o", "ambitie": "m"}.get(f, "x")
ts = []
for s in xl.sheet_names:
    d = xl.parse(s)
    d = d[~d["Gemeente"].astype(str).str.contains("Alle gemeenten")]
    t = str(pd.to_datetime(d["Metingmoment"].iloc[0]).date())
    r = {}
    for _, row in d.iterrows():
        rf = str(row["RES fase"]).strip().lower()
        if rf not in ("huidig", "pijplijn", "ambitie"): continue
        so = SO.get(str(row["Soort opwek"]).strip().capitalize(), "t")
        v = row["Jaaropbrengst"]
        r.setdefault(rf[0], {}).setdefault(so, 0.0)
        r[rf[0]][so] += (float(v) if pd.notna(v) else 0.0) * 1000  # TWh -> GWh
    ts.append([t, {f: {k: round(v, 1) for k, v in x.items()} for f, x in r.items()}])

d = xl.parse(xl.sheet_names[-1]); PEIL = str(pd.to_datetime(d["Metingmoment"].iloc[0]).date())
alle = d[d["Gemeente"].astype(str).str.contains("Alle gemeenten")]
d = d[~d["Gemeente"].astype(str).str.contains("Alle gemeenten")].copy()
d["so"] = d["Soort opwek"].map(lambda s: SO.get(str(s).strip(), "t"))
d["fa"] = d["Fase"].map(fase)
d["mw"] = d["Vermogen"].fillna(0).astype(float)
d["gwh"] = d["Jaaropbrengst"].fillna(0).astype(float) * 1000
print("controle totaal gemeenten vs 'Alle gemeenten' (GWh):", round(d.gwh.sum()), round(alle["Jaaropbrengst"].sum() * 1000))

def base(n, so):
    n = str(n).strip()
    m = re.match(r"^(OM|DEE|RH|DEE-RH)[\s\-]?[\d\.]+$", n)
    if m:
        return {"OM": "Windpark De Drentse Monden en Oostermoer, deel Oostermoer",
                "DEE": "Windpark De Drentse Monden en Oostermoer, deel Drouwenermond/Eerste Exloërmond",
                "DEE-RH": "Windpark De Drentse Monden en Oostermoer, deel Drouwenermond/Eerste Exloërmond",
                "RH": "Windpark De Drentse Monden en Oostermoer, deel Nieuw-Buinen"}[m.group(1)]
    if re.match(r"^Particulier zonneveldje", n): return re.sub(r"\s+\d+$", "", n).replace("Particulier zonneveldje", "Particuliere zonneveldjes")
    if re.match(r"^Defensie\d", n): return "Windturbines Defensie, Coevorden"
    if re.match(r"^Windturbine Yard \d", n): return "Windturbines Yard, Coevorden"
    n = re.sub(r"\s*\(M\d+\)$", "", n)
    return n

# Begrippenkader RES: realisatiegraden (zon in vergunningverlening hangt af van de Capaciteitskaart)
RG = {"w": {"o": .10, "a": .60, "l": .90, "b": .95, "h": 1}, "z": {"o": .10, "a": .40, "l": None, "b": .90, "h": 1},
      "d": {"b": .50, "h": 1}, "t": {}}
RGZ = [.80, .60, .30, .10]   # vrij / beperkt / in onderzoek / tekort (teruglevering)
pj, np_, gm = {}, {}, {}
for _, r in d.iterrows():
    g, so, fa, n = r["Gemeente"], r["so"], r["fa"], str(r["Naam project"]).strip()
    G_ = gm.setdefault(g, {"h": [0, 0, 0, 0], "p": [0, 0, 0, 0], "m": [0, 0, 0, 0], "mwh": [0, 0], "mwp": [0, 0], "pe": 0.0})
    i = "wzdt".index(so)
    rf = str(r["RES fase"]).strip().lower()[0]
    G_[{"h": "h", "p": "p", "a": "m"}.get(rf, "m")][i] += r["gwh"]
    if rf == "h" and so in "wz": G_["mwh"]["wz".index(so)] += r["mw"]
    if rf == "p" and so in "wz": G_["mwp"]["wz".index(so)] += r["mw"]
    if so == "d" or re.match(r"^(Projecten|Zoekgebied|Kleine)", n) and fa == "m":
        if fa == "m": pj.setdefault((g, n, so, fa), []).append(r)
        continue
    if fa in ("o", "a") and not any(n.startswith(o) for o in OPENBAAR):   # niet openbaar: alleen optellen
        x = np_.setdefault(g, [0, 0.0, 0.0, 0.0]); x[0] += 1; x[1] += r["mw"]; x[2] += r["gwh"]
        x[3] += r["gwh"] * RG.get(so, {}).get(fa, .1)
        continue
    pj.setdefault((g, base(n, so), so, fa), []).append(r)

OUT = []
for (g, n, so, fa), rows in pj.items():
    mw = sum(x["mw"] for x in rows); gwh = sum(x["gwh"] for x in rows)
    key, lvl, how = find(g, n, so) if fa != "m" else (None, "g", "")
    if n.startswith("Zonneroute A37") and langs_weg(g, "037"):
        pt, lvl, how, key = langs_weg(g, "037"), "b", "h", "langs de A37"
    elif key: pt = cen(BP[key] if key in BP else unary_union([v for k2, v in BP.items() if k2.startswith(key + "|")]))
    else: pt, lvl = (cen(GP[g]) if g in GP else None), "g"
    st = NET["b"].get(key, {}).get("op") if key in NET["b"] else NET["g"].get(g, {}).get("op")
    rg = RG.get(so, {}).get(fa)
    if so == "z" and fa == "l": rg = RGZ[st] if isinstance(st, int) and 0 <= st <= 3 else .30
    OUT.append([n, so, fa, g, round(mw, 2), round(gwh, 1), len(rows), pt, lvl + (how or ""), key, rg])
OUT.sort(key=lambda x: (-x[4], x[0]))
for g, G_ in gm.items():
    for f in ("h", "p", "m"): G_[f] = [round(v, 1) for v in G_[f]]
    G_["mwh"] = [round(v, 1) for v in G_["mwh"]]; G_["mwp"] = [round(v, 1) for v in G_["mwp"]]
    exp = sum(x[5] * (x[10] or 0) for x in OUT if x[3] == g and x[2] in ("b", "l"))
    G_["pe"] = round(exp + np_.get(g, [0, 0, 0, 0])[3] + G_["p"][2] * 0.5, 1)  # pijplijn verwacht na realisatiegraad
    G_["np"] = [np_.get(g, [0])[0], round(np_.get(g, [0, 0])[1], 1), round(np_.get(g, [0, 0, 0])[2], 1)]
unm = [x for x in OUT if x[8].startswith("g") and x[2] != "m" and x[4] >= 1]
print("projecten:", len(OUT), "| op gemeente (>=1 MW, niet gekoppeld):", [(x[0], x[3]) for x in unm])

# ---------------- biogas (WarmteAtlas reststromen, 2014) ----------------
rs = pyogrio.read_dataframe(REST, where="provincie='Drenthe'", read_geometry=False)
bio = {}
for r in rs.itertuples():
    ha = float(r.opp_land_totaal or 0)
    v = [max(0.0, float(x or 0)) for x in (r.potentieel_biogas_restafval_akkerbouw, r.potentieel_biogas_vloeibaar_mest, r.potentieel_biogas_gft)]
    bio[r.gemeentenaam] = {"ha": round(ha), "tj": [round(x * ha / 1000, 1) for x in v]}
print("biogas TJ Drenthe:", round(sum(sum(b["tj"]) for b in bio.values())), "| ha voorbeeld", list(bio.items())[0])

# ---------------- deelnetten ----------------
from pyproj import Transformer
TR = Transformer.from_crs(28992, 4326, always_xy=True)
def to_site(geom):
    def ring(cs): return [((lon - minx) * cx * K, (maxy - lat) * K) for lon, lat in (TR.transform(x, y) for x, y in cs)]
    out = []
    for p in (geom.geoms if isinstance(geom, MultiPolygon) else [geom]):
        out.append(Polygon(ring(p.exterior.coords), [ring(i.coords) for i in p.interiors]))
    return unary_union(out).buffer(0)
def svg(geom):
    s = ""
    for p in (geom.geoms if hasattr(geom, "geoms") else [geom]):
        if p.is_empty or p.area < 2000: continue
        for rg in [p.exterior, *p.interiors]:
            c = list(rg.coords)[:-1]
            if len(c) < 3: continue
            s += "M" + " L".join(f"{round(x)} {round(y)}" for x, y in c) + "Z"
    return s
bbox = DRENTHE.buffer(400).bounds
dn, dnb = {}, {}
for jaar, pat in (("2025", "*huidig*"), ("2035", "*2035*"), ("2045", "*2045*")):
    f = glob.glob(str(DN / "**" / f"Deelnetten{pat}.shp"), recursive=True)[0]
    df = gpd.read_file(f)
    df = df[df.geometry.notna()]
    lst = []
    for r in df.itertuples():
        g = r.geometry
        if g is None or g.is_empty: continue
        w, s_, e, n_ = g.bounds
        # snelle voorselectie in RD (Drenthe ruwweg 200-280 km x, 500-580 km y)
        if e < 190000 or w > 280000 or n_ < 495000 or s_ > 590000: continue
        gs = to_site(g.simplify(150)).intersection(DRENTHE)
        if gs.is_empty or gs.area < 5000: continue
        lst.append([r.Pocketinde, svg(gs.simplify(12)), cen(gs), round(gs.area / DRENTHE.area, 3)])
    lst.sort(key=lambda x: -x[3]); dn[jaar] = lst
    print(jaar, [(x[0], x[3]) for x in lst])
# buurt -> deelnet per jaar (op representatief punt)
polys = {}
for jaar, lst in dn.items():
    polys[jaar] = []
    for nm, p, c, a in lst:
        rings = [[tuple(map(float, q.split())) for q in r.strip("MZ").split(" L")] for r in re.findall(r"M[^Z]+Z", p)]
        polys[jaar].append((nm, unary_union([Polygon(r).buffer(0) for r in rings if len(r) > 2])))
for k, P in BP.items():
    pt = P.representative_point(); v = []
    for jaar in ("2025", "2035", "2045"):
        hit = next((nm for nm, pg in polys[jaar] if pg.contains(pt)), None)
        if hit is None:
            hit = min(polys[jaar], key=lambda t: t[1].distance(pt))[0] if polys[jaar] else None
        v.append(hit)
    dnb[k] = v
nd = {}
f = glob.glob(str(DN / "**" / "No Data*.shp"), recursive=True)
if f:
    df = gpd.read_file(f[0])
    for r in df.itertuples():
        gs = to_site(r.geometry.simplify(50)).intersection(DRENTHE)
        nd[str(r.Jaar)] = svg(gs.simplify(8))
out = {"peil": PEIL, "bron": "RES Drenthe, projectenlijst (download december 2025), Begrippenkader RES januari 2026",
       "ts": ts, "gm": gm, "pj": OUT,
       "bio": bio, "bio_bron": "RVO Potentiekaarten (WarmteAtlas), reststromen per gemeente, 2014",
       "dn": dn, "dnb": dnb, "nd": nd}
(WEB / "opwek.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":"), allow_nan=False), encoding="utf-8")
print("opwek.json", round((WEB / "opwek.json").stat().st_size / 1024), "KB")
