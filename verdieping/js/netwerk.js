/* ---------- Opbouw van het net en energiestromen (#netwerk) ---------- */

let SG = null,
  M5 = null,
  M6 = null,
  wLay = 'tn',
  wNets = { hs: true, t110: true, ms: false },
  SR = null,
  SQ = null,
  sH = 0,
  sPlay = null;
const REG = {
  GLTK: 'Groningen',
  KWD: 'Groningen',
  GNHU: 'Groningen',
  VVL10: 'Groningen',
  VDM: 'Groningen',
  SKN: 'Groningen',
  MP: 'Overijssel',
  SW: 'Overijssel',
  ZS: 'Overijssel',
  DDV: 'Overijssel',
  OMD: 'Overijssel',
  'OS OOSTERWOLDE 10-1i': 'Friesland',
  'OS WOLVEGA 10-2i': 'Friesland'
};
const TNC = {
  Wijster: '#3b7dd8',
  Zeyerveen: '#e0b100',
  'Veenoord Boerdijk': '#8a4fc7',
  'Musselkanaal (Groningen)': '#6b8f3a',
  Groningen: '#7fb07a',
  Overijssel: '#d39a6a',
  Friesland: '#7fb6d9'
};
const tnKey = id => N.vg[id]?.dn || REG[id] || null;
const VC = { 380: '#c8333d', 220: '#46ad3f', 150: '#00a9b5', 110: 'var(--ink)' };
function tkOverlay(fill, o = { hs: true, t110: true, ms: false, faint: false }) {
  const T = N.tk,
    S1 = T.s110,
    op = o.faint ? 0.35 : 1,
    P = Object.fromEntries(S1.st.map(x => [x.n, x.c]));
  let s = T.l
    .filter(([v]) => v >= 220 && o.hs)
    .map(
      ([v, d]) => `<path d="${d}" fill="none" stroke="${VC[v]}" stroke-opacity="${op}" stroke-width="3.4" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`
    )
    .join('');
  if (o.t110) {
    s += T.l
      .filter(([v]) => v < 220)
      .map(
        ([v, d]) =>
          `<path d="${d}" fill="none" stroke="var(--ink)" stroke-opacity="${o.faint ? 0.1 : 0.18}" stroke-width="1.2" stroke-dasharray="4 3" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`
      )
      .join('');
    S1.e.forEach(([a, b, nc, cap, src, kn]) => {
      const A = P[a],
        B = P[b];
      if (!A || !B) return;
      const dx = B[0] - A[0],
        dy = B[1] - A[1],
        L = Math.hypot(dx, dy) || 1,
        nx = (-dy / L) * 38,
        ny = (dx / L) * 38;
      const ln = k =>
        `<line x1="${A[0] + nx * k}" y1="${A[1] + ny * k}" x2="${B[0] + nx * k}" y2="${B[1] + ny * k}" stroke="${kn && !o.faint ? 'var(--af)' : 'var(--ink)'}" stroke-opacity="${op}" stroke-width="${kn && !o.faint ? 3.2 : 1.7}" ${src === 'kaart' ? 'stroke-dasharray="6 4"' : ''} vector-effect="non-scaling-stroke"/>`;
      s += nc > 1 ? ln(-0.5) + ln(0.5) : ln(0);
      if (!o.faint && (cap || nc > 1) && L > 500) {
        const mx = (A[0] + B[0]) / 2 + nx * 3,
          my = (A[1] + B[1]) / 2 + ny * 3;
        s += `<text x="${mx}" y="${my}" data-s="9.5" text-anchor="middle" fill="var(--mute)" stroke="var(--bg)" paint-order="stroke">${nc > 1 ? nc + '×' : ''}${cap ? cap + ' MVA' : ''}</text>`;
      }
    });
  }
  if (o.ms)
    s += N.ms
      .map(
        ([x, y, t]) =>
          `<rect x="${x - 38}" y="${y - 38}" width="76" height="76" fill="${t === 'T' ? 'var(--goed)' : 'var(--goed2)'}" stroke="var(--bg)" stroke-width="1" vector-effect="non-scaling-stroke"/>`
      )
      .join('');
  if (o.hs)
    s += T.st
      .filter(st => st.g)
      .map(st => {
        const [x, y] = st.c;
        return `<circle cx="${x}" cy="${y}" r="135" fill="${st.n && st.vg ? fill(st.vg) : 'var(--bg)'}" fill-opacity="${op}" stroke="var(--ink)" stroke-opacity="${op}" stroke-width="2.6" vector-effect="non-scaling-stroke"/>`;
      })
      .join('');
  if (o.t110)
    s += S1.st
      .filter(st => st.t !== 'g')
      .map(st => {
        const [x, y] = st.c;
        if (st.t === 'k')
          return `<rect x="${x - 60}" y="${y - 60}" width="120" height="120" fill="var(--bg)" fill-opacity="${op}" stroke="var(--ink)" stroke-opacity="${op}" stroke-width="1.6" vector-effect="non-scaling-stroke"/>`;
        return `<circle cx="${x}" cy="${y}" r="120" fill="${st.vg ? fill(st.vg) : 'var(--bg)'}" fill-opacity="${op}" stroke="var(--ink)" stroke-opacity="${op}" stroke-width="2.6" ${st.ben ? 'stroke-dasharray="3 2"' : ''} vector-effect="non-scaling-stroke"/>`;
      })
      .join('');
  if (!o.faint) {
    if (o.hs)
      s += T.nieuw
        .map(st => {
          const [x, y] = st.c;
          return `<path d="M${x} ${y - 120}l120 120-120 120-120-120z" fill="var(--bg)" stroke="var(--lilac)" stroke-width="3" vector-effect="non-scaling-stroke"/><text x="${x + 150}" y="${y + 50}" data-s="11" font-weight="700" fill="var(--lilac)" stroke="var(--bg)" paint-order="stroke">${esc(st.n.replace(/ \(nieuw (.*)\)/, ' (nieuw)'))}</text>`;
        })
        .join('');
    if (o.hs)
      s += T.st
        .filter(st => st.g && st.n)
        .map(
          st =>
            `<text x="${st.c[0] + 150}" y="${st.c[1] + 45}" data-s="12.5" font-weight="700" fill="var(--ink)" stroke="var(--bg)" paint-order="stroke">${esc(st.n)}</text>`
        )
        .join('');
    if (o.t110)
      s += S1.st
        .filter(st => st.t !== 'g')
        .map(
          st =>
            `<text x="${st.c[0] + (st.lx < 0 ? -1 : 1) * (st.t === 'k' ? 90 : 110)}" y="${st.c[1] + 45 + (st.ly || 0)}" ${st.lx < 0 ? 'text-anchor="end"' : ''} data-s="${st.t === 'k' ? 9.5 : 11}" font-weight="${st.t === 'k' ? 400 : 500}" fill="${st.t === 'k' ? 'var(--mute)' : 'var(--ink)'}" stroke="var(--bg)" paint-order="stroke">${esc(st.n)}${st.ben ? ' *' : ''}</text>`
        )
        .join('');
  }
  return `<g pointer-events="none">${s}</g>`;
}
const tkLeg = (o = { hs: true, t110: true, ms: false }) =>
  '<div style="width:100%;height:0"></div>' +
  (o.hs
    ? `<div><i style="background:#c8333d;height:4px"></i>380 kV</div><div><i style="background:#46ad3f;height:4px"></i>220 kV</div><div><i style="width:14px;height:14px;border-radius:50%;background:var(--bg);outline:2.5px solid var(--ink)"></i>koppelstation 380/220 kV</div><div><i style="width:12px;height:12px;background:var(--bg);outline:2px solid var(--lilac);transform:rotate(45deg)"></i>nieuw station</div>`
    : '') +
  (o.t110
    ? `<div><i style="background:var(--ink);height:2px"></i>110 kV-verbinding (schematisch, rechte lijn; dubbel = twee circuits; getal = capaciteit per circuit)</div><div><i style="height:0;background:transparent;border-top:1.5px dashed var(--mute)"></i>tracé volgens netkaart TenneT</div><div><i style="width:11px;height:11px;border-radius:50%;background:var(--bg);outline:2px solid var(--ink)"></i>110 kV-onderstation (gekleurd = voedt een Drents gebied; * = ligging bij benadering)</div><div><i style="width:9px;height:9px;background:var(--bg);outline:1.5px solid var(--ink)"></i>klant- of productiestation</div><div><i style="background:var(--af);height:4px"></i>knelpunt volgens TenneT</div>`
    : '') +
  (o.ms
    ? '<div><i style="width:10px;height:10px;background:var(--goed)"></i>transportverdeelstation MS (Enexis)</div><div><i style="width:10px;height:10px;background:var(--goed2)"></i>distributieverdeelstation MS (Enexis)</div>'
    : '');
function m5custom() {
  const items = Object.entries(N.net2.vga).map(([k, p]) => ({ k, p, vg: k, isvg: 1 })),
    C = CAPC;
  let color, legend;
  if (wLay === 'tn') {
    color = it => TNC[tnKey(it.vg)] || 'var(--nodata)';
    legend =
      '<div style="color:var(--ink);font-weight:600;width:100%">Gevoed vanuit (na de opsplitsing van het Drentse 110 kV-net)</div>' +
      Object.entries(TNC)
        .map(
          ([k, c]) =>
            `<div><i style="background:${c}"></i>${k.startsWith('Musselkanaal') ? 'Deelnet Musselkanaal (Groningen)' : ['Groningen', 'Overijssel', 'Friesland'].includes(k) ? 'Station in ' + k : 'Deelnet ' + k}</div>`
        )
        .join('');
  } else if (wLay === 'vg') {
    color = it => vgCol(it.vg);
    legend = '<div style="color:var(--ink);font-weight:600;width:100%">Voedingsgebieden, in de kleur van het station dat ze voedt</div>';
  } else {
    color = it => {
      const v = N.vg[it.vg];
      return v ? C[v[wLay]] : 'var(--nodata)';
    };
    legend =
      `<div style="color:var(--ink);font-weight:600;width:100%">Capaciteitskaart, ${wLay === 'af' ? 'afname' : 'teruglevering'}</div>` +
      C.map((c, i) => `<div><i style="background:${c};outline:1px solid var(--rule)"></i>${CAPL[i]}</div>`).join('');
  }
  return { items, color, legend: legend + tkLeg(wNets) };
}
function m5extra() {
  return tkOverlay(id => (wLay === 'tn' ? TNC[tnKey(id)] || 'var(--bg)' : vgCol(id)), wNets);
}
function m5info(it) {
  if (!it) return '<p class="mute">Wijs een voedingsgebied aan op de kaart. Klik om het vast te zetten.</p>';
  const v = N.vg[it.vg];
  if (!v) return '';
  const c = v.cap || {},
    tk = tnKey(it.vg),
    r = VR?.vg?.[it.vg];
  return `<h3>Voedingsgebied ${esc(v.n)}</h3><p class="mute sm">${esc(v.st.replace(/^Station\s+/, ''))} · ${esc(v.rnb.join(', '))}</p>
   <table style="margin-top:10px"><tbody><tr><td class="l">Gevoed vanuit</td><td>${esc(tk ? (REG[it.vg] ? 'station in ' + REG[it.vg] : 'deelnet ' + tk) : '–')}</td></tr>
   <tr><td class="l">Wachtrij afname</td><td>${capChip(v.af)}${c.oaf ? ' tot ' + c.oaf : ''}</td></tr><tr><td class="l">Wachtrij teruglevering</td><td>${capChip(v.op)}${c.oin ? ' tot ' + c.oin : ''}</td></tr>
   ${r ? `<tr><td class="l">Zon op daken (kleinverbruik)</td><td>${nf(r.kwp / 1000, 1)} MWp</td></tr><tr><td class="l">Zon en wind grootverbruik</td><td>${nf(r.zb, 1)} MW zon${r.za ? ` (+${nf(r.za, 1)} in aanleg)` : ''}${r.wb ? `, ${nf(r.wb, 1)} MW wind` : ''}</td></tr>` : ''}
   <tr><td class="l">Gemeenten</td><td>${esc(v.gem.join(', '))}</td></tr></tbody></table>
   <button class="pri" style="margin-top:12px" data-vg="${esc(it.vg)}">Netcapaciteit van ${esc(v.n)} →</button>`;
}
/* ladder */
const STEPS = [
  [
    '380/220 kV',
    'Landelijk hoogspanningsnet',
    'TenneT',
    'Verbindt Drenthe met de rest van Nederland en het buitenland. In en rond Drenthe: Meeden (380 kV), Vierverlaten (380/220 kV), Zeyerveen (220 kV) en Zwolle.',
    'Hier zit Drenthe zelden vol. De nieuwe koppelstations (Musselkanaal 2026, Wijster 2029–2030, Veenoord Boerdijk 2031–2034) zijn juist de oplossing voor de laag eronder.',
    'TenneT-deelnetten op <a href="#net">Netcapaciteit</a>'
  ],
  [
    '110 kV',
    'Regionaal transportnet',
    'TenneT',
    'Een netwerk van stations door de hele regio. Elk 110 kV-station is ook een onderstation: daar wordt omgezet naar 10 of 20 kV voor een voedingsgebied.',
    'Hier zit Drenthe vol voor teruglevering, vooral door de verbindingen Bargermeer–Musselkanaal en Hardenberg–Ommen Dante. Ook de transformatoren in een onderstation kunnen vol zitten.',
    'Kaart en energiestromen hieronder; <a href="#net">Voedingsgebieden</a>'
  ],
  [
    '10/20 kV',
    'Middenspanning',
    'Enexis, Rendo (rond Hoogeveen en De Wolden), Liander (enkele randen)',
    'Kabels van het onderstation naar verdeelstations, wijkstations, bedrijven met een grote aansluiting (groter dan 3×80 A) en zonneparken.',
    'De kleur op de Capaciteitskaart gaat over deze aansluitingen: kan een nieuwe of zwaardere grote aansluiting erbij?',
    'Kaartlagen wachtrij op <a href="#net">Netcapaciteit</a>'
  ],
  [
    '0,4 kV',
    'Laagspanning, de straat',
    'Enexis, Rendo, Liander',
    'Van het wijkstation naar woningen en kleine bedrijven, met zonnepanelen, laadpalen en warmtepompen.',
    'Krapte merk je hier aan spanningsproblemen op zonnige dagen of koude avonden. Dat staat niet op de Capaciteitskaart; de buurtpieken op deze site geven een beeld.',
    '<a href="#kaart">Kaart</a>, <a href="#gebied">Gebiedsprofiel</a>'
  ]
];
function renderSteps() {
  const K = VR
    ? Object.values(VR.g).reduce((a, g) => {
        for (const k in g) a[k] = (a[k] || 0) + g[k];
        return a;
      }, {})
    : {};
  const X = [
    'Stations: Meeden, Vierverlaten, Zeyerveen en Zwolle; nieuw: Musselkanaal, Wijster, Veenoord Boerdijk.',
    `Circa ${N.tk.s110.st.filter(s => s.t === 'o').length} onderstations in en rond Drenthe.`,
    VR ? `${nf(K.zb)} MW zon en ${nf(K.wb)} MW wind op grootverbruik (Enexis), ${nf(K.za)} MW zon in aanleg.` : '',
    VR ? `${nf(K.en)} aansluitingen, ${nf(K.kvpv)} met zonnepanelen (${nf(K.kwp / 1000)} MWp) (Enexis).` : ''
  ];
  const T = [
    ['koppelstation', '380/220 → 110 kV'],
    ['onderstation', '110 → 10/20 kV, voedt een voedingsgebied'],
    ['wijkstation', '10 → 0,4 kV']
  ];
  $('w-steps').innerHTML = STEPS.map(
    (s, i) =>
      `<div class="step"><div class="stepv"><b>${s[0]}</b><span>${s[1]}</span><span class="stepo">Beheer: ${s[2]}</span></div><div class="stepb"><p>${s[3]}</p>${X[i] ? `<p class="sm mute" style="margin-top:4px">${X[i]}</p>` : ''}<p style="margin-top:8px"><b>Als het hier vol zit:</b> ${s[4]}</p><p class="sm" style="margin-top:6px">Op deze site: ${s[5]}</p></div></div>` +
      (i < 3 ? `<div class="stepc"><span class="stepi" aria-hidden="true"></span><b>${T[i][0]}</b> <span class="mute">${T[i][1]}</span></div>` : '')
  ).join('');
}
function renderBuren() {
  const tot = Object.values(N.vg).reduce((a, v) => a + v.npc, 0),
    sh = r =>
      (Object.keys(N.vg)
        .filter(i => REG[i] === r)
        .reduce((a, i) => a + N.vg[i].npc, 0) /
        tot) *
      100;
  const t = N.tg;
  $('w-buurlead').textContent =
    `Ongeveer ${nf(100 - sh('Groningen') - sh('Overijssel') - sh('Friesland'))}% van de Drentse postcodes hangt aan het 110 kV-net van Drenthe zelf. De rest wordt gevoed vanuit stations die bij het net van Groningen (${nf(sh('Groningen'))}%), Overijssel (${nf(sh('Overijssel'))}%) of Friesland (${sh('Friesland') < 0.1 ? 'minder dan 0,1' : nf(sh('Friesland'), 1)}%) horen. Voor die gebieden gelden de wachtrijen en einddata van de buurprovincie.`;
  const vl = r =>
    Object.keys(N.vg)
      .filter(i => REG[i] === r)
      .sort((a, b) => N.vg[b].npc - N.vg[a].npc)
      .map(i => `<button class="lnk" data-vg="${esc(i)}">${esc(N.vg[i].n)}</button> <span class="mute">(${nf(N.vg[i].npc)})</span>`)
      .join(', ');
  const C = (h, col, body) => `<div class="card" style="border-top:5px solid ${col}"><h3>${h}</h3>${body}</div>`;
  $('w-buren').innerHTML = [
    C(
      'Groningen',
      TNC.Groningen,
      `<p class="sm" style="margin-top:8px">Noord-Drenthe (Tynaarlo, Noordenveld, Aa en Hunze) en een deel van Borger-Odoorn hangen aan Vierverlaten, Groningen, Kropswolde, Veendam, Stadskanaal en Gasselte Kraanlanden. Gasselte ligt in Drenthe maar valt bij TenneT onder Groningen. Meeden (380 kV) is het koppelpunt voor Oost-Drenthe; de verbinding Bargermeer–Meeden wordt verzwaard (2031–2034). Musselkanaal Zandberg gaat na Veenoord Boerdijk naar het deelnet Musselkanaal.</p><p class="sm" style="margin-top:8px">TenneT-gebied Groningen West, teruglevering: ${nf(t['Groningen West']?.ain)} MW aanwezig, ${nf(t['Groningen West']?.bin)} MW benodigd, verwacht opgelost ${t['Groningen West']?.oin || '–'}.</p><p class="sm" style="margin-top:8px">Voedingsgebieden (Drentse postcodes): ${vl('Groningen')}</p>`
    ),
    C(
      'Overijssel',
      TNC.Overijssel,
      `<p class="sm" style="margin-top:8px">Zuidwest-Drenthe (Meppel, De Wolden, delen van Westerveld) hangt aan Meppel, Steenwijk, Zwartsluis, Dedemsvaart en Ommen Dante. Meppel ligt in Drenthe maar valt bij TenneT onder Overijssel. De overbelaste verbinding Hardenberg–Ommen Dante beperkt ook het Drentse net. De Drents Overijsselse Netversterking (2033–2036) moet beide regio's ontlasten.</p><p class="sm" style="margin-top:8px">TenneT Zwolle West, afname: verwacht opgelost ${t['Zwolle West']?.oaf || '–'}. Zwolle Hessenweg, teruglevering: verwacht opgelost ${t['Zwolle Hessenweg']?.oin || '–'}.</p><p class="sm" style="margin-top:8px">Voedingsgebieden: ${vl('Overijssel')}</p>`
    ),
    C(
      'Friesland',
      TNC.Friesland,
      `<p class="sm" style="margin-top:8px">Alleen een handvol postcodes aan de westrand (Westerveld, Noordenveld, Midden-Drenthe) wordt door Liander gevoed vanuit Oosterwolde en Wolvega. Voor die adressen geldt het Friese net.</p><p class="sm" style="margin-top:8px">TenneT Friesland, teruglevering: verwacht opgelost ${t.Friesland?.oin || '–'}.</p><p class="sm" style="margin-top:8px">Voedingsgebieden: ${vl('Friesland')}</p>`
    )
  ].join('');
}
/* energiestromen */
async function loadStroom() {
  if (SR) return;
  const R = await haalJson('stroom');
  const bin = Uint8Array.from(atob(R.d), c => c.charCodeAt(0));
  const buf = await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  SQ = new Uint16Array(buf);
  const b2 = Uint8Array.from(atob(R.gv), c => c.charCodeAt(0));
  SG = new Uint16Array(await new Response(new Blob([b2]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  SR = R;
}
const sv = (j, c, h) => SQ[(j * 2 + c) * SR.h + h] / 10;
const p2 = n => String(n).padStart(2, '0');
function hT(h) {
  let m = SR.months[0];
  for (const x of SR.months) if (h >= x[1]) m = x;
  const [d, t] = m[0].split(' ');
  const [y, mo, dd] = d.split('-').map(Number);
  const dt = new Date(Date.UTC(y, mo - 1, dd, +(t || '0:0').split(':')[0]) + (h - m[1]) * 3600e3);
  return dt;
}
function hFromDate(ds, hr) {
  for (let h = 0; h < SR.h; h++) {
    const d = hT(h);
    if (d.toISOString().slice(0, 10) === ds && d.getUTCHours() === hr) return h;
  }
  return null;
}
const stPos = id => (N.tk.s110.st.find(s => s.vg === id) || N.tk.st.find(s => s.vg === id) || {}).c || N.vg[id]?.c;
const HUB = { Drenthe: ['Zeyerveen', 'Meeden', 'Zwolle'], Groningen: ['Vierverlaten', 'Meeden'], Overijssel: ['Zwolle'] };
function flowState(h) {
  const rows = SR.vg.map((id, j) => ({ id, af: sv(j, 0, h), inv: sv(j, 1, h) })).map(r => ({ ...r, net: r.af - r.inv }));
  const reg = {};
  rows.forEach(r => {
    const R = REG[r.id] === 'Groningen' ? 'Groningen' : REG[r.id] === 'Overijssel' ? 'Overijssel' : REG[r.id] === 'Friesland' ? null : 'Drenthe';
    if (R) reg[R] = (reg[R] || 0) + r.net;
  });
  return { rows, reg };
}
function m6custom() {
  const F = flowState(sH),
    by = Object.fromEntries(F.rows.map(r => [r.id, r])),
    af = colorOf('--af'),
    iv = colorOf('--inv'),
    bg = colorOf('--panel');
  return {
    items: Object.entries(N.net2.vga).map(([k, p]) => ({ k, p, vg: k, isvg: 1 })),
    color: it => {
      const r = by[it.vg];
      if (!r) return 'var(--nodata)';
      const t = Math.min(1, Math.abs(r.net) / 25) ** 0.7;
      return mix(bg, r.net >= 0 ? af : iv, 0.12 + 0.88 * t);
    },
    legend: `<div style="color:var(--ink);font-weight:600;width:100%">Netto belasting per voedingsgebied op dit moment</div><div><i style="background:var(--af)"></i>netto afname: stroom komt van het station naar het gebied</div><div><i style="background:var(--inv)"></i>netto teruglevering: overschot gaat naar het station</div><div>volle kleur = 25 MW of meer</div><div><i style="background:var(--ink);height:4px"></i>pijl: dikte = vermogen, bewegende streepjes = richting, getal = MW</div><div><i style="border-top:3px dashed var(--mute);height:0;background:transparent"></i>saldo per regio met het landelijke net (verdeling over de koppelstations niet bekend)</div>`
  };
}
function arrow(a, b, mw, col, cls, dash) {
  const w = dash ? 3 : Math.max(1.5, Math.min(14, 2 + Math.sqrt(mw) * 2)),
    dx = b[0] - a[0],
    dy = b[1] - a[1],
    L = Math.hypot(dx, dy) || 1,
    ux = dx / L,
    uy = dy / L,
    hl = Math.min(260, L * 0.35),
    ex = b[0] - ux * 170,
    ey = b[1] - uy * 170;
  return `<line x1="${a[0]}" y1="${a[1]}" x2="${ex}" y2="${ey}" stroke="var(--bg)" stroke-width="${w + 4}" stroke-linecap="round" vector-effect="non-scaling-stroke" opacity=".85"/><line x1="${a[0]}" y1="${a[1]}" x2="${ex}" y2="${ey}" stroke="${col}" stroke-width="${w}" stroke-linecap="round" vector-effect="non-scaling-stroke" class="${cls}"/><path d="M${ex + ux * hl * 0.2} ${ey + uy * hl * 0.2}l${-ux * hl - uy * hl * 0.55} ${-uy * hl + ux * hl * 0.55}l${uy * hl * 1.1} ${-ux * hl * 1.1}z" fill="${col}"/>`;
}
function m6extra() {
  const F = flowState(sH);
  let o = tkOverlay(() => 'var(--bg)', { hs: true, t110: true, ms: false, faint: true });
  F.rows.forEach(r => {
    if (Math.abs(r.net) < 0.3 || !N.vg[r.id]) return;
    const c = N.vg[r.id].c,
      s = stPos(r.id);
    if (!s) return;
    o += r.net < 0 ? arrow(c, s, -r.net, ramp('tl')[4], 'flow') : arrow(s, c, r.net, ramp('af')[4], 'flow');
    o += `<text x="${c[0] * 0.55 + s[0] * 0.45}" y="${c[1] * 0.55 + s[1] * 0.45 - 90}" data-s="11" text-anchor="middle" font-weight="700" fill="${ramp(r.net < 0 ? 'tl' : 'af')[4]}" stroke="var(--bg)" paint-order="stroke">${nf(Math.abs(r.net), Math.abs(r.net) < 10 ? 1 : 0)}</text>`;
  });
  const cen = { Drenthe: [5200, 6200], Groningen: [5600, 700], Overijssel: [2600, 10200] },
    hub = n => (N.tk.st.find(s => s.n === n) || {}).c;
  Object.entries(F.reg).forEach(([R, v]) => {
    if (Math.abs(v) < 0.5) return;
    HUB[R].forEach(hn => {
      const h = hub(hn);
      if (!h) return;
      o += v < 0 ? arrow(cen[R], h, 0, 'var(--mute)', 'flow', 1) : arrow(h, cen[R], 0, 'var(--mute)', 'flow', 1);
    });
    o += `<text x="${cen[R][0]}" y="${cen[R][1]}" data-s="12.5" text-anchor="middle" font-weight="700" fill="var(--ink)" stroke="var(--bg)" paint-order="stroke">${R}: ${v < 0 ? 'overschot' : 'tekort'} ${nf(Math.abs(v))} MW</text>`;
  });
  o += N.tk.st
    .filter(s => s.g && s.n)
    .map(
      st => `<text x="${st.c[0] + 150}" y="${st.c[1] + 45}" data-s="11.5" font-weight="700" fill="var(--ink)" stroke="var(--bg)" paint-order="stroke">${esc(st.n)}</text>`
    )
    .join('');
  return `<g pointer-events="none">${o}</g>`;
}
function renderFlow() {
  if (!SR || !M6) return;
  const F = flowState(sH),
    d = hT(sH),
    af = F.rows.reduce((a, r) => a + r.af, 0),
    iv = F.rows.reduce((a, r) => a + r.inv, 0),
    net = af - iv;
  $('s-when').textContent = `${d.getUTCDate()} ${MND[d.getUTCMonth()]} ${d.getUTCFullYear()}, ${p2(d.getUTCHours())}:00–${p2((d.getUTCHours() + 1) % 24)}:00`;
  $('s-sum').textContent =
    net < 0 ? `Drenthe levert netto ${nf(-net)} MW terug aan het hoogspanningsnet` : `Drenthe neemt netto ${nf(net)} MW af van het hoogspanningsnet`;
  $('s-date').value = d.toISOString().slice(0, 10);
  $('s-hour').value = d.getUTCHours();
  $('s-hl').textContent = p2(d.getUTCHours()) + ':00';
  const K = (v, l, c) => `<div class="kpi"><b class="${c || ''}">${v}</b><span>${l}</span></div>`,
    nOv = F.rows.filter(r => r.net < -0.3 && N.vg[r.id]?.dr >= 50).length;
  $('s-kpi').innerHTML =
    K(nf(af) + ' MW', 'afname, alle Drentse buurten', 'af') +
    K(nf(iv) + ' MW', 'teruglevering', 'inv') +
    K((net < 0 ? '−' : '+') + nf(Math.abs(net)) + ' MW', 'saldo (+ = afname)') +
    K(nOv + ' van ' + vgMain().length, 'voedingsgebieden met overschot');
  {
    const ga = SG ? SG[sH] : 65535,
      gi = SG ? SG[SR.h + sH] : 65535;
    $('s-gv').innerHTML =
      ga === 65535
        ? 'Voor dit moment zijn geen uurwaarden van grootverbruik beschikbaar (die lopen van mei 2025 tot en met april 2026).'
        : `<b>Ter vergelijking, grootverbruik op dit uur</b> (gemeten, alle Drentse gemeenten): afname ${nf(ga / 10)} MW, teruglevering ${nf(gi / 10)} MW. ${gi / 10 > iv ? 'Dat is meer teruglevering dan alle buurten samen in de energieprofielen: grote parken zitten (deels) niet in de buurtdata, dus het werkelijke overschot is groter dan de kaart laat zien.' : 'De buurtdata hierboven bevat ook grootverbruik, maar afgeschermde grote aansluitingen ontbreken.'}`;
  }
  $('s-top').innerHTML =
    '<tbody>' +
    [...F.rows]
      .filter(r => N.vg[r.id])
      .sort((a, b) => Math.abs(b.net) - Math.abs(a.net))
      .slice(0, 7)
      .map(
        r =>
          `<tr class="click" data-vg="${esc(r.id)}"><td>${esc(vgN(r.id))}</td><td class="${r.net < 0 ? 'inv' : 'af'}" style="color:var(--${r.net < 0 ? 'inv' : 'af'})">${r.net < 0 ? '↑ ' : '↓ '}${nf(Math.abs(r.net), 1)} MW</td><td class="l sm mute">${r.net < 0 ? 'overschot naar station' : 'van station naar gebied'}</td></tr>`
      )
      .join('') +
    '</tbody>';
  M6.render();
  redraw();
}
fig('s-day', (s, W, H) => {
  if (!SR) return;
  const d = hT(sH),
    h0 = sH - d.getUTCHours(),
    vals = [];
  for (let k = 0; k < 24; k++) {
    const h = h0 + k;
    if (h < 0 || h >= SR.h) {
      vals.push(null);
      continue;
    }
    const F = flowState(h);
    vals.push(F.rows.reduce((a, r) => a + r.net, 0));
  }
  const L = 46,
    R = 6,
    T = 8,
    B = 22,
    mx = Math.max(10, ...vals.map(v => Math.abs(v || 0))),
    step = nice(mx / 2),
    hi = Math.ceil(mx / step) * step,
    Y = v => T + (H - T - B) * (1 - (v + hi) / (2 * hi)),
    bw = (W - L - R) / 24;
  let o = '';
  for (let v = -hi; v <= hi + 1e-9; v += step)
    o += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="${v === 0 ? 'var(--mute)' : 'var(--rule)'}"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end" font-size="11" fill="var(--mute)">${nf(Math.abs(v))}</text>`;
  vals.forEach((v, k) => {
    if (v == null) return;
    const x = L + k * bw;
    o += `<rect data-h="${h0 + k}" x="${x + 1}" y="${Math.min(Y(0), Y(v))}" width="${bw - 2}" height="${Math.abs(Y(v) - Y(0)) || 1}" fill="var(--${v < 0 ? 'inv' : 'af'})" opacity="${h0 + k === sH ? 1 : 0.45}" style="cursor:pointer"/>`;
    if (k % 6 === 0) o += `<text x="${x + bw / 2}" y="${H - 6}" text-anchor="middle" font-size="11" fill="var(--mute)">${k}u</text>`;
  });
  s.innerHTML = o;
  s.onclick = e => {
    const h = e.target.dataset?.h;
    if (h != null) {
      sH = +h;
      renderFlow();
    }
  };
});
let wInit = false;
async function renderNetwerk() {
  if (!N || !N.net2) return;
  if (!wInit) {
    wInit = true;
    renderSteps();
    renderBuren();
    M5 = makeMap('m5', {
      lvl: () => 'vg',
      custom: m5custom,
      extra: m5extra,
      leg: 'm5leg',
      full: () => [-1500, -1500, 13000, 14200],
      hover: it => {
        if (it) $('m5info').innerHTML = m5info(it);
      },
      click: it => {
        $('m5info').innerHTML = m5info(it);
      }
    });
    M6 = makeMap('m6', {
      lvl: () => 'vg',
      custom: m6custom,
      extra: m6extra,
      leg: 'm6leg',
      full: () => [-1500, -1500, 13000, 14200],
      hover: () => {},
      click: it => {
        if (it?.isvg) pickVG(it.vg, true);
      }
    });
    try {
      await loadStroom();
      sH = SR.pre[0][1];
      $('s-pre').innerHTML = SR.pre.map(([n, h]) => `<button data-h="${h}">${esc(n)}</button>`).join('');
      const a = hT(0).toISOString().slice(0, 10),
        b = hT(SR.h - 1)
          .toISOString()
          .slice(0, 10);
      $('s-date').min = a;
      $('s-date').max = b;
    } catch (e) {
      console.error(e);
    }
  }
  M5.render();
  renderFlow();
  redraw();
}
$('w-lay').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  wLay = b.dataset.v;
  $$('#w-lay button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  M5.render();
};
$('w-nets').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  wNets[b.dataset.v] = !wNets[b.dataset.v];
  b.setAttribute('aria-pressed', String(wNets[b.dataset.v]));
  M5.render();
};
$('s-pre').onclick = e => {
  const b = e.target.closest('button[data-h]');
  if (!b) return;
  sH = +b.dataset.h;
  renderFlow();
};
$('s-hour').oninput = e => {
  const d = hT(sH),
    h = sH - d.getUTCHours() + +e.target.value;
  if (h >= 0 && h < SR.h) {
    sH = h;
    renderFlow();
  }
};
$('s-date').onchange = e => {
  const h = hFromDate(e.target.value, +$('s-hour').value);
  if (h != null) {
    sH = h;
    renderFlow();
  }
};
$('s-play').onclick = () => {
  if (sPlay) {
    clearInterval(sPlay);
    sPlay = null;
    $('s-play').textContent = '▶ Speel de dag af';
    return;
  }
  const d = hT(sH);
  sH -= d.getUTCHours();
  renderFlow();
  $('s-play').textContent = '❚❚ Pauze';
  sPlay = setInterval(() => {
    const d = hT(sH);
    if (d.getUTCHours() >= 23 || sH >= SR.h - 1) {
      clearInterval(sPlay);
      sPlay = null;
      $('s-play').textContent = '▶ Speel de dag af';
      return;
    }
    sH++;
    renderFlow();
  }, 800);
};
