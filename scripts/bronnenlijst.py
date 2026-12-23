"""Zet de tabel met bronnen in README.md, uit bronnen/register.json.

    python scripts/bronnenlijst.py

Pas een bron aan in het register, niet in README.md: de bronnenpagina van de site leest hetzelfde bestand.
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
README = ROOT / "README.md"
BEGIN, EIND = "<!-- bronnen: gemaakt door scripts/bronnenlijst.py -->", "<!-- /bronnen -->"


def cel(tekst):
    return tekst.replace("|", "\\|")


def rij(b):
    naam = f"[{cel(b['naam'])}]({b['link']})" if b["link"] else cel(b["naam"])
    bestanden = [f"[`{p}`]({p})" for p in b["ruw"]] + [f"`{p}`" for p in b["data"]]
    let_op = f" {cel(b['letop'])}" if b.get("letop") else ""
    return f"| {naam}, {cel(b['houder'])} | {cel(b['wat'])}.{let_op} | {cel(b['peil'])} | {cel(b['licentie'])} | {'<br>'.join(bestanden) or 'geen'} |"


def tabel(register):
    uit = []
    for groep, naam in register["groepen"]:
        uit += [f"### {naam}", "", "| Bron | Wat | Periode | Voorwaarden | Bestanden |", "|---|---|---|---|---|"]
        uit += [rij(b) for b in register["bronnen"] if b["groep"] == groep] + [""]
    uit += ["### Bekeken, niet gebruikt", ""] + [f"- {naam}: {waarom[0].lower() + waarom[1:]}." for naam, waarom in register["niet"]]
    return "\n".join(uit)


def main():
    register = json.loads((ROOT / "bronnen/register.json").read_text(encoding="utf-8"))
    voor, _, rest = README.read_text(encoding="utf-8").partition(BEGIN)
    _, eind, na = rest.partition(EIND)
    if not eind:
        raise SystemExit("README.md mist de markeringen voor de bronnentabel")
    README.write_text(f"{voor}{BEGIN}\n\n{tabel(register)}\n\n{EIND}{na}", encoding="utf-8")


if __name__ == "__main__":
    main()
