/* ---------- ETM-startsituatie (#etm) ---------- */

/* /PROCES */ /* ETM-JS */
/* ---------- ETM-scenario's (#etm) ---------- */
const etK = (v, l, c, sm) => `<div class="kpi"><b class="${c || ''}">${v}</b><span>${l}</span>${sm ? `<small>${sm}</small>` : ''}</div>`;
let ET = null,
  etInit = false,
  etG = 'PV22',
  etS = null,
  etRows = [];
const ET_SEC = {
  households: 'Huishoudens',
  buildings: 'Gebouwen (utiliteit)',
  industry: 'Industrie',
  agriculture: 'Landbouw',
  transport: 'Mobiliteit',
  energy: 'Energiesector',
  other: 'Overig',
  bunkers: 'Bunkers (internationaal)'
};
const ET_DRA = {
  electricity: 'Elektriciteit',
  natural_gas_and_derivatives: 'Aardgas',
  heat: 'Warmte',
  hydrogen: 'Waterstof',
  oil_and_derivatives: 'Olie',
  biomass_products: 'Biomassa',
  ambient: 'Omgevingswarmte',
  solar: 'Zonnewarmte',
  geothermal: 'Aardwarmte',
  coal_and_derivatives: 'Kolen',
  waste_mix: 'Afval',
  ammonia: 'Ammoniak',
  methanol: 'Methanol'
};
const ET_BRON = {
  solar: 'Zon',
  wind: 'Wind',
  biogas: 'Biogas',
  greengas: 'Groen gas',
  natural_gas: 'Aardgas',
  hydrogen: 'Waterstof',
  waste: 'Afval',
  wood_pellets: 'Houtpellets',
  bio_oil: 'Bio-olie',
  geothermal: 'Aardwarmte',
  hydro: 'Waterkracht',
  coal: 'Kolen',
  coal_gas: 'Kolengas',
  lignite: 'Bruinkool',
  oil: 'Olie',
  uranium: 'Kernenergie',
  torrefied_biomass_pellets: 'Getorreficeerde biomassa'
};
const ET_SOORT = { start: 'Startsituatie', basis: 'KM25-basis', verrijkt: 'Lokaal verrijkt', visie: 'Visie' };
async function loadET() {
  if (ET) return ET;
  try {
    ET = await haalJson('etm');
  } catch {
    ET = { gebieden: {} };
  }
  return ET;
}
function etPJ(q) {
  if (!q) return [null, null];
  const f = { PJ: 1, TJ: 1e-3, GJ: 1e-6, MJ: 1e-9, J: 1e-15 }[q[2]] ?? 1;
  return [q[0] == null ? null : q[0] * f, q[1] == null ? null : q[1] * f];
}
function etBars(el, rows, unit) {
  rows = rows.filter(r => (r.a || 0) > 0.005 || (r.b || 0) > 0.005);
  if (!rows.length) {
    $(el).innerHTML = '<div class="etempty">Geen waarden in dit scenario.</div>';
    return;
  }
  const mx = Math.max(...rows.flatMap(r => [r.a || 0, r.b || 0])) || 1;
  $(el).innerHTML = rows
    .map(
      r =>
        `<div class="etr"><div class="l">${esc(r.l)}</div><div class="etb p" title="Startjaar: ${nf(r.a, 1)} PJ"><i style="width:${((100 * (r.a || 0)) / mx).toFixed(1)}%"></i></div><div class="v">${nf(r.a, 1)} → <b>${nf(r.b, 1)}</b>${unit ? ' ' + unit : ''}${r.x ? ` <span>(${r.x})</span>` : ''}</div><div class="etb f" title="Eindjaar: ${nf(r.b, 1)} PJ"><i style="width:${((100 * (r.b || 0)) / mx).toFixed(1)}%"></i></div></div>`
    )
    .join('');
}
function etRL(s) {
  const rl = s.rl;
  if (!rl) {
    $('et-rlk').innerHTML = '';
    $('et-rl').innerHTML = '<div class="etempty">Het uurprofiel is voor dit scenario niet opgehaald.</div>';
    return;
  }
  $('et-rlk').innerHTML =
    etK(nf(rl.uren_tekort), 'uren per jaar met een tekort (import nodig)') +
    etK(nf(rl.uren_overschot), 'uren per jaar met een overschot') +
    etK(nf(rl.max) + ' MW', 'grootste tekort in één uur') +
    etK(nf(-rl.min) + ' MW', 'grootste overschot in één uur');
  const W = 900,
    H = 260,
    L = 48,
    R = 10,
    T = 12,
    B = 26,
    n = rl.dag_max.length,
    hi = Math.max(1, ...rl.dag_max),
    lo = Math.min(-1, ...rl.dag_min),
    y = v => T + ((hi - v) / (hi - lo)) * (H - T - B),
    x = i => L + (i * (W - L - R)) / (n - 1);
  const up = rl.dag_max.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' '),
    dn = rl.dag_min
      .map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`)
      .reverse()
      .join(' ');
  const mnd = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'],
    dg = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  const tick = nice((hi - lo) / 4),
    ys = [];
  for (let v = Math.ceil(lo / tick) * tick; v <= hi; v += tick) ys.push(v);
  $('et-rl').innerHTML =
    `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Residuele elektriciteitslast per dag, bereik tussen laagste en hoogste uur">${ys.map(v => `<text class="ax" x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${nf(v)}</text>`).join('')}<polygon class="band-a" points="${up} ${dn}"/><line class="zero" x1="${L}" x2="${W - R}" y1="${y(0)}" y2="${y(0)}"/>${dg.map((d, i) => `<text class="ax" x="${x(d)}" y="${H - 8}">${mnd[i]}</text>`).join('')}<text class="ax" x="${L}" y="${T - 2}">MW, boven nul: tekort</text></svg>`;
}
function etMeas(code) {
  if (!D) return null;
  const gs = D.areas.filter(a => a.n === 'gemeente');
  const g = ET.gebieden[code];
  if (!g) return null;
  const sel = code === 'PV22' ? gs : gs.filter(a => a.g === g.naam);
  if (!sel.length) return null;
  return sel.reduce((t, a) => t + (a.s.afname_MWh || 0), 0) / 1000;
}
function renderETM() {
  (async () => {
    await loadET();
    const G = ET.gebieden || {},
      codes = Object.keys(G);
    if (!codes.length) {
      $('et-kpi').innerHTML =
        '<div class="etempty">De ETM-cijfers zijn nog niet opgehaald. Ze komen in <code>data/etm.json</code> zodra de workflow <i>ETM-cijfers ophalen</i> op GitHub heeft gedraaid (tabblad Actions).</div>';
      ['et-sec', 'et-dra', 'et-aan', 'et-rl', 'et-rlk', 'et-bes'].forEach(i => ($(i).innerHTML = ''));
      $('et-sc').innerHTML = '';
      $('et-gem').innerHTML = '';
      $('et-meta').textContent = '';
      return;
    }
    if (!etInit) {
      etInit = true;
      codes.sort((a, b) => (a === 'PV22' ? -1 : b === 'PV22' ? 1 : G[a].naam.localeCompare(G[b].naam, 'nl')));
      $('et-gem').innerHTML = codes.map(c => `<option value="${c}">${esc(c === 'PV22' ? 'Provincie Drenthe' : G[c].naam)}</option>`).join('');
      $('et-gem').onchange = e => {
        etG = e.target.value;
        etS = null;
        renderETM();
      };
      $('et-sc').onclick = e => {
        const b = e.target.closest('button');
        if (!b) return;
        etS = b.dataset.s;
        renderETM();
      };
      $('cp-et').onclick = e => copy(e.target, [['Gebied', 'Scenario', 'Onderdeel', 'Categorie', 'Startjaar', 'Eindjaar', 'Eenheid'], ...etRows]);
      if (!G[etG]) etG = codes[0];
    }
    $('et-gem').value = etG;
    const g = G[etG],
      sc = g.scenarios || {},
      ks = Object.keys(sc);
    if (!ks.length) return;
    if (!etS || !sc[etS]) etS = ['verrijkt', 'basis', 'visie', 'start'].find(k => sc[k]) || ks[0];
    const s = sc[etS],
      q = s.q || {},
      M = ET.meta || {};
    $('et-sc').innerHTML = ks.map(k => `<button data-s="${k}" aria-pressed="${k === etS}">${esc(ET_SOORT[k] || k)}</button>`).join('');
    $('et-link').href = s.url || 'https://energytransitionmodel.com/';
    const sy = s.startjaar || g.jaar,
      ey = s.eindjaar || 2050,
      P = k => etPJ(q[k]);
    const sec = (M.sectoren || Object.keys(ET_SEC))
      .map(k => {
        const [a, b] = P(`final_demand_from_${k}_energetic`);
        return { k, l: ET_SEC[k] || k, a, b };
      })
      .sort((x, y) => (y.b || 0) - (x.b || 0));
    const dra = (M.dragers || Object.keys(ET_DRA))
      .map(k => {
        const [a, b] = P(`final_demand_of_${k}_energetic`);
        return { k, l: ET_DRA[k] || k, a, b };
      })
      .sort((x, y) => (y.b || 0) - (x.b || 0));
    const aan = (M.bronnen || Object.keys(ET_BRON))
      .map(k => {
        const [a, b] = P(`electricity_produced_from_${k}`);
        return { k, l: ET_BRON[k] || k, a, b, x: b != null ? nf(b / 3.6, 2) + ' TWh' : '' };
      })
      .sort((x, y) => (y.b || 0) - (x.b || 0));
    const sum = r => r.reduce((t, x) => [t[0] + (x.a || 0), t[1] + (x.b || 0)], [0, 0]),
      [fa, fb] = sum(dra),
      [pa, pb] = sum(aan);
    const pct = (a, b) => (a ? ((b - a) / a) * 100 : null),
      sh = q.share_of_renewable_electricity,
      imp = q.net_import_of_energy || [];
    $('et-kpi').innerHTML =
      etK(nf(fb, 1) + ' PJ', `finaal energiegebruik in ${ey}`, '', `${nf(fa, 1)} PJ in ${sy}${fa ? `, ${nf(pct(fa, fb))}%` : ''}`) +
      etK(nf(pb / 3.6, 2) + ' TWh', `elektriciteit opgewekt in ${ey}`, '', `${nf(pa / 3.6, 2)} TWh in ${sy}`) +
      (sh ? etK(nf((sh[1] ?? 0) * 100) + '%', `hernieuwbaar aandeel elektriciteit in ${ey}`, '', sh[0] != null ? `${nf(sh[0] * 100)}% in ${sy}` : '') : '') +
      (imp[1] != null
        ? etK(nf(imp[1] * 100) + '%', `van de energie komt in ${ey} van buiten het gebied (netto import)`, '', imp[0] != null ? `${nf(imp[0] * 100)}% in ${sy}` : '')
        : '');
    $('et-meta').innerHTML =
      `ETM-gebied ${esc(g.area)}, dataset ${esc(g.jaar)}. Scenario: ${esc(ET_SOORT[etS] || etS)}${etS === 'start' ? ' (nog geen scenario van het energiebeeld ingevuld: dit is de startsituatie van het ETM met de standaardwaarden)' : ''}. Opgehaald ${esc((M.opgehaald || '').replace('T', ' ').replace('Z', ' UTC'))}. Definities van de cijfers: <a href="https://github.com/quintel/etsource/tree/master/gqueries" rel="noopener" target="_blank">ETSource op GitHub</a>.`;
    etBars('et-sec', sec);
    etBars('et-dra', dra);
    etBars('et-aan', aan);
    etRL(s);
    const pr = P('primary_demand_caused_by_final_demand'),
      me = etMeas(etG),
      ee = P('final_demand_of_electricity_energetic');
    $('et-bes').innerHTML =
      (pr[0] != null
        ? etK(
            nf(pr[1], 1) + ' PJ',
            `primair energiegebruik door de finale vraag in ${ey}`,
            '',
            `${nf(pr[0], 1)} PJ in ${sy}${pr[0] ? `, ${nf(pct(pr[0], pr[1]))}%` : ''}`
          )
        : '') +
      (fa ? etK(nf(pct(fa, fb)) + '%', 'verandering finaal energiegebruik', '', `${sy} tot ${ey}`) : '') +
      (ee[0] != null
        ? etK(nf(ee[0] / 0.0036) + ' GWh', `elektriciteitsvraag in het ETM, ${sy}`, '', me != null ? `gemeten afname van het net 2025–2026: ${nf(me)} GWh` : '')
        : '');
    const nm = etG === 'PV22' ? 'Drenthe' : g.naam;
    etRows = [
      ...sec.map(r => [nm, etS, 'Vraag per sector', r.l, r.a, r.b, 'PJ']),
      ...dra.map(r => [nm, etS, 'Vraag per drager', r.l, r.a, r.b, 'PJ']),
      ...aan.map(r => [nm, etS, 'Elektriciteitsproductie', r.l, r.a, r.b, 'PJ'])
    ].map(r => r.map(v => (typeof v === 'number' ? String(Math.round(v * 1000) / 1000).replace('.', ',') : v)));
  })();
}
