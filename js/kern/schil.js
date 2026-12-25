/** Kop, voet, zoeken en de kleurstand. De hoofdsite en de verdieping gebruiken dezelfde schil. */
import { $, zet, html, icoon, diepte } from './basis.js';
import { laadModel } from './model.js';
import { json } from './data.js';
import { THEMAS } from '../inhoud/themas.js';
import { VERDIEPING } from '../inhoud/verdieping.js';

/** Pad naar de hoofdsite: leeg op de hoofdsite zelf, '../' in de verdieping (staat op <body data-thuis>). */
const THUIS = document.body.dataset.thuis ?? '';
const TITEL = { ontdek: 'Ontdekken', verkennen: 'Verkennen', vooruit: 'Vooruitkijken', uitwerken: 'Uitwerken', stand: 'Stand van zaken', bronnen: 'Bronnen', zonnepark: 'Van zonnepark naar bedrijventerrein' };

export function navigatie(r) {
  const g = r.gebied || 'drenthe', hier = p => r.pagina === p ? html`aria-current="page"` : '';
  const diep = [['start', '#start', 1, 'Begrijpen'], ['ontdek', '#ontdek', 1, 'Ontdekken'], ['verkennen', r.pagina === 'verkennen' ? location.hash : `#thema/ruimte${g === 'drenthe' ? '' : '?g=' + g}`, 2, 'Verkennen'], ['vooruit', r.pagina === 'vooruit' ? location.hash : '#vooruit', 2, 'Vooruitkijken'], ['uitwerken', `#uitwerken${r.gebied && r.gebied !== 'drenthe' ? '/' + g : ''}`, 3, 'Uitwerken']];
  zet($('#hoofdnav'), html`${diep.map(([p, h, n, t]) => html`<a href="${THUIS + h}" ${hier(p)}>${diepte(n)}${t}</a>`)}<a href="${THUIS}#stand" ${hier('stand')}>Stand van zaken</a><a href="${THUIS}#bronnen" ${hier('bronnen')}>Bronnen</a>`);
  document.title = (r.titel || TITEL[r.pagina] ? `${r.titel || TITEL[r.pagina]} · ` : '') + 'Energiebeeld Drenthe';
}

export function schilAan() {
  zet($('#extra'), html`<button type="button" id="z-open" aria-label="Zoeken">${icoon('zoek')}<span class="breed">Zoeken</span></button><button type="button" id="kleur" aria-label="Lichte of donkere weergave">${icoon('licht')}</button><button type="button" class="menuknop" id="menu" aria-expanded="false" aria-controls="hoofdnav" aria-label="Menu">${icoon('menu')}</button>`);
  $('#menu').onclick = () => { const o = $('.kop').classList.toggle('open'); $('#menu').setAttribute('aria-expanded', o); };
  $('#kleur').onclick = () => {
    const d = document.documentElement, k = d.dataset.kleur === 'donker' ? 'licht' : 'donker';
    if (k === 'donker') d.dataset.kleur = k; else delete d.dataset.kleur;
    try { localStorage.setItem('kleur', k); } catch { /* opslag staat uit */ }
    dispatchEvent(new CustomEvent('kleurstand'));
  };
  // De rand van de browser op een telefoon krijgt de kleur van de pagina: donker bij het verhaal, licht op een lichte pagina.
  const rand = $('meta[name=theme-color]'), kop = $('.kop'), kleurRand = () => { rand.content = kop.classList.contains('nacht') ? '#170b1e' : document.documentElement.dataset.kleur === 'donker' ? '#130a18' : '#f5f3f7'; };
  const meekijken = new MutationObserver(kleurRand); meekijken.observe(kop, { attributeFilter: ['class'] }); meekijken.observe(document.documentElement, { attributeFilter: ['data-kleur'] }); kleurRand();
  // Papier is wit: afdrukken gaat altijd met de lichte kleuren.
  const d = document.documentElement.dataset; let scherm;
  addEventListener('beforeprint', () => { scherm = d.kleur; delete d.kleur; });
  addEventListener('afterprint', () => { if (scherm) d.kleur = scherm; });
  const links = (kop, l) => html`<div><h4>${kop}</h4><ul>${l.map(([h, t]) => html`<li><a href="${h}">${t}</a></li>`)}</ul></div>`;
  zet($('#voet'), html`<div class="wikkel">
    <div><h4>Energiebeeld Drenthe</h4><p>Proef van de Drentse Energieaanpak: gemeenten, provincie, waterschappen, netbeheerders en maatschappelijke partners werken er samen aan energie. De partners hebben deze site niet gecontroleerd.</p><p>Meetdata: Gezamenlijke netbeheerders 2026. De gezamenlijke regionale netbeheerders behouden hun intellectuele eigendomsrechten (zoals het databankenrecht).</p></div>
    ${links('Op deze site', [['#start', 'Het verhaal'], ['#ontdek', 'Ontdekken: raad en ontdek'], ['#thema/ruimte', 'Ruimte en thema’s'], ['#gebied/drenthe', 'Per gebied'], ['#vooruit', 'Vooruitkijken naar 2050'], ['#uitwerken/drenthe', 'Energiebeeld in opbouw'], ['#uitwerken', 'Gebiedsuitwerking voorbereiden'], ['#stand', 'Stand van zaken']].map(([h, t]) => [THUIS + h, t]))}
    ${links('Achtergrond', [[THUIS + 'verdieping/', 'Verdieping: alle kaarten en tabellen'], [THUIS + '#bronnen', 'Bronnen en licenties'], [THUIS + 'verdieping/#over', 'Rekenwijze en beperkingen'], [THUIS + 'verdieping/#wijzigingen', 'Wijzigingen'], ['https://github.com/jeroenhut/energiebeeld-drenthe', 'Code en data op GitHub']])}</div>`);
  document.addEventListener('click', e => { if (e.target.closest('#z-open,[data-zoek]')) zoekvak(); });
  document.addEventListener('keydown', e => { if ((e.key === '/' || (e.key === 'k' && (e.metaKey || e.ctrlKey))) && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); zoekvak(); } });
  addEventListener('hashchange', () => { $('.kop').classList.remove('open'); $('#menu').setAttribute('aria-expanded', false); });
}

/* ---------- zoeken ---------- */
const plat = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Alles wat te vinden is: thema's, gebieden, losse pagina's en de verdieping. */
function vindbaar(m) {
  const soort = g => ['gemeente', 'provincie'].includes(g.soort) ? g.soort : g.soort === 'cluster' ? 'energiecluster' : `${g.soort} in ${m.gebieden[m.gemeenteVan(g.i)].naam}`;
  return [...THEMAS.map(t => [t.naam, 'thema', '#thema/' + t.id]), ...m.gebieden.map(g => [g.naam, soort(g), '#gebied/' + g.id]), ['Van nu naar 2050', 'vooruitkijken', '#vooruit/nu'], ['Uur voor uur: tekort en overschot', 'vooruitkijken', '#vooruit/uren'], ['Drenthe en de buurprovincies', 'vooruitkijken', '#vooruit/buren'], ['Energie in Drenthe vanaf 1500', 'geschiedenis', '#vooruit/nu?j=1900&naar=eeuwen'],
    ...[[1500, 'haardvuur en trekdieren'], [1800, 'turf uit eigen veen'], [1900, 'turf voor het hele land'], [1950, 'steenkool en olie'], [1990, 'aardgas'], [2010], [2020]].map(([j, t]) => [`Energie in ${j}${t ? ': ' + t : ''}`, 'geschiedenis', '#vooruit/nu?j=' + j]),
    ...[['Ontdekken: vragen over de cijfers', ''], ['Genoeg stroom, verkeerd uur', '/zelf'], ['Alles wacht op één station', '/station'], ['Warmte die er al ligt', '/warmte'], ['De buur die niemand merkt', '/buur'], ['Stroom van over de sloot', '/buren']].map(([t, l]) => [t, 'ontdekken', '#ontdek' + l]), ['Van zonnepark naar bedrijventerrein, bij Coevorden', 'voorbeeld', '#zonnepark'], ['Bouw je eigen scenario voor 2050 (ETM)', 'vooruitkijken', '#vooruit/verschil'], ['Uitgangspunten voor 2040 en 2050 (ETM)', 'vooruitkijken', '#vooruit/uitgangspunten'], ['Energiebeeld Drenthe in opbouw', 'rapport', '#uitwerken/drenthe'], ['Stand van zaken', 'planning en rollen', '#stand'], ['Bronnen', 'data en licenties', '#bronnen'],
    ...VERDIEPING.flatMap(g => g.paginas.map(p => [p.naam, 'verdieping', 'verdieping/#' + p.id]))].map(([t, s, l]) => ({ t, s, l: THUIS + l, p: plat(t) }));
}

async function zoekvak() {
  const d = $('#zoek'), [m, { DIEPNAMEN }, ibis] = await Promise.all([laadModel(), import('../inhoud/dieper.js'), json('ibis')]);
  const lijst = [...vindbaar(m), ...ibis.t.map(x => ({ t: x.n, s: `bedrijventerrein in ${x.gem}`, l: `${THUIS}#terrein/${x.id}`, p: plat(x.n) })), ...DIEPNAMEN.map(([t, k]) => ({ t, s: 'vooruitkijken', l: `${THUIS}#vooruit/nu?kijk=${k}`, p: plat(t) }))];
  zet(d, html`<div class="zoek"><label class="vh" for="z-in">Zoek een thema, gemeente, wijk of buurt</label><input id="z-in" type="search" autocomplete="off" placeholder="Zoek een gemeente, dorp, buurt of thema" role="combobox" aria-expanded="true" aria-controls="z-uit"><ul id="z-uit" role="listbox" aria-label="Gevonden"></ul></div>`);
  let op = 0, uit = [];
  const teken = () => {
    $('#z-in').setAttribute('aria-activedescendant', uit.length ? 'z-' + op : '');
    zet($('#z-uit'), uit.length ? html`${uit.map((x, i) => html`<li id="z-${i}" role="option" aria-selected="${i === op}"><a href="${x.l}" class="${i === op ? 'op' : ''}" tabindex="-1">${x.t}<span>${x.s}</span></a></li>`)}` : html`<li role="option" aria-disabled="true" aria-selected="false"><p class="stil" style="padding:12px 14px">Niets gevonden. Probeer de naam van een dorp of gemeente.</p></li>`);
  };
  const zoek = () => {
    const v = plat($('#z-in').value.trim());
    uit = (v ? lijst.filter(x => x.p.includes(v)).sort((a, b) => (b.p === v) - (a.p === v) || b.p.startsWith(v) - a.p.startsWith(v) || lijst.indexOf(a) - lijst.indexOf(b)) : lijst.slice(0, THEMAS.length)).slice(0, 12);
    op = 0; teken();
  };
  $('#z-in').oninput = zoek;
  d.onkeydown = e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); op = (op + (e.key === 'ArrowDown' ? 1 : -1) + uit.length) % uit.length; teken(); $('.op', d)?.scrollIntoView({ block: 'nearest' }); }
    if (e.key === 'Enter' && uit[op]) { e.preventDefault(); location.href = uit[op].l; d.close(); }
  };
  d.onclick = e => { if (e.target === d || e.target.closest('a')) d.close(); };
  zoek(); d.showModal();
}
