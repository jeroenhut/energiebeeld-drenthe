"""Bouwt data/koppel.json: koppelkansen en energiestromen per buurt, bedrijventerrein en gemeente.

Gebruik:  py bouw_koppel.py [data]
Leest alleen bestanden die de site al heeft: data.json, geo.json, net.json, kwartier/*.json,
buurt/*.json, ibis.json, logistiek.json, warmte.json, woningbouw.json, opwek.json, energiebeeld.json.

Methode (indicatief, gemiddelde dag per maand):
- Netto vermogen per buurt per kwartier (12 maanden x 96 kwartieren, kW) uit kwartier/*.json.
  Overschot = teruglevering (netto < 0), vraag = afname (netto > 0).
- Energiestroom A -> B: buurten in hetzelfde voedingsgebied en binnen 6 km. Uitwisselbaar =
  som over de kwartieren van min(overschot A, vraag B), maal dagen per maand. Per overschotbuurt
  wordt het overschot verdeeld over de beste partners (zonder dubbeltelling).
- Koppelkansen per buurt en bedrijventerrein met een score 0-100 en de redenen.
"""
import json, re, sys, math
from pathlib import Path
from collections import defaultdict
from tekst import getal, getal1

WEB = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent / "data"
J = lambda n: json.loads((WEB / n).read_text(encoding="utf-8"))
D, GEO, N, IB, LG, WA, WB, OP, EB = (J(n) for n in ("data.json", "geo.json", "net.json", "ibis.json", "logistiek.json",
                                                   "warmte.json", "woningbouw.json", "opwek.json", "energiebeeld.json"))
KM = 153.4                       # site-eenheden per km
DAYS = [31, 30, 31, 31, 28, 31, 30, 31, 30, 31, 31, 30]   # okt 2025 .. sep 2026
slug = lambda g: re.sub(r"[^a-z0-9]+", "-", g.lower()).strip("-")

def poly_pts(p):
    out = []
    for sub in re.findall(r"M[^M]+", p):
        n = list(map(float, re.findall(r"-?\d+\.?\d*", sub)))
        x, y = n[0], n[1]; pts = [(x, y)]
        for i in range(2, len(n) - 1, 2):
            x += n[i]; y += n[i + 1]; pts.append((x, y))
        out.append(pts)
    return out
def centroid(p):
    pts = [q for r in poly_pts(p) for q in r]
    return (sum(x for x, _ in pts) / len(pts), sum(y for _, y in pts) / len(pts))
C = {k: centroid(p) for k, p in GEO["b"].items() if k.count("|") == 2}
dist = lambda a, b: math.hypot(a[0] - b[0], a[1] - b[1]) / KM

ROW = {"|".join(r[:3]): r for r in D["buurten"]}
NET = {}
for g in GEO["g"]:
    try: kq = J(f"kwartier/{slug(g)}.json")
    except FileNotFoundError: continue
    for k, v in kq.items():
        if v and k.count("|") == 1: NET[g + "|" + k] = v
try:
    PROF = {}
    for g in GEO["g"]:
        for k, v in J(f"buurt/{slug(g)}.json").items(): PROF[g + "|" + k] = v
except FileNotFoundError: PROF = {}

def sur(n): return [[max(-(x or 0), 0) for x in m] for m in n]
def dem(n): return [[max(x or 0, 0) for x in m] for m in n]
def mwh(a): return sum(sum(m) * 0.25 * d for m, d in zip(a, DAYS)) / 1000
def ovl(a, b): return sum(sum(min(x, y) for x, y in zip(ma, mb)) * 0.25 * d for ma, mb, d in zip(a, b, DAYS)) / 1000
def sub(a, b): return [[max(x - y, 0) for x, y in zip(ma, mb)] for ma, mb in zip(a, b)]
def midday(a): return sum(sum(m[40:64]) * 0.25 * d for m, d in zip(a, DAYS)) / 1000   # 10-16 uur

S = {k: sur(v) for k, v in NET.items()}; DM = {k: dem(v) for k, v in NET.items()}
SM = {k: mwh(v) for k, v in S.items()}; DMM = {k: mwh(v) for k, v in DM.items()}
vg = lambda k: N["b"].get(k, {}).get("vg")
st = lambda k, f: N["b"].get(k, {}).get(f)

# ---------------- energiestromen ----------------
flows = []; matched = defaultdict(float); recv = defaultdict(float)
left = {k: [m[:] for m in v] for k, v in DM.items()}
for a in sorted(SM, key=lambda k: -SM[k]):
    if SM[a] < 25 or a not in C: continue
    rest = [m[:] for m in S[a]]
    cands = [b for b in NET if b != a and b in C and vg(b) and vg(b) == vg(a) and dist(C[a], C[b]) <= 6 and DMM.get(b, 0) > 25]
    for _ in range(3):
        best = max(cands, key=lambda b: ovl(rest, left[b]), default=None)
        if not best: break
        o = ovl(rest, left[best])
        if o < 15: break
        take = [[min(x, y) for x, y in zip(ma, mb)] for ma, mb in zip(rest, left[best])]
        rest = sub(rest, take); left[best] = sub(left[best], take)
        flows.append([a, best, round(o), round(dist(C[a], C[best]), 1), [round(C[a][0]), round(C[a][1])], [round(C[best][0]), round(C[best][1])]])
        matched[a] += o; recv[best] += o; cands.remove(best)
flows.sort(key=lambda f: -f[2])
print("energiestromen:", len(flows), "| uitwisselbaar totaal", round(sum(f[2] for f in flows)), "MWh | overschot totaal", round(sum(SM.values())), "MWh")

# ---------------- hulplagen ----------------
def lines(p):
    return [[(float(a), float(b)) for a, b in re.findall(r"(-?\d+\.?\d*)[ ,](-?\d+\.?\d*)", s)] for s in re.findall(r"M[^M]+", p)]
H2 = [pt for _, p in EB["lijn"] for ln in lines(p) for pt in ln]
def h2d(c): return min((math.hypot(c[0] - x, c[1] - y) for x, y in H2), default=1e9) / KM
RES = [x for x in OP["pj"] if x[7] and x[2] != "m" and x[4] >= 0.5]
def res_near(c, r=3):
    z = sum(x[4] for x in RES if x[1] == "z" and dist(c, x[7]) <= r); w = sum(x[4] for x in RES if x[1] == "w" and dist(c, x[7]) <= r)
    return round(z, 1), round(w, 1), [x[0] for x in sorted(RES, key=lambda x: -x[4]) if dist(c, x[7]) <= r][:3]
def sur_near(c, r=3, excl=None):
    return round(sum(SM[k] for k in SM if k != excl and k in C and dist(c, C[k]) <= r))
LTR = lambda v: (v[1] + v[2]) or v[0] * .95
def laad(v):   # kWh per werkdag 2030, middenscenario (zoals op de site)
    return LTR(v) * .146 * 289.5 * .792 + (v[3] or 0) * .24 * 23.3 * .594 if v else 0
def yr(k, f):
    y = (N["vg"].get(vg(k), {}).get("cap") or {}).get(f)
    return y if y and y > 2026 else None
VGN = lambda k: N["vg"].get(vg(k), {}).get("n", vg(k) or "")
buurtnaam = lambda k: k.split("|")[2]
terrein = lambda n: n if n.startswith(("Bedrijv", "Industrie", "Business")) else "Bedrijventerrein " + n

KK = defaultdict(list)   # buurt -> [code, score, tekst]
def add(k, code, sc, txt): KK[k].append([code, int(max(0, min(100, sc))), txt])

# 1. lokale uitwisseling
byA = defaultdict(list)
for a, b, o, d, *_ in flows: byA[a].append((b, o, d))
for a, L in byA.items():
    tot = sum(o for _, o, _ in L); sc = 35 + 25 * math.log10(max(tot, 1) / 50 + 1) * 2 + (15 if (st(a, "op") or 0) >= 2 else 0)
    add(a, "uit", sc, f"Overschot overdag {getal(SM[a])} MWh per jaar; {getal(tot)} MWh valt samen met vraag in {', '.join(buurtnaam(b) for b, _, _ in L)} (zelfde voedingsgebied {VGN(a)}). Kans voor energiedelen, een energiehub of een buurtbatterij die de teruglevering lokaal houdt.")
for b, o in recv.items():
    if o >= 50: add(b, "ont", 30 + min(50, o / 20) + (15 if (st(b, "af") or 0) >= 2 else 0), f"Kan {getal(o)} MWh per jaar lokaal overschot uit nabije buurten opnemen, vooral rond het middaguur. Verschuifbare vraag (laden, warmtepompen met buffer, koeling) naar overdag vergroot dit.")
# 2. opslag/flex waar overschot overblijft
for a in SM:
    rest = SM[a] - matched.get(a, 0)
    if rest >= 150 and (st(a, "op") or 0) >= 2:
        add(a, "opsl", 40 + min(45, rest / 40), f"Na lokale uitwisseling blijft {getal(rest)} MWh overschot over in een gebied waar teruglevering {['vrij','beperkt','in onderzoek','vol'][st(a,'op')]} is. Opslag (batterij) of flexibele vraag ter plekke{f'; extra ruimte voor teruglevering verwacht vanaf {yr(a,"oin")}' if yr(a,'oin') else ''}.")
# 3. laden logistiek op lokale opwek
DCB = defaultdict(list)
for d in LG["dc"]:
    k = min(C, key=lambda k: math.hypot(C[k][0] - d[0], C[k][1] - d[1]))
    DCB[k].append(d)
for k, v in LG["b"].items():
    e = laad(v)
    if e < 1500 or k not in C: continue
    sn = sur_near(C[k], 3); z, w, nm = res_near(C[k], 3); dcs = DCB.get(k, [])
    if sn < 100 and z < 2: continue
    sc = 30 + min(30, e / 400) + min(25, sn / 60) + (10 if dcs else 0) + (5 if (st(k, "af") or 0) >= 2 else 0)
    add(k, "laad", sc, f"Laadvraag logistiek circa {getal(e / 1000, 1)} MWh per werkdag in 2030{f', {len(dcs)} distributiecentra' if dcs else ''}. Binnen 3 km {getal(sn)} MWh overschot uit buurten{f' en {getal1(z)} MW zon op veld' if z else ''}. Kans voor een laadplein met slim laden overdag en een batterij voor de nacht.")
# 4. woningbouw
for t in WB["t"]:
    ks = [x[0] for x in (t.get("b") or [])] or ([t["wk"]] if t.get("wk") else [])
    k = next((x for x in ks if x in C), None)
    if not k or (t.get("netto") or 0) < 40: continue
    w0 = (WA["b"].get(k) or [0])[0] or 0; af = st(k, "af") or 0; ya = yr(k, "oaf")
    if w0 >= 2500: add(k, "wko", 35 + min(35, t["netto"] / 15) + (15 if af >= 2 else 0), f"Woningbouwplan {t['n']} ({getal(t['netto'])} woningen) in een buurt met open WKO-potentie {getal(w0)} GJ/ha: collectieve WKO in plaats van losse luchtwarmtepompen beperkt de winterpiek.")
    if af >= 2: add(k, "wbn", 40 + min(40, t["netto"] / 12), f"Woningbouwplan {t['n']} ({getal(t['netto'])} woningen) in een gebied met wachtrij voor afname; {f'ruimte verwacht vanaf {ya}' if ya else 'geen datum bekend voor extra ruimte'}. Netbewust bouwen: eigen opwek, slimme laadpunten, batterij of een collectief contract.")
# 5. bedrijventerreinen
BT = []
for t in IB["t"]:
    bl = t["b"] if isinstance(t["b"], list) else json.loads(t["b"].replace("'", '"'))
    k = next((x[0] for x in bl if x[0] in ROW), None); c = t["c"]
    if not k: continue
    r = ROW[k]; z, w, nm = res_near(c, 3); hd = h2d(c); sn = sur_near(c, 3, k)
    pr = PROF.get(k, {}).get("p", {}); dag = None
    if pr:
        a = [h[0] or 0 for s in pr.values() for h in s]; dg = [h[0] or 0 for s in pr.values() for h in s[8:18]]
        dag = round(sum(dg) / max(sum(a), 1e-9) * 100) if sum(a) else None
    mc = int(t["mc"]) if str(t.get("mc", "")).isdigit() else 0
    dcs = sum(1 for d in LG["dc"] if math.hypot(d[0] - c[0], d[1] - c[1]) / KM <= 0.8)
    item = {"id": t["id"], "n": t["n"], "gem": t["gem"], "k": k, "c": c, "ha": float(t["netto"] or 0), "mc": mc,
            "af": round(r[3] or 0), "inv": round(r[4] or 0), "paf": r[6], "pin": r[7], "saf": st(k, "af"), "sop": st(k, "op"),
            "dag": dag, "z": z, "w": w, "nm": nm, "sn": sn, "h2": round(hd, 1), "dc": dcs, "ya": yr(k, "oaf"), "yi": yr(k, "oin")}
    why = []
    sc = 20 + min(25, item["af"] / 400)
    if z + w >= 2: sc += min(25, (z + w) * 1.2); why.append(f"{getal1(z + w)} MW zon en wind binnen 3 km ({', '.join(nm)})")
    if sn >= 100: sc += min(15, sn / 80); why.append(f"{getal(sn)} MWh overschot in buurten binnen 3 km")
    if (item["saf"] or 0) >= 2: sc += 10; why.append("wachtrij voor afname" + (f" tot circa {item['ya']}" if item["ya"] else ""))
    if dag and dag >= 50: sc += 5; why.append(f"{dag}% van de afname tussen 8 en 18 uur, dus goed te combineren met zon")
    if dcs: why.append(f"{dcs} distributiecentra op of bij het terrein")
    item["hub"] = int(min(100, sc)); item["why"] = why
    if pr: item["pf"] = {sz: [[round((h[0] or 0), 3) for h in pr[sz]], [round((h[1] or 0), 3) for h in pr[sz]]] for sz in ("Winter", "Zomer") if sz in pr}
    if hd <= 3 and (mc >= 4 or item["af"] >= 5000):
        item["h2s"] = int(min(100, 40 + (3 - hd) * 10 + mc * 5 + min(20, item["af"] / 1000)))
    BT.append(item)
    if item["hub"] >= 50: add(k, "hub", item["hub"], f"{terrein(t['n'])}: afname {getal(item['af'])} MWh per jaar. " + "; ".join(why) + ". Kans voor een energiehub met een groepscontract, gedeelde batterij en directe levering.")
    if item.get("h2s"): add(k, "h2", item["h2s"], f"{terrein(t['n'])} (milieucategorie {mc or 'onbekend'}) ligt op {getal(item['h2'], 1)} km van het waterstoftracé. Aansluiting verkennen voor proceswarmte of zwaar transport.")
# 6. zon in de pijplijn in volle gebieden: afzet in de buurt
for x in OP["pj"]:
    if x[1] != "z" or x[2] not in ("b", "l") or not x[7] or not x[9] or x[4] < 1: continue
    if (st(x[9], "op") or 0) < 2: continue
    near = sorted([b for b in BT if dist(b["c"], x[7]) <= 4], key=lambda b: -b["af"])[:2]
    if near: add(x[9], "pv", 45 + min(35, x[4]), f"{x[0]} ({getal1(x[4])} MW, pijplijn) ligt in een gebied met tekort voor teruglevering. Afzet dichtbij: {', '.join(b['n'] + ' (' + getal(b['af']) + ' MWh)' for b in near)}. Cable pooling, directe levering of een batterij achter de meter vergroot de kans op realisatie.")

# ---------------- gemeenten ----------------
GM = {}
for g in GEO["g"]:
    ks = [k for k in SM if k.startswith(g + "|")]
    s = sum(SM[k] for k in ks); m = sum(matched.get(k, 0) for k in ks)
    bio = OP["bio"].get(g, {}).get("tj"); bt = sum(bio) if bio else 0
    GM[g] = {"s": round(s), "m": round(m), "fl": sum(1 for f in flows if f[0].startswith(g + "|")), "bio": round(bt),
             "n": sum(len(KK[k]) for k in KK if k.startswith(g + "|"))}
KKo = {k: sorted(v, key=lambda x: -x[1]) for k, v in KK.items()}
SMo = {k: [round(SM[k]), round(DMM.get(k, 0)), round(matched.get(k, 0)), round(recv.get(k, 0)), round(midday(DM[k]))] for k in SM}
out = {"flows": flows[:400], "kk": KKo, "bt": BT, "gm": GM, "sm": SMo,
       "toel": "Gemiddelde dag per maand uit de kwartierdata (okt 2025 - sep 2026); uitwisseling binnen hetzelfde voedingsgebied en 6 km; indicatief."}
(WEB / "koppel.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":"), allow_nan=False), encoding="utf-8")
import collections
print("koppelkansen:", collections.Counter(x[0] for v in KK.values() for x in v), "| buurten", len(KK), "| terreinen", len(BT))
print("koppel.json", round((WEB / "koppel.json").stat().st_size / 1024), "KB")
