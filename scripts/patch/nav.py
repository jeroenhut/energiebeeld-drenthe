import sys,re
p=sys.argv[1];s=open(p).read()
def rep(a,b,cnt=1):
    global s
    assert s.count(a)==cnt,(a[:80],s.count(a));s=s.replace(a,b)
# ---- 1. netten: schema + kaarten samenvoegen tot één blok per net ----
i=s.index("fig('w-ladder',");j=s.index("s.innerHTML=o});\n",i)+len("s.innerHTML=o});\n");s=s[:i]+s[j:]
rep('    <div class="fig" id="w-ladder" style="min-height:440px;margin-top:16px"></div>\n','')
rep('    <h3 style="margin-top:26px">Wat gebeurt er als een niveau vol zit?</h3>\n    <div class="steps" id="w-steps" style="margin-top:10px"></div>','    <div class="steps" id="w-steps" style="margin-top:18px"></div>')
a=s[s.index("function renderSteps(){"):s.index("\nfunction renderBuren(")]
s=s.replace(a,r"""function renderSteps(){const K=VR?Object.values(VR.g).reduce((a,g)=>{for(const k in g)a[k]=(a[k]||0)+g[k];return a},{}):{};
  const X=['Stations: Meeden, Vierverlaten, Zeyerveen en Zwolle; nieuw: Musselkanaal, Wijster, Veenoord Boerdijk.',`Circa ${N.tk.s110.st.filter(s=>s.t==='o').length} onderstations in en rond Drenthe.`,VR?`${nf(K.zb)} MW zon en ${nf(K.wb)} MW wind op grootverbruik (Enexis), ${nf(K.za)} MW zon in aanleg.`:'',VR?`${nf(K.en)} aansluitingen, ${nf(K.kvpv)} met zonnepanelen (${nf(K.kwp/1000)} MWp) (Enexis).`:''];
  const T=[['koppelstation','380/220 → 110 kV'],['onderstation','110 → 10/20 kV, voedt een voedingsgebied'],['wijkstation','10 → 0,4 kV']];
  $('w-steps').innerHTML=STEPS.map((s,i)=>`<div class="step"><div class="stepv"><b>${s[0]}</b><span>${s[1]}</span><span class="stepo">Beheer: ${s[2]}</span></div><div class="stepb"><p>${s[3]}</p>${X[i]?`<p class="sm mute" style="margin-top:4px">${X[i]}</p>`:''}<p style="margin-top:8px"><b>Als het hier vol zit:</b> ${s[4]}</p><p class="sm" style="margin-top:6px">Op deze site: ${s[5]}</p></div></div>`+(i<3?`<div class="stepc"><span class="stepi" aria-hidden="true"></span><b>${T[i][0]}</b> <span class="mute">${T[i][1]}</span></div>`:'')).join('')}""")
rep(".stepv b{font:700 20px/1.1 \"Inter Tight\",sans-serif}",".stepo{font-size:12px;opacity:.75;margin-top:6px}.steps{display:grid;gap:0}.stepc{display:flex;align-items:center;gap:8px;font-size:13px;padding:6px 0 6px 18px;border-left:2px solid var(--ink);margin-left:60px}.stepi{width:24px;height:14px;background:radial-gradient(circle at 7px 7px,transparent 5px,var(--ink) 5px 7px,transparent 7px),radial-gradient(circle at 17px 7px,transparent 5px,var(--ink) 5px 7px,transparent 7px)}\n.stepv b{font:700 20px/1.1 \"Inter Tight\",sans-serif}")
rep("<h2>Vier netten, elk met een eigen taak</h2>","<h2>Vier netten, elk met een eigen taak</h2>")
rep("Op elk niveau sluiten andere gebruikers aan, en elk niveau kan apart vol raken.","Op elk niveau sluiten andere gebruikers aan, en elk niveau kan apart vol raken. Per net: wat het doet, en wat er gebeurt als het vol zit.")
# step nth-child kleuren: nu zitten er verbinders tussen; kleuren per index via class
rep(".step:nth-child(2) .stepv{background:#6e4a8c}.step:nth-child(3) .stepv{background:#2a7f62}.step:nth-child(4) .stepv{background:#5fa88c}",".step:nth-child(3) .stepv{background:#6e4a8c}.step:nth-child(5) .stepv{background:#2a7f62}.step:nth-child(7) .stepv{background:#5fa88c}")
# ---- 2. navigatie in thema's met submenu ----
nav0=s[s.index('  <nav aria-label="Hoofdmenu">'):s.index('</div></header>')]
s=s.replace(nav0,'  <nav aria-label="Hoofdmenu" id="nav-main"></nav>\n')
rep('</div></header>','</div><div class="subnav" id="nav-sub-wrap" hidden><div class="wrap"><nav aria-label="Submenu" id="nav-sub"></nav></div></div></header>')
rep("nav a:hover{background:#f3eefb}nav a[aria-current=page]{background:#ece5fd;color:#3b1f9a}","nav a:hover{background:#f3eefb}nav a[aria-current=page]{background:#ece5fd;color:#3b1f9a}\n.subnav{border-top:1px solid #ece6f0;background:#faf8fc}.subnav .wrap{min-height:0}.subnav nav{margin-left:0}.subnav nav a{font-size:14px;font-weight:500;min-height:40px;color:#5a4566}.subnav nav a[aria-current=page]{background:transparent;color:#3b1f9a;box-shadow:inset 0 -3px 0 var(--lilac);border-radius:0;font-weight:600}")
rep("const VIEWS=['overzicht','kaart','net','netwerk','oplossingen','bedrijven','woningbouw','kansen','tijdlijn','gebied','pieken','vergelijken','over'];",
"""const THEMES=[['Overzicht',[['overzicht','Overzicht']]],['Energieprofielen',[['kaart','Kaart'],['tijdlijn','Tijdlijn'],['gebied','Gebiedsprofiel'],['pieken','Pieken'],['vergelijken','Vergelijken']]],
  ['Het net',[['netwerk','Opbouw van het net'],['net','Netcapaciteit']]],['Oplossingen',[['oplossingen','Oplossingen per gebied'],['kansen','Rekenhulp']]],
  ['Ruimtelijke ontwikkeling',[['woningbouw','Woningbouw'],['bedrijven','Bedrijventerreinen']]],['Over de data',[['over','Over de data']]]];
const VIEWS=THEMES.flatMap(t=>t[1].map(p=>p[0]));
$('nav-main').innerHTML=THEMES.map(([n,ps])=>`<a href="#${ps[0][0]}" data-t="${esc(n)}">${esc(n)}</a>`).join('');
function setNav(v){const th=THEMES.find(t=>t[1].some(p=>p[0]===v))||THEMES[0];
  $$('#nav-main a').forEach(a=>{if(a.dataset.t===th[0])a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
  $('nav-sub-wrap').hidden=th[1].length<2;$('nav-sub').innerHTML=th[1].length<2?'':th[1].map(([k,l])=>`<a href="#${k}"${k===v?' aria-current="page"':''}>${esc(l)}</a>`).join('')}""")
rep("  $$('nav a').forEach(a=>a.toggleAttribute('aria-current',a.getAttribute('href')==='#'+v)&&a.setAttribute('aria-current','page'));","  setNav(v);")
open(p,'w').write(s)
