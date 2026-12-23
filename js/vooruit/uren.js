/** Uur voor uur: wanneer er stroom over is en wanneer er te weinig is, een jaar in één beeld en daarna per dag of week. */
import { html, zet, $, nl } from '../kern/basis.js';
import { uitCss, css, NUL } from '../kern/kleur.js';
import { uurcijfers, saldi, UREN, maandbegin, dagnaam } from '../kern/etm.js';
import { AANBOD, VRAAG } from '../inhoud/etm.js';
import { adres, etmBron, naarEtm } from '../paginas/vooruit.js';

const DAGEN = 365, MND = 'jan feb mrt apr mei jun jul aug sep okt nov dec'.split(' ');
const mw = v => `${nl(Math.abs(v))} MW`, uur = u => `${u % 24}.00 uur`, gwh = v => `${nl(v, v < 10 ? 1 : 0)} GWh`;
/** Tekort telt vanaf 2% van het hoogste saldo, net als in de cijfers per gebied (zie scripts/site/bouw_etm.py). */
function langsteTekort(s) {
  let top = 0; for (const x of s) top = Math.max(top, Math.abs(x));
  let best = [0, 0], van = 0;
  for (let i = 0; i <= s.length; i++) if (i === s.length || s[i] >= -top * .02) { if (i - van > best[1]) best = [van, i - van]; van = i + 1; }
  return best;
}

export async function maak(el, etm, s) {
  const saldo = await saldi();
  zet(el, html`<section class="kaartje jaarvak"><h2>Wanneer er stroom over is en wanneer niet</h2><p class="stil middel" data-v="uitleg"></p>
      <div class="jaarkaart"><ol class="uuras" aria-hidden="true"><li>0 uur</li><li>6</li><li>12</li><li>18</li></ol><div class="uurraster"><canvas width="${DAGEN}" height="24" role="img"></canvas><i class="dagwijzer"></i></div><ol class="maandas" aria-hidden="true">${MND.map((m, i) => html`<li style="left:${(maandbegin[i] / DAGEN * 100).toFixed(2)}%">${m}</li>`)}</ol></div>
      <div class="saldoleg"><span data-v="min"></span><i></i><span data-v="max"></span></div><dl class="feiten vier" data-v="feiten"></dl></section>
    <section class="kaartje dagvak" id="dag"><div class="stroomkop"><div><h2 data-v="datum" aria-live="polite"></h2><p class="stil middel" data-v="moment"></p></div><div class="keus" role="group" aria-label="Hoeveel je ziet"><button type="button" data-n="1" aria-pressed="true">Dag</button><button type="button" data-n="7" aria-pressed="false">Week</button></div></div>
      <div class="keus sprong" role="group" aria-label="Spring naar"><button type="button" data-naar="tekort">Hoogste tekort</button><button type="button" data-naar="over">Grootste overschot</button><button type="button" data-naar="lang">Begin van het langste tekort</button></div>
      <div class="dagbeeld" tabindex="0" role="group" aria-label="Stroom per uur. Met de pijltjes links en rechts ga je per uur door de dag."></div>
      <label class="dagkies"><span>Dag van het jaar</span><input type="range" min="0" max="${DAGEN - 1}" step="1" aria-label="Dag van het jaar"></label>
      <div class="tweekolom uurleg" data-v="legenda"></div></section>
    <section class="sectie"><header><h2>Wat dit betekent</h2></header><div class="rooster" style="--min:280px" data-v="betekenis"></div><div data-v="bron"></div></section>`);
  const V = k => $(`[data-v=${k}]`, el), kaart = $('canvas', el), raster = $('.uurraster', el), schuif = $('input', el), beeld = $('.dagbeeld', el);
  let st = s, d = null, sal = null, dag = 0, n = 1, wijs = null, sprong = {}, top = 1, rij = 0;

  async function werkBij(nieuw) {
    st = nieuw; const mijn = ++rij, cijfers = await uurcijfers(st.g, st.j);
    if (mijn !== rij) return;
    d = cijfers; const { mw: ruw, maat } = saldo(st.g, st.j); sal = Float32Array.from(ruw, x => x * maat);
    let a = 0, b = 0; for (let i = 0; i < UREN; i++) { if (sal[i] < sal[a]) a = i; if (sal[i] > sal[b]) b = i; }
    const [van, lang] = langsteTekort(sal);
    sprong = { tekort: a, over: b, lang: van };
    top = 0; for (let i = 0; i < UREN; i++) top = Math.max(top, som(AANBOD, i), som(VRAAG, i));
    if (!werkBij.keer) { dag = Math.floor(a / 24); werkBij.keer = 1; }
    const w = Array.from(sal), winter = w.reduce((t, x, i) => t + (x < 0 && (i < 90 * 24 || i >= 273 * 24) ? -x : 0), 0) / (w.reduce((t, x) => t + (x < 0 ? -x : 0), 0) || 1);
    const [over, tekort] = etm.balans[st.g][st.j === 2023 ? 'nu' : 'km' + (st.j - 2000)];
    zet(V('uitleg'), html`${st.naam} in ${st.j}. Van links naar rechts het jaar, van boven naar beneden de uren van de dag. Is een uur goud, dan wordt er meer stroom opgewekt dan gebruikt. Is het paars, dan moet er stroom van buiten komen.`);
    kaart.setAttribute('aria-label', `Stroom over en tekort per uur in ${st.naam} in ${st.j}: ${nl(over)} uur over en ${nl(tekort)} uur te kort.`);
    zet(V('min'), html`${mw(sal[a])} te kort`); zet(V('max'), html`${mw(sal[b])} over`);
    zet(V('feiten'), html`${[['Uren met stroom te kort', nl(tekort), `${nl(tekort / 87.6)}% van het jaar`], ['Uren met stroom over', nl(over), `${nl(over / 87.6)}% van het jaar`], ['Langste tekort', html`${nl(lang / 24, lang < 240 ? 1 : 0)} <small>dagen</small>`, `vanaf ${dagnaam(Math.floor(van / 24))}`], ['Tekort dat in oktober tot en met maart valt', nl(winter * 100) + '%', 'van alle stroom die ontbreekt']].map(([t, v, o]) => html`<div><dt>${t}</dt><dd class="getal">${v}</dd><dd class="stil">${o}</dd></div>`)}`);
    zet(V('betekenis'), betekenis(d, st, etm));
    zet(V('bron'), html`${etmBron('Het ETM rekent met het weer van één voorbeeldjaar en zonder knelpunten in het net binnen het gebied. Ook 2023 is berekend; gemeten uren van Drenthe staan bij Verkennen.')}<div class="knoppen" style="margin-top:14px">${naarEtm(etm, st.g, st.j)}</div>`);
    teken(); toonDag();
  }
  const som = (l, i) => l.reduce((t, x) => t + x[2].reduce((u, k) => u + d.groep(k)[i], 0), 0) * d.maat;

  /* ---------- het jaar: 365 bij 24 vakjes ---------- */
  function teken() {
    const c = kaart.getContext('2d'), beeld = c.createImageData(DAGEN, 24), nul = NUL(), goud = uitCss('--opwek-vlak'), paars = uitCss('--vraag');
    const l = Array.from(sal, Math.abs).sort((x, y) => x - y), hoog = l[Math.floor(UREN * .985)] || 1;
    for (let i = 0; i < UREN; i++) {
      const t = Math.min(1, Math.abs(sal[i]) / hoog) ** .75, k = sal[i] > 0 ? goud : paars, p = ((i % 24) * DAGEN + Math.floor(i / 24)) * 4;
      for (let q = 0; q < 3; q++) beeld.data[p + q] = (nul[q] + (k[q] - nul[q]) * t) * 255;
      beeld.data[p + 3] = 255;
    }
    c.putImageData(beeld, 0, 0);
    $('.saldoleg i', el).style.background = `linear-gradient(90deg,${css(paars)},${css(nul)},${css(goud)})`;
  }
  const raak = e => { const r = raster.getBoundingClientRect(); return [Math.max(0, Math.min(DAGEN - 1, Math.floor((e.clientX - r.left) / r.width * DAGEN))), Math.max(0, Math.min(23, Math.floor((e.clientY - r.top) / r.height * 24)))]; };
  const tip = document.createElement('div'); tip.className = 'stroomtip'; tip.hidden = true; raster.append(tip);
  raster.addEventListener('pointermove', e => {
    const [a, u] = raak(e), v = sal[a * 24 + u], r = raster.getBoundingClientRect();
    zet(tip, html`<b>${dagnaam(a)}, ${uur(u)}</b><div><span>${v < 0 ? 'te kort' : 'over'}</span><b>${mw(v)}</b></div>`); tip.hidden = false;
    tip.style.left = Math.max(0, Math.min(r.width - tip.offsetWidth, e.clientX - r.left + 14)) + 'px'; tip.style.top = (e.clientY - r.top - tip.offsetHeight - 12) + 'px';
    if (e.buttons) kiesDag(a);
  });
  raster.addEventListener('pointerleave', () => { tip.hidden = true; });
  raster.addEventListener('click', e => { const [a, u] = raak(e); wijs = u; kiesDag(a); });

  /* ---------- een dag of week: boven de lijn de bronnen, eronder het gebruik ---------- */
  const kiesDag = a => { dag = Math.max(0, Math.min(DAGEN - n, a)); toonDag(); };
  const kleur = (k, vraag) => k === 'weg' ? 'url(#e-streep)' : `var(--e-${vraag ? 'v-' : ''}${k})`;
  function toonDag() {
    const b = beeld.clientWidth || 700, h = b < 560 ? 300 : 360, L = b < 560 ? 40 : 52, uren = n * 24, van = dag * 24, bw = (b - L) / uren, mid = h / 2 - 8, H = mid - 10, gat = n === 1 ? Math.min(2, bw * .12) : 0;
    const vlak = (lijst, kant) => {
      const hoog = new Float32Array(uren);
      return lijst.map(([k, , gr]) => {
        const rijen = gr.map(x => d.groep(x)); let p = '';
        for (let i = 0; i < uren; i++) { const v = rijen.reduce((t, r) => t + r[van + i], 0) * d.maat / top * H; if (v < .15) continue; const x = L + i * bw + gat / 2, y = kant > 0 ? mid - hoog[i] - v : mid + hoog[i]; p += `M${x.toFixed(1)} ${y.toFixed(1)}h${(bw - gat).toFixed(2)}v${v.toFixed(1)}h${(-(bw - gat)).toFixed(2)}z`; hoog[i] += v; }
        return p ? `<path d="${p}" style="fill:${kleur(k, kant < 0)}"/>` : '';
      }).join('');
    };
    const stap = [50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000].find(x => x * 3 >= top) || 1e5; let as = '';
    for (let v = stap; v < top; v += stap) for (const y of [mid - v / top * H, mid + v / top * H]) as += `<line class="as" x1="${L}" x2="${b}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}"/><text x="${L - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end">${nl(v)}</text>`;
    let tijd = ''; for (let i = 0; i < uren; i += n === 1 ? 6 : 24) tijd += `<text x="${(L + i * bw + (n === 1 ? bw / 2 : bw * 12)).toFixed(1)}" y="${h - 4}" text-anchor="middle">${n === 1 ? i + ' uur' : dagnaam(dag + i / 24).split(' ').map((x, q) => q ? x.slice(0, 3) : x).join(' ')}</text>`;
    beeld.innerHTML = `<svg class="graf" viewBox="0 0 ${b} ${h}" aria-hidden="true"><defs><pattern id="e-streep" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="2" height="5" style="fill:var(--e-v-weg)"/></pattern></defs>${as}${vlak(AANBOD, 1)}${vlak(VRAAG, -1)}<line x1="${L}" x2="${b}" y1="${mid}" y2="${mid}" style="stroke:var(--inkt);stroke-width:1.5"/><text class="sterk" x="${L + 6}" y="12">opwek en aanvoer, MW</text><text class="sterk" x="${L + 6}" y="${h - 24}">gebruik, MW</text>${tijd}<rect class="uurwijzer" y="0" width="${Math.max(2, bw).toFixed(1)}" height="${h - 16}" hidden/></svg>`;
    beeld.maat = { L, bw, uren };
    schuif.value = dag; schuif.setAttribute('aria-valuetext', dagnaam(dag)); schuif.max = DAGEN - n;
    const w = $('.dagwijzer', el); w.style.left = dag / DAGEN * 100 + '%'; w.style.width = n / DAGEN * 100 + '%';
    zet(V('datum'), html`${n === 1 ? dagnaam(dag) : `${dagnaam(dag)} tot en met ${dagnaam(dag + 6)}`}`);
    toonUur();
  }
  /** De legenda is ook de uitlezing: het aangewezen uur in megawatt, anders de hele dag of week in gigawattuur. */
  function toonUur() {
    const van = dag * 24, { L, bw, uren } = beeld.maat, i = wijs != null && wijs < uren ? wijs : null, lijn = $('.uurwijzer', beeld);
    lijn.toggleAttribute('hidden', i == null); if (i != null) lijn.setAttribute('x', (L + i * bw).toFixed(1));
    const waarde = gr => gr.reduce((t, k) => { const r = d.groep(k); if (i != null) return t + r[van + i]; for (let u = 0; u < uren; u++) t += r[van + u] / 1000; return t; }, 0) * d.maat;
    const lijst = (kop, l, vraag) => { const w = l.map(x => waarde(x[2])), t = w.reduce((a, b) => a + b, 0); return html`<div><h3>${kop} <span class="stil">${i != null ? mw(t) : gwh(t)}</span></h3><ul class="jaarleg twee">${l.map(([k, naam], q) => w[q] > (i != null ? .5 : .02) ? html`<li><i style="background:${k === 'weg' ? 'repeating-linear-gradient(135deg,var(--e-v-weg) 0 2px,transparent 2px 4px)' : kleur(k, vraag)}"></i><span>${naam}</span><b>${i != null ? mw(w[q]) : gwh(w[q])}</b></li>` : '')}</ul></div>`; };
    zet(V('legenda'), html`${lijst('Waar de stroom vandaan komt', AANBOD, false)}${lijst('Waar de stroom heen gaat', VRAAG, true)}`);
    let t = 0; if (i == null) for (let u = 0; u < uren; u++) t += sal[van + u] / 1000; else t = sal[van + i];
    zet(V('moment'), i != null ? html`${n > 1 ? dagnaam(dag + Math.floor(i / 24)) + ' om ' : 'Om '}${uur(i)}: ${mw(t)} ${t < 0 ? 'te kort' : 'over'}.` : html`Samen ${gwh(Math.abs(t))} ${t < 0 ? 'te kort' : 'over'}. Wijs een uur aan voor de waarden van dat moment.`);
  }
  const kiesUur = e => { const r = beeld.getBoundingClientRect(), { L, bw, uren } = beeld.maat, i = Math.floor((e.clientX - r.left - L) / bw), nu = i >= 0 && i < uren ? i : null; if (nu !== wijs) { wijs = nu; toonUur(); } };
  beeld.addEventListener('pointermove', kiesUur); beeld.addEventListener('pointerdown', kiesUur);
  beeld.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { wijs = null; toonUur(); } });
  beeld.addEventListener('keydown', e => { const x = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (x) { e.preventDefault(); wijs = Math.max(0, Math.min(beeld.maat.uren - 1, (wijs ?? (x > 0 ? -1 : beeld.maat.uren)) + x)); toonUur(); } });
  schuif.oninput = () => { wijs = null; kiesDag(+schuif.value); };
  el.addEventListener('click', e => {
    const a = e.target.closest('[data-n]'), b = e.target.closest('[data-naar]');
    if (a) { n = +a.dataset.n; wijs = null; el.querySelectorAll('[data-n]').forEach(x => x.setAttribute('aria-pressed', x === a)); kiesDag(dag); }
    if (b) { const i = sprong[b.dataset.naar]; if (b.dataset.naar === 'lang' && n === 1) { $('[data-n="7"]', el).click(); } wijs = null; kiesDag(Math.floor(i / 24)); }
  });
  const breed = new ResizeObserver(() => { if (d) toonDag(); }); breed.observe(beeld);
  const kleurstand = () => { if (sal) teken(); }; addEventListener('kleurstand', kleurstand);
  await werkBij(s);
  return { werkBij, weg: () => { breed.disconnect(); removeEventListener('kleurstand', kleurstand); } };
}

/** Drie gevolgen, steeds uitgerekend uit de uren van het gekozen gebied en jaar. */
function betekenis(d, st, etm) {
  const jaar = (...k) => k.reduce((t, x) => t + d.groep(x).reduce((a, b) => a + b, 0), 0) * d.maat / 1000, in_ = st.j === 2023 ? 'nu' : 'km' + (st.j - 2000);
  const accu = jaar('batterij_uit'), weg = jaar('afgeregeld'), [, , over, tekort] = etm.balans[st.g][in_], kaart = (t, p) => html`<article class="kaartje"><h3 style="margin-bottom:10px">${t}</h3><p class="stil middel">${p}</p></article>`;
  return html`${accu > 1 ? kaart('Batterijen helpen een avond', html`In dit scenario geven batterijen in ${st.naam} ${gwh(accu)} stroom terug in een jaar. Wat er dan nog ontbreekt, is ${gwh(tekort)}. Een batterij brengt zonnestroom van de middag naar de avond; een week zonder zon en wind overbrugt hij niet.`) : kaart('Nog bijna geen opslag', html`In ${st.j} is er nauwelijks opslag. Wat er ’s middags over is, gaat naar buiten: ${gwh(over)} per jaar. In de avond en de winter komt er ${gwh(tekort)} van buiten.`)}
    ${weg > 1 ? kaart('Niet alle opwek is bruikbaar', html`Op zonnige of winderige dagen is er soms meer stroom dan iemand kan gebruiken, opslaan of afvoeren. In ${st.j} blijft daardoor ${gwh(weg)} liggen. Gebruik dat meebeweegt, zoals warmtebuffers of laden overdag, maakt dat kleiner.`) : kaart('Overschot en tekort vallen niet samen', html`Over het hele jaar is er ${gwh(over)} over en ${gwh(tekort)} te kort. Dat valt niet tegen elkaar weg, want het gebeurt op andere momenten.`)}
    ${kaart('Kijk ook naar de buren', html`Komt ${st.naam === 'Nederland' ? 'Drenthe' : st.naam} stroom te kort, dan hangt het van de provincie af of er bij de buren wel wat over is. <a href="${adres('buren', 'drenthe', st.j)}">Bekijk wie op welk uur stroom over heeft</a>`)}`;
}
