/** Drenthe en de buren: waarin Drenthe verschilt, wie er op welk uur stroom over heeft, en waar de provincies aan elkaar vastzitten. */
import { html, zet, $, $$, nl, icoon, opsom } from '../kern/basis.js';
import { json } from '../kern/data.js';
import { schaal, uitCss, NUL, css } from '../kern/kleur.js';
import { saldi, dagnaam, JAREN, PJ_TWH } from '../kern/etm.js';
import { NETTEN } from '../inhoud/etm.js';
import { Provinciekaart } from './provinciekaart.js';
import { adres, etmBron } from '../paginas/vooruit.js';

const DR = 'PV22', BUUR = [['PV20', 'Groningen', 'gr'], ['PV21', 'Friesland', 'fr'], ['PV23', 'Overijssel', 'ov']], UUR = 168;
const THEMA = [['wonen', 'Wonen'], ['werken', 'Werken'], ['vervoer', 'Vervoer'], ['opwek', 'Opwek'], ['ruimte', 'Ruimte']];
const TOON = k => k.id.includes('gas') ? 'warmte' : ({ opwek: 'opwek', ruimte: 'ruimte' })[k.thema] || 'vraag';
const mw = v => `${nl(Math.abs(v))} MW`, inJ = j => j === 2023 ? 'nu' : 'km' + (j - 2000);
/** Waar Drenthe staat tussen de twaalf provincies, van hoog naar laag. */
function plek(k) {
  const l = Object.entries(k.w).filter(([c]) => c !== 'NL').map(x => x[1]), d = k.w[DR], r = l.filter(x => x > d).length + 1, n = l.length, gelijk = l.filter(x => x === d).length > 1 ? 'gedeeld ' : '';
  return gelijk + (r === 1 ? 'hoogste van alle provincies' : r === n ? 'laagste van alle provincies' : r === 2 ? 'op één na hoogste' : r === n - 1 ? 'op één na laagste' : `plek ${r} van ${n}`);
}
const getal = (v, d) => nl(v, d).replace('-', '−');

export async function maak(el, etm, s) {
  const [b, schuifjes, stromen, saldo] = await Promise.all([json('buren'), json('etm/schuifjes'), json('etm/stromen'), saldi()]), K = Object.fromEntries(b.k.map(k => [k.id, k]));
  zet(el, html`<section class="sectie" id="anders"><header><h2>Waarin Drenthe verschilt</h2><p>Een energiebeeld van Groningen past niet op Drenthe. Dit zijn de verschillen die het meeste uitmaken. Het zijn gemeten cijfers van nu.</p></header>
      <div class="indicatoren anders">${verschillen(K, schuifjes)}</div></section>
    <section class="sectie" id="cijfers"><header><h2>Alle cijfers naast elkaar</h2><p>Kies een cijfer en zie het op de kaart. Elk streepje is een provincie.</p></header>
      <div class="verschil"><div class="kaartzuil"><div class="kaartje"><h3 data-v="ktitel"></h3><div class="provinciekaart" data-k="cijfer"></div><div class="saldoleg" data-v="kleg"></div></div></div>
        <div class="stroken"><ul class="stapelleg teken"><li><i class="dr"></i>Drenthe</li>${BUUR.map(([, n, t]) => html`<li><i class="${t}"></i>${n}</li>`)}<li><i class="nl"></i>Nederland</li></ul>
          ${THEMA.map(([t, naam]) => html`<h3>${naam}</h3><ul>${b.k.filter(k => k.thema === t).map(strook)}</ul>`)}</div></div>
      <p class="bronregel">Bronnen: ${[...new Set(b.k.map(k => k.bron))].map((id, i) => html`${i ? ', ' : ''}<a href="#bronnen?b=${id}">${{ 'cbs-provincies-kerncijfers': 'CBS kerncijfers', 'cbs-provincies-woningen': 'CBS energie van woningen', 'cbs-provincies-bedrijven': 'CBS energie van bedrijven', 'cbs-provincies-zon-wind': 'CBS zon en wind', 'cbs-provincies-prognose': 'CBS en PBL prognose', klimaatmonitor: 'Klimaatmonitor' }[id]}</a>`)}. Het jaar staat bij elk cijfer.</p></section>
    <section class="sectie" id="uren"><header><h2>Wie heeft er stroom over?</h2><p>In het scenario verschilt dat per uur en per provincie. Goud heeft stroom over, paars komt te kort. Hoe hoger het blok, hoe meer; kleine verschillen zijn groter getekend.</p></header>
      <div class="kaartje burenvak"><div class="burenkop"><div class="keuzes jaren" role="group" aria-label="Jaar" data-v="jaren"></div><div class="keus" role="group" aria-label="Kies een week" data-v="weken"></div></div>
        <div class="burenluik"><div class="provinciekaart hoog" data-k="uur"></div>
          <div class="uurpaneel"><p class="uurtitel getal" data-v="moment" aria-live="off"></p><div class="speelbalk"><button type="button" class="knop klein2" data-speel aria-label="Speel de week af">${icoon('speel')}</button><input type="range" min="0" max="${UUR - 1}" step="1" aria-label="Uur in de week"></div>
            <ul class="lijnen" data-v="lijnen"></ul><p class="stil middel" data-v="week"></p></div></div></div></section>
    <section class="sectie" id="verbonden"><header><h2>Waar we aan elkaar vastzitten</h2></header><div class="rooster" style="--min:300px" data-v="verbonden"></div></section>
    <section class="sectie" id="scenario"><header><h2>Wat het scenario van elke provincie vraagt</h2><p>Koersvaste Middenweg is een landelijk scenario dat over de provincies is verdeeld. Staat er in elke kolom ongeveer hetzelfde, dan is het landelijke gemiddelde ingevuld. Juist daar kan een eigen Drentse aanname het beeld verbeteren.</p></header><div class="schuif" data-v="scenario"></div><div data-v="bron"></div></section>`);
  const V = k => $(`[data-v=${k}]`, el), kc = await Provinciekaart.maak($('[data-k=cijfer]', el), 'land'), ku = await Provinciekaart.maak($('[data-k=uur]', el), 'noord');

  /* ---------- per cijfer ---------- */
  let gekozen = 'gasw';
  function toonCijfer(id, duur = 800) {
    gekozen = id; const k = K[id], l = Object.entries(k.w).filter(([c]) => c !== 'NL'), v = l.map(x => x[1]), laag = Math.min(...v), hoog = Math.max(...v), kl = schaal(TOON(k)), eenheid = k.eenheid ? ' ' + k.eenheid : '';
    $$('.strook', el).forEach(x => x.setAttribute('aria-pressed', x.dataset.id === id));
    kc.zet(Object.fromEntries(l.map(([c, w]) => { const t = (w - laag) / (hoog - laag || 1); return [c, { h: .1 + t * .9, kleur: kl[Math.min(5, Math.floor(t * 6))], tekst: getal(w, k.d), lang: getal(w, k.d) + eenheid }]; })), duur);
    zet(V('ktitel'), html`${k.naam} <span class="stil">${k.eenheid ? k.eenheid + ', ' : ''}${k.jaar}</span>`);
    zet(V('kleg'), html`<span>${getal(laag, k.d)}</span><i style="background:linear-gradient(90deg,${kl.map(css).join()})"></i><span>${nl(hoog, k.d)}</span><span class="stiller">Nederland: ${nl(k.w.NL, k.d)}</span>`);
  }

  /* ---------- per uur ---------- */
  let st = s, van = 0, uur = 0, week = 'donker', reeks = {}, top = 1, loop = 0;
  const schuif = $('.speelbalk input', el), speel = $('[data-speel]', el);
  /** De week (168 uur) met de hoogste som van f. */
  const besteWeek = f => { let t = 0, best = -Infinity, plaats = 0; for (let i = 0; i < 8760; i++) { t += f(i); if (i >= UUR) t -= f(i - UUR); if (i >= UUR - 1 && (i - UUR + 1) % 24 === 0 && t > best) { best = t; plaats = i - UUR + 1; } } return plaats; };
  const v = (g, i) => reeks[g].mw[i] * reeks[g].maat;
  const WEKEN = { donker: ['Donkere week', () => besteWeek(i => -v(DR, i))], zon: ['Zonnige week', () => besteWeek(i => v(DR, i))], samen: ['Ook de buren te kort', () => besteWeek(i => v(DR, i) < 0 && BUUR.every(([g]) => v(g, i) < top * .01) ? -v(DR, i) : 0)] };
  function toonJaar() {
    stop(); reeks = Object.fromEntries([...kc.p.map(p => p.c), 'NL'].map(g => [g, saldo(g, st.j)]));
    top = 0; for (const p of kc.p) { const r = reeks[p.c]; for (const x of r.mw) top = Math.max(top, Math.abs(x) * r.maat); }
    zet(V('jaren'), html`${JAREN.map(j => html`<a href="${adres('buren', 'drenthe', j)}" ${j === st.j ? html`aria-current="true"` : ''}>${j}</a>`)}`);
    toonWeek(); verbonden(); scenario();
  }
  function toonWeek() {
    van = WEKEN[week][1](); uur = 12;
    zet(V('weken'), html`${Object.entries(WEKEN).map(([id, [naam]]) => html`<button type="button" data-week="${id}" aria-pressed="${id === week}">${naam}</button>`)}`);
    zet(V('lijnen'), html`${[[DR, 'Drenthe'], ...BUUR.map(x => x.slice(0, 2)), ['NL', 'Nederland']].map(([g, naam]) => html`<li data-g="${g}"><span>${naam}</span><div class="weeklijn">${weeklijn(Array.from({ length: UUR }, (_, i) => v(g, van + i)))}<i></i></div><b></b></li>`)}`);
    let tekort = 0, over = 0, gr = 0, ov = 0, fr = 0;
    for (let i = van; i < van + UUR; i++) { const d = v(DR, i); if (d > 0) over++; if (d < 0) { tekort++; gr += v('PV20', i) > 0; fr += v('PV21', i) > 0; ov += v('PV23', i) > 0; } }
    zet(V('week'), html`Van ${dagnaam(van / 24)} tot en met ${dagnaam(van / 24 + 6)}: Drenthe komt ${nl(tekort)} van de ${UUR} uur stroom te kort en heeft ${nl(over)} uur over. ${tekort ? html`Tijdens de uren met een tekort heeft Groningen er ${nl(gr)} over, Friesland ${nl(fr)} en Overijssel ${nl(ov)}.` : ''}`);
    toonUur(700);
  }
  function toonUur(duur = 200) {
    const i = van + uur, goud = uitCss('--opwek-vlak'), paars = uitCss('--vraag'), nul = NUL();
    ku.zet(Object.fromEntries(ku.p.map(p => { const w = v(p.c, i), t = Math.sqrt(Math.abs(w) / top), k = w > 0 ? goud : paars, m = Math.min(1, .25 + t * 1.1); return [p.c, { h: t * 1.1, kleur: Math.abs(w) < top * .001 ? nul : nul.map((x, q) => x + (k[q] - x) * m), tekst: Math.abs(w) < 1 ? '0' : nl(Math.abs(w)), lang: `${mw(w)} ${w < 0 ? 'te kort' : 'over'}` }]; })), duur, 0);
    zet(V('moment'), html`${dagnaam(Math.floor(i / 24))}, ${i % 24}.00 uur`);
    schuif.value = uur; schuif.setAttribute('aria-valuetext', `${dagnaam(Math.floor(i / 24))}, ${i % 24} uur`);
    $$('.lijnen li', el).forEach(li => { const w = v(li.dataset.g, i); $('i', li).style.left = (uur + .5) / UUR * 100 + '%'; const t = $('b', li); t.textContent = Math.abs(w) < 1 ? '0 MW' : `${mw(w)} ${w < 0 ? 'te kort' : 'over'}`; t.className = w < 0 ? 'kort' : 'over'; });
  }
  const stop = () => { clearInterval(loop); loop = 0; zet(speel, icoon('speel')); speel.setAttribute('aria-label', 'Speel de week af'); };
  speel.onclick = () => {
    if (loop) { stop(); return; }
    if (uur >= UUR - 1) uur = 0;
    zet(speel, icoon('pauze')); speel.setAttribute('aria-label', 'Zet stil');
    loop = setInterval(() => { if (uur >= UUR - 1 || !ku.L.zichtbaar) { stop(); return; } uur++; toonUur(150); }, 160);
  };
  schuif.oninput = () => { stop(); uur = +schuif.value; toonUur(120); };
  el.addEventListener('click', e => {
    const a = e.target.closest('.strook'), w = e.target.closest('[data-week]'), g = e.target.closest('[data-toon]');
    if (a) toonCijfer(a.dataset.id);
    if (w) { stop(); week = w.dataset.week; toonWeek(); }
    if (g) { toonCijfer(g.dataset.toon); $('#cijfers', el).scrollIntoView({ behavior: 'smooth' }); }
  });

  /* ---------- verbindingen en scenario ---------- */
  function verbonden() {
    const sa = etm.samen[inJ(st.j)], [hier, gr, ov] = ['PV22', 'PV20', 'PV23'].map(g => b.voeding[g]), alle = hier[0] + gr[0] + ov[0], h2 = (g, kant) => (stromen[g][inJ(st.j)] || []).filter(x => x[kant] === 'h2').reduce((t, x) => t + x[2], 0);
    const balkje = (naam, p) => html`<li><span>${naam}</span><span><i class="b" style="display:block;width:${p}%"></i></span><span class="w">${nl(p)}%</span></li>`;
    zet(V('verbonden'), html`<article class="kaartje"><h3>Het net stopt niet bij de grens</h3><p class="stil middel" style="margin:10px 0">${nl(gr[0])} Drentse huishoudens krijgen stroom via een station in Groningen en ${nl(ov[0])} via een station in Overijssel. Samen is dat ${nl((gr[0] + ov[0]) / alle * 100)}% van alle huishoudens. Raakt zo’n station vol, dan merk je dat ook hier.</p><p class="klein stiller">${opsom(gr[1])} in Groningen; ${opsom(ov[1])} in Overijssel.</p><p style="margin-top:12px"><a href="#thema/net">Bekijk het net op de kaart</a></p></article>
      <article class="kaartje"><h3>Als Drenthe te kort komt, wie heeft er dan over?</h3><p class="stil middel" style="margin:10px 0 14px">Deel van de uren met een tekort in Drenthe waarin de buur stroom over heeft, in ${st.j}.</p><ul class="balken">${BUUR.map(([g, naam]) => balkje(naam, sa[g][1]))}</ul><p class="stil middel" style="margin-top:14px">Andersom: heeft Drenthe stroom over, dan heeft Groningen dat ook in ${nl(sa.PV20[0])}% van de uren en Friesland in ${nl(sa.PV21[0])}%. Dan wil iedereen tegelijk stroom kwijt.</p></article>
      <article class="kaartje"><h3>Waterstof loopt door Drenthe heen</h3><p class="stil middel" style="margin:10px 0">Het voorkeurstracé van het landelijke waterstofnetwerk loopt door Drenthe naar Overijssel. ${h2(DR, 0) > .05 ? html`In ${st.j} gebruikt Drenthe in dit scenario ${nl(h2(DR, 0), 1)} petajoule waterstof, vooral in de industrie. Groningen maakt en ontvangt er ${nl(h2('PV20', 1))}.` : html`In ${st.j} gebruikt Drenthe nog geen waterstof; dat verandert in het scenario tussen nu en 2040.`}</p><p style="margin-top:12px"><a href="#thema/werken">Bekijk welke terreinen vlak bij het tracé liggen</a></p></article>`);
  }
  function scenario() {
    const S = Object.fromEntries(schuifjes.map(x => [x.id, x.w])), i = JAREN.indexOf(st.j), gb = [[DR, 'Drenthe'], ...BUUR.map(x => x.slice(0, 2)), ['NL', 'Nederland']];
    const som = (g, ...ids) => ids.reduce((t, id) => t + (S[id][g]?.[i] || 0), 0), inw = g => som(g, 'households_number_of_inhabitants') * 1e6, km2 = g => etm.gebieden[g].km2, w = (k, g) => etm.w(k, g, st.j) || 0;
    const rijen = [
      ['Inwoners ten opzichte van 2023', g => (inw(g) / (S.households_number_of_inhabitants[g][0] * 1e6) - 1) * 100, '%', 1, 'huidig'],
      ['Stroomgebruik per inwoner', g => w('drager.electricity', g) * PJ_TWH * 1e9 / inw(g) / 1000, 'MWh', 1],
      ['Zon op daken per inwoner', g => som(g, 'capacity_of_households_solar_pv_solar_radiation', 'capacity_of_buildings_solar_pv_solar_radiation') * 1000 / inw(g), 'kWp', 1],
      ['Zon op land per vierkante kilometer', g => som(g, 'capacity_of_energy_power_solar_pv_solar_radiation', 'capacity_of_energy_battery_solar_pv_solar_radiation') * 1000 / km2(g), 'kWp', 0],
      ['Wind op land per vierkante kilometer', g => som(g, 'capacity_of_energy_power_wind_turbine_inland', 'capacity_of_energy_battery_wind_turbine_inland') * 1000 / km2(g), 'kW', 0],
      ['Grote batterijen per inwoner', g => som(g, 'capacity_of_energy_flexibility_mv_batteries_electricity') * 1e6 / inw(g), 'W', 0],
      ['Woningen op een warmtenet', g => som(g, 'households_heater_district_heating_mt_steam_hot_water_share', 'households_heater_district_heating_lt_steam_hot_water_share'), '%', 0],
      ['Energie van buiten', g => w('dashboard.import', g) * 100, '%', 0, 'levert'],
      ['Uren met stroom te kort', g => etm.balans[g][inJ(st.j)][1], '', 0],
      ...(i ? NETTEN.map(([k, naam]) => [`Hoogste piek op ${naam.toLowerCase()} per inwoner`, g => ['afname', 'terug'].map(r => w(`net.${k}_${r}`, g) * 1000 / inw(g)), 'kW', 1, 'net']) : []),
    ];
    zet(V('scenario'), html`<table class="vergelijk"><thead><tr><th scope="col">${st.j}</th>${gb.map(([, n]) => html`<th scope="col" class="r">${n}</th>`)}</tr></thead><tbody>${rijen.map(([naam, f, e, d, bij]) => bij === 'huidig' && !i ? '' : html`<tr><th scope="row">${naam}${e && e !== '%' ? html` <span class="stiller">${e}</span>` : ''}</th>${gb.map(([g]) => { const x = f(g); if (bij === 'net') return html`<td class="r ${g === DR ? 'nu' : ''}">${tweepiek(x, d)}</td>`; return html`<td class="r ${g === DR ? 'nu' : ''}">${bij === 'huidig' && x > 0 ? '+' : ''}${bij === 'levert' && x < 0 ? 'levert ' + nl(-x) : getal(x, d)}${e === '%' ? '%' : ''}</td>`; })}</tr>`)}</tbody></table>${i ? html`<ul class="knopleg onderleg"><li><i class="af"></i>hoogste afname</li><li><i class="te"></i>hoogste teruglevering</li></ul>` : ''}`);
    zet(V('bron'), html`${st.j === 2023 ? html`<p class="bronregel">In de startcijfers van 2023 zitten zonneparken van de provincies dubbel. Daarom staat zon hier te hoog.</p>` : ''}${etmBron('De provincies komen uit de maandelijkse versie van het model, Nederland uit het vaste landelijke scenario.')}<p style="margin-top:14px"><a class="knop stil2 klein2" href="${adres('uitgangspunten')}">Bekijk alle uitgangspunten ${icoon('pijl')}</a></p>`);
  }

  const kleurstand = () => { toonCijfer(gekozen, 0); toonUur(0); }; addEventListener('kleurstand', kleurstand);
  toonCijfer('gasw', 0); toonJaar();
  return { werkBij: n => { const anders = n.j !== st.j; st = n; if (anders) toonJaar(); if (n.naar) document.getElementById(n.naar)?.scrollIntoView(); }, weg: () => { stop(); removeEventListener('kleurstand', kleurstand); kc.weg(); ku.weg(); } };
}

/** Afname en teruglevering onder elkaar in één vakje. */
const tweepiek = ([af, te], d) => html`<span class="piekpaar"><span class="af"><span class="vh">afname </span>${nl(af, d)}</span><span class="te"><span class="vh">teruglevering </span>${nl(te, d)}</span></span>`;

/** De verschillen in woorden, met de getallen uit dezelfde bronnen als de stroken. */
function verschillen(K, schuifjes) {
  const w = (k, g = DR) => K[k].w[g], keer = (a, c) => nl(a / c, 1), kaart = (titel, tekst, id) => html`<article class="kaartje"><h3>${titel}</h3><p class="stil middel">${tekst}</p><button type="button" class="knop stil2 klein2" data-toon="${id}">Toon op de kaart</button></article>`;
  const inw = schuifjes.find(x => x.id === 'households_number_of_inhabitants').w[DR];
  return html`${kaart('Het meeste gas per woning', html`Een Drentse woning gebruikt ${nl(w('gasw'))} m³ aardgas per jaar, meer dan in elke andere provincie. Landelijk is dat ${nl(w('gasw', 'NL'))}. Ook het stroomgebruik per woning is ${plek(K.elw).startsWith('gedeeld') ? 'met Flevoland ' : ''}het hoogst. Isoleren en van het gas af kan hier per woning dus het meeste opleveren.`, 'gasw')}
    ${kaart('De meeste zonnepanelen per inwoner', html`Met ${nl(w('zoni'))} wattpiek per inwoner heeft Drenthe ${keer(w('zoni'), w('zoni', 'NL'))} keer zoveel als gemiddeld. Per vierkante kilometer staat Drenthe op ${plek(K.zonk)}: er is veel ruimte en er wonen weinig mensen.`, 'zoni')}
    ${kaart('Minder wind dan het noorden', html`Groningen heeft per inwoner ${keer(w('windi', 'PV20'), w('windi'))} keer zoveel windvermogen en Friesland ${keer(w('windi', 'PV21'), w('windi'))} keer. In Overijssel staat bijna niets. Drenthe leunt op de zon en heeft daardoor in de winter weinig eigen stroom.`, 'windi')}
    ${kaart('Weinig zware industrie', html`Bedrijven gebruiken per inwoner ${nl(w('belec'))} kilowattuur stroom, tegen ${nl(w('belec', 'PV20'))} in Groningen. Hier telt niet één haven of chemiepark, maar de optelsom van veel terreinen, met Emmen voorop.`, 'belec')}
    ${kaart('De minste mensen, en straks minder', html`Met ${nl(w('dicht'))} inwoners per vierkante kilometer is Drenthe het dunst bevolkt. CBS en PBL verwachten in 2050 ${nl(Math.abs(w('groei')), 1)}% minder inwoners dan nu. Het landelijke scenario rekent juist met ${nl((inw[2] / inw[0] - 1) * 100)}% méér inwoners. <a href="${adres('uitgangspunten')}">Zo’n uitgangspunt pas je aan.</a>`, 'groei')}`;
}

/** Eén cijfer als strook: alle provincies als streepje, Drenthe en de buren als teken. */
function strook(k) {
  const l = Object.entries(k.w).filter(([c]) => c !== 'NL'), v = l.map(x => x[1]), a = Math.min(...v, k.w.NL), z = Math.max(...v, k.w.NL), x = w => (2 + (w - a) / (z - a || 1) * 96).toFixed(1) + '%';
  return html`<li><button type="button" class="strook" data-id="${k.id}" aria-pressed="false"><span class="snaam">${k.naam}</span><span class="swaarde"><b>${getal(k.w[DR], k.d)}</b> ${k.eenheid}</span>
    <span class="sbaan" aria-hidden="true">${l.map(([, w]) => html`<i style="left:${x(w)}"></i>`)}<i class="nl" style="left:${x(k.w.NL)}"></i>${BUUR.map(([g, , t]) => html`<i class="${t}" style="left:${x(k.w[g])}"></i>`)}<i class="dr" style="left:${x(k.w[DR])}"></i></span>
    <span class="splek">${plek(k)}, ${k.jaar}</span><span class="vh">Nederland ${nl(k.w.NL, k.d)}${BUUR.map(([g, naam]) => `, ${naam} ${nl(k.w[g], k.d)}`).join('')}</span></button></li>`;
}

/** Een week als vlak: boven de lijn over, eronder te kort. Elke provincie heeft een eigen schaal, het gaat om het ritme. */
function weeklijn(w) {
  const top = Math.max(...w.map(Math.abs), 1), H = 17, vlak = kant => `M0 ${H}` + w.map((v, i) => { const y = (H - Math.max(0, v * kant) / top * (H - 1) * kant).toFixed(1); return `L${i} ${y}L${i + 1} ${y}`; }).join('') + `L${w.length} ${H}Z`;
  return html`<svg viewBox="0 0 ${w.length} ${H * 2}" preserveAspectRatio="none" aria-hidden="true"><path d="${vlak(1)}" style="fill:var(--opwek-vlak)"/><path d="${vlak(-1)}" style="fill:var(--vraag)"/><line x1="0" x2="${w.length}" y1="${H}" y2="${H}" style="stroke:var(--inkt3);stroke-width:.6"/></svg>`;
}
