/**
 * Extra lagen op de kaart: punten, lijnen en vlakken die over de gekleurde buurten heen komen.
 * Elke laag haalt zijn eigen bestand op en tekent op het tweede canvas. `p` zet een kaartpunt om naar pixels.
 */
import { RICHTLIJN } from './richtlijn.js';
import { json } from '../kern/data.js';
import { nl, html } from '../kern/basis.js';
import { uitCss, css } from '../kern/kleur.js';
import { binnen, blok, dichtbij, groei, kl, lijn, maat, ruit, stip, streepjes, vlak } from './tekenen.js';
import { metRuimte, opVoorrang, route, soortVan, speld, uitgelicht } from './opgavenkaart.js';

/** De opgaven die op dit zoomniveau een groot teken krijgen; de andere plekken zijn stippen. */
const groteOpgaven = (d, p, L) => metRuimte(opVoorrang(d.lijst).flatMap(o => o.plek.slice(0, 1)), v => p(v[2], v[3]), 11.5 * maat(L));

let arcering;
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
    raak: (d, p, m, k) => { for (const x of d.n2k) if (binnen(x[1], ...k)) return html`<b>${x[0]}</b><br>Natura 2000, ${RICHTLIJN[x[2]]}`; if (binnen(d.nnn, ...k)) return html`<b>Natuurnetwerk Nederland</b>`; } },
  grondwater: { naam: 'Grondwaterbescherming', bron: 'provincies-water', vorm: 'schuin', kleur: '--net', haal: async () => (await json('lagen/natuur')).gwb,
    toon(c, p, d) { arcering ??= {}; arcering.g ??= streepjes(c, kl('--net', .8), 0); vlak(c, p, d, arcering.g, kl('--net'), 1.6); },
    raak: (d, p, m, k) => binnen(d, ...k) ? html`<b>Grondwaterbeschermingsgebied</b>` : null },
  projecten: { naam: 'Energieprojecten (pMIEK)', noot: 'lijn: waterstof', bron: 'pmiek', vorm: 'ruit', kleur: '--stop', haal: () => json('lagen/ruimte'),
    toon(c, p, d, L) { for (const [soort, l] of d.waterstof) { lijn(c, p, l, kl('--op', .85), 5.5); lijn(c, p, l, kl('--stop'), 2.4, soort === 'hergebruik' ? [] : [6, 5]); } const g = groei(L); for (const x of d.projecten) ruit(c, p(x[3], x[4]), 7.2 * g, kl('--stop')); },
    raak: (d, p, m) => { const x = dichtbij(d.projecten, q => p(q[3], q[4]), m); return x && html`<b>${x[0]}</b><br>${x[5] || 'Planning niet bekend'}`; } },
  opgaven: { naam: 'Grote opgaven', noot: 'stippellijn: route ligt nog niet vast', bron: 'ruimtelijke-opgaven', vorm: 'rond', kleur: '--accent', haal: () => json('lagen/opgaven'),
    toon(c, p, d, L) {
      const g = maat(L), kleur = o => kl('--c-' + soortVan(o)), alleen = d.lijst.some(o => o.id === uitgelicht.id && (o.plek.length || o.lijn.length)) && uitgelicht.id, op = kl('--op'), groot = groteOpgaven(d, p, L);
      for (const o of [...d.lijst].sort((a, b) => (a.id === alleen) - (b.id === alleen))) {
        c.globalAlpha = alleen && o.id !== alleen ? .28 : 1; if (o.lijn.length) route(c, p, o, kleur(o), 3.2, op);
        o.plek.forEach(v => { const [, , x, y] = v; !groot.has(v) && o.id !== alleen ? stip(c, p(x, y), 5 * g, kleur(o), op) : speld(c, p(x, y), (o.id === alleen ? 14 : 11.5) * g, kleur(o), o.icoon, op); });
      }
    },
    vakken: (d, p, L) => { const groot = groteOpgaven(d, p, L); return d.lijst.flatMap(o => o.plek.map(v => { const [a, b] = p(v[2], v[3]), r = (groot.has(v) ? 11.5 : 5) * maat(L); return [a - r, b - r, a + r, b + r]; })); },
    raak: (d, p, m) => { const x = dichtbij(d.lijst.flatMap(o => o.plek.map(q => [o, ...q])), q => p(q[3], q[4]), m, 18); return x && html`<b>${x[0].naam}</b><br>${x[1] === x[0].naam ? '' : `${x[1]}: `}${x[2]}<br><span>${x[0].wanneer}</span>`; } },
};
