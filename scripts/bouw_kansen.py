# Bouwt data/kansen.json: indicatoren voor oplossingen bij netcongestie (opslag, energiehub, flexibiliteit, elektrificatie warmte)
# per buurt, wijk, gemeente en voedingsgebied. Draaien na bouw_net_data.py:  py bouw_kansen.py
# Alle indicatoren zijn verkennend en gebaseerd op de kwartierdata van de energieprofielen (1 okt 2025 - 30 sep 2026).
import json
from collections import defaultdict
from pathlib import Path
import numpy as np, pandas as pd

WEB = Path(__file__).resolve().parent.parent / "data"
D = json.load(open(WEB / "data.json", encoding="utf-8"))
IX = json.load(open(WEB / "tijd" / "idx.json", encoding="utf-8"))
NET = json.load(open(WEB / "net.json", encoding="utf-8"))
VR = json.load(open(WEB / "verrijking.json", encoding="utf-8"))
KW = np.load("tijd_kw.npy", mmap_mode="r")
T = KW.shape[2]

# tijdas (lokale tijd, zoals in de bron)
tt = np.empty(T, dtype="datetime64[m]")
for m in IX["months"]:
    tt[m["start"]:m["start"] + m["n"]] = np.datetime64(m["t0"].replace(" ", "T")) + np.arange(m["n"]) * np.timedelta64(15, "m")
day = tt.astype("datetime64[D]"); uday, dix = np.unique(day, return_inverse=True)
mon = (tt.astype("datetime64[M]").astype(int) % 12) + 1
hour = ((tt - day).astype("timedelta64[m]").astype(int) // 60)
zomer = np.isin(mon, [4, 5, 6, 7, 8, 9]); winter = np.isin(mon, [12, 1, 2])

def load(i):
    a = KW[i].astype(np.float64); a[a == 65535] = np.nan
    return a  # (2, T) kW

def batt(net, frac=.25):
    """Batterij (kWh, kW) om de netto teruglevering- resp. afnamepiek met `frac` te verlagen (per dag opnieuw leeg/vol)."""
    out = []
    for s in (-net, net):                                    # teruglevering, afname
        pk = np.nanmax(s)
        if not np.isfinite(pk) or pk <= 0: out.append((0, 0)); continue
        cap = (1 - frac) * pk; over = np.clip(s - cap, 0, None) * .25
        e = np.bincount(dix, weights=np.nan_to_num(over), minlength=len(uday)).max()
        out.append((e, frac * pk))
    return out

def metrics(af, inv):
    ok = ~(np.isnan(af) & np.isnan(inv))
    if ok.sum() < T * .5: return None
    af = np.nan_to_num(af); inv = np.nan_to_num(inv); net = af - inv
    o = {}
    (bt, bpt), (ba, bpa) = batt(net)
    o.update(bt=round(bt / 1000, 3), bpt=round(bpt / 1000, 3), ba=round(ba / 1000, 3), bpa=round(bpa / 1000, 3))
    # dagelijks verschuifbaar: overschot overdag dat dezelfde dag elders tekort is (zomerhalfjaar, mediaan)
    sur = np.bincount(dix, weights=np.clip(-net, 0, None) * .25, minlength=len(uday)); dfc = np.bincount(dix, weights=np.clip(net, 0, None) * .25, minlength=len(uday))
    zd = np.isin(pd.to_datetime(uday).month, [4, 5, 6, 7, 8, 9])
    o["sh"] = round(float(np.median(np.minimum(sur, dfc)[zd])) / 1000, 3)              # MWh per dag
    o["shs"] = round(float(np.median(sur[zd])) / 1000, 3)                               # MWh overschot per zomerdag
    # lokaal tegelijk benut: deel van de invoeding dat op hetzelfde kwartier in hetzelfde gebied wordt afgenomen
    o["lb"] = round(float(np.minimum(af, inv).sum() / max(inv.sum(), 1e-9)) * 100, 1) if inv.sum() > 0 else None
    # flexibiliteit: uren en energie boven 80% van de netto piek
    for k, s in (("a", net), ("t", -net)):
        pk = s.max()
        if pk <= 0: o["fu" + k] = 0; o["fe" + k] = 0; continue
        over = np.clip(s - .8 * pk, 0, None); o["fu" + k] = round(float((over > 0).sum()) / 4, 1); o["fe" + k] = round(float(over.sum() * .25 / 1000), 2)
    # dalmomenten: uur met laagste netto afname in de winter; uur met hoogste netto teruglevering in de zomer
    hw = np.array([net[winter & (hour == h)].mean() for h in range(24)]); hz = np.array([net[zomer & (hour == h)].mean() for h in range(24)])
    o["dw"] = int(hw.argmin()); o["pw"] = int(hw.argmax()); o["pz"] = int(hz.argmin())
    o["npa"] = round(float(net.max()) / 1000, 3); o["npt"] = round(float(-net.min()) / 1000, 3)
    return o

def diversity(series):
    """Piekverlaging door samenvoegen: 1 - piek(som netto) / som(pieken netto), voor teruglevering en afname."""
    if len(series) < 2: return None, None
    S = np.nansum(series, 0); out = []
    for sgn in (-1, 1):
        ind = sum(max(0, np.nanmax(sgn * s)) for s in series); tot = max(0, np.nanmax(sgn * S))
        out.append(round((1 - tot / ind) * 100, 1) if ind > 0 else None)
    return out

# warmte: indicatieve extra afnamepiek als alle kleinverbruik-gasaansluitingen volledig elektrisch gaan
GAS_KWH = 8.8 * .9        # kWh nuttige warmte per m3 gas (bovenwaarde x rendement ketel)
VOLLAST = 1800            # equivalente vollasturen ruimteverwarming + tapwater
COP_PIEK = 2.5            # COP warmtepomp bij koude piek
GELIJK = .7               # gelijktijdigheid op buurtniveau
def wp(r):
    if not r or not r.get("gn"): return None
    return round(r["gas"] * GAS_KWH / VOLLAST / COP_PIEK * GELIJK / 1000, 3)   # MW

keys = [b[0] + "|" + b[1] + "|" + b[2] for b in D["buurten"]]
B, W, G, V = {}, {}, {}, {}
wser, gser, vser = defaultdict(list), defaultdict(list), defaultdict(list)
wsum, gsum, vsum = {}, {}, {}
def add(dct, k, a):
    if k in dct: dct[k] += a
    else: dct[k] = a.copy()
for i, (k, b) in enumerate(zip(keys, D["buurten"])):
    a = load(i)
    m = metrics(a[0], a[1])
    if m:
        m["wp"] = wp(VR["b"].get(k)); B[k] = m
    net = np.nan_to_num(a[0]) - np.nan_to_num(a[1]); an = np.nan_to_num(a)
    wser[b[0] + "|" + b[1]].append(net); add(wsum, b[0] + "|" + b[1], an)
    gser[b[0]].append(net); add(gsum, b[0], an)
    for v, s in (NET["b"].get(k, {}).get("vgd") or {}).items():
        vser[v].append(net * s); add(vsum, v, an * s)
    if i % 100 == 0: print("buurt", i)
for out, sm, ser, vr in ((W, wsum, wser, VR["w"]), (G, gsum, gser, VR["g"]), (V, vsum, vser, VR["vg"])):
    for k, a in sm.items():
        m = metrics(a[0], a[1])
        if not m: continue
        dt, da = diversity(ser[k]); m["dvt"] = dt; m["dva"] = da; m["nb"] = len(ser[k]); m["wp"] = wp(vr.get(k)); out[k] = m
json.dump(dict(b=B, w=W, g=G, vg=V, aannames=dict(gas_kwh=GAS_KWH, vollast=VOLLAST, cop=COP_PIEK, gelijk=GELIJK, batterij_frac=.25)),
          open(WEB / "kansen.json", "w", encoding="utf-8"), separators=(",", ":"), ensure_ascii=False, allow_nan=False)
print("kansen.json", f"{(WEB / 'kansen.json').stat().st_size/1024:.0f} kB", len(B), len(W), len(G), len(V))
