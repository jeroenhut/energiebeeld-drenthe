"""Bouwt data/stromen.json: waar de zon- en windstroom van één dag heen gaat, per uur verdeeld van dichtbij naar ver.

Het is een rekenwijze, geen meting: op het net mengt alle stroom. Per uur van de dag 'zonwind' (zie bouw_profielen.py) levert een
buurt met stroom over eerst aan buurten in hetzelfde voedingsgebied. Daarna volgen de twee grote windparken, aan de dichtstbijzijnde
buurten die nog iets nodig hebben. Hoe de stroom op de voorpagina over de hoogspanningslijnen loopt, rekent js/kaart/netstroom.js uit.
De windmolens bij Coevorden leveren via een meter die in de buurtcijfers zit. De twee grote parken doen dat niet en zijn berekend
zoals in bouw_wind.py, voor alle drie de gemeten dagen: de voorpagina laat ze over het hoogspanningsnet lopen.

Voor windpark De Drentse Monden en Oostermoer volgt de site ook de weg over het net, van station Gasselte naar de gebieden die
op dat uur stroom nodig hebben (js/kaart/windweg.js). Daarvoor staat hier per voedingsgebied wat het na zijn eigen zon en na
windpark Pottendijk nog nodig heeft. De lijnen zelf staan apart in data/lagen/osm-wegen.json, omdat daar de ODbL op zit.
"""
import math
from collections import defaultdict

import numpy as np

import bouw_profielen
import bouw_wind
from gemeen import METER, indeling, kwartierdata, lees, schrijf

DAG = "zonwind"
# Naam, en de molens die erbij horen: vermogen (kW), ashoogte en rotor.
PARKEN = {"De Drentse Monden en Oostermoer": (3900, 145, 131), "Pottendijk": (3600, 84, 131)}
KM = METER / 1000
KLEIN = .15                                              # stromen die nooit boven deze MW komen, staan niet op de kaart
MEESTE = 110                                            # zoveel stromen per uur zijn te zien


def verdeel(over, nodig, paren):
    """Van dichtbij naar ver: elk paar (i, j) krijgt wat i nog over heeft en j nog nodig heeft. Verandert over en nodig."""
    uit = []
    for i, j in paren:
        mw = min(over[i], nodig[j])
        if mw > 1e-6:
            over[i] -= mw
            nodig[j] -= mw
            uit.append((i, j, mw))
    return uit


def windparken(datum):
    """Per groot windpark: het midden op de kaart, de nummers van de molens en het berekende vermogen per uur."""
    molens, weer, ruwheid = lees("data/lagen/opwek.json")["molens"], bouw_wind.weer(), lees("data/wind.json")["ijk"]["ruwheid"]
    mw = bouw_wind.vermogen([weer[f"{datum} {u:02d}"][0] for u in range(24)], molens, ruwheid) / 1000
    for naam, soort in PARKEN.items():
        nrs = [i for i, m in enumerate(molens) if tuple(m[2:]) == soort]
        yield naam, tuple(np.mean([molens[i][:2] for i in nrs], axis=0)), nrs, mw[nrs].sum(axis=0)


def zichtbaar(bogen):
    """De stromen die in minstens één uur bij de grootste horen."""
    houd, kan = set(), [k for k in bogen if bogen[k].max() >= KLEIN]
    for u in range(24):
        houd.update(sorted((k for k in kan if bogen[k][u] >= KLEIN), key=lambda k: -bogen[k][u])[:MEESTE])
    return sorted(houd, key=lambda k: (-bogen[k].max(), *map(str, k)))      # met de namen erbij ligt de volgorde vast


def kort(reeks):
    """Een reeks per uur zonder de nullen vooraan en achteraan: [eerste uur, [MW, …]]."""
    r = [round(float(v), 1) for v in reeks]
    wel = [u for u, v in enumerate(r) if v]
    return [wel[0], r[wel[0]:wel[-1] + 1]] if wel else [0, []]


def main():
    datum = bouw_profielen.DAGEN[DAG]
    buurten = [b for b in indeling() if b["soort"] == "buurt"]
    n, net = len(buurten), lees("data/net.json")["b"]
    vg = [net[b["sleutel"]]["vg"] for b in buurten]
    kaart, wegen = lees("data/gebied.json"), lees("data/lagen/osm-wegen.json")
    plek = [tuple(g[4:6]) for g in kaart["gebieden"][kaart["eerste"]:]]
    kw, tijd = kwartierdata()
    q = [i for i, t in enumerate(tijd) if t.strftime("%Y-%m-%d") == datum]
    netto = np.nan_to_num(kw[:, :, q]).reshape(n, 2, 24, 4).mean(axis=3) / 1000
    netto = netto[:, 0] - netto[:, 1]                    # MW per buurt en per uur: + is nodig, - is over
    parken = list(windparken(datum))

    alles = plek + [p[1] for p in parken]
    dichtbij = lambda paren: sorted(paren, key=lambda p: math.dist(alles[p[0]], alles[p[1]]))
    binnen = dichtbij([(i, j) for i in range(n) for j in range(n) if i != j and vg[i] == vg[j]])
    van_wind = [dichtbij([(n + p, j) for j in range(n)]) for p in range(len(parken))]

    bogen, nodig_vg = defaultdict(lambda: np.zeros(24)), {v: np.zeros(24) for v in sorted(set(vg))}
    for u in range(24):
        over, nodig = [*np.maximum(-netto[:, u], 0), *(p[3][u] for p in parken)], list(np.maximum(netto[:, u], 0))
        verdeel(over, nodig, binnen)
        for p, paren in enumerate(van_wind):
            for _, j, mw in verdeel(over, nodig, paren):
                bogen["wind", p, j][u] += mw
        rest = {v: max(0, sum(netto[i, u] for i in range(n) if vg[i] == v)) for v in nodig_vg}
        ander = parken[1][3][u]                          # Pottendijk staat dichter bij Emmen en gaat daar voor
        for v in sorted(rest, key=lambda v: math.dist(wegen["stations"][v][:2], parken[1][1])):
            mw = min(rest[v], ander)
            ander -= mw
            nodig_vg[v][u] = rest[v] - mw
    schrijf("stromen.json", {
        "dag": DAG, "datum": datum,
        "parken": [[naam, *map(round, midden), nrs, [round(float(x), 1) for x in mw]] for naam, midden, nrs, mw in parken],
        "bogen": [[*k, *kort(bogen[k])] for k in zichtbaar(bogen)],
        "nodig": {v: kort(r) for v, r in nodig_vg.items() if r.max() >= .05},
        "wind": {d: [[round(float(x), 1) for x in p[3]] for p in windparken(d)] for d in bouw_profielen.DAGEN.values()},
    })
    zien = zichtbaar(bogen)
    print("  stromen te zien per uur:", [sum(1 for k in zien if bogen[k][u] >= KLEIN) for u in range(24)])


if __name__ == "__main__":
    main()
