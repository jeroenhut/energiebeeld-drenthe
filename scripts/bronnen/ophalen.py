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
import signal
import sys
import time
import traceback
import urllib.parse
import zipfile
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone

from hulp import (BBOX_RD, BBOX_WGS, GEM, UIT, arcgis, arcgis_wfs, behoud, cbs_buurten, cbs_dims, cbs_kolommen,
                  cbs_opslaan, cbs_regio, cbs_rijen, getal, haal, in_drenthe, js, kop_en_rijen, q,
                  schrijf_csv, schrijf_geojson, toon, vereenvoudig, wfs, xlsx)

REG = UIT / "register.json"
MAX_SECONDEN = 480          # per bron; daarna door met de volgende
BRONNEN = {}


def bron(naam):
    def w(f):
        BRONNEN[naam] = f
        return f
    return w


# ---------------------------------------------------------------- CBS: wijken en buurten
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


@bron("cbs-grenzen")
def _():
    """Buurtgrenzen 2025, als sluitende vlakverdeling vereenvoudigd (buren houden dezelfde rand)."""
    import shapely
    from pyproj import Transformer
    from shapely.geometry import mapping, shape
    from shapely.ops import transform
    f = wfs("https://service.pdok.nl/cbs/wijkenbuurten/2025/wfs/v1_0", "wijkenbuurten:buurten", bbox=BBOX_RD, srs="EPSG:28992")
    f = [x for x in f if str(x["properties"]["gemeentecode"])[2:] in GEM]
    print("   velden", list(f[0]["properties"])[:14])
    g = [shape(x["geometry"]) for x in f]
    print("   buurten", len(f), "sluitend:", bool(shapely.coverage_is_valid(g)))
    s = shapely.coverage_simplify(g, 12)
    terug = Transformer.from_crs(28992, 4326, always_xy=True).transform
    uit = [{"type": "Feature", "geometry": mapping(transform(terug, v)),
            "properties": {"code": x["properties"]["buurtcode"], "naam": x["properties"]["buurtnaam"],
                           "wijk": x["properties"]["wijkcode"], "gem": x["properties"]["gemeentenaam"],
                           "water": x["properties"].get("water") == "JA", "ha": round(o.area / 1e4, 1)}}
           for x, o, v in zip(f, g, s)]
    uit.sort(key=lambda x: x["properties"]["code"])
    return schrijf_geojson("cbs/buurtgrenzen-2025.geojson", uit, 6)


# ---------------------------------------------------------------- CBS: gemeenten en provincie
@bron("cbs-zonnestroom")
def _():
    return cbs_regio("85005NED", "cbs/zonnestroom-gemeenten-2019-2025.csv")


@bron("cbs-bedrijven-energie")
def _():
    return cbs_regio("82538NED", "cbs/levering-bedrijven-gemeenten-2010-2025.csv")


@bron("cbs-woningen-trend")
def _():
    return cbs_regio("81528NED", "cbs/energieverbruik-woningen-gemeenten-2010-2025.csv")


@bron("cbs-autos")
def _():
    return cbs_regio("85237NED", "cbs/personenautos-gemeenten-2019-2026.csv")


@bron("cbs-batterijen")
def _():
    return cbs_regio("85929NED", "cbs/grote-batterijen-provincie.csv")


@bron("cbs-landbouw")
def _():
    kol, info = cbs_kolommen("80781ned")
    dims = cbs_dims("80781ned", kol)
    print("   ", [(k, len(v), list(v.items())[-2:]) for k, v in dims.items()])
    regio = next(k for k, v in dims.items() if "GM0106" in v)
    jaar = next(k for k in dims if k != regio)
    laatste = [c for c in dims[jaar]][-6:]
    rijen = []
    for c in GEM:
        rijen += [r for r in cbs_rijen("80781ned", f"startswith({regio},'GM{c}')") if r[jaar].strip() in laatste]
    # Alleen wat voor groen gas en warmte telt: bedrijven, vee en glastuinbouw.
    houd = [k for k in kol if k.get("Type") in ("Dimension", "GeoDimension", "TimeDimension")
            or re.search(r"rundvee|melk|varkens|kippen|glas|aantal landbouwbedrijven|cultuurgrond", k.get("Title") or "", re.I)]
    rijen = [{k["Key"]: r.get(k["Key"]) for k in houd} for r in rijen]
    return cbs_opslaan("80781ned", "cbs/landbouw-gemeenten.csv", rijen, dims, houd, info)


@bron("cbs-wind")
def _():
    kol, info = cbs_kolommen("70960ned")
    return cbs_opslaan("70960ned", "cbs/wind-op-land-provincies-1990-2025.csv", cbs_rijen("70960ned"),
                       cbs_dims("70960ned", kol), kol, info)


@bron("cbs-res")
def _():
    kol, info = cbs_kolommen("85004NED")
    dims = cbs_dims("85004NED", kol)
    regio = next(k for k, v in dims.items() if any("Drenthe" in t for t in v.values()))
    rijen = []
    for c, t in dims[regio].items():
        if "Drenthe" in t:
            rijen += cbs_rijen("85004NED", f"startswith({regio},'{c}')")
    return cbs_opslaan("85004NED", "cbs/hernieuwbaar-res-regio-2018-2025.csv", rijen, dims, kol, info)


@bron("cbs-prognose")
def _():
    return (cbs_regio("85171NED", "cbs/prognose-bevolking-gemeenten-2023-2050.csv")
            + cbs_regio("85172NED", "cbs/prognose-huishoudens-gemeenten-2023-2050.csv"))


# ---------------------------------------------------------------- CBS: maatwerktabellen
@bron("cbs-energiearmoede")
def _():
    wb = xlsx(haal("https://download.cbs.nl/maatwerk/Monitor-Energiearmoede-2019-2024.xlsx"))
    kop, rijen = kop_en_rijen(wb["Tabel 3"], ["Regiocode", "Provincie", "Jaar"])
    houd = [i for i, k in enumerate(kop) if k and k != "#"]
    print("   kolommen", [kop[i] for i in houd])
    p, e, j = kop.index("Provincie"), next(i for i, k in enumerate(kop) if k.startswith("Soort eigendom")), kop.index("Jaar")
    uit = [[r[i] for i in houd] for r in rijen if r[p] == "Drenthe" and r[e] == "Totaal" and str(r[j]) in ("2019", "2022", "2023", "2024")]
    return schrijf_csv("cbs/energiearmoede-buurten-2019-2024.csv", [kop[i] for i in houd], uit)


@bron("cbs-bedrijventerreinen")
def _():
    wb = xlsx(haal("https://www.cbs.nl/-/media/_excel/2023/29/levering-aardgas-en-elektriciteit-via-openbaar-net-"
                   "aan-bedrijventerreinen-2020-2021_v2.xlsx"))
    uit, kop = [], None
    for ws in wb:
        if not ws.title.startswith("Tabel"):
            continue
        titel = next(str(r[0]) for i, r in enumerate(ws.iter_rows(values_only=True)) if i > 0 and r[0])
        kop, rijen = kop_en_rijen(ws, ["Gemeentecode", "Aantal adressen"])
        jaar = re.search(r"20\d\d", titel)
        print("   ", ws.title, titel, kop)
        for r in rijen:
            if any(x == "Drenthe" or x in GEM.values() for x in r if isinstance(x, str)):
                uit.append([jaar.group(0) if jaar else ws.title, *r])
    return schrijf_csv("cbs/levering-bedrijventerreinen-2020-2021.csv", ["jaar", *kop], uit)


# ---------------------------------------------------------------- KNMI
@bron("knmi-uur")
def _():
    p = {"stns": "279:280", "vars": "T:Q:FH:SQ", "start": "2025100101", "end": "2026093024", "fmt": "json"}
    d = js("https://www.daggegevens.knmi.nl/klimatologie/uurgegevens", data=q(p).encode(), t=180)

    def deel(x, n):
        return None if x is None else x / n
    rijen = [[r["station_code"], r["date"][:10], r["hour"], deel(r.get("T"), 10), r.get("Q"), deel(r.get("FH"), 10)] for r in d]
    return schrijf_csv("knmi/uurgegevens-hoogeveen-eelde-okt2025-sep2026.csv",
                       ["station", "datum", "uur_utc", "temperatuur_C", "globale_straling_J_cm2", "windsnelheid_m_s"], rijen)


# ---------------------------------------------------------------- RIVM en RVO
@bron("rivm-windturbines")
def _():
    f = in_drenthe(wfs("https://data.rivm.nl/geo/alo/wfs", "alo:rivm_windturbines_vermogen_actueel"))
    f = behoud(f, {"kw": "kw", "ashoogte": "ash", "rotor": "diam", "type": "wt_type", "gem": "gem_naam", "datum": "datum"})
    return schrijf_geojson("rivm/windturbines.geojson", f)


WARMTE = {"WarmteNetten": "warmtenetten", "WarmtenettenInOntwikkeling": "warmtenetten-in-ontwikkeling",
          "AquathermieRWZI": "aquathermie-rwzi", "AquathermieRioolGemalen": "aquathermie-rioolgemalen",
          "AquathermieEffluent": "aquathermie-effluentleidingen", "CO2emissieGroteIndustrie": "industrie-co2",
          "Kassen": "glastuinbouw"}


@bron("rvo-warmteatlas")
def _():
    n = 0
    for laag, naam in WARMTE.items():
        try:
            f = in_drenthe(wfs("https://www.warmteatlas.nl/geoserver/WarmteAtlas/wfs", "WarmteAtlas:" + laag))
            print("  ", laag, len(f))
            toon(f, 1)
            if f:
                n += schrijf_geojson(f"rvo/{naam}.geojson", vereenvoudig(f, 5))
        except Exception as e:
            print("   !", laag, type(e).__name__, str(e)[:200])
    return n


@bron("rvo-sde")
def _():
    """SDE-projecten geteld per gemeente, techniek en status. Namen en adressen van aanvragers gaan er niet uit."""
    wb = xlsx(haal("https://www.rvo.nl/sites/default/files/2026-11/SDE-projecten-in-beheer-okt-2026.xlsx", t=300))
    kop, rijen = kop_en_rijen(wb.worksheets[0], ["gemeente", "provincie"], 40)
    k = {x: kop.index(x) for x in ("Gemeente", "Provincie", "Categorie", "Opstelling zon-pv", "Gerealiseerd")}
    som = defaultdict(int)
    for r in rijen:
        if r[k["Provincie"]] == "Drenthe":
            som[tuple(re.sub(r"\s+", " ", str(r[k[x]] or "")).strip() for x in ("Gemeente", "Categorie", "Opstelling zon-pv", "Gerealiseerd"))] += 1
    uit = [[*a, n] for a, n in sorted(som.items())]
    for r in uit[:8]:
        print("     ", r)
    return schrijf_csv("rvo/sde-projecten-okt2026.csv", ["gemeente", "techniek", "opstelling", "gerealiseerd", "projecten"], uit)


# ---------------------------------------------------------------- NDW laadpunten
@bron("ndw-laadpunten")
def _():
    d = json.loads(gzip.decompress(haal("https://opendata.ndw.nu/charging_point_locations.geojson.gz", t=300)))["features"]
    x0, y0, x1, y1 = BBOX_WGS
    d = [x for x in d if x.get("geometry") and x0 <= x["geometry"]["coordinates"][0] <= x1 and y0 <= x["geometry"]["coordinates"][1] <= y1]
    uit = []
    for x in in_drenthe(d):
        a = x["properties"].get("availabilities") or []
        if not a:
            continue
        kw = max((s.get("power_max") or 0) for s in a) / 1000
        uit.append({"geometry": x["geometry"], "properties": {
            "n": sum(s.get("total") or 0 for s in a), "kw": round(kw, 1),
            "dc": any(str(s.get("power_type", "")).startswith("DC") for s in a), "exploitant": x["properties"].get("operator_name")}})
    uit.sort(key=lambda x: x["geometry"]["coordinates"])
    return schrijf_geojson("ndw/laadpunten.geojson", uit)


# ---------------------------------------------------------------- PBL Startanalyse
PBL_KOLOMMEN = ["Laagste_Nationale_Kosten", "Referentie_2030", "Strategie_1", "Strategie_2", "Strategie_3", "Strategie_4"]


@bron("pbl-startanalyse")
def _():
    """Startanalyse aardgasvrije buurten 2026: per buurt de strategieën en de gebouwen."""
    basis = "https://dataportaal.pbl.nl/data/Startanalyse_aardgasvrije_buurten/2026/Gemeentedata_op_buurtniveau/"
    strategie, gebouwen, kopg, codes = [], [], None, {}
    for g in sorted(GEM.values()):
        z = zipfile.ZipFile(io.BytesIO(haal(basis + urllib.parse.quote(g) + ".zip", t=300)))
        for n in z.namelist():
            if not n.endswith(("_strategie.csv", "_totaalbebouwing.csv")):
                continue
            r = list(csv.DictReader(io.StringIO(z.read(n).decode("utf-8-sig", "replace")), delimiter=";"))
            if n.endswith("_strategie.csv"):
                for x in r:
                    c = x["Code_Indicator"]
                    codes[c] = x["Eenheid"]
                    if c[0] in "VAH":
                        strategie.append([x["I01_buurtcode"], c, x["Eenheid"], *(x[k].replace(",", ".") for k in PBL_KOLOMMEN)])
            else:
                # Tussenkoppen staan als kolom in het bestand, met overal dezelfde tekst. Die vervallen.
                kopg = kopg or ["I01_buurtcode", "I02_buurtnaam", *(k for k in r[0] if k and re.fullmatch(r"-?[\d.,]*", r[0][k] or ""))]
                gebouwen += [[(x[k] or "").replace(",", ".") if k != "I02_buurtnaam" else x[k] for k in kopg] for x in r]
    print("   indicatoren", codes)
    return (schrijf_csv("pbl/startanalyse-2026-strategie-buurten.csv", ["buurtcode", "indicator", "eenheid", *PBL_KOLOMMEN], strategie)
            + schrijf_csv("pbl/startanalyse-2026-gebouwen-buurten.csv", kopg, gebouwen))


# ---------------------------------------------------------------- NEa: uitstoot per installatie
@bron("nea-uitstoot")
def _():
    """Uitstoot van bedrijven in het Europese emissiehandelssysteem (EU ETS), per installatie in Drenthe."""
    z = zipfile.ZipFile(io.BytesIO(haal(
        "https://www.emissieautoriteit.nl/site/binaries/site-content/collections/documents/2024/04/24/"
        "industriele-emissies-per-installatie-2021-2023/industri-le-emissies-per-installatie-2021-2025.zip")))
    plaatsen = {t.strip().lower() for t in DRENTSE_PLAATSEN.split(",")}
    uit, kop = [], None
    for n in z.namelist():
        print("   >>", n, len(z.read(n)))
        if n.lower().endswith(".xlsx"):
            bladen = [(ws.title, list(ws.iter_rows(values_only=True))) for ws in xlsx(z.read(n))]
        elif n.lower().endswith(".csv"):
            t = z.read(n).decode("utf-8-sig", "replace")
            bladen = [(n, list(csv.reader(io.StringIO(t), delimiter=";" if t.count(";") > t.count(",") else ",")))]
        else:
            continue
        for titel, rijen in bladen:
            print("     blad", titel, len(rijen))
            print("     ", " ; ".join(f"{str(r[1])[:46]}={r[7] if len(r) > 7 else ''}" for r in rijen[1:]))
            i = next((i for i, r in enumerate(rijen) if sum(isinstance(x, str) and len(x) > 2 for x in r) >= 4), None)
            if i is None:
                continue
            kop = kop or ["blad", *(str(x or "").strip() for x in rijen[i])]
            uit += [[titel, *r] for r in rijen[i + 1:] if any(isinstance(x, str) and x.strip().lower() in plaatsen for x in r)]
    for r in uit[:40]:
        print("     ", [str(x)[:30] for x in r if x not in (None, "")])
    return schrijf_csv("nea/uitstoot-installaties-2021-2025.csv", kop or [], uit)


DRENTSE_PLAATSEN = """Annen, Assen, Balinge, Beilen, Borger, Bovensmilde, Buinen, Coevorden, Dalen, Diever, Dwingeloo, Eelde,
Eelderwolde, Emmen, Emmer-Compascuum, Erica, Exloo, Gasselte, Gasselternijveen, Gasselternijveenschemond, Gieten, Gieterveen,
Havelte, Hollandscheveld, Hoogersmilde, Hoogeveen, Klazienaveen, Koekange, Langelo, Meppel, Nieuw-Amsterdam, Nieuw-Buinen,
Nieuw-Schoonebeek, Nijeveen, Noordscheschut, Norg, Odoorn, Oosterhesselen, Oude Pekela Drenthe, Paterswolde, Peize, Roden,
Rolde, Ruinen, Ruinerwold, Schoonebeek, Schoonoord, Sleen, Smilde, Stuifzand, Tynaarlo, Valthermond, Veenhuizen, Vledder,
Vries, Wapse, Westerbork, Wijster, Zuidlaren, Zuidwolde, Zweeloo, Zwartemeer, Zwinderen, Roderwolde, Steenbergen, Nieuw-Roden,
Barger-Compascuum, Weiteveen, Veenoord, Nieuw-Weerdinge, Roswinkel, 2e Exloërmond, Tweede Exloërmond, Eext, Donderen,
Grolloo, Hooghalen, Tiendeveen, Nieuwlande, Dalerpeel, Wachtum, Holsloot, Uffelte, Wapserveen, Frederiksoord"""


# ---------------------------------------------------------------- natuur, net en provincie
@bron("pdok-natura2000")
def _():
    f = in_drenthe(wfs("https://service.pdok.nl/rvo/natura2000/wfs/v1_0", "natura2000:natura2000", bbox=None))
    f = behoud(f, {"naam": "naamN2K", "richtlijn": "beschermin", "status": "status"})
    return schrijf_geojson("rvo/natura2000.geojson", vereenvoudig(f, 25))


@bron("kadaster-hoogspanning")
def _():
    """Bovengrondse hoogspanningslijnen uit de TOP10NL. De dienst kan niet filteren, dus in tegels ophalen."""
    from shapely.geometry import mapping, shape
    from shapely.ops import linemerge
    basis = "https://api.pdok.nl/brt/top10nl/ogc/v1/collections/inrichtingselement_lijn/items?"
    x0, y0, x1, y1 = BBOX_WGS
    dx, dy = 0.06, 0.04
    tegels = [(x0 + i * dx, y0 + j * dy) for i in range(int((x1 - x0) / dx) + 1) for j in range(int((y1 - y0) / dy) + 1)]
    soorten = defaultdict(int)

    def tegel(t):
        u = basis + q({"f": "json", "limit": 1000, "bbox": f"{t[0]:.4f},{t[1]:.4f},{t[0] + dx:.4f},{t[1] + dy:.4f}"})
        uit = []
        while u:
            d = js(u, t=60)
            for f in d["features"]:
                s = f["properties"].get("typeinrichtingselement") or ""
                soorten[s] += 1
                if "hoogspanning" in s:
                    uit.append(f)
            u = next((x["href"] for x in d.get("links", []) if x.get("rel") == "next"), None)
        return uit
    with ThreadPoolExecutor(8) as ex:
        f = [x for d in ex.map(tegel, tegels) for x in d]
    print("   soorten", dict(soorten))
    f = in_drenthe(list({x["properties"]["lokaal_id"]: x for x in f}.values()), 0.02)
    m = linemerge([shape(x["geometry"]) for x in f])
    uit = [{"type": "Feature", "properties": {}, "geometry": mapping(x)} for x in getattr(m, "geoms", [m])]
    return schrijf_geojson("kadaster/hoogspanningslijnen.geojson", vereenvoudig(uit, 5))


@bron("osm-energie")
def _():
    """Hoogspanning, stations, zon- en windparken en gasleidingen uit OpenStreetMap (ODbL), via het Drenthe-uittreksel van Geofabrik."""
    import tempfile
    import osmium
    from osmium.geom import GeoJSONFactory
    maak = GeoJSONFactory()
    with tempfile.NamedTemporaryFile(suffix=".osm.pbf") as tmp:
        tmp.write(haal("https://download.geofabrik.de/europe/netherlands/drenthe-latest.osm.pbf", t=400))
        tmp.flush()
        feats, teller, gezien = [], defaultdict(int), set()
        filt = osmium.filter.TagFilter(("power", "line"), ("power", "cable"), ("power", "substation"), ("power", "plant"),
                                       ("man_made", "pipeline"))
        for o in osmium.FileProcessor(tmp.name).with_areas(filt).with_filter(filt):
            t = dict(o.tags)
            soort = t.get("power") or t.get("man_made")
            if soort == "pipeline" and t.get("substance") not in ("gas", "natural_gas", "hydrogen", "cng", "biogas"):
                continue
            lijn = soort in ("line", "cable", "pipeline")
            try:
                if o.is_node() and not lijn:
                    g, i = maak.create_point(o), f"node/{o.id}"
                elif o.is_way() and lijn:
                    g, i = maak.create_linestring(o), f"way/{o.id}"
                elif o.is_area() and not lijn:
                    g, i = maak.create_multipolygon(o), f"{'way' if o.from_way() else 'relation'}/{o.orig_id()}"
                else:
                    continue
            except (RuntimeError, osmium.InvalidLocationError):
                continue
            if i in gezien:
                continue
            gezien.add(i)
            teller[(soort, (t.get("voltage") or t.get("plant:source") or t.get("substance") or "")[:24])] += 1
            feats.append({"type": "Feature", "geometry": json.loads(g), "properties": {
                "soort": soort, "naam": t.get("name"), "spanning": t.get("voltage"), "bron": t.get("plant:source"),
                "vermogen": t.get("plant:output:electricity"), "functie": t.get("substation"), "stof": t.get("substance"), "id": i}})
    for k, v in sorted(teller.items(), key=lambda x: -x[1])[:40]:
        print("     ", k, v)
    feats = [f for f in feats if f["properties"]["functie"] != "minor_distribution"]
    return schrijf_geojson("osm/energie.geojson", vereenvoudig(in_drenthe(feats, 0.02), 4))


PROV = {"grondwaterbescherming": "86102-omgevingsverordening-drenthe---grondwaterbeschermingsgebied",
        "waterwingebied": "86098-omgevingsverordening-drenthe---waterwingebied",
        "natuurnetwerk": "86099-natuurnetwerk-nederland-2027",
        "restrictie-bodemenergie": "86101-omgevingsverordening-drenthe---restrictiegebieden-bodemenergie---oranje-gebieden",
        "verbod-diepe-boringen": "86105-omgevingsverordening-drenthe---verbodszone-diepe-boringen",
        "wind-zoekgebied": "81937-omgevingsvisie-2018---windenergie-zoekgebied",
        "radiotelescoop": "14964-omgevingsvisie-2018---zonering-radiotelescoop",
        "glastuinbouw": "82334-omgevingsvisie-2018---glastuinbouw",
        "geothermie-kansen": "83284-gebied-met-kansen-voor-toepassing-geothermie",
        "energietransitiepark": "81933-omgevingsvisie-2018---energie-transitie-park",
        "zonneparken-2021": "29193-zonneparken",
        "rwzi": "8244-rioolwaterzuiveringsinstallatie"}


def shapezip(url):
    """Leest een shapefile in een zip en geeft de objecten terug in WGS84."""
    import shapefile
    from pyproj import Transformer
    from shapely.geometry import mapping, shape
    from shapely.ops import transform
    z = zipfile.ZipFile(io.BytesIO(haal(url.replace(" ", "%20"))))
    n = next(x for x in z.namelist() if x.lower().endswith(".shp"))[:-4]
    delen = {e: io.BytesIO(z.read(x)) for x in z.namelist() for e in ("shp", "dbf", "shx") if x.lower() == (n + "." + e).lower()}
    terug = Transformer.from_crs(28992, 4326, always_xy=True).transform
    r = shapefile.Reader(encoding="latin-1", **delen)
    return [{"type": "Feature", "properties": dict(s.record.as_dict()), "geometry": mapping(transform(terug, shape(s.shape.__geo_interface__)))}
            for s in r.iterShapeRecords() if s.shape.shapeType]


@bron("provincie-drenthe")
def _():
    n = 0
    for naam, pid in PROV.items():
        try:
            d = js("https://data.overheid.nl/data/api/3/action/package_show?" + q({"id": pid}))["result"]
            links = [r.get("url") or "" for r in d["resources"]]
            f, fouten = [], []
            for u in links:
                try:
                    if "/server/services/" in u and "WFSServer" in u:
                        f = arcgis_wfs(u)
                    elif u.lower().endswith(".zip"):
                        f = shapezip(u)
                    if f:
                        break
                except Exception as e:
                    fouten.append(f"{type(e).__name__} {str(e)[:260]}")
            print("  ", naam, len(f), "|", str(d.get("modified"))[:10], "|", d.get("license_id"), "" if f else fouten)
            toon(f, 1)
            if f:
                n += schrijf_geojson(f"provincie/{naam}.geojson", vereenvoudig(f, 25, 0.5))
        except Exception as e:
            print("   !", naam, type(e).__name__, str(e)[:200])
    return n


# ---------------------------------------------------------------- ETM: Koersvaste Middenweg Drenthe
@bron("etm-km")
def _():
    """Zoekt bij de opgeslagen provinciale scenario's Koersvaste Middenweg (KM) het scenario-nummer dat de ETM-rekenkern gebruikt."""
    def een(i):
        try:
            return js(f"https://my.energytransitionmodel.com/api/v1/saved_scenarios/{i}", t=20, pogingen=1)
        except Exception as e:
            return {"id": i, "fout": str(e)[:60]}
    with ThreadPoolExecutor(4) as ex:
        d = list(ex.map(een, range(21130, 21216)))
    d = [x for x in d if "Drenthe" in str(x.get("title")) or "PV22" in str(x.get("area_code"))]
    for x in d:
        print("  ", {k: x.get(k) for k in ("id", "scenario_id", "title", "area_code", "end_year", "version", "updated_at")})
    if d:
        print("   toelichting:", re.sub(r"<[^>]+>|\s+", " ", str(d[0].get("description")))[:1800])
    return schrijf_csv("etm/km-scenarios-drenthe.csv", ["opgeslagen_scenario", "scenario_id", "titel", "gebied", "eindjaar", "versie"],
                       [[x.get(k) for k in ("id", "scenario_id", "title", "area_code", "end_year", "version")] for x in d])


# ---------------------------------------------------------------- uitvoeren
def te_lang(*_):
    raise TimeoutError(f"langer dan {MAX_SECONDEN} seconden bezig")


def main():
    reg = json.loads(REG.read_text(encoding="utf-8")) if REG.exists() else {"bronnen": []}
    op_id = {b["id"]: b for b in reg["bronnen"]}
    keuze = [k for k in BRONNEN if not sys.argv[1:] or any(k.startswith(a) for a in sys.argv[1:])]
    fout = []
    if hasattr(signal, "SIGALRM"):
        signal.signal(signal.SIGALRM, te_lang)
    for k in keuze:
        t = time.time()
        print(f"== {k}", flush=True)
        try:
            if hasattr(signal, "SIGALRM"):
                signal.alarm(MAX_SECONDEN)
            n = BRONNEN[k]()
            print(f"   klaar: {n} regels in {time.time() - t:.0f}s", flush=True)
            if n and k in op_id:
                op_id[k].update(opgehaald=datetime.now(timezone.utc).strftime("%Y-%m-%d"), regels=n)
        except Exception as e:
            fout.append(k)
            print(f"   FOUT {type(e).__name__}: {str(e)[:400]}")
            traceback.print_exc(limit=2, file=sys.stdout)
        finally:
            if hasattr(signal, "SIGALRM"):
                signal.alarm(0)
    if reg["bronnen"]:
        REG.write_text(json.dumps(reg, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print("\nMislukt:", ", ".join(fout) or "geen")
    # Pas als meer dan de helft mislukt is er iets structureels mis.
    if keuze and len(fout) > len(keuze) / 2:
        sys.exit(1)


if __name__ == "__main__":
    main()
