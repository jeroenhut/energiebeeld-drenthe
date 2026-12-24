"""Telt open bestanden van netbeheerders over kleine aansluitingen op per Drentse gemeente.

    py scripts/bronnen/netbeheerders.py <map met de bestanden>

In de map worden gezocht:
- NV-RENDO_kleinverbruiksgegevens_01_01_2023.xlsx           -> netbeheer/rendo-gas-gemeenten-2023.csv
- Enexis_decentrale_opwek_kv_zon_pv_<datum>.csv, twee keer  -> netbeheer/enexis-zonnepanelen-gemeenten-2023.csv
RENDO beheert het gasnet in het zuidwesten van Drenthe. Het bestand kent alleen woonplaatsen, geen buurten.
De ruwe bestanden komen niet in de repository: de voorwaarden staan geen link naar de netbeheerder toe.
"""
import csv
import re
import sys
from collections import defaultdict
from pathlib import Path

import openpyxl

UIT = Path(__file__).resolve().parents[2] / "bronnen/netbeheer"
PLAATSEN = {
    "Coevorden": ["COEVORDEN", "DALEN", "DALERPEEL", "DALERVEEN", "GEES", "GEESBRUG", "OOSTERHESSELEN", "STIELTJESKANAAL", "WACHTUM", "ZWINDEREN"],
    "De Wolden": ["ALTEVEER GEM DE WOLDEN", "ANSEN", "DE WIJK", "DROGTEROPSLAGEN", "ECHTEN DR", "KERKENVELD", "KOEKANGE", "LINDE DR", "RUINEN", "RUINERWOLD", "VEENINGEN", "ZUIDWOLDE DR"],
    "Hoogeveen": ["ELIM", "FLUITENBERG", "HOLLANDSCHEVELD", "HOOGEVEEN", "NIEUWEROORD", "NIEUWLANDE", "NOORDSCHESCHUT", "PESSE", "STUIFZAND", "TIENDEVEEN"],
    "Meppel": ["BROEKHUIZEN DR", "DE SCHIPHORST", "MEPPEL", "NIJEVEEN", "ROGAT"],
    "Midden-Drenthe": ["STUIFZAND GEM M-DRENTHE"],
    "Westerveld": ["DARP", "DIEVER", "DIEVERBRUG", "DOLDERSUM", "DWINGELOO", "FREDERIKSOORD", "GEEUWENBRUG", "HAVELTE", "HAVELTERBERG", "NIJENSLEEK", "OUDE WILLEM", "UFFELTE",
                   "VLEDDER", "VLEDDERVEEN DR", "WAPSE", "WAPSERVEEN", "WATEREN", "WILHELMINAOORD", "WITTELTE", "ZORGVLIED"],
}


def getal(s, duizendtal=""):
    """Getal uit een bestand met een komma of een punt als decimaalteken; geef het teken voor duizendtallen erbij als dat er is."""
    s = str(s if s is not None else "").strip().replace(duizendtal, "") if duizendtal else str(s if s is not None else "").strip()
    return float(s.replace(",", ".")) if s else 0.0


def schrijf(naam, kop, rijen):
    UIT.mkdir(parents=True, exist_ok=True)
    with open(UIT / naam, "w", encoding="utf-8", newline="") as f:
        w = csv.writer(f)
        w.writerow(kop)
        w.writerows(rijen)
    print(naam, len(rijen), "rijen")


def rendo(pad):
    """Aansluitingen en standaardjaarverbruik; het verbruik in het bestand is het gemiddelde per aansluiting."""
    rijen = openpyxl.load_workbook(pad, read_only=True, data_only=True)["Verbruiksdata"].iter_rows(values_only=True)
    kop, gemeente, som = [str(x).strip() for x in next(rijen)], {p: g for g, l in PLAATSEN.items() for p in l}, defaultdict(lambda: [0, 0.0])
    for r in rijen:
        d = dict(zip(kop, r))
        if d["PRODUCTSOORT"] == "GAS" and d["WOONPLAATS"] in gemeente:
            n, s = getal(d["Aantal Aansluitingen"]), som[gemeente[d["WOONPLAATS"]]]
            s[0] += n
            s[1] += n * getal(d["SJV"])
    schrijf("rendo-gas-gemeenten-2023.csv", ["gemeente", "aansluitingen", "m3"], [[g, round(n), round(m)] for g, (n, m) in sorted(som.items())])


def enexis(paden):
    uit = []
    for pad in paden:
        dag, maand, jaar = re.search(r"(\d\d)(\d\d)(\d{4})", pad.name).groups()
        try:
            tekst = pad.read_text(encoding="utf-8-sig")
        except UnicodeDecodeError:
            tekst = pad.read_text(encoding="cp1252")
        som = defaultdict(lambda: [0, 0, 0.0])
        for r in csv.DictReader(tekst.splitlines(), delimiter=";"):
            r = {k.strip(): v for k, v in r.items()}
            if r["Provincie"] == "Drenthe" and r["Gemeente"].strip():
                for i, k in enumerate(("Aantal aansluitingen in CBS-buurt", "Aantal aansluitingen met opwekinstallatie", "Opgesteld vermogen")):
                    som[r["Gemeente"]][i] += getal(r[k], ".")
        uit += [[f"{jaar}-{maand}-{dag}", g, *map(round, v)] for g, v in sorted(som.items())]
    schrijf("enexis-zonnepanelen-gemeenten-2023.csv", ["peil", "gemeente", "aansluitingen", "met_zonnepanelen", "kwp"], sorted(uit))


if __name__ == "__main__":
    map_ = Path(sys.argv[1])
    rendo(next(p for p in sorted(map_.iterdir()) if re.search(r"RENDO.*01.01.2023", p.name)))
    enexis([p for p in sorted(map_.iterdir()) if re.search(r"Enexis_decentrale_opwek_kv_zon_pv_\d{8}", p.name)])
