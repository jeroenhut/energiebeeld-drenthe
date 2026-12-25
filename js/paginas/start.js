/** Startpagina: eerst het verhaal van een etmaal stroom, daarna waarvoor het energiebeeld is, wat je ermee kunt en hoe ver we zijn. */
import { html, zet, $, nl, icoon, energie, datum, bijna } from '../kern/basis.js';
import { json, dagen } from '../kern/data.js';
import { laadEtm, PJ_TWH } from '../kern/etm.js';
import { laadModel } from '../kern/model.js';
import { Samen } from '../kern/samen.js';
import { Landschap } from '../kaart/landschap.js';
import { Wind } from '../kaart/wind.js';
import { Windweg } from '../kaart/windweg.js';
import { regie } from '../verhaal/regie.js';
import { klokTijd } from '../kaart/klok.js';
import { streek, windstroom } from '../verhaal/weer.js';
import { bouwkort, stappen } from '../vooruit/bouwpaneel.js';
import { THEMAS } from '../inhoud/themas.js';
import { laadOpgaven, NOTA } from '../inhoud/opgaven.js';
import { laadEffecten, raaktzin } from '../inhoud/effecten.js';
import { laadPlekken, kiesGemeente } from '../inhoud/vondsten.js';
import { gemeenteveld, kaartjes } from './ontdek.js';
import { haal } from './bronnen.js';
import { ROUTE, STAPPEN, STAND, LAGEN, NU, PEIL } from '../inhoud/proces.js';

export async function toon(el) {
  zet(el, pagina());
  document.querySelector('.kop').classList.add('nacht');
  const verhaal = $('.verhaal', el), opruimen = [() => document.querySelector('.kop').classList.remove('nacht')];
  const klaar = () => opruimen.forEach(f => f());
  const m = await laadModel();
  const [d, koppel, net, etm, wind, opwek, stromen, buren, osm, samen, weg, opgaven] = await Promise.all([dagen(), json('koppel'), json('lagen/net'), laadEtm(), json('wind'), json('lagen/opwek'), json('stromen'), json('lagen/buren'), json('lagen/osm'), Samen.maak(m), Windweg.maak(), laadOpgaven(m)]);
  if (!el.contains(verhaal)) return klaar;
  const L = new Landschap($('.ls', verhaal), m.kaart, { vast: true });
  opruimen.push(() => L.weg());
  const W = new Wind(L, opwek.molens), stroom = windstroom(wind, opwek.molens, W.buurt, m.aantal);
  invullen(el, { m, d, koppel, net, etm, wind, stroom, weg, samen, stromen, molens: opwek.molens.length });
  aanbod(el, m).catch(console.error);
  laadEffecten(m).then(e => { const p = $('[data-v=raakt]', el); if (p) p.innerHTML = String(raaktzin(e, m)); }).catch(() => {});
  opruimen.push(regie(verhaal, { L, m, d, W, stroom, wind, stromen, koppel, samen, weg, buren: buren.p, zonneparken: osm.zonneparken, opgaven }));
  opruimen.push(bouwkort($('#scenario', el)));
  opruimen.push(bijna($('#tijd', el), async () => (await import('../vooruit/vroeger.js')).tijdblok($('#tijd', el))));
  return klaar;
}

const pagina = () => html`
<section class="verhaal" data-licht="nacht" aria-label="Het verhaal van één dag stroom">
  <div class="toneel">
    <div class="ls" aria-hidden="true"></div>
    <div data-klok hidden></div>
    <div class="beeldkop"></div>
  </div>
  <div class="hoofdstukken">
    <article class="hs hero" data-stap="0"><div>
      <h1>Op weg naar het energiebeeld van Drenthe</h1>
      <p class="intro">Het energiebeeld zelf is er nog niet. Deze site verzamelt de bouwstenen: waar energie wordt gebruikt en opgewekt, waar het net vol zit en wat eraan komt. Van de hele provincie tot je eigen buurt.</p>
      <div class="knoppen"><a class="knop" href="#start?naar=verhaal">Bekijk het verhaal ${icoon('neer')}</a><a class="knop stil2" href="#ontdek">Ontdek het zelf</a></div>
      <p class="naarbouw"><a href="#start?naar=scenario">Of bouw een scenario voor 2050 en open het in het ETM ${icoon('pijl')}</a></p>
      <p class="hint klein">Een etmaal in april. De stromen zijn berekend, niet gemeten: hoe het net geschakeld staat is niet openbaar, en een deel van de grote zonneparken ontbreekt in de cijfers. Sleep de kaart opzij om te draaien, tik op een blok voor het cijfer.</p>
    </div></article>
    <article class="hs" data-stap="1" id="verhaal"><div>
      <h2>Een koude winteravond</h2>
      <p data-v="winter"></p><p data-v="winter3"></p><p data-v="winter2"></p>
    </div></article>
    <article class="hs" data-stap="2"><div>
      <h2>Een zonnige lentemiddag</h2>
      <p data-v="lente"></p>
      <div data-dag="zonwind"><p data-v="lente28"></p><p>Kies in het paneel 21 april, een week eerder. Dan steken Barger-Compascuum en Coevorden er ver bovenuit.</p></div>
      <p class="klein bij" data-v="parken"></p>
      <div data-dag="lente" hidden><p data-v="lente21"></p><p class="klein bij">Op 28 april viel de teruglevering van die parken ’s middags grotendeels weg. De stroomprijs lag toen van 10:45 tot 17:15 onder nul. Dat past bij parken die zichzelf uitschakelen, omdat terugleveren dan geld kost.</p></div>
    </div></article>
    <article class="hs" data-stap="3"><div>
      <h2>Twee keer zoveel wind, tot acht keer zoveel stroom</h2>
      <p data-v="wind"></p><p data-v="wind2"></p><p>Kies in het paneel zelf hoe hard het waait en waar de wind vandaan komt.</p>
      <p class="klein bij" data-v="wind3"></p>
    </div></article>
    <article class="hs" data-stap="4"><div>
      <h2>De windstroom maakt een omweg door Groningen</h2>
      <p data-v="weg"></p><p data-v="weg2"></p>
      <p class="klein bij">Dit is een schatting, geen meting. Het dichtstbijzijnde gebied dat nog stroom nodig heeft, krijgt eerst. De stroom verdeelt zich daarbij over de lijnen volgens een eenvoudig netmodel. Hoe het net geschakeld is weten we niet, en wat Groningen onderweg gebruikt telt niet mee. Lijnen: © OpenStreetMap-bijdragers.</p>
    </div></article>
    <article class="hs" data-stap="5"><div>
      <h2>Het net zit op veel plekken vol</h2>
      <p data-v="net"></p><p data-v="net2"></p>
    </div></article>
    <article class="hs" data-stap="6"><div>
      <h2>En er komt nog veel bij</h2>
      <p>Woningen, bedrijven, hoogspanningsstations, natuur, water, spoor en defensie: ze vragen de komende jaren allemaal ruimte in Drenthe, en vaak ook stroom. De tekens komen uit de <a href="${NOTA}">Nota Ruimte</a> van het Rijk en uit stukken van onder andere de provincie, waterschappen en Defensie. Tik op een teken om te zien wat er speelt.</p>
      <p data-v="straks"></p><p data-v="straks2"></p><p data-v="raakt"></p>
      <p><a class="knop stil2 klein2" href="#thema/ruimte">Bekijk waar plannen botsen of elkaar helpen ${icoon('pijl')}</a></p>
    </div></article>
    <article class="hs" data-stap="7"><div>
      <h2>Buurten kunnen elkaar helpen</h2>
      <p data-v="kansen"></p><p>In de zomer kan dat overdag bijna overal, in de winter nauwelijks: dan heeft bijna elke buurt tegelijk stroom nodig. Kies in het paneel een dag om het verschil te zien.</p>
      <p><a class="knop stil2 klein2" href="#gebied/drenthe?dag=zomer">Bekijk dit voor je eigen gemeente ${icoon('pijl')}</a></p>
      <p><a class="knop stil2 klein2" href="#zonnepark">Volg de stroom van zonnepark naar bedrijventerrein ${icoon('pijl')}</a></p>
    </div></article>
  </div>
</section>

<section class="sectie wikkel ontdekstart" id="vondsten"><p class="stil">Even geduld</p></section>

<section class="sectie wikkel" id="ermee">
  <header><h2>Dit kun je hier allemaal vinden</h2><p>Alles hangt samen: kies je ergens een gemeente of een thema, dan gaat die keuze mee.</p></header>
  <ul class="aanbod" data-v="aanbod"></ul>
  <details class="uitklap nietvoor"><summary>Waar deze site niet voor is</summary><div><ul>
    <li>Beslissen of een aansluiting kan. Dat doet de netbeheerder, per aanvraag.</li>
    <li>Zelf vaststellen of er netcongestie is.</li>
    <li>Locaties of projecten kiezen, of ze op volgorde zetten.</li>
  </ul></div></details>
</section>

<section class="scenario nachtvak" id="scenario"><div class="wikkel">
  <header><h2>Bouw zelf een scenario voor 2050</h2>
  <p>Hoe het verder gaat, hangt af van keuzes. Zet er een aan en zie direct wat die in Drenthe doet, uur voor uur. Tevreden? Dan rekent het Energietransitiemodel (ETM) van Quintel jouw scenario precies door en open je het daar. Het is hetzelfde model waarmee alle provincies hun energiebeeld doorrekenen.</p></header>
  <div class="bouw"><div><div class="bmini" aria-hidden="true"></div><ul class="bkeuzes"></ul></div><div class="jaarpaneel"></div></div>
  ${stappen()}
</div></section>

<section class="sectie wikkel thuistijd" id="tijd"></section>

<section class="sectie wikkel" id="waarvoor">
  <header><h2>Waar is het energiebeeld voor?</h2>
  <p>Het is de gezamenlijke basis van feiten onder de energieplannen van Drenthe. Het laat zien wat er speelt en wat we nog niet weten. Keuzes maken gebeurt later, per gebied en door de besturen zelf.</p></header>
  <ol class="route">${ROUTE.map((r, i) => html`<li class="${r.hier ? 'hier' : ''}"><span class="route-nr">${i + 1}</span><h3>${r.naam}</h3><p class="route-jaar">${r.jaar}${r.hier ? html` <span class="staat nu">hier zijn we</span>` : ''}</p><p class="middel">${r.tekst}</p><p class="klein stiller">${r.wie}</p></li>`)}</ol>
</section>

<section class="sectie wikkel" id="hoever">
  <header><h2>Hoe ver zijn we?</h2><p>${NU[0][1]}</p></header>
  <ol class="stappen">${STAPPEN.map(([n, naam, wanneer, st]) => html`<li class="${st}"><span class="staat ${STAND[st][1]}">${STAND[st][0]}</span><h3>${n}. ${naam}</h3><p class="klein stiller">${wanneer}</p></li>`)}</ol>
  <div class="tweeluik smal">
    <div data-v="lagen"></div>
    <div><h3>Eerst hierna</h3><p class="middel stil">${NU[1][1]}</p><p style="margin-top:16px"><a class="knop stil2 klein2" href="#stand">Planning, rollen en ontbrekende data ${icoon('pijl')}</a></p></div>
  </div>
  <p class="klein stiller" style="margin-top:20px">Stand ${datum(PEIL)}. Gebaseerd op de landelijke handreiking en het concept-plan van aanpak, dat nog niet is vastgesteld.</p>
</section>

<section class="sectie wikkel" id="kies">
  <header><h2>Kies je ingang</h2><p>Begin bij een thema of bij een gebied. Op de kaart kun je altijd wisselen; je keuze gaat mee.</p></header>
  <div class="ingangen">
    <div><h3 class="metdiepte">${icoon('thema')} Per thema</h3><ul class="tegels">${THEMAS.map(t => html`<li><a href="#thema/${t.id}">${icoon(t.icoon)}<span><b>${t.naam}</b><span>${t.vraag}</span></span></a></li>`)}</ul></div>
    <div><h3 class="metdiepte">${icoon('gebied')} Per gebied</h3><div data-v="gebieden"></div></div>
  </div>
</section>`;

/** Zet de cijfers in de teksten; ze komen uit dezelfde bestanden als de kaart. */
function invullen(el, { m, d, koppel, net, etm, wind, stroom, weg, samen, stromen, molens }) {
  const v = (k, h) => zet($(`[data-v=${k}]`, el), h), W = (k, i = 0) => m.waarde(k, i);
  const NR = { winter: 0, lente: 1, zonwind: 2 };
  /** De grootste buurten op een halfuur, en uit hoeveel buurten de helft komt. */
  const top = (dag, r, kwart) => {
    const l = [...d.kw(NR[dag], r, Math.floor(kwart / 2))].map((x, i) => [x, i]).sort((a, b) => b[0] - a[0]), som = l.reduce((s, x) => s + x[0], 0);
    let n = 0, t = 0; while (t < som / 2) t += l[n++][0];
    return { n, eerste: m.buurt(l[0][1]), deel: l[0][0] / som * 100, van: naam => l.find(x => m.buurt(x[1]).naam === naam)[0] / 1000 };
  };
  const piek = (dag, r) => { const l = d.dagen[dag][r ? 'tl' : 'af'], mw = Math.max(...l), q = l.indexOf(mw); return { mw, q, ...top(dag, r, q) }; }, rond = naam => naam.replace('Verspreide huizen ', 'het gebied rond ');
  const wi = piek('winter', 0), a28 = piek('zonwind', 1), a21 = piek('lente', 1);
  v('winter', html`Op ${datum(d.dagen.winter.datum)} om ${klokTijd(wi.q)} vroeg Drenthe het meeste stroom van het jaar: ${nl(wi.mw)} megawatt. Het vroor ${nl(Math.abs(d.dagen.winter.temp[Math.floor(wi.q / 4)]))} graden en de zon was onder.`);
  v('winter2', html`Elk blok is een buurt; hoe hoger, hoe meer stroom. Het hoogste blok is ${wi.eerste.naam} in ${m.gebieden[m.gemeenteVan(wi.eerste.i)].naam}, met ${nl(wi.deel)}% van het totaal. De helft van de vraag kwam uit ${wi.n} van de ${m.aantal} buurten.`);
  const park = stromen.wind[d.dagen.winter.datum].reduce((t, p) => t + p[Math.floor(wi.q / 4)], 0), buiten = samen.netto('koud', wi.q).reduce((a, b) => a + b, 0) - park;
  v('winter3', html`Volgens onze berekening kwam ${nl(park / wi.mw * 100)}% daarvan van de twee grote windparken en ${nl(buiten / wi.mw * 100)}% van buiten Drenthe. De rest leverden kleinere bronnen in de provincie zelf.`);
  v('lente', html`Op zo’n middag stroomt het de andere kant op. Op ${datum(d.dagen.zonwind.datum)} leverde Drenthe om ${klokTijd(a28.q)} ${nl(a28.mw)} megawatt terug, vooral van zonnepanelen. Dat is meer dan de hoogste winterpiek.`);
  v('lente28', html`Die stroom kwam uit de hele provincie: de helft uit ${a28.n} buurten, en ${rond(a28.eerste.naam)} was met ${nl(a28.deel, 1)}% de grootste. Het net moet dus overal ook de andere kant op groot genoeg zijn.`);
  v('lente21', html`Op ${datum(d.dagen.lente.datum)} leverde ${rond(a21.eerste.naam)} ${nl(a21.van(a21.eerste.naam), 1)} megawatt terug en dat rond Coevorden ${nl(a21.van('Verspreide huizen Coevorden'), 1)}. Daar liggen grote zonneparken: De Lange Runde en Pitrus, en De Hulteweg en Coevorderkanaal. Eén gemiddeld Drents zonnepark heeft evenveel vermogen als de panelen op 2.000 woningen.`);
  const wd = wind.dagen.draai, jr = i => wind.maand.reduce((t, x) => t + x[i], 0), half = i => wind.maand.slice(0, 6).reduce((t, x) => t + x[i], 0) / jr(i) * 100, tien = x => nl(Math.round(x / 10) * 10);
  const kalm = Math.min(...wd.ms), hard = Math.max(...wd.ms);
  v('wind', html`Er staan ${nl(molens)} windmolens in Drenthe. Op ${datum(wd.datum)} woei het vroeg in de ochtend ${nl(kalm, 1)} meter per seconde, goed voor ongeveer ${tien(stroom.mw(kalm))} megawatt. In de middag werd dat ${nl(hard, 1)} meter per seconde: ruim twee keer zoveel wind, en ${tien(stroom.mw(hard))} megawatt.`);
  v('wind2', html`De wind draaide die dag van ${streek(wd.ri[0])} naar ${streek(wd.ri[12])}. De molens draaien mee, want ze vangen het meest als ze recht in de wind staan.`);
  v('wind3', html`Wind vult de zon aan: ${nl(half(0))}% ervan komt in oktober tot en met maart, tegen ${nl(half(1))}% van de zon. De wind is gemeten door het KNMI; de stroom is per molen berekend en afgestemd op het CBS-jaarcijfer van ${wind.ijk.jaar}. De molens zijn vergroot.`);
  const dagdeel = Array.from({ length: 24 }, (_, u) => weg.verdeel(u * 4 + 2)), som24 = k => dagdeel.reduce((t, x) => t + x[k], 0), deel = k => nl(som24(k) / som24('mw') * 100);
  v('weg', html`Windpark De Drentse Monden en Oostermoer is met ${nl(weg.park[3].length)} molens het grootste van Drenthe. Het zit via station Gasselte op het net. Vandaar lopen twee hoogspanningslijnen, en allebei gaan ze eerst Groningen in: naar Veendam en Meeden, en naar de stad Groningen.`);
  v('weg2', html`Daarna komt een deel terug. ’s Nachts en ’s avonds voorziet het park zo Assen, Noordenveld, Midden-Drenthe en Hoogeveen. Overdag heeft Drenthe genoeg aan de zon en gaat alle windstroom het landelijke net op, het meeste via Meeden. Over deze hele dag blijft ${deel('eigen')}% rond Gasselte, gaat ${deel('elders')}% naar de rest van Drenthe en ${deel('buiten')}% de provincie uit.`);
  const hh = [0, 0, 0, 0]; let huis = 0;
  for (let i = m.eerste; i < m.gebieden.length; i++) { hh[W('naf', i)] += W('hh', i) || 0; huis += W('hh', i) || 0; }
  const vg = Object.values(net.vg), waf = vg.reduce((s, x) => s + (x.waf || 0), 0), win = vg.reduce((s, x) => s + (x.win || 0), 0);
  v('net', html`Ruim ${nl(Math.floor(hh[3] / huis * 100))}% van de huishoudens woont in een gebied met een tekort aan capaciteit. Wie daar een nieuwe of zwaardere aansluiting wil, komt op een wachtlijst.`);
  v('net2', html`In de ${vg.length} voedingsgebieden die Drenthe raken staat ${nl(waf)} megawatt aan extra afname in de wachtrij, en ${nl(win)} megawatt aan opwek. Niet elke aanvraag wordt een project, maar het laat zien hoe groot de vraag is. Kies in het paneel of het om stroom afnemen of terugleveren gaat.`);
  const vraag = j => nl(etm.w('drager.electricity', 'PV22', j) * PJ_TWH, 1);
  v('straks', html`Er liggen plannen voor ${nl(W('wbn'))} extra woningen en er is ${nl(W('uitg'))} hectare bedrijventerrein uitgeefbaar. Kies in het paneel om te zien in welke buurten.`);
  v('straks2', html`Ook het bestaande gebruik verandert: auto’s, verwarming en fabrieken gaan over op stroom. In het landelijke scenario voor het energiebeeld groeit het stroomgebruik in Drenthe van ${vraag(2023)} naar ${vraag(2050)} terawattuur in 2050.`);
  v('kansen', html`Soms heeft de ene buurt stroom over op het moment dat een buurt verderop die nodig heeft. Volgens onze berekening gaat het om ${energie(koppel.flows.reduce((s, f) => s + f[2], 0))} per jaar, binnen enkele kilometers.`);
  const n = k => LAGEN.filter(l => l[2] === k).length;
  v('lagen', html`<h3>${n('site')} van de ${LAGEN.length} kaartlagen uit de handreiking staan op deze site</h3>
    <div class="meter" role="img" aria-label="${n('site')} compleet, ${n('deels')} deels, ${n('loe')} komt in januari, ${n('mist')} ontbreken nog">${LAGEN.map(l => l[2]).sort((x, y) => 'site deels loe mist'.indexOf(x) - 'site deels loe mist'.indexOf(y)).map(s => html`<i class="${s}"></i>`)}</div>
    <ul class="stapelleg"><li><i class="site"></i>compleet <b>${n('site')}</b></li><li><i class="deels"></i>deels <b>${n('deels')}</b></li><li><i class="loe"></i>komt in januari <b>${n('loe')}</b></li><li><i class="mist"></i>ontbreekt nog <b>${n('mist')}</b></li></ul>`);
  v('gebieden', html`<ul class="clusters">${m.gebieden.filter(g => g.soort === 'cluster').map(c => html`<li><a class="c" href="#gebied/${c.id}">${c.naam}</a>${m.gemeenten.filter(g => m.gebieden[g].ouder === c.i).map(g => html`<a href="#gebied/${m.gebieden[g].id}">${m.gebieden[g].naam}</a>`)}</li>`)}</ul>
    <p class="klein stiller">Energieclusters zijn groepen gemeenten die samen één deel van het hoogspanningsnet delen (pMIEK 2.0).</p>
    <p style="margin-top:14px"><button type="button" class="knop stil2 klein2" data-zoek>${icoon('zoek')} Zoek je dorp of buurt</button></p>`);
}

/** De vijf speurtochten en het overzicht van wat er op de site te vinden is, met aantallen uit de data zelf. */
async function aanbod(el, m) {
  const [c, laden, { bronnen }] = await Promise.all([laadPlekken(m), json('lagen/laden'), haal()]), vak = $('#vondsten', el);
  if (!vak) return;
  const teken = () => { zet(vak, html`<header><h2>Nu jij: vijf vragen, vijf vondsten</h2><p>Raad eerst, kijk dan op de kaart of je gelijk hebt. Elke vraag gaat over een echte plek en duurt ongeveer 2 minuten.</p></header>${gemeenteveld(m)}${kaartjes(m, c)}`); $('[data-eigen]', vak).onchange = e => { kiesGemeente(e.target.value); teken(); $('[data-eigen]', vak).focus({ preventScroll: true }); }; };
  teken();
  const { e } = c, punten = laden.punten.reduce((t, x) => t + x[2], 0);
  const lijst = [
    [m.aantal, 'buurten', 'Zie per buurt, wijk of gemeente hoeveel stroom en gas er wordt gebruikt, wat er wordt opgewekt en of het net ruimte heeft.', '#gebied/drenthe', 'gebied'],
    [e.wonen.length + e.opgaven.lijst.length, 'plannen die ruimte vragen', `Bekijk ${nl(e.wonen.length)} woningbouwplannen en ${nl(e.opgaven.lijst.length)} grote opgaven op de kaart, en waar ze elkaar raken.`, '#thema/ruimte', 'ruimte'],
    [c.ter.size, 'bedrijventerreinen', 'Lees welke bedrijven er zitten, wanneer ze stroom nodig hebben en wat een nieuw bedrijf of een batterij verandert.', '#terrein', 'werken'],
    [96, 'metingen per dag', 'Speel een zomerdag of winterdag af en zie welke buurt over heeft en welke tekortkomt.', '#gebied/drenthe?dag=zomer', 'speel'],
    [Object.keys(e.vg).length, 'stations met hun wachtrij', 'Zoek op waar het stroomnet vol is, hoe lang de rij is en wanneer er ruimte wordt verwacht.', '#thema/net', 'net'],
    [e.zon.filter(x => m.ligtIn(0)(...x.c)).length, 'zonneparken', 'Zie waar zonnestroom vandaan komt, met windmolens, warmtenetten en rioolwarmte erbij.', '#thema/opwek', 'opwek'],
    [punten, 'openbare laadpunten', 'Bekijk waar auto’s, bussen en vrachtwagens straks laden.', '#thema/vervoer', 'vervoer'],
    [550, 'jaar energie', 'Reis van turf in 1500 naar 2050, en bouw daarna je eigen scenario.', '#vooruit/nu?j=1900', 'start'],
    [bronnen.length, 'openbare bronnen', 'Controleer elk cijfer. Bij alles staat waar het vandaan komt.', '#bronnen', 'bron'],
  ];
  zet($('[data-v=aanbod]', el), html`${lijst.map(([n, naam, tekst, l, i]) => html`<li><a href="${l}">${icoon(i)}<b><span class="getal">${nl(n)}</span> ${naam}</b><span>${tekst}</span></a></li>`)}`);
}
