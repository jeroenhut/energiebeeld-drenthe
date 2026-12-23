"""Bouwt data/trends.json: hoe het de afgelopen jaren ging en waar het in het landelijke scenario heen gaat.

Reeksen per gemeente en voor Drenthe uit CBS-tabellen, reeksen voor Drenthe uit de Klimaatmonitor, en de jaren
2040 en 2050 uit het KM-scenario (Koersvaste Middenweg) van Netbeheer Nederland, doorgerekend in het ETM.
"""
from collections import defaultdict

from gemeen import getal, indeling, lees, schrijf, tabel

GEBIED = {x["naam"]: x["id"] for x in indeling() if x["soort"] == "gemeente"} | {"Drenthe (PV)": "drenthe", "Drenthe": "drenthe", "Nederland": "nederland"}
TAKKEN = [("Landbouw", "A"), ("Industrie, winning en afval", "BCE"), ("Energiebedrijven", "D"), ("Bouw", "F"), ("Handel, vervoer en horeca", "GHI"),
          ("Kantoren en diensten", "JKLMN"), ("Overheid, onderwijs, zorg en cultuur", "OPQRS")]


def reeks(pad, veld, van, tot, filt=None, deel=1, d=0):
    """{gebied: [waarde per jaar]} uit een CBS-tabel met de kolommen RegioS en Perioden."""
    uit = defaultdict(lambda: [None] * (tot - van + 1))
    for r in tabel(pad):
        g, j = GEBIED.get(r["RegioS"].strip()), r["Perioden"][:4]
        if g and j.isdigit() and van <= int(j) <= tot and (not filt or filt(r)):
            v = getal(r[veld])
            uit[g][int(j) - van] = None if v is None else round(v / deel, d) if d else round(v / deel)
    return dict(uit)


def takken(veld, deel, d):
    """Levering aan bedrijven in 2025 per groep bedrijfstakken. Wat het CBS geheimhoudt staat apart, als laatste."""
    per = defaultdict(dict)
    for r in tabel("cbs/levering-bedrijven-gemeenten-2010-2025.csv"):
        g = GEBIED.get(r["RegioS"].strip())
        if g and g != "nederland" and r["Perioden"] == "2025":
            sbi = r["BedrijfstakkenBranchesSBI2008"]
            per[g]["totaal" if sbi.startswith("A-U") else sbi[0] if sbi[1] == " " else None] = getal(r[veld])
    uit = {}
    for g, v in per.items():
        w = [sum(v.get(c) or 0 for c in codes) for _, codes in TAKKEN]
        w.append(max((v.get("totaal") or 0) - sum(w), 0))
        uit[g] = [round(x / deel, d) for x in w]
    return uit


def klimaatmonitor(*indicatoren, eenheid):
    """Reeks 2010-2024 voor Drenthe; per indicator één lijst."""
    r = tabel("klimaatmonitor/drenthe-2010-2024.csv")
    uit = []
    for ind in indicatoren:
        w = {x["jaar"]: getal(x["waarde"]) for x in r if x["indicator"] == ind and x["eenheid"] == eenheid and x["gebied"] == "Drenthe"}
        if not w:
            raise SystemExit(f"Klimaatmonitor: {ind} ({eenheid}) niet gevonden")
        uit.append([w.get(str(j)) for j in range(2010, 2025)])
    return [[v if v is None or eenheid == "%" else round(v) for v in x] for x in uit]


def km():
    """Kerncijfers uit het ETM voor Drenthe: startjaar 2023 en het KM-scenario in 2040 en 2050."""
    s = lees("data/etm.json")["gebieden"]["PV22"]["scenarios"]
    m40, m50 = s["km40"], s["km50"]

    def rij(*vragen, deel=1, d=1):
        def som(bron, i):
            x = sum(bron["q"][v][i] or 0 for v in vragen) / deel
            return round(x, d) if d else round(x)
        return [som(m50, 0), som(m40, 1), som(m50, 1)]
    v, e = "final_demand_from_{}_energetic", "final_demand_of_{}_energetic"
    pj, gwh = {}, {}
    pj["sector"] = [["Woningen", rij(v.format("households"))], ["Gebouwen", rij(v.format("buildings"))], ["Industrie", rij(v.format("industry"))],
                    ["Landbouw", rij(v.format("agriculture"))], ["Vervoer", rij(v.format("transport"))]]
    pj["drager"] = [["Elektriciteit", rij(e.format("electricity"))], ["Aardgas", rij(e.format("natural_gas_and_derivatives"))],
                    ["Olie", rij(e.format("oil_and_derivatives"))], ["Warmte", rij(e.format("heat"))], ["Waterstof", rij(e.format("hydrogen"))],
                    ["Biomassa en overig", rij(*(e.format(x) for x in ("biomass_products", "solar", "geothermal", "ambient", "coal_and_derivatives", "waste_mix", "ammonia", "methanol")))]]
    p = "electricity_produced_from_{}"
    gwh["opwek"] = [["Zon", rij(p.format("solar"), deel=3.6e6, d=0)], ["Wind", rij(p.format("wind"), deel=3.6e6, d=0)],
                    ["Afval, biogas en aardgas", rij(*(p.format(x) for x in ("waste", "biogas", "greengas", "natural_gas")), deel=3.6e6, d=0)]]
    gwh["totaal"] = [rij("total_electricity_produced", deel=3.6e6, d=0), rij("total_electricity_consumed", deel=3.6e6, d=0)]
    start = s["start"]["rl"]
    rl = [start, m40["rl"], m50["rl"]]
    return {"jaren": [2023, 2040, 2050], "pj": pj, "gwh": gwh, "import": rij("net_import_of_energy", deel=.01, d=0),
            "woningen": rij("number_of_residences", d=0), "tekort_mw": [round(x["max"]) for x in rl], "overschot_mw": [round(-x["min"]) for x in rl],
            "uren_overschot": [x["uren_overschot"] for x in rl], "links": [s[k]["url"] for k in ("start", "km40", "km50")]}


def main():
    won = "cbs/energieverbruik-woningen-gemeenten-2010-2025.csv"
    lev = "cbs/levering-bedrijven-gemeenten-2010-2025.csv"
    zon = "cbs/zonnestroom-gemeenten-2019-2025.csv"

    def alle(r):
        return r["Woningkenmerken"].startswith("Totaal")

    def totaal(r):
        return r["BedrijfstakkenBranchesSBI2008"].startswith("A-U")

    def paneel(naam):
        return lambda r: r["SectorEnVermogensklasse"].startswith(naam)
    bev = defaultdict(list)
    for r in tabel("cbs/prognose-bevolking-gemeenten-2023-2050.csv"):
        g = GEBIED.get(r["RegioIndeling2021"].strip())
        if g and g != "nederland":
            bev[g].append(getal(r["TotaleBevolking_1"]))
    wind = [r for r in tabel("cbs/wind-op-land-provincies-1990-2025.csv") if r["RegioS"].startswith("Drenthe") and int(r["Perioden"][:4]) >= 2010]
    hv = "Totaal bekend energieverbruik "
    sect = klimaatmonitor(hv + "Gebouwde omgeving", hv + "Verkeer en vervoer (incl. auto(snel)wegen, excl. elektr. verkeer)",
                          hv + "Industrie, Energie, Afval, Water (excl. gasverbr. Energievoorziening)", hv + "Landbouw, bosbouw en visserij (aardgas en elektr.)", eenheid="TJ")
    schrijf("trends.json", {
        "reeksen": {
            "gasw": {"naam": "Aardgas per woning", "eenheid": "m³ per jaar", "bron": "cbs-woningen-energie", "van": 2010, "w": reeks(won, "GemiddeldAardgasverbruik_1", 2010, 2025, alle)},
            "elw": {"naam": "Stroom geleverd per woning", "eenheid": "kWh per jaar", "bron": "cbs-woningen-energie", "van": 2010, "w": reeks(won, "GemiddeldeElektriciteitslevering_2", 2010, 2025, alle)},
            "belec": {"naam": "Stroom geleverd aan bedrijven", "eenheid": "GWh per jaar", "bron": "cbs-bedrijven-energie", "van": 2010, "w": reeks(lev, "GeleverdeElektriciteit_2", 2010, 2025, totaal, 1000, 1)},
            "bgas": {"naam": "Aardgas geleverd aan bedrijven", "eenheid": "miljoen m³ per jaar", "bron": "cbs-bedrijven-energie", "van": 2010, "w": reeks(lev, "GeleverdAardgas_1", 2010, 2025, totaal, 1000, 1)},
            **{k: {"naam": n, "eenheid": "MWp", "bron": "cbs-zonnestroom", "van": 2019, "w": reeks(zon, "OpgesteldVermogenVanZonnepanelen_2", 2019, 2025, paneel(p), 1000, 1)}
               for k, n, p in (("zonk", "Kleine daken", "Paneelvermogen: klein"), ("zond", "Grote daken", "Paneelvermogen: groot op dak"), ("zonv", "Zonnevelden", "Paneelvermogen: groot op veld"))}},
        "takken": {"namen": [n for n, _ in TAKKEN] + ["Niet uitgesplitst door het CBS"], "jaar": 2025, "elek": takken("GeleverdeElektriciteit_2", 1000, 1), "gas": takken("GeleverdAardgas_1", 1000, 1)},
        "wind": {"van": 2010, "mw": [getal(r["OpgesteldVermogenEindeJaar_9"]) for r in wind], "gwh": [getal(r["NietGenormaliseerdeProductie_11"]) for r in wind]},
        "bevolking": {"van": 2023, "eenheid": "x 1.000", "w": dict(bev)},
        "klimaatmonitor": {"van": 2010, "sectoren": ["Gebouwen en woningen", "Vervoer", "Industrie", "Landbouw"], "tj": sect,
                           "totaal": klimaatmonitor(hv + "(aardgas, elektriciteit, stadswarmte, verkeer en vervoer)", eenheid="TJ")[0],
                           "hernieuwbaar": klimaatmonitor("Percentage bekende hernieuwbare energie t.o.v. totaal bekend energieverbruik", eenheid="%")[0],
                           "co2": klimaatmonitor("Totaal bekende CO₂-uitstoot (aardgas, elektr., stadswarmte, voertuigbrandstoffen)", eenheid="kton")[0]},
        "km": km()})


if __name__ == "__main__":
    main()
