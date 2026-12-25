/**
 * Ontdekken: korte speurtochten. Je raadt eerst, de kaart laat het antwoord zien, en aan het eind heb je een vondst voor een echte plek.
 * Daarna kun je dezelfde tocht overdoen op een vergelijkbare plek, bijvoorbeeld in je eigen gemeente. De inhoud staat in js/inhoud/vondsten.js.
 */
import { html, zet, $, nl, icoon } from '../kern/basis.js';
import { laadModel } from '../kern/model.js';
import { balken } from '../kern/grafiek.js';
import { Kaart } from '../kaart/kaart.js';
import { Notities } from '../kern/notities.js';
import { VONDSTEN, VONDST, laadPlekken, laadAlles, besteplek, lokzin, gevonden, bewaarVondst, wisVondsten, eigenGemeente, kiesGemeente } from '../inhoud/vondsten.js';
import { bronregel } from './bronnen.js';

const adres = (v, p, einde) => `#ontdek/${v.id}?p=${p.id}${einde ? '&s=vondst' : ''}`;
/** Welke soorten vondsten iemand al had, los van de plek. */
const klaar = () => new Set(Object.keys(gevonden()).map(k => k.split('|')[0]));

export async function toon(el, r) {
  zet(el, html`<div class="ontdek"><p class="wikkel stil" style="padding-block:64px">Even geduld</p></div>`);
  const m = await laadModel(), c = await laadPlekken(m), vak = $('.ontdek', el);
  if (!el.isConnected) return () => {};
  let tocht = null;
  async function werkBij(r) {
    const v = VONDST[r.id];
    if (!v) { tocht?.weg(); tocht = null; document.title = 'Ontdekken · Energiebeeld Drenthe'; scrollTo(0, 0); return overzicht(vak, m, c); }
    const alles = await laadAlles(m), p = v.plekken(alles).filter(x => x.id === r.q.p).sort((a, b) => b.score - a.score)[0] || besteplek(alles, v, eigenGemeente(m)) || besteplek(alles, v);
    if (!el.isConnected) return;
    document.title = `${v.naam} · Energiebeeld Drenthe`; scrollTo(0, 0);
    tocht ||= new Tocht(vak, m, alles); tocht.begin(v, p, r.q.s === 'vondst');
  }
  await werkBij(r);
  return { werkBij, weg: () => tocht?.weg() };
}

/* ---------- het overzicht ---------- */
export const gemeenteveld = (m, kop = 'Begin in je eigen gemeente') => html`<label class="eigen"><span>${kop}</span><select data-eigen><option value="">Drenthe</option>${m.gemeenten.map(i => html`<option value="${m.gebieden[i].id}" ${eigenGemeente(m) === m.gebieden[i].id ? html`selected` : ''}>${m.gebieden[i].naam}</option>`)}</select></label>`;

/** De kaartjes, elk met de vraag voor een echte plek. Met een eigen gemeente staat de vraag van die gemeente vooraan, en blijft weg wat daar niet speelt. */
export function kaartjes(m, c) {
  const gem = eigenGemeente(m), l = gevonden();
  const lijst = gem ? [VONDST.eigen, ...VONDSTEN.filter(v => v.id !== 'eigen')].filter(v => besteplek(c, v, gem)) : VONDSTEN;
  return html`<ol class="tochten">${lijst.map(v => {
    const p = besteplek(c, v, gem), af = l[`${v.id}|${p.id}`];
    return html`<li style="--k:var(--${v.kleur})" class="${af ? 'af' : ''}"><a href="${adres(v, p)}"><span class="schaal">${icoon(v.icoon)}${v.id === 'zelf' && p.gebied ? 'Gemeente' : v.schaal}${af ? html`<span class="vink">${icoon('vink')}gevonden</span>` : ''}</span><b>${lokzin(v, p)}</b><span class="naar">${af ? 'Bekijk je vondst opnieuw' : 'Zoek het uit'}${icoon('pijl')}</span></a></li>`;
  })}</ol>`;
}

function overzicht(vak, m, c) {
  const l = Object.entries(gevonden()).filter(([k]) => VONDST[k.split('|')[0]]).sort((a, b) => b[1].op.localeCompare(a[1].op)), n = klaar().size;
  zet(vak, html`<div class="wikkel ontdekblad"><header><h1>Ontdek wat er in de cijfers zit</h1><p class="intro">Vragen over stroom en warmte in Drenthe. Kies je gemeente voor de vragen die daar spelen. Je raadt eerst, dan laat de kaart het zien. Je eindigt met een vondst over een echte plek, en je kunt hem daarna op andere plekken overdoen.</p>
      <div class="ontdekkeus">${gemeenteveld(m)}<p class="teller">${stippen(n)}<span>${n ? `${n} van ${VONDSTEN.length} gevonden` : `Elke vraag duurt ongeveer 2 minuten`}</span></p></div></header>
    ${kaartjes(m, c)}
    ${l.length ? html`<section class="oogst"><h2>Jouw vondsten</h2><ul>${l.map(([k, x]) => { const [a, b] = k.split('|'); return html`<li style="--k:var(--${VONDST[a].kleur})"><a href="#ontdek/${a}?p=${b}&s=vondst">${icoon('vink')}<span>${x.zin}</span></a></li>`; })}</ul><p class="klein stiller">Dit staat alleen in deze browser. <button type="button" class="linkknop" data-wis>Wis mijn vondsten</button></p></section>` : ''}
    <section class="zelfverder"><h2>Liever zelf op zoek?</h2><ul class="linklijst"><li><a href="#thema/ruimte">Zie waar plannen elkaar raken op de kaart</a></li><li><a href="#gebied/${eigenGemeente(m) || 'drenthe'}">Bekijk alles over één gemeente, wijk of buurt</a></li><li><a href="#terrein">Kies een bedrijventerrein</a></li><li><a href="#vooruit/verschil">Bouw een scenario voor 2050</a></li></ul></section></div>`);
  $('[data-eigen]', vak).onchange = e => { kiesGemeente(e.target.value); overzicht(vak, m, c); $('[data-eigen]', vak).focus({ preventScroll: true }); };
  const wis = $('[data-wis]', vak); if (wis) wis.onclick = () => { wisVondsten(); overzicht(vak, m, c); $('h1', vak).focus(); };
}
const stippen = n => html`<span class="stippen" aria-hidden="true">${VONDSTEN.map((_, i) => html`<i class="${i < n ? 'ja' : ''}"></i>`)}</span>`;

/* ---------- een speurtocht ---------- */
class Tocht {
  constructor(vak, m, c) {
    this.m = m; this.c = c;
    zet(vak, html`<div class="verken tocht"><div class="paneel"></div><div class="kaartvak"></div></div>`);
    this.paneel = $('.paneel', vak);
    this.kaart = new Kaart($('.kaartvak', vak), m, () => {}, () => {});
    this.paneel.addEventListener('click', e => this.klik(e)); this.paneel.addEventListener('change', e => this.wissel(e));
  }
  weg() { this.kaart.weg(); }

  begin(v, p, einde) {
    this.v = v; this.p = p; this.gem = null; this.stappen = v.stappen(this.c, p); this.gegokt = [];
    this.n = einde ? this.stappen.length : 0; this.toon();
  }
  klik(e) {
    const k = e.target.closest('[data-gok]'), d = e.target.closest('[data-doe]')?.dataset.doe;
    if (k && this.gegokt[this.n] == null) { this.gegokt[this.n] = +k.dataset.gok; this.toon(); }
    else if (d === 'verder') { this.n++; this.toon(); }
    else if (d === 'terug') { this.n--; this.gegokt.length = this.n; this.toon(); }
    else if (d === 'bewaar') this.bewaar();
    else if (d === 'opnieuw') { this.n = 0; this.gegokt = []; this.toon(); }
  }
  wissel(e) { if (e.target.matches('[data-eigen]')) { kiesGemeente(e.target.value); zet($('.elders', this.paneel), this.elders()); $('[data-eigen]', this.paneel).focus({ preventScroll: true }); } }

  toon() {
    const { v, p, n, stappen } = this, open = this.gegokt[n] == null, einde = n >= stappen.length, s = stappen[Math.min(n, stappen.length - 1)];
    this.opKaart(einde || !open ? s.na : s.voor);
    zet(this.paneel, html`<nav class="kruimel" aria-label="Kruimelpad"><a href="#ontdek">Ontdekken</a><span class="voortgang" role="img" aria-label="${einde ? 'Klaar' : `Vraag ${n + 1} van ${stappen.length}`}">${[...stappen, 0].map((_, i) => html`<i class="${i < n ? 'was' : i === n ? 'nu' : ''}"></i>`)}</span></nav>
      <p class="schaal" style="--k:var(--${v.kleur})">${icoon(v.icoon)}${v.id === 'zelf' ? p.naam : v.id === 'station' ? `Station ${p.naam}` : v.id === 'warmte' || v.id === 'eigen' ? `Gemeente ${p.naam}` : p.naam}</p>
      ${einde ? this.vondst() : open ? this.vraag(s) : this.antwoord(s)}`);
    if (einde && this.gegokt.length) bewaarVondst(v.id, p.id, v.vondst(this.c, p).zin);
    const kop = $('h1', this.paneel); kop.tabIndex = -1; if (this.gestart) { kop.focus({ preventScroll: true }); scrollTo({ top: 0, behavior: 'smooth' }); } this.gestart = true;
  }
  vraag(s) {
    return html`${s.vooraf ? html`<p class="vooraf">${s.vooraf}</p>` : ''}<h1 class="vraagkop">${s.vraag}</h1>
      <section class="weet"><h2>Hiermee kun je het beredeneren</h2><ul>${s.weet.map(([i, t]) => html`<li>${icoon(i)}<span>${t}</span></li>`)}</ul>${s.beeld || ''}</section>
      <h2 class="gokkop">Wat denk je?</h2><div class="gokken" role="group" aria-label="Wat denk je?">${s.keuzes.map((k, i) => html`<button type="button" data-gok="${i}">${k}</button>`)}</div>
      ${this.n ? html`<button type="button" class="linkknop" data-doe="terug">Vorige vraag</button>` : ''}`;
  }
  antwoord(s) {
    const goed = this.gegokt[this.n] === s.goed;
    return html`<p class="oordeel ${goed ? 'goed' : ''}">${goed ? html`${icoon('vink')}<span><b>Goed gezien</b><span>Jouw antwoord klopt</span></span>` : `Jij dacht: ${s.keuzes[this.gegokt[this.n]]}`}</p><h1 class="uitkomstkop">${s.getal}</h1><p class="waarover">${s.vraag}</p>
      ${s.denk ? html`<p class="denk"><b>Zo kom je erop.</b> ${s.denk}</p>` : ''}<div class="reveal">${s.uitleg}</div>
      <p class="tochtknoppen"><button type="button" class="knop" data-doe="verder">${this.n + 1 < this.stappen.length ? 'Maar er is meer' : 'Bekijk je vondst'}${icoon('pijl')}</button></p>`;
  }
  vondst() {
    const { v, p, c, m } = this, x = v.vondst(c, p), gem = p.gem || 'drenthe', eigen = eigenGemeente(m), volgende = [VONDST.eigen, ...VONDSTEN].find(q => !klaar().has(q.id) && q.id !== v.id && (!eigen || besteplek(c, q, eigen))), vp = volgende && (besteplek(c, volgende, eigen) || besteplek(c, volgende));
    return html`<section class="vondst" style="--k:var(--${v.kleur})"><p class="vondstkop">${icoon('vink')}Jouw vondst</p><h1>${x.zin}</h1><p>${x.tekst}</p></section>
      <h2 class="tussenkop">Wat kun je hiermee?</h2><ul class="linklijst">${x.doen.map(([t, l]) => html`<li><a href="${l}">${t}</a></li>`)}</ul>
      <p class="tochtknoppen"><button type="button" class="knop stil2 klein2" data-doe="bewaar">Zet in het dossier van ${m.gebieden[m.vind(gem).i].naam}</button> <span role="status" class="klein stil"></span></p>
      <details class="vouw"><summary>Hoe weten we dit?</summary><div><p>${x.letop}</p>${bronregel(x.bron)}</div></details>
      <section class="elders">${this.elders()}</section>
      ${vp ? html`<a class="stap" href="${adres(volgende, vp)}"><span><b>Volgende ontdekking</b><span>${lokzin(volgende, vp)}</span></span>${icoon('pijl')}</a>` : html`<a class="stap" href="#ontdek"><span><b>Alles gevonden</b><span>Bekijk je vondsten, of doe er een over in een andere gemeente.</span></span>${icoon('pijl')}</a>`}`;
  }
  /** Dezelfde tocht op andere plekken: eerst de eigen gemeente, dan de rest van Drenthe. */
  elders() {
    const { v, p, c, m } = this; if (v.id === 'eigen') return html`<h2 class="tussenkop">Wat speelt er in andere gemeenten?</h2><ul class="linklijst">${v.plekken(c).filter(x => x.id !== p.id).map(x => html`<li><a href="${adres(v, x)}">${lokzin(v, x)}</a></li>`)}</ul>`;
    const eigen = eigenGemeente(m), uniek = new Map(); for (const x of v.plekken(c).sort((a, b) => b.score - a.score)) { const oud = uniek.get(x.id); if (!oud || (x.gem === eigen && oud.gem !== eigen)) uniek.set(x.id, x); }
    const alle = [...uniek.values()].filter(x => x.gebied), hier = alle.filter(x => x.gem === eigen), naam = eigen && m.gebieden[m.vind(eigen).i].naam, plek = x => m.gebieden[x.gebied], thuis = eigen && plek({ gebied: m.vind(eigen).i });
    const rest = alle.filter(x => x.gem !== eigen && x.id !== p.id); if (thuis && !hier.length) rest.sort((a, b) => Math.hypot(plek(a).x - thuis.x, plek(a).y - thuis.y) - Math.hypot(plek(b).x - thuis.x, plek(b).y - thuis.y));
    const lijst = l => { const r = l.map(x => { const [w, f] = v.maat(c, x); return { naam: x.naam, v: w, tekst: f(w), link: adres(v, x), nu: x.id === p.id }; }); return balken(r, { kleur: `var(--${v.kleur})` }); };
    const veel = v.id === 'zelf' || v.id === 'warmte', sorteer = l => veel ? l.sort((a, b) => v.maat(c, b)[0] - v.maat(c, a)[0]) : l;
    return html`<h2 class="tussenkop">Doe het over in je eigen gemeente</h2><p class="klein stil">${v.kop}. Kies er een om dezelfde vraag daar te stellen.</p>${gemeenteveld(m, 'Jouw gemeente')}
      ${eigen && !veel ? hier.length ? html`<h3>In ${naam}</h3>${lijst(hier.slice(0, 8))}` : html`<p class="nietgevonden">In ${naam} vonden we dit niet. Dit zijn plekken in de buurt.</p>` : ''}
      ${eigen && veel && !hier.length ? html`<p class="nietgevonden">${naam} heeft geen nieuwbouw waar dit speelt. In deze gemeenten wel.</p>` : ''}
      ${eigen && !veel && hier.length ? html`<details class="vouw"><summary>Elders in Drenthe</summary><div>${lijst(rest.slice(0, 8))}</div></details>` : lijst(sorteer(veel ? alle.slice() : rest.slice(0, 8)))}`;
  }
  bewaar() {
    const { v, p, c } = this, n = new Notities(p.gem || 'drenthe'), zin = v.vondst(c, p).zin, meld = $('[role=status]', this.paneel);
    if (!(n.d.vrij || '').includes(zin)) n.zetVrij([n.d.vrij, `Vondst: ${zin}`].filter(Boolean).join('\n'));
    zet(meld, n.kan ? html`Bewaard. <a href="#uitwerken/${p.gem || 'drenthe'}">Open het dossier</a>` : 'Deze browser bewaart niets.');
  }

  opKaart(d) {
    const s = { ramp: 'vraag', lagen: [], dag: null, vak: null, licht: null, claims: false, ...d }, oud = this.beeld; delete s.zaak; delete s.ruim; this.beeld = d;
    if (oud === d) return;
    this.kaart.zaak(d.zaak || null); this.kaart.zet(s);
    if (oud && !s.dag && String(oud.vak) !== String(s.vak)) this.kaart.kijk(1300);
    this.kaart.el.classList.toggle('speelt', !!s.dag);
  }
}
