/**
 * Het klokpaneel bij een kaart die een dag afspeelt: het cijfer van dit moment, een grafiek van de hele dag met een schuif,
 * een knop om af te spelen en een regel met het weer. De dag begint na middernacht vanzelf opnieuw.
 */
import { html, zet, $, $$, nl, icoon } from '../kern/basis.js';

const B = 288, H = 56, KWARTIEREN = 96;
export const klokTijd = q => { const k = Math.floor(q) % KWARTIEREN; return `${String(Math.floor(k / 4)).padStart(2, '0')}:${String(k % 4 * 15).padStart(2, '0')}`; };
const rustig = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export class Klok {
  /**
   * @param {HTMLElement} el
   * @param {{ bijTijd:(kwart:number, duur:number)=>void, bijKeuze?:(id:string)=>void }} af  bijTijd: elke keer dat de klok verspringt of loopt
   */
  constructor(el, af) {
    this.el = el; this.af = af; this.q = 0; this.loopt = false; this.vorig = 0; this.stilTot = 0; this.opties = { duur: 24000, stil: [] };
    el.classList.add('klok');
    zet(el, html`<div class="klok-keuze" role="group" hidden></div>
      <p class="klok-kop"><b class="getal" data-k="getal">–</b> <span data-k="soort"></span></p>
      <div class="klok-delen" data-k="delen" hidden></div>
      <div class="klok-baan"><svg viewBox="0 0 ${B} ${H}" preserveAspectRatio="none" aria-hidden="true"></svg><i data-k="stip"></i>
        <input type="range" min="0" max="95" value="0" step="1" aria-label="Tijdstip"></div>
      <ul class="klok-leg" data-k="leg" hidden></ul>
      <p class="klok-voet"><button type="button" data-k="speel" aria-label="Afspelen">${icoon('speel')}</button><b data-k="tijd"></b><span class="weer"><span data-k="weer"></span><svg data-k="pijl" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 14V2M3.8 6.2 8 2l4.2 4.2"/></svg></span></p>`);
    this.schuif = $('input', el);
    this.schuif.addEventListener('input', () => { this.stop(); this.op(+this.schuif.value); });
    this.k('speel').addEventListener('click', () => { if (this.loopt) this.stop(); else this.speel(); });
    $('.klok-keuze', el).addEventListener('click', e => { const id = e.target.closest('[data-id]')?.dataset.id; if (id && id !== this.gekozen) { this.kies(id); af.bijKeuze?.(id); } });
  }
  k(naam) { return $(`[data-k=${naam}]`, this.el); }
  schrijf(naam, tekst) { const e = this.k(naam); if (e.textContent !== tekst) e.textContent = tekst; }

  /** Knoppen bovenaan het paneel; zonder lijst verdwijnen ze. */
  keuzes(lijst, gekozen, naam = 'Welke dag') {
    const g = $('.klok-keuze', this.el); g.hidden = !lijst; this.gekozen = null;
    if (!lijst) return;
    g.setAttribute('aria-label', naam); g.classList.toggle('veel', lijst.length > 3);
    zet(g, html`${lijst.map(([id, tekst]) => html`<button type="button" data-id="${id}">${tekst}</button>`)}`);
    this.kies(gekozen);
  }
  kies(id) { this.gekozen = id; for (const b of $$('.klok-keuze [data-id]', this.el)) b.setAttribute('aria-pressed', b.dataset.id === id); }

  /**
   * De grafiek van de dag. `vlakken` staan op elkaar, `lijn` ligt eroverheen; elk { naam, kleur, v: waarden over de dag }.
   * Eén vlak zonder naam krijgt geen legenda.
   */
  grafiek(vlakken, lijn) {
    const n = (vlakken[0] || lijn).v.length, x = i => (i / (n - 1) * B).toFixed(1), som = new Float32Array(n), randen = [Float32Array.from(som)];
    for (const { v } of vlakken) { for (let i = 0; i < n; i++) som[i] += v[i]; randen.push(Float32Array.from(som)); }
    const top = 1.05 * Math.max(...som, ...(lijn ? lijn.v : [0]), 1e-6), y = v => (H - v / top * (H - 2)).toFixed(1), rij = (v, i0 = 0) => Array.from(v, (w, i) => `${i || i0 ? 'L' : 'M'}${x(i)} ${y(w)}`).join('');
    zet($('svg', this.el), html`${vlakken.map((l, i) => html`<path d="${rij(randen[i + 1])}${Array.from(randen[i], (w, j) => `L${x(n - 1 - j)} ${y(randen[i][n - 1 - j])}`).join('')}Z" style="fill:${l.kleur};opacity:${l.vol ?? .6}"/>${l.rand ? html`<path class="lijn" d="${rij(randen[i + 1])}" style="stroke:${l.rand}"/>` : ''}`)}
      ${lijn ? html`<path class="lijn" d="${rij(lijn.v)}" style="stroke:${lijn.kleur}"/>` : ''}`);
    const leg = [...vlakken, ...(lijn ? [{ ...lijn, streep: true }] : [])].filter(l => l.naam);
    this.k('leg').hidden = !leg.length;
    zet(this.k('leg'), html`${leg.map(l => html`<li><i class="${l.streep ? 'streep' : ''}" style="background:${l.kleur}"></i>${l.naam}</li>`)}`);
  }

  /** Een verdeling van dit moment als balk met de getallen eronder: [{ naam, kleur, v }]. */
  delen(lijst, eenheid = 'MW', dec = 0) {
    const el = this.k('delen'); el.hidden = !lijst;
    if (!lijst) { el.replaceChildren(); return; }
    if (el.childElementCount !== 2 || el.lastElementChild.childElementCount !== lijst.length) zet(el, html`<div>${lijst.map(l => html`<i style="background:${l.kleur}"></i>`)}</div><dl>${lijst.map(l => html`<div><dt><i style="background:${l.kleur}"></i>${l.naam}</dt><dd></dd></div>`)}</dl>`);
    lijst.forEach((l, i) => { el.firstElementChild.children[i].style.flexGrow = Math.max(0, l.v); const t = `${nl(l.v, dec)} ${eenheid}`, dd = el.lastElementChild.children[i].lastElementChild; if (dd.textContent !== t) dd.textContent = t; });
  }

  /** Stelt in hoe de dag loopt: `duur` in ms voor een etmaal, `stil`: [kwartier, ms] waar de klok even blijft staan. */
  stel(opties) { this.opties = { duur: 24000, stil: [], ...opties }; }

  /** Zet de klok op een kwartier (mag een breuk zijn). `duur` is de tijd waarin de kaart ernaartoe beweegt. */
  op(kwart, duur = 0) {
    this.q = (kwart % KWARTIEREN + KWARTIEREN) % KWARTIEREN;
    this.k('stip').style.left = Math.min(100, this.q / (KWARTIEREN - 1) * 100) + '%';
    const r = Math.min(KWARTIEREN - 1, Math.round(this.q)); if (+this.schuif.value !== r) this.schuif.value = r;
    this.af.bijTijd(this.q, duur);
  }
  /** Leest voor waar de schuif staat. */
  spreek(tekst, naam = 'Tijdstip') { this.schuif.setAttribute('aria-valuetext', tekst); this.schuif.setAttribute('aria-label', naam); }

  /** Speelt af vanaf een kwartier. In `aanloop` ms beweegt de kaart eerst naar dat moment toe; pas daarna gaat de tijd lopen. */
  speel(van = this.q, aanloop = 0) {
    this.stilTot = 0; this.vorig = 0;
    if (rustig()) { this.op(this.opties.stil[0]?.[0] ?? van); return; }
    this.loopt = true; this.knop(); this.op(van, aanloop); this.wacht = aanloop && performance.now() + aanloop;
  }
  stop() { this.loopt = false; this.wacht = 0; this.knop(); }
  knop() { zet(this.k('speel'), icoon(this.loopt ? 'pauze' : 'speel')); this.k('speel').setAttribute('aria-label', this.loopt ? 'Pauze' : 'Afspelen'); }
  /** Staat de klok nu even stil op een piek? Dan is er tijd om namen te lezen. */
  get staatStil() { return !this.loopt || this.stilTot > 0; }

  /** Eén beeld verder; geeft terug of de klok loopt. */
  stap(t) {
    if (!this.loopt) return false;
    if (this.wacht) { if (t < this.wacht) return true; this.wacht = 0; }
    const dt = this.vorig ? Math.min(60, t - this.vorig) : 0; this.vorig = t;
    if (this.stilTot) { if (t < this.stilTot) return true; this.stilTot = 0; }
    const oud = this.q, nieuw = oud + dt * KWARTIEREN / this.opties.duur;
    for (const [i, [kwart, ms]] of this.opties.stil.entries()) if (oud < kwart && nieuw >= kwart) { this.stilTot = t + ms; this.op(kwart); return true; }
    this.op(nieuw);
    return true;
  }
}
