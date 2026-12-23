/** Leest de cijfers uit het Energietransitiemodel: kerncijfers per jaar, uurcijfers en het saldo per provincie. */
import { json, uitgepakt } from './data.js';

export const JAREN = [2023, 2040, 2050];
const SOORT = { 2023: 'nu', 2040: 'km40', 2050: 'km50' };
export const PJ_TWH = 1 / 3.6;
export const UREN = 8760;

let etm;
export const laadEtm = () => etm || (etm = json('etm/kern').then(d => new Etm(d)).catch(e => { etm = null; throw e; }));

class Etm {
  constructor(d) { Object.assign(this, d); }
  /** Eén cijfer, zoals 'sector.households'. vast: uit de vaste modelversie in plaats van de versie die elke maand verandert. */
  w(sleutel, g, j, vast = false) { return this.q[sleutel]?.w[g]?.[JAREN.indexOf(j) + (vast && j > 2023 ? 2 : 0)] ?? null; }
  som(sleutels, g, j, vast) { return sleutels.reduce((t, s) => t + (this.w(s, g, j, vast) || 0), 0); }
  /** Een indeling uit inhoud/etm.js als waarden: [{k, naam, v}]. */
  delen(indeling, g, j) { return indeling.map(d => ({ k: d.k, naam: d.naam, v: this.som(d.c, g, j) })); }
  naam(g) { return this.gebieden[g].naam; }
  /** Adres van het scenario op de site van het ETM. */
  adres(g, j, vast = false) {
    const id = this.gebieden[g].scenarios[SOORT[j] + (vast ? 'v' : '')];
    return id ? `${this.modellen[vast || g === 'NL' ? 'vast' : 'maandelijks']}/scenarios/${id}` : null;
  }
}

/** Uurcijfers van één gebied en jaar: per groep 8.760 waarden in MW. */
export async function uurcijfers(g, j) {
  const e = await laadEtm(), sleutel = `${g}-${SOORT[j]}`, u = e.uren[sleutel];
  if (!u) return null;
  const a = new Uint16Array(await uitgepakt('etm/uren/' + sleutel)), leeg = new Uint16Array(UREN);
  return { maat: u.m, groep: k => { const i = u.k.indexOf(k); return i < 0 ? leeg : a.subarray(i * UREN, (i + 1) * UREN); } };
}

/** Stroom over (plus) of tekort (min) per uur, voor elke provincie en Nederland: saldo(gebied, jaar) geeft [waarden, maat]. */
export async function saldi() {
  const [e, b] = await Promise.all([laadEtm(), uitgepakt('etm/saldo')]), a = new Int16Array(b), nr = new Map(e.saldo.map(([k], i) => [k, i]));
  return (g, j) => { const i = nr.get(`${g}-${SOORT[j]}`); return i == null ? null : { mw: a.subarray(i * UREN, (i + 1) * UREN), maat: e.saldo[i][1] }; };
}

/** Verschilmakers: de cijfers per knop, en los daarvan het saldo per uur (over(nummer) geeft 8.760 waarden in MW; nummer 0 is het scenario zelf). */
export const knoppen = () => json('etm/knoppen');
export async function knopsaldi() {
  const [k, b] = await Promise.all([knoppen(), uitgepakt('etm/knoppen')]), a = new Int16Array(b);
  return nr => Float32Array.from(a.subarray(nr * UREN, (nr + 1) * UREN), x => x * k.delen[nr][1]);
}

const DAGEN = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31], MAAND = 'januari februari maart april mei juni juli augustus september oktober november december'.split(' ');
export const maandbegin = DAGEN.map((_, i) => DAGEN.slice(0, i).reduce((t, d) => t + d, 0));
/** Dagnummer 0..364 als datum. */
export const dagnaam = d => { let m = 0; while (d >= DAGEN[m]) d -= DAGEN[m++]; return `${d + 1} ${MAAND[m]}`; };
