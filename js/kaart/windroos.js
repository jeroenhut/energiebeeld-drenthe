/** Een windroos waarop je aanwijst waar de wind vandaan komt. Hij draait mee met de kaart, zodat de pijl overal dezelfde kant op wijst. */
import { html, zet, $ } from '../kern/basis.js';
import { streek } from '../verhaal/weer.js';

const STAP = 15;

export class Windroos {
  /** @param {(graden:number)=>void} bij  aangeroepen bij elke keuze */
  constructor(bij) {
    this.graden = 225; this.draai = 0;
    this.el = document.createElement('div'); this.el.className = 'windkeus';
    zet(this.el, html`<div class="windroos"></div><p>Versleep de pijl. De molens draaien mee met de wind.</p>`);
    const el = this.roos = $('.windroos', this.el);
    zet(el, html`<svg viewBox="-50 -50 100 100" aria-hidden="true"><circle r="48"/><g data-k="schijf">${[0, 45, 90, 135, 180, 225, 270, 315].map(h => html`<path class="streepje" d="M0-47V-42" transform="rotate(${h})"/>`)}
      ${[['N', 0], ['O', 90], ['Z', 180], ['W', 270]].map(([t, h]) => html`<text data-h="${h}">${t}</text>`)}<g data-k="naald"><path class="naald" d="M0-23V21M-7.5 13 0 21l7.5-8"/><circle class="knop" r="5" cy="-23"/></g></g></svg>
      <input type="range" min="0" max="${360 - STAP}" step="${STAP}" aria-label="Waar de wind vandaan komt">`);
    this.invoer = $('input', el);
    const kies = g => { this.op(g); bij(this.graden); };
    this.invoer.addEventListener('input', () => kies(+this.invoer.value));
    const wijs = e => { const v = el.getBoundingClientRect(), x = e.clientX - v.left - v.width / 2, y = e.clientY - v.top - v.height / 2; if (Math.hypot(x, y) > 5) kies(Math.atan2(x, -y) * 180 / Math.PI + this.draai); };
    el.addEventListener('pointerdown', e => { e.preventDefault(); el.setPointerCapture(e.pointerId); wijs(e); });
    el.addEventListener('pointermove', e => { if (el.hasPointerCapture(e.pointerId)) wijs(e); });
    this.op(this.graden);
  }

  op(graden) {
    this.graden = (Math.round(graden / STAP) * STAP + 360) % 360; this.invoer.value = this.graden;
    this.invoer.setAttribute('aria-valuetext', `wind uit het ${streek(this.graden)}en`);
    this.teken();
  }
  /** Hoeveel graden de kaart gedraaid is. */
  kaart(draai) { if (Math.abs(draai - this.draai) > .5) { this.draai = draai; this.teken(); } }

  teken() {
    $('[data-k=schijf]', this.el).setAttribute('transform', `rotate(${-this.draai})`);
    $('[data-k=naald]', this.el).setAttribute('transform', `rotate(${this.graden})`);
    for (const t of this.el.querySelectorAll('text')) { const h = +t.dataset.h * Math.PI / 180; t.setAttribute('transform', `translate(${Math.sin(h) * 33} ${-Math.cos(h) * 33}) rotate(${this.draai})`); }
  }
}
