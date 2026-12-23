/** Menu van de verdieping: alle pagina's naar de vijf elementen, met de kopjes van de open pagina eronder. Ook het overzicht en de bronregel. */
import { $, $$, html, zet, datum, hoofdletter, begrippenAan } from '../../js/kern/basis.js';
import { schilAan, navigatie } from '../../js/kern/schil.js';
import { VERDIEPING, DIEP } from '../../js/inhoud/verdieping.js';
import { WIJZIGINGEN } from '../../js/inhoud/wijzigingen.js';
import { haal } from '../../js/paginas/bronnen.js';

const nu = () => { const id = location.hash.slice(1).split('?')[0]; return DIEP[id] ? id : null; };
const hier = aan => aan ? html`aria-current="page"` : '';
const dicht = () => { $('.zij').classList.remove('open'); $('#zijknop').setAttribute('aria-expanded', false); };

function menu(id) {
  zet($('#zijnav'), html`<a href="#" ${hier(!id)}>Overzicht</a>${VERDIEPING.map(g => html`<section><h2>${g.groep}</h2><ul>${g.paginas.map(p => html`<li><a href="#${p.id}" ${hier(p.id === id)}>${p.naam}</a>${p.id === id ? html`<ul id="kopjes"></ul>` : ''}</li>`)}</ul></section>`)}`);
  $('#zijknop b').textContent = id ? DIEP[id].naam : 'Overzicht';
  dicht();
}

function overzicht() {
  zet($('#v-overzicht'), html`<header class="diepkop"><h1>Verdieping</h1><p class="lead">Alle kaarten, tabellen en rekenhulpen achter het energiebeeld, geordend naar de vijf elementen uit de landelijke handreiking.</p></header>
    ${VERDIEPING.map(g => html`<section class="diepgroep"><h2>${g.groep}</h2><ul>${g.paginas.map(p => html`<li><a href="#${p.id}"><b>${p.naam}</b><span>${p.kort}</span></a></li>`)}</ul></section>`)}`);
}

function wijzigingen() {
  zet($('#v-wijzigingen'), html`<h1>Wijzigingen</h1><p class="lead">Wat er per datum aan de site is toegevoegd of veranderd. Pagina’s heten hier zoals ze op dat moment heetten.</p>
    ${WIJZIGINGEN.map(d => html`<section class="log"><h2>${d.datum ? datum(d.datum) : d.naam}</h2><ul>${d.regels.map(([soort, tekst]) => html`<li><b>${hoofdletter(soort)}</b><span>${tekst}</span></li>`)}</ul></section>`)}`);
}

/* ---------- kopjes van de open pagina ---------- */
let koppen = [], kijker = null, wacht;
function kopjes(id) {
  const vak = $('#kopjes'), blad = $('#v-' + id);
  if (!vak || !blad) return;
  const zichtbaar = h => h.offsetParent && h.textContent.trim() && !h.closest('.card,.kpi,.side,table');
  koppen = $$('h2', blad).filter(zichtbaar);
  if (koppen.length < 2) koppen = $$('h2,h3', blad).filter(zichtbaar);
  zet(vak, html`${koppen.map((h, i) => html`<li><button type="button" data-kop="${i}">${h.textContent.trim().replace(/\s+/g, ' ')}</button></li>`)}`);
  plek();
}
/** Markeert het kopje waar je bent. */
function plek() {
  const k = $$('#kopjes button');
  if (!k.length) return;
  const op = koppen.findLastIndex(h => h.getBoundingClientRect().top < innerHeight * .3);
  k.forEach((b, i) => b.classList.toggle('op', i === op));
}
/** Een pagina wordt pas zichtbaar en gevuld als de gegevens binnen zijn: de kopjes lopen dan mee. */
function volg(id) {
  kijker?.disconnect();
  const blad = $('#v-' + id);
  if (!blad) return;
  kopjes(id);
  kijker = new MutationObserver(() => { clearTimeout(wacht); wacht = setTimeout(() => kopjes(id), 300); });
  kijker.observe(blad, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
}

/* ---------- bronnen onder de pagina ---------- */
async function bronnen(id) {
  const vak = $('#bronregel'), l = DIEP[id]?.bronnen ?? [];
  vak.hidden = !l.length;
  if (!l.length) return;
  const d = await haal();
  zet(vak, html`<b>Bronnen op deze pagina</b> ${l.map(b => d.bronnen.find(x => x.id === b)).filter(Boolean).map((b, i) => html`${i ? ' · ' : ''}<a href="../#bronnen?b=${b.id}">${b.houder}, ${b.naam}</a>`)}. Bewerking door de Drentse Energieaanpak. <a href="#over">Rekenwijze en beperkingen</a>`);
}

function pagina() {
  const id = nu();
  navigatie({ pagina: 'verdieping', titel: id ? DIEP[id].naam : 'Verdieping' });
  menu(id);
  volg(id ?? 'overzicht');
  bronnen(id).catch(e => console.error(e));
}

schilAan(); begrippenAan(); overzicht(); wijzigingen();
$('#zijknop').onclick = () => $('#zijknop').setAttribute('aria-expanded', $('.zij').classList.toggle('open'));
$('#zijnav').addEventListener('click', e => {
  const b = e.target.closest('[data-kop]');
  if (b) { koppen[+b.dataset.kop].scrollIntoView({ behavior: 'smooth' }); dicht(); }
});
addEventListener('scroll', () => requestAnimationFrame(plek), { passive: true });
addEventListener('hashchange', pagina);
pagina();
