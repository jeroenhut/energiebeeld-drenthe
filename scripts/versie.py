"""Zet achter elk bestand dat de site laadt een kenmerk van de inhoud (?v=…).

Browsers bewaren bestanden. Verandert een bestand, dan verandert zijn kenmerk, en haalt de browser alleen dat
bestand opnieuw op. Draai dit na elke wijziging in css/, js/, verdieping/ of data/:

    python scripts/versie.py              bijwerken
    python scripts/versie.py --controle   alleen kijken of alles klopt (geeft een fout als het niet zo is)
"""
import hashlib
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PAGINAS = {"index.html": "", "verdieping/index.html": "../"}         # html-bestand: pad naar de hoofdmap


def kenmerk(pad):
    return hashlib.sha1(pad.read_bytes()).hexdigest()[:8]


def bestanden(map_, *soorten):
    return sorted(p.relative_to(ROOT).as_posix() for p in (ROOT / map_).rglob("*") if p.suffix in soorten)


def importmap(naar_hoofdmap):
    """Modules halen elkaar op met een vast pad; de import map zet dat pad om naar het pad met kenmerk."""
    return {"imports": {f"./{naar_hoofdmap}{p}": f"./{naar_hoofdmap}{p}?v={kenmerk(ROOT / p)}" for p in bestanden("js", ".js")}}


def blok(html, begin, eind, inhoud):
    nieuw, n = re.subn(re.escape(begin) + r".*?" + re.escape(eind), lambda _: begin + inhoud + eind, html, count=1, flags=re.S)
    if n != 1:
        raise SystemExit(f"niet gevonden in de pagina: {begin}")
    return nieuw


def bijgewerkt(naam, naar_hoofdmap):
    pagina = ROOT / naam
    html = pagina.read_text(encoding="utf-8")

    def met_kenmerk(m):
        doel = (pagina.parent / m["pad"]).resolve()
        return f'{m["voor"]}{m["pad"]}?v={kenmerk(doel)}"'
    html = re.sub(r'(?P<voor><(?:link rel="stylesheet" href|script (?:type="module" |defer )src)=")(?P<pad>[^"?]+)(?:\?v=\w+)?"', met_kenmerk, html)
    compact = {"ensure_ascii": False, "separators": (",", ":")}
    html = blok(html, '<script type="importmap">', "</script>", json.dumps(importmap(naar_hoofdmap), **compact))
    versies = {p: kenmerk(ROOT / p) for p in [*bestanden("data", ".json", ".gz", ".txt"), "bronnen/register.json"]}
    return blok(html, '<script type="application/json" id="versies">', "</script>", json.dumps(versies, **compact))


def main():
    controle, fout = "--controle" in sys.argv, []
    for naam, naar_hoofdmap in PAGINAS.items():
        pagina = ROOT / naam
        nieuw = bijgewerkt(naam, naar_hoofdmap)
        if nieuw == pagina.read_text(encoding="utf-8"):
            continue
        fout.append(naam)
        if not controle:
            pagina.write_text(nieuw, encoding="utf-8")
            print(f"{naam}: kenmerken bijgewerkt")
    if controle and fout:
        raise SystemExit(f"Kenmerken kloppen niet meer in {', '.join(fout)}. Draai: python scripts/versie.py")


if __name__ == "__main__":
    main()
