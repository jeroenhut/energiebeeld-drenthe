/** Uitgangspunten: per schuifje wat het landelijke scenario aanneemt, wat er lokaal bekend is en wat jullie kiezen. Met doorrekenen in het ETM. */
import { html, zet, $, $$, nl, nlv, icoon, opsom, bewaarAls } from '../kern/basis.js';
import { json } from '../kern/data.js';
import { balken } from '../kern/grafiek.js';
import { PJ_TWH } from '../kern/etm.js';
import { THEMA } from '../inhoud/themas.js';
import { tipVoor, BRONCODE } from '../inhoud/etm.js';
import { oordeel, WAARDOOR, startAdres } from '../inhoud/startcijfers.js';
import { bronregel } from '../paginas/bronnen.js';
import { Aannames, SCENARIO, BASIS, VERDER, vulAan, schaalWarmte, GroepFout } from './aannames.js';
import { reken, RekenFout } from './rekenaar.js';

const DR = 'PV22', BUREN = [['PV20', 'Groningen'], ['PV21', 'Friesland'], ['PV23', 'Overijssel']], INWONERS = 'households_number_of_inhabitants';
const SOORT = {
  ja: ['Nalopen', 'De landelijke handreiking vraagt om deze schuifjes na te lopen. Pas ze aan als er betere informatie is.'],
  optie: ['Optioneel', 'Deze schuifjes hoef je alleen aan te passen als daar een reden voor is.'],
  landelijk: ['Landelijk vast', 'Deze waarden zijn voor elk energiebeeld gelijk. Daardoor kun je de energiebeelden van alle provincies bij elkaar optellen.'],
};
const THEMAS = ['wonen', 'warmte', 'werken', 'vervoer', 'opwek', 'flex', 'net', 'ruimte'];
const GROEP = { heating_households: 'verwarming van woningen', heating_buildings: 'verwarming van gebouwen', households_new_residences: 'soorten nieuwbouw', electric_cars_charging_profile: 'manieren van laden', agri_heat: 'warmte voor de landbouw' };
/** Wat we na het doorrekenen laten zien: naam, cijfers uit data/etm/kern.json, factor, eenheid, decimalen. */
export const UITKOMST = [
  ['Stroomvraag', ['drager.electricity'], PJ_TWH, 'TWh', 1], ['Gas uit het net', ['drager.natural_gas_and_derivatives'], 1, 'PJ', 1], ['Zonnestroom', ['stroomaanbod.solar_pv_roof', 'stroomaanbod.solar_pv_on_land'], PJ_TWH, 'TWh', 1],
  ['Windstroom', ['stroomaanbod.wind_onshore'], PJ_TWH, 'TWh', 1], ['Energie van buiten', ['dashboard.import'], 100, '%', 0], ['Hernieuwbaar', ['dashboard.hernieuwbaar'], 100, '%', 0],
  ['Piek laagspanning', ['net.lv_net_piek'], 1, 'MW', 0], ['Piek middenspanning', ['net.mv_net_piek'], 1, 'MW', 0], ['Piek hoogspanning', ['net.hv_net_piek'], 1, 'MW', 0],
];

const eenheid = x => ({ mln: 'inwoners', '#': '', hours: 'uur' })[x.eenheid] ?? x.eenheid;
/** Inwoners staan in het ETM in miljoenen; de lezer ziet gewoon het aantal. */
const maal = x => x.eenheid === 'mln' ? 1e6 : 1;
export const toonWaarde = (x, v) => v == null ? '–' : maal(x) > 1 || x.eenheid === '#' ? nl(v * maal(x)) : nlv(v) + (x.eenheid === '%' ? '%' : '');
const metEenheid = (x, v) => toonWaarde(x, v) + (x.eenheid === '%' || !eenheid(x) ? '' : ' ' + eenheid(x));

export async function maak(el, etm, s) {
  const [schuifjes, groepen, netten, start, gebied] = await Promise.all([json('etm/schuifjes'), json('etm/groepen'), json('etm/warmtenetten'), json('etm/start'), json('gebied')]);
  const bij = new Map(schuifjes.map(x => [x.id, x])), a = new Aannames(), st = { soort: 'ja', bezig: null, melding: '', jaar: 2050, meet: 'zon', open: new Set() };
  const naloop = schuifjes.filter(x => x.soort === 'ja'), lokaleCijfers = schuifjes.filter(x => x.soort !== 'landelijk' && VERDER.some(j => x.lokaal?.w?.['km' + (j - 2000)] != null));
  const namen = Object.fromEntries(gebied.gebieden.map(([id, naam]) => [id, naam]));

  zet(el, html`<section id="aannames"><h2>Welke aannames passen bij Drenthe?</h2>
      <p class="breedtekst">Het ETM heeft 1.254 schuifjes. In het landelijke scenario staan ze allemaal al ergens op, vaak door de landelijke groei over de provincies te verdelen. Voor het energiebeeld leg je per schuifje vast of die aanname hier klopt, en zo niet, welke waarde beter is en waarom. In januari 2027 komt de landelijke basisset; tot dan zijn dit voorlopige cijfers.</p>
      <div class="aannames"><div class="alijst"><div class="tabs" role="group" aria-label="Welke schuifjes">${Object.entries(SOORT).map(([k, [naam]]) => html`<button type="button" data-soort="${k}">${naam} (${schuifjes.filter(x => x.soort === k).length})</button>`)}</div><div data-laat="lijst"></div></div>
        <aside class="kaartje apaneel" aria-label="Jullie scenario" data-laat="paneel"></aside></div></section>
    <section id="basis" class="basis"></section>`);
  const V = n => $(`[data-laat=${n}]`, el);

  function lijst() {
    $$('[data-soort]', el).forEach(b => b.setAttribute('aria-pressed', b.dataset.soort === st.soort));
    const l = schuifjes.filter(x => x.soort === st.soort);
    zet(V('lijst'), html`<p class="stil auitleg">${SOORT[st.soort][1]}</p>${THEMAS.map(t => [t, l.filter(x => x.thema === t)]).filter(([, r]) => r.length).map(([t, r]) => html`<div class="agroep" id="a-${t}"><div class="akop"><h3>${icoon(THEMA[t].icoon)}${THEMA[t].naam}</h3><span aria-hidden="true">2023</span><span aria-hidden="true">2040</span><span aria-hidden="true">2050</span></div>
      ${r.map(x => html`<details class="aanname" id="s-${x.id}" data-id="${x.id}"><summary>${kop(x)}</summary><div></div></details>`)}</div>`)}`);
    for (const id of st.open) { const d = $(`[data-id="${id}"]`, el); if (d) d.open = true; }
  }
  function kop(x) {
    const p = a.van(x.id), w = x.w[DR], eigen = p?.keuze === 'eigen' ? p.w2050 ?? p.w2040 : null;
    return html`<span class="anaam">${x.toon}</span>${['2023', '2040', '2050'].map((j, i) => html`<span class="awaarde j${j}"><span class="vh">${j}: </span>${toonWaarde(x, w[i])}</span>`)}
      <span class="astand">${eigen != null ? html`<b>eigen waarde ${toonWaarde(x, eigen)}</b>` : p ? html`<b>aanname gehouden</b>` : x.lokaal?.w ? 'lokaal cijfer bekend' : x.lokaal ? 'lokaal iets bekend' : ''}</span>`;
  }

  /* ---------- een geopend schuifje ---------- */
  function vul(d) {
    const x = bij.get(d.dataset.id), p = a.van(x.id) || {}, w = x.w[DR], L = x.lokaal?.w || {}, S = maal(x), tip = tipVoor(x.id);
    const vast = w[4] != null && Math.abs(w[4] - w[2]) > .02 * Math.max(Math.abs(w[2]), .01), T = v => ({ v: v * S, tekst: toonWaarde(x, v) });
    const rijen = [['2023 in het ETM', w[0]], L.nu != null && ['Nu, gemeten', L.nu, 'var(--inkt)'], ['2040 in het scenario', w[1]], L.km40 != null && ['2040, lokaal cijfer', L.km40, 'var(--inkt)'], p.w2040 != null && p.keuze === 'eigen' && ['2040, eigen waarde', p.w2040, 'var(--accent)'],
      ['2050 in het scenario', w[2]], vast && ['2050 in de vaste modelversie', w[4], null, '#vooruit/nu?naar=modelversies'], L.km50 != null && ['2050, lokaal cijfer', L.km50, 'var(--inkt)'], p.w2050 != null && p.keuze === 'eigen' && ['2050, eigen waarde', p.w2050, 'var(--accent)']].filter(Boolean);
    zet($(':scope>div', d), html`<div class="aopen"><div><h4>${eenheid(x) ? `In ${{ '%': 'procenten' }[x.eenheid] ?? eenheid(x)}` : 'Aantallen'}</h4>${balken(rijen.map(([naam, v, kleur, link]) => ({ naam, link, ...T(v), kleur: kleur || 'var(--rand2)' })))}${buren(x)}</div>
      <div>${x.lokaal ? html`<h4>Wat er lokaal bekend is</h4><p>${x.lokaal.t}</p>${bronregel(x.lokaal.bron)}` : ''}${tip ? html`<h4>Advies uit de handreiking</h4><p>${tip}</p>` : ''}${x.soort === 'landelijk' ? '' : formulier(x, p, L)}</div></div>
      <p class="klein stiller anaamin">In het ETM: ${x.onderdeel}, ${x.naam}.</p>`);
  }
  const formulier = (x, p, L) => html`<div class="akeuze"><h4 id="k-${x.id}">Jullie keuze, scenario ${SCENARIO[a.actief][0].toLowerCase()}</h4>
    <div class="keus" role="group" aria-labelledby="k-${x.id}"><button type="button" data-keuze="houden" aria-pressed="${p.keuze === 'houden'}">Aanname houden</button><button type="button" data-keuze="eigen" aria-pressed="${p.keuze === 'eigen'}">Eigen waarde</button></div>
    ${p.keuze !== 'eigen' ? '' : html`<div class="ainvoer">${VERDER.map(j => html`<label><span>${j}${eenheid(x) ? `, ${eenheid(x)}` : ''}</span><input type="number" step="any" min="${x.w[DR].some(v => v < 0) ? '' : 0}" data-v="w${j}" placeholder="${+(x.w[DR][j === 2040 ? 1 : 2] * maal(x)).toPrecision(6)}" value="${p['w' + j] == null ? '' : +(p['w' + j] * maal(x)).toPrecision(9)}"></label>`)}
        ${L.km40 != null || L.km50 != null ? html`<button type="button" class="knop stil2 klein2" data-keuze="lokaal">Neem het lokale cijfer over</button>` : ''}</div>
      <p class="klein stiller">Laat je een jaar leeg, dan blijft de waarde uit het scenario staan.${x.groep ? ` Alle ${GROEP[x.groep]} zijn samen 100%. Wat er overblijft, wordt verdeeld zoals in het landelijke scenario.` : ''}</p>
      <label class="aveld"><span>Waarop is dit gebaseerd?</span><select data-v="basis"><option value="">Kies een onderbouwing</option>${Object.entries(BASIS).map(([k, n]) => html`<option value="${k}" ${p.basis === k ? html`selected` : ''}>${n}</option>`)}</select></label>
      <label class="notitie"><span>Toelichting</span><textarea data-v="tekst" rows="2" style="--rijen:2">${p.tekst || ''}</textarea></label>`}</div>`;

  function buren(x) {
    const inw = bij.get(INWONERS).w, w = g => x.w[g]?.[2], alle = [[DR, 'Drenthe'], ...BUREN];
    if (alle.some(([g]) => w(g) == null)) return '';
    const per = { '#': [1000 / 1e6, 'per 1.000 inwoners'], MW: [1, 'watt per inwoner'], PJ: [1, 'gigajoule per inwoner'] }[x.eenheid];
    const f = g => x.eenheid === 'mln' ? (w(g) / x.w[g][0] - 1) * 100 : per ? w(g) / inw[g][2] * per[0] : w(g), v = alle.map(([g]) => f(g)), max = Math.max(...v.map(Math.abs));
    const zin = t => html`<h4>De buren in 2050</h4><p>${t}</p>`;
    if (!max) return zin('Ook in Groningen, Friesland en Overijssel staat dit in het scenario op nul.');
    if (Math.max(...v) - Math.min(...v) < .03 * max) return zin(x.eenheid === 'mln' ? `In alle vier de noordoostelijke provincies groeit het aantal inwoners tot 2050 even hard: ${nl(v[0])}%. Het scenario verdeelt de landelijke groei naar het aantal inwoners van nu.`
      : per ? 'Per inwoner is dit in Groningen, Friesland en Overijssel ongeveer gelijk. Het scenario verdeelt een landelijk totaal.' : 'Groningen, Friesland en Overijssel hebben dezelfde waarde. Het scenario neemt de landelijke verdeling over.');
    return html`<h4>De buren in 2050${per ? `, ${per[1]}` : ''}</h4>${balken(alle.map(([g, naam], i) => ({ naam, v: v[i], tekst: per ? nlv(v[i]) : toonWaarde(x, v[i]), kleur: g === DR ? 'var(--accent)' : 'var(--rand2)' })))}`;
  }

  /* ---------- paneel: stand, doorrekenen en meenemen ---------- */
  const jaren = () => VERDER.filter(j => Object.keys(a.waarden(j)).length);
  function paneel() {
    const na = naloop.filter(x => a.van(x.id)).length, eigen = a.aantal('eigen'), over = lokaleCijfers.filter(x => !a.van(x.id)), nieuw = jaren().some(j => a.verouderd(j));
    zet(V('paneel'), html`<h3>Jullie scenario</h3><div class="keus" role="group" aria-label="Welk scenario maken jullie">${Object.entries(SCENARIO).map(([k, [naam]]) => html`<button type="button" data-scen="${k}" aria-pressed="${k === a.actief}">${naam}</button>`)}</div>
      <p class="klein stil">${SCENARIO[a.actief][1]} De handreiking vraagt om allebei.</p>
      <div class="avoort"><p><b>${na}</b> van ${naloop.length} nagelopen${eigen ? html`. ${eigen === 1 ? 'Eén schuifje heeft' : html`<b>${eigen}</b> schuifjes hebben`} een eigen waarde.` : ''}</p><div class="baan" aria-hidden="true"><i style="width:${na / naloop.length * 100}%"></i></div></div>
      ${over.length ? html`<div><button type="button" class="knop ${eigen ? 'stil2 ' : ''}klein2" data-doe="lokaal">Vul ${eigen ? 'ook de overige' : 'alvast de'} lokale cijfers in</button><p class="klein stiller">${over.length} schuifjes waar deze site een lokaal cijfer voor heeft: ${opsom(over.map(x => x.toon.toLowerCase()).slice(0, 3))}${over.length > 3 ? ' en meer' : ''}.</p></div>` : ''}
      ${jaren().length ? html`<div><button type="button" class="knop klein2" data-doe="reken" ${st.bezig || !nieuw ? html`disabled` : ''}>${st.bezig ? html`${st.bezig} wordt doorgerekend` : nieuw ? 'Reken door in het ETM' : 'Doorgerekend in het ETM'}</button>
        <p class="klein stiller">Dit duurt hooguit een halve minuut. De waarden gaan naar de server van Quintel, de maker van het model, en komen daar in een openbare kopie van het scenario, die ongeveer twee weken blijft staan. Je toelichting gaat niet mee.</p></div>` : ''}
      <div aria-live="polite">${st.melding ? html`<p class="amelding">${st.melding}</p>` : ''}</div>${uitkomst()}
      <div class="knoppen"><button type="button" class="knop stil2 klein2" data-doe="csv">${icoon('laad')} Lijst voor Excel</button>${a.aantal() ? html`<button type="button" class="wis" data-doe="wis">Wis dit scenario</button>` : ''}</div>
      <p class="klein stiller">${a.kan ? html`Alles wat je invult, blijft in deze browser. Het staat ook in het <a href="#uitwerken/drenthe?h=b">energiebeeld in opbouw</a>, dat je als Word-bestand kunt opslaan.` : 'Je browser staat opslaan niet toe. Download de lijst voordat je deze pagina sluit.'}</p>`);
  }
  const waarde = (u, j, r) => u ? r[1].reduce((t, k) => t + (u.q[etm.q[k].q] ?? 0), 0) * r[2] : r[1].reduce((t, k) => t + (etm.w(k, DR, j) ?? 0), 0) * r[2];
  function uitkomst() {
    const klaar = VERDER.filter(j => Object.keys(SCENARIO).some(k => a.uit(j, k)?.q)); if (!klaar.length) return '';
    const j = klaar.includes(st.jaar) ? st.jaar : klaar.at(-1), kol = Object.keys(SCENARIO).filter(k => a.uit(j, k)?.q);
    return html`<div class="auit"><div class="auitkop"><h4>Uitkomst in ${j}</h4>${klaar.length > 1 ? html`<div class="keus klein3" role="group" aria-label="Jaar van de uitkomst">${klaar.map(y => html`<button type="button" data-uitjaar="${y}" aria-pressed="${y === j}">${y}</button>`)}</div>` : ''}</div>
      <table><thead><tr><th scope="col"><span class="vh">Cijfer</span></th><th scope="col" class="r">Landelijk</th>${kol.map(k => html`<th scope="col" class="r">${SCENARIO[k][0].split(' ')[0]}</th>`)}</tr></thead>
        <tbody>${UITKOMST.map(r => { const km = waarde(null, j, r); return html`<tr><th scope="row">${r[0]} <small>${r[3]}</small></th><td class="r">${nl(km, r[4])}</td>${kol.map(k => { const v = waarde(a.uit(j, k), j, r), d = r[3] === '%' ? Math.round(v) - Math.round(km) : km ? Math.round((v / km - 1) * 100) : 0; return html`<td class="r"><b>${nl(v, r[4])}</b><small>${d ? `${d > 0 ? '+' : '−'}${nl(Math.abs(d))}${r[3] === '%' ? '' : '%'}` : 'gelijk'}</small></td>`; })}</tr>`; })}</tbody></table>
      ${kol.some(k => a.verouderd(j, k)) ? html`<p class="klein amelding">Er zijn waarden veranderd na deze berekening. Reken opnieuw door.</p>` : ''}
      <p class="klein">${kol.map(k => html`<a href="${etm.modellen.maandelijks}/scenarios/${a.uit(j, k).id}" rel="noopener">Open ${SCENARIO[k][0].toLowerCase()} ${j} in het ETM</a> `)}</p></div>`;
  }

  async function doorrekenen() {
    const vragen = [...new Set(UITKOMST.flatMap(r => r[1].map(k => etm.q[k].q)))];
    st.melding = '';
    try {
      for (const j of jaren().filter(j => a.verouderd(j))) {
        st.bezig = j; paneel(); const i = VERDER.indexOf(j);
        a.zetUit(j, await reken({ motor: etm.motor, bron: etm.gebieden[DR].scenarios['km' + (j - 2000)], waarden: schaalWarmte(vulAan(a.waarden(j), groepen, i), netten, i), vragen })); st.jaar = j;
      }
      for (const j of VERDER) if (!jaren().includes(j)) a.zetUit(j, null);
    } catch (e) { st.melding = fout(e); }
    st.bezig = null; if (el.isConnected) paneel();
  }
  function fout(e) {
    if (e instanceof GroepFout) return `De ${GROEP[e.groep]} zijn in ${st.bezig} samen ${nl(e.som, 1)}%. Dat moet 100% zijn.`;
    if (e instanceof RekenFout && e.soort === 'grens') { const x = bij.get(e.id); return `${x?.toon ?? e.id} mag in het ETM niet ${e.hoger ? 'hoger' : 'lager'} zijn dan ${x ? metEenheid(x, e.grens) : nl(e.grens)}.`; }
    if (e instanceof RekenFout && e.soort === 'bereik') return 'Het ETM geeft geen antwoord. Je waarden zijn bewaard; probeer het later nog een keer.';
    console.warn(e); return 'Het ETM kon dit niet doorrekenen. Je waarden zijn bewaard. Kijk of er een waarde bij zit die niet kan kloppen.';
  }

  function csv() {
    const c = v => `"${String(v ?? '').replace(/"/g, '""')}"`, g = (x, v) => v == null ? '' : String(+(v * maal(x)).toPrecision(8)).replace('.', ',');
    const rij = [['Schuifje', 'Naam in het ETM', 'Sleutel in het ETM', 'Aanpasbaar', 'Eenheid', '2023', 'KM 2040', 'KM 2050', ...Object.values(SCENARIO).flatMap(([n]) => [`${n}: aanname houden`, `${n}: waarde 2040`, `${n}: waarde 2050`, `${n}: onderbouwing`, `${n}: toelichting`]), 'Lokaal bekend']];
    for (const x of schuifjes) rij.push([x.toon, `${x.onderdeel}: ${x.naam}`, x.id, SOORT[x.soort][0], eenheid(x), ...x.w[DR].slice(0, 3).map(v => g(x, v)), ...Object.keys(SCENARIO).flatMap(k => { const p = a.van(x.id, k), e = p?.keuze === 'eigen'; return [p ? e ? 'nee' : 'ja' : '', e ? g(x, p.w2040) : '', e ? g(x, p.w2050) : '', e ? BASIS[p.basis] || '' : '', p?.tekst || '']; }), x.lokaal?.t || '']);
    bewaarAls(new Blob(['\ufeff' + rij.map(r => r.map(c).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' }), 'uitgangspunten-energiebeeld-drenthe.csv');
  }

  /* ---------- klopt de basis? ---------- */
  function basis() {
    const [naam, een, bron, jaar] = start.namen[st.meet], D = start.w.drenthe, rij = Object.entries(start.w).filter(([k]) => k !== 'drenthe').map(([k, w]) => [k, w[st.meet], w]).filter(([, w]) => w[0] || w[1]);
    const max = Math.max(...rij.flatMap(([, w]) => w)), p = v => `${(v / max * 100).toFixed(1)}%`;
    rij.sort((x, y) => Math.abs(y[1][0] - y[1][1]) - Math.abs(x[1][0] - x[1][1]));
    zet($('#basis', el), html`<h2>Klopt de basis?</h2><p class="breedtekst">Het ETM begint met cijfers over 2023. Een deel daarvan is geschat. Hier staan ze naast wat er echt is gemeten, zodat je weet waar je moet opletten.</p>
      <div class="tabs" role="group" aria-label="Welk cijfer">${Object.entries(start.namen).map(([k, [n]]) => html`<button type="button" data-meet="${k}" aria-pressed="${k === st.meet}">${n}</button>`)}</div>
      <div class="kaartje basisvak"><div class="basiskop"><h3>${naam}${een ? html` <span>${een}</span>` : ''}</h3><ul class="basisleg"><li><i class="et"></i>in het ETM, 2023</li><li><i class="me"></i>gemeten, ${jaar}</li></ul></div>
        <table class="basistabel"><thead><tr><th scope="col">Gemeente</th><th scope="col" class="lijncel"><span class="vh">In beeld</span></th><th scope="col" class="r">ETM</th><th scope="col" class="r">Gemeten</th><th scope="col">Verschil</th></tr></thead><tbody>
          ${rij.map(([k, w]) => html`<tr><th scope="row"><a href="#gebied/${k}">${namen[k] ?? k}</a></th><td class="lijncel"><span class="halter" aria-hidden="true"><i class="lijn" style="left:${p(Math.min(...w))};width:${p(Math.abs(w[0] - w[1]))}"></i><i class="et" style="left:${p(w[0])}"></i><i class="me" style="left:${p(w[1])}"></i></span></td><td class="r">${nl(w[0])}</td><td class="r">${nl(w[1])}</td><td>${oordeel(w)}</td></tr>`)}
          <tr class="nu"><th scope="row">Drenthe</th><td class="lijncel"></td><td class="r">${nl(D[st.meet][0])}</td><td class="r">${nl(D[st.meet][1])}</td><td>${oordeel(D[st.meet])}</td></tr></tbody></table>
        <p class="basisuitleg">${WAARDOOR[st.meet]} ${{ zon: 'Gemeenten met grote parken wijken daardoor het meest af.', woningen: 'Voor de uitkomst maakt dat weinig uit.',
          bedrijf: `In Aa en Hunze rekent het ETM met ${nl(start.w['aa-en-hunze'].industrie)} GWh voor industrie, terwijl alle bedrijven daar samen ${nl(start.w['aa-en-hunze'].bedrijf[1])} GWh geleverd kregen.` }[st.meet] ?? ''}</p>${bronregel(bron)}</div>
      <p class="breedtekst">Startcijfers kun je niet met een schuifje aanpassen. Geef fouten door aan het landelijke programma of aan Quintel, die de <a href="${startAdres('PV22')}" rel="noopener">startcijfers per gebied</a> openbaar bijhoudt, met <a href="${BRONCODE.start}" rel="noopener">de herkomst op GitHub</a>. Voor 2040 en 2050 maakt een verkeerde startwaarde bij zon en wind niet uit, omdat het scenario daar een eigen aantal invult. Bij de stroom van bedrijven wel: daar rekent het scenario met groei vanaf de startwaarde.</p>`);
  }

  /* ---------- bediening ---------- */
  const ververs = d => { zet($(':scope>summary', d), kop(bij.get(d.dataset.id))); paneel(); };
  el.addEventListener('toggle', e => { const d = e.target; if (!d.matches?.('.aanname')) return; if (d.open) { st.open.add(d.dataset.id); vul(d); } else st.open.delete(d.dataset.id); }, true);
  el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const t = b.dataset, focus = (kies, w = el) => $(kies, w)?.focus();
    if (t.soort) { st.soort = t.soort; lijst(); } else if (t.meet) { st.meet = t.meet; basis(); focus(`[data-meet=${t.meet}]`); }
    else if (t.scen) { a.kies(t.scen); st.melding = ''; lijst(); paneel(); focus(`[data-scen=${t.scen}]`); }
    else if (t.uitjaar) { st.jaar = +t.uitjaar; paneel(); focus(`[data-uitjaar="${t.uitjaar}"]`); }
    else if (t.keuze) {
      const d = b.closest('.aanname'), x = bij.get(d.dataset.id), nu = a.van(x.id)?.keuze, w = x.lokaal?.w;
      if (t.keuze === 'lokaal') a.zet(x.id, { w2040: w.km40 ?? null, w2050: w.km50 ?? null, tekst: a.van(x.id)?.tekst || x.lokaal.t }); else a.zet(x.id, { keuze: nu === t.keuze ? null : t.keuze });
      vul(d); ververs(d); focus(`[data-keuze=${t.keuze === 'lokaal' ? 'eigen' : t.keuze}]`, d);
    } else if (t.doe === 'lokaal') {
      for (const x of lokaleCijfers) if (!a.van(x.id)) a.zet(x.id, { keuze: 'eigen', w2040: x.lokaal.w.km40 ?? null, w2050: x.lokaal.w.km50 ?? null, basis: 'prognose', tekst: x.lokaal.t });
      lijst(); paneel(); focus('[data-doe=reken]');
    } else if (t.doe === 'reken') doorrekenen(); else if (t.doe === 'csv') csv();
    else if (t.doe === 'wis') { if (t.zeker) { a.wis(); st.melding = ''; lijst(); paneel(); focus('.apaneel [aria-pressed=true]'); } else { t.zeker = 1; b.textContent = 'Zeker weten? Klik nog een keer'; } }
  });
  el.addEventListener('input', e => {
    const v = e.target.dataset.v, d = e.target.closest('.aanname'); if (!v || !d) return;
    const x = bij.get(d.dataset.id), t = e.target.value.trim();
    a.zet(x.id, { [v]: /^w\d/.test(v) ? t === '' || !isFinite(+t) ? null : +t / maal(x) : t }); ververs(d);
  });

  /** Vanaf een andere pagina: naar=s-<schuifje> opent dat uitgangspunt, naar=a-<thema> kiest het blad waar dat thema op staat. */
  const naar = s => {
    const [, wat, id] = s.naar?.match(/^([as])-(.+)$/) || [], x = wat === 's' ? bij.get(id) : wat === 'a' && Object.keys(SOORT).map(k => schuifjes.find(y => y.soort === k && y.thema === id)).find(Boolean);
    if (x) { st.soort = x.soort; if (wat === 's') st.open.add(id); }
  };
  naar(s); lijst(); paneel(); basis();
  return { werkBij: s => { naar(s); lijst(); }, weg() { /* geen luisteraars buiten het blad */ } };
}
