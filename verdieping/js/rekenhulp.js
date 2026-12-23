/* ---------- Rekenhulp (#kansen) ---------- */

let KS = null,
  kSel = 'ZYV',
  kMode = 'piek',
  kInit = false,
  kRes = null,
  kRows = [];
const KT = [
  [
    'Opslag',
    'var(--lilac)',
    'Een batterij vangt het overschot op de zonnigste uren op en levert het in de avond terug. Kansrijk waar teruglevering vastloopt, de piek een beperkt aantal uren duurt en het overschot dezelfde dag elders in het gebied nodig is.',
    'piekduur kort · overschot zelfde dag nodig · wachtrij teruglevering'
  ],
  [
    'Aftoppen en slim combineren',
    'var(--inv)',
    'Zonneparken leveren op de paar zonnigste uren niet alles terug, of delen een aansluiting met een windpark (cable pooling). Kost weinig energie als de piek kort is.',
    'piek kort · weinig energie boven de grens'
  ],
  [
    'Flexibele afname',
    'var(--af)',
    'Slim laden, warmtepompen en bedrijfsprocessen verschuiven verbruik naar rustiger uren of naar zonnige uren. Kansrijk waar afname vastloopt en de piek kort duurt.',
    'wachtrij afname · korte avondpiek'
  ],
  [
    'Energiehub',
    'var(--goed)',
    'Bedrijven delen aansluitingen of afspraken met de netbeheerder, zodat opwek van de een het verbruik van de ander dekt. Kansrijk waar grote opwek en groot verbruik dicht bij elkaar liggen en het net in beide richtingen vol zit.',
    'beide richtingen vol · opwek en verbruik grootverbruik op hetzelfde uur'
  ]
];
function kDirs(id) {
  const v = N.vg[id],
    k = KS.vg[id],
    r = VR?.vg?.[id] || {},
    o = [];
  if (!v || !k) return o;
  const qo = v.op >= 2 || v.cap?.win > 0,
    qa = v.af >= 2 || v.cap?.waf > 0;
  if (qo && k.tl25.uren <= 250 && k.dmatch >= 0.5) o.push(['Opslag', 'var(--lilac)']);
  if (qo && k.tl25.uren <= 200) o.push(['Aftoppen', `var(--inv)`]);
  if (qa && k.af25.uren <= 500) o.push(['Flexibele afname', 'var(--af)']);
  if (qa && qo && (r.zb || 0) + (r.wb || 0) >= 5) o.push(['Energiehub', 'var(--goed)']);
  if ((qo && k.tl25.uren > 250) || (qa && k.af25.uren > 500)) o.push(['Lange piek: flex helpt beperkt', 'var(--mute)']);
  if (!qa && !qo) o.push(['Geen wachtrij', 'var(--mute)']);
  return o;
}
const kchip = ([t, c]) => `<span class="chip" style="--c:${c};margin:2px 4px 2px 0">${esc(t)}</span>`;
function renderKTypes() {
  $('k-types').innerHTML = KT.map(
    t =>
      `<div class="card"><h3><i class="vlakje" style="background:${t[1]}"></i>${t[0]}</h3><p class="sm" style="margin-top:8px">${t[2]}</p><p class="sm mute" style="margin-top:8px">Herken je aan: ${t[3]}</p></div>`
  ).join('');
}
function renderKTab() {
  kRows = vgMain()
    .map(id => ({ id, v: N.vg[id], k: KS.vg[id], r: VR?.vg?.[id] || {} }))
    .filter(x => x.k);
  $('k-tab').innerHTML =
    '<thead><tr><th class="l">Voedingsgebied</th><th class="l">Eerste richting</th><th class="l">Wachtrij</th><th>Netto piek terug / af</th><th>Piekduur terug / af</th><th>Batterij −25% terug</th><th>Batterij −25% af</th><th>Zelfde dag nodig</th><th>Zon in aanleg</th></tr></thead><tbody>' +
    kRows
      .map(
        ({ id, v, k, r }) =>
          `<tr class="click" data-kvg="${esc(id)}"><td>${esc(v.n)}</td><td class="l" style="white-space:normal">${kDirs(id).map(kchip).join('')}</td><td class="l">${capChip(v.af)} ${capChip(v.op)}</td><td>${nf(k.ptl, 1)} / ${nf(k.paf, 1)} MW</td><td>${nf(k.tl25.uren)} / ${nf(k.af25.uren)} u</td><td>${nf(k.tl25.mw, 1)} MW · ${nf(k.tl25.mwh)} MWh</td><td>${nf(k.af25.mw, 1)} MW · ${nf(k.af25.mwh)} MWh</td><td>${nf(k.dmatch * 100)}%</td><td>${r.za ? nf(r.za, 1) + ' MW' : '–'}</td></tr>`
      )
      .join('') +
    '</tbody>';
}
function renderKHub() {
  const H = KS.hub,
    rows = Object.entries(H).sort((a, b) => b[1].gwh - a[1].gwh);
  $('k-hub').innerHTML =
    '<thead><tr><th class="l">Gemeente</th><th>Afname grootverbruik</th><th>Teruglevering grootverbruik</th><th>Uitwisselbaar op hetzelfde uur</th><th>Op dezelfde dag</th><th>Zon en wind grootverbruik</th><th class="l">Lezing</th></tr></thead><tbody>' +
    rows
      .map(([g, h]) => {
        const r = VR?.g?.[g] || {};
        const l =
          h.gin < 5
            ? 'Weinig opwek bij grote aansluitingen'
            : h.gin > h.gaf * 3
              ? 'Veel meer opwek dan verbruik: hub alleen met opslag of nieuwe afnemers (bijv. elektrolyse, warmte)'
              : h.gwh >= 20
                ? 'Kansrijk: veel opwek en verbruik op dezelfde uren'
                : 'Beperkt: kijk per bedrijventerrein';
        return `<tr class="click" data-go="${esc(g + '|Hele gemeente')}"><td>${esc(g)}</td><td>${nf(h.gaf, 1)} GWh</td><td>${nf(h.gin, 1)} GWh</td><td><b>${nf(h.gwh, 1)} GWh</b> <span class="mute">(${nf(h.sim * 100)}%)</span></td><td>${nf(h.dag * 100)}%</td><td>${nf(r.zb || 0)} MW zon${r.wb ? ', ' + nf(r.wb) + ' MW wind' : ''}${r.za >= 0.5 ? ` (+${nf(r.za)} in aanleg)` : ''}</td><td class="l" style="white-space:normal">${l}</td></tr>`;
      })
      .join('') +
    '</tbody>';
}
/* simulatie */
function kSeries(id) {
  const H = SR.h,
    af = new Float64Array(H),
    iv = new Float64Array(H);
  const js = id === '_drenthe' ? SR.vg.map((_, j) => j) : [SR.vg.indexOf(id)];
  for (const j of js)
    for (let h = 0; h < H; h++) {
      af[h] += sv(j, 0, h);
      iv[h] += sv(j, 1, h);
    }
  return { af, iv };
}
let kDay = null;
function kRun(mode) {
  const { af, iv } = kSeries(kSel),
    H = SR.h,
    n0 = new Float64Array(H);
  for (let h = 0; h < H; h++) n0[h] = af[h] - iv[h];
  if (!kDay) {
    kDay = new Int32Array(H);
    let d = -1,
      prev = '';
    for (let h = 0; h < H; h++) {
      const s = hT(h).toISOString().slice(0, 10);
      if (s !== prev) {
        d++;
        prev = s;
      }
      kDay[h] = d;
    }
  }
  const BP = +$('k-bp').value,
    BE = BP * +$('k-bh').value,
    FA = +$('k-fa').value / 100,
    CT = +$('k-ct').value / 100,
    PV = +$('k-pv').value;
  const ivmax = Math.max(...iv) || 1,
    n = Float64Array.from(n0);
  if (PV > 0) for (let h = 0; h < H; h++) n[h] -= (PV * iv[h]) / ivmax;
  const pa0 = Math.max(0, ...n0),
    pt0 = Math.max(0, ...n0.map(x => -x));
  let shifted = 0,
    unshift = 0;
  if (FA < 1) {
    const T = FA * Math.max(0, ...n);
    let s = 0;
    while (s < H) {
      let e = s;
      while (e < H && kDay[e] === kDay[s]) e++;
      let E = 0;
      const room = [];
      for (let h = s; h < e; h++) {
        if (n[h] > T) E += n[h] - T;
        else room.push(h);
      }
      if (E > 0) {
        room.sort((a, b) => n[a] - n[b]);
        let R = room.reduce((a, h) => a + Math.max(0, T - n[h]), 0),
          mv = Math.min(E, R),
          f = mv / E;
        for (let h = s; h < e; h++) if (n[h] > T) n[h] -= (n[h] - T) * f;
        let left = mv;
        for (const h of room) {
          if (left <= 0) break;
          const add = Math.min(T - n[h], left);
          n[h] += add;
          left -= add;
        }
        shifted += mv;
        unshift += E - mv;
      }
      s = e;
    }
  }
  const soc = new Float64Array(H);
  let q = BE / 2,
    dis = 0;
  const ef = Math.sqrt(0.9),
    Ttl = 0.75 * Math.max(0, ...n.map(x => -x)),
    Taf = FA < 1 ? FA * pa0 : 0.75 * Math.max(0, ...n);
  if (BP > 0)
    for (let h = 0; h < H; h++) {
      const hr = hT(h).getUTCHours(),
        night = hr >= 20 || hr < 6;
      if (mode === 'piek' && night && n[h] < 0.8 * Taf && n[h] > -0.8 * Ttl) {
        const d = Math.min(BP, q * ef, 0.8 * Ttl + n[h]);
        if (d > 0) {
          q -= d / ef;
          n[h] -= d;
          dis += d;
        }
        soc[h] = q;
        continue;
      }
      if (n[h] < 0) {
        const lim = mode === 'lokaal' ? -n[h] : Math.max(0, -n[h] - Ttl);
        const c = Math.min(BP, lim, (BE - q) / ef);
        q += c * ef;
        n[h] += c;
      } else {
        const lim = mode === 'lokaal' ? n[h] : n[h] > Taf ? n[h] - Taf : hr >= 17 && hr <= 23 ? n[h] : 0;
        const d = Math.min(BP, lim, q * ef);
        q -= d / ef;
        n[h] -= d;
        dis += d;
      }
      soc[h] = q;
    }
  let cut = 0;
  const Tct = CT * pt0;
  if (CT < 1)
    for (let h = 0; h < H; h++)
      if (-n[h] > Tct) {
        cut += -n[h] - Tct;
        n[h] = -Tct;
      }
  const tl = x => Math.max(0, ...x.map(v => -v)),
    etl0 = iv.reduce((a, _, h) => a + Math.max(0, -n0[h]), 0) + ((PV * iv.reduce((a, b) => a + b, 0)) / ivmax) * 0;
  return {
    mode,
    Ttl,
    Taf,
    n0,
    n,
    soc,
    BE,
    pt0,
    pa0,
    pt1: tl(n),
    pa1: Math.max(0, ...n),
    cut,
    shifted,
    unshift,
    cyc: BE ? dis / BE : 0,
    h0: n0.reduce((a, v) => a + (v < 0), 0),
    h1: n.reduce((a, v) => a + (v < -0.05), 0),
    etl: n0.reduce((a, v) => a + Math.max(0, -v), 0)
  };
}
let kBest = null,
  kAuto = true;
function kGain(r) {
  const v = N.vg[kSel],
    c = v?.cap || {};
  let qo = v ? v.op >= 2 || c.win > 0 : 1,
    qa = v ? v.af >= 2 || c.waf > 0 : 1;
  if (!qo && !qa) qo = qa = 1;
  return (qo && r.pt0 > 0 ? (r.pt0 - r.pt1) / r.pt0 : 0) + (qa && r.pa0 > 0 ? (r.pa0 - r.pa1) / r.pa0 : 0);
}
function kSim() {
  if (+$('k-bp').value > 0) {
    const a = kRun('piek'),
      b = kRun('lokaal'),
      ga = kGain(a),
      gb = kGain(b);
    kBest = { mode: gb >= ga - 0.01 ? 'lokaal' : 'piek', a, b, ga, gb };
    if (kAuto) kMode = kBest.mode;
  } else kBest = null;
  $$('#k-bm button').forEach(x => {
    x.setAttribute('aria-pressed', String(x.dataset.v === kMode));
    x.querySelector('.rec')?.remove();
    if (kBest && x.dataset.v === kBest.mode) x.insertAdjacentHTML('beforeend', '<span class="rec">beste hier</span>');
  });
  kRes = kBest ? (kMode === 'piek' ? kBest.a : kBest.b) : kRun(kMode);
  renderKRes();
}
function renderKRes() {
  const r = kRes,
    v = N.vg[kSel],
    c = v?.cap || {},
    K = (val, l, cl, sm) => `<div class="kpi"><b class="${cl || ''}">${val}</b><span>${l}</span>${sm ? `<small>${sm}</small>` : ''}</div>`,
    dd = (a, b) => `${nf(a, 1)} → <em style="font-style:normal;color:var(--ink)">${nf(b, 1)}</em>`;
  $('k-bp-l').textContent = nf(+$('k-bp').value, 1) + ' MW';
  $('k-bh-l').textContent = $('k-bh').value + ' uur (' + nf(+$('k-bp').value * +$('k-bh').value) + ' MWh)';
  $('k-fa-l').textContent = +$('k-fa').value >= 100 ? 'uit' : $('k-fa').value + '% van de piek';
  $('k-ct-l').textContent = +$('k-ct').value >= 100 ? 'uit' : $('k-ct').value + '% van de piek';
  $('k-pv-l').textContent = $('k-pv').value + ' MW';
  const za = kSel === '_drenthe' ? Object.values(VR?.g || {}).reduce((a, g) => a + (g.za || 0), 0) : VR?.vg?.[kSel]?.za;
  $('k-pv-n').textContent = za ? `In dit gebied is ${nf(za, 1)} MW zon op grootverbruik in aanleg (Enexis).` : '';
  $('k-kpi').innerHTML = [
    K(
      dd(r.pt0, r.pt1) + ' MW',
      'Hoogste netto teruglevering',
      'inv',
      c.ain && v.dr >= 50 ? `aanwezige capaciteit teruglevering ${nf(c.ain)} MW · wachtrij ${nf(c.win || 0, 1)} MW` : ''
    ),
    K(
      dd(r.pa0, r.pa1) + ' MW',
      'Hoogste netto afname',
      'af',
      c.aaf && v.dr >= 50 ? `aanwezige capaciteit afname ${nf(c.aaf)} MW · wachtrij ${nf(c.waf || 0, 1)} MW` : ''
    ),
    K(nf(r.cut) + ' MWh', 'Afgetopte teruglevering per jaar', '', r.etl ? `${nf((r.cut / r.etl) * 100, 1)}% van de netto teruglevering` : ''),
    K(nf(r.shifted) + ' MWh', 'Verschoven afname per jaar', '', r.unshift > 1 ? `${nf(r.unshift)} MWh kon niet binnen de dag worden verschoven` : ''),
    K(r.BE ? nf(r.cyc) + ' cycli' : '–', 'Batterij: volledige cycli per jaar', '', r.BE ? 'meer cycli = beter benut' : ''),
    K(`${nf(r.h0)} → ${nf(r.h1)} u`, 'Uren met netto teruglevering', 'inv', '')
  ].join('');
  const dt = r.pt0 - r.pt1,
    da = r.pa0 - r.pa1,
    s = [];
  if (dt > 0.05)
    s.push(`daalt de hoogste netto teruglevering met ${nf(dt, 1)} MW${c.win && v?.dr >= 50 ? ` (de wachtrij voor teruglevering is ${nf(c.win, 1)} MW)` : ''}`);
  if (da > 0.05) s.push(`daalt de hoogste netto afname met ${nf(da, 1)} MW${c.waf && v?.dr >= 50 ? ` (wachtrij afname ${nf(c.waf, 1)} MW)` : ''}`);
  if (r.pt1 > r.pt0 + 0.05) s.push(`stijgt de hoogste teruglevering met ${nf(r.pt1 - r.pt0, 1)} MW`);
  const bat = '';
  {
    const B = kBest,
      el = $('k-bm-n');
    if (!B) el.textContent = '';
    else {
      const d = r =>
          [r.pt0 - r.pt1 > 0.05 ? `teruglevering −${nf(r.pt0 - r.pt1, 1)} MW` : '', r.pa0 - r.pa1 > 0.05 ? `afname −${nf(r.pa0 - r.pa1, 1)} MW` : '']
            .filter(Boolean)
            .join(', ') || 'geen lagere piek',
        nm = { piek: 'Pieken scheren', lokaal: 'Zoveel mogelijk lokaal gebruiken' },
        o = B.mode === 'piek' ? 'lokaal' : 'piek';
      el.innerHTML = `<b>${nm[B.mode]}</b> werkt hier het beste voor de wachtrij: ${d(B.mode === 'piek' ? B.a : B.b)}. ${nm[o]}: ${d(B.mode === 'piek' ? B.b : B.a)}.${B.mode === 'piek' ? ' Bij lokaal gebruiken is de batterij vaak al vol voordat de piek komt.' : ' Lokaal gebruiken helpt hier meer: het overschot is dezelfde dag weer nodig, dus de batterij is op tijd leeg voor de volgende piek.'}`;
    }
  }
  $('k-drv').textContent = s.length
    ? 'Met deze maatregelen ' +
      s.join(', en ') +
      '. Indicatief: of dat ruimte geeft voor nieuwe aansluitingen, hangt ook af van het hoogspanningsnet en de aansluitingen die niet in de buurtdata zitten.' +
      bat
    : 'Zet hiernaast een maatregel aan om het effect te zien.' + bat;
  redraw();
}
function kTint(o, L, W, R, Y, top, bot, nol) {
  return (
    `<rect x="${L}" y="${top}" width="${W - L - R}" height="${Math.max(0, Y(0) - top)}" fill="var(--af)" opacity=".05"/><rect x="${L}" y="${Y(0)}" width="${W - L - R}" height="${Math.max(0, bot - Y(0))}" fill="var(--inv)" opacity=".06"/>` +
    (nol
      ? ''
      : (Y(0) - top > 20
          ? `<text x="${W - R - 6}" y="${Y(0) - 6}" text-anchor="end" font-size="11" font-weight="600" fill="var(--ink)" stroke="var(--card)" stroke-width="3" paint-order="stroke">afname</text>`
          : '') +
        (bot - Y(0) > 20
          ? `<text x="${L + 6}" y="${Y(0) + 15}" font-size="11" font-weight="600" fill="var(--ink)" stroke="var(--card)" stroke-width="3" paint-order="stroke">teruglevering</text>`
          : ''))
  );
}
function kDiff(xs, a, b, X, Y) {
  let p = '';
  xs.forEach((i, k) => (p += (k ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(a[i]).toFixed(1)));
  for (let k = xs.length - 1; k >= 0; k--) p += 'L' + X(xs[k]).toFixed(1) + ' ' + Y(b[xs[k]]).toFixed(1);
  return `<path d="${p}Z" fill="var(--goed)" opacity=".3"/>`;
}
fig('k-dk', (s, W, H) => {
  if (!kRes) return;
  const a = [...kRes.n0].sort((x, y) => y - x),
    b = [...kRes.n].sort((x, y) => y - x),
    N2 = a.length,
    st = Math.max(1, Math.floor(N2 / 600)),
    c = N.vg[kSel]?.cap || {},
    dr = N.vg[kSel]?.dr >= 50;
  const dm = Math.max(...a.map(Math.abs), ...b.map(Math.abs), 1),
    caps = dr
      ? [
          [c.aaf, 'capaciteit afname'],
          [c.ain ? -c.ain : null, 'capaciteit teruglevering']
        ].filter(v => v[0] != null && Math.abs(v[0]) <= dm * 1.6)
      : [];
  const mx = Math.max(...a, ...b, ...caps.map(x => x[0]), 1) * 1.08,
    mn = Math.min(...a, ...b, ...caps.map(x => x[0]), -1) * 1.08,
    L = 44,
    R = 14,
    T = 6,
    B = 24,
    X = i => L + ((W - L - R) * i) / (N2 - 1),
    Y = v => T + ((H - T - B) * (mx - v)) / (mx - mn);
  let o = kTint('', L, W, R, Y, T, H - B);
  const st2 = nice((mx - mn) / 5);
  for (let v = Math.ceil(mn / st2) * st2; v <= mx; v += st2)
    o += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="${Math.abs(v) < 1e-9 ? 'var(--ink)' : 'var(--rule)'}" ${Math.abs(v) < 1e-9 ? 'stroke-width="1.2"' : ''}/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end" font-size="11" fill="var(--mute)">${nf(v)}</text>`;
  o += `<text x="4" y="${T + 10}" font-size="11" fill="var(--mute)">MW</text>`;
  (W < 520 ? [0, 0.5, 1] : [0, 0.25, 0.5, 0.75, 1]).forEach(
    f =>
      (o += `<text x="${X(f * (N2 - 1))}" y="${H - 6}" text-anchor="${f === 0 ? 'start' : f === 1 ? 'end' : 'middle'}" font-size="11" fill="var(--mute)">${f === 0 ? 'drukste uur' : f === 1 ? '8.760 u' : nf(f * N2) + ' u'}</text>`)
  );
  caps.forEach(
    ([v, l]) =>
      (o += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--ink)" stroke-dasharray="5 4" opacity=".7"/><text x="${(L + W - R) / 2}" y="${Y(v) + (v > 0 ? -5 : 13)}" text-anchor="middle" font-size="11" fill="var(--ink)" stroke="var(--card)" stroke-width="3" paint-order="stroke">${l} ${nf(Math.abs(v))} MW</text>`)
  );
  const xs = [];
  for (let i = 0; i < N2; i += st) xs.push(i);
  if (xs[xs.length - 1] !== N2 - 1) xs.push(N2 - 1);
  const P = arr => xs.map((i, k) => (k ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(arr[i]).toFixed(1)).join('');
  o +=
    kDiff(xs, a, b, X, Y) +
    `<path d="${P(a)}" fill="none" stroke="var(--mute)" stroke-opacity=".55" stroke-width="2.4"/><path d="${P(b)}" fill="none" stroke="var(--ink)" stroke-width="2"/>`;
  const dot = (i, v, lab, up) =>
    `<circle cx="${X(i)}" cy="${Y(v)}" r="3.5" fill="var(--ink)"/><text x="${X(i) + (i < N2 / 2 ? 8 : -8)}" y="${Y(v) + (up ? -6 : 14)}" text-anchor="${i < N2 / 2 ? 'start' : 'end'}" font-size="11.5" font-weight="600" fill="var(--ink)" stroke="var(--card)" stroke-width="3" paint-order="stroke">${lab}</text>`;
  if (kRes.pa0 > 0)
    o += dot(0, b[0], kRes.pa0 - kRes.pa1 > 0.05 ? `hoogste afname ${nf(kRes.pa0, 1)} → ${nf(kRes.pa1, 1)} MW` : `hoogste afname ${nf(kRes.pa1, 1)} MW`, false);
  if (kRes.pt0 > 0)
    o += dot(
      N2 - 1,
      b[N2 - 1],
      kRes.pt0 - kRes.pt1 > 0.05 ? `hoogste teruglevering ${nf(kRes.pt0, 1)} → ${nf(kRes.pt1, 1)} MW` : `hoogste teruglevering ${nf(kRes.pt1, 1)} MW`,
      true
    );
  s.innerHTML = o;
});
fig('k-wk', (s, W, H) => {
  if (!kRes) return;
  const { n0, n, soc, BE } = kRes;
  let hm = 0;
  for (let h = 1; h < n0.length; h++) if (n0[h] < n0[hm]) hm = h;
  const a0 = Math.max(0, hm - 84),
    a1 = Math.min(n0.length, a0 + 168),
    L = 44,
    R = 10,
    T = 18,
    bat = BE > 0,
    HB = bat ? Math.min(70, H * 0.22) : 0,
    B = 22 + HB + (bat ? 18 : 4),
    Hm = H - B;
  document.querySelectorAll('.kbleg').forEach(e => (e.hidden = !bat));
  const seg = [...n0.slice(a0, a1), ...n.slice(a0, a1)],
    mx = Math.max(1, ...seg) * 1.1,
    mn = Math.min(-1, ...seg) * 1.1,
    X = i => L + ((W - L - R) * (i - a0)) / (a1 - a0 - 1),
    Y = v => T + ((Hm - T) * (mx - v)) / (mx - mn);
  let o =
    kTint('', L, W, R, Y, T, Hm, 1) +
    `<text x="${L}" y="${T - 5}" font-size="11" font-weight="600" fill="var(--ink)">afname</text><text x="${L}" y="${Hm + 12}" font-size="11" font-weight="600" fill="var(--ink)">teruglevering</text>`;
  const st2 = nice((mx - mn) / 4);
  for (let v = Math.ceil(mn / st2) * st2; v <= mx; v += st2)
    o += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="${Math.abs(v) < 1e-9 ? 'var(--ink)' : 'var(--rule)'}"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end" font-size="11" fill="var(--mute)">${nf(v)}</text>`;
  o += `<text x="${W - R}" y="${T - 5}" text-anchor="end" font-size="11" fill="var(--mute)">MW</text>`;
  for (let h = a0; h < a1; h++) {
    const d = hT(h),
      hr = d.getUTCHours();
    if (hr === 0 && h > a0) o += `<line x1="${X(h)}" x2="${X(h)}" y1="${T}" y2="${H - 22}" stroke="var(--rule)"/>`;
    if (hr === 12) o += `<text x="${X(h)}" y="${H - 6}" text-anchor="middle" font-size="11" fill="var(--mute)">${d.getUTCDate()} ${MND[d.getUTCMonth()]}</text>`;
  }
  if (bat && kRes.mode === 'piek') {
    [
      [-kRes.Ttl, 'grens batterij laden'],
      [kRes.Taf, 'grens batterij ontladen']
    ].forEach(([v, l]) => {
      if (v > mn && v < mx && Math.abs(v) > 0.05)
        o += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--lilac)" stroke-dasharray="3 3"/><text x="${W - R}" y="${Y(v) + (v > 0 ? -4 : 12)}" text-anchor="end" font-size="10.5" fill="var(--lilac)">${l}</text>`;
    });
  }
  const xs = [];
  for (let h = a0; h < a1; h++) xs.push(h);
  const P = arr => xs.map((h, k) => (k ? 'L' : 'M') + X(h).toFixed(1) + ' ' + Y(arr[h]).toFixed(1)).join('');
  o +=
    kDiff(xs, n0, n, X, Y) +
    `<path d="${P(n0)}" fill="none" stroke="var(--mute)" stroke-opacity=".55" stroke-width="2.2"/><path d="${P(n)}" fill="none" stroke="var(--ink)" stroke-width="2"/>`;
  if (bat) {
    const y0 = Hm + 18,
      y1 = y0 + HB,
      YB = f => y1 - (y1 - y0) * f;
    let p = `M${X(a0)} ${y1}`;
    xs.forEach(h => (p += `L${X(h).toFixed(1)} ${YB(soc[h] / BE).toFixed(1)}`));
    o += `<rect x="${L}" y="${y0}" width="${W - L - R}" height="${HB}" fill="var(--rule)" opacity=".4"/><path d="${p}L${X(a1 - 1)} ${y1}Z" fill="var(--lilac)" opacity=".8"/><text x="${L - 6}" y="${y0 + 9}" text-anchor="end" font-size="10.5" fill="var(--mute)">vol</text><text x="${L - 6}" y="${y1}" text-anchor="end" font-size="10.5" fill="var(--mute)">leeg</text><text x="${L + 6}" y="${y0 + 12}" font-size="11" font-weight="600" fill="var(--ink)">Batterij (${nf(BE)} MWh)</text>`;
  }
  s.innerHTML = o;
});
function kPick(id, scroll) {
  kSel = id;
  kAuto = true;
  $('k-sel').value = id;
  const k = KS.vg[id];
  if (k) {
    $('k-bp').max = Math.max(5, Math.ceil(Math.max(k.ptl, k.paf)));
    $('k-pv').max = Math.max(10, Math.ceil(((VR?.vg?.[id]?.za || k.ptl) * 1.5) / 5) * 5);
    if (+$('k-bp').value > 0) {
      const t = k.tl25.mw >= k.af25.mw ? k.tl25 : k.af25;
      $('k-bp').value = Math.max(0.5, Math.round(t.mw * 2) / 2);
      $('k-bh').value = Math.min(8, Math.max(1, Math.ceil(t.mwh / Math.max(t.mw, 0.1))));
    }
  }
  for (const x of ['k-bp', 'k-pv']) if (+$(x).value > +$(x).max) $(x).value = $(x).max;
  kSim();
  if (scroll) $('k-sim-band').scrollIntoView({ behavior: 'smooth' });
}
async function renderKansen() {
  if (!N) return;
  if (!kInit) {
    kInit = true;
    try {
      KS = await haalJson('kansen');
      await loadStroom();
    } catch (e) {
      console.error(e);
      return;
    }
    renderKTypes();
    renderKTab();
    renderKHub();
    $('k-sel').innerHTML =
      '<option value="_drenthe">Alle Drentse buurten samen</option>' +
      vgMain()
        .map(i => `<option value="${esc(i)}">${esc(vgN(i))}</option>`)
        .join('');
    {
      const t = KS.vg[kSel].tl25;
      $('k-bp').value = Math.round(t.mw);
      $('k-bh').value = Math.min(8, Math.max(1, Math.ceil(t.mwh / Math.max(t.mw, 0.1))));
    }
    kPick(kSel, false);
  } else redraw();
}
$('k-sel').onchange = e => kPick(e.target.value, false);
['k-bp', 'k-bh', 'k-fa', 'k-ct', 'k-pv'].forEach(
  x =>
    ($(x).oninput = () => {
      clearTimeout(kSim.t);
      kSim.t = setTimeout(kSim, 60);
    })
);
$('k-bm').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  kMode = b.dataset.v;
  kAuto = false;
  kSim();
};
$('k-tab').onclick = e => {
  const tr = e.target.closest('tr[data-kvg]');
  if (tr) kPick(tr.dataset.kvg, true);
};
$('cp-k').onclick = e =>
  copy(e.target, [
    [
      'Voedingsgebied',
      'Wachtrij afname',
      'Wachtrij teruglevering',
      'Piek terug MW',
      'Piek af MW',
      'Piekduur terug u',
      'Piekduur af u',
      'Batterij -25% terug MW',
      'MWh',
      'Batterij -25% af MW',
      'MWh',
      'Zelfde dag nodig %',
      'Zon in aanleg MW',
      'Richting'
    ],
    ...kRows.map(({ id, v, k, r }) => [
      v.n,
      CAPS[v.af],
      CAPS[v.op],
      k.ptl,
      k.paf,
      k.tl25.uren,
      k.af25.uren,
      k.tl25.mw,
      k.tl25.mwh,
      k.af25.mw,
      k.af25.mwh,
      Math.round(k.dmatch * 100),
      r.za || 0,
      kDirs(id)
        .map(x => x[0])
        .join('; ')
    ])
  ]);
