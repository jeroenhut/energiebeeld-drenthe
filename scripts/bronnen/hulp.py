"""Gedeelde hulpfuncties voor het ophalen van open bronnen (zie ophalen.py)."""
import csv
import io
import json
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
UIT = ROOT / "bronnen"
KOP = {"User-Agent": "Mozilla/5.0 (open-data ophalen)", "Accept": "*/*"}

GEM = {"0106": "Assen", "0109": "Coevorden", "0114": "Emmen", "0118": "Hoogeveen", "0119": "Meppel",
       "1680": "Aa en Hunze", "1681": "Borger-Odoorn", "1690": "De Wolden", "1699": "Noordenveld",
       "1701": "Westerveld", "1730": "Tynaarlo", "1731": "Midden-Drenthe"}
REGIOS = {**{"GM" + k: v for k, v in GEM.items()}, "PV22": "Drenthe (provincie)", "NL01": "Nederland"}
BBOX_WGS = (6.10, 52.60, 7.12, 53.22)            # lengte/breedte, ruim om Drenthe
BBOX_RD = (203000, 511000, 271000, 581000)       # Rijksdriehoek, ruim om Drenthe


# ---------------------------------------------------------------- ophalen
def haal(url, t=120, pogingen=3, data=None):
    for i in range(pogingen):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=KOP, data=data), timeout=t) as f:
                return f.read()
        except urllib.error.HTTPError as e:
            if e.code in (400, 401, 403, 404, 410) or i == pogingen - 1:
                raise RuntimeError(f"HTTP {e.code} {url[:200]} {e.read()[:300]!r}") from None
        except OSError:
            if i == pogingen - 1:
                raise
        time.sleep(4 * (i + 1))


def js(url, **k):
    return json.loads(haal(url, **k).decode("utf-8-sig", "replace"))


def q(d):
    return urllib.parse.urlencode(d, quote_via=urllib.parse.quote)


def getal(x):
    """Nederlands of Engels genoteerd getal naar float; leeg, punt of streepje wordt None."""
    if x is None or isinstance(x, (int, float)):
        return x
    x = str(x).strip().replace("\u00a0", "").replace(" ", "")
    if "," in x:
        x = x.replace(".", "").replace(",", ".")
    try:
        return float(x)
    except ValueError:
        return None


# ---------------------------------------------------------------- opslaan
def schrijf_csv(pad, kop, rijen):
    p = UIT / pad
    p.parent.mkdir(parents=True, exist_ok=True)
    with open(p, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(kop)
        w.writerows(["" if x is None else x for x in r] for r in rijen)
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


def toon(feats, n=2):
    for f in feats[:n]:
        print("     ", f["geometry"]["type"] if f.get("geometry") else None,
              json.dumps(f["properties"], ensure_ascii=False, default=str)[:700])


# ---------------------------------------------------------------- CBS StatLine
ODATA = "https://opendata.cbs.nl/ODataApi/odata"


def cbs_rijen(tabel, filt=None):
    p = {"$format": "json", **({"$filter": filt} if filt else {})}
    url = f"https://opendata.cbs.nl/ODataFeed/odata/{tabel}/TypedDataSet?" + q(p)
    rijen = []
    while url:
        d = js(url, t=180)
        rijen += d.get("value", [])
        url = d.get("odata.nextLink") or d.get("@odata.nextLink")
    return rijen


def cbs_dim(tabel, dim):
    d = js(f"{ODATA}/{tabel}/{dim}?" + q({"$format": "json"}))["value"]
    return {x["Key"].strip(): x["Title"].strip() for x in d}


def cbs_kolommen(tabel):
    d = js(f"{ODATA}/{tabel}/DataProperties?" + q({"$format": "json"}))["value"]
    info = js(f"{ODATA}/{tabel}/TableInfos?" + q({"$format": "json"}))["value"][0]
    return d, info


def cbs_dims(tabel, kol):
    return {k["Key"]: cbs_dim(tabel, k["Key"]) for k in kol
            if k.get("Type") in ("Dimension", "GeoDimension", "GeoDetail", "TimeDimension")}


def cbs_opslaan(tabel, pad, rijen, dims, kol, info, eerst=()):
    """Schrijft de rijen met leesbare namen voor de dimensies en een kolomuitleg ernaast."""
    velden = [k["Key"] for k in kol if k.get("Key") and k.get("Type") != "TopicGroup"]
    velden = [*eerst, *(v for v in velden if v not in eerst and rijen and v in rijen[0])]
    uit = []
    for r in rijen:
        rij = []
        for v in velden:
            x = r.get(v)
            x = x.strip() if isinstance(x, str) else x
            rij.append(dims[v].get(x, x) if v in dims else x)
        uit.append(rij)
    n = schrijf_csv(pad, velden, uit)
    schrijf_csv(re.sub(r"\.csv$", "-kolommen.csv", pad), ["kolom", "titel", "eenheid", "toelichting"],
                [[k["Key"], k.get("Title"), k.get("Unit"), re.sub(r"\s+", " ", k.get("Description") or "")[:400]]
                 for k in kol if k.get("Key") in velden])
    print(f"   {tabel} | {info.get('Title')} | {info.get('Period')} | {str(info.get('Modified'))[:10]} | "
          f"{n} rijen, {len(velden)} kolommen")
    return n


def cbs_buurten(tabel, pad, regio="WijkenEnBuurten"):
    """Alle gemeenten, wijken en buurten van Drenthe uit een wijk- en buurttabel."""
    rijen, namen = [], {}
    for code in GEM:
        rijen += [r for r in cbs_rijen(tabel, f"substringof('{code}',{regio})")
                  if r[regio].strip()[2:6] == code and r[regio][:2] in ("GM", "WK", "BU")]
        d = js(f"{ODATA}/{tabel}/{regio}?" + q({"$format": "json", "$filter": f"substringof('{code}',Key)",
                                                "$select": "Key,Title"}))["value"]
        namen.update({x["Key"].strip(): x["Title"].strip() for x in d})
    for r in rijen:
        r["Naam"] = namen.get(r[regio].strip(), "")
    rijen.sort(key=lambda r: (r[regio][2:], r[regio][:2]))
    kol, info = cbs_kolommen(tabel)
    dims = {k: v for k, v in cbs_dims(tabel, [k for k in kol if k.get("Key") != regio]).items()}
    return cbs_opslaan(tabel, pad, rijen, dims, kol, info, eerst=(regio, "Naam"))


def cbs_regio(tabel, pad, codes=None, extra=None):
    """Rijen voor Drenthe, de twaalf gemeenten en Nederland uit een regionale tabel."""
    kol, info = cbs_kolommen(tabel)
    dims = cbs_dims(tabel, kol)
    regio = next((k for k, v in dims.items() if any(c in v for c in REGIOS)), None)
    if not regio:
        raise RuntimeError(f"geen regio in {tabel}: " + str([(k.get("Key"), k.get("Type")) for k in kol][:12])
                           + str({k: list(v.items())[:3] for k, v in dims.items()}))
    codes = [c for c in (codes or REGIOS) if c in dims[regio]]
    filt = [extra] if extra else []
    for k, v in dims.items():
        print("   dimensie", k, len(v), list(v.items())[:6])
        # Bij leeftijd en geslacht alleen het totaal: anders worden prognoses honderden keren zo groot.
        if k in ("Leeftijd", "Geslacht"):
            filt.append(f"startswith({k},'{next(c for c, t in v.items() if t.lower().startswith('totaal'))}')")
    rijen = []
    for i in range(0, len(codes), 7):
        f = "(" + " or ".join(f"startswith({regio},'{c}')" for c in codes[i:i + 7]) + ")"
        rijen += cbs_rijen(tabel, " and ".join([f, *filt]))
    return cbs_opslaan(tabel, pad, rijen, dims, kol, info)


# ---------------------------------------------------------------- Excel
def xlsx(b):
    import openpyxl
    return openpyxl.load_workbook(io.BytesIO(b), read_only=True, data_only=True)


def kop_en_rijen(ws, zoek, maxkop=20):
    """Vindt de koprij (de eerste rij met alle woorden uit zoek) en geeft kop en de rijen eronder."""
    it = ws.iter_rows(values_only=True)
    for i, r in enumerate(it):
        t = [re.sub(r"\s+", " ", str(x or "")).strip() for x in r]
        if all(any(z.lower() in x.lower() for x in t) for z in zoek):
            return t, it
        if i > maxkop:
            break
    raise RuntimeError(f"geen koprij met {zoek} op blad {ws.title}")


# ---------------------------------------------------------------- kaartdiensten
def wfs_lagen(basis):
    t = haal(basis + ("&" if "?" in basis else "?") + "service=WFS&request=GetCapabilities").decode("utf-8", "replace")
    return re.findall(r"<(?:\w+:)?FeatureType[^>]*>.*?<(?:\w+:)?Name>([^<]+)<", t, re.S)


def wfs(basis, laag, bbox=BBOX_WGS, srs="EPSG:4326", blad=1000, maximum=60000):
    """Haalt een WFS-laag in bladen op. Assen in de uitvoer: eerst x of lengte."""
    uit, start = [], 0
    while start < maximum:
        p = {"service": "WFS", "version": "2.0.0", "request": "GetFeature", "typeNames": laag,
             "outputFormat": "application/json", "srsName": srs, "count": blad, "startIndex": start}
        if bbox:
            p["bbox"] = ",".join(map(str, bbox)) + "," + srs
        f = js(basis + ("&" if "?" in basis else "?") + q(p), t=240).get("features", [])
        uit += f
        if len(f) < blad:
            break
        start += blad
    return uit


def arcgis(basis, blad=1000):
    """Alle objecten uit een ArcGIS-laag (…/MapServer/0 of …/FeatureServer/0) als GeoJSON in WGS84."""
    uit = []
    while True:
        d = js(basis + "/query?" + q({"where": "1=1", "outFields": "*", "outSR": 4326, "f": "geojson",
                                      "resultOffset": len(uit), "resultRecordCount": blad}), t=180)
        if "features" not in d:
            raise RuntimeError(json.dumps(d)[:300])
        uit += d["features"]
        if len(d["features"]) < blad and not d.get("exceededTransferLimit"):
            return uit


def gml_vlakken(b):
    """Leest vlakken en punten uit GML 3 in Rijksdriehoek of WGS84 en geeft GeoJSON-objecten in WGS84 terug."""
    import xml.etree.ElementTree as ET
    from pyproj import Transformer
    terug = Transformer.from_crs(28992, 4326, always_xy=True).transform
    def kaal(e):
        return e.tag.rsplit("}", 1)[-1]

    def punten(t):
        w = [float(x) for x in t.replace(",", " ").split()]
        r = []
        for i in range(0, len(w) - 1, 2):
            x, y = w[i], w[i + 1]
            if x > 1000:
                x, y = terug(x, y)
            elif x > y:                                  # breedte, lengte
                x, y = y, x
            r.append([x, y])
        return r
    uit = []
    for lid in ET.fromstring(b).iter():
        if kaal(lid) not in ("member", "featureMember"):
            continue
        for obj in lid:
            eig, vlakken, losse = {}, [], []
            for veld in obj:
                if len(veld) == 0:
                    eig[kaal(veld)] = veld.text
            for pol in (e for e in obj.iter() if kaal(e) in ("Polygon", "PolygonPatch")):
                ringen = [punten(e.text) for rol in ("exterior", "interior") for r in pol if kaal(r) == rol
                          for e in r.iter() if kaal(e) == "posList" and e.text]
                if ringen:
                    vlakken.append(ringen)
            if not vlakken:
                losse = [punten(e.text)[0] for e in obj.iter() if kaal(e) == "pos" and e.text]
            if vlakken:
                uit.append({"type": "Feature", "properties": eig, "geometry": {"type": "MultiPolygon", "coordinates": vlakken}})
            elif losse:
                uit.append({"type": "Feature", "properties": eig, "geometry": {"type": "Point", "coordinates": losse[0]}})
    return uit


def arcgis_wfs(basis):
    """Alle objecten uit een ArcGIS-WFS (…/MapServer/WFSServer). Probeert GeoJSON en leest anders GML."""
    b = basis.split("?")[0]
    cap = haal(b + "?" + q({"service": "WFS", "version": "2.0.0", "request": "GetCapabilities"})).decode("utf-8", "replace")
    lagen = re.findall(r"<(?:\w+:)?FeatureType\b[^>]*>.*?<(?:\w+:)?Name>([^<]+)<", cap, re.S)
    if not lagen:
        raise RuntimeError("geen lagen: " + re.sub(r"\s+", " ", cap)[:200])
    p = {"service": "WFS", "version": "2.0.0", "request": "GetFeature", "typeNames": lagen[0]}
    try:
        return js(b + "?" + q({**p, "outputFormat": "GEOJSON", "srsName": "EPSG:4326"}), t=180)["features"]
    except (ValueError, KeyError, RuntimeError):
        return gml_vlakken(haal(b + "?" + q(p), t=180))


def grens():
    """Drenthe als één vlak (vereniging van de twaalf gemeenten), WGS84."""
    from shapely.geometry import shape
    from shapely.ops import unary_union
    if not hasattr(grens, "g"):
        f = wfs("https://service.pdok.nl/cbs/wijkenbuurten/2025/wfs/v1_0", "wijkenbuurten:gemeenten", bbox=None)
        f = [x for x in f if str(x["properties"]["gemeentecode"])[2:] in GEM and x["properties"].get("water") != "JA"]
        grens.g = unary_union([shape(x["geometry"]).buffer(0) for x in f])
        print("   provinciegrens uit", len(f), "gemeenten")
    return grens.g


def in_drenthe(feats, marge=0.0):
    from shapely.geometry import shape
    from shapely.prepared import prep
    g = prep(grens().buffer(marge) if marge else grens())
    return [f for f in feats if f.get("geometry") and f["geometry"].get("coordinates") and g.intersects(shape(f["geometry"]))]


def vereenvoudig(feats, meter=20, min_ha=0.0):
    """Vereenvoudigt vlakken en lijnen in RD-meters en geeft ze terug in WGS84."""
    from pyproj import Transformer
    from shapely.geometry import mapping, shape
    from shapely.ops import transform
    heen = Transformer.from_crs(4326, 28992, always_xy=True).transform
    terug = Transformer.from_crs(28992, 4326, always_xy=True).transform
    uit = []
    for f in feats:
        g = transform(heen, shape(f["geometry"])).simplify(meter, preserve_topology=True)
        if min_ha and g.geom_type.endswith("Polygon"):
            delen = [d for d in getattr(g, "geoms", [g]) if d.area >= min_ha * 1e4]
            if not delen:
                continue
            g = delen[0] if len(delen) == 1 else type(g)(delen) if g.geom_type == "MultiPolygon" else g
        if not g.is_empty:
            uit.append({"type": "Feature", "properties": f["properties"], "geometry": mapping(transform(terug, g))})
    return uit


def behoud(feats, namen):
    """Houdt alleen de genoemde eigenschappen over; namen is {nieuw: oud}."""
    return [{**f, "properties": {n: f["properties"].get(o) for n, o in namen.items()}} for f in feats]
