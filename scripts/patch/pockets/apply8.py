"""Vervangt de aangeleverde deelnetten (2025/2035/2045) door de pocketindeling van het pMIEK 2.0 per gemeente.
Gebruik: python apply8.py ../../../index.html  (veilig om opnieuw te draaien). Data: scripts/pmiek_pockets.py."""
import re
import sys

p = sys.argv[1]
s = open(p, encoding='utf-8').read()
P = 'Pocket (pMIEK)'
R = [
    ("ebDy='2035'", "ebDy='pmiek'"),
    ("$('eb-dyw').hidden=!(ebBg==='dn'||$('eb-dg').checked);", "$('eb-dyw').hidden=true;"),
    ("const yi={'2025':0,'2035':1,'2045':2}[ebDy];", "const yi=0;"),
    ("Deelnet ${ebDy} (per buurt, op het middelpunt)", "Pocket uit het pMIEK 2.0 (schematisch, per gemeente)"),
    ("Deelnet 2025: <b>${esc(d[0]||'–')}</b> · 2035: <b>${esc(d[1]||'–')}</b> · 2045: <b>${esc(d[2]||'–')}</b>",
     "Pocket (pMIEK 2.0): <b>${esc(d[0]||'–')}</b>"),
    ("Deelnetten 2035: ${esc([...new Set(Object.entries(OP.dnb).filter(([k])=>gs.includes(k.split('|')[0])).map(([,v])=>v[1])",
     "Pocket (pMIEK 2.0): ${esc([...new Set(Object.entries(OP.dnb).filter(([k])=>gs.includes(k.split('|')[0])).map(([,v])=>v[0])"),
    ("Deelnet 2025: <b>${esc(dns[0].join(', ')||'–')}</b>; 2035: <b>${esc(dns[1].join(', ')||'–')}</b>; 2045: <b>${esc(dns[2].join(', ')||'–')}</b>.",
     "Pocket (pMIEK 2.0): <b>${esc(dns[0].join(', ')||'–')}</b>."),
    ("grens deelnet ${ebDy}", "grens pocket (pMIEK 2.0)"),
    ('data-v="dn">Deelnet<', 'data-v="dn">Pocket (pMIEK)<'),
    ('>Deelnetgrenzen<', '>Pocketgrenzen<'),
    ("Voedingsgebieden, deelnetten 2025–2045, wachtrijen", "Voedingsgebieden, TenneT-deelnetten, wachtrijen"),
    ("Alles over elkaar op één kaart: deelnetten 2025–2045, RES-opwek", "Alles over elkaar op één kaart: pMIEK-pockets, RES-opwek"),
    ("'TenneT-pockets, nu en later','site','Deelnetten 2025, 2035 en 2045','energiebeeld'",
     "'TenneT-pockets, nu en later','deels','Pocketindeling per gemeente uit het pMIEK 2.0; de netgrenzen per jaar zijn niet openbaar','energiebeeld'"),
    ("Deelnetten: aangeleverde pocketindeling 2025, 2035 en 2045, bijgeknipt tot Drenthe.",
     "Pockets: schematische indeling per gemeente uit het pMIEK 2.0 (figuur 5), geen netgrens."),
    ("Voedingsgebieden, deelnetten 2025, 2035 en 2045, capaciteitskaart", "Voedingsgebieden, TenneT-deelnetten, pMIEK-pockets, capaciteitskaart"),
    ("De nieuwe stations uit het pMIEK en de deelnetten 2025, 2035 en 2045 staan samen", "De nieuwe stations en de pockets uit het pMIEK staan samen"),
    (", deelnetten (pocketindeling). <a href=\"#energiebeeld\">", ", pockets (pMIEK 2.0). <a href=\"#energiebeeld\">"),
    ("dn:['Deelnetten (pocketindeling) 2025, 2035 en 2045','']", "dn:['Provincie Drenthe, pMIEK 2.0: pocketstructuur per gemeente','https://www.provincie.drenthe.nl/pmiek']"),
]
for a, b in R:
    if b in s and a not in s:
        continue
    assert s.count(a) >= 1, a[:70]
    s = s.replace(a, b)
# rij in Over de data
row = ('<tr><td>Pockets (pMIEK 2.0, provincie Drenthe)</td><td class="l">Indeling van Drenthe in vier pockets (energieclusters A tot en met D) per gemeente</td>'
       '<td class="l">2025</td><td class="l">Gemeente</td><td class="l">Schematisch: de grens volgt de gemeentegrenzen, niet het net. De netgrenzen per jaar zijn niet openbaar en staan daarom niet op deze site.</td></tr>')
s, n = re.subn(r'<tr><td>Deelnetten \(pocketindeling\), aangeleverde shapefiles</td>.*?</tr>', lambda m: row, s, count=1, flags=re.S)
open(p, 'w', encoding='utf-8').write(s)
print('apply8 ok', 'rij vervangen' if n else 'rij al vervangen')
