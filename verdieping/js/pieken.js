/* ---------- Pieken (#pieken) ---------- */

const BK = { terug: 'teruglevering maatgevend', gelijk: 'pieken vergelijkbaar', afname: 'afname maatgevend' };
const PK = o => (o == null ? null : o >= 1.5 ? 'terug' : o <= 1 / 1.5 ? 'afname' : 'gelijk');
function drivers(a) {
  const r = a.r;
  if (r.omk == null) return 'Te weinig openbare data om de pieken in afname en teruglevering te vergelijken.';
  const t = [];
  t.push(
    r.omk >= 1
      ? `De piek in teruglevering is ${nf(r.omk, 1)}× zo hoog als de piek in afname (${BK[r.klasse]}): op zonnige middagen is er een overschot`
      : `De piek in afname is ${nf(1 / r.omk, 1)}× zo hoog als de piek in teruglevering (${BK[r.klasse]}): de vraag overheerst`
  );
  if (isW(a) && r.ntk != null && r.nak != null)
    t.push(
      `op het moment met het grootste overschot levert het gebied netto ${nf(r.ntk, 1)} kW per huishouden terug; bij de grootste vraag neemt het netto ${nf(r.nak, 1)} kW per huishouden af`
    );
  const tl = r.omk >= 1,
    mw = tl ? r.afi : r.afa,
    pc = tl ? r.afip : r.afap;
  if (mw != null) t.push(`door de ${tl ? 'teruglevering' : 'afname'} in de drukste 88 uur per jaar te begrenzen, daalt die piek met ${nf(mw, 1)} MW (${nf(pc)}%)`);
  return t.join('; ') + '.';
}
let rmode = 'all',
  rtyp = '',
  rdir = '',
  rk = { k: 'ob', d: -1 },
  rAll = false,
  rRows = [];
const RC = [
  ['rang', 'Plek'],
  ['naam', 'Gebied'],
  ['omk', 'Omkeer­factor'],
  ['klasse', 'Maatgevend'],
  ['hoofd', 'Richting'],
  ['ntk', 'Netto terug kW/hh'],
  ['nak', 'Netto afname kW/hh'],
  ['pct', 'Terug % van afname'],
  ['afi', 'Afvlak terug MW'],
  ['afa', 'Afvlak afname MW'],
  ['typ', 'Type'],
  ['dek', 'Data­dekking %']
];
function renderRisk() {
  const n = rmode === 'gmn' ? 'gemeente' : 'wijk';
  const rows = D.areas
    .filter(a => a.n === n && (rmode !== 'gem' || a.g === sel.g) && (!rtyp || a.r.typ === rtyp) && (!rdir || a.r.hoofd === rdir))
    .map(a => ({ a, ...a.r, ntk: KW(a, 'ntk'), nak: KW(a, 'nak'), pct: a.s.teruglevering_pct, naam: nm(a) }));
  rows.sort((x, y) => {
    const u = x[rk.k],
      v = y[rk.k];
    if (typeof u === 'string' || typeof v === 'string') return rk.d * String(u ?? '').localeCompare(String(v ?? ''), 'nl');
    return rk.d * ((u ?? -1e9) - (v ?? -1e9));
  });
  rRows = rows;
  $('rk').innerHTML =
    `<thead><tr>${RC.map((c, i) => `<th data-k="${c[0]}" class="${i === 1 || ['klasse', 'hoofd', 'typ'].includes(c[0]) ? 'l' : ''}" ${c[0] === rk.k || (c[0] === 'rang' && rk.k === 'ob') ? `aria-sort="${rk.d < 0 ? 'descending' : 'ascending'}"` : ''}>${c[1]}${c[0] === rk.k || (c[0] === 'rang' && rk.k === 'ob') ? (rk.d < 0 ? ' ↓' : ' ↑') : ''}</th>`).join('')}</tr></thead><tbody>` +
    rows
      .slice(0, rAll ? 1e9 : 30)
      .map(
        (r, i) =>
          `<tr class="click" data-i="${i}"><td>${nf(r.rang)}</td><td class="l" style="min-width:190px">${esc(r.naam)}</td><td>${nf(r.omk, 2)}</td><td class="l">${chip(r.klasse)}</td><td class="l">${r.hoofd === 'teruglevering' ? 'teruglevering hoger' : r.hoofd === 'afname' ? 'afname hoger' : '–'}</td><td>${isW(r.a) ? nf(r.ntk, 2) : 'n.v.t.'}</td><td>${isW(r.a) ? nf(r.nak, 2) : 'n.v.t.'}</td><td>${nf(r.pct)}</td><td>${nf(r.afi, 1)}</td><td>${nf(r.afa, 1)}</td><td class="l">${esc(TY(r.typ))}</td><td>${nf(r.dek)}</td></tr>`
      )
      .join('') +
    '</tbody>';
  $('rk-more').hidden = rAll || rows.length <= 30;
  $('rk-more').textContent = `Toon alle ${rows.length}`;
}
$('rk-mode').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  rmode = b.dataset.m;
  rAll = false;
  $$('button', $('rk-mode')).forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  renderRisk();
};
$('rk-typ').onchange = e => {
  rtyp = e.target.value;
  renderRisk();
};
$('rk-dir').onchange = e => {
  rdir = e.target.value;
  renderRisk();
};
$('rk-more').onclick = () => {
  rAll = true;
  renderRisk();
};
$('rk').onclick = e => {
  const th = e.target.closest('th');
  if (th) {
    const k = th.dataset.k;
    if (k === 'rang') {
      rk = { k: 'ob', d: rk.k === 'ob' ? -rk.d : -1 };
    } else {
      rk.d = k === rk.k ? -rk.d : ['naam', 'klasse', 'hoofd', 'typ'].includes(k) ? 1 : -1;
      rk.k = k;
    }
    renderRisk();
    return;
  }
  const tr = e.target.closest('tr[data-i]');
  if (tr) {
    const r = rRows[+tr.dataset.i];
    go(r.a.g, r.a.w);
  }
};
$('cp-r').onclick = e =>
  copy(e.target, [
    [
      'Plek',
      'Gebied',
      'Gemeente',
      'Omkeerfactor',
      'Maatgevend',
      'Richting',
      'Huishoudens',
      'Netto terug kW/hh',
      'Netto afname kW/hh',
      'Teruglevering % van afname',
      'Piek afname kW/hh',
      'Piek terug kW/hh',
      'Afvlak terug MW',
      'Afvlak afname MW',
      'Type',
      'Datadekking %'
    ],
    ...rRows.map(r => [
      r.rang,
      r.a.n === 'wijk' ? wn(r.a.w) : r.a.g,
      r.a.g,
      r.omk,
      r.klasse,
      r.hoofd,
      r.hh,
      r.ntk,
      r.nak,
      r.pct,
      r.kwa,
      r.kwi,
      r.afi,
      r.afa,
      r.typ,
      r.dek
    ])
  ]);
