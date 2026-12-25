/**
 * Verkennen: één kaart en één keuze, die je op twee manieren bekijkt. Per thema zie je alle gebieden naast elkaar,
 * per gebied alle thema's onder elkaar. Alles wat je kiest staat in het adres, zodat een link altijd hetzelfde laat zien.
 */
import { html, ruw, zet, $, $$, nl, icoon, soort, opsom } from '../kern/basis.js';
import { json, profiel } from '../kern/data.js';
import { laadModel } from '../kern/model.js';
import { DAGEN } from '../kern/samen.js';
import { balken, strook, stapel, dagprofiel } from '../kern/grafiek.js';
import { Kaart } from '../kaart/kaart.js';
import { LAAG, teken } from '../kaart/lagen.js';
import { uitlegAan } from '../kaart/uitleg.js';
import { uitgelicht } from '../kaart/opgavenkaart.js';
import { THEMAS, THEMA, STATUS_KORT, hoofdcijfer } from '../inhoud/themas.js';
import { signalen, GROEPEN } from '../inhoud/signalen.js';
import { soortnaam, samenvatting, naast, kernfeiten } from '../inhoud/gebied.js';
import { claimlijst, claimtabel } from '../inhoud/claims.js';
import { effectblok, parenblok, parenlijst, themaEffect } from '../inhoud/effecten.js';
import { gids } from '../inhoud/gids.js';
import { bronregel } from './bronnen.js';
import { belangen } from '../inhoud/belangen.js';
import { visieblok, regelblok, stikstofblok } from '../inhoud/beleid.js';
import { soortKeuze, metSoorten } from '../inhoud/bedrijfsoort.js';

const MEERVOUD = { gemeente: 'Gemeenten', wijk: 'Wijken', buurt: 'Buurten', cluster: 'Energieclusters' };
const KLASSEKLEUR = { naf: ['var(--s0)', 'var(--s1)', 'var(--s2)', 'var(--s3)'], pbl: ['var(--k1)', 'var(--k2)', 'var(--k3)', 'var(--k4)'] };
const kleurenVan = k => k.startsWith('pbl') ? KLASSEKLEUR.pbl : KLASSEKLEUR.naf;

/** Een rij of een kolom uit het raster van thema's en gebieden: het teken op de wisselknop. */
const raster = rij => html`<svg class="raster" viewBox="0 0 20 20" aria-hidden="true">${[0, 1, 2].flatMap(y => [0, 1, 2].map(x => html`<rect x="${1.5 + x * 6}" y="${1.5 + y * 6}" width="5" height="5" rx="1" class="${(rij ? y : x) === 1 ? 'aan' : ''}"/>`))}</svg>`;

export function adres({ ingang, thema, gebied = 'drenthe', kolom, dag, zaak }) {
  const q = [];
  if (ingang === 'thema') { if (gebied !== 'drenthe') q.push('g=' + gebied); } else if (thema) q.push('t=' + thema);
  if (kolom) q.push('k=' + kolom);
  if (dag) q.push('dag=' + dag);
  if (zaak) q.push('z=' + zaak);
  return `#${ingang}/${ingang === 'thema' ? thema : gebied}${q.length ? '?' + q.join('&') : ''}`;
}

export async function toon(el, r) {
  zet(el, html`<div class="verken"><div class="paneel"><div class="stuur"></div><div class="blad" data-kolom aria-live="off"></div></div><div class="kaartvak"></div></div>`);
  const m = await laadModel(), [ibis] = await Promise.all([json('ibis').then(d => d.t).catch(() => []), r.q.k?.startsWith('sec-') && metSoorten(m)]);
  if (!el.isConnected) return () => {};
  const lagen = new Set(), blad = $('.blad', el), stuur = $('.stuur', el);
  let s = null, beurt = 0;
  const kaart = new Kaart($('.kaartvak', el), m, i => { location.hash = adres({ ...s, gebied: m.gebieden[i].id, kolom: s.eigen }); },
    dag => { location.hash = adres({ ...s, kolom: s.eigen, dag, zaak: null }); });
  // Alles loslaten: de gekozen claim, de gekozen situatie en de soorten die uit stonden.
  kaart.opLos = () => { sluit(); if (s.zaak) location.hash = adres({ ...s, kolom: s.eigen, zaak: null }); };

  const sluit = uitlegAan(kaart, $('.kaartvak', el), m, b => {
    const doel = b < 0 ? null : m.gebieden[kaart.doel(b)]; if (!doel) return [];
    return [...doel.i !== s.i ? [[adres({ ingang: 'thema', thema: s.thema, gebied: doel.id }), `Alle ruimteclaims in ${doel.naam}`]] : [], [adres({ ingang: 'gebied', gebied: doel.id }), `Energie in ${doel.naam}`]];
  });
  const toets = e => { if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return; if (!sluit() && s?.zaak) kaart.opLos(); }; addEventListener('keydown', toets);

  /** Tekent de situaties in dit gebied en laat op de kaart alleen de gekozen situatie zien. */
  async function zaakAan(m, s, geldig) {
    const vak = $('[data-laat=belangen]', blad), focus = document.activeElement?.dataset?.f;
    try {
      const { nu, beeld } = await belangen(m, s.i, s.zaak, zaak => adres({ ...s, kolom: s.eigen, zaak }));
      if (!geldig()) return;
      zet(vak, beeld); kaart.zaak(nu);
      if (focus?.startsWith('z-')) $(`[data-f="${CSS.escape(focus)}"]`, vak)?.focus({ preventScroll: true });
    } catch (e) { console.error(e); if (geldig()) zet(vak, html`<p class="stil">Dit deel laadt niet. Vernieuw de pagina.</p>`); }
  }

  function werkBij(r) {
    if (r.q.k?.startsWith('sec-') && !m.kolommen[r.q.k]) { metSoorten(m).then(() => werkBij(r)); return; }
    const g = m.vind(r.gebied), t = r.thema ? THEMA[r.thema] : null, eigen = m.kolommen[r.q.k] ? r.q.k : null;
    const nieuw = { ingang: r.ingang, thema: t?.id, gebied: g.id, i: g.i, eigen, kolom: eigen || t?.kolommen[0] || 'paf', claims: r.ingang === 'thema' && !!t?.claims && !eigen, dag: DAGEN[r.q.dag] ? r.q.dag : null, zaak: null }, oud = s;
    if (nieuw.claims && !nieuw.dag) nieuw.zaak = r.q.z || null;
    s = nieuw; const mijn = ++beurt, sprong = !oud || oud.ingang !== s.ingang || oud.gebied !== s.gebied || (s.ingang === 'thema' && oud.thema !== s.thema);
    if (oud?.thema !== s.thema || oud?.claims !== s.claims) { lagen.clear(); for (const l of s.ingang === 'thema' && !s.claims && t.aan || []) lagen.add(l); }
    uitgelicht.id = null; sluit();
    // Alleen een andere situatie: de rest van de pagina blijft staan zoals hij is.
    if (oud && ['ingang', 'thema', 'gebied', 'kolom', 'claims', 'dag'].every(k => oud[k] === s[k]) && $('[data-laat=belangen]', blad)) { zaakAan(m, s, () => mijn === beurt); return; }
    const focus = document.activeElement?.dataset?.f, ctx = { m, s, lagen, t, ibis, kaart,
      // Een ander gebied kiezen laat de dag doorspelen; een ander cijfer kiezen stopt hem, want dat komt dan op de kaart.
      link: d => adres({ ingang: s.ingang, thema: s.thema, gebied: s.gebied, kolom: s.eigen, dag: 'kolom' in d ? null : s.dag, ...d }) };
    document.title = `${s.ingang === 'thema' ? t.naam + (g.i ? ' in ' + g.naam : '') : g.naam} · Energiebeeld Drenthe`;
    zet(stuur, besturing(ctx));
    zet(blad, s.ingang === 'thema' ? themablad(ctx) : gebiedsblad(ctx));
    $('.gebiedskeuze', stuur).addEventListener('change', e => { location.hash = e.target.value[0] === '#' ? e.target.value : ctx.link({ gebied: e.target.value }); });
    naladen(ctx, blad, () => mijn === beurt);
    if (s.claims) zaakAan(m, s, () => mijn === beurt); else kaart.zaak(null);
    kaart.zet({ kolom: s.kolom, ramp: t?.ramp || 'vraag', claims: s.claims, gebied: g.i, lagen: [...lagen], dag: s.dag });
    if (sprong && oud) { const top = $('.paneel', el).getBoundingClientRect().top + scrollY - parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--kop')); if (scrollY > top) scrollTo(0, top); }
    if (focus) $(`[data-f="${CSS.escape(focus)}"]`, el)?.focus({ preventScroll: true });
  }
  blad.addEventListener('click', e => {
    const l = e.target.closest('[data-laag]');
    if (l) { const k = l.dataset.laag; lagen.has(k) ? lagen.delete(k) : lagen.add(k); $$(`[data-laag="${k}"]`, blad).forEach(b => b.setAttribute('aria-pressed', lagen.has(k))); kaart.zet({ lagen: [...lagen] }); }
    if (e.target.closest('[data-naarkaart]')) scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });   // op een telefoon staat de kaart bovenaan
    const p = e.target.closest('[data-paar]'); if (p) { $$('[data-paar]', blad).forEach(b => b.setAttribute('aria-pressed', b === p)); zet($('.paren', blad), parenlijst(p.dataset.paar)); }
    const meer = e.target.closest('[data-meer]'); if (meer) { meer.previousElementSibling.classList.remove('kort'); meer.remove(); }
  });
  blad.addEventListener('change', e => { if (e.target.matches('[data-soortbedrijf]')) location.hash = adres({ ...s, thema: 'werken', kolom: e.target.value || null, dag: null }); });
  // Een opgave openklappen licht hem op de kaart uit.
  blad.addEventListener('toggle', e => {
    const id = e.target.dataset?.opgave; if (!id) return;
    if (e.target.open) uitgelicht.id = id; else if (uitgelicht.id === id) uitgelicht.id = null; else return;
    if (e.target.open && !s.claims && !lagen.has('opgaven')) { lagen.add('opgaven'); $$('[data-laag="opgaven"]', blad).forEach(b => b.setAttribute('aria-pressed', true)); }
    kaart.zet({ lagen: [...lagen] });
  }, true);
  werkBij(r);
  return { werkBij, weg: () => { removeEventListener('keydown', toets); kaart.weg(); } };
}

/* ---------- keuze bovenaan ---------- */
function besturing({ m, s, link, ibis }) {
  const thema = s.thema || THEMAS[0].id;
  return html`<div class="wissel" role="group" aria-label="Bekijk per thema of per gebied">
      <a data-f="thema" href="${adres({ ingang: 'thema', thema, gebied: s.gebied, kolom: s.eigen })}" ${s.ingang === 'thema' ? html`aria-current="true"` : ''}>${raster(true)}Per thema</a>
      <a data-f="gebied" href="${adres({ ingang: 'gebied', thema: s.thema, gebied: s.gebied, kolom: s.eigen })}" ${s.ingang === 'gebied' ? html`aria-current="true"` : ''}>${raster(false)}Per gebied</a></div>
    ${gebiedskeuze(m, s, ibis)}
    ${s.ingang === 'thema' ? html`<nav class="themakeuze" aria-label="Thema's">${THEMAS.map(t => html`<a data-f="t-${t.id}" href="${link({ thema: t.id, kolom: null })}" ${t.id === s.thema ? html`aria-current="page"` : ''}>${icoon(t.icoon)}<span>${t.naam}</span></a>`)}</nav>` : ''}`;
}

/** De gemeente staat altijd in beeld als keuzeveld; daaronder pas een wijk of buurt. */
function gebiedskeuze(m, s, ibis) {
  const opNaam = l => [...l].sort((a, b) => m.gebieden[a].naam.localeCompare(m.gebieden[b].naam, 'nl')), gem = s.i ? m.gemeenteVan(s.i) : null, g = m.gebieden[s.i], opties = (l, nu) => opNaam(l).map(j => html`<option value="${m.gebieden[j].id}" ${j === nu ? html`selected` : ''}>${m.gebieden[j].naam}</option>`);
  const wijk = g.soort === 'wijk' ? s.i : g.soort === 'buurt' ? g.ouder : null, wijken = gem == null ? [] : m.gebieden[gem].kinderen, buurten = wijk == null ? [] : m.gebieden[wijk].kinderen;
  const veld = (f, naam, alles, l, nu) => html`<label class="${f}"><span>${naam}</span><select data-f="${f}"><option value="${alles[0]}">${alles[1]}</option>${opties(l, nu)}</select></label>`;
  return html`<div class="gebiedskeuze">${icoon('gebied')}${veld('kies-gem', 'Gemeente', ['drenthe', 'Heel Drenthe'], m.gemeenten, gem)}
    ${wijken.length ? veld('kies-wijk', 'Wijk', [m.gebieden[gem].id, 'Alle wijken'], wijken, wijk) : ''}${buurten.length > 1 ? veld('kies-buurt', 'Buurt', [m.gebieden[wijk].id, 'Alle buurten'], buurten, g.soort === 'buurt' ? s.i : null) : ''}
    ${terreinkeuze(ibis, gem == null ? null : m.gebieden[gem].naam)}${g.soort === 'cluster' ? html`<p>Gekozen: energiecluster ${g.naam}</p>` : ''}</div>`;
}

/** Een bedrijventerrein is geen gebied met cijfers per thema, maar heeft een eigen pagina. */
function terreinkeuze(ibis, gem) {
  const l = ibis.filter(x => !gem || x.gem === gem).sort((a, b) => a.n.localeCompare(b.n, 'nl')); if (!l.length) return '';
  const optie = x => html`<option value="#terrein/${x.id}">${x.n}</option>`, per = [...new Set(l.map(x => x.gem))].sort((a, b) => a.localeCompare(b, 'nl'));
  return html`<label class="kies-ter"><span>Bedrijventerrein</span><select data-f="kies-ter"><option value="">Kies uit ${l.length === 1 ? 'één terrein' : `${l.length} terreinen`}${gem ? ` in ${gem}` : ''}</option>${gem ? l.map(optie) : per.map(g => html`<optgroup label="${g}">${l.filter(x => x.gem === g).map(optie)}</optgroup>`)}</select></label>`;
}

/* ---------- per thema ---------- */
/** Een deel dat dicht staat tot iemand meer wil weten. De titel komt uit de eerste kop van de inhoud zodra die er is. */
const vouw = (naam, open = false) => html`<details class="vouw" data-laat="${naam}" ${open ? html`open` : ''} hidden><summary></summary><div></div></details>`;

function themablad(c) {
  const { m, s, t } = c;
  if (s.claims) return html`<header class="bladkop"><h1>${t.vraag}</h1><div class="antwoord">${ruw(t.kort)}</div></header>
    <section data-laat="belangen"><p class="stil">Even geduld</p></section><section data-laat="gids"></section>
    <section class="vouwen"><h2 class="tussenkop">Meer over ruimte${s.i ? ` in ${m.gebieden[s.i].naam}` : ''}</h2>
      <details class="vouw"><summary>Hoeveel ruimte vraagt elke soort?</summary><div>${claimlijst(m, s.i)}${claimtabel(c)}</div></details>
      ${vouw('extra')}${vouw('visies')}${vouw('regels')}${vouw('stikstof')}${vouw('effect')}<details class="vouw"><summary>Kleur de kaart naar een cijfer</summary><div>${opDeKaart(c)}</div></details>${vouw('straks')}${vervolg(c)}</section>`;
  return html`<header class="bladkop"><h1>${t.vraag}</h1></header>
    <div class="antwoord kortom">${t.antwoord(m, s.i)}</div>${t.id === 'werken' ? soortKeuze(m, s.kolom) : ''}<section data-laat="gids"></section>
    ${opDeKaart(c)}${rij(c)}
    ${t.id === 'flex' ? html`<section data-laat="overenweer"></section>` : ''}
    <section class="vouwen"><h2 class="tussenkop">Meer over ${t.naam.toLowerCase()}</h2>${vouw('extra', t.id === 'werken')}${vouw('grafiek')}${vouw('visies')}${vouw('regels')}${vouw('effect')}${vouw('straks')}${vervolg(c)}</section>
    <nav class="verder" aria-label="Verder"><a href="${adres({ ingang: 'thema', thema: 'ruimte', gebied: s.gebied })}"><span>Terug naar</span><b>Alle belangen op de kaart</b>${icoon('pijl')}</a>
      <a href="${adres({ ingang: 'gebied', gebied: s.gebied, thema: s.thema })}"><span>Alle thema's in</span><b>${m.gebieden[s.i].naam}</b>${icoon('pijl')}</a></nav>`;
}

/** Keuze van het cijfer op de kaart en de extra lagen, met de waarde voor het gekozen gebied. */
function opDeKaart(c) {
  const { m, s, t, link, lagen } = c, k = m.kolommen[s.kolom], j = m.metWaarde(s.kolom, s.i), v = m.waarde(s.kolom, j), eigen = j === s.i;
  const bij = s.claims ? t.claimlagen : t.lagen, al = s.claims ? ['opgaven', 'natuur', 'grondwater', 'projecten', 'woningbouw', 'terreinen', 'zonneparken'] : [], ander = Object.keys(LAAG).filter(l => !bij.includes(l) && !al.includes(l)), knop = l => html`<button type="button" data-laag="${l}" aria-pressed="${String(lagen.has(l))}">${teken(l)}${LAAG[l].naam}</button>`;
  return html`<section class="opkaart"><h2 class="tussenkop">Op de kaart</h2>
    <div class="keuzes" role="group" aria-label="Wat de kaart laat zien">${t.claims ? html`<a data-f="k-claims" href="${link({ thema: t.id, kolom: null })}" ${s.claims ? html`aria-current="true"` : ''}>Alle ruimteclaims</a>` : ''}${t.kolommen.map(x => html`<a data-f="k-${x}" href="${link({ thema: t.id, kolom: x })}" ${x === s.kolom && !s.claims ? html`aria-current="true"` : ''}>${m.kolommen[x].naam}</a>`)}</div>
    ${s.claims ? '' : html`<div class="waarde">${v == null ? html`<p class="stil">Voor ${m.gebieden[s.i].naam} is dit cijfer niet bekend.</p>` : k.klassen ? html`<p class="klein stil">${s.kolom.startsWith('pbl') ? 'Aandeel van de woningen' : 'Aandeel van de huishoudens'} in ${m.gebieden[s.i].naam}</p>${verdeeld(m, s.i, s.kolom)}`
      : html`<p><b class="getal">${m.tekst(s.kolom, v)}</b> <span class="stil">${eigen ? '' : `in ${m.gebieden[j].naam} als geheel. `}${naast(m, s.kolom, j)}</span></p>${m.isSom(s.kolom) || !eigen ? '' : html`${strook(m.gelijken(j).filter(x => x !== j).map(x => m.waarde(s.kolom, x)), v, m.waarde(s.kolom, 0), { kleur: t.kleur, eenheid: k.eenheid, naam: m.gebieden[j].naam })}<p class="klein stiller strookuitleg">Stip: ${m.gebieden[j].naam}. ${j ? 'Dikke streep: Drenthe. ' : ''}Dunne streepjes: ${j ? 'andere ' : ''}${MEERVOUD[m.gebieden[m.gelijken(j)[0]].soort].toLowerCase()}${m.gebieden[j].soort === 'wijk' || m.gebieden[j].soort === 'buurt' ? ' in deze gemeente' : ''}.</p>`}`}
      ${bronregel(k.ook ? [k.bron, k.ook] : k.bron, k.jaar)}</div>`}
    <div class="lagenkeuze" role="group" aria-label="Extra lagen op de kaart"><span>Ook tonen</span>${bij.map(knop)}<details><summary>Andere lagen</summary><div>${ander.map(knop)}</div></details></div></section>`;
}
function tel(m, i, k) {
  const t = [0, 0, 0, 0], w = k.startsWith('pbl') ? 'won' : 'hh';
  for (const b of m.gebieden[i].leden) { const j = m.eerste + b, v = m.waarde(k, j); if (v != null) t[v] += m.waarde(w, j) || 0; }
  return t;
}
const verdeeld = (m, i, k) => { const t = tel(m, i, k), kl = kleurenVan(k); return stapel(m.kolommen[k].klassen.map((naam, x) => ({ naam, v: t[x], kleur: kl[x] }))); };

/** Alle wijken van de gemeente, voor een cijfer dat er niet per buurt is. */
function wijkrij({ m, s, t, link }, nu) {
  const r = m.gelijken(nu).map(j => ({ naam: m.gebieden[j].naam, v: m.waarde(s.kolom, j), link: link({ thema: t.id, gebied: m.gebieden[j].id }), nu: j === nu })).filter(x => x.v != null).sort((a, b) => b.v - a.v);
  return r.length ? html`<section><h2 class="tussenkop">Wijken in ${m.gebieden[m.gemeenteVan(nu)].naam}</h2><p class="klein stil">Dit cijfer is er per wijk, niet per buurt.</p>${balken(r.map(x => ({ ...x, tekst: m.tekst(s.kolom, x.v, true) })), { kleur: t.kleur })}</section>` : '';
}

/** Alle deelgebieden naast elkaar voor het gekozen cijfer. */
function rij(c) {
  const { m, s, t, link } = c, k = m.kolommen[s.kolom], soort = m.gebieden[s.i].soort, grof = k.niveau === 'gemeente' && s.i;
  if (k.niveau === 'wijk' && ['wijk', 'buurt'].includes(soort)) return wijkrij(c, soort === 'wijk' ? s.i : m.gebieden[s.i].ouder);
  const eind = !m.gebieden[s.i].kinderen.length;
  const lijst = grof ? m.gemeenten : eind ? m.gelijken(s.i) : m.onder(s.i), van = grof ? 'Drenthe' : eind ? m.gebieden[m.gemeenteVan(s.i)].naam : m.gebieden[s.i].naam, nu = grof ? m.gemeenteVan(s.i) : s.i;
  const titel = `${MEERVOUD[m.gebieden[lijst[0]].soort]}${van === 'Drenthe' ? '' : ' in ' + van}`, naar = j => link({ thema: t.id, gebied: m.gebieden[j].id });
  if (k.klassen) {
    const kl = kleurenVan(s.kolom);
    return html`<section><h2 class="tussenkop">${titel}</h2><ol class="verdelingen${lijst.length > 14 ? ' kort' : ''}">${lijst.map(j => ({ j, t: tel(m, j, s.kolom) })).sort((a, b) => m.gebieden[a.j].naam.localeCompare(m.gebieden[b.j].naam, 'nl')).map(({ j, t: q }) => { const som = q.reduce((a, b) => a + b, 0); return html`<li class="${j === nu ? 'nu' : ''}"><a href="${naar(j)}">${m.gebieden[j].naam}</a><span class="stapel" role="img" aria-label="${som ? opsom(q.map((v, x) => v ? `${k.klassen[x]} ${nl(v / som * 100)}%` : '').filter(Boolean)) : 'niet bekend'}">${q.map((v, x) => v ? html`<i style="flex:${v} 1 0;background:${kl[x]}"></i>` : '')}</span></li>`; })}</ol>${lijst.length > 14 ? html`<button type="button" class="meer" data-meer>Toon alle ${lijst.length}</button>` : ''}</section>`;
  }
  const r = lijst.map(j => ({ naam: m.gebieden[j].naam, v: m.waarde(s.kolom, j), link: naar(j), nu: j === nu })).sort((a, b) => (b.v ?? -1) - (a.v ?? -1)), bekend = r.filter(x => x.v != null);
  if (!bekend.length) return '';
  return html`<section><h2 class="tussenkop">${titel}</h2>${grof ? html`<p class="klein stil">Dit cijfer is er alleen per gemeente.</p>` : ''}<div class="${bekend.length > 14 ? 'kort' : ''}">${balken(bekend.map(x => ({ ...x, naam: x.naam, tekst: m.tekst(s.kolom, x.v, true) })), { kleur: t.kleur })}</div>${bekend.length > 14 ? html`<button type="button" class="meer" data-meer>Toon alle ${bekend.length}</button>` : ''}${r.length > bekend.length ? html`<p class="klein stiller">Niet bekend voor ${r.length - bekend.length} van de ${r.length}.</p>` : ''}</section>`;
}

function vervolg({ m, s, t }) {
  return html`<details class="vouw"><summary>Vragen voor de gebiedsuitwerking</summary><div><ul class="vragen">${t.uitwerking.map(x => html`<li>${x}</li>`)}</ul></div></details>
    <details class="vouw"><summary>Wat deze cijfers niet laten zien</summary><div><ul class="vragen mist">${t.onbekend.map(x => html`<li>${x}</li>`)}</ul></div></details>
    ${t.verdiep.length ? html`<details class="vouw"><summary>Verdieping</summary><div><ul class="linklijst">${t.verdiep.map(([r, n]) => html`<li><a href="${r[0] === '#' ? r : 'verdieping/#' + r}">${n}</a></li>`)}</ul></div></details>` : ''}`;
}

/* ---------- per gebied ---------- */
/** De uitgebreide pagina's, met dit gebied alvast gekozen. */
function dieper({ m, s }) {
  let g = m.gebieden[s.i];
  if (g.sleutel.endsWith('|x')) g = m.gebieden[g.ouder]; // buurt zonder metingen: dan de wijk
  const naam = m.gebieden[m.gemeenteVan(s.i)]?.naam, met = (pagina, sleutel) => `${pagina}?g=${encodeURIComponent(sleutel)}`;
  const l = naam
    ? [[met('gebied', g.sleutel), `Dagprofiel, pieken en netbelasting van ${g.naam}`], [met('energiebeeld', naam), `Kaart met koppelkansen en projecten in ${naam}`], [met('woningbouw', naam), `Woningbouwplannen in ${naam}`],
      [met('bedrijven', naam), `Bedrijventerreinen in ${naam}`], [met('laden', naam), `Laden van vracht- en bestelauto’s in ${naam}`], ['#vooruit/uitgangspunten?naar=basis', 'Startcijfers van het Energietransitiemodel naast de metingen']]
    : [['vergelijken', 'Alle gemeenten, wijken en buurten vergelijken'], ['energiebeeld', 'Kaart met koppelkansen, projecten en planning'], ['tijdlijn', 'Een jaar elektriciteit per kwartier'], ['net', 'Netcapaciteit en wachtrij per voedingsgebied'], ['#vooruit', 'Vooruitkijken naar 2040 en 2050'], ['#vooruit/uitgangspunten?naar=basis', 'Startcijfers van het Energietransitiemodel naast de metingen']];
  if (naam === 'Coevorden') l.unshift(['#zonnepark', 'Voorbeeld: van zonnepark naar bedrijventerrein, van middag tot nacht']);
  return html`<section><h2 class="tussenkop">Meer detail</h2><ul class="linklijst">${l.map(([r, n]) => html`<li><a href="${r[0] === '#' ? r : 'verdieping/#' + r}">${n}</a></li>`)}</ul></section>`;
}
function gebiedsblad(c) {
  const { m, s } = c, g = m.gebieden[s.i], kind = m.onder(s.i);
  return html`<header class="bladkop"><p class="stil middel">${soortnaam(m, s.i)}</p><h1>${g.naam}</h1></header>
    <dl class="feiten">${kernfeiten(m, s.i).map(([a, b]) => html`<div><dt>${a}</dt><dd class="getal">${b}</dd></div>`)}</dl>
    <div class="antwoord">${samenvatting(m, s.i)}</div><section data-laat="gids"></section>
    <section data-laat="effect"></section><section data-laat="dag"></section><section data-laat="overenweer"></section>
    <section><h2 class="tussenkop">Acht thema's</h2><ul class="themarijen">${THEMAS.map(t => themarij(c, t))}</ul></section>
    ${kind.length ? html`<section><h2 class="tussenkop">${MEERVOUD[m.gebieden[kind[0]].soort]} naast elkaar</h2>${matrix(c, kind)}</section>` : ''}
    <section data-laat="signalen"><h2 class="tussenkop">Wat valt op</h2><p class="stil">Even geduld</p></section>
    <section class="vouwen"><h2 class="tussenkop">Beleid</h2>${vouw('visies')}${vouw('stikstof')}</section>
    ${dieper(c)}
    <a class="stap" href="#uitwerken/${s.gebied}">${s.i ? html`<span><b>Bereid de gebiedsuitwerking voor</b><span>Alle cijfers, knelpunten, kansen en open vragen van ${g.naam} in één dossier, met ruimte voor eigen notities.</span></span>` : html`<span><b>Lees het energiebeeld in opbouw</b><span>Per hoofdstuk uit de landelijke handreiking wat er al ligt, wat nog nodig is en wie dat kan leveren.</span></span>`}${icoon('pijl')}</a>`;
}

/** Eén thema als rij met kerncijfer; open toont hij hetzelfde als de themapagina, maar dan voor dit gebied. */
function themarij(c, t) {
  const { m, s, link } = c, open = s.thema === t.id, k = hoofdcijfer(m, t, [s.i]), v = m.waarde(k, s.i), K = m.kolommen[k];
  const beeld = v == null ? html`<span class="stiller klein">niet bekend</span>` : K.klassen ? html`<span class="klein"><span class="stip s${v}"></span>${STATUS_KORT[v]}</span>` : html`<b>${m.tekst(k, v, true)}</b>`;
  return html`<li class="${open ? 'open' : ''}" style="--k:${t.kleur}"><a data-f="r-${t.id}" class="rijkop" href="${link({ thema: open ? null : t.id, kolom: null })}" aria-expanded="${open}">${icoon(t.icoon)}<span class="rijnaam"><b>${t.naam}</b><span>${K.naam}</span></span><span class="rijwaarde">${beeld}${v != null && !K.klassen && s.i ? html`<span class="klein stiller">${naast(m, k, s.i)}</span>` : ''}</span><i class="pijltje" aria-hidden="true"></i></a>
    ${open ? html`<div class="rijinhoud"><div class="antwoord">${t.antwoord(m, s.i)}</div>${opDeKaart(c)}<section data-laat="grafiek"></section><section data-laat="extra"></section>${vervolg(c)}<p><a href="${adres({ ingang: 'thema', thema: t.id, gebied: s.gebied, kolom: s.eigen })}">Vergelijk ${t.naam.toLowerCase()} met andere gebieden</a></p></div>` : ''}</li>`;
}

/** Thema's maal gebieden: een rij brengt je naar een gebied, een kolom naar een thema. */
function matrix({ m, s }, lijst) {
  const kol = THEMAS.map(t => ({ t, k: hoofdcijfer(m, t, lijst) }));
  const rang = new Map(kol.map(({ t, k }) => { const w = lijst.map(j => m.waarde(k, j)).filter(v => v != null).sort((a, b) => a - b); return [t.id, v => w.length < 2 ? 0 : w.filter(x => x < v).length / (w.length - 1)]; }));
  const kortgetal = (v, k) => nl(v, v && v < 10 && m.kolommen[k].d ? 1 : 0);
  const cel = ({ t, k }, j) => { const v = m.waarde(k, j), kl = m.kolommen[k].klassen; return html`<td style="${v == null || kl ? '' : `background:color-mix(in srgb,${t.kleur} ${(5 + rang.get(t.id)(v) * 42).toFixed(0)}%,transparent)`}"><a tabindex="-1" href="${adres({ ingang: 'gebied', gebied: m.gebieden[j].id, thema: t.id })}" title="${m.gebieden[j].naam}, ${m.kolommen[k].naam}: ${m.tekst(k, v)}">${v == null ? '–' : kl ? html`<span class="stip s${v}"></span><span class="vh">${kl[v]}</span>` : kortgetal(v, k)}</a></td>`; };
  const kop = k => html`${m.kolommen[k].naam}${m.kolommen[k].eenheid ? html`<small>${m.kolommen[k].eenheid}</small>` : ''}`;
  return html`<p class="klein stil">Elke kolom is het belangrijkste cijfer van een thema. Hoe voller de kleur, hoe hoger het cijfer in deze lijst. Dat is geen oordeel. Kies een kolom of een cijfer om door te klikken.</p>
    <div class="schuif" tabindex="0" role="region" aria-label="${MEERVOUD[m.gebieden[lijst[0]].soort]} naast elkaar"><table class="matrix breed"><thead><tr><td></td>${kol.map(({ t, k }) => html`<th scope="col"><a href="${adres({ ingang: 'thema', thema: t.id, gebied: s.gebied })}">${icoon(t.icoon)}${kop(k)}</a></th>`)}</tr></thead>
    <tbody>${[...lijst].sort((a, b) => m.gebieden[a].naam.localeCompare(m.gebieden[b].naam, 'nl')).map(j => html`<tr><th scope="row"><a href="${adres({ ingang: 'gebied', gebied: m.gebieden[j].id })}">${m.gebieden[j].naam}</a></th>${kol.map(x => cel(x, j))}</tr>`)}</tbody></table></div>
    ${kol.some(({ k }) => m.kolommen[k].klassen) ? html`<ul class="matrixleg een">${m.kolommen[kol.find(({ k }) => m.kolommen[k].klassen).k].klassen.map((n, v) => html`<li><span class="stip s${v}"></span>${n}</li>`)}</ul>` : ''}`;
}

/* ---------- delen die later binnenkomen ---------- */
function naladen({ m, s, t, link, kaart, lagen }, blad, geldig) {
  const vul = (naam, h) => { const x = $(`[data-laat=${naam}]`, blad); if (!x || !geldig()) return; if (!h) return x.remove(); if (!x.matches('.vouw')) return zet(x, h);
    const vak = x.lastElementChild; zet(vak, h); const kop = $('h2,h3', vak); $('summary', x).textContent = kop?.textContent || 'Meer'; kop?.remove(); x.hidden = false; }, mis = naam => e => { console.error(e); vul(naam, null); };
  gids(m, { gebied: s.i, thema: s.ingang === 'thema' ? t.id : null }).then(h => vul('gids', h)).catch(mis('gids'));
  if (s.ingang === 'gebied' || ['opwek', 'warmte', 'wonen', 'ruimte'].includes(t.id)) visieblok(m, s.i, s.ingang === 'gebied' ? null : t.id).then(h => vul('visies', h)).catch(mis('visies')); else vul('visies', null);
  if (s.ingang === 'thema') regelblok(t.id).then(h => vul('regels', h && String(h) ? h : null)).catch(mis('regels'));
  stikstofblok().then(h => vul('stikstof', h)).catch(mis('stikstof'));
  if (t) {
    t.grafiek(m, s.i).then(g => vul('grafiek', html`<h2 class="tussenkop">${g.titel}</h2>${g.beeld}${g.uitleg ? html`<p class="klein stil grafuitleg">${g.uitleg}</p>` : ''}${bronregel(g.bron)}`)).catch(mis('grafiek'));
    t.extra ? t.extra(m, s.i).then(h => { vul('extra', h && String(h) ? h : null); const x = $('[data-laat=extra]', blad); if (x && geldig()) return t.leef?.(x); }).catch(mis('extra')) : vul('extra', null);
  }
  (s.ingang === 'gebied' ? effectblok(m, s.i) : t.id === 'ruimte' ? effectblok(m, s.i, true).then(h => html`${h}${parenblok()}`) : themaEffect(m, s.i, t.id)).then(h => vul('effect', h && String(h) ? h : null)).catch(mis('effect'));
  if (s.ingang === 'gebied' || t.id === 'flex') import('../inhoud/overenweer.js').then(x => Promise.all([x.overenweer(m, s.i, dag => link({ dag })), x.gemeentenNaastElkaar(m, s.i, gebied => link({ gebied, dag: 'zomer' }))])).then(([h, per]) => vul('overenweer', h && html`${h}${per}${bronregel('netbeheerders-kwartierdata', 'okt 2025 – sep 2026')}`)).catch(mis('overenweer'));
  if (s.ingang !== 'gebied') return import('../inhoud/straks.js').then(x => x.straks(t.id, m)).then(h => vul('straks', html`${h}${bronregel('etm-km')}`)).catch(mis('straks'));
  if (m.waarde('af', s.i) == null) vul('dag', null);
  else profiel(s.i).then(p => vul('dag', html`<h2 class="tussenkop">Een gemiddelde winterdag en zomerdag</h2>${dagprofiel(p.dag)}<ul class="stapelleg"><li><i style="background:var(--vraag)"></i>afname van het net</li><li><i style="background:var(--opwek-vlak)"></i>teruglevering</li></ul>${bronregel('netbeheerders-kwartierdata', 'okt 2025 – sep 2026')}`)).catch(mis('dag'));
  signalen(m, s.i).then(l => {
    const per = GROEPEN.filter(([id]) => id !== 'weg' && id !== 'help').map(([id, naam]) => [naam, l.filter(x => x.groep === id)]).filter(([, x]) => x.length);
    vul('signalen', html`<h2 class="tussenkop">Wat valt op</h2><p>Open een punt en de kaart laat zien waar het speelt.</p>${per.map(([naam, x]) => html`<h3 class="groepkop">${naam}</h3><ul class="signalen">${x.map(p => html`<li><details data-signaal="${l.indexOf(p)}"><summary>${soort(p.soort)}<span>${p.titel}</span></summary><div><p>${p.tekst}</p>${plekken(m, s, p)}${p.bron ? bronregel(p.bron) : ''}</div></details></li>`)}</ul>`)}<p class="klein stiller">Feit: komt direct uit een bron. Signaal: door ons berekend of gecombineerd, om samen na te lopen. De volgorde zegt niets over belang.</p>`);
    if (geldig()) opKaart($('[data-laat=signalen]', blad), l, { m, s, t, kaart, lagen });
  }).catch(mis('signalen'));
}

/** De plekken bij een signaal als links, en een knop naar de kaart voor wie hem niet in beeld heeft. */
function plekken(m, s, p) {
  const l = p.kaart?.waar || [];
  return html`${l.length > 1 || (l.length && l[0] !== s.i) ? html`<p class="plekken">${l.slice(0, 12).map(i => html`<a href="${adres({ ingang: 'gebied', gebied: m.gebieden[i].id })}">${m.gebieden[i].naam}</a>`)}${l.length > 12 ? html`<span>en nog ${l.length - 12}</span>` : ''}</p>` : ''}${p.kaart ? html`<p class="opdekaart"><button type="button" class="knop stil2 klein2" data-naarkaart>${icoon('kaart')} Bekijk op de kaart</button></p>` : ''}`;
}
/** Eén punt tegelijk open: de kaart krijgt de kleur, de laag en de plekken van dat punt, en gaat daarna terug naar wat er stond. */
function opKaart(vak, lijst, { m, s, t, kaart, lagen }) {
  const terug = () => kaart.zet({ kolom: s.kolom, ramp: t?.ramp || 'vraag', lagen: [...lagen], plekken: null });
  vak.addEventListener('toggle', e => {
    const d = e.target, p = lijst[d.dataset.signaal]; if (!p) return;
    if (!d.open) { if (!$('details[data-signaal][open]', vak)) terug(); return; }
    for (const x of $$('details[data-signaal][open]', vak)) if (x !== d) x.open = false;
    if (!p.kaart) { terug(); return; }
    kaart.zet({ kolom: p.kaart.kolom || s.kolom, ramp: THEMA[p.thema].ramp, lagen: p.kaart.lagen || [], plekken: p.kaart.waar || null });
  }, true);
}
