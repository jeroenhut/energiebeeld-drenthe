/** Startcijfers van het ETM naast wat er is gemeten: voor 'Klopt de basis?' bij de uitgangspunten, en in het dossier van een gemeente of cluster. */
import { html, nl, opsom } from '../kern/basis.js';
import { json } from '../kern/data.js';
import { bronregel } from '../paginas/bronnen.js';

const GRENS = .1;                                          // tot 10% verschil noemen we het gelijk
/** Verschil tussen [ETM, meting]. Eén eenheid is afronding. */
const delta = ([etm, meting]) => Math.abs(etm - meting) <= 1 ? 0 : meting ? etm / meting - 1 : 1;
const wijktAf = w => Math.abs(delta(w)) >= GRENS;
export const oordeel = w => wijktAf(w) ? `${nl(Math.abs(delta(w)) * 100)}% ${delta(w) > 0 ? 'te hoog' : 'te laag'}` : 'klopt ongeveer';
/** Waardoor een startcijfer kan afwijken van de meting. */
export const WAARDOOR = {
  zon: 'Zonneparken staan twee keer in de startwaarde: bij zon op land en nog een keer bij de daken van gebouwen.',
  wind: 'Het verschil bij wind komt vooral door het jaar: na 2023 zijn er molens bijgekomen en vervangen.',
  bedrijf: 'Bij stroom van bedrijven telt het ETM gebouwen, industrie en landbouw op. Het CBS telt wat er aan bedrijven is geleverd.',
  woningen: 'De aantallen woningen lopen een paar jaar uit elkaar.',
};
/** De plek waar Quintel de startcijfers van een gebied openbaar bijhoudt. */
export const startAdres = code => `https://data.energytransitionmodel.com/datasets/${code}`;

/** De startcijfers van een gemeente, of van alle gemeenten in een cluster samen. Null als het ETM het gebied niet kent. */
export async function startcijfers(m, i) {
  const g = m.gebieden[i], leden = g.soort === 'gemeente' ? [i] : g.soort === 'cluster' ? g.kinderen : [];
  if (!leden.length) return null;
  const { jaar, namen, w } = await json('etm/start'), delen = leden.map(k => ({ naam: m.gebieden[k].naam, ...w[m.gebieden[k].id] }));
  const rijen = Object.entries(namen).map(([k, [naam, eenheid, bron, peil]]) => ({ k, naam, eenheid, bron, peil, w: [0, 1].map(q => delen.reduce((t, x) => t + x[k][q], 0)) })).filter(r => r.w.some(Boolean));
  const industrie = delen.reduce((t, x) => t + x.industrie, 0);
  const uitleg = rijen.filter(r => wijktAf(r.w)).map(r => WAARDOOR[r.k] + (r.k === 'bedrijf' ? ` Van de ${nl(r.w[0])} GWh in het ETM is ${nl(industrie)} GWh industrie.` : ''));
  return { jaar, rijen, uitleg, delen };
}

/** Het blok in het dossier. */
export function startblok({ jaar, rijen, uitleg, delen }) {
  return html`<div class="schuif"><table><thead><tr><th scope="col">Cijfer</th><th scope="col" class="r">In het ETM, ${jaar}</th><th scope="col" class="r">Gemeten</th><th scope="col">Verschil</th></tr></thead><tbody>
      ${rijen.map(r => html`<tr><th scope="row">${r.naam}${r.eenheid ? html` <span class="stil">${r.eenheid}</span>` : ''}</th><td class="r">${nl(r.w[0])}</td><td class="r">${nl(r.w[1])} <span class="stiller klein">${r.peil}</span></td><td>${wijktAf(r.w) ? html`<b>${oordeel(r.w)}</b>` : oordeel(r.w)}</td></tr>`)}</tbody></table></div>
    ${uitleg.length ? html`<ul class="lijst">${uitleg.map(t => html`<li>${t}</li>`)}</ul>` : ''}
    <p class="middel">Alle startcijfers staan open bij Quintel: ${opsomLinks(delen)}. Klopt er een niet, geef dat dan door; het model wordt elke maand bijgewerkt. <a href="#vooruit/uitgangspunten?naar=basis">Vergelijk met andere gemeenten</a>.</p>${bronregel('etm')}`;
}
const opsomLinks = delen => delen.map((d, i) => html`${i ? i === delen.length - 1 ? ' en ' : ', ' : ''}<a href="${startAdres(d.code)}" rel="noopener">${d.naam}</a>`);

/** Hetzelfde blok voor het Word-bestand. */
export function startWord(w, { jaar, rijen, uitleg, delen }, naam) {
  w.alinea(`Het Energietransitiemodel (ETM) begint voor ${naam} met deze cijfers over ${jaar}. Een deel is geschat. Loop ze na voordat het gebied wordt doorgerekend.`);
  w.tabel(['Cijfer', `In het ETM, ${jaar}`, 'Gemeten', 'Verschil'], rijen.map(r => [r.naam + (r.eenheid ? `, ${r.eenheid}` : ''), nl(r.w[0]), `${nl(r.w[1])} (${r.peil})`, oordeel(r.w)]), [4, 2, 2, 2]);
  for (const t of uitleg) w.punt(t);
  w.alinea([{ t: `Alle startcijfers staan open bij Quintel: ${opsom(delen.map(d => `${d.naam} (${startAdres(d.code)})`))}.`, klein: true, grijs: true }]);
}
