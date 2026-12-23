/** Startpagina: eerst het verhaal van een winterdag, een lentedag en een dag waarop de wind aantrekt, daarna waarvoor het energiebeeld is en hoe ver we zijn. */
import { html, zet, $, $$, nl, icoon, diepte, energie, datum, ruw } from '../kern/basis.js';
import { json, dagen } from '../kern/data.js';
import { laadEtm, PJ_TWH } from '../kern/etm.js';
import { laadModel } from '../kern/model.js';
import { Landschap } from '../kaart/landschap.js';
import { Wind } from '../kaart/wind.js';
import { THEMAS } from '../inhoud/themas.js';
import { ROUTE, STAPPEN, STAND, LAGEN, NU, PEIL } from '../inhoud/proces.js';

const rustig = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mix = (a, b, t) => a + (b - a) * t;
const WINDGOUD = [.95, .7, .2];
const NACHT = { grond: [.205, .125, .255], top: [.78, .67, 1], lijn: [1, 1, 1], sterk: .13 };
const DAG = { grond: [.845, .815, .87], top: [.86, .56, .03], lijn: [.25, .1, .3], sterk: .2 };
const STATUS = [[.18, .56, .42], [.79, .64, .05], [.81, .35, .12], [.62, .1, .21]];
const WINDSTREKEN = ['noord', 'noordoost', 'oost', 'zuidoost', 'zuid', 'zuidwest', 'west', 'noordwest'];
const streek = graden => WINDSTREKEN[Math.round(graden / 45) % 8];
/** Naam bij de windkracht (schaal van Beaufort, gemiddelde wind op 10 meter). */
const windkracht = ms => ['windstil', 'zwakke wind', 'matige wind', 'vrij krachtige wind', 'krachtige wind', 'harde wind'][[.3, 3.4, 8, 10.8, 13.9].findIndex(g => ms < g)] || 'harde wind';

/** Berekende stroom van alle molens bij elke windsnelheid op 10 meter, per buurt en samen in MW. De tabel per soort molen staat in wind.json. */
function windstroom(wind, molens, buurt, n) {
  const soort = new Map(wind.soorten.map(([s, kw]) => [s.join(), kw])), tabel = Array.from({ length: wind.soorten[0][1].length }, () => new Float32Array(n + 1));
  molens.forEach((m, i) => soort.get(m.slice(2).join()).forEach((kw, j) => { tabel[j][buurt[i] < 0 ? n : buurt[i]] += kw / 1000; }));
  const samen = tabel.map(t => t.reduce((a, b) => a + b, 0)), plek = ms => { const x = Math.max(0, Math.min(tabel.length - 1, ms / wind.stap)), a = Math.min(tabel.length - 2, Math.floor(x)); return [a, x - a]; };
  return {
    mw: ms => { const [a, f] = plek(ms); return mix(samen[a], samen[a + 1], f); },
    buurt: (i, ms) => { const [a, f] = plek(ms); return mix(tabel[a][i], tabel[a + 1][i], f); },
    top: Math.max(...tabel.at(-1).slice(0, n)), hoogste: (tabel.length - 1) * wind.stap,
  };
}

/** Richting naar de zon [oost, noord, omhoog] boven Drenthe, op een datum en een uur in Nederlandse zomertijd. */
function zonnestand(datum, uur) {
  const rad = Math.PI / 180, dag = (new Date(datum + 'T00:00Z') - Date.UTC(+datum.slice(0, 4), 0, 0)) / 864e5;
  const b = 360 / 365 * (dag - 81) * rad, afwijking = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b);
  const helling = 23.45 * Math.sin(b) * rad, breedte = 52.9 * rad, h = (15 * (uur - 2 + 6.6 / 15 + afwijking / 60) - 180) * rad;
  return [-Math.cos(helling) * Math.sin(h), Math.cos(breedte) * Math.sin(helling) - Math.sin(breedte) * Math.cos(helling) * Math.cos(h), Math.sin(breedte) * Math.sin(helling) + Math.cos(breedte) * Math.cos(helling) * Math.cos(h)];
}
const tijd = q => `${String(Math.floor(q / 4)).padStart(2, '0')}:${String(Math.floor(q % 4) * 15).padStart(2, '0')}`;

const ROLLEN = [
  { naam: 'Gemeente', doen: [['Bekijk wat er in je wijken en buurten speelt', '#gebied/assen'], ['Loop na of de cijfers kloppen en vul aan wat ontbreekt', '#uitwerken/assen'], ['Zie waar woningbouw en bedrijven op een vol net stuiten', '#thema/net']] },
  { naam: 'Energiecluster of provincie', doen: [['Vergelijk gemeenten op één thema', '#thema/opwek'], ['Zoek verbanden over gemeentegrenzen heen', '#thema/flex'], ['Zet per cluster de opgaven op een rij', '#uitwerken/cluster-c']] },
  { naam: 'Netbeheerder of waterschap', doen: [['Zie welke plannen op een voedingsgebied afkomen', '#thema/net'], ['Bekijk warmte uit rioolwater en bodem', '#thema/warmte'], ['Controleer de gegevens waarvan je bronhouder bent', '#bronnen']] },
  { naam: 'Bestuurder of raadslid', doen: [['Lees waar het energiebeeld voor dient', '#start?naar=waarvoor'], ['Bekijk de planning en wie wat doet', '#stand'], ['Zie je eigen gemeente in één pagina', '#gebied/emmen']] },
];

export async function toon(el) {
  zet(el, pagina());
  document.querySelector('.kop').classList.add('nacht');
  const verhaal = $('.verhaal', el), opruimen = [() => document.querySelector('.kop').classList.remove('nacht')];
  const [m, d, koppel, net, etm, wind, opwek] = await Promise.all([laadModel(), dagen(), json('koppel'), json('lagen/net'), laadEtm(), json('wind'), json('lagen/opwek')]);
  if (!el.contains(verhaal)) return () => opruimen.forEach(f => f());
  const L = new Landschap($('.ls', verhaal), m.kaart, { vast: true });
  opruimen.push(() => L.weg());
  const W = new Wind(L, opwek.molens), stroom = windstroom(wind, opwek.molens, W.buurt, m.aantal);
  invullen(el, m, d, koppel, net, etm, wind, stroom, opwek.molens.length);
  opruimen.push(regie(verhaal, L, m, d, koppel, wind, W, stroom));
  rollen(el);
  return () => opruimen.forEach(f => f());
}

const pagina = () => html`
<section class="verhaal" data-licht="nacht" aria-label="Het verhaal van één dag stroom">
  <div class="toneel">
    <div class="ls" aria-hidden="true"></div>
    <div class="klok" hidden>
      <div class="klok-keuze" role="group" aria-label="Welke wind" hidden><button type="button" data-wind="dag" aria-pressed="true">24 maart</button><button type="button" data-wind="zelf" aria-pressed="false">Kies de wind</button></div>
      <p class="klok-kop"><b class="getal" data-k="mw">–</b> <span data-k="soort">MW afname</span></p>
      <div class="klok-baan"><svg viewBox="0 0 288 56" preserveAspectRatio="none" aria-hidden="true"><path class="vlak"/><path class="lijn"/></svg><i data-k="stip"></i>
        <input type="range" min="0" max="95" value="71" step="1" aria-label="Tijdstip"></div>
      <p class="klok-voet"><button type="button" data-k="speel" aria-label="Afspelen">${icoon('speel')}</button><b data-k="tijd">17:45</b><span class="weer"><span data-k="weer"></span><svg data-k="pijl" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 14V2M3.8 6.2 8 2l4.2 4.2"/></svg></span></p>
    </div>
    <div class="toelegenda" hidden></div>
  </div>
  <div class="hoofdstukken">
    <article class="hs hero" data-stap="0"><div>
      <h1>Het energiebeeld van Drenthe</h1>
      <p class="intro">Waar energie wordt gebruikt en opgewekt, waar het net vol zit en wat eraan komt. Van de hele provincie tot je eigen buurt.</p>
      <div class="knoppen"><a class="knop" href="#start?naar=verhaal">Bekijk het verhaal ${icoon('neer')}</a><a class="knop stil2" href="#gebied/drenthe">Direct naar de kaart</a></div>
      <p class="hint klein">Sleep de kaart opzij om te draaien. Tik op een blok voor het cijfer.</p>
    </div></article>
    <article class="hs" data-stap="1" id="verhaal"><div>
      <h2>Een koude winteravond</h2>
      <p data-v="winter"></p><p data-v="winter2"></p>
    </div></article>
    <article class="hs" data-stap="2"><div>
      <h2>Een zonnige lentemiddag</h2>
      <p data-v="lente"></p><p data-v="lente2"></p>
    </div></article>
    <article class="hs" data-stap="3"><div>
      <h2>De wind bepaalt zijn eigen dag</h2>
      <p data-v="wind"></p><p data-v="wind2"></p>
      <p class="klein bij" data-v="wind3"></p>
    </div></article>
    <article class="hs" data-stap="4"><div>
      <h2>Het net zit op veel plekken vol</h2>
      <p data-v="net"></p><p data-v="net2"></p>
    </div></article>
    <article class="hs" data-stap="5"><div>
      <h2>En er komt nog veel bij</h2>
      <p data-v="straks"></p><p data-v="straks2"></p>
    </div></article>
    <article class="hs" data-stap="6"><div>
      <h2>Buurten kunnen elkaar helpen</h2>
      <p data-v="kansen"></p><p>Zulke verbanden zie je pas als vraag, opwek, net en ruimte op één kaart staan. Daar is het energiebeeld voor.</p>
    </div></article>
  </div>
</section>

<section class="sectie wikkel" id="waarvoor">
  <header><h2>Waar is het energiebeeld voor?</h2>
  <p>Het is de gezamenlijke basis van feiten onder de energieplannen van Drenthe. Het laat zien wat er speelt en wat we nog niet weten. Keuzes maken gebeurt later, per gebied en door de besturen zelf.</p></header>
  <ol class="route">${ROUTE.map((r, i) => html`<li class="${r.hier ? 'hier' : ''}"><span class="route-nr">${i + 1}</span><h3>${r.naam}</h3><p class="route-jaar">${r.jaar}${r.hier ? html` <span class="staat nu">hier zijn we</span>` : ''}</p><p class="middel">${r.tekst}</p><p class="klein stiller">${r.wie}</p></li>`)}</ol>
</section>

<section class="sectie wikkel" id="ermee">
  <header><h2>Wat kun je ermee?</h2></header>
  <div class="tweeluik">
    <div><div class="tabs" role="tablist" aria-label="Kies je rol">${ROLLEN.map((r, i) => html`<button type="button" role="tab" aria-selected="${i ? 'false' : 'true'}" data-rol="${i}">${r.naam}</button>`)}</div><ul class="doen" role="tabpanel"></ul></div>
    <div class="kaartje nietvoor"><h3>Waar het niet voor is</h3><ul>
      <li>Beslissen of een aansluiting kan. Dat doet de netbeheerder, per aanvraag.</li>
      <li>Zelf vaststellen of er netcongestie is.</li>
      <li>Locaties of projecten kiezen, of ze op volgorde zetten.</li>
    </ul><p class="klein stiller">Dit is een proef. Netbeheerders hebben de site niet gecontroleerd.</p></div>
  </div>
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
function invullen(el, m, d, koppel, net, etm, wind, stroom, molens) {
  const v = (k, h) => zet($(`[data-v=${k}]`, el), h), W = (k, i = 0) => m.waarde(k, i);
  const top = (dag, r, half) => {
    const kw = d.kw(dag, r, half), l = [...kw].map((x, i) => [x, i]).sort((a, b) => b[0] - a[0]), som = l.reduce((s, x) => s + x[0], 0);
    let n = 0, t = 0; while (t < som / 2) t += l[n++][0];
    return { n, eerste: m.buurt(l[0][1]), mw: l[0][0] / 1000, deel: l[0][0] / som * 100 };
  };
  const wi = d.dagen.winter, le = d.dagen.lente, a = top(0, 0, 35), b = top(1, 1, 27), gemA = m.gebieden[m.gemeenteVan(a.eerste.i)].naam;
  const piekA = Math.max(...wi.af), piekT = Math.max(...le.tl), qa = wi.af.indexOf(piekA), qt = le.tl.indexOf(piekT);
  v('winter', html`Op ${datum(wi.datum)} om ${tijd(qa)} vroeg Drenthe het meeste stroom van het jaar: ${nl(piekA)} megawatt. Het vroor ${nl(Math.abs(wi.temp[Math.floor(qa / 4)]))} graden en de zon was onder.`);
  v('winter2', html`Elk blok is een buurt; hoe hoger, hoe meer stroom. Het hoogste blok is ${a.eerste.naam} in ${gemA}, met ${nl(a.deel)}% van het totaal. De helft van de vraag kwam uit ${a.n} van de ${m.aantal} buurten.`);
  v('lente', html`Op ${datum(le.datum)} om ${tijd(qt)} stroomde het de andere kant op. Vooral zonnepanelen leverden ${nl(piekT)} megawatt terug, meer dan de hoogste winterpiek.`);
  v('lente2', html`De hoogste blokken liggen nu in het buitengebied, met ${b.eerste.naam.replace('Verspreide huizen ', 'het gebied rond ')} voorop. Ook gewone woonwijken leveren terug. Het net moet dus beide kanten op groot genoeg zijn.`);
  const wd = wind.dagen.wind, jr = i => wind.maand.reduce((t, x) => t + x[i], 0), half = i => wind.maand.slice(0, 6).reduce((t, x) => t + x[i], 0) / jr(i) * 100, rond = x => nl(Math.round(x / 10) * 10);
  v('wind', html`Op ${datum(wd.datum)} was het eerst bijna windstil en stonden de ${nl(molens)} windmolens in Drenthe zo goed als stil. ’s Avonds woei het ${nl(Math.max(...wd.ms))} meter per seconde, genoeg voor ongeveer ${rond(stroom.mw(Math.max(...wd.ms)))} megawatt.`);
  v('wind2', html`Twee keer zoveel wind geeft tot acht keer zoveel stroom. Kies zelf een windsnelheid en kijk wat er gebeurt.`);
  v('wind3', html`Wind vult de zon aan: ${nl(half(0))}% ervan komt in oktober tot en met maart, tegen ${nl(half(1))}% van de zon. De wind is gemeten door het KNMI; de stroom is per molen berekend en afgestemd op het CBS-jaarcijfer van ${wind.ijk.jaar}. De molens zijn vergroot.`);
  const hh = [0, 0, 0, 0]; let som = 0;
  for (let i = m.eerste; i < m.gebieden.length; i++) { hh[W('naf', i)] += W('hh', i) || 0; som += W('hh', i) || 0; }
  const vg = Object.values(net.vg), waf = vg.reduce((s, x) => s + (x.waf || 0), 0), win = vg.reduce((s, x) => s + (x.win || 0), 0);
  v('net', html`Ruim ${nl(Math.floor(hh[3] / som * 100))}% van de huishoudens woont in een gebied met een tekort aan capaciteit. Wie daar een nieuwe of zwaardere aansluiting wil, komt op een wachtlijst.`);
  v('net2', html`In de ${vg.length} voedingsgebieden die Drenthe raken staat ${nl(waf)} megawatt aan extra afname in de wachtrij, en ${nl(win)} megawatt aan opwek. Niet elke aanvraag wordt een project, maar het laat zien hoe groot de vraag is.`);
  const vraag = j => nl(etm.w('drager.electricity', 'PV22', j) * PJ_TWH, 1);
  v('straks', html`Er liggen plannen voor ${nl(W('wbn'))} extra woningen en er is ${nl(W('uitg'))} hectare bedrijventerrein uitgeefbaar. Hoe hoger het blok, hoe meer woningen in de plannen.`);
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

function rollen(el) {
  const kies = i => {
    $$('[data-rol]', el).forEach((b, j) => { b.setAttribute('aria-selected', j === i); b.tabIndex = j === i ? 0 : -1; });
    zet($('.doen', el), html`${ROLLEN[i].doen.map(([t, l]) => html`<li><a href="${l}"><span>${t}</span>${icoon('pijl')}</a></li>`)}`);
  };
  $('.tabs', el).addEventListener('click', e => { const b = e.target.closest('[data-rol]'); if (b) kies(+b.dataset.rol); });
  $('.tabs', el).addEventListener('keydown', e => {
    const s = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key], nu = +document.activeElement.dataset?.rol;
    if (s && !Number.isNaN(nu)) { e.preventDefault(); const i = (nu + s + ROLLEN.length) % ROLLEN.length; kies(i); $(`[data-rol="${i}"]`, el).focus(); }
  });
  kies(0);
}

/** Stuurt het landschap: elk hoofdstuk heeft een eigen licht, camera en betekenis van hoogte en kleur. */
function regie(verhaal, L, m, d, koppel, wind, W, stroom) {
  const n = m.aantal, kl = new Float32Array(n * 3), ho = new Float32Array(n), klok = $('.klok', verhaal), leg = $('.toelegenda', verhaal), schuif = $('input', klok);
  const K = k => $(`[data-k=${k}]`, klok), stroken = koppel.flows.slice().sort((a, b) => b[2] - a[2]).slice(0, 90);
  let pak = null, zweef = 0;                    // sleepbeweging, en hoeveel de camera nog uit zichzelf draait
  let scene = -1, dag = 0, richting = 0, q = 24, speelt = false, vorig = 0, labels = [], boog = 0, tik = null, zonAan = 0, zonUur = 15, zelf = false;
  const top = [0, 1].map(j => Math.max(...[...Array(48).keys()].map(h => Math.max(...d.kw(j, j, h)))));
  const smal = () => L.b < 820, tot2 = (r, u) => { const a = Math.max(0, Math.min(23, Math.floor(u))), b = Math.min(23, a + 1); return mix(r[a], r[b], Math.max(0, Math.min(1, u - a))); };
  const winterpiek = Math.max(...d.dagen.winter.af), zelfMs = kwart => kwart / 95 * stroom.hoogste;
  /** Reeks van de klok: 96 kwartieren van afname, teruglevering of berekende windstroom, of bij een zelf gekozen wind de stroom per windsnelheid. */
  const reeks = () => dag === 2 ? Array.from({ length: 96 }, (_, i) => stroom.mw(zelf ? zelfMs(i) : tot2(wind.dagen.wind.ms, i / 4))) : richting ? d.dagen.lente.tl : d.dagen.winter.af;
  let kromme = [];

  /** Zet de wind van dit moment: richting en snelheid lopen vloeiend van uur naar uur. */
  function waai(u) {
    const w = wind.dagen[['winter', 'lente', 'wind'][dag]], a = Math.min(23, Math.floor(u)), b = Math.min(23, a + 1), draai = ((w.ri[b] - w.ri[a] + 540) % 360) - 180;
    W.ms = tot2(w.ms, u); W.graden = (w.ri[a] + draai * (u - a) + 360) % 360;
    if (zelf && dag === 2) { W.ms = zelfMs(u * 4); W.graden = 225; }
  }
  const wijs = () => { K('pijl').style.transform = `rotate(${Math.round(W.graden + 180 - L.cam.draai * 180 / Math.PI)}deg)`; };

  function uur(kwart, duur = 0) {
    const u = kwart / 4, P = richting === 1 && dag === 1 ? DAG : NACHT, r = Math.round(kwart), dd = d.dagen[dag ? 'lente' : 'winter'];
    waai(u); zonUur = u;
    if (dag === 2) {
      for (let i = 0; i < n; i++) {
        const v = stroom.buurt(i, W.ms) / stroom.top, t = Math.pow(v, .5);
        ho[i] = .004 + .042 * v;
        for (let c = 0; c < 3; c++) kl[i * 3 + c] = mix(P.grond[c], WINDGOUD[c], t);
      }
    } else {
      const a = Math.min(47, Math.floor(kwart / 2)), b = Math.min(47, a + 1), f = kwart / 2 - a, van = d.kw(dag, richting, a), naar = d.kw(dag, richting, b);
      for (let i = 0; i < n; i++) {
        const v = mix(van[i], naar[i], f) / top[richting], t = Math.pow(v, .55);
        ho[i] = .004 + .62 * v;
        for (let c = 0; c < 3; c++) kl[i * 3 + c] = mix(P.grond[c], P.top[c], t);
      }
    }
    L.zet(kl, ho, duur, .3);
    const eigen = dag === 2 && zelf, mw = dag === 2 ? stroom.mw(W.ms) : kromme[r];
    K('mw').textContent = nl(mw); K('tijd').textContent = eigen ? `${nl(W.ms, 1)} m/s` : tijd(r); K('stip').style.left = kwart / 95 * 100 + '%';
    K('weer').textContent = eigen ? windkracht(W.ms) : dag === 2 ? `${nl(W.ms, 1)} m/s${smal() ? '' : ', ' + streek(W.graden)}` : `${datum(dd.datum).replace(/ \d{4}$/, '')}, ${nl(dd.temp[Math.floor(r / 4)])} °C`;
    if (eigen) K('soort').textContent = `MW${smal() ? '' : ' wind'}, ${nl(mw / winterpiek * 100)}% van de winterpiek`;
    wijs();
    if (+schuif.value !== r) schuif.value = r;
    schuif.setAttribute('aria-label', eigen ? 'Windsnelheid' : 'Tijdstip');
    schuif.setAttribute('aria-valuetext', `${eigen ? '' : tijd(r) + ', '}${nl(mw)} megawatt${dag === 2 ? `, ${nl(W.ms, 1)} meter wind per seconde` : ''}`);
  }
  function lijn() {
    const r = kromme = reeks(), mx = Math.max(...r) * 1.06, p = r.map((v, i) => `${i ? 'L' : 'M'}${(i / 95 * 288).toFixed(1)} ${(56 - v / mx * 54).toFixed(1)}`).join('');
    $('.klok-baan .lijn', klok).setAttribute('d', p); $('.klok-baan .vlak', klok).setAttribute('d', p + 'L288 56L0 56Z');
    K('soort').textContent = dag === 2 ? 'MW wind, berekend' : richting ? 'MW teruglevering' : 'MW afname'; klok.dataset.bron = dag === 2 ? 'wind' : 'net';
    klok.classList.toggle('zelf', dag === 2 && zelf); $('.klok-keuze', klok).hidden = dag !== 2;
    $$('[data-wind]', klok).forEach(b => b.setAttribute('aria-pressed', (b.dataset.wind === 'zelf') === zelf));
  }
  function speel(van, tot) {
    if (rustig) { uur(tot); return; }
    q = van; speelt = tot; vorig = 0; zet(K('speel'), icoon('pauze')); L.vraag();
  }
  const stop = () => { speelt = false; zet(K('speel'), icoon('speel')); };
  let klokT = 0;
  L.perBeeld = t => {
    let door = false;
    const dt = Math.min(.08, klokT ? (t - klokT) / 1000 : 0); klokT = t;
    if (W.stap(dt, rustig)) door = 'rustig';
    // Het zonlicht komt op en verdwijnt samen met de overgang tussen dag en nacht.
    const wil = verhaal.dataset.licht === 'dag' ? 1 : 0;
    if (zonAan !== wil) { zonAan = rustig ? wil : wil > zonAan ? Math.min(1, zonAan + dt * 1.4) : Math.max(0, zonAan - dt * 2.4); door = true; }
    L.zon = null;
    if (zonAan > 0) {
      const [x, y, z] = zonnestand(d.dagen.lente.datum, zonUur), laag = Math.max(.2, z), f = Math.sqrt((1 - laag * laag) / (x * x + y * y));
      // Op de kaarten met een legenda blijft de schaduw licht, zodat de kleuren goed te lezen zijn.
      L.zon = [x * f, y * f, laag, zonAan * (scene > 3 ? .4 : 1) * Math.max(0, Math.min(1, z * 9 + .3))];
    }
    if (speelt !== false) {
      q = Math.min(speelt, q + (vorig ? Math.min(60, t - vorig) : 0) * (dag === 2 ? zelf ? .014 : .0062 : .0085)); vorig = t;
      uur(q); door = true;
      if (q >= speelt) stop();
    }
    // Van dichtbij schuift de camera langzaam om de molens heen.
    if (scene === 3 && !rustig && !pak && !L.camVan && zweef > 0) { const s = dt * Math.min(.022, zweef); L.cam.draai += s; zweef -= s; wijs(); door = true; }
    if (scene === 6 && !rustig) { boog = (t / 2600) % 1; door = true; }
    return door;
  };

  const kleurPer = (f, h) => { for (let i = 0; i < n; i++) { const c = f(m.eerste + i); kl.set(c, i * 3); ho[i] = h(m.eerste + i); } L.zet(kl, ho, 1100, .5); };
  const heel = [300, 0, 9900, 10083];
  /** Op een smal scherm ligt de kaart tussen de klok of legenda bovenaan en het tekstvak onderaan. */
  function ruimteSmal() {
    const hs = $(`.hs[data-stap="${Math.max(0, scene)}"]`, verhaal), vak = scene > 3 ? leg : klok;
    const onder = hs.firstElementChild.offsetHeight + 24 + (scene > 0 ? 0 : Math.max(0, L.h - hs.offsetHeight));
    return { l: 0, r: 0, o: Math.min(onder, L.h * .52), b: Math.min(vak.offsetHeight + 24, L.h * .3) };
  }
  function beeld(kantel, draai, duur = 1500, vak = heel) {
    // Rechtsonder staat de klok of de legenda: schuif de kaart daarvoor iets omhoog.
    L.uitsnede = smal() ? ruimteSmal() : { l: Math.min(560, L.b * .45), r: 30, o: Math.min((scene > 3 ? leg : klok).offsetHeight + 30, L.h * .21), b: 70 };
    L.naarVak(vak, duur, { kantel, draai });
  }
  function hoogste(dagNr, r, half, aantal, hoogte) {
    const kw = d.kw(dagNr, r, half);
    return [...kw].map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]).slice(0, aantal).map(([v, i]) => { const g = m.buurt(i); return { x: g.x, y: g.y, z: .62 * v / hoogte, t: g.naam.replace('Verspreide huizen ', 'Rond '), s: nl(v / 1000, 1) + ' MW' }; });
  }

  const SCENES = [
    () => { dag = richting = 0; licht('nacht'); lijn(); klok.hidden = false; leg.hidden = true; beeld(.99, -.32, 0); speel(20, 71); },
    () => { dag = richting = 0; licht('nacht'); lijn(); klok.hidden = false; leg.hidden = true; stop(); q = 71; uur(71, 700); beeld(.93, -.5, 1800); labels = hoogste(0, 0, 35, 3, top[0]); },
    () => { dag = richting = 1; licht('dag'); lijn(); klok.hidden = false; leg.hidden = true; beeld(.93, .12, 1800); uur(24, 700); setTimeout(() => scene === 2 && speel(24, 54), rustig ? 0 : 700); labels = hoogste(1, 1, 27, 3, top[1]); },
    () => { stop(); dag = 2; richting = 1; zelf = false; licht('nacht'); lijn(); klok.hidden = false; leg.hidden = true; zweef = .3; beeld(1.1, .22, 2600, smal() ? [7000, 1500, 9300, 5400] : [7350, 2350, 9750, 5300]); uur(0, 900); setTimeout(() => scene === 3 && !zelf && speel(0, 95), rustig ? 0 : 1300); },
    () => { stop(); zonUur = 16; licht('dag'); klok.hidden = true;
      legenda('Ruimte op het net voor extra afname', [['var(--s0)', 'ruimte'], ['var(--s1)', 'beperkte ruimte'], ['var(--s2)', 'in onderzoek, met wachtrij'], ['var(--s3)', 'tekort, met wachtrij']]);
      kleurPer(i => STATUS[m.waarde('naf', i)] || DAG.grond, i => .012 + (m.waarde('naf', i) || 0) * .035); beeld(.72, .05, 1500); },
    () => { zonUur = 16; licht('dag'); klok.hidden = true;
      legenda('Woningen in plannen, per buurt', [['var(--vraag)', 'veel woningen in plannen'], ['var(--op3)', 'geen of weinig']]);
      const mx = Math.max(...[...Array(n).keys()].map(i => m.waarde('wbn', m.eerste + i))); kleurPer(i => { const t = Math.pow((m.waarde('wbn', i) || 0) / mx, .45); return DAG.grond.map((g, c) => mix(g, [.36, .2, .78][c], t)); }, i => .004 + .42 * (m.waarde('wbn', i) || 0) / mx); beeld(.86, -.12, 1500); },
    () => { licht('nacht'); klok.hidden = true;
      legenda('Overschot dat een buurt verderop kan gebruiken', [['#e9b13d', 'hier is stroom over'], ['#a78af7', 'hier is die nodig']]);
      const mx = Math.log1p(Math.max(...[...Array(n).keys()].map(i => m.waarde('over', m.eerste + i) || 0))); kleurPer(i => { const o = Math.log1p(m.waarde('over', i) || 0) / mx, t = Math.max(0, o * 1.9 - .95); return NACHT.grond.map((g, c) => mix(g, [.86, .6, .12][c], t * .55)); }, () => .003); beeld(.9, .12, 1500); },
  ];
  function licht(s) {
    verhaal.dataset.licht = s; const P = s === 'nacht' ? NACHT : DAG;
    L.lijnKleur = P.lijn; L.lijnSterk = P.sterk; labels = []; tik = null;
    W.kleur = s === 'dag' ? [.3, .2, .36] : [.93, .9, .96]; W.sliert = [.72, .84, 1]; W.groeiDoel = scene < 4 ? 1 : 0; W.sterkDoel = scene === 3 ? .8 : 0;
    if (scene >= 0 && verhaal.getBoundingClientRect().bottom > 80) document.querySelector('.kop').classList.toggle('nacht', s === 'nacht');
  }
  function legenda(titel, r) { leg.hidden = false; zet(leg, html`<b>${titel}</b><ul>${r.map(([k, t]) => html`<li><i style="background:${k}"></i>${t}</li>`)}</ul>`); }

  L.tekenLagen = (c, l) => {
    const namen = tik ? [tik] : speelt === false && scene < 3 ? labels : [];
    if (namen.length) {
      c.font = '600 13px Archivo, sans-serif'; c.textBaseline = 'middle';
      const nacht = verhaal.dataset.licht === 'nacht', geweest = [];
      for (const p of namen) {
        const [x, y] = l.punt(p.x, p.y, p.b == null ? p.z : l.nu[p.b * 4 + 3]), b = Math.max(c.measureText(p.t).width, c.measureText(p.s).width), yy = y - 34;
        const tx = p.b == null ? x : Math.max(8, Math.min(x, l.b - b - 10)), vak = [tx - 4, yy - 20, tx + b + 4, yy + 18];
        if (geweest.some(g => vak[0] < g[2] && vak[2] > g[0] && vak[1] < g[3] && vak[3] > g[1]) || (p.b == null && x + b > l.b - 8)) continue;
        geweest.push(vak);
        c.strokeStyle = nacht ? '#ffffff80' : '#21142a80'; c.lineWidth = 1; c.beginPath(); c.moveTo(x, y); c.lineTo(x, yy + 14); c.stroke();
        c.fillStyle = nacht ? '#fff' : '#21142a'; c.strokeStyle = nacht ? '#170b1e' : '#e6e9f2'; c.lineWidth = 4; c.lineJoin = 'round';
        c.font = '600 13px Archivo, sans-serif'; c.strokeText(p.t, tx, yy - 8); c.fillText(p.t, tx, yy - 8); c.font = '400 12px Archivo, sans-serif'; c.strokeText(p.s, tx, yy + 7); c.fillText(p.s, tx, yy + 7);
      }
    }
    if (scene === 6) {
      const mx = stroken[0][2];
      stroken.forEach(([, , mwh, km, a, b], i) => {
        const w = Math.sqrt(mwh / mx), h = .02 + km * .009, st = 18, p = t => l.punt(mix(a[0], b[0], t), mix(a[1], b[1], t), .004 + h * 4 * t * (1 - t));
        for (let s = 0; s < st; s++) { const t = s / st, A = p(t), B = p((s + 1) / st); c.strokeStyle = `rgba(${Math.round(mix(233, 167, t))},${Math.round(mix(177, 138, t))},${Math.round(mix(61, 247, t))},${.25 + .55 * w})`; c.lineWidth = .8 + 3.4 * w; c.lineCap = 'round'; c.beginPath(); c.moveTo(...A); c.lineTo(...B); c.stroke(); }
        if (!rustig) { const [x, y] = p((boog + i * .137) % 1); c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, 1 + 1.7 * w, 0, 7); c.fill(); }
      });
    }
  };

  /** Wat het blok van deze buurt nu betekent, voor het naamkaartje na een tik. */
  function uitleg(b) {
    const i = m.eerste + b, a = Math.min(47, Math.floor(q / 2));
    if (scene < 3) return nl(d.kw(dag, richting, a)[b] / 1000, 1) + (richting ? ' MW teruglevering' : ' MW afname');
    if (scene === 3) return nl(stroom.buurt(b, W.ms), 1) + ' MW wind';
    if (scene === 4) return ['ruimte', 'beperkte ruimte', 'in onderzoek, wachtrij', 'tekort, wachtrij'][m.waarde('naf', i)] || 'niet bekend';
    if (scene === 5) return nl(m.waarde('wbn', i) || 0) + ' woningen in plannen';
    return energie(m.waarde('over', i) || 0) + ' over per jaar';
  }
  // Opzij slepen draait de kaart, tikken noemt de buurt. Omhoog en omlaag vegen blijft gewoon scrollen.
  const vak = L.el;
  vak.addEventListener('pointerdown', e => { if (e.button) return; pak = { id: e.pointerId, x: e.clientX, y: e.clientY, draai: L.cam.draai, los: false }; zweef = 0; });
  vak.addEventListener('pointermove', e => {
    if (!pak || e.pointerId !== pak.id) return;
    const dx = e.clientX - pak.x;
    if (!pak.los && Math.abs(dx) < 7) return;
    if (!pak.los) { pak.los = true; vak.setPointerCapture(e.pointerId); vak.classList.add('sleept'); }
    L.camera({ draai: pak.draai + dx * .006 }, 0); wijs();
  });
  const los = e => {
    if (!pak || e.pointerId !== pak.id) return;
    const was = pak; pak = null; vak.classList.remove('sleept');
    if (e.type !== 'pointerup' || was.los || Math.hypot(e.clientX - was.x, e.clientY - was.y) > 9) return;
    const v = vak.getBoundingClientRect(), b = L.kies(e.clientX - v.left, e.clientY - v.top);
    if (b < 0 || tik?.b === b) tik = null; else { const g = m.buurt(b); tik = { b, x: g.x, y: g.y, t: g.naam, get s() { return uitleg(b); } }; }
    L.vraag();
  };
  vak.addEventListener('pointerup', los); vak.addEventListener('pointercancel', los);

  schuif.addEventListener('input', () => { stop(); labels = []; q = +schuif.value; uur(q); });
  K('speel').addEventListener('click', () => { if (speelt !== false) stop(); else speel(q >= 94 ? 0 : q, 95); });
  $('.klok-keuze', klok).addEventListener('click', e => {
    const b = e.target.closest('[data-wind]'); if (!b || (b.dataset.wind === 'zelf') === zelf) return;
    const ms = W.ms; stop(); zelf = !zelf; lijn();
    if (zelf) { q = Math.max(24, ms / stroom.hoogste * 95); uur(q, 300); } else speel(0, 95);
  });
  const kijk = new IntersectionObserver(l => { for (const e of l) if (e.isIntersecting) { const s = +e.target.dataset.stap; if (s !== scene) { scene = s; SCENES[s](); $$('.hs', verhaal).forEach(h => h.classList.toggle('nu', h === e.target)); } } }, { rootMargin: '-50% 0px -50% 0px' });
  $$('.hs', verhaal).forEach(h => kijk.observe(h));
  const einde = new IntersectionObserver(([e]) => { const kop = document.querySelector('.kop'); if (!e.isIntersecting && e.boundingClientRect.top < 0) kop.classList.remove('nacht'); else kop.classList.toggle('nacht', verhaal.dataset.licht === 'nacht'); }, { rootMargin: '0px 0px -92% 0px' });
  einde.observe(verhaal);
  let breed = L.b;
  L.herpas = () => { if (scene >= 0 && Math.abs(L.b - breed) > 40) { breed = L.b; const c = L.camNaar || L.cam; beeld(c.kantel, c.draai, 0); } };
  return () => { kijk.disconnect(); einde.disconnect(); };
}
