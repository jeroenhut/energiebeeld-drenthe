/** Verschilmakers: wat een keuze uitmaakt voor het net en voor wat er van buiten moet komen. Per regel is het hele model opnieuw doorgerekend. */
import { html, zet, $, $$, nl, nlv, icoon, begrip, datum } from '../kern/basis.js';
import { json } from '../kern/data.js';
import { PJ_TWH, UREN, knoppen, knopsaldi } from '../kern/etm.js';
import { THEMA } from '../inhoud/themas.js';
import { OPVALLEND, NETTEN } from '../inhoud/etm.js';
import { etmBron } from '../paginas/vooruit.js';
import { Aannames, SCENARIO } from './aannames.js';
import { toonWaarde } from './uitgangspunten.js';
import { tekenJaar, volKleur, DAGEN, MND } from './jaarbeeld.js';

const SOORT = { keuze: ['Waar je op kunt sturen', 'gemeenten, provincie, bedrijven en bewoners'], onzeker: ['Wat onzeker is', 'wordt vooral elders bepaald, of gebeurt vanzelf'], samen: ['Alles tegelijk', 'met wat er lokaal al bekend is'] };
/** Per kolom een of twee metingen: [soort balk, cijfer, factor, eenheid, decimalen]. */
const KOLOM = [
  { id: 'invoer', naam: 'Stroom van buiten', kort: 'Van buiten', w: [['', 'stroomaanbod.import', PJ_TWH, 'TWh', 1]] },
  { id: 'rest', naam: 'Stroom die blijft liggen', kort: 'Blijft liggen', w: [['', 'stroomvraag.curtailment', PJ_TWH, 'TWh', 2]] },
  { id: 'gas', naam: 'Gas uit het net', kort: 'Gas', w: [['', 'drager.natural_gas_and_derivatives', 1, 'PJ', 1]] },
  ...NETTEN.map(([id, naam]) => ({ id, naam, kort: naam, net: true, w: [['af', `net.${id}_afname`, 1, 'MW', 0], ['te', `net.${id}_terug`, 1, 'MW', 0]] })),
];
const RICHTING = { '': '', af: 'hoogste afname', te: 'hoogste teruglevering' };
/** De balken lopen tot 60%; wat erbuiten valt, krijgt een pijl. */
const TOP = 60;

export async function maak(el, etm) {
  const [d, schuifjes] = await Promise.all([knoppen(), json('etm/schuifjes')]), bij = new Map(schuifjes.map(x => [x.id, x])), a = new Aannames();
  const w = (k, i) => d.q[k][i], pct = (k, i) => (w(k, i) / w(k, 0) - 1) * 100, nr = Object.fromEntries(d.knoppen.map((k, i) => [k.id, i + 1]));
  /** Zo klein dat het niets zegt: minder dan 1%, of binnen de ruis van het model zelf. */
  const klein = (k, v) => Math.abs(v) < Math.max(1, d.ruis[k] || 0);
  const gewicht = (i, kol) => (kol ? [kol] : KOLOM).flatMap(c => c.w).reduce((t, m) => t + (klein(m[1], pct(m[1], i)) ? 0 : Math.min(TOP, Math.abs(pct(m[1], i)))), 0);
  /** Op een smal scherm past één kolom tegelijk; daar is dus altijd een kolom gekozen. */
  const smal = matchMedia('(max-width:860px)');
  let sorteer = null, open = null, saldo = null;

  const V = { pct: (id, k) => pct(k, nr[id]), w: (k, id) => w(k, id ? nr[id] : 0) };
  zet(el, html`<section><h2>Welke keuzes maken het verschil?</h2>
      <p class="breedtekst">Het landelijke scenario is één mogelijke uitkomst voor 2050. Hieronder staat per regel wat er verandert als er één ding anders gaat en de rest gelijk blijft. Zo zie je waar het energiebeeld van Drenthe over moet gaan: over de keuzes die veel uitmaken voor het net en voor wat er van buiten moet komen.</p>
      <div class="opvallend">${OPVALLEND.filter(o => o.als(V)).map(o => html`<article class="kaartje"><h3>${o.titel}</h3><p class="stil middel">${o.tekst(V)}</p></article>`)}</div></section>
    <section class="sectie" id="knoppen"><header><h2>Alle ${nl(d.knoppen.length)} berekeningen naast elkaar</h2><p>Verschil met het landelijke scenario, in procenten. Naar rechts is meer, naar links is minder. Kies een kolom om erop te sorteren en een regel om te zien wat er precies is veranderd.</p></header>
      <ul class="knopleg"><li><i class="af"></i><span>hoogste ${begrip('afname', 'afname')}</span></li><li><i class="te"></i><span>hoogste ${begrip('teruglevering', 'teruglevering')}</span></li><li><i></i>over het hele jaar</li></ul>
      <table class="knoptabel"><caption class="vh">Verschil met het landelijke scenario voor 2050 per keuze</caption><thead></thead></table></section>
    <section class="sectie"><header><h2>Zo is dit gerekend</h2></header><div class="tweekolom"><p>Voor elke regel is het scenario voor Drenthe opnieuw doorgerekend in het Energietransitiemodel, op ${datum(d.opgehaald)}. De verschillen kun je niet bij elkaar optellen: wat een batterij doet, hangt af van hoeveel zon er is. Wil je keuzes combineren, zet ze dan samen in <a href="#vooruit/uitgangspunten">jullie eigen scenario</a>.</p>
      <p>Het ETM rekent met één net voor heel Drenthe en een verbinding naar buiten die nooit vol is. Het laat zien welke kant het op gaat, niet welk station vol raakt. Op hoogspanning telt ook stroom mee die daarna wordt afgeregeld.${d.ruis['net.lv_terug'] ? ` De hoogste teruglevering op laagspanning is gevoelig: een paar nieuwe woningen meer of minder verschuift die al met ${nl(d.ruis['net.lv_terug'] / 1.5, 1)}%, waarschijnlijk doordat thuisbatterijen dan op een ander uur laden. Verschillen die daarbinnen vallen, staan in het grijs.` : ''}</p></div>
      ${etmBron('Welke schuifjes per regel anders staan, zie je als je de regel opent.')}</section>`);
  const tabel = $('.knoptabel', el);

  /* ---------- tabel ---------- */
  const teken = v => { const r = Math.round(v); return r ? `${r > 0 ? '+' : '−'}${nl(Math.abs(r))}%` : '0%'; };
  function balk([soort, k], i, naam) {
    const v = pct(k, i), b = Math.min(TOP, Math.abs(v)) / TOP * 50, stil = klein(k, v);
    return html`<span class="dbalk ${soort}${stil ? ' niets' : ''}${Math.abs(v) > TOP ? ' over' : ''}"><span class="dbaan" aria-hidden="true"><i style="${v < 0 ? 'right' : 'left'}:50%;width:${b.toFixed(1)}%"></i></span><b><span class="vh">${naam} ${RICHTING[soort]} </span>${teken(v)}</b></span>`;
  }
  function rij(k) {
    const i = nr[k.id];
    return html`<tr class="knoprij"><th scope="row"><button type="button" data-knop="${k.id}" aria-expanded="false" aria-controls="k-${k.id}">${icoon(k.id.startsWith('wind') ? 'wind' : THEMA[k.thema].icoon)}<span>${k.naam}</span></button></th>${KOLOM.map(c => html`<td class="${c.id === kolom() ? 'kies' : ''}">${c.w.map(m => balk(m, i, c.naam))}</td>`)}</tr>
      <tr class="knopmeer" id="k-${k.id}" hidden><td colspan="${KOLOM.length + 1}"></td></tr>`;
  }
  const kolom = () => sorteer ?? (smal.matches ? KOLOM[0].id : null);
  function vulTabel() {
    const kol = KOLOM.find(c => c.id === kolom());
    zet($('thead', tabel), html`<tr class="kopgroep"><td></td><th colspan="3" scope="colgroup">Energie, heel 2050</th><th colspan="3" scope="colgroup">Hoogste piek op het net</th></tr>
      <tr><th scope="col"><span class="vh">Wat er anders gaat</span></th>${KOLOM.map(c => html`<th scope="col" ${c.id === kolom() ? html`aria-sort="descending"` : ''}><button type="button" data-kolom="${c.id}"><span class="lang">${c.naam}</span><span class="kort" aria-hidden="true">${c.kort}</span></button></th>`)}</tr>
      <tr class="knopbasis"><th scope="row">In het landelijke scenario</th>${KOLOM.map(c => html`<td class="${c.id === kolom() ? 'kies' : ''}">${c.w.map(([soort, k, f, e, n]) => html`<span class="${soort}"><span class="vh">${RICHTING[soort]} </span>${nl(w(k, 0) * f, n)}<small> ${e}</small></span>`)}</td>`)}</tr>`);
    $$('tbody', tabel).forEach(x => x.remove());
    for (const [soort, [naam, uitleg]] of Object.entries(SOORT)) {
      const l = d.knoppen.filter(k => k.soort === soort).sort((x, y) => gewicht(nr[y.id], kol) - gewicht(nr[x.id], kol)), b = document.createElement('tbody');
      zet(b, html`<tr class="knopsoort"><th colspan="${KOLOM.length + 1}" scope="rowgroup">${naam}<small>${uitleg}</small></th></tr>${l.map(rij)}`); tabel.append(b);
    }
    if (open) toonKnop(open);
  }

  /* ---------- een geopende regel ---------- */
  async function toonKnop(id) {
    $$('.knopmeer', tabel).forEach(r => { r.hidden = r.id !== 'k-' + id; if (r.hidden) zet(r.firstElementChild, ''); });
    $$('[data-knop]', tabel).forEach(b => b.setAttribute('aria-expanded', b.dataset.knop === id));
    open = id; if (!id) return;
    const k = d.knoppen[nr[id] - 1], i = nr[id], vak = $(`#k-${id} td`, tabel), eigen = k.schuif.filter(([s]) => bij.get(s)?.soort !== 'landelijk'), B = d.balans;
    const cijfers = [...KOLOM.flatMap(c => c.w.map(([soort, q, f, e, n]) => [c.net ? `${c.naam}, ${RICHTING[soort]}` : c.naam, w(q, 0) * f, w(q, i) * f, e, n])),
      ['Stroomgebruik', w('drager.electricity', 0) * PJ_TWH, w('drager.electricity', i) * PJ_TWH, 'TWh', 1], ['Hoogste tekort in één uur', B[0][5], B[i][5], 'MW', 0], ['Uren met stroom te kort', B[0][1], B[i][1], 'uur', 0], ['Langste tekort', B[0][4] / 24, B[i][4] / 24, 'dagen', 0]];
    zet(vak, html`<div class="knopopen"><div><p>${k.wat}</p>
          <h4>Wat er in het ETM anders staat</h4><ul class="knopschuif">${k.schuif.map(([s, e, was, wordt]) => { const x = bij.get(s) || { toon: s, eenheid: e }; return html`<li><span>${x.toon}</span><b>${toonWaarde(x, was)} ${icoon('pijl')} ${toonWaarde(x, wordt)}${x.eenheid === '%' || x.eenheid === '#' || x.eenheid === 'mln' ? '' : ' ' + x.eenheid}</b></li>`; })}</ul>
          ${k.mee ? html`<p class="klein stiller">Nog ${k.mee} schuifjes bewegen vanzelf mee: andere manieren van verwarmen vullen aan tot 100% en de warmtebronnen groeien of krimpen met de warmtenetten.</p>` : ''}
          <div class="knoppen">${id === 'lokaal' ? html`<a class="knop klein2" href="#vooruit/uitgangspunten">Bekijk en verbeter deze cijfers</a>` : eigen.length === k.schuif.length ? html`<button type="button" class="knop klein2" data-neem="${id}">Neem over in jullie scenario</button>` : ''}<a class="knop stil2 klein2" href="#thema/${k.thema}">Wat er nu speelt: ${THEMA[k.thema].naam.toLowerCase()}</a></div><p class="klein" aria-live="polite" data-v="neem"></p></div>
        <div class="schuif"><table class="kaal knopcijfers"><thead><tr><td></td><th scope="col">Scenario</th><th scope="col">Met deze keuze</th></tr></thead><tbody>${cijfers.map(([naam, x, y, e, n]) => html`<tr><th scope="row">${naam}</th><td>${nl(x, n)}</td><td class="nu">${nl(y, n)} <small>${e}</small></td></tr>`)}</tbody></table></div></div>
      <div class="knopjaren">${['In het scenario', 'Met deze keuze'].map((t, n) => html`<figure><figcaption>${t}</figcaption><canvas width="${DAGEN}" height="24" role="img" aria-label="${t}: ${nl(B[n ? i : 0][1])} uur stroom te kort en ${nl(B[n ? i : 0][0])} uur over"></canvas><ol class="maandas" aria-hidden="true">${MND.map((m, q) => html`<li style="left:${(q / 12 * 100).toFixed(1)}%">${m}</li>`)}</ol></figure>`)}
        <p class="klein stil">Elk vakje is een uur, van 0 uur bovenaan tot 23 uur onderaan. <span class="saldoleg"><span>stroom te kort</span><i></i><span>stroom over</span></span></p></div>`);
    saldo ||= knopsaldi();
    const per = await saldo; if (open !== id || !vak.isConnected) return;
    kleur = () => { const basis = per(0), vol = volKleur(basis), [x, y] = $$('canvas', vak); if (x) { tekenJaar(x, basis, vol); $('.saldoleg i', vak).style.background = tekenJaar(y, per(i), vol); } };
    kleur();
  }
  let kleur = () => {};
  function neem(id) {
    const k = d.knoppen[nr[id] - 1];
    for (const [s, , , wordt] of k.schuif) a.zet(s, { keuze: 'eigen', w2050: wordt, tekst: a.van(s)?.tekst || `Verschilmaker: ${k.naam}` });
    zet($('[data-v=neem]', tabel), html`Staat nu in het scenario ${SCENARIO[a.actief][0].toLowerCase()}. <a href="#vooruit/uitgangspunten">Combineer het met andere keuzes en reken het door</a>`);
  }
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-knop]'), k = e.target.closest('[data-kolom]'), n = e.target.closest('[data-neem]');
    if (b) toonKnop(open === b.dataset.knop ? null : b.dataset.knop);
    if (k) { sorteer = sorteer === k.dataset.kolom ? null : k.dataset.kolom; vulTabel(); $(`[data-kolom=${k.dataset.kolom}]`, tabel).focus(); }
    if (n) neem(n.dataset.neem);
  });
  const kleurstand = () => kleur(); addEventListener('kleurstand', kleurstand); smal.addEventListener('change', vulTabel);
  vulTabel();
  return { werkBij: () => {}, weg() { removeEventListener('kleurstand', kleurstand); smal.removeEventListener('change', vulTabel); } };
}
