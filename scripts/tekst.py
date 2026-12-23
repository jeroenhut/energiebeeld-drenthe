"""Tekst voor de site: Nederlandse getallen en leesbare namen."""
import re

ROMEINS = {"I", "II", "III", "IV", "V"}
VOLUIT = [(r"\bBEDR TERR\b", "BEDRIJVENTERREIN"), (r"\bNAT IND\.TER\b", "NAT INDUSTRIETERREIN"), (r"\bINDUSTRIETERR\.", "INDUSTRIETERREIN"),
          (r"\bUITBR\b", "UITBREIDING"), (r"\bUITBREIDING BT\b", "UITBREIDING BEDRIJVENTERREIN"), (r"\bB\.P\.", "BEDRIJVENPARK"), (r"\bNW-", "NIEUW-")]
KLEIN = {"UITBREIDING", "FASE", "TERREIN", "INDUSTRIETERREIN", "BEDRIJVENTERREIN"}


def getal(v, d=0):
    """Nederlandse notatie: 22319 wordt 22.319 en 106.9 met één decimaal 106,9."""
    return f"{v:,.{d}f}".translate(str.maketrans(",.", ".,"))


def getal1(v):
    """Hoogstens één decimaal: 22.0 wordt 22 en 72.7 wordt 72,7."""
    return getal(v, 0 if abs(v - round(v)) < 0.05 else 1)


def terreinnaam(naam):
    """Naam van een bedrijventerrein uit IBIS, dat veel namen in hoofdletters en afgekort levert."""
    s = str(naam).strip()
    if not re.search(r"[a-z]", s):
        for zoek, door in VOLUIT:
            s = re.sub(zoek, door, s)

        def woord(m):
            w = m.group(0)
            if w in ROMEINS or len(w) <= 1 or re.search(r"\d", w) or w in ("ROC", "VAM", "MERA", "ABC"):
                return w
            return w.lower() if w in KLEIN and m.start() else w.capitalize()

        s = re.sub(r"[^\W_]+", woord, s)
    return re.sub(r"^[Tt] [Kk]leine [Vv]eld", "'t Kleine Veld", s)
