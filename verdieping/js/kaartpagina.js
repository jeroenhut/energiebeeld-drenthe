/* ---------- Kaart met alle cijfers (#kaart) ---------- */

let m2lvl = 'wijk',
  m2v = 'omk';
let M2;
/** Maakt de kaart; start.js roept dit aan zodra de gegevens binnen zijn. */
function startKaart() {
  M2 = makeMap('m2', {
    lvl: () => m2lvl,
    v: () => m2v,
    leg: 'm2leg',
    extra: () => (bShow.kaart ? ibOverlay() : '') + (woShow ? wbOverlay() : ''),
    hover: it => {
      if (it) $('m2info').innerHTML = infoHTML(it);
    },
    unlock: () => ($('m2info').innerHTML = infoHTML(null)),
    click: it => {
      $('m2info').innerHTML = infoHTML(it);
      if (!it.d) return;
      sel = it.b ? { g: it.d[0], w: it.d[1], b: it.d[2] } : { g: it.d.g, w: it.d.w, b: null };
      save();
      (it.b ? loadBP(sel.g) : Promise.resolve()).then(() => M2.hilite());
    }
  });
  mvarOpts();
}
function infoHTML(it) {
  if (!it) return '<p class="mute">Wijs een gebied aan op de kaart. Klik om het vast te zetten.</p>';
  if (it.b) {
    const [g, w, bn] = it.k.split('|'),
      b = it.d;
    if (!b) return `<h3>${esc(bn)}</h3><p class="mute sm">${esc(wn(w))}, ${esc(g)}</p><p style="margin-top:10px">Geen energiedata beschikbaar.</p>`;
    return `<h3>${esc(bn)}</h3><p class="mute sm">${esc(wn(w))}, ${esc(g)} · ${nf(b[9])} huishoudens · data: ${esc(b[8])}</p><table style="margin-top:10px"><tbody>
    <tr><td class="l">Piek afname</td><td>${nf(b[6], 2)} MW · ${nf(b[10], 2)} kW/hh</td></tr><tr><td class="l">Piek teruglevering</td><td>${nf(b[7], 2)} MW · ${nf(b[11], 2)} kW/hh</td></tr>
    <tr><td class="l">Afname per jaar</td><td>${nf(b[3])} MWh</td></tr><tr><td class="l">Teruglevering per jaar</td><td>${nf(b[4])} MWh (${nf(b[5])}%)</td></tr></tbody></table>
    ${N ? netLine(N.b[it.k]) : ''}<button class="pri" style="margin-top:12px" data-go="${esc(g + '|' + w + '|' + bn)}">Open buurtprofiel</button> <button style="margin-top:12px" data-go="${esc(g + '|' + w)}">Wijkprofiel</button>`;
  }
  const a = it.d,
    r = a.r;
  return `<h3>${esc(a.n === 'wijk' ? wn(a.w) : a.g)}</h3><p class="mute sm">${a.n === 'wijk' ? esc(a.g) + ' · ' : ''}${nf(r.hh)} huishoudens · ${esc(r.typ)}</p>
   <p style="margin-top:10px">${chip(r.klasse)}</p><table style="margin-top:8px"><tbody>
   <tr><td class="l">Piek afname</td><td>${nf(a.s.piek_afname_MW, 1)} MW${isW(a) ? ' · ' + nf(r.kwa, 2) + ' kW/hh' : ''}</td></tr><tr><td class="l">Piek teruglevering</td><td>${nf(a.s.piek_invoeding_MW, 1)} MW${isW(a) ? ' · ' + nf(r.kwi, 2) + ' kW/hh' : ''}</td></tr>
   <tr><td class="l">Omkeerfactor</td><td>${nf(r.omk, 2)}</td></tr>${isW(a) ? `<tr><td class="l">Grootste netto terug / afname</td><td>${nf(r.ntk, 1)} / ${nf(r.nak, 1)} kW/hh</td></tr>` : ''}<tr><td class="l">Afvlakpotentieel</td><td>${nf(r.afa, 1)} / ${nf(r.afi, 1)} MW</td></tr></tbody></table>
   ${N ? netLine(a.n === 'wijk' ? N.w[a.g + '|' + a.w] : N.g[a.g]) : ''}<button class="pri" style="margin-top:12px" data-go="${esc(a.g + '|' + a.w)}">Open gebiedsprofiel</button>`;
}
$('wb-kaart').onchange = async e => {
  woShow = e.target.checked;
  if (woShow) await loadWB();
  M2?.render();
};
['kaart', 'opl'].forEach(w => {
  $('ib-' + w).onchange = async e => {
    bShow[w] = e.target.checked;
    if (bShow[w]) await loadIbis();
    (w === 'kaart' ? M2 : M7)?.render();
  };
});
$$('#v-kaart .seg:not(.lagen) button').forEach(
  b =>
    (b.onclick = () => {
      m2lvl = b.dataset.l;
      $$('#v-kaart .seg:not(.lagen) button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      mvarOpts();
      M2.render();
    })
);
function mvarOpts() {
  const V = m2lvl === 'buurt' ? BV : AV;
  if (!V[m2v]) m2v = Object.keys(V)[0];
  $('mvar').innerHTML = mvarHTML(V);
  $('mvar').value = m2v;
}
$('mvar').onchange = e => {
  m2v = e.target.value;
  M2.render();
};
$('find').onchange = e => {
  const v = e.target.value.trim().toLowerCase();
  const a = D.areas.find(a => nm(a).toLowerCase() === v) || D.areas.find(a => nm(a).toLowerCase().includes(v));
  if (!a) {
    const b = D.buurten.find(b => (b[2] + ', ' + b[0]).toLowerCase() === v) || D.buurten.find(b => b[2].toLowerCase().includes(v));
    if (!b) return;
    sel = { g: b[0], w: b[1], b: b[2] };
    save();
    m2lvl = 'buurt';
    $$('#v-kaart .seg:not(.lagen) button').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.l === 'buurt')));
    mvarOpts();
    M2.render();
    const k = b[0] + '|' + b[1] + '|' + b[2];
    if (G.b[k]) M2.zoomTo(G.b[k]);
    $('m2info').innerHTML = infoHTML({ b: true, k, d: b });
    loadBP(b[0]).then(() => M2.hilite());
    return;
  }
  sel = { g: a.g, w: a.w, b: null };
  save();
  const lv = a.n === 'wijk' ? 'wijk' : 'gemeente';
  if (m2lvl !== 'buurt') {
    m2lvl = lv;
    $$('#v-kaart .seg:not(.lagen) button').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.l === lv)));
    mvarOpts();
  }
  M2.render();
  M2.zoomTo(a.n === 'wijk' ? G.w_[a.g + '|' + a.w] : G.g[a.g]);
  $('m2info').innerHTML = infoHTML({ d: a, k: a.g + '|' + a.w });
};
