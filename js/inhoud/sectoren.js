/**
 * Welke bedrijven er zitten en waarom hun stroomprofiel er zo uitziet: per bedrijventerrein uur voor uur, per buurt in aandelen.
 *
 * Het zijn schattingen uit openbare gegevens (bronnen/eigen/sectoren/LEESMIJ.md). Twee grenzen gelden overal:
 * gebruikt één bedrijf meer dan de helft van een terrein, dan staan er alleen percentages, en voor buurten ook altijd.
 */
import { html, ruw, nl, opsom } from '../kern/basis.js';
import { json } from '../kern/data.js';
import { balken } from '../kern/grafiek.js';
import { bronregel } from '../paginas/bronnen.js';

export const KORT = { landbouw: 'Landbouw', voeding: 'Voedingsindustrie', proces: 'Chemie en materialen', maak: 'Maakindustrie', nuts: 'Energie, water en afval', bouw: 'Bouw', auto: 'Autobedrijven', groothandel: 'Groothandel', winkel: 'Winkels', logistiek: 'Vervoer en opslag',
  horeca: 'Horeca', kantoor: 'Kantoren', publiek: 'Overheid, onderwijs en zorg', vrijetijd: 'Sport en cultuur', onbekend: 'Sector onbekend', rest: 'Niet te verklaren', woningen: 'Woningen', continu: 'Dag en nacht gelijk', 'laden-nacht': 'Laden van 22 tot 6 uur', 'laden-dag': 'Laden van 8 tot 17 uur' };
export const SEIZOEN = ['winter', 'lente', 'zomer', 'herfst'], DAG = ['werkdag', 'zaterdag', 'zondag'], GRIJS = new Set(['onbekend', 'rest']);
export const kop = s => KORT[s][0].toLowerCase() + KORT[s].slice(1);
export const vermogen = kw => kw >= 995 ? `${nl(kw / 1000, 1)} megawatt` : `${nl(kw < 100 ? Math.round(kw) : Math.round(kw / 10) * 10)} kilowatt`;
export const zwak = t => /zwak/.test(t.zeker), leeg = t => !t.piek;

/** De grootste sectoren van een terrein, als zin. */
export function topsectoren(t) {
  const l = Object.entries(t.sectoren).filter(([s, v]) => !GRIJS.has(s) && v[1] >= 5).sort((a, b) => b[1][1] - a[1][1]).slice(0, 3), n = t.sectoren.onbekend?.[1];
  return l.length ? `De meeste stroom gaat naar ${opsom(l.map(([s, v]) => `${kop(s)} (${nl(v[1])}%)`))}${n >= 10 ? `; van ${nl(n)}% is de sector niet bekend` : ''}.` : '';
}
/** Of de bedrijven tegelijk pieken, met hoe zeker dat is. */
export function oordeelzin(t) {
  if (leeg(t)) return 'Er zijn te weinig gegevens om te zeggen of de bedrijven tegelijk pieken.';
  const w = `op een ${t.piek[1]} in de ${t.piek[0]} rond ${t.piek[2]} uur`;
  const zin = { 'piekt tegelijk': `De sectoren pieken vrijwel tegelijk, ${w}.`, 'vult elkaar deels aan': `De sectoren vullen elkaar deels aan: samen ligt de piek ${nl(t.winst, 1)}% lager dan de losse pieken opgeteld.`, 'vrij vlak': 'Het gebruik is vrij vlak over dag en nacht.' }[t.oordeel] || `Er is geen duidelijk beeld; het drukst is het ${w}.`;
  return zin + (zwak(t) ? ' De gegevens zijn zwak, dus trek hier geen conclusie uit.' : '');
}

/** Vermogen per uur op twaalf gewone dagen, per sector en samen. In kilowatt, of in procenten van de piek als het verbruik niet getoond mag worden. */
export function reken(t, p) {
  const sec = Object.entries(t.sectoren).filter(([s, v]) => v[1] > 0 && p[s]).map(([s, v]) => ({ s, w: p[s].map(x => x * v[1] / 100 * (t.gwh || 1)) }));
  const samen = Array.from({ length: 288 }, (_, u) => sec.reduce((a, x) => a + x.w[u], 0));
  return { sec, samen, piek: Math.max(...samen), kw: !!t.gwh && !t.een };
}
/** Welk deel van de piek van een nieuw bedrijf boven op de piek van het terrein komt, per sector en voor drie voorbeelden. */
export function past(r, p) {
  return Object.keys(p).filter(s => !GRIJS.has(s)).map(s => { const top = Math.max(...p[s]), x = r.piek * .1 / top; return { s, v: (Math.max(...r.samen.map((v, u) => v + x * p[s][u])) - r.piek) / (x * top) * 100 }; }).sort((a, b) => a.v - b.v);
}

const vorm = (w, top) => `M0 1${w.map((v, u) => `L${u} ${(1 - v / top).toFixed(3)}L${u + 1} ${(1 - v / top).toFixed(3)}`).join('')}L24 1Z`;
/** Elke sector op een eigen regel, met dezelfde uren onder elkaar. Samen vormen ze de bovenste regel. */
export function regels(r, seizoen, dag) {
  const van = (seizoen * 3 + dag) * 24, stuk = w => w.slice(van, van + 24), totaal = stuk(r.samen), u = totaal.indexOf(Math.max(...totaal)), alles = r.sec.map(x => ({ ...x, d: stuk(x.w) }));
  const klein = alles.filter(x => !GRIJS.has(x.s) && x.d[u] / totaal[u] < .03), groot = alles.filter(x => !klein.includes(x) && !GRIJS.has(x.s)).sort((a, b) => b.d[u] - a.d[u]);
  const rij = [...groot.map(x => [KORT[x.s], x.d]), ...klein.length ? [[klein.length > 1 ? `${klein.length} kleinere sectoren` : KORT[klein[0].s], totaal.map((_, k) => klein.reduce((a, x) => a + x.d[k], 0))]] : [], ...alles.filter(x => GRIJS.has(x.s)).map(x => [KORT[x.s], x.d, 'grijs'])];
  const top = Math.max(...rij.flatMap(x => x[1])), jaar = r.piek, naam = `op een ${DAG[dag]} in de ${SEIZOEN[seizoen]}`;
  const zin = r.kw ? html`${naam[0].toUpperCase() + naam.slice(1)} is het rond ${u} uur het drukst: ongeveer <b>${vermogen(totaal[u])}</b>${totaal[u] < jaar * .98 ? `, ${nl(totaal[u] / jaar * 100)}% van de hoogste piek van het jaar` : ', de hoogste piek van het jaar'}.` : html`${naam[0].toUpperCase() + naam.slice(1)} is het rond ${u} uur het drukst: <b>${nl(totaal[u] / jaar * 100)}%</b> van de hoogste piek van het jaar.`;
  const beeld = (w, t) => ruw(`<svg viewBox="0 0 24 1" preserveAspectRatio="none" aria-hidden="true"><path d="${vorm(w, t)}"/></svg>`);
  return html`<p>${zin}</p><ol class="orkest" style="--piek:${((u + .5) / 24 * 100).toFixed(1)}%">
    <li class="samen"><span>Samen</span><span class="baan">${beeld(totaal, Math.max(jaar, ...totaal))}</span><span></span></li>
    ${rij.map(([n, w, k]) => html`<li class="${k || ''}"><span>${n}</span><span class="baan">${beeld(w, top)}</span><b>${nl(w[u] / totaal[u] * 100)}%</b></li>`)}
    <li class="uren" aria-hidden="true"><span></span><span class="baan"><i style="left:0">0</i><i style="left:25%">6</i><i style="left:50%">12</i><i style="left:75%">18</i><i style="left:100%">24 uur</i></span><span></span></li></ol>
    <p class="klein stiller">Rechts staat het aandeel op het drukste uur, waar de streep staat. De regels onder ‘Samen’ hebben allemaal dezelfde schaal.</p>`;
}

export const RECHT = html`<p class="klein stiller">© OpenStreetMap-bijdragers, Overture Maps Foundation. Profielen: bron Liander 2024.</p>`;
export const lees = () => Promise.all([json('sectoren/terreinen'), json('sectoren/profielen'), json('sectoren/buurten'), json('lagen/ruimte')]);
/** De terreinen in een gebied. Op een wijk- of buurtpagina staat ook de gemeten afname; een terrein met één grote gebruiker staat daar daarom niet bij. */
const hier = (m, i, l, t) => { const in_ = m.ligtIn(i), g = m.gebieden[i], klein = ['wijk', 'buurt'].includes(g.soort); return i === 0 ? l : l.filter(x => (g.soort === 'gemeente' ? x[1] === g.naam : in_(x[5], x[6])) && !(klein && t[x[8]]?.een)); };
const NAAM = { 'piekt tegelijk': 'Pieken tegelijk', gemengd: 'Geen duidelijk beeld', 'vult elkaar deels aan': 'Vullen elkaar deels aan', 'vrij vlak': 'Vrij vlak, dag en nacht' };

export async function sectorenblok(m, i) {
  const [{ t }, , { b: buurten }, { terreinen }] = await lees(), l = hier(m, i, terreinen, t), g = m.gebieden[i], buurt = g.soort === 'buurt' && buurten[g.sleutel], bron = html`${bronregel(['eigen-sectoren', 'liander-sectorprofielen', 'overture'])}${RECHT}`;
  const inbuurt = buurt ? html`<h3>Waar de stroom in ${g.naam} heen gaat</h3>${balken(Object.entries(buurt.sectoren).filter(([, v]) => v[1] >= 1).sort((a, b) => GRIJS.has(a[0]) - GRIJS.has(b[0]) || b[1][1] - a[1][1]).map(([s, v]) => ({ naam: KORT[s], v: v[1], uit: GRIJS.has(s) })), { eenheid: '%', dec: 0, kleur: 'var(--vraag)' })}
    <p class="klein stil grafuitleg">Geschat aandeel in het stroomverbruik van woningen en bedrijven samen.${buurt.uur != null ? ` Het drukste uur ligt rond ${buurt.uur} uur.` : ''} Vaak bepaalt één bedrijf een groot deel; daarom staan er geen hoeveelheden bij.</p>` : '';
  if (!l.length) return inbuurt ? html`${inbuurt}${bron}` : '';
  const telling = Object.keys(NAAM).map(o => [o, l.filter(q => t[q[8]]?.oordeel === o).length]).filter(q => q[1]), weinig = l.length - telling.reduce((a, q) => a + q[1], 0);
  const rij = [...l].sort((a, b) => !!t[b[8]]?.piek - !!t[a[8]]?.piek || a[0].localeCompare(b[0], 'nl'));
  return html`${inbuurt}<h3 id="terreinprofiel">Loop een bedrijventerrein op</h3>
    <p>Per terrein zie je wie er zit, op welke uren de stroom nodig is, wat er omheen gebeurt en wat een nieuw bedrijf of een batterij verandert.</p>
    ${l.length > 5 ? html`${balken(telling.map(([o, n]) => ({ naam: NAAM[o], v: n, tekst: `${n} ${n === 1 ? 'terrein' : 'terreinen'}` })), { kleur: 'var(--vraag)' })}<p class="klein stil grafuitleg">${weinig ? `Van ${weinig} ${weinig === 1 ? 'terrein is' : 'terreinen is'} te weinig bekend.` : ''}</p>` : ''}
    <label class="terreinkeuze"><span>Kies een bedrijventerrein</span><select data-terrein><option value="">${nl(l.length)} ${l.length === 1 ? 'terrein' : 'terreinen'}</option>${[...l].sort((a, b) => a[0].localeCompare(b[0], 'nl')).map(q => html`<option value="${q[8]}">${q[0]}${g.soort === 'gemeente' ? '' : ` (${q[1]})`}</option>`)}</select></label>
    <ul class="terreinen${rij.length > 12 ? ' kort' : ''}">${rij.map(q => { const x = t[q[8]]; return html`<li><a href="#terrein/${q[8]}"><b>${q[0]}</b><span>${[g.soort === 'gemeente' ? '' : q[1], x?.piek ? NAAM[x.oordeel].toLowerCase() : 'te weinig bekend'].filter(Boolean).join(', ')}</span></a>${x?.piek ? spoor(x) : ''}</li>`; })}</ul>${rij.length > 12 ? html`<button type="button" class="meer" data-meer>Toon alle ${rij.length}</button>` : ''}
    ${bron}`;
}
/** Een smalle balk met de verdeling van de stroom over de grootste sectoren. */
export const spoor = t => { const l = Object.entries(t.sectoren).filter(([, v]) => v[1] > 0).sort((a, b) => GRIJS.has(a[0]) - GRIJS.has(b[0]) || b[1][1] - a[1][1]); return html`<span class="spoor" role="img" aria-label="${opsom(l.slice(0, 3).map(([s, v]) => `${kop(s)} ${nl(v[1])}%`))}">${l.map(([s, v], k) => html`<i class="${GRIJS.has(s) ? 'grijs' : k < 3 ? 's' + k : 'sr'}" style="flex:${v[1]} 1 0"></i>`)}</span>`; };

/** Een terrein kiezen in het blok opent de pagina van dat terrein. */
export const sectorenLeef = el => el.querySelector('[data-terrein]')?.addEventListener('change', e => { if (e.target.value) location.hash = '#terrein/' + e.target.value; });
