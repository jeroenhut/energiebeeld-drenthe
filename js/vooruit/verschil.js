/**
 * Bouw je scenario. Links keuzes in groepen, rechts een paneel met de uitkomst dat in beeld blijft. Daaronder jouw scenario op de kaart,
 * wat er eerst moet veranderen, en een tabel met alle cijfers. Elke keuze is apart doorgerekend in het ETM.
 */
import { html, zet, $, $$, nl, icoon, begrip, datum } from '../kern/basis.js';
import { json } from '../kern/data.js';
import { PJ_TWH, knopsaldi } from '../kern/etm.js';
import { THEMA } from '../inhoud/themas.js';
import { laadBeleid } from '../inhoud/beleid.js';
import { OPVALLEND } from '../inhoud/etm.js';
import { etmBron } from '../paginas/vooruit.js';
import { bouwer, KOLOM, RICHTING } from './bouwer.js';
import { paneel, staat, aantal, schakelaar, keuzeicoon, teken, gevolg, mini } from './bouwpaneel.js';
import { scenariokaart, perPlek } from './scenariokaart.js';
import { drempels, drempelblad, drempeltekst } from './drempels.js';
import { PLEK, PER_HA } from './opwekplan.js';
import { toonWaarde } from './uitgangspunten.js';
import { tekenJaar, volKleur, DAGEN, MND } from './jaarbeeld.js';

const SOORT = { keuze: ['Waar je op kunt sturen', 'gemeenten, provincie, bedrijven en bewoners'], onzeker: ['Wat onzeker is', 'wordt vooral elders bepaald, of gebeurt vanzelf'], samen: ['Alles tegelijk', 'met wat er lokaal al bekend is'] };
/** Hoeveel zon en wind er komt: keuzes die elkaar uitsluiten, met de standaard bovenaan. */
const HOEVEEL = ['', 'opwek-nu', 'km-half', 'res-gehaald', 'res-daken'];
const GROEPEN = [
  { id: 'opwek', icoon: 'opwek', naam: 'Hoeveel zon en wind komt er?', keuzes: ['geen-zonneparken', 'wind-dubbel', 'smr'] },
  { id: 'plek', icoon: 'gebied', naam: 'Waar komt die opwek?' },
  { id: 'warmte', icoon: 'warmte', naam: 'Hoe worden huizen warm?', keuzes: ['geen-warmtenet', 'startanalyse', 'hybride', 'isolatie'] },
  { id: 'net', icoon: 'flex', naam: 'Hoe gaan we om met pieken?', keuzes: ['thuisbatterijen', 'geen-batterijen', 'waterstof', 'thuis-laden', 'niet-aftoppen'] },
  { id: 'onzeker', icoon: 'klok', naam: 'Wat hebben we niet in de hand?', keuzes: ['datacenters', 'bevolking', 'kouder', 'lokaal'] },
];
/** De balken lopen tot 60%; wat erbuiten valt, krijgt een pijl. */
const TOP = 60;
/** Hoe ver de schatting ernaast zit, gemeten met proefcombinaties die wel helemaal zijn doorgerekend. */
function mis({ paar }) {
  const l = Object.entries(paar.mis), gem = net => { const x = l.filter(([c]) => c.startsWith('net.') === net); return nl(x.reduce((t, [, [g]]) => t + g, 0) / x.length); }, [, ergste] = l.reduce((a, b) => b[1][1] > a[1][1] ? b : a);
  return `In ${paar.proeven} proeven met drie tot vijf keuzes zat die schatting er voor stroom en gas gemiddeld ${gem(false)}% naast en voor de pieken op het net ${gem(true)}%, met een uitschieter van ${nl(ergste[1])}%. Wil je het precies weten, laat het ETM je scenario dan zelf doorrekenen.`;
}

export async function maak(el, etm, s) {
  const [b, schuifjes, beleid] = await Promise.all([bouwer(), json('etm/schuifjes'), laadBeleid()]), d = b.d, bij = new Map(schuifjes.map(x => [x.id, x]));
  const gewicht = (id, kol) => (kol ? [kol] : KOLOM).flatMap(c => c.w).reduce((t, m) => t + (d.klein(id, m[1]) ? 0 : Math.min(TOP, Math.abs(d.pct(id, m[1])))), 0);
  /** Op een smal scherm past één kolom tegelijk; daar is dus altijd een kolom gekozen. */
  const smal = matchMedia('(max-width:860px)');
  let sorteer = null, open = null, saldo = null;

  zet(el, html`<section class="scen"><div class="scenkies"><header><h2>Bouw je eigen scenario voor 2050</h2>
        <p>Het landelijke scenario is één mogelijke uitkomst. Kies wat er in Drenthe anders gaat en zie meteen wat dat doet.</p></header><div class="bmini nachtvak" aria-hidden="true"></div>${GROEPEN.map(groep)}</div>
      <aside class="scenbeeld" aria-label="Jouw scenario"><div class="jaarpaneel nachtvak"></div></aside></section>
    <section class="sectie" id="opdekaart"></section>
    <section class="sectie" id="drempels"><header><h2>Wat moet er eerst veranderen?</h2><p>Een scenario wordt niet vanzelf werkelijkheid. Deze lijst past zich aan jouw keuzes aan en laat zien welk beleid, welke regels en welk geld nu nog in de weg staan.</p></header><div data-laat="drempels"><p class="stil">Even geduld</p></div>
      <div class="knoppen geenprint"><button type="button" class="knop stil2" data-kopieer>Kopieer deze lijst</button><span class="klein stil" data-laat="gekopieerd" aria-live="polite"></span></div><p class="klein stiller">Samengevat uit openbare bronnen, en niet volledig. Wat kan helpen, is onze eigen duiding. De volgorde zegt niets over belang.</p></section>
    <section class="sectie" id="knoppen"><details class="uitklap alleskeuzes"><summary>Alle cijfers per keuze naast elkaar</summary><div><p>Elke regel is een keuze of onzekerheid die apart is doorgerekend. De balken laten het verschil met het landelijke scenario zien: naar rechts is meer, naar links is minder. Kies een kolom om erop te sorteren, of een naam voor de uitleg.</p>
      <ul class="knopleg"><li><i class="af"></i><span>hoogste ${begrip('afname', 'afname')}</span></li><li><i class="te"></i><span>hoogste ${begrip('teruglevering', 'teruglevering')}</span></li><li><i></i>over het hele jaar</li></ul>
      <table class="knoptabel"><caption class="vh">Verschil met het landelijke scenario voor 2050 per keuze</caption><thead></thead></table></div></details></section>
    <section class="sectie"><header><h2>Wat het meeste uitmaakt</h2></header>
      <div class="opvallend">${OPVALLEND.filter(o => o.als(d)).map(o => html`<article class="kaartje"><h3>${o.titel}</h3><p class="stil middel">${o.tekst(d)}</p></article>`)}</div></section>
    <section class="sectie"><header><h2>Zo is dit gerekend</h2></header><div class="tweekolom"><p>Voor elke regel is het scenario voor Drenthe opnieuw doorgerekend in het Energietransitiemodel (ETM), op ${datum(d.opgehaald)}. Ook elke combinatie van twee keuzes is doorgerekend, want wat een batterij doet, hangt af van hoeveel zon er is. Zet je drie of meer keuzes aan, dan telt de site die uitkomsten op. ${mis(d)}</p>
      <p>Het ETM rekent met één net voor heel Drenthe en een verbinding naar buiten die nooit vol is. Het laat zien welke kant het op gaat, niet welk station vol raakt. Op hoogspanning telt ook stroom mee die daarna wordt afgeregeld.${d.ruis['net.lv_terug'] ? ` De hoogste teruglevering op laagspanning is gevoelig: een paar nieuwe woningen meer of minder verschuift die al met ${nl(d.ruis['net.lv_terug'] / 1.5, 1)}%, waarschijnlijk doordat thuisbatterijen dan op een ander uur laden. Verschillen die daarbinnen vallen, staan in het grijs.` : ''}</p></div>
      ${etmBron('Welke schuifjes per regel anders staan, zie je als je de regel opent.')}</section>`);
  const tabel = $('.knoptabel', el);

  /* ---------- de keuzes links ---------- */
  function groep(g) {
    return html`<fieldset class="kgroep" data-groep="${g.id}"><legend>${icoon(g.icoon)}${g.naam}</legend>
      ${g.id === 'opwek' ? html`<div class="kradio">${HOEVEEL.map(id => { const o = b.opwekVan(id ? [id] : []); return html`<label><input type="radio" name="hoeveel" value="${id}"><span><b>${id ? d.knop(id).naam : 'Koersvaste Middenweg, het landelijke scenario'}</b><small>${nl(o.wind)} MW wind, ${nl(o.land)} MW zonneparken, ${nl(o.dak)} MW op daken</small></span></label>`; })}</div><p class="klein stil" data-laat="balans"></p>` : ''}
      ${g.id === 'plek' ? html`<div class="kradio">${Object.entries(PLEK).map(([id, [naam, uitleg]]) => html`<label><input type="radio" name="plek" value="${id}"><span><b>${naam}</b><small>${uitleg}<span data-dicht="${id}"></span></small></span></label>`)}</div><p class="klein stil">Dit verandert de kaart hieronder. De cijfers van het ETM blijven gelijk, want dat rekent met één net voor heel Drenthe.</p>` : ''}
      ${g.keuzes ? html`<ul class="kswitch">${g.keuzes.map(id => html`<li data-kies="${id}">${schakelaar(b, id)}<span><b>${d.knop(id).naam}</b><small>${gevolg(b, id)}</small></span></li>`)}</ul>` : ''}</fieldset>`;
  }
  let beurt = 0;
  function keuzes() {
    const hoe = HOEVEEL.find(id => id && b.heeft(id)) || '', o = b.opwek, twh = o.wind * .0031 + (o.land + o.dak) * .00092;
    for (const r of $$('[name=hoeveel]', el)) r.checked = r.value === hoe;
    for (const r of $$('[name=plek]', el)) r.checked = r.value === b.plek;
    for (const x of $$('.kswitch [data-zet]', el)) x.setAttribute('aria-checked', b.heeft(x.dataset.zet));
    zet($('[data-laat=balans]', el), html`Samen ongeveer <b>${nl(twh, 1)} TWh</b> per jaar uit zon en wind, met zo’n ${nl(Math.round(o.land / PER_HA / 50) * 50)} hectare zonnepark. De RES vraagt ${nl(beleid.res.doel, 2)} TWh in 2030, zonder kleine daken. De Energievisie van de provincie rekent in 2050 met ${nl(beleid.provincie.vraag, 1)} TWh stroomgebruik.`);
    zet($('.scenkies .bmini', el), mini(b));
    const nu = ++beurt;
    drempels(b).then(l => { if (nu === beurt) { lijst = l; zet($('[data-laat=drempels]', el), drempelblad(l)); } });
    clearTimeout(plekklok); plekklok = setTimeout(() => perPlek(b).then(p => { if (nu === beurt) for (const [k, v] of Object.entries(p)) { const x = $(`[data-dicht=${k}]`, el); if (x) x.textContent = `. ${nl(v[0])}% van de stroom blijft dichtbij${v[1] ? ', maar niet alles past' : ''}`; } }).catch(() => {}), 350);
  }
  let lijst = [], plekklok = 0;

  /* ---------- tabel ---------- */
  function balk([soort, k], id, naam) {
    const v = d.pct(id, k), b = Math.min(TOP, Math.abs(v)) / TOP * 50, stil = d.klein(id, k);
    return html`<span class="dbalk ${soort}${stil ? ' niets' : ''}${Math.abs(v) > TOP ? ' over' : ''}"><span class="dbaan" aria-hidden="true"><i style="${v < 0 ? 'right' : 'left'}:50%;width:${b.toFixed(1)}%"></i></span><b><span class="vh">${naam} ${RICHTING[soort]} </span>${teken(v)}</b></span>`;
  }
  function rij(k) {
    return html`<tr class="knoprij${b.heeft(k.id) ? ' aan' : ''}" id="r-${k.id}"><th scope="row"><div>${schakelaar(b, k.id)}<button type="button" data-knop="${k.id}" aria-expanded="false" aria-controls="k-${k.id}">${keuzeicoon(k)}<span>${k.naam}</span></button></div></th>${KOLOM.map(c => html`<td class="${c.id === kolom() ? 'kies' : ''}">${c.w.map(m => balk(m, k.id, c.naam))}</td>`)}</tr>
      <tr class="knopmeer" id="k-${k.id}" hidden><td colspan="${KOLOM.length + 1}"></td></tr>`;
  }
  const kolom = () => sorteer ?? (smal.matches ? KOLOM[0].id : null);
  function vulTabel() {
    const kol = KOLOM.find(c => c.id === kolom());
    zet($('thead', tabel), html`<tr class="kopgroep"><td></td><th colspan="3" scope="colgroup">Energie, heel 2050</th><th colspan="3" scope="colgroup">Hoogste piek op het net</th></tr>
      <tr class="bouwkop"><th scope="col"><span class="vh">Wat er anders gaat</span><b>Jouw scenario</b><span data-laat="stand"></span><button type="button" class="naarpaneel"></button></th>${KOLOM.map(c => html`<th scope="col" ${c.id === kolom() ? html`aria-sort="descending"` : ''}><button type="button" data-kolom="${c.id}"><span class="lang">${c.naam}</span><span class="kort" aria-hidden="true">${c.kort}</span></button><span class="eigen" data-eigen="${c.id}"></span></th>`)}</tr>
      <tr class="knopbasis"><th scope="row">In het landelijke scenario</th>${KOLOM.map(c => html`<td class="${c.id === kolom() ? 'kies' : ''}">${c.w.map(([soort, k, f, e, n]) => html`<span class="${soort}"><span class="vh">${RICHTING[soort]} </span>${nl(d.w(k) * f, n)}<small> ${e}</small></span>`)}</td>`)}</tr>`);
    $$('tbody', tabel).forEach(x => x.remove());
    for (const [soort, [naam, uitleg]] of Object.entries(SOORT)) {
      const l = d.knoppen.filter(k => k.soort === soort).sort((x, y) => gewicht(y.id, kol) - gewicht(x.id, kol)), b = document.createElement('tbody');
      zet(b, html`<tr class="knopsoort"><th colspan="${KOLOM.length + 1}" scope="rowgroup">${naam}<small>${uitleg}</small></th></tr>${l.map(rij)}`); tabel.append(b);
    }
    if (open) toonKnop(open);
    eigen();
  }
  /** Het eigen scenario in de kop van de tabel; die blijft in beeld terwijl je door de keuzes loopt. */
  function eigen() {
    const n = b.aan.length;
    zet($('[data-laat=stand]', tabel), html`${n ? `${aantal(n)}. ` : ''}${staat(b)}`);
    zet($('.naarpaneel', tabel), b.precies ? 'Open in het ETM' : 'Doorrekenen en openen in het ETM'); $('.naarpaneel', tabel).hidden = !n;
    for (const c of KOLOM) zet($(`[data-eigen=${c.id}]`, tabel), html`${c.w.map(([soort, k, f, e, dec]) => { const stil = b.klein(k); return html`<span class="${soort}"><span class="vh">${RICHTING[soort]} </span><span><b>${nl(b.w(k) * f, dec)}</b><small> ${e}</small></span>${n ? html`<em class="${stil ? 'niets' : ''}">${teken(b.pct(k))}</em>` : ''}</span>`; })}`);
    for (const r of $$('.knoprij', tabel)) { const aan = b.heeft(r.id.slice(2)); r.classList.toggle('aan', aan); $('.schakel', r).setAttribute('aria-checked', aan); }
  }

  /* ---------- een geopende regel ---------- */
  async function toonKnop(id) {
    $$('.knopmeer', tabel).forEach(r => { r.hidden = r.id !== 'k-' + id; if (r.hidden) zet(r.firstElementChild, ''); });
    $$('[data-knop]', tabel).forEach(b => b.setAttribute('aria-expanded', b.dataset.knop === id));
    open = id; if (!id) return;
    const i = d.nr[id], k = d.knoppen[i - 1], vak = $(`#k-${id} td`, tabel), B = d.balans;
    const cijfers = [...KOLOM.flatMap(c => c.w.map(([soort, q, f, e, n]) => [c.net ? `${c.naam}, ${RICHTING[soort]}` : c.naam, d.w(q) * f, d.w(q, id) * f, e, n])),
      ['Stroomgebruik', d.w('drager.electricity') * PJ_TWH, d.w('drager.electricity', id) * PJ_TWH, 'TWh', 1], ['Hoogste tekort in één uur', B[0][5], B[i][5], 'MW', 0], ['Uren met stroom te kort', B[0][1], B[i][1], 'uur', 0], ['Langste tekort', B[0][4] / 24, B[i][4] / 24, 'dagen', 0]];
    zet(vak, html`<div class="knopopen"><div><p>${k.wat}</p>
          <h4>Wat er in het ETM anders staat</h4><ul class="knopschuif">${k.schuif.map(([s, e, was, wordt]) => { const x = bij.get(s) || { toon: s, eenheid: e }; return html`<li><span>${x.toon}</span><b>${toonWaarde(x, was)} ${icoon('pijl')} ${toonWaarde(x, wordt)}${x.eenheid === '%' || x.eenheid === '#' || x.eenheid === 'mln' ? '' : ' ' + x.eenheid}</b></li>`; })}</ul>
          ${k.mee ? html`<p class="klein stiller">Nog ${k.mee} schuifjes bewegen vanzelf mee: andere manieren van verwarmen vullen aan tot 100% en de warmtebronnen groeien of krimpen met de warmtenetten.</p>` : ''}
          <div class="knoppen">${id === 'lokaal' ? html`<a class="knop stil2 klein2" href="#vooruit/uitgangspunten">Bekijk en verbeter deze cijfers</a>` : ''}<a class="knop stil2 klein2" href="#thema/${k.thema}">Wat er nu speelt: ${THEMA[k.thema].naam.toLowerCase()}</a></div></div>
        <div class="schuif"><table class="kaal knopcijfers"><thead><tr><td></td><th scope="col">Scenario</th><th scope="col">Met deze keuze</th></tr></thead><tbody>${cijfers.map(([naam, x, y, e, n]) => html`<tr><th scope="row">${naam}</th><td>${nl(x, n)}</td><td class="nu">${nl(y, n)} <small>${e}</small></td></tr>`)}</tbody></table></div></div>
      <div class="knopjaren">${['In het scenario', 'Met deze keuze'].map((t, n) => html`<figure><figcaption>${t}</figcaption><canvas width="${DAGEN}" height="24" role="img" aria-label="${t}: ${nl(B[n ? i : 0][1])} uur stroom te kort en ${nl(B[n ? i : 0][0])} uur over"></canvas><ol class="maandas" aria-hidden="true">${MND.map((m, q) => html`<li style="left:${(q / 12 * 100).toFixed(1)}%">${m}</li>`)}</ol></figure>`)}
        <p class="klein stil">Elk vakje is een uur, van 0 uur bovenaan tot 23 uur onderaan. <span class="saldoleg"><span>stroom te kort</span><i></i><span>stroom over</span></span></p></div>`);
    saldo ||= knopsaldi();
    const per = await saldo; if (open !== id || !vak.isConnected) return;
    kleur = () => { const basis = per(0), vol = volKleur(basis), [x, y] = $$('canvas', vak); if (x) { tekenJaar(x, basis, vol); $('.saldoleg i', vak).style.background = tekenJaar(y, per(i), vol); } };
    kleur();
  }
  let kleur = () => {};
  el.addEventListener('click', e => {
    const naam = e.target.closest('[data-knop]'), k = e.target.closest('[data-kolom]'), w = e.target.closest('[data-zet]');
    if (w) b.wissel(w.dataset.zet); else { const li = e.target.closest('[data-kies]'); if (li) b.wissel(li.dataset.kies); }
    if (e.target.closest('[data-kopieer]')) navigator.clipboard.writeText(`Wat moet er eerst veranderen? Scenario: ${b.aan.map(id => d.knop(id).naam).join(', ') || 'Koersvaste Middenweg'}\n\n${drempeltekst(lijst)}`).then(() => 'Gekopieerd', () => 'Kopiëren lukt niet in deze browser').then(t => zet($('[data-laat=gekopieerd]', el), t));
    if (e.target.closest('.naarpaneel')) { $('.scen', el).scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); $('.jpacties .knop', el)?.focus({ preventScroll: true }); }
    if (naam) toonKnop(open === naam.dataset.knop ? null : naam.dataset.knop);
    if (k) { sorteer = sorteer === k.dataset.kolom ? null : k.dataset.kolom; vulTabel(); $(`[data-kolom=${k.dataset.kolom}]`, tabel).focus(); }
  });
  el.addEventListener('change', e => {
    if (e.target.name === 'plek') b.zetPlek(e.target.value);
    if (e.target.name === 'hoeveel') { const id = e.target.value, over = b.aan.filter(x => !HOEVEEL.includes(x)); if (id) { b.kies(over); b.wissel(id); } else b.kies(over); }
  });
  const kleurstand = () => kleur(); addEventListener('kleurstand', kleurstand); smal.addEventListener('change', vulTabel);
  /** Vanaf een andere pagina: naar=r-<knop> opent die regel. Een gedeelde link zet met k= de keuzes klaar. */
  const uitAdres = n => { const id = n.naar?.startsWith('r-') && n.naar.slice(2); if (n.plek) b.zetPlek(n.plek); if (n.k != null) b.kies(n.k.split(',')); if (d.nr[id]) { $('.alleskeuzes', el).open = true; toonKnop(id); } };
  vulTabel();
  /** Het adres loopt mee met de keuzes, zodat vernieuwen, teruggaan en delen hetzelfde scenario geven. */
  const stop = b.volg(() => { eigen(); keuzes(); if (location.hash.startsWith('#vooruit/verschil')) history.replaceState(history.state, '', b.adres); });
  uitAdres(s); keuzes();
  const stopPaneel = paneel($('.jaarpaneel', el), b, { meters: true, zin: true }), stopKaart = scenariokaart($('#opdekaart', el), b);
  return { werkBij: uitAdres, weg() { stop(); stopPaneel(); stopKaart(); clearTimeout(plekklok); removeEventListener('kleurstand', kleurstand); smal.removeEventListener('change', vulTabel); } };
}
