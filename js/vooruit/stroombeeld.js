/**
 * Energiestromen van bron naar gebruik. Hoe dikker een baan, hoe meer energie. Bij een ander jaar groeien en krimpen de
 * banen naar hun nieuwe dikte; elke knoop houdt zijn plek in de rij, zodat je ziet wat verdwijnt en wat erbij komt.
 */
import { $, esc, nl, ruw } from '../kern/basis.js';
import { BRON, MIDDEN, GEBRUIK, KLEUR } from '../inhoud/etm.js';

const RIJ = [Object.keys(BRON), Object.keys(MIDDEN), Object.keys(GEBRUIK)], NAAM = { ...BRON, ...MIDDEN, ...GEBRUIK };
const KOLOM = Object.fromEntries(RIJ.flatMap((l, k) => l.map((n, i) => [n, [k, i]])));
const DIK = 14, zacht = t => 1 - Math.pow(1 - t, 3);

export class Stroombeeld {
  constructor(el) {
    this.el = el; this.nu = {}; this.naar = {}; this.top = 1;
    el.innerHTML = '<svg class="stroomsvg" role="img"><g class="banen"></g><g class="knopen"></g></svg><div class="stroomtip" hidden></div>';
    this.svg = $('svg', el); this.tip = $('.stroomtip', el);
    this.meet = new ResizeObserver(() => this.teken()); this.meet.observe(el);
    const wijs = e => { const d = e.target.closest?.('[data-baan],[data-knoop]'); this.markeer(d, e); };
    el.addEventListener('pointermove', wijs); el.addEventListener('pointerdown', wijs);
    el.addEventListener('pointerleave', () => this.markeer(null));
  }
  weg() { this.meet.disconnect(); cancelAnimationFrame(this.beeld); }

  /** stromen: [[van, naar, PJ]]; top: hoogste totaal van alle jaren, zodat de schaal bij een ander jaar gelijk blijft. */
  zet(stromen, top, titel, duur = 1100) {
    const doel = Object.fromEntries(stromen.map(([a, b, v]) => [a + '>' + b, v])), van = { ...this.nu };
    this.naar = doel; this.svg.setAttribute('aria-label', titel);
    cancelAnimationFrame(this.beeld);
    const topVan = this.top, sleutels = [...new Set([...Object.keys(van), ...Object.keys(doel)])];
    const stap = (t0, d) => t => {
      const k = d ? Math.min(1, (t - t0) / d) : 1, z = zacht(k);
      this.nu = Object.fromEntries(sleutels.map(s => [s, (van[s] || 0) * (1 - z) + (doel[s] || 0) * z]).filter(x => x[1] > 0));
      this.top = topVan * (1 - z) + top * z;
      this.teken();
      if (k < 1) this.beeld = requestAnimationFrame(stap(t0, d));
    };
    const vast = !Object.keys(van).length || matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (vast) { this.top = top; stap(0, 0)(0); } else this.beeld = requestAnimationFrame(t => stap(t, duur)(t));
  }

  /** Plaats van alle knopen en banen bij de huidige waarden. */
  indeling(b, h) {
    const smal = b < 640, naamL = smal ? 92 : 172, naamR = smal ? 84 : 156, x = [naamL, naamL + (b - naamL - naamR) * .46, b - naamR - DIK], gat = smal ? 13 : 15;
    const banen = Object.entries(this.nu).map(([s, v]) => { const [van, naar] = s.split('>'); return { van, naar, v }; });
    const knoop = {};
    for (const n of Object.keys(NAAM)) {
      const uit = banen.filter(s => s.van === n), erin = banen.filter(s => s.naar === n), v = Math.max(uit.reduce((t, s) => t + s.v, 0), erin.reduce((t, s) => t + s.v, 0));
      if (v > .0005) knoop[n] = { n, k: KOLOM[n][0], v, uit, erin };
    }
    const kolom = k => RIJ[k].filter(n => knoop[n]).map(n => knoop[n]);
    // Een knoop die bijna niets waard is, krijgt ook bijna geen tussenruimte: zo schuift hij vloeiend weg.
    const ruimte = n => gat * Math.min(1, n.v / (this.top * .006));
    const meeste = Math.max(...[0, 2].map(k => RIJ[k].length)) * gat, schaal = (h - meeste - 8) / this.top;
    for (const k of [0, 2]) { let y = 4; for (const n of kolom(k)) { n.y = y; n.h = n.v * schaal; y += Math.max(n.h, 1.5) + ruimte(n); } }
    let y = 4 + gat;                                              // de tussenstations staan bovenin, waar zon en wind binnenkomen
    for (const n of kolom(1)) { n.y = y; n.h = n.v * schaal; y += Math.max(n.h, 1.5) + gat * 2.4 * Math.min(1, n.v / (this.top * .006)); }
    const orde = (n, ander) => KOLOM[n[ander]][0] === 1 ? KOLOM[n[ander]][1] - 10 : KOLOM[n[ander]][1];
    for (const n of Object.values(knoop)) {
      let a = n.y; for (const s of n.uit.sort((p, q) => orde(p, 'naar') - orde(q, 'naar'))) { s.y0 = a; a += s.v * schaal; }
      a = n.y; for (const s of n.erin.sort((p, q) => orde(p, 'van') - orde(q, 'van'))) { s.y1 = a; a += s.v * schaal; }
      n.x = x[n.k];
    }
    return { banen, knoop, schaal, smal };
  }

  teken() {
    const b = this.el.clientWidth; if (!b) return;
    const smal = b < 640, h = smal ? 560 : 600, { banen, knoop, schaal } = this.indeling(b, h);
    this.svg.setAttribute('viewBox', `0 0 ${b} ${h}`); this.svg.style.height = h + 'px';
    const f = v => v.toFixed(1);
    $('.banen', this.svg).innerHTML = banen.filter(s => s.v * schaal > .15).sort((p, q) => q.v - p.v).map(s => {
      const A = knoop[s.van], B = knoop[s.naar], x0 = A.x + DIK, x1 = B.x, d = Math.max(.8, s.v * schaal), m = (x0 + x1) / 2;
      return `<path data-baan="${s.van}>${s.naar}" d="M${f(x0)} ${f(s.y0)}C${f(m)} ${f(s.y0)} ${f(m)} ${f(s.y1)} ${f(x1)} ${f(s.y1)}V${f(s.y1 + d)}C${f(m)} ${f(s.y1 + d)} ${f(m)} ${f(s.y0 + d)} ${f(x0)} ${f(s.y0 + d)}Z" style="fill:${KLEUR(s.van)}"/>`;
    }).join('');
    // Namen links en rechts mogen elkaar niet raken: schuif ze zo nodig naar beneden.
    let vrij = [-99, -99, -99];
    $('.knopen', this.svg).innerHTML = RIJ.flat().filter(n => knoop[n]).map(n => {
      const k = knoop[n], klein = k.v < this.top * .0022, kol = k.k, hh = Math.max(k.h, 1.5);
      if (klein) return '';
      const y = Math.max(k.y + hh / 2, vrij[kol] + (smal ? 25 : 17)); vrij[kol] = y;
      const [tx, anker] = kol === 0 ? [k.x - 9, 'end'] : kol === 2 ? [k.x + DIK + 9, 'start'] : [k.x + DIK / 2, 'middle'];
      const getal = nl(k.v, k.v < 10 ? 1 : 0);
      const tekst = kol === 1
        ? `<text class="naam midden" x="${f(tx)}" y="${f(k.y - 6)}" text-anchor="middle">${esc(NAAM[n])} <tspan class="w">${getal}</tspan></text>`
        : smal ? `<text class="naam" x="${f(tx)}" y="${f(y - 2)}" text-anchor="${anker}">${this.kort(NAAM[n])}</text><text class="w" x="${f(tx)}" y="${f(y + 11)}" text-anchor="${anker}">${getal}</text>`
          : `<text class="naam" x="${f(tx)}" y="${f(y + 4)}" text-anchor="${anker}">${esc(NAAM[n])} <tspan class="w">${getal}</tspan></text>`;
      return `<g data-knoop="${n}"><rect x="${f(k.x)}" y="${f(k.y)}" width="${DIK}" height="${f(hh)}" rx="2" style="fill:${kol === 2 ? 'var(--inkt2)' : KLEUR(n)}"/>${tekst}<rect class="raak" x="${f(kol === 0 ? 0 : k.x - 4)}" y="${f(k.y - 4)}" width="${f(kol === 1 ? DIK + 8 : b - (kol === 0 ? b - k.x - DIK : k.x))}" height="${f(Math.max(hh + 8, 22))}"/></g>`;
    }).join('');
  }
  /** Op een telefoon past een lange naam niet naast de banen. */
  kort(n) { return esc({ 'Stroom van buiten': 'Van buiten', 'Bodem en omgeving': 'Bodem', 'Biomassa en afval': 'Biomassa', 'Waterstof van buiten': 'Waterstof', 'Stroom naar buiten': 'Naar buiten' }[n] || n); }

  markeer(d, e) {
    const alle = this.svg.querySelectorAll('[data-baan]');
    if (!d) { this.svg.classList.remove('kiest'); alle.forEach(p => p.classList.remove('op')); this.tip.hidden = true; return; }
    const knoop = d.dataset.knoop, op = s => knoop ? s.split('>').includes(knoop) : s === d.dataset.baan;
    this.svg.classList.add('kiest'); alle.forEach(p => p.classList.toggle('op', op(p.dataset.baan)));
    const pj = v => `${nl(v, v < 10 ? 1 : 0)} PJ`;
    let t;
    if (knoop) {
      const l = Object.entries(this.naar).filter(([s]) => op(s)).sort((p, q) => q[1] - p[1]).slice(0, 6);
      t = `<b>${esc(NAAM[knoop])}</b>` + l.map(([s, v]) => { const [a, b] = s.split('>'); return `<div><span>${esc(a === knoop ? 'naar ' + NAAM[b].toLowerCase() : 'uit ' + NAAM[a].toLowerCase())}</span><b>${pj(v)}</b></div>`; }).join('');
    } else { const [a, b] = d.dataset.baan.split('>'); t = `<b>${esc(NAAM[a])} naar ${esc(NAAM[b].toLowerCase())}</b><div><span>per jaar</span><b>${pj(this.naar[d.dataset.baan] || 0)}</b></div>`; }
    this.tip.innerHTML = String(ruw(t)); this.tip.hidden = false;
    const r = this.el.getBoundingClientRect(), tb = this.tip.offsetWidth, th = this.tip.offsetHeight;
    this.tip.style.left = Math.max(0, Math.min(r.width - tb, e.clientX - r.left + 14)) + 'px';
    this.tip.style.top = Math.max(0, Math.min(r.height - th, e.clientY - r.top - th - 12)) + 'px';
  }
}

/** Dezelfde tekening als plaatje voor Word en papier, altijd in de lichte kleuren. Geeft een canvas terug. */
export function stroomplaatje(stromen, top, breed = 960, maat = 2) {
  const root = document.documentElement, stand = root.dataset.kleur, vak = document.body.appendChild(document.createElement('div')), doek = document.createElement('canvas'), x = doek.getContext('2d');
  vak.style.cssText = `position:absolute;left:-9999px;top:0;width:${breed}px`;
  delete root.dataset.kleur;                                      // terug voordat de browser weer tekent, dus de pagina knippert niet
  try {
    const b = new Stroombeeld(vak); b.zet(stromen, top, '', 0); b.weg();
    const getal = (e, ...n) => n.map(k => +e.getAttribute(k)), hoog = b.svg.viewBox.baseVal.height;
    doek.width = breed * maat; doek.height = hoog * maat; x.scale(maat, maat); x.fillStyle = '#fff'; x.fillRect(0, 0, breed, hoog);
    for (const p of b.svg.querySelectorAll('.banen path')) { const s = getComputedStyle(p); x.globalAlpha = +s.opacity; x.fillStyle = s.fill; x.fill(new Path2D(p.getAttribute('d'))); }
    x.globalAlpha = 1;
    for (const r of b.svg.querySelectorAll('.knopen rect:not(.raak)')) { x.fillStyle = getComputedStyle(r).fill; x.fillRect(...getal(r, 'x', 'y', 'width', 'height')); }
    for (const t of b.svg.querySelectorAll('.knopen text')) {
      const delen = [...t.childNodes].filter(d => d.textContent).map(d => { const s = getComputedStyle(d.nodeType === 1 ? d : t); x.font = s.font; return { s, tekst: d.textContent, w: x.measureText(d.textContent).width }; }), som = delen.reduce((a, d) => a + d.w, 0);
      let [px, py] = getal(t, 'x', 'y'); px -= { end: som, middle: som / 2 }[t.getAttribute('text-anchor')] || 0;
      for (const d of delen) { x.font = d.s.font; x.lineWidth = 4; x.lineJoin = 'round'; x.strokeStyle = '#fff'; x.strokeText(d.tekst, px, py); x.fillStyle = d.s.fill; x.fillText(d.tekst, px, py); px += d.w; }
    }
  } finally { if (stand) root.dataset.kleur = stand; vak.remove(); }
  return doek;
}

/** Dezelfde stromen als tabel, voor wie de tekening niet kan zien of de getallen wil overnemen. */
export const stroomtabel = (perJaar, jaren) => {
  const s = new Map(); jaren.forEach((j, i) => perJaar[i].forEach(([a, b, v]) => { const k = a + '>' + b; if (!s.has(k)) s.set(k, [0, 0, 0]); s.get(k)[i] = v; }));
  return [...s].map(([k, w]) => { const [a, b] = k.split('>'); return [NAAM[a], NAAM[b], w]; }).filter(r => Math.max(...r[2]) >= .05).sort((p, q) => Math.max(...q[2]) - Math.max(...p[2]));
};
