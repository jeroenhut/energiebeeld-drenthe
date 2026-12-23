/** Schil van de site: adres lezen, de juiste pagina laden, zoeken en de kleurstand. */
import { $, $$, zet, html, icoon, diepte, begrippenAan } from './kern/basis.js';
import { grafiekenAan } from './kern/grafiek.js';
import { laadModel } from './kern/model.js';
import { THEMAS, THEMA } from './inhoud/themas.js';

const PAGINAS = {
  start: () => import('./paginas/start.js'), verkennen: () => import('./paginas/verkennen.js'), uitwerken: () => import('./paginas/uitwerken.js'),
  stand: () => import('./paginas/stand.js'), bronnen: () => import('./paginas/bronnen.js'),
};
const TITEL = { start: '', verkennen: 'Verkennen', uitwerken: 'Uitwerken', stand: 'Stand van zaken', bronnen: 'Bronnen' };

/** '#thema/warmte?g=emmen' wordt { pagina, ingang, thema, gebied, vraag }. */
export function leesAdres(hash = location.hash) {
  const [pad, vraag = ''] = decodeURI(hash).replace(/^#\/?/, '').split('?'), [deel, ...rest] = pad.split('/'), q = Object.fromEntries(new URLSearchParams(vraag));
  if (deel === 'thema') return { pagina: 'verkennen', ingang: 'thema', thema: THEMA[rest[0]] ? rest[0] : THEMAS[0].id, gebied: q.g || 'drenthe', q };
  if (deel === 'gebied') return { pagina: 'verkennen', ingang: 'gebied', gebied: rest.join('/') || 'drenthe', thema: THEMA[q.t] ? q.t : null, q };
  if (deel === 'uitwerken') return { pagina: 'uitwerken', gebied: rest.join('/') || null, q };
  if (deel === 'proces') return { pagina: 'stand', q };
  return { pagina: PAGINAS[deel] ? deel : 'start', q };
}

let nu = null, beurt = 0, bezig = false;
async function ga() {
  if (location.hash === '#inhoud') { $('#inhoud').focus(); return; }
  const r = leesAdres(), mijn = ++beurt, el = $('#inhoud');
  $('.kop').classList.remove('open');
  if (nu?.pagina === r.pagina && nu.werkBij) { navigatie(r); nu.werkBij(r); return; }
  if (nu?.pagina !== r.pagina) {
    const wacht = setTimeout(() => el.setAttribute('aria-busy', 'true'), 150);
    try {
      const mod = await PAGINAS[r.pagina]();
      if (mijn !== beurt) return;
      nu?.weg?.(); nu = { pagina: r.pagina };
      const nieuw = document.createElement('main');
      nieuw.id = 'inhoud'; nieuw.tabIndex = -1; nieuw.className = 'p-' + r.pagina;
      el.replaceWith(nieuw);
      document.body.dataset.pagina = r.pagina;
      scrollTo(0, 0); navigatie(r);
      const uit = await mod.toon(nieuw, r);
      if (mijn !== beurt && nu.pagina !== r.pagina) { (typeof uit === 'function' ? uit : uit?.weg)?.(); return; }
      if (typeof uit === 'function') nu.weg = uit; else { nu.weg = uit?.weg; nu.werkBij = uit?.werkBij; }
      if (bezig) nieuw.focus({ preventScroll: true });
      bezig = true;
    } catch (e) {
      console.error(e);
      zet($('#inhoud'), html`<div class="wikkel" style="padding:64px 0"><h1>Dit laadt niet</h1><p style="margin:16px 0 24px">Een bestand is niet opgehaald. Meestal helpt het om de pagina te vernieuwen.</p><button class="knop" type="button" onclick="location.reload()">Vernieuwen</button></div>`);
    } finally { clearTimeout(wacht); }
  }
  if (r.q?.naar) document.getElementById(r.q.naar)?.scrollIntoView({ behavior: 'smooth' });
}

/* ---------- kop en voet ---------- */
function navigatie(r) {
  const g = r.gebied || 'drenthe', nav = [['start', '#start', 1, 'Begrijpen'], ['verkennen', r.pagina === 'verkennen' ? location.hash : `#gebied/${g}`, 2, 'Verkennen'], ['uitwerken', `#uitwerken${r.gebied && r.gebied !== 'drenthe' ? '/' + g : ''}`, 3, 'Uitwerken']];
  zet($('#hoofdnav'), html`${nav.map(([p, h, n, t]) => html`<a href="${h}" ${r.pagina === p ? html`aria-current="page"` : ''}>${diepte(n)}${t}</a>`)}<a href="#stand" ${r.pagina === 'stand' ? html`aria-current="page"` : ''}>Stand van zaken</a><a href="#bronnen" ${r.pagina === 'bronnen' ? html`aria-current="page"` : ''}>Bronnen</a>`);
  document.title = (TITEL[r.pagina] ? TITEL[r.pagina] + ' · ' : '') + 'Energiebeeld Drenthe';
}
function schil() {
  zet($('#extra'), html`<button type="button" id="z-open" aria-label="Zoeken">${icoon('zoek')}<span class="breed">Zoeken</span></button><button type="button" id="kleur" aria-label="Lichte of donkere weergave">${icoon('licht')}</button><button type="button" class="menuknop" id="menu" aria-expanded="false" aria-controls="hoofdnav" aria-label="Menu">${icoon('menu')}</button>`);
  $('#menu').onclick = () => { const o = $('.kop').classList.toggle('open'); $('#menu').setAttribute('aria-expanded', o); };
  $('#kleur').onclick = () => {
    const d = document.documentElement, k = d.dataset.kleur === 'donker' ? 'licht' : 'donker';
    if (k === 'donker') d.dataset.kleur = k; else delete d.dataset.kleur;
    try { localStorage.setItem('kleur', k); } catch { /* opslag staat uit */ }
    dispatchEvent(new CustomEvent('kleurstand'));
  };
  zet($('#voet'), html`<div class="wikkel">
    <div><h4>Energiebeeld Drenthe</h4><p>Proef van de Drentse Energieaanpak: gemeenten, provincie, waterschappen, netbeheerders en maatschappelijke partners werken er samen aan energie. Netbeheerders hebben deze site niet gecontroleerd.</p><p>Meetdata: Gezamenlijke netbeheerders 2026. De gezamenlijke regionale netbeheerders behouden hun intellectuele eigendomsrechten (zoals het databankenrecht).</p></div>
    <div><h4>Op deze site</h4><ul><li><a href="#start">Het verhaal</a></li><li><a href="#thema/wonen">Per thema</a></li><li><a href="#gebied/drenthe">Per gebied</a></li><li><a href="#uitwerken">Gebiedsuitwerking voorbereiden</a></li><li><a href="#stand">Stand van zaken</a></li></ul></div>
    <div><h4>Achtergrond</h4><ul><li><a href="#bronnen">Bronnen en licenties</a></li><li><a href="verdieping/#over">Over de meetdata</a></li><li><a href="verdieping/#wijzigingen">Wijzigingen</a></li><li><a href="https://github.com/jeroenhut/energiebeeld-drenthe">Code en data op GitHub</a></li></ul></div></div>`);
}

/* ---------- zoeken ---------- */
async function zoekvak() {
  const d = $('#zoek'), m = await laadModel();
  const lijst = [...THEMAS.map(t => ({ t: t.naam, s: 'thema', l: '#thema/' + t.id })), ...m.gebieden.map(g => ({ t: g.naam, s: g.soort === 'gemeente' ? 'gemeente' : g.soort === 'provincie' ? 'provincie' : g.soort === 'cluster' ? 'energiecluster' : `${g.soort} in ${m.gebieden[m.gemeenteVan(g.i)].naam}`, l: '#gebied/' + g.id })),
    { t: 'Stand van zaken', s: 'planning en rollen', l: '#stand' }, { t: 'Bronnen', s: 'data en licenties', l: '#bronnen' }];
  const plat = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  lijst.forEach(x => { x.p = plat(x.t); });
  zet(d, html`<div class="zoek"><label class="vh" for="z-in">Zoek een thema, gemeente, wijk of buurt</label><input id="z-in" type="search" autocomplete="off" placeholder="Zoek een gemeente, dorp, buurt of thema" role="combobox" aria-expanded="true" aria-controls="z-uit"><ul id="z-uit"></ul></div>`);
  let op = 0, uit = [];
  const teken = () => zet($('#z-uit'), uit.length ? html`${uit.map((x, i) => html`<li><a href="${x.l}" class="${i === op ? 'op' : ''}">${x.t}<span>${x.s}</span></a></li>`)}` : html`<li><p class="stil" style="padding:12px 14px">Niets gevonden. Probeer de naam van een dorp of gemeente.</p></li>`);
  const zoek = () => {
    const v = plat($('#z-in').value.trim());
    uit = (v ? lijst.filter(x => x.p.includes(v)).sort((a, b) => (b.p === v) - (a.p === v) || b.p.startsWith(v) - a.p.startsWith(v) || lijst.indexOf(a) - lijst.indexOf(b)) : lijst.slice(0, THEMAS.length)).slice(0, 12);
    op = 0; teken();
  };
  $('#z-in').oninput = zoek;
  d.onkeydown = e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); op = (op + (e.key === 'ArrowDown' ? 1 : -1) + uit.length) % uit.length; teken(); $('.op', d)?.scrollIntoView({ block: 'nearest' }); }
    if (e.key === 'Enter' && uit[op]) { e.preventDefault(); location.hash = uit[op].l; d.close(); }
  };
  d.onclick = e => { if (e.target === d || e.target.closest('a')) d.close(); };
  zoek(); d.showModal();
}

schil(); begrippenAan(); grafiekenAan();
document.addEventListener('click', e => { if (e.target.closest('#z-open,[data-zoek]')) zoekvak(); });
document.addEventListener('keydown', e => { if ((e.key === '/' || (e.key === 'k' && (e.metaKey || e.ctrlKey))) && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); zoekvak(); } });
addEventListener('hashchange', ga);
ga();
