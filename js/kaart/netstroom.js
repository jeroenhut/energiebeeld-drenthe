/**
 * Alle Drentse stroom van één dag over het hoogspanningsnet. Per uur komt bij elk station samen wat de buurten eromheen over
 * hebben of nodig hebben. Hoe dat zich over de lijnen verdeelt, volgt uit een DC-loadflow: het meeste gaat over de weg met de minste
 * reactantie. Drie knooppunten met het landelijke net vangen het verschil op. Het rekenmodel van het net staat in osm-wegen.json
 * (zie `wegen` in scripts/site/bouw_lagen.py). Een berekening, geen meting: hoe het net geschakeld is, is niet openbaar.
 */
import { tussen } from '../kern/samen.js';

/** Waar stroom vandaan komt: zon en overige opwek in de buurten, de twee grote windparken, of buiten Drenthe. */
const BRON = [[233, 177, 61], [102, 200, 255], [236, 228, 242]], PAARS = '167,138,247';
const MINST = .8;                        // lijnen met minder MW zijn niet getekend
const STIP = 15;                         // schermpunten tussen twee lichtjes
const REEKS = 6;                         // zoveel lichtjes verdelen we over de bronnen

export class Netstroom {
  /**
   * @param {object} wegen    osm-wegen.json
   * @param {object} stromen  stromen.json, voor de windparken die niet in de buurtcijfers zitten
   * @param {Samen} samen     netto vraag per buurt en per uur
   * @param {(string|null)[]} vg  voedingsgebied per buurt
   */
  constructor(wegen, stromen, samen, vg) {
    const { knopen: n, tak, station, knoop } = wegen.net;
    Object.assign(this, { wegen, samen, vg, n, tak, dag: stromen.dag, uren: [] });
    this.station = vg.map(v => station[v]); this.land = new Set(Object.values(knoop));
    // De Drentse Monden en Oostermoer zit op Gasselte. Waar Pottendijk aansluit is niet bekend: hier op het dichtstbijzijnde station.
    const dichtst = (x, y) => Object.entries(wegen.stations).sort(([, a], [, b]) => Math.hypot(a[0] - x, a[1] - y) - Math.hypot(b[0] - x, b[1] - y))[0][0];
    this.parken = stromen.parken.map(([, x, y, nrs, mw], i) => ({ nrs, mw, v: i ? dichtst(x, y) : wegen.van }));
    this.omgekeerd = this.oplosser();
  }

  /** De omgekeerde matrix van het net, met de drie knooppunten op nul: daar is het landelijke net de baas. */
  oplosser() {
    const los = [...Array(this.n).keys()].filter(i => !this.land.has(i)), k = los.length, plek = new Map(los.map((i, r) => [i, r]));
    const M = los.map((_, r) => { const rij = new Float64Array(2 * k); rij[k + r] = 1; return rij; });
    for (const [a, b, x] of this.tak) for (const [p, q] of [[a, b], [b, a]]) if (plek.has(p)) { M[plek.get(p)][plek.get(p)] += 1 / x; if (plek.has(q)) M[plek.get(p)][plek.get(q)] -= 1 / x; }
    for (let i = 0; i < k; i++) {
      const d = M[i][i]; for (let c = i; c < 2 * k; c++) M[i][c] /= d;
      for (let r = 0; r < k; r++) { const f = M[r][i]; if (r !== i && f) for (let c = i; c < 2 * k; c++) M[r][c] -= f * M[i][c]; }
    }
    return { los, M, k };
  }

  /** Eén uur: per lijn de MW per bron (onder nul loopt het de andere kant op), en wat er per knooppunt Drenthe uit gaat. */
  uur(u) {
    if (this.uren[u]) return this.uren[u];
    const { n, tak, land, station } = this, bij = Array.from({ length: n }, () => [0, 0, 0]), nodig = new Float64Array(n), kw = this.samen.uur(this.dag, u);
    station.forEach((s, i) => { if (s != null) { if (kw[i] < 0) bij[s][0] -= kw[i]; else nodig[s] += kw[i]; } });
    for (const p of this.parken) bij[this.wegen.net.station[p.v]][1] += p.mw[u];
    const saldo = bij.map((b, i) => b[0] + b[1] - nodig[i]), spanning = new Float64Array(n), { los, M, k } = this.omgekeerd;
    los.forEach((i, r) => { let s = 0; for (let c = 0; c < k; c++) s += M[r][k + c] * saldo[los[c]]; spanning[i] = s; });
    const mw = tak.map(([a, b, x]) => (spanning[a] - spanning[b]) / x), uit = {};
    for (const [naam, i] of Object.entries(this.wegen.net.knoop)) {
      uit[naam] = saldo[i] + tak.reduce((s, [a, b], t) => s + (b === i ? mw[t] : a === i ? -mw[t] : 0), 0);
      if (uit[naam] < 0) bij[i][2] -= uit[naam];
    }
    // Stroom loopt van hoge naar lage spanning. In die volgorde krijgt elke lijn dezelfde mengeling als de knoop waar hij begint.
    const vanaf = Array.from({ length: n }, () => []), lijn = tak.map(() => [0, 0, 0]);
    tak.forEach(([a, b], t) => vanaf[mw[t] >= 0 ? a : b].push(t));
    for (const i of [...Array(n).keys()].sort((a, b) => spanning[b] - spanning[a] || land.has(b) - land.has(a))) {
      const som = bij[i][0] + bij[i][1] + bij[i][2]; if (som < 1e-9) continue;
      for (const t of vanaf[i]) for (let s = 0; s < 3; s++) { const deel = mw[t] * bij[i][s] / som; lijn[t][s] = deel; bij[tak[t][mw[t] >= 0 ? 1 : 0]][s] += Math.abs(deel); }
    }
    return this.uren[u] = { lijn, uit, over: Object.values(uit).reduce((a, b) => a + b, 0) };
  }

  /** Een kwartier van de dag, vloeiend tussen de uren. */
  nu(kwart) {
    const [a, b, f] = tussen(kwart), A = this.uur(a), B = this.uur(b), m = (x, y) => x + (y - x) * f;
    return {
      lijn: A.lijn.map((l, t) => l.map((x, s) => m(x, B.lijn[t][s]))), over: m(A.over, B.over), kw: this.samen.netto(this.dag, kwart),
      uit: Object.fromEntries(Object.entries(A.uit).map(([k, x]) => [k, m(x, B.uit[k])])), park: this.parken.map(p => m(p.mw[a], p.mw[b])),
    };
  }

  /**
   * Tekent de weg van buurt en windmolen naar het station, en daarna de hoogspanningslijnen. De lichtjes lopen mee met de stroom;
   * hun kleur zegt waar die vandaan komt.
   * @param {{ hoog:number, stil:boolean, minst:number, molen:(nr:number)=>number[], vrij?:number }} o  hoog: hoogte van de lijnen boven de kaart; vrij: breedte van de tekst links
   */
  teken(c, L, nu, t, { hoog, stil, minst, molen, vrij = 0 }) {
    const { stations, takken } = this.wegen, punt = (x, y) => L.punt(x, y, hoog);
    const licht = (kleur, tussenruimte, breed, begin = 0) => { c.setLineDash([.01, tussenruimte]); c.lineDashOffset = begin; c.strokeStyle = kleur; c.lineWidth = breed; c.stroke(); };
    c.save(); c.lineCap = c.lineJoin = 'round';
    /* van buurt naar station en terug: recht getekend, want de kabels in de grond staan niet op de kaart */
    const draad = (van, naar, mw, kleur, nr) => {
      const w = Math.min(1, Math.sqrt(mw / 30));
      c.beginPath(); c.moveTo(...van); c.lineTo(...naar);
      c.strokeStyle = `rgba(${kleur},${.14 + .4 * w})`; c.lineWidth = .7 + 1.8 * w; c.stroke();
      if (!stil) { licht(`rgba(${kleur},${.5 + .5 * w})`, 26, 1.6 + 1.6 * w, -((t * .03 + nr * 11) % 26.01)); c.setLineDash([]); }
    };
    this.vg.forEach((v, i) => {
      const mw = nu.kw[i], s = stations[v]; if (!s || Math.abs(mw) < minst) return;
      const g = this.samen.plek[i], hier = L.punt(g[0], g[1], L.nu[i * 4 + 3]), daar = punt(s[0], s[1]);
      if (mw < 0) draad(hier, daar, -mw, BRON[0], i); else draad(daar, hier, mw, PAARS, i);
    });
    this.parken.forEach((p, i) => { const s = stations[p.v]; p.nrs.forEach((nr, j) => { if (j % 3 === 0 && nu.park[i] > 1) draad(L.punt(...molen(nr)), punt(s[0], s[1]), nu.park[i] / p.nrs.length * 3, BRON[1], j); }); });
    /* het hoogspanningsnet */
    const paden = takken.map(r => { const p = []; for (let i = 0; i < r.length; i += 2) p.push(punt(r[i], r[i + 1])); return p; });
    const pad = p => { c.beginPath(); p.forEach((q, i) => i ? c.lineTo(...q) : c.moveTo(...q)); };
    c.strokeStyle = 'rgba(236,228,242,.26)'; c.lineWidth = 1; for (const p of paden) { pad(p); c.stroke(); }
    paden.forEach((p, i) => {
      const s = nu.lijn[i], som = s[0] + s[1] + s[2], mw = Math.abs(som); if (mw < MINST) return;
      const deel = s.map(x => Math.max(0, x / som)), w = Math.min(1, Math.sqrt(mw / 220)), kleur = [0, 1, 2].map(k => Math.round(BRON.reduce((x, b, j) => x + b[k] * deel[j], 0) / (deel[0] + deel[1] + deel[2])));
      pad(p);
      c.strokeStyle = `rgba(${kleur},.2)`; c.lineWidth = 4 + 11 * w; c.stroke();
      c.strokeStyle = `rgba(${kleur},${.6 + .35 * w})`; c.lineWidth = 1.3 + 3.6 * w; c.stroke();
      if (stil) return;
      const loop = -Math.sign(som) * (t * .045 % (STIP * REEKS)), tel = [0, 0, 0];
      for (let k = 0; k < REEKS; k++) {         // elk lichtje gaat naar de bron die het meest achterloopt op zijn aandeel
        const b = [0, 1, 2].reduce((x, j) => deel[j] * (k + 1) - tel[j] > deel[x] * (k + 1) - tel[x] ? j : x, 0); tel[b]++;
        licht(`rgb(${BRON[b].map(x => Math.round(x + (255 - x) * .45))})`, STIP * REEKS - .01, 2 + 2.4 * w, loop - k * STIP);
      }
      c.setLineDash([]);
    });
    c.fillStyle = '#fff'; for (const s of new Set(this.vg)) if (stations[s]) { c.beginPath(); c.arc(...punt(...stations[s]), 2.2, 0, 7); c.fill(); }
    if (vrij) {                             // links staat tekst: daar zijn de lijnen vaag, zodat die leesbaar blijft
      const v = c.createLinearGradient(vrij * .72, 0, vrij, 0); v.addColorStop(0, 'rgba(0,0,0,.82)'); v.addColorStop(1, 'rgba(0,0,0,0)');
      c.globalCompositeOperation = 'destination-out'; c.fillStyle = v; c.fillRect(0, 0, vrij, L.h);
    }
    c.restore();
  }
}
