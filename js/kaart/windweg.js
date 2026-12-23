/**
 * De weg van de windstroom van De Drentse Monden en Oostermoer over het hoogspanningsnet, vanaf station Gasselte.
 * Een schatting: per uur krijgt het gebied dat over het net het dichtstbij ligt eerst wat het nog nodig heeft, daarna het volgende.
 * Wat overblijft, gaat via drie knooppunten het landelijke net op. Hoe het vermogen zich naar elke bestemming over de
 * lijnen verdeelt, staat in osm-wegen.json (zie `wegen` in scripts/site/bouw_lagen.py).
 */
import { json } from '../kern/data.js';
import { tussen } from '../kern/samen.js';

const LUCHT = .012;                      // de lijnen hangen iets boven de kaart
const BLAUW = '102,200,255';
/** Stations die anders heten dan de plaats waar ze bij horen. */
const PLAATS = { MAK: 'Assen (Marsdijk)', ZYV: 'Assen (Zeijerveen)', EMW: 'Emmen (Weerdinge)', BGMR: 'Emmen (Bargermeer)', VVL10: 'Noordenveld (Vierverlaten)' };

export class Windweg {
  static async maak() { const [wegen, stromen, net, osm] = await Promise.all(['lagen/osm-wegen', 'stromen', 'lagen/net', 'lagen/osm'].map(json)); return new Windweg(wegen, stromen, net.vg, osm.lijnen); }

  constructor(wegen, stromen, vg, lijnen) {
    this.wegen = wegen; this.park = stromen.parken[0]; this.vg = vg; this.lijnen = lijnen;
    this.nodig = Object.fromEntries(Object.entries(stromen.nodig).map(([v, [eerste, mw]]) => [v, Array.from({ length: 24 }, (_, u) => mw[u - eerste] || 0)]));
    this.volgorde = [wegen.van, ...Object.keys(wegen.naar)].filter(v => this.nodig[v]);
  }

  /** Berekend vermogen van het park op een kwartier van de dag. */
  mw(kwart) { const [a, b, f] = tussen(kwart), p = this.park[4]; return p[a] + (p[b] - p[a]) * f; }

  /** Waar het vermogen heen gaat: in het gebied van Gasselte zelf, elders in Drenthe en daarbuiten, plus de MW per lijnstuk (onder nul: de andere kant op). */
  verdeel(kwart, mw = this.mw(kwart)) {
    const [a, b, f] = tussen(kwart), { naar, van, takken } = this.wegen, tak = new Float32Array(takken.length), gebied = new Map();
    const stuur = (doel, x) => { for (const [t, deel] of Object.entries(naar[doel]?.[1] || {})) tak[t] += x * deel; };
    let rest = mw;
    for (const v of this.volgorde) {
      const nodig = this.nodig[v][a] * (1 - f) + this.nodig[v][b] * f, x = Math.min(rest, nodig);
      if (x < .02) continue;
      rest -= x; gebied.set(v, { mw: x, deel: x / nodig }); stuur(v, x);
    }
    stuur('landelijk', rest);
    const eigen = gebied.get(van)?.mw || 0;
    return { mw, eigen, elders: mw - rest - eigen, buiten: rest, gebied, tak };
  }

  /** Tekent het hele net flauw, met daarover de lijnen die op dit moment windstroom vervoeren. */
  teken(c, L, d, t, stil) {
    const p = (x, y) => L.punt(x, y, LUCHT), pad = r => { for (let i = 0; i < r.length; i += 2) { const q = p(r[i], r[i + 1]); i ? c.lineTo(...q) : c.moveTo(...q); } };
    c.save(); c.lineJoin = c.lineCap = 'round';
    for (const [kv, , lijst] of this.lijnen) { c.beginPath(); lijst.forEach(pad); c.strokeStyle = `rgba(236,228,242,${kv > 110 ? .3 : .2})`; c.lineWidth = kv > 220 ? 2 : kv > 110 ? 1.5 : 1; c.stroke(); }
    const hoogste = Math.max(60, ...d.tak.map(Math.abs));
    this.wegen.takken.forEach((r, i) => {
      if (Math.abs(d.tak[i]) < 1) return;
      const w = Math.sqrt(Math.abs(d.tak[i]) / hoogste);
      c.beginPath(); pad(r);
      c.strokeStyle = `rgba(${BLAUW},.22)`; c.lineWidth = 4 + 12 * w; c.stroke();
      c.strokeStyle = `rgba(${BLAUW},${.55 + .4 * w})`; c.lineWidth = 1 + 3.4 * w; c.stroke();
      if (stil) return;
      c.setLineDash([.01, 26]); c.lineDashOffset = -Math.sign(d.tak[i]) * ((t * .05) % 26.01); c.strokeStyle = '#fff'; c.lineWidth = 1.6 + 2.6 * w; c.stroke(); c.setLineDash([]);
    });
    c.restore();
  }

  /** De namen erbij: het station van het park, de knooppunten met het landelijke net en de grootste bestemmingen. */
  namen(d, meeste = 5) {
    const { stations, knopen, van } = this.wegen, uit = [];
    const naam = ([x, y], t, s, kern) => uit.push({ x, y, t, s, kern });
    naam(stations[van], 'Station Gasselte', `${Math.round(d.mw)} MW windstroom`, true);
    for (const [k, [x, y, deel]] of Object.entries(knopen)) if (d.buiten * deel >= 2) naam([x, y], k, `${Math.round(d.buiten * deel)} MW het landelijke net op`, true);
    for (const [v, g] of [...d.gebied].filter(([v]) => v !== van).sort((a, b) => b[1].mw - a[1].mw).slice(0, meeste)) if (g.mw >= 1) naam(stations[v], PLAATS[v] || this.vg[v].naam, `${Math.round(g.mw)} MW`);
    return uit;
  }
}
