/** Bedrijven per soort op de kaart: het aantal per buurt dat we in openbare kaarten vonden, als extra cijfers in het model. */
import { html, nl } from '../kern/basis.js';
import { json } from '../kern/data.js';
import { KORT, GRIJS } from './sectoren.js';

const SOORTEN = ['horeca', 'winkel', 'proces', 'voeding', 'maak', 'bouw', 'auto', 'groothandel', 'logistiek', 'kantoor', 'publiek', 'vrijetijd', 'landbouw', 'nuts'].filter(s => !GRIJS.has(s));
let klaar;
/** Voegt per soort bedrijf een kolom sec-<soort> toe aan het model, opgeteld van buurt tot provincie. */
export const metSoorten = m => klaar ||= json('sectoren/buurten').then(({ b }) => {
  for (const s of SOORTEN) {
    const k = 'sec-' + s, w = Array(m.gebieden.length).fill(0);
    for (const g of m.gebieden) if (g.i >= m.eerste) { const n = b[g.sleutel]?.sectoren[s]?.[0] || 0; for (const j of m.pad(g.i)) w[j] += n; }
    m.kolommen[k] = { naam: `${KORT[s]}: gevonden bedrijven`, eenheid: '', bron: 'eigen-sectoren', ook: 'overture', jaar: 'december 2026' }; m.w[k] = w; m.telMee(k);
  }
  return m;
}).catch(e => { klaar = null; throw e; });

/** Het keuzeveld bij het thema Werken. */
export function soortKeuze(m, nu) {
  const aan = nu.startsWith('sec-');
  return html`<label class="bedrijfsoort"><span>Waar zit welk soort bedrijf?</span><select data-soortbedrijf><option value="">Kies een soort, zoals horeca of chemie</option>${SOORTEN.map(s => html`<option value="sec-${s}" ${nu === 'sec-' + s ? html`selected` : ''}>${KORT[s]}</option>`)}</select></label>
    ${aan ? html`<p class="klein stil">In heel Drenthe vonden we er ${nl(m.waarde(nu, 0))}. We zien ongeveer 60% van alle vestigingen die het CBS telt. Horeca, sport en cultuur zijn waarschijnlijk te vaak geteld, kleine bedrijven zonder pand te weinig.</p>` : ''}`;
}
