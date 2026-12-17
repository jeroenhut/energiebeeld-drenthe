/* PROCES: proces en planning Energiebeeld Drenthe (bron: handreiking energiebeelden dec 2026, concept-PvA Drenthe okt 2026) */
const PR_PEIL='15 december 2026';
const PR_NOW=[['Nu','Stap 1, organiseren en plannen. Het concept-plan van aanpak is aangepast na de workshop van oktober. De landelijke handreiking is sinds december definitief.'],
 ['Volgende','Projectopdracht via AOE en DOE en kernrollen bevestigen. Het LOE levert in januari 2027 de ETM-basisset en de landelijke GEO-data; het plan van aanpak gaat in het eerste kwartaal naar het LOE.'],
 ['Let op','Het LOE vraagt eind Q3 2027 een ambtelijk energiebeeld; de Drentse planning rondt in Q4 2027 af. Spreek af welke versie eind Q3 naar het LOE gaat.']];
/* stap, naam, periode Drenthe, status, wat er ligt, links */
const PR_STEPS=[[1,'Organiseren en plannen','Q4 2026 – Q1 2027','bezig','Concept-plan van aanpak ligt er. Nog: projectopdracht via het DOE, kernrollen en capaciteit bevestigen, data-afspraken en een gezamenlijke dataplek.',[['proces','Wie doet wat']]],
 [2,'Vraag, aanbod en flexibiliteit','Q1 – Q2 2027','voorbereid','Bouwstenen per buurt staan op deze site. Het LOE levert de ETM-basisset (Koersvaste Middenweg, basisjaar 2023); per gemeente komt een databouwsteen.',[['kaart','Kaart'],['woningbouw','Ruimte']]],
 [3,'Energie-infrastructuur','Q1 – Q2 2027','voorbereid','Voedingsgebieden, deelnetten en wachtrijen staan op deze site. De beschrijving en duiding van capaciteit en belasting komt van de netbeheerders.',[['net','Netcapaciteit']]],
 [4,'Energiebeeld uitwerken','Q2 – Q3 2027','gepland','Concept-energiebeeld met twee scenario’s voor 2050, werksessie energie-opgaven en de rapportage.',[['energiebeeld','Energiebeeld-kaart']]],
 [5,'Verankeren en vervolg','Q3 – Q4 2027','gepland','Bespreking in AOE en DOE (Energy Board ter informatie), landelijke check door het LOE, eindproduct en afspraken over beheer en actualisatie.',[]]];
const PR_ST={bezig:['bezig','st-bezig'],voorbereid:['deels voorbereid','st-deels'],gepland:['gepland','st-plan'],ok:['belegd','st-ok'],deels:['deels','st-deels'],open:['open','st-open'],past:['past','st-ok'],aanvullen:['aanvullen','st-deels'],keuze:['keuze nodig','st-open'],info:['afspreken','st-info'],
  site:['op deze site','st-ok'],sdeels:['deels','st-deels'],mist:['ontbreekt','st-open'],loe:['komt via LOE','st-info'],nb:['landelijk nog niet','st-plan']};
const prChip=k=>`<span class="st ${PR_ST[k][1]}">${PR_ST[k][0]}</span>`;
/* planning: [van, tot, label, rij] als [jaar,maand,dag] */
const PR_TL={bars:[[[2026,10,1],[2026,12,31],'Opdracht en rollen',0],[[2027,1,1],[2027,3,31],'Bronnen en afspraken',0],[[2027,4,1],[2027,6,30],'Concept-energiebeeld',0],[[2027,10,1],[2027,12,31],'Afronden',0],
   [[2027,1,1],[2027,6,30],'Databouwstenen per gemeente',1],[[2027,4,1],[2027,9,30],'Toetsing met werkgroepen, clusters en bronhouders',2]],
 bestuur:[[[2026,12,20],'DOE: startopdracht',0,0],[[2027,2,15],'Startinformatie raden en Staten',1,0],[[2027,6,20],'Bijeenkomst raden en Staten',0,0],[[2027,9,15],'AOE en DOE',1,0],[[2027,11,15],'Eindinformatie',0,0]],
 loe:[[[2026,12,11],'Handreiking definitief',0,1],[[2027,1,20],'ETM-basisset en GEO-data',1,0],[[2027,3,31],'Plan van aanpak',0,0],[[2027,6,30],'Concept',1,0],[[2027,9,30],'Ambtelijk energiebeeld',0,0]],
 vandaag:[2026,12,15]};
const PR_AVE=[['1. Energiebeeld','Huidige en toekomstige vraag, aanbod, transport en flexibiliteit, met een agenda van energie-opgaven. Drenthe: 2027.',1],
 ['2. Gebiedsuitwerking','Verdieping van de belangrijkste energie-opgaven naar ruimtelijke keuzes en alternatieven per gebied. Landelijk vanaf 2027–2028.'],
 ['3. Energie-afspraken','Wederkerige, langjarige afspraken tussen Rijk, provincie, gemeenten, waterschappen en netbeheerders. Concept 2028, vaststelling 2029.'],
 ['4. Uitvoering en monitoring','Realisatie en monitoring; de energiebeelden zijn in 2029 input voor de herijking van het NPE.']];
/* wie doet wat (rollen, geen namen) */
const PR_ROL=[['Drents Overleg Energie','Bestuurlijk opdrachtgever binnen de bestaande samenwerking. Bespreekt de opdracht bij de start, een wezenlijke afwijking als die optreedt, en het eindproduct met afspraken over actualisatie.','Besluit niet over inzet, middelen of bevoegdheden van afzonderlijke deelnemers.'],
 ['Ambtelijk Overleg Energie','Voorportaal van het DOE: toetst op inhoud, samenhang, uitvoerbaarheid en capaciteit.','Reguliere voortgang wordt kort en schriftelijk gedeeld.'],
 ['Energy Board','Ontvangt dezelfde stukken op hetzelfde moment als het DOE, ter informatie.',''],
 ['Provincie','Levert de projectleider, is penvoerder en geeft de opdracht voor technische modelondersteuning (ETM).','Gedeputeerde Staten besluiten afzonderlijk over provinciaal gebruik en beheer.'],
 ['Projectleider (provincie)','Integrale projectsturing: resultaat, scope, planning, kwaliteit, risico’s, communicatie en budget. Organiseert de werksessies en de afstemming met de energieclusters.','Legt afwijkingen voor via de afgesproken route: eerst AOE, zo nodig DOE.'],
 ['Themaregisseur Energiesystemen (DEA)','Adviseert over regionale samenwerking, ondersteunt de afstemming met gemeenten, werksessies en terugkoppeling via de DEA-overleggen, en de gemeentelijke validatie van ETM-uitgangspunten.','Geen zelfstandige projectsturing.'],
 ['Kernteam','Medewerkers van provincie, gemeenten en netbeheerders. Stelt de feitenbasis op, beoordeelt bronnen, datagaten, aannames en tussenproducten. ETM-coördinatie is een werkpakket binnen het kernteam.','Neemt geen formele besluiten over beleid, inzet of middelen.'],
 ['Energieclusters A–D','Leveren gebiedskennis, toetsen de herkenbaarheid en signaleren verbanden tussen gemeenten en infrastructuur.','Adviseren het kernteam.'],
 ['Gemeenten','Controleren en vullen hun databouwsteen en gebiedsprofiel aan en leveren lokale duiding, via vertegenwoordiging in het kernteam en werksessies.','Geen twaalf eigen energiebeelden; dat vraagt een aparte opdracht.'],
 ['Netbeheerders en bronhouders','Leveren en controleren de gegevens waarvan zij bronhouder zijn en bepalen het publicatieniveau.','Het energiebeeld bevat geen toezegging over aansluiting, transportcapaciteit of investeringen.'],
 ['Extern modelbureau','Technische modelondersteuning: bepalende variabelen, datagatenanalyse, beide scenario’s, exports en overdracht.','Maakt geen beleidskeuzes of bestuurlijke conclusies.'],
 ['LOE i.o. (landelijk)','Levert de ETM-basisset en GEO-data (januari 2027), begeleidingsteam en intervisie, en geeft feedback op plan van aanpak, concept en definitief energiebeeld.','Bewaakt optelbaarheid en vergelijkbaarheid tussen de twaalf energiebeelden.'],
 ['Data & Monitoring DEA (deze site)','Brengt bouwstenen, kaarten en datagaten bij elkaar als voorbereiding.','Geen formele rol in het plan van aanpak; prototype.']];
const PR_HROL=[['Projectleider','Provincie levert de projectleider.','ok'],
 ['ETM-coördinator','Werkpakket in het kernteam: een inhoudelijk energiespecialist coördineert invoer en aannames, de themaregisseur organiseert de gemeentelijke validatie.','deels'],
 ['Geodata-coördinator','Data- en GIS-specialist in het kernteam beheert bronnen en de koppeling met geo-data. Wie de gedeelde geo-omgeving (ook voor vertrouwelijke data) inricht, staat er nog niet in.','deels'],
 ['Coördinator infrastructuur (regionale netbeheerder)','Netbeheerders leveren als bronhouder; een vaste coördinator bij Enexis of RENDO is nog niet benoemd.','open'],
 ['Aanspreekpunt TenneT en Gasunie','Niet genoemd.','open'],
 ['Opdrachtgever (stuurgroep van gemeenten, provincie en netbeheerder)','Het DOE treedt op als bestuurlijk opdrachtgever; netbeheerders zijn partner in de DEA.','ok']];
/* aandachtspunten definitieve handreiking t.o.v. concept-PvA */
const PR_AP=[['Planning en LOE-momenten','Plan van aanpak naar het LOE in Q1 2027, concept eind Q2, ambtelijk energiebeeld eind Q3 (exacte data begin 2027).','Concept Q2, bespreking AOE/DOE Q3, eindproduct Q4 2027.','past'],
 ['Werkwijze met het ETM','Kies een van vier varianten: per gemeente een ETM-scenario, een invulformat per gemeente, een mix, of daarbovenop een opgeteld ETM per regio of deelnet.','Eén provinciaal ETM met gemeentelijke databouwstenen; drie bestaande gemeentelijke energiebeelden als bron. Dat lijkt op variant 2 of 3, maar staat er niet zo.','keuze'],
 ['Rollen','Projectleider, ETM-coördinator, geodata-coördinator, coördinator infrastructuur bij de regionale netbeheerder, en aanspreekpunten bij TenneT en Gasunie.','Projectleider en ETM-werkpakket belegd; coördinator infrastructuur en aanspreekpunten TenneT en Gasunie nog niet.','aanvullen'],
 ['Gezamenlijke dataplek','Vanaf de start een digitale werkplek en geo-omgeving voor alle partners, met afspraken over toegang.','Data-afspraken in Q1 2027; welke omgeving en wie die beheert, staat er nog niet in.','aanvullen'],
 ['Netbeheerders (stap 3)','Een concrete vraag werkt beter dan een brede uitvraag. Belasting minimaal per HS-MS-station, opgesplitst in huidige vraag, bekende plannen en prognose. Stap 3 is klaar als de netbeheerder de beschrijving levert.','80–120 uur gezamenlijk voor netinformatie, controle en publicatieniveau.','aanvullen'],
 ['Resultaten uit het ETM','Een vaste set van negen indicatoren (vraag, aanbod, besparing, import, onbalans, netcapaciteit HS, MS en LS), voor beide scenario’s.','Twee scenario’s voor 2050 met basisjaar 2023; de indicatorenset staat er niet in.','aanvullen'],
 ['Energie-opgaven','Lijst met beschrijving, op een kaart met vlaggetjes of iconen; een SWOT per gebied helpt. De agenda is input voor de gebiedsuitwerking.','Agenda met systeemvraagstukken, mismatches en onzekerheden, zonder prioritering.','past'],
 ['Bestuurlijke status','Vaststellen is niet nodig; bestuurlijk agenderen bij de start en bij oplevering wel.','DOE onderschrijft als gezamenlijke feitenbasis. Het concept-programmakader 2027–2030 spreekt van “vastgesteld in het DOE”.','keuze'],
 ['Openbaarheid','Energiebeelden gaan eerst vertrouwelijk naar het LOE; het bestuur bepaalt of en wanneer het openbaar wordt.','Publicatieniveau per bron vastleggen; voor het eindproduct nog niet geregeld.','info']];
/* kaartlagen bijlage 3 handreiking: [thema, laag, status, op deze site / toelichting, link] */
const PR_GEO=[['Vraag','Woningdichtheid per buurt','sdeels','Huishoudens per buurt; dichtheid nog niet als kaartlaag','kaart'],
 ['Vraag','Energieverbruik woningen per buurt (elektriciteit, gas, warmte)','sdeels','Elektriciteit per kwartier van alle aansluitingen, gas kleinverbruik; warmte ontbreekt','kaart'],
 ['Vraag','Geplande woningbouwlocaties','site','Nationale Woningbouwkaart, 299 plannen','woningbouw'],
 ['Vraag','Bedrijventerreinen, huidig en gepland','sdeels','IBIS-terreinen; nieuwe locaties nog niet','bedrijven'],
 ['Vraag','Losse cluster-6-bedrijven','nb','',''],
 ['Vraag','Glastuinbouw','mist','',''],
 ['Vraag','Laadinfrastructuur personenvervoer','mist','',''],
 ['Vraag','Laden e-trucks en bestelbussen, grote laadlocaties','sdeels','Rustplaatsen bedrijfsvoertuigen, distributiecentra, snelladers','laden'],
 ['Vraag','Laden bussen en remises, walstroom','mist','',''],
 ['Vraag','Waterstofvraag (clusters en losse afnemers)','sdeels','pMIEK-projecten en waterstoftracé; vraag via pMIEK 3.0','energiebeeld'],
 ['Aanbod','Centrales, wind en zon op veld (bestaand, gepland, ambitie)','sdeels','RES-projectenlijst, locaties indicatief; exacte geodata opgevraagd','energiebeeld'],
 ['Aanbod','Zon op dak','sdeels','Per gemeente; potentie bedrijfsdaken in voorbereiding',''],
 ['Aanbod','Geothermie, WKO','site','RVO WarmteAtlas','warmte'],
 ['Aanbod','RWZI, aquathermie en restwarmte','mist','',''],
 ['Aanbod','Bestaande en geplande warmtenetten','mist','',''],
 ['Aanbod','Groen gas en waterstofproductie','sdeels','Biogaspotentie per gemeente, pMIEK; invoedpunten ontbreken','warmte'],
 ['Aanbod','Mogelijke SMR-locaties','mist','',''],
 ['Transport en flex','Stations, verbindingen en voedingsgebieden (MS en hoger)','site','Capaciteitskaart, voedingsgebieden, netschema','netwerk'],
 ['Transport en flex','Geplande stations en verbindingen','site','pMIEK 2.0, projecten TenneT, Enexis en RENDO','net'],
 ['Transport en flex','TenneT-pockets, nu en later','site','Deelnetten 2025, 2035 en 2045','energiebeeld'],
 ['Transport en flex','Waterstofbackbone','site','Voorkeursalternatief Waterstofnetwerk Drenthe Overijssel, indicatief','energiebeeld'],
 ['Transport en flex','Grootschalige batterijopslag','mist','',''],
 ['Achtergrond','Topografie en administratieve grenzen','site','CBS wijk- en buurtkaart, TOP10NL-energielagen',''],
 ['Achtergrond','Drinkwaterwingebieden en grondwaterbescherming','mist','',''],
 ['Cijfers (ETM)','Negen resultaatindicatoren, twee scenario’s voor 2050','loe','ETM-basisset per gemeente en provincie, januari 2027','']];
function prNow(){$('pr-now').innerHTML=PR_NOW.map(([k,t],i)=>`<div class="${i===0?'on':''}"><b>${k}</b><span>${esc(t)}</span></div>`).join('')}
function prStepsHTML(compact){return PR_STEPS.map(([n,t,p,s,w,ls])=>`<div class="prs${s==='bezig'?' on':''}"><div class="prs-h"><span class="prn">${n}</span>${prChip(s)}</div><b>${esc(t)}</b><span class="mute sm prs-p">${esc(p)}</span>${compact?'':`<span class="sm">${esc(w)}</span>${ls.length?`<span class="sm">${ls.map(([h,l])=>`<a href="#${h}">${esc(l)}</a>`).join(' · ')}</span>`:''}`}</div>`).join('')}
function prTL(){const T=([y,m,d])=>(y-2026)*12+(m-10)+(d-1)/30.4,W=1000,X0=150,X1=W-16,xs=t=>X0+t/15*(X1-X0);
  const RB=26,top=34,laneA=top,hA=3*RB+8,laneB=laneA+hA+14,hB=2*RB+8,laneC=laneB+hB+14,hC=2*RB+8,H=laneC+hC+8,now=T(PR_TL.vandaag);
  let g=`<svg viewBox="0 0 ${W} ${H}" class="prt" role="img" aria-label="Planning Energiebeeld Drenthe 2026–2027">`;
  [['Q4 2026',0],['Q1 2027',3],['Q2 2027',6],['Q3 2027',9],['Q4 2027',12]].forEach(([l,t],i)=>{g+=`<rect x="${xs(t)}" y="${top-8}" width="${xs(t+3)-xs(t)}" height="${H-top}" class="${i%2?'qb':'qa'}"/><text x="${xs(t)+8}" y="${top-14}" class="ql">${l}</text>`});
  [['Drenthe',laneA,hA,'projectteam'],['Bestuur',laneB,hB,'raden en Staten'],['Landelijk',laneC,hC,'LOE i.o.']].forEach(([l,y,h,s])=>{g+=`<text x="0" y="${y+18}" class="ll">${l}</text><text x="0" y="${y+34}" class="ls">${s}</text><line x1="0" x2="${X1}" y1="${y+h+6}" y2="${y+h+6}" class="lr"/>`});
  PR_TL.bars.forEach(([a,b,l,r])=>{const x=xs(T(a))+2,w=xs(T(b))-xs(T(a))-4,y=laneA+r*RB,on=T(a)<=now&&now<=T(b);
    g+=`<rect x="${x}" y="${y}" width="${w}" height="${RB-6}" rx="6" class="${on?'bon':'bar'}"/><text x="${x+8}" y="${y+14}" class="bl">${esc(l)}</text>`});
  const ms=(arr,y0)=>arr.forEach(([d,l,r,done])=>{const x=xs(T(d)),y=y0+r*RB+10;
    g+=`<path d="M${x} ${y-6} L${x+6} ${y} L${x} ${y+6} L${x-6} ${y}z" class="${done?'md':'mo'}"/><text x="${x+10}" y="${y+4}" class="bl">${esc(l)}</text>`});
  ms(PR_TL.bestuur,laneB);ms(PR_TL.loe,laneC);
  g+=`<line x1="${xs(now)}" x2="${xs(now)}" y1="${top-8}" y2="${H}" class="nl"/><text x="${xs(now)-6}" y="${H-4}" class="nt" text-anchor="end">vandaag</text></svg>`;
  $('pr-tl').innerHTML=`<div class="scroll">${g}</div>`}
function prRol(){$('pr-rol').innerHTML='<thead><tr><th class="l">Wie</th><th class="l">Wat</th><th class="l">Grenzen</th></tr></thead><tbody>'+PR_ROL.map(([a,b,c])=>`<tr><td class="l"><b>${esc(a)}</b></td><td class="l sm">${esc(b)}</td><td class="l sm mute">${esc(c)}</td></tr>`).join('')+'</tbody>';
  $('pr-hrol').innerHTML='<thead><tr><th class="l">Rol in de handreiking</th><th class="l">In het concept-plan van aanpak</th><th class="l">Stand</th></tr></thead><tbody>'+PR_HROL.map(([a,b,s])=>`<tr><td class="l"><b>${esc(a)}</b></td><td class="l sm">${esc(b)}</td><td class="l">${prChip(s)}</td></tr>`).join('')+'</tbody>'}
function prAP(){$('pr-ap').innerHTML='<thead><tr><th class="l">Onderwerp</th><th class="l">Handreiking (december 2026)</th><th class="l">Concept-plan van aanpak</th><th class="l">Stand</th></tr></thead><tbody>'+PR_AP.map(([a,b,c,s])=>`<tr><td class="l"><b>${esc(a)}</b></td><td class="l sm">${esc(b)}</td><td class="l sm">${esc(c)}</td><td class="l">${prChip(s)}</td></tr>`).join('')+'</tbody>'}
function prGeo(){const cnt=k=>PR_GEO.filter(r=>r[2]===k).length;
  $('pr-geo').innerHTML=`<div class="prgeo-sum"><span>${prChip('site')} ${cnt('site')}</span><span>${prChip('sdeels')} ${cnt('sdeels')}</span><span>${prChip('mist')} ${cnt('mist')}</span><span>${prChip('loe')} ${cnt('loe')}</span><span>${prChip('nb')} ${cnt('nb')}</span><span class="mute sm">van ${PR_GEO.length} lagen</span></div>`+
   `<div class="scroll"><table class="stack" style="margin-top:8px"><thead><tr><th class="l">Thema</th><th class="l">Kaartlaag (bijlage 3)</th><th class="l">Stand</th><th class="l">Op deze site</th></tr></thead><tbody>${PR_GEO.map(([a,b,s,c,h])=>`<tr><td class="l sm mute">${esc(a)}</td><td class="l">${esc(b)}</td><td class="l">${prChip(s)}</td><td class="l sm">${esc(c)}${h?` <a href="#${h}">bekijk</a>`:''}</td></tr>`).join('')}</tbody></table></div>`}
let prInit=false;
function renderProces(){if(prInit)return;prInit=true;prNow();$('pr-steps').innerHTML=prStepsHTML();prTL();
  $('pr-ave').innerHTML=PR_AVE.map(([t,s,on])=>`<div class="ebs${on?' on':''}"><b>${esc(t)}</b><span class="sm">${esc(s)}</span></div>`).join('');
  prRol();prAP();ebBS();$('eb-miss').innerHTML=missHTML();prGeo()}
function ovProc(){const el=$('o-proc');if(!el)return;el.innerHTML=`<div class="prsteps compact">${prStepsHTML(true)}</div><div class="prnow" style="margin-top:16px">${PR_NOW.map(([k,t],i)=>`<div class="${i===0?'on':''}"><b>${k}</b><span>${esc(t)}</span></div>`).join('')}</div>`}
/* elementnummer boven de paginatitel */
function elTags(){THEMES.forEach(([n,ps,num])=>{if(!num)return;ps.forEach(([v])=>{const sec=$('v-'+v);if(!sec||sec.querySelector('.elt'))return;const h=sec.querySelector('h1');if(!h)return;
  const ey=h.previousElementSibling&&h.previousElementSibling.classList.contains('eyebrow')?h.previousElementSibling:null;
  if(ey){ey.classList.add('elt');ey.insertAdjacentHTML('afterbegin',`<span class="eln">${num}</span>${esc(n)} ·&nbsp;`)}
  else{const d=document.createElement('div');d.className='elt';d.innerHTML=`<span class="eln">${num}</span>Element ${num} van het energiebeeld · ${esc(n)}`;h.parentNode.insertBefore(d,h)}})})}
/* /PROCES */
