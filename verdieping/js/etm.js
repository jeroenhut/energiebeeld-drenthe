/* ---------- ETM-cijfers (#etm) ---------- */

const etK = (v, l, sm) => `<div class="kpi"><b>${v}</b><span>${l}</span>${sm ? `<small>${sm}</small>` : ''}</div>`;
const etLeeg = t => `<div class="etempty">${t}</div>`;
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
  energy_sector: 'Energiesector',
  other_sector: 'Overig',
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
/* Volgorde van de knoppen; de eerste die voor een gebied is ingevuld wordt gekozen in de volgorde van ET_EERST. */
const ET_SOORT = {
  start: 'Nu',
  km40: 'Koersvaste Middenweg 2040',
  km50: 'Koersvaste Middenweg 2050',
  basis: 'Basisscenario',
  verrijkt: 'Lokaal verrijkt',
  visie: 'Visie'
};
const ET_EERST = ['verrijkt', 'basis', 'visie', 'km50', 'km40', 'start'];

async function loadET() {
  if (ET) return ET;
  try {
    ET = await haalJson('etm');
  } catch {
    ET = { gebieden: {} };
  }
  return ET;
}
/** Een ETM-cijfer als [startjaar, eindjaar] in PJ. */
function etPJ(q) {
  if (!q) return [null, null];
  const f = { PJ: 1, TJ: 1e-3, GJ: 1e-6, MJ: 1e-9, J: 1e-15 }[q[2]] ?? 1;
  return [q[0] == null ? null : q[0] * f, q[1] == null ? null : q[1] * f];
}
/** Balken per categorie: het startjaar en, als er een scenario gekozen is, het eindjaar eronder. */
function etBars(el, rows, jaren) {
  rows = rows.filter(r => (r.a || 0) > 0.005 || (jaren[1] && (r.b || 0) > 0.005));
  if (!rows.length) {
    $(el).innerHTML = etLeeg('Geen waarden in dit scenario.');
    return;
  }
  const mx = Math.max(...rows.flatMap(r => [r.a || 0, (jaren[1] && r.b) || 0])) || 1,
    balk = (v, jaar, c) => `<div class="etb ${c}" title="${jaar}: ${nf(v, 1)} PJ"><i style="width:${((100 * (v || 0)) / mx).toFixed(1)}%"></i></div>`;
  $(el).innerHTML = rows
    .map(r =>
      jaren[1]
        ? `<div class="etr"><div class="l">${esc(r.l)}</div>${balk(r.a, jaren[0], 'p')}<div class="v">${nf(r.a, 1)} naar <b>${nf(r.b, 1)}</b></div>${balk(r.b, jaren[1], 'f')}</div>`
        : `<div class="etr een"><div class="l">${esc(r.l)}</div>${balk(r.a, jaren[0], 'f')}<div class="v"><b>${nf(r.a, 1)}</b></div></div>`
    )
    .join('');
}
/** Uurprofiel: per dag het bereik tussen het laagste en het hoogste uur. Paars is een tekort, goud een overschot. */
function etUren(rl) {
  if (!rl) {
    $('et-rlk').innerHTML = '';
    $('et-rl').innerHTML = etLeeg('Het uurprofiel is voor dit scenario niet opgehaald.');
    return;
  }
  $('et-rlk').innerHTML =
    etK(nf(rl.uren_tekort), 'uren per jaar met een tekort') +
    etK(nf(rl.uren_overschot), 'uren per jaar met een overschot') +
    etK(nf(rl.max) + ' MW', 'grootste tekort in één uur') +
    etK(nf(-rl.min) + ' MW', 'grootste overschot in één uur');
  const W = Math.max(320, $('et-rl').clientWidth || 1000),
    H = W < 600 ? 230 : 280,
    L = 56,
    R = 8,
    T = 22,
    B = 28,
    n = rl.dag_max.length,
    hi = Math.max(1, ...rl.dag_max),
    lo = Math.min(-1, ...rl.dag_min),
    y = v => T + ((hi - v) / (hi - lo)) * (H - T - B),
    b = (W - L - R) / n,
    x = i => L + i * b;
  const staaf = (van, tot, i, c) => (tot > van ? `<rect class="${c}" x="${x(i).toFixed(1)}" y="${y(tot).toFixed(1)}" width="${(b + 0.15).toFixed(2)}" height="${(y(van) - y(tot)).toFixed(1)}"/>` : '');
  const dagen = rl.dag_max.map((h, i) => staaf(Math.max(0, rl.dag_min[i]), h, i, 'tek') + staaf(rl.dag_min[i], Math.min(0, h), i, 'ove')).join('');
  const mnd = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'],
    dg = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334],
    tick = nice((hi - lo) / 4),
    ys = [];
  for (let v = Math.ceil(lo / tick) * tick; v <= hi; v += tick) ys.push(Math.round(v));
  $('et-rl').innerHTML =
    `<div class="legend"><span><i style="background:var(--af)"></i>tekort: komt van buiten het gebied</span><span><i style="background:var(--inv)"></i>overschot: gaat het gebied uit</span></div>
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Tekort en overschot aan elektriciteit per dag van het jaar">${ys.map(v => `<line class="lijn" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${nf(Math.abs(v))}</text>`).join('')}${dagen}<line class="zero" x1="${L}" x2="${W - R}" y1="${y(0)}" y2="${y(0)}"/>${dg.map((d, i) => `<text class="ax" x="${x(d).toFixed(1)}" y="${H - 8}">${mnd[i]}</text>`).join('')}<text class="ax" x="${L}" y="12">MW</text></svg>`;
}
/** Gemeten afname van het net in GWh per jaar, ter vergelijking. */
function etGemeten(code) {
  const l = D.areas.filter(a => a.n === 'gemeente' && (code === 'PV22' || a.g === ET.gebieden[code]?.naam));
  return l.length ? l.reduce((t, a) => t + (a.s.afname_MWh || 0), 0) / 1000 : null;
}
function etStart() {
  const G = ET.gebieden,
    codes = Object.keys(G).sort((a, b) => (a === 'PV22' ? -1 : b === 'PV22' ? 1 : G[a].naam.localeCompare(G[b].naam, 'nl')));
  $('et-gem').innerHTML = codes.map(c => `<option value="${c}">${esc(c === 'PV22' ? 'Heel Drenthe' : G[c].naam)}</option>`).join('');
  $('et-gem').onchange = e => {
    etG = e.target.value;
    renderETM();
  };
  $('et-sc').onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    etS = b.dataset.s;
    renderETM();
  };
  $('cp-et').onclick = e => copy(e.target, [['Gebied', 'Scenario', 'Onderdeel', 'Categorie', 'Startjaar', 'Eindjaar', 'Eenheid'], ...etRows]);
}
async function renderETM() {
  await loadET();
  const g = ET.gebieden[etG],
    sc = g?.scenarios || {},
    ks = Object.keys(ET_SOORT).filter(k => sc[k]);
  if (!ks.length) {
    $('et-kpi').innerHTML = etLeeg('De ETM-cijfers konden niet worden geladen.');
    return;
  }
  if (!etInit) {
    etInit = true;
    etStart();
  }
  $('et-gem').value = etG;
  if (!sc[etS]) etS = ET_EERST.find(k => sc[k]);
  const s = sc[etS],
    q = s.q || {},
    M = ET.meta,
    sy = s.startjaar || g.jaar,
    ey = etS === 'start' ? null : s.eindjaar,
    nm = etG === 'PV22' ? 'Drenthe' : g.naam;
  $('et-sc').innerHTML = ks.map(k => `<button data-s="${k}" aria-pressed="${k === etS}">${esc(k === 'start' ? `Nu (${sc[k].startjaar})` : ET_SOORT[k])}</button>`).join('');
  $('et-alleen').hidden = ks.length > 1;
  $('et-link').href = s.url;

  const reeks = (sleutels, namen, sleutel) =>
    sleutels
      .map(k => {
        const [a, b] = etPJ(q[sleutel(k)]);
        return { l: namen[k] || k, a, b };
      })
      .sort((x, y) => (ey ? (y.b || 0) - (x.b || 0) : (y.a || 0) - (x.a || 0)));
  const sec = reeks(M.sectoren, ET_SEC, k => `final_demand_from_${k}_energetic`),
    dra = reeks(M.dragers, ET_DRA, k => `final_demand_of_${k}_energetic`),
    aan = reeks(M.bronnen, ET_BRON, k => `electricity_produced_from_${k}`),
    som = r => [r.reduce((t, x) => t + (x.a || 0), 0), r.reduce((t, x) => t + (x.b || 0), 0)],
    vraag = som(dra),
    opwek = som(aan).map(v => v / 3.6),
    hern = (q.share_of_renewable_electricity || []).slice(0, 2).map(v => v * 100),
    imp = (q.net_import_of_energy || []).slice(0, 2).map(v => v * 100);
  /** Tegel met de waarde van nu, of met die van het eindjaar en nu eronder. */
  const tegel = ([a, b], d, e, wat) => etK(nf(ey ? b : a, d) + e, `${wat} in ${ey || sy}`, ey ? `${nf(a, d)}${e} in ${sy}` : '');
  $('et-kpi').innerHTML =
    tegel(vraag, 1, ' PJ', 'finaal energiegebruik') +
    tegel(opwek, 2, ' TWh', 'elektriciteit opgewekt') +
    (hern.length ? tegel(hern, 0, '%', 'hernieuwbare opwek ten opzichte van het elektriciteitsgebruik,') : '') +
    (imp.length ? tegel(imp, 0, '%', 'van de energie komt van buiten het gebied,') : '');
  etBars('et-sec', sec, [sy, ey]);
  etBars('et-dra', dra, [sy, ey]);
  etBars('et-aan', aan, [sy, ey]);
  $('et-uitleg').textContent = ey ? `De fletse balk is ${sy}, de volle ${ey}.` : `Alle balken gaan over ${sy}.`;
  $('et-uurjaar').textContent = ey ? `in ${ey}` : `bij de vraag en opwek van ${sy}`;
  etUren(s.rl);

  const pr = etPJ(q.primary_demand_caused_by_final_demand),
    el = etPJ(q.final_demand_of_electricity_energetic).map(v => (v == null ? null : v / 0.0036)),
    gem = etGemeten(etG);
  $('et-bes').innerHTML =
    tegel(pr, 1, ' PJ', 'primaire energie voor het finale gebruik') +
    (ey && vraag[0] ? etK(nf(((vraag[1] - vraag[0]) / vraag[0]) * 100) + '%', 'verandering van het finale energiegebruik', `${sy} tot ${ey}`) : '') +
    (el[0] != null ? etK(nf(el[0]) + ' GWh', `elektriciteitsvraag in het ETM in ${sy}`) : '') +
    (gem != null ? etK(nf(gem) + ' GWh', 'gemeten afname van het net', 'okt 2025 – sep 2026') : '');
  $('et-meta').innerHTML =
    `ETM-gebied ${esc(g.area)}, opgehaald op ${esc(datumNL(M.opgehaald))}. Definities: <a href="https://github.com/quintel/etsource/tree/master/gqueries" rel="noopener">ETSource</a>. Regionale invoer: <a href="https://github.com/quintel/etlocal" rel="noopener">ETLocal</a>. Allebei staan ze bij Quintel op GitHub.`;
  etRows = [
    ...sec.map(r => ['Vraag per sector', r]),
    ...dra.map(r => ['Vraag per drager', r]),
    ...aan.map(r => ['Elektriciteitsproductie', r])
  ].map(([deel, r]) => [nm, ET_SOORT[etS], deel, r.l, ...[r.a, ey ? r.b : null].map(v => (v == null ? '' : String(Math.round(v * 1000) / 1000).replace('.', ','))), 'PJ']);
}
