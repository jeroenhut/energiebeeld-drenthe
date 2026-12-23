/**
 * Het paneel met alles over één sector, energiebron of deel van het net. Schuift open vanuit het stroombeeld en de indicatoren.
 * Het onderdeel staat in het adres (kijk=vervoer): zo is een paneel te delen en sluit de knop Terug het weer.
 */
import { html, zet, $, nl, icoon } from '../kern/basis.js';
import { json } from '../kern/data.js';
import { JAREN, SOORT, PJ_TWH, knoppen } from '../kern/etm.js';
import { balken } from '../kern/grafiek.js';
import { laadModel } from '../kern/model.js';
import { GEBIEDEN, SECTOREN, BRONCODE } from '../inhoud/etm.js';
import { THEMA } from '../inhoud/themas.js';
import { DIEPER, DIEPGROEPEN } from '../inhoud/dieper.js';
import { verschil } from '../inhoud/straks.js';
import { adres } from '../paginas/vooruit.js';
import { jaarbalken, piekjaren } from './beelden.js';
import { bouwer } from './bouwer.js';
import { schakelaar, aantal } from './bouwpaneel.js';

const DR = 'PV22', NOEM = { PJ: 'petajoule', TWh: 'terawattuur' };

/** De cijfers van één gebied, met de namen die inhoud/dieper.js gebruikt. */
function cijfers([, g, naam], { etm, stromen, schuif, m, takken, buren, knop }) {
  const lijst = (j, h) => stromen[h]?.[SOORT[j]], tel = (l, f) => l ? l.filter(f).reduce((t, x) => t + x[2], 0) : null;
  const c = {
    etm, schuif, m, takken, knop, g, naam,
    w: (k, j, h = g) => etm.w(k, h, j) ?? 0, som: (l, j, h = g) => etm.som(l, h, j),
    /** Van een bron of tussenstap naar een gebruiker. Voor Nederland zijn er geen stromen: dan 0. */
    stroom: (j, van, naar, h = g) => tel(lijst(j, h), x => x[0] === van && x[1] === naar) ?? 0,
    uitBron: (j, van, h = g) => tel(lijst(j, h), x => x[0] === van), naarDoel: (j, doel, h = g) => tel(lijst(j, h), x => x[1] === doel),
    /** De stand van een of meer schuifjes samen; vast: in de modelversie die niet verandert. */
    zet: (ids, j, vast) => ids.every(id => schuif.get(id)?.w[g]) ? ids.reduce((t, id) => t + (schuif.get(id).w[g][JAREN.indexOf(j) + (vast ? 2 : 0)] ?? 0), 0) : null,
    balans: (j, h = g) => etm.balans[h]?.[SOORT[j]], totaal: j => SECTOREN.reduce((t, s) => t + etm.som(s.c, g, j), 0),
    /** Zon en wind van hier. Voor 2023 wat het CBS telde, want in het model staan zonneparken dan dubbel. */
    eigen: j => j === 2023 ? etm.gemeten[g].zon + etm.gemeten[g].wind : etm.som(['stroomaanbod.solar_pv_roof', 'stroomaanbod.solar_pv_on_land', 'stroomaanbod.wind_onshore'], g, j),
    buur: (id, h) => buren.k.find(k => k.id === id)?.w[h],
  };
  return c;
}

/** Eén zin met het cijfer waar het om gaat. */
function kern(c, d, j, id) {
  if (d.net) {
    const j2 = j === 2023 ? 2050 : j, [af, te] = ['afname', 'terug'].map(r => c.w(`net.${id}_${r}`, j2)), [hoog, laag] = te > af ? ['teruglevering', 'afname'] : ['afname', 'teruglevering'];
    return `In ${j2} is de hoogste piek ${hoog}: ${nl(Math.max(af, te))} megawatt, tegen ${nl(Math.min(af, te))} megawatt ${laag}.`;
  }
  const [eenheid, maal] = d.maat, v = d.hoofd(c, j, c.g) ?? 0, nu = d.hoofd(c, 2023, c.g) ?? 0, f = x => nl(x * maal, x * maal < 1 ? 2 : x * maal < 10 ? 1 : 0), q = v / nu;
  const deel = d.deel && c.totaal(j) ? ` Dat is ${nl(v / c.totaal(j) * 100)}% van alle energie in ${c.naam}.` : '';
  if (!v && !nu) return d.hoofd(c, j, c.g) == null ? `Voor ${c.naam} staat dit cijfer niet op deze site, voor de provincies wel.` : `In ${c.naam} komt dit in het landelijke scenario niet voor.`;
  if (j === 2023) return `In 2023 ging het om ${f(v)} ${NOEM[eenheid]}.${deel}`;
  return `In ${j} gaat het om ${f(v)} ${NOEM[eenheid]}${nu < v * .02 ? '. In 2023 was er nog bijna niets' : q > 1.95 ? `, ${nl(q, q < 10 ? 1 : 0)} keer zoveel als in 2023` : Math.abs(q - 1) < .015 ? ', evenveel als in 2023' : `, ${nl(Math.abs(q - 1) * 100)}% ${q < 1 ? 'minder' : 'meer'} dan in 2023`}.${deel}`;
}

/** Hetzelfde cijfer per inwoner, voor alle vijf de gebieden. */
function perInwoner(c, d, j, id) {
  if (d.net || d.buren === false || d.buren && c.g === 'NL') return '';
  const twh = d.maat[0] === 'TWh', rijen = GEBIEDEN.filter(x => !d.buren || x[1] !== 'NL').map(([g, code, naam]) => { const v = d.hoofd(c, j, code), n = c.w('dashboard.inwoners', j, code); return { naam, v: v == null || !n ? null : v * (twh ? PJ_TWH * 1e9 : 1e6) / n, nu: code === c.g, link: code === c.g ? null : adres('nu', g, j, id) }; }).filter(r => r.v != null);
  const top = Math.max(...rijen.map(r => r.v));
  return rijen.length < 2 || !top ? '' : html`<section><h3>Per inwoner, naast de buren</h3>${balken(rijen, { eenheid: twh ? 'kWh' : 'GJ', dec: twh || top >= 100 ? 0 : 1, kleur: 'var(--accent)' })}<p class="klein stil">In ${j}, volgens hetzelfde scenario.</p></section>`;
}

function perGemeente(c, d) {
  const q = c.g === DR && d.gemeente?.(c); if (!q) return '';
  const rijen = c.m.gemeenten.map(i => { const g = c.m.gebieden[i]; return { naam: g.naam, v: q.w(i), link: d.thema ? `#thema/${d.thema}?g=${g.id}` : `#gebied/${g.id}` }; }).filter(r => Number.isFinite(r.v) && (!q.leeg || r.v >= .5)).sort((a, b) => b.v - a.v);
  return html`<section><h3>Nu, per gemeente</h3><p class="klein stil">${q.kop}</p>${balken(rijen, { eenheid: q.eenheid, dec: q.dec ?? 0, kleur: 'var(--vraag)' })}${q.noot || q.leeg ? html`<p class="klein stil">${q.noot || q.leeg}</p>` : ''}</section>`;
}

/** Keuzes uit Bouw je scenario die hier het meeste uitmaken, met een schakelaar om ze meteen mee te nemen. */
function keuzes(c, d, b) {
  if (c.g !== DR) return '';
  const effect = k => Math.max(...d.meet.map(q => b.d.klein(k.id, q) ? 0 : Math.abs(b.d.pct(k.id, q))));
  const ids = d.knoppen || b.d.knoppen.filter(k => k.soort !== 'samen').map(k => [k.id, effect(k)]).filter(x => x[1]).sort((p, q) => q[1] - p[1]).slice(0, 3).map(x => x[0]);
  return !ids.length ? '' : html`<section class="diepkeuzes"><h3>Keuzes die verschil maken</h3><ul>${ids.map(id => html`<li>${schakelaar(b, id)}<div><a href="#vooruit/verschil?naar=r-${id}">${b.d.knop(id).naam}</a><span>${verschil(c, id, d.meet ? k => d.meet.includes(k) : undefined)}</span></div></li>`)}</ul><p class="klein" data-diep="scenario"></p></section>`;
}
const scenario = b => b.aan.length ? html`In jouw scenario ${b.aan.length === 1 ? 'staat' : 'staan'} nu ${aantal(b.aan.length)} aan. <a href="${b.adres}">Bekijk wat dat samen doet</a>` : html`Zet een keuze aan en neem die mee naar <a href="#vooruit/verschil">Bouw je scenario</a>.`;

export class Dieper {
  constructor(vak, etm) {
    this.etm = etm; this.vanHier = false;
    this.d = vak.appendChild(document.createElement('dialog')); this.d.className = 'dieper'; this.d.setAttribute('aria-labelledby', 'dieper-h');
    this.d.addEventListener('click', e => {
      if (e.target === this.d || e.target.closest('[data-diep=sluit]')) { this.d.close(); return; }
      const zetknop = e.target.closest('[data-zet]'), chip = e.target.closest('[data-kijk]');
      if (zetknop) this.b.wissel(zetknop.dataset.zet);
      // Bladeren in het paneel vervangt het adres, zodat Terug in één keer sluit.
      if (chip) { e.preventDefault(); location.replace(chip.href); }
    });
    this.d.addEventListener('close', () => {
      if (!this.s?.kijk) return;
      const { id, j } = this.s; this.s = null;
      if (this.vanHier) history.back(); else location.replace(adres('nu', id, j));
    });
  }
  async laad() {
    const [stromen, schuif, m, trends, buren, knop, b] = await Promise.all([json('etm/stromen'), json('etm/schuifjes'), laadModel(), json('trends'), json('buren'), knoppen(), bouwer()]);
    this.b = b; this.data = { etm: this.etm, stromen, schuif: new Map(schuif.map(x => [x.id, x])), m, takken: trends.takken, buren, knop };
    this.stop = b.volg(() => this.keuze());
  }
  keuze() {
    for (const k of this.d.querySelectorAll('[data-zet]')) k.setAttribute('aria-checked', this.b.heeft(k.dataset.zet));
    const p = $('[data-diep=scenario]', this.d); if (p) zet(p, scenario(this.b));
  }

  /** Volgt het adres: met kijk gaat het paneel open of naar een ander onderdeel, zonder kijk gaat het dicht. */
  async volg(s, vanHier) {
    if (!s.kijk) { this.s = null; if (this.d.open) this.d.close(); return; }
    if (!this.d.open) this.vanHier = vanHier;
    this.s = s;
    if (!this.data) await (this.laden ||= this.laad());
    if (this.s !== s || !this.d.isConnected) return;
    this.teken(s);
    if (!this.d.open) this.d.showModal();
    this.d.scrollTop = 0; $('#dieper-h', this.d).focus({ preventScroll: true });
  }
  teken({ id, j, kijk }) {
    const gebied = GEBIEDEN.find(x => x[0] === id), c = cijfers(gebied, this.data), d = DIEPER[kijk], hier = c.g === DR;
    const heeft = k => { const x = DIEPER[k]; return x.net || JAREN.some(y => (x.hoofd(c, y, c.g) || 0) > .005); }, [groep, leden] = DIEPGROEPEN.find(x => x[1].includes(kijk));
    const delen = d.delen?.(c), beeld = d.net ? piekjaren(this.etm, c.g, kijk) : JAREN.some(y => delen(y).reduce((t, x) => t + x.v, 0) > 0) ? jaarbalken(delen, j, d.maat[0], d.maat[1], d.kaal ? 'deel' : true) : null;
    const rijen = (d.rijen?.(c) || []).filter(r => r[1].some(Boolean));
    zet(this.d, html`<div class="diepkop"><nav class="keuzes" aria-label="${groep}">${leden.filter(heeft).map(k => html`<a href="${adres('nu', id, j, k)}" data-kijk="${k}" ${k === kijk ? html`aria-current="true"` : ''}>${DIEPER[k].naam}</a>`)}</nav><button type="button" class="diepsluit" data-diep="sluit" aria-label="Sluiten">${icoon('sluit')}</button></div>
      <div class="diepblad">
        <header><p class="klein stil">${c.naam} in het landelijke scenario</p><h2 id="dieper-h" tabindex="-1">${d.naam}</h2><p class="stil">${typeof d.wat === 'function' ? d.wat(c) : d.wat}</p></header>
        ${beeld ? html`<figure><p class="diepzin">${kern(c, d, j, kijk)}</p><figcaption>${d.net ? 'Hoogste piek per jaar' : `${d.kop}, in ${NOEM[d.maat[0]]}`}</figcaption>${beeld}</figure>` : html`<p class="diepzin">${kern(c, d, j, kijk)}</p>`}
        <p>${d.tekst(c)}</p>
        ${rijen.length ? html`<section><h3>Waar het scenario mee rekent</h3><div class="schuif"><table class="kaal"><thead><tr><td></td>${JAREN.map(y => html`<th scope="col" class="${y === j ? 'nu' : ''}">${y}</th>`)}</tr></thead><tbody>${rijen.map(([naam, w, schuifje]) => html`<tr><th scope="row">${hier && c.schuif.has(schuifje) ? html`<a href="#vooruit/uitgangspunten?naar=s-${schuifje}">${naam}</a>` : naam}</th>${w.map((v, i) => html`<td class="${JAREN[i] === j ? 'nu' : ''}">${v || '–'}</td>`)}</tr>`)}</tbody></table></div></section>` : ''}
        ${hier && d.let ? html`<aside class="dieplet"><h3>Klopt dit voor Drenthe?</h3><p>${d.let(c)}</p>${d.thema ? html`<p><a href="#vooruit/uitgangspunten?naar=a-${d.thema}">Loop de uitgangspunten na</a></p>` : ''}</aside>` : ''}
        ${keuzes(c, d, this.b)}
        ${perGemeente(c, d)}
        ${perInwoner(c, d, j, kijk)}
        <div class="knoppen">${d.thema ? html`<a class="knop klein2" href="#thema/${d.thema}">${icoon(THEMA[d.thema].icoon)} ${THEMA[d.thema].naam} op de kaart</a>` : ''}${(d.verder || []).map(([tab, naam]) => html`<a class="knop stil2 klein2" href="${adres(tab, tab === 'buren' ? 'drenthe' : id, tab === 'buren' ? 2050 : j)}">${naam}</a>`)}</div>
        <p class="bronregel">Bron: <a href="#bronnen?b=etm-km">Koersvaste Middenweg in het Energietransitiemodel</a>. Hoe het model elk cijfer uitrekent, staat <a href="${BRONCODE.vragen}" rel="noopener">open op GitHub</a>.</p>
      </div>`);
    this.keuze();
    const chip = $('.diepkop [aria-current]', this.d); if (chip) chip.parentElement.scrollLeft = chip.offsetLeft - 60;
  }
  weg() { this.s = null; this.stop?.(); if (this.d.open) this.d.close(); }
}
