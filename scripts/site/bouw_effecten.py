"""Bouwt data/effecten.json: wat de ruimteclaims met het energiebeeld doen, en waar ze elkaar raken.

  wonen    per woningbouwplan met een bekende plek: aantal, planning, buurten, en wat er op of bij die plek speelt
  werken   per bedrijventerrein met uitgeefbare grond: hetzelfde, met stroom die in de buurt over is
  zon      bestaande zonneparken, met het waardevolle landschap waar ze in liggen
  net      nieuwe en grotere stations die in of vlak bij beschermde natuur, een beekdal of beschermd grondwater liggen
  vorm     hoe de vraag van woningen en bedrijventerreinen over een koude werkdag loopt, met de piek op 1
  ken      kentallen waarmee de site aantallen omrekent naar vermogen; herkomst in bronnen/register.json

Afstanden gaan van rand tot rand. Een plan zonder grens telt alleen mee voor wat in zijn hele buurt geldt.
"""
import re
from datetime import date

import numpy as np
import shapely

from bouw_lagen import feats, op_kaart, pad_naar_ringen, veengrond, waardevol, zuiveringen
from gemeen import METER, indeling, kwartierdata, lees, schrijf

LIJST = indeling()
EERSTE = next(i for i, x in enumerate(LIJST) if x["soort"] == "buurt")
NR = {x["sleutel"]: i - EERSTE for i, x in enumerate(LIJST) if i >= EERSTE}
GEBIED = lees("data/gebied.json")["w"]
KOUD = date(2026, 2, 3)                        # de werkdag met de hoogste vraag van het meetjaar
KEN = {
    "woning": 1.8,                             # kW per woning met een warmtepomp, alles meegeteld, op het drukste kwartier (gemeten)
    "bodem": 0.4, "lucht": 0.7,                # kW per nieuwbouwwoning voor alleen de warmtepomp (berekend)
    "ha": 30, "ha_van": 20, "ha_tot": 45,      # kW per hectare bedrijventerrein op de piek (eigen schatting, 65 Drentse terreinen)
    "mwh": 140, "mwh_van": 90, "mwh_tot": 225,  # MWh per hectare per jaar, idem
}


def km(a, b):
    return round(a.distance(b) * METER / 1000, 1)


def ringvlak(ringen):
    """Vlak uit losse ringen; een ring in een andere ring is een gat (even-odd)."""
    uit = shapely.Polygon()
    for r in ringen:
        if len(r) >= 8:
            uit = uit.symmetric_difference(shapely.make_valid(shapely.Polygon(list(zip(r[::2], r[1::2])))))
    return uit


def bronkaart():
    natuur = [(p["naam"], op_kaart(g)) for p, g in feats("rvo/natura2000.geojson")]
    gevoelig = shapely.union_all([g for n, g in natuur if not n.startswith(("Leekstermeer", "Zuidlaardermeer"))])
    return {
        "zone": gevoelig.buffer(500 / METER), "n2k": natuur, "erf": waardevol(), "veen": veengrond(),
        "nnn": shapely.union_all([op_kaart(g) for _, g in feats("provincies/natuurnetwerk.geojson")]),
        "gwb": shapely.union_all([op_kaart(g) for _, g in feats("provincies/grondwaterbescherming.geojson")]),
        "warmte": [("zuivering", n[2], shapely.Point(n[0], n[1])) for n in zuiveringen() if n[5] >= 10_000]
        + [("net", f"{p['BU_NAAM']} in {p['GM_NAAM']}", op_kaart(g)) for p, g in feats("rvo/warmtenetten.geojson")]
        + [("plan", p["wijkdorp"], op_kaart(g)) for p, g in feats("rvo/warmtenetten-in-ontwikkeling.geojson")],
        "h2": shapely.MultiLineString([list(zip(r[::2], r[1::2])) for _, d in lees("data/energiebeeld.json")["lijn"] for r in pad_naar_ringen(d)]),
    }


def deel(vlak, ander):
    return vlak.intersection(ander).area / vlak.area if vlak.area else 0


def bodem_en_landschap(v, kaart):
    """Of een vlak voor een flink deel op veen ligt, en in welk waardevol landschap of erfgoed."""
    d = {}
    if deel(v, kaart["veen"]) > .3:
        d["veen"] = 1
    raak = sorted(((deel(v, g), n or s, s) for n, s, g in kaart["erf"] if g.intersects(v)), reverse=True)
    if raak and raak[0][0] > .2:
        d["erf"] = [raak[0][1], raak[0][2]]
    return d


def wonen(kaart, terreinen):
    buurten = [op_kaart(x["vorm"]) for x in LIJST[EERSTE:]]
    uit = []
    for p in lees("data/woningbouw.json")["t"]:
        if p["netto"] <= 0 or p["lv"] == "gemeente":
            continue
        in_wijk = [b for k, b in NR.items() if k.startswith(p["wk"] + "|")] if p["lv"] == "wijk" else []
        nrs = [[b, round(1 / len(in_wijk), 3)] for b in in_wijk] or [[NR[k], f] for k, f, *_ in p["b"]]
        d = {"n": p["n"], "a": p["netto"], "h": int(p["hz"] == "Hard"), "f": p["f"], "lv": p["lv"], "b": nrs, "c": p["c"]}
        if p["lv"] == "plan":
            v = ringvlak(pad_uit(p["p"]))
            if deel(v, kaart["gwb"]) > .5:
                d["gwb"] = 1
            if v.intersects(kaart["zone"]):
                d["zone"] = 1
            if deel(v, kaart["nnn"]) > .1:
                d["nnn"] = 1
            d |= bodem_en_landschap(v, kaart)
            bij = sorted((km(v, g), soort, naam) for soort, naam, g in kaart["warmte"])
            bij = [x for x in bij if x[0] <= (1 if x[1] != "zuivering" else 2)]
            if bij:
                d["warmte"] = [bij[0][1], bij[0][2], bij[0][0]]
            t = sorted((km(v, g), naam) for naam, g in terreinen)
            if t[0][0] <= .5:
                d["ter"] = [t[0][1], t[0][0]]
        elif all(deel(buurten[b], kaart["gwb"]) > .9 for b, _ in nrs):
            d["gwb"] = 1
        uit.append(d)
    return uit


def pad_uit(d):
    """SVG-pad met relatieve stappen ('M6952 4910l-2 -8 …z') naar ringen."""
    ringen = []
    for stuk in filter(None, d.split("M")):
        g = [float(v) for v in re.findall(r"-?\d+(?:\.\d+)?", stuk)]
        x, y = g[0], g[1]
        r = [x, y]
        for i in range(2, len(g) - 1, 2):
            x, y = x + g[i], y + g[i + 1]
            r += [x, y]
        ringen.append(r)
    return ringen


def werken(kaart, plannen):
    koppel, uit = {t["id"]: t for t in lees("data/koppel.json")["bt"]}, []
    routes = [(o["id"], shapely.MultiLineString([list(zip(r[::2], r[1::2])) for r in o["lijn"]])) for o in lees("data/lagen/opgaven.json")["lijst"] if o["id"] == "a37"]
    punten = [(p, shapely.Point(p["c"])) for p in plannen]
    for t in lees("data/ibis.json")["t"]:
        if not t["uit"]:
            continue
        v, k = ringvlak(pad_naar_ringen(t["p"])), koppel[t["id"]]
        d = {"id": t["id"], "n": t["n"], "uit": round(t["uit"], 1), "b": [[NR[s], f] for s, f, *_ in t["b"]], "c": t["c"], "over": round(k["sn"] or 0)}
        if deel(v, kaart["gwb"]) > .5:
            d["gwb"] = 1
        if v.intersects(kaart["zone"]):
            d["zone"] = 1
        d |= bodem_en_landschap(v, kaart)
        if km(v, kaart["h2"]) <= 5:
            d["h2"] = km(v, kaart["h2"])
        for naam, r in routes:
            if km(v, r) <= 1.5:
                d[naam] = km(v, r)
        bij = sum(p["a"] for p, c in punten if km(v, c) <= 1)
        if bij:
            d["won"] = bij
        uit.append(d)
    return uit


def net(kaart):
    uit = []
    for p in lees("data/lagen/ruimte.json")["projecten"]:
        if "station" not in p[0].lower() and not p[0].startswith("Nieuwbouw"):
            continue
        c, d = shapely.Point(p[3], p[4]), {}
        if km(c, kaart["zone"]) <= .3:
            d["zone"] = 1
        if km(c, kaart["nnn"]) <= .3:
            d["nnn"] = km(c, kaart["nnn"])
        if c.within(kaart["gwb"]):
            d["gwb"] = 1
        erf = next((n or s for n, s, g in reversed(kaart["erf"]) if g.contains(c)), None)
        if erf:
            d["erf"] = erf
        uit.append({"n": p[0], "g": p[2], "c": [p[3], p[4]], **d})
    return uit


def zon(kaart):
    uit = []
    for nr, (naam, ha, ringen, *_) in enumerate(lees("data/lagen/osm.json")["zonneparken"]):
        v = ringvlak(ringen)
        uit.append({"nr": nr, "n": naam, "ha": ha, "c": [round(x) for x in v.representative_point().coords[0]], **bodem_en_landschap(v, kaart)})
    return uit


def vormen():
    """Verloop per uur over een koude werkdag, met de hoogste waarde op 1: woonbuurten gemeten, bedrijventerreinen uit de sectorprofielen."""
    kw, tijd = kwartierdata()
    dag = [i for i, t in enumerate(tijd) if t.date() == KOUD]
    w = {k: GEBIED[k][EERSTE:] for k in ("won", "bedr", "paf")}
    woon = [b for b in range(len(w["won"])) if (w["won"][b] or 0) >= 200 and (w["bedr"][b] or 0) < .15 * w["won"][b] and not np.isnan(kw[b, 0, dag]).any()]
    som = kw[woon, 0][:, dag].sum(axis=0)
    per_huis = som.max() / sum(w["won"][b] for b in woon)
    uur_w = som.reshape(24, 4).mean(axis=1)
    t, p = lees("data/sectoren/terreinen.json")["t"], lees("data/sectoren/profielen.json")["p"]
    uur_t = np.zeros(24)
    for x in t.values():
        if x.get("gwh") and not x["een"]:
            for s, (_, aandeel, _) in x["sectoren"].items():
                if s in p and aandeel:
                    uur_t += x["gwh"] * aandeel / 100 * np.array(p[s][:24])
    return {"wonen": [round(float(v), 3) for v in uur_w / uur_w.max()], "werken": [round(float(v), 3) for v in uur_t / uur_t.max()]}, round(float(per_huis), 2), len(woon)


def main():
    kaart = bronkaart()
    terreinen = [(t["n"], ringvlak(pad_naar_ringen(t["p"]))) for t in lees("data/ibis.json")["t"]]
    plannen = wonen(kaart, terreinen)
    if [x[0] for x in lees("data/lagen/ruimte.json")["woningbouw"]] != [x["n"] for x in plannen]:
        raise SystemExit("De woningbouwplannen staan in effecten.json in een andere volgorde dan op de kaart (lagen/ruimte.json)")
    vorm, huis, buurten = vormen()
    schrijf("effecten.json", {"ken": KEN | {"huis": huis, "buurten": buurten}, "vorm": vorm, "wonen": plannen, "werken": werken(kaart, plannen), "net": net(kaart), "zon": zon(kaart),
                             "los": {g: o["woningen"] for o in lees("bronnen/eigen/opgaven.json")["opgaven"] if "woningen" in o for g in o["gemeenten"]}})


if __name__ == "__main__":
    main()
