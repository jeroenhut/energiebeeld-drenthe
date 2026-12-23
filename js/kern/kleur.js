/** Kleurschalen voor de kaart. Elke schaal heeft één kleurtoon; de donkere stand heeft eigen stappen. */

/** OKLCH naar sRGB (0..1). In OKLCH ogen gelijke stappen in lichtheid ook gelijk. */
function oklch(L, C, h) {
  const a = C * Math.cos(h * Math.PI / 180), b = C * Math.sin(h * Math.PI / 180);
  const l = (L + .3963377774 * a + .2158037573 * b) ** 3, m = (L - .1055613458 * a - .0638541728 * b) ** 3, s = (L - .0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s]
    .map(v => { const w = Math.max(0, Math.min(1, v)); return w <= .0031308 ? 12.92 * w : 1.055 * w ** (1 / 2.4) - .055; });
}
/** Kleurtoon en hoogste verzadiging per thema. */
const TOON = { vraag: [292, .2], opwek: [78, .15], warmte: [32, .17], net: [205, .1], ruimte: [125, .12] };
const AANTAL = 6;

export const donker = () => document.documentElement.dataset.kleur === 'donker';

/** Zes stappen, van weinig naar veel. */
export function schaal(naam, d = donker()) {
  const [h, c] = TOON[naam];
  return Array.from({ length: AANTAL }, (_, i) => {
    const t = i / (AANTAL - 1);
    return d ? oklch(.36 + .5 * t, c * (.42 + .5 * Math.sin(Math.PI * (.15 + .6 * t))), h) : oklch(.9 - .47 * t, c * (.22 + .78 * Math.sin(Math.PI * (.06 + .5 * t))), h);
  });
}
export const LEEG = () => donker() ? [.17, .11, .21] : [.885, .87, .9];
export const NUL = () => donker() ? [.215, .145, .26] : [.945, .935, .955];

const hex = k => (k.length < 7 ? [1, 2, 3].map(i => k[i] + k[i]) : [1, 3, 5].map(i => k.slice(i, i + 2))).map(x => parseInt(x, 16) / 255);
/** Leest een kleur uit de CSS, zodat kaart en legenda altijd gelijk zijn. */
export const uitCss = naam => hex(getComputedStyle(document.documentElement).getPropertyValue(naam).trim());
export const css = ([r, g, b]) => `rgb(${Math.round(r * 255)} ${Math.round(g * 255)} ${Math.round(b * 255)})`;

const rond = v => { if (!v) return 0; const p = 10 ** (Math.floor(Math.log10(Math.abs(v))) - 1); return Math.round(v / p) * p; };

/**
 * Verdeelt waarden in zes klassen met evenveel gebieden. Nul krijgt een eigen, neutrale klasse als die vaak voorkomt.
 * Geeft de grenzen terug (naar boven begrensd, afgerond op twee cijfers) en een functie van waarde naar klasse.
 */
export function klassen(waarden) {
  const l = waarden.filter(v => v != null).sort((a, b) => a - b), nullen = l.filter(v => v === 0).length, metNul = nullen > l.length * .08, r = metNul ? l.filter(v => v !== 0) : l;
  if (!r.length) return { grenzen: [], metNul: true, klasse: v => v == null ? null : -1, min: 0, max: 0 };
  const g = [];
  for (let i = 1; i < AANTAL; i++) { const v = rond(r[Math.floor(r.length * i / AANTAL)]); if (v > (g.at(-1) ?? r[0]) && v <= r.at(-1)) g.push(v); }
  // Bij weinig klassen de kleuren over de hele schaal spreiden.
  const f = g.length ? (AANTAL - 1) / g.length : 0;
  return { grenzen: g, metNul, min: r[0], max: r.at(-1), stap: k => Math.round(k * f), klasse: v => v == null ? null : metNul && v === 0 ? -1 : Math.round(g.filter(x => v >= x).length * f) };
}
