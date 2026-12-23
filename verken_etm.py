"""Eenmalige verkenning van het ETM (tijdelijke branch). Schrijft alles naar verken/."""
import gzip, json, re, sys, time, urllib.request, urllib.error
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
UIT = Path("verken"); UIT.mkdir(exist_ok=True)
KOP = {"User-Agent": "etm-cijfers/1.0 (python)", "Accept": "*/*"}
API = "https://engine.energytransitionmodel.com/api/v3"

def haal(url, body=None, method=None, accept="application/json", t=240, tries=3):
    d = json.dumps(body).encode() if body is not None else None
    for i in range(tries):
        try:
            r = urllib.request.Request(url, data=d, method=method or ("POST" if d else "GET"), headers={**KOP, "Accept": accept, "Content-Type": "application/json"})
            with urllib.request.urlopen(r, timeout=t) as f:
                return f.status, f.read()
        except urllib.error.HTTPError as e:
            x = e.read()[:400]
            if e.code < 500 or i == tries - 1: return e.code, x
        except Exception as e:
            if i == tries - 1: return 0, str(e).encode()
        time.sleep(4 * (i + 1))

def js(url, **k):
    s, b = haal(url, **k)
    try: return s, json.loads(b)
    except ValueError: return s, b[:300]

# 1. gebieden
s, a = js(API + "/areas")
print("areas", s, len(a) if isinstance(a, list) else a)
(UIT / "areas.json").write_text(json.dumps([x for x in a if re.match(r"(PV|nl|GM01(06|09|14|18|19)|GM16(80|81|90|99)|GM17(01|30|31)|DE)", str(x.get("area")))], ensure_ascii=False, indent=0))
for x in a:
    if re.match(r"(PV|nl)", str(x.get("area"))): print("  ", x.get("area"), x.get("analysis_year"), x.get("useable"), len(x))

# 2. opgeslagen scenario's
def saved(i):
    s, d = js(f"https://my.energytransitionmodel.com/api/v1/saved_scenarios/{i}", tries=1, t=30)
    return d if s == 200 and isinstance(d, dict) else {"id": i, "fout": s}
with ThreadPoolExecutor(6) as ex:
    d = list(ex.map(saved, [*range(19880, 19990), *range(21130, 21232)]))
(UIT / "saved.json").write_text(json.dumps(d, ensure_ascii=False, indent=0))
for x in d:
    if x.get("title"): print("  ", x["id"], x.get("scenario_id"), x.get("version"), x.get("area_code"), x.get("end_year"), x["title"][:90])
for p in ("https://my.energytransitionmodel.com/api/v1/featured_scenarios", "https://my.energytransitionmodel.com/api/v1/collections", "https://my.energytransitionmodel.com/featured_scenarios.json"):
    s, x = js(p, tries=1); print(p, s, str(x)[:600])
    if s == 200: (UIT / (p.rsplit("/", 1)[1].split(".")[0] + ".json")).write_text(json.dumps(x, ensure_ascii=False))

# 3. rekenkern van de bevroren versie
for h in ("https://2025-01.engine.energytransitionmodel.com", "https://engine.2025-01.energytransitionmodel.com", "https://2025-01-engine.energytransitionmodel.com"):
    s, x = js(h + "/api/v3/scenarios/506", tries=1, t=30); print(h, s, str(x)[:400])

# 4. alles van een scenario: Drenthe KM 2050
s, k = js(API + "/scenarios", body={"scenario": {"scenario_id": 1388253}}); print("kopie", s, str(k)[:900])
sid = k["id"]
s, inp = js(f"{API}/scenarios/{sid}/inputs"); print("inputs", s, len(inp))
(UIT / "inputs-PV22-km50.json").write_text(json.dumps(inp, ensure_ascii=False))
for n in ("sankey", "energy_flow", "production_parameters", "application_demands", "storage_parameters", "costs_parameters", "molecule_flow", "direct_emissions"):
    s, b = haal(f"{API}/scenarios/{sid}/{n}", accept="text/csv"); print(n, s, len(b), b[:300])
    if s == 200: (UIT / f"{n}-PV22-km50.csv").write_bytes(b)
for n in ("merit_order", "electricity_price", "residual_load", "heat_network_lt", "heat_network_mt", "heat_network_ht", "heat_network", "hydrogen", "network_gas", "household_heat", "buildings_heat", "agriculture_heat", "hydrogen_integral_cost", "loss_of_load"):
    s, b = haal(f"{API}/scenarios/{sid}/curves/{n}.csv", accept="text/csv"); print("curve", n, s, len(b), b[:260])
    if s == 200: (UIT / f"curve-{n}-PV22-km50.csv.gz").write_bytes(gzip.compress(b, 9))
q = ["network_lv_load_curve", "network_mv_load_curve", "network_hv_load_curve", "lv_net_peak_load_present", "lv_net_peak_load_future", "lv_net_capacity_present", "mv_net_peak_load_present", "mv_net_peak_load_future", "hv_net_peak_load_future",
     "dashboard_energy_demand_primary_of_final", "dashboard_energy_import_netto", "dashboard_renewability", "dashboard_reduction_of_co2_emissions_versus_1990", "dashboard_total_costs"]
s, g = js(f"{API}/scenarios/{sid}", body={"gqueries": q}, method="PUT"); print("gq", s, {k: (str(v)[:160]) for k, v in (g.get("gqueries") or {}).items()} if isinstance(g, dict) else g, str(g.get("errors"))[:400] if isinstance(g, dict) else "")
# 5. gegevens van de dataset
for u in ("https://data.energytransitionmodel.com/datasets/PV22.json", "https://data.energytransitionmodel.com/api/v1/exports/PV22", "https://data.energytransitionmodel.com/datasets/PV22"):
    s, b = haal(u, tries=1); print(u, s, len(b), b[:300])
    if s == 200: (UIT / ("etlocal-" + re.sub(r"\W+", "-", u[-14:]) + ".txt")).write_bytes(b)
