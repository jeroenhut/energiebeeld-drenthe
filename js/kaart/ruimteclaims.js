/**
 * Alle ruimteclaims op één kaart, op een rustige ondergrond. Elke soort heeft een eigen kleur én een eigen vorm:
 * vlakken voor natuur, grondwater, bedrijventerreinen en zonneparken, lijnen voor kabels, leidingen en spoor, bollen voor woningen
 * en een icoon voor een grote opgave. Op de schaal van Drenthe tellen woningbouwplannen op tot bollen; bij inzoomen vallen ze uiteen.
 */
import { json } from '../kern/data.js';
import { nl, html, icoon } from '../kern/basis.js';
import { opVoorrang, route, soortVan, speld, uitgelicht } from './opgavenkaart.js';
import { binnen, blok, dichtbij, groei, kl, maat, stip, streepjes, vlak } from './tekenen.js';

export const SOORTEN = [
  { id: 'wonen', naam: 'Wonen', icoon: 'wonen' },
  { id: 'werken', naam: 'Werken', icoon: 'werken' },
  { id: 'energie', naam: 'Energie', icoon: 'net' },
  { id: 'water', naam: 'Water', icoon: 'water' },
  { id: 'natuur', naam: 'Natuur', icoon: 'natuur' },
  { id: 'land', naam: 'Spoor, vliegveld en defensie', icoon: 'trein' },
];
const kleurVan = id => `--c-${id}`;

const HA = 100 / 6.532;                             // zijde van een hectare in kaarteenheden
const ZONE = 500 / 6.532;                           // 500 meter rond kwetsbare natuur
const UITWIJK = [1, 1.45].flatMap(d => [-90, -45, -135, 0, 180, 45, 135, 90].map(h => [Math.cos(h * Math.PI / 180) * d, Math.sin(h * Math.PI / 180) * d]));
const midden = r => { let a = 0, b = 0; for (let i = 0; i < r.length; i += 2) { a += r[i]; b += r[i + 1]; } return [a / r.length * 2, b / r.length * 2]; };

export async function laadClaims() {
  const [r, n, o, osm] = await Promise.all(['lagen/ruimte', 'lagen/natuur', 'lagen/opgaven', 'lagen/osm'].map(f => json(f)));
  const plekken = opVoorrang(o.lijst).flatMap(q => q.plek.map(([naam, regel, x, y], k) => ({ o: q, soort: soortVan(q), naam, regel, x, y, hoofd: !k, ha: +(/(\d+) hectare/.exec(regel)?.[1] || 0) })));
  return { woningen: r.woningbouw.map((w, k) => [...w, k]).sort((a, b) => b[2] - a[2]), terreinen: r.terreinen, projecten: r.projecten, natuur: n, zones: o.natuur, lijst: o.lijst, zon: osm.zonneparken.map(z => [...z, midden(z[2][0])]),
    plekken: plekken.sort((a, b) => b.hoofd - a.hoofd) };
}

export class Ruimteclaims {
  /** @param {Set<string>} aan  welke soorten zichtbaar zijn */
  constructor(L, d, aan) { this.L = L; this.d = d; this.aan = aan; this.gekozen = null; this.vakken = []; this.pinnen = []; this.bollen = []; this.patroon = {}; }
  vergeet() { this.patroon = {}; }

  /** Voegt woningbouwplannen samen die op dit zoomniveau tegen elkaar aan liggen; de bol staat op het zwaartepunt. */
  bundel(p) {
    const g = Math.min(1.5, groei(this.L)) * (this.L.b < 620 ? .8 : 1), straal = n => Math.max(3.2, Math.min(26, Math.sqrt(n) * .47) * g), bereik = Math.max(12, 25 / Math.max(1, groei(this.L))), uit = [];
    for (const w of this.d.woningen) {
      const [x, y] = p(w[4], w[5]), b = uit.find(q => Math.hypot(q.x - x, q.y - y) < Math.max(bereik, straal(q.n) + straal(w[2]) + 1));
      if (b) { const n = b.n + w[2]; b.x += (x - b.x) * w[2] / n; b.y += (y - b.y) * w[2] / n; b.n = n; b.hard += w[3] ? w[2] : 0; b.plannen.push(w); } else uit.push({ x, y, n: w[2], hard: w[3] ? w[2] : 0, plannen: [w] });
    }
    // Een samengevoegde bol groeit; raakt hij daardoor een andere, dan gaan ook die samen.
    for (let i = 0; i < uit.length; i++) for (let k = uit.length - 1; k > i; k--) {
      const a = uit[i], b = uit[k]; if (Math.hypot(a.x - b.x, a.y - b.y) >= straal(a.n) + straal(b.n)) continue;
      const n = a.n + b.n; a.x += (b.x - a.x) * b.n / n; a.y += (b.y - a.y) * b.n / n; a.n = n; a.hard += b.hard; a.plannen.push(...b.plannen); uit.splice(k, 1);
    }
    for (const b of uit) b.r = straal(b.n);
    return uit.sort((a, b) => b.r - a.r);
  }

  /** Geeft elk icoon een plek zonder overlap: op de plek zelf, of er vlak naast met een lijntje. Wat dan nog niet past, is een stip tot je inzoomt. */
  verdeel(p, r) {
    const bezet = this.bollen.filter(b => b.r > 10).map(b => [b.x, b.y, b.r]), uit = [];
    for (const v of this.d.plekken) {
      if (!this.aan.has(v.soort)) continue;
      const [x, y] = p(v.x, v.y), vrij = ([a, b]) => !bezet.some(q => Math.hypot(q[0] - a, q[1] - b) < q[2] + r + 1), gekozen = v.o.id === uitgelicht.id;
      let plek = vrij([x, y]) || gekozen ? [x, y] : null;
      if (!plek && (v.hoofd || groei(this.L) > 1.3)) { const [dx, dy] = UITWIJK.find(([a, b]) => vrij([x + a * r * 2.3, y + b * r * 2.3])) || []; if (dx != null) plek = [x + dx * r * 2.3, y + dy * r * 2.3]; }
      if (plek) bezet.push([...plek, r]);
      uit.push({ v, x, y, plek, r: plek ? r : r * .42 });
    }
    return uit;
  }

  teken(c, p) {
    const { L, d, aan } = this, g = groei(L), op = kl('--op'), kies = d.lijst.some(o => o.id === uitgelicht.id && (o.plek.length || o.lijn.length)) ? uitgelicht.id : null, vaag = kies ? .4 : 1;
    const [ax, ay] = p(5000, 5000), [bx, by] = p(5000 + ZONE, 5000), eenheid = Math.hypot(bx - ax, by - ay) / ZONE;
    c.lineJoin = c.lineCap = 'round'; c.globalAlpha = vaag;
    if (aan.has('natuur')) {
      vlak(c, p, d.zones, null, kl('--c-natuur', .13), 2 * ZONE * eenheid);
      vlak(c, p, d.natuur.nnn, kl('--c-natuur', .2)); vlak(c, p, d.natuur.n2k.flatMap(x => x[1]), kl('--c-natuur', .3), kl('--c-natuur', .75), 1.1);
    }
    if (aan.has('water')) { this.patroon.w ??= streepjes(c, kl('--c-water', .75), 0); vlak(c, p, d.natuur.gwb, this.patroon.w, kl('--c-water'), 1.3); }
    if (aan.has('energie')) for (const z of d.zon) vlak(c, p, z[2], kl('--c-energie', .75), kl('--c-energie'), .8);
    if (aan.has('werken')) for (const x of d.terreinen) vlak(c, p, x[7], kl('--c-werken', x[3] > 0 ? .85 : .16), kl('--c-werken', x[3] > 0 ? 1 : .6), x[3] > 0 ? 1.4 : .8);
    for (const o of d.lijst) if (o.lijn.length && aan.has(soortVan(o))) { c.globalAlpha = kies && kies !== o.id ? .3 : 1; route(c, p, o, kl(kleurVan(soortVan(o))), L.b < 620 ? 2.4 : 3, op); }
    c.globalAlpha = vaag;
    if (aan.has('energie')) for (const x of d.projecten) if (/station/i.test(x[0]) || /^Nieuwbouw/.test(x[0])) { const s = x[1] === 'v'; blok(c, p(x[3], x[4]), 3.6 * Math.min(1.5, Math.max(1, g)), kl(s ? '--op' : '--c-energie'), kl(s ? '--c-energie' : '--op')); }

    this.bollen = aan.has('wonen') ? this.bundel(p) : [];
    const r = 11 * maat(L), kleur = v => kl(kleurVan(v.soort)), idee = v => v.o.stand[0] === 'idee', sterk = v => { c.globalAlpha = kies && kies !== v.o.id ? .3 : 1; };
    this.pinnen = this.verdeel(p, r).sort((a, b) => !!a.plek - !!b.plek || (a.v.o.id === kies) - (b.v.o.id === kies));
    // Onder de bollen: het oppervlak op schaal, de stippen en de lijntjes naar een icoon dat is uitgeweken.
    for (const { v, x, y, plek } of this.pinnen) {
      const schaal = Math.sqrt(v.ha / Math.PI) * HA * eenheid; sterk(v);
      if (schaal > r * .8) { c.beginPath(); c.arc(x, y, schaal, 0, 7); c.fillStyle = kl(kleurVan(v.soort), .14); c.fill(); c.setLineDash([5, 4]); c.lineWidth = 1.5; c.strokeStyle = kleur(v); c.stroke(); c.setLineDash([]); }
      if (!plek) stip(c, [x, y], r * .4, idee(v) ? op : kleur(v), idee(v) ? kleur(v) : op);
      else if (plek[0] !== x || plek[1] !== y) { c.beginPath(); c.moveTo(x, y); c.lineTo(...plek); c.lineWidth = 1.6; c.strokeStyle = kleur(v); c.stroke(); stip(c, [x, y], 2.6, kleur(v), op); }
    }
    c.globalAlpha = vaag;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const b of this.bollen) {
      c.beginPath(); c.arc(b.x, b.y, b.r, 0, 7); c.fillStyle = kl('--c-wonen', .86); c.fill(); c.lineWidth = 1.3; c.strokeStyle = op; c.stroke();
      const t = nl(b.n); c.font = `600 ${b.r > 17 ? 12 : 11}px Archivo, sans-serif`; if (c.measureText(t).width < b.r * 2 - 4) { c.fillStyle = '#fff'; c.fillText(t, b.x, b.y + .5); }
    }
    for (const { v, plek } of this.pinnen) if (plek) { sterk(v); idee(v) ? speld(c, plek, r, op, v.o.icoon, kleur(v)) : speld(c, plek, r, kleur(v), v.o.icoon, op); }
    c.globalAlpha = 1; this.kring(c, p);
    this.vakken = [...this.pinnen.map(q => { const [a, b] = q.plek || [q.x, q.y]; return [a - q.r, b - q.r, a + q.r, b + q.r]; }), ...this.bollen.filter(b => b.r > 7).map(b => [b.x - b.r, b.y - b.r, b.x + b.r, b.y + b.r])];
    if (g > 1.55) this.namen(c);
  }

  /** Bij inzoomen krijgt elk icoon zijn naam erbij, zolang daar ruimte voor is. */
  namen(c) {
    c.font = '560 12px Archivo, sans-serif'; c.textAlign = 'start'; c.textBaseline = 'middle';
    for (const { v, plek, r } of [...this.pinnen].reverse()) {
      if (!plek) continue;
      const b = c.measureText(v.naam).width, vak = [[plek[0] + r + 5, plek[1]], [plek[0] - r - 5 - b, plek[1]]].map(([x, y]) => [x, y - 8, x + b, y + 8]).find(q => q[0] > 4 && q[2] < this.L.b - 4 && !this.vakken.some(a => q[0] < a[2] && q[2] > a[0] && q[1] < a[3] && q[3] > a[1]));
      if (!vak) continue;
      this.vakken.push(vak); c.lineWidth = 4; c.strokeStyle = kl('--kaartrand'); c.strokeText(v.naam, vak[0], vak[1] + 8); c.fillStyle = kl('--inkt'); c.fillText(v.naam, vak[0], vak[1] + 8);
    }
  }

  /** Het icoon onder een punt op het scherm, of niets. */
  pin([mx, my]) { return dichtbij(this.pinnen, q => q.plek || [q.x, q.y], [mx, my], 16); }

  /** De gekozen claim, waar de uitleg bij openstaat, krijgt een donkere rand. */
  kring(c, p) {
    const x = this.gekozen; if (!x) return;
    c.lineWidth = 2.5; c.strokeStyle = kl('--inkt'); c.setLineDash([]);
    const rond = (a, b, r) => { c.beginPath(); c.arc(a, b, r + 3, 0, 7); c.stroke(); };
    if (x.type === 'werken') vlak(c, p, x.d[7], null, kl('--inkt'), 2.5);
    else if (x.type === 'zon') vlak(c, p, x.d[2], null, kl('--inkt'), 2.5);
    else if (x.type === 'project') rond(...p(x.d[3], x.d[4]), 6);
    else if (x.type === 'wonen') { const b = this.bollen.find(b => b.plannen.includes(x.d.plannen[0])); if (b) rond(b.x, b.y, b.r); }
    else if (x.type === 'opgave') { const q = this.pinnen.find(q => q.v === x.d); if (q) rond(...(q.plek || [q.x, q.y]), q.r); }
  }

  /**
   * Alle claims onder een punt, van boven naar onder: overlap laat dus zien waar claims elkaar raken.
   * Elk item: { soort, type, naam, regel, kort, d }, met in d de gegevens voor de uitleg (inhoud/claimkaart.js).
   */
  onder(m, [kx, ky], p) {
    const { d, aan } = this, uit = [], bij = (soort, type, naam, x, regel, kort) => uit.push({ soort, type, naam, regel, kort: kort ?? regel, d: x }), pin = this.pin(m);
    if (pin) { const { v } = pin; bij(v.soort, 'opgave', v.o.naam, v, html`${v.naam === v.o.naam ? '' : `${v.naam}: `}${v.regel}<br><span>${v.o.wanneer}</span>`, v.o.wanneer); }
    if (aan.has('energie')) { const x = dichtbij(d.projecten.filter(q => /station/i.test(q[0]) || /^Nieuwbouw/.test(q[0])), q => p(q[3], q[4]), m, 9); if (x) bij('energie', 'project', x[0], x, x[5] || 'Planning niet bekend'); }
    const bol = this.bollen.find(b => Math.hypot(b.x - m[0], b.y - m[1]) < Math.max(8, b.r));
    if (bol && !pin) bol.plannen.length > 1 ? bij('wonen', 'wonen', `${nl(bol.n)} woningen in ${bol.plannen.length} plannen`, bol, html`waarvan ${nl(bol.hard)} in harde plannen<br><span>${bol.plannen.slice(0, 3).map(w => w[0]).join(', ')}${bol.plannen.length > 3 ? ' en meer' : ''}</span>`, '') : bij('wonen', 'wonen', bol.plannen[0][0], bol, `${nl(bol.n)} woningen extra, ${bol.hard ? 'hard plan' : 'zacht plan'}`);
    if (!pin) for (const o of d.lijst) if (o.lijn.length && aan.has(soortVan(o)) && langs(o.lijn, p, m) < 7) bij(soortVan(o), 'opgave', o.naam, { o, soort: soortVan(o), naam: o.naam, regel: '' }, html`<span>${o.wanneer}</span>`, o.wanneer);
    if (aan.has('werken')) { const x = d.terreinen.find(q => binnen(q[7], kx, ky)); if (x) bij('werken', 'werken', x[0], x, `${nl(x[2], 1)} hectare, ${x[3] ? `waarvan ${nl(x[3], 1)} nog uitgeefbaar` : 'niets meer uitgeefbaar'}`); }
    if (aan.has('energie')) { const x = d.zon.find(q => binnen(q[2], kx, ky)); if (x) bij('energie', 'zon', x[0] || 'Zonnepark', x, `Bestaand zonnepark, ${nl(x[1], 1)} hectare`); }
    if (aan.has('water') && binnen(d.natuur.gwb, kx, ky)) bij('water', 'gwb', 'Grondwaterbeschermingsgebied', null, 'Regels voor boren en bodemenergie');
    if (aan.has('natuur')) { const x = d.natuur.n2k.find(q => binnen(q[1], kx, ky)); if (x) bij('natuur', 'natuur', x[0], { naam: x[0], regel: 'Natura 2000-gebied' }, 'Natura 2000-gebied'); else if (binnen(d.natuur.nnn, kx, ky)) bij('natuur', 'natuur', 'Natuurnetwerk Nederland', { naam: 'Natuurnetwerk Nederland', regel: 'Beschermde natuur, met verbindingen ertussen' }, ''); }
    return uit;
  }
  /** Hetzelfde als korte tekst bij aanwijzen. */
  raak(m, k, p) { return this.onder(m, k, p).map(x => html`<span class="claimnaam">${teken(x.soort)}<b>${x.naam}</b></span>${x.regel}`); }
}
/** Kleinste afstand in pixels van een punt op het scherm tot een lijn op de kaart. */
function langs(lijnen, p, [mx, my]) {
  let d = 1e9;
  for (const l of lijnen) for (let i = 2, [ax, ay] = p(l[0], l[1]); i < l.length; i += 2) {
    const [bx, by] = p(l[i], l[i + 1]), dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((mx - ax) * dx + (my - ay) * dy) / (dx * dx + dy * dy || 1)));
    d = Math.min(d, Math.hypot(ax + dx * t - mx, ay + dy * t - my)); ax = bx; ay = by;
  }
  return d;
}

/** Het icoon van een soort claim in zijn eigen kleur, zoals op de kaart. */
export const teken = id => { const s = SOORTEN.find(q => q.id === id); return html`<i class="claimteken" style="--c:var(${kleurVan(id)})">${icoon(s.icoon)}</i>`; };

/** Legenda: elke soort is een knop die hem aan of uit zet, met daaronder wat de vormen betekenen. */
export const claimlegenda = (aan, osm) => html`<div class="claimkeuze" role="group" aria-label="Soorten ruimteclaims op de kaart">${SOORTEN.map(s => html`<button type="button" data-soort="${s.id}" aria-pressed="${String(aan.has(s.id))}">${teken(s.id)}<span>${s.naam}</span></button>`)}</div>
  <ul class="claimvormen">
    ${aan.has('wonen') ? html`<li><i class="cv bol" style="--c:var(--c-wonen)"></i>aantal woningen in plannen</li>` : ''}
    ${aan.has('werken') ? html`<li><i class="cv vol" style="--c:var(--c-werken)"></i>bedrijventerrein met ruimte, <i class="cv leeg" style="--c:var(--c-werken)"></i>vol</li>` : ''}
    ${aan.has('energie') ? html`<li><i class="cv blok" style="--c:var(--c-energie)"></i>stroomstation, <i class="cv vol" style="--c:var(--c-energie)"></i>zonnepark</li>` : ''}
    ${aan.has('water') ? html`<li><i class="cv schuin" style="--c:var(--c-water)"></i>grondwaterbescherming</li>` : ''}
    ${aan.has('natuur') ? html`<li><i class="cv zacht" style="--c:var(--c-natuur)"></i>natuur, met zone eromheen</li>` : ''}
    <li><i class="cv open"></i>wordt nog verkend</li><li><i class="cv stippel"></i>route ligt niet vast</li>
  </ul>
  ${aan.has('energie') || osm ? html`<p class="klein"><a href="#bronnen?b=osm">© OpenStreetMap-bijdragers</a></p>` : ''}`;

/** Kleur van het land onder de claims. */
export const ondergrond = donker => donker ? [.155, .102, .188] : [.985, .98, .992];
