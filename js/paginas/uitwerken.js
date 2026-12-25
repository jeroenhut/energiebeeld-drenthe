/**
 * Uitwerken: per gebied een dossier als start van de gebiedsuitwerking. De site zet feiten, signalen en gaten op een rij,
 * de gebruiker bepaalt wat verder uitgewerkt wordt. Er staat nooit een volgorde van belang bij.
 */
import { html, zet, $, $$, nl, icoon, soort, datum, bewaarAls } from '../kern/basis.js';
import { profiel } from '../kern/data.js';
import { laadModel } from '../kern/model.js';
import { dagprofiel } from '../kern/grafiek.js';
import { Notities } from '../kern/notities.js';
import { Kaart } from '../kaart/kaart.js';
import { THEMAS, THEMA } from '../inhoud/themas.js';
import { signalen, samenloop, aandeelStatus, SAMENLOOP, GROEPEN } from '../inhoud/signalen.js';
import { soortnaam, samenvatting, kernfeiten, cijfers } from '../inhoud/gebied.js';
import { startcijfers, startblok, startWord } from '../inhoud/startcijfers.js';
import { CHECK } from '../inhoud/proces.js';
import { gids } from '../inhoud/gids.js';
import { visieblok, visieWord } from '../inhoud/beleid.js';
import { eigenGemeente } from '../inhoud/vondsten.js';
import { bronregel, haal } from './bronnen.js';
import { maak as energiebeeld } from './energiebeeld.js';
import { HOOFDSTUKKEN, telling, standVan } from '../inhoud/energiebeeld.js';

const KEUZE = { uit: 'Uitwerken', na: 'Navragen', niet: 'Speelt hier niet' };
const STAND = { ja: 'Ja', deels: 'Deels', nee: 'Nog niet' };
const LAGEN = ['woningbouw', 'terreinen', 'projecten', 'stations'];
/** Vaste sleutel per punt: de titel zonder getallen, zodat een notitie blijft kloppen als de cijfers veranderen. */
const sleutel = p => p.groep + ':' + p.titel.toLowerCase().replace(/[\d.,]+/g, '').replace(/[^a-zà-ÿ]+/g, '-').replace(/^-|-$/g, '');

export async function toon(el, r) {
  const m = await laadModel();
  if (!el.isConnected) return () => {};
  let weg = () => {}, rapport = null, beurt = 0;
  const werkBij = async r => {
    const mijn = ++beurt;
    if (r.gebied === 'drenthe' && rapport) { rapport.werkBij(r); return; }
    weg(); rapport = null;
    const vak = document.createElement('div');            // een vers element, zodat luisteraars van het vorige dossier verdwijnen
    el.replaceChildren(vak); scrollTo(0, 0);
    if (r.gebied === 'drenthe') {                         // heel Drenthe is geen gebiedsuitwerking maar het energiebeeld zelf
      const blad = await energiebeeld(vak, m, r);
      if (mijn !== beurt) { blad.weg(); return; }
      rapport = blad; weg = blad.weg;
    } else weg = r.gebied && m.nr.has(r.gebied) ? dossier(vak, m, m.vind(r.gebied), () => werkBij(r)) : kies(vak, m);
  };
  await werkBij(r);
  return { werkBij, weg: () => weg() };
}

/* ---------- gebied kiezen ---------- */
/** Het rapport in het klein: elk blaadje een hoofdstuk, elke regel een vraag. */
function rapportje() {
  const t = telling();
  return html`<span class="rapportje"><span class="blaadjes" aria-hidden="true">${HOOFDSTUKKEN.map(h => html`<span class="blaadje">${h.vragen.map(q => html`<i class="${standVan(q)}"></i>`)}</span>`)}</span><span class="klein stil">${t.er} van de ${t.samen} vragen hebben een eerste antwoord, ${t.deels} een begin</span></span>`;
}
function kies(el, m) {
  const rij = i => {
    const g = m.gebieden[i], W = k => m.waarde(k, i), deel = v => `${nl(v)}%`;
    return html`<tr class="${g.soort === 'cluster' ? 'clusterrij' : ''}"><th scope="row"><a href="#uitwerken/${g.id}">${g.naam}</a></th><td class="r">${nl(W('wbn') || 0)}</td><td class="r">${nl(W('uitg') || 0)}</td><td class="r">${nl(W('resp') || 0)}</td><td class="r">${deel(aandeelStatus(m, i, 'naf', 3))}</td><td class="r">${deel(aandeelStatus(m, i, 'nop', 3))}</td><td class="r">${nl(W('kk') || 0)}</td></tr>`;
  };
  zet(el, html`<div class="wikkel sectie"><header><h1>Van energiebeeld naar gebiedsuitwerking</h1><p>Het energiebeeld laat zien wat er speelt. In de gebiedsuitwerking zoeken gemeenten, provincie, waterschappen en netbeheerders samen uit waar dat landt en wat ervoor nodig is. Kies een gebied, dan staat alles wat nu bekend is klaar in één dossier.</p></header>
    <a class="kaartje rapportkaart" href="#uitwerken/drenthe"><span class="rapporttekst"><b>Energiebeeld Drenthe in opbouw</b><span class="stil">Het rapport van september 2027, met wat er nu al in kan staan. Per vraag uit de landelijke handreiking zie je wat er ligt, wat nog nodig is en wie dat kan leveren.</span></span>${rapportje()}${icoon('pijl')}</a>
    <div data-laat="gids"></div><h2 class="kiestitel">Voor een gemeente of cluster</h2>
    <ol class="zo">${[['Lees wat er speelt', 'Knelpunten, ontwikkelingen, kansen en wat we nog niet weten.'], ['Kies wat jullie uitwerken', 'Geef per punt aan of je het uitwerkt, navraagt of laat vallen, met een notitie.'], ['Neem het mee', 'Als Word-bestand met cijfers, kaart en bronnen, om samen verder in te schrijven.']].map(([a, b]) => html`<li><h3>${a}</h3><p class="stil middel">${b}</p></li>`)}</ol>
    <h3 class="kiestitel">Kies een gebied</h3>
    <div class="schuif"><table class="kiestabel"><thead><tr><th scope="col">Gebied</th><th scope="col" class="r">Woningen in plannen</th><th scope="col" class="r">Uitgeefbaar terrein, ha</th><th scope="col" class="r">Zon en wind in de pijplijn, GWh</th><th scope="col" class="r">Tekort voor afname</th><th scope="col" class="r">Tekort voor opwek</th><th scope="col" class="r">Koppelkansen</th></tr></thead>
      ${m.gebieden[0].kinderen.map(c => html`<tbody>${[c, ...m.gebieden[c].kinderen].map(rij)}</tbody>`)}</table></div>
    <p class="klein stiller">Tekort: deel van de huishoudens in een gebied met een tekort op het net. De volgorde is die van de energieclusters en zegt niets over belang. Een dossier voor één wijk of buurt open je vanaf de gebiedspagina.</p>
    <p class="kiesmeer"><button type="button" class="knop stil2 klein2" data-zoek>${icoon('zoek')} Zoek een wijk of buurt</button></p></div>`);
  const eigen = eigenGemeente(m); gidsIn(el, m, eigen ? m.vind(eigen).i : 0);
  return () => {};
}
/** Vragen die iemand eerst zelf kan uitzoeken; de vondst kan daarna het dossier in. */
const gidsIn = (el, m, gebied) => gids(m, { gebied }).then(h => { const v = $('[data-laat=gids]', el); if (v) zet(v, h); }).catch(console.error);

/* ---------- dossier ---------- */
function dossier(el, m, g, opnieuw) {
  const gem = !['provincie', 'cluster'].includes(g.soort), n = new Notities(g.id), c = { m, g, n, opnieuw, lijst: [], filter: 'alles' };
  document.title = `Uitwerken: ${g.naam} · Energiebeeld Drenthe`;
  const loop = samenloop(m, g.i), inEtm = ['gemeente', 'cluster'].includes(g.soort), delen = [['gebied', 'Het gebied'], ...(loop.length > 1 ? [['samen', 'Waar het samenkomt']] : []), ['punten', 'Wat er speelt'], ['vragen', 'Vragen per thema'], ['beleid', 'Beleid en regels'], ...(inEtm ? [['etm', 'Startcijfers in het ETM']] : []), ['check', 'Klaar voor de volgende stap'], ['vrij', 'Eigen notities'], ['cijfers', 'Alle cijfers']];
  zet(el, html`<div class="wikkel dossier"><header class="dossierkop"><div><p class="stil"><a href="#uitwerken">Uitwerken</a> <i aria-hidden="true">/</i> ${soortnaam(m, g.i)}</p><h1>${g.naam}</h1></div>
      <div class="knoppen geenprint"><button type="button" class="knop" data-doe="word">${icoon('laad')} Word-bestand</button><button type="button" class="knop stil2" data-doe="print">${icoon('print')} Afdrukken</button></div><p class="middel stil geenprint">${n.kan ? 'Keuzes en notities blijven in deze browser en gaan mee in het Word-bestand.' : 'Je browser bewaart hier niets. Maak het Word-bestand voordat je de pagina sluit.'}</p><p class="alleenprint klein">Afgedrukt op ${datum(new Date().toLocaleDateString('sv-SE'))} vanaf de proefsite Energiebeeld Drenthe. De cijfers zijn indicatief en niet gecontroleerd door de partners.</p></header>
    <div class="dossierrooster"><nav class="delen geenprint" aria-label="Onderdelen van dit dossier"><ol>${delen.map(([id, naam]) => html`<li><button type="button" data-naar="${id}">${naam}<span data-tel="${id}"></span></button></li>`)}</ol><button type="button" class="wis" data-doe="wis">Wis alles van dit dossier</button></nav>
      <div class="dossierblad" data-kolom>
        <section id="d-gebied"><h2>Het gebied</h2><dl class="feiten">${kernfeiten(m, g.i).map(([a, b]) => html`<div><dt>${a}</dt><dd class="getal">${b}</dd></div>`)}</dl><div class="antwoord">${samenvatting(m, g.i)}</div>${gem ? html`<div data-laat="gids" class="geenprint"></div>` : ''}<div data-laat="dag"></div><div data-laat="overenweer"></div>
          <h3 class="tussenkop">Plannen en ruimte op het net</h3><div class="kaartvak dossierkaart"></div><p class="klein stil grafuitleg">De kleur laat zien of er ruimte is voor extra afname. Daaroverheen: woningbouwplannen, bedrijventerreinen, energieprojecten en hoogspanningsstations. <a class="geenprint" href="#gebied/${g.id}?t=net">Open de grote kaart</a></p></section>
        ${loop.length > 1 ? html`<section id="d-samen"><h2>Waar het samenkomt</h2><p>Buurten waar meer thema's tegelijk spelen. Daar is het zinvol om niet per thema te kijken, maar naar de hele plek.</p>${samentabel(m, loop)}</section>` : ''}
        <section id="d-punten"><h2>Wat er speelt</h2><p>Afgeleid uit de cijfers met vaste regels. Kies per punt wat jullie ermee doen.</p><div data-laat="punten"><p class="stil">Even geduld</p></div></section>
        <section id="d-vragen"><h2>Vragen per thema</h2><p>Deze vragen kan de site niet beantwoorden. Schrijf op wat jullie weten of wie het moet uitzoeken.</p>${THEMAS.map(t => html`<details class="uitklap themavragen"><summary><span>${icoon(t.icoon)}${t.naam}</span></summary><div><ul class="vragen">${t.uitwerking.map(v => html`<li>${v}</li>`)}</ul>${veld(`thema:${t.id}`, `Notitie bij ${t.naam.toLowerCase()}`, n.d.thema[t.id])}</div></details>`)}</section>
        <section id="d-beleid"><h2>Beleid en regels</h2><p class="stil">Even geduld</p></section>
        ${inEtm ? html`<section id="d-etm"><h2>Startcijfers in het ETM</h2><p>Willen jullie dit gebied laten doorrekenen? Dan begint het Energietransitiemodel (ETM) met deze cijfers. Een deel is geschat. Loop ze eerst na.</p><div data-laat="etm"><p class="stil">Even geduld</p></div></section>` : ''}
        <section id="d-check"><h2>Klaar voor de volgende stap</h2><p>Controlevragen uit het concept-plan van aanpak, voor dit gebied.</p><ul class="checks">${CHECK.map(([id, v]) => html`<li><span id="c-${id}">${v}</span>${knoppen('check', id, STAND, n.d.check[id], `c-${id}`)}</li>`)}</ul></section>
        <section id="d-vrij"><h2>Eigen notities</h2>${veld('vrij', 'Wat moet verder mee: lokale plannen, namen van dossiers, afspraken', n.d.vrij, 6)}</section>
        <section id="d-cijfers"><h2>Alle cijfers</h2><details class="uitklap"><summary>Toon de cijfers per thema, naast die van Drenthe</summary><div>${cijfers(m, g.i).map(([t, l]) => html`<h3 class="groepkop">${t.naam}</h3><table><thead><tr><th scope="col">Cijfer</th><th scope="col" class="r">${g.naam}</th><th scope="col" class="r">Drenthe</th></tr></thead><tbody>${l.map(([a, b, d]) => html`<tr><td>${a}</td><td class="r">${b}</td><td class="r stil">${d}</td></tr>`)}</tbody></table>`)}</div></details></section>
      </div></div></div>`);

  if (gem) gidsIn(el, m, g.i);
  const kaart = c.kaart = new Kaart($('.dossierkaart', el), m, i => { location.hash = '#gebied/' + m.gebieden[i].id; });
  kaart.zet({ kolom: 'naf', ramp: 'net', gebied: g.i, lagen: LAGEN });
  if (m.waarde('af', g.i) != null) profiel(g.i).then(p => { const v = $('[data-laat=dag]', el); if (v) zet(v, html`<h3 class="tussenkop">Een gemiddelde winterdag en zomerdag</h3>${dagprofiel(p.dag)}<ul class="stapelleg"><li><i style="background:var(--vraag)"></i>afname van het net</li><li><i style="background:var(--opwek-vlak)"></i>teruglevering</li></ul>${bronregel('netbeheerders-kwartierdata', 'okt 2025 – sep 2026')}`); }).catch(console.error);
  import('../inhoud/overenweer.js').then(x => x.overenweer(m, g.i, dag => `#gebied/${g.id}?dag=${dag}`)).then(h => { const v = $('[data-laat=overenweer]', el); if (v && h) zet(v, h); }).catch(e => console.error(e));
  signalen(m, g.i).then(l => { if (!el.isConnected) return; c.lijst = l.map(p => ({ ...p, id: sleutel(p) })); punten(c, el); tellers(c, el); })
    .catch(e => { console.error(e); const v = $('[data-laat=punten]', el); if (v) zet(v, html`<p>De punten zijn niet geladen. Vernieuw de pagina om het opnieuw te proberen.</p>`); });
  startcijfers(m, g.i).then(s => { const v = $('[data-laat=etm]', el); if (v) zet(v, startblok(s)); })
    .catch(e => { console.error(e); const v = $('[data-laat=etm]', el); if (v) zet(v, html`<p>De startcijfers zijn niet geladen. Vernieuw de pagina om het opnieuw te proberen.</p>`); });
  luister(c, el);
  tellers(c, el);

  // Wat er op papier komt: het kaartbeeld als gewone afbeelding, en alles opengeklapt.
  const voor = () => { const f = document.createElement('img'); f.src = kaart.L.foto().toDataURL('image/jpeg', .9); f.className = 'alleenprint'; f.alt = ''; $('.dossierkaart', el).prepend(f);
    $$('textarea', el).forEach(t => { const p = document.createElement('p'); p.className = 'alleenprint opgeschreven'; p.textContent = t.value; t.after(p); });
    $$('details', el).forEach(d => { d.dataset.was = d.open; d.open = true; }); };
  const na = () => { $$('.alleenprint', el).forEach(x => x.remove()); $$('details', el).forEach(d => { d.open = d.dataset.was === 'true'; }); };
  addEventListener('beforeprint', voor); addEventListener('afterprint', na);
  const kijk = new IntersectionObserver(l => { for (const e of l) if (e.isIntersecting) $$('.delen [data-naar]', el).forEach(b => b.toggleAttribute('aria-current', 'd-' + b.dataset.naar === e.target.id)); }, { rootMargin: '-20% 0px -70% 0px' });
  $$('.dossierblad>section', el).forEach(s => kijk.observe(s));
  visieblok(m, g.i).then(h => { const v = $('#d-beleid', el); if (v) zet(v, html`<h2>Beleid en regels</h2>${h}`); }).catch(() => { const v = $('#d-beleid', el); if (v) zet(v, html`<h2>Beleid en regels</h2><p>Dit deel is niet geladen. Ververs de pagina om het opnieuw te proberen.</p>`); });
  return () => { kaart.weg(); kijk.disconnect(); removeEventListener('beforeprint', voor); removeEventListener('afterprint', na); };
}

const knoppen = (deel, id, opties, nu, label) => html`<span class="keus geenprint" role="group" aria-labelledby="${label}">${Object.entries(opties).map(([k, naam]) => html`<button type="button" data-${deel}="${id}" data-waarde="${k}" aria-pressed="${nu === k}">${naam}</button>`)}</span>`;
const veld = (id, label, waarde, rijen = 3) => html`<label class="notitie"><span>${label}</span><textarea data-veld="${id}" rows="${rijen}" style="--rijen:${rijen}">${waarde || ''}</textarea></label>`;

/** Buurten maal thema's: een vol blokje betekent dat de voorwaarde geldt. */
function samentabel(m, loop) {
  return html`<div class="schuif"><table class="matrix samen"><thead><tr><td></td>${THEMAS.map(t => html`<th scope="col"><span title="${SAMENLOOP[t.id][0]}">${icoon(t.icoon)}<span class="vh">${t.naam}: ${SAMENLOOP[t.id][0]}</span></span></th>`)}</tr></thead>
    <tbody>${loop.map(({ gebied: b, themas }) => html`<tr><th scope="row"><a href="#gebied/${b.id}">${b.naam}</a></th>${THEMAS.map(t => themas.includes(t.id) ? html`<td><i class="vol" style="background:${t.kleur}"></i><span class="vh">ja</span></td>` : html`<td><i></i><span class="vh">nee</span></td>`)}</tr>`)}</tbody></table></div>
    <ul class="matrixleg">${THEMAS.map(t => html`<li>${icoon(t.icoon)}${SAMENLOOP[t.id][0]}</li>`)}</ul><p class="klein stiller">De grenzen hebben we zelf gekozen. De buurten met de meeste thema's staan bovenaan; dat is een telling, geen oordeel.</p>`;
}

function punten(c, el) {
  const { n, lijst, filter } = c, vak = $('[data-laat=punten]', el), telling = { alles: lijst.length, uit: n.tel('uit'), na: n.tel('na') }, open = new Set($$('.punt[open]', vak).map(d => d.dataset.punt));
  const per = GROEPEN.map(([id, naam, wat]) => [naam, wat, lijst.filter(p => p.groep === id && (filter === 'alles' || n.d.punt[p.id]?.keuze === filter))]).filter(([, , l]) => l.length);
  zet(vak, html`<div class="tabs geenprint" role="group" aria-label="Welke punten">${[['alles', 'Alle punten'], ['uit', 'Uitwerken'], ['na', 'Navragen']].map(([k, naam]) => html`<button type="button" data-filter="${k}" aria-pressed="${filter === k}">${naam} (${telling[k]})</button>`)}</div>
    ${per.length ? per.map(([naam, wat, l]) => html`<h3 class="groepkop">${naam}</h3><p class="klein stiller">${wat}</p><ul class="punten">${l.map(p => { const q = n.d.punt[p.id] || {}; return html`<li><details class="punt" data-punt="${p.id}" ${open.has(p.id) ? html`open` : ''}><summary><span class="puntkop"><b>${p.titel}</b>${soort(p.soort)}</span><span class="gekozen ${q.keuze || ''}">${KEUZE[q.keuze] || (q.tekst ? 'Notitie' : '')}</span></summary>
      <div><p>${p.tekst}</p><p class="klein stil">Thema: <a href="#thema/${p.thema}?g=${c.g.id}">${THEMA[p.thema].naam}</a></p>${p.bron ? bronregel(p.bron) : ''}<div class="puntkeuze"><span class="vh" id="k-${p.id}">Wat doen jullie met: ${p.titel}</span>${knoppen('punt-id', p.id, KEUZE, q.keuze, 'k-' + p.id)}${veld('punt:' + p.id, 'Notitie', q.tekst, 2)}</div></div></details></li>`; })}</ul>`) : html`<p class="stil">Nog geen punten met deze keuze. Open een punt en kies wat jullie ermee doen.</p>`}
    <p class="klein stiller">Feit: komt direct uit een bron. Signaal: door ons berekend of gecombineerd. Ontbreekt: niet openbaar of nog niet opgevraagd.</p>`);
}
function tellers({ n, lijst }, el) {
  const t = { punten: lijst.length ? `${Object.values(n.d.punt).filter(p => p.keuze).length}/${lijst.length}` : '', vragen: Object.keys(n.d.thema).length ? `${Object.keys(n.d.thema).length}/${THEMAS.length}` : '', check: `${Object.values(n.d.check).filter(v => v === 'ja').length}/${CHECK.length}` };
  $$('[data-tel]', el).forEach(s => { s.textContent = t[s.dataset.tel] || ''; });
  $('[data-doe=wis]', el).hidden = n.isLeeg;
}

function luister(c, el) {
  const { n } = c;
  el.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b || !el.contains(b)) return;
    const d = b.dataset, aan = b.getAttribute('aria-pressed') === 'true';
    if (d.naar) $('#d-' + d.naar, el)?.scrollIntoView({ behavior: 'smooth' });
    else if (d.filter) { c.filter = d.filter; punten(c, el); $(`[data-filter=${d.filter}]`, el).focus(); }
    else if (d.puntId || d.check) {
      if (d.puntId) n.zetPunt(d.puntId, { keuze: aan ? null : d.waarde }); else n.zet('check', d.check, aan ? null : d.waarde);
      $$('button', b.parentElement).forEach(x => x.setAttribute('aria-pressed', x === b && !aan));
      if (d.puntId) { const s = $('.gekozen', b.closest('.punt')); s.className = `gekozen ${aan ? '' : d.waarde}`; s.textContent = aan ? '' : KEUZE[d.waarde]; for (const [k, v] of [['uit', 'Uitwerken'], ['na', 'Navragen']]) $(`[data-filter=${k}]`, el).textContent = `${v} (${n.tel(k)})`; }
      tellers(c, el);
    } else if (d.doe === 'print') print();
    else if (d.doe === 'wis') { if (b.dataset.zeker) { n.wis(); c.opnieuw(); } else { b.dataset.zeker = 1; b.textContent = 'Zeker weten? Klik nog een keer'; } }
    else if (d.doe === 'word') { const oud = b.innerHTML; b.disabled = true; b.textContent = 'Bezig'; try { await word(c); } catch (f) { console.error(f); b.textContent = 'Dat lukte niet'; await new Promise(k => setTimeout(k, 2500)); } b.innerHTML = oud; b.disabled = false; }
  });
  el.addEventListener('input', e => {
    const v = e.target.dataset.veld, t = e.target.value.trim(); if (!v) return;
    const [deel, ...id] = v.split(':');
    if (deel === 'vrij') n.zetVrij(t); else if (deel === 'thema') n.zet('thema', id[0], t); else n.zetPunt(id.join(':'), { tekst: t });
    tellers(c, el);
  });
}

/* ---------- Word ---------- */
const platte = h => { const d = document.createElement('div'); zet(d, h); return $$('p', d).map(p => p.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean); };

async function word({ m, g, n, lijst, kaart }) {
  const [{ Word }, reg] = await Promise.all([import('../kern/docx.js'), haal()]), vandaag = datum(new Date().toLocaleDateString('sv-SE')), w = new Word(`Gebiedsuitwerking ${g.naam}`, `Energiebeeld Drenthe, ${g.naam}, ${vandaag}`);
  const klein = t => ({ t, klein: true, grijs: true }), bronnen = new Set(['capaciteitskaart', 'woningbouwkaart', 'ibis', 'pmiek', 'osm', 'tennet', 'netbeheerders-kwartierdata']), naam = id => { bronnen.add(id); const b = reg.bronnen.find(x => x.id === id); return b ? `${b.houder}, ${b.naam}` : id; };
  w.titelblad(`Gebiedsuitwerking ${g.naam}`, `Startdocument, ${vandaag}`);
  w.alinea([klein('Gemaakt met de proefsite Energiebeeld Drenthe van de Drentse Energieaanpak. De cijfers zijn indicatief en niet gecontroleerd door de partners. Dit document stelt geen prioriteiten en zegt niets toe over aansluitingen of transportcapaciteit.')]);

  w.kop(1, 'Het gebied');
  w.tabel(kernfeiten(m, g.i).map(([a]) => a), [kernfeiten(m, g.i).map(([, b]) => ({ t: b, vet: true }))]);
  for (const t of platte(samenvatting(m, g.i))) w.alinea(t);
  const f = kaart.L.foto(), png = new Uint8Array(await (await new Promise(k => f.toBlob(k, 'image/png'))).arrayBuffer());
  w.beeld(png, f.width, f.height, `Kaart van ${g.naam} met de ruimte op het net voor extra afname, woningbouwplannen, bedrijventerreinen, energieprojecten en stations`);
  w.alinea([klein(`Kleur: ruimte op het net voor extra afname. Groen is ruimte, geel beperkte ruimte, oranje in onderzoek met wachtrij, rood tekort met wachtrij. Daaroverheen: woningbouwplannen, bedrijventerreinen, energieprojecten en stations.`)]);

  const loop = samenloop(m, g.i);
  if (loop.length > 1) {
    w.kop(1, 'Waar het samenkomt');
    w.alinea('Buurten waar meer thema\'s tegelijk spelen. De grenzen zijn gekozen voor deze site; de volgorde is een telling en geen oordeel.');
    w.tabel(['Buurt', 'Thema\'s die samenkomen'], loop.map(x => [x.gebied.naam, x.themas.map(t => THEMA[t].naam).join(', ')]), [2, 5]);
    for (const t of THEMAS) w.punt([{ t: t.naam + ': ', vet: true }, SAMENLOOP[t.id][0].toLowerCase()]);
  }

  const SOORT = { feit: 'Feit', signaal: 'Signaal', mist: 'Ontbreekt' };
  w.kop(1, 'Wat er speelt');
  w.alinea('Feit: komt direct uit een bron. Signaal: berekend of gecombineerd, om samen na te lopen. Ontbreekt: niet openbaar of nog niet opgevraagd.');
  for (const [id, titel] of GROEPEN) {
    const l = lijst.filter(p => p.groep === id); if (!l.length) continue;
    w.kop(2, titel);
    w.tabel(['Punt', 'Wat we weten', 'Keuze en notitie'], l.map(p => { const q = n.d.punt[p.id] || {}; return [[{ t: p.titel, vet: true }, klein(` (${SOORT[p.soort].toLowerCase()})`)], [p.tekst, ...(p.bron ? [klein(` Bron: ${naam(p.bron)}.`)] : [])], [...(q.keuze ? [{ t: KEUZE[q.keuze] + (q.tekst ? ': ' : ''), vet: true }] : []), q.tekst || '']]; }), [3, 5, 3]);
  }

  w.kop(1, 'Vragen per thema');
  for (const t of THEMAS) { w.kop(2, t.naam); for (const v of t.uitwerking) w.punt(v); if (n.d.thema[t.id]) for (const r of n.d.thema[t.id].split('\n')) w.alinea(r); else w.ruimte(2); }

  const start = await startcijfers(m, g.i);
  if (start) { bronnen.add('etm'); for (const r of start.rijen) bronnen.add(r.bron); w.kop(1, 'Startcijfers in het ETM'); startWord(w, start, g.naam); }

  await visieWord(w, m, g.i); bronnen.add('visies').add('regels');
  w.kop(1, 'Klaar voor de volgende stap');
  w.tabel(['Controlevraag', 'Stand'], CHECK.map(([id, v]) => [v, STAND[n.d.check[id]] || '']), [6, 1]);
  w.kop(1, 'Notities');
  if (n.d.vrij) for (const r of n.d.vrij.split('\n')) w.alinea(r); else w.ruimte(5);

  w.kop(1, 'Bijlage: cijfers');
  for (const [t, l] of cijfers(m, g.i)) { w.kop(2, t.naam); w.tabel(['Cijfer', g.naam, 'Drenthe', 'Bron'], l.map(([a, b, d, br]) => [a, { t: b, vet: true }, d, klein(naam(br))]), [4, 2, 2, 3]); }
  w.kop(1, 'Bijlage: bronnen');
  w.tabel(['Bron', 'Periode', 'Voorwaarden'], reg.bronnen.filter(b => bronnen.has(b.id)).map(b => [`${b.houder}, ${b.naam}`, b.peil, b.licentie]), [5, 2, 3]);
  w.alinea([klein('Gezamenlijke netbeheerders 2026. De gezamenlijke regionale netbeheerders behouden hun intellectuele eigendomsrechten (zoals het databankenrecht).')]);

  bewaarAls(w.bestand(), `gebiedsuitwerking-${g.id.replace(/\//g, '-')}.docx`);
}
