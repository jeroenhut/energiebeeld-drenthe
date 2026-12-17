import sys
p=sys.argv[1];s=open(p).read()
sec=open('section.html').read();js=open('wb.js').read()
js=js.replace("$('m10info').addEventListener('click',e=>{const g=e.target.closest('[data-go]');if(g){const[a,b,c]=g.dataset.go.split('|');go(a,b,c)}const v=","$('m10info').addEventListener('click',e=>{const v=")
def rep(a,b,cnt=1):
    global s
    assert s.count(a)==cnt,(a,s.count(a));s=s.replace(a,b)
rep('<a href="#bedrijven">Bedrijventerreinen</a>','<a href="#bedrijven">Bedrijventerreinen</a><a href="#woningbouw">Woningbouw</a>')
rep('<!-- OVER -->\n',sec+'<!-- OVER -->\n')
rep("const SRC={egp:",js+"const SRC={egp:")
rep("ibis:['IBIS bedrijventerreinen, 2024','https://data.overheid.nl/dataset/ibis-bedrijventerreinen'],","ibis:['IBIS bedrijventerreinen, 2024','https://data.overheid.nl/dataset/ibis-bedrijventerreinen'],wbk:['Nationale Woningbouwkaart (LMVW)','https://nationalewoningbouwkaart.nl/toelichting'],")
rep("kaart:['egp','cbs','ibis']","kaart:['egp','cbs','ibis','wbk']")
rep("bedrijven:['ibis','egp','cap','enx','cbs'],","bedrijven:['ibis','egp','cap','enx','cbs'],woningbouw:['wbk','egp','cap','cbs'],")
rep("'oplossingen','bedrijven','kansen'","'oplossingen','bedrijven','woningbouw','kansen'")
rep("if(v==='bedrijven')renderBedrijven();","if(v==='bedrijven')renderBedrijven();if(v==='woningbouw')renderWoningbouw();")
rep('<label class="chk"><input type="checkbox" id="ib-kaart"> Bedrijventerreinen tonen (IBIS 2024)</label>','<label class="chk"><input type="checkbox" id="ib-kaart"> Bedrijventerreinen tonen (IBIS 2024)</label>\n        <label class="chk"><input type="checkbox" id="wb-kaart"> Woningbouwplannen tonen (Nationale Woningbouwkaart)</label>')
rep("extra:()=>bShow.kaart?ibOverlay():''","extra:()=>(bShow.kaart?ibOverlay():'')+(woShow?wbOverlay():'')")
rep("['kaart','opl'].forEach(w=>{","$('wb-kaart').onchange=async e=>{woShow=e.target.checked;if(woShow)await loadWB();M2?.render()};\n['kaart','opl'].forEach(w=>{")
rep("const VER='20261207d';","const VER='20261207e';")
row='''      <tr><td><a href="https://nationalewoningbouwkaart.nl/toelichting" rel="noopener" target="_blank">Nationale Woningbouwkaart</a> (Landelijke Monitor Voortgang Woningbouw; ABF Research in opdracht van BZK)</td><td class="l">Woningbouwplannen: plancapaciteit, fasering, hard/zacht, woningtype, prijssegmenten en plangrens</td><td class="l">Voorjaar 2026</td><td class="l">Plan</td><td class="l">Alleen openbare plannen; vertrouwelijke plannen ontbreken. Niet elk plan heeft een plangrens: die zijn door ons via de plannaam aan een buurt of wijk gekoppeld (benadering), of alleen aan de gemeente. Momentopname, geen rechten aan te ontlenen.</td></tr>
'''
rep('      <tr><td>CBS en Kadaster (via <a href="https://www.pdok.nl/"',row+'      <tr><td>CBS en Kadaster (via <a href="https://www.pdok.nl/"')
li='''      <li>Het netsignaal per woningbouwplan (pagina Woningbouw) is een eigen, eenvoudige weging: krapte voor afname in de buurt van het plan (Capaciteitskaart) en de omvang van het plan (extra piek van 1 MW of meer, of minstens 25% van de huidige buurtpiek). De extra piek is netto woningen × een aanname per woning (1, 2 of 3 kW, standaard 2 kW). Woningen zijn kleinverbruik en vallen niet onder de wachtrij; het signaal gaat over de netuitbreiding die een plan vraagt.</li>
'''
rep('      <li>De energiehub-tabel gebruikt de uurprofielen',li+'      <li>De energiehub-tabel gebruikt de uurprofielen')
open(p,'w').write(s)
