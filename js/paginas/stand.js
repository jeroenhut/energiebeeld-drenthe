/** Stand van zaken: waar het energiebeeld staat, wat er wanneer komt, welke data er is en wie wat doet. */
import { html, zet, $, $$, nl, datum, hoofdletter, icoon } from '../kern/basis.js';
import { PEIL, NU, STAPPEN, STAND, PLANNING, ROLLEN, VERSCHIL, LAGEN } from '../inhoud/proces.js';

const chip = s => html`<span class="staat ${STAND[s][1]}">${STAND[s][0]}</span>`;
const DAG = 864e5, dagen = (a, b) => (new Date(b) - new Date(a)) / DAG, duur = dagen(PLANNING.start, PLANNING.eind);
const plek = d => (dagen(PLANNING.start, d) / duur * 100).toFixed(2) + '%';
/** De meeste momenten liggen alleen op de maand vast; '31 maart' is een uiterste datum. */
const wanneer = d => (+d.slice(8) >= 28 ? 'eind ' : '') + datum(d.slice(0, 7));

export async function toon(el, r) {
  const stap = STAPPEN.find(s => s[3] === 'bezig'), laagTel = s => LAGEN.filter(l => l[2] === s).length;
  zet(el, html`<div class="wikkel sectie stand"><header><h1>Waar staan we?</h1><p>In stap ${stap[0]} van ${STAPPEN.length}: ${stap[1].toLowerCase()}. In 2027 maken gemeenten, provincie, netbeheerders en waterschappen samen het energiebeeld. Bijgewerkt op ${datum(PEIL)}.</p></header>
    <ul class="drietal">${NU.map(([a, b], i) => html`<li class="${i ? '' : 'eerst'}"><h2>${a}</h2><p>${b}</p></li>`)}</ul>

    <section id="planning"><h2>Planning tot eind 2027</h2>${tijdbalk()}<ol class="momenten">${PLANNING.momenten.map(([d, t, baan, klaar]) => html`<li class="${klaar ? 'klaar' : ''}"><span>${hoofdletter(wanneer(d))}</span><b>${t}</b><span class="stil klein">${baan}${klaar ? ', klaar' : ''}</span></li>`)}</ol></section>

    <section id="stappen"><h2>De vijf stappen</h2><ol class="staprij">${STAPPEN.map(([nr, naam, periode, stand, ligt, nog]) => html`<li class="${stand}"><span class="stapnr">${nr}</span><div><h3>${naam}</h3><p class="stil middel">${periode}</p>${chip(stand)}</div><p>${ligt ? html`<b>Ligt er</b>${ligt}` : ''}</p><p><b>Moet nog</b>${nog}</p></li>`)}</ol></section>

    <section id="data"><h2>Welke data is er, en wat mist nog?</h2><p>De handreiking noemt kaartlagen en cijfers die in een energiebeeld horen. ${nl(laagTel('site'))} van de ${LAGEN.length} staan op deze site, ${nl(laagTel('deels'))} deels en ${nl(laagTel('mist'))} ontbreken nog.</p>
      <div class="lagenbeeld" aria-hidden="true">${[...new Set(LAGEN.map(l => l[0]))].map(g => html`<div style="--n:${LAGEN.filter(l => l[0] === g).length}"><span>${g}</span><div>${LAGEN.filter(l => l[0] === g).map(l => html`<i class="${l[2]}" title="${l[1]}: ${STAND[l[2]][0]}"></i>`)}</div></div>`)}</div>
      <div class="tabs" role="group" aria-label="Welke lagen">${[['alle', 'Alles', LAGEN.length], ['mist', 'Ontbreekt', laagTel('mist')], ['deels', 'Deels', laagTel('deels')], ['site', 'Op deze site', laagTel('site')]].map(([k, t, n]) => html`<button type="button" data-lagen="${k}" aria-pressed="${k === 'mist'}">${t} (${n})</button>`)}</div>
      <ul class="lagenlijst"></ul></section>

    <section id="rollen"><h2>Wie doet wat?</h2><p>Uit het concept-plan van aanpak, zonder namen. Het plan is nog niet vastgesteld.</p>
      <table class="rollen"><thead><tr><th scope="col">Wie</th><th scope="col">Doet</th><th scope="col">Grens van de rol</th></tr></thead><tbody>${ROLLEN.map(([a, b, c]) => html`<tr><th scope="row">${a}</th><td>${b}</td><td class="stil">${c}</td></tr>`)}</tbody></table></section>

    <section id="verschil"><h2>Past het plan bij de landelijke handreiking?</h2><p>Op ${nl(VERSCHIL.filter(v => v[3] === 'past').length)} van de ${VERSCHIL.length} onderwerpen wel. Bij de andere is nog een keuze, aanvulling of afspraak nodig.</p>
      ${['keuze', 'aanvullen', 'info', 'past'].flatMap(s => VERSCHIL.filter(v => v[3] === s)).map(([onderwerp, hand, plan, stand]) => html`<details class="uitklap"><summary><span>${onderwerp}</span>${chip(stand)}</summary><div class="tweekolom"><p><b>Handreiking</b>${hand}</p><p><b>Concept-plan</b>${plan}</p></div></details>`)}</section>

    <a class="stap" href="#uitwerken/drenthe"><span><b>Hoe ver is het rapport zelf?</b><span>Blader door het energiebeeld in opbouw: per vraag uit de handreiking wat er ligt en wat nog nodig is.</span></span>${icoon('pijl')}</a>
    <a class="stap licht" href="#uitwerken"><span><b>Werk je bij een gemeente of energiecluster?</b><span>Bekijk het dossier van je gebied en schrijf op wat niet klopt of ontbreekt.</span></span>${icoon('pijl')}</a>
    <p class="klein stiller standbron">Gebaseerd op de Handreiking energiebeelden van het Landelijk ondersteuningsprogramma energiebeelden (december 2026) en het concept-plan van aanpak Energiebeeld Drenthe (oktober 2026).</p></div>`);
  const lijst = k => {
    $$('[data-lagen]', el).forEach(b => b.setAttribute('aria-pressed', b.dataset.lagen === k));
    zet($('.lagenlijst', el), html`${LAGEN.filter(l => k === 'alle' || l[2] === k).map(([groep, laag, stand, uitleg, thema]) => html`<li><i class="${stand}" aria-hidden="true"></i><span><a href="${thema.startsWith('#') ? thema : '#thema/' + thema}"><b>${laag}</b></a>${uitleg ? html`<span class="stil middel">${uitleg}</span>` : ''}</span><span class="stiller klein">${groep}</span>${chip(stand)}</li>`)}`);
  };
  lijst('mist');
  el.addEventListener('click', e => { const b = e.target.closest('[data-lagen]'); if (b) lijst(b.dataset.lagen); });
  return () => {};
}

/** De planning als banen met balken en momenten. Op een telefoon staat hier alleen de lijst met momenten. */
function tijdbalk() {
  const kwartalen = [['2026-10-01', '4e kwartaal 2026'], ['2027-01-01', '1e kwartaal 2027'], ['2027-04-01', '2e kwartaal'], ['2027-07-01', '3e kwartaal'], ['2027-10-01', '4e kwartaal']], vandaag = new Date().toLocaleDateString('sv-SE');
  const banen = [...new Set(PLANNING.momenten.map(m => m[2]))].map(b => {
    const l = PLANNING.momenten.filter(m => m[2] === b);
    return html`<div class="baan momentbaan"><span>${b}</span><div>${l.map(([d, t, , klaar], i) => html`<p class="${klaar ? 'klaar' : ''}" style="left:${plek(d)};max-width:calc(${(dagen(d, l[i + 1]?.[0] || PLANNING.eind) / duur * 100).toFixed(2)}%${l[i + 1] ? ' - 18px' : ''})"><i></i><b>${t}</b><span>${wanneer(d).replace(/ \d{4}$/, '')}</span></p>`)}</div></div>`;
  });
  return html`<div class="tijdbalk" aria-hidden="true"><div class="kwartalen"><span></span><div>${kwartalen.map(([d, t]) => html`<span style="left:${plek(d)}">${t}</span>`)}</div></div>${banen}
    ${PLANNING.banen.map((naam, b) => html`<div class="baan"><span>${naam}</span><div>${PLANNING.balken.filter(x => x[3] === b).map(([van, tot, t]) => html`<p class="balk b${b}" style="left:${plek(van)};width:calc(${(dagen(van, tot) / duur * 100).toFixed(2)}% - 3px)">${t}</p>`)}</div></div>`)}
    ${vandaag > PLANNING.start && vandaag < PLANNING.eind ? html`<div class="vandaag"><i style="left:${plek(vandaag)}"><span>vandaag</span></i></div>` : ''}</div>`;
}
