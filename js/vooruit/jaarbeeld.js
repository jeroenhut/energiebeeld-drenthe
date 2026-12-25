/** Een heel jaar in één beeld: 365 dagen naast elkaar, 24 uren onder elkaar. Goud is stroom over, paars is tekort. */
import { uitCss, css, NUL } from '../kern/kleur.js';
import { GOUD } from '../kaart/nacht.js';

export const DAGEN = 365;
export const MND = 'jan feb mrt apr mei jun jul aug sep okt nov dec'.split(' ');

/** Kleuren voor een beeld op een donker vlak, los van de licht- of donkerstand van de site. Een uur zonder tekort of overschot heeft de kleur van het vlak zelf. */
export const NACHTKLEUR = { nul: [.114, .071, .141], goud: GOUD, paars: [.655, .54, .97] };

/** De waarde waarbij de kleur vol is. Een paar uitschieters mogen eroverheen, anders wordt de rest te licht. */
export function volKleur(saldo) {
  const l = Array.from(saldo, Math.abs).sort((x, y) => x - y);
  return l[Math.floor(l.length * .985)] || 1;
}

/** @param {HTMLCanvasElement} vak canvas van 365 bij 24  @param {ArrayLike<number>} saldo 8.760 waarden  @returns {string} het kleurverloop voor de legenda */
export function tekenJaar(vak, saldo, vol = volKleur(saldo), { nul, goud, paars } = { nul: NUL(), goud: uitCss('--opwek-vlak'), paars: uitCss('--vraag') }) {
  const c = vak.getContext('2d'), beeld = c.createImageData(DAGEN, 24);
  for (let i = 0; i < saldo.length; i++) {
    const t = Math.min(1, Math.abs(saldo[i]) / vol) ** .75, k = saldo[i] > 0 ? goud : paars, p = ((i % 24) * DAGEN + Math.floor(i / 24)) * 4;
    for (let q = 0; q < 3; q++) beeld.data[p + q] = (nul[q] + (k[q] - nul[q]) * t) * 255;
    beeld.data[p + 3] = 255;
  }
  c.putImageData(beeld, 0, 0);
  return `linear-gradient(90deg,${css(paars)},${css(nul)},${css(goud)})`;
}
