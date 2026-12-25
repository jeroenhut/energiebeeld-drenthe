/** Bouw je scenario: het paneel met elk uur van 2050, en de korte versie voor de hoofdpagina. De lange lijst met keuzes staat in verschil.js. */
import { html, zet, $, $$, nl, icoon, opsom, bijna, hoofdletter } from '../kern/basis.js';
import { json } from '../kern/data.js';
import { UREN, knopsaldi } from '../kern/etm.js';
import { THEMA } from '../inhoud/themas.js';
import { Aannames, SCENARIO } from './aannames.js';
import { bouwer, KOLOM } from './bouwer.js';
import { tekenJaar, volKleur, DAGEN, MND, NACHTKLEUR } from './jaarbeeld.js';

const VOORBEELD = ['wind-dubbel', 'isolatie', 'thuisbatterijen'];
/** De keuzes en de cijfers op de hoofdpagina: van elk soort keuze de duidelijkste. */
const KORT = ['geen-zonneparken', 'wind-dubbel', 'geen-warmtenet', 'isolatie', 'thuis-laden', 'thuisbatterijen'];
const meting = (kol, i) => KOLOM.find(k => k.id === kol).w[i];
const METERS = [['Stroom van buiten', meting('invoer', 0)], ['Stroom die blijft liggen', meting('rest', 0)], ['Hoogste afname op laagspanning', meting('lv', 0)], ['Hoogste teruglevering op hoogspanning', meting('hv', 1)]];
/** Dezelfde vier in de balk die op een smal scherm meeloopt. */
const KORTNAAM = ['Van buiten', 'Blijft liggen', 'Laagspanning', 'Hoogspanning'];
const rustig = () => matchMedia('(prefers-reduced-motion:reduce)').matches;

export const teken = v => { const r = Math.round(v); return r ? `${r > 0 ? '+' : '−'}${nl(Math.abs(r))}%` : '0%'; };
export const aantal = n => n === 1 ? 'één keuze' : `${nl(n)} keuzes`;
/** Waar de cijfers van dit moment vandaan komen. */
export const staat = b => b.bezig ? 'Het ETM rekent' : !b.aan.length ? 'Nog gelijk aan het landelijke scenario' : b.schatting ? 'Schatting' : 'Doorgerekend in het ETM';
export const schakelaar = (b, id) => html`<button type="button" role="switch" class="schakel" data-zet="${id}" aria-checked="${b.heeft(id)}" aria-label="${b.d.knop(id).naam}"></button>`;
export const keuzeicoon = k => icoon(k.id.startsWith('wind') ? 'wind' : THEMA[k.thema].icoon);

/** Alle metingen met een naam die in een zin past. */
const ZIN = [['stroom van buiten', meting('invoer', 0)], ['stroom die blijft liggen', meting('rest', 0)], ['gas', meting('gas', 0)], ['hoogste afname in de straat', meting('lv', 0)], ['hoogste teruglevering in de straat', meting('lv', 1)], ['hoogste teruglevering op hoogspanning', meting('hv', 1)]];
/** 'stroom van buiten 12% minder', of bij een piek '12% lager'. */
const verandert = (naam, v) => html`${naam} <b>${nl(Math.abs(Math.round(v)))}% ${naam.startsWith('hoogste') ? v > 0 ? 'hoger' : 'lager' : v > 0 ? 'meer' : 'minder'}</b>`;
/** De twee grootste veranderingen, als zin. Geen oordeel over goed of slecht. */
export function oordeel(b) {
  if (!b.aan.length) return html`Dit is het landelijke scenario voor Drenthe. <b>Kies wat er anders gaat</b> en zie hier wat dat doet.`;
  const l = ZIN.filter(([, m]) => !b.klein(m[1])).map(([naam, m]) => [naam, b.pct(m[1])]).sort((x, y) => Math.abs(y[1]) - Math.abs(x[1])).slice(0, 2);
  return l.length ? html`Dit verandert het meest: ${l.map(([n, v], i) => html`${i ? ' en ' : ''}${verandert(n, v)}`)}.` : 'Deze keuzes veranderen voor de stroom en het net bijna niets.';
}
/** Het grootste effect van één keuze, voor onder de naam. */
export function gevolg(b, id) {
  const l = ZIN.filter(([, m]) => !b.d.klein(id, m[1])).map(([naam, m]) => [naam, b.d.pct(id, m[1])]).sort((x, y) => Math.abs(y[1]) - Math.abs(x[1]))[0];
  return l ? hoofdletter(String(verandert(...l)).replace(/<\/?b>/g, '')) : 'Bijna geen verschil voor stroom en net';
}
/** De vier cijfers als smalle balk die op een telefoon in beeld blijft. */
export const mini = b => html`${METERS.map(([, [soort, c]], i) => html`<span class="${soort}"><span>${KORTNAAM[i]}</span><b>${teken(b.pct(c))}</b></span>`)}`;

/** In drie stappen van kiezen naar het ETM. */
export const stappen = () => html`<ol class="bstappen">
  <li><b>Kies wat er anders gaat</b><span>Van zonneparken en warmtenetten tot waar we auto’s opladen.</span></li>
  <li><b>Zie direct wat het doet</b><span>Voor de stroom van buiten, de pieken op het net en elk uur van het jaar.</span></li>
  <li><b>Reken het door in het ETM</b><span>Het Energietransitiemodel van Quintel rekent jouw scenario met één klik precies door. Open het daarna in het ETM zelf en werk verder met alle 1.254 schuifjes.</span></li></ol>`;

/**
 * Het donkere paneel met het jaarbeeld. Tekent zichzelf opnieuw als er een keuze verandert.
 * @param {HTMLElement} el  @param {Awaited<ReturnType<typeof bouwer>>} b  @param {{meters?:boolean, verder?:boolean}} wat meters: vier cijfers erbij; verder: link naar alle keuzes; zin: het scenario in één zin
 */
export function paneel(el, b, { meters = false, verder = false, zin = false } = {}) {
  zet(el, html`<div class="jpkop"><h3>Jouw scenario voor 2050</h3><p class="jpstaat" data-p="staat"></p></div>
    ${zin ? html`<p class="jpzin" data-p="zin" aria-live="polite"></p>` : ''}
    <figure><canvas width="${DAGEN}" height="24" role="img"></canvas><ol class="maandas" aria-hidden="true">${MND.map((m, i) => html`<li style="left:${(i / 12 * 100).toFixed(1)}%">${m}</li>`)}</ol>
      <figcaption><span data-p="kort"></span><i></i><span data-p="over"></span></figcaption></figure>
    ${meters ? html`<dl class="jpmeters" data-p="meters"></dl>` : ''}
    <div class="jpacties" data-p="acties"></div><p class="jpmelding" data-p="melding" aria-live="polite"></p>`);
  const P = n => $(`[data-p=${n}]`, el), doek = $('canvas', el);
  let per = null, basis = null, vol = 1, nu = null, loopt = 0, eigen = '';

  /* ---------- jaarbeeld: het saldo per uur, met de losse verschillen van elke keuze opgeteld ---------- */
  function saldo() {
    const uit = Float32Array.from(basis);
    for (const id of b.aan) { const d = per(b.d.nr[id]); for (let i = 0; i < UREN; i++) uit[i] += d[i] - basis[i]; }
    return uit;
  }
  function jaarbeeld() {
    if (!per) return;
    const doel = saldo(), van = nu || doel, begin = performance.now(), grens = .02 * Math.max(...basis.map(Math.abs)), los = b.aan.length ? 'ongeveer ' : '', rond = n => nl(b.aan.length ? Math.round(n / 50) * 50 : n);
    const over = doel.filter(x => x > grens).length, kort = doel.filter(x => x < -grens).length;
    zet(P('kort'), html`<b>${los}${rond(kort)} uur</b> stroom te kort`); zet(P('over'), html`<b>${los}${rond(over)} uur</b> stroom over`);
    doek.setAttribute('aria-label', `Elk uur van 2050: ${los}${rond(kort)} uur stroom te kort en ${los}${rond(over)} uur stroom over`);
    cancelAnimationFrame(loopt); nu = Float32Array.from(van);
    const stap = t => {
      const q = rustig() ? 1 : Math.min(1, Math.max(0, t - begin) / 450), e = 1 - (1 - q) ** 3;
      for (let i = 0; i < UREN; i++) nu[i] = van[i] + (doel[i] - van[i]) * e;
      $('figcaption i', el).style.background = tekenJaar(doek, nu, vol, NACHTKLEUR);
      if (q < 1) loopt = requestAnimationFrame(stap);
    };
    stap(begin);
  }

  /* ---------- cijfers en knoppen ---------- */
  const meter = ([naam, [soort, c, f, e, n]]) => {
    const w = b.w(c), nul = b.d.w(c), top = Math.max(nul * 1.6, w), stil = b.klein(c);
    return html`<div class="${soort}"><dt>${naam}</dt><dd><b>${nl(w * f, n)}</b> ${e}<span class="${stil ? 'niets' : ''}">${b.aan.length ? teken(b.pct(c)) : ''}</span><i aria-hidden="true"><i style="width:${(w / top * 100).toFixed(1)}%"></i><u style="left:${(nul / top * 100).toFixed(1)}%"></u></i></dd></div>`;
  };
  function acties() {
    const n = b.aan.length, hier = P('acties').contains(document.activeElement);
    zet(P('acties'), html`${b.bezig ? html`<button type="button" class="knop bezig" aria-disabled="true">Het ETM rekent je scenario door</button>`
      : !n ? html`<button type="button" class="knop" data-doe="voorbeeld">Probeer een voorbeeld</button><a class="knop stil2" href="${b.etmAdres}" rel="noopener">Open het landelijke scenario in het ETM ${icoon('uit')}</a>`
      : b.precies ? html`<a class="knop" href="${b.etmAdres}" rel="noopener">Open jouw scenario in het ETM ${icoon('uit')}</a>` : html`<button type="button" class="knop" data-doe="reken">${b.schatting ? 'Reken precies door in het ETM' : 'Zet dit scenario in het ETM'}</button>`}
      ${verder ? html`<a class="knop stil2" href="${b.adres}">Bekijk alle ${b.d.knoppen.length} keuzes ${icoon('pijl')}</a>` : ''}
      ${n && !b.bezig ? html`${verder ? '' : html`<button type="button" class="knop stil2" data-doe="neem">Neem over in het energiebeeld</button>`}<button type="button" class="knop stil2" data-doe="deel">Deel</button><button type="button" class="jpleeg" data-doe="leeg">Begin opnieuw</button>` : ''}`);
    if (hier) $('.knop', P('acties'))?.focus();
  }
  function melding() {
    const n = b.aan.length;
    zet(P('melding'), b.melding || eigen || (!n ? 'Zet een keuze aan en je ziet hier meteen wat er verandert.'
      : b.precies ? `Dit zijn de cijfers uit het ETM zelf${n > 1 ? '; alleen het jaarbeeld is nog een schatting' : ''}. Je scenario staat ongeveer twee weken in het ETM.`
      : `${b.schatting ? 'Vanaf drie keuzes telt de site losse berekeningen op. Vooral de pieken op het net zijn dan een schatting; het ETM rekent ze precies uit. ' : ''}Doorrekenen duurt hooguit een halve minuut. Je keuzes gaan naar Quintel, de maker van het ETM, en komen daar in een openbare kopie van het scenario. Er gaat verder niets mee.`));
  }
  function alles() { zet(P('staat'), staat(b)); if (zin) zet(P('zin'), oordeel(b)); if (meters) zet(P('meters'), html`${METERS.map(meter)}`); acties(); melding(); jaarbeeld(); }

  async function neem() {
    const soort = Object.fromEntries((await json('etm/schuifjes')).map(x => [x.id, x.soort])), a = new Aannames(), over = [], niet = [];
    for (const id of b.aan) {
      const k = b.d.knop(id), mag = k.schuif.filter(([s]) => soort[s] !== 'landelijk');
      for (const [s, , , wordt] of mag) { a.zet(s, { keuze: 'eigen', w2050: wordt, tekst: a.van(s)?.tekst || k.naam }); over.push(s); }
      if (!mag.length) niet.push(`‘${k.naam}’`);
    }
    eigen = html`${over.length ? html`${over.length === 1 ? 'Eén uitgangspunt staat' : `${over.length} uitgangspunten staan`} nu in het scenario ${SCENARIO[a.actief][0].toLowerCase()}. <a href="#vooruit/uitgangspunten">Bekijk en onderbouw ze</a>.` : ''}${niet.length ? ` ${opsom(niet)} ${niet.length > 1 ? 'gaan' : 'gaat'} niet mee: die aanname is voor elk energiebeeld gelijk.` : ''}`;
    melding(); eigen = '';
  }
  async function deel() {
    const link = location.href.split('#')[0] + b.adres;
    try { await navigator.clipboard.writeText(link); eigen = 'De link is gekopieerd. Wie hem opent, ziet dezelfde keuzes.'; } catch { eigen = html`Kopieer deze link: <span class="jplink">${link}</span>`; }
    melding(); eigen = '';
  }
  const DOE = { voorbeeld: () => b.kies(VOORBEELD), leeg: () => b.kies([]), reken: () => b.reken(), neem, deel };
  el.addEventListener('click', e => DOE[e.target.closest('[data-doe]')?.dataset.doe]?.());

  const stop = b.volg(alles); alles();
  knopsaldi().then(p => { per = p; basis = p(0); vol = volKleur(basis); if (el.isConnected) jaarbeeld(); });
  return () => { stop(); cancelAnimationFrame(loopt); };
}

/** De korte versie op de hoofdpagina: zes keuzes naast het paneel. Laadt pas als de bezoeker in de buurt komt. */
export function bouwkort(el) {
  let weg = null;
  const stil = bijna(el, async () => {
    const b = await bouwer(); if (!el.isConnected) return;
    const lijst = $('.bkeuzes', el);
    zet(lijst, html`${KORT.map(id => html`<li>${schakelaar(b, id)}<span>${keuzeicoon(b.d.knop(id))}${b.d.knop(id).naam}</span></li>`)}`);
    lijst.addEventListener('click', e => { const li = e.target.closest('li'); if (li) b.wissel($('[data-zet]', li).dataset.zet); });
    const zetten = () => {
      $$('[data-zet]', lijst).forEach(x => x.setAttribute('aria-checked', b.heeft(x.dataset.zet)));
      zet($('.bmini', el), mini(b));
    };
    zetten();
    const stop = b.volg(zetten), klaar = paneel($('.jaarpaneel', el), b, { meters: true, verder: true });
    weg = () => { stop(); klaar(); };
  });
  return () => { stil(); weg?.(); };
}
