#!/usr/bin/env python3
"""Haalt open bronnen op, knipt Drenthe eruit en bewaart ze in bronnen/.

Draait in GitHub Actions (.github/workflows/bronnen.yml). Lokaal kan ook:
    pip install -r scripts/bronnen/requirements.txt
    python scripts/bronnen/ophalen.py            alle bronnen
    python scripts/bronnen/ophalen.py knmi cbs   alleen bronnen waarvan de id zo begint

Per bron staat in bronnen/register.json wat het is, van wie, met welke licentie en waar hij op
de site wordt gebruikt. Dit script vult daar alleen de datum en het aantal regels aan.
Lukt een bron niet, dan blijft het vorige bestand staan en gaat het script door.
Daarna maakt scripts/bouw_gebied.py er data voor de site van.
"""
import csv
import gzip
import io
import json
import re
import sys
import time
import traceback
import urllib.error
import urllib.parse
import urllib.request
import zipfile
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
UIT = ROOT / "bronnen"
REG = UIT / "register.json"
UA = {"User-Agent": "Mozilla/5.0 (open-data ophalen)", "Accept": "*/*"}

GEM = {"0106": "Assen", "0109": "Coevorden", "0114": "Emmen", "0118": "Hoogeveen", "0119": "Meppel",
       "1680": "Aa en Hunze", "1681": "Borger-Odoorn", "1690": "De Wolden", "1699": "Noordenveld",
       "1701": "Westerveld", "1730": "Tynaarlo", "1731": "Midden-Drenthe"}
BBOX_WGS = (6.10, 52.60, 7.12, 53.22)            # lon/lat, ruim om Drenthe
BBOX_RD = (203000, 511000, 271000, 581000)       # x/y Rijksdriehoek, ruim om Drenthe

BRONNEN = {}


def bron(naam):
    def w(f):
        BRONNEN[naam] = f
        return f
    return w


# ---------------------------------------------------------------- hulpfuncties
def haal(url, t=120, pogingen=3, data=None):
    for i in range(pogingen):
        try:
            r = urllib.request.Request(url, headers=UA, data=data)
            with urllib.request.urlopen(r, timeout=t) as f:
                return f.read()
        except urllib.error.HTTPError as e:
            if e.code in (400, 401, 403, 404, 410) or i == pogingen - 1:
                raise RuntimeError(f"HTTP {e.code} {url[:200]} {e.read()[:300]!r}") from None
        except Exception:
            if i == pogingen - 1:
                raise
        time.sleep(4 * (i + 1))


def js(url, **k):
    return json.loads(haal(url, **k).decode("utf-8-sig", "replace"))


def q(d):
    return urllib.parse.urlencode(d, quote_via=urllib.parse.quote)


def schrijf_csv(pad, kop, rijen):
    p = UIT / pad
    p.parent.mkdir(parents=True, exist_ok=True)
    with open(p, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(kop)
        w.writerows(rijen)
    return len(rijen)


def rond(c, n=5):
    if isinstance(c, (int, float)):
        return round(c, n)
    return [rond(x, n) for x in c]


def schrijf_geojson(pad, feats, n=5):
    p = UIT / pad
    p.parent.mkdir(parents=True, exist_ok=True)
    out = [{"type": "Feature", "properties": f["properties"],
            "geometry": {"type": f["geometry"]["type"], "coordinates": rond(f["geometry"]["coordinates"], n)}}
           for f in feats if f.get("geometry")]
    with open(p, "w", encoding="utf-8") as f:
        f.write('{"type":"FeatureCollection","features":[\n')
        f.write(",\n".join(json.dumps(x, ensure_ascii=False, separators=(",", ":")) for x in out))
        f.write("\n]}\n")
    return len(out)


# ---------------------------------------------------------------- CBS StatLine
def cbs_rijen(tabel, filt=None, select=None):
    p = {"$format": "json"}
    if filt:
        p["$filter"] = filt
    if select:
        p["$select"] = select
    url = f"https://opendata.cbs.nl/ODataFeed/odata/{tabel}/TypedDataSet?" + q(p)
    rijen = []
    while url:
        d = js(url, t=180)
        rijen += d.get("value", [])
        url = d.get("odata.nextLink") or d.get("@odata.nextLink")
    return rijen


def cbs_dim(tabel, dim):
    try:
        d = js(f"https://opendata.cbs.nl/ODataApi/odata/{tabel}/{dim}?" + q({"$format": "json"}), t=120)["value"]
        return {x["Key"].strip(): x["Title"].strip() for x in d}
    except Exception as e:
        print("   dimensie", dim, "niet gelukt:", str(e)[:120])
        return {}


def cbs_kolommen(tabel):
    d = js(f"https://opendata.cbs.nl/ODataApi/odata/{tabel}/DataProperties?" + q({"$format": "json"}), t=120)["value"]
    info = js(f"https://opendata.cbs.nl/ODataApi/odata/{tabel}/TableInfos?" + q({"$format": "json"}), t=120)["value"][0]
    return d, info


def cbs_opslaan(tabel, pad, rijen, dims=None, laat_weg=()):
    """Schrijft de rijen met leesbare namen voor de dimensies en een kolomuitleg ernaast."""
    kol, info = cbs_kolommen(tabel)
    dims = dims or {}
    velden = [k["Key"] for k in kol if k.get("Key") and k.get("Type") != "TopicGroup" and k["Key"] not in laat_weg]
    velden = [v for v in velden if rijen and v in rijen[0]]
    uit = []
    for r in rijen:
        rij = []
        for v in velden:
            x = r.get(v)
            x = x.strip() if isinstance(x, str) else x
            if v in dims:
                x = dims[v].get(x, x)
            rij.append("" if x is None else x)
        uit.append(rij)
    n = schrijf_csv(pad, velden, uit)
    schrijf_csv(re.sub(r"\.csv$", "-kolommen.csv", pad), ["kolom", "titel", "eenheid", "toelichting"],
                [[k["Key"], k.get("Title") or "", k.get("Unit") or "", re.sub(r"\s+", " ", k.get("Description") or "")[:400]]
                 for k in kol if k.get("Key") in velden])
    print(f"   {tabel} | {info.get('Title')} | {info.get('Period')} | {info.get('Modified')} | {n} rijen, {len(velden)} kolommen")
    return n


def cbs_buurten(tabel, pad, extra=None, regio="WijkenEnBuurten"):
    """Alle gemeenten, wijken en buurten van Drenthe uit een wijk- en buurttabel."""
    rijen = []
    for code in GEM:
        f = f"substringof('{code}',{regio})"
        if extra:
            f += " and " + extra
        for r in cbs_rijen(tabel, f):
            c = r[regio].strip()
            if c[2:6] == code and c[:2] in ("GM", "WK", "BU"):
                rijen.append(r)
    namen = {}
    for code in GEM:
        d = js(f"https://opendata.cbs.nl/ODataApi/odata/{tabel}/{regio}?" + q({"$format": "json", "$filter": f"substringof('{code}',Key)", "$select": "Key,Title"}), t=120)["value"]
        namen.update({x["Key"].strip(): x["Title"].strip() for x in d})
    for r in rijen:
        r["Naam"] = namen.get(r[regio].strip(), "")
    kol, info = cbs_kolommen(tabel)
    dimkeys = [k["Key"] for k in kol if k.get("Type") in ("Dimension", "TimeDimension") and k["Key"] != regio]
    dims = {k: cbs_dim(tabel, k) for k in dimkeys}
    velden = [k["Key"] for k in kol if k.get("Key") and k.get("Type") != "TopicGroup" and rijen and k["Key"] in rijen[0]]
    velden = [regio, "Naam"] + [v for v in velden if v != regio]
    uit = []
    for r in sorted(rijen, key=lambda r: (r[regio][2:], r[regio][:2])):
        rij = []
        for v in velden:
            x = r.get(v)
            x = x.strip() if isinstance(x, str) else x
            if v in dims:
                x = dims[v].get(x, x)
            rij.append("" if x is None else x)
        uit.append(rij)
    n = schrijf_csv(pad, velden, uit)
    schrijf_csv(re.sub(r"\.csv$", "-kolommen.csv", pad), ["kolom", "titel", "eenheid", "toelichting"],
                [[k["Key"], k.get("Title") or "", k.get("Unit") or "", re.sub(r"\s+", " ", k.get("Description") or "")[:400]]
                 for k in kol if k.get("Key") in velden])
    print(f"   {tabel} | {info.get('Title')} | {info.get('Period')} | {n} rijen, {len(velden)} kolommen: {velden[:60]}")
    return n


REGIOS = {**{"GM" + k: v for k, v in GEM.items()}, "PV22": "Drenthe (provincie)", "NL01": "Nederland"}


def cbs_regio(tabel, pad, regio="RegioS", extra=None, codes=None):
    codes = codes or list(REGIOS)
    rijen = []
    for i in range(0, len(codes), 7):
        f = "(" + " or ".join(f"{regio} eq '{c.ljust(6)}'" for c in codes[i:i + 7]) + ")"
        if extra:
            f += " and " + extra
        rijen += cbs_rijen(tabel, f)
    kol, _ = cbs_kolommen(tabel)
    dims = {k["Key"]: cbs_dim(tabel, k["Key"]) for k in kol if k.get("Type") in ("Dimension", "GeoDimension", "TimeDimension")}
    for k, v in dims.items():
        print("   dimensie", k, len(v), list(v.items())[:12])
    return cbs_opslaan(tabel, pad, rijen, dims)


@bron("cbs-kerncijfers")
def _():
    return cbs_buurten("86165NED", "cbs/kerncijfers-buurten-2025.csv")


@bron("cbs-woningen-energie")
def _():
    return cbs_buurten("86333NED", "cbs/energieverbruik-woningen-buurten-2025.csv")


@bron("cbs-hoofdverwarming")
def _():
    return cbs_buurten("85677NED", "cbs/hoofdverwarming-buurten-2022.csv")


@bron("cbs-zonnestroom-buurten")
def _():
    return cbs_buurten("86044NED", "cbs/zonnestroom-woningen-buurten-2022.csv")


@bron("cbs-voertuigen")
def _():
    return cbs_buurten("86489NED", "cbs/voertuigen-buurten-2025.csv")


@bron("cbs-zonnestroom")
def _():
    return cbs_regio("85005NED", "cbs/zonnestroom-gemeenten-2019-2025.csv")


@bron("cbs-bedrijven-energie")
def _():
    return cbs_regio("82538NED", "cbs/levering-bedrijven-gemeenten-2010-2025.csv")


@bron("cbs-woningen-trend")
def _():
    return cbs_regio("81528NED", "cbs/energieverbruik-woningen-gemeenten-2010-2025.csv")


@bron("cbs-wind")
def _():
    kol, info = cbs_kolommen("70960ned")
    print("   ", [(k["Key"], k.get("Type")) for k in kol][:12])
    rijen = cbs_rijen("70960ned")
    dims = {k["Key"]: cbs_dim("70960ned", k["Key"]) for k in kol if k.get("Type") in ("Dimension", "GeoDimension", "TimeDimension")}
    for k, v in dims.items():
        print("   dimensie", k, list(v.items())[:20])
    return cbs_opslaan("70960ned", "cbs/wind-op-land-provincies-1990-2025.csv", rijen, dims)


@bron("cbs-res")
def _():
    kol, info = cbs_kolommen("85004NED")
    dims = {k["Key"]: cbs_dim("85004NED", k["Key"]) for k in kol if k.get("Type") in ("Dimension", "GeoDimension", "TimeDimension")}
    for k, v in dims.items():
        print("   dimensie", k, [x for x in v.items() if "renthe" in x[1] or k != "RegioS"][:20])
    geo = [k for k in dims if any("renthe" in x for x in dims[k].values())][0]
    codes = [c for c, t in dims[geo].items() if "renthe" in t]
    rijen = []
    for c in codes:
        rijen += cbs_rijen("85004NED", f"substringof('{c}',{geo})")
    return cbs_opslaan("85004NED", "cbs/hernieuwbaar-res-regio-2018-2025.csv", rijen, dims)


@bron("cbs-prognose")
def _():
    n = 0
    for tab, pad in (("85171NED", "cbs/prognose-bevolking-gemeenten-2023-2050.csv"), ("85172NED", "cbs/prognose-huishoudens-gemeenten-2023-2050.csv")):
        kol, info = cbs_kolommen(tab)
        dims = {k["Key"]: cbs_dim(tab, k["Key"]) for k in kol if k.get("Type") in ("Dimension", "GeoDimension", "TimeDimension")}
        geo = [k for k in dims if "egio" in k][0]
        f = "(" + " or ".join(f"{geo} eq '{c.ljust(6)}'" for c in REGIOS) + ")"
        for k, v in dims.items():
            print("   dimensie", tab, k, len(v), list(v.items())[:8])
            tot = [c for c, t in v.items() if t.lower().startswith("totaal")]
            if k != geo and tot:
                f += f" and substringof('{tot[0]}',{k})"
        rijen = cbs_rijen(tab, f)
        n += cbs_opslaan(tab, pad, rijen, dims)
    return n


def xlsx_bladen(b, maxr=14):
    import openpyxl
    wb = openpyxl.load_workbook(io.BytesIO(b), read_only=True, data_only=True)
    for ws in wb:
        print("   blad", ws.title, ws.max_row, ws.max_column)
        for i, r in enumerate(ws.iter_rows(values_only=True)):
            if any(x is not None for x in r):
                print("     ", [str(x)[:40] for x in r if x is not None][:22])
            if i >= maxr:
                break
    return wb


def cbs_maatwerk(url):
    h = haal(url).decode("utf-8", "replace")
    l = [x for x in re.findall(r'href="([^"]+\.(?:xlsx|xls|ods|csv|zip))"', h, re.I)]
    l = [x if x.startswith("http") else "https://www.cbs.nl" + x for x in l]
    print("   bestanden:", l)
    return l


@bron("cbs-bedrijven-wijken")
def _():
    l = cbs_maatwerk("https://www.cbs.nl/nl-nl/maatwerk/2025/45/energielevering-aan-bedrijven-per-wijk-2023-2024")
    b = haal(l[0].replace(" ", "%20"))
    xlsx_bladen(b, 20)
    return 0


@bron("cbs-energiearmoede")
def _():
    b = haal("https://download.cbs.nl/maatwerk/Monitor-Energiearmoede-2019-2024.xlsx")
    xlsx_bladen(b, 12)
    return 0


@bron("cbs-bedrijventerreinen")
def _():
    b = haal("https://www.cbs.nl/-/media/_excel/2023/29/levering-aardgas-en-elektriciteit-via-openbaar-net-aan-bedrijventerreinen-2020-2021_v2.xlsx")
    xlsx_bladen(b, 14)
    return 0


# ---------------------------------------------------------------- KNMI
@bron("knmi-uur")
def _():
    p = {"stns": "279:280", "vars": "T:Q:FH:SQ", "start": "2025100101", "end": "2026093024", "fmt": "json"}
    d = js("https://www.daggegevens.knmi.nl/klimatologie/uurgegevens", data=q(p).encode(), t=180)
    rijen = []
    for r in d:
        rijen.append([r["station_code"], r["date"][:10], r["hour"],
                      "" if r.get("T") is None else r["T"] / 10, "" if r.get("Q") is None else r["Q"],
                      "" if r.get("FH") is None else r["FH"] / 10])
    return schrijf_csv("knmi/uurgegevens-hoogeveen-eelde-okt2025-sep2026.csv",
                       ["station", "datum", "uur_utc", "temperatuur_C", "globale_straling_J_cm2", "windsnelheid_m_s"], rijen)


# ---------------------------------------------------------------- WFS
def wfs_lagen(basis):
    t = haal(basis + ("&" if "?" in basis else "?") + "service=WFS&request=GetCapabilities", t=120).decode("utf-8", "replace")
    return re.findall(r"<(?:\w+:)?FeatureType[^>]*>.*?<(?:\w+:)?Name>([^<]+)</(?:\w+:)?Name>.*?(?:<(?:\w+:)?Title>([^<]*)</)?", t, re.S)


def wfs(basis, laag, bbox=BBOX_WGS, srs="EPSG:4326", n=20000, versie="2.0.0", fmt="application/json"):
    p = {"service": "WFS", "version": versie, "request": "GetFeature", "typeNames" if versie >= "2" else "typeName": laag,
         "outputFormat": fmt, "srsName": srs, ("count" if versie >= "2" else "maxFeatures"): n}
    if bbox:
        p["bbox"] = ",".join(map(str, bbox)) + ("," + srs if srs else "")
    d = js(basis + ("&" if "?" in basis else "?") + q(p), t=240)
    return d.get("features", [])


def buurtgrenzen():
    """Provinciegrens van Drenthe (vereniging van de gemeenten) uit de CBS-gebiedsindeling, WGS84."""
    from shapely.geometry import shape
    from shapely.ops import unary_union
    if not hasattr(buurtgrenzen, "g"):
        f = wfs("https://service.pdok.nl/cbs/wijkenbuurten/2025/wfs/v1_0", "wijkenbuurten:gemeenten",
                bbox=None, srs="EPSG:4326", n=1000)
        dr = [x for x in f if str(x["properties"].get("gemeentecode", ""))[2:] in GEM and x["properties"].get("water", "NEE") != "JA"]
        print("   gemeenten uit PDOK:", len(f), "Drenthe:", len(dr), list(f[0]["properties"])[:12] if f else "")
        buurtgrenzen.gem = {x["properties"]["gemeentenaam"]: shape(x["geometry"]).buffer(0) for x in dr}
        buurtgrenzen.g = unary_union(list(buurtgrenzen.gem.values()))
    return buurtgrenzen.g


def in_drenthe(feats, marge=0.0):
    from shapely.geometry import shape
    from shapely.prepared import prep
    g = buurtgrenzen()
    g = prep(g.buffer(marge) if marge else g)
    uit = []
    for f in feats:
        if f.get("geometry"):
            s = shape(f["geometry"])
            if not s.is_empty and g.intersects(s):
                uit.append(f)
    return uit


def toon(feats, n=2):
    for f in feats[:n]:
        print("     ", f["geometry"]["type"] if f.get("geometry") else None, json.dumps(f["properties"], ensure_ascii=False)[:700])


@bron("rivm-windturbines")
def _():
    f = wfs("https://data.rivm.nl/geo/alo/wfs", "alo:rivm_windturbines_vermogen_actueel")
    print("   in bbox", len(f)); toon(f)
    f = in_drenthe(f, 0.01)
    toon(f, 1)
    return schrijf_geojson("rivm/windturbines.geojson", f)


@bron("rvo-warmteatlas")
def _():
    basis = "https://www.warmteatlas.nl/geoserver/WarmteAtlas/wfs"
    l = wfs_lagen(basis)
    print("   lagen", len(l))
    for a in l:
        print("     ", a[0])
    return 0


@bron("rivm-energielabels")
def _():
    u = "https://data.rivm.nl/data/alo/energielabels_2026.zip"
    r = urllib.request.Request(u, headers=UA, method="HEAD")
    with urllib.request.urlopen(r, timeout=60) as f:
        print("   grootte", f.headers.get("Content-Length"), f.headers.get("Last-Modified"))
    return 0


# ---------------------------------------------------------------- NDW laadpunten
@bron("ndw-laadpunten")
def _():
    d = json.loads(gzip.decompress(haal("https://opendata.ndw.nu/charging_point_locations.geojson.gz", t=300)))
    f = d["features"]
    print("   landelijk", len(f)); toon(f, 2)
    x0, y0, x1, y1 = BBOX_WGS
    f = [x for x in f if x.get("geometry") and x0 <= x["geometry"]["coordinates"][0] <= x1 and y0 <= x["geometry"]["coordinates"][1] <= y1]
    f = in_drenthe(f)
    toon(f, 3)
    print("   Drenthe", len(f))
    return 0


# ---------------------------------------------------------------- PBL Startanalyse
@bron("pbl-startanalyse")
def _():
    basis = "https://dataportaal.pbl.nl"
    h = haal(basis + "/Startanalyse_aardgasvrije_buurten/2026/Gemeentedata_op_buurtniveau").decode("utf-8", "replace")
    l = re.findall(r'href="([^"]+)"', h)
    l = [x for x in l if re.search(r"\.(zip|csv|xlsx|gpkg)", x, re.I)]
    print("   links", len(l), l[:4])
    dr = [x for x in l if any(n.lower().replace(" ", "") in urllib.parse.unquote(x).lower().replace(" ", "").replace("_", "").replace("-", "") or n.lower().replace(" ", "_") in x.lower() or n.lower().replace(" ", "%20") in x.lower() for n in GEM.values())]
    print("   Drenthe", len(dr), dr[:14])
    if dr:
        u = dr[0] if dr[0].startswith("http") else basis + "/" + dr[0].lstrip("/")
        b = haal(u.replace(" ", "%20"), t=300)
        print("   ", u, len(b))
        if b[:2] == b"PK":
            z = zipfile.ZipFile(io.BytesIO(b))
            for i in z.infolist()[:20]:
                print("     ", i.filename, i.file_size)
            for i in z.infolist():
                if i.filename.lower().endswith(".csv"):
                    t = z.read(i)[:3000].decode("utf-8", "replace")
                    print("     >>", i.filename, "\n", t[:2500])
                    break
    return 0


# ---------------------------------------------------------------- RVO SDE
@bron("rvo-sde")
def _():
    b = haal("https://www.rvo.nl/sites/default/files/2026-11/SDE-projecten-in-beheer-okt-2026.xlsx", t=300)
    import openpyxl
    wb = openpyxl.load_workbook(io.BytesIO(b), read_only=True, data_only=True)
    for ws in wb:
        print("   blad", ws.title, ws.max_row, ws.max_column)
        for i, r in enumerate(ws.iter_rows(values_only=True)):
            if i < 8:
                # alleen de kopregels tonen, geen namen van aanvragers
                print("     ", [str(x)[:34] for x in r if x is not None][:26] if i < 6 else "")
            else:
                break
    return 0


# ---------------------------------------------------------------- PDOK
@bron("pdok-natura2000")
def _():
    f = wfs("https://service.pdok.nl/rvo/natura2000/wfs/v1_0", "natura2000:natura2000", bbox=None, srs="EPSG:4326", n=1000)
    print("   landelijk", len(f)); toon(f, 1)
    f = in_drenthe(f)
    print("   Drenthe", len(f), sorted({x["properties"].get("naamN2K") or x["properties"].get("naam_n2k") or "" for x in f}))
    return 0


@bron("kadaster-hoogspanning")
def _():
    basis = "https://api.pdok.nl/brt/top10nl/ogc/v1/collections/inrichtingselement_lijn"
    for p in ({"limit": 2, "bbox": "6.5,52.8,6.6,52.9", "f": "json"},):
        d = js(basis + "/items?" + q(p))
        toon(d["features"], 2)
    s = js(basis + "/queryables?f=json")
    print("   zoekvelden", list(s.get("properties", {})))
    return 0


# ---------------------------------------------------------------- Provincie Drenthe
PROV = {"grondwaterbescherming": "86102-omgevingsverordening-drenthe---grondwaterbeschermingsgebied",
        "waterwingebied": "86098-omgevingsverordening-drenthe---waterwingebied",
        "natuurnetwerk": "86099-natuurnetwerk-nederland-2027",
        "restrictie-bodemenergie": "86101-omgevingsverordening-drenthe---restrictiegebieden-bodemenergie---oranje-gebieden",
        "verbod-diepe-boringen": "86105-omgevingsverordening-drenthe---verbodszone-diepe-boringen",
        "radiotelescoop": "14964-omgevingsvisie-2018---zonering-radiotelescoop",
        "glastuinbouw": "82334-omgevingsvisie-2018---glastuinbouw",
        "geothermie-kansen": "83284-gebied-met-kansen-voor-toepassing-geothermie",
        "energietransitiepark": "81933-omgevingsvisie-2018---energie-transitie-park",
        "rwzi": "8244-rioolwaterzuiveringsinstallatie"}


@bron("provincie-drenthe")
def _():
    for naam, pid in PROV.items():
        try:
            d = js("https://data.overheid.nl/data/api/3/action/package_show?" + q({"id": pid}))["result"]
            print("   *", naam, d.get("license_id"), str(d.get("modified"))[:10])
            for r in d["resources"]:
                if "WFS" in r.get("format", "") or "zip" in r.get("url", "").lower():
                    print("       ", r["url"])
                    if "WFS" in r.get("format", ""):
                        l = wfs_lagen(r["url"].split("?")[0])
                        print("        lagen", l[:4])
        except Exception as e:
            print("   !", naam, str(e)[:200])
    return 0


# ---------------------------------------------------------------- ETM: Koersvaste Middenweg Drenthe
@bron("etm-km")
def _():
    for u in ("https://my.energytransitionmodel.com/saved_scenarios/21154", "https://my.energytransitionmodel.com/saved_scenarios/21154.json",
              "https://my.energytransitionmodel.com/api/v1/saved_scenarios/21154", "https://energytransitionmodel.com/saved_scenarios/21154.json",
              "https://energytransitionmodel.com/saved_scenarios/21154", "https://engine.energytransitionmodel.com/api/v3/saved_scenarios/21154"):
        try:
            b = haal(u, pogingen=1)
            t = b.decode("utf-8", "replace")
            print("   OK", u, len(t), re.findall(r"scenarios?/(\d{5,8})", t)[:10], re.sub(r"\s+", " ", re.sub("<[^>]+>", " ", t))[:500])
        except Exception as e:
            print("   --", u, str(e)[:160])
    return 0


# ---------------------------------------------------------------- uitvoeren
def main():
    reg = json.load(open(REG, encoding="utf-8")) if REG.exists() else {"bronnen": []}
    op_id = {b["id"]: b for b in reg["bronnen"]}
    keuze = [k for k in BRONNEN if not sys.argv[1:] or any(k.startswith(a) for a in sys.argv[1:])]
    fout = []
    for k in keuze:
        t = time.time()
        print(f"== {k}", flush=True)
        try:
            n = BRONNEN[k]()
            print(f"   klaar: {n} regels in {time.time() - t:.0f}s", flush=True)
            if n and k in op_id:
                op_id[k]["opgehaald"] = datetime.now(timezone.utc).strftime("%Y-%m-%d")
                op_id[k]["regels"] = n
        except Exception as e:
            fout.append(k)
            print(f"   FOUT {type(e).__name__}: {str(e)[:400]}")
            traceback.print_exc(limit=2, file=sys.stdout)
    if reg["bronnen"]:
        REG.write_text(json.dumps(reg, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print("\nMislukt:", ", ".join(fout) or "geen")
    # Pas als meer dan de helft mislukt is er iets structureels mis.
    if keuze and len(fout) > len(keuze) / 2:
        sys.exit(1)


if __name__ == "__main__":
    main()
