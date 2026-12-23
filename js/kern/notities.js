/** Keuzes en notities per gebied. Ze staan alleen in de browser van de gebruiker en gaan nergens heen. */
const SLEUTEL = 'uitwerking:';
const leeg = () => ({ punt: {}, thema: {}, check: {}, vrij: '' });

export class Notities {
  constructor(gebied) {
    this.sleutel = SLEUTEL + gebied; this.kan = true;
    try { this.d = { ...leeg(), ...JSON.parse(localStorage.getItem(this.sleutel) || '{}') }; } catch { this.d = leeg(); this.kan = false; }
  }
  bewaar() { try { localStorage.setItem(this.sleutel, JSON.stringify(this.d)); } catch { this.kan = false; } }
  /** @param {string} id  @param {{keuze?:string|null, tekst?:string}} wat */
  zetPunt(id, wat) { const p = { ...this.d.punt[id], ...wat }; if (p.keuze || p.tekst) this.d.punt[id] = p; else delete this.d.punt[id]; this.bewaar(); }
  zet(deel, id, v) { if (v) this.d[deel][id] = v; else delete this.d[deel][id]; this.bewaar(); }
  zetVrij(v) { this.d.vrij = v; this.bewaar(); }
  tel(keuze) { return Object.values(this.d.punt).filter(p => p.keuze === keuze).length; }
  get isLeeg() { return !this.d.vrij && !['punt', 'thema', 'check'].some(k => Object.keys(this.d[k]).length); }
  wis() { this.d = leeg(); try { localStorage.removeItem(this.sleutel); } catch { /* opslag staat uit */ } }
}
