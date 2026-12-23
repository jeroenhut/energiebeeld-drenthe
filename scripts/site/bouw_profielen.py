"""Bouwt het verloop door de dag en het jaar uit de kwartierdata van de netbeheerders.

  data/dagen.json     drie echte dagen (de afnamepiek, de terugleverpiek en een dag met veel zon én wind): totaal per
                      kwartier, temperatuur en zon, en per dag van het jaar de afname, teruglevering en temperatuur
  data/dagen.gz       dezelfde drie dagen per buurt en per half uur, voor het landschap op de startpagina
  data/profielen.gz   per gebied een gemiddelde winter- en zomerdag en het verloop over de maanden

De .gz-bestanden pakt de browser zelf uit. De indeling staat in dagen.json onder 'vorm' en in de functies hieronder.
"""
import gzip
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

import numpy as np

from gemeen import DATA, gebiedsreeksen, getal, kwartierdata, schrijf, tabel

HIER = ZoneInfo("Europe/Amsterdam")
DAGEN = {"winter": "2026-02-03", "lente": "2026-04-21", "zonwind": "2026-04-28"}


def pak_in(naam, *delen):
    inhoud, pad = b"".join(d.astype(d.dtype.newbyteorder("<")).tobytes() for d in delen), DATA / naam
    # Python-versies pakken net iets anders in. Alleen schrijven als de inhoud echt anders is.
    if not (pad.exists() and gzip.decompress(pad.read_bytes()) == inhoud):
        pad.write_bytes(gzip.compress(inhoud, 9, mtime=0))
    print(f"data/{naam}: {pad.stat().st_size / 1024:.0f} kB")


def weer():
    """Uurwaarden van station Eelde in Nederlandse tijd. Het KNMI geeft het uur dat eindigt op uur_utc."""
    uit = {}
    for r in tabel("knmi/uurgegevens-hoogeveen-eelde-okt2025-sep2026.csv"):
        if r["station"] != "280":
            continue
        t = datetime.strptime(r["datum"], "%Y-%m-%d").replace(tzinfo=timezone.utc) + timedelta(hours=int(r["uur_utc"]) - 1)
        uit[t.astimezone(HIER).strftime("%Y-%m-%d %H")] = (getal(r["temperatuur_C"]), getal(r["globale_straling_J_cm2"]))
    return uit


def dagen(kw, tijd, uren):
    datum = np.array([t.strftime("%Y-%m-%d") for t in tijd])
    uit, blok = {}, np.zeros((len(DAGEN), 2, 48, len(kw)), np.uint16)
    for d, (naam, dag) in enumerate(DAGEN.items()):
        q = np.flatnonzero(datum == dag)
        if len(q) != 96:
            raise SystemExit(f"{dag} heeft {len(q)} kwartieren")
        stuk = np.nan_to_num(kw[:, :, q])
        blok[d] = np.moveaxis(stuk[:, :, ::2], 0, 2).round().astype(np.uint16)
        w = [uren[f"{dag} {u:02d}"] for u in range(24)]
        uit[naam] = {"datum": dag, "af": [round(v / 1000, 1) for v in stuk[:, 0].sum(axis=0).tolist()],
                     "tl": [round(v / 1000, 1) for v in stuk[:, 1].sum(axis=0).tolist()],
                     "temp": [a for a, _ in w], "zon": [round(b / .36) for _, b in w]}       # J/cm² per uur naar W/m²
    return uit, blok


def jaar(kw, tijd, uren):
    """Per dag: afname en teruglevering in MWh en de gemiddelde temperatuur."""
    som = np.nan_to_num(kw).sum(axis=0) / 4000
    datum = np.array([t.strftime("%Y-%m-%d") for t in tijd])
    temp = defaultdict(list)
    for k, (t, _) in uren.items():
        temp[k[:10]].append(t)
    lijst = sorted(set(datum))
    return {"van": lijst[0], "af": [round(float(som[0, datum == d].sum())) for d in lijst],
            "tl": [round(float(som[1, datum == d].sum())) for d in lijst],
            "temp": [round(sum(temp[d]) / len(temp[d]), 1) if temp[d] else None for d in lijst]}


def profielen(som, tijd):
    """Gemiddelde dag per uur (winter: dec-feb, zomer: jun-aug) in kW en de maandsom in MWh, voor alle gebieden."""
    maand, uur = np.array([t.month for t in tijd]), np.array([t.hour for t in tijd])
    volgorde = [10, 11, 12, 1, 2, 3, 4, 5, 6, 7, 8, 9]
    dag = np.zeros((len(som), 2, 2, 24), np.float32)
    for s, maanden in enumerate(((12, 1, 2), (6, 7, 8))):
        for u in range(24):
            dag[:, s, :, u] = som[:, :, np.isin(maand, maanden) & (uur == u)].mean(axis=2)
    per_maand = np.stack([som[:, :, maand == m].sum(axis=2) / 4000 for m in volgorde], axis=2)
    top_dag, top_maand = dag.reshape(len(som), -1).max(axis=1), per_maand.reshape(len(som), -1).max(axis=1)
    schaal = np.stack([top_dag, top_maand], axis=1).astype(np.float32)

    def klein(x, top):
        t = np.where(top > 0, top, 1).reshape(-1, *[1] * (x.ndim - 1))
        return (x / t * 65535).round().astype(np.uint16)
    return schaal, klein(dag, top_dag), klein(per_maand, top_maand)


def duur(som):
    """Belastingduurkromme van Drenthe: hoeveel uur per jaar het net minstens zo zwaar belast is."""
    uit = {}
    for i, k in enumerate(("af", "tl")):
        s = np.sort(som[0, i])[::-1] / 1000
        punten = np.unique(np.concatenate([np.arange(0, 400, 20), np.linspace(400, len(s) - 1, 100)]).astype(int))
        uit[k] = [[round(int(p) / 4, 1), round(float(s[p]), 1)] for p in punten]
    return uit


def main():
    kw, tijd = kwartierdata()
    som, _ = gebiedsreeksen()
    uren = weer()
    d, blok = dagen(kw, tijd, uren)
    schaal, dag, maand = profielen(som, tijd)
    schrijf("dagen.json", {"dagen": d, "jaar": jaar(kw, tijd, uren), "duur": duur(som),
                           "vorm": {"dagen.gz": f"uint16 kW [{', '.join(DAGEN)}][afname, teruglevering][48 halve uren][679 buurten]",
                                    "profielen.gz": "float32 [885][hoogste kW, hoogste MWh], uint16 [885][winter, zomer][afname, teruglevering][24 uur], "
                                                    "uint16 [885][afname, teruglevering][okt..sep]; 65535 is de hoogste waarde"}})
    pak_in("dagen.gz", blok)
    pak_in("profielen.gz", schaal, dag, maand)


if __name__ == "__main__":
    main()
