"""Zet maatwerktabellen van het CBS om naar kleine csv-bestanden met alleen Drenthe.

    py scripts/bronnen/cbs_maatwerk.py <map met de bestanden van het CBS>

De bestanden staan op cbs.nl; de adressen staan in bronnen/register.json. In de map worden gezocht:
- energieleveringen*wijken*2017.csv tot en met 2025.csv     -> cbs/levering-bedrijven-wijken-2017-2025.csv
- *verbruiksklasse_<jaar>.xlsx, 2021 tot en met 2025        -> cbs/verbruiksklassen-bedrijven-gemeenten-2021-2025.csv
- *Hoofdverwarmingsinstallaties_woningen_2025.xlsx          -> cbs/hoofdverwarming-buurten-2025.csv
- *aansluitingenvervolg_deel1*.xlsx en *vervolg_deel2.xlsx  -> cbs/wagenpark-aansluitingen-gemeenten-2022.csv
Wat het CBS geheimhoudt of niet zeker genoeg vindt, blijft leeg.
"""
import csv
import re
import sys
from pathlib import Path

import openpyxl

UIT = Path(__file__).resolve().parents[2] / "bronnen/cbs"
GEMEENTEN = {"1680": "Aa en Hunze", "0106": "Assen", "1681": "Borger-Odoorn", "0109": "Coevorden", "1690": "De Wolden", "0114": "Emmen", "0118": "Hoogeveen",
             "0119": "Meppel", "1731": "Midden-Drenthe", "1699": "Noordenveld", "1730": "Tynaarlo", "1701": "Westerveld"}
NAMEN = set(GEMEENTEN.values())


def vind(map_, patroon):
    """Het ene bestand waarvan de naam bij het patroon past, met een streepje of spatie gelijk aan een liggend streepje."""
    goed = [p for p in sorted(map_.iterdir()) if re.search(patroon, re.sub(r"[ -]", "_", p.name), re.I)]
    if len(goed) != 1:
        raise SystemExit(f"{len(goed)} bestanden gevonden voor {patroon}")
    return goed[0]


def blad(pad, naam):
    return list(openpyxl.load_workbook(pad, read_only=True, data_only=True)[naam].iter_rows(values_only=True))


def cijfer(v):
    """Een getal als tekst, of leeg als het CBS niets of een bandbreedte geeft."""
    s = str(v if v is not None else "").strip().replace(",", ".")
    return s if re.fullmatch(r"-?\d+(\.\d+)?", s) else ""


def bewaar(naam, kop, rijen):
    with open(UIT / naam, "w", encoding="utf-8", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(kop)
        w.writerows(rijen)
    print(naam, len(rijen), "rijen")


def wijken(map_):
    rijen = []
    for jaar in (2017, 2019, 2021, 2023, 2024, 2025):
        with open(vind(map_, rf"energieleveringen_wijken_{jaar}\.csv$"), encoding="utf-8-sig", newline="") as f:
            for r in csv.DictReader(f, delimiter=";"):
                if r["regio_code"][2:6] in GEMEENTEN:
                    rijen.append([jaar, r["regio_code"], r["regio_naam"], cijfer(r["geleverd_elektriciteit"]), cijfer(r["geleverd_aardgas"])])
    bewaar("levering-bedrijven-wijken-2017-2025.csv", ["jaar", "wijkcode", "wijk", "elektriciteit_mwh", "aardgas_1000m3"], sorted(rijen))


def klassen(map_):
    rijen = []
    for jaar in range(2021, 2026):
        for r in blad(vind(map_, rf"verbruiksklasse_{jaar}\.xlsx$"), "Tabel 3"):
            i = next((i for i, v in enumerate(r) if v in NAMEN), None)
            if i is not None:
                rijen.append([jaar, r[i], *map(cijfer, r[i + 1:i + 10])])
    kop = [f"{wat}_{k}" for wat in ("adressen", "aardgas_1000m3", "elektriciteit_mwh") for k in ("middelgroot", "groot", "zeer_groot")]
    bewaar("verbruiksklassen-bedrijven-gemeenten-2021-2025.csv", ["jaar", "gemeente", *kop], sorted(rijen))


def verwarming(map_):
    pad = vind(map_, r"Hoofdverwarmingsinstallaties_woningen_2025\.xlsx$")
    kop = ["cv", "blok", "warmtenet_hoog_gas", "warmtenet_laag_gas", "warmtenet_zonder_gas", "elektrisch_hoog_gas", "elektrisch_laag_gas", "elektrisch_zonder_gas", "zonder_gas", "onbekend"]
    rijen = [[r[0], r[2], *map(cijfer, r[3:13])] for r in blad(pad, "Tabel 1") if r[0] == "PV22"]
    rijen += [[r[0], r[2], *map(cijfer, r[4:14])] for r in blad(pad, "Tabel 2") if r[0] and str(r[0])[2:6] in GEMEENTEN]
    bewaar("hoofdverwarming-buurten-2025.csv", ["code", "naam", *kop], rijen)


def wagenpark(map_):
    een, twee = vind(map_, r"aansluitingenvervolg_deel1.*\.xlsx$"), vind(map_, r"vervolg_deel2\.xlsx$")
    per = lambda pad, t: {r[2]: cijfer(r[3]) for r in blad(pad, t) if r[1] == "Gemeente" and r[2] in NAMEN or r[0] == 1}
    alle, groot, klein = per(twee, "Tabel 1"), per(een, "Tabel 1"), per(een, "Tabel 2")
    bewaar("wagenpark-aansluitingen-gemeenten-2022.csv", ["gebied", "aansluitingen", "substantieel_tekort", "klein_tekort"],
           [["Nederland" if g == "Totaal" else g, alle[g], groot[g], klein[g]] for g in sorted(alle, key=lambda g: (g != "Totaal", g))])


if __name__ == "__main__":
    map_ = Path(sys.argv[1])
    for stap in (wijken, klassen, verwarming, wagenpark):
        stap(map_)
