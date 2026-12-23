/* ---------- Woningbouwplannen (#woningbouw) ---------- */

let WB = null,
  M10 = null,
  woInit = false,
  woLay = 'sig',
  woKW = 2,
  woGem = '',
  woSort = { k: 'netto', d: -1 },
  woShow = false;
const PSL = ['sociale huur', 'middenhuur', 'betaalbare koop', 'dure huur', 'dure koop', 'onbekend'],
  PSC = ['#2a7f62', '#58a58a', '#9fd0bd', '#c08a00', '#e0b84a', 'var(--nodata)'];
const LVL = { plan: 'plangrens bekend', buurt: 'buurt, benaderd via de naam', wijk: 'wijk, benaderd via de naam', gemeente: 'alleen de gemeente bekend' };
const WSL = [
  ['geen bijzonder signaal', 'var(--goed2)'],
  ['aandacht', 'var(--midden)'],
  ['vroeg afstemmen met de netbeheerder', 'var(--stop)']
];
async function loadWB() {
  if (WB) return WB;
  WB = await haalJson('woningbouw');
  WB.t.forEach(t => {
    if (!t.p) return;
    if (t.lv !== 'plan') {
      const [x, y] = t.c;
      t.zp = `M${x - 700} ${y - 700}l1400 0 0 1400 -1400 0z`;
      return;
    }
    const n = t.p.match(/-?\d+/g).map(Number);
    let x = n[0],
      y = n[1],
      x0 = x,
      y0 = y,
      x1 = x,
      y1 = y,
      i = 2;
    for (const m of t.p.matchAll(/M(-?\d+) (-?\d+)l([^Mz]*)/g)) {
      x = +m[1];
      y = +m[2];
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
      const d = m[3].trim().split(/\s+/).map(Number);
      for (i = 0; i < d.length; i += 2) {
        x += d[i];
        y += d[i + 1];
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
    }
    const pd = Math.max(250, x1 - x0 + y1 - y0);
    t.zp = `M${x0 - pd} ${y0 - pd}l${x1 - x0 + 2 * pd} 0 0 ${y1 - y0 + 2 * pd} ${-(x1 - x0 + 2 * pd)} 0z`;
  });
  return WB;
}
function wbNet(t) {
  if (t.wk) {
    const n = N?.w?.[t.wk],
      a = D.areas.find(a => a.n === 'wijk' && a.g + '|' + a.w === t.wk),
      vg = n?.vg,
      vv = vg ? N.vg[vg] : null;
    return { bs: [], m: { k: t.wk }, wk: t.wk, vg, vv, af: n?.af ?? (vv ? vv.af : -1), paf: a?.s?.piek_afname_MW || 0, hh: a?.r?.hh || 0 };
  }
  if (!t.b) return null;
  const bs = t.b.map(([k, w, sh]) => ({ k, w, sh, e: D.buurten.find(b => b[0] + '|' + b[1] + '|' + b[2] === k), n: N?.b?.[k] }));
  const m = bs[0];
  const vg = m.n?.vg,
    vv = vg ? N.vg[vg] : null;
  return { bs, m, vg, vv, af: m.n?.af ?? (vv ? vv.af : -1), paf: bs.reduce((a, b) => a + (b.e?.[6] || 0), 0), hh: bs.reduce((a, b) => a + (b.e?.[9] || 0), 0) };
}
function wbSig(t) {
  const x = wbNet(t);
  if (!x) return null;
  const ex = (Math.max(0, t.netto) * woKW) / 1000,
    rel = x.paf > 0 ? ex / x.paf : null,
    kr = x.af >= 2,
    gr = ex >= 1 || (rel != null && rel >= 0.25);
  return { x, ex, rel, kr, gr, lv: (kr ? 1 : 0) + (gr ? 1 : 0) };
}
function wbFill(t) {
  if (!t.s) return 'var(--nodata)';
  const C = CAPC;
  if (woLay === 'sig') return WSL[t.s.lv][1];
  if (woLay === 'af') return t.s.x.af >= 0 ? C[t.s.x.af] : 'var(--nodata)';
  if (woLay === 'hz') return t.hz === 'Hard' ? 'var(--goed)' : 'var(--midden)';
  return mix(colorOf('--panel'), colorOf('--ruimte'), 0.2 + 0.8 * Math.min(1, Math.sqrt(Math.max(0, t.netto) / 1000)));
}
function wbOverlay() {
  if (!WB) return '';
  return `<g pointer-events="none">${WB.t
    .filter(t => t.p)
    .map(t =>
      t.lv !== 'plan'
        ? `<path d="${t.p}" fill="var(--plan)" fill-opacity=".7" stroke="var(--ink)" stroke-width="1.2" stroke-dasharray="4 3" vector-effect="non-scaling-stroke"/>`
        : `<path d="${t.p}" fill="var(--plan)" stroke="var(--plan)" stroke-width="5" stroke-linejoin="round" paint-order="stroke" style="filter:drop-shadow(0 0 .8px var(--ink))" vector-effect="non-scaling-stroke"/>`
    )
    .join('')}</g>`;
}
function m10custom() {
  const C = CAPC;
  const legend =
    woLay === 'sig'
      ? '<div style="color:var(--ink);font-weight:600;width:100%">Netsignaal</div>' + WSL.map(([l, c]) => `<div><i style="background:${c}"></i>${l}</div>`).join('')
      : woLay === 'af'
        ? '<div style="color:var(--ink);font-weight:600;width:100%">Capaciteitskaart, afname (buurt of voedingsgebied)</div>' +
          C.map((c, i) => `<div><i style="background:${c};outline:1px solid var(--rule)"></i>${CAPL[i]}</div>`).join('')
        : woLay === 'hz'
          ? '<div style="color:var(--ink);font-weight:600;width:100%">Planologische status</div><div><i style="background:var(--goed)"></i>hard (vastgesteld door de raad)</div><div><i style="background:var(--midden)"></i>zacht</div>'
          : '<div style="color:var(--ink);font-weight:600;width:100%">Netto woningen in het plan</div>' +
            [25, 250, 1000]
              .map(
                v =>
                  `<div><i style="background:${mix(colorOf('--panel'), colorOf('--ruimte'), 0.2 + 0.8 * Math.min(1, Math.sqrt(v / 1000)))}"></i>${v < 100 ? 'tot 100' : v < 500 ? '100–500' : '500 of meer'}</div>`
              )
              .join('');
  const L = WB.t.filter(t => t.p && (!woGem || t.gem === woGem)).sort((a, b) => (a.lv === 'plan') - (b.lv === 'plan') || b.netto - a.netto);
  return {
    items: L.map(t => ({ k: t.id, p: t.p, zp: t.zp, t, name: t.n })),
    color: it => wbFill(it.t),
    legend:
      legend +
      '<div style="width:100%;height:0"></div><div>stippelrand: geen plangrens, geplaatst in het midden van de buurt of wijk uit de plannaam (grootte = aantal woningen) · zoom in voor de precieze omtrek</div>'
  };
}
function wbInfo(it) {
  if (!it) return '<p class="mute">Wijs een woningbouwplan aan. Klik om het vast te zetten.</p>';
  const t = it.t || it,
    S = t.s,
    row = (a, b) => `<tr><td class="l">${a}</td><td>${b}</td></tr>`;
  const ps = t.ps.reduce((a, v) => a + v, 0) || 1,
    fas = ['2026–2030', '2031–2035', '2036–2040', '2041–2045']
      .map((l, i) => (t.f[i] ? `${l}: ${nf(t.f[i])}` : ''))
      .filter(Boolean)
      .join(' · ');
  return `<h3>${esc(t.n)}</h3><p class="mute sm">${esc(t.gem)} · ${t.hz === 'Hard' ? 'hard' : 'zacht'} plan${t.st && t.st !== 'Onbekend' ? ' (status ' + esc(t.st) + ')' : ''}${t.ha ? ' · ca. ' + nf(t.ha, 1) + ' ha' : ''}</p>
   ${S ? `<p style="margin-top:8px"><b>Netsignaal:</b> <span class="chip" style="--c:${WSL[S.lv][1]}">${WSL[S.lv][0]}</span></p>` : '<p style="margin-top:8px" class="mute">Alleen de gemeente is bekend: geen koppeling met het net.</p>'}
   <p class="sm mute">Locatie: ${LVL[t.lv] || '–'}</p>
   ${fas ? `<p class="sm" style="margin-top:6px"><b>Fasering (bruto):</b> ${fas}</p>` : ''}<table style="margin-top:8px"><tbody>
   ${row('Woningen netto', `${nf(t.netto)}${t.sloop ? ` (bruto ${nf(t.bruto)}, sloop ${nf(t.sloop)})` : ''}`)}
   ${row('Eengezins / meergezins', `${nf(t.eg)} / ${nf(t.mg)}${t.tonb ? ` (${nf(t.tonb)} onbekend)` : ''}`)}${t.oud ? row('Geschikt voor ouderen', nf(t.oud)) : ''}${t.tijd ? row('Tijdelijk', nf(t.tijd)) : ''}
   ${S ? row('Extra piek (aanname)', `${nf(S.ex, 2)} MW${S.rel != null ? ` (${nf(S.rel * 100)}% van de huidige piek)` : ''}`) + row(S.x.wk ? 'Piek afname wijk nu' : 'Piek afname buurt nu', `${nf(S.x.paf, 2)} MW`) + row('Wachtrij afname', S.x.af >= 0 ? capChip(S.x.af) : '–') + row('Voedingsgebied', S.x.vg ? `<button class="lnk" data-vg="${esc(S.x.vg)}">${esc(vgN(S.x.vg))}</button>` : '–') : ''}
   </tbody></table>
   <div class="sm mute" style="margin-top:8px">Prijssegmenten</div><div class="obar2" style="margin-top:4px">${t.ps.map((v, i) => (v ? `<span style="flex:${v}" title="${PSL[i]}: ${nf(v)}"><i style="width:100%;background:${PSC[i]}"></i></span>` : '')).join('')}</div>
   <p class="sm mute" style="margin-top:4px">${t.ps
     .map((v, i) => (v ? `${PSL[i]} ${nf((v / ps) * 100)}%` : ''))
     .filter(Boolean)
     .join(' · ')}</p>
   ${S ? `<p class="sm mute" style="margin-top:6px">Energie en wachtrij gelden voor ${S.x.wk ? 'de wijk ' + esc(wn(S.x.wk.split('|')[1])) : (S.x.bs.length > 1 ? 'de buurten ' : 'de buurt ') + S.x.bs.map(b => esc(b.k.split('|')[2])).join(', ')}.${t.lv !== 'plan' ? ' De plek op de kaart is het midden van dat gebied, niet de echte locatie.' : ''}</p><button class="pri" style="margin-top:10px" data-go="${esc(S.x.m.k)}">${S.x.wk ? 'Open wijkprofiel' : 'Open buurtprofiel'}</button>` : ''}`;
}
function wbRows() {
  return WB.t
    .filter(t => !woGem || t.gem === woGem)
    .map(t => ({
      t,
      naam: t.n,
      gem: t.gem,
      lvs: { plan: 'plangrens', buurt: 'buurt', wijk: 'wijk', gemeente: 'gemeente' }[t.lv] || '',
      netto: t.netto,
      f1: t.f[0],
      hz: t.hz,
      bet: (() => {
        const k = t.ps.slice(0, 5).reduce((a, v) => a + v, 0);
        return k > 0 ? ((t.ps[0] + t.ps[1] + t.ps[2]) / k) * 100 : -1;
      })(),
      af: t.s ? t.s.x.af : -1,
      ex: t.s ? t.s.ex : -1,
      paf: t.s ? t.s.x.paf : -1,
      sig: t.s ? t.s.lv : -1
    }));
}
function renderWbTable() {
  const rows = wbRows();
  rows.sort((a, b) => {
    const u = a[woSort.k],
      v = b[woSort.k];
    return typeof u === 'string' ? woSort.d * u.localeCompare(v, 'nl') : woSort.d * (u - v);
  });
  const C = [
    ['naam', 'Plan'],
    ['gem', 'Gemeente'],
    ['lvs', 'Locatie'],
    ['netto', 'Woningen netto'],
    ['f1', 'Bruto 2026–2030'],
    ['hz', 'Status'],
    ['bet', 'Betaalbaar %'],
    ['af', 'Wachtrij afname'],
    ['ex', 'Extra piek MW'],
    ['paf', 'Piek buurt MW'],
    ['sig', 'Netsignaal']
  ];
  $('wb-tab').innerHTML =
    `<thead><tr>${C.map(c => `<th data-k="${c[0]}" class="${['naam', 'gem', 'hz', 'lvs'].includes(c[0]) ? 'l' : ''}" ${c[0] === woSort.k ? `aria-sort="${woSort.d < 0 ? 'descending' : 'ascending'}"` : ''}>${c[1]}${c[0] === woSort.k ? (woSort.d < 0 ? ' ↓' : ' ↑') : ''}</th>`).join('')}</tr></thead><tbody>` +
    rows
      .map(
        r =>
          `<tr class="${r.t.p ? 'click' : ''}" data-id="${esc(r.t.id)}"><td class="l">${esc(r.naam)}</td><td class="l">${esc(r.gem)}</td><td class="l">${esc(r.lvs)}</td><td>${nf(r.netto)}</td><td>${nf(r.f1)}</td><td class="l">${r.hz === 'Hard' ? 'hard' : 'zacht'}</td><td>${r.bet >= 0 ? nf(r.bet) : '–'}</td><td>${r.t.s ? capChip(r.af) : '<span class="sm mute">alleen gemeente</span>'}</td><td>${r.t.s ? nf(r.ex, 2) : '–'}</td><td>${r.t.s ? nf(r.paf, 2) : '–'}</td><td>${r.t.s ? `<span class="chip" style="background:${WSL[r.sig][1]};color:#fff;white-space:nowrap">${['geen', 'aandacht', 'afstemmen'][r.sig]}</span>` : '–'}</td></tr>`
      )
      .join('') +
    '</tbody>';
}
function wbVG() {
  const A = {};
  WB.t.forEach(t => {
    if (!t.s) return;
    (t.wk ? [[t.wk, 1]] : t.b).forEach(([k, w]) => {
      const vg = t.wk ? N.w[k]?.vg : N.b[k]?.vg;
      if (!vg) return;
      const a = (A[vg] ??= { vg, n: 0, f1: 0, pl: new Set() });
      a.n += t.netto * w;
      a.f1 += t.f[0] * w;
      a.pl.add(t.id);
    });
  });
  return Object.values(A)
    .map(a => {
      const v = N.vg[a.vg],
        y = v?.yr,
        i = y ? y.j.indexOf(2030) : -1;
      return {
        ...a,
        np: a.pl.size,
        ex: (a.n * woKW) / 1000,
        ex1: (a.f1 * woKW) / 1000,
        af: v?.af ?? -1,
        waf: v?.cap?.waf,
        r30: i >= 0 && y.aaf[i] != null && y.baf[i] != null ? y.aaf[i] - y.baf[i] : null
      };
    })
    .sort((a, b) => b.ex - a.ex);
}
function renderWbVG() {
  const R = wbVG();
  $('wb-vg').innerHTML =
    '<thead><tr><th class="l">Voedingsgebied</th><th>Plannen</th><th>Woningen netto</th><th>Bruto 2026–2030</th><th>Extra piek MW</th><th>Wachtrij afname</th><th>Wachtrij afname MW</th><th>Ruimte afname 2030 MW</th></tr></thead><tbody>' +
    R.map(
      r =>
        `<tr class="click" data-vg="${esc(r.vg)}"><td class="l">${esc(vgN(r.vg))}</td><td>${nf(r.np)}</td><td>${nf(r.n)}</td><td>${nf(r.f1)}</td><td>${nf(r.ex, 1)}</td><td>${capChip(r.af)}</td><td>${nf(r.waf, 1)}</td><td style="${r.r30 != null && r.r30 < r.ex ? 'color:var(--af);font-weight:600' : ''}">${nf(r.r30, 1)}</td></tr>`
    ).join('') +
    '</tbody>';
}
function renderWbSum() {
  const T = WB.t.filter(t => !woGem || t.gem === woGem),
    L = T.filter(t => t.s),
    sum = (a, f) => a.reduce((s, t) => s + f(t), 0),
    n = sum(T, t => t.netto),
    hard = sum(
      T.filter(t => t.hz === 'Hard'),
      t => t.netto
    ),
    kr = sum(
      L.filter(t => t.s.kr),
      t => t.netto
    );
  const K = (v, l) => `<div class="kpi"><b>${v}</b><span>${l}</span></div>`;
  $('wb-kpi').innerHTML =
    K(
      nf(T.length),
      `plannen${woGem ? ' in ' + esc(woGem) : ''}: ${nf(T.filter(t => t.lv === 'plan').length)} met plangrens, ${nf(T.filter(t => t.lv === 'buurt' || t.lv === 'wijk').length)} benaderd`
    ) +
    K(nf(n), 'woningen netto') +
    K(nf(sum(T, t => t.f[0])), 'gepland 2026–2030 (bruto)') +
    K(nf(n ? (hard / n) * 100 : 0) + '%', 'in harde plannen') +
    K(nf(kr), 'woningen in een buurt met wachtrij voor afname') +
    K(
      nf(
        sum(L, t => t.s.ex),
        1
      ) + ' MW',
      `extra piek op de kaart (${woKW} kW per woning)`
    );
  $('wb-exp').innerHTML = [
    [
      'Krapte voor afname',
      'Heeft de buurt van het plan op de Capaciteitskaart de kleur "in onderzoek" of "tekort" voor afname (de kleur van de meeste postcodes, anders die van het voedingsgebied)? Dan zit het net hier al vol voor nieuwe grote afnemers.'
    ],
    [
      'Omvang van het plan',
      'Is de extra piek van het plan (netto woningen × de aanname per woning) 1 MW of meer, of minstens een kwart van de huidige piekafname van de buurt? Dan vraagt het plan merkbaar meer van het net.'
    ],
    [
      'Netsignaal',
      'Geen van beide: geen bijzonder signaal. Eén van de twee: aandacht. Beide: vroeg afstemmen met de netbeheerder, bijvoorbeeld over ruimte voor transformatorstations en de planning van verzwaring.'
    ]
  ]
    .map(
      ([l, u], i) =>
        `<div class="oex"><div><b>${esc(l)}</b><p class="sm mute">${esc(u)}</p></div><div class="oexb">${i === 2 ? WSL.map(([a, c]) => `<span class="chip" style="--c:${c};margin:2px">${a}</span>`).join('') : ''}</div></div>`
    )
    .join('');
}
function wbRefresh() {
  WB.t.forEach(t => (t.s = wbSig(t)));
  renderWbSum();
  renderWbTable();
  renderWbVG();
  M10?.render();
  const lk = $('m10info');
  if (lk && !lk.querySelector('h3')) lk.innerHTML = wbInfo(null);
}
async function renderWoningbouw() {
  if (!N) return;
  if (!woInit) {
    woInit = true;
    try {
      await loadWB();
    } catch (e) {
      console.error(e);
      return;
    }
    WB.t.forEach(t => (t.s = wbSig(t)));
    $('wb-note').textContent =
      `Plannen: Nationale Woningbouwkaart, peilmoment ${WB.peil.toLowerCase()} (Landelijke Monitor Voortgang Woningbouw, verwerkt door ABF Research in opdracht van BZK). Plannen met een plangrens staan met hun omtrek op de kaart. Plannen zonder plangrens zijn via de plannaam aan een buurt of wijk gekoppeld en staan als cirkel met stippelrand in het midden daarvan; lukt dat niet, dan staan ze alleen in de tabel. Vertrouwelijke plannen ontbreken. Energie en wachtrij horen bij de CBS-buurt waarin het plan ligt.`;
    $('wb-gem').innerHTML =
      '<option value="">Alle Drentse gemeenten</option>' +
      [...new Set(D.areas.filter(a => a.n === 'gemeente').map(a => a.g))]
        .sort((a, b) => a.localeCompare(b, 'nl'))
        .map(g => `<option>${esc(g)}</option>`)
        .join('');
    M10 = makeMap('m10', {
      lvl: () => 'wb',
      hi: () => null,
      custom: m10custom,
      under: () =>
        `<g pointer-events="none">${Object.values(G.g)
          .map(p => `<path d="${p}" fill="var(--card)" stroke="none"/>`)
          .join('')}${Object.values(G.b)
          .map(p => `<path d="${p}" fill="none" stroke="var(--rule)" stroke-width=".6" vector-effect="non-scaling-stroke"/>`)
          .join('')}</g>`,
      pst: (it, f) =>
        it.t.lv !== 'plan'
          ? `stroke="var(--ink)" stroke-width="1.4" stroke-dasharray="4 3" fill-opacity=".8"`
          : `stroke="${f === 'var(--nodata)' ? 'var(--mute)' : f}" stroke-width="7" stroke-linejoin="round" paint-order="stroke" style="filter:drop-shadow(0 0 .6px var(--ink))"`,
      leg: 'm10leg',
      hover: it => {
        if (it) $('m10info').innerHTML = wbInfo(it);
      },
      click: it => {
        $('m10info').innerHTML = wbInfo(it);
      },
      unlock: () => {
        $('m10info').innerHTML = wbInfo(null);
      }
    });
    $('wb-lay').onclick = e => {
      const b = e.target.closest('button');
      if (!b) return;
      woLay = b.dataset.v;
      $$('#wb-lay button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      M10.render();
    };
    $('wb-kw').onclick = e => {
      const b = e.target.closest('button');
      if (!b) return;
      woKW = +b.dataset.v;
      $$('#wb-kw button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      wbRefresh();
    };
    $('wb-gem').value = woGem;
    $('wb-gem').onchange = e => {
      woGem = e.target.value;
      M10.unlock();
      wbRefresh();
      if (woGem && G.g[woGem]) M10.zoomTo(G.g[woGem]);
      else M10.reset();
    };
    $('wb-tab').onclick = e => {
      const th = e.target.closest('th');
      if (th) {
        const k = th.dataset.k;
        woSort.d = k === woSort.k ? -woSort.d : ['naam', 'gem', 'hz', 'lvs'].includes(k) ? 1 : -1;
        woSort.k = k;
        renderWbTable();
        return;
      }
      const tr = e.target.closest('tr[data-id]');
      if (tr) {
        const t = WB.t.find(x => x.id === tr.dataset.id);
        if (t?.p) {
          M10.lockBy(t.id);
          $('m10').scrollIntoView({ behavior: 'smooth', block: 'center' });
        } else if (t) {
          $('m10info').innerHTML = wbInfo(t);
        }
      }
    };
    $('wb-vg').onclick = e => {
      const tr = e.target.closest('tr[data-vg]');
      if (tr) {
        location.hash = '#net';
        setTimeout(() => pickVG(tr.dataset.vg, true), 300);
      }
    };
    $('cp-wb').onclick = () =>
      copy($('cp-wb'), [
        [
          'Plan',
          'Gemeente',
          'Status',
          'Hard of zacht',
          'Netto',
          'Bruto',
          'Sloop',
          '2026-2030',
          '2031-2035',
          '2036-2040',
          '2041-2045',
          'Eengezins',
          'Meergezins',
          'Sociale huur',
          'Middenhuur',
          'Betaalbare koop',
          'Dure huur',
          'Dure koop',
          'Prijs onbekend',
          'Locatie',
          'Buurt of wijk',
          'Wachtrij afname',
          'Piek afname buurt MW',
          `Extra piek MW (${woKW} kW/woning)`,
          'Netsignaal',
          'Voedingsgebied'
        ],
        ...wbRows().map(({ t }) => [
          t.n,
          t.gem,
          t.st,
          t.hz,
          t.netto,
          t.bruto,
          t.sloop,
          ...t.f,
          t.eg,
          t.mg,
          ...t.ps,
          t.lv,
          t.s ? (t.s.x.wk ? t.s.x.wk.split('|')[1] : t.s.x.m.k.split('|')[2]) : '',
          t.s && t.s.x.af >= 0 ? CAPS[t.s.x.af] : '',
          t.s ? nf(t.s.x.paf, 2) : '',
          t.s ? nf(t.s.ex, 2) : '',
          t.s ? WSL[t.s.lv][0] : 'alleen gemeente',
          t.s?.x.vg ? vgN(t.s.x.vg) : ''
        ])
      ]);
    $('m10info').addEventListener('click', e => {
      const v = e.target.closest('[data-vg]');
      if (v) {
        location.hash = '#net';
        setTimeout(() => pickVG(v.dataset.vg, true), 300);
      }
    });
    renderWbSum();
    renderWbTable();
    renderWbVG();
  }
  if ($('wb-gem').value !== woGem) {
    $('wb-gem').value = woGem;
    wbRefresh();
    if (woGem && G.g[woGem]) M10.zoomTo(G.g[woGem]);
    else M10.reset();
  }
  M10.render();
  redraw();
}
