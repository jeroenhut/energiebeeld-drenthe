"""Controleert of de gegevens, de bronnen en de pagina's bij elkaar passen, en of er niets in staat dat niet mag.

    python scripts/controle.py

Draait op GitHub bij elke push. Elke functie hieronder is één controle en geeft de gevonden fouten terug.
"""
import json
import re
import subprocess
from pathlib import Path

import versie

ROOT = Path(__file__).resolve().parents[1]
TEKST = {".html", ".js", ".mjs", ".css", ".py", ".json", ".geojson", ".csv", ".md", ".txt", ".yml"}
CODE = ["index.html", "verdieping/index.html", *sorted(p.relative_to(ROOT).as_posix() for d in ("js", "verdieping/js") for p in (ROOT / d).rglob("*.js"))]


def lees(pad):
    return (ROOT / pad).read_text(encoding="utf-8")


def laad(pad):
    return json.loads(lees(pad))


def in_git():
    """Alle bestanden die in de repository staan of er bij de volgende commit in komen."""
    uit = subprocess.run(["git", "ls-files", "--cached", "--others", "--exclude-standard"], cwd=ROOT, capture_output=True, text=True, check=True)
    return [p for p in uit.stdout.splitlines() if (ROOT / p).is_file()]


BESTANDEN = in_git()
REGISTER = laad("bronnen/register.json")


def json_leesbaar():
    """Elk json-bestand is te lezen."""
    for p in BESTANDEN:
        if p.endswith((".json", ".geojson")):
            try:
                laad(p)
            except ValueError as e:
                yield f"{p}: {e}"


def buurten_gelijk():
    """Alle bestanden gebruiken dezelfde buurten."""
    kaart = set(laad("data/geo.json")["b"])
    met_meting = {k for k in kaart if not k.endswith("|x")}          # vier buurten staan niet in de energieprofielen
    for naam, verwacht, sleutels in [
        ("data/net.json", kaart, set(laad("data/net.json")["b"])),
        ("data/gebied.json", kaart, {g[7] for g in laad("data/gebied.json")["gebieden"] if len(g) > 7 and str(g[7]).count("|") >= 2}),
        ("data/data.json", met_meting, {"|".join(b[:3]) for b in laad("data/data.json")["buurten"]}),
        ("data/opwek.json", met_meting, set(laad("data/opwek.json")["dnb"])),
    ]:
        if sleutels != verwacht:
            yield f"{naam}: {len(sleutels - verwacht)} buurten te veel, {len(verwacht - sleutels)} te weinig"
    vreemd = set(laad("data/koppel.json")["kk"]) - kaart
    if vreemd:
        yield f"data/koppel.json: onbekende buurten, zoals {sorted(vreemd)[:3]}"


def register_compleet():
    """Elk gegevensbestand heeft een bron, en elke verwijzing in het register bestaat."""
    ids = [b["id"] for b in REGISTER["bronnen"]]
    groepen = {g for g, _ in REGISTER["groepen"]}
    for i in {i for i in ids if ids.count(i) > 1}:
        yield f"bron {i} staat er dubbel in"
    genoemd = set()
    for b in REGISTER["bronnen"]:
        if b["groep"] not in groepen:
            yield f"bron {b['id']}: onbekende groep {b['groep']}"
        for veld in ("naam", "houder", "wat", "licentie", "peil"):
            if not b.get(veld):
                yield f"bron {b['id']}: {veld} ontbreekt"
        for p in b["ruw"] + b["data"]:
            genoemd.add(p)
            if not (ROOT / p).exists():
                yield f"bron {b['id']}: {p} bestaat niet"
    for p in BESTANDEN:
        if not p.startswith(("data/", "bronnen/")) or p == "bronnen/register.json":
            continue
        hoort_bij = p.replace("-kolommen.csv", ".csv")               # de uitleg van de kolommen hoort bij de tabel zelf
        if not any(hoort_bij == g or g.endswith("/") and p.startswith(g) for g in genoemd):
            yield f"{p}: geen bron in het register"


def bronnen_bestaan():
    """Elke bron die een pagina of een cijfer noemt, staat in het register."""
    ids = {b["id"] for b in REGISTER["bronnen"]}
    knoppen = {k["id"] for k in laad("data/etm/knoppen.json")["knoppen"]}   # keuzes in het scenario, zoals res-daken, zijn geen bron
    voorvoegsels = "|".join(sorted({i.split("-")[0] for i in ids if "-" in i}))
    for p in CODE:
        t = lees(p)
        genoemd = set(re.findall(rf"['\"=]((?:{voorvoegsels})-[a-z0-9-]+)['\"]", t)) | set(re.findall(r"\bbron: '([a-z0-9-]+)'", t))
        for rij in re.findall(r"\bbronnen: \[([^\]]*)\]", t):
            genoemd |= set(re.findall(r"'([a-z0-9-]+)'", rij))
        for i in sorted(genoemd - ids - knoppen):
            yield f"{p}: onbekende bron {i}"
    for naam, k in laad("data/gebied.json")["kolommen"].items():
        for i in {k["bron"], k.get("ook", k["bron"])} - ids:
            yield f"data/gebied.json, kolom {naam}: onbekende bron {i}"


def geen_verboden_links():
    """De gebruiksvoorwaarden van de netbeheerders staan geen links naar hun websites of het dataportaal toe."""
    verboden = re.compile(r"https?://[^\s\"'<>)]*(?:energiedataportaal|netbeheernederland|partnersinenergie|enexis|tennet|liander|alliander|rendo|stedin|coteq|westlandinfra)[^\s\"'<>)]*", re.I)
    for p in BESTANDEN:
        if p.endswith((".html", ".js", ".json", ".md")):
            for link in set(verboden.findall(lees(p))):
                yield f"{p}: link {link} mag niet zonder toestemming"


def geen_persoonsgegevens():
    """Geen mailadressen en geen paden van iemands computer."""
    mail = re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}", re.I)
    pad = re.compile(r"/home/\w+|/Users/\w+|/mnt/\w+|[A-Z]:\\\\?\w+")
    for p in BESTANDEN:
        if Path(p).suffix not in TEKST or p.startswith(("fonts/", "js/vendor/", "data/tijd/")) or p == "scripts/controle.py":
            continue
        t = lees(p)
        for m in set(mail.findall(t)):
            if not m.endswith("users.noreply.github.com"):
                yield f"{p}: mailadres {m}"
        for m in set(pad.findall(t)):
            yield f"{p}: lokaal pad {m}"


def niets_wat_niet_openbaar_is():
    """Netschema, netgrenzen op postcodeniveau en opwekprojecten zonder openbare status blijven buiten de repository."""
    if laad("data/net.json").keys() & {"tk", "s110", "hull"}:
        yield "data/net.json: bevat het netschema"
    opwek = laad("data/opwek.json")
    if set(opwek["dn"]) != {"pmiek"} or {n for v in opwek["dnb"].values() for n in v} - {f"Pocket {c}" for c in "ABCD"}:
        yield "data/opwek.json: bevat andere netgrenzen dan de pockets uit het pMIEK"
    for p in opwek["pj"]:
        if p[2] not in "hblm" and p[0] != "Zonneroute A37":
            yield f"data/opwek.json: {p[0]} staat in een fase die niet openbaar is"


def paginas_gelijk():
    """Wat op beide pagina's hetzelfde moet zijn, is hetzelfde, en oude links komen goed uit."""
    hoofd, diep = lees("index.html"), lees("verdieping/index.html")
    proef = re.compile(r'<details class="proef".*?</details>', re.S)
    if proef.search(hoofd)[0] != proef.search(diep)[0]:
        yield "de tekst over de proef verschilt tussen index.html en verdieping/index.html"
    oud = set(re.search(r"const oud = '([^']+)'", hoofd)[1].split())
    paginas = set(re.findall(r"\{ id: '(\w+)'", lees("js/inhoud/verdieping.js")))
    if oud | {"gebied"} != paginas:                                  # #gebied hoort bij de hoofdsite
        yield f"oude links in index.html en pagina's in verdieping.js verschillen: {sorted((oud | {'gebied'}) ^ paginas)}"
    for i in paginas - set(re.findall(r'id="v-(\w+)"', diep)):
        yield f"verdieping/index.html mist de pagina {i}"


def kenmerken_kloppen():
    """Achter elk bestand staat het kenmerk van de huidige inhoud."""
    for naam, hoofdmap in versie.PAGINAS.items():
        if versie.bijgewerkt(naam, hoofdmap) != lees(naam):
            yield f"{naam}: de kenmerken lopen achter, draai python scripts/versie.py"


CONTROLES = [json_leesbaar, buurten_gelijk, register_compleet, bronnen_bestaan, geen_verboden_links, geen_persoonsgegevens,
             niets_wat_niet_openbaar_is, paginas_gelijk, kenmerken_kloppen]


def main():
    totaal = 0
    for controle in CONTROLES:
        fouten = list(controle())
        totaal += len(fouten)
        print(f"{'FOUT' if fouten else 'goed'}  {controle.__doc__}")
        for f in fouten:
            print(f"      - {f}")
    if totaal:
        raise SystemExit(f"{totaal} fouten")


if __name__ == "__main__":
    main()
