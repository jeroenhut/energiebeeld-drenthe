"""Bouwt data/wind.json: de gemeten wind op vier dagen, en hoeveel stroom elk soort windmolen levert bij elke windsnelheid.

De levering is een berekening, geen meting. Per molen:
  1. de gemeten wind op 10 meter (gemiddelde van Eelde en Hoogeveen) omrekenen naar de ashoogte, met het logaritmisch windprofiel;
  2. het vermogen uit het rotoroppervlak en de derde macht van de windsnelheid, tot het maximum van de molen;
  3. onder 3 en boven 25 meter per seconde staat de molen stil.
De ruwheid van het landschap in stap 1 is zo gekozen dat het hele jaar uitkomt op de windstroom die het CBS voor Drenthe meldt.
"""
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

import numpy as np

from gemeen import getal, lees, schrijf, tabel

HIER = ZoneInfo("Europe/Amsterdam")
# De drie gemeten dagen uit bouw_profielen.py, en een dag waarop de wind aantrekt en van zuidoost naar west draait.
DAGEN = {"winter": "2026-02-03", "lente": "2026-04-21", "zonwind": "2026-04-28", "draai": "2026-06-12"}
MAANDEN = [f"2025-{m}" for m in (10, 11, 12)] + [f"2026-{m:02d}" for m in range(1, 10)]
LUCHT, RENDEMENT, BESCHIKBAAR = 1.225, .42, .95       # kg/m³; deel van de wind dat stroom wordt; deel van de tijd in bedrijf
STAP, HOOGSTE = .5, 14                                # windsnelheden in de tabel: 0, 0,5, 1 ... 14 m/s op 10 meter
SPREIDING = [(-1.2, .25), (0, .5), (1.2, .25)]        # binnen een uur en tussen de parken waait het niet overal even hard


def weer():
    """Per uur in Nederlandse tijd: windsnelheid (m/s), windrichting (graden, waar de wind vandaan komt) en zon (kWh/m²)."""
    uit = {}
    for r in tabel("knmi/uurgegevens-hoogeveen-eelde-okt2025-sep2026.csv"):
        t = datetime.strptime(r["datum"], "%Y-%m-%d").replace(tzinfo=timezone.utc) + timedelta(hours=int(r["uur_utc"]) - 1)
        uit.setdefault(t.astimezone(HIER).strftime("%Y-%m-%d %H"), []).append(
            (getal(r["windsnelheid_m_s"]), getal(r["windrichting_graden"]), (getal(r["globale_straling_J_cm2"]) or 0) / 360))
    return {k: (np.mean([x[0] for x in v if x[0] is not None]), richting([x[1] for x in v]), np.mean([x[2] for x in v])) for k, v in uit.items()}


def richting(graden):
    """Gemiddelde richting. Het KNMI geeft 0 bij windstil en 990 bij veranderlijke wind: die tellen niet mee."""
    a = np.radians([g for g in graden if g and g <= 360])
    return round(float(np.degrees(np.arctan2(np.sin(a).mean(), np.cos(a).mean()))) % 360) if len(a) else None


def vermogen(v10, molens, ruwheid):
    """kW per molen en per uur."""
    kw, as_, rotor = (np.array([m[i] for m in molens], float)[:, None] for i in (2, 3, 4))
    v = np.asarray(v10)[None, :] * np.log(as_ / ruwheid) / np.log(10 / ruwheid)
    uit = np.zeros_like(v)
    for d, gewicht in SPREIDING:
        w = np.maximum(v + d, 0)
        p = .5 * LUCHT * RENDEMENT * np.pi * (rotor / 2) ** 2 * w ** 3 / 1000
        uit += gewicht * np.where((w >= 3) & (w < 25), np.minimum(p, kw), 0)
    return uit * BESCHIKBAAR


def main():
    uren, molens = weer(), lees("data/lagen/opwek.json")["molens"]
    per_jaar = lees("data/trends.json")["wind"]
    doel, jaar = per_jaar["gwh"][-1], per_jaar["van"] + len(per_jaar["gwh"]) - 1
    k = [u for u in sorted(uren) if u[:7] in MAANDEN]
    v10 = np.array([uren[u][0] for u in k])
    laag, hoog = .01, 1.
    for _ in range(40):                                # hoe ruwer het landschap, hoe harder het op hoogte waait
        z = (laag + hoog) / 2
        laag, hoog = (z, hoog) if vermogen(v10, molens, z).sum() / 1e6 < doel else (laag, z)
    mw = vermogen(v10, molens, z).sum(axis=0) / 1000
    maand = [[round(float(mw[[u[:7] == m for u in k]].sum()) / 1000, 1), round(float(sum(uren[u][2] for u in k if u[:7] == m)), 1)] for m in MAANDEN]

    dagen = {}
    for naam, dag in DAGEN.items():
        rij, ri = [uren[f"{dag} {u:02d}"] for u in range(24)], []
        for _, r, _ in rij:                            # bij windstil of veranderlijke wind blijft de laatste richting staan
            ri.append(r if r is not None else ri[-1] if ri else 270)
        dagen[naam] = {"datum": dag, "ms": [round(float(x[0]), 2) for x in rij], "ri": ri}
    soorten = sorted({tuple(m[2:]) for m in molens})
    tabel_kw = vermogen(np.arange(0, HOOGSTE + STAP, STAP), [(0, 0, *s) for s in soorten], z)
    schrijf("wind.json", {"dagen": dagen, "maand": maand, "ijk": {"jaar": jaar, "gwh": doel, "ruwheid": round(z, 3)},
                          "stap": STAP, "soorten": [[list(s), [round(float(x), 1) for x in kw]] for s, kw in zip(soorten, tabel_kw)]})


if __name__ == "__main__":
    main()
