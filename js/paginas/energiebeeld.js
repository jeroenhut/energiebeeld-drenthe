/**
 * Het energiebeeld van Drenthe in opbouw: het rapport uit de landelijke handreiking, als blaadjes waar je doorheen bladert.
 * Elke regel op een blaadje is een vraag: vol is een eerste antwoord, half een begin, gestippeld nog niets.
 */
import { html, zet, $, $$, nl, icoon, datum, bewaarAls } from '../kern/basis.js';
import { Notities } from '../kern/notities.js';
import { Stroombeeld, stroomplaatje } from '../vooruit/stroombeeld.js';
import { HOOFDSTUKKEN, DEEL, feitenbasis, telling, standVan } from '../inhoud/energiebeeld.js';
import { haal } from './bronnen.js';

const HOOFD = HOOFDSTUKKEN.filter(h => /\d/.test(h.id)).length, KLEUR = { er: 'goed', deels: 'let', mist: 'leeg' };
const plaats = h => /\d/.test(h.id) ? `Hoofdstuk ${h.id} van ${HOOFD}` : `Bijlage ${h.id.toUpperCase()}`;
const naam = h => /\d/.test(h.id) ? `${h.id}. ${h.titel}` : `Bijlage ${h.id.toUpperCase()}. ${h.titel}`;
const vandaag = () => new Date().toLocaleDateString('sv-SE');

/** De blaadjes van het rapport op een rij. c mag leeg zijn: dan telt wat er in deze browser is ingevuld niet mee. */
export const bladen = (c, nu) => html`<ol class="bladen">${HOOFDSTUKKEN.map(h => { const t = telling(c, [h]); return html`<li class="${h.id === 'a' ? 'bijlagen' : ''}"><a href="#uitwerken/drenthe?h=${h.id}" data-h="${h.id}" ${h.id === nu ? html`aria-current="page"` : ''}>
  <span class="blaadje" aria-hidden="true"><b>${h.id.toUpperCase()}</b>${h.vragen.map(q => html`<i class="${standVan(q, c)}"></i>`)}</span><span class="bladnaam"><span class="vh">${plaats(h)}: </span>${h.kort}<span class="vh">, ${t.er} van ${t.samen} vragen met een eerste antwoord</span></span></a></li>`; })}</ol>`;
export const bladleg = t => html`<ul class="bladleg">${Object.entries(DEEL).map(([k, n]) => html`<li><span class="blaadje regel" aria-hidden="true"><i class="${k}"></i></span><b>${nl(t[k])}</b> ${n}</li>`)}</ul>`;

/* ---------- een antwoord op het scherm ---------- */
const run = r => typeof r !== 'object' ? r : r.naar ? html`<a href="${r.naar}" ${/^http/.test(r.naar) ? html`rel="noopener"` : ''}>${r.t}</a>` : r.vet ? html`<b>${r.t}</b>` : r.t;
const lopen = l => (Array.isArray(l) ? l : [l]).map(run);
function blok(b, papier) {
  if (typeof b === 'string' || Array.isArray(b)) return html`<p>${lopen(b)}</p>`;
  if (b.stromen) return html`<figure class="rfiguur"><div class="stroombeeld" data-stromen="${b.stromen}"></div><figcaption class="klein stil">${b.onder}</figcaption></figure>`;
  const kop = b.titel ? html`<h4>${b.titel}</h4>` : '';
  if (b.punten) return html`${kop}<ul class="rpunten">${b.punten.map(p => html`<li>${lopen(p)}</li>`)}</ul>`;
  const tabel = html`<div class="schuif"><table class="rtabel ${b.getal ? 'getal' : ''}">${b.getal || !b.deel ? '' : html`<colgroup>${b.deel.map(d => html`<col style="width:${Math.round(d / b.deel.reduce((x, y) => x + y) * 100)}%">`)}</colgroup>`}<thead><tr>${b.kop.map(k => k ? html`<th scope="col">${k}</th>` : html`<td></td>`)}</tr></thead><tbody>${b.rijen.map(r => html`<tr>${r.map((v, i) => i ? html`<td>${lopen(v)}</td>` : html`<th scope="row">${lopen(v)}</th>`)}</tr>`)}</tbody></table></div>`;
  return b.dicht && !papier ? html`<details class="uitklap"><summary>${b.dicht}</summary>${tabel}</details>` : html`${kop}${tabel}`;
}
/** Eén vraag die niet lukt, mag de rest van het rapport niet meenemen. */
function antwoord(q, c) { try { return q.antwoord?.(c) ?? null; } catch (e) { console.error(q.v, e); return null; } }
function vraag(q, c, papier) {
  const s = standVan(q, c), a = antwoord(q, c);
  return html`<section class="rvraag"><div class="rantwoord"><h3>${q.v}</h3>${a ? a.map(b => blok(b, papier)) : html`<p class="stil">Hier staat nog niets.</p>`}</div>
    <aside><span class="staat ${KLEUR[s]}">${DEEL[s]}</span>${q.mist ? html`<p><b>Nog nodig</b>${q.mist}</p>` : ''}${q.wie ? html`<p><b>Wie</b>${q.wie}</p>` : ''}</aside></section>`;
}

export async function maak(el, m, r) {
  const c = await feitenbasis(m, await haal()), n = new Notities('drenthe'), t = telling(c);
  let nu = null, beeld = null;
  zet(el, html`<div class="wikkel rapport"><header class="dossierkop"><div><p class="stil"><a href="#uitwerken">Uitwerken</a> <i aria-hidden="true">/</i> Provincie</p><h1>Energiebeeld Drenthe in opbouw</h1></div>
      <div class="knoppen geenprint"><button type="button" class="knop" data-doe="word">${icoon('laad')} Word-bestand</button><button type="button" class="knop stil2" data-doe="print">${icoon('print')} Afdrukken</button></div>
      <p class="middel stil">Dit rapport moet in september 2027 klaar zijn. De hoofdstukken en vragen komen uit de landelijke handreiking. Per vraag lees je wat er nu al te zeggen is, wat er nog nodig is en wie dat kan leveren. Het is een concept: de partners hebben de tekst nog niet besproken.</p></header>
    <nav class="geenprint" aria-label="Hoofdstukken">${bladen(c)}</nav>
    <div class="bladregel geenprint"><p>Van de <b>${nl(t.samen)}</b> vragen:</p>${bladleg(t)}</div>
    <div data-v="blad" class="geenprint"></div><div data-v="papier" class="alleenprint"></div></div>`);
  const vak = $('[data-v=blad]', el), papier = $('[data-v=papier]', el), strook = $('.bladen', el);

  function sla(h) {
    const i = HOOFDSTUKKEN.indexOf(h), buur = [HOOFDSTUKKEN[i - 1], HOOFDSTUKKEN[i + 1]];
    beeld?.weg(); beeld = null; nu = h.id;
    $$('a', strook).forEach(a => { if (a.dataset.h === h.id) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    const a = $('[aria-current]', strook); strook.scrollTo({ left: a.offsetLeft - strook.clientWidth / 2 + a.offsetWidth / 2, behavior: 'smooth' });
    zet(vak, html`<article class="rblad"><header><p class="stil middel">${plaats(h)}</p><h2 tabindex="-1">${h.titel}</h2></header>${h.vragen.map(q => vraag(q, c))}
        <section class="rvraag"><label class="notitie"><span>Eigen tekst bij dit hoofdstuk. ${n.kan ? 'Die blijft in deze browser en gaat mee in het Word-bestand.' : 'Je browser bewaart hier niets; maak het Word-bestand voordat je de pagina sluit.'}</span><textarea data-veld="hs-${h.id}" rows="3" style="--rijen:3">${n.d.punt['hs-' + h.id]?.tekst || ''}</textarea></label></section></article>
      <nav class="verder" aria-label="Verder bladeren">${buur.map((b, k) => b ? html`<a href="#uitwerken/drenthe?h=${b.id}" class="${k ? 'volgende' : 'vorige'}"><span>${k ? 'Volgende' : 'Vorige'}</span><b>${b.kort}</b>${icoon('pijl')}</a>` : html`<span></span>`)}</nav>`);
    const s = $('[data-stromen]', vak);
    if (s) { beeld = new Stroombeeld(s); beeld.zet(c.stromen(+s.dataset.stromen), c.stroomtop(+s.dataset.stromen), 'Energiestromen van Drenthe in 2050, van bron naar gebruik. De tabel hieronder noemt de belangrijkste cijfers.', 0); }
  }
  function werkBij(r) {
    const h = HOOFDSTUKKEN.find(x => x.id === r.q.h) || HOOFDSTUKKEN[0]; if (h.id === nu) return;
    const onderaan = nu && !strook.contains(document.activeElement);           // via Vorige of Volgende: begin bovenaan het nieuwe blad
    sla(h);
    if (onderaan) { strook.scrollIntoView({ block: 'start' }); $('h2', vak).focus({ preventScroll: true }); }
  }

  el.addEventListener('input', e => { const v = e.target.dataset.veld; if (v) n.zetPunt(v, { tekst: e.target.value.trim() }); });
  el.addEventListener('click', async e => {
    const b = e.target.closest('[data-doe]'); if (!b) return;
    if (b.dataset.doe === 'print') { print(); return; }
    const oud = b.innerHTML; b.disabled = true; b.textContent = 'Bezig';
    try { await word(c, n); } catch (f) { console.error(f); b.textContent = 'Dat lukte niet'; await new Promise(k => setTimeout(k, 2500)); }
    b.innerHTML = oud; b.disabled = false;
  });
  // Op papier komt het hele rapport, niet alleen het blad dat openligt.
  const voor = () => {
    zet(papier, html`<p class="klein">Afgedrukt op ${datum(vandaag())} vanaf de proefsite Energiebeeld Drenthe. De cijfers zijn indicatief en niet gecontroleerd door de netbeheerders.</p>${HOOFDSTUKKEN.map(h => html`<article class="rblad"><h2>${naam(h)}</h2>${h.vragen.map(q => vraag(q, c, true))}${n.d.punt['hs-' + h.id]?.tekst ? html`<p class="opgeschreven">${n.d.punt['hs-' + h.id].tekst}</p>` : ''}</article>`)}`);
    $$('[data-stromen]', papier).forEach(s => { const f = document.createElement('img'); f.alt = ''; f.src = plaatje(c, +s.dataset.stromen).toDataURL('image/png'); s.replaceChildren(f); });
  }, na = () => papier.replaceChildren();
  addEventListener('beforeprint', voor); addEventListener('afterprint', na);
  werkBij(r);
  return { werkBij, weg() { beeld?.weg(); removeEventListener('beforeprint', voor); removeEventListener('afterprint', na); } };
}

const plaatje = (c, jaar) => stroomplaatje(c.stromen(jaar), c.stroomtop(jaar));

/* ---------- Word ---------- */
async function word(c, n) {
  const { Word } = await import('../kern/docx.js'), dag = datum(vandaag()), w = new Word('Energiebeeld Drenthe', `Energiebeeld Drenthe in opbouw, ${dag}`), klein = t => ({ t, klein: true, grijs: true }), site = location.origin + location.pathname;
  const loop = r => typeof r === 'object' && r.naar ? w.link(r.t, /^http/.test(r.naar) ? r.naar : site + r.naar) : r, regel = l => (Array.isArray(l) ? l : [l]).map(loop);
  w.titelblad('Energiebeeld Drenthe', `Concept in opbouw, ${dag}`);
  w.alinea([klein('Gemaakt met de proefsite Energiebeeld Drenthe van de Drentse Energieaanpak. De indeling volgt de landelijke Handreiking energiebeelden. De partners hebben de tekst nog niet besproken. De cijfers zijn indicatief en niet gecontroleerd door de netbeheerders. Dit document stelt geen prioriteiten en zegt niets toe over aansluitingen of transportcapaciteit.')]);
  w.alinea([{ t: 'Hoe ver is dit concept?', vet: true }]);
  w.tabel(['Hoofdstuk', 'Vragen', ...Object.values(DEEL).map(d => d[0].toUpperCase() + d.slice(1))], [...HOOFDSTUKKEN.map(h => { const t = telling(c, [h]); return [naam(h), t.samen, t.er, t.deels, t.mist].map(String); }), Object.values((({ samen, er, deels, mist }) => ({ a: 'Samen', samen, er, deels, mist }))(telling(c))).map(v => [{ t: String(v), vet: true }])], [5, 1, 1.6, 1.2, 1.2], true);
  for (const h of HOOFDSTUKKEN) {
    w.kop(1, naam(h));
    for (const q of h.vragen) {
      w.kop(2, q.v);
      const a = antwoord(q, c);
      if (!a) w.alinea([{ t: 'Nog in te vullen.', grijs: true }]);
      for (const b of a || []) {
        if (typeof b === 'string' || Array.isArray(b)) { w.alinea(regel(b)); continue; }
        if (b.stromen) { const f = plaatje(c, b.stromen), png = new Uint8Array(await (await new Promise(k => f.toBlob(k, 'image/png'))).arrayBuffer()); w.beeld(png, f.width, f.height, b.onder); w.alinea([klein(b.onder)]); continue; }
        if (b.titel) w.alinea([{ t: b.titel, vet: true }]);
        if (b.punten) b.punten.forEach(p => w.punt(regel(p))); else w.tabel(b.kop, b.rijen.map(r => r.map(regel)), b.deel, b.getal);
      }
      if (q.mist) w.alinea([{ t: 'Nog nodig: ', vet: true, grijs: true }, { t: q.mist + (q.wie ? ` (${q.wie})` : ''), grijs: true }]);
    }
    const eigen = n.d.punt['hs-' + h.id]?.tekst;
    if (eigen) { w.kop(2, 'Eigen tekst'); for (const r of eigen.split('\n')) w.alinea(r); }
  }
  w.alinea([klein('Meetdata: Gezamenlijke netbeheerders 2026. De gezamenlijke regionale netbeheerders behouden hun intellectuele eigendomsrechten (zoals het databankenrecht).')]);
  bewaarAls(w.bestand(), `energiebeeld-drenthe-concept-${vandaag()}.docx`);
}
