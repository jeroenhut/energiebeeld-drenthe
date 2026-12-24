#!/usr/bin/env python3
"""Haalt open bronnen op, knipt Drenthe eruit en bewaart ze in bronnen/.

Draait in GitHub Actions (.github/workflows/bronnen.yml). Lokaal kan ook:
    pip install -r scripts/bronnen/requirements.txt
    python scripts/bronnen/ophalen.py            alle bronnen
    python scripts/bronnen/ophalen.py knmi cbs   alleen bronnen waarvan de id zo begint

Per bron staat in bronnen/register.json wat het is, van wie, met welke licentie en waar hij op
de site wordt gebruikt. Dit script vult daar alleen de datum en het aantal regels aan.
Lukt een bron niet, dan blijft het vorige bestand staan en gaat het script door.
Daarna maakt scripts/site/bouw_gebied.py er data voor de site van.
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

from hulp import (BBOX_RD, BBOX_WGS, GEM, UIT, atom_bestanden, behoud, cbs_buurten, cbs_dims, cbs_kolommen,
                  cbs_opslaan, cbs_regio, cbs_rijen, getal, haal, in_drenthe, js, kop_en_rijen, q,
                  schrijf_csv, schrijf_geojson, toon, vereenvoudig, wfs, wfs_lagen, xlsx)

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
    f = wfs("https://service.pdok.nl/cbs/wijkenbuurten/2025/wfs/v1_0", "wijkenbuurten:buurten", bbox=BBOX_RD, srs="EPSG:28992")
    f = [x for x in f if str(x["properties"]["gemeentecode"])[2:] in GEM]
    print("   velden", list(f[0]["properties"])[:14])
    g = [shape(x["geometry"]) for x in f]
    print("   buurten", len(f), "sluitend:", bool(shapely.coverage_is_valid(g)))
    s = shapely.coverage_simplify(g, 12)
    terug = Transformer.from_crs(28992, 4326, always_xy=True).transform
    uit = [{"type": "Feature", "geometry": mapping(shapely.transform(v, terug, interleaved=False)),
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


@bron("cbs-autokilometers")
def _():
    """Personenauto's en gereden kilometers per gemeente, naar brandstof."""
    return cbs_regio("86409NED", "cbs/personenautos-gemeenten-2025.csv")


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
    # De tabel met huishoudens (85172NED) is bij het CBS tijdelijk niet beschikbaar.
    return cbs_regio("85171NED", "cbs/prognose-bevolking-gemeenten-2023-2050.csv")


# ---------------------------------------------------------------- CBS: alle provincies, om Drenthe mee te vergelijken
PROVINCIECODES = [f"PV{n}" for n in range(20, 32)] + ["NL01"]


@bron("cbs-provincies-zon-wind")
def _():
    """Vermogen en productie van zon en wind op land per provincie."""
    return cbs_regio("85004NED", "cbs/zon-en-wind-provincies-2018-2025.csv", PROVINCIECODES)


@bron("cbs-provincies-woningen")
def _():
    return cbs_regio("81528NED", "cbs/energieverbruik-woningen-provincies-2019-2025.csv", PROVINCIECODES, "Perioden ge '2019JJ00'")


@bron("cbs-provincies-bedrijven")
def _():
    return cbs_regio("82538NED", "cbs/levering-bedrijven-provincies-2019-2025.csv", PROVINCIECODES, "Perioden ge '2019JJ00'")


@bron("cbs-provincies-prognose")
def _():
    return cbs_regio("85171NED", "cbs/prognose-bevolking-provincies-2023-2050.csv", PROVINCIECODES)


@bron("cbs-provincies-kerncijfers")
def _():
    """Inwoners, woningen, auto's, land en vee per provincie: een kleine keuze uit de ruim 300 regionale kerncijfers."""
    kol, info = cbs_kolommen("70072ned")
    dims = cbs_dims("70072ned", kol)
    print("   ", [(k, len(v), list(v.items())[-3:]) for k, v in dims.items()])
    regio = next(k for k, v in dims.items() if "PV22" in v)
    jaar = next(k for k in dims if k != regio)
    laatste = list(dims[jaar])[-5:]
    rijen = []
    for c in PROVINCIECODES:
        rijen += [r for r in cbs_rijen("70072ned", f"startswith({regio},'{c}')") if r[jaar].strip() in laatste]
    houd = [k for k in kol if k.get("Type") in ("Dimension", "GeoDimension", "GeoDetail", "TimeDimension")
            or re.search(r"^(totale bevolking|bevolkingsdichtheid|totaal (particuliere )?huishoudens|voorraad op 1 januari|woningvoorraad|percentage (eengezins|meergezins)|"
                         r"personenauto|bedrijfsmotor|motorvoertuigen|totale oppervlakte|land$|oppervlakte land|binnenwater|landbouwterrein|cultuurgrond|rundvee|melk|varkens|kippen|glastuinbouw|"
                         r"vestigingen|bedrijfsvestigingen|bruto binnenlands|bbp|banen)", k.get("Title") or "", re.I)]
    print("    kolommen", [(k["Key"], k.get("Title"), k.get("Unit")) for k in houd])
    return cbs_opslaan("70072ned", "cbs/kerncijfers-provincies.csv", [{k["Key"]: r.get(k["Key"]) for k in houd} for r in rijen], dims, houd, info)


@bron("cbs-provinciegrenzen")
def _():
    """Provinciegrenzen 2025 (alleen land), sterk vereenvoudigd en sluitend."""
    import shapely
    from pyproj import Transformer
    from shapely.geometry import mapping, shape
    f = wfs("https://service.pdok.nl/cbs/gebiedsindelingen/2025/wfs/v1_0", "gebiedsindelingen:provincie_gegeneraliseerd", bbox=None, srs="EPSG:28992")
    print("   velden", list(f[0]["properties"]), len(f))
    g = [shape(x["geometry"]) for x in f]
    s = shapely.coverage_simplify(g, 900)
    terug = Transformer.from_crs(28992, 4326, always_xy=True).transform
    uit = []
    for x, o, v in zip(f, g, s):
        # kleine eilandjes en losse punten weg; de Waddeneilanden blijven
        delen = [d for d in getattr(v, "geoms", [v]) if d.area > 6e6]
        v = delen[0] if len(delen) == 1 else shapely.MultiPolygon(delen)
        uit.append({"type": "Feature", "geometry": mapping(shapely.transform(v, terug, interleaved=False)),
                    "properties": {"code": x["properties"]["statcode"], "naam": x["properties"]["statnaam"], "km2": round(o.area / 1e6)}})
    uit.sort(key=lambda x: x["properties"]["code"])
    return schrijf_geojson("cbs/provinciegrenzen-2025.geojson", uit, 4)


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
    p = {"stns": "279:280", "vars": "T:Q:FH:DD:SQ", "start": "2025100101", "end": "2026093024", "fmt": "json"}
    d = js("https://www.daggegevens.knmi.nl/klimatologie/uurgegevens", data=q(p).encode(), t=180)

    def deel(x, n):
        return None if x is None else x / n
    rijen = [[r["station_code"], r["date"][:10], r["hour"], deel(r.get("T"), 10), r.get("Q"), deel(r.get("FH"), 10), r.get("DD")] for r in d]
    return schrijf_csv("knmi/uurgegevens-hoogeveen-eelde-okt2025-sep2026.csv",
                       ["station", "datum", "uur_utc", "temperatuur_C", "globale_straling_J_cm2", "windsnelheid_m_s", "windrichting_graden"], rijen)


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
# De lijst van de NEa heeft geen plaatsnamen. Dit zijn de installaties in Drenthe, op naam uitgezocht:
# begin van de naam in de lijst, plaats, gemeente.
NEA_DRENTHE = {"Attero B.V., locatie Wijster": ("Wijster", "Midden-Drenthe"),
               "AVEBE U.A. locatie Gasselternijveen": ("Gasselternijveen", "Aa en Hunze"),
               "Cabot Norit Activated Carbon, Klazienaveen": ("Klazienaveen", "Emmen"),
               "Coöperatieve Grasdrogerij Ruinerwold": ("Ruinerwold", "De Wolden"),
               "DOC Kaas BV, vestiging Zuivelpark": ("Hoogeveen", "Hoogeveen"),
               "FrieslandCampina Beilen": ("Beilen", "Midden-Drenthe"),
               "GETEC PARK.EMMEN": ("Emmen", "Emmen"),
               "NAM B.V. Norg UGS": ("Langelo", "Noordenveld"),
               "NAM B.V. Warmtekrachtcentrale en Oliebehandeling": ("Schoonebeek", "Emmen"),
               "Solidus Solutions Board B.V. locatie Coevorden": ("Coevorden", "Coevorden"),
               "United Petfood Nederland Coevorden": ("Coevorden", "Coevorden")}


@bron("nea-uitstoot")
def _():
    """Uitstoot van bedrijven in het Europese emissiehandelssysteem (EU ETS), per installatie in Drenthe, in ton CO2."""
    z = zipfile.ZipFile(io.BytesIO(haal(
        "https://www.emissieautoriteit.nl/site/binaries/site-content/collections/documents/2024/04/24/"
        "industriele-emissies-per-installatie-2021-2023/industri-le-emissies-per-installatie-2021-2025.zip")))
    boek = xlsx(z.read(next(n for n in z.namelist() if n.lower().endswith(".xlsx"))))
    rijen = list(boek.worksheets[0].iter_rows(values_only=True))
    print("   kop", rijen[0])
    kop = [str(x or "").strip() for x in rijen[0]]
    jaren = [i for i, k in enumerate(kop) if re.search(r"20\d\d", k)]
    uit = []
    for r in rijen[1:]:
        naam = str(r[1] or "").strip()
        waar = next((v for k, v in NEA_DRENTHE.items() if naam.lower().startswith(k.lower())), None)
        if waar:
            uit.append([naam, *waar, *(getal(r[i]) for i in jaren)])
    for r in uit:
        print("     ", r)
    if len(uit) != len(NEA_DRENTHE):
        print("   let op:", len(NEA_DRENTHE) - len(uit), "installaties niet gevonden")
    return schrijf_csv("nea/uitstoot-installaties-2021-2025.csv",
                       ["installatie", "plaats", "gemeente", *(re.search(r"20\d\d", kop[i]).group(0) for i in jaren)], uit)


# ---------------------------------------------------------------- natuur, water en net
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


REGIO_WGS = (5.82, 52.40, 7.34, 53.34)           # Drenthe met de koppelstations eromheen: Vierverlaten, Meeden, Zwolle


@bron("osm-hoogspanning")
def _():
    """Lijnen, kabels en stations vanaf 110 kV in en rond Drenthe, uit de provincie-uittreksels van OpenStreetMap (ODbL)."""
    import tempfile
    import osmium
    from osmium.geom import GeoJSONFactory
    from shapely import clip_by_rect
    from shapely.geometry import mapping, shape
    from shapely.ops import linemerge

    def kv(t):
        """Alle spanningen vanaf 110 kV die bij een lijn of station staan, hoogste eerst."""
        v = {int(x) // 1000 for x in re.findall(r"\d+", t.get("voltage") or "")}
        v |= {int(x) for x in re.findall(r"\b(\d{3}) ?kV", t.get("name") or "")}
        return sorted((x for x in v if x >= 110), reverse=True)

    maak, lijnen, stations = GeoJSONFactory(), {}, {}
    filt = osmium.filter.TagFilter(("power", "line"), ("power", "cable"), ("power", "substation"))
    for provincie in ("drenthe", "groningen", "friesland", "overijssel"):
        with tempfile.NamedTemporaryFile(suffix=".osm.pbf") as tmp:
            tmp.write(haal(f"https://download.geofabrik.de/europe/netherlands/{provincie}-latest.osm.pbf", t=400))
            tmp.flush()
            for o in osmium.FileProcessor(tmp.name).with_areas(filt).with_filter(filt):
                t = dict(o.tags)
                soort, volt = t.get("power"), kv(t)
                if not volt or t.get("location") == "indoor":
                    continue
                try:
                    if o.is_way() and soort in ("line", "cable"):
                        g = shape(json.loads(maak.create_linestring(o)))
                        # een lijn over de provinciegrens staat in twee uittreksels: de langste versie is de volledige
                        if o.id not in lijnen or g.length > lijnen[o.id][2].length:
                            lijnen[o.id] = (tuple(volt), soort, g)
                    elif o.is_area() and soort == "substation":
                        p = shape(json.loads(maak.create_multipolygon(o))).representative_point()
                        stations[o.orig_id()] = (volt, t.get("name"), t.get("substation"), p)
                except (RuntimeError, osmium.InvalidLocationError):
                    continue
    per = defaultdict(list)
    for volt, soort, g in lijnen.values():
        g = clip_by_rect(g, *REGIO_WGS)
        per[volt, soort] += [x for x in getattr(g, "geoms", [g]) if x.length]
    feats = []
    for (volt, soort), l in sorted(per.items(), reverse=True):
        m = linemerge(l)
        feats += [{"type": "Feature", "geometry": mapping(x), "properties": {"soort": soort, "kv": list(volt)}} for x in getattr(m, "geoms", [m])]
    x0, y0, x1, y1 = REGIO_WGS
    binnen = [(v, n, f, p) for v, n, f, p in stations.values() if x0 < p.x < x1 and y0 < p.y < y1]
    for v, n, f, p in sorted(binnen, key=lambda x: (-x[0][0], x[1] or "")):
        print("     ", v, n, f, round(p.x, 4), round(p.y, 4))
        feats.append({"type": "Feature", "geometry": mapping(p), "properties": {"soort": "station", "kv": v, "naam": n, "functie": f}})
    return schrijf_geojson("osm/hoogspanning.geojson", vereenvoudig(feats, 15))


PROVINCIES = {"natuurnetwerk-nederland": "natuurnetwerk", "grondwaterbeschermingsgebieden": "grondwaterbescherming"}


@bron("provincies")
def _():
    """Natuurnetwerk en grondwaterbescherming: de landelijke bestanden van de provincies, als download bij PDOK."""
    import tempfile
    import shapely
    from pyogrio import list_layers
    from pyogrio.raw import read
    from pyproj import Transformer
    from shapely.geometry import mapping
    n = 0
    for dienst, naam in PROVINCIES.items():
        bestanden = atom_bestanden(f"https://service.pdok.nl/provincies/{dienst}/atom/index.xml")
        print("  ", dienst, bestanden[:6])
        url = bestanden[0]
        with tempfile.TemporaryDirectory() as map_:
            pad = f"{map_}/{url.split('/')[-1].split('?')[0]}"
            with open(pad, "wb") as f:
                f.write(haal(url, t=400))
            pad = "/vsizip/" + pad if pad.endswith(".zip") else pad
            feats = []
            for laag, soort in list_layers(pad):
                if not soort:
                    continue
                meta, _, geo, velden = read(pad, layer=laag)
                g = shapely.from_wkb(geo)
                print("     laag", laag, soort, len(g), meta["crs"], list(meta["fields"])[:14])
                van = Transformer.from_crs(meta["crs"] or "EPSG:28992", 4326, always_xy=True)
                x0, y0, x1, y1 = van.transform_bounds(*BBOX_WGS, direction="INVERSE")
                raak = shapely.intersects(g, shapely.box(x0, y0, x1, y1))
                g = shapely.transform(g, van.transform, interleaved=False)
                for k in raak.nonzero()[0]:
                    eig = {v: str(w[k])[:80] for v, w in zip(meta["fields"], velden) if w[k] is not None}
                    feats.append({"type": "Feature", "properties": eig, "geometry": mapping(g[k])})
            f = in_drenthe(feats)
            toon(f, 1)
            f = [{**x, "properties": {"naam": next((v for k, v in x["properties"].items() if re.search("naam|text|name", k, re.I)), None)}} for x in f]
            n += schrijf_geojson(f"provincies/{naam}.geojson", vereenvoudig(f, 30, 2))
    return n


# ---------------------------------------------------------------- landschap, cultuurhistorie en bodem
# De kaarten van de provincie zelf (aardkundige waarden, bufferzones) vragen om een account; daarom hier alleen de Rijksdienst en de bodemkaart.
RCE = "https://services.rce.geovoorziening.nl/rce/wfs"


def naar_wgs(feats):
    """Van Rijksdriehoek naar lengte en breedte."""
    import shapely
    from pyproj import Transformer
    from shapely.geometry import mapping, shape
    t = Transformer.from_crs(28992, 4326, always_xy=True).transform
    return [{**f, "geometry": mapping(shapely.transform(shapely.force_2d(shape(f["geometry"])), t, interleaved=False))} for f in feats if f.get("geometry")]


@bron("erfgoed-gezichten")
def _():
    """Rijksbeschermde stads- en dorpsgezichten, met alle kolommen; bouw_lagen.py kiest wat is aangewezen."""
    f = in_drenthe(naar_wgs(wfs(RCE, "rce:Townscapes", bbox=None, srs="EPSG:28992")))
    toon(f, 40)
    return schrijf_geojson("rce/gezichten.geojson", vereenvoudig(f, 5))


@bron("erfgoed-werelderfgoed")
def _():
    f = in_drenthe(naar_wgs(wfs(RCE, "rce:WorldHeritage", bbox=None, srs="EPSG:28992")))
    toon(f, 6)
    return schrijf_geojson("rce/werelderfgoed.geojson", vereenvoudig(f, 8))


@bron("erfgoed-archeologie")
def _():
    """Archeologische rijksmonumenten, zoals hunebedden, grafheuvels en raatakkers."""
    f = in_drenthe(naar_wgs(wfs(RCE, "rce:NationalListedMonumentPolygons", bbox=BBOX_RD, srs="EPSG:28992")))
    toon(f, 4)
    for k in list(f[0]["properties"]):
        w = defaultdict(int)
        for x in f:
            w[str(x["properties"].get(k))[:60]] += 1
        if len(w) < 40:
            print("     ", k, dict(sorted(w.items(), key=lambda x: -x[1])[:12]))
    return schrijf_geojson("rce/archeologie.geojson", vereenvoudig(f, 5))


@bron("bodemkaart")
def _():
    """Veengronden en moerige gronden uit de Bodemkaart van Nederland (BRO)."""
    import tempfile
    import shapely
    from pyogrio.raw import read
    from shapely.geometry import mapping
    url = atom_bestanden("https://service.pdok.nl/tno/bro-bodemkaart/atom/index.xml")[0]
    with tempfile.TemporaryDirectory() as map_:
        pad = f"{map_}/bodem.gpkg"
        with open(pad, "wb") as f:
            f.write(haal(url, t=400))

        def tabel(laag, **k):
            meta, _, geo, velden = read(pad, layer=laag, **k)
            return geo, dict(zip(meta["fields"], velden))
        _, eenheid = tabel("soil_units", read_geometry=False)
        soort = {c: h for c, h in zip(eenheid["code"], eenheid["mainsoilclassification"])}
        print("   hoofdgroepen", sorted({str(x) for x in soort.values()}))
        _, koppel = tabel("soilarea_soilunit", read_geometry=False)
        code = {a: c for a, c, n in zip(koppel["maparea_id"], koppel["soilunit_code"], koppel["soilunit_sequencenumber"]) if str(n) in ("0", "1") and a}
        geo, vlak = tabel("soilarea", bbox=BBOX_RD)
        f = []
        for g, a in zip(shapely.from_wkb(geo), vlak["maparea_id"]):
            h = str(soort.get(code.get(a)))
            if re.search("veen|moerig", h, re.I):
                f.append({"type": "Feature", "geometry": mapping(g), "properties": {"code": code[a], "soort": h}})
    print("   vlakken", len(f))
    return schrijf_geojson("bro/veen.geojson", vereenvoudig(in_drenthe(naar_wgs(f)), 25, 3), 4)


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
