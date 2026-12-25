/** Grafieken als SVG of HTML-tekst. Elke grafiek krijgt een tekstalternatief en waarden bij aanwijzen. */
import { html, ruw, esc, nl, nlv } from './basis.js';

const netjes = max => { const p = 10 ** Math.floor(Math.log10(max || 1)), m = max / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p; };
/** Breedte van de kolom waar een grafiek in komt, zodat de letters op elk scherm even groot zijn. */
const kolom = () => Math.max(330, Math.min(860, document.querySelector('[data-kolom]')?.clientWidth || 560));
const pad = p => p.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');

/**
 * Vloeiende lijn door punten met oplopende x. Tussen twee punten komt de lijn nooit hoger of lager dan die punten zelf (Fritsch en Carlson),
 * dus een piek blijft even hoog als in de cijfers. Geeft de opdrachten na het eerste punt, om er een vlak of band mee te kunnen maken.
 */
export function kromme(p, dec = 2) {
  const n = p.length, d = [], h = [], m = [];
  for (let i = 0; i < n - 1; i++) { h[i] = p[i + 1][0] - p[i][0]; d[i] = (p[i + 1][1] - p[i][1]) / h[i]; }
  for (let i = 0; i < n; i++) m[i] = !i ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 3 * (h[i - 1] + h[i]) / ((2 * h[i] + h[i - 1]) / d[i - 1] + (h[i] + 2 * h[i - 1]) / d[i]);
  const f = v => +v.toFixed(dec); let s = '';
  for (let i = 0; i < n - 1; i++) s += `C${f(p[i][0] + h[i] / 3)} ${f(p[i][1] + m[i] * h[i] / 3)} ${f(p[i + 1][0] - h[i] / 3)} ${f(p[i + 1][1] - m[i + 1] * h[i] / 3)} ${f(p[i + 1][0])} ${f(p[i + 1][1])}`;
  return s;
}
/** Punten voor 24 uurwaarden: elke waarde staat in het midden van haar uur. Bij een gewone dag loopt middernacht door naar het begin van de dag. */
export const uurpunten = (w, X, Y, rond = true) => { const a = rond ? (w[0] + w[23]) / 2 : w[0], b = rond ? a : w[23]; return [[0, a], ...w.map((v, u) => [u + .5, v]), [24, b]].map(([u, v]) => [X(u), Y(v)]); };
/** Een dag als lijn, en als vlak tot de nullijn. */
export function daglijn(w, X, Y, { rond = true, dec = 2 } = {}) { const p = uurpunten(w, X, Y, rond), lijn = `M${+p[0][0].toFixed(dec)} ${+p[0][1].toFixed(dec)}${kromme(p, dec)}`, y0 = +Y(0).toFixed(dec); return { lijn, vlak: `${lijn}L${+X(24).toFixed(dec)} ${y0}L${+X(0).toFixed(dec)} ${y0}Z` }; }
/** Het vlak tussen een ondergrens en een bovengrens per uur. */
export function dagband(laag, hoog, X, Y, dec = 2) { const o = uurpunten(hoog, X, Y), l = uurpunten(laag, X, Y).reverse(), t = l.map(([x, y]) => [-x, y]), f = v => +v.toFixed(dec); return `M${f(o[0][0])} ${f(o[0][1])}${kromme(o, dec)}L${f(l[0][0])} ${f(l[0][1])}${kromme(t, dec).replace(/C(\S+) (\S+) (\S+) (\S+) (\S+) (\S+?)(?=C|$)/g, (_, a, b, c, d, e, g) => `C${-a} ${b} ${-c} ${d} ${-e} ${g}`)}Z`; }

/** Kleine figuur met een of meer dagen als lijn, in dezelfde schaal. reeksen: [{ naam, w: [24], kleur }]; rond = false voor een gemeten dag. */
export function dagfiguur(reeksen, { titel, rond = true, hoogte = 120 } = {}) {
  const top = Math.max(...reeksen.flatMap(r => r.w), 1e-9) * 1.04, l = reeksen.map(r => ({ ...r, ...daglijn(r.w, u => u, v => 1 - v / top, { rond, dec: 3 }) }));
  return html`<figure class="dagfiguur"><div style="height:${hoogte}px">${ruw(`<svg viewBox="0 0 24 1" preserveAspectRatio="none" role="img" aria-label="${esc(titel)}">${l.map(r => `<path class="dagvlak" d="${r.vlak}" style="--k:${r.kleur}"/>`).join('')}${l.map(r => `<path class="daglijn" d="${r.lijn}" style="--k:${r.kleur}"/>`).join('')}</svg>`)}</div><p aria-hidden="true"><span>0 uur</span><span>6</span><span>12</span><span>18</span><span>24</span></p>
    <ul class="stapelleg">${reeksen.map(r => html`<li><i style="background:${r.kleur}"></i>${r.naam}</li>`)}</ul></figure>`;
}

/**
 * Lijngrafiek. reeksen: [{naam, kleur, punten:[[x,y|null]], dik?}]; de eerste reeks is de hoofdreeks.
 * De namen staan rechts naast de lijn, zodat een aparte legenda niet nodig is.
 */
export function lijnen({ reeksen, eenheid = '', titel, van0 = true, b = kolom(), h = 220, dec = 0 }) {
  const lijst = reeksen.map(r => ({ ...r, punten: r.punten.filter(p => p[1] != null) })).filter(r => r.punten.length > 1);
  if (!lijst.length) return html`<p class="stil klein">Voor dit gebied is geen reeks beschikbaar.</p>`;
  const xs = lijst.flatMap(r => r.punten.map(p => p[0])), ys = lijst.flatMap(r => r.punten.map(p => p[1]));
  const x0 = Math.min(...xs), x1 = Math.max(...xs), top = netjes(Math.max(...ys) * 1.02), bod = van0 ? 0 : Math.floor(Math.min(...ys) / (top / 4)) * (top / 4);
  const L = 44, R = 112, T = 12, B = 26, X = x => L + (x - x0) / (x1 - x0 || 1) * (b - L - R), Y = y => h - B - (y - bod) / (top - bod) * (h - T - B);
  const stap = (top - bod) / 4, jaren = x1 - x0, js = jaren > 12 ? 5 : jaren > 7 ? 2 : 1;
  let g = '';
  for (let i = 0; i <= 4; i++) { const v = bod + stap * i; g += `<line class="as${i ? '' : ' nul'}" x1="${L}" x2="${b - R}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${L - 8}" y="${Y(v) + 4}" text-anchor="end">${nl(v, stap < 1 ? 1 : 0)}</text>`; }
  for (let x = x0; x <= x1; x++) if ((x1 - x) % js === 0) g += `<text x="${X(x)}" y="${h - 6}" text-anchor="middle">${x}</text>`;
  // eindlabels uit elkaar schuiven
  const eind = lijst.map((r, i) => ({ i, y: Y(r.punten.at(-1)[1]) })).sort((a, c) => a.y - c.y);
  eind.forEach((e, i) => { if (i) e.y = Math.max(e.y, eind[i - 1].y + 15); });
  lijst.slice().reverse().forEach(r => { g += `<path class="lijn" d="${pad(r.punten.map(p => [X(p[0]), Y(p[1])]))}" style="stroke:${r.kleur}${r.dik ? ';stroke-width:3' : ''}"/>`; });
  lijst.forEach((r, i) => { const p = r.punten.at(-1), e = eind.find(x => x.i === i); g += `<circle cx="${X(p[0])}" cy="${Y(p[1])}" r="4" style="fill:${r.kleur};stroke:var(--op);stroke-width:2"/><text class="${i ? '' : 'sterk'}" x="${X(p[0]) + 10}" y="${e.y + 4}">${esc(r.naam)}</text>`; });
  const data = JSON.stringify({ x0, x1, L, R, b, reeksen: lijst.map(r => ({ n: r.naam, k: r.kleur, p: Object.fromEntries(r.punten) })), e: eenheid, d: dec });
  const alt = lijst.map(r => `${r.naam}: ${nl(r.punten[0][1], dec)} in ${r.punten[0][0]}, ${nl(r.punten.at(-1)[1], dec)} in ${r.punten.at(-1)[0]}`).join('. ');
  return ruw(`<svg class="graf" viewBox="0 0 ${b} ${h}" role="img" aria-label="${esc((titel ? titel + '. ' : '') + alt + (eenheid ? ' (' + eenheid + ')' : ''))}" data-lijn='${esc(data)}'>${g}<g class="wijzer" hidden></g></svg>`);
}

/** Liggende balken: [{naam, v, was?, tekst?, link?, nu?, uit?, kleur?}]; tekst vervangt de waarde achter de balk, was is een streepje bij een eerdere waarde. */
export function balken(rijen, { eenheid = '', dec, max, kleur } = {}) {
  const top = max ?? Math.max(...rijen.map(r => Math.abs(r.v ?? 0)), 1e-9);
  return html`<ol class="balken">${rijen.map(r => html`<li class="${r.nu ? 'nu' : r.uit ? 'uit' : ''}"><span>${r.link ? html`<a href="${r.link}">${r.naam}</a>` : r.naam}</span><span><span class="b" style="display:block;width:${(Math.abs(r.v ?? 0) / top * 100).toFixed(1)}%;${r.kleur || kleur ? `--k:${r.kleur || kleur}` : ''}"></span>${r.was == null ? '' : html`<i class="was" style="left:${(r.was / top * 100).toFixed(1)}%"></i>`}</span><span class="w">${r.tekst ?? (r.v == null ? 'onbekend' : (dec == null ? nlv(r.v) : nl(r.v, dec)) + (eenheid ? (eenheid === '%' ? '' : ' ') + eenheid : ''))}</span></li>`)}</ol>`;
}

/** Plek van één gebied tussen de andere: streepjes voor de anderen, stip voor het gebied, dikke streep voor Drenthe. */
export function strook(anderen, eigen, drenthe, { kleur = 'var(--accent)', eenheid = '', dec, naam = 'Dit gebied' } = {}) {
  const w = [...anderen, eigen, drenthe].filter(v => v != null);
  if (w.length < 3 || eigen == null) return '';
  const a = Math.min(...w), b = Math.max(...w), p = v => ((v - a) / (b - a || 1) * 100).toFixed(1) + '%', f = v => (dec == null ? nlv(v) : nl(v, dec));
  return html`<div class="strookje" role="img" aria-label="${naam}: ${f(eigen)} ${eenheid}. Drenthe: ${f(drenthe)}. Laagste ${f(a)}, hoogste ${f(b)}."><div class="baan">${anderen.filter(v => v != null).map(v => html`<i style="left:${p(v)}"></i>`)}${drenthe == null ? '' : html`<em style="left:${p(drenthe)}"></em>`}<b style="left:${p(eigen)};--k:${kleur}"></b></div></div>`;
}

/** Eén gestapelde balk: [{naam, v, kleur}] met legenda eronder. */
export function stapel(delen, { eenheid = '%', dec = 0 } = {}) {
  const l = delen.filter(d => d.v > 0), som = l.reduce((s, d) => s + d.v, 0);
  if (!som) return html`<p class="stil klein">Geen gegevens voor dit gebied.</p>`;
  return html`<div class="stapel" role="img" aria-label="${l.map(d => `${d.naam} ${nl(d.v / som * 100)}%`).join(', ')}">${l.map(d => html`<i style="flex:${d.v} 1 0;background:${d.kleur}"></i>`)}</div>
  <ul class="stapelleg">${l.map(d => html`<li><i style="background:${d.kleur}"></i>${d.naam} <b>${eenheid === '%' ? nl(d.v / som * 100) + '%' : nl(d.v, dec) + ' ' + eenheid}</b></li>`)}</ul>`;
}

/** Gemiddelde dag per seizoen: afname naar boven, teruglevering naar beneden. p = {Winter:[[af,inv]×24], Zomer:…} in MW */
export function dagprofiel(p, seizoenen = ['Winter', 'Zomer'], b = kolom(), h = 200) {
  const alle = seizoenen.flatMap(s => p[s] || []), mA = Math.max(...alle.map(u => u[0]), .001), mI = Math.max(...alle.map(u => u[1]), .001);
  const T = 24, B = 22, g = 14, br = (b - g * (seizoenen.length - 1)) / seizoenen.length, Y0 = T + (h - T - B) * mA / (mA + mI), sch = (h - T - B) / (mA + mI);
  let s = '';
  seizoenen.forEach((naam, k) => {
    const x0 = k * (br + g), X = i => x0 + i / 24 * br, r = p[naam]; if (!r) return;
    const lijn = (j, teken) => daglijn(r.map(u => u[j]), X, v => Y0 - teken * v * sch, { dec: 1 }), af = lijn(0, 1), op = lijn(1, -1);
    s += `<path class="dagvlak" d="${af.vlak}" style="--k:var(--vraag)"/><path class="dagvlak" d="${op.vlak}" style="--k:var(--opwek-vlak)"/><path class="daglijn" d="${af.lijn}" style="--k:var(--vraag)"/><path class="daglijn" d="${op.lijn}" style="--k:var(--opwek-vlak)"/><line class="as nul" x1="${x0}" x2="${x0 + br}" y1="${Y0}" y2="${Y0}"/><text class="sterk" x="${x0}" y="14">${naam}</text>`;
    for (const u of [0, 6, 12, 18]) s += `<text x="${X(u)}" y="${h - 6}">${u}u</text>`;
  });
  const top = s2 => { const r = p[s2]; if (!r) return ''; const a = r.reduce((m, u, i) => u[0] > r[m][0] ? i : m, 0), i = r.reduce((m, u, j) => u[1] > r[m][1] ? j : m, 0); return `${s2}: hoogste afname rond ${a} uur (${nlv(r[a][0])} MW), hoogste teruglevering rond ${i} uur (${nlv(r[i][1])} MW)`; };
  return ruw(`<svg class="graf" viewBox="0 0 ${b} ${h}" role="img" aria-label="Gemiddelde dag. ${esc(seizoenen.map(top).join('. '))}">${s}</svg>`);
}

/** Kolommen per uur van een dag, gestapeld. delen: [{ naam, kleur, w: [24 waarden] }], de onderste eerst. Met legenda en waarden bij aanwijzen. */
export function dagstapel({ delen, eenheid = 'MW', titel, b = kolom(), h = 214 }) {
  const som = Array.from({ length: 24 }, (_, u) => delen.reduce((s, d) => s + d.w[u], 0)), hoog = Math.max(...som), macht = 10 ** Math.floor(Math.log10(hoog || 1)), top = [1, 1.2, 1.6, 2, 2.4, 3.2, 4, 6, 8, 10].find(x => x * macht >= hoog * 1.01) * macht || macht * 12;
  const dec = top / 4 % 1 < 1e-9 ? 0 : top / 4 * 10 % 1 < 1e-9 ? 1 : 2;
  const L = 44, R = 4, T = 10, B = 26, br = (b - L - R) / 24, Y = v => h - B - v / top * (h - T - B), u1 = som.indexOf(hoog);
  let g = '';
  for (let i = 0; i <= 4; i++) { const v = top / 4 * i; g += `<line class="as${i ? '' : ' nul'}" x1="${L}" x2="${b - R}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${L - 8}" y="${Y(v) + 4}" text-anchor="end">${nl(v, dec)}</text>`; }
  for (let u = 0; u < 24; u++) {
    let y = 0;
    for (const d of delen) { const v = d.w[u], hg = Y(y) - Y(y + v); if (hg > .2) g += `<rect x="${(L + u * br + 1).toFixed(1)}" y="${Y(y + v).toFixed(1)}" width="${(br - 2).toFixed(1)}" height="${Math.max(.6, hg - (y ? 1 : 0)).toFixed(1)}" style="fill:${d.kleur}"/>`; y += v; }
    if (u % 6 === 0) g += `<text x="${(L + u * br).toFixed(1)}" y="${h - 7}">${u} uur</text>`;
  }
  const data = JSON.stringify({ L, br, delen: delen.map(d => ({ n: d.naam, k: d.kleur, w: d.w.map(v => +v.toPrecision(4)) })), e: eenheid });
  const alt = `${titel ? titel + '. ' : ''}De hoogste waarde is ${nlv(hoog)} ${eenheid} rond ${u1} uur${delen.length > 1 ? ': ' + delen.map(d => `${d.naam} ${nlv(d.w[u1])}`).join(', ') : ''}.`;
  return html`${ruw(`<svg class="graf" viewBox="0 0 ${b} ${h}" role="img" aria-label="${esc(alt)}" data-uren='${esc(data)}'><rect width="${b}" height="${h}" fill="transparent"/>${g}</svg>`)}
  <ul class="stapelleg">${[...delen].reverse().map(d => html`<li><i style="background:${d.kleur}"></i>${d.naam}</li>`)}</ul>`;
}

/** Aanwijzer voor lijngrafieken en dagen per uur: toont alle waarden van het jaar onder de muis of vinger. */
export function grafiekenAan(el = document) {
  let tip;
  const weg = () => { tip?.remove(); tip = null; el.querySelectorAll('.graf .wijzer').forEach(w => { w.innerHTML = ''; }); };
  const maakTip = () => { if (!tip) { tip = document.body.appendChild(document.createElement('div')); tip.className = 'zweefvak'; } };
  const zetTip = e => { const t = tip.getBoundingClientRect(); tip.style.left = Math.min(innerWidth - t.width - 12, e.clientX + 14) + 'px'; tip.style.top = Math.max(8, e.clientY - t.height - 14) + 'px'; };
  const perUur = (s, e) => {
    const d = s._d || (s._d = JSON.parse(s.dataset.uren)), r = s.getBoundingClientRect(), u = Math.floor(((e.clientX - r.left) / r.width * s.viewBox.baseVal.width - d.L) / d.br);
    if (u < 0 || u > 23) return tip && weg();
    maakTip();
    tip.innerHTML = `<b>${u} tot ${u + 1} uur</b>` + [...d.delen].reverse().map(q => `<div style="display:flex;gap:8px;align-items:center"><i style="width:9px;height:9px;border-radius:2px;background:${q.k}"></i>${esc(q.n)} <b style="margin-left:auto;padding-left:12px">${nlv(q.w[u])} ${esc(d.e)}</b></div>`).join('') + (d.delen.length > 1 ? `<div style="display:flex">Samen <b style="margin-left:auto">${nlv(d.delen.reduce((a, q) => a + q.w[u], 0))} ${esc(d.e)}</b></div>` : '');
    zetTip(e);
  };
  el.addEventListener('pointermove', e => {
    const dag = e.target.closest?.('svg[data-uren]'); if (dag) return perUur(dag, e);
    const s = e.target.closest?.('svg[data-lijn]');
    if (!s) { if (tip) weg(); return; }
    const d = s._d || (s._d = JSON.parse(s.dataset.lijn)), r = s.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * d.b;
    const jaar = Math.round(d.x0 + (Math.max(d.L, Math.min(d.b - d.R, x)) - d.L) / (d.b - d.L - d.R) * (d.x1 - d.x0)), px = d.L + (jaar - d.x0) / (d.x1 - d.x0 || 1) * (d.b - d.L - d.R);
    s.querySelector('.wijzer').removeAttribute('hidden');
    s.querySelector('.wijzer').innerHTML = `<line x1="${px}" x2="${px}" y1="8" y2="${s.viewBox.baseVal.height - 26}" style="stroke:var(--inkt3);stroke-width:1"/>`;
    maakTip();
    tip.innerHTML = `<b>${jaar}</b>` + d.reeksen.filter(q => q.p[jaar] != null).map(q => `<div style="display:flex;gap:8px;align-items:center"><i style="width:9px;height:9px;border-radius:2px;background:${q.k}"></i>${esc(q.n)} <b style="margin-left:auto">${nl(q.p[jaar], d.d)} ${esc(d.e)}</b></div>`).join('');
    zetTip(e);
  });
  el.addEventListener('pointerleave', weg); addEventListener('scroll', () => tip && weg(), { passive: true });
}
