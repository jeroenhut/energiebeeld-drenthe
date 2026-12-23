"""Maakt de vergelijking met andere provincies, en legt de startcijfers van het ETM naast de meting.

data/buren.json       gemeten cijfers per provincie en voor Nederland (CBS, Klimaatmonitor)
data/provincies.json  provinciegrenzen in eigen kaartcoördinaten, voor de 3D-kaart van Nederland
data/etm/start.json   per gemeente: startwaarde in het ETM (2023) naast wat er is gemeten
"""
import math

import shapely

from gemeen import getal, lees, naar_kaart, schrijf, tabel

CODE = {"Groningen": "PV20", "Fryslân": "PV21", "Friesland": "PV21", "Drenthe": "PV22", "Overijssel": "PV23", "Flevoland": "PV24", "Gelderland": "PV25",
        "Utrecht": "PV26", "Noord-Holland": "PV27", "Zuid-Holland": "PV28", "Zeeland": "PV29", "Noord-Brabant": "PV30", "Limburg": "PV31", "Nederland": "NL"}
NAAM = {v: k for k, v in reversed(CODE.items()) if k != "Fryslân"}


def code(regio):
    return CODE.get(regio.replace(" (PV)", "").strip())


def kies(pad, waarde, waar=lambda r: True, regio="RegioS", deel=1):
    """{jaar: {gebied: waarde}} uit een CBS-tabel."""
    uit = {}
    for r in tabel(pad):
        g, v = code(r[regio]), getal(r[waarde])
        if g and v is not None and waar(r):
            uit.setdefault(r["Perioden"][:4], {})[g] = v / deel
    return uit


def buren():
    kern = "cbs/kerncijfers-provincies.csv"
    inw = kies(kern, "TotaleBevolking_1")
    land = kies(kern, "Land_218")
    km2 = land[max(land)]
    won = "cbs/energieverbruik-woningen-provincies-2019-2025.csv"

    def totaal(r):
        return r["Woningkenmerken"].startswith("Totaal")
    lev = "cbs/levering-bedrijven-provincies-2019-2025.csv"

    def tak(letter):
        return lambda r: r["BedrijfstakkenBranchesSBI2008"].startswith(letter + " " if len(letter) == 1 else letter)
    bron = "cbs/zon-en-wind-provincies-2018-2025.csv"

    def techniek(naam):
        return lambda r: r["BronEnTechniek"] == naam
    zon, wind = (kies(bron, "OpgesteldElektrischVermogen_1", techniek(n)) for n in ("Zonnestroom, totaal", "Windenergie op land"))
    zongwh, windgwh = (kies(bron, "NietGenormaliseerdeProductie_2", techniek(n)) for n in ("Zonnestroom, totaal", "Windenergie op land"))
    prognose = kies("cbs/prognose-bevolking-provincies-2023-2050.csv", "TotaleBevolking_1", regio="RegioIndeling2021", deel=.001)
    groen = {}
    for r in tabel("klimaatmonitor/drenthe-2010-2024.csv"):
        if r["indicator"].startswith("Percentage bekende hernieuwbare energie") and code(r["gebied"]) and getal(r["waarde"]) is not None:
            groen.setdefault(r["jaar"], {})[code(r["gebied"])] = getal(r["waarde"])
    gas, stroom = (kies(won, k, totaal) for k in ("GemiddeldAardgasverbruik_1", "GemiddeldeElektriciteitslevering_2"))
    bedrijf, bgas, landbouw = kies(lev, "GeleverdeElektriciteit_2", tak("A-U")), kies(lev, "GeleverdAardgas_1", tak("A-U")), kies(lev, "GeleverdeElektriciteit_2", tak("A"))
    vee, cultuur = kies(kern, "Rundvee_146"), kies(kern, "TotaleOppervlakte_157")
    auto = kies(kern, "PersonenautoSRelatief_171")
    lijst = []

    def cijfer(i, thema, naam, eenheid, bron, reeks, per=None, maal=1, d=0, uitleg=""):
        """per: 'inw' of 'km2' deelt door inwoners (van dat jaar, anders het laatste) of land."""
        j = max(reeks)
        n = inw.get(j, inw[max(inw)]) if per == "inw" else km2 if per == "km2" else None
        w = {g: round(v * maal / (n[g] if n else 1), d + 1) for g, v in reeks[j].items() if not n or g in n}
        if len(w) < 12:
            print(f"    {i}: maar {len(w)} gebieden")
        lijst.append({"id": i, "thema": thema, "naam": naam, "eenheid": eenheid, "jaar": int(j), "bron": bron, "d": d, "w": w, **({"t": uitleg} if uitleg else {})})
    cijfer("dicht", "ruimte", "Inwoners per vierkante kilometer", "", "cbs-provincies-kerncijfers", inw, "km2")
    cijfer("gasw", "wonen", "Aardgas per woning", "m³ per jaar", "cbs-provincies-woningen", gas)
    cijfer("elw", "wonen", "Stroom per woning", "kWh per jaar", "cbs-provincies-woningen", stroom, uitleg="Wat het net levert, dus zonder eigen zonnestroom.")
    cijfer("belec", "werken", "Stroom aan bedrijven per inwoner", "kWh per jaar", "cbs-provincies-bedrijven", bedrijf, "inw", 1000)
    cijfer("bgas", "werken", "Aardgas aan bedrijven per inwoner", "m³ per jaar", "cbs-provincies-bedrijven", bgas, "inw", 1000)
    cijfer("lelec", "ruimte", "Stroom aan landbouw per inwoner", "kWh per jaar", "cbs-provincies-bedrijven", landbouw, "inw", 1000)
    cijfer("auto", "vervoer", "Personenauto’s per 1.000 inwoners", "", "cbs-provincies-kerncijfers", auto)
    cijfer("zoni", "opwek", "Zonnepanelen per inwoner", "Wp", "cbs-provincies-zon-wind", zon, "inw", 1e6)
    cijfer("zonk", "opwek", "Zonnepanelen per vierkante kilometer", "kWp", "cbs-provincies-zon-wind", zon, "km2", 1000)
    cijfer("windi", "opwek", "Windmolens op land per inwoner", "W", "cbs-provincies-zon-wind", wind, "inw", 1e6)
    samen = {j: {g: zongwh[j][g] + windgwh[j].get(g, 0) for g in zongwh[j]} for j in zongwh}
    cijfer("opwi", "opwek", "Stroom uit zon en wind per inwoner", "kWh per jaar", "cbs-provincies-zon-wind", samen, "inw", 1e6, uitleg="Alleen wind op land.")
    cijfer("groen", "opwek", "Hernieuwbare energie", "% van het verbruik", "klimaatmonitor", groen)
    cijfer("vee", "ruimte", "Runderen per vierkante kilometer", "", "cbs-provincies-kerncijfers", vee, "km2")
    cijfer("boer", "ruimte", "Landbouwgrond", "% van het land", "cbs-provincies-kerncijfers", cultuur, "km2", .01)      # are naar km2, in procenten
    laatst = inw[max(inw)]
    groei = {"2050": {g: 100 * (prognose["2050"][g] / laatst[g] - 1) for g in laatst if g in prognose["2050"]}}
    cijfer("groei", "wonen", "Bevolking in 2050 volgens CBS en PBL", "% ten opzichte van nu", "cbs-provincies-prognose", groei, uitleg="Prognose uit 2023.")
    lijst[-1]["w"] = {g: round(v, 1) for g, v in groei["2050"].items()}
    lijst[-1]["d"] = 1

    def reeks(r, van):
        return {"van": van, "w": {g: [round(r[str(j)][g], 1) if g in r.get(str(j), {}) else None for j in range(van, int(max(r)) + 1)] for g in CODE.values()}}
    return {"namen": NAAM, "inw": {g: round(v) for g, v in laatst.items()}, "km2": {g: round(v) for g, v in km2.items()}, "peil": int(max(inw)),
            "voeding": over_de_grens(), "k": lijst, "reeksen": {"zon": reeks(zon, 2018), "wind": reeks(wind, 2018), "gasw": reeks(gas, 2019)}}


def over_de_grens():
    """Drentse huishoudens per provincie waar hun hoogspanningsstation staat: {gebied: [huishoudens, [stations]]}.

    Een buurt hangt soms aan meer stations; de huishoudens zijn dan verdeeld naar het aandeel postcodes."""
    provincie = {f["properties"]["code"]: shapely.Polygon([naar_kaart(*p[:2]) for p in max(ringen(f["geometry"]), key=vlak)])
                 for f in lees("bronnen/cbs/provinciegrenzen-2025.geojson")["features"]}
    waar = {s[4]: (next(c for c, v in provincie.items() if v.contains(shapely.Point(s[2], s[3]))), s[0]) for s in lees("data/lagen/osm.json")["stations"] if s[4]}
    site, net = lees("data/gebied.json"), lees("data/net.json")["b"]
    uit = {}
    for i, g in enumerate(site["gebieden"]):
        if len(g) > 7 and g[7] in net:
            for station, deel in net[g[7]]["vgd"].items():
                c, naam = waar[station]
                r = uit.setdefault(c, [0, set()])
                r[0] += (site["w"]["hh"][i] or 0) * deel
                r[1].add(naam)
    return {c: [round(n), sorted(namen)] for c, (n, namen) in sorted(uit.items(), key=lambda x: -x[1][0])}


def grenzen():
    """Provincies in kaartcoördinaten: x naar het oosten, y naar het zuiden, 10.000 hoog. Voor de 3D-kaart van Nederland."""
    g = lees("bronnen/cbs/provinciegrenzen-2025.geojson")["features"]
    cos = math.cos(math.radians(52.2))
    punten = [p for f in g for ring in ringen(f["geometry"]) for p in ring]
    x0, x1 = min(p[0] for p in punten) * cos, max(p[0] for p in punten) * cos
    y0, y1 = min(p[1] for p in punten), max(p[1] for p in punten)
    maat = 10000 / (y1 - y0)
    dx = (10000 - (x1 - x0) * maat) / 2

    def kaart(p):
        return [round((p[0] * cos - x0) * maat + dx), round((y1 - p[1]) * maat)]
    uit = []
    for f in g:
        r = [[kaart(p) for p in ring] for ring in ringen(f["geometry"])]
        groot = max(r, key=vlak)
        uit.append({"c": f["properties"]["code"], "n": NAAM[f["properties"]["code"]], "m": midden(groot), "r": r})
    return {"eenheid_m": round(111_320 / maat, 1), "p": uit}


def ringen(g):
    return [p[0] for p in ([g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"])]


def vlak(r):
    return abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(r, r[1:] + r[:1]))) / 2


def midden(r):
    a = cx = cy = 0
    for p, q in zip(r, r[1:] + r[:1]):
        k = p[0] * q[1] - q[0] * p[1]
        a, cx, cy = a + k, cx + (p[0] + q[0]) * k, cy + (p[1] + q[1]) * k
    return [round(cx / (3 * a)), round(cy / (3 * a))]


def start():
    """Klopt de basis? Startwaarden van het ETM naast metingen, voor Drenthe en elke gemeente."""
    q = {(r["groep"], r["cijfer"]): r for r in tabel("etm/kerncijfers.csv")}
    geb = [r for r in tabel("etm/gebieden.csv") if r["gebied"] == "PV22" or r["gebied"].startswith("GM")]
    site = lees("data/gebied.json")
    plek = {g[1]: i for i, g in enumerate(site["gebieden"][: site["eerste"]]) if g[2] in (0, 2)}

    def etm(g, groep, *namen, deel=1):
        return sum(getal(q[groep, n].get(f"{g}-nu")) or 0 for n in namen) / deel

    def cbs(pad, waar, waarde, deel=1000):
        return {r["RegioS"].replace(" (PV)", "").strip(): getal(r[waarde]) / deel for r in tabel(pad) if r["Perioden"][:4] == "2023" and waar(r) and getal(r[waarde]) is not None}
    zon = cbs("cbs/zonnestroom-gemeenten-2019-2025.csv", lambda r: r["SectorEnVermogensklasse"].startswith("Alle economische activiteit en"), "OpgesteldVermogenVanZonnepanelen_2")
    bedrijf = cbs("cbs/levering-bedrijven-gemeenten-2010-2025.csv", lambda r: r["BedrijfstakkenBranchesSBI2008"].startswith("A-U"), "GeleverdeElektriciteit_2")
    v = "final_demand"
    uit = {}
    for r in geb:
        g, n = r["gebied"], r["naam"]
        i = plek[n]
        uit[site["gebieden"][i][0]] = {
            "code": g,
            "zon": [round(etm(g, "ruimte", "zon_dak_woningen_vermogen", "zon_dak_gebouwen_vermogen", "zon_land_vermogen")), round(zon[n])],
            "wind": [round(etm(g, "ruimte", "wind_groot_vermogen")), round(site["w"]["wind"][i] or 0)],
            "bedrijf": [round(etm(g, "stroomvraag", f"buildings_{v}_for_space_heating", f"buildings_{v}_excl_space_heating", f"industry_{v}_excl_ict", f"industry_{v}_ict",
                                  f"agriculture_{v}_excl_space_heating", f"agriculture_{v}_for_space_heating", deel=.0036)), round(bedrijf[n])],
            "industrie": round(etm(g, "stroomvraag", f"industry_{v}_excl_ict", f"industry_{v}_ict", deel=.0036)),
            "woningen": [round(float(r["woningen"])), round(site["w"]["won"][i])],
        }
    return {"jaar": 2023, "namen": {"zon": ["Zonnepanelen", "MW", "cbs-zonnestroom", 2023], "wind": ["Windmolens", "MW", "rivm-windturbines", 2026],
                                    "bedrijf": ["Stroom van bedrijven", "GWh per jaar", "cbs-bedrijven-energie", 2023], "woningen": ["Woningen", "", "cbs-kerncijfers", 2025]}, "w": uit}


def main():
    schrijf("buren.json", buren())
    schrijf("provincies.json", grenzen())
    schrijf("etm/start.json", start())


if __name__ == "__main__":
    main()
