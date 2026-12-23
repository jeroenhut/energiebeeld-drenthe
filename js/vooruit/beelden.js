/** Grafieken die Vooruitkijken deelt met de thema's: de jaren onder elkaar, de pieken op het net en de plek tussen de provincies. */
import { html, nl } from '../kern/basis.js';
import { JAREN } from '../kern/etm.js';
import { NETTEN, BUREN, plek } from '../inhoud/etm.js';

/** Verschil met 2023: in procenten, en vanaf vijf keer zoveel als veelvoud. */
const anders = (nu, straks) => { const f = straks / nu; return !nu ? '' : f < .01 ? 'weg' : f >= 5 ? `${nl(f)} keer` : Math.abs(f - 1) < .005 ? 'gelijk' : `${f > 1 ? '+' : '−'}${nl(Math.abs(f - 1) * 100)}%`; };

/** Per jaar een gestapelde balk op dezelfde schaal, met de waarden van het gekozen jaar in de legenda. verschil: zet het verschil met 2023 erachter, of 'deel': het aandeel in dat jaar. meer(sleutel): adres met meer over dat deel. */
export function jaarbalken(delen, j, eenheid, maal, verschil = true, namen = JAREN, meer = null) {
  const per = JAREN.map(x => delen(x)), som = per.map(l => l.reduce((t, d) => t + d.v, 0)), top = Math.max(...som), i = JAREN.indexOf(j), f = v => nl(v * maal, v * maal < 10 ? 1 : 0);
  const mee = per[0].map((d, k) => k).filter(k => Math.max(...per.map(l => l[k].v)) > top * .004);
  return html`<div class="jaarbalken" role="img" aria-label="${JAREN.map((x, n) => `${namen[n]}: ${f(som[n])} ${eenheid}`).join(', ')}">${JAREN.map((x, n) => html`<div class="${x === j ? 'nu' : ''}"><span>${namen[n]}</span><span class="stapel" style="width:${(som[n] / top * 100).toFixed(1)}%">${mee.map(k => per[n][k]).filter(d => d.v > 0).map(d => html`<i ${meer ? html`data-naar="${meer(d.k)}" title="${d.naam}: ${f(d.v)} ${eenheid}"` : ''} style="flex:${d.v.toFixed(3)} 1 0;background:${d.kleur}"></i>`)}</span><b>${f(som[n])}</b></div>`)}</div>
    ${mee.length < 2 ? '' : html`<ul class="jaarleg">${mee.filter(k => verschil !== 'deel' || per[i][k].v > 0).map(k => html`<li><i style="background:${per[0][k].kleur}"></i><span>${meer ? html`<a href="${meer(per[0][k].k)}">${per[0][k].naam}</a>` : per[0][k].naam}</span><b>${f(per[i][k].v)}</b><span class="stiller">${verschil === 'deel' ? `${nl(per[i][k].v / som[i] * 100)}%` : j === 2023 || !verschil ? eenheid : per[0][k].v < top * .005 ? per[i][k].v < top * .005 ? '' : 'nieuw' : anders(per[0][k].v, per[i][k].v)}</span></li>`)}</ul>`}`;
}

const piekbalk = (v, top, soort, naam) => html`<div class="piek ${soort}"><span class="baan"><i style="width:${(v / top * 100).toFixed(1)}%"></i></span><b>${nl(v)}</b><span>${naam}</span></div>`;
/** Hoogste afname en teruglevering per netvlak in 2040 en 2050. Voor 2023 geeft het ETM één piek, zonder richting; begin: teken die als streepje. meer(net): adres met meer over dat net. */
export function netbalken(etm, g, j, begin = true, meer = null) {
  const w = (k, wat, x = j) => etm.w(`net.${k}_${wat}`, g, x) || 0, nu = j === 2023;
  const top = Math.max(...NETTEN.flatMap(([k]) => (begin ? JAREN : [2040, 2050]).map(x => w(k, 'net_piek', x))));
  return html`<div class="netbalken">${NETTEN.map(([k, naam, uitleg]) => html`<div><p><b>${meer ? html`<a href="${meer(k)}">${naam}</a>` : naam}</b> <span class="stil klein">${uitleg}</span></p><div class="baanvak${begin ? '' : ' los'}" style="--start:${(begin ? w(k, 'net_piek', 2023) / top * 100 : 0).toFixed(1)}%">
      ${nu ? piekbalk(w(k, 'net_piek'), top, '', 'hoogste piek') : [piekbalk(w(k, 'afname'), top, 'af', 'afname'), piekbalk(w(k, 'terug'), top, 'te', 'teruglevering')]}</div></div>`)}
    <p class="klein stil legregel">${nu ? 'In megawatt. Voor 2023 geeft het model één piek, zonder richting.' : html`In megawatt, in het drukste uur van ${j}.${begin ? html` <span><em></em>hoogste piek in 2023</span>` : ''}`}</p></div>`;
}
/** Eén netvlak door de jaren. */
export function piekjaren(etm, g, k) {
  const w = (wat, j) => etm.w(`net.${k}_${wat}`, g, j) || 0, top = Math.max(w('net_piek', 2023), ...[2040, 2050].flatMap(j => [w('afname', j), w('terug', j)]));
  return html`<div class="netbalken">${JAREN.map(j => html`<div><p><b>${j}</b></p><div class="baanvak los">${j === 2023 ? piekbalk(w('net_piek', j), top, '', 'hoogste piek') : [piekbalk(w('afname', j), top, 'af', 'afname'), piekbalk(w('terug', j), top, 'te', 'teruglevering')]}</div></div>`)}<p class="klein stil legregel">In megawatt. Voor 2023 geeft het model één piek, zonder richting.</p></div>`;
}

/** Eén cijfer als strook: alle provincies als streepje, Drenthe en de buren als teken. */
export function provinciestrook(k) {
  const l = Object.entries(k.w).filter(([c]) => c !== 'NL'), v = l.map(x => x[1]), a = Math.min(...v, k.w.NL), z = Math.max(...v, k.w.NL), x = w => (2 + (w - a) / (z - a || 1) * 96).toFixed(1) + '%';
  return html`<span class="snaam">${k.naam}</span><span class="swaarde"><b>${nl(k.w.PV22, k.d).replace('-', '−')}</b> ${k.eenheid}</span>
    <span class="sbaan" aria-hidden="true">${l.map(([, w]) => html`<i style="left:${x(w)}"></i>`)}<i class="nl" style="left:${x(k.w.NL)}"></i>${BUREN.map(([g, , t]) => html`<i class="${t}" style="left:${x(k.w[g])}"></i>`)}<i class="dr" style="left:${x(k.w.PV22)}"></i></span>
    <span class="splek">${plek(k)}, ${k.jaar}</span><span class="vh">Nederland ${nl(k.w.NL, k.d)}${BUREN.map(([g, naam]) => `, ${naam} ${nl(k.w[g], k.d)}`).join('')}</span>`;
}
export const strookleg = () => html`<ul class="stapelleg teken"><li><i class="dr"></i>Drenthe</li>${BUREN.map(([, n, t]) => html`<li><i class="${t}"></i>${n}</li>`)}<li><i class="nl"></i>Nederland</li></ul>`;
