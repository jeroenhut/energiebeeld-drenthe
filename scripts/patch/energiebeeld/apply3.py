import os
import sys,re
p=sys.argv[1];s=open(p,encoding='utf-8').read()
sec=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'section.html'),encoding='utf-8').read();js=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'eb.js'),encoding='utf-8').read()
a=s.index('<!-- ENERGIEBEELD -->');b=s.index('<!-- OVER -->');s=s[:a]+sec+s[b:]
a=s.index('/* ---------- energiebeeld en gebiedsuitwerking ---------- */');b=s.index('const SRC={');s=s[:a]+js+s[b:]
old="$('mvar').innerHTML=Object.entries(V).map(([k,v])=>`<option value=\"${k}\">${esc(v[0])}</option>`).join('');"
if old in s: s=s.replace(old,"$('mvar').innerHTML=mvarHTML(V);")
assert "mvarHTML(V);" in s
s=re.sub(r"const VER='[^']+';","const VER='"+sys.argv[2]+"';",s)
open(p,'w',encoding='utf-8').write(s);print('ok')
