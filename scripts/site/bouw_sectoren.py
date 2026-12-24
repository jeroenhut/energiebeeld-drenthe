"""Bouwt data/sectoren/: welke bedrijven er per bedrijventerrein en per buurt zitten, en waarom het stroomprofiel er zo uitziet.

  data/sectoren/terreinen.json   per bedrijventerrein uit data/ibis.json: aantal bedrijven, aandeel per sector in het verbruik en in de piek, oordeel en uitleg
  data/sectoren/buurten.json     hetzelfde per buurt, met de woningen erbij en de aantallen van het CBS
  data/sectoren/profielen.json   het verloop van het stroomverbruik per sector, op twaalf gewone dagen

De tabellen in bronnen/eigen/sectoren/ komen uit een bedrijvenlijst die niet in deze repository staat, omdat er namen van
eenpitters in staan. Hoe ze gemaakt zijn, staat in bronnen/eigen/sectoren/LEESMIJ.md.

Verbruik van een sector op een uur = GWh van het terrein x aandeel van de sector x profiel (kW per GWh). Tel de sectoren op
voor het hele terrein; laat er een weg om te zien wat die aan de piek bijdraagt.
"""
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from gemeen import DATA, getal, indeling, lees, schrijf, tabel

MAP = "eigen/sectoren"
SEIZOENEN, DAGEN = ["winter", "lente", "zomer", "herfst"], ["werkdag", "zaterdag", "zondag"]
SECTOREN = {
    "landbouw": "Landbouw", "voeding": "Voedingsmiddelenindustrie", "proces": "Chemie, kunststof, papier en bouwmaterialen", "maak": "Metaal, machines, hout en overige maakindustrie",
    "nuts": "Energie, water en afval", "bouw": "Bouw", "auto": "Autobedrijven", "groothandel": "Groothandel", "winkel": "Winkels", "logistiek": "Vervoer en opslag",
    "horeca": "Horeca en logies", "kantoor": "Kantoren en zakelijke diensten", "publiek": "Overheid, onderwijs en zorg", "vrijetijd": "Sport, cultuur en persoonlijke diensten",
    "onbekend": "Sector onbekend, of pand zonder bekend bedrijf", "rest": "Gemeten, maar niet te verklaren", "woningen": "Woningen",
}
VOORBEELDEN = {"continu": "Bedrijf dat dag en nacht hetzelfde gebruikt", "laden-nacht": "Voertuigen laden van 22 tot 6 uur", "laden-dag": "Voertuigen laden van 8 tot 17 uur"}
# de acht groepen waarin het CBS bedrijfsvestigingen per buurt telt
CBS = [("Landbouw, bosbouw en visserij", "ALandbouwBosbouwEnVisserij_96"), ("Nijverheid en energie", "BFNijverheidEnEnergie_97"), ("Handel en horeca", "GIHandelEnHoreca_98"),
       ("Vervoer, informatie en communicatie", "HJVervoerInformatieEnCommunicatie_99"), ("Financiële diensten en onroerend goed", "KLFinancieleDienstenOnroerendGoed_100"),
       ("Zakelijke dienstverlening", "MNZakelijkeDienstverlening_101"), ("Overheid, onderwijs en zorg", "OQOverheidOnderwijsEnZorg_102"),
       ("Cultuur, recreatie en overige diensten", "RUCultuurRecreatieOverigeDiensten_103")]


def heel(x):
    g = getal(x)
    return None if g is None else int(g) if g == int(g) else g


def per_sector(naam, sleutel):
    """{gebied: {sector: [bedrijven, aandeel in het verbruik, aandeel op het drukste moment]}}, aandelen in procenten."""
    uit = {}
    for r in tabel(f"{MAP}/{naam}"):
        if r["sector"] not in SECTOREN:
            raise SystemExit(f"{naam}: onbekende sector {r['sector']}")
        uit.setdefault(r[sleutel], {})[r["sector"]] = [heel(r["bedrijven"]), heel(r["aandeel_pct"]), heel(r["aandeel_piek_pct"])]
    for g, s in uit.items():
        som = sum(v[1] or 0 for v in s.values())
        if som and not 90 <= som <= 110:
            raise SystemExit(f"{naam}: de aandelen van {g} zijn samen {som}%")
    return uit


def terreinen():
    sectoren, uit = per_sector("terreinen-sectoren.csv", "terrein"), {}
    for r in tabel(f"{MAP}/terreinen.csv"):
        d = {"bedrijven": heel(r["bedrijven"]), "leeg": heel(r["panden_zonder_bedrijf"]), "ha": heel(r["pandoppervlak_ha"]), "bekend": heel(r["bekend_pct"]), "zeker": r["zekerheid"],
             "oordeel": r["oordeel"], "uitleg": r["uitleg"], "sectoren": sectoren.get(r["terrein"], {})}
        if r["piek_uur"]:
            d |= {"gwh": heel(r["verbruik_gwh"]), "een": r["een_bedrijf"] == "1", "piek": [r["piek_seizoen"], r["piek_dag"], heel(r["piek_uur"])], "winst": heel(r["winst_pct"]),
                  "vast": heel(r["oordeel_vast_pct"]),
                  "vollast": heel(r["vollasturen"]), "gemeten": r["vollasturen_bron"] == "gemeten", "lijkt": r["lijkt_op"].split()}
        if r["weekend_gemeten"]:
            d |= {"weekend": [heel(r["weekend_gemeten"]), heel(r["weekend_berekend"])], "nacht": [heel(r["nacht_gemeten"]), heel(r["nacht_berekend"])]}
        uit[r["terrein"]] = d
    if uit.keys() != {t["id"] for t in lees("data/ibis.json")["t"]}:
        raise SystemExit("terreinen.csv en data/ibis.json hebben niet dezelfde bedrijventerreinen")
    schrijf("sectoren/terreinen.json", {"sectoren": {k: v for k, v in SECTOREN.items() if k != "woningen"}, "t": uit})


def buurten():
    sectoren = per_sector("buurten-sectoren.csv", "buurt")
    eigen = {r["buurt"]: r for r in tabel(f"{MAP}/buurten.csv")}
    cbs = {r["WijkenEnBuurten"]: r for r in tabel("cbs/kerncijfers-buurten-2025.csv")}
    lijst = [x for x in indeling() if x["soort"] == "buurt"]
    if eigen.keys() != {x["code"] for x in lijst}:
        raise SystemExit("buurten.csv heeft andere buurten dan de rest van de site")
    schrijf("sectoren/buurten.json", {"sectoren": SECTOREN, "cbs": [n for n, _ in CBS], "b": {x["sleutel"]: {
        "bedrijven": heel(eigen[x["code"]]["bedrijven"]), "uur": heel(eigen[x["code"]]["piek_uur"]), "samenhang": heel(eigen[x["code"]]["samenhang"]),
        "cbs": [heel(cbs[x["code"]][k]) for _, k in CBS], "sectoren": sectoren.get(x["code"], {})} for x in lijst}})


def zon():
    """Gemiddelde dag van een zonnepaneel per seizoen: kW per kWp op elk uur, uit de zonnestraling bij Eelde en Hoogeveen.
    Een paneel zet straling om met een rendement van 85% van zijn piekvermogen; schaduw en helling tellen niet mee."""
    som, n = defaultdict(float), defaultdict(int)
    for r in tabel("knmi/uurgegevens-hoogeveen-eelde-okt2025-sep2026.csv"):
        if r["globale_straling_J_cm2"] == "":
            continue
        t = (datetime.fromisoformat(r["datum"]).replace(tzinfo=timezone.utc) + timedelta(hours=int(r["uur_utc"]) - 1)).astimezone(ZoneInfo("Europe/Amsterdam"))
        plek = (t.month % 12 // 3, t.hour)
        som[plek] += float(r["globale_straling_J_cm2"]) / 360 * .85
        n[plek] += 1
    return [[round(som[s, u] / n[s, u], 3) for u in range(24)] for s in range(4)]


def profielen():
    p = {}
    for r in tabel(f"{MAP}/sectorprofielen.csv"):
        plek = (SEIZOENEN.index(r["seizoen"]) * 3 + DAGEN.index(r["dag"])) * 24 + int(r["uur"])
        p.setdefault(r["sector"], [None] * 288)[plek] = int(r["kw_per_gwh"])
    if p.keys() != (SECTOREN.keys() - {"woningen"}) | VOORBEELDEN.keys() or any(None in v for v in p.values()):
        raise SystemExit("sectorprofielen.csv is niet compleet")
    schrijf("sectoren/profielen.json", {"vorm": "kW per GWh jaarverbruik [winter, lente, zomer, herfst][werkdag, zaterdag, zondag][24 uur]", "voorbeelden": VOORBEELDEN, "zon": zon(), "p": p})


if __name__ == "__main__":
    (DATA / "sectoren").mkdir(exist_ok=True)
    terreinen()
    buurten()
    profielen()
