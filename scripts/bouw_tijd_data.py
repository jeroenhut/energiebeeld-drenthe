# Bouwt de kwartierdata voor de Tijdlijn en de buurtprofielen van de website
# Draaien met:  py bouw_tijd_data.py   (in de map met drenthe.parquet, na bouw_website_data.py)
# Benodigd:     py -m pip install duckdb pandas numpy
import duckdb, numpy as np, json, gzip, re, base64
import pandas as pd
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "data"; (OUT / "tijd").mkdir(parents=True, exist_ok=True); (OUT / "buurt").mkdir(exist_ok=True)
B = json.load(open(OUT / "data.json", encoding="utf-8"))["buurten"]
keys = [(x[0], x[1], x[2]) for x in B]
con = duckdb.connect()
con.execute("""CREATE TABLE b AS SELECT Gemeente g, Wijk w, Buurt bu, Datumtijd t,
  AVG("Verbruik afname (KWH)")*4 af, AVG("Verbruik invoeding (KWH)")*4 inv
  FROM read_parquet('drenthe.parquet') GROUP BY ALL""")
con.execute("CREATE TABLE k (i INT, g VARCHAR, w VARCHAR, bu VARCHAR)")
con.executemany("INSERT INTO k VALUES (?,?,?,?)", [(i, *k) for i, k in enumerate(keys)])
con.execute("CREATE TABLE tt AS SELECT t, row_number() OVER (ORDER BY t)-1 ti FROM (SELECT DISTINCT t FROM b)")
ts = [r[0] for r in con.execute("SELECT t FROM tt ORDER BY ti").fetchall()]
arr = np.full((len(keys), 2, len(ts)), 65535, dtype=np.uint16)          # kW, 65535 = geen data
r = con.execute("SELECT k.i, tt.ti, b.af, b.inv FROM b JOIN k USING (g,w,bu) JOIN tt USING (t)").fetchnumpy()
for s, v in ((0, r["af"]), (1, r["inv"])):
    v = np.ma.filled(np.ma.asarray(v).astype(float), np.nan); ok = ~np.isnan(v)   # NULL (afgeschermd) blijft NaN
    arr[r["i"][ok].astype(int), s, r["ti"][ok].astype(int)] = np.clip(np.round(v[ok]), 0, 65534)

T = pd.DatetimeIndex(ts); mk = T.strftime("%Y-%m")
idx = dict(months=[], buurten=[list(k) for k in keys], total=len(ts))
for m in sorted(set(mk)):
    sel = np.where(mk == m)[0]; a, e = int(sel[0]), int(sel[-1]) + 1
    d = np.diff(arr[:, :, a:e].astype(np.int32), axis=2, prepend=0)       # delta-codering per reeks
    (OUT / "tijd" / f"{m}.txt").write_text(base64.b64encode(gzip.compress((d & 0xFFFF).astype(np.uint16).tobytes(), 9)).decode())  # gzip + base64
    idx["months"].append(dict(m=m, start=a, n=e - a, t0=T[a].strftime("%Y-%m-%d %H:%M")))
full = pd.date_range(T[0], T[-1], freq="15min"); have = set(T)
idx["missing"] = [t.strftime("%Y-%m-%d %H:%M") for t in full if t not in have]
f = arr.astype(float); f[f == 65535] = np.nan
af = np.nansum(f[:, 0], 0); iv = np.nansum(f[:, 1], 0)
mid = [i for i, t in enumerate(T) if t.strftime("%m-%d %H:%M") == "06-21 12:00"]
idx["jumps"] = [dict(label="Hoogste afname in Drenthe", i=int(np.argmax(af))), dict(label="Hoogste teruglevering in Drenthe", i=int(np.argmax(iv)))]
if mid: idx["jumps"].append(dict(label="Midzomer, 21 juni 12:00", i=mid[0]))
json.dump(idx, open(OUT / "tijd" / "idx.json", "w", encoding="utf-8"), separators=(",", ":"), ensure_ascii=False)
np.save("tijd_kw.npy", arr)  # tussenbestand, handig voor varianten per gemeente

# buurtprofielen per gemeente
mon = T.month.values; hr = T.hour.values; morder = [int(m["m"][5:]) for m in idx["months"]]
sez = {12: "Winter", 1: "Winter", 2: "Winter", 3: "Lente", 4: "Lente", 5: "Lente", 6: "Zomer", 7: "Zomer", 8: "Zomer", 9: "Herfst", 10: "Herfst", 11: "Herfst"}
S = np.array([sez[x] for x in mon]); rr = lambda v, n=3: None if v is None or np.isnan(v) else round(float(v), n)
out = {}
with np.errstate(all="ignore"):
    for bi, (g, w, b) in enumerate(keys):
        a_, i_ = f[bi, 0] / 1000, f[bi, 1] / 1000; n_ = a_ - i_
        ha, hi = not np.isnan(a_).all(), not np.isnan(i_).all()
        out.setdefault(g, {})[w + "|" + b] = dict(
            m=[[rr(np.nansum(a_[mon == mm]) * .25, 1) if ha else None, rr(np.nansum(i_[mon == mm]) * .25, 1) if hi else None] for mm in morder],
            p={s: [[rr(np.nanmean(a_[(S == s) & (hr == h)])) if ha else None, rr(np.nanmean(i_[(S == s) & (hr == h)])) if hi else None,
                    rr(np.nanmean(n_[(S == s) & (hr == h)])) if ha and hi else None] for h in range(24)] for s in ["Winter", "Lente", "Zomer", "Herfst"]},
            h=[[rr(np.nanmean(n_[(mon == mm) & (hr == hh)])) if ha and hi else None for hh in range(24)] for mm in morder],
            d=[[rr(np.nanquantile(a_, q)) if ha else None, rr(np.nanquantile(i_, q)) if hi else None, rr(np.nanquantile(n_, q)) if ha and hi else None] for q in np.linspace(1, 0, 101)],
            pa=T[np.nanargmax(a_)].strftime("%Y-%m-%d %H:%M") if ha else None, pi=T[np.nanargmax(i_)].strftime("%Y-%m-%d %H:%M") if hi else None,
            un=float((n_ < 0).sum()) / 4 if ha and hi else None)
slug = lambda g: re.sub(r"[^a-z0-9]+", "-", g.lower()).strip("-")
for g, v in out.items():
    json.dump(v, open(OUT / "buurt" / f"{slug(g)}.json", "w"), separators=(",", ":"), allow_nan=False)
print("Klaar:", OUT / "tijd", OUT / "buurt")

# netto vermogen per maand x kwartier van de dag (kW), voor gemeente, wijken en buurten
(OUT / "kwartier").mkdir(exist_ok=True)
qd = (T.hour.values * 4 + T.minute.values // 15)
both = ~np.isnan(f[:, 0]).all(1) & ~np.isnan(f[:, 1]).all(1)
def hm(rows):
    rows = [b for b in rows if both[b]]
    if not rows: return None
    net = np.nansum(f[rows, 0] - f[rows, 1], axis=0)
    return [[int(round(net[(mon == mm) & (qd == q)].mean())) for q in range(96)] for mm in morder]
per = {}
for bi, (g, w, b) in enumerate(keys): per.setdefault(g, {}).setdefault(w, []).append(bi)
for g, ws in per.items():
    o = {"Hele gemeente": hm([b for v in ws.values() for b in v])}
    for w, bs in ws.items():
        o[w] = hm(bs)
        for b in bs: o[w + "|" + keys[b][2]] = hm([b])
    json.dump(o, open(OUT / "kwartier" / f"{slug(g)}.json", "w"), separators=(",", ":"))
print("Klaar:", OUT / "kwartier")
