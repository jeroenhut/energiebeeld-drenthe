/** Stroom over en weer: welk deel van wat buurten nodig hebben, kan op hetzelfde uur van een andere buurt komen? Per soort dag. */
import { html, nl, icoon } from '../kern/basis.js';
import { balken } from '../kern/grafiek.js';
import { Samen, DAGEN } from '../kern/samen.js';

const deel = x => x.nodig > 0 ? (x.onderling + x.erin) / x.nodig : 0;
const zeg = v => v < .01 ? 'vrijwel niets' : `${nl(v * 100)}%`;
const mwh = v => nl(v, v < 10 ? 1 : 0) + ' MWh';

/** De vijf dagen voor een gebied, met de cijfers in MWh per dag. */
export async function dagen(m, i) {
  const samen = await Samen.maak(m), leden = new Set(m.gebieden[i].leden);
  return Object.entries(DAGEN).map(([id, d]) => { const s = samen.dagsom(id, leden); return { id, naam: d.naam, lang: d.lang, ...s, deel: deel(s) }; });
}

/**
 * Het blok voor een gebied- of themablad; elke dag is een link die hem op de kaart afspeelt.
 * @param {(dag:string)=>string} link
 */
export async function overenweer(m, i, link) {
  if (m.waarde('af', i) == null) return null;
  const g = m.gebieden[i], een = g.leden.length === 1, r = await dagen(m, i), top = Math.max(...r.map(x => Math.max(x.nodig, x.over)), 1e-6), per = Object.fromEntries(r.map(x => [x.id, x]));
  const balk = (kant, v, delen) => html`<span class="hw-balk ${kant}"><span style="width:${(v / top * 100).toFixed(1)}%">${delen.map(([soort, x]) => x > 0 ? html`<i class="${soort}" style="width:${Math.min(100, x / v * 100).toFixed(1)}%"></i>` : '')}</span></span>`;
  return html`<h2 class="tussenkop">Stroom over en weer</h2>
    <p class="stil">Op een gemiddelde zomerdag kan <b>${zeg(per.zomer.deel)}</b> van de stroom die ${een ? 'deze buurt nodig heeft' : `buurten in ${g.naam} nodig hebben`} op hetzelfde uur van een andere buurt in de omgeving komen. Op een winterdag is dat <b>${zeg(per.winter.deel)}</b>.</p>
    <div class="hw"><p class="hw-kop" aria-hidden="true"><span></span><span></span><span>nodig</span><span>over</span><span>van buren</span></p>
      ${r.map(x => html`<a href="${link(x.id)}" title="${x.naam}: ${mwh(x.nodig)} nodig, ${mwh(x.over)} over" aria-label="Speel af: ${x.lang}. Nodig ${mwh(x.nodig)}, over ${mwh(x.over)}, ${nl(x.deel * 100)}% van buren">${icoon('speel')}<b>${x.naam}</b>${balk('nodig', x.nodig, [['buren', x.onderling + x.erin], ['wind', Math.min(x.wind, x.nodig - x.onderling - x.erin)]])}${balk('over', x.over, [['buren', x.onderling + x.eruit]])}<span class="getal">${nl(x.deel * 100)}%</span></a>`)}</div>
    <ul class="stapelleg"><li><i style="background:linear-gradient(90deg,var(--vraag) 50%,var(--opwek-vlak) 50%)"></i>van of naar een andere buurt</li>${r.some(x => x.wind > .05 * x.nodig) ? html`<li><i style="background:var(--wind)"></i>windstroom</li>` : ''}<li><i style="background:linear-gradient(90deg,color-mix(in srgb,var(--vraag) 30%,var(--op)) 50%,color-mix(in srgb,var(--opwek-vlak) 34%,var(--op)) 50%)"></i>van het net of het net op</li></ul>
    <p class="klein stil grafuitleg">Kies een dag om hem op de kaart af te spelen. Stroom die een buurt over heeft, gaat per uur naar de dichtstbijzijnde buurt in hetzelfde voedingsgebied die stroom nodig heeft. Dat is een rekenwijze, geen meting; of de kabels ertussen ruimte hebben, weten we niet.</p>`;
}

/** Alle gemeenten naast elkaar op een zomerdag, voor de bladen van Drenthe en van een energiecluster. */
export async function gemeentenNaastElkaar(m, i, link) {
  if (!['provincie', 'cluster'].includes(m.gebieden[i].soort)) return '';
  const samen = await Samen.maak(m), l = m.onder(i).map(j => ({ j, v: deel(samen.dagsom('zomer', new Set(m.gebieden[j].leden))) * 100 })).sort((a, b) => b.v - a.v);
  return html`<h3 class="tussen">Per gemeente: deel van de vraag dat op een zomerdag van buren kan komen</h3>${balken(l.map(({ j, v }) => ({ naam: m.gebieden[j].naam, v, link: link(m.gebieden[j].id) })), { eenheid: '%', dec: 0, kleur: 'var(--vraag)' })}`;
}
