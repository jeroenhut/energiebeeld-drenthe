/**
 * Extra lagen op de kaart: punten, lijnen en vlakken die over de gekleurde buurten heen komen.
 * Elke laag haalt zijn eigen bestand op en tekent op het tweede canvas. `p` zet een kaartpunt om naar pixels.
 */
import { json } from '../kern/data.js';
import { nl, html } from '../kern/basis.js';
import { uitCss, css } from '../kern/kleur.js';
import { metRuimte, opVoorrang, route, speld, uitgelicht } from './opgavenkaart.js';

const stip = (c, [x, y], r, vul, rand = '#fff') => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = vul; c.fill(); c.lineWidth = 1.5; c.strokeStyle = rand; c.stroke(); };
const ruit = (c, [x, y], r, vul, rand = '#fff') => { c.beginPath(); c.moveTo(x, y - r); c.lineTo(x + r, y); c.lineTo(x, y + r); c.lineTo(x - r, y); c.closePath(); c.fillStyle = vul; c.fill(); c.lineWidth = 1.5; c.strokeStyle = rand; c.stroke(); };
const blok = (c, [x, y], r, vul, rand = '#fff') => { c.beginPath(); c.rect(x - r, y - r, r * 2, r * 2); c.fillStyle = vul; c.fill(); c.lineWidth = 1.5; c.strokeStyle = rand; c.stroke(); };
const pad = (c, p, r, dicht) => { for (let i = 0; i < r.length; i += 2) { const q = p(r[i], r[i + 1]); i ? c.lineTo(...q) : c.moveTo(...q); } if (dicht) c.closePath(); };
const lijn = (c, p, l, kleur, dik, streep = []) => { c.beginPath(); for (const r of l) pad(c, p, r); c.setLineDash(streep); c.lineWidth = dik; c.strokeStyle = kleur; c.lineJoin = c.lineCap = 'round'; c.stroke(); c.setLineDash([]); };
const vlak = (c, p, l, vul, rand, dik = 1) => { c.beginPath(); for (const r of l) pad(c, p, r, true); if (vul) { c.fillStyle = vul; c.fill('evenodd'); } if (rand) { c.lineWidth = dik; c.strokeStyle = rand; c.stroke(); } };
const groei = L => Math.min(2.4, Math.max(.75, 4.2 / L.cam.afstand));      // groter bij inzoomen
const maat = L => Math.min(1.35, Math.max(L.b < 620 ? .85 : 1.1, groei(L)));  // tekens met een icoon blijven ook op de hele kaart leesbaar
const kl = (naam, a) => { const k = uitCss(naam); return a == null ? css(k) : `rgb(${k.map(v => Math.round(v * 255)).join(' ')} / ${a})`; };
/** Dichtstbijzijnde punt binnen r pixels: voor de tekst bij aanwijzen. */
const dichtbij = (lijst, plek, [mx, my], r = 13) => { let w = null, d = r * r; for (const x of lijst) { const [a, b] = plek(x), q = (a - mx) ** 2 + (b - my) ** 2; if (q < d) { d = q; w = x; } } return w; };

/** De opgaven die op dit zoomniveau een groot teken krijgen; de andere plekken zijn stippen. */
const groteOpgaven = (d, p, L) => metRuimte(opVoorrang(d.lijst).flatMap(o => o.plek.slice(0, 1)), v => p(v[2], v[3]), 11.5 * maat(L));

let arcering;
/** Schuine streepjes voor natuur en grondwater, zodat de kleur van de buurt eronder leesbaar blijft. */
function streepjes(c, kleur, hoek) {
  const d = document.createElement('canvas'); d.width = d.height = 8;
  const x = d.getContext('2d'); x.strokeStyle = kleur; x.lineWidth = 1.6; x.beginPath();
  if (hoek) { x.moveTo(-2, 6); x.lineTo(6, -2); x.moveTo(2, 10); x.lineTo(10, 2); } else { x.moveTo(-2, 2); x.lineTo(6, 10); x.moveTo(2, -2); x.lineTo(10, 6); }
  x.stroke(); return c.createPattern(d, 'repeat');
}
addEventListener('kleurstand', () => { arcering = null; });

/** Van onder naar boven: eerst vlakken, dan lijnen, dan punten. Stations bovenop: een project op een station steekt er als ruit achter uit. */
const ORDE = ['natuur', 'grondwater', 'zonneparken', 'warmtenetten', 'terreinen', 'hoogspanning', 'stromen', 'woningbouw', 'laadpunten', 'warmtebronnen', 'molens', 'projecten', 'stations', 'opgaven'];
export const opVolgorde = lagen => lagen.filter(l => LAAG[l]).sort((a, b) => ORDE.indexOf(a) - ORDE.indexOf(b));

/** Teken voor de legenda en de laagknoppen, in de vorm en kleur waarmee de laag op de kaart staat. */
export const teken = l => html`<i class="vorm ${LAAG[l].vorm}" style="--c:var(${LAAG[l].kleur})"></i>`;

export const LAAG = {
  woningbouw: { naam: 'Woningbouwplannen', noot: 'flets: nog geen hard plan', bron: 'woningbouwkaart', vorm: 'rond', kleur: '--accent', haal: async () => (await json('lagen/ruimte')).woningbouw,
    toon(c, p, d, L) { const g = groei(L); for (const x of d) stip(c, p(x[4], x[5]), Math.max(2.5, Math.sqrt(x[2]) * .32) * g, x[3] ? kl('--accent') : kl('--accent', .45)); },
    raak: (d, p, m) => { const x = dichtbij(d, q => p(q[4], q[5]), m); return x && html`<b>${x[0]}</b><br>${nl(x[2])} woningen extra, ${x[3] ? 'hard plan' : 'zacht plan'}${x[6] === 'plan' ? '' : html`<br>Plaats bij benadering`}`; } },
  terreinen: { naam: 'Bedrijventerreinen', bron: 'ibis', vorm: 'rand', kleur: '--inkt', haal: async () => (await json('lagen/ruimte')).terreinen,
    toon(c, p, d) { for (const x of d) vlak(c, p, x[7], kl('--inkt', .18), kl('--inkt'), 1.2); },
    raak: (d, p, m) => { const x = dichtbij(d, q => p(q[5], q[6]), m, 18); return x && html`<b>${x[0]}</b><br>${nl(x[2], 1)} ha netto, ${x[3] ? `${nl(x[3], 1)} ha` : 'niets meer'} uitgeefbaar`; } },
  laadpunten: { naam: 'Openbare laadpunten', bron: 'ndw-laadpunten', vorm: 'rond', kleur: '--net', haal: async () => (await json('lagen/laden')).punten,
    toon(c, p, d, L) { const g = groei(L); for (const x of d) if (x[4]) blok(c, p(x[0], x[1]), 3.6 * g, kl('--stop')); else { const [a, b] = p(x[0], x[1]); c.fillStyle = kl('--net'); c.beginPath(); c.arc(a, b, (1.3 + .25 * Math.min(8, x[2])) * g, 0, 7); c.fill(); } },
    raak: (d, p, m) => { const x = dichtbij(d, q => p(q[0], q[1]), m, 9); return x && html`<b>${x[4] ? 'Snellader' : 'Laadpaal'}</b><br>${nl(x[2])} laadpunt${x[2] > 1 ? 'en' : ''}, tot ${nl(x[3])} kW`; } },
  molens: { naam: 'Windmolens', bron: 'rivm-windturbines', vorm: 'molen', kleur: '--inkt', haal: async () => (await json('lagen/opwek')).molens,
    toon(c, p, d, L) { const g = groei(L), k = kl('--inkt'); c.strokeStyle = k; c.fillStyle = k; for (const x of d) { const [a, b] = p(x[0], x[1]), r = (x[2] >= 1000 ? 6 : 3.5) * g; c.lineWidth = 1.5; c.beginPath(); for (const h of [-90, 30, 150]) { c.moveTo(a, b); c.lineTo(a + r * Math.cos(h * Math.PI / 180), b + r * Math.sin(h * Math.PI / 180)); } c.stroke(); c.beginPath(); c.arc(a, b, 1.6, 0, 7); c.fill(); } },
    raak: (d, p, m) => { const x = dichtbij(d, q => p(q[0], q[1]), m); return x && html`<b>Windmolen van ${nl(x[2] / 1000, 1)} MW</b><br>Ashoogte ${nl(x[3])} m, rotor ${nl(x[4])} m`; } },
  zonneparken: { naam: 'Zonneparken', bron: 'osm', vorm: 'vlak', kleur: '--opwek', haal: async () => (await json('lagen/osm')).zonneparken,
    toon(c, p, d) { for (const x of d) vlak(c, p, x[2], kl('--opwek-vlak', .85), kl('--inkt', .7), 1); },
    raak: (d, p, m) => { const x = dichtbij(d, q => { const r = q[2][0]; let a = 0, b = 0; for (let i = 0; i < r.length; i += 2) { a += r[i]; b += r[i + 1]; } return p(a / r.length * 2, b / r.length * 2); }, m, 16); return x && html`<b>${x[0] || 'Zonnepark'}</b><br>${nl(x[1], 1)} ha`; } },
  warmtebronnen: { naam: 'Zuiveringen, gemalen en kassen', bron: 'rvo-aquathermie', vorm: 'ruit', kleur: '--net', haal: () => json('lagen/warmte'),
    toon(c, p, d, L) { const g = groei(L); lijn(c, p, d.effluent, kl('--net'), 2); for (const x of d.gemalen) if (g > 1.1) stip(c, p(x[0], x[1]), 2.4 * g, kl('--net', .6)); for (const x of d.kassen) blok(c, p(x[0], x[1]), Math.max(3, Math.sqrt(x[2]) * .8) * g, kl('--ruimte')); for (const x of d.rwzi) ruit(c, p(x[0], x[1]), 7 * g, kl('--net')); },
    raak: (d, p, m) => { const r = dichtbij(d.rwzi, q => p(q[0], q[1]), m); if (r) return html`<b>Rioolwaterzuivering ${r[2]}</b><br>Theoretisch ${nl(r[5] / 1000)} TJ warmte per jaar`; const k = dichtbij(d.kassen, q => p(q[0], q[1]), m); if (k) return html`<b>Kassen</b><br>${nl(k[2], 1)} ha`; } },
  warmtenetten: { naam: 'Warmtenetten', bron: 'rvo-warmtenetten', vorm: 'vlak', kleur: '--warmte', haal: () => json('lagen/warmte'),
    toon(c, p, d) { for (const x of d.plannen) vlak(c, p, x[1], kl('--warmte', .18), kl('--warmte'), 1.4); for (const x of d.netten) vlak(c, p, x[4], kl('--warmte', .65), kl('--inkt'), 1.6); },
    raak: (d, p, m, k) => { for (const x of d.netten) if (binnen(x[4], ...k)) return html`<b>Warmtenet in ${x[0]}, ${x[1]}</b><br>${nl(x[3])}% van ${nl(x[2])} woningen`; for (const x of d.plannen) if (binnen(x[1], ...k)) return html`<b>Warmtenet in ontwikkeling</b><br>${x[0]}`; } },
  hoogspanning: { naam: 'Hoogspanningslijnen', bron: 'osm', vorm: 'lijn', kleur: '--inkt', haal: async () => (await json('lagen/osm')).lijnen,
    toon(c, p, d) { for (const [kv, soort, l] of d) lijn(c, p, l, kl('--inkt', kv >= 220 ? .95 : .7), kv >= 380 ? 3 : kv >= 220 ? 2.4 : 1.5, soort === 'cable' ? [5, 4] : []); } },
  stations: { naam: 'Hoogspanningsstations', noot: 'open: gepland', bron: 'osm', vorm: 'blok', kleur: '--inkt',
    haal: async () => { const [o, n] = await Promise.all([json('lagen/osm'), json('lagen/net')]); return [...o.stations.filter(s => s[4] || s[1] >= 220).map(([naam, kv, x, y]) => [naam, x, y, `${kv} kV`]), ...n.nieuw.map(([naam, wat, x, y]) => [naam, x, y, `Nieuw: ${wat}. Plaats bij benadering`, 1])]; },
    toon(c, p, d, L) { const g = groei(L); for (const [, x, y, , nieuw] of d) blok(c, p(x, y), 3.3 * g, kl(nieuw ? '--op' : '--inkt'), nieuw ? kl('--inkt') : '#fff'); },
    raak: (d, p, m) => { const x = dichtbij(d, q => p(q[1], q[2]), m); return x && html`<b>Station ${x[0]}</b><br>${x[3]}`; } },
  stromen: { naam: 'Overschot naar buurten verderop', bron: 'eigen-koppelkansen', vorm: 'lijn', kleur: '--opwek', haal: async () => (await json('koppel')).flows.slice().sort((a, b) => b[2] - a[2]).slice(0, 160),
    toon(c, p, d, L) { const van = uitCss('--opwek-vlak'), naar = uitCss('--vraag'), mx = d[0][2]; for (const [, , mwh, km, a, b] of d) { const w = Math.sqrt(mwh / mx), h = .012 + km * .006, q = t => p(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, h * 4 * t * (1 - t)); for (let s = 0; s < 14; s++) { const t = s / 14; c.strokeStyle = css(van.map((v, i) => v + (naar[i] - v) * t)); c.lineWidth = 1 + 4 * w; c.lineCap = 'round'; c.beginPath(); c.moveTo(...q(t)); c.lineTo(...q((s + 1) / 14)); c.stroke(); } } } },
  natuur: { naam: 'Natuur', bron: 'provincies-natuur', vorm: 'schuin', kleur: '--ruimte', haal: () => json('lagen/natuur'),
    toon(c, p, d) { arcering ??= {}; arcering.n ??= streepjes(c, kl('--ruimte', .75), 1); vlak(c, p, d.nnn, arcering.n, null); vlak(c, p, d.n2k.flatMap(x => x[1]), kl('--ruimte', .3), kl('--ruimte'), 1.6); },
    raak: (d, p, m, k) => { for (const x of d.n2k) if (binnen(x[1], ...k)) return html`<b>${x[0]}</b><br>Natura 2000`; if (binnen(d.nnn, ...k)) return html`<b>Natuurnetwerk Nederland</b>`; } },
  grondwater: { naam: 'Grondwaterbescherming', bron: 'provincies-water', vorm: 'schuin', kleur: '--net', haal: async () => (await json('lagen/natuur')).gwb,
    toon(c, p, d) { arcering ??= {}; arcering.g ??= streepjes(c, kl('--net', .8), 0); vlak(c, p, d, arcering.g, kl('--net'), 1.6); },
    raak: (d, p, m, k) => binnen(d, ...k) ? html`<b>Grondwaterbeschermingsgebied</b>` : null },
  projecten: { naam: 'Energieprojecten (pMIEK)', noot: 'lijn: waterstof', bron: 'pmiek', vorm: 'ruit', kleur: '--stop', haal: () => json('lagen/ruimte'),
    toon(c, p, d, L) { for (const [soort, l] of d.waterstof) { lijn(c, p, l, kl('--op', .85), 5.5); lijn(c, p, l, kl('--stop'), 2.4, soort === 'hergebruik' ? [] : [6, 5]); } const g = groei(L); for (const x of d.projecten) ruit(c, p(x[3], x[4]), 7.2 * g, kl('--stop')); },
    raak: (d, p, m) => { const x = dichtbij(d.projecten, q => p(q[3], q[4]), m); return x && html`<b>${x[0]}</b><br>${x[5] || 'Planning niet bekend'}`; } },
  opgaven: { naam: 'Grote opgaven', noot: 'stippellijn: route ligt nog niet vast', bron: 'ruimtelijke-opgaven', vorm: 'rond', kleur: '--accent', haal: () => json('lagen/opgaven'),
    toon(c, p, d, L) {
      const g = maat(L), kleur = o => kl({ wonen: '--accent', energie: '--net', natuur: '--ruimte', land: '--inkt' }[o.groep]), alleen = d.lijst.some(o => o.id === uitgelicht.id && (o.plek.length || o.lijn.length)) && uitgelicht.id, op = kl('--op'), groot = groteOpgaven(d, p, L);
      for (const o of [...d.lijst].sort((a, b) => (a.id === alleen) - (b.id === alleen))) {
        c.globalAlpha = alleen && o.id !== alleen ? .28 : 1; if (o.lijn.length) route(c, p, o, kleur(o), 3.2, op);
        o.plek.forEach(v => { const [, , x, y] = v; !groot.has(v) && o.id !== alleen ? stip(c, p(x, y), 5 * g, kleur(o), op) : speld(c, p(x, y), (o.id === alleen ? 14 : 11.5) * g, kleur(o), o.icoon, op); });
      }
    },
    vakken: (d, p, L) => { const groot = groteOpgaven(d, p, L); return d.lijst.flatMap(o => o.plek.map(v => { const [a, b] = p(v[2], v[3]), r = (groot.has(v) ? 11.5 : 5) * maat(L); return [a - r, b - r, a + r, b + r]; })); },
    raak: (d, p, m) => { const x = dichtbij(d.lijst.flatMap(o => o.plek.map(q => [o, ...q])), q => p(q[3], q[4]), m, 18); return x && html`<b>${x[0].naam}</b><br>${x[1] === x[0].naam ? '' : `${x[1]}: `}${x[2]}<br><span>${x[0].wanneer}</span>`; } },
};

function binnen(ringen, x, y) {
  let in_ = false;
  for (const r of ringen) for (let a = 0, b = r.length - 2; a < r.length; b = a, a += 2) if ((r[a + 1] > y) !== (r[b + 1] > y) && x < (r[b] - r[a]) * (y - r[a + 1]) / (r[b + 1] - r[a + 1]) + r[a]) in_ = !in_;
  return in_;
}
