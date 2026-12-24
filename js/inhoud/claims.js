/** De ruimteclaims in woorden en cijfers, naast de kaart: per soort wat er ligt en wat erbij moet, en een tabel per deelgebied. */
import { html, nl } from '../kern/basis.js';
import { SOORTEN, teken } from '../kaart/ruimteclaims.js';
import { bronregel } from '../paginas/bronnen.js';

const w = (m, k, i) => m.waarde(k, i), pct = v => v == null ? 'onbekend' : v > 0 && v < 1 ? 'minder dan 1%' : `${nl(v)}%`;

export function claimlijst(m, i) {
  const wo = w(m, 'wbn', i), ha = w(m, 'uitg', i), tekst = {
    wonen: wo ? html`<b>${nl(wo)} woningen</b> in plannen van gemeenten` : m.gebieden[i].id === 'aa-en-hunze' ? html`De gemeente noemt zelf 34 projecten met <b>929 woningen</b>, zonder plek. In de landelijke bron staan ze niet` : 'Geen woningbouwplannen bekend',
    werken: ha ? html`<b>${nl(ha, ha < 10 ? 1 : 0)} hectare</b> bedrijventerrein is nog uit te geven` : 'Geen uitgeefbaar bedrijventerrein bekend',
    energie: 'Nieuwe en grotere stroomstations, kabels, een waterstofleiding, zonneparken en ondergrondse opslag',
    water: html`Op <b>${pct(w(m, 'gwb', i))}</b> van het gebied is het grondwater beschermd${i ? '' : '. Ook beekdalen en waterberging vragen ruimte'}`,
    natuur: html`<b>${pct(w(m, 'nnn', i))}</b> hoort bij het Natuurnetwerk, <b>${pct(w(m, 'n2k', i))}</b> is Natura 2000-gebied`,
    land: 'De Nedersaksenlijn, regels rond vliegveld Eelde en meer oefenterrein voor Defensie',
  };
  return html`<ul class="claimlijst">${SOORTEN.filter(s => !i || !['energie', 'land'].includes(s.id)).map(s => html`<li>${teken(s.id)}<p>${tekst[s.id]}</p></li>`)}</ul>${i ? html`<p class="klein stil">Welke grote opgaven voor energie, spoor en defensie hier spelen, staat hieronder.</p>` : ''}
    ${bronregel(['woningbouwkaart', 'ibis', 'pmiek', 'provincies-water', 'provincies-natuur', 'ruimtelijke-opgaven'])}`;
}

/** Vier claims naast elkaar per gemeente, wijk of buurt. */
export function claimtabel({ m, s, t, link }) {
  const l = m.gebieden[s.i].kinderen.length ? m.onder(s.i) : m.gelijken(s.i), naam = { gemeente: 'gemeente', wijk: 'wijk', buurt: 'buurt', cluster: 'energiecluster' }[m.gebieden[l[0]].soort];
  const r = l.map(j => [j, w(m, 'wbn', j), w(m, 'uitg', j), w(m, 'gwb', j), w(m, 'nnn', j)]).sort((a, b) => m.gebieden[a[0]].naam.localeCompare(m.gebieden[b[0]].naam, 'nl')), f = (v, e = '') => v == null ? '–' : v ? nl(v, v < 10 && !e && v % 1 ? 1 : 0) + e : '0' + e;
  return html`<section><h2 class="tussenkop">Claims per ${naam}</h2><div class="${r.length > 14 ? 'kort' : ''}"><table class="tabel claimtabel"><thead><tr><th scope="col"><span class="vh">${naam}</span></th><th scope="col" class="g">Woningen</th><th scope="col" class="g">Terrein, ha</th><th scope="col" class="g">Water</th><th scope="col" class="g">Natuur</th></tr></thead>
    <tbody>${r.map(([j, a, b, c, d]) => html`<tr><th scope="row"><a href="${link({ thema: t.id, gebied: m.gebieden[j].id })}">${m.gebieden[j].naam}</a></th><td class="g">${f(a)}</td><td class="g">${f(b)}</td><td class="g">${f(c, '%')}</td><td class="g">${f(d, '%')}</td></tr>`)}</tbody></table></div>
    ${r.length > 14 ? html`<button type="button" class="meer" data-meer>Toon alle ${r.length}</button>` : ''}<p class="klein stiller">Woningen in plannen, uitgeefbaar bedrijventerrein, grondwaterbescherming en Natuurnetwerk. De percentages kunnen overlappen. Van Aa en Hunze staat geen enkel woningbouwplan in deze bron; de gemeente heeft een eigen lijst met 929 woningen.</p></section>`;
}
