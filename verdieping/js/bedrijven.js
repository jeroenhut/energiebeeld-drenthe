/* ---------- Bedrijventerreinen (#bedrijven) ---------- */

/* ---------- bedrijventerreinen (IBIS) ---------- */
let IB = null,
  M9 = null,
  bInit = false,
  bLay = 'hub',
  bSort = { k: 'hub', d: -1 },
  bShow = { kaart: false, opl: false };
const SPOOR = { A: 'geen spoor', B: 'spoor, geen aftakking', C: 'spooraftakking, niet in gebruik', D: 'spooraftakking, particulier', E: 'spooraftakking, publiek' },
  WATER = { A: 'kade (overheid)', B: 'kade (particulier)', C: 'kade, niet meer in gebruik', D: 'aan vaarwater, geen kade', E: 'geen vaarwater' };
/** Namen van de sectoren. Cijfers: data/sectoren/terreinen.json; hoe die gemaakt zijn, staat in bronnen/eigen/sectoren/LEESMIJ.md. */
let SECTOR = {};
const GRIJS = ['onbekend', 'rest'];
/** Sectoren met hun aandeel in het stroomverbruik, grootste eerst; onbekend en rest altijd onderaan. */
const perSector = q => Object.entries(q?.sectoren || {}).filter(([, v]) => v[1]).map(([k, v]) => [k, v[1], v[0]]).sort((a, b) => GRIJS.includes(a[0]) - GRIJS.includes(b[0]) || b[1] - a[1]);
const grootste = q => perSector(q).find(([k]) => !GRIJS.includes(k));
/** Stroom per jaar, alleen als het cijfer niet naar één bedrijf te herleiden is. */
const jaarGwh = q => (q?.gwh && !q.een ? q.gwh : null);
const secBalken = l => {
  const top = Math.max(...l.map(x => x[1]));
  return l
    .map(([k, v]) => `<div class="secrij"><span>${esc(SECTOR[k])}</span><span class="ost"><i style="width:${(v / top) * 100}%;background:var(${GRIJS.includes(k) ? '--mute' : '--af'})"></i></span><b>${nf(v)}%</b></div>`)
    .join('');
};
/** Wie er op een terrein zit en hoe het stroom gebruikt. */
function ibSector(t) {
  const q = t.sec,
    l = perSector(q);
  if (!q) return '';
  const kop = `<h4 style="margin-top:14px">Wie zit hier en wie gebruikt de stroom?</h4><p class="sm">${nf(q.bedrijven)} bedrijven gevonden${q.ha ? `, samen ${nf(q.ha, 1)} ha aan gebouwen` : ''}.</p>`;
  const naar = `<p style="margin-top:8px"><a href="../#terrein/${esc(t.id)}">Alles over dit terrein: profiel per uur en wat past erbij</a></p>`;
  if (!l.length) return `${kop}<p class="sm mute">Er is te weinig bekend om het verbruik over sectoren te verdelen.</p>${naar}`;
  const g = jaarGwh(q);
  return `${kop}<p class="sm mute">Aandeel in het stroomverbruik, geschat</p>${secBalken(l)}
   <p class="sm" style="margin-top:8px">${g ? `Samen naar schatting <b>${nf(g, g < 10 ? 1 : 0)} GWh</b> per jaar. ` : q.een ? 'Eén bedrijf gebruikt hier naar schatting meer dan de helft. Daarom staan er alleen aandelen. ' : ''}${q.piek ? `De meeste stroom is nodig op een ${q.piek[1]} in de ${q.piek[0]} rond ${q.piek[2]} uur. ` : ''}Zekerheid: ${esc(q.zeker || 'onbekend')}.</p>${naar}`;
}
async function loadIbis() {
  if (IB) return IB;
  const [ibis, sec] = await Promise.all([haalJson('ibis'), haalJson('sectoren/terreinen')]);
  IB = ibis;
  SECTOR = sec.sectoren;
  IB.t.forEach(t => {
    t.s = ibScore(t);
    t.sec = sec.t[t.id];
    const n = t.p.replace(/[MLZ]/g, ' ').trim().split(/\s+/).map(Number);
    let x0 = 1e9,
      y0 = 1e9,
      x1 = -1e9,
      y1 = -1e9;
    for (let i = 0; i < n.length; i += 2) {
      x0 = Math.min(x0, n[i]);
      x1 = Math.max(x1, n[i]);
      y0 = Math.min(y0, n[i + 1]);
      y1 = Math.max(y1, n[i + 1]);
    }
    const pd = Math.max(250, x1 - x0 + y1 - y0);
    t.zp = `M${x0 - pd} ${y0 - pd}l${x1 - x0 + 2 * pd} 0 0 ${y1 - y0 + 2 * pd} ${-(x1 - x0 + 2 * pd)} 0z`;
  });
  return IB;
}
function ibNet(t) {
  const bs = t.b.map(([k, w, sh]) => ({ k, w, sh, e: D.buurten.find(b => b[0] + '|' + b[1] + '|' + b[2] === k), n: N?.b?.[k], v: VR?.b?.[k] }));
  const m = bs[0] || {};
  const vg = m.n?.vg,
    vv = vg ? N.vg[vg] : null;
  return {
    bs,
    m,
    vg,
    vv,
    af: m.n?.af ?? (vv ? vv.af : -1),
    op: m.n?.op ?? (vv ? vv.op : -1),
    zon: bs.reduce((a, b) => a + (b.v?.zb || 0), 0),
    wind: bs.reduce((a, b) => a + (b.v?.wb || 0), 0),
    aanleg: bs.reduce((a, b) => a + (b.v?.za || 0) + (b.v?.wa || 0), 0),
    paf: bs.reduce((a, b) => a + (b.e?.[6] || 0), 0),
    ptl: bs.reduce((a, b) => a + (b.e?.[7] || 0), 0),
    maf: bs.reduce((a, b) => a + (b.e?.[3] || 0), 0),
    mtl: bs.reduce((a, b) => a + (b.e?.[4] || 0), 0)
  };
}
const IBW = [
  [
    'wachtrij in beide richtingen',
    30,
    'Loopt zowel nieuwe afname als nieuwe teruglevering vast in de buurt van het terrein (Capaciteitskaart, kleur voor de meeste postcodes)? De laagste van de twee telt: in onderzoek of tekort geeft alle punten, beperkt 40%.'
  ],
  ['opwek bij grote aansluitingen', 25, 'Zon en wind bij grootverbruik in de buurt(en) van het terrein, in bedrijf en in aanleg (Enexis). 10 MW of meer = vol.'],
  ['afname in de buurt', 20, 'Hoogste afname van de buurt(en) waarin het terrein ligt. 5 MW of meer = vol. Zonder verbruik is er niets om opwek mee te delen.'],
  ['omvang terrein', 15, 'Bruto oppervlakte volgens IBIS. 50 ha of meer = vol: meer bedrijven, meer kans op passende vraag en aanbod.'],
  ['parkmanagement', 10, 'Is er een parkmanagement of ondernemersvereniging (IBIS)? Ja = vol, onbekend = 30%. Een hub vraagt om samenwerking tussen bedrijven.']
];
function ibScore(t) {
  const x = ibNet(t),
    q = c => (c >= 2 ? 1 : c === 1 ? 0.4 : 0),
    cl1 = v => Math.max(0, Math.min(1, v));
  const p = [q(Math.min(x.af, x.op)), cl1((x.zon + x.wind + x.aanleg) / 10), cl1(x.paf / 5), cl1((t.bruto || 0) / 50), t.pm === 'JA' ? 1 : t.pm === 'ONBEKEND' ? 0.3 : 0];
  return { s: Math.round(p.reduce((a, v, i) => a + v * IBW[i][1], 0)), p, x };
}
const bLev = s => (s >= 60 ? ['sterke kans', 'var(--goed)'] : s >= 35 ? ['kansrijk', 'var(--let)'] : ['beperkt', 'var(--mute)']);
function ibOverlay(o = {}) {
  if (!IB) return '';
  return `<g pointer-events="none">${IB.t.map(t => `<path d="${t.p}" fill="${o.fill || 'var(--ink)'}" fill-opacity="${o.fo ?? 0.35}" stroke="var(--ink)" stroke-width="1.4" vector-effect="non-scaling-stroke"/>`).join('')}</g>`;
}
function m9custom() {
  const C = CAPC,
    hubC = s => mix(colorOf('--panel'), colorOf('--goed'), 0.15 + 0.85 * Math.min(1, s / 80));
  const color =
    bLay === 'hub'
      ? it => hubC(it.t.s.s)
      : bLay === 'nog'
        ? it => (it.t.nog > 0 ? mix(colorOf('--panel'), colorOf('--midden'), 0.25 + 0.75 * Math.min(1, it.t.nog / 20)) : 'var(--nodata)')
        : it => {
            const v = bLay === 'af' ? it.t.s.x.af : it.t.s.x.op;
            return v >= 0 ? C[v] : 'var(--nodata)';
          };
  const legend =
    bLay === 'hub'
      ? '<div style="color:var(--ink);font-weight:600;width:100%">Energiehubkans (score 0–100)</div>' +
        [10, 40, 70]
          .map(v => `<div><i style="background:${hubC(v)}"></i>${v < 35 ? 'beperkt (0–34)' : v < 60 ? 'kansrijk (35–59)' : 'sterke kans (60–100)'}</div>`)
          .join('')
      : bLay === 'nog'
        ? '<div style="color:var(--ink);font-weight:600;width:100%">Nog uitgeefbaar (netto ha, IBIS)</div><div><i style="background:var(--nodata)"></i>niets</div><div><i style="background:var(--midden)"></i>20 ha of meer</div>'
        : `<div style="color:var(--ink);font-weight:600;width:100%">Capaciteitskaart, ${bLay === 'af' ? 'afname' : 'teruglevering'} (buurt of voedingsgebied)</div>` +
          C.map((c, i) => `<div><i style="background:${c};outline:1px solid var(--rule)"></i>${CAPL[i]}</div>`).join('');
  return {
    items: ibL().map(t => ({ k: t.id, p: t.p, zp: t.zp, t, name: t.n })),
    color,
    legend: legend + '<div style="width:100%;height:0"></div><div>zoom in voor de precieze omtrek van een terrein</div>'
  };
}
function ibInfo(it) {
  if (!it) return '<p class="mute">Klik of tik op een bedrijventerrein voor de cijfers.</p>';
  const t = it.t || it,
    S = t.s,
    x = S.x,
    [lv, lc] = bLev(S.s),
    big = x.m.sh >= 0.5;
  const row = (a, b) => `<tr><td class="l">${a}</td><td>${b}</td></tr>`;
  return `<h3>${esc(t.n)}</h3><p class="mute sm">${t.kern && t.kern.toLowerCase() !== t.gem.toLowerCase() ? esc(t.kern) + ', ' : ''}${esc(t.gem)}${t.start ? ' · sinds ' + esc(t.start) : ''}</p>
   <p style="margin-top:8px"><b>Energiehubkans: ${S.s}</b> <span style="color:${lc};font-weight:600">${lv}</span></p>
   <div class="obar2" style="margin-top:6px">${S.p.map((v, i) => `<span style="flex:${IBW[i][1]}" title="${esc(IBW[i][0])}: ${Math.round(v * IBW[i][1])} van ${IBW[i][1]}"><i style="width:${Math.round(v * 100)}%;background:var(--goed)"></i></span>`).join('')}</div>
   ${ibSector(t)}
   <table style="margin-top:10px"><tbody>
   ${row('Bruto / netto', `${nf(t.bruto, 1)} / ${nf(t.netto, 1)} ha`)}${row('Nog uitgeefbaar', `${nf(t.nog, 1)} ha${t.uit ? ` (${nf(t.uit, 1)} ha direct)` : ''}`)}
   ${row('Max. milieucategorie', t.mc && t.mc !== 'X' ? esc(t.mc) : 'onbekend')}${row('Parkmanagement', esc((t.pm || 'onbekend').toLowerCase()))}${row('Spoor / water', `${esc(SPOOR[t.spoor] || 'onbekend')} / ${esc(WATER[t.water] || 'onbekend')}`)}
   ${row('Voedingsgebied', x.vg ? `<button class="lnk" data-vg="${esc(x.vg)}">${esc(vgN(x.vg))}</button>` : '–')}
   ${row('Wachtrij afname', x.af >= 0 ? capChip(x.af) : '–')}${row('Wachtrij teruglevering', x.op >= 0 ? capChip(x.op) : '–')}
   ${row('Zon / wind grootverbruik', `${nf(x.zon, 1)} / ${nf(x.wind, 1)} MW${x.aanleg > 0.05 ? ` (+${nf(x.aanleg, 1)} in aanleg)` : ''}`)}
   ${row('Piek afname / teruglevering', `${nf(x.paf, 1)} / ${nf(x.ptl, 1)} MW`)}${row('Per jaar afname / terug', `${nf(x.maf)} / ${nf(x.mtl)} MWh`)}</tbody></table>
   <p class="sm mute" style="margin-top:6px">Energie, opwek en wachtrij gelden voor ${x.bs.length > 1 ? 'de buurten' : 'de buurt'} ${x.bs.map(b => esc(b.k.split('|')[2])).join(', ')}${big ? '' : ', die groter is dan het terrein: daar zitten ook woningen of andere bedrijven in'}.</p>
   ${x.m.k ? `<button class="pri" style="margin-top:10px" data-go="${esc(x.m.k)}">Open buurtprofiel</button>` : ''}`;
}
function ibL() {
  return IB.t.filter(t => !woGem || t.gem === woGem);
}
function renderIbTable() {
  const rows = ibL().map(t => ({
    t,
    hub: t.s.s,
    naam: t.n,
    gem: t.gem,
    sec: SECTOR[grootste(t.sec)?.[0]] || '',
    gwh: jaarGwh(t.sec) ?? -1,
    bruto: t.bruto || 0,
    nog: t.nog || 0,
    af: t.s.x.af,
    op: t.s.x.op,
    opw: t.s.x.zon + t.s.x.wind + t.s.x.aanleg,
    paf: t.s.x.paf
  }));
  rows.sort((a, b) => {
    const u = a[bSort.k],
      v = b[bSort.k];
    return typeof u === 'string' ? bSort.d * u.localeCompare(v, 'nl') : bSort.d * (u - v);
  });
  const C = [
    ['naam', 'Terrein'],
    ['gem', 'Gemeente'],
    ['sec', 'Grootste sector (stroom)'],
    ['gwh', 'Stroom GWh per jaar'],
    ['hub', 'Hubkans'],
    ['bruto', 'Bruto ha'],
    ['nog', 'Nog uitgeefbaar ha'],
    ['af', 'Wachtrij afname'],
    ['op', 'Wachtrij terug'],
    ['opw', 'Opwek GV MW'],
    ['paf', 'Piek afname MW']
  ];
  $('ib-tab').innerHTML =
    `<thead><tr>${C.map(c => `<th data-k="${c[0]}" class="${['naam', 'gem', 'sec'].includes(c[0]) ? 'l' : ''}" ${c[0] === bSort.k ? `aria-sort="${bSort.d < 0 ? 'descending' : 'ascending'}"` : ''}>${c[1]}${c[0] === bSort.k ? (bSort.d < 0 ? ' ↓' : ' ↑') : ''}</th>`).join('')}</tr></thead><tbody>` +
    rows
      .map(
        r =>
          `<tr class="click" data-id="${esc(r.t.id)}"><td class="l">${esc(r.naam)}</td><td class="l">${esc(r.gem)}</td><td class="l">${r.sec ? `${esc(r.sec)} (${nf(grootste(r.t.sec)[1])}%)` : '–'}</td><td>${r.gwh < 0 ? '–' : nf(r.gwh, 1)}</td><td><span class="ost" style="display:inline-block;width:60px;height:8px;vertical-align:middle;margin-right:6px"><i style="width:${r.hub}%;background:var(--goed)"></i></span>${r.hub}</td><td>${nf(r.bruto, 1)}</td><td>${nf(r.nog, 1)}</td><td>${r.af >= 0 ? capChip(r.af) : '–'}</td><td>${r.op >= 0 ? capChip(r.op) : '–'}</td><td>${nf(r.opw, 1)}</td><td>${nf(r.paf, 1)}</td></tr>`
      )
      .join('') +
    '</tbody>';
}
function renderIbSum() {
  const T = ibL(),
    ha = T.reduce((a, t) => a + (t.bruto || 0), 0),
    nog = T.reduce((a, t) => a + (t.nog || 0), 0),
    st = T.filter(t => t.s.s >= 60).length,
    both = T.filter(t => Math.min(t.s.x.af, t.s.x.op) >= 2).length;
  const K = (v, l) => `<div class="kpi"><b>${v}</b><span>${l}</span></div>`;
  $('ib-kpi').innerHTML =
    K(nf(T.length), `bedrijventerreinen${woGem ? ' in ' + esc(woGem) : ''} (IBIS 2024)`) +
    K(nf(ha) + ' ha', 'bruto oppervlakte') +
    K(nf(nog) + ' ha', 'nog uitgeefbaar') +
    K(nf(both), 'met een wachtrij voor afname én teruglevering') +
    K(nf(st), 'met een sterke hubkans (60+)');
  // de sectoren van alle terreinen samen, gewogen naar stroomverbruik
  const met = T.filter(t => jaarGwh(t.sec) && perSector(t.sec).length),
    tot = met.reduce((a, t) => a + t.sec.gwh, 0),
    sm = {};
  for (const t of met) for (const [k, v] of perSector(t.sec)) sm[k] = (sm[k] || 0) + (v * t.sec.gwh) / tot;
  $('ib-sec').innerHTML = met.length > 1
    ? `<p class="sm mute">Aandeel in het geschatte stroomverbruik van ${nf(met.length)} van de ${nf(T.length)} terreinen, samen ${nf(tot)} GWh per jaar. De andere hebben te weinig gegevens, of er zit één grote gebruiker.</p>${secBalken(perSector({ sectoren: Object.fromEntries(Object.entries(sm).filter(([, v]) => v >= 0.5).map(([k, v]) => [k, [0, v]])) }))}`
    : '<p class="sm mute">Voor deze keuze zijn er te weinig terreinen met een bekend verbruik. Klik op een terrein voor de sectoren daar.</p>';
  $('ib-exp').innerHTML = IBW.map(
    ([l, w, u]) =>
      `<div class="oex"><div><b>${esc(l.charAt(0).toUpperCase() + l.slice(1))}</b><span class="sm mute"> · max ${w} punten</span><p class="sm mute">${esc(u)}</p></div><div class="oexb"><span style="flex:1;min-width:0"><span class="ost" style="width:${(w / 30) * 100}%"><i style="width:100%;background:var(--goed);opacity:.35"></i></span></span><b>${w}</b></div></div>`
  ).join('');
}
async function renderBedrijven() {
  if (!N) return;
  if (!bInit) {
    bInit = true;
    try {
      await loadIbis();
    } catch (e) {
      console.error(e);
      return;
    }
    M9 = makeMap('m9', {
      lvl: () => 'ibis',
      hi: () => null,
      custom: m9custom,
      under: () =>
        `<g pointer-events="none">${Object.values(G.g)
          .map(p => `<path d="${p}" fill="var(--card)" stroke="none"/>`)
          .join('')}${Object.values(G.b)
          .map(p => `<path d="${p}" fill="none" stroke="var(--rule)" stroke-width=".6" vector-effect="non-scaling-stroke"/>`)
          .join('')}</g>`,
      pst: (it, f) =>
        `stroke="${f === 'var(--nodata)' ? 'var(--mute)' : f}" stroke-width="7" stroke-linejoin="round" paint-order="stroke" style="filter:drop-shadow(0 0 .6px var(--ink))"`,
      leg: 'm9leg',
      hover: it => {
        if (it) $('m9info').innerHTML = ibInfo(it);
      },
      click: it => {
        $('m9info').innerHTML = ibInfo(it);
      },
      unlock: () => {
        $('m9info').innerHTML = ibInfo(null);
      }
    });
    $('ib-lay').onclick = e => {
      const b = e.target.closest('button');
      if (!b) return;
      bLay = b.dataset.v;
      $$('#ib-lay button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      M9.render();
    };
    $('ib-tab').onclick = e => {
      const th = e.target.closest('th');
      if (th) {
        const k = th.dataset.k;
        bSort.d = k === bSort.k ? -bSort.d : ['naam', 'gem', 'sec'].includes(k) ? 1 : -1;
        bSort.k = k;
        renderIbTable();
        return;
      }
      const tr = e.target.closest('tr[data-id]');
      if (tr) {
        M9.lockBy(tr.dataset.id);
        $('m9').scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    };
    $('cp-ib').onclick = () =>
      copy($('cp-ib'), [
        [
          'RIN',
          'Terrein',
          'Kern',
          'Gemeente',
          'Hubkans',
          'Bruto ha',
          'Netto ha',
          'Nog uitgeefbaar ha',
          'Wachtrij afname',
          'Wachtrij teruglevering',
          'Zon GV MW',
          'Wind GV MW',
          'In aanleg MW',
          'Piek afname buurt MW',
          'Voedingsgebied'
        ],
        ...ibL().map(t => [
          t.id,
          t.n,
          t.kern,
          t.gem,
          t.s.s,
          t.bruto,
          t.netto,
          t.nog,
          t.s.x.af >= 0 ? CAPS[t.s.x.af] : '',
          t.s.x.op >= 0 ? CAPS[t.s.x.op] : '',
          nf(t.s.x.zon, 1),
          nf(t.s.x.wind, 1),
          nf(t.s.x.aanleg, 1),
          nf(t.s.x.paf, 1),
          t.s.x.vg ? vgN(t.s.x.vg) : ''
        ])
      ]);
    $('m9info').addEventListener('click', e => {
      const g = e.target.closest('[data-go]');
      if (g) {
        const [a, b, c] = g.dataset.go.split('|');
        go(a, b, c);
      }
      const v = e.target.closest('[data-vg]');
      if (v) {
        location.hash = '#net';
        setTimeout(() => pickVG(v.dataset.vg, true), 300);
      }
    });
    $('ib-gem').innerHTML =
      '<option value="">Alle Drentse gemeenten</option>' +
      D.areas
        .filter(a => a.n === 'gemeente')
        .map(a => a.g)
        .sort((a, b) => a.localeCompare(b, 'nl'))
        .map(g => `<option>${esc(g)}</option>`)
        .join('');
    $('ib-gem').onchange = e => {
      woGem = e.target.value;
      M9.unlock();
      renderIbSum();
      renderIbTable();
      M9.render();
      if (woGem && G.g[woGem]) M9.zoomTo(G.g[woGem]);
      else M9.reset();
    };
    renderIbSum();
    renderIbTable();
  }
  if ($('ib-gem').value !== woGem) {
    $('ib-gem').value = woGem;
    renderIbSum();
    renderIbTable();
    M9.render();
    if (woGem && G.g[woGem]) M9.zoomTo(G.g[woGem]);
    else M9.reset();
  }
  M9.render();
  redraw();
}
