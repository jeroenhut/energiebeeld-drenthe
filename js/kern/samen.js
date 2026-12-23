/**
 * Stroom van buurt naar buurt: wie heeft op welk moment over, wie heeft nodig, en wat kan er onderling heen en weer.
 * De verdeling is een rekenwijze, geen meting. Per uur levert een buurt met stroom over eerst aan de dichtstbijzijnde buurt in
 * hetzelfde voedingsgebied die op dat uur stroom nodig heeft. Dezelfde regel staat in scripts/site/bouw_stromen.py.
 */
import { json, dagen, profielen } from './data.js';

/** De dagen waaruit je kunt kiezen: twee gemiddelde dagen en drie gemeten dagen. `bron` is de plek in het bestand. */
export const DAGEN = {
  zomer: { naam: 'Zomer', lang: 'een gemiddelde dag in juni, juli en augustus', bron: ['gemiddeld', 1] },
  winter: { naam: 'Winter', lang: 'een gemiddelde dag in december, januari en februari', bron: ['gemiddeld', 0] },
  zonwind: { naam: 'Zon en wind', datum: '2026-04-28', lang: '28 april 2026, met veel zon en veel wind', bron: ['gemeten', 2] },
  lente: { naam: 'Veel zon', datum: '2026-04-21', lang: '21 april 2026, met de hoogste teruglevering van het jaar', bron: ['gemeten', 1] },
  koud: { naam: 'Koude dag', datum: '2026-02-03', lang: '3 februari 2026, met de hoogste vraag van het jaar', bron: ['gemeten', 0] },
};
const VERSCHIL = 1e-5;
let klaar = null;

export class Samen {
  /** Eén keer rekenen is genoeg: het verhaal, de kaart en de bladen gebruiken dezelfde uitkomst. */
  static maak(m) { return klaar ||= Promise.all([dagen(), profielen(), json('stromen')]).then(d => new Samen(m, ...d)).catch(e => { klaar = null; throw e; }); }

  constructor(m, gemeten, gemiddeld, wind) {
    this.m = m; this.n = m.aantal; this.gemeten = gemeten; this.gemiddeld = gemiddeld; this.wind = wind; this.bewaard = new Map();
    this.plek = Array.from({ length: this.n }, (_, i) => { const g = m.buurt(i); return [g.x, g.y]; });
    const groep = new Map();
    for (let i = 0; i < this.n; i++) { const v = m.waarde('vg', m.eerste + i); if (v != null) (groep.get(v) || groep.set(v, []).get(v)).push(i); }
    const paren = [];
    for (const l of groep.values()) l.forEach((i, a) => { for (let b = a + 1; b < l.length; b++) paren.push([i, l[b], Math.hypot(this.plek[i][0] - this.plek[l[b]][0], this.plek[i][1] - this.plek[l[b]][1])]); });
    this.paren = paren.sort((a, b) => a[2] - b[2]);
  }

  /** Netto vraag per buurt in MW, gemiddeld over uur u: boven nul is er stroom nodig, onder nul is er over. */
  uur(dag, u) {
    const sleutel = dag + u;
    if (!this.bewaard.has(sleutel)) {
      const [soort, nr] = DAGEN[dag].bron, uit = new Float32Array(this.n);
      for (let i = 0; i < this.n; i++) {
        uit[i] = soort === 'gemiddeld' ? this.gemiddeld.mw(this.m.eerste + i, nr, 0, u) - this.gemiddeld.mw(this.m.eerste + i, nr, 1, u)
          : [0, 1].reduce((s, h) => s + this.gemeten.kw(nr, 0, u * 2 + h)[i] - this.gemeten.kw(nr, 1, u * 2 + h)[i], 0) / 2000;
      }
      this.bewaard.set(sleutel, uit);
    }
    return this.bewaard.get(sleutel);
  }

  /** Netto vraag op een kwartier van de dag (0 tot 96), vloeiend tussen de uren. */
  netto(dag, kwart) {
    const [a, b, f] = tussen(kwart), A = this.uur(dag, a), B = this.uur(dag, b), uit = new Float32Array(this.n);
    for (let i = 0; i < this.n; i++) uit[i] = A[i] + (B[i] - A[i]) * f;
    return uit;
  }

  /** De stromen in uur u: Map van 'van,naar' naar { van, naar, mw, soort, nr }. `van` is bij wind het nummer van het park. */
  stromen(dag, u) {
    const sleutel = dag + '>' + u;
    if (!this.bewaard.has(sleutel)) {
      const rest = Float32Array.from(this.uur(dag, u)), uit = new Map();
      for (const [i, j] of this.paren) {
        const a = rest[i], b = rest[j];
        if (a < -VERSCHIL && b > VERSCHIL || a > VERSCHIL && b < -VERSCHIL) {
          const mw = Math.min(Math.abs(a), Math.abs(b)), [van, naar] = a < 0 ? [i, j] : [j, i];
          uit.set(van + ',' + naar, { van, naar, mw, soort: 'zon', nr: van * 7 + naar }); rest[van] += mw; rest[naar] -= mw;
        }
      }
      if (dag === this.wind.dag) for (const [soort, park, naar, eerste, mw] of this.wind.bogen) if (soort === 'wind' && mw[u - eerste]) uit.set('w' + park + ',' + naar, { van: park, naar, mw: mw[u - eerste], soort, nr: naar });
      this.bewaard.set(sleutel, uit);
    }
    return this.bewaard.get(sleutel);
  }

  /** De stromen op een kwartier, vloeiend tussen de uren. Met `leden` alleen wat in een van die buurten begint of eindigt. */
  nu(dag, kwart, leden) {
    const [a, b, f] = tussen(kwart), A = this.stromen(dag, a), B = this.stromen(dag, b), uit = [];
    for (const k of new Set([...A.keys(), ...B.keys()])) {
      const x = A.get(k) || B.get(k), mw = (A.get(k)?.mw || 0) * (1 - f) + (B.get(k)?.mw || 0) * f;
      if (mw > .005 && (!leden || leden.has(x.naar) || (x.soort === 'zon' && leden.has(x.van)))) uit.push({ ...x, mw });
    }
    return uit.sort((x, y) => y.mw - x.mw);
  }

  /**
   * Eén uur voor een gebied, in MW: over en nodig in de buurten zelf, wat ze onderling kunnen ruilen, wat van en naar
   * buurten erbuiten gaat, en de windstroom die erheen gaat.
   */
  som(dag, u, leden) {
    const s = { over: 0, nodig: 0, onderling: 0, erin: 0, eruit: 0, wind: 0 }, kw = this.uur(dag, u);
    for (const i of leden) if (kw[i] < 0) s.over -= kw[i]; else s.nodig += kw[i];
    for (const { van, naar, mw, soort } of this.stromen(dag, u).values()) {
      if (soort === 'wind') { if (leden.has(naar)) s.wind += mw; } else if (leden.has(van)) s[leden.has(naar) ? 'onderling' : 'eruit'] += mw; else if (leden.has(naar)) s.erin += mw;
    }
    return s;
  }

  /** Dezelfde som over de hele dag, in MWh. */
  dagsom(dag, leden) {
    const uit = {};
    for (let u = 0; u < 24; u++) for (const [k, v] of Object.entries(this.som(dag, u, leden))) uit[k] = (uit[k] || 0) + v;
    return uit;
  }
}

/** Een kwartier tussen twee hele uren in: het cijfer van een uur geldt voor het midden van dat uur. */
export function tussen(kwart) {
  const x = (kwart / 4 + 23.5) % 24, a = Math.floor(x);
  return [a, (a + 1) % 24, x - a];
}
