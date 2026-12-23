/* ---------- Energiebeeld-kaart, planning, opwek en opgaven (#energiebeeld) ---------- */

let EB = null,
  OP = null,
  M14 = null,
  ebInit = false,
  ebBg = 'kk',
  ebCl = 'all',
  ebIt = null,
  ebLock = null,
  ebGroups = [],
  ebRG = [],
  ebDy = 'pmiek';
const EBD = { e: ['Elektriciteit', '#e8590c'], h: ['Waterstof', '#1c7ed6'], w: ['Warmte', '#e0a800'], g: ['Groen gas', '#5c940d'] };
const EBF = { k: ['aangelegd / gereed', ''], u: ['in uitvoering / in investeringsplan', ''], p: ['in procedure', ''], v: ['in verkenning', ''] };
const EBC = { A: 'Energiecluster A (Noord)', B: 'Energiecluster B (Noordoost)', C: 'Energiecluster C (Zuidoost)', D: 'Energiecluster D (Zuidwest)' };
const EBCC = () => (dark() ? { A: '#2f4858', B: '#463b5c', C: '#5a4232', D: '#34503a' } : { A: '#d6e6f3', B: '#e6dcf5', C: '#f7e0cf', D: '#dcefdc' });
async function loadEB() {
  if (EB) return EB;
  EB = await haalJson('energiebeeld');
  const m = new Map();
  EB.pj.forEach((p, i) => {
    if (!p[5]) return;
    const k = p[5].join(',');
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(i);
  });
  ebGroups = [...m.values()];
  return EB;
}
async function loadOP() {
  if (OP) return OP;
  OP = await haalJson('opwek');
  const m = new Map();
  OP.pj.forEach((p, i) => {
    if (!p[7] || p[2] === 'm') return;
    const k = p[7].join(',') + '|' + p[1];
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(i);
  });
  ebRG = [...m.values()];
  const at = new Map();
  ebRG.forEach((ids, gi) => {
    const k = OP.pj[ids[0]][7].join(',');
    if (!at.has(k)) at.set(k, []);
    at.get(k).push(gi);
  });
  ebRG = ebRG.map((ids, gi) => {
    const p = OP.pj[ids[0]],
      k = p[7].join(','),
      L = at.get(k),
      j = L.indexOf(gi),
      n = L.length,
      a = (j * 2 * Math.PI) / Math.max(n, 1),
      d = n > 1 ? 130 : 0;
    return {
      ids,
      x: p[7][0] + d * Math.cos(a),
      y: p[7][1] + d * Math.sin(a),
      so: p[1],
      mw: ids.reduce((s, i) => s + OP.pj[i][4], 0),
      h: ids.every(i => OP.pj[i][2] === 'h')
    };
  });
  return OP;
}
const OPS = { w: ['Wind', '#0b7285'], z: ['Zon op veld', '#f08c00'], d: ['Zon op dak', '#fab005'], t: ['Wind of zon (onbepaald)', '#868e96'] };
const OPF = { h: 'huidig (in bedrijf)', b: 'subsidiebeschikking en bouw', l: 'vergunningverlening', a: 'vergunningaanvraag', o: 'voortraject', m: 'ambitie' };
const opSum = a => (a || []).reduce((s, x) => s + (x || 0), 0);
const bioTJ = g => (OP?.bio?.[g] ? opSum(OP.bio[g].tj) : null);
const gasOK = g => {
  const v = VR?.g?.[g],
    a = D?.areas?.find(x => x.n === 'gemeente' && x.g === g);
  return !!(v && v.gas && a?.r?.hh && v.gn / a.r.hh >= 0.75);
};
const bioPct = g => {
  const t = bioTJ(g),
    gas = VR?.g?.[g]?.gas;
  return t != null && gasOK(g) ? ((t * 1e6) / 31.65 / gas) * 100 : null;
};
const DNC = ['#4c6ef5', '#f76707', '#12b886', '#ae3ec9', '#fab005', '#e64980', '#15aabf', '#82c91e', '#868e96', '#5c7cfa'];
function dnCol(n) {
  const L = (OP?.dn?.[ebDy] || []).map(x => x[0]);
  const i = L.indexOf(n);
  return i < 0 ? 'var(--nodata)' : DNC[i % DNC.length];
}
const ebGemCl = g => Object.keys(EB.cl).find(c => EB.cl[c].includes(g));
const ebChip = (d, f) => `<span class="chip" style="--c:${EBD[d][1]}">${EBD[d][0]}</span> <span class="chip k-gelijk">${EBF[f][0]}</span>`;
function ebProj(i) {
  const p = EB.pj[i];
  return `<div style="border-top:1px solid var(--rule);padding-top:8px;margin-top:8px"><b>${esc(p[0])}</b><div style="margin:4px 0">${ebChip(p[1], p[2])}</div>
  <p class="sm">${esc(p[9])}</p><p class="sm mute">${p[6] ? 'Planning: ' + esc(p[6]) + '. ' : ''}${p[7] ? esc(p[7]) + '. ' : ''}${p[8] ? esc(p[8]) + '.' : ''}</p></div>`;
}
function ebGemInfo(g) {
  const G_ = OP?.gm?.[g];
  if (!G_) return '';
  const h = opSum(G_.h),
    p = opSum(G_.p),
    a = opSum(G_.m),
    bp = bioPct(g);
  return `<p class="sm" style="margin-top:6px"><b>Opwek (RES):</b> ${nf(h)} GWh in bedrijf, ${nf(p)} GWh in de pijplijn, ${nf(a)} GWh ambitie.${bp != null ? ` <b>Biogas:</b> potentie ${nf(bioTJ(g))} TJ per jaar, ${nf(bp)}% van het gasverbruik kleinverbruik.` : ''}</p>`;
}
function ebInfo(it) {
  if (ebLock != null) return ebGroupInfo(ebLock);
  if (!it) return '<p class="mute">Wijs een gemeente of buurt aan, of klik op een project, een opwekpunt of een lijn.</p>';
  const g = it.b ? it.k.split('|')[0] : it.k,
    c = ebGemCl(g),
    pj = EB.pj.map((p, i) => [p, i]).filter(([p]) => p[3] === g);
  let h = `<h3>${esc(it.b ? it.k.split('|')[2] : g)}</h3><p class="mute sm">${it.b ? esc(g) + ' · ' : ''}${esc(EBC[c] || '')}</p>`;
  if (it.b && N.b[it.k]) {
    const n = N.b[it.k];
    h += `<p class="sm" style="margin-top:6px">Afname ${capChip(n.af)} · teruglevering ${capChip(n.op)}</p>`;
  }
  if (it.b && OP?.dnb?.[it.k]) {
    const d = OP.dnb[it.k];
    h += `<p class="sm" style="margin-top:6px">Pocket (pMIEK 2.0): <b>${esc(d[0] || '–')}</b></p>`;
  }
  h += ebGemInfo(g);
  if (it.b) h += kkInfo(it.k);
  else h += kkGemInfo(g);
  h += pj.length
    ? `<p class="sm" style="margin-top:8px"><b>${pj.length} project${pj.length > 1 ? 'en' : ''} energie-infrastructuur in ${esc(g)}</b></p>` +
      pj
        .slice(0, 4)
        .map(([, i]) => ebProj(i))
        .join('') +
      (pj.length > 4 ? `<p class="sm mute">… en ${pj.length - 4} meer, zie de tabel onderaan.</p>` : '')
    : '';
  return h + `<button class="pri" style="margin-top:10px" data-go="${esc(g)}|Hele gemeente|">Open gebiedsprofiel ${esc(g)}</button>`;
}
function ebOpRow(i) {
  const p = OP.pj[i];
  return `<div style="border-top:1px solid var(--rule);padding-top:8px;margin-top:8px"><b>${esc(p[0])}</b><div style="margin:4px 0"><span class="chip" style="--c:${OPS[p[1]][1]}">${OPS[p[1]][0]}</span> <span class="chip k-gelijk">${esc(OPF[p[2]])}</span></div>
  <p class="sm">${p[4] ? nf(p[4], 1) + ' MW · ' : ''}${nf(p[5], 1)} GWh per jaar (theoretisch)${p[6] > 1 ? ' · ' + p[6] + ' objecten' : ''}${p[10] != null && p[10] < 1 ? ` · realisatiegraad ${nf(p[10] * 100)}%` : ''}</p>
  <p class="sm mute">${esc(p[3])}${p[9] ? ', ' + esc(p[9].split('|').slice(-1)[0]) : ''} · locatie ${p[8].startsWith('g') ? 'onbekend, op de gemeente gezet' : 'indicatief, op naam aan ' + (p[8][0] === 'w' ? 'de wijk' : 'het dorp of de buurt') + ' gekoppeld'}</p></div>`;
}
function ebGroupInfo(L) {
  if (L[0] === 't') return btInfo(L[1]);
  if (L[0] === 'v') return vgInfo(L[1]);
  if (L[0] === 'k') {
    const l = ebLock;
    ebLock = null;
    const h = ebInfo({ k: L[1], b: true });
    ebLock = l;
    return h.replace(/<button class="pri"/, '<button data-ebx="1" style="margin:10px 8px 0 0">Sluiten</button><button class="pri"');
  }
  if (L[0] === 'l') {
    const [n, d, f, t] = EB.ln[L[1]];
    return `<h3>${esc(n)}</h3><div style="margin:6px 0">${ebChip(d, f)}</div><p class="sm">${esc(t)}</p><p class="sm mute" style="margin-top:6px">Tracé indicatief, gedigitaliseerd uit de overzichtskaart van het voorkeursalternatief (KGG, september 2025).</p><button style="margin-top:10px" data-ebx="1">Sluiten</button>`;
  }
  const strip = s => s.replace(/^<div style="border-top:1px solid var\(--rule\);padding-top:8px;margin-top:8px">/, '<div>');
  if (L[0] === 'r') {
    const ids = ebRG[L[1]].ids;
    return (
      strip(ids.slice(0, 8).map(ebOpRow).join('')) +
      (ids.length > 8 ? `<p class="sm mute">… en ${ids.length - 8} meer.</p>` : '') +
      `<button style="margin-top:10px" data-ebx="1">Sluiten</button>`
    );
  }
  const ids = ebGroups[L[1]];
  return strip(ids.map(ebProj).join('')) + `<button style="margin-top:10px" data-ebx="1">Sluiten</button>`;
}
const ebLvl = () => (['cl', 'bio', 'res', 'gft'].includes(ebBg) ? 'gemeente' : 'buurt');
function ebRamp(v, b, R) {
  if (v == null) return 'var(--nodata)';
  let i = 0;
  while (i < b.length && v > b[i]) i++;
  return R[i];
}
const EBRB = {
  bio: [[25, 50, 100, 200], 'ruimte', 'Biogaspotentie als % van het gasverbruik kleinverbruik', v => nf(v) + '%'],
  gft: [[0.25, 0.5, 1, 1.5], 'warmte', 'Potentieel biogas uit GFT-afval, GJ per hectare per jaar', v => nf(v, 2)],
  res: [[50, 100, 200, 400], 'tl', 'Opwek RES in bedrijf, GWh per jaar', v => nf(v)]
};
function m14custom() {
  const CC = EBCC(),
    lv = ebLvl();
  const items = lv === 'gemeente' ? Object.keys(G.g).map(k => ({ k, p: G.g[k], name: k })) : Object.keys(G.b).map(k => ({ k, p: G.b[k], b: true }));
  let col, legend;
  if (ebBg === 'kk') {
    kkTinten();
    col = kkColor;
    legend = kkLegend();
  } else if (ebBg === 'cl') {
    col = it => CC[ebGemCl(it.k)] || 'var(--nodata)';
    legend = Object.keys(EBC)
      .map(c => `<div><i style="background:${CC[c]}"></i>${esc(EBC[c])}: ${esc(EB.cl[c].join(', '))}</div>`)
      .join('');
  } else if (ebBg === 'af' || ebBg === 'op') {
    col = it => {
      const n = N.b[it.k];
      const v = n ? n[ebBg] : null;
      return v == null || v < 0 ? 'var(--nodata)' : CAPC[v];
    };
    legend =
      `<div style="color:var(--ink);font-weight:600;width:100%">Capaciteitskaart, ${ebBg === 'af' ? 'afname' : 'teruglevering'} per buurt</div>` +
      CAPS.map((l, i) => `<div><i style="background:${CAPC[i]}"></i>${l}</div>`).join('');
  } else if (ebBg === 'dn') {
    const yi = 0;
    col = it => dnCol(OP.dnb[it.k.split('|').slice(0, 3).join('|')]?.[yi]);
    legend =
      `<div style="color:var(--ink);font-weight:600;width:100%">Pocket uit het pMIEK 2.0 (schematisch, per gemeente)</div>` +
      (OP.dn[ebDy] || []).map(([n, , , a]) => `<div><i style="background:${dnCol(n)}"></i>${esc(n)} (${nf(a * 100)}% van Drenthe)</div>`).join('') +
      (OP.nd?.[ebDy] ? '<div><i style="background:repeating-linear-gradient(45deg,#555 0 2px,transparent 2px 5px)"></i>geen data (geaggregeerde PC6)</div>' : '');
  } else {
    const [b, schaal, t, f] = EBRB[ebBg],
      R = ramp(schaal),
      val = g => (ebBg === 'bio' ? bioPct(g) : ebBg === 'gft' ? (OP.bio[g] ? (OP.bio[g].tj[2] * 1000) / OP.bio[g].ha : null) : opSum(OP.gm[g]?.h));
    col = it => ebRamp(val(it.k), b, R);
    legend =
      `<div style="color:var(--ink);font-weight:600;width:100%">${t}</div>` +
      R.map(
        (c, i) =>
          `<div><i style="background:${c}"></i>${i === 0 ? 'tot ' + f(b[0]) : i === R.length - 1 ? 'vanaf ' + f(b[b.length - 1]) : f(b[i - 1]) + ' – ' + f(b[i])}</div>`
      ).join('');
  }
  if (ebGem) {
    const c0 = col,
      fade = 'var(--op3)';
    col = it => (it.k.split('|')[0] !== ebGem ? fade : c0(it));
  }
  return { items, color: col, legend: legend + ebLegend() };
}
function ebCalc(gs) {
  const A = D.areas.filter(a => a.n === 'gemeente' && gs.includes(a.g)),
    sum = f => A.reduce((t, a) => t + (f(a) || 0), 0),
    V = gs.map(g => VR?.g?.[g]).filter(Boolean),
    sv = f => V.reduce((t, r) => t + (f(r) || 0), 0);
  let np = 0,
    nk = 0,
    no = 0;
  gs.forEach(g => {
    const n = N.g[g];
    if (!n) return;
    np += n.npc;
    nk += n.npc * ((n.afd?.[2] || 0) + (n.afd?.[3] || 0));
    no += n.npc * ((n.opd?.[2] || 0) + (n.opd?.[3] || 0));
  });
  const wb = WB.t.filter(t => gs.includes(t.gem)),
    ib = IB.t.filter(t => gs.includes(t.gem)),
    lg = gs
      .map(g => LG.g[g])
      .filter(Boolean)
      .map(laCalc);
  const wbK = wb.filter(t => (t.b || []).some(([k]) => (N.b[k]?.af ?? -1) >= 2)).reduce((s, t) => s + (t.netto || 0), 0);
  const R = bkAllRows().filter(r => gs.includes(r.g)),
    ow = Object.entries(WA.b).filter(([k, v]) => gs.includes(k.split('|')[0]) && v[0] >= 2500).length;
  return {
    hh: sum(a => a.r?.hh),
    af: sum(a => a.s.afname_MWh) / 1000,
    op: sum(a => a.s.invoeding_MWh) / 1000,
    pa: sum(a => a.s.piek_afname_MW),
    pi: sum(a => a.s.piek_invoeding_MW),
    gas: sv(r => r.gas) / 1e6,
    zon: sv(r => r.kwp / 1000 + (r.zb || 0)),
    wind: sv(r => r.wb || 0),
    kr: np ? (nk / np) * 100 : null,
    kro: np ? (no / np) * 100 : null,
    wbn: wb.length,
    wbw: wb.reduce((s, t) => s + (t.netto || 0), 0),
    wbK,
    ibn: ib.length,
    ibha: ib.reduce((s, t) => s + (t.netto || 0), 0),
    lpk: lg.reduce((s, c) => s + (c?.pk || 0), 0),
    R,
    ow,
    nb: R.length
  };
}
const EBOPG = {
  A: [
    [
      'Net',
      'Station Zeijerveen wordt maximaal uitgebreid; voor de vraag in Noord-Drenthe na 2035 is een tweede station nodig (studie Zeijerveen 2, omgeving Assen–Beilen–Eelde, pMIEK 2.0). Koppelstation Wijster 220/110 kV komt in 2029–2030.',
      'pmiek'
    ],
    [
      'Ruimte',
      'Regio Groningen-Assen is in de Nota Ruimte een gebied voor een schaalsprong: 36.000 woningen en 28.000 werkplekken voor 2040 (heel de regio), met extra investeringen in energie als voorwaarde.',
      'nota'
    ],
    ['Warmte', 'Verkenning naar restwarmte van Attero (Wijster) voor Assen en Beilen (pMIEK 2.0).', 'pmiek'],
    ['Waterstof', 'Het tracé Nieuwediep – Ommen (hergebruik gasleiding) loopt door Midden-Drenthe.', 'wndo']
  ],
  B: [
    ['Net', 'Uitbreiding Gasselte Kraanlanden; het nieuwe 380/110 kV-station Musselkanaal (2026) voedt een deel van Zuidoost-Drenthe.', 'pmiek'],
    [
      'Waterstof',
      'Het landelijke tracé begint in Drenthe bij Nieuwediep (Aa en Hunze) en hergebruikt de gasleiding A-619. Waterstofnetwerk Hollandia in Borger-Odoorn is in realisatie en staat op de monitoringslijst van de Energy Board.',
      'wndo'
    ]
  ],
  C: [
    [
      'Industrie',
      'Emmen is in de Nota Ruimte onderdeel van het industriecluster Noord-Nederland, met kansen voor een schaalsprong in combinatie met de Nedersaksenlijn. De industrie rond GETEC en GZI stoot circa 0,5 Mton CO₂ per jaar uit; met waterstof is circa 0,2 Mton te besparen.',
      'nota'
    ],
    [
      'Net',
      'Deelnet Emmen: twee nieuwe 110/20 kV-stations (Emmen Noord en omgeving Bargermeer, TenneT 2031–2033, Enexis vanaf 2035) en Veenoord Boerdijk 380/110 kV (2031–2034). Beide pMIEK 2.0 concreet.',
      'pmiek'
    ],
    [
      'Waterstof',
      'Aftakking van de backbone naar Emmen in 2030, met HDS op Bargermeer. Bij Coevorden het exportstation Vlieghuis richting Duitsland (500–1.000 MW tot circa 2032). Waterstofbehoefte van bedrijven in Coevorden wordt verkend.',
      'wndo'
    ]
  ],
  D: [
    [
      'Waterstof',
      'Verkenningen waterstof in Hoogeveen (met waterstofwijk van RENDO) en Meppel. Het tracé passeert bij Elim; regionale industrie (o.a. Hoogeveen) kan op termijn worden aangesloten.',
      'pmiek'
    ],
    ['Net', 'Nieuw station Riegmeer bij Hoogeveen met 110 kV-tracés vanaf Wijster, nieuwbouw Meppel Noord 110/20 kV, uitbreiding Hoogeveen en Meppel.', 'pmiek'],
    ['Warmte', 'Verkenning naar restwarmte van Attero voor Hoogeveen.', 'pmiek']
  ]
};
function ebGU() {
  const gs = ebCl === 'all' ? Object.values(EB.cl).flat() : EB.cl[ebCl],
    c = ebCalc(gs),
    K = (v, l, sm) => `<div class="kpi"><b>${v}</b><span>${l}</span>${sm ? `<small>${sm}</small>` : ''}</div>`;
  const pj = EB.pj.map((p, i) => [p, i]).filter(([p]) => (ebCl === 'all' ? false : p[4] === ebCl));
  let h = `<p class="lead" style="margin-top:6px">${ebCl === 'all' ? 'Heel Drenthe, ' + gs.length + ' gemeenten.' : esc(EBC[ebCl]) + ': ' + gs.map(g => `<a href="#gebied" data-go="${esc(g)}|Hele gemeente|">${esc(g)}</a>`).join(', ') + '.'}</p>
  <h3 style="margin-top:18px">Energie nu</h3><div class="kpis">${K(nf(c.hh), 'huishoudens')}${K(nf(c.af) + ' GWh', 'elektriciteit afgenomen per jaar', 'okt 2025 – sep 2026')}${K(nf(c.op) + ' GWh', 'teruggeleverd per jaar', nf((c.op / c.af) * 100) + '% van de afname')}${K(nf(c.gas) + ' mln m³', 'aardgas kleinverbruik per jaar', 'Enexis')}${K(nf(c.zon + c.wind) + ' MW', 'opgesteld zon en wind', nf(c.zon) + ' MW zon')}${K(nf(gs.reduce((s, g) => s + opSum(OP.gm[g]?.h), 0)) + ' GWh', 'opwek RES in bedrijf per jaar', nf(gs.reduce((s, g) => s + opSum(OP.gm[g]?.p), 0)) + ' GWh pijplijn, ' + nf(gs.reduce((s, g) => s + opSum(OP.gm[g]?.m), 0)) + ' GWh ambitie')}${K(nf(gs.reduce((s, g) => s + (bioTJ(g) || 0), 0)) + ' TJ', 'biogaspotentie per jaar', 'theoretisch, WarmteAtlas 2014')}</div>
  <h3 style="margin-top:18px">Net</h3><p class="sm">Pocket (pMIEK 2.0): ${esc(
    [
      ...new Set(
        Object.entries(OP.dnb)
          .filter(([k]) => gs.includes(k.split('|')[0]))
          .map(([, v]) => v[0])
          .filter(Boolean)
      )
    ].join(', ')
  )}.</p><div class="kpis">${K(nf(c.kr) + '%', 'van de aansluitingen in een gebied met wachtrij voor afname', 'in onderzoek of tekort')}${K(nf(c.kro) + '%', 'idem voor teruglevering')}${K(nf(c.pa) + ' MW', 'som van de gemeentelijke afnamepieken', 'pieken vallen niet tegelijk')}</div>
  <h3 style="margin-top:18px">Ontwikkelingen die energie vragen</h3><div class="kpis">${K(nf(c.wbw), 'woningen netto in plannen', nf(c.wbn) + ' plannen; ' + nf(c.wbK) + ' in buurten met wachtrij afname')}${K(nf(c.ibn), 'bedrijventerreinen', nf(c.ibha) + ' ha netto')}${K(nf(c.lpk, 1) + ' MW', 'extra piek laden logistiek in 2030', 'ongestuurd, middenscenario')}${K(nf(c.ow), 'buurten met open WKO vanaf 2.500 GJ/ha', 'van ' + nf(c.nb) + ' buurten')}</div>`;
  const tops = BKO.map(o => {
    const b = c.R.slice()
        .sort((x, y) => y.sc[o.id].s - x.sc[o.id].s)
        .filter(x => x.sc[o.id].s >= 40),
      st = b.filter(x => x.sc[o.id].s >= 67).length;
    return `<div class="card" style="border-top:4px solid ${o.c}"><h3>${esc(o.n)}</h3><p class="sm mute">${nf(st)} buurten sterke kans, ${nf(b.length - st)} kansrijk</p>${
      b.length
        ? `<p class="sm" style="margin-top:6px">${b
            .slice(0, 4)
            .map(x => `<a href="#gebied" data-go="${esc(x.g + '|' + x.w + '|' + x.b)}">${esc(x.b)}</a> <span class="mute">(${esc(x.g)}, ${x.sc[o.id].s})</span>`)
            .join('<br>')}</p>`
        : ''
    }</div>`;
  }).join('');
  h += `<h3 style="margin-top:22px">Kansrijke buurten per oplossing</h3><div class="grid4" style="margin-top:8px">${tops}</div><p class="note">Score 0–100 per buurt, zie <a href="#oplossingen">Oplossingen per gebied</a>.</p>`;
  const op =
    ebCl === 'all' ? Object.entries(EBOPG).flatMap(([k, v]) => v.map(x => [EBC[k].replace('Energiecluster ', 'Cluster ') + ' · ' + x[0], x[1], x[2]])) : EBOPG[ebCl];
  h += `<h3 style="margin-top:22px">Energie-opgaven uit de plannen</h3><div class="grid4" style="margin-top:8px">${op.map(([t, x, b]) => `<div class="card"><b>${esc(t)}</b><p class="sm" style="margin-top:6px">${esc(x)}</p><p class="sm mute" style="margin-top:6px">${esc(SRC[b]?.[0] || '')}</p></div>`).join('')}</div>`;
  if (pj.length)
    h += `<h3 style="margin-top:22px">Projecten in dit cluster</h3><div class="scroll"><table class="stack" style="margin-top:8px"><thead><tr><th class="l">Project</th><th class="l">Drager en fase</th><th class="l">Gemeente</th><th class="l">Planning</th><th class="l">Status</th></tr></thead><tbody>${pj.map(([p]) => `<tr><td class="l">${esc(p[0])}</td><td class="l">${ebChip(p[1], p[2])}</td><td class="l">${esc(p[3] || '')}</td><td class="l sm">${esc(p[6])}</td><td class="l sm">${esc(p[8])}</td></tr>`).join('')}</tbody></table></div>`;
  $('eb-gu').innerHTML = h;
}
const EBBS = [
  [
    '1. Cijfers',
    'Vraag, aanbod en flexibiliteit per energiedrager en sector, nu en in twee ETM-scenario’s voor 2050 (Koersvaste Middenweg, basisjaar 2023).',
    [
      [
        'deels',
        'Elektriciteit per kwartier per buurt (afname, teruglevering, pieken), gas kleinverbruik, opgesteld zon en wind, RES-opwek huidig, pijplijn en ambitie',
        ['kaart', 'Kaart'],
        ['pieken', 'Pieken']
      ]
    ],
    'ETM-scenario’s (komen met het Energiebeeld); warmte- en gasvraag van bedrijven en industrie (CBS-maatwerk, aan te vragen); waterstofvraag; personenmobiliteit.'
  ],
  [
    '2. Ruimte',
    'Kaart met de relevante thema’s van de fysieke leefomgeving en ruimtelijke ontwikkelingen, inclusief brede energie-infrastructuur (waterstof, CO₂, warmtenetten, biogas, elektriciteit).',
    [
      [
        'deels',
        'Woningbouwplannen, bedrijventerreinen, laden logistiek, warmtebronnen, biogaspotentie, RES-projecten (op dorp of buurt), waterstoftracé en pMIEK-projecten',
        ['woningbouw', 'Woningbouw'],
        ['bedrijven', 'Bedrijventerreinen'],
        ['laden', 'Laden logistiek'],
        ['warmte', 'Warmtebronnen']
      ]
    ],
    'Exacte locaties (geodata) van de RES-projecten (opgevraagd), bestaande warmtenetten, invoedpunten groen gas, glastuinbouw en landbouw, natuur- en waterbeperkingen, zon op bedrijfsdaken (script klaar).'
  ],
  [
    '3. Energie-infrastructuur',
    'Nettopologie (voedingsgebieden), capaciteit en belasting, nu en in de toekomst.',
    [
      [
        'ja',
        'Voedingsgebieden, TenneT-deelnetten, pMIEK-pockets, capaciteitskaart afname en teruglevering, congestieonderzoek TenneT, projecten Enexis, RENDO en TenneT',
        ['netwerk', 'Opbouw van het net'],
        ['net', 'Netcapaciteit']
      ]
    ],
    'Toekomstige belasting per station (netvisie 2050, Target Grid); prioritering op MS-T-niveau.'
  ],
  [
    '4. Energie-opgaven',
    'Visualisatie en beschrijving van de grote en de vele kleine verschilmakers, op provinciaal, bovenlokaal en lokaal niveau.',
    [
      [
        'deels',
        'Kansen per buurt voor WKO, laadplein, energiehub en buurtbatterij; gebiedsuitwerking per energiecluster',
        ['oplossingen', 'Oplossingen per gebied'],
        ['energiebeeld', 'Energiebeeld-kaart']
      ]
    ],
    'Weging met de ETM-scenario’s en gezamenlijke bestuurlijke duiding.'
  ],
  [
    '5. Onderbouwing',
    'Bijlage met uitgangspunten en gebruikte data (gemeentelijk en provinciaal) en bijlage met het doorlopen proces.',
    [['ja', 'Bronnen, peildata, bewerkingen en voorwaarden per dataset; bouwscripts per onderdeel', ['over', 'Over de data']]],
    'Procesbijlage (betrokken partijen, werksessies) hoort bij het projectteam.'
  ]
];
function ebBS() {
  const ch = { ja: ['beschikbaar', 'st-ok'], deels: ['deels', 'st-deels'], nee: ['ontbreekt', 'st-open'] };
  $('eb-bs').innerHTML =
    '<thead><tr><th class="l">Element</th><th class="l">Wat de handreiking vraagt</th><th class="l">Op deze site</th><th class="l">Nog niet beschikbaar</th></tr></thead><tbody>' +
    EBBS.map(
      ([e, v, [[s, t, ...ls]], m], i) =>
        `<tr><td class="l" style="min-width:190px"><b><span class="eln">${i + 1}</span>${esc(e.replace(/^\d\.\s*/, ''))}</b></td><td class="l sm">${esc(v)}</td><td class="l sm"><span class="st ${ch[s][1]}">${ch[s][0]}</span> ${esc(t)}. ${ls.map(([h, l]) => `<a href="#${h}">${esc(l)}</a>`).join(' · ')}</td><td class="l sm">${esc(m)}</td></tr>`
    ).join('') +
    '</tbody>';
}
function ebTL() {
  const C = { d: ['Drenthe', '#7048e8'], n: ['Rijk', '#495057'], h: ['Waterstof', EBD.h[1]], e: ['Elektriciteit', EBD.e[1]] };
  $('eb-tl').innerHTML =
    `<div class="ebtl">${EB.mijl.map(([j, t, k, cc]) => `<div class="ebm" style="border-left:4px solid ${C[k][1]}"><b>${esc(j)}</b><span class="sm">${esc(t)}</span><small class="mute">${C[k][0]}${cc ? ' · concept' : ''}</small></div>`).join('')}</div>`;
}
const EBKD = [
  [
    'npe',
    'Nationaal Plan Energiesysteem, actualisatie 2026',
    [
      '2027 energiebeelden in alle provincies, 2028 energie-afspraken, 2029 een nieuw NPE.',
      'Voor 2040: 75–95 GW zon, 12–14 GW wind op land en 28 GW (110 GWh) batterijen.',
      'In 2030 500 energiehubs en 200.000 nieuwe aansluitingen op warmtenetten.',
      'Regionaal ligt het handelingsperspectief vooral bij elektrificatie en warmte; groen gas en waterstof alleen bij uitzondering.',
      '2029: slimme warmtepompen en laadpalen als norm, tijdsafhankelijke nettarieven voor kleinverbruikers.'
    ]
  ],
  [
    'nota',
    'Nota Ruimte',
    [
      'Netcongestie oplossen krijgt binnen energie de hoogste prioriteit; ruimte voor energie-infrastructuur wordt vroeg gereserveerd (PEH II in 2028).',
      'Emmen hoort bij het industriecluster Noord-Nederland; kansen voor een schaalsprong met de Nedersaksenlijn. Groningen-Assen: 36.000 woningen en 28.000 werkplekken voor 2040.',
      'Planologisch beleid voor energieopslag op alle schaalniveaus; aangescherpte Voorkeursvolgorde Zon.',
      'Grootschalige elektrolyse primair bij de zeehavens; geen CO₂-opslag op land.'
    ]
  ],
  [
    'ncg',
    'Voortgang aanpak netcongestie',
    [
      'ACM-prioriteringskader met voorrang voor maatschappelijke functies, ook kleinverbruik zoals woningbouw.',
      'Netcongestiepremie: 20% bovenop de grondwaarde bij snelle overeenstemming over grond voor stations.',
      'Wetgevingsprogramma voor kortere procedures en betere planologische bescherming van het 110–150 kV-net.',
      'Expertpool energie-infrastructuur ondersteunt medeoverheden bij inpassing.'
    ]
  ],
  [
    'pmiek',
    'pMIEK 2.0 en uitvoeringsagenda',
    [
      'Vier concrete projecten met pMIEK-status (deelnet Emmen, Zeijerveen 2, aftakking waterstof Emmen) en zeven verkenningen (waterstof, groen gas, warmte, elektrolyse).',
      'Ambtelijk georganiseerd in energieclusters A–D; de Energy Board volgt de projecten met een stoplicht op de ingebruikname.',
      'MS-T-stations vallen buiten het pMIEK en worden binnen de pockets geprioriteerd.'
    ]
  ],
  [
    'res',
    'Begrippenkader RES (januari 2026)',
    [
      'Afspraken over opwektypen, fasen en rekenregels, zodat de opwek van de 30 RES-regio’s optelbaar is; basis van het RES Dataportaal.',
      'Pijplijn telt mee met een realisatiegraad. Voor zon op veld in vergunningverlening hangt die af van netcongestie: 80% bij vrije capaciteit, 10% bij structurele congestie.',
      'Projecten in voortraject en vergunningaanvraag zijn niet openbaar; regio’s houden ook geodata bij per windturbine en zonneveld.'
    ]
  ],
  [
    'hreb',
    'Handreiking Energiebeelden (concept) en plan van aanpak Drenthe (concept)',
    [
      'Vijf elementen: cijfers, ruimte, energie-infrastructuur, energie-opgaven en onderbouwing; ETM met Koersvaste Middenweg en basisjaar 2023.',
      'Vraag en aanbod zo dicht mogelijk bij elkaar laten aansluiten, om transportcapaciteit te beperken.',
      'Drenthe: per gemeente een databouwsteen en een compact gebiedsprofiel, uit bestaande bronnen, zonder brede nieuwe data-uitvraag.'
    ]
  ]
];
function ebKD() {
  $('eb-kd').innerHTML = EBKD.map(
    ([k, t, ls]) =>
      `<div class="card"><h3>${esc(t)}</h3><ul class="sm" style="margin:8px 0 0 18px;padding:0">${ls.map(l => `<li style="margin-bottom:4px">${esc(l)}</li>`).join('')}</ul></div>`
  ).join('');
}
function ebTab() {
  const ord = { k: 0, u: 1, p: 2, v: 3 };
  const R = EB.pj.slice().sort((a, b) => (a[4] || 'Z').localeCompare(b[4] || 'Z') || a[1].localeCompare(b[1]) || ord[a[2]] - ord[b[2]]);
  $('eb-tab').innerHTML =
    '<thead><tr><th class="l">Project</th><th class="l">Drager en fase</th><th class="l">Cluster</th><th class="l">Gemeente</th><th class="l">Planning</th><th class="l">Wie</th><th class="l">Status</th></tr></thead><tbody>' +
    R.map(
      p =>
        `<tr><td class="l">${esc(p[0])}</td><td class="l">${ebChip(p[1], p[2])}</td><td class="l">${esc(p[4] || 'Drenthe')}</td><td class="l">${esc(p[3] || '–')}</td><td class="l sm">${esc(p[6] || '')}</td><td class="l sm">${esc(p[7] || '')}</td><td class="l sm">${esc(p[8] || '')}</td></tr>`
    ).join('') +
    '</tbody>';
}
async function renderEB() {
  if (!N) return;
  if (!ebInit) {
    ebInit = true;
    try {
      await Promise.all([loadEB(), loadOP(), loadWA(), loadLG(), loadIbis(), loadWB(), loadKP(), loadTP()]);
    } catch (e) {
      console.error(e);
      return;
    }
    $('eb-note').textContent =
      'Projecten: pMIEK 2.0 (januari 2025) en uitvoeringsagenda (mei 2025). Waterstoftracé: voorkeursalternatief Waterstofnetwerk Drenthe Overijssel (KGG, september 2025), door ons gedigitaliseerd uit de overzichtskaart; indicatief. Opwek: projectenlijst RES Drenthe (peildatum 31 december 2025) zonder coördinaten; projecten zijn op naam aan een dorp, buurt of wijk gekoppeld en staan op het middelpunt daarvan. De exacte locaties worden opgevraagd. Projecten in voortraject en vergunningaanvraag zijn volgens het Begrippenkader RES niet openbaar en staan niet op de kaart. Pockets: schematische indeling per gemeente uit het pMIEK 2.0 (figuur 5), geen netgrens.';
    M14 = makeMap('m14', {
      lvl: ebLvl,
      hi: () => (ebLock && ebLock[0] === 'k' ? G.b[ebLock[1]] : ebGem ? G.g[ebGem] : null),
      onzoom: ebZoom,
      custom: m14custom,
      extra: ebExtra,
      pst: () => (ebLvl() === 'gemeente' ? `stroke="var(--bg)" stroke-width="1"` : `stroke="var(--bg)" stroke-width=".4"`),
      leg: 'm14leg',
      hover: it => {
        ebIt = it;
        $('m14info').innerHTML = ebInfo(it);
      },
      click: it => {
        ebLock = null;
        ebIt = it;
        ebSelB = it.b ? it.k : null;
        $('m14info').innerHTML = ebInfo(it);
        M14.render();
      },
      unlock: () => {
        ebIt = null;
        ebSelB = null;
        $('m14info').innerHTML = ebInfo(null);
        M14.render();
      }
    });
    let ebDn = null;
    $('m14').addEventListener(
      'pointerdown',
      e => {
        const t = e.target.closest?.('[data-ebg],[data-ebl],[data-ebr],[data-ebt],[data-ebk],[data-ebv]');
        ebDn = t ? [t, e.clientX, e.clientY] : null;
      },
      true
    );
    $('m14').addEventListener(
      'pointerup',
      e => {
        if (!ebDn) return;
        const [t, x, y] = ebDn;
        ebDn = null;
        if (Math.abs(e.clientX - x) + Math.abs(e.clientY - y) > 5) return;
        ebLock =
          t.dataset.ebv != null
            ? ['v', t.dataset.ebv]
            : t.dataset.ebk != null
              ? ['k', t.dataset.ebk]
              : t.dataset.ebt != null
                ? ['t', +t.dataset.ebt]
                : t.dataset.ebg != null
                  ? ['g', +t.dataset.ebg]
                  : t.dataset.ebr != null
                    ? ['r', +t.dataset.ebr]
                    : ['l', t.dataset.ebl];
        $('m14info').innerHTML = ebInfo(null);
        M14.render();
        M14.hilite();
      },
      true
    );
    const goC = e => {
      const g = e.target.closest('[data-go]');
      if (g) {
        e.preventDefault();
        const [a, b, c] = g.dataset.go.split('|');
        go(a, b, c || null);
      }
    };
    $('m14info').addEventListener('click', e => {
      if (e.target.closest('[data-ebx]')) {
        ebLock = null;
        $('m14info').innerHTML = ebInfo(ebIt);
        M14.render();
        return;
      }
      goC(e);
    });
    ['eb-gu', 'op-tab', 'kk-body'].forEach(id => $(id).addEventListener('click', goC));
    const dyShow = () => {
      $('eb-dyw').hidden = true;
      $('eb-ktw').hidden = ebBg !== 'kk' && !$('eb-kp').checked;
    };
    $('eb-bg').onclick = e => {
      const b = e.target.closest('button');
      if (!b) return;
      ebBg = b.dataset.v;
      $$('#eb-bg button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      dyShow();
      M14.render();
    };
    $('eb-dy').onclick = e => {
      const b = e.target.closest('button');
      if (!b) return;
      ebDy = b.dataset.v;
      $$('#eb-dy button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      M14.render();
    };
    $('eb-cl').onclick = e => {
      const b = e.target.closest('button');
      if (!b) return;
      ebCl = b.dataset.v;
      $$('#eb-cl button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      ebGU();
    };
    ['e', 'h', 'w', 'z', 'wi', 'wb', 'ib', 'lg', 'st', 'dg', 'fl', 'kp', 'tp'].forEach(
      d =>
        ($('eb-' + d).onchange = () => {
          dyShow();
          M14.render();
        })
    );
    $('cp-eb').onclick = () =>
      copy($('cp-eb'), [
        ['Project', 'Drager', 'Fase', 'Energiecluster', 'Gemeente', 'Planning', 'Wie', 'Status', 'Toelichting'],
        ...EB.pj.map(p => [p[0], EBD[p[1]][0], EBF[p[2]][0], p[4] || '', p[3] || '', p[6], p[7], p[8], p[9]])
      ]);
    $('cp-op').onclick = () =>
      copy($('cp-op'), [
        ['Project', 'Soort', 'Fase', 'Gemeente', 'Dorp of buurt (indicatief)', 'Koppeling', 'MW', 'GWh per jaar', 'Objecten', 'Realisatiegraad'],
        ...OP.pj.map(x => [x[0], OPS[x[1]][0], OPF[x[2]], x[3], x[9] || '', { b: 'dorp of buurt', w: 'wijk', g: 'gemeente' }[x[8][0]], x[4], x[5], x[6], x[10] ?? ''])
      ]);
    $('eb-gem').innerHTML =
      '<option value="">Heel Drenthe</option>' +
      Object.keys(G.g)
        .sort()
        .map(g => `<option>${esc(g)}</option>`)
        .join('');
    $('eb-gem').onchange = e => {
      ebGem = e.target.value;
      ebLock = null;
      if (ebGem) {
        M14.zoomTo(G.g[ebGem]);
        const c = ebGemCl(ebGem);
        if (c && EB.cl[c]) {
          ebCl = c;
          $$('#eb-cl button').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.v === c)));
          ebGU();
        }
      } else M14.reset();
      M14.render();
      $('m14info').innerHTML = ebGem ? ebInfo({ k: ebGem }) : ebInfo(null);
      ebKK();
      ebMJ();
    };
    $('eb-kt').innerHTML =
      '<option value="">Alle soorten</option>' +
      Object.entries(KKT)
        .map(([k, [n]]) => `<option value="${k}">${esc(n)}</option>`)
        .join('');
    $('eb-kt').onchange = e => {
      ebKT = e.target.value;
      if (ebBg !== 'kk')
        $$('#eb-bg button')
          .find(b => b.dataset.v === 'kk')
          ?.click();
      else M14.render();
    };
    $('cp-kk').onclick = () => copy($('cp-kk'), kkRows());
    {
      const fb = document.createElement('button');
      fb.type = 'button';
      fb.className = 'fsb';
      fb.innerHTML = '⛶ Volledig scherm';
      fb.onclick = () => ebFS(!$('eb-mapwrap').classList.contains('ebfs'));
      $('m14').append(fb);
    }
    $('eb-miss').innerHTML = missHTML();
    $('cp-pm3').onclick = () => copy($('cp-pm3'), pm3Rows());
    $('m14info').innerHTML = ebInfo(null);
    ebGU();
    ebKK();
    ebMJ();
    ebRES();
    ebBS();
    ebPM3();
    ebTL();
    ebKD();
    ebTab();
  }
  M14.render();
  redraw();
}
async function ebGP() {
  try {
    await Promise.all([loadEB(), loadOP()]);
  } catch (e) {
    return '';
  }
  const g = sel.g,
    c = ebGemCl(g),
    pj = EB.pj.map((p, i) => [p, i]).filter(([p]) => p[3] === g),
    r = OP.gm[g];
  const lvl = sel.b ? 'b' : sel.w === 'Hele gemeente' ? 'g' : 'w',
    pre = lvl === 'b' ? sel.g + '|' + sel.w + '|' + sel.b : lvl === 'w' ? sel.g + '|' + sel.w + '|' : g + '|';
  const op = OP.pj.filter(x => x[2] !== 'm' && x[3] === g && (lvl === 'g' || (x[9] && (x[9] === pre || x[9].startsWith(pre))))).sort((a, b) => b[4] - a[4]);
  const bks = Object.keys(OP.dnb).filter(k => (lvl === 'b' ? k === pre : k.startsWith(pre))),
    dns = [0, 1, 2].map(i => [...new Set(bks.map(k => OP.dnb[k][i]).filter(Boolean))]);
  const K = (v, l, sm) => `<div class="kpi"><b>${v}</b><span>${l}</span>${sm ? `<small>${sm}</small>` : ''}</div>`,
    bp = bioPct(g);
  let h = `<h3 style="margin-top:28px">Opwek en biogas</h3><div class="kpis">${r ? K(nf(opSum(r.h)) + ' GWh', 'opwek RES in bedrijf, gemeente', `${nf(r.mwh[1])} MW zon op veld · ${nf(r.mwh[0])} MW wind`) + K(nf(opSum(r.p)) + ' GWh', 'in de pijplijn, gemeente', 'verwacht na realisatiegraad ' + nf(r.pe) + ' GWh') + K(nf(opSum(r.m)) + ' GWh', 'ambitie, gemeente') : ''}${bioTJ(g) != null ? K(nf(bioTJ(g)) + ' TJ', 'biogaspotentie per jaar, gemeente', bp != null ? nf(bp) + '% van het gasverbruik kleinverbruik' : '') : ''}</div>`;
  if (op.length)
    h += `<div class="scroll"><table class="stack" style="margin-top:8px"><thead><tr><th class="l">Opwekproject${lvl === 'g' ? '' : ' in dit gebied'}</th><th class="l">Soort en fase</th><th>MW</th><th class="l">Dorp of buurt (indicatief)</th></tr></thead><tbody>${op
      .slice(0, 12)
      .map(
        x =>
          `<tr><td class="l">${esc(x[0])}</td><td class="l"><span class="chip" style="--c:${OPS[x[1]][1]}">${OPS[x[1]][0]}</span> <span class="sm">${esc(OPF[x[2]])}</span></td><td>${nf(x[4], 1)}</td><td class="l sm">${x[9] ? esc(x[9].split('|').slice(-1)[0]) : '<span class="mute">onbekend</span>'}</td></tr>`
      )
      .join('')}</tbody></table></div>${op.length > 12 ? `<p class="sm mute">… en ${op.length - 12} kleinere projecten.</p>` : ''}`;
  else if (lvl !== 'g') h += '<p class="sm mute">Geen RES-project op naam aan dit gebied gekoppeld. De koppeling is indicatief; exacte locaties worden opgevraagd.</p>';
  h += `<p class="note">RES Drenthe, projectenlijst (31 december 2025); projecten op naam aan dorp of buurt gekoppeld. Biogas: RVO WarmteAtlas (2014). <a href="#energiebeeld">Naar Energiebeeld</a> · <a href="#warmte">Naar Warmtebronnen</a></p>`;
  h +=
    `<h3 style="margin-top:28px">Energie-infrastructuur en energiebeeld</h3><p class="sm">${esc(g)} hoort bij <b>${esc(EBC[c] || '–')}</b> (${esc((EB.cl[c] || []).join(', '))}). Pocket (pMIEK 2.0): <b>${esc(dns[0].join(', ') || '–')}</b>.</p>` +
    (pj.length
      ? `<div class="scroll"><table class="stack" style="margin-top:8px"><thead><tr><th class="l">Project in ${esc(g)}</th><th class="l">Drager en fase</th><th class="l">Planning</th><th class="l">Status</th></tr></thead><tbody>${pj.map(([p]) => `<tr><td class="l">${esc(p[0])}</td><td class="l">${ebChip(p[1], p[2])}</td><td class="l sm">${esc(p[6])}</td><td class="l sm">${esc(p[8])}</td></tr>`).join('')}</tbody></table></div>`
      : '<p class="sm mute">Geen projecten uit het pMIEK of het waterstofnetwerk met een locatie in deze gemeente.</p>') +
    `<p class="note">Bronnen: pMIEK 2.0, uitvoeringsagenda pMIEK, voorkeursalternatief Waterstofnetwerk Drenthe Overijssel, pockets (pMIEK 2.0). <a href="#energiebeeld">Naar Energiebeeld en gebiedsuitwerking</a></p>`;
  return h;
}
/* ---------- opwek (RES), pMIEK 3.0-uitvraag, biogas, beleidskaders ---------- */
function ebRES() {
  const gs = Object.keys(OP.gm).sort((a, b) => a.localeCompare(b, 'nl')),
    T = f => gs.reduce((s, g) => s + opSum(OP.gm[g][f]), 0),
    Ti = (f, i) => gs.reduce((s, g) => s + (OP.gm[g][f][i] || 0), 0);
  const K = (v, l, sm) => `<div class="kpi"><b>${v}</b><span>${l}</span>${sm ? `<small>${sm}</small>` : ''}</div>`,
    h = T('h'),
    p = T('p'),
    a = T('m'),
    pe = gs.reduce((s, g) => s + OP.gm[g].pe, 0),
    np = gs.reduce((s, g) => s + OP.gm[g].np[0], 0),
    npm = gs.reduce((s, g) => s + OP.gm[g].np[1], 0);
  const zk = OP.pj.filter(x => x[1] === 'z' && (x[2] === 'b' || x[2] === 'l') && x[9] && N.b[x[9]]?.op === 3).reduce((s, x) => s + x[4], 0),
    zp = OP.pj.filter(x => x[1] === 'z' && (x[2] === 'b' || x[2] === 'l')).reduce((s, x) => s + x[4], 0);
  const afn = D.areas.filter(x => x.n === 'gemeente').reduce((s, x) => s + x.s.afname_MWh, 0) / 1000;
  $('op-kpi').innerHTML =
    K(nf(h) + ' GWh', 'opwek in bedrijf per jaar', `wind ${nf(Ti('h', 0))} · zon op veld ${nf(Ti('h', 1))} · zon op dak ${nf(Ti('h', 2))}`) +
    K(nf(gs.reduce((s, g) => s + OP.gm[g].mwh[1], 0)) + ' MW', 'zon op veld in bedrijf', nf(gs.reduce((s, g) => s + OP.gm[g].mwh[0], 0)) + ' MW wind') +
    K(nf(p) + ' GWh', 'in de pijplijn', `verwacht na realisatiegraad: ${nf(pe)} GWh`) +
    K(nf(a) + ' GWh', 'ambitie (nog uit te werken)', `totaal ${nf(h + p + a)} GWh`) +
    K(nf((h / afn) * 100) + '%', 'opwek in bedrijf t.o.v. de elektriciteitsafname', 'afname ' + nf(afn) + ' GWh, okt 2025 – sep 2026') +
    K(nf(zk) + ' MW', 'zon op veld in de pijplijn in een buurt met tekort voor teruglevering', `van ${nf(zp)} MW openbare pijplijn`);
  const mx = Math.max(...OP.ts.map(([, r]) => ['h', 'p', 'a'].reduce((s, f) => s + opSum(Object.values(r[f] || {})), 0))),
    C = { h: '#2b8a3e', p: '#f59f00', a: '#adb5bd' };
  $('op-ts').innerHTML = `<div style="display:flex;gap:10px;align-items:flex-end;height:180px">${OP.ts
    .map(([d, r]) => {
      const v = f => opSum(Object.values(r[f] || {}));
      return `<div style="flex:1;display:flex;flex-direction:column;justify-content:flex-end;height:100%" title="${esc(d)}: huidig ${nf(v('h'))}, pijplijn ${nf(v('p'))}, ambitie ${nf(v('a'))} GWh">${['a', 'p', 'h'].map(f => `<div style="height:${(v(f) / mx) * 100}%;background:${C[f]}"></div>`).join('')}<small class="mute" style="text-align:center;margin-top:4px">${esc(d.slice(0, 7))}</small></div>`;
    })
    .join('')}</div>
   <div class="mleg" style="margin-top:8px"><div><i style="background:${C.h}"></i>huidig</div><div><i style="background:${C.p}"></i>pijplijn</div><div><i style="background:${C.a}"></i>ambitie</div></div>`;
  $('op-tab').innerHTML =
    '<thead><tr><th class="l">Gemeente</th><th>In bedrijf, GWh</th><th>Zon op veld, MW</th><th>Wind, MW</th><th>Pijplijn, GWh</th><th>Niet openbaar</th><th>Verwacht uit pijplijn, GWh</th><th>Ambitie, GWh</th><th>Opwek / afname</th><th>Biogas, TJ</th></tr></thead><tbody>' +
    gs
      .map(g => {
        const r = OP.gm[g],
          ar = D.areas.find(x => x.n === 'gemeente' && x.g === g),
          af = ar ? ar.s.afname_MWh / 1000 : null;
        return `<tr class="click" data-go="${esc(g)}|Hele gemeente|"><td class="l">${esc(g)}</td><td title="wind ${nf(r.h[0])} · zon op veld ${nf(r.h[1])} · zon op dak ${nf(r.h[2])}">${nf(opSum(r.h))}</td><td>${nf(r.mwh[1])}</td><td>${nf(r.mwh[0])}</td><td>${nf(opSum(r.p))}</td><td class="sm">${r.np[0] ? nf(r.np[0]) + ' proj., ' + nf(r.np[1]) + ' MW' : '–'}</td><td>${nf(r.pe)}</td><td>${nf(opSum(r.m))}</td><td>${af ? nf((opSum(r.h) / af) * 100) + '%' : '–'}</td><td>${nf(bioTJ(g))}</td></tr>`;
      })
      .join('') +
    '</tbody>';
  const R = OP.pj.filter(x => x[2] !== 'm' && x[4] >= 0.1).slice(0, 400);
  $('op-pj').innerHTML =
    '<thead><tr><th class="l">Project</th><th class="l">Soort en fase</th><th class="l">Gemeente</th><th class="l">Dorp of buurt (indicatief)</th><th>MW</th><th>GWh per jaar</th><th>Realisatiegraad</th></tr></thead><tbody>' +
    R.map(
      x =>
        `<tr><td class="l">${esc(x[0])}${x[6] > 1 ? ` <span class="mute sm">(${x[6]})</span>` : ''}</td><td class="l"><span class="chip" style="--c:${OPS[x[1]][1]}">${OPS[x[1]][0]}</span> <span class="sm">${esc(OPF[x[2]])}</span></td><td class="l">${esc(x[3])}</td><td class="l sm">${
          x[9]
            ? esc(
                x[9]
                  .split('|')
                  .slice(-1)[0]
                  .replace(/^Verspreide huizen /, '')
              )
            : '<span class="mute">onbekend</span>'
        }</td><td>${nf(x[4], 1)}</td><td>${nf(x[5], 1)}</td><td>${x[10] != null ? nf(x[10] * 100) + '%' : '–'}</td></tr>`
    ).join('') +
    '</tbody>';
}
const PM3 = [
  [
    'Gebouwde omgeving',
    'Nieuwbouw en verduurzaming van woningen en utiliteit: aantal, buurt, verwarming, fasering, netbewuste bouw',
    'Woningbouwplannen met aantal netto, buurt of wijk en fasering; warmtebronnen per buurt',
    'deels',
    ['woningbouw', 'Woningbouw'],
    ['warmte', 'Warmtebronnen']
  ],
  [
    'Industrie en bedrijven',
    'Uitbreiding, nieuwe en verduurzaming van bedrijventerreinen en zeer grote afnemers: hectare, milieucategorie, piekvermogen, warmte',
    'IBIS-terreinen met hectare, milieucategorie en buurt; energiehubkans; grootverbruik per gemeente',
    'deels',
    ['bedrijven', 'Bedrijventerreinen']
  ],
  [
    'Laadinfra en mobiliteit',
    'Laadpunten logistiek, zwaar materieel, landbouw, OV en publiek: vermogensvraag in MW',
    'Laadvraag en extra piek van het logistieke wagenpark per buurt (2030), distributiecentra, snelladers',
    'deels',
    ['laden', 'Laden logistiek']
  ],
  [
    'Grootschalige productie',
    'Zon, wind, warmte, groen gas en waterstof: transportvermogen, SDE-ID, fasering',
    'RES-projecten met MW, fase en dorp of buurt; pMIEK-projecten warmte, groen gas en waterstof',
    'deels',
    ['energiebeeld', 'deze pagina']
  ],
  [
    'Grootschalige opslag',
    'Batterijen: gewenst transportvermogen levering en teruglevering, aansluiting',
    'Alleen de kans op een buurtbatterij per buurt; geen projectenlijst',
    'nee',
    ['oplossingen', 'Oplossingen per gebied']
  ],
  ['Maatschappelijke gebiedsontwikkeling', 'Sport, vakantieparken, zorg, campus: vermogen, warmte, flexibiliteit', 'Niet op deze site', 'nee'],
  ['Landbouw', 'Ontwikkelingen in de landbouw', 'Biogaspotentie uit mest en akkerbouw per gemeente', 'deels', ['warmte', 'Warmtebronnen']]
];
function ebPM3() {
  const ch = { ja: ['beschikbaar', 'var(--goed)'], deels: ['deels', 'var(--midden)'], nee: ['ontbreekt', 'var(--stop)'] };
  $('pm3-tab').innerHTML =
    '<thead><tr><th class="l">Tabblad uitvraag</th><th class="l">Wat de uitvraag vraagt</th><th class="l">Wat deze site kan voorinvullen</th></tr></thead><tbody>' +
    PM3.map(
      ([t, v, s, c, ...ls]) =>
        `<tr><td class="l"><b>${esc(t)}</b></td><td class="l sm">${esc(v)}</td><td class="l sm"><span class="chip" style="--c:${ch[c][1]}">${ch[c][0]}</span> ${esc(s)}. ${ls.map(([h, l]) => `<a href="#${h}">${esc(l)}</a>`).join(' · ')}</td></tr>`
    ).join('') +
    '</tbody>';
}
function pm3Rows() {
  const loc = k =>
    k
      ? k
          .split('|')
          .filter(x => x !== 'x')
          .join(' / ')
      : '';
  const R = [['Tabblad', 'Categorie', 'Omschrijving', 'Gemeente', 'Locatie (wijk / buurt)', 'Aantal of vermogen', 'Eenheid', 'Fase of status', 'Bron']];
  WB.t.forEach(t =>
    R.push([
      'Gebouwde omgeving',
      'Nieuwbouw woningen',
      t.n,
      t.gem,
      loc(t.b?.[0]?.[0] || t.wk || ''),
      t.netto,
      'woningen netto',
      t.hz ? t.hz + ' plan' : '',
      'Nationale Woningbouwkaart'
    ])
  );
  IB.t.forEach(t => {
    let b = t.b;
    try {
      if (typeof b === 'string') b = JSON.parse(b.replace(/'/g, '"'));
    } catch (e) {
      b = [];
    }
    R.push([
      'Industrie en bedrijven',
      'Verduurzaming bestaande bedrijventerreinen',
      t.nm || t.n,
      t.gem,
      loc(b?.[0]?.[0] || ''),
      t.netto,
      'ha netto',
      'milieucategorie ' + (t.mc || '–'),
      'IBIS 2024'
    ]);
  });
  OP.pj
    .filter(x => x[2] !== 'm' && x[1] !== 'd')
    .forEach(x =>
      R.push(['Grootschalige productie', x[1] === 'w' ? 'Wind' : 'Zon op land', x[0], x[3], loc(x[9]), x[4], 'MW', OPF[x[2]], 'RES Drenthe, projectenlijst'])
    );
  EB.pj
    .filter(p => p[1] !== 'e')
    .forEach(p => R.push(['Grootschalige productie', { h: 'Waterstof', w: 'Warmte', g: 'Groen gas' }[p[1]], p[0], p[3] || '', '', '', '', EBF[p[2]][0], 'pMIEK 2.0']));
  return R;
}
function bioBand() {
  const el = $('bio-tab');
  if (!el || !OP) return;
  const gs = Object.keys(OP.bio).sort((a, b) => a.localeCompare(b, 'nl')),
    tot = gs.reduce((s, g) => s + bioTJ(g), 0),
    gk = gs.filter(gasOK),
    gas = gk.reduce((s, g) => s + VR.g[g].gas, 0),
    tk = gk.reduce((s, g) => s + bioTJ(g), 0);
  $('bio-kpi').innerHTML =
    `<div class="kpi"><b>${nf(tot / 1000, 1)} PJ</b><span>theoretische biogaspotentie per jaar, Drenthe</span><small>akkerbouw ${nf(gs.reduce((s, g) => s + OP.bio[g].tj[0], 0) / 1000, 1)} · mest ${nf(gs.reduce((s, g) => s + OP.bio[g].tj[1], 0) / 1000, 1)} · GFT ${nf(gs.reduce((s, g) => s + OP.bio[g].tj[2], 0) / 1000, 2)} PJ</small></div><div class="kpi"><b>${nf((tot * 1e6) / 31.65 / 1e6)} mln m³</b><span>aardgasequivalent</span><small>1 m³ aardgas = 31,65 MJ</small></div><div class="kpi"><b>${nf(((tk * 1e6) / 31.65 / gas) * 100)}%</b><span>potentie tegenover het gasverbruik kleinverbruik</span><small>${gk.length} gemeenten waar Enexis het gas levert: ${nf(gas / 1e6)} mln m³ per jaar</small></div>`;
  el.innerHTML =
    '<thead><tr><th class="l">Gemeente</th><th>Akkerbouw, TJ</th><th>Mest, TJ</th><th>GFT, TJ</th><th>Totaal, TJ</th><th>mln m³ aardgas-eq.</th><th>Gas kleinverbruik, mln m³</th><th>Potentie / verbruik</th></tr></thead><tbody>' +
    gs
      .map(g => {
        const b = OP.bio[g].tj,
          t = opSum(b),
          gv = VR?.g?.[g]?.gas;
        return `<tr class="click" data-go="${esc(g)}|Hele gemeente|"><td class="l">${esc(g)}</td>${b.map(x => `<td>${nf(x)}</td>`).join('')}<td><b>${nf(t)}</b></td><td>${nf((t * 1e6) / 31.65 / 1e6, 1)}</td><td>${gasOK(g) ? nf(gv / 1e6, 1) : '<span class="mute" title="gas grotendeels bij RENDO, niet in deze data">deels</span>'}</td><td>${gasOK(g) ? nf(bioPct(g)) + '%' : '–'}</td></tr>`;
      })
      .join('') +
    '</tbody>';
  if (!el.dataset.w) {
    el.dataset.w = 1;
    el.addEventListener('click', e => {
      const r = e.target.closest('[data-go]');
      if (r) {
        const [a, b, c] = r.dataset.go.split('|');
        go(a, b, c || null);
      }
    });
    $('cp-bio').onclick = () =>
      copy($('cp-bio'), [
        ['Gemeente', 'Biogas akkerbouw TJ', 'Biogas mest TJ', 'Biogas GFT TJ', 'Totaal TJ', 'mln m3 aardgasequivalent', 'Gas kleinverbruik mln m3'],
        ...gs.map(g => [g, ...OP.bio[g].tj, bioTJ(g), +((bioTJ(g) * 1e6) / 31.65 / 1e6).toFixed(2), VR?.g?.[g]?.gas ? +(VR.g[g].gas / 1e6).toFixed(2) : ''])
      ]);
  }
}
const KDR = {
  net: [
    [
      'nota',
      'Netcongestie oplossen krijgt binnen energie de hoogste prioriteit. Ruimte voor energie-infrastructuur wordt vroeg gereserveerd; het Programma Energiehoofdstructuur II volgt in 2028.'
    ],
    [
      'ncg',
      'ACM-prioriteringskader: voorrang voor maatschappelijke functies, ook kleinverbruik zoals woningbouw. Kortere procedures en planologische bescherming van het 110–150 kV-net zijn in voorbereiding.'
    ],
    ['npe', 'Vanaf 2029 tijdsafhankelijke nettarieven voor kleinverbruikers, en slimme warmtepompen en laadpalen als norm.']
  ],
  netwerk: [
    ['ncg', 'Netcongestiepremie: 20% bovenop de grondwaarde bij snelle overeenstemming over grond voor nieuwe stations.'],
    ['nota', 'Ruimte voor stations en verbindingen wordt vroeg gereserveerd, ook op 110–150 kV.'],
    ['pmiek', 'De nieuwe stations en de pockets uit het pMIEK staan samen op de kaart van Energiebeeld.']
  ],
  oplossingen: [
    ['npe', '500 energiehubs in 2030, met een versnellingsagenda samen met de netbeheerders.'],
    ['npe', 'Forse groei van flexibiliteit: 28 GW (110 GWh) batterijen in 2040.'],
    ['nota', 'Planologisch beleid voor energieopslag op alle schaalniveaus.']
  ],
  bedrijven: [
    [
      'npe',
      '500 energiehubs in 2030. Voorbeeld: energiehub De Harselaar (Barneveld), met een batterijpark dat met een capaciteitssturend contract ook congestie verzacht.'
    ],
    ['nota', 'Netcapaciteit beter benutten met prikkels in de nettarieven, flexcontracten en energiehubs; bedrijventerreinen meervoudig gebruiken.'],
    ['nota', 'Emmen hoort bij het industriecluster Noord-Nederland, met kansen voor een schaalsprong in combinatie met de Nedersaksenlijn.']
  ],
  woningbouw: [
    ['nota', 'Ruimtelijke plannen voor woningbouw en laadinfrastructuur worden getoetst aan de netcapaciteit en de geplande uitbreiding van het net.'],
    ['nota', 'Regio Groningen-Assen: schaalsprong met 36.000 woningen en 28.000 werkplekken voor 2040, met investeringen in energie als voorwaarde.'],
    ['npe', 'De piekvraag van nieuwe woningbouw en bedrijventerreinen zoveel mogelijk dempen, zodat er minder infrastructuur nodig is.']
  ],
  warmte: [
    ['npe', '200.000 nieuwe aansluitingen op warmtenetten in 2030 en 2,6 miljoen in 2050, met focus op kansrijke wijken.'],
    [
      'nota',
      'Lokale warmtebronnen (geothermie, restwarmte, bodemenergie, aquathermie) verlagen de druk op het elektriciteitsnet; volgens de PBL Startanalyse is collectieve warmte voor minstens een derde van de gebouwde omgeving de beste oplossing.'
    ],
    ['nota', 'In de land- en tuinbouw liggen kansen voor energieproductie, zoals biogas uit mestvergisting en Agri-PV.'],
    ['npe', 'Beoogde invoering van de bijmengverplichting groen gas; regionaal ligt het handelingsperspectief vooral bij elektrificatie en warmte.']
  ],
  laden: [
    ['nota', 'Plannen voor laadinfrastructuur worden getoetst aan de netcapaciteit en de geplande uitbreiding van het net.'],
    ['npe', 'Voor wegtransport is elektrificatie de meest kosteneffectieve route om te verduurzamen.'],
    ['npe', 'Vanaf 2029 slimme laadpalen als norm en tijdsafhankelijke nettarieven.']
  ]
};
const KDL = { npe: 'NPE 2026', nota: 'Nota Ruimte', ncg: 'Kamerbrief netcongestie', pmiek: 'pMIEK 2.0' };
function fillKaders() {
  $$('[data-kader]').forEach(el => {
    const L = KDR[el.dataset.kader];
    if (!L || el.dataset.f) return;
    el.dataset.f = 1;
    el.className = 'callout';
    el.style.borderColor = 'var(--lilac)';
    el.style.marginTop = '16px';
    el.innerHTML = `<b>Beleid dat hier meeweegt.</b><ul class="sm" style="margin:6px 0 0 18px;padding:0">${L.map(([k, t]) => `<li style="margin-bottom:3px">${esc(t)} <span class="mute">(${KDL[k] || k})</span></li>`).join('')}</ul><p class="sm" style="margin-top:6px"><a href="#energiebeeld">Meer in Energiebeeld en gebiedsuitwerking</a></p>`;
  });
}
setTimeout(fillKaders, 0);
