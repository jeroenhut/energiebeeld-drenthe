"""Gedeeld door de scripts die de data voor de website bouwen: paden, namen en de gebiedsindeling.

De meetdata van de netbeheerders gebruikt namen (gemeente|wijk|buurt), het CBS gebruikt codes.
Dit bestand legt die twee op elkaar en geeft elk gebied een vaste id voor in de link.
"""
import base64
import csv
import gzip
import json
import re
import unicodedata
from collections import defaultdict
from datetime import datetime, timedelta
from functools import lru_cache
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATA, BRON = ROOT / "data", ROOT / "bronnen"

# Kaartcoördinaten van de website: 0..10000 naar het oosten, 0..10083 naar het zuiden.
LON0, LAT0, COSB, SCHAAL = 6.11982, 53.20382, 0.6030964789214034, 17042.608828571065
METER = 111_320 / SCHAAL                       # meter per kaarteenheid (ruim 6,5)

# Energieclusters uit het pMIEK 2.0
POCKETS = {"A": ["Assen", "Midden-Drenthe", "Noordenveld", "Tynaarlo"], "B": ["Aa en Hunze", "Borger-Odoorn"],
           "C": ["Coevorden", "Emmen"], "D": ["De Wolden", "Hoogeveen", "Meppel", "Westerveld"]}


def naar_kaart(lon, lat):
    return (lon - LON0) * COSB * SCHAAL, (LAT0 - lat) * SCHAAL


def lees(pad):
    return json.loads((ROOT / pad).read_text(encoding="utf-8"))


def tabel(pad):
    with open(BRON / pad, encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def getal(x):
    try:
        return float(x)
    except (TypeError, ValueError):
        return None


def schrijf(naam, d):
    p = DATA / naam
    p.write_text(json.dumps(d, ensure_ascii=False, separators=(",", ":"), allow_nan=False), encoding="utf-8")
    print(f"data/{naam}: {p.stat().st_size / 1024:.0f} kB")


def slug(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")


def korte_wijk(naam):
    """'Wijk 03 Klazienaveen' wordt 'Klazienaveen'."""
    return re.sub(r"^Wijk \d+\s+", "", naam)


@lru_cache
def indeling():
    """Alle gebieden, van groot naar klein. Elk gebied is een dict met id, naam, soort, ouder (index), sleutel en code.

    De buurten staan achteraan, in dezelfde volgorde als de ringen in kaart.json.
    """
    feats = json.loads((BRON / "cbs/buurtgrenzen-2025.geojson").read_text(encoding="utf-8"))["features"]
    geo = lees("data/geo.json")
    wijknaam = {r["WijkenEnBuurten"]: r["Naam"] for r in tabel("cbs/kerncijfers-buurten-2025.csv")}
    op_naam = defaultdict(list)
    for k in geo["b"]:
        g, _, b = k.split("|")[:3]             # vier sleutels eindigen op '|x': daar is geen meetdata
        op_naam[g, slug(b)].append(k)

    buurten = []
    for f in feats:
        p = f["properties"]
        kand = op_naam[p["gem"], slug(p["naam"])]
        if len(kand) > 1:                      # zelfde buurtnaam in twee wijken: kijk naar de wijknaam
            kand = [k for k in kand if slug(korte_wijk(k.split("|", 2)[1])) in slug(wijknaam.get(p["wijk"], ""))] or kand
        if len(kand) != 1:
            raise SystemExit(f"buurt {p['code']} {p['naam']} past niet op één naam: {kand}")
        buurten.append((kand[0], p, f["geometry"]))
    if len({b[0] for b in buurten}) != len(geo["b"]):
        raise SystemExit("niet elke buurt uit geo.json heeft een CBS-code")
    buurten.sort(key=lambda b: b[1]["code"])

    lijst = [{"id": "drenthe", "naam": "Drenthe", "soort": "provincie", "ouder": -1, "sleutel": "Drenthe", "code": "PV22"}]
    nr = {}
    for p, gems in POCKETS.items():
        nr["p", p] = len(lijst)
        lijst.append({"id": f"cluster-{p.lower()}", "naam": f"Energiecluster {p}", "soort": "cluster", "ouder": 0,
                      "sleutel": p, "code": None})
    cluster = {g: p for p, gems in POCKETS.items() for g in gems}
    gemcode = {b[1]["gem"]: "GM" + b[1]["code"][2:6] for b in buurten}
    for g in sorted(cluster):
        nr["g", g] = len(lijst)
        lijst.append({"id": slug(g), "naam": g, "soort": "gemeente", "ouder": nr["p", cluster[g]], "sleutel": g, "code": gemcode[g]})
    wijken = {}
    for k, p, _ in buurten:
        wijken.setdefault("|".join(k.split("|", 2)[:2]), p["wijk"])
    gebruikt = set()
    for w in sorted(wijken):
        g, naam = w.split("|", 1)
        i = f"{slug(g)}/{slug(korte_wijk(naam))}"
        i = i if i not in gebruikt else f"{slug(g)}/{slug(naam)}"
        gebruikt.add(i)
        nr["w", w] = len(lijst)
        lijst.append({"id": i, "naam": korte_wijk(naam), "soort": "wijk", "ouder": nr["g", g], "sleutel": w, "code": wijken[w]})
    for k, p, geom in buurten:
        g, w, b = k.split("|")[:3]
        ouder = nr["w", f"{g}|{w}"]
        i = f"{lijst[ouder]['id']}/{slug(b)}"
        lijst.append({"id": i, "naam": b, "soort": "buurt", "ouder": ouder, "sleutel": k, "code": p["code"], "ha": p["ha"], "vorm": geom})
    ids = [x["id"] for x in lijst]
    dubbel = {i for i in ids if ids.count(i) > 1}
    if dubbel:
        raise SystemExit(f"dubbele id's: {dubbel}")
    return lijst


def leden(lijst=None):
    """Per gebied de nummers (0..678) van de buurten die erin liggen."""
    lijst = lijst or indeling()
    eerste = next(i for i, x in enumerate(lijst) if x["soort"] == "buurt")
    uit = [[] for _ in lijst]
    for i in range(eerste, len(lijst)):
        j = i
        while j >= 0:
            uit[j].append(i - eerste)
            j = lijst[j]["ouder"]
    return uit


@lru_cache
def kwartierdata():
    """Meetdata van de netbeheerders in kW: (reeks [679 buurten][afname, teruglevering][35036], tijdstippen).

    Geen meting is NaN. De bestanden in data/tijd bevatten per maand de stappen tussen de kwartieren.
    """
    import numpy as np
    idx = lees("data/tijd/idx.json")
    n = len(idx["buurten"])
    ruw = np.empty((n, 2, idx["total"]), np.uint16)
    tijd, ontbreekt = [], set(idx["missing"])          # het uur dat vervalt bij de zomertijd
    for m in idx["months"]:
        b = gzip.decompress(base64.b64decode((DATA / f"tijd/{m['m']}.txt").read_text()))
        d = np.frombuffer(b, np.uint16).reshape(n, 2, m["n"])
        ruw[:, :, m["start"]:m["start"] + m["n"]] = np.cumsum(d.astype(np.uint32), axis=2).astype(np.uint16)
        t, eind = datetime.strptime(m["t0"], "%Y-%m-%d %H:%M"), len(tijd) + m["n"]
        while len(tijd) < eind:
            if t.strftime("%Y-%m-%d %H:%M") not in ontbreekt:
                tijd.append(t)
            t += timedelta(minutes=15)
    kw = ruw.astype(np.float32)
    kw[ruw == 65535] = np.nan
    nr = {x["sleutel"]: i for i, x in enumerate(x for x in indeling() if x["soort"] == "buurt")}
    uit = np.full((len(nr), 2, idx["total"]), np.nan, np.float32)
    for rij, naam in zip(kw, idx["buurten"]):
        uit[nr["|".join(naam)]] = rij
    return uit, tijd


@lru_cache
def gebiedsreeksen():
    """De kwartierdata opgeteld voor alle 885 gebieden: (kW [885][2][35036], heeft_meting [885][2])."""
    import numpy as np
    kw, _ = kwartierdata()
    lijst = indeling()
    eerste = len(lijst) - len(kw)
    som = np.zeros((len(lijst), *kw.shape[1:]), np.float32)
    heeft = np.zeros((len(lijst), 2), bool)
    som[eerste:], heeft[eerste:] = np.nan_to_num(kw), ~np.isnan(kw).all(axis=2)
    for i in range(len(lijst) - 1, 0, -1):             # van klein naar groot
        o = lijst[i]["ouder"]
        som[o] += som[i]
        heeft[o] |= heeft[i]
    return som, heeft
