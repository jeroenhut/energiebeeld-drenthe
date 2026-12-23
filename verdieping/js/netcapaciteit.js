/* ---------- Netcapaciteit (#net) ---------- */

let M4 = null,
  nLay = 'x',
  nLvl = 'buurt',
  nDir = 'af',
  selVG = null;
const CAPC = ['var(--s0)', 'var(--s1)', 'var(--s2)', 'var(--s3)'];
const CAPL = ['Capaciteit beschikbaar, geen wachtrij', 'Beperkt beschikbaar, geen wachtrij', 'In onderzoek, met wachtrij', 'Tekort aan capaciteit, met wachtrij'];
const CAPS = ['vrij', 'beperkt', 'in onderzoek', 'tekort'];
const capChip = c => (c == null || c < 0 ? '<span class="chip k-gelijk">onbekend</span>' : `<span class="chip" style="--c:${CAPC[c]}">${CAPS[c]}</span>`);
const capDist = d =>
  d
    ? [3, 2, 1, 0]
        .filter(i => d[i] >= 0.005)
        .map(i => `${CAPS[i]} ${nf(d[i] * 100)}%`)
        .join(' · ')
    : '';
const FASE = { scheduled: 'gepland', approved: 'goedgekeurd', inProgress: 'in uitvoering' };
/** Kleuren bij XL: vol als er een wachtrij is, licht als die er niet is. */
const XC = () => {
  const a = ramp('af'),
    t = ramp('tl');
  return [t[3], a[dark() ? 3 : 4], css('--mute'), t[0], a[0], neutraal()];
};
const XL = [
  'Teruglevering maatgevend én wachtrij voor teruglevering',
  'Afname maatgevend én wachtrij voor afname',
  'Pieken vergelijkbaar, wachtrij in één of beide richtingen',
  'Teruglevering maatgevend, geen wachtrij in die richting',
  'Afname maatgevend, geen wachtrij in die richting',
  'Pieken vergelijkbaar, geen wachtrij'
];
const VGP = ['#4e79a7', '#f28e2b', '#59a14f', '#e15759', '#b07aa1', '#edc948', '#76b7b2', '#9c755f', '#ff9da7', '#86bcb6', '#d37295', '#bab0ac'];
const vgN = id => N.vg[id]?.n || id;
const vgMain = () =>
  Object.keys(N.vg)
    .filter(i => N.vg[i].dr >= 50)
    .sort((a, b) => vgN(a).localeCompare(vgN(b), 'nl'));
const VGO = ['#c9b8a3', '#a6cee3', '#b2df8a', '#fdbf6f', '#cab2d6', '#e8e07a', '#8dd3c7', '#bebada', '#d9d9d9', '#fccde5', '#ccebc5', '#ffed6f'];
const vgCol = id => {
  const m = vgMain(),
    i = m.indexOf(id);
  if (i >= 0) return VGP[i % VGP.length];
  const o = Object.keys(N.vg)
    .filter(x => !m.includes(x))
    .sort();
  return VGO[o.indexOf(id) % VGO.length];
};
const bKl = b => (b && b[6] > 0 && b[7] != null ? PK(b[7] / b[6]) : null);
function xcls(kl, n) {
  if (!kl || !n) return null;
  const qa = n.af >= 2,
    qo = n.op >= 2;
  if (kl === 'terug') return qo ? 0 : 3;
  if (kl === 'afname') return qa ? 1 : 4;
  return qa || qo ? 2 : 5;
}
function n4items() {
  if (nLvl === 'buurt') {
    const map = new Map(D.buurten.map(b => [b[0] + '|' + b[1] + '|' + b[2], b]));
    return Object.keys(G.b).map(k => {
      const d = map.get(k) || null;
      return { k, p: G.b[k], b: true, d, n: N.b[k], kl: bKl(d), name: k.split('|')[2] };
    });
  }
  return D.areas.filter(a => a.n === 'wijk').map(a => ({ k: a.g + '|' + a.w, p: G.w_[a.g + '|' + a.w], d: a, n: N.w[a.g + '|' + a.w], kl: a.r.klasse, name: wn(a.w) }));
}
function n4custom() {
  if (nLay === 'vg')
    return {
      items: Object.entries(N.net2.vga).map(([k, p]) => ({ k, p, vg: k, isvg: 1 })),
      color: it => vgCol(it.vg),
      legend: '<div style="color:var(--ink);font-weight:600;width:100%">Voedingsgebieden: elk vlak heeft de kleur van het station dat het voedt</div>' + tkLeg()
    };
  const items = n4items(),
    C = CAPC,
    X = XC();
  let color, legend;
  if (nLay === 'af' || nLay === 'op') {
    color = it => (it.n ? C[it.n[nLay]] : 'var(--nodata)');
    legend =
      `<div style="color:var(--ink);font-weight:600;width:100%">Capaciteitskaart, ${nLay === 'af' ? 'afname' : 'teruglevering'}</div>` +
      C.map((c, i) => `<div><i style="background:${c};outline:1px solid var(--rule)"></i>${CAPL[i]}</div>`).join('');
  } else if (nLay === 'vg') {
    color = it => (it.n ? vgCol(it.n.vg) : 'var(--nodata)');
    legend = `<div style="color:var(--ink);font-weight:600;width:100%">Voedingsgebied met de meeste woningen in het gebied</div><div class="sm">Namen staan op de kaart; klik voor details.</div>`;
  } else {
    color = it => {
      const c = xcls(it.kl, it.n);
      return c == null ? 'var(--nodata)' : X[c];
    };
    legend =
      `<div style="color:var(--ink);font-weight:600;width:100%">Maatgevende piek (energieprofielen) × wachtrij (Capaciteitskaart)</div>` +
      XL.map((l, i) => `<div><i style="background:${X[i]}"></i>${l}</div>`).join('') +
      '<div><i style="background:var(--nodata)"></i>geen of afgeschermde data</div>';
  }
  return { items, color, legend };
}
function n4extra() {
  $('m4').classList.toggle('vgmode', nLay === 'vg');
  if (nLay !== 'vg') return '';
  return tkOverlay(vgCol);
}
function n4hi() {
  if (!selVG) return null;
  if (nLay === 'vg') return N.net2.vga[selVG] || null;
  return Object.keys(N.b)
    .filter(k => N.b[k].vg === selVG && G.b[k])
    .map(k => G.b[k])
    .join('');
}
function vgShares(n) {
  return Object.entries(n.vgd || {})
    .map(([i, s]) => `${esc(vgN(i))} ${nf(s * 100)}%`)
    .join(' · ');
}
function n4info(it) {
  if (!it) return '<p class="mute">Wijs een gebied aan op de kaart. Klik om het vast te zetten.</p>';
  const n = it.n;
  const [g, w, bn] = it.k.split('|');
  const title = it.b ? bn : wn(w),
    sub = it.b ? `${wn(w)}, ${g}` : g;
  if (!n) return `<h3>${esc(title)}</h3><p class="mute sm">${esc(sub)}</p><p style="margin-top:10px">Geen postcodes van de Capaciteitskaart in dit gebied.</p>`;
  const kl = it.kl,
    xc = xcls(kl, n);
  return `<h3>${esc(title)}</h3><p class="mute sm">${esc(sub)} · ${n.ben ? 'geen eigen postcodes; benadering via de dichtstbijzijnde postcodes' : nf(n.npc) + ' postcodes'}</p>
   <table style="margin-top:10px"><tbody><tr><td class="l">Wachtrij afname</td><td>${capChip(n.af)}</td></tr><tr><td class="l">Wachtrij teruglevering</td><td>${capChip(n.op)}</td></tr>
   <tr><td class="l">Maatgevende piek</td><td>${kl ? chip(kl) : '–'}</td></tr><tr><td class="l">Voedingsgebied</td><td style="white-space:normal">${vgShares(n)}</td></tr></tbody></table>
   ${xc != null ? `<p class="sm" style="margin-top:8px">${esc(XL[xc])}.</p>` : ''}
   <button class="pri" style="margin-top:12px" data-vg="${esc(n.vg)}">Voedingsgebied ${esc(vgN(n.vg))}</button> <button style="margin-top:12px" data-go="${esc(it.b ? it.k : g + '|' + w)}">${it.b ? 'Buurtprofiel' : 'Wijkprofiel'}</button>`;
}
const LAYX = {
  x: 'Kruisverband: waar ligt de maatgevende piek van de buurt in dezelfde richting als de wachtrij op het net? Volle kleur betekent ja: paars bij afname, goud bij teruglevering. Daar helpt alles wat die piek verlaagt (lokaal gebruik, opslag, slim laden) het meest, en daar is nieuwe vraag of opwek in die richting het lastigst in te passen.',
  af: 'Kleur van de Capaciteitskaart voor afname: is er ruimte voor nieuwe of zwaardere grootverbruikaansluitingen (groter dan 3×80 A) die stroom afnemen?',
  op: 'Kleur van de Capaciteitskaart voor teruglevering: is er ruimte voor nieuwe grootschalige opwek, zoals zonneparken?',
  vg: 'Elk vlak is een voedingsgebied, in dezelfde kleur als het station dat het voedt. Ook de stations buiten Drenthe die Drentse gebieden voeden staan erop. Lijnen en stations komen van de netkaart van TenneT. Klik op een vlak voor capaciteit, wachtrij en uitbreidingen.'
};
function nKpi() {
  const tot = { w: 0, af: 0, op: 0 };
  Object.values(N.g).forEach(g => {
    tot.w += g.gw;
    tot.af += g.gw * (g.afd[2] + g.afd[3]);
    tot.op += g.gw * (g.opd[2] + g.opd[3]);
  });
  const bs = Object.keys(N.b).map(k => {
    const r = D.buurten.find(b => b[0] + '|' + b[1] + '|' + b[2] === k);
    return xcls(bKl(r), N.b[k]);
  });
  const c0 = bs.filter(x => x === 0).length,
    c1 = bs.filter(x => x === 1).length;
  const t = N.tg.Drenthe || {},
    K = (v, l, c, sm) => `<div class="kpi"><b class="${c || ''}">${v}</b><span>${l}</span>${sm ? `<small>${sm}</small>` : ''}</div>`;
  $('n-kpi').innerHTML = [
    K(
      nf((tot.af / tot.w) * 100) + '%',
      'van de woningen ligt in een gebied met een wachtrij voor afname',
      'af',
      'Status in onderzoek of tekort, gewogen naar woningen'
    ),
    K(
      nf((tot.op / tot.w) * 100) + '%',
      'van de woningen ligt in een gebied met een wachtrij voor teruglevering',
      'inv',
      'Op het regionale net; daarbovenop zit TenneT vol voor teruglevering'
    ),
    K(
      `${nf(t.ain)} / ${nf(t.bin)} MW`,
      'TenneT 110 kV Drenthe, teruglevering: aanwezig / benodigd',
      '',
      `wachtrij ${nf(t.win)} MW · verwacht opgelost ${t.oin || '–'} (Capaciteitskaart)`
    ),
    K(`${c0} · ${c1}`, 'buurten waar de eigen piek in dezelfde richting ligt als de wachtrij', '', `${c0} teruglevering, ${c1} afname; zie de kaartlaag Kruisverband`)
  ].join('');
}
function barLeg() {
  $('n-barleg').innerHTML =
    `<span><i class="sw" style="background:transparent;outline:1.5px solid var(--ink)"></i>aanwezige capaciteit</span><span><i class="sw" style="background:${nDir === 'af' ? 'var(--af)' : 'var(--inv)'}"></i>benodigd (vastgelegd)</span><span><i class="sw hatch"></i>wachtrij</span><span><i style="background:var(--ink);width:3px;height:14px"></i>hoogste gemeten netto ${nDir === 'af' ? 'afname' : 'teruglevering'}, energieprofielen</span><span>MW</span>`;
}
function renderBars() {
  barLeg();
  const k = nDir === 'af' ? ['aaf', 'baf', 'waf', 'nma', 'tnma', 'af'] : ['ain', 'bin', 'win', 'nmt', 'tnmt', 'op'];
  const rows = vgMain().map(i => {
    const v = N.vg[i],
      c = v.cap || {};
    return { i, v, a: c[k[0]], b: c[k[1]], q: c[k[2]], p: v.ep?.[k[3]], t: v.ep?.[k[4]], col: v[k[5]] };
  });
  const mx = Math.max(...rows.flatMap(r => [r.a || 0, (r.b || 0) + (r.q || 0), r.p || 0])) * 1.04,
    P = x => ((x / mx) * 100).toFixed(2) + '%',
    fc = nDir === 'af' ? 'var(--af)' : 'var(--inv)';
  $('n-bars').innerHTML = rows
    .map(
      r => `<button class="vgr ${r.i === selVG ? 'on' : ''}" data-vg="${esc(r.i)}"><span class="vgn"><b>${esc(r.v.n)}</b> ${capChip(r.col)}<small>${esc(r.v.gem.slice(0, 3).join(', '))}${r.v.gem.length > 3 ? ' e.a.' : ''}${r.v.dn ? ' · deelnet ' + esc(r.v.dn) : ''}</small></span>
    <span class="vgb">${r.a != null ? `<i class="tr" style="width:${P(r.a)}"></i>` : ''}${r.b != null ? `<i class="fl" style="width:${P(r.b)};background:${fc}"></i>` : ''}${r.q ? `<i class="hatch q" style="left:${P(r.b || 0)};width:${P(r.q)}"></i>` : ''}${r.p != null ? `<i class="pk" style="left:${P(r.p)}"></i>` : ''}</span>
    <span class="vgv">${r.a == null ? 'capaciteit niet gepubliceerd' : `${nf(r.a)} aanwezig · ${r.b == null ? 'benodigd –' : nf(r.b) + ' benodigd'} · ${nf(r.q || 0)} wachtrij`}<br><span class="mute">gemeten piek ${nf(r.p, 1)} MW${r.t ? ', ' + mom(r.t) : ''}</span></span></button>`
    )
    .join('');
  const out = Object.keys(N.vg)
    .filter(i => N.vg[i].dr < 50)
    .sort((a, b) => N.vg[b].npc - N.vg[a].npc);
  $('n-out').innerHTML =
    '<thead><tr><th class="l">Voedingsgebied</th><th>Drentse postcodes</th><th>Deel in Drenthe</th><th class="l">Afname</th><th class="l">Teruglevering</th><th>Opgelost afname</th><th>Opgelost terug</th><th class="l">Gemeenten</th></tr></thead><tbody>' +
    out
      .map(i => {
        const v = N.vg[i],
          c = v.cap || {};
        return `<tr class="click" data-vg="${esc(i)}"><td>${esc(v.n)}</td><td>${nf(v.npc)}</td><td>${nf(v.dr)}%</td><td class="l">${capChip(v.af)}</td><td class="l">${capChip(v.op)}</td><td>${c.oaf || '–'}</td><td>${c.oin || '–'}</td><td class="l">${esc(v.gem.join(', '))}</td></tr>`;
      })
      .join('') +
    '</tbody>';
}
function pickVG(i, scroll) {
  if (!N.vg[i]) return;
  selVG = i;
  $('nd-sel').value = i;
  renderBars();
  renderDetail();
  if (M4) M4.hilite();
  if (scroll) $('n-detail-band').scrollIntoView({ behavior: 'smooth' });
}
function renderDetail() {
  $('nd-sel').value = selVG;
  const i = selVG,
    v = N.vg[i],
    c = v.cap || {},
    e = v.ep || {};
  $('nd-title').textContent = `Voedingsgebied ${v.n}`;
  $('nd-sub').textContent =
    `Station ${v.st.replace(/^Station\s+/, '')} · ${v.rnb.join(', ')} · ${nf(v.npc)} Drentse postcodes (${nf(v.dr)}% van het gebied) · ${v.gem.join(', ')}`;
  const t = [];
  if (c.aaf != null && c.baf != null)
    t.push(
      c.baf > c.aaf
        ? `voor afname is meer capaciteit vastgelegd (${nf(c.baf)} MW) dan het net aankan (${nf(c.aaf)} MW)`
        : `voor afname is ${nf((c.baf / c.aaf) * 100)}% van de aanwezige capaciteit vastgelegd`
    );
  if (c.ain != null && c.bin != null)
    t.push(
      c.bin > c.ain
        ? `voor teruglevering is ${nf(c.bin / c.ain, 1)}× zoveel vastgelegd als het net aankan (${nf(c.bin)} tegen ${nf(c.ain)} MW)`
        : `voor teruglevering ${nf((c.bin / c.ain) * 100)}%`
    );
  if (c.waf || c.win) t.push(`in de wachtrij staat ${nf(c.waf || 0, 1)} MW afname en ${nf(c.win || 0, 1)} MW teruglevering`);
  if (e.nma != null && v.dr >= 50)
    t.push(
      `de Drentse buurten in dit gebied belastten het net op hun zwaarst met ${nf(e.nma, 1)} MW netto afname (${mom(e.tnma)}) en ${nf(e.nmt, 1)} MW netto teruglevering (${mom(e.tnmt)})`
    );
  $('nd-drv').textContent = t.length ? t[0][0].toUpperCase() + t.join('; ').slice(1) + '.' : '';
  const K = (val, l, cl, sm) => `<div class="kpi"><b class="${cl || ''}">${val}</b><span>${l}</span>${sm ? `<small>${sm}</small>` : ''}</div>`;
  const tn = v.tn || {},
    dn = v.dn ? N.rap.deelnet.find(d => d.n === v.dn) : null;
  $('nd-kpi').innerHTML =
    [
      K(capChip(v.af), 'Afname, Capaciteitskaart', '', capDist(v.afd) + (c.oaf ? ` · verwacht opgelost ${c.oaf}` : '')),
      K(capChip(v.op), 'Teruglevering, Capaciteitskaart', '', capDist(v.opd) + (c.oin ? ` · verwacht opgelost ${c.oin}` : '')),
      K(c.aaf == null ? '–' : `${nf(c.aaf)} / ${nf(c.baf)} MW`, 'Afname: aanwezig / benodigd', 'af', `wachtrij ${nf(c.waf, 1)} MW · ${c.vaf ?? '–'} aanvragen`),
      K(c.ain == null ? '–' : `${nf(c.ain)} / ${nf(c.bin)} MW`, 'Teruglevering: aanwezig / benodigd', 'inv', `wachtrij ${nf(c.win, 1)} MW · ${c.vin ?? '–'} aanvragen`),
      K(
        v.dr >= 50 ? nf(e.nma, 1) + ' MW' : 'n.v.t.',
        'Hoogste netto afname, energieprofielen',
        'af',
        v.dr >= 50 ? `${mom(e.tnma)} · bruto piek afname ${nf(e.paf, 1)} MW · ${nf(e.dek)}% van de woningen in buurten met volledige data` : 'grotendeels buiten Drenthe'
      ),
      K(
        v.dr >= 50 ? nf(e.nmt, 1) + ' MW' : 'n.v.t.',
        'Hoogste netto teruglevering, energieprofielen',
        'inv',
        v.dr >= 50 ? `${mom(e.tnmt)} · bruto piek teruglevering ${nf(e.pin, 1)} MW` : ''
      ),
      K(
        esc(tn.gop || '–'),
        'TenneT-gebied teruglevering',
        '',
        `${tn.op != null ? CAPS[tn.op] + ' op het hoogspanningsnet' : ''}${tn.gop && N.tg[tn.gop]?.oin ? ' · opgelost ' + N.tg[tn.gop].oin : ''}`
      ),
      ...(VR && VR.vg[i] && v.dr >= 50
        ? [
            (r =>
              K(
                nf(r.kwp / 1000 + r.zb + r.wb) + ' MW',
                'Opgesteld zon en wind (Drentse deel, Enexis)',
                'inv',
                `${nf(r.kwp / 1000)} MWp op daken, ${nf(r.zb)} MW zon en ${nf(r.wb)} MW wind op grootverbruik${r.za ? `; +${nf(r.za)} MW zon in aanleg` : ''}${c.ain ? ` · aanwezige capaciteit teruglevering ${nf(c.ain)} MW` : ''}`
              ))(VR.vg[i])
          ]
        : []),
      K(
        dn ? esc(dn.n) : '–',
        'TenneT-deelnet na opsplitsing',
        '',
        dn ? `vanaf ${dn.vanaf}; ${dn.aanwezig} MW aanwezig` : v.dn ? esc(v.dn) : 'valt niet onder het 110 kV-net Drenthe'
      )
    ].join('') + (c.info ? `<p class="note" style="grid-column:1/-1">Toelichting netbeheerder: ${esc(c.info)}</p>` : '');
  const pr = v.pr
    .map(p => [p[0], p[1], FASE[p[2]] || p[2] || '–', p[3]])
    .concat(
      N.tp
        .filter(p => p[1] === tn.gop || p[1] === tn.gaf)
        .map(p => [p[0] + ' (TenneT, ' + p[1] + ')', p[4] && p[5] ? p[4] + '–' + p[5] : p[2], FASE[p[3]] || p[3] || '–', 'TenneT'])
    );
  pr.sort((a, b) => parseInt(a[1]) - parseInt(b[1]));
  $('nd-pr').innerHTML =
    '<thead><tr><th class="l">Project</th><th>Gereed</th><th class="l">Fase</th><th class="l">Netbeheerder</th></tr></thead><tbody>' +
    (pr.length
      ? pr.map(p => `<tr><td>${esc(p[0])}</td><td>${esc(p[1])}</td><td class="l">${esc(p[2])}</td><td class="l">${esc(p[3])}</td></tr>`).join('')
      : '<tr><td colspan="4" class="mute">Geen projecten gepubliceerd.</td></tr>') +
    '</tbody>';
  redraw();
}
fig('nd-yr', (s, W, H) => {
  if (!N || !selVG) return;
  const y = N.vg[selVG].yr;
  if (!y) {
    s.innerHTML = '<text x="10" y="24" fill="var(--mute)" font-size="13">Geen jaarcijfers gepubliceerd.</text>';
    return;
  }
  lines(
    s,
    W,
    H,
    [
      { c: css('--ink'), v: y.aaf },
      { c: css('--af'), v: y.baf },
      { c: css('--inv'), v: y.bin }
    ],
    y.j.length,
    { xt: y.j.map((_, i) => i).filter(i => W >= 520 || i % 2 === 0), xl: i => y.j[i] }
  );
});
fig('nd-mm', (s, W, H) => {
  if (!N || !selVG) return;
  const e = N.vg[selVG].ep;
  if (!e || N.vg[selVG].dr < 50) {
    s.innerHTML = '<text x="10" y="24" fill="var(--mute)" font-size="13">Te weinig Drentse buurten in dit gebied.</text>';
    return;
  }
  const L = 46,
    R = 6,
    T = 8,
    B = 26,
    mx = Math.max(0.01, ...e.mm.flat().filter(v => v != null)),
    step = nice(mx / 4),
    hi = Math.ceil(mx / step) * step,
    gw = (W - L - R) / e.mm.length,
    bw = Math.max(2, gw * 0.36),
    Y = v => T + (H - T - B) * (1 - Math.max(0, v) / hi);
  let o = '';
  for (let v = 0; v <= hi + 1e-9; v += step)
    o += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--rule)"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end" font-size="12" fill="var(--mute)">${nf(v, step < 1 ? 1 : 0)}</text>`;
  e.mm.forEach(([a, t], i) => {
    const x = L + gw * i + gw / 2;
    o += `<rect x="${x - bw}" y="${Y(a ?? 0)}" width="${bw}" height="${Y(0) - Y(a ?? 0)}" rx="2" fill="var(--af)"><title>netto afname ${nf(a, 1)} MW</title></rect><rect x="${x}" y="${Y(t ?? 0)}" width="${bw}" height="${Y(0) - Y(t ?? 0)}" rx="2" fill="var(--inv)"><title>netto teruglevering ${nf(t, 1)} MW</title></rect>`;
    if (W >= 520 || i % 2 === 0) o += `<text x="${x}" y="${H - 6}" text-anchor="middle" font-size="12" fill="var(--mute)">${MND[+D.maanden[i].slice(5) - 1]}</text>`;
  });
  s.innerHTML = o;
});
fig('n-gantt', (s, W, H) => {
  if (!N) return;
  const y0 = 2026,
    y1 = 2037,
    L = W < 600 ? 118 : 200,
    R = 10,
    T = 26,
    rows = [];
  const rel = new Set(vgMain().flatMap(i => [N.vg[i].tn?.gaf, N.vg[i].tn?.gop]));
  const tgs = Object.entries(N.tg).filter(([k, t]) => (t.oin || t.oaf) && rel.has(k));
  tgs.forEach(([k, t]) =>
    rows.push({ n: 'TenneT ' + k, tn: k, af: t.oaf ? [y0, t.oaf + 0.5] : null, inv: t.oin ? [y0, t.oin + 0.5] : null, pr: N.tp.filter(p => p[1] === k) })
  );
  N.rap.deelnet.forEach(d => {
    const [a, b] = d.eind.split('–').map(Number);
    rows.push({ n: 'Deelnet ' + d.n, inv: [y0, a + 0.5], unk: b ? [a + 0.5, b + 0.5] : null, sub: true });
  });
  vgMain()
    .map(i => ({ i, v: N.vg[i] }))
    .sort((a, b) => Math.max(b.v.cap?.oaf || 0, b.v.cap?.oin || 0) - Math.max(a.v.cap?.oaf || 0, a.v.cap?.oin || 0))
    .forEach(({ i, v }) => {
      const c = v.cap || {},
        sp = (w, col, j) => (j ? (w > 0 || col >= 2 ? [y0, j + 0.5] : null) : col >= 2 ? '?' : null);
      rows.push({ n: v.n, vg: i, af: sp(c.waf, v.af, c.oaf), inv: sp(c.win, v.op, c.oin), pr: v.pr });
    });
  const rh = Math.max(22, Math.min(32, (H - T - 10) / rows.length)),
    X = y => L + ((W - L - R) * (y - y0)) / (y1 - y0);
  s.setAttribute('height', T + rows.length * rh + 10);
  s.style.height = T + rows.length * rh + 10 + 'px';
  s.parentNode.style.minHeight = T + rows.length * rh + 10 + 'px';
  let o =
    '<defs><pattern id="hp" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="4" height="8" fill="var(--mute)" fill-opacity=".55"/></pattern></defs>';
  for (let y = y0; y <= y1; y++) {
    o += `<line x1="${X(y)}" x2="${X(y)}" y1="${T - 6}" y2="${T + rows.length * rh}" stroke="var(--rule)"/>`;
    if (y < y1 && (W >= 600 || y % 2 === 0)) o += `<text x="${X(y + 0.5)}" y="${T - 10}" text-anchor="middle" font-size="12" fill="var(--mute)">${y}</text>`;
  }
  rows.forEach((r, j) => {
    const yy = T + j * rh,
      bh = rh * 0.26;
    if (j && !rows[j - 1].vg && r.vg) o += `<line x1="0" x2="${W}" y1="${yy}" y2="${yy}" stroke="var(--ink)" stroke-opacity=".3"/>`;
    o += `<text x="${L - 8}" y="${yy + rh / 2 + 4}" text-anchor="end" font-size="12.5" font-weight="${r.vg ? 400 : 600}" fill="var(--ink)" ${r.vg ? `data-vg="${esc(r.vg)}" style="cursor:pointer;text-decoration:underline"` : ''}>${esc(W < 600 ? r.n.replace('TenneT ', 'TenneT ').slice(0, 16) : r.n)}</text>`;
    const bar = (sp, off, col, lab) => {
      if (!sp) return;
      if (sp === '?') {
        o += `<rect x="${X(y0)}" y="${yy + off}" width="${X(y1) - X(y0)}" height="${bh}" class="hatchs" data-t="${esc(r.n + ': ' + lab + ', einddatum niet gepubliceerd')}"/>`;
        return;
      }
      o += `<rect x="${X(sp[0])}" y="${yy + off}" width="${Math.max(3, X(sp[1]) - X(sp[0]))}" height="${bh}" rx="2" fill="${col}" data-t="${esc(r.n + ': ' + lab + ' tot en met ' + Math.floor(sp[1]))}"/>`;
    };
    bar(r.af, rh * 0.18, 'var(--af)', 'wachtrij afname');
    bar(r.inv, rh * 0.52, 'var(--inv)', 'wachtrij teruglevering');
    if (r.unk)
      o += `<rect x="${X(r.unk[0])}" y="${yy + rh * 0.52}" width="${X(r.unk[1]) - X(r.unk[0])}" height="${bh}" class="hatchs" data-t="${esc(r.n + ': verwacht einde ' + (r.unk[0] - 0.5) + '–' + (r.unk[1] - 0.5))}"/>`;
    (r.pr || []).forEach(p => {
      const yr = parseInt(r.tn ? p[5] || p[2] : p[1]);
      if (!yr || yr < y0 || yr > y1) return;
      const x = X(Math.min(yr + 0.5, y1 - 0.1)),
        cy = yy + rh / 2;
      o += r.tn
        ? `<path d="M${x} ${cy - 6}l6 6-6 6-6-6z" fill="var(--ink)" data-t="${esc('TenneT: ' + p[0] + ' · gereed ' + (p[4] && p[5] ? p[4] + '–' + p[5] : p[2]) + (p[3] ? ' · ' + (FASE[p[3]] || p[3]) : ''))}"/>`
        : `<circle cx="${x}" cy="${cy}" r="4.5" fill="var(--bg)" stroke="var(--ink)" stroke-width="2" data-t="${esc(p[0] + ' · ' + p[1] + (p[2] ? ' · ' + (FASE[p[2]] || p[2]) : ''))}"/>`;
    });
  });
  s.innerHTML = o;
  s.onmousemove = e => {
    const t = e.target.dataset?.t;
    if (t) $('n-gread').textContent = t;
  };
  s.onclick = e => {
    const v = e.target.dataset?.vg;
    if (v) pickVG(v, true);
  };
});
function renderSchema() {
  const host = $('n-schema'),
    dn = {};
  N.rap.deelnet.forEach(d => (dn[d.n] = d.kleur));
  dn['Musselkanaal (Groningen)'] = '#6b8f3a';
  let o = Object.values(G.g)
    .map(p => `<path d="${p}" fill="var(--panel)" stroke="var(--mute)" stroke-opacity=".5" stroke-width="1" vector-effect="non-scaling-stroke"/>`)
    .join('');
  o += Object.entries(N.hull)
    .map(([n, p]) => `<path d="${p}" fill="${dn[n]}" fill-opacity=".16" stroke="${dn[n]}" stroke-width="2" vector-effect="non-scaling-stroke"/>`)
    .join('');
  o += N.knel
    .map(
      ([a, b]) =>
        `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="var(--af)" stroke-width="4" stroke-dasharray="10 6" vector-effect="non-scaling-stroke"/>`
    )
    .join('');
  o += N.st
    .map(s => {
      const [x, y] = s.c,
        c = s.dn && dn[s.dn] ? dn[s.dn] : 'var(--mute)';
      const lab =
        `<text x="${x}" y="${y + (s.nieuw ? -190 : -120)}" text-anchor="middle" font-size="${s.nieuw ? 150 : 140}" font-weight="${s.nieuw ? 700 : 500}" fill="var(--ink)" stroke="var(--bg)" stroke-width="40" paint-order="stroke">${esc(s.nieuw ? s.n.replace(/ \(.*/, '') : s.n)}</text>` +
        (s.nieuw
          ? `<text x="${x}" y="${y - 40 + 260}" text-anchor="middle" font-size="120" fill="var(--mute)" stroke="var(--bg)" stroke-width="30" paint-order="stroke">${esc(s.n.match(/\((.*)\)/)[1])}</text>`
          : '');
      return (
        (s.nieuw
          ? `<path d="M${x} ${y - 110}l110 110-110 110-110-110z" fill="var(--bg)" stroke="${c}" stroke-width="3" vector-effect="non-scaling-stroke"/>`
          : `<circle cx="${x}" cy="${y}" r="75" fill="${c}" stroke="var(--bg)" stroke-width="1.5" vector-effect="non-scaling-stroke" ${s.id ? `data-vg="${esc(s.id)}" style="cursor:pointer"` : ''}><title>${esc(s.n + ' (' + s.bron + ')')}</title></circle>`) +
        lab
      );
    })
    .join('');
  host.innerHTML = `<svg viewBox="-700 -700 11400 13000" preserveAspectRatio="xMidYMid meet" style="cursor:default">${o}</svg>`;
  host.onclick = e => {
    const v = e.target.dataset?.vg;
    if (v) pickVG(v, true);
  };
  $('n-schemaleg').innerHTML =
    N.rap.deelnet.map(d => `<div><i style="background:${d.kleur}"></i>Deelnet ${esc(d.n)} (vanaf ${d.vanaf})</div>`).join('') +
    `<div><i style="background:#6b8f3a"></i>Deelnet Musselkanaal (Groningen)</div><div><i style="background:var(--mute)"></i>Gevoed vanuit Groningen, Overijssel of Friesland</div><div><i style="background:var(--af);height:4px"></i>Knelpunt volgens TenneT</div><div><i style="background:transparent;outline:2px solid var(--ink);transform:rotate(45deg);width:12px;height:12px"></i>Nieuw station</div>`;
}
function renderTenneT() {
  const R = N.rap,
    t = N.tg.Drenthe || {};
  $('n-tlead').textContent =
    `Op het 110 kV-net van TenneT in Drenthe is geen ruimte voor extra teruglevering: in 2025 kon het net ${R.net.aanwezig[0]} MW aan, terwijl ${R.net.benodigd[0]} MW nodig was voor bestaande contracten en ${R.net.gevraagd[0]} MW inclusief de wachtlijst. De belangrijkste knelpunten zijn ${R.knelpunten.join(' en ')}. Met de nieuwe stations Wijster en Veenoord Boerdijk wordt het net opgeknipt in drie deelnetten, die elk vanuit een eigen hoogspanningsstation worden gevoed. Volgens TenneT kan daarna de hele wachtlijst worden aangesloten. Voor afname is het hoogspanningsnet in Drenthe niet vol (Capaciteitskaart: beperkt, zonder wachtrij).`;
  $('n-deel').innerHTML =
    R.deelnet
      .map(d => {
        const L = d.j.length - 1;
        return `<div class="card" style="border-left:5px solid ${d.kleur}"><h3>Deelnet ${esc(d.n)}</h3><p class="mute sm" style="margin-top:4px">Ontstaat ${d.vanaf} met ${esc(d.project)}</p>
    <table style="margin-top:8px"><tbody><tr><td class="l">Aanwezig</td><td>${nf(d.aanwezig)} MW</td></tr><tr><td class="l">Benodigd ${d.j[L]}</td><td>${nf(d.benodigd[L])} MW <span class="mute">(waarvan autonome groei ${nf(d.ag[L])})</span></td></tr>
    <tr><td class="l">Gevraagd ${d.j[L]}</td><td>${nf(d.gevraagd[L])} MW <span class="mute">(wachtlijst batterijen ${nf(d.bess[L])}, overig ${nf(d.wl[L])})</span></td></tr></tbody></table>
    <p class="sm" style="margin-top:8px">Stations: ${esc(d.st.join(', '))}. Verwacht einde congestie: <b>${d.eind}</b>.</p></div>`;
      })
      .join('') +
    `<div class="card"><h3>Tot die tijd</h3><ul class="sm" style="padding-left:18px;margin:8px 0 0"><li>${esc(R.deelname)}</li><li>TenneT zoekt ${nf(R.regelbaar.mw[0])}–${nf(Math.max(...R.regelbaar.mw))} MW regelbaar vermogen (2025–2030) om de benodigde capaciteit te kunnen faciliteren, vooral van maart tot en met oktober tussen 8 en 17 uur. Dat zijn ook de uren waarin veel buurten netto terugleveren (zie de Tijdlijn en de heatmap in het gebiedsprofiel).</li><li>Na het nieuwe station Musselkanaal (2026) daalt de aanwezige capaciteit in het Drentse net tijdelijk naar 361 MW, door een andere stroomverdeling over de verbinding Bargermeer–Musselkanaal.</li></ul></div>`;
  $('n-tnt').innerHTML =
    '<thead><tr><th class="l">Jaar</th><th>Aanwezig</th><th>Benodigd</th><th>w.v. groei</th><th>Gevraagd</th><th>Wachtlijst batterijen</th><th>Overig</th></tr></thead><tbody>' +
    R.net.j
      .map(
        (j, i) =>
          `<tr><td>${j}</td><td>${nf(R.net.aanwezig[i])}</td><td>${nf(R.net.benodigd[i])}</td><td>${nf(R.net.ag[i])}</td><td>${nf(R.net.gevraagd[i])}</td><td>${nf(R.net.bess[i])}</td><td>${nf(R.net.wl[i])}</td></tr>`
      )
      .join('') +
    '</tbody>';
  $('n-tnote').textContent =
    `MW, 110 kV-net Drenthe, teruglevering. Bron: ${R.ref}. Opvallend: in de toekomstige deelnetten Wijster en Veenoord Boerdijk bestaat de wachtlijst grotendeels uit batterijprojecten (${nf(R.deelnet[0].bess.at(-1))} en ${nf(R.deelnet[2].bess.at(-1))} MW in 2035). Eerder: ${R.eerder.join(' ')}`;
}
fig('n-tn', (s, W, H) => {
  if (!N) return;
  const r = N.rap.net;
  lines(
    s,
    W,
    H,
    [
      { c: css('--ink'), v: r.aanwezig },
      { c: css('--mute'), v: r.grens },
      { c: css('--inv'), v: r.benodigd },
      { c: css('--af'), v: r.gevraagd }
    ],
    r.j.length,
    { xt: r.j.map((_, i) => i), xl: i => r.j[i] }
  );
});
let nRows = [];
function renderNGem() {
  nRows = D.areas
    .filter(a => a.n === 'gemeente')
    .map(a => {
      const n = N.g[a.g] || {},
        top = Object.entries(n.vgd || {})
          .sort((x, y) => y[1] - x[1])
          .slice(0, 3)
          .map(([i, s]) => `${vgN(i)} ${nf(s * 100)}%`)
          .join(', ');
      const tns = new Set(
        Object.keys(n.vgd || {})
          .map(i => N.vg[i]?.tn?.gop)
          .filter(Boolean)
      );
      return {
        g: a.g,
        qa: n.afd ? (n.afd[2] + n.afd[3]) * 100 : null,
        qo: n.opd ? (n.opd[2] + n.opd[3]) * 100 : null,
        kl: a.r.klasse,
        pct: a.s.teruglevering_pct,
        kwi: a.r.kwi,
        top,
        tn: [...tns].join(', ')
      };
    })
    .sort((a, b) => a.g.localeCompare(b.g, 'nl'));
  $('n-gem').innerHTML =
    '<thead><tr><th class="l">Gemeente</th><th>Wachtrij afname</th><th>Wachtrij teruglevering</th><th class="l">Maatgevende piek</th><th>Teruglevering % van afname</th><th>Piek terug kW/hh</th><th class="l">Voedingsgebieden</th><th class="l">TenneT-gebied</th></tr></thead><tbody>' +
    nRows
      .map(
        r =>
          `<tr class="click" data-go="${esc(r.g + '|Hele gemeente')}"><td>${esc(r.g)}</td><td>${nf(r.qa)}%</td><td>${nf(r.qo)}%</td><td class="l">${chip(r.kl)}</td><td>${nf(r.pct)}%</td><td>${nf(r.kwi, 2)}</td><td class="l" style="white-space:normal">${esc(r.top)}</td><td class="l">${esc(r.tn)}</td></tr>`
      )
      .join('') +
    '</tbody>';
}
let nInit = false;
function renderNet() {
  if (!N) return;
  if (!nInit) {
    nInit = true;
    $('nd-sel').innerHTML =
      '<optgroup label="Grotendeels in Drenthe">' +
      vgMain()
        .map(i => `<option value="${esc(i)}">${esc(vgN(i))}</option>`)
        .join('') +
      '</optgroup><optgroup label="Grotendeels buiten Drenthe">' +
      Object.keys(N.vg)
        .filter(i => N.vg[i].dr < 50)
        .sort((a, b) => vgN(a).localeCompare(vgN(b), 'nl'))
        .map(i => `<option value="${esc(i)}">${esc(vgN(i))}</option>`)
        .join('') +
      '</optgroup>';
    M4 = makeMap('m4', {
      lvl: () => (nLay === 'vg' ? 'vg' : nLvl),
      custom: n4custom,
      extra: n4extra,
      leg: 'm4leg',
      hi: n4hi,
      full: () => (nLay === 'vg' ? [-1500, -1500, 13000, 14200] : [0, 0, G.w, G.h]),
      hover: it => {
        if (it) $('m4info').innerHTML = it.isvg ? m5info(it) : n4info(it);
      },
      click: it => {
        $('m4info').innerHTML = it.isvg ? m5info(it) : n4info(it);
        if (it.isvg) pickVG(it.vg, false);
      }
    });
    if (!selVG) selVG = 'ZYV';
    renderTenneT();
    renderSchema();
  }
  $('n-layexp').textContent = LAYX[nLay];
  nKpi();
  M4.render();
  renderBars();
  renderDetail();
  renderNGem();
}
function netLine(n) {
  return n ? `<p class="sm" style="margin-top:10px">Capaciteitskaart: afname ${capChip(n.af)} teruglevering ${capChip(n.op)}</p>` : '';
}
function verG() {
  const el = $('g-ver');
  if (!el || !VR) return;
  const a = area();
  if (!a) return;
  const k = sel.b ? sel.g + '|' + sel.w + '|' + sel.b : sel.w === 'Hele gemeente' ? null : sel.g + '|' + sel.w;
  const r = sel.b ? VR.b[k] : k ? VR.w[k] : VR.g[sel.g];
  const K = (v, l, c, sm) => `<div class="kpi"><b class="${c || ''}">${v}</b><span>${l}</span>${sm ? `<small>${sm}</small>` : ''}</div>`;
  if (!r || (!r.en && !r.kva && !r.zb)) {
    el.innerHTML = '<p class="mute">Geen Enexis-gegevens voor dit gebied (mogelijk Rendo of Liander).</p>';
    $('g-vern').textContent = '';
    return;
  }
  const hh = sel.b ? a.row[9] : a.r.hh,
    pinv = sel.b ? a.row[7] : a.s.piek_invoeding_MW,
    opg = (r.kwp || 0) / 1000 + (r.zb || 0) + (r.wb || 0);
  let o = [
    K(nf(r.kva || r.en), 'Kleinverbruikaansluitingen (Enexis)', '', r.kva ? `${nf((r.kvpv / r.kva) * 100)}% heeft zonnepanelen (${nf(r.kvpv)} aansluitingen)` : ''),
    K(
      nf((r.kwp || 0) / 1000, (r.kwp || 0) < 10000 ? 2 : 1) + ' MWp',
      'Zonnepanelen op kleinverbruik',
      'inv',
      r.kvpv ? `gemiddeld ${nf(r.kwp / r.kvpv, 1)} kWp per aansluiting met panelen` : ''
    ),
    K(nf(r.zb || 0, 1) + ' MW', 'Zon op grootverbruik, in bedrijf', 'inv', `${r.za ? '+ ' + nf(r.za, 1) + ' MW in aanleg · ' : ''}omvormervermogen, vaak afgetopt`),
    ...(r.wb || r.wa ? [K(nf(r.wb || 0, 1) + ' MW', 'Wind op grootverbruik', 'inv', r.wa ? '+ ' + nf(r.wa, 1) + ' MW in aanleg' : '')] : []),
    K(
      r.en ? nf((r.sja / r.en) * 1000) + ' kWh' : '–',
      'Standaard jaarverbruik per aansluiting',
      'af',
      r.en ? `samen ${nf(r.sja / 1000, 1)} GWh; jaarinvoeding ${nf(r.sji / 1000, 1)} GWh` : ''
    ),
    K(r.en ? nf(100 - (r.netaf / r.en) * 100) + '%' : '–', 'Aansluitingen die per saldo terugleveren', 'inv', r.en ? `slimme meter: ${nf((r.slim / r.en) * 100)}%` : ''),
    K(
      r.gn ? nf(r.gas / r.gn) + ' m³' : '–',
      'Gasverbruik per kleinverbruikaansluiting',
      '',
      r.gn ? `${nf(r.gn)} gasaansluitingen, samen ${nf(r.gas / 1e6, 2)} mln m³` : ''
    ),
    K(
      opg && pinv != null ? nf((pinv / opg) * 100) + '%' : '–',
      'Piek teruglevering t.o.v. opgesteld vermogen',
      '',
      opg ? `${nf(pinv, 2)} MW gemeten piek tegen ${nf(opg, 1)} MW opgesteld (zon kleinverbruik + grootverbruik + wind)` : ''
    )
  ];
  if (!sel.b && sel.w === 'Hele gemeente' && VR.gv[sel.g]) {
    const gv = VR.gv[sel.g];
    let ga = 0,
      ea = 0,
      gi = 0,
      ei = 0;
    D.maanden.forEach((m, i) => {
      const x = gv.m[m];
      if (x && a.m[i]) {
        ga += x[0];
        gi += x[1];
        ea += a.m[i][0] || 0;
        ei += a.m[i][1] || 0;
      }
    });
    o.push(
      K(
        nf(gv.af, 1) + ' GWh',
        'Afname grootverbruik (gemeten)',
        'af',
        `${ea ? (ga > ea * 1.05 ? 'meer dan alle afname in de buurtdata (okt 2025 – apr 2026) · ' : nf((ga / ea) * 100) + '% van alle afname in okt 2025 – apr 2026 · ') : ''}piek ${nf(gv.paf, 1)} MW`
      ),
      K(
        nf(gv.inv, 1) + ' GWh',
        'Teruglevering grootverbruik (gemeten)',
        'inv',
        `${ei ? (gi > ei * 1.05 ? `${nf(gi / ei, 1)}× zoveel als alle teruglevering in de buurtdata (okt 2025 – apr 2026): grote parken zitten daar (deels) niet in · ` : nf((gi / ei) * 100) + '% van alle teruglevering in okt 2025 – apr 2026 · ') : ''}piek ${nf(gv.pin, 1)} MW`
      )
    );
  }
  el.innerHTML = o.join('');
  $('g-vern').textContent =
    `Bronnen: Enexis open data (opwek klein- en grootverbruik peildatum 1-7-2026; kleinverbruiksgegevens peildatum 1-1-2026, gebaseerd op 2025)${!sel.b && sel.w === 'Hele gemeente' ? '; Energiegebiedsprofielen Grootverbruik (uurwaarden mei 2025 – apr 2026)' : ''}. Alleen aansluitingen van Enexis${r.en && hh && r.en < hh * 0.7 ? ': in dit gebied ontbreekt waarschijnlijk een deel (Rendo of Liander)' : ''}. Ongeveer 10–15% van de zonnepanelen is niet aangemeld bij de netbeheerder.`;
}
function netG() {
  const el = $('g-net');
  if (!el || !N) return;
  const k = sel.b ? sel.g + '|' + sel.w + '|' + sel.b : sel.w === 'Hele gemeente' ? null : sel.g + '|' + sel.w;
  const n = sel.b ? N.b[k] : k ? N.w[k] : N.g[sel.g];
  if (!n) {
    el.innerHTML = '<p class="mute">Geen postcodes van de Capaciteitskaart gekoppeld aan dit gebied.</p>';
    return;
  }
  const K = (v, l, cl, sm) => `<div class="kpi"><b class="${cl || ''}">${v}</b><span>${l}</span>${sm ? `<small>${sm}</small>` : ''}</div>`,
    v = N.vg[n.vg] || {},
    c = v.cap || {},
    dn = v.dn ? N.rap.deelnet.find(d => d.n === v.dn) : null;
  el.innerHTML =
    [
      K(capChip(n.af), 'Afname, Capaciteitskaart', '', capDist(n.afd)),
      K(capChip(n.op), 'Teruglevering, Capaciteitskaart', '', capDist(n.opd)),
      K(
        esc(vgN(n.vg)),
        'Voedingsgebied (meeste woningen)',
        '',
        vgShares(n) + (c.oaf || c.oin ? ` · verwacht opgelost: afname ${c.oaf || '–'}, teruglevering ${c.oin || '–'}` : '')
      ),
      K(
        dn ? 'Deelnet ' + esc(dn.n) : esc(v.tn?.gop || '–'),
        'TenneT, teruglevering',
        '',
        dn ? `congestie verwacht tot ${dn.eind}` : v.tn?.gop && N.tg[v.tn.gop]?.oin ? `verwacht opgelost ${N.tg[v.tn.gop].oin}` : ''
      )
    ].join('') +
    (n.ben
      ? '<p class="note" style="grid-column:1/-1">Deze buurt heeft geen eigen postcodemiddelpunt; de kleuren zijn een benadering via de dichtstbijzijnde postcodes.</p>'
      : '') +
    `<p style="grid-column:1/-1;margin-top:4px"><button data-vg="${esc(n.vg)}">Netcapaciteit van ${esc(vgN(n.vg))} →</button></p>`;
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-vg]');
  if (!b || !N) return;
  const v = b.dataset.vg;
  if (location.hash !== '#net') {
    selVG = v;
    location.hash = 'net';
    setTimeout(() => pickVG(v, true), 60);
  } else pickVG(v, b.closest('#n-bars') || b.closest('#m4info') || b.closest('#n-out') ? true : false);
});
$('n-lay').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  nLay = b.dataset.v;
  $$('#n-lay button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  $('n-layexp').textContent = LAYX[nLay];
  M4.render();
  M4.reset();
};
$('n-lvl').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  nLvl = b.dataset.v;
  $$('#n-lvl button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  M4.render();
};
$('n-dir').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  nDir = b.dataset.v;
  $$('#n-dir button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  renderBars();
};
$('nd-sel').onchange = e => pickVG(e.target.value, false);
$('nd-kans').onclick = () => {
  const v = selVG;
  location.hash = 'kansen';
  const t = setInterval(() => {
    if (KS && kInit && $('k-sel').options.length) {
      clearInterval(t);
      kPick(N.vg[v]?.dr >= 50 ? v : '_drenthe', true);
    }
  }, 100);
};
$('cp-n').onclick = e =>
  copy(e.target, [
    [
      'Gemeente',
      'Wachtrij afname % woningen',
      'Wachtrij teruglevering % woningen',
      'Maatgevende piek',
      'Teruglevering % van afname',
      'Piek terug kW/hh',
      'Voedingsgebieden',
      'TenneT-gebied'
    ],
    ...nRows.map(r => [r.g, r.qa?.toFixed(1), r.qo?.toFixed(1), r.kl, r.pct, r.kwi, r.top, r.tn])
  ]);
