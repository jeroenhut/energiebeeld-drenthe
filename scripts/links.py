"""Kijkt of de links naar bronnen en andere websites nog werken. Draait elke maand op GitHub (.github/workflows/links.yml).

    python scripts/links.py

Kapot is: de server zegt dat de pagina er niet is, stuurt door naar de voorpagina, of bestaat niet. Sommige sites laten
geen scripts toe, of hebben een storing. Die staan in de lijst om zelf te bekijken, maar gelden niet als fout.
"""
import json
import re
import socket
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
KOP = {"User-Agent": "Mozilla/5.0 (linkcontrole)", "Accept": "text/html,application/json;q=0.9,*/*;q=0.8", "Accept-Language": "nl,en;q=0.5"}
GEEN_LINK = re.compile(r"^http://(localhost|schemas\.|purl\.org|www\.w3\.org)")     # namen van bestandsformaten, geen pagina's
EIGEN = "https://jeroenhut.github.io/energiebeeld-drenthe/"     # staat pas even na een push online, dus daarvoor geldt wat er in deze map staat
STATLINE = re.compile(r"^https://opendata\.cbs\.nl/statline/#/CBS/nl/dataset/(\w+)")


def links():
    """Elke link met de plekken waar die staat."""
    uit = {}
    for b in json.loads((ROOT / "bronnen/register.json").read_text(encoding="utf-8"))["bronnen"]:
        if b.get("link"):
            uit.setdefault(b["link"], set()).add("bron " + b["id"])
    for o in json.loads((ROOT / "bronnen/eigen/opgaven.json").read_text(encoding="utf-8"))["opgaven"]:
        for _, link in o["bronnen"]:
            uit.setdefault(link, set()).add("opgave " + o["id"])
    visies, regels = (json.loads((ROOT / f"bronnen/eigen/{n}.json").read_text(encoding="utf-8")) for n in ("visies", "regels"))
    for naam, x in [("provincie", visies["provincie"]), *visies["gemeenten"].items()]:
        for stuk in x["stukken"]:
            if stuk.get("link"):
                uit.setdefault(stuk["link"], set()).add("visie " + naam)
    for r in regels["regels"]:
        uit.setdefault(r["link"], set()).add("regel " + r["id"])
    for _, link in regels["stikstof"]["bronnen"]:
        uit.setdefault(link, set()).add("stikstof")
    paginas = [ROOT / "index.html", ROOT / "404.html", ROOT / "verdieping/index.html", ROOT / "README.md", *(ROOT / "js").rglob("*.js"), *(ROOT / "verdieping/js").glob("*.js")]
    for p in paginas:
        for link in re.findall(r"https?://[^\s\"'`<>)\\]+", p.read_text(encoding="utf-8")):
            if "${" not in link and not GEEN_LINK.match(link):
                uit.setdefault(link.rstrip(".,;"), set()).add(p.relative_to(ROOT).as_posix())
    return uit


def adres(link):
    """Een tabel op StatLine geeft altijd dezelfde lege pagina terug; vraag daarom de tabel zelf op."""
    m = STATLINE.match(link)
    return f"https://opendata.cbs.nl/ODataApi/odata/{m[1]}/TableInfos" if m else link.split("#")[0]


def probeer(link):
    """Geeft (soort, uitleg); soort is goed, kapot of onbekend."""
    if link.startswith(EIGEN):
        return ("goed", "") if (ROOT / link.removeprefix(EIGEN).split("#")[0]).exists() else ("kapot", "bestaat niet in deze map")
    uitleg = ""
    for poging in range(2):
        try:
            with urllib.request.urlopen(urllib.request.Request(adres(link), headers=KOP), timeout=25) as antwoord:
                antwoord.read(2000)
                eind = antwoord.geturl()
                naar_voorpagina = adres(link).rstrip("/").count("/") > 2 and eind.split("?")[0].rstrip("/").count("/") == 2
                return ("kapot", f"stuurt door naar de voorpagina {eind}") if naar_voorpagina else ("goed", "")
        except urllib.error.HTTPError as fout:
            uitleg = f"code {fout.code}"
            if fout.code in (404, 410):
                return "kapot", uitleg
        except OSError as fout:                                      # ook een time-out en URLError
            reden = getattr(fout, "reason", fout)
            uitleg = str(reden)[:120]
            if isinstance(reden, socket.gaierror):
                return "kapot", f"onbekende server: {uitleg}"
        if not poging:
            time.sleep(8)
    return "onbekend", uitleg


def main():
    alle = links()
    with ThreadPoolExecutor(8) as ploeg:
        uitkomst = dict(zip(alle, ploeg.map(probeer, alle)))
    for soort, kop in (("kapot", "Kapot"), ("onbekend", "Zelf bekijken: de site laat geen scripts toe of heeft een storing")):
        rijen = [(link, uitleg) for link, (s, uitleg) in uitkomst.items() if s == soort]
        if rijen:
            print(f"{kop}:")
            for link, uitleg in sorted(rijen):
                print(f"  {link}\n    {uitleg}; staat in {', '.join(sorted(alle[link]))}")
    goed = sum(s == "goed" for s, _ in uitkomst.values())
    print(f"{goed} van de {len(alle)} links werken.")
    sys.exit(any(s == "kapot" for s, _ in uitkomst.values()))


if __name__ == "__main__":
    main()
