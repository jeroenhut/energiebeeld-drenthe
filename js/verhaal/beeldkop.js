/** De kop in het beeld: waar de kaart op dit moment over gaat, met uitleg bij hoogte, kleur en lijnen. Wisselt zacht per hoofdstuk. */
import { html, zet } from '../kern/basis.js';

const rustig = matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Vier staafjes van laag naar hoog: hoe hoger het blok, hoe meer. */
const trap = k => html`<svg class="trapje" viewBox="0 0 20 14" style="fill:${k}" aria-hidden="true"><path opacity=".32" d="M0 10.5h4V14H0z"/><path opacity=".52" d="M5.3 7.5h4V14h-4z"/><path opacity=".76" d="M10.7 4h4v10h-4z"/><path d="M16 0h4v14h-4z"/></svg>`;
const lijn = k => html`<i class="lijntje" style="background:${k}"></i>`;
const vlak = k => html`<i class="vlakje" style="background:${k}"></i>`;
const stip = k => html`<i class="vlakje stipje" style="background:${k}"></i>`;
/** Een zonnepaneel zoals op de kaart: levert, staat uit of ontbreekt in de meting. */
const paneel = k => html`<svg class="paneeltje ${k}" viewBox="0 0 20 14" aria-hidden="true"><path class="vel" d="M4 1.2h12l3 11.6H1z"/><path d="M4 1.2h12l3 11.6H1zM2.6 6.8h14.8M10 1.2v11.6"/></svg>`;
const TEKEN = { trap, lijn, vlak, stip, paneel };

export class Beeldkop {
  /** @param {HTMLElement} el */
  constructor(el) { this.el = el; }

  /**
   * @param {{ t:string, s:string, sleutel:[string, string, string][] }} kop  sleutel: [teken, kleur, tekst]
   * @param {number} links  waar de kaart naast de tekst begint, in pixels
   */
  toon(kop, links) {
    const oud = this.el.lastElementChild, deel = document.createElement('div');
    for (const e of [...this.el.children]) if (e !== oud) e.remove();
    zet(deel, html`<p class="beeldkop-t">${kop.t}</p><p class="beeldkop-s">${kop.s}</p><ul>${kop.sleutel.map(([teken, kleur, tekst]) => html`<li>${TEKEN[teken](kleur)}${tekst}</li>`)}</ul>`);
    this.el.append(deel); this.plaats(links);
    if (!oud) return;
    if (rustig) { oud.remove(); return; }
    oud.animate({ opacity: [1, 0] }, { duration: 260, fill: 'forwards' }).onfinish = () => oud.remove();
    deel.animate({ opacity: [0, 0, 1] }, { duration: 820, easing: 'ease-out' });
  }

  plaats(links) { this.el.style.setProperty('--links', `${Math.round(links)}px`); }

  /** Het vlak dat de kop inneemt: [x0, y0, x1, y1]. Daar horen geen namen op de kaart. */
  get vak() { const e = this.el.lastElementChild; return e ? [this.el.offsetLeft, this.el.offsetTop, this.el.offsetLeft + e.offsetWidth, this.el.offsetTop + e.offsetHeight] : null; }
}
