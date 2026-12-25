/** Van nu naar 2050: de energiestromen en de negen vaste indicatoren uit de landelijke handreiking. */
import { html, zet, $, nl, icoon, begrip, datum } from '../kern/basis.js';
import { json } from '../kern/data.js';
import { JAREN, PJ_TWH, SOORT } from '../kern/etm.js';
import { SECTOREN, DRAGERS, OPWEK, KLEUR, BRONCODE } from '../inhoud/etm.js';
import { DIEPER, diepId } from '../inhoud/dieper.js';
import { jaarbalken, netbalken } from './beelden.js';
import { VROEGER, EIGEN_SCHAAL, KOP, zeker } from '../inhoud/vroeger.js';
import { Stroombeeld, stroomtabel } from './stroombeeld.js';
import { Eeuwen, jaarblok, eeuwbeeld, jarenlijst, pj as pjKlein } from './vroeger.js';
import { adres, naarEtm } from '../paginas/vooruit.js';

const pj = v => nl(v, v < 10 ? 1 : 0), twh = v => nl(v * PJ_TWH, v * PJ_TWH < 10 ? 1 : 0), pct = v => nl(v * 100) + '%';

export async function maak(el, etm, s) {
  const [stromen, schuifjes, eeuwen] = await Promise.all([json('etm/stromen'), json('etm/schuifjes'), Eeuwen.laad()]);
  zet(el, html`<section class="stroomvak kaartje"><div class="stroomkop"><div><h2>Waar de energie vandaan komt en waar die heen gaat</h2><p class="stil middel" data-v="kop"></p></div><div class="speler"><span class="jaartal getal" aria-hidden="true"></span><button type="button" class="knop stil2 klein2" data-speel>${icoon('speel')} Speel af</button></div></div>
      <div class="schaalvak" data-v="schaal" hidden></div><div class="stroombeeld"></div><div data-v="geen" hidden></div><div data-v="feiten"></div><details class="uitklap" data-v="tabelvak"><summary>Alle stromen in een tabel</summary><div class="schuif" data-v="tabel"></div></details></section>
    <section class="sectie" id="eeuwen" data-v="eeuwen"></section>
    <section class="sectie" id="indicatoren"><header><h2>De negen vaste indicatoren</h2><p>De landelijke handreiking vraagt van elk energiebeeld dezelfde negen cijfers, zodat je regio’s kunt vergelijken. Klik op een sector, een energiebron of een deel van het net voor de opbouw, de uitleg en wat je eraan kunt veranderen.</p></header><div class="indicatoren"></div>
      <p class="klein stiller" style="margin-top:16px">Hoe het ETM elk cijfer uitrekent, staat open op GitHub: <a href="${BRONCODE.vragen}" rel="noopener">de vragen aan het model</a> en <a href="${BRONCODE.start}" rel="noopener">de startwaarden per regio</a>.</p></section>
    <section class="sectie" id="lezen"><header><h2>Zo lees je deze cijfers</h2></header><div data-v="uitleg"></div></section>`);
  const V = k => $(`[data-v=${k}]`, el), beeld = new Stroombeeld($('.stroombeeld', el), k => meer(k)), jaartal = $('.jaartal', el), speel = $('[data-speel]', el);
  const wijsEeuw = eeuwbeeld(V('eeuwen'), eeuwen);
  let vorig = null, klok = [], paneel = null, waar = false;          // waar: ook de oude jaren op de schaal van nu
  /** Het adres van het paneel met meer over een sector, bron of net. */
  const meer = k => diepId(k) ? adres('nu', vorig?.id, vorig?.j, diepId(k)) : null;
  async function kijk(st, vanHier) {
    if (!st.kijk && !paneel) return;
    paneel ||= import('./dieper.js').then(m => new m.Dieper(el, etm));
    (await paneel).volg(DIEPER[st.kijk] ? st : { ...st, kijk: null }, vanHier);
  }
  const stop = () => { klok.forEach(clearTimeout); klok = []; speel.disabled = false; };

  const jaren = st => st.id === 'drenthe' ? jarenlijst(st.alle) : JAREN;
  const lijst = (st, j) => VROEGER.includes(j) ? eeuwen.lijst(j) : stromen[st.g][SOORT[j]];
  const bruto = l => l.filter(([a]) => !['stroom', 'net', 'h2'].includes(a)).reduce((t, x) => t + x[2], 0);
  function stroom(st, j, duur) {
    const klein = j <= EIGEN_SCHAAL, eigen = klein && !waar, l = lijst(st, j), top = eigen ? bruto(l) : Math.max(...jaren(st).map(x => bruto(lijst(st, x))));
    jaartal.textContent = j;
    V('schaal').hidden = !klein;
    if (klein) zet(V('schaal'), html`<p><b>${pjKlein(eeuwen.tot(j))} PJ</b>, ${nl(eeuwen.tot(j) / eeuwen.tot(2023) * 100, 1)}% van het gebruik in 2023</p><span class="schaalbalk" aria-hidden="true"><i style="width:${eeuwen.tot(j) / eeuwen.tot(2023) * 100}%"></i></span><button type="button" class="knop stil2 klein2" data-waar aria-pressed="${waar}">${waar ? 'Vul het beeld' : 'Op de schaal van nu'}</button>`);
    if (st.id === 'drenthe') { zet(V('kop'), html`<b>${KOP[j]}.</b> Links de bronnen, rechts waar het voor nodig is, in petajoule per jaar. ${VROEGER.includes(j) ? zeker(eeuwen.vroeger[j].marge) + '.' : 'Klik op een naam voor meer.'}${JAREN.includes(j) ? ' Stroom van buiten en naar buiten zijn per uur geteld: ’s nachts en in de winter komt er stroom binnen, op zonnige uren gaat er stroom weg.' : ''}`); wijsEeuw(j, jaren(st)); }
    beeld.zet(l, top, `Energiestromen in ${st.naam} in ${j}. De tabel hieronder noemt alle waarden.`, duur, { open: !VROEGER.includes(j), ...(eigen ? { plaatsen: 5 } : {}) });
  }
  function werkBij(st) {
    const eerst = vorig; vorig = st;
    kijk(st, !!eerst && !eerst.kijk);
    if (eerst && eerst.g === st.g && eerst.j === st.j && eerst.alle === st.alle) return;     // alleen het paneel ging open of dicht
    stop();
    const heeft = !!stromen[st.g];
    for (const k of ['.stroombeeld', '.speler', '[data-v=tabelvak]']) $(k, el).hidden = !heeft;
    V('geen').hidden = heeft; V('eeuwen').hidden = st.id !== 'drenthe'; V('schaal').hidden = true;
    if (heeft) {
      zet(V('kop'), html`${st.naam}, in petajoule per jaar. Links de bronnen, rechts waar het voor nodig is. Wijs een baan aan voor het getal, of klik op een naam voor meer.`);
      if (eerst?.g !== st.g) { stroom(st, 2023, 0); if (st.j !== 2023) klok.push(setTimeout(() => stroom(st, st.j, 1600), 900)); } else stroom(st, st.j, 1200);
      zet(V('tabel'), html`<table><thead><tr><th scope="col">Van</th><th scope="col">Naar</th>${jaren(st).map(j => html`<th scope="col" class="r">${j}</th>`)}</tr></thead><tbody>${stroomtabel(jaren(st).map(j => lijst(st, j))).map(([a, b, w]) => html`<tr><td>${a}</td><td>${b}</td>${w.map(v => html`<td class="r">${v ? nl(v, v < .1 ? 2 : 1) : '–'}</td>`)}</tr>`)}</tbody></table>`);
    } else {
      zet(V('kop'), html`Heel Nederland`);
      zet(V('geen'), html`<p class="stil" style="padding:8px 0 20px">Voor Nederland tekenen we de stromen niet: raffinaderijen, chemie en brandstof voor schepen en vliegtuigen maken het beeld zo groot dat de rest wegvalt. De cijfers per sector en per bron staan hieronder.</p>`);
    }
    if (VROEGER.includes(st.j)) zet(V('feiten'), jaarblok(eeuwen, st.j)); else feiten(st);
    indicatoren({ ...st, j: JAREN.includes(st.j) ? st.j : 2050 }); zet(V('uitleg'), uitleg(etm, st, schuifjes));
  }
  function feiten({ g, j }) {
    const w = (k, jaar = j) => etm.w(k, g, jaar), som = (d, jaar = j) => etm.som(d, g, jaar), kaal = j === 2023;
    const bron = (...n) => jaar => stromen[g] ? stromen[g][SOORT[jaar]].filter(x => n.includes(x[0])).reduce((t, x) => t + x[2], 0) : etm.som(['drager.natural_gas_and_derivatives', 'drager.oil_and_derivatives', 'drager.coal_and_derivatives'], g, jaar), fossiel = bron('gas', 'olie'), eigen = ['stroomaanbod.solar_pv_roof', 'stroomaanbod.solar_pv_on_land', 'stroomaanbod.wind_onshore'];
    const rij = (naam, straks, nu, eenheid, k) => html`<div><dt><a href="${meer(k)}">${naam}</a></dt><dd class="getal">${straks} <small>${eenheid}</small></dd>${kaal ? '' : html`<dd class="klein stil">was ${nu}</dd>`}</div>`;
    zet(V('feiten'), html`<dl class="feiten vier">${rij('Aardgas en olie', pj(fossiel(j)), pj(fossiel(2023)), 'PJ', 'olie')}${rij('Stroomgebruik', twh(w('drager.electricity')), twh(w('drager.electricity', 2023)), 'TWh', 'stroom')}${rij('Eigen zon en wind op land', twh(som(eigen)), twh(som(eigen, 2023)), 'TWh', 'zon')}${rij('Energie van buiten', pct(w('dashboard.import')), pct(w('dashboard.import', 2023)), '', 'invoer')}</dl>`);
  }

  function indicatoren({ g, j, naam }) {
    const delen = (l, k = KLEUR) => jaar => etm.delen(l, g, jaar).map(d => ({ ...d, kleur: k(d.k) }));
    const b = JAREN.map(x => etm.balans[g][SOORT[x]]), energie = etm.w('dashboard.energiegebruik', g, j) / etm.w('dashboard.energiegebruik', g, 2023) - 1, imp = JAREN.map(x => etm.w('dashboard.import', g, x));
    zet($('.indicatoren', el), html`
      ${kaart('1, 2 en 6', 'Energievraag per sector', jaarbalken(delen(SECTOREN, k => KLEUR('s-' + k)), j, 'PJ', 1, true, JAREN, meer), j === 2023 ? '' : html`Met verlies en omzetting mee is er in ${j} ${nl(Math.abs(energie) * 100)}% ${energie < 0 ? 'minder' : 'meer'} energie nodig dan in 2023.`)}
      ${kaart('3', 'Energievraag per drager', jaarbalken(delen(DRAGERS), j, 'PJ', 1, true, JAREN, meer), html`Gas uit het net is in 2023 aardgas en in 2050 vooral groen gas.`)}
      ${kaart('4 en 5', 'Stroom die hier wordt opgewekt', jaarbalken(delen(OPWEK), j, 'TWh', PJ_TWH, true, JAREN, meer), dubbel(etm, g))}
      ${kaart('7 en 8', 'Van buiten nodig', html`<table class="kaal"><thead><tr><td></td>${JAREN.map(x => html`<th scope="col" class="${x === j ? 'nu' : ''}">${x}</th>`)}</tr></thead><tbody>
        ${[['Energie van buiten', imp.map(v => v < 0 ? 'levert ' + pct(-v) : pct(v)), 'invoer'], ['Uren met stroom te kort', b.map(x => nl(x[1])), 'invoer'], ['Uren met stroom over', b.map(x => nl(x[0])), 'uitvoer'], ['Langste tekort, in dagen', b.map(x => nl(x[4] / 24, x[4] < 240 ? 1 : 0)), 'invoer']].map(([t, w, k]) => html`<tr><th scope="row"><a href="${meer(k)}">${t}</a></th>${w.map((v, i) => html`<td class="${JAREN[i] === j ? 'nu' : ''}">${v}</td>`)}</tr>`)}</tbody></table>`,
    html`Een jaar heeft 8.760 uur. <a href="#vooruit/uren${g === 'PV22' ? '' : '?g=' + naam.toLowerCase()}">Bekijk elk uur van het jaar</a>`)}
      ${kaart('9', 'Wat het net moet aankunnen', netbalken(etm, g, j, true, meer), html`${dubbel(etm, g) ? 'De pieken van 2023 zijn waarschijnlijk te hoog, want zonneparken tellen in dat jaar dubbel. ' : ''}Het ETM rekent met één net voor heel ${naam}. Waar het plaatselijk knelt, zie je bij <a href="#thema/net">Net</a>.`)}`);
  }
  el.addEventListener('click', e => { const d = e.target.closest('[data-naar]'); if (d) location.hash = d.dataset.naar; });
  el.addEventListener('click', e => { if (!e.target.closest('[data-waar]')) return; waar = !waar; stroom(vorig, +jaartal.textContent, 900); $('[data-waar]', el).focus(); });
  speel.onclick = () => {
    stop(); const st = vorig, l = jaren(st), stap = l.length > 3 ? 2300 : 2600; speel.disabled = true; stroom(st, l[0], 900);
    l.slice(1).forEach((j, i) => klok.push(setTimeout(() => stroom(st, j, 1500), 1700 + i * stap)));
    klok.push(setTimeout(() => { stop(); if (st.j !== 2050) stroom(st, st.j, 1200); }, 1700 + (l.length - 1) * stap + 1200));
  };
  werkBij(s);
  return { werkBij, weg: () => { stop(); beeld.weg(); paneel?.then(p => p.weg()); } };
}

const kaart = (nr, titel, inhoud, onder) => html`<article class="kaartje"><p class="nrs">Indicator ${nr}</p><h3>${titel}</h3>${inhoud}${onder ? html`<p class="klein stil onder">${onder}</p>` : ''}</article>`;

/** In de startcijfers van de provincies zitten zonneparken twee keer. */
function dubbel(etm, g) {
  const model = etm.som(['stroomaanbod.solar_pv_roof', 'stroomaanbod.solar_pv_on_land'], g, 2023), cbs = etm.gemeten[g]?.zon;
  return cbs && model > cbs * 1.1 ? html`Let op bij 2023: zonneparken tellen in het startjaar dubbel. Het ETM rekent met ${nl(model * PJ_TWH, 2)} TWh zonnestroom, het CBS telde er ${nl(cbs * PJ_TWH, 2)}.` : '';
}

function uitleg(etm, { g, naam }, schuifjes) {
  const S = Object.fromEntries(schuifjes.map(x => [x.id, x.w[g]])), paar = (...ids) => [2, 4].map(i => ids.reduce((t, id) => t + (S[id]?.[i] ?? 0), 0)), w = (k, d = 1) => [false, true].map(v => (etm.w(k, g, 2050, v) || 0) * d);
  const rijen = g === 'NL' ? [] : [
    ['Wind op land', paar('capacity_of_energy_power_wind_turbine_inland', 'capacity_of_energy_battery_wind_turbine_inland'), 'MW'],
    ['Zon op land', paar('capacity_of_energy_power_solar_pv_solar_radiation', 'capacity_of_energy_battery_solar_pv_solar_radiation'), 'MW'],
    ['Woningen op een warmtenet', paar('households_heater_district_heating_mt_steam_hot_water_share', 'households_heater_district_heating_lt_steam_hot_water_share'), '%'],
    ['Stroomgebruik', w('drager.electricity', PJ_TWH), 'TWh'], ['Energie van buiten', w('dashboard.import', 100), '%'], ['Hoogste piek op hoogspanning', w('net.hv_net_piek'), 'MW'],
  ];
  return html`<details class="uitklap"><summary>Wat is Koersvaste Middenweg?</summary><div><p>Een van de vier landelijke scenario’s die Netbeheer Nederland in 2025 maakte. Het landelijke ondersteuningsprogramma neemt dit scenario als vertrekpunt voor alle energiebeelden. De landelijke uitkomst is verdeeld over de provincies: woningen naar inwoners, zon en wind naar bestaande plannen en beschikbare grond, batterijen naar aanvragen bij de netbeheerder.</p><p>Het is een beeld van hoe het kan gaan en geen voorspelling of besluit. In januari 2027 komt de basisset voor de energiebeelden. Daarna past Drenthe aan wat hier niet klopt; bij <a href="#vooruit/uitgangspunten">Uitgangspunten</a> kun je dat voorbereiden.</p></div></details>
    ${rijen.length ? html`<details class="uitklap" id="modelversies"><summary>Waarom geeft het ETM soms een ander getal?</summary><div><p>Er zijn twee versies van het model. De ene verandert elke maand en rekent met startcijfers uit 2023. De andere staat vast sinds januari 2025 en rekent met 2019. Dezelfde provinciale scenario’s staan in allebei, maar voor 2050 lopen ze uiteen. Deze site gebruikt de maandelijkse versie. Vraag het ondersteuningsprogramma met welke versie de basisset wordt gemaakt.</p>
      <div class="schuif" style="margin-top:14px"><table><thead><tr><th scope="col">${naam} in 2050</th><th scope="col" class="r">Maandelijkse versie</th><th scope="col" class="r">Vaste versie</th></tr></thead><tbody>${rijen.map(([t, [a, b], e]) => html`<tr><td>${t}</td>${[a, b].map(v => html`<td class="r">${nl(v, v < 10 ? 1 : 0)}${e === '%' ? '%' : ' ' + e}</td>`)}</tr>`)}</tbody></table></div></div></details>` : ''}
    <details class="uitklap"><summary>Hoe goed kloppen de startcijfers?</summary><div><p>Een deel is gemeten, een deel is geschat uit landelijke gemiddelden. Voor zonnestroom gaat het mis: ${dubbel(etm, 'PV22')} Voor 2040 en 2050 maakt dat niet uit, want dan vult het scenario een eigen aantal in. Een vergelijking met de meting staat per gemeente bij <a href="#vooruit/uitgangspunten?naar=basis">Klopt de basis?</a></p></div></details>
    <div class="knoppen" style="margin-top:22px">${naarEtm(etm, g, 2050)}<a class="knop stil2 klein2" href="${BRONCODE.uitleg}" rel="noopener">Uitleg van het model</a></div>
    <p class="bronregel">Eén petajoule (${begrip('pj', 'PJ')}) is 278 miljoen kilowattuur. Bron: <a href="#bronnen?b=etm-km">Koersvaste Middenweg</a> en <a href="#bronnen?b=etm">Energietransitiemodel</a>, opgehaald op ${datum(etm.opgehaald)}.</p>`;
}
