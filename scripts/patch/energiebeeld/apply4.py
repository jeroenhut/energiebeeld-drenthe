"""Eenmalige aanpassingen buiten het energiebeeld-blok: kaart-zoomhaak, inhoudsopgave, overzicht rond het energiebeeld.
Gebruik: py apply4.py index.html   (veilig om opnieuw te draaien: slaat over wat er al in staat)"""
import sys
p=sys.argv[1];s=open(p,encoding='utf-8').read()
def rep(a,b):
    global s
    if b in s: return
    assert s.count(a)==1,(a[:90],s.count(a)); s=s.replace(a,b)
rep("$$('.gl',svg).forEach(t=>t.style.display=zoomed&&o.lvl()!=='gemeente'?'none':'')}","$$('.gl',svg).forEach(t=>t.style.display=zoomed&&o.lvl()!=='gemeente'?'none':'');o.onzoom?.(vb,k,svg)}")
rep("  setNav(v);","  setNav(v);tocBuild(v);tocWatch(v);")
rep("  M1.render()}\n\nconst BK=","  M1.render();ovEB()}\n\nconst BK=")
L=s.split('\n')
L=[l for l in L if not (l.startswith("  $('o-title').textContent=`In") or l.startswith("  $('o-lead').textContent=`In") or (l.startswith("  $('o-stats').innerHTML=[[nf(af/1e6,2)")))]
s='\n'.join(L)
rep('<div class="eyebrow">Elektriciteit in de 12 Drentse gemeenten · 1 oktober 2025 t/m 30 september 2026</div>','<div class="eyebrow">Bouwstenen voor het Energiebeeld Drenthe 2027 · elektriciteit per kwartier, 1 oktober 2025 t/m 30 september 2026</div>')
a=s.find('    <div class="use" aria-label="Waarvoor deze site bedoeld is">');b=s.index('    </div>\n',a)+11 if a>=0 else 0
use='''    <div class="use" aria-label="De vijf bouwstenen van het energiebeeld">
      <div><b><a href="#kaart" style="color:#fff">1. Cijfers</a></b><span>Afname, teruglevering en pieken per buurt, opwek RES, gas, biogas en warmte.</span></div>
      <div><b><a href="#energiebeeld" style="color:#fff">2. Ruimte</a></b><span>Alles over elkaar op één kaart: opwek, woningbouw, bedrijven, logistiek en projecten.</span></div>
      <div><b><a href="#net" style="color:#fff">3. Infrastructuur</a></b><span>Voedingsgebieden, deelnetten 2025–2045, wachtrijen, netverzwaringen en het waterstofnet.</span></div>
      <div><b><a href="#energiebeeld" style="color:#fff">4. Opgaven en kansen</a></b><span>Waar vraag en aanbod te koppelen zijn, per buurt en bedrijventerrein, en de meerjarenplanning.</span></div>
      <div><b><a href="#over" style="color:#fff">5. Onderbouwing</a></b><span>Bronnen, peildata, rekenregels en wat er nog ontbreekt.</span></div>
    </div>
'''
if a>=0 and 'De vijf bouwstenen van het energiebeeld' not in s: s=s[:a]+use+s[b:]
band='''  <div class="band"><div class="wrap">
    <div class="sec-h"><div><h2>Wat ontbreekt nog voor het energiebeeld?</h2><p class="lead">De belangrijkste data die nog niet op deze site staat, met de stand van zaken.</p></div><a class="sm" href="#energiebeeld">Naar Energiebeeld →</a></div>
    <div id="o-miss"></div>
  </div></div>
'''
if 'id="o-miss"' not in s:
    i=s.index('<section class="view" id="v-overzicht"');j=s.index('  <div class="band"><div class="wrap grid2">',i);s=s[:j]+band+s[j:]
rep('<div class="sec-h"><h2>Welke piek is maatgevend, per wijk</h2></div>','<div class="sec-h"><h2>Welke piek is maatgevend, per wijk</h2></div><p class="sm mute" style="margin:-8px 0 10px">Teruglevering of afname: dat bepaalt welke oplossing het meeste oplevert.</p>')
toc='''<nav id="toc" aria-label="Op deze pagina"><b class="sm">Op deze pagina</b><ol id="toc-ol"></ol></nav><button id="tocb" type="button" aria-label="Inhoud van deze pagina">☰ Op deze pagina</button>
<style>#toc{position:fixed;right:16px;top:112px;width:214px;max-height:calc(100vh - 140px);overflow:auto;background:var(--card);border:1px solid var(--rule);border-radius:14px;padding:12px 10px;z-index:60;display:none;box-shadow:0 2px 10px rgba(0,0,0,.08)}
#toc>b{display:block;padding:0 8px;color:var(--ink)}#toc ol{list-style:none;margin:6px 0 0;padding:0}#toc a{display:block;padding:5px 8px;border-left:3px solid transparent;color:var(--mute);text-decoration:none;font-size:13px;line-height:1.3;white-space:normal;overflow-wrap:anywhere}
#toc a.t1{font-weight:600;color:var(--ink)}#toc a.on{color:var(--ink);border-left-color:var(--brand,#5f3dc4);font-weight:600;background:var(--panel)}#toc a:hover{color:var(--ink)}
#tocb{position:fixed;right:16px;bottom:16px;z-index:61;border-radius:999px;box-shadow:0 2px 10px rgba(0,0,0,.15);display:none;font-size:14px}
body.has-toc #tocb{display:block}#toc.open{display:block;top:auto;bottom:72px}
@media (min-width:1730px){body.has-toc #toc{display:block}body.has-toc #tocb{display:none}#toc.open{top:112px;bottom:auto}}
.view h1,.view h2,.view h3{scroll-margin-top:96px}.stat small{display:block;font-size:12px;color:#d9c9e0;margin-top:4px}a.stat:hover{border-color:#ffffff55}
.use{grid-template-columns:repeat(auto-fit,minmax(min(100%,200px),1fr))!important}</style>
'''
if 'id="toc"' not in s:
    i=s.index('<!-- ENERGIEBEELD -->');s=s[:i]+toc+s[i:]
open(p,'w',encoding='utf-8').write(s);print('apply4 ok')
