/** Bronnen: alle gegevens achter de site, met herkomst, licentie en wat eraan ontbreekt. Leest bronnen/register.json. */
import { html, zet, $, $$, ruw, esc } from '../kern/basis.js';
import { link } from '../kern/data.js';

let register, boek = new Map();
export const haal = () => register || (register = fetch(link('bronnen/register.json')).then(r => { if (!r.ok) throw new Error('register.json: ' + r.status); return r.json(); }).then(d => { boek = new Map(d.bronnen.map(b => [b.id, `${b.houder}, ${b.naam}`])); return d; }).catch(e => { register = null; throw e; }));

/** Bronregel onder een cijfer of grafiek, voor één bron of een lijst. De naam wordt ingevuld zodra het register binnen is. */
export function bronregel(id, peil) {
  const lijst = [id].flat();
  haal().then(d => { for (const i of lijst) { $$(`[data-bron="${i}"]`).forEach(e => { e.textContent = boek.get(i) || i; e.removeAttribute('data-bron'); }); } }).catch(() => {});
  return html`<p class="bronregel">${lijst.length > 1 ? 'Bronnen' : 'Bron'}: ${lijst.map((i, nr) => html`${nr ? (lijst.length > 2 ? '; ' : ' en ') : ''}<a href="#bronnen?b=${i}"${boek.has(i) ? '' : html` data-bron="${i}"`}>${boek.get(i) || i}</a>`)}${peil ? `, ${peil}` : ''}</p>`;
}

export async function toon(el, r) {
  zet(el, html`<div class="wikkel sectie"><header><h1>Bronnen</h1><p>Alles op deze site komt uit de bronnen hieronder. Per bron staat erbij van wie die is, van wanneer, onder welke voorwaarden je die mag gebruiken en wat je er niet in ziet.</p></header><div data-v="lijst"></div></div>`);
  const d = await haal(), doel = r.q?.b, n = d.bronnen.length, ruweBestanden = d.bronnen.reduce((s, b) => s + b.ruw.length, 0);
  zet($('[data-v=lijst]', el), html`<div class="bronfilter"><label for="b-zoek">Zoek in ${n} bronnen</label><input id="b-zoek" type="search" autocomplete="off"></div>
    ${d.groepen.map(([g, naam]) => html`<section class="brongroep"><h2>${naam}</h2>${d.bronnen.filter(b => b.groep === g).map(b => html`<details class="uitklap bron" id="b-${b.id}" ${b.id === doel ? html`open` : ''} data-t="${[b.naam, b.houder, b.wat, b.licentie].join(' ').toLowerCase()}"><summary><span><b>${b.naam}</b><span>${b.wat}</span></span><span class="staat">${b.licentie.length > 24 ? 'eigen voorwaarden' : b.licentie}</span></summary>
      <div><dl class="gegevens"><dt>Van wie</dt><dd>${b.houder}</dd><dt>Periode</dt><dd>${b.peil}</dd><dt>Voorwaarden</dt><dd>${b.licentie}</dd>${b.letop ? html`<dt>Let op</dt><dd>${b.letop}</dd>` : ''}
      ${b.link ? html`<dt>Herkomst</dt><dd><a href="${b.link}">${new URL(b.link).hostname.replace(/^www\./, '')}</a></dd>` : ''}${b.ruw.length ? html`<dt>Opgehaald bestand</dt><dd>${b.ruw.map(bestand)}</dd>` : ''}${b.data.length ? html`<dt>Op de site</dt><dd>${b.data.map(bestand)}</dd>` : ''}</dl></div></details>`)}</section>`)}
    <section class="brongroep"><h2>Bekeken, niet gebruikt</h2><ul class="lijst">${d.niet.map(([a, b]) => html`<li><span>${a}</span><span class="stil middel">${b}</span></li>`)}</ul></section>
    <section class="brongroep" id="voorwaarden"><h2>Hergebruik</h2><p>De code van deze site valt onder de EUPL-1.2 en mag je hergebruiken. Voor de gegevens gelden de voorwaarden per bron. De ${ruweBestanden} opgehaalde bestanden staan in de map <a href="https://github.com/jeroenhut/energiebeeld-drenthe/tree/main/bronnen">bronnen</a>, met de scripts die ze ophalen en omrekenen.</p>
      <p>Meetdata: Gezamenlijke netbeheerders 2026. De gezamenlijke regionale netbeheerders behouden hun intellectuele eigendomsrechten (zoals het databankenrecht).</p><p>© OpenStreetMap-bijdragers, voor de hoogspanningslijnen en zonneparken.</p></section>`);
  $('#b-zoek', el).addEventListener('input', e => { const v = e.target.value.trim().toLowerCase(); $$('.bron', el).forEach(b => { b.hidden = !b.dataset.t.includes(v); }); $$('.brongroep', el).forEach(g => { const l = $$('.bron', g); if (l.length) g.hidden = l.every(b => b.hidden); }); });
  if (doel) document.getElementById('b-' + doel)?.scrollIntoView({ block: 'center' });
}
const bestand = p => ruw(`<a class="bestand" href="https://github.com/jeroenhut/energiebeeld-drenthe/${p.endsWith('/') ? 'tree' : 'blob'}/main/${esc(p)}">${esc(p)}</a>`);
