/**
 * Grote opgaven op de kaart: kwetsbare natuur met de zone eromheen, lijnen voor spoor, waterstof en stroom, en een teken per plek.
 * Het verhaal op de startpagina gebruikt de hele kaart, de laag bij de thema's alleen de lijnen en de tekens.
 */
import { paden } from '../kern/basis.js';

/** De soort ruimteclaim waar een opgave bij hoort: die bepaalt overal op de site zijn kleur. */
export const soortVan = o => ({ wonen: 'wonen', werken: 'werken', water: 'water', natuur: 'natuur', trein: 'land', vliegveld: 'land', defensie: 'land' })[o.icoon] || 'energie';
/** Kleur per soort op een lichte kaart, gelijk aan --c-… in stijl.css. */
export const OPGAVEKLEUR = { wonen: '#6238d0', werken: '#d6408f', energie: '#c98500', water: '#1f8fd6', natuur: '#2f7a33', land: '#45304f' };
/** De opgave die in de lijst open staat: die valt op de kaart op, de rest wordt fletser. */
export const uitgelicht = { id: null };
const ZONE = 500 / 6.532, HOOG = .012;              // 500 meter in kaarteenheden, en hoe hoog de tekens boven de grond staan
const iconen = new Map(), icoon = n => iconen.get(n) || iconen.set(n, paden(n)).get(n);

/** Een rond teken met een icoon erin. */
export function speld(c, [x, y], r, kleur, naam, rand = '#fff') {
  c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = kleur; c.fill(); c.lineWidth = 2; c.strokeStyle = rand; c.stroke();
  const s = r / 13.5; c.save(); c.translate(x - 10 * s, y - 10 * s); c.scale(s, s); c.lineWidth = 1.8; c.lineCap = c.lineJoin = 'round';
  for (const p of icoon(naam)) c.stroke(p);
  c.restore();
}

/** Welke opgaven een groot teken krijgen: wie te dicht op een eerder teken staat, wordt een stip tot je inzoomt. */
export function metRuimte(plekken, punt, r) {
  const uit = new Set(), bezet = [];
  for (const v of plekken) { const [x, y] = punt(v); if (bezet.some(([a, b]) => Math.hypot(a - x, b - y) < r * 2)) continue; bezet.push([x, y]); uit.add(v); }
  return uit;
}

/** De opgaven op volgorde voor een teken op de kaart: wat nog maar een idee is, wijkt voor de rest. */
export const opVoorrang = lijst => [...lijst].sort((a, b) => (a.stand[0] === 'idee') - (b.stand[0] === 'idee'));

/** De lijnen van een opgave. Een route die nog niet vaststaat, krijgt stippen. */
export function route(c, p, o, kleur, dik, rand) {
  c.lineCap = c.lineJoin = 'round';
  c.beginPath(); for (const l of o.lijn) for (let i = 0; i < l.length; i += 2) { const q = p(l[i], l[i + 1]); i ? c.lineTo(...q) : c.moveTo(...q); }
  if (o.vast) { c.setLineDash([]); c.lineWidth = dik + 2.4; c.strokeStyle = rand; c.stroke(); } else c.setLineDash([.1, dik * 2.4]);
  c.lineWidth = dik; c.strokeStyle = kleur; c.stroke(); c.setLineDash([]);
}

export class Opgavenkaart {
  /** @param {{ natuur:number[][], lijst:object[] }} d  data/lagen/opgaven.json */
  constructor(L, d) {
    this.L = L; this.d = d; this.aan = 0; this.doel = 0; this.gekozen = null;
    this.plekken = opVoorrang(d.lijst).flatMap(o => o.plek.map(([t, s, x, y], nr) => ({ o, t, s, x, y, hoofd: !nr })));
  }
  /** Laat de kaart opkomen of verdwijnen; geeft terug of er nog iets beweegt. */
  stap(dt, rustig) {
    if (this.aan === this.doel) return false;
    this.aan = rustig ? this.doel : this.doel > this.aan ? Math.min(1, this.aan + dt * 2) : Math.max(0, this.aan - dt * 3.4);
    return true;
  }
  straal() { return this.L.b < 820 ? 10 : 13; }
  groot() { return metRuimte(this.plekken.filter(v => v.hoofd), v => this.L.punt(v.x, v.y, HOOG), this.straal()); }

  teken(c, sterk) {
    if (!this.aan) return;
    const { L, d } = this, p = (x, y) => L.punt(x, y, HOOG), r = this.straal(), [ax, ay] = p(5000, 5000), [bx, by] = p(5000 + ZONE, 5000);
    c.save(); c.globalAlpha = sterk * this.aan;
    c.beginPath(); for (const ring of d.natuur) { for (let i = 0; i < ring.length; i += 2) { const q = p(ring[i], ring[i + 1]); i ? c.lineTo(...q) : c.moveTo(...q); } c.closePath(); }
    c.lineJoin = 'round'; c.lineWidth = 2 * Math.hypot(bx - ax, by - ay); c.strokeStyle = 'rgba(47,122,51,.2)'; c.stroke();
    c.fillStyle = 'rgba(47,122,51,.42)'; c.fill('evenodd'); c.lineWidth = 1; c.strokeStyle = 'rgba(47,122,51,.8)'; c.stroke();
    const groot = this.groot(), k = this.gekozen?.o, flets = o => { c.globalAlpha = sterk * this.aan * (k && o !== k ? .3 : 1); };
    for (const o of d.lijst) if (o.lijn.length) { flets(o); route(c, p, o, OPGAVEKLEUR[soortVan(o)], L.b < 820 ? 2.4 : 3.4, 'rgba(255,255,255,.85)'); }
    for (const v of [...this.plekken].sort((a, b) => groot.has(a) - groot.has(b) || (a.o === k) - (b.o === k))) {
      flets(v.o); if (groot.has(v) || v.o === k) { speld(c, p(v.x, v.y), v === this.gekozen ? r * 1.2 : r, OPGAVEKLEUR[soortVan(v.o)], v.o.icoon); continue; }
      c.beginPath(); c.arc(...p(v.x, v.y), r * .42, 0, 7); c.fillStyle = OPGAVEKLEUR[soortVan(v.o)]; c.fill(); c.lineWidth = 1.5; c.strokeStyle = '#fff'; c.stroke();
    }
    c.restore();
  }

  /** De namen bij de grote tekens, energie eerst; op een smal scherm zonder de regel eronder. */
  namen() { return this.aan < .6 ? [] : [...this.groot()].sort((a, b) => (b.o.groep === 'energie') - (a.o.groep === 'energie')).map(v => ({ ...this.naam(v), ...this.L.b < 820 && { s: '' } })); }
  /** De ruimte die de tekens innemen: daar komt geen naam overheen. */
  vakken() { const groot = this.groot(); return this.aan ? this.plekken.map(v => { const [x, y] = this.L.punt(v.x, v.y, HOOG), r = groot.has(v) ? this.straal() : 5; return [x - r, y - r, x + r, y + r]; }) : []; }
  naam(v) { return { x: v.x, y: v.y, z: HOOG, t: v.t, s: v.s, r: this.straal() * (v.hoofd ? 1 : 1.2) + 1, plek: v }; }
  /** De plek onder een punt op het scherm, of niets. */
  raak(x, y) {
    let beste = null, d = 24 ** 2;
    for (const v of this.plekken) { const [a, b] = this.L.punt(v.x, v.y, HOOG), q = (a - x) ** 2 + (b - y) ** 2; if (q < d) { d = q; beste = v; } }
    return beste;
  }
}
