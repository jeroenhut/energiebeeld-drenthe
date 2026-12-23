/** Eigen uitgangspunten: per schuifje houden of aanpassen, voor twee scenario's. Alles staat alleen in de browser van de gebruiker. */
const SLEUTEL = 'uitgangspunten:drenthe';
/** De handreiking vraagt om twee scenario's naast het landelijke. */
export const SCENARIO = {
  lokaal: ['Lokaal verrijkt', 'Past bij beleid en plannen die er al zijn.'],
  visie: ['Visie', 'Mag verder gaan dan het beleid van nu, om een andere mix te laten zien.'],
};
export const BASIS = { beleid: 'Staand beleid', techniek: 'Technisch haalbaar', prognose: 'Zachte prognose' };
export const VERDER = [2040, 2050];
const leeg = () => ({ actief: 'lokaal', lokaal: {}, visie: {}, uit: { lokaal: {}, visie: {} } });

export class Aannames {
  constructor() {
    this.kan = true;
    try { this.d = { ...leeg(), ...JSON.parse(localStorage.getItem(SLEUTEL) || '{}') }; } catch { this.d = leeg(); this.kan = false; }
  }
  bewaar() { try { localStorage.setItem(SLEUTEL, JSON.stringify(this.d)); } catch { this.kan = false; } }
  get actief() { return this.d.actief; }
  kies(scen) { this.d.actief = scen; this.bewaar(); }
  van(id, scen = this.actief) { return this.d[scen][id]; }
  /** @param {string} id  @param {{keuze?:'houden'|'eigen'|null, w2040?:number|null, w2050?:number|null, basis?:string, tekst?:string}} wat */
  zet(id, wat, scen = this.actief) {
    const p = { ...this.d[scen][id], ...wat };
    if (p.keuze) this.d[scen][id] = p; else delete this.d[scen][id];
    this.bewaar();
  }
  /** De eigen waarden voor een jaar: {schuifje: waarde}. */
  waarden(j, scen = this.actief) { return Object.fromEntries(Object.entries(this.d[scen]).filter(([, p]) => p.keuze === 'eigen' && p['w' + j] != null).map(([id, p]) => [id, p['w' + j]])); }
  aantal(keuze, scen = this.actief) { return Object.values(this.d[scen]).filter(p => !keuze || p.keuze === keuze).length; }
  /** Bewaart wat het ETM uitrekende, samen met de waarden waar dat bij hoort. */
  zetUit(j, uitkomst, scen = this.actief) { if (uitkomst) this.d.uit[scen][j] = { ...uitkomst, bij: this.merk(j, scen) }; else delete this.d.uit[scen][j]; this.bewaar(); }
  uit(j, scen = this.actief) { return this.d.uit[scen][j]; }
  merk(j, scen = this.actief) { return JSON.stringify(this.waarden(j, scen)); }
  /** Zijn de waarden veranderd sinds de laatste berekening? */
  verouderd(j, scen = this.actief) { return (this.uit(j, scen)?.bij ?? '{}') !== this.merk(j, scen); }
  get isLeeg() { return !this.aantal(null, 'lokaal') && !this.aantal(null, 'visie'); }
  wis(scen = this.actief) { this.d[scen] = {}; this.d.uit[scen] = {}; this.bewaar(); }
}

export class GroepFout extends Error { constructor(groep, som) { super('groep'); this.groep = groep; this.som = som; } }
/**
 * Vult groepen aan die samen 100% zijn. Wat er naast de eigen waarden overblijft, wordt verdeeld zoals in het landelijke scenario.
 * @param {Record<string, number>} waarden  @param {Record<string, Record<string, number[]>>} groepen uit data/etm/groepen.json  @param {number} i 0 = 2040, 1 = 2050
 */
export function vulAan(waarden, groepen, i) {
  const uit = { ...waarden };
  for (const [groep, leden] of Object.entries(groepen)) {
    const ids = Object.keys(leden), eigen = ids.filter(id => id in waarden), rest = ids.filter(id => !(id in waarden));
    if (!eigen.length) continue;
    const som = eigen.reduce((t, id) => t + waarden[id], 0), basis = rest.reduce((t, id) => t + leden[id][i], 0), over = 100 - som;
    if (over < -1e-6 || (over > 1e-6 && !basis)) throw new GroepFout(groep, som);
    for (const id of rest) uit[id] = basis ? leden[id][i] / basis * Math.max(0, over) : 0;
    const grootste = ids.reduce((a, b) => uit[b] > uit[a] ? b : a);          // het ETM wil precies 100, ook na afronden
    for (let n = 0; n < 3; n++) uit[grootste] += 100 - ids.reduce((t, id) => t + uit[id], 0);
  }
  return uit;
}

/**
 * Laat de warmtebronnen meegroeien of krimpen met de warmtenetten. Doe je dat niet, dan vult het ETM het tekort aan met gasketels.
 * Vult iemand zelf een bron van een warmtenet in, dan blijven alle bronnen van dat net zoals ze zijn.
 * @param {Record<string, number>} waarden na vulAan()  @param {object} netten uit data/etm/warmtenetten.json  @param {number} i 0 = 2040, 1 = 2050
 */
export function schaalWarmte(waarden, netten, i) {
  const uit = { ...waarden };
  for (const { aandeel, vast, bronnen } of Object.values(netten)) {
    const delen = Object.entries(aandeel), ids = Object.keys(bronnen);
    if (!delen.some(([id]) => id in waarden) || ids.some(id => id in waarden)) continue;
    const oud = delen.reduce((t, [, d]) => t + d.pj[i], vast[i]), nieuw = delen.reduce((t, [id, d]) => t + (d.deel[i] ? d.pj[i] * (waarden[id] ?? d.deel[i]) / d.deel[i] : 0), vast[i]);
    if (oud > 0) for (const id of ids) uit[id] = bronnen[id][i] * nieuw / oud;
  }
  return uit;
}
