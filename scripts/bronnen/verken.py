#!/usr/bin/env python3
"""Verkent welke open bronnen er zijn (titels, licenties, adressen). Schrijft alleen naar de log."""
import concurrent.futures as cf, json, re, ssl, sys, time, urllib.parse, urllib.request

UA = {"User-Agent": "Mozilla/5.0 (open-data-verkenning)", "Accept": "*/*"}

def get(u, data=None, t=60, n=None, hdr=None):
    r = urllib.request.Request(u, data=data, headers={**UA, **(hdr or {})})
    with urllib.request.urlopen(r, timeout=t) as f:
        return f.read(n) if n else f.read()

def js(u, **k):
    return json.loads(get(u, **k).decode("utf-8", "replace"))

def kop(t):
    print("\n#### " + t, flush=True)

def ckan_zoek(q, fq=None, rows=40):
    p = {"q": q, "rows": rows}
    if fq: p["fq"] = fq
    return js("https://data.overheid.nl/data/api/3/action/package_search?" + urllib.parse.urlencode(p))["result"]

def regel(d, res=True):
    s = f"- {d.get('name')} | {d.get('title','')[:90]} | {d.get('authority','').split('/')[-1]} | {(d.get('license_id') or '').split('/')[-3:]} | {str(d.get('modified') or d.get('metadata_modified'))[:10]}"
    if res:
        for r in d.get("resources", [])[:8]:
            s += f"\n     {r.get('format','')[-12:]} {r.get('name','')[:50]} {r.get('url','')[:210]}"
    return s

def deel(naam, fn):
    t = time.time()
    try:
        out = fn()
    except Exception as e:
        out = f"FOUT {type(e).__name__}: {str(e)[:300]}"
    return naam, out, time.time() - t

taken = {}
def taak(naam):
    def w(f): taken[naam] = f; return f
    return w

@taak("CKAN provincie Drenthe")
def _():
    o = []
    for q in ('authority:"http://standaarden.overheid.nl/owms/terms/Drenthe_(provincie)"', 'authority:"http://standaarden.overheid.nl/owms/terms/Drenthe"'):
        try:
            r = ckan_zoek("*:*", q, 400); o.append(f"{q} -> {r['count']}")
            o += [regel(d, False) for d in r["results"]]
        except Exception as e: o.append(f"FOUT {e}")
    return "\n".join(o)

for q in ["energie Drenthe", "zonnepark", "laadpalen", "glastuinbouw kassen", "aquathermie", "rioolwaterzuivering", "restwarmte", "warmtenet",
          "batterij opslag", "hoogspanning", "waterstof", "aardgastransport leidingen", "geothermie", "elektrische voertuigen buurt", "energielabels woningen",
          "walstroom", "truckparking", "bedrijventerreinen energie", "natura 2000", "groen gas", "zonnepanelen vermogen buurten", "netcongestie", "hoofdverwarmingsinstallaties", "warmtepompen"]:
    def f(q=q):
        r = ckan_zoek(q, None, 12)
        return f"{r['count']} treffers\n" + "\n".join(regel(d) for d in r["results"])
    taken["CKAN zoek: " + q] = f

@taak("CBS-catalogus")
def _():
    d = js("https://opendata.cbs.nl/ODataCatalog/Tables?$format=json&$select=Identifier,Title,Period,Modified", t=120)["value"]
    pat = re.compile(r"energi|aardgas|elektricit|zonne|wind|warmte|verwarm|batterij|laadpunt|personenauto|label|huishoudensprognose|regionale prognose|bevolkingsprognose|wijken en buurten|hernieuwb|biogas|bedrijventerrein|woningvoorraad|voorraad woningen", re.I)
    r = [x for x in d if pat.search(x["Title"]) and str(x.get("Modified"))[:4] >= "2023"]
    return f"{len(d)} tabellen\n" + "\n".join(f"{x['Identifier']} | {x['Title'][:140]} | {x.get('Period')} | {str(x.get('Modified'))[:10]}" for x in sorted(r, key=lambda x: x["Title"]))

@taak("ArcGIS TenneT")
def _():
    o = []
    for q in ('"TenneT Assets"', "TenneT hoogspanning type:\"Feature Service\"", "orgid:WjozPuR5ROn6NZE8 type:\"Feature Service\""):
        r = js("https://www.arcgis.com/sharing/rest/search?" + urllib.parse.urlencode({"q": q, "f": "json", "num": 60, "sortField": "modified", "sortOrder": "desc"}))
        o.append(f"{q} -> {r.get('total')}")
        for x in r.get("results", []):
            o.append(f"- {x['title'][:80]} | {x['type']} | {x['owner']} | {x.get('url')} | {time.strftime('%Y-%m-%d', time.gmtime(x['modified']/1000))} | {re.sub('<[^>]+>',' ',str(x.get('licenseInfo')))[:160]}")
    return "\n".join(o)

@taak("RIVM WFS-lagen")
def _():
    t = get("https://data.rivm.nl/geo/alo/wfs?service=WFS&request=GetCapabilities", t=120).decode("utf-8", "replace")
    n = re.findall(r"<Name>(alo:[^<]+)</Name>\s*<Title>([^<]*)</Title>", t)
    pat = re.compile(r"wind|zon|energie|warmte|elektr|gas|laad|co2|natura|water|geoth|hoogspan|batter|biom|rwzi", re.I)
    return f"{len(n)} lagen\n" + "\n".join(f"{a} | {b}" for a, b in n if pat.search(a + b))

@taak("PBL-dataportaal")
def _():
    o = []
    for u in ("https://dataportaal.pbl.nl/", "https://dataportaal.pbl.nl/Startanalyse_aardgasvrije_buurten/", "https://dataportaal.pbl.nl/Startanalyse_aardgasvrije_buurten/2026/", "https://dataportaal.pbl.nl/VIVET/", "https://startanalyse.pbl.nl/", "https://startanalyse.pbl.nl/2026/gemeentedata", "https://www.pbl.nl/over-het-pbl/copyright"):
        try:
            t = get(u, t=40).decode("utf-8", "replace"); links = re.findall(r'href="([^"]+)"', t)
            o.append(f"{u} {len(t)} bytes\n   " + "\n   ".join(sorted(set(links))[:80])); o.append("   tekst: " + re.sub(r"\s+", " ", re.sub("<[^>]+>", " ", t))[:900])
        except Exception as e: o.append(f"{u} FOUT {e}")
    return "\n".join(o)

@taak("NDW open data")
def _():
    t = get("https://opendata.ndw.nu/").decode("utf-8", "replace")
    return re.sub(r"\s+", " ", re.sub("<[^>]+>", " ", t))[:6000] + "\n" + "\n".join(sorted(set(re.findall(r'href="([^"]+)"', t))))[:6000]

@taak("Provincie Drenthe geoservers")
def _():
    o = []
    for b in ("https://kaartportaal.drenthe.nl/server/rest/services", "https://geo.drenthe.nl/arcgis/rest/services", "https://geoservices.drenthe.nl/arcgis/rest/services", "https://kaartportaal.drenthe.nl/arcgis/rest/services"):
        try:
            r = js(b + "?f=json", t=40); o.append(f"{b}: mappen {r.get('folders')} diensten {[s['name'] for s in r.get('services', [])]}")
            for m in r.get("folders", []):
                try:
                    q = js(f"{b}/{urllib.parse.quote(m)}?f=json", t=40); o.append(f"  {m}: {[s['name']+'/'+s['type'] for s in q.get('services', [])]}")
                except Exception as e: o.append(f"  {m}: FOUT {e}")
        except Exception as e: o.append(f"{b} FOUT {e}")
    return "\n".join(o)

@taak("KNMI uurgegevens")
def _():
    d = urllib.parse.urlencode({"start": "2025100101", "end": "2025100224", "stns": "279:280", "vars": "T:Q:FH:SQ", "fmt": "json"}).encode()
    return get("https://www.daggegevens.knmi.nl/klimatologie/uurgegevens", data=d, t=60).decode()[:1200]

@taak("PDOK API's")
def _():
    o = []
    for u in ("https://service.pdok.nl/cbs/wijkenbuurten/2025/wfs/v1_0?service=WFS&request=GetCapabilities", "https://service.pdok.nl/rvo/natura2000/wfs/v1_0?service=WFS&request=GetCapabilities",
              "https://api.pdok.nl/brt/top10nl/ogc/v1/collections?f=json", "https://service.pdok.nl/provincies/grondwaterbeschermingsgebieden/wfs/v1_0?service=WFS&request=GetCapabilities",
              "https://service.pdok.nl/enexis/elektriciteitsnetten/wfs/v1_0?service=WFS&request=GetCapabilities"):
        try:
            t = get(u, t=60).decode("utf-8", "replace")
            o.append(u + "\n   " + ", ".join(re.findall(r"<(?:wfs:)?Name>([^<]+)</(?:wfs:)?Name>", t)[:60]) + (" ".join(re.findall(r'"id"\s*:\s*"([^"]+)"', t)[:80])))
        except Exception as e: o.append(f"{u} FOUT {e}")
    return "\n".join(o)

@taak("Overpass")
def _():
    q = '[out:json][timeout:90];area["ISO3166-2"="NL-DR"]->.a;(nwr["power"~"^(substation|plant|generator)$"](area.a);way["power"~"^(line|cable)$"](area.a););out tags center 5;out count;'
    for b in ("https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter", "https://overpass.private.coffee/api/interpreter"):
        try: return b + "\n" + get(b, data=urllib.parse.urlencode({"data": q}).encode(), t=120).decode()[:2500]
        except Exception as e: print("overpass", b, e)
    return "geen"

@taak("RVO-pagina's")
def _():
    o = []
    for u in ("https://www.rvo.nl/over-ons/open-data", "https://www.rvo.nl/subsidies-financiering/sde/feiten-en-cijfers", "https://www.rvo.nl/subsidies-financiering/isde/feiten-en-cijfers"):
        try:
            t = get(u, t=40).decode("utf-8", "replace")
            o.append(u + "\n   " + "\n   ".join(sorted({l for l in re.findall(r'href="([^"]+)"', t) if re.search(r"\.(xlsx|csv|zip|ods)|data", l)})[:50]))
        except Exception as e: o.append(f"{u} FOUT {e}")
    for u in ("https://rvo.b3p.nl/geoserver/WarmteAtlas/wfs?service=WFS&request=GetCapabilities",):
        try:
            t = get(u, t=60).decode("utf-8", "replace"); o.append(u + "\n   " + "\n   ".join(f"{a} | {b}" for a, b in re.findall(r"<Name>([^<]+)</Name>\s*<Title>([^<]*)</Title>", t)))
        except Exception as e: o.append(f"{u} FOUT {e}")
    return "\n".join(o)

@taak("Enexis")
def _():
    o = []
    for u in ("https://www.enexis.nl/over-ons/open-data", "https://www.enexis.nl/open-data"):
        try:
            t = get(u, t=40).decode("utf-8", "replace"); o.append(u + "\n   " + "\n   ".join(sorted({l for l in re.findall(r'(?:href=|")(https?://[^"]+\.(?:zip|csv|xlsx|pdf)[^"]*)', t)})[:80]))
        except Exception as e: o.append(f"{u} FOUT {e}")
    return "\n".join(o)

if __name__ == "__main__":
    with cf.ThreadPoolExecutor(8) as ex:
        res = {n: r for n, r in ((f.result()[0], f.result()) for f in cf.as_completed([ex.submit(deel, n, f) for n, f in taken.items()]))}
    for n in taken:
        _, out, s = res[n]; kop(f"{n} ({s:.0f}s)"); print(out)
