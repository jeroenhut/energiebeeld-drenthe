/** De gebieden van Drenthe met hun cijfers, van provincie tot buurt. Eén model voor de kaart, de thema's en de dossiers. */
import { json } from './data.js';
import { nl, nlv, energie, binnen } from './basis.js';

/** Cijfers die je bij elkaar mag optellen; de rest is een gemiddelde, een aandeel of een piek. */
const SOM = new Set('inw hh won land af tl over bataf battl wbn wbh bedr belec bgas bgroot ets ter uitg auto laad snel rust kwp zon zonv zond wind windn resh resp gasb bio kk deel'.split(' '));
const PIEK = new Set(['paf', 'ptl']);

let model;
export const laadModel = () => model || (model = Promise.all([json('gebied'), json('kaart')]).then(([g, k]) => new Model(g, k)).catch(e => { model = null; throw e; }));

class Model {
  constructor(d, kaart) {
    this.kolommen = d.kolommen; this.w = d.w; this.eerste = d.eerste; this.meter = d.meter; this.clusters = d.clusters;
    this.gebieden = d.gebieden.map(([id, naam, soort, ouder, x, y, ha, sleutel], i) => ({ i, id, naam, soort: d.soorten[soort], ouder, x, y, ha, sleutel, kinderen: [], leden: [] }));
    this.nr = new Map(this.gebieden.map(g => [g.id, g.i]));
    for (const g of this.gebieden) if (g.ouder >= 0) this.gebieden[g.ouder].kinderen.push(g.i);
    for (let i = this.gebieden.length - 1; i >= this.eerste; i--) for (let j = i; j >= 0; j = this.gebieden[j].ouder) this.gebieden[j].leden.push(i - this.eerste);
    this.gemeenten = this.gebieden.filter(g => g.soort === 'gemeente').map(g => g.i);
    this.aantal = this.gebieden.length - this.eerste;
    // De ringen staan als stapjes in het bestand; hier worden het weer coördinaten.
    this.kaart = { ringen: kaart.ringen.map(rs => rs.map(r => { const u = r.slice(); for (let i = 2; i < u.length; i++) u[i] += u[i - 2]; return u; })) };
    this.vakken = this.kaart.ringen.map(rs => { const v = [1e9, 1e9, -1e9, -1e9]; for (const r of rs) for (let i = 0; i < r.length; i += 2) { v[0] = Math.min(v[0], r[i]); v[1] = Math.min(v[1], r[i + 1]); v[2] = Math.max(v[2], r[i]); v[3] = Math.max(v[3], r[i + 1]); } return v; });
    this.randen = new Map();
  }

  /** Gebied op id; een onbekende id geeft Drenthe. */
  vind(id) { return this.gebieden[this.nr.get(id) ?? 0]; }
  waarde(k, i) { return this.w[k]?.[i] ?? null; }
  /** Het kleinste gebied boven (of op) i waarvoor deze kolom een cijfer heeft. */
  metWaarde(k, i) { while (i >= 0 && this.waarde(k, i) == null) i = this.gebieden[i].ouder; return i; }
  isSom(k) { return SOM.has(k); }
  /** Meldt dat een later toegevoegde kolom bij elkaar opgeteld mag worden. */
  telMee(k) { SOM.add(k); }
  /** Hoeveelheden en pieken zijn logisch als hoogte op de kaart; aandelen en gemiddelden niet. */
  alsHoogte(k) { return SOM.has(k) || PIEK.has(k); }
  /** Waarde met eenheid, leesbaar afgerond. */
  tekst(k, v, kort = false) {
    const c = this.kolommen[k];
    if (v == null) return 'onbekend';
    if (c.klassen) return c.klassen[v];
    if (c.eenheid === 'MWh' || c.eenheid === 'MWh per jaar') return energie(v);
    const e = kort ? c.eenheid.replace(/ (per jaar|van het gebied|van de gelabelde woningen|netto)$/, '').replace('GJ per ha', 'GJ/ha') : c.eenheid;
    return (c.d ? nlv(v) : nl(v)) + (e.startsWith('%') ? e : e ? ' ' + e : '');
  }
  pad(i) { const p = []; for (let j = i; j >= 0; j = this.gebieden[j].ouder) p.unshift(j); return p; }
  inGebied(i, van) { for (let j = i; j >= 0; j = this.gebieden[j].ouder) if (j === van) return true; return false; }
  gemeenteVan(i) { return this.pad(i).find(j => this.gebieden[j].soort === 'gemeente') ?? null; }
  /** Een functie die zegt of een kaartpunt (x, y) binnen gebied i ligt. */
  ligtIn(i) { return (x, y) => this.gebieden[i].leden.some(b => { const v = this.vakken[b]; return x >= v[0] && x <= v[2] && y >= v[1] && y <= v[3] && binnen(this.kaart.ringen[b], x, y); }); }
  /** De buurt (nummer 0..678) als gebied. */
  buurt(b) { return this.gebieden[this.eerste + b]; }

  /** Gebieden waarmee je i eerlijk vergelijkt: gemeenten met gemeenten, wijken en buurten binnen dezelfde gemeente. */
  gelijken(i) {
    const g = this.gebieden[i];
    if (g.soort === 'provincie') return this.gemeenten;
    if (g.soort === 'cluster' || g.soort === 'gemeente') return this.gebieden.filter(x => x.soort === g.soort).map(x => x.i);
    const gem = this.gemeenteVan(i);
    return this.gebieden.filter(x => x.soort === g.soort && this.inGebied(x.i, gem)).map(x => x.i);
  }
  /** Eén niveau dieper; van Drenthe direct naar de gemeenten. */
  onder(i) { return this.gebieden[i].soort === 'provincie' ? this.gemeenten : this.gebieden[i].kinderen; }

  vak(i) {
    const v = [1e9, 1e9, -1e9, -1e9];
    for (const b of this.gebieden[i].leden) { const q = this.vakken[b]; v[0] = Math.min(v[0], q[0]); v[1] = Math.min(v[1], q[1]); v[2] = Math.max(v[2], q[2]); v[3] = Math.max(v[3], q[3]); }
    return v;
  }

  /**
   * Buitenrand van een gebied als losse lijnstukken [x0,y0,x1,y1,…]. De buurten sluiten in kaart.json precies op
   * elkaar aan: een zijde die maar één keer voorkomt, ligt dus op de rand.
   */
  rand(i) {
    if (!this.randen.has(i)) {
      const z = new Map();
      for (const b of this.gebieden[i].leden) for (const r of this.kaart.ringen[b]) for (let a = 0; a < r.length; a += 2) {
        const c = (a + 2) % r.length, p = r[a] * 20000 + r[a + 1], q = r[c] * 20000 + r[c + 1], s = p < q ? p + '_' + q : q + '_' + p;
        z.has(s) ? z.set(s, null) : z.set(s, [r[a], r[a + 1], r[c], r[c + 1]]);
      }
      this.randen.set(i, [...z.values()].filter(Boolean).flat());
    }
    return this.randen.get(i);
  }
}
