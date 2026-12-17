"""Pagina ETM-scenario's (#etm, onder 1 Cijfers). Gebruik: python apply7.py ../../../index.html
Veilig om opnieuw te draaien: bestaande ETM-blokken worden vervangen."""
import os
import re
import sys

p = sys.argv[1]
s = open(p, encoding='utf-8').read()
D = os.path.dirname(os.path.abspath(__file__))
rd = lambda f: open(os.path.join(D, f), encoding='utf-8').read().strip()
css, sec, js = rd('etm.css'), rd('etm.html'), rd('etm.js')


def put(s, start, end, body, anchor):
    """Zet body tussen markeringen; staat het blok er al, dan wordt het vervangen."""
    blk = f'{start}\n{body}\n{end}'
    if start in s:
        return re.sub(re.escape(start) + r'.*?' + re.escape(end), lambda m: blk, s, flags=re.S)
    assert s.count(anchor) >= 1, anchor
    return s.replace(anchor, blk + '\n' + anchor, 1)


s = put(s, '/* ETM-CSS */', '/* /ETM-CSS */', css, '/* /PROCES-CSS */</style>')
s = put(s, '<!-- ETM-SECTIE -->', '<!-- /ETM-SECTIE -->', sec, '<section class="view" id="v-over"')
s = put(s, '/* ETM-JS */', '/* /ETM-JS */', js, 'const SRC={')

# navigatie: ETM-scenario's als laatste pagina onder 1 Cijfers
a = "['vergelijken','Vergelijken']],1]"
if "['etm','ETM-scenario\\'s']" not in s:
    assert a in s
    s = s.replace(a, "['vergelijken','Vergelijken'],['etm','ETM-scenario\\'s']],1]", 1)
# route
a = "if(v==='proces')renderProces();"
if "if(v==='etm')renderETM();" not in s:
    assert a in s
    s = s.replace(a, a + "if(v==='etm')renderETM();", 1)
# bronnen
if "etm:['Energie Transitie Model" not in s:
    a = "const SRC={"
    s = s.replace(a, a + "etm:['Energie Transitie Model (Quintel), via de ETM-API','https://energytransitionmodel.com/'],etsrc:['Quintel, ETSource: definities van de ETM-cijfers (GitHub)','https://github.com/quintel/etsource'],", 1)
if "etm:['etm','etsrc'" not in s:
    a = "const VSRC={"
    s = s.replace(a, a + "etm:['etm','etsrc','egp','hreb'],", 1)

open(p, 'w', encoding='utf-8').write(s)
print('ETM-pagina toegevoegd aan', p)
