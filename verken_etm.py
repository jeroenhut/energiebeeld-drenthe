"""Tweede verkenning: vaste modelversie (2025.01) naast de bijgewerkte, voor Drenthe, de buren en Nederland. Schrijft verken2/."""
import csv, gzip, io, json, sys, time, urllib.request, urllib.error
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
UIT = Path("verken2"); UIT.mkdir(exist_ok=True)
KOP = {"User-Agent": "etm-cijfers/1.0 (python)"}
VAST, NU = "https://2025-01.engine.energytransitionmodel.com/api/v3", "https://engine.energytransitionmodel.com/api/v3"
VRAGEN = json.load(open("vragen.json"))

def haal(url, body=None, method=None, accept="application/json", t=240, tries=3):
    d = json.dumps(body).encode() if body is not None else None
    for i in range(tries):
        try:
            r = urllib.request.Request(url, data=d, method=method or ("POST" if d else "GET"), headers={**KOP, "Accept": accept, "Content-Type": "application/json"})
            with urllib.request.urlopen(r, timeout=t) as f: return f.status, f.read()
        except urllib.error.HTTPError as e:
            x = e.read()
            if e.code < 500 or i == tries - 1: return e.code, x
        except Exception as e:
            if i == tries - 1: return 0, str(e).encode()
        time.sleep(4 * (i + 1))

def js(url, **k):
    s, b = haal(url, **k)
    try: return s, json.loads(b)
    except ValueError: return s, b[:300]

s, a = js(VAST + "/areas"); print("vaste gebieden", s, len(a) if isinstance(a, list) else a)
(UIT / "areas-vast.json").write_text(json.dumps([x for x in a if str(x.get("area")).startswith(("PV", "nl"))], ensure_ascii=False))
for x in a:
    if str(x.get("area")).startswith(("PV", "nl")): print("  ", x.get("area"), x.get("analysis_year"), x.get("useable"), x.get("number_of_inhabitants"), x.get("number_of_residences"))

TAKEN = []
for g, gebied, v40, v50, n40, n50 in [("PV22", "PV22_drenthe", 20140, 20169, 1388163, 1388253), ("PV20", "PV20_groningen", 20135, 20177, 1388171, 1388261),
        ("PV21", "PV21_fryslan", 20138, 20173, 1388167, 1388257), ("PV23", "PV23_overijssel", 20142, 20185, 1388180, 1388270), ("NL", "nl2023", 504, 506, 1313476, 1316384)]:
    TAKEN += [(g, "nu", NU, {"area_code": gebied, "end_year": 2050}), (g, "vast40", VAST, {"scenario_id": v40}), (g, "vast50", VAST, {"scenario_id": v50}),
              (g, "nieuw40", NU, {"scenario_id": n40}), (g, "nieuw50", NU, {"scenario_id": n50})]
TAKEN.append(("PV22", "vaststart", VAST, {"area_code": "PV22_drenthe", "end_year": 2050}))
TAKEN.append(("NL", "vaststart", VAST, {"area_code": "nl2019", "end_year": 2050}))

def taak(t):
    try: return _taak(t)
    except Exception as e:
        import traceback; return [f"== {t[0]} {t[1]} MISLUKT", traceback.format_exc()]
def _taak(t):
    g, naam, api, body = t; log = [f"== {g} {naam}"]; t0 = time.time()
    s, k = js(api + "/scenarios", body={"scenario": body})
    if not isinstance(k, dict) or "id" not in k: return log + [f"kopie mislukt {s} {str(k)[:300]}"]
    sid, uit = k["id"], {"id": k["id"], "gebied": k.get("area_code"), "start": k.get("start_year"), "eind": k.get("end_year"), "q": {}}
    rest = list(VRAGEN); fout = []
    while rest:
        s, r = js(f"{api}/scenarios/{sid}", body={"gqueries": rest}, method="PUT")
        if isinstance(r, dict) and r.get("errors"):
            tekst = " ".join(map(str, r["errors"])); weg = [q for q in rest if q in tekst.replace("'", " ").replace('"', " ").replace(",", " ").replace(".", " ").split()]
            if not weg: log.append("onbekende fout: " + tekst[:400]); break
            fout += weg; rest = [q for q in rest if q not in weg]; continue
        if not isinstance(r, dict): log.append(f"PUT {s} {r[:300]}"); break
        uit["q"] = {q: [v.get("present"), v.get("future"), v.get("unit")] for q, v in (r.get("gqueries") or {}).items()}; break
    uit["onbekend"] = fout
    s, b = haal(f"{api}/scenarios/{sid}/sankey", accept="text/csv"); log.append(f"sankey {s} {len(b)}")
    if s == 200: (UIT / f"sankey-{g}-{naam}.csv").write_bytes(b)
    s, inp = js(f"{api}/scenarios/{sid}/inputs"); log.append(f"inputs {s} {len(inp)}")
    if s == 200: (UIT / f"inputs-{g}-{naam}.json").write_text(json.dumps({i: [v.get("default"), v.get("user"), v.get("unit"), v.get("min"), v.get("max")] for i, v in inp.items()}))
    for c in ("merit_order", "residual_load", "electricity_price"):
        s, b = haal(f"{api}/scenarios/{sid}/curves/{c}.csv", accept="text/csv")
        if s != 200: log.append(f"{c} {s} {b[:120]}"); continue
        if c == "merit_order":
            r = csv.reader(io.StringIO(b.decode())); kop = next(r); rijen = [[float(x or 0) for x in rij[1:]] for rij in r]
            som = [sum(k) for k in zip(*rijen)]; houd = [i for i, x in enumerate(som) if x > .5]
            uit["merit"] = {kop[i + 1]: [round(som[i], 1), round(max(x[i] for x in rijen), 1)] for i in houd}
            buf = io.StringIO(); w = csv.writer(buf); w.writerow([kop[i + 1] for i in houd]); w.writerows([[round(x[i], 1) for i in houd] for x in rijen])
            (UIT / f"merit-{g}-{naam}.csv.gz").write_bytes(gzip.compress(buf.getvalue().encode(), 9))
        else: (UIT / f"{c}-{g}-{naam}.csv.gz").write_bytes(gzip.compress(b, 9))
    (UIT / f"q-{g}-{naam}.json").write_text(json.dumps(uit, ensure_ascii=False))
    log.append(f"{uit['gebied']} {uit['start']} {uit['eind']} {len(uit['q'])} antwoorden, onbekend {len(fout)}: {fout[:200]} in {time.time() - t0:.0f} s"); return log
with ThreadPoolExecutor(6) as ex:
    for l in ex.map(taak, TAKEN): print("\n".join(l), flush=True)
