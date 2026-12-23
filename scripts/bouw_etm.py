"""Haalt cijfers uit het Energie Transitie Model (ETM, Quintel) op en schrijft data/etm.json.

Draait zonder extra pakketten (alleen de standaardbibliotheek), zodat het in GitHub Actions
kan draaien: .github/workflows/etm.yml. Lokaal:  python scripts/bouw_etm.py [uitvoerpad]

Welke gebieden en scenario's worden opgehaald staat in scripts/etm_scenarios.json:
- per gebied (CBS-code, bijvoorbeeld PV22 voor de provincie Drenthe of GM0106 voor Assen)
  maakt het script altijd een nieuw scenario aan ("start"). Dat geeft de startsituatie van de
  ETM-dataset (het analysejaar) met de standaardwaarden van het model;
- daarnaast optioneel scenario-id's: de Koersvaste Middenweg 2040 en 2050 van Netbeheer Nederland
  (voor de provincie openbaar sinds november 2025), en later het KM25-basisscenario, het lokaal
  verrijkte scenario en het visiescenario (de ETM-basisset van het LOE, verwacht januari 2027).

Het script vraagt van elk scenario een kopie op, zodat het gedeelde scenario niet verandert.
Per scenario worden opgehaald (waarde in het startjaar en in het eindjaar):
- A. vraag: finaal energiegebruik per sector en per energiedrager (energetisch, PJ);
- B. aanbod: elektriciteitsproductie per bron (MJ);
- C. import en onbalans: netto import, piekvraag en tekort, en de residuele last per uur
     (samengevat per dag en als aantal uren overschot of tekort);
- D. besparing: primair energiegebruik door finale vraag.

API-documentatie: https://docs.energytransitionmodel.com/api/intro
Definities van de gqueries: https://github.com/quintel/etsource/tree/master/gqueries
"""
import csv
import io
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

API = os.environ.get("ETM_API", "https://engine.energytransitionmodel.com/api/v3")
FRONT = "https://energytransitionmodel.com/scenarios/"
HERE = Path(__file__).resolve().parent
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else HERE.parent / "data" / "etm.json"
CONFIG = json.load(open(HERE / "etm_scenarios.json", encoding="utf-8"))

SECTOREN = ["households", "buildings", "industry", "agriculture", "transport", "energy_sector", "other_sector", "bunkers"]
DRAGERS = ["electricity", "natural_gas_and_derivatives", "heat", "hydrogen", "oil_and_derivatives",
           "biomass_products", "ambient", "solar", "geothermal", "coal_and_derivatives", "waste_mix",
           "ammonia", "methanol"]
BRONNEN = ["solar", "wind", "biogas", "greengas", "natural_gas", "hydrogen", "waste", "wood_pellets",
           "bio_oil", "geothermal", "hydro", "coal", "coal_gas", "lignite", "oil", "uranium",
           "torrefied_biomass_pellets"]
OVERIG = ["net_import_of_energy", "primary_demand_caused_by_final_demand", "share_of_renewable_electricity",
          "total_electricity_produced", "total_electricity_consumed", "total_renewable_electricity_produced",
          "total_electricity_demand_peak", "total_electricity_demand_volume", "power_shortage_peak",
          "power_shortage_hours", "power_shortage_volume", "number_of_residences",
          "share_of_heat_pump_in_heat_produced_in_households"]
GQ = ([f"final_demand_from_{s}_energetic" for s in SECTOREN]
      + [f"final_demand_of_{d}_energetic" for d in DRAGERS]
      + [f"electricity_produced_from_{b}" for b in BRONNEN] + OVERIG)


def call(method, path, body=None, accept="application/json", tries=4):
    url = path if path.startswith("http") else API + path
    data = json.dumps(body).encode() if body is not None else None
    for i in range(tries):
        req = urllib.request.Request(url, data=data, method=method, headers={
            "Accept": accept, "Content-Type": "application/json",
            "User-Agent": "etm-cijfers/1.0 (python)"})
        try:
            with urllib.request.urlopen(req, timeout=180) as r:
                raw = r.read()
                return raw.decode("utf-8") if accept != "application/json" else json.loads(raw)
        except urllib.error.HTTPError as e:
            txt = e.read().decode("utf-8", "replace")
            if e.code in (400, 404, 422):
                try:
                    return {"_status": e.code, **json.loads(txt)}
                except ValueError:
                    return {"_status": e.code, "errors": [txt[:300]]}
            err = f"HTTP {e.code}: {txt[:200]}"
        except (urllib.error.URLError, TimeoutError) as e:
            err = str(e)
        time.sleep(5 * (i + 1))
    raise RuntimeError(f"{method} {url} mislukt: {err}")


def gebieden():
    """Zoekt per CBS-code (PV22, GM0106, ...) de ETM-gebiedscode (bijvoorbeeld 'PV22_drenthe')."""
    areas = call("GET", "/areas")
    per = {}
    for a in areas:
        code = str(a.get("area", ""))
        per.setdefault(code.split("_")[0].upper(), []).append(a)
    res = {}
    for cbs, g in CONFIG["gebieden"].items():
        kand = per.get(cbs.upper(), [])
        if not kand:
            print(f"  {cbs} {g['naam']}: geen ETM-gebied gevonden")
            continue
        # meest recente dataset (hoogste analysejaar) eerst
        kand.sort(key=lambda a: (a.get("analysis_year") or 0), reverse=True)
        res[cbs] = {"naam": g["naam"], "area": kand[0]["area"], "jaar": kand[0].get("analysis_year")}
    return res


def gqueries(sid):
    keys, out, fout = list(GQ), {}, []
    while keys:
        r = call("PUT", f"/scenarios/{sid}", {"gqueries": keys})
        errs = r.get("errors") or []
        if errs:
            # onbekende gqueries weglaten en opnieuw proberen
            woorden = set(re.findall(r"[a-z0-9_]+", " ".join(map(str, errs))))
            bad = [k for k in keys if k in woorden]
            if not bad:
                raise RuntimeError(f"scenario {sid}: {errs[:3]}")
            fout += bad
            keys = [k for k in keys if k not in bad]
            continue
        for k, v in (r.get("gqueries") or {}).items():
            out[k] = [v.get("present"), v.get("future"), v.get("unit")]
        break
    if fout:
        print(f"    weggelaten (onbekend in deze modelversie): {', '.join(fout)}")
    return out


def residuele_last(sid):
    """Residuele last per uur (vraag min aanbod) voor elektriciteit, samengevat."""
    txt = call("GET", f"/scenarios/{sid}/curves/residual_load.csv", accept="text/csv")
    if isinstance(txt, dict):
        return None
    rows = list(csv.reader(io.StringIO(txt)))
    if len(rows) < 100:
        return None
    kop = [k.strip() for k in rows[0]]
    kol = next((i for i, k in enumerate(kop) if "electricity" in k.lower()), None)
    if kol is None:
        kol = next((i for i, k in enumerate(kop) if k.lower() not in ("time", "hour", "datetime")), None)
    v = []
    for r in rows[1:]:
        try:
            v.append(float(r[kol]))
        except (ValueError, IndexError):
            pass
    if len(v) < 8000:
        return None
    dag = [v[i:i + 24] for i in range(0, len(v) - len(v) % 24, 24)]
    return {"kolom": kop[kol], "eenheid": "MW",
            "uren_tekort": sum(1 for x in v if x > 0), "uren_overschot": sum(1 for x in v if x < 0),
            "max": round(max(v), 1), "min": round(min(v), 1),
            "dag_max": [round(max(d), 1) for d in dag], "dag_min": [round(min(d), 1) for d in dag]}


def scenario(area, sid_bron, eindjaar=2050):
    body = {"scenario": {"scenario_id": sid_bron}} if sid_bron else {"scenario": {"area_code": area, "end_year": eindjaar}}
    r = call("POST", "/scenarios", body)
    if r.get("errors") or "id" not in r:
        raise RuntimeError(f"scenario aanmaken voor {area} mislukt: {r.get('errors')}")
    sid = r["id"]
    res = {"bron_id": sid_bron, "kopie_id": sid, "url": FRONT + str(sid_bron or sid),
           "startjaar": r.get("start_year"), "eindjaar": r.get("end_year"), "q": gqueries(sid)}
    try:
        res["rl"] = residuele_last(sid)
    except RuntimeError as e:
        print("    residuele last niet gelukt:", e)
        res["rl"] = None
    return res


def main():
    print("ETM-gebieden zoeken ...")
    gb = gebieden()
    SOORTEN = CONFIG.get("soorten", {})
    for cbs, g in gb.items():
        ids = {k: v for k, v in (CONFIG.get("scenarios", {}).get(cbs) or {}).items() if v}
        todo = {"start": None, **ids}
        g["scenarios"] = {}
        for soort, sid in todo.items():
            print(f"  {g['naam']} ({g['area']}): {soort} {sid or '(nieuw)'}")
            try:
                g["scenarios"][soort] = scenario(g["area"], sid)
            except RuntimeError as e:
                print("    mislukt:", e)
    out = {"meta": {"opgehaald": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%MZ"), "api": API,
                    "bron": "Energie Transitie Model (Quintel Intelligence)",
                    "soorten": SOORTEN, "sectoren": SECTOREN, "dragers": DRAGERS, "bronnen": BRONNEN},
           "gebieden": gb}
    OUT.parent.mkdir(parents=True, exist_ok=True)
    json.dump(out, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    n = sum(len(g.get("scenarios", {})) for g in gb.values())
    print(f"{OUT} geschreven: {len(gb)} gebieden, {n} scenario's")
    if n == 0:
        sys.exit("Geen enkel scenario opgehaald")


if __name__ == "__main__":
    main()
