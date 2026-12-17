# Bouwt data/net.json voor de website Energieprofielen Drenthe: netcapaciteit naast de energieprofielen.
# Draaien met:  py bouw_net_data.py   (na bouw_website_data.py en bouw_tijd_data.py)
# Benodigd:     py -m pip install pandas numpy shapely
#
# Invoer (map netcapaciteit/):
#   congestie_pc6.csv, voedingsgebieden.csv, voedingsgebieden_year_granularity.csv, tennetgebieden.csv,
#   tennetcongestie.csv, projecten.csv           -> export Capaciteitskaart elektriciteitsnet (Netbeheer Nederland)
#   stroomindex-gemeenten.csv                    -> afgeleide tabel per gemeente (aangeleverd)
#   pc6_centroid_2024.csv                        -> middelpunt per 6-cijferige postcode (CBS/PDOK postcode6, 2024)
# Overig: cbs_drenthe_2025.json, data/data.json, data/tijd/idx.json, tijd_kw.npy
#
# Opzet: alles wordt per CBS-buurt gekoppeld (sleutel 'gemeente|wijk|buurt'), zodat later andere bronnen
# (kleinverbruik/grootverbruik, opwek per categorie) aan dezelfde buurt- en voedingsgebiedsleutels kunnen hangen.
import json, math, re
from collections import defaultdict
from pathlib import Path
import numpy as np, pandas as pd
from shapely.geometry import shape, Point
from shapely.strtree import STRtree

IN = Path("netcapaciteit"); WEB = Path(__file__).resolve().parent.parent / "data"
CBS = json.load(open("cbs_drenthe_2025.json", encoding="utf-8"))
D = json.load(open(WEB / "data.json", encoding="utf-8"))
IX = json.load(open(WEB / "tijd" / "idx.json", encoding="utf-8"))
KW = np.load("tijd_kw.npy", mmap_mode="r")            # (buurten, [afname, teruglevering], kwartieren) in kW, 65535 = geen data
rd = lambda f: pd.read_csv(IN / f, sep=";", decimal=",", dtype={"postcode": str})
num = lambda v, n=1: None if v is None or (isinstance(v, float) and math.isnan(v)) else round(float(v), n)

# ---------- postcodes in Drenthe ----------
pcall = rd("congestie_pc6.csv"); pc = pcall[pcall.provincie == "Drenthe"].copy()
NVG = pcall.groupby("voedingsgebied_id").size()                # postcodes per voedingsgebied in heel Nederland
cen = pd.read_csv(IN / "pc6_centroid_2024.csv", dtype={"pc6": str})
cen["lon"] = 6 + cen.x / 1e5; cen["lat"] = 52 + cen.y / 1e5
pc = pc.merge(cen[["pc6", "lon", "lat", "woningen"]], left_on="postcode", right_on="pc6", how="left")
# postcodes zonder CBS-middelpunt (vaak bedrijven): middelpunt van de postcodes met dezelfde eerste 5 tekens, anders 4
for n in (5, 4):
    m = pc.lon.isna(); g = cen.assign(k=cen.pc6.str[:n]).groupby("k")[["lon", "lat"]].mean()
    pc.loc[m, ["lon", "lat"]] = g.reindex(pc.loc[m, "postcode"].str[:n]).values
pc["gew"] = pc.woningen.fillna(0).clip(lower=0) + 1            # weging: woningen + 1 (zodat bedrijfspostcodes meetellen)

# ---------- buurtsleutels zoals in geo.json ----------
norm = lambda w: re.sub(r"^Wijke ", "Wijk ", str(w)).strip().lower()
wn = {f["properties"]["wijkcode"]: f["properties"]["wijknaam"] for f in CBS["w"]}
dsB = {(b[0], norm(b[1]), str(b[2]).strip().lower()): (b[1], b[2]) for b in D["buurten"]}
bkey, geoms = [], []
for f in CBS["b"]:
    p = f["properties"]; t = dsB.get((p["gemeentenaam"], norm(wn[p["wijkcode"]]), p["buurtnaam"].strip().lower()))
    bkey.append(p["gemeentenaam"] + "|" + t[0] + "|" + t[1] if t else p["gemeentenaam"] + "|" + wn[p["wijkcode"]] + "|" + p["buurtnaam"] + "|x")
    geoms.append(shape(f["geometry"]))
tree = STRtree(geoms)
def which(lon, lat):
    if np.isnan(lon): return None
    pt = Point(lon, lat); hit = [i for i in tree.query(pt) if geoms[i].contains(pt)]
    if hit: return bkey[hit[0]]
    i = tree.nearest(pt); return bkey[i] if geoms[i].distance(pt) < 0.01 else None   # ~700 m marge aan de rand
pc["bk"] = [which(a, b) for a, b in zip(pc.lon, pc.lat)]
print(f"postcodes Drenthe: {len(pc)}, gekoppeld aan buurt: {pc.bk.notna().sum()}")

# ---------- kleuren per buurt, wijk, gemeente ----------
def summ(df):
    """Verdeling van de kleurcodes (gewogen) en dominant voedingsgebied."""
    w = df.gew.sum(); out = {}
    for col, k in (("afname", "af"), ("opwek", "op")):
        d = df.groupby(df[col].astype(int)).gew.sum() / w
        out[k] = int(d.idxmax()); out[k + "d"] = [round(float(d.get(c, 0)), 3) for c in (0, 1, 2, 3)]
    v = df.groupby("voedingsgebied_id").gew.sum().sort_values(ascending=False) / w
    out["vg"] = v.index[0]; out["vgd"] = {i: round(float(s), 3) for i, s in v.items() if s >= .02}
    out["npc"] = int(len(df)); out["gw"] = int(round(w)); return out
pk = pc[pc.bk.notna()].copy()
pk["g"] = pk.bk.str.split("|").str[0]; pk["gw"] = pk.bk.str.split("|").str[:2].str.join("|")
B = {k: summ(d) for k, d in pk.groupby("bk")}
# buurten zonder eigen postcode-middelpunt (kleine buurten): de 3 dichtstbijzijnde postcodes, gemarkeerd als benadering
LL = pk[["lon", "lat"]].to_numpy()
for k, gm in zip(bkey, geoms):
    if k in B: continue
    rp = gm.representative_point(); dd = (LL[:, 0] - rp.x) ** 2 * 0.36 + (LL[:, 1] - rp.y) ** 2
    B[k] = summ(pk.iloc[np.argsort(dd)[:3]]) | {"ben": 1}
W = {k: summ(d) for k, d in pk.groupby("gw")}
GM = {k: summ(d) for k, d in pk.groupby("g")}

# ---------- voedingsgebieden ----------
vg = rd("voedingsgebieden.csv"); vy = rd("voedingsgebieden_year_granularity.csv"); pr = rd("projecten.csv")
ids = sorted(pc.voedingsgebied_id.unique())
DEELNET = {"ZYV": "Zeyerveen", "MAK": "Zeyerveen", "BL": "Zeyerveen", "HGV": "Wijster",
           "EMW": "Veenoord Boerdijk", "BGMR": "Veenoord Boerdijk", "KZVZ": "Veenoord Boerdijk", "VO": "Veenoord Boerdijk", "CVD": "Veenoord Boerdijk",
           "MSKZ": "Musselkanaal (Groningen)"}
tc = rd("tennetcongestie.csv").set_index("tennet_id")
# projectie gelijk aan geo.json
from shapely.ops import unary_union
allg = unary_union([shape(f["geometry"]) for f in CBS["g"]]); minx, miny, maxx, maxy = allg.bounds
cx = math.cos(math.radians((miny + maxy) / 2)); K = 10000 / ((maxx - minx) * cx)
xy = lambda lon, lat: [round((lon - minx) * cx * K), round((maxy - lat) * K)]

# gelijktijdige pieken per voedingsgebied uit de energieprofielen (aandeel van elke buurt naar postcodegewicht)
bidx = {b[0] + "|" + b[1] + "|" + b[2]: i for i, b in enumerate(D["buurten"])}
share = defaultdict(dict)                                       # vg -> {buurtindex: aandeel van de buurt dat in dit vg valt}
for bk, d in pk.groupby("bk"):
    if bk not in bidx: continue
    s = d.groupby("voedingsgebied_id").gew.sum() / d.gew.sum()
    for v, x in s.items(): share[v][bidx[bk]] = float(x)
def tlabel(i):  # kwartierindex -> tijd (via maandstart in idx.json)
    for m in reversed(IX["months"]):
        if i >= m["start"]: return (pd.Timestamp(m["t0"]) + pd.Timedelta(minutes=15 * (i - m["start"]))).strftime("%Y-%m-%d %H:%M")
EP = {}
for v, sh in share.items():
    ii = np.array(list(sh)); w = np.array([sh[i] for i in ii])
    a = KW[ii].astype(np.float32); a[a == 65535] = np.nan
    af = np.nansum(a[:, 0] * w[:, None], 0) / 1000; iv = np.nansum(a[:, 1] * w[:, None], 0) / 1000; nt = af - iv
    hh = sum(D["buurten"][i][9] or 0 for i in ii) and sum((D["buurten"][i][9] or 0) * sh[i] for i in ii)
    sub = pc[pc.voedingsgebied_id == v]
    dek = sub[sub.bk.map(lambda k: k in bidx and D["buurten"][bidx[k]][8] == "volledig")].gew.sum() / max(1, sub.gew.sum())   # aandeel in buurten met volledige data
    EP[v] = dict(paf=num(af.max(), 2), tpaf=tlabel(int(af.argmax())), pin=num(iv.max(), 2), tpin=tlabel(int(iv.argmax())),
                 nma=num(nt.max(), 2), tnma=tlabel(int(nt.argmax())), nmt=num(-nt.min(), 2), tnmt=tlabel(int(nt.argmin())),
                 hh=int(round(hh)), dek=round(float(dek) * 100), nb=int(len(ii)),
                 # maandmaxima (netto afname, netto teruglevering) voor een kleine grafiek
                 mm=[[num(nt[m["start"]:m["start"] + m["n"]].max(), 2), num(-nt[m["start"]:m["start"] + m["n"]].min(), 2)] for m in IX["months"]])

NAAM = {"HGV": "Hoogeveen", "OS OOSTERWOLDE 10-1i": "Oosterwolde", "OS WOLVEGA 10-2i": "Wolvega", "ZYV": "Zeijerveen", "KZVZ": "Klazienaveen Zwet", "MSKZ": "Musselkanaal Zandberg"}
VG = {}
for i in ids:
    r = vg[vg.voedingsgebied_id == i]; r = r.iloc[0] if len(r) else None
    sub = pc[pc.voedingsgebied_id == i]; st = sub.tennet_id.mode()[0]
    y = vy[vy.voedingsgebied_id == i].sort_values("jaar")
    p = pr[pr.gebied_id == i]
    def kleur(col):
        d = sub.groupby(sub[col].astype(int)).gew.sum(); return int(d.idxmax())
    VG[i] = dict(
        n=NAAM.get(i) or re.sub(r"^\S+\s+", "", sub.voedingsgebied_naam.mode()[0]).replace("-", " ").title(),
        rnb=sorted(sub.RNB_postcode.unique().tolist()), st=st, af=kleur("afname"), op=kleur("opwek"),
        afd=[round(float(x), 3) for x in (sub.groupby(sub.afname.astype(int)).gew.sum() / sub.gew.sum()).reindex([0, 1, 2, 3], fill_value=0)],
        opd=[round(float(x), 3) for x in (sub.groupby(sub.opwek.astype(int)).gew.sum() / sub.gew.sum()).reindex([0, 1, 2, 3], fill_value=0)],
        tn=dict(gaf=tc.loc[st, "congestiegebied_afname"].strip() if st in tc.index else None, gop=tc.loc[st, "congestiegebied_opwek"].strip() if st in tc.index else None,
                af=int(tc.loc[st, "afname"]) if st in tc.index else None, op=int(tc.loc[st, "opwek"]) if st in tc.index else None),
        dn=DEELNET.get(i),
        c=xy(sub.lon.mean(), sub.lat.mean()), npc=int(len(sub)), dr=round(len(sub) / int(NVG[i]) * 100),
        gem=sorted(pk[pk.voedingsgebied_id == i].g.unique().tolist()),
        cap=None if r is None else dict(aaf=num(r.aanwezige_transportcapaciteit_afname), baf=num(r.benodigde_transportcapaciteit_afname),
                                        ain=num(r.aanwezige_transportcapaciteit_invoeding), bin=num(r.benodigde_transportcapaciteit_invoeding),
                                        waf=num(r.wachtrij_afname), win=num(r.wachtrij_invoeding),
                                        vaf=None if pd.isna(r.unieke_verzoeken_afname) else int(r.unieke_verzoeken_afname),
                                        vin=None if pd.isna(r.unieke_verzoeken_invoeding) else int(r.unieke_verzoeken_invoeding),
                                        oaf=None if pd.isna(r.jaartal_opgelost_afname) else int(r.jaartal_opgelost_afname),
                                        oin=None if pd.isna(r.jaartal_opgelost_invoeding) else int(r.jaartal_opgelost_invoeding),
                                        info=None if pd.isna(r["info"]) else str(r["info"]).strip()),
        yr=dict(j=y.jaar.astype(int).tolist(), aaf=[num(x) for x in y.aanwezige_transportcapaciteit_afname], baf=[num(x) for x in y.benodigde_transportcapaciteit_afname],
                ain=[num(x) for x in y.aanwezige_transportcapaciteit_invoeding], bin=[num(x) for x in y.benodigde_transportcapaciteit_invoeding]) if len(y) else None,
        pr=[[str(x.projectnaam).strip(), str(x.jaar), None if pd.isna(x.project_fase) else x.project_fase, x.netbeheerder] for x in p.itertuples()],
        ep=EP.get(i))

# ---------- TenneT ----------
tg = rd("tennetgebieden.csv")
TG = {}
for x in tg.itertuples():
    TG[x.congestiegebied.strip()] = dict(aaf=num(x.aanwezige_transportcapaciteit_afname, 0), baf=num(x.benodigde_transportcapaciteit_afname, 0), waf=num(x.wachtrij_afname, 0),
                                         ain=num(x.aanwezige_transportcapaciteit_invoeding, 0), bin=num(x.benodigde_transportcapaciteit_invoeding, 0), win=num(x.wachtrij_invoeding, 0),
                                         oaf=None if pd.isna(x.jaartal_opgelost_afname) else int(x.jaartal_opgelost_afname),
                                         oin=None if pd.isna(x.jaartal_opgelost_invoeding) else int(x.jaartal_opgelost_invoeding))
tgeb = sorted({v["tn"]["gaf"] for v in VG.values() if v["tn"]["gaf"]} | {v["tn"]["gop"] for v in VG.values() if v["tn"]["gop"]})
TG = {k: v for k, v in TG.items() if k in tgeb}
TP = [[str(x.projectnaam).strip(), x.gebied_id, str(x.jaar), None if pd.isna(x.project_fase) else x.project_fase,
       None if pd.isna(x.start) else str(x.start)[:4], None if pd.isna(x.eind) else str(x.eind)[:4]] for x in pr[pr.gebied_id.isin(tgeb)].itertuples()]

# Uit: TenneT, Congestieonderzoek Drenthe, herijking december 2025 (PU-AMN 25-295), tabellen 2.1.1-2.4.2 en bijlage A
RAPPORT = dict(
    titel="Congestieonderzoek Drenthe – herijking december 2025 (invoeding)", ref="TenneT, 4 december 2025, PU-AMN 25-295",
    net=dict(j=[2025, 2026, 2027, 2028, 2029, 2030], aanwezig=[509, 509, 361, 361, 361, 1025], grens=[764, 764, 542, 542, 542, 1537],
             benodigd=[727, 778, 782, 687, 693, 712], gevraagd=[947, 998, 1002, 939, 945, 964],
             ag=[41, 79, 112, 140, 168, 192], bess=[32, 32, 32, 64, 64, 64], wl=[188, 188, 188, 188, 188, 188]),
    deelnet=[
        dict(n="Wijster", kleur="#3b7dd8", vanaf="2029–2030", eind="2029–2030", aanwezig=740, j=[2030, 2031, 2032, 2033, 2034, 2035],
             benodigd=[145, 147, 150, 153, 155, 158], gevraagd=[253, 451, 454, 457, 459, 462], ag=[24, 26, 29, 32, 34, 37], bess=[100, 296, 296, 296, 296, 296], wl=[8] * 6,
             st=["Wijster Oosterscheveld", "Wijster", "Hoogeveen", "Hoogeveen Riegmeer"], project="220/110 kV-station Wijster (A-1003278)"),
        dict(n="Zeyerveen", kleur="#e0b100", vanaf="2031–2034", eind="2031–2034", aanwezig=940, j=[2031, 2032, 2033, 2034, 2035],
             benodigd=[178, 184, 190, 196, 201], gevraagd=[370, 376, 382, 388, 393], ag=[68, 74, 80, 86, 91], bess=[151] * 5, wl=[41] * 5,
             st=["Zeyerveen", "Marsdijk", "Beilen"], project="380/110 kV-station Veenoord Boerdijk (A-1002993)"),
        dict(n="Veenoord Boerdijk", kleur="#8a4fc7", vanaf="2031–2034", eind="2031–2034", aanwezig=1110, j=[2031, 2032, 2033, 2034, 2035],
             benodigd=[341, 350, 358, 367, 375], gevraagd=[491, 900, 908, 917, 925], ag=[101, 110, 118, 127, 135], bess=[33, 433, 433, 433, 433], wl=[117] * 5,
             st=["Emmen Noord", "Emmen Weerdinge", "Bargermeer", "Emmen Bargerweg", "Klazienaveen Zwet", "Veenoord", "Veenoord Boerdijk", "Coevorden"],
             project="380/110 kV-station Veenoord Boerdijk (A-1002993)")],
    projecten=[["2026", "A-1002967", "Musselkanaal 110 kV inlussen station", None], ["2026", "A-1002977", "Musselkanaal 380/110 kV realiseren station", "509 → 361 MW"],
               ["2029–2030", "A-1002763", "Zeyerveen 220 kV plaatsen en vervangen transformatoren", None],
               ["2029–2030", "A-1003278", "Wijster 220/110 kV realiseren station", "361 → 1025 MW"],
               ["2031–2034", "A-1002993", "Veenoord Boerdijk 380/110 kV realiseren station", "1025 → 2790 MW"],
               ["2031–2034", "A-1002897", "Bargermeer–Meeden 110 kV verzwaren verbinding", None], ["2031–2033", "A-1002968", "Veenoord Boerdijk 110 kV realiseren station", None],
               ["2031–2033", "A-1003056", "Deelnet Emmen", None], ["2033–2036", "A-1003278", "Drents Overijsselse Netversterking 110 kV", None],
               ["2033–2036", "A-1003052", "Drents Overijsselse Netversterking 380 en 220 kV", None]],
    knelpunten=["110 kV-verbinding Bargermeer – Musselkanaal", "110 kV-verbinding Hardenberg – Ommen Dante (Overijssel)"],
    regelbaar=dict(j=[2025, 2026, 2027, 2028, 2029, 2030], mw=[63, 69, 125, 98, 108, 127], mwh=[7589, 10838, 28012, 20509, 24869, 33146]),
    deelname="Deelnameverplichting congestiemanagement vanaf 1 MW blijft nodig tot 2031–2034.",
    eerder=["Congestieonderzoek Groningen, Drenthe en Overijssel (invoeding), TenneT, 17-10-2024 (PU-AMT 24-250): noordelijk deelgebied congestie tot en met 2029, zuidelijk deelgebied tot en met 2032.",
            "Congestieonderzoek Drenthe (afname), TenneT, 17-08-2023: gevraagde afname kon op het hoogspanningsnet worden gefaciliteerd, ook zonder congestiemanagement; aanvullende aanvragen niet zonder congestiemanagement. Vanaf medio/eind 2024 circa 100 MW extra ruimte."])


# ---------- schematische kaart TenneT (geen netkaart: alleen ligging bij benadering) ----------
# Stations met een voedingsgebied dat grotendeels in Drenthe ligt: midden van dat voedingsgebied (Drentse postcodes).
# Overige stations: bij de plaatsnaam (benadering). Nieuwe stations: plaats van het project bij benadering.
LOC = {"Hardenberg": (6.625, 52.575, None), "Ommen Dante": (6.43, 52.52, "OMD"), "Dedemsvaart": (6.46, 52.60, "DDV"), "Vierverlaten": (6.48, 53.21, "VVL10"),
       "Kropswolde": (6.705, 53.15, "KWD"), "Veendam": (6.87, 53.10, "VDM"), "Stadskanaal": (6.95, 53.0, "SKN"), "Steenwijk": (6.12, 52.79, "SW"),
       "Musselkanaal Zandberg": (7.00, 52.93, "MSKZ"), "Groningen Hunze": (6.60, 53.21, "GNHU"), "Meeden": (6.93, 53.13, None)}
NIEUW = {"Wijster (220/110 kV, 2029–2030)": (6.545, 52.805, "Wijster"), "Veenoord Boerdijk (380/110 kV, 2031–2034)": (6.875, 52.695, "Veenoord Boerdijk"),
         "Musselkanaal (380/110 kV, 2026)": (7.035, 52.955, "Musselkanaal (Groningen)")}
ST = []
for i, v in VG.items():
    if v["dr"] >= 50: ST.append(dict(n=v["n"], id=i, c=v["c"], dn=v["dn"], bron="midden voedingsgebied"))
for n, (lo, la, i) in LOC.items(): ST.append(dict(n=n, id=i, c=xy(lo, la), dn=DEELNET.get(i) if i else None, bron="plaatsnaam"))
for n, (lo, la, dn) in NIEUW.items(): ST.append(dict(n=n, id=None, c=xy(lo, la), dn=dn, nieuw=True, bron="projectlocatie"))
from shapely.geometry import MultiPoint
HULL = {}
for dn in ("Wijster", "Zeyerveen", "Veenoord Boerdijk"):
    pts = [s["c"] for s in ST if s["dn"] == dn]
    h = MultiPoint(pts).convex_hull.buffer(420, quad_segs=6).simplify(20)
    HULL[dn] = "M" + " L".join(f"{round(x)} {round(y)}" for x, y in h.exterior.coords) + "Z"
cpos = {s["n"]: s["c"] for s in ST}
KNEL = [["Bargermeer", "Musselkanaal Zandberg"], ["Hardenberg", "Ommen Dante"]]

# ---------- gemeenten (stroomindex) ----------
si = rd("stroomindex-gemeenten.csv"); si = si[si.provincie == "Drenthe"]
SI = {x.gemeente: dict(af=num(x.aandeel_congestie_afname_totaal, 3), afr=num(x.aandeel_congestie_afname_regionaal, 3), tl=num(x.aandeel_congestie_teruglevering_totaal, 3),
                       rnb=x.netbeheerder, tn=x.tennet_congestiegebied, pc=int(x.postcodes)) for x in si.itertuples()}

out = dict(meta=dict(npc=int(len(pc)), gekoppeld=int(pc.bk.notna().sum())), vg=VG, b=B, w=W, g=GM, tg=TG, tp=TP, rap=RAPPORT, si=SI, st=ST, hull=HULL, knel=[[cpos[a], cpos[b]] for a, b in KNEL])
json.dump(out, open(WEB / "net.json", "w", encoding="utf-8"), separators=(",", ":"), ensure_ascii=False, allow_nan=False)
print("klaar:", WEB / "net.json", f"{(WEB / 'net.json').stat().st_size/1024:.0f} kB")

# ---------- pagina 'Het net': voedingsgebieden als vlakken, stations bij benadering, hoofdverbindingen ----------
from shapely.ops import unary_union as _uu
def topath(geom):
    out = []
    for poly in getattr(geom, "geoms", [geom]):
        for ring in [poly.exterior]:
            pts = [xy(x, y) for x, y in ring.coords]
            out.append("M" + " L".join(f"{a} {b}" for a, b in pts) + "Z")
    return "".join(out)
VGA = {}
for v in sorted({b["vg"] for b in B.values()}):
    gs = [geoms[i] for i, k in enumerate(bkey) if B.get(k, {}).get("vg") == v]
    if gs: VGA[v] = topath(_uu([g.buffer(0.0004) for g in gs]).buffer(-0.0004).simplify(0.0012))
# Stations: ligging bij benadering (plaatsniveau). niv: 380 = koppelstation 380/220 kV, 220 = 220/110 kV, 110 = 110 kV-station, n = nieuw
S2 = [("Vierverlaten", 6.505, 53.215, "380", "VVL10"), ("Meeden", 6.925, 53.135, "380", None), ("Zeyerveen", 6.525, 53.025, "220", "ZYV"),
      ("Marsdijk", 6.565, 53.015, "110", "MAK"), ("Beilen", 6.51, 52.86, "110", "BL"), ("Wijster Oosterscheveld", 6.53, 52.815, "110", None),
      ("Hoogeveen", 6.46, 52.72, "110", "HGV"), ("Dedemsvaart", 6.46, 52.60, "110", "DDV"), ("Ommen Dante", 6.42, 52.52, "110", "OMD"),
      ("Hardenberg", 6.62, 52.575, "110", None), ("Coevorden", 6.74, 52.66, "110", "CVD"), ("Veenoord", 6.86, 52.725, "110", "VO"),
      ("Bargermeer", 6.92, 52.78, "110", "BGMR"), ("Emmen Weerdinge", 6.96, 52.82, "110", "EMW"), ("Klazienaveen Zwet", 6.99, 52.73, "110", "KZVZ"),
      ("Musselkanaal Zandberg", 7.02, 52.925, "110", "MSKZ"), ("Stadskanaal", 6.95, 53.0, "110", "SKN"), ("Gasselte Kraanlanden", 6.79, 52.97, "110", "GLTK"),
      ("Veendam", 6.87, 53.10, "110", "VDM"), ("Kropswolde", 6.70, 53.15, "110", "KWD"), ("Groningen (Hunze, Bornholmstraat)", 6.60, 53.215, "110", "GNHU"),
      ("Winschoten", 7.03, 53.14, "110", None), ("Meppel", 6.20, 52.70, "110", "MP"), ("Steenwijk", 6.12, 52.79, "110", "SW"), ("Zwartsluis", 6.08, 52.64, "110", "ZS"),
      ("Zwolle Hessenweg", 6.11, 52.51, "220", None), ("Oosterwolde", 6.29, 52.99, "110", "OS OOSTERWOLDE 10-1i"), ("Wolvega", 5.99, 52.88, "110", "OS WOLVEGA 10-2i"),
      ("Wijster (nieuw 220/110 kV, 2029–2030)", 6.555, 52.80, "n", None), ("Veenoord Boerdijk (nieuw 380/110 kV, 2031–2034)", 6.885, 52.70, "n", None),
      ("Musselkanaal (nieuw 380/110 kV, 2026)", 7.045, 52.955, "n", None)]
ST2 = [dict(n=n, c=xy(lo, la), niv=nv, vg=v) for n, lo, la, nv, v in S2]
pos = {s["n"]: s["c"] for s in ST2}
# bron 't' = genoemd in TenneT-congestieonderzoek 2025; 's' = afgeleid uit netschema Johan (14-10-2024), vereenvoudigd; k = knelpunt; f = toekomstig
E2 = [("Bargermeer", "Musselkanaal Zandberg", "t", "k"), ("Musselkanaal Zandberg", "Musselkanaal (nieuw 380/110 kV, 2026)", "t", ""),
      ("Hardenberg", "Ommen Dante", "t", "k"), ("Coevorden", "Veenoord Boerdijk (nieuw 380/110 kV, 2031–2034)", "t", "f"), ("Bargermeer", "Meeden", "t", ""),
      ("Zeyerveen", "Marsdijk", "s", ""), ("Zeyerveen", "Beilen", "s", ""), ("Beilen", "Wijster Oosterscheveld", "s", ""), ("Wijster Oosterscheveld", "Hoogeveen", "s", ""),
      ("Hoogeveen", "Dedemsvaart", "s", ""), ("Coevorden", "Veenoord", "s", ""), ("Bargermeer", "Klazienaveen Zwet", "s", ""), ("Musselkanaal Zandberg", "Stadskanaal", "s", ""),
      ("Stadskanaal", "Meeden", "s", ""), ("Gasselte Kraanlanden", "Veendam", "s", ""), ("Kropswolde", "Meeden", "s", ""), ("Kropswolde", "Groningen (Hunze, Bornholmstraat)", "s", ""),
      ("Groningen (Hunze, Bornholmstraat)", "Vierverlaten", "s", ""), ("Meeden", "Winschoten", "s", ""), ("Wijster (nieuw 220/110 kV, 2029–2030)", "Wijster Oosterscheveld", "t", "f")]
out["net2"] = dict(vga=VGA, st=ST2, e=[[pos[a], pos[b], s, k, a, b] for a, b, s, k in E2])
json.dump(out, open(WEB / "net.json", "w", encoding="utf-8"), separators=(",", ":"), ensure_ascii=False, allow_nan=False)
print("net2 toegevoegd", len(VGA), f"{(WEB / 'net.json').stat().st_size/1024:.0f} kB")

# ---------- TenneT-kaart (NL_JUN2026_Onshore_Netherlands.pdf): lijnen en stations, gegeorefereerd ----------
# tennet_kaart_vectors.json = paden en stationscirkels uit de PDF (PyMuPDF); affiene transformatie uit 6 bekende stations
# (Eemshaven, Vierverlaten, Meeden, Ens, Zwolle, Zeyerveen; restfout tot ~4 km). Schematische kaart, ligging bij benadering.
TK = json.load(open(IN / "tennet_kaart_vectors.json")); AFF = np.load(IN / "aff.npy")
ll = lambda x, y: (float(AFF[0] @ [x, y, 1]), float(AFF[1] @ [x, y, 1]))
BB = (5.85, 52.33, 7.32, 53.35)
inb = lambda lo, la: BB[0] <= lo <= BB[2] and BB[1] <= la <= BB[3]
TL = []
for v, pts, dash in TK["l"]:
    q = [ll(*p) for p in pts]
    if not any(inb(*p) for p in q): continue
    TL.append([v, "M" + " L".join(f"{a} {b}" for a, b in (xy(*p) for p in q))])
NAMEN = {286: ("Zeyerveen", "ZYV"), 18: ("Marsdijk", "MAK"), 100: ("Beilen", "BL"), 22: ("Wijster Oosterscheveld", None), 69: ("Hoogeveen", "HGV"),
         96: ("Dedemsvaart", "DDV"), 75: ("Ommen Dante", "OMD"), 97: ("Hardenberg", None), 30: ("Coevorden", "CVD"), 101: ("Veenoord", "VO"),
         87: ("Bargermeer", "BGMR"), 54: ("Musselkanaal Zandberg", "MSKZ"), 37: ("Stadskanaal", "SKN"), 84: ("Gasselte Kraanlanden", "GLTK"),
         31: ("Veendam", "VDM"), 65: ("Kropswolde", "KWD"), 78: ("Groningen (stad)", "GNHU"), 55: ("Meppel", "MP"), 36: ("Steenwijk", "SW"),
         17: ("Zwartsluis", "ZS"), 48: ("Oosterwolde", "OS OOSTERWOLDE 10-1i"), 19: ("Wolvega", "OS WOLVEGA 10-2i"), 21: ("Winschoten", None),
         304: ("Vierverlaten", "VVL10"), 291: ("Meeden", None), 293: ("Zwolle", None)}
TS = []
for i, (x, y, w, f) in enumerate(TK["c"]):
    lo, la = ll(x, y)
    if not inb(lo, la): continue
    n, v = NAMEN.get(i, (None, None))
    TS.append(dict(c=xy(lo, la), g=1 if w >= 5 else 0, s=1 if f and f[0] < .9 else 0, n=n, vg=v))
# niet als cirkel op de TenneT-kaart te herkennen: bij benadering (plaatsniveau)
for n, lo, la, v in [("Emmen Weerdinge", 6.96, 52.82, "EMW"), ("Klazienaveen Zwet", 6.99, 52.73, "KZVZ")]:
    TS.append(dict(c=xy(lo, la), g=0, s=0, n=n, vg=v, ben=1))
cpos2 = {s["n"]: s["c"] for s in TS if s["n"]}
out["tk"] = dict(l=TL, st=TS, knel=[[cpos2["Bargermeer"], cpos2["Musselkanaal Zandberg"]], [cpos2["Hardenberg"], cpos2["Ommen Dante"]]],
                 nieuw=[dict(n=n, c=[cpos2[b][0] + dx, cpos2[b][1] + dy]) for n, b, dx, dy in
                        [("Wijster (nieuw 220/110 kV, 2029–2030)", "Wijster Oosterscheveld", 260, -260), ("Veenoord Boerdijk (nieuw 380/110 kV, 2031–2034)", "Veenoord", -420, 420),
                         ("Musselkanaal (nieuw 380/110 kV, 2026)", "Musselkanaal Zandberg", 330, -330)]])
json.dump(out, open(WEB / "net.json", "w", encoding="utf-8"), separators=(",", ":"), ensure_ascii=False, allow_nan=False)
print("TenneT-kaart:", len(TL), "lijnen,", len(TS), "stations", f"{(WEB / 'net.json').stat().st_size/1024:.0f} kB")

# =====================================================================================================
# VERRIJKING: opwek en verbruik van klein- en grootverbruikaansluitingen (Enexis open data) + GV-profielen per gemeente
# Invoer (netcapaciteit/): decentrale_opwek_kv_zon_pv_01072026.csv, decentrale_opwek_gv_wind_zon_01072026.csv,
#   enexis_kv_drenthe.csv (uit Enexis_kleinverbruiksgegevens_01012026.csv, gefilterd op Drentse postcodes),
#   gv_profielen_drenthe.csv (Energiegebiedsprofielen Grootverbruik Drenthe, uurwaarden per gemeente, ArcGIS)
# =====================================================================================================
code2key = {f["properties"]["buurtcode"]: k for f, k in zip(CBS["b"], bkey)}
def rdc(f): return pd.read_csv(IN / f, sep=";", decimal=",")
V = defaultdict(lambda: defaultdict(float))
ko = rdc("decentrale_opwek_kv_zon_pv_01072026.csv"); ko = ko[ko.Provincie == "Drenthe"]
go = rdc("decentrale_opwek_gv_wind_zon_01072026.csv"); go = go[go.Provincie == "Drenthe"]
miss = {"kv": 0, "gv": 0}
for x in ko.itertuples(index=False):
    k = code2key.get(x[5])
    if not k: miss["kv"] += 1; continue
    V[k]["kva"] += x[6]; V[k]["kvpv"] += x[7]; V[k]["kwp"] += x[8]
for x in go.itertuples(index=False):
    k = code2key.get(x[5])
    if not k: miss["gv"] += 1; continue
    V[k]["wa"] += x[6]; V[k]["wb"] += x[7]; V[k]["za"] += x[8]; V[k]["zb"] += x[9]
kv = pd.read_csv(IN / "enexis_kv_drenthe.csv", sep=";", dtype={"postcode_van": str})
kv = kv.merge(cen[["pc6", "lon", "lat"]], left_on="postcode_van", right_on="pc6", how="left")
for n in (5, 4):
    m = kv.lon.isna(); g = cen.assign(k=cen.pc6.str[:n]).groupby("k")[["lon", "lat"]].mean()
    kv.loc[m, ["lon", "lat"]] = g.reindex(kv.loc[m, "postcode_van"].str[:n]).values
kv["bk"] = [which(a, b) for a, b in zip(kv.lon, kv.lat)]
print("KV-verbruik rijen zonder buurt:", int(kv.bk.isna().sum()), "van", len(kv))
for x in kv[kv.bk.notna()].itertuples(index=False):
    v = V[x.bk]; n = x.aansluiting_aantal
    if x.productsoort == "ELK":
        v["en"] += n; v["sja"] += n * (x.sja_gemiddeld or 0) / 1000; v["sji"] += n * (0 if pd.isna(x.sji_gemiddeld) else x.sji_gemiddeld) / 1000
        v["netaf"] += n * x.leveringsrichting_perc / 100; v["slim"] += n * (0 if pd.isna(x.slimme_meter_perc) else x.slimme_meter_perc) / 100
        if str(x.soort_aansluiting).startswith("3x"): v["drief"] += n * x.soort_aansluiting_perc / 100
    else:
        v["gn"] += n; v["gas"] += n * (x.sja_gemiddeld or 0)
FLD = ["kva", "kvpv", "kwp", "wa", "wb", "za", "zb", "en", "sja", "sji", "netaf", "slim", "drief", "gn", "gas"]
def agg(keys, w=None):
    o = defaultdict(float)
    for k in keys:
        f = (w or {}).get(k, 1)
        for a in FLD: o[a] += V[k][a] * f if k in V else 0
    return {a: round(o[a], 2) for a in FLD}
VB = {k: {a: round(V[k][a], 2) for a in FLD} for k in V}
VW = {}; VG_ = {}; VV = defaultdict(lambda: defaultdict(float))
for k in V:
    p = k.split("|"); VW.setdefault(p[0] + "|" + p[1], []).append(k); VG_.setdefault(p[0], []).append(k)
    for vg_, s_ in (B.get(k, {}).get("vgd") or {}).items():
        for a in FLD: VV[vg_][a] += V[k][a] * s_
VW = {k: agg(v) for k, v in VW.items()}; VG_ = {k: agg(v) for k, v in VG_.items()}
VV = {k: {a: round(v[a], 2) for a in FLD} for k, v in VV.items()}
# Grootverbruik per gemeente (uurwaarden mei 2025 - apr 2026)
gv = pd.read_csv(IN / "gv_profielen_drenthe.csv", parse_dates=["tijd_utc"])
gv["mnd"] = gv.tijd_utc.dt.tz_localize("UTC").dt.tz_convert("Europe/Amsterdam").dt.strftime("%Y-%m")
GVG = {}
for g, d in gv.groupby("gemeente"):
    m = d.groupby("mnd")[["afname_kwh", "invoeding_kwh"]].sum() / 1000
    GVG[g] = dict(af=round(d.afname_kwh.sum() / 1e6, 2), inv=round(d.invoeding_kwh.sum() / 1e6, 2), paf=round(d.afname_kwh.max() / 1000, 2), pin=round(d.invoeding_kwh.max() / 1000, 2),
                  m={k: [round(a, 1), round(b, 1)] for k, (a, b) in m.iterrows()})
json.dump(dict(b=VB, w=VW, g=VG_, vg=VV, gv=GVG, miss=miss, gvper=["2025-05", "2026-04"]), open(WEB / "verrijking.json", "w", encoding="utf-8"), separators=(",", ":"), ensure_ascii=False)
print("verrijking.json", f"{(WEB / 'verrijking.json').stat().st_size/1024:.0f} kB", miss, "Drenthe KV PV MWp", round(sum(v['kwp'] for v in VB.values()) / 1000, 1))

# ---------- energiestromen: netto belasting per voedingsgebied per uur (uit de buurtdata) ----------
import base64, gzip
H = KW.shape[2] // 4
VGI = sorted(share); NET = np.zeros((len(VGI), 2, H), dtype=np.float32)
for j, v in enumerate(VGI):
    ii = np.array(list(share[v])); w = np.array([share[v][i] for i in ii], dtype=np.float32)
    for c in (0, 1):
        a = KW[ii, c, :H * 4].astype(np.float32); a[a == 65535] = np.nan
        NET[j, c] = (np.nansum(a * w[:, None], 0) / 1000).reshape(H, 4).mean(1)
q = np.clip(np.round(NET * 10), 0, 65000).astype(np.uint16)              # 0,1 MW
TOT = NET.sum(0); nt = TOT[0] - TOT[1]
def lab(h): return tlabel(h * 4)
pre = [("Grootste netto teruglevering", int(nt.argmin())), ("Grootste netto afname", int(nt.argmax()))]
hrs = np.array([int(lab(h)[11:13]) for h in range(H)])
night = np.where((hrs <= 4) | (hrs >= 23))[0]; pre.append(("Nacht met de meeste teruglevering (wind)", int(night[np.argmax(TOT[1][night])])))
noon = np.where(hrs == 13)[0]; md = noon[np.argsort(nt[noon])[len(noon) // 2]]; pre.append(("Gewone middag (mediaan, 13 uur)", int(md)))
ev = np.where(hrs == 18)[0]; md = ev[np.argsort(nt[ev])[len(ev) // 2]]; pre.append(("Gewone avond (mediaan, 18 uur)", int(md)))
gv["lok"] = gv.tijd_utc.dt.tz_localize("UTC").dt.tz_convert("Europe/Amsterdam").dt.strftime("%Y-%m-%d %H")
gvh = gv.groupby("lok")[["afname_kwh", "invoeding_kwh"]].sum() / 1000
GVH = np.full((2, H), 65535, dtype=np.uint16)
for h in range(H):
    k = lab(h)[:13]
    if k in gvh.index: GVH[:, h] = np.clip(np.round(gvh.loc[k].values * 10), 0, 65000)
STROOM = dict(vg=VGI, h=H, t0=IX["months"][0]["t0"], months=[[m["t0"], m["start"] // 4, m["n"] // 4] for m in IX["months"]],
              pre=[[n, h, lab(h)] for n, h in pre], d=base64.b64encode(gzip.compress(q.tobytes())).decode(), gv=base64.b64encode(gzip.compress(GVH.tobytes())).decode())
json.dump(STROOM, open(WEB / "stroom.json", "w"), separators=(",", ":"))
print("stroom.json", f"{(WEB / 'stroom.json').stat().st_size/1024:.0f} kB", [p[0] + " " + lab(p[1]) for p in pre])

# ---------- middenspanningsverdeelstations Enexis (open data, asm_e_mv_station, peildatum 26-11-2026) ----------
MS = [[*xy(float(a), float(b)), t] for a, b, t in (r.split(",") for r in open(IN / "enexis_ms_verdeelstations.txt").read().strip().split(";"))]
out["ms"] = MS
json.dump(out, open(WEB / "net.json", "w", encoding="utf-8"), separators=(",", ":"), ensure_ascii=False, allow_nan=False)
print("MS-verdeelstations:", len(MS))

# ---------- KANSEN: indicatoren voor opslag, flexibiliteit, aftoppen en energiehubs ----------
def kans(n):
    """n = netto belasting per uur (MW, + = afname). Indicatoren voor gebiedsgerichte oplossingen."""
    n = np.nan_to_num(n.astype(float)); tl = np.clip(-n, 0, None); af = np.clip(n, 0, None)
    dag = np.array([lab(h)[:10] for h in range(len(n))])
    _, di = np.unique(dag, return_inverse=True)
    o = dict(ptl=round(tl.max(), 2), paf=round(af.max(), 2), etl=round(tl.sum() / 1000, 2), eaf=round(af.sum() / 1000, 2), htl=int((tl > 0).sum()))
    for k, s in (("tl", tl), ("af", af)):
        p = s.max()
        for f in (10, 25, 50):
            T = p * (1 - f / 100); ex = np.clip(s - T, 0, None)
            o[f"{k}{f}"] = dict(mw=round(p - T, 2), mwh=round(float(np.bincount(di, ex).max()), 1), uren=int((ex > 0).sum()), e=round(ex.sum(), 1))
    S = np.bincount(di, tl); Dd = np.bincount(di, af)
    o["dmatch"] = round(float(np.minimum(S, Dd).sum() / max(S.sum(), 1e-9)), 3)     # deel van het overschot dat dezelfde dag elders in het gebied nodig is
    o["dagen_tl"] = int((S > 0).sum())
    return o
KANS = {v: kans(NET[j, 0] - NET[j, 1]) for j, v in enumerate(VGI)}
KANS["_drenthe"] = kans(NET[:, 0].sum(0) - NET[:, 1].sum(0))
HUB = {}
for g, d in gv.groupby("gemeente"):
    a = d.afname_kwh.values / 1000; i = d.invoeding_kwh.values / 1000
    dd = d.tijd_utc.dt.strftime("%Y-%m-%d").values; _, di = np.unique(dd, return_inverse=True)
    HUB[g] = dict(gwh=round(float(np.minimum(a, i).sum()) / 1000, 1), sim=round(float(np.minimum(a, i).sum() / max(i.sum(), 1e-9)), 3), dag=round(float(np.minimum(np.bincount(di, a), np.bincount(di, i)).sum() / max(i.sum(), 1e-9)), 3),
                  gaf=round(a.sum() / 1000, 1), gin=round(i.sum() / 1000, 1), r=round(float(np.corrcoef(a, i)[0, 1]), 2) if i.std() > 0 else None)
json.dump(dict(vg=KANS, hub=HUB), open(WEB / "kansen.json", "w"), separators=(",", ":"))
print("kansen.json", {k: (v["ptl"], v["tl25"], v["dmatch"]) for k, v in list(KANS.items())[:4]}, HUB.get("Assen"))
