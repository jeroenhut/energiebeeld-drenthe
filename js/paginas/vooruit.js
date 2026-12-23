/** Vooruitkijken: het landelijke scenario voor 2040 en 2050 in het Energietransitiemodel, voor Drenthe, de buurprovincies en Nederland. */
import { html, zet, $, icoon } from '../kern/basis.js';
import { laadEtm, JAREN } from '../kern/etm.js';
import { GEBIEDEN, TABS } from '../inhoud/etm.js';
import { VROEGER } from '../inhoud/vroeger.js';

const MAAK = { nu: () => import('../vooruit/nu.js'), uren: () => import('../vooruit/uren.js'), buren: () => import('../vooruit/buren.js'), verschil: () => import('../vooruit/verschil.js'), uitgangspunten: () => import('../vooruit/uitgangspunten.js') };
/** Welke keuzes een tabblad gebruikt: gebied, jaar en of 2023 erbij hoort. */
const KEUZE = { nu: [true, true], uren: [true, true], buren: [false, false], verschil: [false, false], uitgangspunten: [false, false] };

/** De jaren van vroeger zijn er alleen voor de energiestromen van Drenthe. */
const kanTerug = (tab, g) => tab === 'nu' && g === 'drenthe';
/** Adres van een blad; kijk opent het paneel met meer over een onderdeel. */
export const adres = (tab, g = 'drenthe', j = 2050, kijk = null) => { if (VROEGER.includes(j) && (kijk || !kanTerug(tab, g))) j = 2050; const q = new URLSearchParams({ ...(g === 'drenthe' ? {} : { g }), ...(j === 2050 ? {} : { j }), ...(kijk ? { kijk } : {}) }).toString(); return `#vooruit/${tab}${q && '?' + q}`; };

function stand(r) {
  const tab = MAAK[r.tab] ? r.tab : 'nu', g = GEBIEDEN.find(x => x[0] === r.q.g) || GEBIEDEN[0], kijk = r.q.kijk, jaar = +r.q.j, j = JAREN.includes(jaar) || (VROEGER.includes(jaar) && kanTerug(tab, g[0]) && !kijk) ? jaar : 2050;
  return { tab, id: g[0], g: g[1], naam: g[2], j, naar: r.q.naar, k: r.q.k, kijk };
}

export async function toon(el, r) {
  const etm = await laadEtm();
  zet(el, html`<div class="wikkel sectie vooruit"><header><h1>Vooruitkijken naar 2050</h1>
    <p>Hoeveel energie is er straks nodig, waar komt die vandaan en wanneer is er te weinig? Dit is het landelijke scenario Koersvaste Middenweg, waar alle energiebeelden mee beginnen. Het is doorgerekend in het Energietransitiemodel (ETM) en nog niet door Drenthe aangepast.</p></header>
    <nav class="vtabs" aria-label="Onderdelen"></nav><div class="vkeuze"></div><div class="vblad"></div></div>`);
  let blad = null, nu = null, beurt = 0;
  const spring = id => { const d = id && document.getElementById(id); if (!d) return; if (d.tagName === 'DETAILS') d.open = true; d.scrollIntoView(); };

  async function werkBij(r) {
    const s = stand(r), mijn = ++beurt, [metGebied, metJaar] = KEUZE[s.tab];
    zet($('.vtabs', el), html`${TABS.map(([t, naam]) => html`<a href="${adres(t, s.id, s.j)}" ${t === s.tab ? html`aria-current="page"` : ''}>${naam}</a>`)}`);
    zet($('.vkeuze', el), html`${metGebied ? html`<div class="keuzes" role="group" aria-label="Gebied">${GEBIEDEN.map(([id, , naam]) => html`<a href="${adres(s.tab, id, s.j)}" ${id === s.id ? html`aria-current="true"` : ''}>${naam}</a>`)}</div>` : ''}
      ${metJaar ? html`<div class="jaren ${kanTerug(s.tab, s.id) ? 'lang' : ''}">${(kanTerug(s.tab, s.id) ? [['Vroeger', VROEGER], ['Nu', [2023]], ['Straks', [2040, 2050]]] : [['Jaar', JAREN]]).map(([naam, l]) => html`<div class="keuzes" role="group" aria-label="${naam}">${l.map(j => html`<a href="${adres(s.tab, s.id, j)}" ${j === s.j ? html`aria-current="true"` : ''}>${j}</a>`)}</div>`)}</div>` : ''}`);
    const chip = $('.jaren.lang [aria-current]', el), rij = chip?.closest('.jaren'); if (rij) rij.scrollLeft = chip.offsetLeft - rij.clientWidth / 2;
    $('.vkeuze', el).hidden = !metGebied && !metJaar;
    if (blad && nu === s.tab) { await blad.werkBij(s); spring(s.naar); return; }
    blad?.weg?.(); blad = null; nu = s.tab;
    const vak = document.createElement('div'); vak.className = 'vblad'; $('.vblad', el).replaceWith(vak);   // een eigen vak per blad: de luisteraars van het vorige blad gaan mee weg
    zet(vak, html`<p class="stil" style="padding:40px 0">De cijfers worden opgehaald.</p>`);
    const mod = await MAAK[s.tab]();
    if (mijn !== beurt || !el.contains(vak)) return;
    zet(vak, '');
    blad = await mod.maak(vak, etm, s);
    if (mijn === beurt) spring(s.naar);
  }
  await werkBij(r);
  return { werkBij, weg: () => blad?.weg?.() };
}

/** Verwijzing onder elk onderdeel: waar komen deze cijfers vandaan. */
export const etmBron = tekst => html`<p class="bronregel">${tekst} Bron: <a href="#bronnen?b=etm-km">Koersvaste Middenweg in het Energietransitiemodel</a>.</p>`;
export const naarEtm = (etm, g, j) => { const a = etm.adres(g, j); return a ? html`<a class="knop stil2 klein2" href="${a}" rel="noopener">Open dit scenario in het ETM ${icoon('pijl')}</a>` : ''; };
