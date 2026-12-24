"""Bouwt data/zonnepark.json: een zomerdag en een winterdag rond Coevorden, met zonneparken naast een groot bedrijventerrein.

Alle buurten hier krijgen hun stroom via station Coevorden. Per kwartier, met dezelfde regel als in bouw_stromen.py:
  1. een buurt met stroom over levert eerst aan de dichtstbijzijnde buurt die stroom nodig heeft;
  2. wat over is, gaat via het station het hoogspanningsnet op;
  3. wat nog ontbreekt, komt via het station van buiten.
Het is een rekenwijze, geen meting: gemeten is alleen wat elke buurt samen van het net haalt en teruglevert.

De zonneparken leveren terug via de meters in twee buurten. Daar staan ook enkele windmolens; op beide dagen waaide het
weinig, zodat het vrijwel alleen om zon gaat. De omtrek van de parken komt uit OpenStreetMap en staat daarom apart, in data/lagen/osm.json (ODbL).
"""
import math

import numpy as np

import bouw_wind
from bouw_stromen import verdeel
from gemeen import indeling, kwartierdata, lees, schrijf

GEBIED = "CVD"
PARKEN = ["Verspreide huizen Coevorden", "Verspreide huizen Steenwijksmoer"]
TERREIN = "De Heege en De Mars"
DAGEN = {"zomer": "2026-06-23", "winter": "2026-01-26"}
KLEIN = .1                                               # stromen die nooit boven deze MW komen, staan niet in het bestand


def main():
    buurten = [b for b in indeling() if b["soort"] == "buurt"]
    net, kaart = lees("data/net.json")["b"], lees("data/gebied.json")
    plek = [tuple(g[4:6]) for g in kaart["gebieden"][kaart["eerste"]:]]
    leden = [i for i, b in enumerate(buurten) if net[b["sleutel"]]["vg"] == GEBIED]
    nr = {buurten[i]["naam"]: i for i in leden if buurten[i]["sleutel"].startswith("Coevorden|")}
    parken, terrein = [nr[p] for p in PARKEN], nr[TERREIN]
    paren = sorted(((i, j) for i in leden for j in leden if i != j), key=lambda p: math.dist(plek[p[0]], plek[p[1]]))
    kw, tijd = kwartierdata()
    weer = bouw_wind.weer()

    # Het hele jaar: hoeveel van de vraag van het terrein viel samen met stroom die de parken over hadden.
    jaar = np.nan_to_num(kw) / 1000
    jaar = jaar[:, 0] - jaar[:, 1]
    vraag, zon = np.maximum(jaar[terrein], 0), np.maximum(-jaar[parken], 0).sum(axis=0)
    dekking = float(np.minimum(vraag, zon).sum() / vraag.sum())

    dagen = {}
    for dag, datum in DAGEN.items():
        q = [i for i, t in enumerate(tijd) if t.strftime("%Y-%m-%d") == datum]
        mw = np.nan_to_num(kw[:, :, q]) / 1000
        netto = mw[:, 0] - mw[:, 1]                      # + is nodig, - is over
        stromen = {}
        for k in range(len(q)):
            over, nodig = np.maximum(-netto[:, k], 0), np.maximum(netto[:, k], 0)
            los = [(i, j, x) for i, j, x in verdeel(over, nodig, paren)]
            los += [(i, "net", over[i]) for i in leden] + [("net", i, nodig[i]) for i in leden]
            for i, j, x in los:
                stromen.setdefault((i, j), np.zeros(len(q)))[k] += x
        # Wat klein is, telt in het bestand mee als één stroom naar of van het station, zodat de totalen blijven kloppen.
        zien = {s: v for s, v in stromen.items() if v.max() >= KLEIN}
        dagen[dag] = {
            "datum": datum,
            "wind": [weer[f"{datum} {u:02d}"][0] for u in range(24)],
            "netto": {i: [round(float(x), 2) for x in netto[i]] for i in leden},
            "stromen": [[i, j, [round(float(x), 2) for x in v]] for (i, j), v in sorted(zien.items(), key=lambda s: -s[1].max())],
        }
        deel = sum(v.sum() for v in zien.values()) / sum(v.sum() for v in stromen.values())
        print(f"  {dag} {datum}: {len(zien)} stromen, {deel:.1%} van alle stroom; windsnelheid gemiddeld {np.mean(dagen[dag]['wind']):.1f} m/s")
    schrijf("zonnepark.json", {"gebied": GEBIED, "parken": parken, "terrein": terrein, "leden": leden, "dekking": round(dekking, 3), "dagen": dagen})


if __name__ == "__main__":
    main()
