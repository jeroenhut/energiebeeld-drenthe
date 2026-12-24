/** Uitleg bij een ruimteclaim die iemand op de kaart kiest: wat het is, wat het voor energie betekent, wat kan botsen en wat kan helpen. */
import { html, nl, opsom, icoon, energie } from '../kern/basis.js';
import { teken, SOORTEN, ERF } from '../kaart/ruimteclaims.js';
import { STATUS_KORT } from './themas.js';
import { STAND } from './opgaven.js';
import { EFFECT, WARMTE, kort, planning, laadEffecten, mw, paar, vroeg, werkMw, woonMw } from './effecten.js';
import { oordeelzin, topsectoren } from './sectoren.js';

const NAAM = Object.fromEntries(SOORTEN.map(s => [s.id, s.naam.toLowerCase()])), ha = v => `${nl(v, v < 10 ? 1 : 0)} hectare`;
const punt = (soort, naam, tekst) => html`<p class="${soort}">${icoon(soort === 'botst' ? 'botst' : 'koppel')}<span>${naam ? html`<b>${naam}.</b> ` : ''}${tekst}</span></p>`;

/** Hoe het net er bij buurt b voor staat, als zin. */
export function netzin(e, m, b, opwek = false) {
  const j = m.eerste + b, s = m.waarde(opwek ? 'nop' : 'naf', j), v = e.vg[m.waarde('vg', j)];
  if (s == null || !v) return '';
  const jaar = opwek ? v.oin : v.oaf;
  return `De stroom komt hier via ${v.naam}. Voor extra ${opwek ? 'opwek' : 'afname'} geldt daar: ${STATUS_KORT[s]}. ${s > 1 && jaar ? `Volgens de capaciteitskaart is dat in ${jaar} opgelost.` : s === 3 ? 'Wanneer dat is opgelost, is nog niet bekend.' : ''}`.trim();
}

function wonen(e, m, { plannen, n, hard }, b) {
  const x = plannen.map(w => e.wonen[w[7]]), som = f => x.reduce((s, p) => s + (f(p) ? p.a : 0), 0), een = x.length === 1, straks = x.reduce((s, p) => s + p.a * vroeg(p), 0), gwb = som(p => p.gwb), zone = som(p => p.zone);
  const warm = [...new Set(x.filter(p => p.warmte).map(p => WARMTE[p.warmte[0]](p.warmte[1])))], ter = [...new Set(x.filter(p => p.ter).map(p => p.ter[0]))], deze = een ? 'Het plan' : 'Plannen';
  return {
    titel: een ? x[0].n : `${nl(n)} woningen in ${x.length} plannen`, onder: een ? `${nl(n)} ${n === 1 ? 'woning' : 'woningen'} extra, ${hard ? 'hard plan' : 'zacht plan'}` : `${nl(hard)} in harde plannen`,
    feiten: een ? '' : html`<ul class="planlijst">${x.slice().sort((a, c) => c.a - a.a).slice(0, 5).map(p => html`<li><span>${p.n}</span><b>${nl(p.a)}</b></li>`)}</ul>${x.length > 5 ? html`<p class="klein stiller">En nog ${x.length - 5}. Zoom in om ze los te zien.</p>` : ''}`,
    energie: [`Met warmtepompen ${n === 1 ? 'vraagt deze woning' : `vragen deze ${nl(n)} woningen`} op een koude avond ongeveer ${mw(woonMw(e, n))} van het net. ${netzin(e, m, b)}${straks >= 1 ? ` ${straks > n * .95 ? (n === 1 ? 'De woning staat' : 'Ze staan') : `${nl(straks)} woningen staan`} al voor 2031 op de planning.` : ''}`],
    botst: [gwb ? ['Bodem', `${een ? 'Het plan ligt' : `${nl(gwb)} woningen liggen`} in een grondwaterbeschermingsgebied. Een bodemenergiesysteem dieper dan 3 meter mag daar niet. Een luchtwarmtepomp vraagt op koude dagen meer stroom.`] : null, zone ? ['Natuur', `${een ? 'Het plan ligt' : `${nl(zone)} woningen liggen`} binnen 500 meter van natuur die gevoelig is voor stikstof. Dat kan de bouw vertragen.`] : null],
    helpt: [warm.length ? ['Warmtebron', `Dichtbij: ${opsom(warm)}. Met een warmtenet vraagt een woning op koude dagen veel minder stroom.`] : null, ter.length ? ['Bedrijven dichtbij', `${deze} binnen 500 meter van ${opsom(ter.slice(0, 3))}. Bedrijven pieken overdag en woningen in de avond. Vraag ook of er warmte over is.`] : null],
  };
}

function werken(e, m, [naam, , hect, uit, , , , , id], b) {
  const w = e.werken.find(x => x.id === id), t = e.sectoren[id];
  return {
    titel: naam, onder: `Bedrijventerrein, ${ha(hect)}, ${uit ? `waarvan ${ha(uit)} nog uitgeefbaar` : 'niets meer uitgeefbaar'}`,
    energie: [uit ? `Op ${ha(uit)} komt naar schatting ${mw(werkMw(e, uit))} vraag bij op het drukste uur (20 tot 45 kilowatt per hectare). ${netzin(e, m, b)}` : netzin(e, m, b), t && Object.keys(t.sectoren).length ? `${topsectoren(t)} ${oordeelzin(t)}` : 'Welke bedrijven hier zitten, is niet genoeg bekend.'],
    botst: [w?.gwb ? ['Bodem', 'Het terrein ligt in een grondwaterbeschermingsgebied. Bodemenergie dieper dan 3 meter mag daar niet.'] : null, w?.zone ? ['Natuur', 'Het terrein ligt binnen 500 meter van natuur die gevoelig is voor stikstof. Uitstoot maakt een vergunning daar lastig.'] : null],
    helpt: [w?.over >= 500 ? ['Zon', `Binnen 3 kilometer blijft per jaar ${energie(w.over)} zonnestroom over. Dat helpt vooral bedrijven die in de zomer overdag veel gebruiken.`] : null, w?.h2 != null ? ['Waterstof', `De waterstofroute ligt op ${w.h2 ? nl(w.h2, 1) + ' kilometer' : 'minder dan 100 meter'}.`] : null, w?.a37 != null ? ['A37', 'Zonnepanelen langs de weg en een laadplein voor vrachtwagens kunnen hier in één plan met het terrein.'] : null, w?.won ? ['Woningen dichtbij', `Binnen een kilometer staan ${nl(w.won)} woningen gepland. Die pieken in de avond, bedrijven overdag.`] : null],
    links: [[`#terrein/${id}`, 'Verken dit bedrijventerrein']],
  };
}

const MAAK = {
  wonen, werken,
  opgave: (e, m, { o, naam, regel }) => ({
    titel: o.naam, onder: html`${naam && naam !== o.naam ? `${naam}${regel ? ': ' + regel : ''}. ` : ''}${o.wanneer[0].toUpperCase() + o.wanneer.slice(1)} <span class="staat ${STAND[o.stand[0]][1]}">${STAND[o.stand[0]][0]}</span>`, feiten: html`<p>${o.wat}</p>`, energie: [o.energie], botst: [['', o.hindert]], helpt: [['', o.helpt]],
    bron: html`<p class="klein stiller">${o.stand[1]}. ${o.bron.length > 1 ? 'Bronnen' : 'Bron'}: ${o.bron.map(([n, l], k) => html`${k ? ', ' : ''}<a href="${l}">${n}</a>`)}</p>`,
  }),
  project: (e, m, p, b) => {
    const n = e.net.find(x => x.n === p[0]);
    return { titel: kort(p[0]).replace(/^./, c => c.toUpperCase()), onder: `${p[5] ? planning(p[5]).replace(/^./, c => c.toUpperCase()) : 'Planning niet bekend'}${p[6] ? `. ${p[6]}` : ''}`, energie: [`Een nieuw of groter station maakt ruimte voor woningen, bedrijven en opwek in de omgeving. Tot het er is, moeten die wachten of met minder toe. ${netzin(e, m, b)}`],
      botst: [n && (n.zone || n.nnn != null) ? ['Natuur', 'De plek ligt in of vlak bij beschermde natuur. Onderzoek en vergunningen vragen dan meer tijd.'] : null, n?.gwb ? ['Water', 'De plek ligt in een grondwaterbeschermingsgebied. Voor heien en boren gelden daar regels.'] : null, ['Ruimte', 'Een station vraagt al snel enkele hectares, met een strook voor kabels. Daar kan dan niets anders.']],
      helpt: [['Naast elkaar', 'Bedrijven, een batterij of een zonnepark naast het station hebben korte kabels nodig.']] };
  },
  zon: (e, m, z, b) => ({ titel: z[0] || 'Zonnepark', onder: `Bestaand zonnepark, ${ha(z[1])}`, energie: [`Een zonnepark levert de meeste stroom op zonnige middagen, en bijna niets op een koude avond. ${netzin(e, m, b, true)}`], botst: [['Ruimte', 'De grond is voor lange tijd bezet, vaak 25 jaar.']], helpt: [['Naast elkaar', 'Bedrijven of een batterij dichtbij kunnen de middagstroom gebruiken, zodat er minder over het net hoeft.']] }),
  gwb: (e, m, x, b) => ({ titel: 'Grondwaterbeschermingsgebied', onder: 'Hier wordt grondwater voor drinkwater beschermd', energie: [EFFECT.water], botst: [['Warmte', 'Woningen en bedrijven kunnen hier geen diepe bodemenergie gebruiken. Een luchtwarmtepomp vraagt op koude dagen meer stroom.']], helpt: [['Zon', 'Een zonnepark heeft geen mest nodig. Dat kan het grondwater schoner houden.']] }),
  veen: () => ({ titel: 'Veengrond', onder: 'Volgens de Bodemkaart van Nederland', energie: ['In zakkende grond hebben kabels en leidingen meer te lijden. Een zwaar station heeft er palen nodig.'], botst: [['Bouwen', 'Een huis of weg wil droge grond. Droog veen zakt in en stoot CO₂ uit.']], helpt: [['Water vasthouden', 'Nat veen houdt water vast voor droge zomers. Een zonnepark kan daar soms bij, als het peil omhoog gaat.']] }),
  erfgoed: (e, m, x) => ({ titel: x.naam || ERF[x.sg], onder: ERF[x.sg], energie: [EFFECT.erfgoed], botst: [['Zichtbaarheid', x.sg === 'archeologie' ? 'Graven mag hier niet zomaar. Een kabel moet er dus omheen.' : 'Molens, masten en grote zonneparken vallen hier op. Een plan moet laten zien hoe het bij het landschap past.']], helpt: [['Oude lijnen gebruiken', 'Kabels langs bestaande wegen en kanalen, panelen op schuren, en hagen die terugkomen langs een zonnepark.']] }),
  natuur: (e, m, x) => ({ titel: x.naam, onder: x.regel || 'Hoort bij het Natuurnetwerk Nederland', energie: [EFFECT.natuur], botst: [['Bouwen', 'Stations, kabels en zonneparken moeten eromheen of eronderdoor. Dat maakt een route langer.']], helpt: [['Minder stikstof', 'Woningen en bedrijven die van gas af gaan en elektrisch rijden, stoten minder stikstof uit. Dat helpt de natuur en andere plannen.']] }),
};

/**
 * @param {object[]} items  alles onder het gekozen punt, van boven naar onder (Ruimteclaims.onder)
 * @param {number} b        buurt onder het punt, of -1
 * @param {[string, string][]} naar  waar je heen kunt voor meer over deze plek: [adres, tekst]
 */
export async function claimkaart(m, items, b, naar) {
  const e = await laadEffecten(m), [eerste, ...rest] = items, k = MAAK[eerste.type](e, m, eerste.d, b), lijst = (soort, l) => l.filter(Boolean).map(([n, t]) => punt(soort, n, t));
  const botst = lijst('botst', k.botst), helpt = lijst('helpt', k.helpt), ander = rest.filter((x, i) => rest.findIndex(y => y.soort === x.soort && y.naam === x.naam) === i).slice(0, 4);
  const gezien = new Set();
  return html`<header>${teken(eerste.soort)}<div><h2 tabindex="-1">${k.titel}</h2><p class="klein stil">${k.onder}</p></div><button type="button" data-doe="sluitkaart" aria-label="Sluit de uitleg">${icoon('sluit')}</button></header>
    <div class="ck-inhoud">${k.feiten || ''}
      <h3>Wat dit voor energie betekent</h3>${k.energie.filter(Boolean).map(t => html`<p>${t}</p>`)}
      ${botst.length ? html`<h3>Kan in de weg zitten</h3>${botst}` : ''}${helpt.length ? html`<h3>Kan helpen</h3>${helpt}` : ''}
      ${ander.length ? html`<h3>Op dezelfde plek</h3><ul class="ck-samen">${ander.map(x => { const p = x.soort !== eerste.soort && !gezien.has(x.soort) && paar(eerste.soort, x.soort); gezien.add(x.soort); return html`<li>${teken(x.soort)}<div><b>${x.naam}</b>${x.kort ? html`<span class="klein stil">${x.kort}</span>` : ''}${p ? html`<details><summary>Hoe ${NAAM[eerste.soort]} en ${NAAM[x.soort]} elkaar raken</summary>${punt('botst', '', p[0])}${punt('helpt', '', p[1])}</details>` : ''}</div></li>`; })}</ul>` : ''}
      ${k.bron || ''}
      <p class="ck-links">${[...k.links || [], ...naar].map(([l, t]) => html`<a href="${l}">${t}</a>`)}</p></div>`;
}
