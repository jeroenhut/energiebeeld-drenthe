/* ---------- Vergelijken (#vergelijken) ---------- */

let cWijk = '',
  cmode = 'gem',
  ck = { k: 'omk', d: -1 },
  cRows = [];
const CC = [
  ['naam', 'Gebied'],
  ['hh', 'Huishoudens'],
  ['afname_MWh', 'Afname MWh'],
  ['invoeding_MWh', 'Terug MWh'],
  ['teruglevering_pct', 'Terug %'],
  ['piek_afname_MW', 'Piek afname MW'],
  ['piek_invoeding_MW', 'Piek terug MW'],
  ['kwa', 'Afname kW/hh'],
  ['kwi', 'Terug kW/hh'],
  ['uren_netto_teruglevering', 'Uren netto terug'],
  ['omk', 'Omkeerfactor']
];
function renderCmp() {
  {
    const cg = $('c-gem');
    if (!cg.options.length)
      cg.innerHTML = D.areas
        .filter(a => a.n === 'gemeente')
        .map(a => a.g)
        .sort((a, b) => a.localeCompare(b, 'nl'))
        .map(g => `<option>${esc(g)}</option>`)
        .join('');
    cg.value = sel.g;
    $('c-geml').hidden = cmode === 'gem';
    $('c-wijkl').hidden = cmode !== 'buurt';
    $('c-wijk').innerHTML =
      '<option value="">Alle wijken</option>' +
      D.areas
        .filter(a => a.n === 'wijk' && a.g === sel.g)
        .map(a => `<option value="${esc(a.w)}">${esc(wn(a.w))}</option>`)
        .join('');
    $('c-wijk').value = cWijk;
  }
  const rows =
    cmode === 'buurt'
      ? D.buurten
          .filter(b => b[0] === sel.g && (!cWijk || b[1] === cWijk))
          .map(b => {
            const omk = b[6] > 0 && b[7] != null ? b[7] / b[6] : null;
            return {
              a: { n: 'buurt', g: b[0], w: b[1], b: b[2] },
              naam: b[2],
              hh: b[9],
              afname_MWh: b[3],
              invoeding_MWh: b[4],
              teruglevering_pct: b[5],
              piek_afname_MW: b[6],
              piek_invoeding_MW: b[7],
              kwa: b[9] >= 50 ? b[10] : null,
              kwi: b[9] >= 50 ? b[11] : null,
              uren_netto_teruglevering: null,
              omk,
              klasse: PK(omk)
            };
          })
      : D.areas
          .filter(a => (cmode === 'wijk' ? a.n === 'wijk' && a.g === sel.g : a.n === 'gemeente'))
          .map(a => ({ a, naam: cmode === 'wijk' ? wn(a.w) : a.g, ...a.s, ...a.r, kwa: KW(a, 'kwa'), kwi: KW(a, 'kwi') }));
  rows.sort((x, y) => {
    const u = x[ck.k],
      v = y[ck.k];
    if (typeof u === 'string') return ck.d * u.localeCompare(v, 'nl');
    return ck.d * ((u ?? -1e9) - (v ?? -1e9));
  });
  cRows = rows;
  $('c-title').textContent =
    cmode === 'buurt' ? `Buurten in ${cWijk ? wn(cWijk) + ', ' : ''}${sel.g}` : cmode === 'wijk' ? `Wijken in ${sel.g}` : 'Alle Drentse gemeenten';
  $('cmp').innerHTML =
    `<thead><tr>${CC.map(c => `<th data-k="${c[0]}" ${c[0] === ck.k ? `aria-sort="${ck.d < 0 ? 'descending' : 'ascending'}"` : ''}>${c[1]}${c[0] === ck.k ? (ck.d < 0 ? ' ↓' : ' ↑') : ''}</th>`).join('')}</tr></thead><tbody>` +
    rows
      .map(
        (r, i) =>
          `<tr class="click ${area() === r.a ? 'sel' : ''}" data-i="${i}"><td>${esc(r.naam)}</td><td>${nf(r.hh)}</td><td>${nf(r.afname_MWh)}</td><td>${nf(r.invoeding_MWh)}</td><td>${nf(r.teruglevering_pct)}</td><td>${nf(r.piek_afname_MW, cmode === 'buurt' ? 2 : 1)}</td><td>${nf(r.piek_invoeding_MW, cmode === 'buurt' ? 2 : 1)}</td><td>${(r.a.n === 'buurt' ? r.kwa != null : isW(r.a)) ? nf(r.kwa, 2) : 'n.v.t.'}</td><td>${(r.a.n === 'buurt' ? r.kwi != null : isW(r.a)) ? nf(r.kwi, 2) : 'n.v.t.'}</td><td>${nf(r.uren_netto_teruglevering)}</td><td>${nf(r.omk, 2)} ${chip(r.klasse)}</td></tr>`
      )
      .join('') +
    '</tbody>';
  renderCmpVis();
}
let cMet = 'mwh';
const CMET = {
  mwh: ['Energie per jaar', 'afname_MWh', 'invoeding_MWh', 'MWh', 0],
  piek: ['Hoogste piek', 'piek_afname_MW', 'piek_invoeding_MW', 'MW', 1],
  hh: ['Piek per huishouden', 'kwa', 'kwi', 'kW', 2]
};
function cRowsVis() {
  const m = CMET[cMet];
  return [...cRows].filter(r => r[m[1]] != null || r[m[2]] != null).sort((a, b) => Math.max(b[m[1]] || 0, b[m[2]] || 0) - Math.max(a[m[1]] || 0, a[m[2]] || 0));
}
fig('c-bf', (s, W, H) => {
  if (!cRows.length) return;
  const m = CMET[cMet],
    rows = cRowsVis(),
    rh = W < 560 ? 34 : 30,
    T = 24,
    nmW = W < 560 ? Math.min(120, W * 0.32) : 170,
    hh = T + rows.length * rh + 6;
  s.setAttribute('height', hh);
  s.style.height = hh + 'px';
  s.parentNode.style.minHeight = hh + 'px';
  const mx = Math.max(1e-9, ...rows.map(r => Math.max(r[m[1]] || 0, r[m[2]] || 0))),
    C = nmW + (W - nmW) / 2,
    hw = (W - nmW) / 2 - 6,
    Xs = v => (hw * v) / mx,
    sel = area();
  let o = `<rect x="${C - 17}" y="5" width="10" height="10" rx="2" fill="var(--af)"/><text x="${C - 23}" y="14" text-anchor="end" font-size="12" font-weight="600" fill="var(--ink)">afname</text><rect x="${C + 7}" y="5" width="10" height="10" rx="2" fill="var(--inv)"/><text x="${C + 23}" y="14" font-size="12" font-weight="600" fill="var(--ink)">teruglevering</text><line x1="${C}" x2="${C}" y1="${T - 4}" y2="${hh - 4}" stroke="var(--ink)"/>`;
  rows.forEach((r, i) => {
    const y = T + i * rh,
      a = r[m[1]] || 0,
      b = r[m[2]] || 0,
      bh = rh - 12,
      on = sel === r.a,
      k = cRows.indexOf(r);
    o += `<g class="crow" data-i="${k}" style="cursor:pointer"><rect x="0" y="${y}" width="${W}" height="${rh}" fill="${on ? 'var(--panel)' : 'transparent'}"/><text x="4" y="${y + rh / 2 + 4}" font-size="12.5" ${on ? 'font-weight="700"' : ''} fill="var(--ink)">${esc(r.naam.length > (W < 560 ? 16 : 26) ? r.naam.slice(0, W < 560 ? 15 : 25) + '…' : r.naam)}</text>
    <rect x="${C - Xs(a)}" y="${y + 6}" width="${Xs(a)}" height="${bh}" rx="3" fill="var(--af)" opacity="${b > a * 1.5 ? 0.45 : 0.85}"/><rect x="${C}" y="${y + 6}" width="${Xs(b)}" height="${bh}" rx="3" fill="var(--inv)" opacity="${a > b * 1.5 ? 0.45 : 0.85}"/>`;
    const la = nf(a, m[4]),
      lb = nf(b, m[4]),
      fa = Xs(a) > la.length * 7 + 8,
      fb = Xs(b) > lb.length * 7 + 8;
    o += `<text x="${fa ? C - Xs(a) + 5 : C - Xs(a) - 4}" y="${y + rh / 2 + 4}" text-anchor="${fa ? 'start' : 'end'}" font-size="11" fill="${fa ? 'var(--op)' : 'var(--mute)'}">${la}</text><text x="${fb ? C + Xs(b) - 5 : C + Xs(b) + 4}" y="${y + rh / 2 + 4}" text-anchor="${fb ? 'end' : 'start'}" font-size="11" fill="${fb ? 'var(--merk)' : 'var(--mute)'}">${lb}</text></g>`;
  });
  s.innerHTML = o;
  s.onclick = e => {
    const g = e.target.closest('.crow');
    if (g) {
      const r = cRows[+g.dataset.i];
      go(r.a.g, r.a.w, r.a.b);
    }
  };
});
fig('c-sc', (s, W, H) => {
  if (!cRows.length) return;
  const rows = cRows.filter(r => r.piek_afname_MW > 0 && r.piek_invoeding_MW > 0),
    L = 46,
    R = 14,
    T = 12,
    B = 40,
    hh = Math.min(460, Math.max(300, W * 0.62));
  s.setAttribute('height', hh);
  s.style.height = hh + 'px';
  s.parentNode.style.minHeight = hh + 'px';
  H = hh;
  const mx = Math.max(...rows.map(r => Math.max(r.piek_afname_MW, r.piek_invoeding_MW))) * 1.08,
    X = v => L + ((W - L - R) * v) / mx,
    Y = v => H - B - ((H - T - B) * v) / mx,
    hm = Math.max(...rows.map(r => r.hh || 1)),
    rad = r => 4 + 14 * Math.sqrt((r.hh || 0) / hm),
    sel = area();
  const KC = { terug: 'var(--inv)', afname: 'var(--af)', gelijk: 'var(--mute)' };
  let o = `<path d="M${X(0)} ${Y(0)}L${X(mx / 1.5)} ${Y(mx)}L${X(0)} ${Y(mx)}Z" fill="var(--inv)" opacity=".08"/><path d="M${X(0)} ${Y(0)}L${X(mx)} ${Y(mx / 1.5)}L${X(mx)} ${Y(0)}Z" fill="var(--af)" opacity=".07"/>`;
  const st = nice(mx / 5);
  for (let v = 0; v <= mx; v += st)
    o += `<line x1="${X(v)}" x2="${X(v)}" y1="${T}" y2="${H - B}" stroke="var(--rule)"/><line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--rule)"/><text x="${X(v)}" y="${H - B + 15}" text-anchor="middle" font-size="11" fill="var(--mute)">${nf(v)}</text><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end" font-size="11" fill="var(--mute)">${nf(v)}</text>`;
  o += `<line x1="${X(0)}" y1="${Y(0)}" x2="${X(mx)}" y2="${Y(mx)}" stroke="var(--ink)" stroke-dasharray="4 4" opacity=".5"/><text x="${X(mx * 0.72)}" y="${Y(mx * 0.72) - 6}" font-size="11" fill="var(--mute)" transform="rotate(${(-Math.atan2(Y(0) - Y(mx), X(mx) - X(0)) * 180) / Math.PI} ${X(mx * 0.72)} ${Y(mx * 0.72) - 6})">even groot</text>
   <text x="${L + 8}" y="${T + 16}" font-size="12" font-weight="600" fill="var(--inv)">teruglevering maatgevend</text><text x="${W - R - 8}" y="${H - B - 10}" text-anchor="end" font-size="12" font-weight="600" fill="var(--af)">afname maatgevend</text>
   <text x="${(L + W - R) / 2}" y="${H - 6}" text-anchor="middle" font-size="12" fill="var(--ink)">hoogste afname (MW) →</text><text x="12" y="${(T + H - B) / 2}" text-anchor="middle" font-size="12" fill="var(--ink)" transform="rotate(-90 12 ${(T + H - B) / 2})">hoogste teruglevering (MW) →</text>`;
  [...rows]
    .sort((a, b) => (b.hh || 0) - (a.hh || 0))
    .forEach(r => {
      const k = cRows.indexOf(r),
        on = sel === r.a;
      o += `<g class="crow" data-i="${k}" style="cursor:pointer"><circle cx="${X(r.piek_afname_MW)}" cy="${Y(r.piek_invoeding_MW)}" r="${rad(r)}" fill="${KC[r.klasse] || 'var(--mute)'}" fill-opacity=".55" stroke="${on ? 'var(--ink)' : 'var(--op)'}" stroke-width="${on ? 2.5 : 1}"><title>${esc(r.naam)}: afname ${nf(r.piek_afname_MW, 1)} MW, teruglevering ${nf(r.piek_invoeding_MW, 1)} MW, ${nf(r.hh)} huishoudens</title></circle></g>`;
    });
  // Een naam staat rechts van de bol, anders links, eronder of erboven. Raakt hij dan nog een andere naam, dan blijft hij weg (aanwijzen toont hem).
  const raakt = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
  const vak = r => [X(r.piek_afname_MW) - rad(r), Y(r.piek_invoeding_MW) - rad(r), X(r.piek_afname_MW) + rad(r), Y(r.piek_invoeding_MW) + rad(r)];
  const namen = [];
  [...rows]
    .sort((a, b) => (b.hh || 0) - (a.hh || 0))
    .forEach(r => {
      const w = r.naam.length * 6.2,
        q = rad(r) + 3,
        cx = X(r.piek_afname_MW),
        cy = Y(r.piek_invoeding_MW),
        plekken = [[cx + q, cy + 4], [cx - q - w, cy + 4], [cx - w / 2, cy + q + 9], [cx - w / 2, cy - q]]
          .map(([x, y]) => [x, y - 10, x + w, y + 3])
          .filter(v => v[0] >= L && v[2] <= W - R && v[1] >= T && v[3] <= H - B && !namen.some(n => raakt(n, v))),
        v = plekken.find(v => !rows.some(a => a !== r && raakt(vak(a), v))) || plekken[0];
      if (!v) return;
      namen.push(v);
      o += `<text x="${v[0]}" y="${v[1] + 10}" font-size="11" fill="var(--ink)" stroke="var(--bg)" stroke-width="3" paint-order="stroke" pointer-events="none">${esc(r.naam)}</text>`;
    });
  s.innerHTML = o;
  s.onclick = e => {
    const g = e.target.closest('.crow');
    if (g) {
      const r = cRows[+g.dataset.i];
      go(r.a.g, r.a.w, r.a.b);
    }
  };
});
function renderCmpVis() {
  const hasHH = cmode !== 'gem';
  if (!hasHH && cMet === 'hh') cMet = 'mwh';
  $$('#c-met button').forEach(b => {
    b.hidden = b.dataset.m === 'hh' && !hasHH;
    b.setAttribute('aria-pressed', String(b.dataset.m === cMet));
  });
  const m = CMET[cMet];
  $('c-bf-t').textContent = `${m[0]}: afname tegenover teruglevering (${m[3]})`;
  const t = cRows.filter(r => r.klasse === 'terug').length,
    a = cRows.filter(r => r.klasse === 'afname').length,
    top = [...cRows].sort((x, y) => (y.omk || 0) - (x.omk || 0))[0];
  $('c-sum').innerHTML =
    `<div class="kpi"><b>${cRows.length}</b><span>${cmode === 'buurt' ? 'buurten' : cmode === 'wijk' ? 'wijken' : 'gemeenten'}</span></div><div class="kpi"><b class="inv">${t}</b><span>teruglevering maatgevend</span></div><div class="kpi"><b class="af">${a}</b><span>afname maatgevend</span></div>${top ? `<div class="kpi"><b>${nf(top.omk, 1)}×</b><span>hoogste omkeerfactor: ${esc(top.naam)}</span></div>` : ''}`;
  redraw();
}
$('c-met').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  cMet = b.dataset.m;
  renderCmpVis();
};
$('c-gem').onchange = e => {
  sel = { g: e.target.value, w: 'Hele gemeente', b: null };
  cWijk = '';
  save();
  renderCmp();
};
$('c-wijk').onchange = e => {
  cWijk = e.target.value;
  renderCmp();
};
$('c-mode').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  cmode = b.dataset.m;
  $$('button', $('c-mode')).forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  renderCmp();
};
$('cmp').onclick = e => {
  const th = e.target.closest('th');
  if (th) {
    const k = th.dataset.k;
    ck.d = k === ck.k ? -ck.d : k === 'naam' ? 1 : -1;
    ck.k = k;
    renderCmp();
    return;
  }
  const tr = e.target.closest('tr[data-i]');
  if (tr) {
    const r = cRows[+tr.dataset.i];
    go(r.a.g, r.a.w, r.a.b);
  }
};
$('cp-c').onclick = e => copy(e.target, [CC.map(c => c[1]), ...cRows.map(r => CC.map(c => r[c[0]]))]);
