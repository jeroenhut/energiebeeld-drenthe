/**
 * Welke bedrijven er zitten en waarom hun stroomprofiel er zo uitziet: per bedrijventerrein uur voor uur, per buurt in aandelen.
 *
 * Het zijn schattingen uit openbare gegevens (bronnen/eigen/sectoren/LEESMIJ.md). Twee grenzen gelden overal:
 * gebruikt één bedrijf meer dan de helft van een terrein, dan staan er alleen percentages, en voor buurten ook altijd.
 */
import { html, ruw, nl, nlv, opsom } from '../kern/basis.js';
import { json } from '../kern/data.js';
import { balken } from '../kern/grafiek.js';
import { bronregel } from '../paginas/bronnen.js';

const KORT = { landbouw: 'Landbouw', voeding: 'Voedingsindustrie', proces: 'Chemie en materialen', maak: 'Maakindustrie', nuts: 'Energie, water en afval', bouw: 'Bouw', auto: 'Autobedrijven', groothandel: 'Groothandel', winkel: 'Winkels', logistiek: 'Vervoer en opslag',
  horeca: 'Horeca', kantoor: 'Kantoren', publiek: 'Overheid, onderwijs en zorg', vrijetijd: 'Sport en cultuur', onbekend: 'Sector onbekend', rest: 'Niet te verklaren', woningen: 'Woningen', continu: 'Dag en nacht gelijk', 'laden-nacht': 'Laden van 22 tot 6 uur', 'laden-dag': 'Laden van 8 tot 17 uur' };
const SEIZOEN = ['winter', 'lente', 'zomer', 'herfst'], DAG = ['werkdag', 'zaterdag', 'zondag'], GRIJS = new Set(['onbekend', 'rest']);
const kop = s => KORT[s][0].toLowerCase() + KORT[s].slice(1);
const vermogen = kw => kw >= 995 ? `${nl(kw / 1000, 1)} megawatt` : `${nl(kw < 100 ? Math.round(kw) : Math.round(kw / 10) * 10)} kilowatt`;
const zwak = t => /zwak/.test(t.zeker), leeg = t => !t.piek;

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
function reken(t, p) {
  const sec = Object.entries(t.sectoren).filter(([s, v]) => v[1] > 0 && p[s]).map(([s, v]) => ({ s, w: p[s].map(x => x * v[1] / 100 * (t.gwh || 1)) }));
  const samen = Array.from({ length: 288 }, (_, u) => sec.reduce((a, x) => a + x.w[u], 0));
  return { sec, samen, piek: Math.max(...samen), kw: !!t.gwh && !t.een };
}
/** Welk deel van de piek van een nieuw bedrijf boven op de piek van het terrein komt, per sector en voor drie voorbeelden. */
function past(r, p) {
  return Object.keys(p).filter(s => !GRIJS.has(s)).map(s => { const top = Math.max(...p[s]), x = r.piek * .1 / top; return { s, v: (Math.max(...r.samen.map((v, u) => v + x * p[s][u])) - r.piek) / (x * top) * 100 }; }).sort((a, b) => a.v - b.v);
}

const vorm = (w, top) => `M0 1${w.map((v, u) => `L${u} ${(1 - v / top).toFixed(3)}L${u + 1} ${(1 - v / top).toFixed(3)}`).join('')}L24 1Z`;
/** Elke sector op een eigen regel, met dezelfde uren onder elkaar. Samen vormen ze de bovenste regel. */
function regels(r, seizoen, dag) {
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

function terreinblad([naam, gem, ha], t, p, stand) {
  if (!t || leeg(t)) return html`<h4 class="terreinkop">${naam}</h4><p class="stil">${t?.bedrijven ? `Er zijn ${nl(t.bedrijven)} bedrijven gevonden, te weinig om een profiel te maken.` : 'Op dit terrein zijn geen bedrijven gevonden.'}</p>`;
  const r = reken(t, p), beter = past(r, p);
  return html`<h4 class="terreinkop">${naam}</h4><p class="klein stil">${gem}, ${nl(ha)} hectare, ${nl(t.bedrijven)} bedrijven gevonden${r.kw ? `, naar schatting ${nlv(t.gwh)} GWh stroom per jaar` : ''}. Zekerheid: <b>${t.zeker}</b>.</p>
    <p><b>${t.oordeel[0].toUpperCase() + t.oordeel.slice(1)}.</b> ${t.uitleg}${zwak(t) ? ' De gegevens zijn zwak, dus trek hier geen conclusie uit.' : ''}</p>${t.een ? html`<p class="klein">Eén bedrijf gebruikt hier meer dan de helft van de stroom. Daarom staan er alleen percentages.</p>` : ''}
    <div class="dagkeuze"><div class="keuzes" role="group" aria-label="Seizoen">${SEIZOEN.map((x, k) => html`<button type="button" data-seizoen="${k}" aria-pressed="${String(k === stand.seizoen)}">${x[0].toUpperCase() + x.slice(1)}</button>`)}</div><div class="keuzes" role="group" aria-label="Soort dag">${DAG.map((x, k) => html`<button type="button" data-dagsoort="${k}" aria-pressed="${String(k === stand.dag)}">${x[0].toUpperCase() + x.slice(1)}</button>`)}</div></div>
    <div data-v="regels">${regels(r, stand.seizoen, stand.dag)}</div>
    <h4 class="terreinkop">Wie past hier nog bij?</h4><p>Stel dat er een bedrijf bij komt. Hoeveel van zijn eigen piek komt dan boven op de piek van het terrein? Bij 0% past het in de rustige uren, bij 100% telt alles mee.</p>
    <div class="kort">${balken(beter.map(x => ({ naam: KORT[x.s], v: x.v, tekst: `${nl(x.v)}%` })), { max: 100, kleur: 'var(--vraag)' })}</div>${beter.length > 12 ? html`<button type="button" class="meer" data-meer>Toon alle ${beter.length}</button>` : ''}
    <p class="klein stiller">Gerekend met het gemiddelde verloop per sector. Of een echt bedrijf past, en of bedrijven een aansluiting kunnen delen, blijkt pas uit hun eigen kwartiergegevens.</p>`;
}

const lees = () => Promise.all([json('sectoren/terreinen'), json('sectoren/profielen'), json('sectoren/buurten'), json('lagen/ruimte')]);
/** De terreinen in een gebied. Op een wijk- of buurtpagina staat ook de gemeten afname; een terrein met één grote gebruiker staat daar daarom niet bij. */
const hier = (m, i, l, t) => { const in_ = m.ligtIn(i), g = m.gebieden[i], klein = ['wijk', 'buurt'].includes(g.soort); return i === 0 ? l : l.filter(x => (g.soort === 'gemeente' ? x[1] === g.naam : in_(x[5], x[6])) && !(klein && t[x[8]]?.een)); };
/** Het terrein dat als eerste openstaat: het gekozen terrein, of dat met het meeste verbruik waarvan het beeld niet zwak is. */
const eerste = (l, t, kies) => l.find(x => x[8] === kies) || [...l].filter(x => t[x[8]]?.piek).sort((a, b) => zwak(t[a[8]]) - zwak(t[b[8]]) || (t[b[8]].gwh || 0) - (t[a[8]].gwh || 0))[0];

export async function sectorenblok(m, i, kies) {
  const [{ t }, { p }, { b: buurten }, { terreinen }] = await lees(), l = hier(m, i, terreinen, t), g = m.gebieden[i], x = eerste(l, t, kies), buurt = g.soort === 'buurt' && buurten[g.sleutel], bron = bronregel(['eigen-sectoren', 'liander-sectorprofielen', 'overture']);
  const osm = html`<p class="klein stiller">© OpenStreetMap-bijdragers, Overture Maps Foundation. Profielen: bron Liander 2024.</p>`;
  const inbuurt = buurt ? html`<h3>Waar de stroom in ${g.naam} heen gaat</h3>${balken(Object.entries(buurt.sectoren).filter(([, v]) => v[1] >= 1).sort((a, b) => GRIJS.has(a[0]) - GRIJS.has(b[0]) || b[1][1] - a[1][1]).map(([s, v]) => ({ naam: KORT[s], v: v[1], uit: GRIJS.has(s) })), { eenheid: '%', dec: 0, kleur: 'var(--vraag)' })}
    <p class="klein stil grafuitleg">Geschat aandeel in het stroomverbruik van woningen en bedrijven samen.${buurt.uur != null ? ` Het drukste uur ligt rond ${buurt.uur} uur.` : ''} Vaak bepaalt één bedrijf een groot deel; daarom staan er geen hoeveelheden bij.</p>` : '';
  if (!x) return inbuurt ? html`${inbuurt}${bron}${osm}` : '';
  const telling = ['piekt tegelijk', 'gemengd', 'vult elkaar deels aan', 'vrij vlak'].map(o => [o, l.filter(q => t[q[8]]?.oordeel === o).length]), weinig = l.length - telling.reduce((a, q) => a + q[1], 0), NAAM = { 'piekt tegelijk': 'Pieken tegelijk', gemengd: 'Geen duidelijk beeld', 'vult elkaar deels aan': 'Vullen elkaar deels aan', 'vrij vlak': 'Vrij vlak, dag en nacht' };
  return html`${inbuurt}<h3 id="terreinprofiel">Waarom een bedrijventerrein piekt zoals het piekt</h3>
    <p>Een terrein met bedrijven die allemaal tegelijk stroom gebruiken, belast het net zwaarder dan een terrein waar het gebruik gespreid is. Kies een terrein en zie per sector op welke uren de stroom nodig is.</p>
    ${l.length > 5 ? html`${balken(telling.filter(q => q[1]).map(([o, n]) => ({ naam: NAAM[o], v: n, tekst: `${n} ${n === 1 ? 'terrein' : 'terreinen'}` })), { kleur: 'var(--vraag)' })}<p class="klein stil grafuitleg">Van ${weinig} ${weinig === 1 ? 'terrein is' : 'terreinen is'} te weinig bekend. Bedrijven door elkaar zetten helpt minder dan je zou denken: de piek wordt meestal maar 1% lager. Bedrijven die dag en nacht draaien, of ’s nachts laden, maken meer verschil.</p>` : ''}
    <label class="terreinkeuze"><span>Bedrijventerrein</span><select data-terrein>${[...l].sort((a, b) => a[0].localeCompare(b[0], 'nl')).map(q => html`<option value="${q[8]}" ${q === x ? html`selected` : ''}>${q[0]}${g.soort === 'gemeente' ? '' : ` (${q[1]})`}${t[q[8]]?.piek ? '' : ', te weinig bekend'}</option>`)}</select></label>
    <div class="terreinblad" data-v="terrein">${terreinblad(x, t[x[8]], p, { seizoen: 0, dag: 0 })}</div>
    <p class="klein stiller">Schatting uit openbare bronnen: bekende bedrijven, hun panden en het gemiddelde verloop per sector. Ongeveer 60% van de bedrijven die het CBS telt, is gevonden; vooral eenmanszaken ontbreken. Het gaat om nu, niet om 2040 of 2050.</p>${bron}${osm}`;
}

/** Laat de keuzes in het blok werken; `el` is het element waar het blok in staat. */
export async function sectorenLeef(el, m, i, kies) {
  const select = el.querySelector('[data-terrein]'); if (!select) return;
  const [{ t }, { p }, , { terreinen }] = await lees(), stand = { seizoen: 0, dag: 0 }, rij = () => terreinen.find(q => q[8] === select.value), blad = el.querySelector('[data-v=terrein]');
  select.addEventListener('change', () => { blad.innerHTML = String(terreinblad(rij(), t[select.value], p, stand)); });
  blad.addEventListener('click', e => {
    const s = e.target.closest('[data-seizoen]'), d = e.target.closest('[data-dagsoort]'); if (!s && !d) return;
    if (s) stand.seizoen = +s.dataset.seizoen; else stand.dag = +d.dataset.dagsoort;
    for (const b of blad.querySelectorAll('[data-seizoen]')) b.setAttribute('aria-pressed', +b.dataset.seizoen === stand.seizoen);
    for (const b of blad.querySelectorAll('[data-dagsoort]')) b.setAttribute('aria-pressed', +b.dataset.dagsoort === stand.dag);
    blad.querySelector('[data-v=regels]').innerHTML = String(regels(reken(t[select.value], p), stand.seizoen, stand.dag));
  });
  if (kies) el.querySelector('#terreinprofiel').scrollIntoView({ block: 'start' });
}
