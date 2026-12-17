import os
import sys,re
p=sys.argv[1];s=open(p,encoding='utf-8').read()
sec=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'section.html'),encoding='utf-8').read();js=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'eb.js'),encoding='utf-8').read()
def rep(a,b,n=1):
    global s
    assert s.count(a)==n,(a[:90],s.count(a)); s=s.replace(a,b)
# 1. energiebeeld-sectie en -JS vervangen
a=s.index('<!-- ENERGIEBEELD -->');b=s.index('<!-- OVER -->');s=s[:a]+sec+s[b:]
a=s.index('/* ---------- energiebeeld en gebiedsuitwerking ---------- */');b=s.index('const SRC={');s=s[:a]+js+s[b:]
# 2. beleidskaders op themapagina's
for v in ['net','netwerk','oplossingen','bedrijven','woningbouw','warmte','laden']:
    i=s.index(f'<section class="view" id="v-{v}"');j=s.index('\n  </div></div>',i)
    s=s[:j]+f'\n    <div data-kader="{v}"></div>'+s[j:]
# 3. biogas-band op Warmtebronnen
bio='''  <div class="band" style="background:var(--panel)"><div class="wrap">
    <div class="sec-h"><div><h2>Biogas en groen gas: potentie tegenover het gasverbruik</h2><p class="lead">Hoeveel biogas kan er in theorie per gemeente gemaakt worden uit restafval van akkerbouw, vloeibare mest en GFT, en hoe verhoudt zich dat tot het aardgasverbruik van woningen en kleine bedrijven? Theoretische potentie: wat praktisch en economisch haalbaar is, ligt lager.</p></div><div class="ctl"><button id="cp-bio">Kopieer als CSV</button></div></div>
    <div class="kpis" id="bio-kpi" style="margin-top:12px"></div>
    <div class="scroll" style="margin-top:12px"><table class="stack" id="bio-tab"></table></div>
    <p class="note">Potentie: RVO Potentiekaarten (WarmteAtlas), reststromen per gemeente (2014), in GJ per hectare maal het landoppervlak. Aardgasequivalent met 31,65 MJ per m³; groen gas na opwerking is iets minder. Gasverbruik: Enexis kleinverbruik; waar minder dan driekwart van de huishoudens een Enexis-gasaansluiting heeft (vooral het RENDO-gebied) is het verbruik niet compleet en staat er geen verhouding. Projecten groen gas uit het pMIEK staan op <a href="#energiebeeld">Energiebeeld</a> (laag Warmte en groen gas).</p>
  </div></div>
'''
i=s.index('<section class="view" id="v-warmte"');j=s.index('    <h2>Hoe lees je dit?</h2>',i);k=s.rindex('  <div class="band"',i,j);s=s[:k]+bio+s[k:]
rep("async function renderWarmte(){if(!waInit){waInit=true;try{await loadWA()}","async function renderWarmte(){if(!waInit){waInit=true;try{await loadWA();loadOP().then(bioBand).catch(console.error)}")
# 4. bronnen
rep("pmiek:['Provincie Drenthe, pMIEK 2.0","res:['RES Drenthe, projectenlijst (december 2025) en Begrippenkader RES (januari 2026)','https://www.regionale-energiestrategie.nl/'],dn:['Deelnetten (pocketindeling) 2025, 2035 en 2045',''],pmiek:['Provincie Drenthe, pMIEK 2.0")
rep("energiebeeld:['pmiek','wndo',","energiebeeld:['res','dn','pmiek','wndo',")
rep("warmte:['rvo','cbs'],","warmte:['rvo','enx','cbs'],")
row='''      <tr><td>RES Drenthe, projectenlijst (download december 2025); <a href="https://www.regionale-energiestrategie.nl/" rel="noopener" target="_blank">Begrippenkader RES</a> (VIVET/NP RES, januari 2026)</td><td class="l">Wind en zon per project: soort, fase, vermogen, theoretische jaaropbrengst; monitormomenten april 2021 – december 2025</td><td class="l">31 dec 2025</td><td class="l">Project, gemeente</td><td class="l">Geen coördinaten in de download: door ons op naam aan dorp, buurt of wijk gekoppeld (indicatief); exacte geodata wordt opgevraagd. Voortraject en vergunningaanvraag zijn niet openbaar en alleen opgeteld getoond. Realisatiegraden volgens het Begrippenkader.</td></tr>
      <tr><td>Deelnetten (pocketindeling), aangeleverde shapefiles</td><td class="l">Indeling van het hoogspanningsnet in deelnetten voor 2025, 2035 en 2045, en vlakken zonder data (geaggregeerde PC6)</td><td class="l">2025, 2035, 2045</td><td class="l">Vlak</td><td class="l">Bijgeknipt tot Drenthe; per buurt toegekend op het middelpunt van de buurt.</td></tr>
      <tr><td>RVO Potentiekaarten (WarmteAtlas), reststromen</td><td class="l">Biogaspotentie uit akkerbouwresten, vloeibare mest en GFT</td><td class="l">2014</td><td class="l">Gemeente</td><td class="l">GJ per hectare maal landoppervlak; theoretische potentie.</td></tr>
      <tr><td>Provincie Drenthe, uitvraag pMIEK 3.0 (dataverzameling)</td><td class="l">Velden per tabblad, voor de startlijst op Energiebeeld</td><td class="l">2026</td><td class="l">CBS-buurt</td><td class="l">Alleen de opzet van de uitvraag is gebruikt; er zijn geen ingevulde gegevens.</td></tr>
'''
i=s.index('      <tr><td>EZK, Nationaal Plan Energiesysteem');s=s[:i]+row+s[i:]
# 5. overzicht: kaarten bijwerken
rep(' <span class="chip k-terug" style="vertical-align:middle">nieuw</span>','',3)
rep('<div class="band"><div class="wrap grid3">\n    <a class="card" href="#kaart"','''<div class="band"><div class="wrap grid3">
    <a class="card" href="#energiebeeld" style="text-decoration:none;color:inherit;border-top:4px solid #7048e8"><h3>Energiebeeld en gebiedsuitwerking <span class="chip k-terug" style="vertical-align:middle">nieuw</span></h3><p class="mute" style="margin-top:6px">Alles over elkaar op één kaart: deelnetten 2025–2045, RES-opwek, pMIEK-projecten, waterstoftracé, woningbouw en bedrijven. Met de opgaven per energiecluster en een startlijst voor het pMIEK 3.0.</p></a>
    <a class="card" href="#warmte" style="text-decoration:none;color:inherit"><h3>Warmtebronnen en biogas</h3><p class="mute" style="margin-top:6px">WKO, geothermie en biomassa per buurt, en de biogaspotentie per gemeente naast het gasverbruik.</p></a>
    <a class="card" href="#woningbouw" style="text-decoration:none;color:inherit"><h3>Woningbouw, bedrijven en logistiek</h3><p class="mute" style="margin-top:6px">Waar nieuwe woningen, bedrijventerreinen en laadvraag van het logistieke wagenpark samenvallen met een krap net.</p></a>
    <a class="card" href="#kaart"''')
rep('Alles over één gemeente, wijk of buurt: pieken, dagprofielen, seizoenen.','Alles over één gemeente, wijk of buurt: pieken, dagprofielen, seizoenen, warmte, laden, opwek, deelnet en projecten.')
s=re.sub(r"const VER='[^']+';","const VER='20261210d';",s)
open(p,'w',encoding='utf-8').write(s);print('ok')
