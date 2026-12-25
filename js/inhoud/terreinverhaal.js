/**
 * Een bedrijventerrein in woorden en naast de andere terreinen: wat voor terrein het is, welk soort bedrijven er zit, en of de stroomvraag
 * hoog of laag is voor Drenthe. Alles wordt uit de cijfers gemaakt, dus er staat geen losse tekst per terrein in de site.
 */
import { html, nl, nlv, opsom } from '../kern/basis.js';
import { GRIJS, kop, reken, vermogen, zwak } from './sectoren.js';

const midden = l => { const s = [...l].sort((a, b) => a - b), k = s.length >> 1; return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2; }, ha = v => `${nl(v, v < 10 ? 1 : 0)} hectare`;
const bekend = t => Object.entries(t.sectoren).filter(([s]) => !GRIJS.has(s));

/** Twee of drie zinnen over het terrein zelf en over de bedrijven die er zitten. */
export function beschrijving(x, t, ibis, sectoren) {
  const groter = ibis.t.filter(q => q.netto > x.netto).length, plek = x.kern && x.kern.toLowerCase() !== x.gem.toLowerCase() ? `${x.kern}, gemeente ${x.gem}` : x.gem;
  const maat = groter < 1 ? 'het grootste bedrijventerrein van Drenthe' : groter < 10 ? `een van de tien grootste bedrijventerreinen van Drenthe` : groter < ibis.t.length / 3 ? 'een groot bedrijventerrein' : groter < ibis.t.length * 2 / 3 ? 'een middelgroot bedrijventerrein' : 'een klein bedrijventerrein';
  const zinnen = [`${x.n} is ${maat}${maat.includes('Drenthe') ? `, in ${plek}` : ` in ${plek}`}${/^(19|20)\d\d$/.test(x.start || '') ? `, uitgegeven vanaf ${x.start}` : ''}.`];
  const l = bekend(t).filter(([, v]) => v[0]).sort((a, b) => b[1][0] - a[1][0]), n = l.reduce((s, [, v]) => s + v[0], 0);
  if (n >= 5) {
    const meest = l.slice(0, 3).filter(([, v]) => v[0] > 1);
    zinnen.push(meest.length ? `Er zitten vooral ${opsom(meest.map(([s, v]) => `${MEERVOUD[s]} (${nl(v[0])})`))}.` : `We vonden er ${nl(n)} bedrijven, elk in een andere sector.`);
    // wat hier vaker voorkomt dan op de Drentse terreinen samen
    const alle = {}; let som = 0; for (const q of Object.values(sectoren)) for (const [s, v] of bekend(q)) { alle[s] = (alle[s] || 0) + (v[0] || 0); som += v[0] || 0; }
    const op = l.filter(([, v]) => v[0] >= 5).map(([s, v]) => [s, v[0] / n / (alle[s] / som)]).sort((a, b) => b[1] - a[1])[0];
    if (op && op[1] >= 1.5) zinnen.push(`Opvallend: ${MEERVOUD[op[0]]} komen hier ${nl(op[1], 1)} keer zo vaak voor als gemiddeld op Drentse terreinen.`);
  } else if (n) zinnen.push(n === 1 ? `We vonden er één bedrijf (${kop(l[0][0])}).` : `We vonden er maar ${nl(n)} bedrijven: ${opsom(l.map(([s, v]) => `${kop(s)} (${nl(v[0])})`))}.`);
  else zinnen.push('We vonden er geen bedrijven in de openbare lijsten.');
  if (t.piek && !zwak(t)) {
    const e = bekend(t).filter(([, v]) => v[1]).sort((a, b) => b[1][1] - a[1][1]), [s, v] = e[0];
    zinnen.push(v[1] >= 40 ? `Voor de stroom telt vooral één sector: ${kop(s)}, met ${nl(v[1])}% van het gebruik.` : v[1] < 25 ? `Het is een gemengd terrein: de meeste stroom gaat naar ${kop(s)}, maar dat is maar ${nl(v[1])}%.` : `De meeste stroom gaat naar ${kop(s)} (${nl(v[1])}%).`);
  }
  return zinnen.join(' ');
}
const MEERVOUD = { landbouw: 'landbouwbedrijven', voeding: 'voedingsbedrijven', proces: 'bedrijven in chemie en materialen', maak: 'maakbedrijven', nuts: 'bedrijven in energie, water en afval', bouw: 'bouwbedrijven', auto: 'autobedrijven', groothandel: 'groothandels', winkel: 'winkels', logistiek: 'vervoersbedrijven',
  horeca: 'horecabedrijven', kantoor: 'kantoren en dienstverleners', publiek: 'instellingen voor overheid, onderwijs en zorg', vrijetijd: 'bedrijven in sport, cultuur en verzorging' };

/** Per terrein de maten om te vergelijken. Stroom en vermogen alleen waar dat getoond mag worden. */
let bewaard = null;
function maten(ibis, sectoren, p) {
  return bewaard ||= ibis.t.filter(x => sectoren[x.id]?.piek && !zwak(sectoren[x.id])).map(x => {
    const t = sectoren[x.id], r = reken(t, p), vol = x.netto - x.uit, dag = r.samen.slice(0, 24), week = d => r.samen.slice(d * 24, d * 24 + 24).reduce((a, b) => a + b, 0);
    return { x, gwh: r.kw ? t.gwh : null, piek: r.kw ? r.piek : null, dicht: r.kw && vol >= 1 ? r.piek / vol : null, nacht: (dag[2] + dag[3] + dag[4]) / 3 / Math.max(...dag) * 100, weekend: (week(1) + week(2)) / 2 / week(0) * 100 };
  });
}
const RIJEN = [
  ['gwh', 'Stroom per jaar', v => `${nlv(v)} GWh`, 'Hoeveel de bedrijven samen van het net halen.', true],
  ['piek', 'Drukste uur', vermogen, 'Hoeveel vermogen er op het drukste uur van een gewone dag nodig is.', true],
  ['dicht', 'Drukste uur per hectare', v => `${nl(v)} kilowatt`, 'Per hectare die in gebruik is. Hoog betekent bedrijven die veel stroom vragen op weinig grond.', true],
  ['nacht', '’s Nachts nog nodig', v => `${nl(v)}%`, 'Deel van de dagpiek op een winterse werkdag. Hoog betekent dat er dag en nacht iets draait.', false],
  ['weekend', 'In het weekend', v => `${nl(v)}%`, 'Vergeleken met een werkdag in de winter.', false],
];
const keer = (v, m, wat) => { const f = v / m; return f >= 1.5 ? `${nl(f, f < 10 ? 1 : 0)} keer zoveel ${wat} als` : f > 1.1 ? `${nl((f - 1) * 100)}% meer ${wat} dan` : f >= .9 ? `ongeveer evenveel ${wat} als` : `${nl((1 - f) * 100)}% minder ${wat} dan`; };

/** Dit terrein tussen alle Drentse terreinen met genoeg gegevens: elke stip is een terrein, de streep is het middelste. */
export function vergelijking({ x, t, ibis, sectoren, p }) {
  const alle = maten(ibis, sectoren, p), zelf = alle.find(q => q.x === x); if (!zelf) return '';
  const rij = RIJEN.filter(([k]) => zelf[k] != null).map(([k, naam, f, uitleg, log]) => {
    const l = alle.filter(q => q[k] != null), w = l.map(q => q[k]), S = log ? Math.log : v => v, a = S(Math.min(...w)), b = S(Math.max(...w)), plek = v => ((S(v) - a) / (b - a) * 100).toFixed(1), m = midden(w), v = zelf[k], lager = w.filter(q => q < v).length;
    return { k, naam, f, uitleg, l, plek, m, v, lager, n: l.length - 1 };
  });
  const g = Object.fromEntries(rij.map(q => [q.k, q])), hoog = q => q.v / q.m > 1.1 ? 1 : q.v / q.m < .9 ? -1 : 0, gem = g.gwh && g.gwh.l.reduce((s, q) => s + q.gwh, 0) / g.gwh.l.length;
  const zin = g.gwh ? `${x.n} gebruikt naar schatting ${keer(g.gwh.v, g.gwh.m, 'stroom')} een doorsnee Drents bedrijventerrein.${g.dicht ? ` Per hectare is er op het drukste uur ${hoog(g.dicht) ? hoog(g.dicht) === hoog(g.gwh) ? 'ook ' : 'juist ' : ''}${keer(g.dicht.v, g.dicht.m, 'nodig').replace(/ (als|dan)$/, '')}${hoog(g.dicht) ? '' : ' als gemiddeld'}.` : ''}` : `Eén bedrijf gebruikt hier meer dan de helft van de stroom. Daarom vergelijken we alleen het verloop: ’s nachts is er ${keer(g.nacht.v, g.nacht.m, 'nodig')} op een doorsnee Drents bedrijventerrein.`;
  return html`<section class="naast"><h2>Is dat veel voor Drenthe?</h2><p>${zin}</p>
    <ul class="zwermen">${rij.map(q => html`<li><div><b>${q.naam}</b><span class="klein stil">${q.uitleg}</span></div><p class="getal">${q.f(q.v)}</p>
      <div class="zwerm" role="img" aria-label="${q.naam}: ${q.f(q.v)}. Meer dan ${q.lager} van de ${q.n} andere terreinen. Doorsnee: ${q.f(q.m)}."><span class="as">${q.l.filter(o => o !== zelf).map((o, i) => html`<a href="#terrein/${o.x.id}" tabindex="-1" title="${o.x.n}, ${q.f(o[q.k])}" style="left:${q.plek(o[q.k])}%;top:${[50, 28, 72, 39, 61][i % 5]}%"></a>`)}<em style="left:${q.plek(q.m)}%"></em><strong style="left:${q.plek(q.v)}%"></strong></span><span class="bij klein"><span style="left:${q.plek(q.m)}%">doorsnee ${q.f(q.m)}</span></span></div>
      <span class="klein plaats">${q.lager === q.n ? `het meeste van alle ${q.n + 1}` : q.lager ? `meer dan ${q.lager} van de ${q.n} andere` : `het minste van alle ${q.n + 1}`}</span></li>`)}</ul>
    <p class="klein stiller">Elke stip is een bedrijventerrein met genoeg gegevens; klik erop om ernaartoe te gaan. De streep is het middelste terrein: de helft zit erboven, de helft eronder.${gem ? ` Het gemiddelde is hoger (${nlv(gem)} GWh per jaar), omdat een paar terreinen heel veel gebruiken.` : ''} Terreinen waar één bedrijf het meeste gebruikt, staan niet bij de hoeveelheden.</p></section>`;
}
