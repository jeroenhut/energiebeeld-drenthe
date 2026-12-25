/**
 * Eén bedrijventerrein: wie er zit, wanneer ze stroom nodig hebben, wat er verandert als er iets bij komt, en wat er omheen gebeurt.
 *
 * Alles hier is een schatting uit openbare gegevens. Gebruikt één bedrijf meer dan de helft van de stroom, dan staan er alleen
 * percentages: anders zou het verbruik van dat bedrijf terug te rekenen zijn (bronnen/eigen/sectoren/LEESMIJ.md).
 */
import { binnen, html, zet, $, $$, nl, nlv, energie, hoofdletter, icoon, opsom, ruw } from '../kern/basis.js';
import { laadModel } from '../kern/model.js';
import { balken } from '../kern/grafiek.js';
import { Kaart } from '../kaart/kaart.js';
import { uitlegAan } from '../kaart/uitleg.js';
import { ERF, laadClaims, teken } from '../kaart/ruimteclaims.js';
import { soortVan } from '../kaart/opgavenkaart.js';
import { netzin } from '../inhoud/claimkaart.js';
import { kort, laadEffecten, mw, planning, werkMw } from '../inhoud/effecten.js';
import { DAG, GRIJS, KORT, kop, lees, past, RECHT, regels, reken, SEIZOEN, spoor, vermogen, zwak } from '../inhoud/sectoren.js';
import { json } from '../kern/data.js';
import { bronregel } from './bronnen.js';

const KM = 1000 / 6.532, afstand = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) / KM, ha = v => `${nl(v, v < 10 ? 1 : 0)} hectare`, km = v => v < .1 ? 'minder dan 100 meter' : `${nl(v, 1)} kilometer`;
const OORDEEL = { 'piekt tegelijk': 'Iedereen heeft tegelijk stroom nodig', 'vult elkaar deels aan': 'De bedrijven vullen elkaar deels aan', 'vrij vlak': 'De stroomvraag is dag en nacht bijna gelijk', gemengd: 'Geen duidelijk patroon' };
const BEGIN = { seizoen: 0, dag: 0, erbij: '', groot: 20, zon: 0, accu: 0 };

/** Een batterij met `uren` keer een tiende van de piek aan opslag: de laagste top die er per dag mee te halen is. Laden kost 10% extra. */
export function schaaf(w, inhoud) {
  if (!inhoud) return w;
  const sterk = inhoud / 2, op = grens => w.reduce((s, v) => s + Math.max(0, v - grens), 0);
  let laag = Math.max(...w) - sterk, hoog = Math.max(...w);
  for (let k = 0; k < 24; k++) { const g = (laag + hoog) / 2, ruimte = w.reduce((s, v) => s + Math.min(sterk, Math.max(0, g - v)), 0); if (op(g) <= inhoud && op(g) / .9 <= ruimte) hoog = g; else laag = g; }
  const nodig = op(hoog) / .9; let a = Math.min(...w), b = hoog;
  for (let k = 0; k < 24; k++) { const g = (a + b) / 2; if (w.reduce((s, v) => s + Math.min(sterk, Math.max(0, g - v)), 0) < nodig) a = g; else b = g; }
  return w.map(v => v > hoog ? hoog : v < b ? v + Math.min(sterk, b - v) : v);
}
/** De vraag op alle twaalf dagen met de keuzes van de bezoeker erbij, in dezelfde eenheid als r.samen. */
export function anders(r, p, zon, s) {
  const top = s.erbij ? Math.max(...p[s.erbij]) : 1, uit = r.samen.map((v, u) => v + (s.erbij ? p[s.erbij][u] / top * r.piek * s.groot / 100 : 0) - zon[Math.floor(u / 72)][u % 24] * r.piek * s.zon / 100);
  return Array.from({ length: 12 }, (_, d) => schaaf(uit.slice(d * 24, d * 24 + 24), r.piek * s.accu / 10)).flat();
}
const top = w => { const v = Math.max(...w), u = w.indexOf(v); return { v, wanneer: `op een ${DAG[Math.floor(u / 24) % 3]} in de ${SEIZOEN[Math.floor(u / 72)]} rond ${u % 24} uur` }; };

export async function toon(el, r) {
  zet(el, html`<div class="wikkel terreinpagina"><p class="stil">Even geduld</p></div>`);
  const [m, [{ t: sectoren }, { p, zon }], claims, ibis, koppel] = await Promise.all([laadModel(), lees(), laadClaims(), json('ibis'), json('koppel')]), e = await laadEffecten(m);
  if (!el.isConnected) return () => {};
  const vak = $('.terreinpagina', el); let kaart = null, st, nu;
  const weg = () => kaart?.weg();

  function werkBij(r) {
    const x = ibis.t.find(q => q.id === r.id);
    document.title = `${x ? x.n : 'Bedrijventerreinen'} · Energiebeeld Drenthe`;
    weg(); kaart = null; scrollTo(0, 0);
    if (!x) { zet(vak, html`<h1 class="los">Bedrijventerreinen in Drenthe</h1><p>Kies een terrein om te zien wie er zit en wanneer er stroom nodig is.</p>${kiezer(ibis.t, null)}`); return; }
    const t = sectoren[x.id], bt = koppel.bt.find(q => q.id === x.id), rij = claims.terreinen.find(q => q[8] === x.id), buurt = m.gebieden.find(g => g.sleutel === bt?.k) || null, gem = m.gebieden.find(g => g.soort === 'gemeente' && g.naam === x.gem);
    nu = { x, t, bt, rij, gem, b: buurt ? buurt.i - m.eerste : -1, r: t?.piek ? { ...reken(t, p), moment: `op een ${t.piek[1]} in de ${t.piek[0]} rond ${t.piek[2]} uur` } : null }; st = { ...BEGIN };
    zet(vak, pagina({ m, e, p, zon, claims, ibis, sectoren, koppel, ...nu }, st));
    import('../inhoud/gids.js').then(g => g.gids(m, { terrein: x.id })).then(h => { const v = $('[data-laat=gids]', vak); if (v && nu.x === x) h ? zet(v, h) : v.remove(); }).catch(console.error);
    const plek = $('.kaartvak', vak), [cx, cy] = x.c, rand = Math.max(1.1 * KM, ...rij[7].flatMap(l => l.map((v, k) => Math.abs(v - (k % 2 ? cy : cx)) * 1.6)));
    kaart = new Kaart(plek, m, i => { location.hash = '#gebied/' + m.gebieden[i].id; });
    uitlegAan(kaart, plek, m, () => []);
    kaart.zet({ kolom: 'paf', claims: true, gebied: gem.i, lagen: [], dag: null, vak: [cx - rand, cy - rand, cx + rand, cy + rand], licht: rij[7] });
  }
  vak.addEventListener('change', ev => { if (ev.target.matches('[data-terrein]') && ev.target.value) location.hash = '#terrein/' + ev.target.value; if (ev.target.matches('[data-erbij]')) { st.erbij = ev.target.value; proef(); } });
  vak.addEventListener('input', ev => { const k = ev.target.dataset.schuif; if (k) { st[k] = +ev.target.value; proef(); } });
  vak.addEventListener('click', ev => {
    const d = ev.target.closest('[data-dagvak]'), z = ev.target.closest('[data-proef]'), meer = ev.target.closest('[data-meer]');
    if (d) { [st.seizoen, st.dag] = d.dataset.dagvak.split(',').map(Number); $$('[data-dagvak]', vak).forEach(b => b.setAttribute('aria-pressed', String(b === d))); zet($('[data-v=regels]', vak), regels(nu.r, st.seizoen, st.dag)); proef(); }
    if (z) { Object.assign(st, BEGIN, { seizoen: st.seizoen, dag: st.dag }, JSON.parse(z.dataset.proef)); for (const k of ['groot', 'zon', 'accu']) $(`[data-schuif=${k}]`, vak).value = st[k]; $('[data-erbij]', vak).value = st.erbij; proef(); }
    if (meer) { meer.previousElementSibling.classList.remove('kort'); meer.remove(); }
  });
  const proef = () => { zet($('[data-v=proef]', vak), uitslag(nu.r, p, zon, st)); for (const [k, f] of Object.entries(MAAT)) $(`[data-maat=${k}]`, vak).textContent = f(nu.r, st[k]); };
  werkBij(r);
  return { werkBij, weg };
}

const kiezer = (l, nu) => html`<label class="terreinkeuze"><span>${nu ? 'Ander terrein' : 'Bedrijventerrein'}</span><select data-terrein>${nu ? '' : html`<option value="">Kies een terrein</option>`}${[...new Set(l.map(q => q.gem))].sort((a, b) => a.localeCompare(b, 'nl')).map(g => html`<optgroup label="${g}">${l.filter(q => q.gem === g).sort((a, b) => a.n.localeCompare(b.n, 'nl')).map(q => html`<option value="${q.id}" ${q.id === nu ? html`selected` : ''}>${q.n}</option>`)}</optgroup>`)}</select></label>`;

/* ---------- de pagina ---------- */
function pagina(c, st) {
  const { m, x, t, r, ibis, gem } = c, feit = (a, b, k = '') => html`<div><dt>${a}</dt><dd class="getal">${b}</dd>${k ? html`<dd class="klein stiller">${k}</dd>` : ''}</div>`;
  return html`<header class="terkop"><div><p class="kruimel"><a href="#thema/werken?g=${gem.id}">Bedrijventerreinen in ${x.gem}</a></p><h1>${x.n}</h1>
      <p class="intro">${r ? html`<b>${zwak(t) ? 'Nog te onzeker voor een oordeel' : OORDEEL[t.oordeel]}.</b> ${zwak(t) ? 'De meeste stroom is naar schatting nodig' : 'Het drukst is het'} op een ${t.piek[1]} in de ${t.piek[0]}, rond ${t.piek[2]} uur.` : `Over de bedrijven op dit terrein is te weinig bekend om een stroomprofiel te maken. ${t.bedrijven ? 'Welke bedrijven we vonden en wat' : 'Wat'} eromheen speelt, zie je wel.`}</p>
      <dl class="feiten">${feit('Oppervlakte', ha(x.netto), x.uit ? `${ha(x.uit)} nog uitgeefbaar` : 'niets meer uitgeefbaar')}${feit('Bedrijven gevonden', nl(t.bedrijven || 0))}${r?.kw ? feit('Stroom per jaar', `${nlv(t.gwh)} GWh`, 'geschat') : ''}${r?.kw ? feit('Hoogste piek', vermogen(r.piek), 'geschat') : ''}${r ? feit('Zekerheid', hoofdletter(t.zeker), t.gemeten ? 'vergeleken met metingen' : 'niet met metingen te vergelijken') : ''}</dl>
      ${kiezer(ibis.t, x.id)}</div><div class="kaartvak"></div></header>
    ${r && zwak(t) ? html`<p class="let">De gegevens over dit terrein zijn zwak. Gebruik deze pagina om vragen te stellen, niet om conclusies te trekken.</p>` : ''}
    ${r ? html`<div data-laat="gids"></div>${wie(c)}${wanneer(c, st)}${lab(c, st)}${waarom(c)}` : t.bedrijven ? wie(c) : ''}${omheen(c)}${plek(c)}
    <footer class="terbron"><p class="klein stiller">Schatting uit openbare bronnen: bekende bedrijven, hun panden en het gemiddelde verloop per sector. In buurten met vooral bedrijventerrein vinden we ongeveer 10% meer bedrijven dan het CBS telt. Handel, horeca, sport en cultuur tellen waarschijnlijk te vaak mee. De cijfers gaan over nu, niet over 2040 of 2050.</p>
      ${bronregel(['eigen-sectoren', 'liander-sectorprofielen', 'overture', 'ibis', 'knmi', 'eigen-effecten'])}${RECHT}</footer>`;
}

/** Aantal bedrijven naast hun aandeel in de stroom: een paar bedrijven kunnen het meeste gebruiken. Zonder stroomprofiel staan er alleen aantallen. */
function wie({ t, r }) {
  const l = Object.entries(t.sectoren).filter(([, v]) => v[0] || v[1]).sort((a, b) => GRIJS.has(a[0]) - GRIJS.has(b[0]) || (r ? b[1][1] - a[1][1] : b[1][0] - a[1][0])), n = l.reduce((s, [, v]) => s + (v[0] || 0), 0), hoog = Math.max(...l.map(([, v]) => Math.max(v[1], (v[0] || 0) / n * 100)));
  const scheef = l.filter(([s, v]) => !GRIJS.has(s) && v[0]).map(([s, v]) => ({ s, n: v[0], a: v[0] / n * 100, e: v[1] })).sort((a, b) => b.e / b.a - a.e / a.a)[0], balk = (v, k) => html`<span class="b ${k}" style="--v:${(v / hoog).toFixed(3)}"></span>`;
  return html`<section><h2>Wie zit hier?</h2><p>${scheef && scheef.e > scheef.a * 1.5 && scheef.e >= 10 ? `Veel bedrijven betekent niet veel stroom. ${hoofdletter(kop(scheef.s))} is hier ${nl(scheef.a)}% van de bedrijven, maar gebruikt ${nl(scheef.e)}% van de stroom.` : `Hoeveel bedrijven elke sector telt${r ? ', en hoeveel stroom die samen gebruiken' : ''}.`}</p>
    <table class="duo"><thead><tr><th scope="col">Sector</th><th scope="col"><i class="b n"></i>Bedrijven</th>${r ? html`<th scope="col"><i class="b e"></i>Stroom</th>` : ''}</tr></thead><tbody>${l.map(([s, v]) => html`<tr class="${GRIJS.has(s) ? 'grijs' : ''}"><th scope="row">${KORT[s]}</th><td>${balk((v[0] || 0) / n * 100, 'n')}<span>${nl(v[0] || 0)}</span></td>${r ? html`<td>${balk(v[1], 'e')}<span>${v[1] < 1 ? 'minder dan 1%' : nl(v[1]) + '%'}</span></td>` : ''}</tr>`)}</tbody></table>
    ${t.een ? html`<p class="klein stil">Eén bedrijf gebruikt hier meer dan de helft van de stroom. Daarom staan er op deze pagina alleen percentages.</p>` : ''}</section>`;
}

const spoorlijn = (w, hoog, k = '') => ruw(`<svg viewBox="0 0 24 1" preserveAspectRatio="none" aria-hidden="true" class="${k}"><path d="M0 1${w.map((v, u) => `L${u} ${(1 - v / hoog).toFixed(3)}L${u + 1} ${(1 - v / hoog).toFixed(3)}`).join('')}L24 1Z"/></svg>`);
/** Twaalf soorten dagen naast elkaar; een klik kiest de dag voor de regels eronder en voor de proef. */
function wanneer({ r }, st) {
  const dagtop = (s, d) => Math.max(...r.samen.slice((s * 3 + d) * 24, (s * 3 + d) * 24 + 24)) / r.piek * 100;
  return html`<section><h2>Wanneer is de stroom nodig?</h2><p>Kies een dag. Zo zie je welke sector het drukste uur bepaalt.</p>
    <div class="dagraster" role="group" aria-label="Soort dag"><span></span>${SEIZOEN.map(s => html`<b>${hoofdletter(s)}</b>`)}${DAG.map((d, dk) => html`<b>${hoofdletter(d)}</b>${SEIZOEN.map((s, sk) => html`<button type="button" data-dagvak="${sk},${dk}" aria-pressed="${String(sk === st.seizoen && dk === st.dag)}" aria-label="${hoofdletter(d)} in de ${s}, tot ${nl(dagtop(sk, dk))}% van de jaarpiek">${spoorlijn(r.samen.slice((sk * 3 + dk) * 24, (sk * 3 + dk) * 24 + 24), r.piek)}</button>`)}`)}</div>
    <div data-v="regels">${regels(r, st.seizoen, st.dag)}</div></section>`;
}

const MAAT = {
  groot: (r, v) => r.kw ? vermogen(r.piek * v / 100) : `${v}% van de piek van het terrein`,
  zon: (r, v) => v ? r.kw ? `${vermogen(r.piek * v / 100)} aan panelen` : `panelen voor ${v}% van de piek` : 'geen',
  accu: (r, v) => v ? r.kw ? r.piek * v / 10 < 995 ? `${nl(Math.round(r.piek * v / 100) * 10)} kilowattuur` : `${nl(r.piek * v / 10000, 1)} megawattuur` : `${nl(v * 10)}% van de piek, een uur lang` : 'geen',
};
function lab({ r, p, zon }, st) {
  const schuif = (k, naam, tot, stap) => html`<label class="schuif-in"><span>${naam}<b data-maat="${k}">${MAAT[k](r, st[k])}</b></span><input type="range" data-schuif="${k}" min="${k === 'groot' ? 5 : 0}" max="${tot}" step="${stap}" value="${st[k]}"></label>`, knop = (naam, d) => html`<button type="button" data-proef="${JSON.stringify(d)}">${naam}</button>`;
  const soorten = Object.keys(p).filter(s => !GRIJS.has(s));
  return html`<section class="lab"><h2>Probeer het zelf</h2><p>Wat gebeurt er met de piek als hier iets bij komt? De piek van het hele jaar bepaalt hoe zwaar het net moet zijn.</p>
    <div class="keuzes" role="group" aria-label="Voorbeelden">${knop('Zoals nu', {})}${knop('Laadplein, ’s nachts laden', { erbij: 'laden-nacht', groot: 30 })}${knop('Laadplein, overdag laden', { erbij: 'laden-dag', groot: 30 })}${knop('Zon op de daken', { zon: 100 })}${knop('Batterij', { accu: 3 })}${knop('Zon, batterij en laadplein', { zon: 100, accu: 3, erbij: 'laden-dag', groot: 30 })}</div>
    <div class="labvak"><div class="labknoppen"><label class="terreinkeuze"><span>Nieuw bedrijf</span><select data-erbij><option value="">Geen</option>${soorten.map(s => html`<option value="${s}">${KORT[s]}</option>`)}</select></label>
      ${schuif('groot', 'Eigen piek van dat bedrijf', 60, 5)}${schuif('zon', 'Zonnepanelen', 200, 10)}${schuif('accu', 'Batterij', 10, .5)}</div><div data-v="proef" aria-live="polite">${uitslag(r, p, zon, st)}</div></div></section>`;
}
export function uitslag(r, p, zon, s) {
  const w = anders(r, p, zon, s), a = top(r.samen), b = top(w), van = (s.seizoen * 3 + s.dag) * 24, oud = r.samen.slice(van, van + 24), nieuw = w.slice(van, van + 24), hoog = Math.max(a.v, b.v), laag = Math.min(0, ...w), d = (b.v / a.v - 1) * 100, iets = s.erbij || s.zon || s.accu;
  const B = innerWidth < 860 ? innerWidth - 64 : 640, H = 230, Y = v => 8 + (hoog - v) / (hoog - laag) * (H - 34), pad = l => l.map((v, u) => `${u ? 'L' : 'M'}${(u / 24 * B).toFixed(1)} ${Y(v).toFixed(1)}L${((u + 1) / 24 * B).toFixed(1)} ${Y(v).toFixed(1)}`).join('');
  const eind = Math.abs(d) < .5 ? 'De piek van het jaar blijft gelijk' : `De piek van het jaar wordt ${nl(Math.abs(d))}% ${d > 0 ? 'hoger' : 'lager'}`;
  const uitleg = !iets ? 'Kies een voorbeeld of schuif zelf.' : [s.erbij ? `Van de eigen piek van het nieuwe bedrijf komt ${nl(Math.max(0, (top(anders(r, p, zon, { ...s, zon: 0, accu: 0 })).v - a.v) / (r.piek * s.groot / 100) * 100))}% boven op de piek van het terrein.` : '', s.zon ? 'Zonnepanelen leveren in de winter weinig. Op een donkere dag helpen ze nog minder dan deze gemiddelde dag laat zien.' : '', s.accu ? 'De batterij laadt in rustige uren en levert op het drukste uur. Een lange, brede piek is moeilijker weg te halen dan een korte.' : '', laag < -r.piek * .01 ? `Op zonnige uren gaat er stroom terug het net op, tot ${r.kw ? vermogen(-laag) : nl(-laag / r.piek * 100) + '% van de piek'}.` : ''].filter(Boolean).join(' ');
  return html`<p class="uitkomst"><b>${iets ? eind : 'Zoals het nu is'}</b><span>${r.kw ? `${iets ? `Van ${vermogen(a.v)} naar ${vermogen(b.v)}` : vermogen(a.v)}, ` : ''}${iets ? b.wanneer : r.moment}.</span></p>
    ${ruw(`<svg class="graf proef-graf" viewBox="0 0 ${B} ${H}" role="img" aria-label="Stroomvraag op een ${DAG[s.dag]} in de ${SEIZOEN[s.seizoen]}. ${eind}."><path class="vol" d="${pad(nieuw)}L${B} ${Y(0).toFixed(1)}L0 ${Y(0).toFixed(1)}Z"/><line class="as nul" x1="0" x2="${B}" y1="${Y(0)}" y2="${Y(0)}"/><line class="nupiek" x1="0" x2="${B}" y1="${Y(a.v)}" y2="${Y(a.v)}"/><path class="was" d="${pad(oud)}"/><path class="wordt" d="${pad(nieuw)}"/>${[0, 6, 12, 18].map(u => `<text x="${u / 24 * B + 2}" y="${H - 4}">${u} uur</text>`).join('')}</svg>`)}
    <ul class="stapelleg"><li><i style="background:var(--vraag)"></i>met jouw keuzes</li><li><i class="streep"></i>zoals nu</li><li><i class="grens"></i>piek van het jaar nu</li></ul><p class="klein stil">Getekend: ${DAG[s.dag]} in de ${SEIZOEN[s.seizoen]}. ${uitleg}</p>`;
}

function waarom({ t, r, p, sectoren, ibis }) {
  const l = past(r, p), goed = l.filter(x => x.s !== 'continu').slice(0, 5), mis = l.slice(-3).reverse(), tweeling = (t.lijkt || []).map(id => [ibis.t.find(q => q.id === id), sectoren[id]]).filter(q => q[0] && q[1]?.piek);
  const pct = v => `${nl(v * 100)}%`;
  return html`<section><h2>Waarom ziet het er zo uit?</h2><p>${t.uitleg}${zwak(t) ? ' De gegevens zijn zwak, dus trek hier geen conclusie uit.' : ''}</p>
    <div class="twee"><div><h3>Wie past hier nog bij?</h3><p>Hoeveel van de eigen piek van een nieuw bedrijf boven op de piek van het terrein komt. Hoe lager, hoe beter het past.</p>${balken([...goed, ...mis].map(x => ({ naam: KORT[x.s], v: x.v, tekst: `${nl(x.v)}%` })), { max: 100, kleur: 'var(--vraag)' })}<p class="klein stiller">De ${goed.length} die het best passen, en de ${mis.length} die het minst passen. Gerekend met gemiddelden per sector. Of bedrijven een aansluiting kunnen delen, blijkt pas uit hun eigen kwartiergegevens.</p></div>
      <div>${tweeling.length ? html`<h3>Lijkt op</h3><p>Terreinen met een vergelijkbare mix. Wat daar werkt, is hier een gesprek waard.</p><ul class="terreinen">${tweeling.map(([q, s]) => html`<li><a href="#terrein/${q.id}"><b>${q.n}</b><span>${q.gem}, ${s.oordeel}</span></a>${spoor(s)}</li>`)}</ul>` : ''}
        ${t.weekend && !t.een ? html`<h3>Klopt de schatting?</h3><p>In het weekend is de vraag ${pct(t.weekend[0])} van een werkdag volgens de meting in de buurt, en ${pct(t.weekend[1])} volgens onze schatting. ’s Nachts is dat ${pct(t.nacht[0])} en ${pct(t.nacht[1])} van overdag.</p>` : ''}</div></div></section>`;
}

/* ---------- omgeving ---------- */
function omheen({ m, e, x, t, bt, b, claims, r }) {
  const c = x.c, bij = (l, plek, ver) => l.map(q => [q, afstand(c, plek(q))]).filter(q => q[1] <= ver).sort((a, z) => a[1] - z[1]), w = bij(claims.woningen, q => [q[4], q[5]], 1), won = w.reduce((s, q) => s + q[0][2], 0), a37 = e.werken.find(q => q.id === x.id)?.a37;
  const net = bij(claims.projecten.filter(q => /station/i.test(q[0]) || /^Nieuwbouw/.test(q[0])), q => [q[3], q[4]], 8).slice(0, 2), zon = bij(claims.zon, q => q[3], 3), ha3 = zon.reduce((s, q) => s + q[0][1], 0), erf = claims.erf.gebieden.find(g => binnen(g[2], ...c)), n2k = claims.natuur.n2k.find(g => binnen(g[1], ...c));
  const opg = claims.lijst.map(o => [o, Math.min(...o.plek.map(q => afstand(c, [q[2], q[3]])), ...o.lijn.flatMap(l => l.flatMap((v, k) => k % 2 ? [] : [afstand(c, [v, l[k + 1]])])))]).filter(q => q[1] <= 3).sort((a, z) => a[1] - z[1]).slice(0, 4), vlakbij = binnen(claims.natuur.gwb, ...c), nn = binnen(claims.natuur.nnn, ...c);
  const kans = [
    won && ['wonen', `${nl(won)} nieuwe woningen binnen een kilometer`, `Woningen pieken in de avond, bedrijven overdag. ${w.length > 1 ? `Het zijn ${w.length} plannen, het grootste is ${[...w].sort((a, z) => z[0][2] - a[0][2])[0][0][0]}. ` : ''}Eén plan voor het net bespaart ruimte. Vraag ook of een bedrijf warmte over heeft.`],
    bt?.sn >= 500 && ['energie', `${energie(bt.sn)} zonnestroom over binnen 3 kilometer`, `${ha3 >= 1 ? `Er ${zon.length === 1 ? 'ligt een zonnepark' : `liggen ${zon.length} zonneparken, samen`} van ${ha(ha3)}. ` : ''}${r && t.piek[0] === 'winter' ? 'Die stroom is er in de zomer, terwijl dit terrein in de winter piekt. Hij helpt dus vooral om overdag stroom uit de buurt te gebruiken, niet om de piek te verlagen.' : 'Bedrijven die overdag veel gebruiken, kunnen die stroom direct afnemen.'}`],
    bt?.h2 != null && bt.h2 <= 5 && ['energie', `Waterstofroute op ${km(bt.h2)}`, 'Alleen interessant voor bedrijven die heel hoge temperaturen nodig hebben.'],
    a37 != null && ['energie', 'Zonneroute A37 loopt hierlangs', 'Zonnepanelen langs de weg en een laadplein voor vrachtwagens kunnen in één plan met het terrein.'],
    bt?.dc >= 3 && ['werken', `${bt.dc} distributiecentra op of bij het terrein`, 'Elektrische vrachtwagens gaan hier laden. Laden in de nacht past naast het gebruik van overdag.'],
  ].filter(Boolean);
  const stand = b >= 0 ? netzin(e, m, b) : '', bots = [
    stand && ['energie', ['Er is op papier nog ruimte op het net', 'Er is op papier nog ruimte op het net', 'Voor extra stroom is er een wachtrij', 'Het net is hier vol voor nieuwe vraag'][m.waarde('naf', m.eerste + b) ?? 0], stand],
    x.uit && ['werken', `${ha(x.uit)} is nog uitgeefbaar`, `Als dat vol komt, vraagt het naar schatting ${mw(werkMw(e, x.uit))} extra op het drukste uur, met een ruime marge (20 tot 45 kilowatt per hectare).`],
    ...net.map(([q, d]) => ['energie', `${hoofdletter(kort(q[0]))}, op ${km(d)}`, `Een groter station maakt ruimte. ${q[5] ? `Planning: ${planning(q[5])}. ` : 'De planning is niet bekend. '}Tot die tijd moeten nieuwe aansluitingen wachten of met minder toe.`]),
    vlakbij && ['water', 'Het grondwater is hier beschermd', 'Bodemenergie dieper dan 3 meter mag niet. Verwarmen en koelen kost dan meer stroom op koude en warme dagen.'],
    (n2k || nn) && ['natuur', 'Het terrein ligt aan beschermde natuur', 'Uitstoot en uitbreiding krijgen hier extra aandacht bij een vergunning.'],
    binnen(claims.erf.veen, ...c) && ['water', 'Het terrein ligt deels op veen', 'In zakkende grond hebben kabels en leidingen meer te lijden, en een zwaar station heeft er palen nodig.'],
    erf && ['erfgoed', erf[0] || ERF[erf[1]], 'Hoge hallen, masten en molens vallen hier op.'],
  ].filter(Boolean);
  const lijst = l => html`<ul class="puntlijst">${l.map(([s, k, tekst]) => html`<li>${teken(s)}<div><b>${k}</b><p>${tekst}</p></div></li>`)}</ul>`;
  return html`<section><h2>Wat gebeurt er omheen?</h2><div class="twee">${bots.length ? html`<div><h3 class="kantkop weg">${icoon('botst')}Houd hier rekening mee</h3>${lijst(bots)}</div>` : ''}${kans.length ? html`<div><h3 class="kantkop help">${icoon('koppel')}Hier kan het samen</h3>${lijst(kans)}</div>` : ''}</div>
    ${opg.length ? html`<h3>Grote plannen binnen 3 kilometer</h3><ul class="puntlijst breed">${opg.map(([o, d]) => html`<li>${teken(soortVan(o))}<div><b>${o.naam}</b><p>${hoofdletter(o.wanneer)}, op ${km(d)}. ${o.energie}</p></div></li>`)}</ul>` : ''}
    <p class="klein stiller">Afstanden zijn hemelsbreed, vanaf het midden van het terrein. Afgeleid met vaste regels uit openbare gegevens: loop het samen met de gemeente en de netbeheerder na.</p></section>`;
}

function plek({ m, x, t, r, gem }) {
  const heel = m.waarde('belec', gem.i), deel = r?.kw && heel ? t.gwh / heel * 100 : null;
  const vragen = [
    r && !zwak(t) && t.oordeel === 'piekt tegelijk' ? 'Welke bedrijven kunnen een deel van hun gebruik verschuiven naar de nacht of het weekend?' : r && !zwak(t) && t.oordeel === 'vult elkaar deels aan' ? 'Willen bedrijven die elkaar aanvullen hun kwartiergegevens naast elkaar leggen?' : r && !zwak(t) && t.oordeel === 'vrij vlak' ? 'Welk bedrijf draait dag en nacht door, en wat gebeurt er als dat van het gas af gaat?' : 'Welke bedrijven zitten hier, en wat zijn hun plannen voor de komende tien jaar?',
    x.uit ? 'Welk soort bedrijf wil de gemeente op de vrije grond, en past dat bij de pieken van nu?' : 'Welke bedrijven stappen van gas over op stroom, en wanneer?',
    'Is er een ondernemersvereniging die een gezamenlijke aansluiting of batterij wil onderzoeken?',
  ];
  return html`<section class="inbeeld"><h2>Wat betekent dit voor het energiebeeld?</h2><p>${deel ? `Dit terrein gebruikt naar schatting ${deel < 1 ? 'minder dan 1%' : `ongeveer ${nl(deel)}%`} van de stroom die bedrijven in ${x.gem} krijgen. ` : ''}Het energiebeeld telt de vraag van alle terreinen op. Voor het net telt vooral op welk uur die vraag er is, en dat zie je alleen per terrein.</p>
    <h3>Vragen voor de gebiedsuitwerking</h3><ul class="vragen">${vragen.map(v => html`<li>${v}</li>`)}</ul>
    <nav class="verder" aria-label="Verder"><a href="#uitwerken/${gem.id}"><span>Dossier</span><b>${x.gem} uitwerken</b>${icoon('pijl')}</a><a href="#thema/ruimte?g=${gem.id}"><span>Alle belangen in</span><b>${x.gem}</b>${icoon('pijl')}</a><a href="#thema/werken?g=${gem.id}"><span>Vergelijk met</span><b>Andere bedrijventerreinen</b>${icoon('pijl')}</a><a href="#vooruit"><span>Vooruitkijken</span><b>De vraag in 2040 en 2050</b>${icoon('pijl')}</a></nav></section>`;
}
