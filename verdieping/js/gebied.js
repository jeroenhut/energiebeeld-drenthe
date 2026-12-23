/* ---------- Gebiedsprofiel (#gebied) ---------- */

function hmData(a) {
  const q = KQ[a.g];
  if (q) {
    const k = a.n === 'buurt' ? a.w + '|' + a.b : a.n === 'wijk' ? a.w : 'Hele gemeente';
    if (q[k]) return { m: q[k].map(r => r.map(v => (v == null ? null : v / 1000))), c: 96 };
  }
  return { m: a.h, c: 24 };
}
fig('hm', (s, W, H) => {
  const a = area();
  if (!a) return;
  const { m: M, c: C } = hmData(a),
    L = W < 520 ? 34 : 44,
    T = 6,
    B = 24,
    R = 6,
    cw = (W - L - R) / C,
    ch = (H - T - B) / 12;
  const vals = M.flat().filter(v => v != null),
    mx = Math.max(1e-6, ...vals.map(Math.abs)),
    kw = mx < 1,
    fu = v => (kw ? nf(v * 1000, 0) + ' kW' : nf(v, 2) + ' MW');
  const bg = colorOf('--panel'),
    af = colorOf('--af'),
    iv = colorOf('--inv');
  let o = '';
  M.forEach((r, i) => {
    o += `<text x="${L - 6}" y="${T + ch * i + ch / 2 + 4}" text-anchor="end" font-size="12" fill="var(--mute)">${MND[+D.maanden[i].slice(5) - 1]}</text>`;
    r.forEach((v, j) => {
      const f = v == null ? 'transparent' : mix(bg, v >= 0 ? af : iv, Math.min(1, Math.abs(v) / mx) ** 0.8);
      o += `<rect data-i="${i}" data-j="${j}" x="${(L + j * cw).toFixed(2)}" y="${T + i * ch}" width="${(cw + 0.6).toFixed(2)}" height="${ch + 0.5}" fill="${f}"/>`;
    });
  });
  for (let h = 0; h <= 24; h += W < 520 ? 6 : 3)
    o += `<text x="${L + (h * cw * C) / 24}" y="${H - 6}" text-anchor="middle" font-size="12" fill="var(--mute)">${h}</text>`;
  $('hmscale').textContent = `gemiddeld netto vermogen per maand en ${C === 96 ? 'kwartier' : 'uur'}; volle kleur = ${fu(mx)}`;
  s.innerHTML = o;
  const p2 = n => String(n).padStart(2, '0'),
    tm = j => {
      const mm = j * (1440 / C);
      return `${p2(Math.floor(mm / 60))}:${p2(mm % 60)}`;
    };
  s.onmousemove = e => {
    const r = e.target.dataset;
    if (r.i == null) return;
    const v = M[r.i][r.j];
    $('hmread').textContent =
      `${MND[+D.maanden[r.i].slice(5) - 1]} ${D.maanden[r.i].slice(0, 4)}, ${tm(+r.j)}–${tm(+r.j + 1)}: ${v == null ? 'geen data' : (v >= 0 ? 'netto afname ' : 'netto teruglevering ') + fu(Math.abs(v))}`;
  };
});
function dayMax(a) {
  let m = 0.001;
  for (const k in a.p)
    a.p[k].forEach(r => {
      m = Math.max(m, r[0] ?? 0, r[1] ?? 0);
    });
  return m;
}
[
  ['dp1', 0],
  ['dp2', 1]
].forEach(([id, k]) =>
  fig(id, (s, W, H) => {
    const a = area();
    if (!a) return;
    const ser = SEZ.filter(z => a.p[z[0]]).map(z => ({ c: sz(z), s: z[3], v: a.p[z[0]].map(r => r[k]) }));
    ser.push({ c: 'transparent', v: [dayMax(a)] });
    lines(s, W, H, ser, 24, { xt: W < 520 ? [0, 6, 12, 18, 23] : [0, 3, 6, 9, 12, 15, 18, 21, 23] });
  })
);
fig('mt', (s, W, H) => {
  const a = area();
  if (!a) return;
  const L = 56,
    R = 6,
    T = 8,
    B = 26,
    mx = Math.max(1, ...a.m.flat().filter(v => v != null)),
    step = nice(mx / 4),
    hi = Math.ceil(mx / step) * step;
  const gw = (W - L - R) / 12,
    bw = Math.max(2, gw * 0.36),
    Y = v => T + (H - T - B) * (1 - v / hi);
  let o = '';
  for (let v = 0; v <= hi + 1e-9; v += step)
    o += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--rule)"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end" font-size="12" fill="var(--mute)">${nf(v)}</text>`;
  a.m.forEach(([af, iv], i) => {
    const x = L + gw * i + gw / 2;
    o += `<rect x="${x - bw}" y="${Y(af ?? 0)}" width="${bw}" height="${Y(0) - Y(af ?? 0)}" rx="2" fill="var(--af)"><title>afname ${nf(af)} MWh</title></rect><rect x="${x}" y="${Y(iv ?? 0)}" width="${bw}" height="${Y(0) - Y(iv ?? 0)}" rx="2" fill="var(--inv)"><title>teruglevering ${nf(iv)} MWh</title></rect>`;
    if (W >= 520 || i % 2 === 0) o += `<text x="${x}" y="${H - 6}" text-anchor="middle" font-size="12" fill="var(--mute)">${MND[+D.maanden[i].slice(5) - 1]}</text>`;
  });
  s.innerHTML = o;
});
fig('dk', (s, W, H) => {
  const a = area();
  if (!a) return;
  lines(
    s,
    W,
    H,
    [
      { c: css('--af'), v: a.d.map(r => r[0]) },
      { c: css('--inv'), v: a.d.map(r => r[1]) },
      { c: css('--ink'), v: a.d.map(r => r[2]) }
    ],
    101,
    { xt: [0, 25, 50, 75, 100], xl: i => i + '%', zero: true }
  );
});
function legS() {
  $$('.lgS').forEach(e => (e.innerHTML = SEZ.map(
        z =>
          `<span><svg width="26" height="8" aria-hidden="true"><line x1="0" x2="26" y1="4" y2="4" stroke="${sz(z)}" stroke-width="2.6" stroke-dasharray="${z[3]}"/></svg>${z[0]}</span>`
      ).join('') + '<span>MW</span>'));
}
function wijkOpts() {
  const ws = D.areas
    .filter(a => a.g === sel.g && a.n === 'wijk')
    .map(a => a.w)
    .sort((x, y) => wn(x).localeCompare(wn(y), 'nl'));
  $('wijk').innerHTML = ['Hele gemeente', ...ws].map(w => `<option value="${esc(w)}">${esc(w === 'Hele gemeente' ? 'Hele gemeente' : wn(w))}</option>`).join('');
  $('wijk').value = sel.w;
}
let allB = false,
  bRows = [];
function buurtOpts() {
  const bs =
    sel.w === 'Hele gemeente'
      ? []
      : D.buurten
          .filter(b => b[0] === sel.g && b[1] === sel.w)
          .map(b => b[2])
          .sort((x, y) => x.localeCompare(y, 'nl'));
  $('buurt').innerHTML =
    `<option value="">${sel.w === 'Hele gemeente' ? 'kies eerst een wijk' : 'Hele wijk'}</option>` + bs.map(b => `<option value="${esc(b)}">${esc(b)}</option>`).join('');
  $('buurt').disabled = !bs.length;
  $('buurt').value = sel.b || '';
}
async function renderGebied() {
  if (!D) return;
  try {
    await loadKQ(sel.g);
  } catch (e) {}
  $('gem').value = sel.g;
  wijkOpts();
  buurtOpts();
  $('g-rh').textContent = 'Pieken en netbelasting, concreet';
  if (sel.b) {
    await loadBP(sel.g);
    renderBuurt();
    netG();
    verG();
    return extG();
  }
  renderArea();
  netG();
  verG();
  extG();
}
function renderBuurt() {
  const a = area();
  if (!a) return;
  const [g, w, bn, afM, invM, pct, paf, pinv, st, hh, kwa, kwi] = a.row;
  const wa = D.areas.find(x => x.g === g && x.w === w);
  const u = (v, d, un) => (v == null || isNaN(v) ? '–' : nf(v, d) + un),
    K = (v, l, c, sm) => `<div class="kpi"><b class="${c || ''}">${v}</b><span>${esc(l)}</span>${sm ? `<small>${esc(sm)}</small>` : ''}</div>`;
  $('g-area').textContent = `Buurt in ${wn(w)}, ${g} · ${nf(hh)} huishoudens · data: ${st}`;
  $('g-title').textContent =
    pinv != null && paf != null && pinv > paf
      ? `${bn}: de piek in teruglevering (${nf(pinv, 2)} MW) ligt hoger dan de piek in afname (${nf(paf, 2)} MW)`
      : pct != null
        ? `${bn}: teruglevering is ${nf(pct)}% van de afname, met een piek van ${nf(paf, 2)} MW in afname`
        : paf != null
          ? `${bn}: piek in afname ${nf(paf, 2)} MW; teruglevering is hier afgeschermd`
          : pinv != null
            ? `${bn}: piek in teruglevering ${nf(pinv, 2)} MW; afname is hier afgeschermd`
            : `${bn}: geen openbare energiedata`;
  const omk = paf && pinv != null ? pinv / paf : null,
    afa = paf != null ? paf - a.d[1][0] : null,
    afi = pinv != null ? pinv - a.d[1][1] : null,
    woon = hh >= 50;
  const t = [];
  if (omk != null)
    t.push(
      omk >= 1
        ? `De piek in teruglevering is ${nf(omk, 1)}× zo hoog als de piek in afname`
        : `De piek in afname is ${nf(1 / omk, 1)}× zo hoog als de piek in teruglevering`
    );
  if (wa && wa.r.klasse) t.push(`in de wijk ${wn(w)} als geheel: ${BK[wa.r.klasse]}`);
  if (woon && kwa != null) t.push(`de afname-piek is ${nf(kwa, 1)} kW per huishouden (mediaan Drentse buurten: ${nf(MED.bkwa, 1)})`);
  if (woon && kwi != null) t.push(`de teruglever-piek is ${nf(kwi, 1)} kW per huishouden (mediaan: ${nf(MED.bkwi, 1)})`);
  if (!woon) t.push('met minder dan 50 huishoudens zeggen maten per huishouden hier weinig');
  $('g-drv').textContent = t.join('; ') + '.';
  $('g-rh').textContent = 'Pieken en netbelasting, concreet';
  $('g-risk').innerHTML = [
    K(wa && wa.r.omk != null ? nf(wa.r.omk, 2) + '×' : '–', 'Omkeerfactor van de wijk' + (wa && wa.r.klasse ? ' · ' + BK[wa.r.klasse] : ''), '', wa ? wn(w) : ''),
    K(woon ? u(kwa, 2, ' kW') : 'n.v.t.', 'Piek afname per huishouden', 'af', `Drentse buurtmediaan ${nf(MED.bkwa, 2)} kW`),
    K(woon ? u(kwi, 2, ' kW') : 'n.v.t.', 'Piek teruglevering per huishouden', 'inv', `Drentse buurtmediaan ${nf(MED.bkwi, 2)} kW`),
    K(
      u(omk, 2, '×'),
      'Omkeerfactor (piek terug ÷ piek afname)',
      omk > 1 ? 'inv' : '',
      omk == null ? '' : omk > 1 ? 'teruglevering is maatgevend' : 'afname is maatgevend'
    ),
    K(u(afi, 2, ' MW'), 'Afvlakpotentieel teruglevering', 'inv', afi != null && pinv ? `${nf((afi / pinv) * 100)}% van de piek, in ~88 uur per jaar` : ''),
    K(u(afa, 2, ' MW'), 'Afvlakpotentieel afname', 'af', afa != null && paf ? `${nf((afa / paf) * 100)}% van de piek, in ~88 uur per jaar` : '')
  ].join('');
  const E = v => (v == null ? '–' : v >= 1000 ? nf(v / 1000, 1) + ' GWh' : nf(v) + ' MWh');
  $('g-kpi').innerHTML = [
    K(E(afM), 'Afname per jaar', 'af'),
    K(E(invM), 'Teruglevering per jaar', 'inv'),
    K(pct == null ? '–' : nf(pct) + '%', 'Teruglevering t.o.v. afname'),
    K(u(paf, 2, ' MW'), 'Piek afname', 'af', a.pa ? mom(a.pa) : ''),
    K(u(pinv, 2, ' MW'), 'Piek teruglevering', 'inv', a.pi ? mom(a.pi) : ''),
    K(a.un == null ? '–' : nf(a.un) + ' uur', 'Netto teruglevering per jaar', '', hh && afM != null ? `${nf((afM * 1000) / hh)} kWh afname per huishouden` : '')
  ].join('');
  $('g-dek').textContent =
    'Buurtcijfers: afname en invoeding zoals gepubliceerd, zonder optelling. Kleinverbruik is berekend uit standaardprofielen; werkelijke pieken in straten kunnen hoger liggen.';
  bRows = D.buurten.filter(b => b[0] === g && b[1] === w).sort((x, y) => (y[11] ?? -1) - (x[11] ?? -1));
  $('b-title').textContent = `Buurten in ${wn(w)} (${bRows.length})`;
  bTable(bn);
  redraw();
}
function bTable(hl) {
  $('b-tab').innerHTML =
    '<thead><tr><th class="l">Buurt</th><th class="l">Wijk</th><th>Huishoudens</th><th>Afname MWh</th><th>Terug MWh</th><th>Terug %</th><th>Piek afname kW/hh</th><th>Piek terug kW/hh</th><th class="l">Data</th></tr></thead><tbody>' +
    bRows
      .slice(0, allB ? 1e9 : 25)
      .map(
        b =>
          `<tr class="click ${b[2] === hl ? 'sel' : ''}" data-k="${esc(b[0] + '|' + b[1] + '|' + b[2])}"><td>${esc(b[2])}</td><td class="l">${esc(wn(b[1]))}</td><td>${nf(b[9])}</td><td>${nf(b[3])}</td><td>${nf(b[4])}</td><td>${nf(b[5])}</td><td>${nf(b[10], 2)}</td><td>${nf(b[11], 2)}</td><td class="l">${esc(b[8])}</td></tr>`
      )
      .join('') +
    '</tbody>';
  $('b-more').hidden = allB || bRows.length <= 25;
  $('b-more').textContent = `Toon alle ${bRows.length} buurten`;
}
function renderArea() {
  const a = area();
  if (!a) return;
  const s = a.s,
    r = a.r;
  $('g-area').textContent = a.n === 'wijk' ? `Wijk in gemeente ${a.g} · ${nf(r.hh)} huishoudens · ${r.typ}` : `Gemeente · ${nf(r.hh)} huishoudens`;
  let f;
  const n2 = a.n === 'wijk' ? wn(a.w) : a.g;
  if (s.piek_invoeding_MW != null && s.piek_afname_MW != null && s.piek_invoeding_MW > s.piek_afname_MW)
    f = `${n2}: de piek in teruglevering (${nf(s.piek_invoeding_MW, 1)} MW) ligt hoger dan de piek in afname (${nf(s.piek_afname_MW, 1)} MW)`;
  else if (s.teruglevering_pct != null) f = `${n2}: teruglevering is ${nf(s.teruglevering_pct)}% van de afname, met een piek van ${nf(s.piek_afname_MW, 1)} MW in afname`;
  else f = `${n2}: piek in afname ${nf(s.piek_afname_MW, 1)} MW; teruglevering is hier afgeschermd`;
  $('g-title').textContent = f;
  $('g-drv').textContent = drivers(a);
  const lv = a.n,
    cnt = D.areas.filter(x => x.n === lv && x.r.ob != null).length;
  $('g-rh').textContent = 'Pieken en netbelasting, concreet';
  const u = (v, d, un) => (v == null ? '–' : nf(v, d) + un);
  const K = (v, l, c, sm) => `<div class="kpi"><b class="${c || ''}">${v}</b><span>${esc(l)}</span>${sm ? `<small>${esc(sm)}</small>` : ''}</div>`;
  $('g-risk').innerHTML = [
    K(
      u(r.omk, 2, '×'),
      'Omkeerfactor: piek terug ÷ piek afname',
      r.omk > 1 ? 'inv' : 'af',
      (r.klasse ? BK[r.klasse] + ' · ' : '') + (r.rang ? `plek ${r.rang} van ${cnt} ${lv === 'wijk' ? 'wijken' : 'gemeenten'} naar verschil tussen de pieken` : '')
    ),
    ...(isW(a)
      ? [
          K(u(r.ntk, 2, ' kW'), 'Grootste netto teruglevering per huishouden', 'inv', `${nf(r.mnt, 1)} MW voor het hele gebied`),
          K(u(r.nak, 2, ' kW'), 'Grootste netto afname per huishouden', 'af', `${nf(r.mna, 1)} MW voor het hele gebied`)
        ]
      : []),
    ...(isW(a)
      ? [
          K(u(r.kwa, 2, ' kW'), 'Piek afname per huishouden', 'af', `Drentse mediaan ${nf(MED[lv + 'kwa'], 2)} kW`),
          K(u(r.kwi, 2, ' kW'), 'Piek teruglevering per huishouden', 'inv', `Drentse mediaan ${nf(MED[lv + 'kwi'], 2)} kW`)
        ]
      : [
          K(u(s.piek_afname_MW, 1, ' MW'), 'Piek afname', 'af', 'bedrijventerrein/buitengebied: per huishouden zegt hier weinig'),
          K(u(s.piek_invoeding_MW, 1, ' MW'), 'Piek teruglevering', 'inv', '')
        ]),
    K(u(r.afi, 1, ' MW'), 'Afvlakpotentieel teruglevering', 'inv', r.afip == null ? '' : `${nf(r.afip)}% van de piek, in ~88 uur per jaar`),
    K(u(r.afa, 1, ' MW'), 'Afvlakpotentieel afname', 'af', r.afap == null ? '' : `${nf(r.afap)}% van de piek, in ~88 uur per jaar`)
  ].join('');
  const E = v => (v == null ? '–' : v >= 1000 ? nf(v / 1000, 1) + ' GWh' : nf(v) + ' MWh');
  $('g-kpi').innerHTML = [
    K(E(s.afname_MWh), 'Afname per jaar', 'af'),
    K(E(s.invoeding_MWh), 'Teruglevering per jaar', 'inv'),
    K(s.teruglevering_pct == null ? '–' : nf(s.teruglevering_pct) + '%', 'Teruglevering t.o.v. afname'),
    K(u(s.piek_afname_MW, 1, ' MW'), 'Piek afname', 'af', s.piek_afname_moment ? mom(s.piek_afname_moment) : ''),
    K(u(s.piek_invoeding_MW, 1, ' MW'), 'Piek teruglevering', 'inv', s.piek_invoeding_moment ? mom(s.piek_invoeding_moment) : ''),
    K(
      s.buurten_met_beide ? nf(s.uren_netto_teruglevering) + ' uur' : '–',
      'Netto teruglevering per jaar',
      '',
      r.kwh == null ? '' : `${nf(r.kwh)} kWh afname per huishouden`
    )
  ].join('');
  $('g-dek').textContent =
    `Dekking: afname bekend van ${s.buurten_met_afname} van ${s.buurten_totaal} buurten, invoeding van ${s.buurten_met_invoeding}, beide van ${s.buurten_met_beide}. Kleinverbruik is berekend uit standaardprofielen; werkelijke pieken in straten kunnen hoger liggen.`;
  bRows = D.buurten.filter(b => b[0] === a.g && (a.w === 'Hele gemeente' || b[1] === a.w)).sort((x, y) => (y[11] ?? -1) - (x[11] ?? -1));
  $('b-title').textContent = `Buurten in ${a.n === 'wijk' ? wn(a.w) : a.g} (${bRows.length})`;
  bTable(null);
  redraw();
}
/* ---------- gebiedsprofiel: warmte, laden, kansen, ruimte ---------- */
async function extG() {
  const el = $('g-ext');
  if (!el) return;
  try {
    await Promise.all([loadWA(), loadLG(), loadIbis(), loadWB()]);
  } catch (e) {
    console.error(e);
    return;
  }
  if (!Object.keys(laIB).length)
    IB.t.forEach(t => {
      try {
        (typeof t.b === 'string' ? JSON.parse(t.b.replace(/'/g, '"')) : t.b || []).forEach(([k]) => {
          (laIB[k] ??= []).push(t.n);
        });
      } catch (e) {}
    });
  const lvl = sel.b ? 'b' : sel.w === 'Hele gemeente' ? 'g' : 'w',
    k = lvl === 'b' ? sel.g + '|' + sel.w + '|' + sel.b : lvl === 'w' ? sel.g + '|' + sel.w : sel.g,
    pre = lvl === 'g' ? sel.g + '|' : k + (lvl === 'w' ? '|' : '');
  const K = (v, l, sm) => `<div class="kpi"><b>${v}</b><span>${l}</span>${sm ? `<small>${sm}</small>` : ''}</div>`,
    wa = WA[lvl][k] || [],
    lg = LG[lvl][k],
    c = lg ? laCalc(lg) : null,
    dr = WA.g;
  const bks = lvl === 'b' ? [k] : Object.keys(G.b).filter(x => x.startsWith(pre)),
    R = bkAllRows().filter(r => bks.includes(r.k));
  const dcs = LG.dc.filter(d =>
    bks.some(b => {
      const p = G.b[b];
      if (!p) return false;
      const [x0, y0, x1, y1] = bb(p);
      return d[0] >= x0 && d[0] <= x1 && d[1] >= y0 && d[1] <= y1 && ptIn(d[0], d[1], p);
    })
  );
  const ibs = [...new Set(bks.flatMap(b => laIB[b] || []))],
    wbs = WB.t.filter(t =>
      lvl === 'g' ? t.gem === sel.g : t.s && (t.wk ? t.wk === k || t.wk.startsWith(pre) : (t.b || []).some(([bk]) => bk === k || bk.startsWith(pre)))
    );
  const gm = WA.gm[sel.g] || { bg: [], bm: [] },
    sum = a => a.reduce((s, x) => s + (x || 0), 0);
  let h = `<h3 style="margin-top:28px">Warmte uit de bodem en reststromen</h3><div class="kpis">${K(nf(wa[0]) + ' GJ/ha', 'open WKO, warmte en koude per jaar', lvl !== 'g' ? 'gemeente ' + nf(dr[sel.g]?.[0]) : '')}${K(nf(wa[1]) + ' GJ/ha', 'gesloten WKO (bodemlus), warmte')}${K(nf(wa[2]) + ' GJ/ha', 'gesloten WKO, koude')}${K(nf(wa[3]) + ' GJ/ha', 'diepe geothermie op 5,5 km')}${K(nf(sum(gm.bg), 1) + ' GJ/ha', 'biogas, gemeente', 'akkerbouw, mest en GFT')}${K(nf(sum(gm.bm), 1) + ' GJ/ha', 'biomassa hout, gemeente')}</div>
   <p class="note">RVO Potentiekaarten (WarmteAtlas), rond 2014, indicatief; beschermingsgebieden en vergunningen niet meegenomen. <a href="#warmte">Naar Warmtebronnen</a></p>
   <h3 style="margin-top:28px">Laden logistiek</h3><div class="kpis">${c ? K(nf(c.nt), "vrachtauto's en trekkers van bedrijven") + K(nf(c.nb), "bestelauto's van bedrijven") + K(nf(c.e, 1) + ' MWh', 'laadvraag per werkdag op de stalling', '2030, middenscenario ElaadNL') + K(nf(c.pk, 2) + ' MW', 'extra piek, ongestuurd laden') : K('–', 'geen bedrijfsvoertuigen bekend')}${K(nf(dcs.length), 'distributiecentra (> 500 m²)', dcs.length ? nf(dcs.reduce((s, d) => s + d[2], 0) / 1e4, 1) + ' ha bebouwd' : '')}</div>
   <p class="note">CBS Rustplaatsen bedrijfsvoertuigen 2024; kentallen ElaadNL Outlook Logistiek 2025; distributiecentra TU Delft 2021. <a href="#laden">Naar Laden logistiek</a></p>
   <h3 style="margin-top:28px">Ruimtelijke ontwikkeling</h3><div class="kpis">${K(nf(wbs.length), 'woningbouwplannen', nf(sum(wbs.map(t => t.netto))) + ' woningen netto')}${K(nf(ibs.length), 'bedrijventerreinen (IBIS)', ibs.slice(0, 4).map(esc).join(', ') + (ibs.length > 4 ? ' …' : ''))}</div>
   <h3 style="margin-top:28px">Kansen voor oplossingen${lvl === 'b' ? '' : ' in de buurten'}</h3>`;
  if (lvl === 'b' && R[0]) {
    const r = R[0];
    h += `<div class="osc" style="max-width:640px">${BKO.slice()
      .sort((a, b) => r.sc[b.id].s - r.sc[a.id].s)
      .map(o => {
        const v = r.sc[o.id].s,
          [lv, lc] = bkLev(v);
        return `<div class="osr" style="cursor:default"><span class="osn">${o.n}</span><span class="osv"><small style="color:${lc}">${lv}</small><b>${v}</b></span><span class="ost"><i style="width:${v}%;background:${o.c}"></i></span></div>`;
      })
      .join('')}</div>`;
  } else {
    const top = BKO.map(o => {
      const b = R.slice()
        .sort((x, y) => y.sc[o.id].s - x.sc[o.id].s)
        .filter(x => x.sc[o.id].s >= 40)
        .slice(0, 3);
      return `<div class="card"><h3><i class="vlakje" style="background:${o.c}"></i>${esc(o.n)}</h3>${b.length ? `<p class="sm" style="margin-top:6px">${b.map(x => `<a href="#gebied" data-go="${esc(x.g + '|' + x.w + '|' + x.b)}">${esc(x.b)}</a> (${x.sc[o.id].s})`).join('<br>')}</p>` : '<p class="sm mute" style="margin-top:6px">Geen buurt boven 40.</p>'}</div>`;
    }).join('');
    h += `<div class="grid4" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px">${top}</div>`;
  }
  h += `<p class="note">Score 0–100 per buurt; uitleg en kaart op <a href="#oplossingen">Oplossingen per gebied</a>.</p>` + (await ebGP());
  el.innerHTML = h;
}
/* ---------- events ---------- */
$('gem').onchange = e => {
  sel = { g: e.target.value, w: 'Hele gemeente', b: null };
  allB = false;
  save();
  renderGebied();
};
$('wijk').onchange = e => {
  sel.w = e.target.value;
  sel.b = null;
  allB = false;
  save();
  renderGebied();
};
$('buurt').onchange = e => {
  sel.b = e.target.value || null;
  allB = false;
  save();
  renderGebied();
};
$('b-tab').onclick = e => {
  const tr = e.target.closest('tr[data-k]');
  if (tr) {
    const [g, w, b] = tr.dataset.k.split('|');
    go(g, w, b);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
};
$('b-more').onclick = () => {
  allB = true;
  bTable(sel.b);
};
$('cp-b').onclick = e =>
  copy(e.target, [
    [
      'Gemeente',
      'Wijk',
      'Buurt',
      'Afname MWh',
      'Teruglevering MWh',
      'Terug %',
      'Piek afname MW',
      'Piek terug MW',
      'Data',
      'Huishoudens',
      'Piek afname kW/hh',
      'Piek terug kW/hh'
    ],
    ...bRows
  ]);
