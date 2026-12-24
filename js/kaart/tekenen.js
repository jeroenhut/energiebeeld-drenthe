/** Tekenhulpjes voor de kaart: vormen, lijnen, vlakken en arcering op het tweede canvas. `p` zet een kaartpunt om naar pixels. */
import { uitCss, css } from '../kern/kleur.js';

export const stip = (c, [x, y], r, vul, rand = '#fff') => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = vul; c.fill(); c.lineWidth = 1.5; c.strokeStyle = rand; c.stroke(); };
export const ruit = (c, [x, y], r, vul, rand = '#fff') => { c.beginPath(); c.moveTo(x, y - r); c.lineTo(x + r, y); c.lineTo(x, y + r); c.lineTo(x - r, y); c.closePath(); c.fillStyle = vul; c.fill(); c.lineWidth = 1.5; c.strokeStyle = rand; c.stroke(); };
export const blok = (c, [x, y], r, vul, rand = '#fff') => { c.beginPath(); c.rect(x - r, y - r, r * 2, r * 2); c.fillStyle = vul; c.fill(); c.lineWidth = 1.5; c.strokeStyle = rand; c.stroke(); };
const pad = (c, p, r, dicht) => { for (let i = 0; i < r.length; i += 2) { const q = p(r[i], r[i + 1]); i ? c.lineTo(...q) : c.moveTo(...q); } if (dicht) c.closePath(); };
export const lijn = (c, p, l, kleur, dik, streep = []) => { c.beginPath(); for (const r of l) pad(c, p, r); c.setLineDash(streep); c.lineWidth = dik; c.strokeStyle = kleur; c.lineJoin = c.lineCap = 'round'; c.stroke(); c.setLineDash([]); };
export const vlak = (c, p, l, vul, rand, dik = 1) => { c.beginPath(); for (const r of l) pad(c, p, r, true); if (vul) { c.fillStyle = vul; c.fill('evenodd'); } if (rand) { c.lineWidth = dik; c.strokeStyle = rand; c.stroke(); } };
export const groei = L => Math.min(2.4, Math.max(.75, 4.2 / L.cam.afstand));      // groter bij inzoomen
export const maat = L => Math.min(1.35, Math.max(L.b < 620 ? .85 : 1.1, groei(L)));  // tekens met een icoon blijven ook op de hele kaart leesbaar
export const kl = (naam, a) => { const k = uitCss(naam); return a == null ? css(k) : `rgb(${k.map(v => Math.round(v * 255)).join(' ')} / ${a})`; };
/** Dichtstbijzijnde punt binnen r pixels: voor de tekst bij aanwijzen. */
export const dichtbij = (lijst, plek, [mx, my], r = 13) => { let w = null, d = r * r; for (const x of lijst) { const [a, b] = plek(x), q = (a - mx) ** 2 + (b - my) ** 2; if (q < d) { d = q; w = x; } } return w; };


/** Schuine streepjes voor natuur en grondwater, zodat de kleur van de buurt eronder leesbaar blijft. */
export function streepjes(c, kleur, hoek) {
  const d = document.createElement('canvas'); d.width = d.height = 8;
  const x = d.getContext('2d'); x.strokeStyle = kleur; x.lineWidth = 1.6; x.beginPath();
  if (hoek) { x.moveTo(-2, 6); x.lineTo(6, -2); x.moveTo(2, 10); x.lineTo(10, 2); } else { x.moveTo(-2, 2); x.lineTo(6, 10); x.moveTo(2, -2); x.lineTo(10, 6); }
  x.stroke(); return c.createPattern(d, 'repeat');
}

/** Ligt een kaartpunt binnen deze ringen? */
export function binnen(ringen, x, y) {
  let in_ = false;
  for (const r of ringen) for (let a = 0, b = r.length - 2; a < r.length; b = a, a += 2) if ((r[a + 1] > y) !== (r[b + 1] > y) && x < (r[b] - r[a]) * (y - r[a + 1]) / (r[b + 1] - r[a + 1]) + r[a]) in_ = !in_;
  return in_;
}
