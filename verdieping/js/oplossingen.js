/* ---------- Oplossingen per gebied (#oplossingen) ---------- */

const OPL = [
  {
    id: 'opslag',
    n: 'Opslag (batterij)',
    mini: 'Opslag',
    c: 'var(--k-bat)',
    kort: 'Overschot van de middag bewaren voor de avond',
    nut: 'Minder teruglevering op de zonnigste uren én minder afname in de avond: één batterij helpt in twee richtingen.',
    wat: 'Een batterij bij een onderstation, zonnepark of bedrijventerrein laadt als er te veel wordt teruggeleverd en ontlaadt als er stroom nodig is.'
  },
  {
    id: 'aftop',
    n: 'Aftoppen en cable pooling',
    mini: 'Aftoppen',
    c: 'var(--k-top)',
    kort: 'De paar zonnigste uren niet alles terugleveren',
    nut: 'Kost weinig energie als de piek kort is, en maakt ruimte voor extra zon- of windparken op dezelfde aansluiting.',
    wat: 'Zonneparken en daken leveren op de zonnigste uren minder terug, of een zon- en windpark delen één aansluiting omdat ze zelden tegelijk vol produceren.'
  },
  {
    id: 'flex',
    n: 'Flexibele afname',
    mini: 'Flexibel',
    c: 'var(--k-flex)',
    kort: 'Verbruik verschuiven naar rustiger of zonnige uren',
    nut: 'Verlaagt de avondpiek in afname zonder extra kabels: slim laden, warmtepompen met buffer, bedrijfsprocessen.',
    wat: 'Laadpalen, warmtepompen en bedrijven verschuiven verbruik binnen de dag, bijvoorbeeld via tijdsafhankelijke contracten of afspraken met de netbeheerder.'
  },
  {
    id: 'hub',
    n: 'Energiehub',
    mini: 'Hub',
    c: 'var(--k-hub)',
    kort: 'Bedrijven delen opwek en verbruik',
    nut: 'Lokale opwek dekt direct lokaal verbruik, zodat beide richtingen minder van het net vragen.',
    wat: 'Bedrijven op een terrein of in een cluster delen een aansluiting of maken samen afspraken met de netbeheerder (groepstransportovereenkomst), vaak met opslag erbij.'
  },
  {
    id: 'verzw',
    n: 'Netverzwaring nodig',
    mini: 'Verzwaren',
    c: 'var(--k-net)',
    kort: 'Waar de piek te lang duurt voor flexibiliteit',
    nut: 'Laat zien waar de structurele oplossing (meer kabels en transformatoren) het belangrijkst is en flexibiliteit hooguit tijd koopt.',
    wat: 'De netbeheerder bouwt meer capaciteit. Tot die tijd helpen tijdelijke maatregelen, maar ze lossen een langdurige piek niet op.'
  }
];
const OPC = Object.fromEntries(OPL.map(o => [o.id, o]));
const cl = x => Math.max(0, Math.min(1, x));
let OSC = null,
  oSel = 'opslag',
  M7 = null,
  M8 = null,
  oInit = false,
  oEx = null;
/* maximale punten (gewicht) en uitleg per onderdeel; moet gelijk lopen met oScores */
const OW = {
  opslag: { 'wachtrij teruglevering': 0.35, 'korte piek': 0.25, 'overschot zelfde dag nodig': 0.2, 'omvang piek': 0.2 },
  aftop: { 'wachtrij teruglevering': 0.4, 'korte piek': 0.3, 'weinig energieverlies': 0.15, 'zon in aanleg': 0.15 },
  flex: { 'wachtrij afname': 0.4, 'korte avondpiek': 0.3, 'veel kleinverbruik (laadpalen, warmtepompen)': 0.15, 'omvang piek': 0.15 },
  hub: { 'wachtrij in beide richtingen': 0.4, 'opwek bij grote aansluitingen': 0.3, 'grote afname': 0.2, 'overschot zelfde dag nodig': 0.1 },
  verzw: { wachtrij: 0.2, 'lange piek teruglevering': 0.4, 'lange piek afname': 0.4 }
};
const OQ =
  'Alle punten bij een tekort op de Capaciteitskaart, 85% bij de status in onderzoek, 40% bij beperkt. Staat er veel in de wachtrij terwijl de kaart nog ruimte toont, dan telt de wachtrij: 20 MW of meer geeft 70%.';
const OX = {
  opslag: {
    'wachtrij teruglevering': 'Loopt nieuwe teruglevering vast? ' + OQ,
    'korte piek':
      'Een batterij is rendabel als hij een piek van een beperkt aantal uren kan opvangen. Volle punten als de teruglevering bijna nooit boven 75% van de piek komt, nul bij 450 uur of meer per jaar.',
    'overschot zelfde dag nodig':
      'Welk deel van het overschot overdag op dezelfde dag elders in het gebied weer nodig is. Dan kan de batterij zijn lading ’s avonds lokaal kwijt.',
    'omvang piek': 'Hoe groot de hoogste netto teruglevering is, vergeleken met het gebied met de grootste piek. Meer piek is meer nut.'
  },
  aftop: {
    'wachtrij teruglevering': 'Loopt nieuwe teruglevering vast? ' + OQ,
    'korte piek': 'Aftoppen kost weinig als de piek kort is. Volle punten bij bijna geen uren boven 75% van de piek, nul bij 450 uur of meer.',
    'weinig energieverlies': 'Hoeveel teruglevering verloren gaat als je op 75% van de piek begrenst. Volle punten bij vrijwel geen verlies, nul bij 10% of meer.',
    'zon in aanleg': 'MW zon op grootverbruik die nu in aanleg is (Enexis) en met aftoppen of cable pooling kan worden ingepast. 30 MW of meer geeft volle punten.'
  },
  flex: {
    'wachtrij afname': 'Loopt nieuwe afname vast? ' + OQ,
    'korte avondpiek': 'Verschuiven werkt als de piek kort is. Volle punten bij bijna geen uren boven 75% van de piek, nul bij 900 uur of meer.',
    'veel kleinverbruik (laadpalen, warmtepompen)':
      'Aantal kleinverbruikaansluitingen (Enexis), vergeleken met het grootste gebied. Daar zitten de laadpalen en warmtepompen die kunnen schuiven.',
    'omvang piek': 'Hoe groot de hoogste netto afname is, vergeleken met het gebied met de grootste piek.'
  },
  hub: {
    'wachtrij in beide richtingen': 'Een hub helpt het net vooral als zowel afname als teruglevering vastloopt. Telt de laagste van de twee. ' + OQ,
    'opwek bij grote aansluitingen': 'MW zon en wind bij grootverbruikers (Enexis), vergeleken met het gebied met de meeste.',
    'grote afname': 'Hoe groot de netto afname is: is er genoeg verbruik om opwek mee te delen?',
    'overschot zelfde dag nodig': 'Welk deel van het overschot op dezelfde dag in het gebied nodig is.'
  },
  verzw: {
    wachtrij: 'Is er een wachtrij in een van beide richtingen? ' + OQ,
    'lange piek teruglevering':
      'Hoe lang de teruglevering boven 75% van de piek ligt. Onder 150 uur per jaar nul punten (dan helpt flexibiliteit), vanaf 500 uur volle punten. Telt alleen mee als er een wachtrij voor teruglevering is.',
    'lange piek afname':
      'Hoe lang de afname boven 75% van de piek ligt. Onder 300 uur nul punten, vanaf 900 uur volle punten. Telt alleen mee als er een wachtrij voor afname is.'
  }
};
const oLev = x => (x >= 67 ? ['sterke kans', 'var(--goed)'] : x >= 40 ? ['kansrijk', 'var(--let)'] : ['beperkt', 'var(--mute)']);
function oBar(i, o) {
  const S = OSC[i][o],
    c = OPC[o].c;
  return `<div class="obar2" title="${esc(OPC[o].n)}: ${S.s} van 100">${S.p.map(([l, v, m]) => `<span style="flex:${m}"><i style="width:${((v / m) * 100).toFixed(0)}%;background:${c}"></i></span>`).join('')}</div>`;
}
function oScores() {
  const ids = vgMain().filter(i => KS.vg[i]),
    mxT = Math.max(...ids.map(i => KS.vg[i].ptl)),
    mxA = Math.max(...ids.map(i => KS.vg[i].paf)),
    mxG = Math.max(...ids.map(i => (VR?.vg?.[i]?.zb || 0) + (VR?.vg?.[i]?.wb || 0)), 1),
    mxK = Math.max(...ids.map(i => VR?.vg?.[i]?.en || 0), 1);
  const wq = (c, w) => Math.max(c >= 3 ? 1 : c === 2 ? 0.85 : c === 1 ? 0.4 : 0.1, w > 0 ? 0.3 + 0.4 * cl(w / 20) : 0),
    out = {};
  ids.forEach(i => {
    const v = N.vg[i],
      k = KS.vg[i],
      r = VR?.vg?.[i] || {},
      qo = wq(v.op, v.cap?.win),
      qa = wq(v.af, v.cap?.waf),
      sT = cl(1 - k.tl25.uren / 450),
      sA = cl(1 - k.af25.uren / 900),
      mT = k.ptl / mxT,
      mA = k.paf / mxA,
      gv = ((r.zb || 0) + (r.wb || 0)) / mxG,
      kv = (r.en || 0) / mxK,
      lost = k.etl ? k.tl25.e / (k.etl * 1000) : 0;
    const C = {
      opslag: [
        ['wachtrij teruglevering', 0.35 * qo],
        ['korte piek', 0.25 * sT],
        ['overschot zelfde dag nodig', 0.2 * k.dmatch],
        ['omvang piek', 0.2 * mT]
      ],
      aftop: [
        ['wachtrij teruglevering', 0.4 * qo],
        ['korte piek', 0.3 * sT],
        ['weinig energieverlies', 0.15 * cl(1 - lost * 10)],
        ['zon in aanleg', 0.15 * cl((r.za || 0) / 30)]
      ],
      flex: [
        ['wachtrij afname', 0.4 * qa],
        ['korte avondpiek', 0.3 * sA],
        ['veel kleinverbruik (laadpalen, warmtepompen)', 0.15 * kv],
        ['omvang piek', 0.15 * mA]
      ],
      hub: [
        ['wachtrij in beide richtingen', 0.4 * Math.min(qa, qo)],
        ['opwek bij grote aansluitingen', 0.3 * gv],
        ['grote afname', 0.2 * mA],
        ['overschot zelfde dag nodig', 0.1 * k.dmatch]
      ],
      verzw: [
        ['wachtrij', 0.2 * Math.max(qa, qo)],
        ['lange piek teruglevering', 0.4 * cl((k.tl25.uren - 150) / 350) * qo],
        ['lange piek afname', 0.4 * cl((k.af25.uren - 300) / 600) * qa]
      ]
    };
    out[i] = Object.fromEntries(
      Object.entries(C).map(([o, parts]) => {
        const p = parts.map(([l, v]) => [l, v, OW[o][l]]);
        return [o, { s: Math.round(100 * p.reduce((a, x) => a + x[1], 0)), p }];
      })
    );
  });
  return out;
}
function oGem(i) {
  const w = {};
  for (const k in N.b) {
    const b = N.b[k],
      s = b.vgd?.[i];
    if (s) w[k.split('|')[0]] = (w[k.split('|')[0]] || 0) + s * (b.gw || 1);
  }
  const t = Object.values(w).reduce((a, b) => a + b, 0) || 1;
  return Object.entries(w)
    .map(([g, x]) => [g, x / t])
    .filter(x => x[1] >= 0.2)
    .sort((a, b) => b[1] - a[1]);
}
function oQ(dir, v) {
  const c = dir === 'af' ? v.af : v.op,
    d = dir === 'af' ? v.afd : v.opd,
    w = v.cap?.[dir === 'af' ? 'waf' : 'win'],
    q = d ? (d[2] + d[3]) * 100 : 0;
  return `${dir === 'af' ? 'Afname' : 'Teruglevering'}: ${c >= 2 ? CAPS[c] + ' op de Capaciteitskaart' : `op de Capaciteitskaart overwegend ${CAPS[c]}${q >= 1 ? ` (${nf(q)}% van de woningen in een deel met wachtrij)` : ''}`}${w ? `, ${nf(w, 1)} MW in de wachtrij` : ', geen wachtrij'}.`;
}
function oWhy(o, i) {
  const v = N.vg[i],
    k = KS.vg[i],
    r = VR?.vg?.[i] || {},
    c = v.cap || {},
    t = [],
    dur = (u, lim) => (u <= lim ? `maar ${nf(u)} uur` : `${nf(u)} uur`);
  if (o === 'opslag' || o === 'aftop') {
    t.push(oQ('op', v));
    t.push(`De hoogste netto teruglevering is ${nf(k.ptl, 1)} MW en ligt ${dur(k.tl25.uren, 200)} per jaar boven 75% daarvan.`);
  }
  if (o === 'opslag')
    t.push(
      `${nf(k.dmatch * 100)}% van het overschot is dezelfde dag elders in het gebied nodig${k.dmatch < 0.5 ? ", dus een batterij moet zijn lading vooral 's nachts aan het net kwijt" : ''}. Een batterij van ongeveer ${nf(k.tl25.mw, 1)} MW en ${nf(k.tl25.mwh)} MWh kan de piek met een kwart verlagen als hij elke dag weer leeg is; de rekenhulp laat zien hoe dat over het jaar uitpakt.`
    );
  if (o === 'aftop') {
    const lost = k.etl ? (k.tl25.e / (k.etl * 1000)) * 100 : 0;
    t.push(
      `Begrenzen op 75% van de piek kost ${nf(k.tl25.e)} MWh per jaar, ${nf(lost, 1)}% van de netto teruglevering.${r.za >= 1 ? ` Er is ${nf(r.za, 1)} MW zon in aanleg; slim aftoppen of cable pooling is een optie om die in te passen.` : ''}`
    );
  }
  if (o === 'flex') {
    t.push(oQ('af', v));
    t.push(
      `De hoogste netto afname is ${nf(k.paf, 1)} MW en ligt ${dur(k.af25.uren, 400)} per jaar boven 75% daarvan. Om de piek met een kwart te verlagen moet op de drukste dag ${nf(k.af25.mwh)} MWh verschuiven.`
    );
    if (r.en) t.push(`Er zijn ${nf(r.en)} kleinverbruikaansluitingen (Enexis): laadpalen en warmtepompen daar zijn een belangrijke flexibele bron.`);
  }
  if (o === 'hub') {
    const both = (v.af >= 2 || c.waf > 0) && (v.op >= 2 || c.win > 0);
    t.push(
      both
        ? 'Er is een wachtrij in beide richtingen: zowel nieuwe afname als nieuwe opwek loopt vast.'
        : 'Er is geen wachtrij in beide richtingen tegelijk, dus het netvoordeel van een hub is hier kleiner.'
    );
    t.push(`Bij grote aansluitingen staat ${nf(r.zb || 0, 1)} MW zon${r.wb ? ` en ${nf(r.wb, 1)} MW wind` : ''}; de netto afname loopt op tot ${nf(k.paf, 1)} MW.`);
    const gs = oGem(i).filter(([g]) => KS.hub[g]);
    if (gs.length) {
      const [g] = gs[0],
        h = KS.hub[g];
      t.push(
        `In ${g}, waar het grootste deel van dit gebied ligt, valt bij grootverbruik ${nf(h.gwh)} GWh per jaar opwek en verbruik op hetzelfde uur samen (hele gemeente, dus een bovengrens).`
      );
    }
  }
  if (o === 'verzw') {
    const lt = k.tl25.uren > 250,
      la = k.af25.uren > 500;
    t.push(
      lt || la
        ? `De piek duurt lang: ${lt ? `${nf(k.tl25.uren)} uur teruglevering` : ''}${lt && la ? ' en ' : ''}${la ? `${nf(k.af25.uren)} uur afname` : ''} boven 75% van de hoogste waarde. Flexibiliteit moet dan heel vaak worden ingezet en koopt vooral tijd.`
        : `De pieken zijn betrekkelijk kort (${nf(k.tl25.uren)} uur teruglevering, ${nf(k.af25.uren)} uur afname boven 75%): flexibiliteit kan hier veel opvangen, netverzwaring is niet het enige antwoord.`
    );
    t.push(
      c.oaf || c.oin
        ? `De netbeheerder verwacht de wachtrij op te lossen in ${[c.oaf && 'afname ' + c.oaf, c.oin && 'teruglevering ' + c.oin].filter(Boolean).join(', ')}.`
        : 'Er is nog geen einddatum gepubliceerd.'
    );
  }
  return t;
}
function oBest(i) {
  const s = OSC[i];
  return Object.entries(s).sort((a, b) => b[1].s - a[1].s)[0];
}
function m7custom() {
  const bg = colorOf('--panel'),
    kleur = Object.fromEntries(OPL.map(o => [o.id, colorOf(o.c)]));
  return {
    items: Object.entries(N.net2.vga).map(([k, p]) => ({ k, p, vg: k, isvg: 1 })),
    color: it => {
      if (!OSC[it.vg]) return 'var(--nodata)';
      const [o, x] = oBest(it.vg);
      return mix(bg, kleur[o], 0.25 + 0.75 * cl(x.s / 80));
    },
    legend:
      '<div style="color:var(--ink);font-weight:600;width:100%">Oplossing met de hoogste score per voedingsgebied (kleur), sterkte van de kans (intensiteit)</div>' +
      OPL.map(o => `<div><i style="background:${o.c}"></i>${o.n}</div>`).join('') +
      '<div><i style="background:var(--nodata)"></i>grotendeels buiten Drenthe</div>'
  };
}
/** Plek van een naam op de kaart: het midden van het voedingsgebied. Marsdijk en Zeijerveen liggen zo dicht bij elkaar dat ze uiteen moeten. */
const NAAM_OPZIJ = { ZYV: -350, MAK: 250 };
const naamplek = i => [N.vg[i].c[0] + (NAAM_OPZIJ[i] || 0), N.vg[i].c[1]];
function m7extra() {
  return (
    '<g pointer-events="none">' +
    Object.keys(OSC)
      .map(i => {
        const [x, y] = naamplek(i),
          [o, v] = oBest(i);
        return `<text x="${x}" y="${y}" data-s="11.5" text-anchor="middle" font-weight="700" fill="var(--ink)" stroke="var(--bg)" paint-order="stroke">${esc(vgN(i))}<tspan x="${x}" dy="1.15em" font-weight="400"><tspan class="ruim">${OPC[o].mini}, </tspan>${v.s}</tspan></text>`;
      })
      .join('') +
    '</g>'
  );
}
function m8custom() {
  const bg = colorOf('--panel'),
    c = colorOf(OPC[oSel].c);
  return {
    items: Object.entries(N.net2.vga).map(([k, p]) => ({ k, p, vg: k, isvg: 1 })),
    color: it => (OSC[it.vg] ? mix(bg, c, 0.08 + 0.92 * cl(OSC[it.vg][oSel].s / 85)) : 'var(--nodata)'),
    legend: `<div style="color:var(--ink);font-weight:600;width:100%">Score voor ${esc(OPC[oSel].n.toLowerCase())}</div><div><i style="background:${mix(bg, c, 0.15)}"></i>laag</div><div><i style="background:${mix(bg, c, 0.55)}"></i>middel</div><div><i style="background:${mix(bg, c, 1)}"></i>hoog</div>`
  };
}
function m8extra() {
  return (
    '<g pointer-events="none">' +
    Object.keys(OSC)
      .map(i => {
        const [x, y] = naamplek(i);
        return `<text x="${x}" y="${y}" data-s="12" text-anchor="middle" font-weight="700" fill="var(--ink)" stroke="var(--bg)" paint-order="stroke">${OSC[i][oSel].s}<tspan x="${x}" dy="1.15em" font-weight="400" font-size=".88em">${esc(vgN(i))}</tspan></text>`;
      })
      .join('') +
    '</g>'
  );
}
function oInfo(it) {
  if (!it || !OSC[it.vg]) return '<p class="mute">Klik of tik op een voedingsgebied voor de cijfers.</p>';
  const s = OSC[it.vg];
  const best = oBest(it.vg)[0],
    ord = [...OPL].sort((a, b) => s[b.id].s - s[a.id].s);
  return `<h3>${esc(vgN(it.vg))}</h3><p class="sm mute">Hoe goed past elke oplossing hier? Volle balk = 100.</p><div class="osc">${ord
    .map(o => {
      const v = s[o.id].s,
        [lv, lc] = oLev(v);
      return `<button class="osr${o.id === best ? ' best' : ''}" data-oz="${esc(it.vg)}" data-oo="${o.id}"><span class="osn">${o.n}</span><span class="osv"><small style="color:${lc}">${lv}</small><b>${v}</b></span><span class="ost"><i style="width:${v}%;background:${o.c}"></i></span></button>`;
    })
    .join('')}</div>
  <p class="sm" style="margin-top:8px"><span class="chip" style="--c:${OPC[best].c}">${OPC[best].n}</span> past hier het beste. Klik op een oplossing voor de uitleg.</p>`;
}
function renderOCards() {
  $('o-cards').innerHTML = OPL.map(o => {
    const top = Object.keys(OSC)
      .sort((a, b) => OSC[b][o.id].s - OSC[a][o.id].s)
      .slice(0, 3);
    return `<button class="card" data-o="${o.id}" aria-pressed="${o.id === oSel}"><h3><i class="vlakje" style="background:${o.c}"></i>${o.n}</h3><p class="sm">${o.kort}</p><p class="sm mute" style="margin-top:8px">Beste gebieden: ${top.map(i => esc(vgN(i))).join(', ')}</p></button>`;
  }).join('');
}
function renderODetail() {
  const o = OPC[oSel],
    ids = Object.keys(OSC).sort((a, b) => OSC[b][oSel].s - OSC[a][oSel].s);
  $('op-title').textContent = o.n;
  $('o-wat').textContent = o.wat;
  $('o-nut').textContent = o.nut;
  $('op-top').innerHTML = ids
    .slice(0, 3)
    .map(
      (
        i,
        n
      ) => `<div class="card"><div class="sm mute">Plek ${n + 1} · ${oLev(OSC[i][oSel].s)[0]}, score <b style="color:var(--ink)">${OSC[i][oSel].s}</b> van 100</div><h3 style="margin-top:4px"><i class="vlakje" style="background:${o.c}"></i>${esc(vgN(i))}</h3><p class="sm mute">${esc(N.vg[i].gem.join(', '))}</p>${oBar(i, oSel)}<p class="sm mute" style="margin-top:2px">Opbouw: ${OSC[i][oSel].p.map(([l, v, m]) => `${esc(l)} ${nf(v * 100)}/${nf(m * 100)}`).join(' · ')}</p><ul class="sm" style="padding-left:18px;margin:8px 0 0">${oWhy(
        oSel,
        i
      )
        .map(t => `<li>${esc(t)}</li>`)
        .join('')}</ul>
    <div data-ospark="${esc(i)}" style="margin-top:10px"></div><p style="margin-top:10px"><button data-ok="${esc(i)}">Reken het door</button> <button data-vg="${esc(i)}">Netcapaciteit</button></p></div>`
    )
    .join('');
  renderOExp();
  M8.render();
  redraw();
  drawSparks();
}
function renderOExp() {
  const o = OPC[oSel],
    ids = Object.keys(OSC).sort((a, b) => OSC[b][oSel].s - OSC[a][oSel].s);
  if (!oEx || !OSC[oEx]) oEx = ids[0];
  const S = OSC[oEx][oSel];
  $('o-exsel').innerHTML = ids.map(i => `<option value="${esc(i)}"${i === oEx ? ' selected' : ''}>${esc(vgN(i))} (${OSC[i][oSel].s})</option>`).join('');
  $('o-exrows').innerHTML =
    S.p
      .map(
        ([
          l,
          v,
          m
        ]) => `<div class="oex"><div><b>${esc(l.charAt(0).toUpperCase() + l.slice(1))}</b><span class="sm mute"> · max ${nf(m * 100)} punten</span><p class="sm mute">${esc(OX[oSel][l] || '')}</p></div>
    <div class="oexb"><span style="flex:1;min-width:0"><span class="ost" style="width:${Math.min(100, (m / 0.4) * 100)}%"><i style="width:${((v / m) * 100).toFixed(0)}%;background:${o.c}"></i></span></span><b>${nf(v * 100)}</b><span class="sm mute">/ ${nf(m * 100)}</span></div></div>`
      )
      .join('') +
    `<div class="oex tot"><div><b>Totaal</b></div><div class="oexb"><span style="flex:1;min-width:0"><span class="ost" style="width:100%"><i style="width:${S.s}%;background:${o.c}"></i></span></span><b>${S.s}</b><span class="sm mute">/ 100</span></div></div>`;
  const [lv] = oLev(S.s);
  $('o-exlev').innerHTML = `${esc(vgN(oEx))} scoort <b>${S.s}</b> op ${esc(o.n.toLowerCase())}: <b>${lv}</b>.`;
}
function drawSparks() {
  $$('[data-ospark]').forEach(el => {
    const i = el.dataset.ospark,
      W = el.clientWidth || 300,
      H = 90;
    if (!SR) return;
    const j = SR.vg.indexOf(i);
    if (j < 0) return;
    // gemiddeld dagprofiel netto (zomer) en (winter)
    const sum = Array(24).fill(0),
      win = Array(24).fill(0),
      cs = Array(24).fill(0),
      cw = Array(24).fill(0);
    for (let h = 0; h < SR.h; h++) {
      const d = hT(h),
        m = d.getUTCMonth(),
        hr = d.getUTCHours(),
        nv = sv(j, 0, h) - sv(j, 1, h);
      if (m >= 4 && m <= 7) {
        sum[hr] += nv;
        cs[hr]++;
      } else if (m >= 10 || m <= 1) {
        win[hr] += nv;
        cw[hr]++;
      }
    }
    const a = sum.map((v, k) => v / (cs[k] || 1)),
      b = win.map((v, k) => v / (cw[k] || 1)),
      mx = Math.max(...a, ...b, 0.1),
      mn = Math.min(...a, ...b, -0.1),
      L = 30,
      R = 4,
      T = 6,
      B = 16,
      X = k => L + ((W - L - R) * k) / 23,
      Y = v => T + ((H - T - B) * (mx - v)) / (mx - mn);
    const P = arr => arr.map((v, k) => (k ? 'L' : 'M') + X(k).toFixed(1) + ' ' + Y(v).toFixed(1)).join('');
    el.innerHTML = `<svg width="${W}" height="${H}"><line x1="${L}" x2="${W - R}" y1="${Y(0)}" y2="${Y(0)}" stroke="var(--mute)"/><text x="${L - 4}" y="${Y(mx) + 8}" text-anchor="end" font-size="10" fill="var(--mute)">${nf(mx, 1)}</text><text x="${L - 4}" y="${Y(mn)}" text-anchor="end" font-size="10" fill="var(--mute)">${nf(mn, 1)}</text><path d="${P(b)}" fill="none" stroke="var(--af)" stroke-width="2"/><path d="${P(a)}" fill="none" stroke="var(--inv)" stroke-width="2"/>${[0, 6, 12, 18].map(k => `<text x="${X(k)}" y="${H - 3}" font-size="10" text-anchor="middle" fill="var(--mute)">${k}u</text>`).join('')}</svg><div class="legend" style="margin:4px 0 0"><span><i style="background:var(--inv)"></i>zomer</span><span><i style="background:var(--af)"></i>winter</span><span>MW netto per uur, onder 0 is teruglevering</span></div>`;
  });
}
fig('o-rank', (s, W, H) => {
  if (!OSC) return;
  const ids = Object.keys(OSC).sort((a, b) => OSC[b][oSel].s - OSC[a][oSel].s),
    rh = 30,
    L = W < 560 ? 134 : 170,
    R = 40,
    T = 22,
    X = v => L + ((W - L - R) * v) / 100,
    hh = T + ids.length * rh + 24,
    cols = ['1', '.75', '.55', '.38'];
  s.setAttribute('height', hh);
  s.style.height = hh + 'px';
  s.parentNode.style.minHeight = hh + 'px';
  let o = [
    [0, 40, 'beperkt', 'var(--mute)'],
    [40, 67, 'kansrijk', 'var(--let)'],
    [67, 100, 'sterke kans', 'var(--goed)']
  ]
    .map(
      ([a, b, l, c]) =>
        `<rect x="${X(a)}" y="${T}" width="${X(b) - X(a)}" height="${ids.length * rh}" fill="${c}" opacity=".07"/><text x="${(X(a) + X(b)) / 2}" y="${T - 7}" text-anchor="middle" font-size="11" font-weight="600" fill="var(--mute)">${l}</text>`
    )
    .join('');
  [0, 25, 50, 75, 100].forEach(
    v =>
      (o += `<line x1="${X(v)}" x2="${X(v)}" y1="${T}" y2="${T + ids.length * rh}" stroke="var(--rule)"/><text x="${X(v)}" y="${T + ids.length * rh + 16}" text-anchor="middle" font-size="11" fill="var(--mute)">${v}</text>`)
  );
  ids.forEach((i, n) => {
    const y = T + n * rh,
      p = OSC[i][oSel].p;
    let x0 = 0;
    o += `<text x="${L - 8}" y="${y + rh / 2 + 4}" text-anchor="end" font-size="12.5" fill="var(--ink)" data-oz="${esc(i)}" style="cursor:pointer">${esc(vgN(i))}</text>`;
    p.forEach(([lab, v], k) => {
      const w = v * 100;
      o += `<rect x="${X(x0)}" y="${y + 5}" width="${Math.max(0, X(x0 + w) - X(x0))}" height="${rh - 10}" fill="${OPC[oSel].c}" fill-opacity="${cols[k] || 0.3}" data-t="${esc(vgN(i) + ': ' + lab + ' ' + nf(w) + ' punten')}"/>`;
      x0 += w;
    });
    o += `<text x="${X(x0) + 6}" y="${y + rh / 2 + 4}" font-size="12" font-weight="700" fill="var(--ink)">${OSC[i][oSel].s}</text>`;
  });
  s.innerHTML = o;
  s.onmousemove = e => {
    const t = e.target.dataset?.t;
    if (t) $('o-read').textContent = t;
  };
  $('o-rleg').innerHTML = OSC[ids[0]][oSel].p
    .map(([lab], k) => `<span><i class="sw" style="background:${OPC[oSel].c};opacity:${cols[k] || 0.3}"></i>${esc(lab)}</span>`)
    .join('');
});
function renderORegio() {
  const G = {};
  Object.keys(OSC).forEach(i => {
    const R = deelnetVan(i) || 'Overig';
    (G[R] = G[R] || []).push(i);
  });
  $('o-reg').innerHTML = Object.entries(G)
    .map(([R, ids]) => {
      const tot = {};
      let wsum = 0;
      ids.forEach(i => {
        const w = Math.max(KS.vg[i].ptl, KS.vg[i].paf);
        wsum += w;
        OPL.forEach(o => (tot[o.id] = (tot[o.id] || 0) + OSC[i][o.id].s * w));
      });
      const arr = OPL.map(o => [o, tot[o.id] / wsum]).sort((a, b) => b[1] - a[1]),
        sum = arr.reduce((a, x) => a + x[1], 0),
        top = arr[0][0];
      return `<div class="card"><div class="sm mute"><i class="vlakje" style="background:${DEELNET[R] || 'var(--mute)'}"></i>${['Groningen', 'Overijssel', 'Friesland'].includes(R) ? 'Gevoed vanuit ' + R : 'TenneT-deelnet'}</div><h3>${esc(R)}</h3>
     <div class="stackbar">${arr.map(([o, v]) => `<i style="width:${((v / sum) * 100).toFixed(1)}%;background:${o.c}" title="${esc(o.n)}: ${nf(v)}"></i>`).join('')}</div>
     <p class="sm" style="margin-top:10px"><span class="chip" style="--c:${top.c}">${top.n}</span> heeft hier het meeste nut: ${top.nut.charAt(0).toLowerCase() + top.nut.slice(1)}</p>
     <p class="sm mute" style="margin-top:6px">Voedingsgebieden: ${ids.map(i => `<button class="lnk" data-oz="${esc(i)}">${esc(vgN(i))}</button>`).join(', ')}</p></div>`;
    })
    .join('');
}
function oZoom(i, o0) {
  const o = o0 || oBest(i)[0];
  oSel = o;
  oEx = i;
  renderOCards();
  renderODetail();
  $('o-detail').scrollIntoView({ behavior: 'smooth' });
}
async function renderOpl() {
  if (!N) return;
  if (!oInit) {
    oInit = true;
    try {
      if (!KS) KS = await haalJson('kansen');
      await loadStroom();
    } catch (e) {
      console.error(e);
      return;
    }
    OSC = oScores();
    M7 = makeMap('m7', {
      lvl: () => 'vg',
      custom: m7custom,
      extra: () => m7extra() + (bShow.opl ? ibOverlay() : ''),
      leg: 'm7leg',
      full: () => [-200, -200, G.w + 400, G.h + 400],
      hover: it => {
        if (it) $('m7info').innerHTML = oInfo(it);
      },
      click: it => {
        $('m7info').innerHTML = oInfo(it);
      }
    });
    M8 = makeMap('m8', {
      lvl: () => 'vg',
      custom: m8custom,
      extra: m8extra,
      leg: 'm8leg',
      full: () => [-200, -200, G.w + 400, G.h + 400],
      hover: () => {},
      click: it => {
        if (OSC[it?.vg]) {
          $('o-read').textContent = vgN(it.vg) + ': ' + OSC[it.vg][oSel].p.map(p => p[0] + ' ' + nf(p[1] * 100)).join(' · ');
        }
      }
    });
    renderOCards();
    renderORegio();
  }
  M7.render();
  renderODetail();
}
$('o-exsel').onchange = e => {
  oEx = e.target.value;
  renderOExp();
};
$('o-cards').onclick = e => {
  const b = e.target.closest('[data-o]');
  if (!b) return;
  oSel = b.dataset.o;
  renderOCards();
  renderODetail();
  $('o-detail').scrollIntoView({ behavior: 'smooth' });
};
document.addEventListener('click', e => {
  const z = e.target.closest('[data-oz]');
  if (z && OSC) {
    oZoom(z.dataset.oz, z.dataset.oo);
    return;
  }
  const k = e.target.closest('[data-ok]');
  if (k) {
    const v = k.dataset.ok;
    location.hash = 'kansen';
    const t = setInterval(() => {
      if (kInit && $('k-sel').options.length) {
        clearInterval(t);
        kPick(v, true);
      }
    }, 100);
  }
});
