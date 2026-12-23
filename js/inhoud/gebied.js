/** Teksten en cijfers over één gebied, voor de gebiedspagina en het dossier. */
import { html, nl, nlv, energie, opsom } from '../kern/basis.js';
import { THEMAS } from './themas.js';
import { aandeelStatus } from './signalen.js';

export function soortnaam(m, i) {
  const g = m.gebieden[i];
  if (g.soort === 'provincie') return 'Provincie';
  if (g.soort === 'cluster') return `Energiecluster met ${opsom(g.kinderen.map(j => m.gebieden[j].naam))}`;
  if (g.soort === 'gemeente') return `Gemeente in energiecluster ${m.gebieden[g.ouder].naam.slice(-1)}`;
  return `${g.soort === 'wijk' ? 'Wijk' : 'Buurt'} in de gemeente ${m.gebieden[m.gemeenteVan(i)].naam}`;
}

export function kernfeiten(m, i) {
  const W = k => m.waarde(k, i);
  return [['Inwoners', nl(W('inw'))], ['Woningen', nl(W('won'))], ['Land', nl(W('land') ?? m.gebieden[i].ha) + ' ha'], ['Hoogste afname', W('paf') == null ? 'niet bekend' : nlv(W('paf')) + ' MW']];
}

/** Korte vergelijking met Drenthe: aandeel bij hoeveelheden, verschil bij gemiddelden. */
export function naast(m, k, i) {
  const v = m.waarde(k, i), d = m.waarde(k, 0);
  if (!i || !d || v == null) return '';
  if (m.isSom(k)) return `${nl(v / d * 100, v / d < .1 ? 1 : 0)}% van Drenthe`;
  if (m.tekst(k, v) === m.tekst(k, d)) return 'gelijk aan Drenthe';
  if (!m.alsHoogte(k) && !m.kolommen[k].eenheid.startsWith('%')) { const p = Math.round((v / d - 1) * 100); return Math.abs(p) < 2 ? 'gelijk aan Drenthe' : `${Math.abs(p)}% ${p > 0 ? 'meer' : 'minder'} dan in Drenthe (${m.tekst(k, d, true)})`; }
  return `Drenthe: ${m.tekst(k, d, true)}`;
}

export function samenvatting(m, i) {
  const g = m.gebieden[i], W = k => m.waarde(k, i), tekort = aandeelStatus(m, i, 'naf', 3), deel = i ? W('af') / m.waarde('af', 0) * 100 : null, plannen = [W('wbn') ? `${nl(W('wbn'))} extra woningen` : '', W('uitg') ? `${nl(W('uitg'), W('uitg') < 10 ? 1 : 0)} hectare uitgeefbaar bedrijventerrein` : ''].filter(Boolean);
  return html`<p>${W('af') == null ? `Voor ${g.naam} zijn de meetgegevens afgeschermd, omdat er te weinig aansluitingen zijn.` : html`${g.naam} haalde in een jaar ${energie(W('af'))} stroom van het net${deel ? ` (${nl(deel, deel < 10 ? 1 : 0)}% van Drenthe)` : ''} en leverde ${energie(W('tl'))} terug.`}
    ${tekort > 99 ? 'Voor extra afname is er in het hele gebied een tekort op het net.' : tekort >= 1 ? `${nl(tekort)}% van de huishoudens woont waar een tekort is voor extra afname.` : W('naf') === 2 ? 'Of er ruimte is voor extra afname, wordt nog onderzocht.' : 'Voor extra afname is hier nog geen tekort gemeld.'}</p>
    ${plannen.length || W('kk') ? html`<p>${plannen.length ? `In openbare plannen staan ${opsom(plannen)}. ` : ''}${W('kk') ? `We vonden ${W('kk') === 1 ? 'één plek' : nl(W('kk')) + ' signalen'} waar vraag, opwek, warmte of ruimte te combineren ${W('kk') === 1 ? 'is' : 'zijn'}.` : ''}</p>` : ''}`;
}

/** Alle cijfers van een gebied per thema: [thema, [naam, waarde, waarde in Drenthe, bron]]. */
export const cijfers = (m, i) => THEMAS.map(t => [t, t.kolommen.map(k => [k, m.waarde(k, i)]).filter(([, v]) => v != null).map(([k, v]) => [m.kolommen[k].naam, m.tekst(k, v), m.tekst(k, m.waarde(k, 0)), m.kolommen[k].bron])]).filter(([, l]) => l.length);
