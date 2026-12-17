"""Proces en planning + indeling naar de vijf elementen van het energiebeeld (dec 2026).
Gebruik: py apply6.py index.html  (na apply2..apply5; veilig om opnieuw te draaien).
Bestanden naast dit script: proces.html, proces.js, proces.css."""
import sys,os,re
p=sys.argv[1];s=open(p,encoding='utf-8').read();D=os.path.dirname(os.path.abspath(__file__))
rd=lambda f:open(os.path.join(D,f),encoding='utf-8').read()
def put(s,a,b,new,anchor_before):
    if a in s:
        i=s.index(a);j=s.index(b,i)+len(b);return s[:i]+new+s[j:]
    k=s.index(anchor_before);return s[:k]+new+s[k:]
def rep(s,a,b,n=1):
    if a not in s:
        if b in s:return s
        raise SystemExit('niet gevonden: '+a[:80])
    return s.replace(a,b,n)
# 1 css, 2 sectie, 3 js
s=put(s,'/* PROCES-CSS */','/* /PROCES-CSS */',rd('proces.css').strip(),'</style>')
sec=rd('proces.html').strip()+'\n'
if '<!-- PROCES -->' in s:
    i=s.index('<!-- PROCES -->');j=s.index('<!-- /PROCES -->')+len('<!-- /PROCES -->\n');s=s[:i]+sec+s[j:]
else:
    i=s.index('<section class="view" id="v-overzicht"');j=s.index('</section>',i)+len('</section>\n');s=s[:j]+sec+s[j:]
s=put(s,'/* PROCES: proces en planning','/* /PROCES */',rd('proces.js').strip(),'const SRC={')
# 4 energiebeeld-pagina: nieuwe intro, banden klaar/ontbreekt verhuisd naar proces
a=s.index('<section class="view" id="v-energiebeeld"');b0=s.index('<div class="band">',a);b1=s.index('<div class="band" style="background:var(--panel)">',b0)
intro='''<div class="band"><div class="wrap">
    <div class="eyebrow" style="color:var(--mute)">Bouwstenen voor het Energiebeeld Drenthe</div>
    <h1 style="font-size:clamp(26px,3.2vw,40px)">Energiebeeld-kaart en energie-opgaven</h1>
    <p class="lead">Het energiebeeld agendeert de energie-opgaven: de grote verschilmakers en de vele kleine die samen veel uitmaken. Deze pagina legt cijfers, ruimte en net over elkaar om ze te vinden: koppelkansen per buurt en bedrijventerrein, de meerjarenplanning, opwek en de opgaven per energiecluster. Hoe het proces loopt en welke data nog ontbreekt, staat op <a href="#proces">Proces en planning</a>.</p>
    <p class="note">Het energiebeeld zelf wordt gezamenlijk opgesteld door provincie, gemeenten en netbeheerders. Deze site is daar een bron voor, geen vervanging. Getallen zijn feitelijk; er worden geen keuzes of prioriteiten in gemaakt.</p>
  </div></div>
  '''
s=s[:b0]+intro+s[b1:]
a=s.index('<section class="view" id="v-energiebeeld"');e=s.index('</section>',a)
if 'Wat staat er klaar voor het energiebeeld' in s[a:e]:
    i=s.index('Wat staat er klaar voor het energiebeeld',a);j=s.rfind('<div class="band',a,i);k=s.index('pMIEK 3.0: wat kan',i);k=s.rfind('<div class="band',a,k);s=s[:j]+s[k:]
# 5 navigatie naar de vijf elementen
t0=s.index('const THEMES=[');t1=s.index('];',t0)+2
s=s[:t0]+"""const THEMES=[['Overzicht',[['overzicht','Overzicht']]],['Proces',[['proces','Proces en planning']]],
  ['Cijfers',[['kaart','Kaart'],['tijdlijn','Tijdlijn'],['gebied','Gebiedsprofiel'],['pieken','Pieken'],['vergelijken','Vergelijken']],1],
  ['Ruimte',[['woningbouw','Woningbouw'],['bedrijven','Bedrijventerreinen'],['laden','Laden logistiek'],['warmte','Warmtebronnen']],2],
  ['Energie-infra',[['netwerk','Opbouw van het net'],['net','Netcapaciteit']],3],
  ['Energie-opgaven',[['energiebeeld','Energiebeeld-kaart'],['oplossingen','Oplossingen per gebied'],['kansen','Rekenhulp']],4],
  ['Onderbouwing',[['over','Over de data'],['wijzigingen','Wijzigingen']],5]];"""+s[t1:]
s=rep(s,"""$('nav-main').innerHTML=THEMES.map(([n,ps])=>`<a href="#${ps[0][0]}" data-t="${esc(n)}">${esc(n)}</a>`).join('');""",
 """$('nav-main').innerHTML=THEMES.map(([n,ps,k])=>`<a href="#${ps[0][0]}" data-t="${esc(n)}"${k?` title="Element ${k} van het energiebeeld"`:''}>${k?`<span class="eln">${k}</span>`:''}${esc(n)}</a>`).join('');elTags();ovProc();""")
s=rep(s,"$('nav-sub-lab').textContent=th[0]+':';","$('nav-sub-lab').textContent=(th[2]?th[2]+' ':'')+th[0]+':';")
if "if(v==='proces')renderProces();" not in s:s=rep(s,"  if(!D)return;if(v==='overzicht')renderOverzicht();","  if(v==='proces')renderProces();\n  if(!D)return;if(v==='overzicht')renderOverzicht();")
# 6 overzicht: elementen, procesband, ontbreekt-link
u0=s.index('<div class="use" aria-label="De vijf ');u1=s.index('</div>\n    <p class="notfor">',u0)
U=[('kaart',1,'Cijfers','Afname, teruglevering en pieken per buurt, opwek RES, gas en biogas.'),('woningbouw',2,'Ruimte','Woningbouw, bedrijventerreinen, laden logistiek en warmtebronnen.'),('netwerk',3,'Energie-infra','Voedingsgebieden, deelnetten 2025–2045, wachtrijen en netverzwaringen.'),('energiebeeld',4,'Energie-opgaven','Alles over elkaar op één kaart: koppelkansen per buurt en bedrijventerrein, opgaven per energiecluster.'),('over',5,'Onderbouwing','Bronnen, peildata en rekenregels.')]
s=s[:u0]+'<div class="use" aria-label="De vijf elementen van het energiebeeld">\n'+''.join(f'      <div><b><a href="#{h}" style="color:#fff"><span class="eln">{k}</span>{t}</a></b><span>{d}</span></div>\n' for h,k,t,d in U)+'    '+s[u1:]
if 'id="o-proc"' not in s:
    m=s.index('<h2>Wat ontbreekt nog voor het energiebeeld?</h2>');m=s.rfind('<div class="band">',0,m)
    s=s[:m]+'''<div class="band"><div class="wrap">
    <div class="sec-h"><div><h2>Waar staat het Energiebeeld Drenthe?</h2><p class="lead">Stap 1 van 5: organiseren en plannen. Stand 15 december 2026, volgens het concept-plan van aanpak.</p></div><a class="sm" href="#proces">Proces en planning →</a></div>
    <div id="o-proc"></div>
  </div></div>
  '''+s[m:]
s=rep(s,'<a class="sm" href="#energiebeeld">Naar Energiebeeld →</a></div>\n    <div id="o-miss">','<a class="sm" href="#proces">Alle datagaten →</a></div>\n    <div id="o-miss">')
s=rep(s,"staat op <a href=\"#energiebeeld\">Energiebeeld</a>.</p>'","staat op <a href=\"#proces\">Proces en planning</a>.</p>'")
s=rep(s,' <span class="chip k-terug" style="vertical-align:middle">nieuw</span>','')
s=rep(s,'<h3>Energiebeeld en gebiedsuitwerking</h3>','<h3>Energiebeeld-kaart en energie-opgaven</h3>')
# 7 statuslabels leesbaar (tint met donkere tekst)
i=s.index('function ebBS(){');j=s.index('\nfunction ebTL',i)
s=s[:i]+"""function ebBS(){const ch={ja:['beschikbaar','st-ok'],deels:['deels','st-deels'],nee:['ontbreekt','st-open']};
  $('eb-bs').innerHTML='<thead><tr><th class="l">Element</th><th class="l">Wat de handreiking vraagt</th><th class="l">Op deze site</th><th class="l">Nog niet beschikbaar</th></tr></thead><tbody>'+EBBS.map(([e,v,[[s,t,...ls]],m],i)=>`<tr><td class="l" style="min-width:190px"><b><span class="eln">${i+1}</span>${esc(e.replace(/^\\d\\.\\s*/,''))}</b></td><td class="l sm">${esc(v)}</td><td class="l sm"><span class="st ${ch[s][1]}">${ch[s][0]}</span> ${esc(t)}. ${ls.map(([h,l])=>`<a href="#${h}">${esc(l)}</a>`).join(' · ')}</td><td class="l sm">${esc(m)}</td></tr>`).join('')+'</tbody>'}"""+s[j:]
s=rep(s,"['oplossingen','Oplossingen per gebied'],['energiebeeld','deze pagina']","['oplossingen','Oplossingen per gebied'],['energiebeeld','Energiebeeld-kaart']")
s=rep(s,"const MISSC={'opgevraagd':'#1c7ed6','aan te vragen':'#c08a00','op te vragen':'#c08a00','bestand nodig':'#c2433f','script klaar, lokaal draaien':'#2a7f62','via pMIEK 3.0':'#7048e8','komt met het energiebeeld':'#495057','nog te verkennen':'#868e96','lokaal ophalen':'#2a7f62'};",
 "const MISSC={'opgevraagd':'st-info','aan te vragen':'st-deels','op te vragen':'st-deels','bestand nodig':'st-open','script klaar, lokaal draaien':'st-ok','via pMIEK 3.0':'st-bezig','komt met het energiebeeld':'st-plan','nog te verkennen':'st-plan','lokaal ophalen':'st-ok'};")
s=rep(s,'<td class="l"><span class="chip" style="background:${MISSC[c]||\'#868e96\'};color:#fff">${esc(c)}</span></td>','<td class="l"><span class="st ${MISSC[c]||\'st-plan\'}">${esc(c)}</span></td>')
s=rep(s,"'komt met het energiebeeld','Provincie, Quintel']","'komt met het energiebeeld','Provincie, extern modelbureau']")
# 8 bronnen
s=rep(s,"hreb:['Handreiking Energiebeelden (concept, november 2026)','']","hreb:['LOE i.o., Handreiking energiebeelden (december 2026)',''],pva:['Plan van aanpak Energiebeeld Drenthe (concept, oktober 2026, niet vastgesteld)',''],pk:['Concept-programmakader Drentse Energieaanpak 2027–2030','']")
s=rep(s,"const VSRC={overzicht:['egp','cbs'],","const VSRC={proces:['hreb','pva','pk'],overzicht:['egp','cbs','hreb','pva'],")
s=re.sub(r"const VER='[^']*'","const VER='20261215a'",s)
open(p,'w',encoding='utf-8').write(s);print('apply6 ok')
