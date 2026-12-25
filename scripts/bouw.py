"""Bouwt alles wat uit de bestanden in deze repository te maken is, in de goede volgorde (ongeveer 25 seconden).

    pip install -r scripts/requirements.txt
    python scripts/bouw.py              bouwen
    python scripts/bouw.py --controle   bouwen, en een fout geven als daardoor iets verandert

Draai dit na elke wijziging, voordat je vastlegt. Een deel van data/ komt uit bronnen die te groot zijn of niet openbaar
mogen; de scripts daarvoor staan in README.md en draaien apart.
"""
import hashlib
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
STAPPEN = [
    ["site/bouw_kaart.py"],              # vorm van de buurten
    ["site/bouw_lagen.py", "osm"],       # hoogspanningsnet: de projecten hieronder staan bij een station
    ["bouw_energiebeeld.py"],            # projecten, waterstoftracé en mijlpalen
    ["bouw_koppel.py"],                  # koppelkansen en stromen tussen buurten
    ["site/bouw_profielen.py"],          # dagverloop en maanden
    ["site/bouw_trends.py"],             # 2010 tot nu
    ["site/bouw_gebied.py"],             # alle cijfers per gebied
    ["site/bouw_lagen.py"],              # kaartlagen
    ["site/bouw_wind.py"],               # wind op drie dagen, en wat de windmolens leveren
    ["site/bouw_stromen.py"],            # waar zon- en windstroom heen gaat, op een dag met veel van allebei
    ["site/bouw_zonnepark.py"],          # een zomerdag en een winterdag met zonneparken naast een bedrijventerrein
    ["site/bouw_etm.py"],                # nu, 2040 en 2050 volgens het Energietransitiemodel
    ["site/bouw_buren.py"],              # vergelijking met andere provincies, en de controle van de startcijfers
    ["site/bouw_vroeger.py"],            # energiestromen van 1500 tot 2020
    ["site/bouw_sectoren.py"],           # bedrijven en stroomprofiel per sector, per bedrijventerrein en buurt
    ["site/bouw_effecten.py"],           # wat ruimteclaims met het energiebeeld doen, en waar ze elkaar raken
    ["site/bouw_beleid.py"],             # visies en regels, en plekken om een scenario op de kaart te tekenen
    ["bronnenlijst.py"],                 # de bronnentabel in README.md
    ["versie.py"],                       # kenmerken achter de bestandsnamen, altijd als laatste
]
GEBOUWD = ["data", "README.md", "index.html", "verdieping/index.html"]


def stand():
    paden = [p for naam in GEBOUWD for p in ([ROOT / naam] if (ROOT / naam).is_file() else sorted((ROOT / naam).rglob("*"))) if p.is_file()]
    return {p.relative_to(ROOT).as_posix(): hashlib.sha1(p.read_bytes()).hexdigest() for p in paden}


def main():
    voor = stand()
    for stap in STAPPEN:
        begin = time.time()
        r = subprocess.run([sys.executable, ROOT / "scripts" / stap[0], *stap[1:]], cwd=ROOT, capture_output=True, text=True)
        if r.returncode:
            raise SystemExit(f"{' '.join(stap)} mislukt:\n{r.stdout[-2000:]}{r.stderr[-4000:]}")
        print(f"{' '.join(stap):28} {time.time() - begin:5.1f} s")
    na = stand()
    anders = sorted(p for p in voor.keys() | na.keys() if voor.get(p) != na.get(p))
    print("Veranderd: " + (", ".join(anders) or "niets"))
    if anders and "--controle" in sys.argv:
        raise SystemExit("Deze bestanden lopen achter. Draai python scripts/bouw.py en leg het resultaat vast.")


if __name__ == "__main__":
    main()
