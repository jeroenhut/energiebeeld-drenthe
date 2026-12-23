/** Nederland in 3D: de twaalf provincies als blokken met een hoogte, een kleur en een waarde erboven. Slepen draait de kaart. */
import { html, zet, $ } from '../kern/basis.js';
import { json } from '../kern/data.js';
import { NUL } from '../kern/kleur.js';
import { Landschap } from '../kaart/landschap.js';

const KORT = { PV27: 'N-Holland', PV28: 'Z-Holland', PV30: 'Brabant' };
/** Wat er in beeld komt, in kaartcoördinaten: heel Nederland of alleen het noorden en oosten, met ruimte erboven voor hoge blokken. */
const VAK = { land: [1000, -1100, 9600, 9400], noord: [3900, -1000, 9500, 5300] };
const ACCENT = 'PV22', BUREN = ['PV20', 'PV21', 'PV23'];

export class Provinciekaart {
  static async maak(el, vak) { return new Provinciekaart(el, (await json('provincies')).p, vak); }
  constructor(el, p, vak) {
    this.p = p; this.el = el; this.vak = vak; this.tekst = {}; el.classList.add('ls', 'provincies');
    this.L = new Landschap(el, { ringen: p.map(x => x.r.map(r => r.flat())) }, { vast: true });
    this.L.lijnSterk = .5; this.L.tekenLagen = c => this.namen(c);
    this.tip = el.appendChild(document.createElement('div')); this.tip.className = 'stroomtip'; this.tip.hidden = true;
    this.L.zet(Float32Array.from({ length: p.length * 3 }, (_, i) => NUL()[i % 3]), null, 0); this.L.herpas = () => this.kijk(0); this.kijk(0);
    let begin = null;
    el.addEventListener('pointerdown', e => { begin = [e.clientX, (this.L.camNaar || this.L.cam).draai]; if (e.pointerType === 'mouse') el.setPointerCapture(e.pointerId); this.wijs(e); });
    el.addEventListener('pointermove', e => { if (begin && Math.abs(e.clientX - begin[0]) > 6) { this.tip.hidden = true; this.draai = Math.max(-1.1, Math.min(1.1, begin[1] + (e.clientX - begin[0]) / 260)); this.L.camera({ draai: this.draai }, 0); } else if (!begin) this.wijs(e); });
    for (const t of ['pointerup', 'pointercancel']) el.addEventListener(t, () => { begin = null; });
    el.addEventListener('pointerleave', () => { this.tip.hidden = true; });
  }
  weg() { this.L.weg(); }
  kijk(duur = 900) { this.L.naarVak(VAK[this.vak], duur, { kantel: .78, draai: this.draai ?? -.2 }); }

  /** waarden: { code: { h: 0..1, kleur: [r,g,b], tekst, lang } }, in dezelfde volgorde als de provincies getekend. */
  zet(waarden, duur = 700, golf = .3) {
    const n = this.p.length, k = new Float32Array(n * 3), h = new Float32Array(n);
    this.p.forEach((p, i) => { const w = waarden[p.c]; k.set(w.kleur, i * 3); h[i] = .012 + w.h * .5; });
    this.tekst = waarden; this.L.zet(k, h, duur, golf);
  }
  namen(c) {
    const s = getComputedStyle(this.el), inkt = s.getPropertyValue('--inkt'), stil = s.getPropertyValue('--inkt2'), halo = s.getPropertyValue('--op'), klein = this.L.b < 460, bezet = [];
    c.textAlign = 'center'; c.lineJoin = 'round'; c.lineWidth = 4; c.strokeStyle = halo;
    const schrijf = (t, x, y, stijl, kleur) => { c.font = stijl; c.strokeText(t, x, y); c.fillStyle = kleur; c.fillText(t, x, y); };
    const orde = this.p.map((p, i) => ({ p, i, rang: p.c === ACCENT ? 0 : BUREN.includes(p.c) ? 1 : 2 })).sort((a, b) => a.rang - b.rang);
    for (const { p, i, rang } of orde) {
      const w = this.tekst[p.c]; if (!w) continue;
      const [x, y] = this.L.punt(...p.m, this.L.nu[i * 4 + 3]), naam = klein && KORT[p.c] || p.n, half = Math.max(naam.length * 3.4, w.tekst.length * 4.4), vol = v => bezet.some(b => v[0] < b[2] && v[2] > b[0] && v[1] < b[3] && v[3] > b[1]);
      if (y < 20 || y > this.L.h - 4 || x < 20 || x > this.L.b - 20) continue;
      const groot = [x - half, y - (rang ? 26 : 32), x + half, y + 4], alleen = [x - w.tekst.length * 4.4, y - 11, x + w.tekst.length * 4.4, y + 4], metNaam = !vol(groot);
      if (!metNaam && vol(alleen)) continue;             // geen plek: de waarde staat in het zweefvak
      bezet.push(metNaam ? groot : alleen);
      schrijf(w.tekst, x, y, `${rang ? 600 : 700} ${rang ? 13 : 16}px Archivo, sans-serif`, inkt);
      if (metNaam) schrijf(naam, x, y - (rang ? 15 : 18), `${rang ? 500 : 650} ${rang === 2 ? 11 : 12}px Archivo, sans-serif`, rang === 2 ? stil : inkt);
    }
  }
  wijs(e) {
    const r = this.el.getBoundingClientRect(), i = this.L.kies(e.clientX - r.left, e.clientY - r.top), p = this.p[i], w = p && this.tekst[p.c];
    this.tip.hidden = !w; if (!w) return;
    zet(this.tip, html`<b>${p.n}</b><div><span>${w.lang}</span></div>`);
    this.tip.style.left = Math.max(4, Math.min(r.width - this.tip.offsetWidth - 4, e.clientX - r.left + 14)) + 'px'; this.tip.style.top = Math.max(4, e.clientY - r.top - this.tip.offsetHeight - 14) + 'px';
  }
}
