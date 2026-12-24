"""Bouwt data/trends.json: hoe het de afgelopen jaren ging, en data/bedrijven.json: levering per wijk, grote gebruikers en aansluitingen met een wagenpark.

Reeksen per gemeente en voor Drenthe uit CBS-tabellen, en reeksen voor Drenthe uit de Klimaatmonitor. Waar het heen
gaat (2040 en 2050) staat in data/etm/, gemaakt door bouw_etm.py.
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


def bedrijven():
    """Levering aan bedrijven per wijk sinds 2017, grote energiegebruikers per gemeente en stroomaansluitingen van bedrijven met een wagenpark."""
    code = {x["code"]: x["id"] for x in indeling() if x["soort"] == "wijk"}
    jaren = [2017, 2019, 2021, 2023, 2024, 2025]
    wijk = {i: [[None] * len(jaren), [None] * len(jaren)] for i in code.values()}
    for r in tabel("cbs/levering-bedrijven-wijken-2017-2025.csv"):      # wijken die later zijn ingedeeld, hebben geen cijfer over eerdere jaren
        if r["wijkcode"] in code:
            for k, veld in enumerate(("elektriciteit_mwh", "aardgas_1000m3")):
                v = getal(r[veld])
                wijk[code[r["wijkcode"]]][k][jaren.index(int(r["jaar"]))] = None if v is None else round(v / 1000, 2)
    groot = defaultdict(list)
    for r in tabel("cbs/verbruiksklassen-bedrijven-gemeenten-2021-2025.csv"):
        groot[GEBIED[r["gemeente"]]].append([round(getal(r["adressen_" + k])) for k in ("middelgroot", "groot", "zeer_groot")])
    groot["drenthe"] = [[sum(g[j][k] for g in list(groot.values())) for k in range(3)] for j in range(5)]
    park = {GEBIED[r["gebied"]]: [getal(r["aansluitingen"]), getal(r["substantieel_tekort"]), getal(r["klein_tekort"])] for r in tabel("cbs/wagenpark-aansluitingen-gemeenten-2022.csv")}
    schrijf("bedrijven.json", {"jaren": jaren, "wijk": wijk, "groot": {"van": 2021, "w": dict(groot)}, "wagenpark": park})


def main():
    bedrijven()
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
    # Aandeel kleine aansluitingen met zonnepanelen: begin en midden 2023 uit oudere bestanden, daarna het nieuwste bestand.
    panelen, nu = defaultdict(list), lees("data/verrijking.json")["g"]
    oud = tabel("netbeheer/enexis-zonnepanelen-gemeenten-2023.csv")
    peilen = sorted({r["peil"] for r in oud})
    for p in peilen:
        d = {r["gemeente"]: (getal(r["met_zonnepanelen"]), getal(r["aansluitingen"])) for r in oud if r["peil"] == p}
        for naam, (a, b) in d.items():
            panelen[GEBIED[naam]].append(round(a / b * 100, 1))
        panelen["drenthe"].append(round(sum(a for a, _ in d.values()) / sum(b for _, b in d.values()) * 100, 1))
    for naam, v in nu.items():
        panelen[GEBIED[naam]].append(round(v["kvpv"] / v["kva"] * 100, 1))
    panelen["drenthe"].append(round(sum(v["kvpv"] for v in nu.values()) / sum(v["kva"] for v in nu.values()) * 100, 1))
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
        "panelen": {"naam": "Kleine aansluitingen met zonnepanelen", "eenheid": "%", "bron": "enexis-assetdata", "peil": [*peilen, "2026-07-01"], "w": dict(panelen)},
        "bevolking": {"van": 2023, "eenheid": "x 1.000", "w": dict(bev)},
        "klimaatmonitor": {"van": 2010, "sectoren": ["Gebouwen en woningen", "Vervoer", "Industrie", "Landbouw"], "tj": sect,
                           "totaal": klimaatmonitor(hv + "(aardgas, elektriciteit, stadswarmte, verkeer en vervoer)", eenheid="TJ")[0],
                           "hernieuwbaar": klimaatmonitor("Percentage bekende hernieuwbare energie t.o.v. totaal bekend energieverbruik", eenheid="%")[0],
                           "co2": klimaatmonitor("Totaal bekende CO₂-uitstoot (aardgas, elektr., stadswarmte, voertuigbrandstoffen)", eenheid="kton")[0]}})


if __name__ == "__main__":
    main()
