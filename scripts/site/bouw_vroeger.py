"""Bouwt data/vroeger.json: waar de energie in Drenthe vandaan kwam en waar die voor nodig was, in zeven jaren van 1500 tot 2020.

2010 en 2020 zijn gemeten (Klimaatmonitor en CBS). 1990 is teruggerekend uit 2010 met de landelijke ontwikkeling per sector.
1950 en eerder zijn een reconstructie uit aantallen mensen en trekdieren en het landelijke gebruik per inwoner. Elk getal dat
daarvoor nodig is, staat met bron, soort en uitleg in bronnen/eigen/vroeger.csv; de site laat die lijst per jaar zien.

Net als in het Energietransitiemodel telt wat in Drenthe zelf wordt gebruikt. Turf en olie die de provincie uit gingen, staan
er los bij (bodem). Voor paarden en ossen telt het voer, zoals voor een trekker de diesel telt. Het eten van mensen telt niet mee.
"""
import re
from collections import defaultdict

from gemeen import getal, schrijf, tabel

GJ = 1e-6                    # PJ
GAS, KWH = 31.65e-9, 3.6e-9  # PJ per m3 aardgas (onderste verbrandingswaarde) en per kWh
MOLEN = 30_000 * KWH         # wat een korenmolen per jaar levert
VOLLASTUREN = 1_900
WARMTE = {"wonen": .46, "gebouwen": .22, "industrie": .18, "landbouw": .14}       # verdeling van hernieuwbare warmte, zie de lijst

RIJEN = tabel("eigen/vroeger.csv")
P = defaultdict(dict)
for _r in RIJEN:
    P[int(_r["jaar"])][_r["sleutel"]] = getal(_r["waarde"])


class Stromen(dict):
    """{(van, naar): PJ}, waarbij bijdragen aan dezelfde stroom optellen."""

    def bij(self, van, naar, pj):
        if pj > 0:
            self[van, naar] = self.get((van, naar), 0) + pj

    def via_stroom(self, bronnen):
        """Alle stroom die gebruikt wordt komt uit deze bronnen; wat ontbreekt komt van buiten."""
        nodig = sum(v for (van, _), v in self.items() if van == "stroom")
        for bron, pj in bronnen.items():
            self.bij(bron, "stroom", pj)
        self.bij("invoer", "stroom", nodig - sum(bronnen.values()))


def dieren(s, p, aantal):
    voer = aantal * p["voer"] * GJ
    s.bij("dier", "landbouw", voer * (1 - p["weg"] / 100))
    s.bij("dier", "vervoer", voer * p["weg"] / 100)


def haardvuur(p, per_inwoner):
    """1500 en 1800: turf en hout voor het vuur thuis en in werkplaatsen."""
    s, brandstof = Stromen(), p["inwoners"] * per_inwoner * GJ
    for soort, deel in (("turf", p["turf"] / 100), ("hout", 1 - p["turf"] / 100)):
        s.bij(soort, "wonen", brandstof * deel * (1 - p["nijverheid"] / 100))
        s.bij(soort, "industrie", brandstof * deel * p["nijverheid"] / 100)
    s.bij("wind", "industrie", p.get("molens", 0) * MOLEN)
    return s


def in_1500(p):
    s = haardvuur(p, p["brandstof"])
    dieren(s, p, p["dieren"])
    return s


def in_1800(p):
    s = haardvuur(p, p["nl_brandstof"] / GJ / p["nl_inwoners"])
    dieren(s, p, p["nl_paarden"] * p["aandeel_paarden"] / 100)
    return s


def in_1900(p):
    s, mensen = Stromen(), p["inwoners"] * GJ
    huis, olie = mensen * p["woning"], p["nl_olie"] * p["inwoners"] / p["nl_inwoners"]
    s.bij("olie", "wonen", olie)
    s.bij("hout", "wonen", huis * p["hout"] / 100)
    s.bij("kool", "wonen", huis * p["kool"] / 100)
    s.bij("turf", "wonen", huis * (1 - (p["hout"] + p["kool"]) / 100) - olie)
    s.bij("turf", "gebouwen", huis * p["gebouwen"] / 100 * .7)
    s.bij("kool", "gebouwen", huis * p["gebouwen"] / 100 * .3)
    s.bij("kool", "vervoer", mensen * p["spoor"])
    s.bij("kool", "industrie", mensen * p["industrie_kool"])
    s.bij("turf", "industrie", mensen * p["industrie_turf"])
    s.bij("wind", "industrie", p["molens"] * MOLEN)
    dieren(s, p, p["nl_paarden"] * p["aandeel_paarden"] / 100)
    return s


def in_1950(p):
    s, mensen = Stromen(), p["inwoners"] * GJ
    huis, stroom, olie = mensen * p["nl60_woning"] * p["groei"] / 100, mensen * p["woning_stroom"], mensen * p["woning_olie"]
    kachel = huis - stroom - olie
    s.bij("stroom", "wonen", stroom)
    s.bij("olie", "wonen", olie)
    s.bij("turf", "wonen", kachel * p["turf"] / 100)
    s.bij("kool", "wonen", kachel * (1 - p["turf"] / 100))
    for soort, deel in (("kool", .7), ("turf", .15), ("olie", .1), ("stroom", .05)):
        s.bij(soort, "gebouwen", huis * p["gebouwen"] / 100 * deel)
    s.bij("kool", "vervoer", mensen * p["vervoer"] * p["trein"] / 100)
    s.bij("olie", "vervoer", mensen * p["vervoer"] * (1 - p["trein"] / 100))
    for soort, deel in (("kool", .75), ("olie", .1), ("turf", .08), ("stroom", .07)):
        s.bij(soort, "industrie", mensen * p["industrie"] * deel)
    s.bij("olie", "landbouw", p["trekkers"])
    s.bij("stroom", "landbouw", p["landbouw_stroom"])
    dieren(s, p, p["nl_paarden"] * p["aandeel_paarden"] / 100)
    s.via_stroom({})
    return s


KM = {(r["indicator"], r["eenheid"], int(r["jaar"])): getal(r["waarde"]) for r in tabel("klimaatmonitor/drenthe-2010-2024.csv") if r["gebied"] == "Drenthe"}


def km(begin, eenheid, jaar):
    """Eén cijfer uit de Klimaatmonitor, op het begin van de naam."""
    gevonden = {v for (naam, e, j), v in KM.items() if naam.startswith(begin) and e == eenheid and j == jaar and v is not None}
    if len(gevonden) > 1:
        raise ValueError(f"'{begin}' ({eenheid}, {jaar}) is niet eenduidig: {gevonden}")
    return gevonden.pop() if gevonden else 0


def per_tak(jaar, drager, eenheid, maat):
    """{SBI-letter: PJ} voor de levering aan bedrijven."""
    uit = defaultdict(float)
    for (naam, e, j), v in KM.items():
        tak = re.match(drager + r"(?:sverbruik| geleverd aan) .*\(SBI ([A-S])\)$", naam)
        if tak and e == eenheid and j == jaar and v:
            uit[tak[1]] = v * maat
    return uit


def gemeten(jaar, p):
    """2010 en 2020."""
    s, TJ = Stromen(), 1e-3
    gas, stroom = per_tak(jaar, "Aardgas", "m3", GAS), per_tak(jaar, "Elektriciteit", "kWh", KWH)
    diensten_gas, diensten_stroom = km("Aardgasverbruik Diensten", "TJ", jaar) * TJ, km("Elektriciteitsverbruik Diensten", "TJ", jaar) * TJ
    bedrijven = km("Totaal aardgasverbruik bedrijven/instellingen (excl. SBI D)", "miljoen m3", jaar) * 1e6 * GAS
    gas["B"] = bedrijven - diensten_gas - sum(gas[t] for t in "ACEF")             # het CBS houdt de winning in sommige jaren geheim

    huis_stroom = km("Totaal elektriciteitsverbruik woningen incl. zonnestroom", "GWh", jaar) * 1e6 * KWH
    s.bij("gas", "wonen", km("Totaal bekend energieverbruik Gebouwde omgeving", "TJ", jaar) * TJ - km("Energieverbruik Diensten", "TJ", jaar) * TJ - huis_stroom)
    s.bij("stroom", "wonen", huis_stroom)
    s.bij("gas", "gebouwen", diensten_gas)
    s.bij("stroom", "gebouwen", diensten_stroom - stroom["H"])
    s.bij("stroom", "vervoer", stroom["H"] + km("Geladen elektriciteit elektrische auto's", "TJ", jaar) * TJ)
    s.bij("gas", "industrie", sum(gas[t] for t in "BCEF"))
    s.bij("stroom", "industrie", sum(stroom[t] for t in "BCDEF"))
    s.bij("gas", "landbouw", gas["A"])
    s.bij("stroom", "landbouw", stroom["A"])

    # hernieuwbaar: het totaal is bekend, en welk deel stroom en warmte is; de rest zit in de tank
    groen_stroom = km("Percentage bekende hernieuwbare elektriciteit", "%", jaar) / 100 * km("Totaal bekend elektriciteitsverbruik", "TJ", jaar) * TJ
    groen_warmte = km("Percentage bekende hernieuwbare warmte", "%", jaar) / 100 * km("Totaal bekend warmteverbruik", "TJ", jaar) * TJ
    biobrandstof = km("Totaal bekende hernieuwbare energie", "TJ", jaar) * TJ - groen_stroom - groen_warmte
    for sector, deel in WARMTE.items():
        s.bij("bio", sector, groen_warmte * deel)
    s.bij("bio", "vervoer", biobrandstof)
    s.bij("olie", "vervoer", km("Totaal bekend energieverbruik Verkeer en vervoer", "TJ", jaar) * TJ - biobrandstof)

    # gas van energiebedrijven wordt stroom en stoom
    centrale = (km("Totaal aardgasverbruik bedrijven/instellingen (incl. SBI D)", "miljoen m3", jaar) * 1e6 * GAS) - bedrijven
    s.bij("gas", "industrie", centrale * p["wkk_stoom"] / 100)
    s.bij("gas", "verlies", centrale * (1 - (p["wkk_stoom"] + p["wkk_stroom"]) / 100))
    zon = next((getal(r["NietGenormaliseerdeProductie_2"]) for r in tabel("cbs/zon-en-wind-provincies-2018-2025.csv")
                if r["RegioS"].startswith("Drenthe") and r["BronEnTechniek"] == "Zonnestroom, totaal" and r["Perioden"] == str(jaar)), None)
    zon = zon * 1e6 * KWH if zon else km("Zonnestroom: verbruik achter de meter", "TJ", jaar) * TJ
    wind = p["windmolens"] * VOLLASTUREN * 1e3 * KWH
    s.via_stroom({"zon": zon, "wind": wind, "gas": centrale * p["wkk_stroom"] / 100, "bio": groen_stroom - zon - wind})
    return s


def in_1990(p, s10):
    s, deel = Stromen(), p["inwoners"] / p["nl_inwoners"]
    industrie = gemeten_gas_industrie()
    for (van, naar), pj in s10.items():
        maat = {("gas", "wonen"): p["woning_gas"], ("stroom", "wonen"): p["woning_stroom"], ("gas", "gebouwen"): p["gebouwen"], ("stroom", "gebouwen"): p["gebouwen"],
                ("stroom", "vervoer"): p["vervoer"], ("stroom", "industrie"): p["industrie_stroom"], ("stroom", "landbouw"): p["industrie_stroom"],
                ("gas", "landbouw"): p["landbouw"]}.get((van, naar))
        if maat:
            s.bij(van, naar, pj * maat / 100)
    s.bij("gas", "industrie", industrie * p["industrie_gas"] / 100)
    s.bij("olie", "vervoer", (s10["olie", "vervoer"] + s10["bio", "vervoer"]) * p["vervoer"] / 100)
    s.bij("olie", "wonen", p["nl_woning_olie"] * deel)
    s.bij("bio", "wonen", p["nl_woning_hout"] * deel)
    s.via_stroom({})
    return s


def gemeten_gas_industrie():
    """Het gas dat de industrie in 2010 zelf verstookte, dus zonder de stoom van energiebedrijven."""
    return sum(per_tak(2010, "Aardgas", "m3", GAS)[t] for t in "BCEF")


def main():
    s10 = gemeten(2010, P[2010])
    jaren = {1500: in_1500(P[1500]), 1800: in_1800(P[1800]), 1900: in_1900(P[1900]), 1950: in_1950(P[1950]),
             1990: in_1990(P[1990], s10), 2010: s10, 2020: gemeten(2020, P[2020])}
    uit = {}
    for j, s in jaren.items():
        p = P[j]
        uit[j] = {"stromen": [[van, naar, float(f"{v:.4g}")] for (van, naar), v in sorted(s.items())], "inwoners": int(p["inwoners"]), "marge": int(p["marge"]),
                  "bodem": {k[6:]: v for k, v in p.items() if k.startswith("bodem_")},
                  "lijst": [[r["naam"], getal(r["waarde"]), r["eenheid"], r["soort"], r["bron"], r["uitleg"]] for r in RIJEN if int(r["jaar"]) == j]}
        totaal = sum(v for (van, _), v in s.items() if van != "stroom")
        print(f"{j}: {totaal:6.2f} PJ, {totaal / p['inwoners'] / GJ:5.1f} GJ per inwoner")
    schrijf("vroeger.json", uit)


if __name__ == "__main__":
    main()
