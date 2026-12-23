/* ---------- Kansen per buurt: warmte, laden, hub en opslag (onder #oplossingen) ---------- */

let BKR = null,
  M13 = null,
  bkInit = false,
  bkSel = 'best',
  bkSort = { k: 's', d: -1 },
  bkAll = false,
  bkIt = null,
  bkGem = '';
const BKO = [
  {
    id: 'wko',
    n: 'Collectieve warmte (WKO)',
    c: 'var(--k-wko)',
    kort: 'Bodemwarmte voor een wijk, met minder piek dan losse luchtwarmtepompen',
    wat: 'Een open WKO met een collectief warmtenet of gedeelde bronnen voor woningen en utiliteit. Een bodemwarmtepomp vraagt op een koude dag veel minder vermogen dan een luchtwarmtepomp, dus het net wordt minder belast bij het aardgasvrij maken.'
  },
  {
    id: 'laad',
    n: 'Laadplein logistiek',
    c: 'var(--k-flex)',
    kort: 'Gedeelde of slimme laadoplossing voor trucks en bestelbussen',
    wat: "Een gedeeld laadplein, slim laden over de nacht of laden op eigen zon overdag, voor bedrijven met vrachtauto's en bestelbussen. Voorkomt dat elk bedrijf apart een grote aansluiting aanvraagt."
  },
  {
    id: 'hub',
    n: 'Energiehub',
    c: 'var(--k-hub)',
    kort: 'Bedrijven delen opwek, opslag en verbruik',
    wat: 'Bedrijven en opwek in de buurt delen een aansluiting of maken samen afspraken met de netbeheerder (groepscontract), vaak met een batterij. Werkt het best waar het net in beide richtingen krap is.'
  },
  {
    id: 'bat',
    n: 'Buurtbatterij',
    c: 'var(--k-bat)',
    kort: 'Middagoverschot bewaren voor de avond',
    wat: 'Een batterij in de wijk of bij een transformatorstation die zonnestroom van de middag opslaat en in de avond teruggeeft. Helpt vooral waar de teruglevering maatgevend is.'
  }
];
const bkCl = x => Math.max(0, Math.min(1, x));
function bkData(k) {
  const [g, w, b] = k.split('|'),
    row = D.buurten.find(x => x[0] === g && x[1] === w && x[2] === b),
    vr = VR?.b[k] || {},
    n = N?.b[k] || {},
    wa = WA?.b[k],
    lg = LG?.b[k] || [0, 0, 0, 0];
  const nt = laTr(lg),
    nb = lg[3] || 0,
    e = nt * 0.146 * 289.5 * 0.792 + nb * 0.24 * 23.3 * 0.594,
    pk = e / 6 / 1000;
  return {
    k,
    g,
    w,
    b,
    row,
    af: n.af ?? -1,
    op: n.op ?? -1,
    pa: row?.[6],
    pi: row?.[7],
    hh: row?.[9],
    gas: vr.gas,
    zon: (vr.kwp || 0) / 1000 + (vr.za || 0),
    groot: (vr.za || 0) + (vr.wa || 0),
    ow: wa?.[0],
    nt,
    nb,
    pk,
    ib: laIB[k] || [],
    dc: LG ? laDCin(k) : []
  };
}
function bkScore(d) {
  const kr = d.af >= 2,
    kr1 = d.af >= 1,
    ko = d.op >= 2,
    C = (l, max, f, txt) => ({ l, max, p: Math.round(max * bkCl(f)), txt });
  const S = {
    wko: [
      C('Potentie open WKO', 35, d.ow == null ? 0 : (d.ow - 1000) / 2000, d.ow == null ? 'onbekend' : nf(d.ow) + ' GJ/ha per jaar'),
      C('Warmtevraag (gas)', 30, (d.gas || 0) / 3e6, d.gas ? nf(d.gas / 1e6, 2) + ' mln m³ gas per jaar' : 'onbekend'),
      C('Aantal huishoudens', 15, ((d.hh || 0) - 100) / 1400, nf(d.hh) + ' huishoudens'),
      C('Krapte afname', 20, kr ? 1 : kr1 ? 0.4 : 0, d.af >= 0 ? 'afname ' + CAPS[d.af] : 'onbekend')
    ],
    laad: [
      C('Laadvraag wagenpark 2030', 40, d.pk / 1, nf(d.pk, 2) + ' MW extra piek (' + nf(d.nt) + ' vracht, ' + nf(d.nb) + ' bestel)'),
      C('Krapte afname', 30, kr ? 1 : kr1 ? 0.4 : 0, d.af >= 0 ? 'afname ' + CAPS[d.af] : 'onbekend'),
      C('Bedrijventerrein of DC', 15, d.ib.length || d.dc.length ? 1 : 0, d.ib.length ? d.ib.join(', ') : d.dc.length ? d.dc.length + ' distributiecentra' : 'geen'),
      C('Zon om overdag op te laden', 15, d.zon / 3, nf(d.zon, 1) + ' MWp')
    ],
    hub: [
      C('Bedrijventerrein', 25, d.ib.length ? 1 : 0, d.ib.length ? d.ib.join(', ') : 'geen'),
      C('Grote opwek (zon- en windparken, daken)', 25, d.groot / 5, nf(d.groot, 1) + ' MW'),
      C('Afname van betekenis', 20, (d.pa || 0) / 2, nf(d.pa, 2) + ' MW piek afname'),
      C(
        'Krapte in beide richtingen',
        30,
        kr && ko ? 1 : kr || ko ? 0.4 : 0,
        (d.af >= 0 ? 'afname ' + CAPS[d.af] : '') + (d.op >= 0 ? ', teruglevering ' + CAPS[d.op] : '')
      )
    ],
    bat: [
      C(
        'Teruglevering maatgevend',
        30,
        d.pa && d.pi ? (d.pi / d.pa - 1) / 1.5 : 0,
        d.pa && d.pi ? 'terug ' + nf(d.pi, 2) + ' MW tegen afname ' + nf(d.pa, 2) + ' MW' : 'onbekend'
      ),
      C('Krapte teruglevering', 30, ko ? 1 : d.op >= 1 ? 0.4 : 0, d.op >= 0 ? 'teruglevering ' + CAPS[d.op] : 'onbekend'),
      C('Omvang teruglevering', 20, (d.pi || 0) / 3, nf(d.pi, 2) + ' MW piek'),
      C('Ook krap voor afname', 20, kr ? 1 : 0, d.af >= 0 ? 'afname ' + CAPS[d.af] : 'onbekend')
    ]
  };
  const out = {};
  for (const o of BKO) {
    const c = S[o.id];
    out[o.id] = { s: c.reduce((a, x) => a + x.p, 0), c };
  }
  out.best = BKO.map(o => o.id).sort((a, b) => out[b].s - out[a].s)[0];
  return out;
}
function bkAllRows() {
  if (!BKR)
    BKR = Object.keys(G.b).map(k => {
      const d = bkData(k);
      return { ...d, sc: bkScore(d) };
    });
  return BKR;
}
const bkLev = v => (v >= 67 ? ['sterke kans', 'var(--goed)'] : v >= 40 ? ['kansrijk', 'var(--let)'] : ['beperkt', 'var(--mute)']);
function bkInfo(it) {
  if (!it) return '<p class="mute">Wijs een buurt aan. Klik om hem vast te zetten.</p>';
  const r = bkAllRows().find(x => x.k === it.k);
  if (!r) return '';
  const ord = BKO.slice().sort((a, b) => r.sc[b.id].s - r.sc[a.id].s);
  return `<h3>${esc(r.b)}</h3><p class="mute sm">${esc(wn(r.w))}, ${esc(r.g)}</p><div class="osc" style="margin-top:8px">${ord
    .map(o => {
      const v = r.sc[o.id].s,
        [lv, lc] = bkLev(v);
      return `<div class="osr${o.id === r.sc.best ? ' best' : ''}" style="cursor:default"><span class="osn">${o.n}</span><span class="osv"><small style="color:${lc}">${lv}</small><b>${v}</b></span><span class="ost"><i style="width:${v}%;background:${o.c}"></i></span></div>`;
    })
    .join('')}</div>
  <details style="margin-top:8px" open><summary class="sm"><b>Waarom ${esc(BKO.find(o => o.id === (bkSel === 'best' ? r.sc.best : bkSel)).n.toLowerCase())}?</b></summary><table style="margin-top:6px"><tbody>${r.sc[bkSel === 'best' ? r.sc.best : bkSel].c.map(c => `<tr><td class="l">${esc(c.l)}<br><span class="sm mute">${esc(c.txt)}</span></td><td>${c.p}/${c.max}</td></tr>`).join('')}</tbody></table></details>
  <button class="pri" style="margin-top:10px" data-go="${esc(r.g + '|' + r.w + '|' + r.b)}">Open buurtprofiel</button>`;
}
function m13custom() {
  const items = Object.keys(G.b).map(k => ({ k, p: G.b[k], b: true })),
    R = new Map(bkAllRows().map(r => [r.k, r])),
    bg = colorOf('--op');
  let color, legend;
  if (bkSel === 'best') {
    const kleur = Object.fromEntries(BKO.map(o => [o.id, colorOf(o.c)]));
    color = it => {
      const r = R.get(it.k);
      if (!r) return 'var(--nodata)';
      const v = r.sc[r.sc.best].s;
      return v < 40 ? 'var(--nodata)' : mix(bg, kleur[r.sc.best], v >= 67 ? 1 : 0.5);
    };
    legend =
      '<div style="color:var(--ink);font-weight:600;width:100%">Beste kans per buurt (vol = sterke kans 67+, licht = kansrijk 40–66)</div>' +
      BKO.map(o => `<div><i style="background:${o.c}"></i>${esc(o.n)}</div>`).join('') +
      '<div><i style="background:var(--nodata)"></i>geen duidelijke kans (onder 40)</div>';
  } else {
    const o = BKO.find(x => x.id === bkSel),
      kleur = colorOf(o.c),
      grens = [40, 55, 67, 80],
      tint = [0.08, 0.3, 0.5, 0.75, 1].map(t => mix(bg, kleur, t));
    color = it => {
      const r = R.get(it.k);
      if (!r) return 'var(--nodata)';
      return tint[grens.filter(g => r.sc[bkSel].s >= g).length];
    };
    legend =
      `<div style="color:var(--ink);font-weight:600;width:100%">${esc(o.n)}: score per buurt</div>` +
      ['0–39', '40–54', '55–66', '67–79', '80–100']
        .map((l, i) => `<div><i style="background:${tint[i]}"></i>${l}</div>`)
        .join('');
  }
  return { items, color, legend };
}
function renderBkTab() {
  const id = bkSel === 'best' ? null : bkSel;
  let R = bkAllRows()
    .filter(r => !bkGem || r.g === bkGem)
    .map(r => ({ ...r, s: id ? r.sc[id].s : r.sc[r.sc.best].s, o: id || r.sc.best }));
  const get = (r, k) => (k === 's' ? r.s : k === 'b' || k === 'g' ? r[k] : k === 'o' ? BKO.find(o => o.id === r.o).n : r.sc[k]?.s);
  R.sort((a, b) => {
    const x = get(a, bkSort.k),
      y = get(b, bkSort.k);
    return (typeof x === 'string' ? x.localeCompare(y, 'nl') : (x ?? -1) - (y ?? -1)) * bkSort.d;
  });
  const all = R.length;
  if (!bkAll) R = R.slice(0, 30);
  const C = [['b', 'Buurt'], ['g', 'Gemeente'], ['o', 'Beste kans'], ['s', 'Score'], ...BKO.map(o => [o.id, o.n.replace(/ \(.*\)/, '')])];
  $('bk-tab').innerHTML =
    `<thead><tr>${C.map(c => `<th data-k="${c[0]}" class="${['b', 'g', 'o'].includes(c[0]) ? 'l' : ''}">${c[1]}${c[0] === bkSort.k ? (bkSort.d < 0 ? ' ↓' : ' ↑') : ''}</th>`).join('')}</tr></thead><tbody>` +
    R.map(
      r =>
        `<tr class="click" data-k="${esc(r.k)}"><td class="l">${esc(r.b)}</td><td class="l">${esc(r.g)}</td><td class="l"><span class="chip" style="--c:${BKO.find(o => o.id === r.o).c}">${esc(BKO.find(o => o.id === r.o).n)}</span></td><td><b>${r.s}</b></td>${BKO.map(o => `<td>${r.sc[o.id].s}</td>`).join('')}</tr>`
    ).join('') +
    '</tbody>' +
    (all > R.length ? `<tbody><tr><td colspan="8" class="l"><button id="bk-more">Toon alle ${nf(all)} buurten</button></td></tr></tbody>` : '');
}
function renderBkSum() {
  const R = bkAllRows();
  $('bk-cards').innerHTML = BKO.map(o => {
    const n = R.filter(r => r.sc[o.id].s >= 67).length,
      m = R.filter(r => r.sc[o.id].s >= 40).length;
    return `<button class="card" data-bk="${o.id}" style="text-align:left;border-top:4px solid ${o.c};cursor:pointer${bkSel === o.id ? ';outline:2px solid var(--ink)' : ''}"><h3>${esc(o.n)}</h3><p class="sm mute" style="margin-top:4px">${esc(o.kort)}</p><p style="margin-top:8px"><b>${nf(n)}</b> buurten met een sterke kans, <b>${nf(m)}</b> kansrijk</p></button>`;
  }).join('');
}
async function renderBk() {
  if (!bkInit) {
    bkInit = true;
    try {
      await Promise.all([loadWA(), loadLG(), loadIbis()]);
    } catch (e) {
      console.error(e);
      return;
    }
    if (!Object.keys(laIB).length)
      IB.t.forEach(t => {
        try {
          (typeof t.b === 'string' ? JSON.parse(t.b.replace(/'/g, '"')) : t.b || []).forEach(([k]) => {
            (laIB[k] ??= []).push(t.nm || t.n);
          });
        } catch (e) {}
      });
    $('bk-gem').innerHTML =
      '<option value="">Alle Drentse gemeenten</option>' +
      Object.keys(G.g)
        .sort((a, b) => a.localeCompare(b, 'nl'))
        .map(g => `<option>${esc(g)}</option>`)
        .join('');
    $('bk-exp').innerHTML = BKO.map(
      o =>
        `<div class="oex"><div><b>${esc(o.n)}</b><p class="sm mute">${esc(o.wat)}</p></div><div class="oexb sm">${bkScore(
          bkData(Object.keys(G.b)[0])
        )
          [o.id].c.map(c => `${esc(c.l)}: ${c.max}`)
          .join('<br>')}</div></div>`
    ).join('');
    M13 = makeMap('m13', {
      lvl: () => 'buurt',
      hi: () => null,
      custom: m13custom,
      pst: () => `stroke="var(--bg)" stroke-width=".5"`,
      leg: 'm13leg',
      hover: it => {
        if (it) {
          bkIt = it;
          $('m13info').innerHTML = bkInfo(it);
        }
      },
      click: it => {
        bkIt = it;
        $('m13info').innerHTML = bkInfo(it);
      },
      unlock: () => {
        bkIt = null;
        $('m13info').innerHTML = bkInfo(null);
      }
    });
    const pick = v => {
      bkSel = v;
      bkAll = false;
      $$('#bk-sel button').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.v === v)));
      renderBkSum();
      renderBkTab();
      M13.render();
      $('m13info').innerHTML = bkInfo(bkIt);
    };
    $('bk-sel').innerHTML = `<button data-v="best" aria-pressed="true">Beste kans</button>` + BKO.map(o => `<button data-v="${o.id}">${esc(o.n)}</button>`).join('');
    $('bk-sel').onclick = e => {
      const b = e.target.closest('button');
      if (b) pick(b.dataset.v);
    };
    $('bk-cards').onclick = e => {
      const b = e.target.closest('[data-bk]');
      if (b) pick(b.dataset.bk);
    };
    $('bk-gem').onchange = e => {
      bkGem = e.target.value;
      bkAll = false;
      renderBkTab();
      if (bkGem && G.g[bkGem]) M13.zoomTo(G.g[bkGem]);
      else M13.reset();
    };
    $('bk-tab').onclick = e => {
      if (e.target.id === 'bk-more') {
        bkAll = true;
        renderBkTab();
        return;
      }
      const th = e.target.closest('th');
      if (th) {
        const k = th.dataset.k;
        bkSort.d = k === bkSort.k ? -bkSort.d : ['b', 'g', 'o'].includes(k) ? 1 : -1;
        bkSort.k = k;
        renderBkTab();
        return;
      }
      const tr = e.target.closest('tr[data-k]');
      if (tr) {
        M13.lockBy(tr.dataset.k);
        $('m13').scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    };
    $('cp-bk').onclick = () =>
      copy($('cp-bk'), [
        [
          'Buurt',
          'Wijk',
          'Gemeente',
          'Beste kans',
          ...BKO.map(o => o.n + ' (score)'),
          'Open WKO GJ/ha',
          'Gas mln m3',
          'Huishoudens',
          'Extra piek laden 2030 MW',
          'Zon MWp',
          'Grote opwek MW',
          'Piek afname MW',
          'Piek terug MW',
          'Wachtrij afname',
          'Wachtrij terug',
          'Bedrijventerrein'
        ],
        ...bkAllRows().map(r => [
          r.b,
          wn(r.w),
          r.g,
          BKO.find(o => o.id === r.sc.best).n,
          ...BKO.map(o => r.sc[o.id].s),
          r.ow ?? '',
          r.gas ? nf(r.gas / 1e6, 2) : '',
          r.hh ?? '',
          nf(r.pk, 2),
          nf(r.zon, 1),
          nf(r.groot, 1),
          nf(r.pa, 2),
          nf(r.pi, 2),
          r.af >= 0 ? CAPS[r.af] : '',
          r.op >= 0 ? CAPS[r.op] : '',
          r.ib.join(', ')
        ])
      ]);
    renderBkSum();
    renderBkTab();
  }
  M13.render();
}
