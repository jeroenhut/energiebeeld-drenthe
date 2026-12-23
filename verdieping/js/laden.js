/* ---------- Laden logistiek (#laden) ---------- */

let LG = null,
  M12 = null,
  laInit = false,
  laSc = '30',
  laLd = 'o',
  laLay = 'pk',
  laGem = '',
  laSort = { k: 'pk', d: -1 },
  laAll = false,
  laIt = null,
  laIB = {};
const LAK = { t: { kwh: 289.5, dep: 0.792 }, b: { kwh: 23.3, dep: 0.594 }, sh: { 30: [0.146, 0.24], 100: [1, 1] }, hr: { o: 6, s: 12 } };
async function loadLG() {
  if (LG) return LG;
  LG = await haalJson('logistiek');
  return LG;
}
const laTr = v => (v ? v[1] + v[2] || v[0] * 0.95 : 0);
function laCalc(v) {
  if (!v) return null;
  const [st, sb] = LAK.sh[laSc],
    nt = laTr(v),
    nb = v[3] || 0,
    e = nt * st * LAK.t.kwh * LAK.t.dep + nb * sb * LAK.b.kwh * LAK.b.dep;
  return { nt, nb, e: e / 1000, pk: e / LAK.hr[laLd] / 1000 };
}
function laBuurt(k) {
  const v = LG.b[k] || [0, 0, 0, 0],
    c = laCalc(v),
    [g, w, b] = k.split('|'),
    row = D.buurten.find(x => x[0] === g && x[1] === w && x[2] === b),
    vr = VR?.b[k],
    n = N?.b[k];
  const zon = vr ? (vr.kwp || 0) / 1000 + (vr.za || 0) : null;
  return { k, g, w, b, v, c, now: row ? row[6] : null, rel: c && row && row[6] > 0 ? (c.pk / row[6]) * 100 : null, af: n ? n.af : -1, zon, ib: laIB[k] || [] };
}
function laDCin(k) {
  const p = G.b[k];
  if (!p) return [];
  const [x0, y0, x1, y1] = bb(p);
  return LG.dc.filter(d => d[0] >= x0 && d[0] <= x1 && d[1] >= y0 && d[1] <= y1 && ptIn(d[0], d[1], p));
}
function ptIn(x, y, p) {
  let inside = false;
  for (const part of p.match(/M[^M]*/g) || []) {
    const n = part.match(/-?\d+/g).map(Number);
    let px = n[0],
      py = n[1];
    const pts = [[px, py]];
    for (let i = 2; i + 1 < n.length; i += 2) {
      px += n[i];
      py += n[i + 1];
      pts.push([px, py]);
    }
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i],
        [xj, yj] = pts[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
  }
  return inside;
}
function laInfo(it) {
  if (!it) return '<p class="mute">Wijs een buurt aan. Klik om hem vast te zetten.</p>';
  const r = laBuurt(it.k),
    c = r.c,
    dcs = laDCin(it.k),
    m2 = dcs.reduce((s, d) => s + d[2], 0);
  return `<h3>${esc(r.b)}</h3><p class="mute sm">${esc(wn(r.w))}, ${esc(r.g)}</p><table style="margin-top:10px"><tbody>
  <tr><td class="l">Vrachtauto's en trekkers</td><td>${c ? nf(c.nt) : '–'}</td></tr><tr><td class="l">Bestelauto's van bedrijven</td><td>${c ? nf(c.nb) : '–'}</td></tr>
  <tr><td class="l">Laadvraag per werkdag</td><td>${c ? nf(c.e, 1) + ' MWh' : '–'}</td></tr><tr><td class="l">Extra piek</td><td><b>${c ? nf(c.pk, 2) + ' MW' : '–'}</b></td></tr>
  <tr><td class="l">Huidige piek afname buurt</td><td>${nf(r.now, 2)} MW</td></tr><tr><td class="l">Zon in de buurt</td><td>${r.zon != null ? nf(r.zon, 1) + ' MWp' : '–'}</td></tr>
  <tr><td class="l">Distributiecentra</td><td>${dcs.length ? nf(dcs.length) + ' · ' + nf(m2 / 1e4, 1) + ' ha' : 'geen'}</td></tr></tbody></table>
  ${r.ib.length ? `<p class="sm" style="margin-top:8px">Bedrijventerrein: ${r.ib.map(esc).join(', ')}</p>` : ''}${N ? netLine(N.b[it.k]) : ''}
  <p class="sm mute" style="margin-top:6px">${laSc === '30' ? '2030, middenscenario ElaadNL' : 'Alle voertuigen elektrisch'} · ${laLd === 'o' ? 'ongestuurd laden' : 'slim laden over 12 uur'}</p>
  <button class="pri" style="margin-top:10px" data-go="${esc(r.g + '|' + r.w + '|' + r.b)}">Open buurtprofiel</button>`;
}
function laVal(k) {
  const r = laBuurt(k);
  return laLay === 'pk' ? r.c?.pk : laLay === 'rel' ? r.rel : laLay === 'vr' ? r.c?.nt : laLay === 'be' ? r.c?.nb : r.af;
}
function m12custom() {
  const items = Object.keys(G.b).map(k => ({ k, p: G.b[k], b: true }));
  let color, legend;
  if (laLay === 'af') {
    color = it => {
      const v = laVal(it.k);
      return v >= 0 ? CAPC[v] : 'var(--nodata)';
    };
    legend =
      `<div style="color:var(--ink);font-weight:600;width:100%">Capaciteitskaart, afname</div>` +
      CAPS.map((c, i) => `<div><i style="background:${CAPC[i]}"></i>${c}</div>`).join('');
  } else {
    const fix = { pk: [0.1, 0.25, 0.5, 1], rel: [5, 10, 25, 50], vr: [5, 15, 40, 100], be: [20, 50, 100, 200] }[laLay],
      u = { pk: ' MW', rel: '%', vr: '', be: '' }[laLay],
      d = laLay === 'pk' ? 2 : 0,
      R = ramp('af');
    color = it => {
      const x = laVal(it.k);
      if (x == null) return 'var(--nodata)';
      let i = 0;
      while (i < 4 && x > fix[i]) i++;
      return R[i];
    };
    legend =
      `<div style="color:var(--ink);font-weight:600;width:100%">${{ pk: 'Extra piek door laden (MW)', rel: 'Extra piek als % van de huidige piek afname', vr: "Vrachtauto's en trekkers (CBS 2024)", be: "Bestelauto's van bedrijven (CBS 2024)" }[laLay]}</div>` +
      R.map(
        (c, i) =>
          `<div><i style="background:${c}"></i>${i === 0 ? 'tot ' + nf(fix[0], d) + u : i === 4 ? 'vanaf ' + nf(fix[3], d) + u : nf(fix[i - 1], d) + ' – ' + nf(fix[i], d) + u}</div>`
      ).join('') +
      '<div><i style="background:var(--nodata)"></i>geen gegevens</div>';
  }
  legend +=
    ($('la-dc').checked ? '<div><i style="background:var(--ernst);border-radius:50%"></i>distributiecentrum (grootte = oppervlak)</div>' : '') +
    ($('la-cp').checked ? '<div><i style="background:var(--laad1)"></i>snellader van 50 tot 150 kW</div><div><i style="background:var(--laad2)"></i>snellader vanaf 150 kW</div>' : '') +
    ($('la-wg').checked ? '<div><i style="background:var(--mute);height:4px"></i>hoofdweg (dikte = motorvoertuigen per dag)</div>' : '');
  return { items, color, legend };
}
function laExtra() {
  let s = '';
  if ($('la-wg').checked)
    s += `<g pointer-events="none">${LG.wg.map(([n, f, p]) => `<path d="${p}" fill="none" stroke="var(--mute)" stroke-opacity=".75" stroke-width="${Math.max(1, Math.min(6, f / 8000))}" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`).join('')}</g>`;
  if ($('la-dc').checked)
    s += `<g>${LG.dc.map(d => `<circle cx="${d[0]}" cy="${d[1]}" r="${30 + Math.sqrt(d[2]) / 3}" fill="var(--ernst)" fill-opacity=".85" stroke="var(--op)" stroke-width=".8" vector-effect="non-scaling-stroke"><title>${esc((d[3] === 't' ? 'Transport en logistiek' : d[3] === 'h' ? 'Groothandel, im- en export' : 'Logistiek als nevenactiviteit') + ' · ' + nf(d[2]) + ' m²' + (d[4] ? ' · bouwjaar ' + d[4] : '') + (d[5] ? ' · ' + d[5] : ''))}</title></circle>`).join('')}</g>`;
  if ($('la-cp').checked)
    s += `<g>${LG.cp.map(c => `<rect x="${c[0] - 28}" y="${c[1] - 28}" width="56" height="56" transform="rotate(45 ${c[0]} ${c[1]})" fill="${c[2] >= 150 ? 'var(--laad2)' : 'var(--laad1)'}" stroke="var(--op)" stroke-width=".8" vector-effect="non-scaling-stroke"><title>${esc(c[4] + ' · tot ' + nf(c[2]) + ' kW · ' + nf(c[3]) + ' laadpunten')}</title></rect>`).join('')}</g>`;
  return s;
}
function laRows() {
  return Object.keys(LG.b)
    .filter(k => !laGem || k.startsWith(laGem + '|'))
    .map(laBuurt)
    .filter(r => r.c && r.c.nt + r.c.nb > 0);
}
function renderLaTab() {
  const C = [
    ['b', 'Buurt'],
    ['g', 'Gemeente'],
    ['nt', 'Vracht'],
    ['nb', 'Bestel'],
    ['e', 'MWh/werkdag'],
    ['pk', 'Extra piek MW'],
    ['now', 'Piek nu MW'],
    ['rel', 'Extra t.o.v. nu'],
    ['af', 'Wachtrij afname'],
    ['zon', 'Zon MWp'],
    ['ib', 'Bedrijventerrein']
  ];
  const get = (r, k) => (k === 'nt' || k === 'nb' || k === 'e' || k === 'pk' ? r.c[k] : k === 'ib' ? r.ib.join(', ') : r[k]);
  let R = laRows().sort((a, b) => {
    const x = get(a, laSort.k),
      y = get(b, laSort.k);
    return (typeof x === 'string' ? String(x).localeCompare(y, 'nl') : (x ?? -1e9) - (y ?? -1e9)) * laSort.d;
  });
  const all = R.length;
  if (!laAll) R = R.slice(0, 40);
  $('la-tab').innerHTML =
    `<thead><tr>${C.map(c => `<th data-k="${c[0]}" class="${['b', 'g', 'ib'].includes(c[0]) ? 'l' : ''}">${c[1]}${c[0] === laSort.k ? (laSort.d < 0 ? ' ↓' : ' ↑') : ''}</th>`).join('')}</tr></thead><tbody>` +
    R.map(
      r =>
        `<tr class="click" data-k="${esc(r.k)}"><td class="l">${esc(r.b)}</td><td class="l">${esc(r.g)}</td><td>${nf(r.c.nt)}</td><td>${nf(r.c.nb)}</td><td>${nf(r.c.e, 1)}</td><td><b>${nf(r.c.pk, 2)}</b></td><td>${nf(r.now, 2)}</td><td>${r.rel != null ? nf(r.rel) + '%' : '–'}</td><td>${capChip(r.af)}</td><td>${nf(r.zon, 1)}</td><td class="l sm">${esc(r.ib.join(', '))}</td></tr>`
    ).join('') +
    '</tbody>' +
    (all > R.length ? `<tbody><tr><td colspan="11" class="l"><button id="la-more">Toon alle ${nf(all)} buurten</button></td></tr></tbody>` : '');
}
function renderLaSum() {
  const T = LG.tot,
    g = laCalc([T[0], T[1], T[2], T[3]]),
    R = laRows(),
    kr = R.filter(r => r.af >= 2),
    pkk = kr.reduce((s, r) => s + r.c.pk, 0),
    pka = R.reduce((s, r) => s + r.c.pk, 0),
    gv = laGem ? LG.g[laGem] : null,
    c = gv ? laCalc(gv) : g;
  const K = (v, l) => `<div class="kpi"><b>${v}</b><span>${l}</span></div>`;
  $('la-kpi').innerHTML =
    K(nf(c.nt), `vrachtauto's en trekkers van bedrijven${laGem ? ' in ' + esc(laGem) : ' in Drenthe'} (CBS 2024)`) +
    K(nf(c.nb), "bestelauto's van bedrijven") +
    K(nf(c.e, 0) + ' MWh', 'laadvraag per werkdag op de stalling') +
    K(nf(c.pk, 0) + ' MW', 'extra piek, opgeteld per buurt') +
    K(nf(pka ? (pkk / pka) * 100 : 0) + '%', 'daarvan in buurten met een wachtrij voor afname (in onderzoek of tekort)') +
    K(nf(LG.cp.length), 'snellaadlocaties ≥ 50 kW in en rond Drenthe (NDW)');
  $('la-exp').innerHTML = [
    [
      'Waar staan de voertuigen?',
      "CBS, Rustplaatsen bedrijfsvoertuigen 2024: het aantal vrachtauto's, trekkers voor oplegger en bestelauto's van bedrijven per buurt, op de plek waar ze meestal stilstaan. Kleine aantallen geeft het CBS als klasse (bijvoorbeeld 1 tot 11); daarvan nemen we het midden. Buurtcodes van 2024 zijn gekoppeld aan de buurten van 2025 op naam en volgorde: " +
        nf(100 - (LG.lost[0] / LG.tot[0]) * 100) +
        "% van de vrachtauto's en " +
        nf(100 - (LG.lost[3] / LG.tot[3]) * 100) +
        "% van de bestelauto's staat op buurtniveau, de rest telt alleen mee voor wijk en gemeente."
    ],
    [
      'Hoeveel stroom?',
      "ElaadNL Outlook Logistiek (2025): een elektrische truck laadt gemiddeld 289,5 kWh per werkdag (68.698 km per jaar, 1,1 kWh/km), een bestelauto 23,3 kWh. Op de eigen stalling: 79,2% van de truckvraag en 59,4% van de bestelvraag (depot plus thuislaadpunt); de rest wordt onderweg of publiek geladen. Aandeel elektrisch in 2030 (middenscenario): trucks 14,6%, bestelauto's 24%."
    ],
    [
      'Welke piek?',
      'Ongestuurd: de stallingvraag valt vooral tussen 16 en 21 uur (ElaadNL, figuur 10); we rekenen met de dagvraag gedeeld door 6 uur. Slim laden: verdeeld over de nacht, 18 tot 6 uur (12 uur). Met een tijdsblokgebonden contract of een batterij kan het nog lager.'
    ],
    [
      'Wat staat er nog meer op de kaart?',
      'Distributiecentra: logistieke panden boven 500 m² (TU Delft, Dutch Distribution Centres 2021, op basis van LISA 2020; winkels op bedrijventerreinen weggelaten). Snelladers: NDW, laadpunten van 50 kW of meer, actueel. Hoofdwegen: geluidbron hoofdwegen (IenW, 2023), alle motorvoertuigen per dag; vrachtverkeer apart zit niet in deze bron. Truckparkings: NDW kent er in Drenthe geen.'
    ]
  ]
    .map(([l, u]) => `<div class="oex"><div><b>${esc(l)}</b><p class="sm mute">${esc(u)}</p></div><div class="oexb"></div></div>`)
    .join('');
}
function laRefresh() {
  renderLaSum();
  renderLaTab();
  M12?.render();
  $('m12info').innerHTML = laInfo(laIt);
}
async function renderLaden() {
  if (!N) return;
  if (!laInit) {
    laInit = true;
    try {
      await Promise.all([loadLG(), loadIbis()]);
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
    $('la-note').textContent =
      'Voertuigen: CBS, Rustplaatsen bedrijfsvoertuigen 2024 (maatwerk voor IenW, met ElaadNL). Laadvraag: eigen berekening met kentallen van ElaadNL Outlook Logistiek 2025. Distributiecentra: TU Delft / 4TU (2021, CC BY-SA 4.0). Snelladers: NDW. Hoofdwegen: IenW, geluidbron hoofdwegen 2023. Wijs een rondje of ruitje aan voor details.';
    $('la-gem').innerHTML =
      '<option value="">Alle Drentse gemeenten</option>' +
      Object.keys(LG.g)
        .sort((a, b) => a.localeCompare(b, 'nl'))
        .map(g => `<option>${esc(g)}</option>`)
        .join('');
    M12 = makeMap('m12', {
      lvl: () => 'buurt',
      hi: () => null,
      custom: m12custom,
      extra: laExtra,
      pst: () => `stroke="var(--bg)" stroke-width=".5"`,
      leg: 'm12leg',
      hover: it => {
        if (it) {
          laIt = it;
          $('m12info').innerHTML = laInfo(it);
        }
      },
      click: it => {
        laIt = it;
        $('m12info').innerHTML = laInfo(it);
      },
      unlock: () => {
        laIt = null;
        $('m12info').innerHTML = laInfo(null);
      }
    });
    const seg = (id, set) => {
      $(id).onclick = e => {
        const b = e.target.closest('button');
        if (!b) return;
        set(b.dataset.v);
        $$('#' + id + ' button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
        laRefresh();
      };
    };
    seg('la-sc', v => (laSc = v));
    seg('la-ld', v => (laLd = v));
    seg('la-lay', v => (laLay = v));
    ['la-dc', 'la-cp', 'la-wg'].forEach(id => ($(id).onchange = () => M12.render()));
    $('la-gem').onchange = e => {
      laGem = e.target.value;
      laAll = false;
      renderLaSum();
      renderLaTab();
      if (laGem && G.g[laGem]) M12.zoomTo(G.g[laGem]);
      else M12.reset();
    };
    $('la-tab').onclick = e => {
      if (e.target.id === 'la-more') {
        laAll = true;
        renderLaTab();
        return;
      }
      const th = e.target.closest('th');
      if (th) {
        const k = th.dataset.k;
        laSort.d = k === laSort.k ? -laSort.d : ['b', 'g', 'ib'].includes(k) ? 1 : -1;
        laSort.k = k;
        renderLaTab();
        return;
      }
      const tr = e.target.closest('tr[data-k]');
      if (tr) {
        M12.lockBy(tr.dataset.k);
        $('m12').scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    };
    $('cp-la').onclick = () =>
      copy($('cp-la'), [
        [
          'Buurt',
          'Wijk',
          'Gemeente',
          "Vrachtauto's en trekkers",
          'Bestelauto bedrijven',
          'Laadvraag MWh per werkdag',
          'Extra piek MW',
          'Piek afname nu MW',
          'Extra t.o.v. nu %',
          'Wachtrij afname',
          'Zon MWp',
          'Distributiecentra',
          'Bedrijventerrein',
          'Scenario',
          'Laden'
        ],
        ...laRows().map(r => {
          const d = laDCin(r.k);
          return [
            r.b,
            wn(r.w),
            r.g,
            nf(r.c.nt),
            nf(r.c.nb),
            nf(r.c.e, 2),
            nf(r.c.pk, 3),
            nf(r.now, 3),
            r.rel != null ? nf(r.rel) : '',
            r.af >= 0 ? CAPS[r.af] : '',
            nf(r.zon, 2),
            d.length,
            r.ib.join(', '),
            laSc === '30' ? '2030 midden' : 'volledig elektrisch',
            laLd === 'o' ? 'ongestuurd' : 'slim'
          ];
        })
      ]);
    renderLaSum();
    renderLaTab();
  }
  M12.render();
  redraw();
}
