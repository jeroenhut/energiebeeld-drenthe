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
/** Deelnetten na de opsplitsing van het Drentse 110 kV-net, en de buurprovincies die een deel van Drenthe voeden. */
const DEELNET = {
  Wijster: 'var(--dn1)',
  Zeyerveen: 'var(--dn2)',
  'Veenoord Boerdijk': 'var(--dn3)',
  'Musselkanaal (Groningen)': 'var(--dn4)',
  Groningen: 'var(--bu1)',
  Overijssel: 'var(--bu2)',
  Friesland: 'var(--bu3)'
};
const deelnetVan = id => N.vg[id]?.dn || REG[id] || null;
const deelnetKleur = id => DEELNET[deelnetVan(id)] || 'var(--nodata)';
/** Lichtere tint voor het vlak zelf, zodat de lijnen en namen eroverheen leesbaar blijven. */
const tint = kleur => `color-mix(in srgb,${kleur} 42%,var(--bg))`;
const ringPad = r => {
  let d = '';
  for (let i = 0; i < r.length; i += 2) d += (i ? 'L' : 'M') + r[i] + ' ' + r[i + 1];
  return d;
};
/** Verschuiving van een stationsnaam, waar hij anders over een andere naam of lijn valt: [dx, dy, uitlijning]. */
const NAAMPLEK = {
  Zeijerveen: [-190, 45, 'end'],
  Vierverlaten: [-190, 45, 'end'],
  'Gasselte Kraanlanden': [-150, 45, 'end'],
  Bargermeer: [130, 130, 'start'],
  'Wijster nieuw': [160, 150, 'start']
};
/**
 * Het hoogspanningsnet over een kaart: lijnen per spanning, stations, knelpunten en geplande koppelstations.
 * De ligging komt uit OpenStreetMap (HS), de knelpunten en nieuwe stations uit het congestieonderzoek van TenneT.
 * vul(id) geeft de kleur van een station: die van het gebied dat het voedt.
 */
function netOpKaart(vul, { hs = true, t110 = true, ms = false, flauw = false } = {}) {
  const dicht = flauw ? 0.35 : 1,
    aan = kv => (kv >= 220 ? hs : t110);
  const lijn = (l, kleur, dik, streep) =>
    `<path d="${l.map(ringPad).join('')}" fill="none" stroke="${kleur}" stroke-width="${dik}" stroke-opacity="${dicht}" stroke-linecap="round" stroke-linejoin="round"${streep ? ' stroke-dasharray="5 4"' : ''} vector-effect="non-scaling-stroke"/>`;
  const naam = (id, x, y, tekst, { maat = 11, dik = 600, kleur = 'var(--ink)', klas = '' } = {}) => {
    const [dx, dy, kant] = NAAMPLEK[id] || [150, 45, 'start'];
    return `<text${klas ? ` class="${klas}"` : ''} x="${x + dx}" y="${y + dy}" text-anchor="${kant}"${kant === 'start' ? ` data-dx="${dx}"` : ''} data-s="${maat}" font-weight="${dik}" fill="${kleur}" stroke="var(--bg)" paint-order="stroke">${esc(tekst)}</text>`;
  };
  const bol = (x, y, r, kleur, rand) =>
    `<circle cx="${x}" cy="${y}" r="${r}" fill="${kleur}" stroke="var(--ink)" stroke-opacity="${dicht}" stroke-width="${rand}" vector-effect="non-scaling-stroke"/>`;
  let s = '';
  for (const [kv, soort, l] of HS.lijnen) {
    if (!aan(kv)) continue;
    s += lijn(l, 'var(--ink)', kv >= 380 ? 5 : kv >= 220 ? 3 : 1.5, soort === 'cable');
    if (kv >= 380) s += lijn(l, 'var(--bg)', 2);
  }
  if (t110 && !flauw) for (const [, , l] of HS.knel) s += lijn(l, 'var(--bg)', 7) + lijn(l, 'var(--stop)', 3.6);
  if (ms)
    s += N.ms
      .map(([x, y, t]) => `<rect x="${x - 38}" y="${y - 38}" width="76" height="76" fill="${t === 'T' ? 'var(--goed)' : 'var(--goed2)'}" stroke="var(--bg)" vector-effect="non-scaling-stroke"/>`)
      .join('');
  const tonen = HS.stations.filter(t => aan(t[1]) || (t[4] && t110));
  for (const [, kv, x, y, id] of tonen)
    s += id
      ? bol(x, y, kv >= 220 ? 150 : 120, flauw ? 'var(--bg)' : vul(id), kv >= 220 ? 4 : 2.4)
      : kv >= 220
        ? bol(x, y, 130, 'var(--bg)', 4)
        : `<rect x="${x - 60}" y="${y - 60}" width="120" height="120" fill="var(--bg)" stroke="var(--ink)" stroke-opacity="${dicht}" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`;
  if (!flauw) {
    s += tonen
      .map(([n, kv, x, y, id]) =>
        naam(n, x, y, n, id || kv >= 220 ? { dik: kv >= 220 ? 700 : 560, klas: !id || REG[id] ? 'buiten' : '' } : { maat: 9.5, dik: 400, kleur: 'var(--mute)', klas: 'wl' })
      )
      .join('');
    if (hs)
      s += N.nieuw
        .map(
          ([plek, , x, y]) =>
            `<path d="M${x} ${y - 120}l120 120-120 120-120-120z" fill="var(--bg)" stroke="var(--accent)" stroke-width="3" vector-effect="non-scaling-stroke"/>${naam(plek + ' nieuw', x, y, plek + ' (nieuw)', { dik: 700, kleur: 'var(--accent)' })}`
        )
        .join('');
  }
  return `<g pointer-events="none">${s}</g>`;
}
const netLegenda = ({ hs = true, t110 = true, ms = false } = {}) =>
  '<div style="width:100%;height:0"></div>' +
  (hs
    ? '<div><i class="kv380"></i>380 kV</div><div><i class="kv220"></i>220 kV</div><div><i class="koppel"></i>koppelstation (380 of 220 kV)</div><div><i class="nieuw"></i>nieuw koppelstation</div>'
    : '') +
  (t110
    ? '<div><i class="kv110"></i>110 kV, gestreept is ondergronds</div><div><i class="onder"></i>station, in de kleur van het gebied dat het voedt</div><div><i class="klant"></i>ander station</div><div><i class="knel"></i>knelpunt volgens TenneT</div>'
    : '') +
  (ms
    ? '<div><i style="background:var(--goed)"></i>transportverdeelstation (Enexis)</div><div><i style="background:var(--goed2)"></i>distributieverdeelstation (Enexis)</div>'
    : '');
function m5custom() {
  const items = Object.entries(N.net2.vga).map(([k, p]) => ({ k, p, vg: k, isvg: 1 })),
    C = CAPC;
  let color, legend;
  if (wLay === 'tn') {
    color = it => tint(deelnetKleur(it.vg));
    legend =
      '<div style="color:var(--ink);font-weight:600;width:100%">Gevoed vanuit (na de opsplitsing van het Drentse 110 kV-net)</div>' +
      Object.entries(DEELNET)
        .map(
          ([k, c]) =>
            `<div><i style="background:${tint(c)}"></i>${k.startsWith('Musselkanaal') ? 'Deelnet Musselkanaal (Groningen)' : ['Groningen', 'Overijssel', 'Friesland'].includes(k) ? 'Station in ' + k : 'Deelnet ' + k}</div>`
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
  return { items, color, legend: legend + netLegenda(wNets) };
}
function m5extra() {
  return netOpKaart(wLay === 'tn' ? deelnetKleur : vgCol, wNets);
}
function m5info(it) {
  if (!it) return '<p class="mute">Klik of tik op een voedingsgebied voor de cijfers.</p>';
  const v = N.vg[it.vg];
  if (!v) return '';
  const c = v.cap || {},
    tk = deelnetVan(it.vg),
    r = VR?.vg?.[it.vg];
  return `<h3>Voedingsgebied ${esc(v.n)}</h3><p class="mute sm">${esc(v.st.replace(/^Station\s+/, ''))} · ${esc(v.rnb.join(', '))}</p>
   <table style="margin-top:10px"><tbody><tr><td class="l">Gevoed vanuit</td><td>${esc(tk ? (REG[it.vg] ? 'station in ' + REG[it.vg] : 'deelnet ' + tk) : '–')}</td></tr>
   <tr><td class="l">Wachtrij afname</td><td>${capChip(v.af)}${c.oaf ? ' tot ' + c.oaf : ''}</td></tr><tr><td class="l">Wachtrij teruglevering</td><td>${capChip(v.op)}${c.oin ? ' tot ' + c.oin : ''}</td></tr>
   ${r ? `<tr><td class="l">Zon op daken (kleinverbruik)</td><td>${nf(r.kwp / 1000, 1)} MWp</td></tr><tr><td class="l">Zon en wind grootverbruik</td><td>${nf(r.zb, 1)} MW zon${r.za ? ` (+${nf(r.za, 1)} in aanleg)` : ''}${r.wb ? `, ${nf(r.wb, 1)} MW wind` : ''}</td></tr>` : ''}
   <tr><td class="l">Gemeenten</td><td>${esc(v.gem.join(', '))}</td></tr></tbody></table>
   <button class="pri" style="margin-top:12px" data-vg="${esc(it.vg)}">Netcapaciteit van ${esc(v.n)}</button>`;
}
/* ladder */
const STEPS = [
  [
    '380/220 kV',
    'Landelijk hoogspanningsnet',
    'TenneT',
    'Verbindt Drenthe met de rest van Nederland en het buitenland. In en rond Drenthe: Meeden (380 kV), Vierverlaten (380/220 kV), Zeijerveen (220 kV) en Zwolle (380/220 kV).',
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
    'Stations: Meeden, Vierverlaten, Zeijerveen en Zwolle. Nieuw: Musselkanaal, Wijster en Veenoord Boerdijk.',
    `${HS.stations.filter(t => t[4]).length} stations in en rond Drenthe voeden elk een deel van Drenthe.`,
    VR ? `${nf(K.zb)} MW zon en ${nf(K.wb)} MW wind op grootverbruik (Enexis), ${nf(K.za)} MW zon in aanleg.` : '',
    VR ? `${nf(K.en)} aansluitingen, ${nf(K.kvpv)} met zonnepanelen (${nf(K.kwp / 1000)} MWp) (Enexis).` : ''
  ];
  const T = [
    ['koppelstation', 'van 380 of 220 naar 110 kV'],
    ['onderstation', 'van 110 naar 10 of 20 kV, voedt een voedingsgebied'],
    ['wijkstation', 'van 10 naar 0,4 kV']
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
  const C = (h, col, body) => `<div class="card"><h3><i class="vlakje" style="background:${col}"></i>${h}</h3>${body}</div>`;
  $('w-buren').innerHTML = [
    C(
      'Groningen',
      DEELNET.Groningen,
      `<p class="sm" style="margin-top:8px">Noord-Drenthe (Tynaarlo, Noordenveld, Aa en Hunze) en een deel van Borger-Odoorn hangen aan Vierverlaten, Groningen, Kropswolde, Veendam, Stadskanaal en Gasselte Kraanlanden. Gasselte ligt in Drenthe maar valt bij TenneT onder Groningen. Meeden (380 kV) is het koppelpunt voor Oost-Drenthe; de verbinding Bargermeer–Meeden wordt verzwaard (2031–2034). Musselkanaal Zandberg gaat na Veenoord Boerdijk naar het deelnet Musselkanaal.</p><p class="sm" style="margin-top:8px">TenneT-gebied Groningen West, teruglevering: ${nf(t['Groningen West']?.ain)} MW aanwezig, ${nf(t['Groningen West']?.bin)} MW benodigd, verwacht opgelost ${t['Groningen West']?.oin || '–'}.</p><p class="sm" style="margin-top:8px">Voedingsgebieden (Drentse postcodes): ${vl('Groningen')}</p>`
    ),
    C(
      'Overijssel',
      DEELNET.Overijssel,
      `<p class="sm" style="margin-top:8px">Zuidwest-Drenthe (Meppel, De Wolden, delen van Westerveld) hangt aan Meppel, Steenwijk, Zwartsluis, Dedemsvaart en Ommen Dante. Meppel ligt in Drenthe maar valt bij TenneT onder Overijssel. De overbelaste verbinding Hardenberg–Ommen Dante beperkt ook het Drentse net. De Drents Overijsselse Netversterking (2033–2036) moet beide regio's ontlasten.</p><p class="sm" style="margin-top:8px">TenneT Zwolle West, afname: verwacht opgelost ${t['Zwolle West']?.oaf || '–'}. Zwolle Hessenweg, teruglevering: verwacht opgelost ${t['Zwolle Hessenweg']?.oin || '–'}.</p><p class="sm" style="margin-top:8px">Voedingsgebieden: ${vl('Overijssel')}</p>`
    ),
    C(
      'Friesland',
      DEELNET.Friesland,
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
/** Plek van het station dat een voedingsgebied voedt, of van een koppelstation bij zijn naam. */
const plekVan = zoek => HS.stations.find(zoek)?.slice(2, 4);
/** Saldo per voedingsgebied op uur h: afname, teruglevering en het verschil, in MW. */
const flowState = h => ({ rows: SR.vg.map((id, j) => ({ id, af: sv(j, 0, h), inv: sv(j, 1, h) })).map(r => ({ ...r, net: r.af - r.inv })) });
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
      return mix(bg, r.net >= 0 ? af : iv, 0.06 + 0.4 * t);
    },
    legend: '<div style="color:var(--ink);font-weight:600;width:100%">Saldo per station op dit moment, in MW</div><div><i class="bol" style="background:var(--af)"></i>meer afname dan opwek: het station levert aan het gebied</div><div><i class="bol" style="background:var(--inv)"></i>overschot: het gebied levert aan het station</div><div>De kleur van het gebied is sterker bij een groter saldo.</div>'
  };
}
/** Een bol op elk station: groter bij meer vermogen, paars bij afname en goud bij overschot. */
function m6extra() {
  const bollen = flowState(sH)
    .rows.map(r => ({ net: r.net, plek: plekVan(t => t[4] === r.id) }))
    .filter(b => b.plek && Math.abs(b.net) >= 0.3)
    .sort((a, b) => Math.abs(b.net) - Math.abs(a.net))
    .map(({ net, plek: [x, y] }) => {
      const mw = Math.abs(net),
        r = 70 + Math.sqrt(mw) * 64,
        past = r > 260,
        kleur = !past ? 'var(--ink)' : net < 0 ? '#21142a' : 'var(--accent-op)';
      return `<circle cx="${x}" cy="${y}" r="${r}" fill="var(--${net < 0 ? 'inv' : 'af'})" stroke="var(--bg)" stroke-width="2" vector-effect="non-scaling-stroke"/><text x="${past ? x : x + r + 50}" y="${y + 75}" data-s="${past ? 11.5 : 10.5}" text-anchor="${past ? 'middle' : 'start'}" font-weight="700" fill="${kleur}"${past ? '' : ' stroke="var(--bg)" paint-order="stroke"'}>${nf(mw, mw < 10 ? 1 : 0)}</text>`;
    });
  return `<g pointer-events="none">${netOpKaart(null, { flauw: true })}${bollen.join('')}</g>`;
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
    K(nOv + ' van ' + vgMain().length, 'Drentse voedingsgebieden met overschot');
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
          `<tr class="click" data-vg="${esc(r.id)}"><td>${esc(vgN(r.id))}</td><td><i class="vlakje" style="background:var(--${r.net < 0 ? 'inv' : 'af'})"></i>${nf(Math.abs(r.net), 1)} MW</td></tr>`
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
    $('s-play').textContent = 'Speel de dag af';
    return;
  }
  const d = hT(sH);
  sH -= d.getUTCHours();
  renderFlow();
  $('s-play').textContent = 'Pauze';
  sPlay = setInterval(() => {
    const d = hT(sH);
    if (d.getUTCHours() >= 23 || sH >= SR.h - 1) {
      clearInterval(sPlay);
      sPlay = null;
      $('s-play').textContent = 'Speel de dag af';
      return;
    }
    sH++;
    renderFlow();
  }, 800);
};
