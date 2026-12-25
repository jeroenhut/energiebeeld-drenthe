/**
 * Waar de extra windmolens en zonneparken van een scenario zouden kunnen staan, en wat dat per buurt en per uur betekent.
 * Alles hier is een voorbeeld: het ETM kent alleen heel Drenthe. De plekken komen uit data/lagen/plekken.json, buiten natuur en met afstand tot huizen.
 */
import { json } from '../kern/data.js';
import { laadModel } from '../kern/model.js';
import { uurcijfers, knopsaldi } from '../kern/etm.js';
import { laadBeleid } from '../inhoud/beleid.js';

const KM = 1000 / 6.532;                  // één kilometer in kaarteenheden
export const NU = { wind: 272, land: 936, ha: 822 };
/** Vermogen van een nieuwe windmolen in MW, van een zonnepark in MWp per hectare, en de grootte van een getekend veld in hectare. */
export const MOLEN = 5.6, PER_HA = 1.1, VELD = 25;
const SMR = 'smr', VRAAG = ['warmte', 'gebouwen', 'vervoer', 'bedrijven', 'ict', 'omzetting'];
export const PLEK = {
  dicht: ['Dicht bij de vraag', 'Eerst waar in de buurt veel stroom nodig is'],
  ver: ['Ver van de vraag', 'Eerst waar weinig mensen en bedrijven zijn'],
  visies: ['Volgens de visies van gemeenten', 'Niet waar een gemeente nieuwe grote parken uitsluit'],
};
export const DAGEN = { zon: 'Zonnige dag', wind: 'Winderige dag', gewoon: 'Gewone dag', donker: 'Donker en windstil' };

let klaar;
export const laadPlan = () => klaar ||= Promise.all([laadModel(), uurcijfers('PV22', 2050), knopsaldi(), json('lagen/plekken'), json('lagen/opwek'), json('lagen/osm'), laadBeleid()]).then(d => new Plan(...d)).catch(e => { klaar = null; throw e; });

class Plan {
  constructor(m, uren, per, plekken, opwek, osm, beleid) {
    Object.assign(this, { m, per, plekken, molens: opwek.molens, parken: osm.zonneparken, beleid }); this.n = m.aantal;
    this.basis = per(0); this.g = Object.fromEntries([...VRAAG, 'zon_dak', 'zon_land', 'wind'].map(k => [k, Float32Array.from(uren.groep(k), v => v * uren.maat)]));
    const deel = k => { const l = Array.from({ length: this.n }, (_, i) => m.w[k][m.eerste + i] || 0), t = l.reduce((a, b) => a + b, 0); return l.map(v => v / t); };
    const hh = deel('hh'), af = deel('af'), kwp = deel('kwp');
    this.wonen = hh; this.werken = af; this.dak = kwp.map((v, i) => (v + af[i]) / 2);
    this.plek = Array.from({ length: this.n }, (_, i) => { const g = m.buurt(i); return [g.x, g.y]; });
    this.paren = [];
    for (let i = 0; i < this.n; i++) for (let j = i + 1; j < this.n; j++) { const d = Math.hypot(this.plek[i][0] - this.plek[j][0], this.plek[i][1] - this.plek[j][1]) / KM; if (d <= 5) this.paren.push([i, j, d]); }
    this.paren.sort((a, b) => a[2] - b[2]);
    this.gem = b => m.gebieden[m.gemeenteVan(m.eerste + b)].naam;
    this.dagen = this.kiesDagen();
  }
  /** Vier dagen uit het rekenjaar: veel zon, veel wind, bijna geen van beide, en een dag in het midden. */
  kiesDagen() {
    const som = (l, d) => { let t = 0; for (let u = d * 24; u < d * 24 + 24; u++) t += l[u]; return t; }, D = Array.from({ length: 365 }, (_, d) => ({ d, zon: som(this.g.zon_land, d), wind: som(this.g.wind, d), saldo: som(this.basis, d) }));
    const beste = f => D.reduce((a, b) => f(b) > f(a) ? b : a).d, topz = Math.max(...D.map(x => x.zon)), topw = Math.max(...D.map(x => x.wind)), mid = D.map(x => x.saldo).sort((a, b) => a - b)[182];
    return { zon: beste(x => x.zon / topz - .3 * x.wind / topw), wind: beste(x => x.wind / topw - .5 * x.zon / topz), donker: beste(x => -x.zon / topz - x.wind / topw - (x.d > 60 && x.d < 330 ? 1 : 0)), gewoon: beste(x => -Math.abs(x.saldo - mid) - (x.d < 75 || x.d > 135 ? 1e9 : 0)) };
  }

  /** Zoekt plekken voor de extra opwek van dit scenario: nieuwe molens, nieuwe velden, en wat er bij de visies niet past. */
  zoek({ wind, land }, soort) {
    const { gemeenten } = this.beleid, nee = (b, k) => soort === 'visies' && gemeenten[this.gem(b)][k].houding === 'nee', op = l => l.sort((a, b) => soort === 'ver' ? a[3] - b[3] : b[3] - a[3]);
    const wil = Math.max(0, Math.round((wind - NU.wind) / MOLEN)), groepen = op(this.plekken.wind.map(g => [g, g[0][2], 0, g[0][3]])).filter(g => !nee(g[1], 'wind')), molens = groepen.flatMap(g => g[0]).slice(0, wil);
    const velden = Math.max(0, Math.round((land - NU.land) / PER_HA / VELD)), over = {}, uit = [];
    if (soort === 'visies') { for (const [naam, g] of Object.entries(gemeenten)) over[naam] = g.zonha; for (const p of this.parken) { over[this.gem(this.buurtBij(p[2][0]))] -= p[1]; } }
    for (const q of op(this.plekken.zon.slice())) { if (uit.length >= velden) break; if (nee(q[2], 'zon')) continue; if (soort === 'visies') { const g = this.gem(q[2]); if (over[g] < VELD) continue; over[g] -= VELD; } uit.push(q); }
    return { molens, velden: uit, wil: { molens: wil, velden }, minder: wind < NU.wind * .97 };
  }
  /** De buurt waarvan het midden het dichtst bij een ring ligt; goed genoeg om een park bij een gemeente te tellen. */
  buurtBij(r) { const x = r[0], y = r[1]; let b = -1, best = Infinity; this.plek.forEach(([a, c], i) => { const d = (a - x) ** 2 + (c - y) ** 2; if (d < best) { best = d; b = i; } }); return b; }

  /** Rekent een scenario om naar buurten. `b` is het scenario van de bezoeker (bouwer.js). */
  maak(b, soort = b.plek) {
    const st = b.opwek, z = this.zoek(st, soort), { n } = this, w = new Float32Array(n), l = new Float32Array(n);
    for (const x of this.molens) { w[this.buurtBij(x)] += x[2] / 1000; }
    for (const x of z.molens) w[x[2]] += MOLEN;
    for (const p of this.parken) l[this.buurtBij(p[2][0])] += p[1];
    for (const q of z.velden) l[q[2]] += VELD;
    const norm = a => { const t = a.reduce((s, v) => s + v, 0) || 1; return a.map(v => v / t); };
    // Wat er niet past, tellen we niet mee: dan blijft er meer nodig dan het ETM uitrekent.
    const past = { wind: z.wil.molens ? (NU.wind + z.molens.length * MOLEN) / (NU.wind + z.wil.molens * MOLEN) : 1, land: z.wil.velden ? (NU.ha + z.velden.length * VELD) / (NU.ha + z.wil.velden * VELD) : 1 };
    return { ...z, past, W: norm(w), L: norm(l), f: { wind: st.wind / this.b0(b).wind, land: st.land / this.b0(b).land, dak: st.dak / this.b0(b).dak } };
  }
  b0(b) { return this.nul ||= b.opwekVan([]); }

  /** Netto vraag per buurt in MW voor een uur van het jaar, met wat er per soort opgewekt wordt. Een SMR telt niet mee: die heeft geen plek. */
  uur(b, p, h) {
    const { g, n } = this, uit = new Float32Array(n), v = (g.warmte[h] + g.gebouwen[h] + g.vervoer[h]), q = g.bedrijven[h] + g.ict[h] + g.omzetting[h];
    const dak = g.zon_dak[h] * p.f.dak, land = g.zon_land[h] * p.f.land, wind = g.wind[h] * p.f.wind, som = v + q - dak - land - wind;
    let saldo = this.basis[h]; for (const id of b.aan) if (id !== SMR) saldo += p.saldi[id][h] - this.basis[h];
    const rest = -saldo - som;             // batterijen, afgeregelde stroom en wat een keuze verder verandert: verdeeld naar de vraag
    for (let i = 0; i < n; i++) uit[i] = (v + rest / 2) * this.wonen[i] + (q + rest / 2) * this.werken[i] - dak * this.dak[i] - land * p.past.land * p.L[i] - wind * p.past.wind * p.W[i];
    return { v: uit, land: land * p.past.land, dak, wind: wind * p.past.wind };
  }
  metSaldi(b, p) { p.saldi = Object.fromEntries(b.aan.map(id => [id, this.per(b.d.nr[id])])); return p; }

  /** Eén dag: per uur de buurten, en hoeveel van wat over is binnen 5 kilometer gebruikt kan worden. */
  dag(b, p, d) {
    return Array.from({ length: 24 }, (_, u) => {
      const x = this.uur(b, p, d * 24 + u), r = Float32Array.from(x.v); let over = 0, nodig = 0, ruil = 0;
      for (const v of r) if (v < 0) over -= v; else nodig += v;
      for (const [i, j] of this.paren) { if (r[i] * r[j] >= 0) continue; const q = Math.min(Math.abs(r[i]), Math.abs(r[j])); ruil += q; r[i] -= Math.sign(r[i]) * q; r[j] -= Math.sign(r[j]) * q; }
      return { ...x, over, nodig, ruil, opwek: x.land + x.dak + x.wind };
    });
  }
  /** Het deel van de zon- en windstroom dat in de eigen buurt of binnen 5 kilometer wordt gebruikt, over de vier dagen samen. */
  dichtbij(b, soort) {
    const p = this.metSaldi(b, this.maak(b, soort)); let op = 0, weg = 0;
    for (const d of Object.values(this.dagen)) for (const x of this.dag(b, p, d)) { op += x.opwek; weg += Math.min(x.opwek, x.over - x.ruil); }
    return op ? (1 - weg / op) * 100 : 0;
  }
}
