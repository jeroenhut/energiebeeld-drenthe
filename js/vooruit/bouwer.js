/** Het eigen scenario van de bezoeker: welke keuzes aan staan, wat die samen ongeveer doen, en de precieze berekening in het ETM. */
import { json } from '../kern/data.js';
import { laadEtm, knoppen, PJ_TWH } from '../kern/etm.js';
import { NETTEN } from '../inhoud/etm.js';
import { vulAan, schaalWarmte } from './aannames.js';
import { reken, cijferUit, RekenFout } from './rekenaar.js';

/** De zes kolommen van de tabel. Per kolom een of twee metingen: [soort balk, cijfer, factor, eenheid, decimalen]. */
export const KOLOM = [
  { id: 'invoer', naam: 'Stroom van buiten', kort: 'Van buiten', w: [['', 'stroomaanbod.import', PJ_TWH, 'TWh', 1]] },
  { id: 'rest', naam: 'Stroom die blijft liggen', kort: 'Blijft liggen', w: [['', 'stroomvraag.curtailment', PJ_TWH, 'TWh', 2]] },
  { id: 'gas', naam: 'Gas uit het net', kort: 'Gas', w: [['', 'drager.natural_gas_and_derivatives', 1, 'PJ', 1]] },
  ...NETTEN.map(([id, naam]) => ({ id, naam, kort: naam, net: true, w: [['af', `net.${id}_afname`, 1, 'MW', 0], ['te', `net.${id}_terug`, 1, 'MW', 0]] })),
];
export const RICHTING = { '': '', af: 'hoogste afname', te: 'hoogste teruglevering' };
const CIJFERS = KOLOM.flatMap(k => k.w.map(m => m[1]));

/** Een schuifje van een keuze dat de lezer zelf mag invullen: [schuifje, waarde]. */
const waarden = knop => knop.schuif.map(([schuifje, , , wordt]) => [schuifje, wordt]);

/** De schuifjes die samen bepalen hoeveel er wordt opgewekt; een deel van de parken staat in het ETM achter een batterij. */
const OPWEK = {
  wind: ['capacity_of_energy_power_wind_turbine_inland', 'capacity_of_energy_battery_wind_turbine_inland'],
  land: ['capacity_of_energy_power_solar_pv_solar_radiation', 'capacity_of_energy_battery_solar_pv_solar_radiation'],
  dak: ['capacity_of_households_solar_pv_solar_radiation', 'capacity_of_buildings_solar_pv_solar_radiation'],
  smr: ['capacity_of_energy_power_nuclear_small_modular_reactor_uranium_oxide'],
};
const PLEKKEN = ['dicht', 'ver', 'visies'];

const SLEUTEL = 'bouwer:berekend';
/** Het ETM ruimt een kopie na ongeveer twee weken op. */
const HOUDBAAR = 13 * 864e5;

class Bouwer {
  constructor(d, etm) {
    Object.assign(this, { d, etm, aan: [], plek: 'dicht', bezig: false, melding: '', hoort: new Set(), berekend: {} });
    try { this.berekend = Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem(SLEUTEL)) || {}).filter(([, u]) => Date.now() - u.op < HOUDBAAR)); } catch { /* niets bewaard */ }
  }
  /** De combinatie van keuzes als tekst; de datum hoort erbij, want na een nieuwe versie van het model klopt een oude uitkomst niet meer. */
  get merk() { return [this.d.opgehaald, ...[...this.aan].sort()].join(); }
  /** Wat het ETM zelf voor precies deze keuzes uitrekende, als dat al is gebeurd. */
  get precies() { return this.berekend[this.merk]; }
  get adres() { const q = [this.aan.length && 'k=' + this.aan.join(','), this.plek !== 'dicht' && 'plek=' + this.plek].filter(Boolean); return '#vooruit/verschil' + (q.length ? '?' + q.join('&') : ''); }
  /** Vermogen in MW van wind, zonneparken, daken en een SMR bij deze keuzes. */
  opwekVan(ids) {
    const was = {}, nu = {}; for (const k of this.d.knoppen) for (const [s, , v] of k.schuif) was[s] ??= v;
    for (const id of ids) for (const [s, , , w] of this.d.knop(id).schuif) nu[s] = w;
    return Object.fromEntries(Object.entries(OPWEK).map(([k, l]) => [k, l.reduce((t, s) => t + (nu[s] ?? was[s] ?? 0), 0)]));
  }
  get opwek() { return this.opwekVan(this.aan); }
  /** Waar extra opwek komt. Dat verandert de kaart, niet de cijfers van het ETM: dat rekent met één net voor heel Drenthe. */
  zetPlek(p) { if (PLEKKEN.includes(p) && p !== this.plek) { this.plek = p; this.meld(); } }
  /** Openbaar adres van het scenario in het ETM: de eigen kopie, of zonder keuzes het landelijke scenario. */
  get etmAdres() { return this.precies ? `${this.etm.modellen.maandelijks}/scenarios/${this.precies.id}` : this.aan.length ? null : this.etm.adres('PV22', 2050); }

  /** Een en twee keuzes zijn al doorgerekend. Vanaf drie telt de site op, tot het ETM het zelf heeft gedaan. */
  get schatting() { return this.aan.length > 2 && !this.precies; }
  w(cijfer) { return this.precies?.q[cijfer] ?? this.d.samen(cijfer, this.aan); }
  /** Het verschil met het landelijke scenario in procenten. */
  pct(cijfer) { return (this.w(cijfer) / this.d.w(cijfer) - 1) * 100; }
  /** Zo klein dat het niets zegt: binnen de ruis van het model, of binnen wat de schatting er gemiddeld naast zit. */
  klein(cijfer) { return Math.abs(this.pct(cijfer)) < Math.max(1, this.d.ruis[cijfer] || 0, this.schatting ? this.d.paar.mis[cijfer][0] : 0); }

  /** Volgt elke verandering; geeft een functie terug om te stoppen. */
  volg(f) { this.hoort.add(f); return () => this.hoort.delete(f); }
  meld(melding = '') { this.melding = melding; for (const f of [...this.hoort]) f(this); }
  heeft(id) { return this.aan.includes(id); }
  /** Zet een keuze aan of uit. Keuzes die aan hetzelfde schuifje zitten gaan niet samen: dan gaat de vorige uit. */
  wissel(id) {
    if (this.heeft(id)) { this.aan = this.aan.filter(x => x !== id); this.meld(); return; }
    const weg = this.aan.filter(x => this.d.paarnr(x, id) < 0);
    this.aan = [...this.aan.filter(x => !weg.includes(x)), id];
    this.meld(weg.length ? `${weg.map(x => `‘${this.d.knop(x).naam}’`).join(' en ')} ${weg.length > 1 ? 'staan' : 'staat'} nu uit. Dat gaat niet samen met ‘${this.d.knop(id).naam}’, omdat het over dezelfde schuifjes gaat.` : '');
  }
  /** Zet precies deze keuzes aan, bijvoorbeeld uit een gedeelde link. */
  kies(ids) {
    this.aan = ids.filter((id, i) => this.d.nr[id] && ids.indexOf(id) === i).reduce((l, id) => l.every(x => this.d.paarnr(x, id) >= 0) ? [...l, id] : l, []);
    this.meld();
  }

  /** Laat het ETM deze combinatie zelf doorrekenen. Daarvoor komt er bij Quintel een openbare kopie van het scenario bij. */
  async reken() {
    const { merk, etm, d } = this, vraag = Object.fromEntries(CIJFERS.map(c => [c, etm.q[c].q]));
    this.bezig = true; this.meld();
    try {
      const [groepen, netten] = await Promise.all([json('etm/groepen'), json('etm/warmtenetten')]), eigen = Object.fromEntries(this.aan.flatMap(id => waarden(d.knop(id))));
      const { id, q } = await reken({ motor: etm.motor, bron: etm.gebieden.PV22.scenarios.km50, waarden: schaalWarmte(vulAan(eigen, groepen, 1), netten, 1), vragen: [...new Set(Object.values(vraag))] });
      const uit = Object.fromEntries(CIJFERS.map(c => [c, cijferUit(c, q[vraag[c]])]).filter(([, w]) => Number.isFinite(w)));
      if (Object.keys(uit).length < CIJFERS.length) throw new RekenFout('anders', { uitleg: 'niet elke vraag kreeg een antwoord' });
      this.berekend[merk] = { id, op: Date.now(), q: uit };
      try { localStorage.setItem(SLEUTEL, JSON.stringify(this.berekend)); } catch { /* dan alleen tijdens dit bezoek */ }
      this.bezig = false; this.meld();
    } catch (e) {
      this.bezig = false; if (!(e instanceof RekenFout)) console.warn(e);
      this.meld(e.soort === 'bereik' ? 'Het ETM geeft geen antwoord. Je keuzes staan er nog; probeer het straks nog een keer.' : 'Het ETM kon deze combinatie niet doorrekenen. Zet een keuze uit en probeer het opnieuw.');
    }
  }
}

let een;
/** Eén scenario voor het hele bezoek: wat je op de hoofdpagina kiest, staat ook bij Vooruitkijken aan. */
export const bouwer = () => een || (een = Promise.all([knoppen(), laadEtm()]).then(([d, etm]) => new Bouwer(d, etm)).catch(e => { een = null; throw e; }));
