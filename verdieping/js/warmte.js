/* ---------- Warmtebronnen (#warmte) ---------- */

let WA = null,
  M11 = null,
  waInit = false,
  waL = 0,
  waVw = 'r',
  waIt = null;
const WAL = [
  ['Open WKO', 'ow', 'warmte én koude, open systeem (grondwater)'],
  ['Gesloten WKO, warmte', 'gw', 'bodemlus, warmte'],
  ['Gesloten WKO, koude', 'gk', 'bodemlus, koude'],
  ['Diepe geothermie', 'geo', '5,5 km diep']
];
async function loadWA() {
  if (WA) return WA;
  WA = await haalJson('warmte');
  return WA;
}
const waRamp = () => ramp(waL === 2 ? 'net' : 'warmte');
function waBrk() {
  const v = Object.values(WA.b)
    .map(x => x[waL])
    .filter(x => x != null)
    .sort((a, b) => a - b);
  if (!v.length) return [0, 0, 0, 0];
  const mn = v[Math.floor(v.length * 0.02)],
    mx = v[Math.ceil(v.length * 0.98) - 1],
    st = (mx - mn) / 5,
    r = st >= 200 ? 100 : st >= 50 ? 50 : st >= 20 ? 10 : 5;
  return [1, 2, 3, 4].map(i => Math.round((mn + st * i) / r) * r);
}
function waCol(x, b) {
  if (x == null) return 'var(--nodata)';
  const R = waRamp();
  let i = 0;
  while (i < 4 && x > b[i]) i++;
  return R[i];
}
function waInfo(it) {
  if (!it) return '<p class="mute">Wijs een buurt aan. Klik om hem vast te zetten.</p>';
  const [g, w, bn] = it.k.split('|'),
    v = WA.b[it.k] || [],
    vw = WA.w[g + '|' + w] || [],
    vg = WA.g[g] || [];
  const row = (i, l) => `<tr${i === waL ? ' style="font-weight:600"' : ''}><td class="l">${l}</td><td>${nf(v[i])}</td><td>${nf(vw[i])}</td><td>${nf(vg[i])}</td></tr>`;
  return `<h3>${esc(bn)}</h3><p class="mute sm">${esc(wn(w))}, ${esc(g)}</p><table style="margin-top:10px"><thead><tr><th class="l">GJ/ha per jaar</th><th>Buurt</th><th>Wijk</th><th>Gemeente</th></tr></thead><tbody>
  ${row(0, 'Open WKO (warmte = koude)')}${row(1, 'Gesloten WKO, warmte')}${row(2, 'Gesloten WKO, koude')}${row(3, 'Diepe geothermie, 5,5 km')}${row(4, 'Diepe geothermie, 7,5 km')}</tbody></table>
  <p class="sm mute" style="margin-top:8px">Gemiddelde over de buurt, gewogen naar oppervlakte. Geothermie: buurten van 2014.</p>
  <button class="pri" style="margin-top:10px" data-go="${esc(g + '|' + w + '|' + bn)}">Open buurtprofiel</button>`;
}
function m11custom() {
  const b = waBrk(),
    R = waRamp(),
    ras = waVw === 'r' && waL < 3,
    L = WAL[waL],
    f = x => nf(x);
  const items = Object.keys(G.b).map(k => ({ k, p: G.b[k], b: true }));
  return {
    items,
    color: it => (ras ? 'transparent' : waCol(WA.b[it.k]?.[waL], b)),
    legend:
      `<div style="color:var(--ink);font-weight:600;width:100%">${esc(L[0])}: ${esc(L[2])}, GJ per ha per jaar${ras ? ' (raster 250 m)' : ' (gemiddelde per buurt)'}</div>` +
      R.map((c, i) => `<div><i style="background:${c}"></i>${i === 0 ? 'tot ' + f(b[0]) : i === 4 ? 'vanaf ' + f(b[3]) : f(b[i - 1]) + ' – ' + f(b[i])}</div>`).join('') +
      (ras && waL === 0 ? '<div><i style="background:var(--nodata)"></i>0: geen geschikte watervoerende laag</div>' : '')
  };
}
function waUnder() {
  const base = `<g pointer-events="none">${Object.values(G.g)
    .map(p => `<path d="${p}" fill="var(--card)" stroke="none"/>`)
    .join('')}</g>`;
  if (!(waVw === 'r' && waL < 3)) return base;
  const b = waBrk();
  return (
    base +
    `<g pointer-events="none">${WA.grid[WAL[waL][1]].map(([c, p]) => `<path d="${p}" fill="${waL === 0 && c === 0 ? 'var(--nodata)' : waCol(c, b)}" fill-rule="evenodd" stroke="none"/>`).join('')}</g>`
  );
}
function waRows() {
  return Object.keys(WA.g)
    .sort((a, b) => a.localeCompare(b, 'nl'))
    .map(g => {
      const v = WA.g[g],
        m = WA.gm[g] || { bg: [], bm: [] },
        s = a => (a.some(x => x != null) ? a.reduce((t, x) => t + (x || 0), 0) : null);
      return { g, v, m, bg: s(m.bg), bm: s(m.bm) };
    });
}
const waZone = z => {
  const m = /zone\s*(\d)/.exec(z || ''),
    k = /(<30%|30-50%|>50%)\s*$/.exec(z || '');
  return m ? `zone ${m[1]}: ${k ? k[1].replace('-', '–') : ''}${/afwezig/.test(z) ? ' (geen aquifer)' : ''}` : '–';
};
function renderWaTab() {
  const R = waRows();
  $('wa-tab').innerHTML =
    '<thead><tr><th class="l">Gemeente</th><th>Open WKO</th><th>Gesloten WKO warmte</th><th>Gesloten WKO koude</th><th>Geothermie 5,5 km</th><th>Biogas</th><th>Biomassa hout</th><th class="l">Kans op geothermieput &gt;5 MW</th></tr></thead><tbody>' +
    R.map(
      r =>
        `<tr class="click" data-g="${esc(r.g)}"><td class="l">${esc(r.g)}</td>${r.v
          .slice(0, 4)
          .map(x => `<td>${nf(x)}</td>`)
          .join(
            ''
          )}<td title="akkerbouw ${nf(r.m.bg[0], 1)} · mest ${nf(r.m.bg[1], 1)} · GFT ${nf(r.m.bg[2], 1)}">${nf(r.bg, 1)}</td><td title="snoeiafval ${nf(r.m.bm[0], 1)} · bos ${nf(r.m.bm[1], 1)}">${nf(r.bm, 1)}</td><td class="l" title="${esc(r.m.z)}">${esc(waZone(r.m.z))}</td></tr>`
    ).join('') +
    '</tbody>';
}
function renderWaSum() {
  const v = Object.values(WA.g),
    mean = i => {
      const a = v.map(x => x[i]).filter(x => x != null);
      return a.reduce((s, x) => s + x, 0) / a.length;
    },
    bv = Object.values(WA.b),
    hi = bv.filter(x => x[0] >= 2500).length;
  const K = (x, l) => `<div class="kpi"><b>${x}</b><span>${l}</span></div>`;
  $('wa-kpi').innerHTML =
    K(nf(mean(0)), 'GJ/ha per jaar: open WKO, gemiddeld over de gemeenten') +
    K(nf(mean(1)), 'GJ/ha per jaar: gesloten WKO, warmte') +
    K(nf(hi) + ' van ' + nf(bv.length), 'buurten met open WKO vanaf 2.500 GJ/ha') +
    K(nf(mean(3)), 'GJ/ha per jaar: diepe geothermie op 5,5 km');
  $('wa-exp').innerHTML = [
    [
      'Open WKO',
      'Pompt grondwater op uit een watervoerende laag en slaat warmte en koude op in twee bronnen. Groot vermogen per hectare, geschikt voor collectieve systemen in dichtere wijken, utiliteit en bedrijventerreinen. Waar de laag ontbreekt is de potentie 0.'
    ],
    [
      'Gesloten WKO',
      'Een bodemlus (bodemwarmtewisselaar) zonder grondwateronttrekking, ook voor losse woningen. Minder vermogen per hectare, maar bijna overal mogelijk. De koude is wat je in de zomer kunt gebruiken om te koelen.'
    ],
    [
      'Diepe geothermie',
      'Warmte van 5,5 of 7,5 km diep, voor een warmtenet of de glastuinbouw. De kolom "kans" geeft per gemeente de geologische kans op een put van meer dan 5 MW.'
    ],
    [
      'Wat betekent het voor het net?',
      'Een bodemwarmtepomp heeft op een koude winterdag een veel hoger rendement dan een luchtwarmtepomp, en vraagt dus minder piekvermogen. Waar de afname al krap is (zie Netcapaciteit), is een collectieve WKO of een warmtenet daarom een manier om aardgasvrij te worden met minder extra netbelasting.'
    ],
    [
      'Biogas en biomassa',
      'Potentie uit restafval akkerbouw, mest en GFT (biogas) en uit snoeiafval en bos (hout), als dichtheid per hectare van de gemeente. Geen totaal: vermenigvuldig met de oppervlakte voor een ordegrootte.'
    ]
  ]
    .map(([l, u]) => `<div class="oex"><div><b>${esc(l)}</b><p class="sm mute">${esc(u)}</p></div><div class="oexb"></div></div>`)
    .join('');
}
async function renderWarmte() {
  if (!waInit) {
    waInit = true;
    try {
      await loadWA();
      loadOP().then(bioBand).catch(console.error);
    } catch (e) {
      console.error(e);
      return;
    }
    $('wa-note').textContent =
      'RVO Potentiekaarten (WarmteAtlas): raster van 250 bij 250 m, bijgeknipt tot Drenthe. Per buurt is het raster gemiddeld over de CBS-buurten van 2025. Diepe geothermie bestaat alleen per buurt van 2014 en is omgerekend naar de huidige buurten. De gegevens zijn van rond 2014 en indicatief.';
    M11 = makeMap('m11', {
      lvl: () => 'buurt',
      hi: () => null,
      custom: m11custom,
      under: waUnder,
      pst: () => `stroke="var(--bg)" stroke-width=".4" stroke-opacity=".7"`,
      leg: 'm11leg',
      hover: it => {
        if (it) {
          waIt = it;
          $('m11info').innerHTML = waInfo(it);
        }
      },
      click: it => {
        waIt = it;
        $('m11info').innerHTML = waInfo(it);
      },
      unlock: () => {
        waIt = null;
        $('m11info').innerHTML = waInfo(null);
      }
    });
    const segs = () => {
      $$('#wa-lay button').forEach(x => x.setAttribute('aria-pressed', String(+x.dataset.v === waL)));
      $$('#wa-vw button').forEach(x => {
        x.setAttribute('aria-pressed', String(x.dataset.v === (waL === 3 ? 'b' : waVw)));
        x.disabled = waL === 3 && x.dataset.v === 'r';
      });
    };
    $('wa-lay').onclick = e => {
      const b = e.target.closest('button');
      if (!b) return;
      waL = +b.dataset.v;
      segs();
      M11.render();
      $('m11info').innerHTML = waInfo(waIt);
    };
    $('wa-vw').onclick = e => {
      const b = e.target.closest('button');
      if (!b || b.disabled) return;
      waVw = b.dataset.v;
      segs();
      M11.render();
    };
    $('wa-tab').onclick = e => {
      const tr = e.target.closest('tr[data-g]');
      if (tr && G.g[tr.dataset.g]) {
        M11.zoomTo(G.g[tr.dataset.g]);
        $('m11').scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    };
    $('cp-wa').onclick = () =>
      copy($('cp-wa'), [
        [
          'Gemeente',
          'Open WKO',
          'Gesloten WKO warmte',
          'Gesloten WKO koude',
          'Geothermie 5,5 km',
          'Geothermie 7,5 km',
          'Biogas totaal',
          'Biogas akkerbouw',
          'Biogas mest',
          'Biogas GFT',
          'Biomassa hout',
          'Biomassa snoeiafval',
          'Biomassa bos',
          'Kans geothermie glastuinbouw'
        ],
        ...waRows().map(r => [r.g, ...r.v, nf(r.bg, 1), ...r.m.bg.map(x => nf(x, 1)), nf(r.bm, 1), ...r.m.bm.map(x => nf(x, 1)), r.m.z])
      ]);
    renderWaSum();
    renderWaTab();
  }
  M11.render();
  redraw();
}
