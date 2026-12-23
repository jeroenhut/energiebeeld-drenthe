/* ---------- Koppelkansen, energiestromen, meerjarenplanning en kaarticonen (#energiebeeld) ---------- */

let KP = null,
  ebGem = '';
async function loadKP() {
  if (KP) return KP;
  KP = await haalJson('koppel');
  return KP;
}
const KKT = {
  uit: ['Lokaal stroom delen', '#2f9e44', 'Buurten met overschot overdag naast buurten met vraag op hetzelfde moment, onder hetzelfde station.'],
  ont: ['Overschot opnemen', '#66a80f', 'Buurten die het overschot van de buren tegelijk kunnen gebruiken; verschuifbare vraag naar overdag maakt dit groter.'],
  hub: [
    'Energiehub bedrijventerrein',
    '#7048e8',
    'Terreinen met veel vraag en opwek in de buurt, vaak met een wachtrij: groepscontract, gedeelde batterij, directe levering.'
  ],
  opsl: ['Opslag of flexibele vraag', '#1c7ed6', 'Overschot dat ook na delen overblijft, in een gebied waar teruglevering vol of krap is.'],
  laad: ['Laden op lokale zonnestroom', '#e8590c', 'Logistieke laadvraag (2030) met overschot of zonnepark binnen 3 km: laadplein met slim laden overdag.'],
  wbn: ['Netbewust bouwen', '#c2255c', 'Woningbouw in gebieden met een wachtrij voor afname.'],
  wko: ['Nieuwbouw op WKO', '#e0a800', 'Woningbouw in buurten met veel potentie voor open WKO.'],
  h2: ['Waterstof voor bedrijven', '#1971c2', 'Zwaardere bedrijventerreinen dicht bij het waterstoftracé.'],
  pv: ['Zon in de pijplijn: afzet dichtbij', '#f08c00', 'Zonneparken in de pijplijn in volle gebieden, met grote afnemers in de buurt.']
};
function kkInfo(k) {
  const L = KP?.kk?.[k];
  if (!L || !L.length) return '';
  const f = KP.flows.filter(x => x[0] === k || x[1] === k);
  return (
    `<p class="sm" style="margin-top:8px"><b>Koppelkansen</b></p>` +
    L.slice(0, 3)
      .map(
        ([c, s, t]) =>
          `<div style="margin-top:8px"><i class="vlakje" style="background:${KKT[c][1]}"></i><b class="sm">${esc(KKT[c][0])}</b> <span class="tel">score ${s}</span><p class="sm" style="margin-top:2px">${esc(t)}</p></div>`
      )
      .join('') +
    (f.length
      ? `<p class="sm" style="margin-top:6px"><b>Energiestromen</b> (groene pijlen op de kaart): ${f.map(x => (x[0] === k ? `overschot kan naar ${esc(x[1].split('|')[2])} (${nf(x[2])} MWh per jaar)` : `kan overschot opnemen van ${esc(x[0].split('|')[2])} (${nf(x[2])} MWh per jaar)`)).join('; ')}.</p>`
      : '')
  );
}
function btProf(b) {
  if (!b.pf) return '';
  const W = 260,
    H = 70,
    mx = Math.max(...Object.values(b.pf).flatMap(x => x.flat()), 0.001),
    pl = a => a.map((v, i) => `${((i / 23) * W).toFixed(1)},${(H - (v / mx) * H).toFixed(1)}`).join(' ');
  return `<svg viewBox="0 0 ${W} ${H + 14}" style="width:100%;max-width:300px;margin-top:6px">${b.pf.Winter ? `<polyline points="${pl(b.pf.Winter[0])}" fill="none" stroke="${sz(SEZ[0])}" stroke-width="2"/>` : ''}${b.pf.Zomer ? `<polyline points="${pl(b.pf.Zomer[0])}" fill="none" stroke="${sz(SEZ[2])}" stroke-width="2"/><polyline points="${pl(b.pf.Zomer[1])}" fill="none" stroke="${sz(SEZ[2])}" stroke-width="1.5" stroke-dasharray="4 3"/>` : ''}<text x="0" y="${H + 12}" font-size="10" fill="currentColor">0 uur</text><text x="${W / 2}" y="${H + 12}" font-size="10" text-anchor="middle" fill="currentColor">12</text><text x="${W}" y="${H + 12}" font-size="10" text-anchor="end" fill="currentColor">24</text></svg>
   <p class="sm mute">Gemiddelde dag in de buurt van het terrein: afname winter (blauw), afname zomer (oranje), teruglevering zomer (stippel).</p>`;
}
function btInfo(i) {
  const b = KP.bt[i];
  return `<h3>${esc(b.n)}</h3><p class="mute sm">Bedrijventerrein, ${esc(b.gem)} · ${nf(b.ha, 1)} ha netto · milieucategorie ${b.mc || '–'}</p>
  <p class="sm" style="margin-top:6px">Afname buurt ${nf(b.af)} MWh per jaar (piek ${nf(b.paf, 1)} MW), teruglevering ${nf(b.inv)} MWh. Afname ${capChip(b.saf)} · teruglevering ${capChip(b.sop)}</p>
  <p class="sm" style="margin-top:6px"><b>Opwek in de buurt:</b> ${nf(b.z, 1)} MW zon op veld en ${nf(b.w, 1)} MW wind binnen 3 km; ${nf(b.sn)} MWh overschot in buurten binnen 3 km.${b.h2 < 5 ? ` Waterstoftracé op ${nf(b.h2, 1)} km.` : ''}</p>${btProf(b)}
  <p class="sm" style="margin-top:6px"><b>Energiehubscore ${b.hub}</b>${b.why.length ? ': ' + esc(b.why.join('; ')) + '.' : ''}</p><button style="margin-top:10px" data-ebx="1">Sluiten</button>`;
}
function ebKK() {
  const el = $('kk-body');
  if (!el || !KP) return;
  const g = ebGem,
    inG = k => !g || k.startsWith(g + '|'),
    gs = g ? [g] : Object.keys(KP.gm);
  const S = gs.reduce((s, x) => s + KP.gm[x].s, 0),
    M = gs.reduce((s, x) => s + KP.gm[x].m, 0),
    F = KP.flows.filter(f => inG(f[0]) || inG(f[1])),
    all = Object.entries(KP.kk)
      .filter(([k]) => inG(k))
      .flatMap(([k, L]) => L.map(x => [k, ...x]));
  const K = (v, l, sm) => `<div class="kpi"><b>${v}</b><span>${l}</span>${sm ? `<small>${sm}</small>` : ''}</div>`,
    bts = KP.bt.filter(b => !g || b.gem === g).sort((a, b) => b.hub - a.hub);
  let h = `<div class="kpis">${K(nf(S / 1000, 1) + ' GWh', 'overschot overdag per jaar', g ? esc(g) : 'Drenthe, alle buurten')}${K(nf(M / 1000, 1) + ' GWh', 'daarvan lokaal te delen', nf(S ? (M / S) * 100 : 0) + '% via ' + nf(F.length) + ' energiestromen')}${K(nf(all.length), 'koppelkansen', nf(new Set(all.map(x => x[0])).size) + ' buurten')}${K(nf(bts.filter(b => b.hub >= 60).length), 'bedrijventerreinen met sterke hubkans', 'score 60 of hoger, van ' + bts.length)}</div>`;
  h += `<div class="grid3 veeg" style="margin-top:16px">${Object.entries(KKT)
    .map(([c, [n, col, u]]) => {
      const L = all.filter(x => x[1] === c).sort((a, b) => b[2] - a[2]);
      if (!L.length) return '';
      return `<div class="card"><h3><i class="vlakje" style="background:${col}"></i>${esc(n)} <span class="tel">${L.length}</span></h3><p class="sm mute" style="margin-top:4px">${esc(u)}</p>${L.slice(
        0,
        3
      )
        .map(
          ([k, , s, t]) =>
            `<div style="margin-top:8px"><a href="#gebied" data-go="${esc(k)}" class="sm"><b>${esc(k.split('|')[2])}</b></a> <span class="sm mute">${esc(g ? '' : k.split('|')[0])} · ${s}</span><p class="sm" style="margin-top:2px">${esc(t)}</p></div>`
        )
        .join('')}</div>`;
    })
    .join('')}</div>`;
  h += `<h3 style="margin-top:22px">Bedrijventerreinen: vraag tegenover opwek</h3><div class="scroll"><table class="stack" style="margin-top:8px"><thead><tr><th class="l">Terrein</th><th class="l">Gemeente</th><th>Afname buurt, MWh</th><th>Overdag</th><th>Zon en wind ≤ 3 km, MW</th><th>Overschot ≤ 3 km, MWh</th><th class="l">Net afname</th><th>H2-tracé, km</th><th>Hubscore</th></tr></thead><tbody>${bts
    .slice(0, 25)
    .map(
      b =>
        `<tr class="click" data-go="${esc(b.k)}"><td class="l">${esc(b.n)}</td><td class="l">${esc(b.gem)}</td><td>${nf(b.af)}</td><td>${b.dag != null ? nf(b.dag) + '%' : '–'}</td><td>${nf(b.z + b.w, 1)}</td><td>${nf(b.sn)}</td><td class="l">${capChip(b.saf)}</td><td>${nf(b.h2, 1)}</td><td><b>${b.hub}</b></td></tr>`
    )
    .join('')}</tbody></table></div>${bts.length > 25 ? `<p class="sm mute">De 25 hoogste van ${bts.length}; alles in de CSV.</p>` : ''}`;
  el.innerHTML = h;
  $('kk-t').textContent = g ? 'Koppelkansen in ' + g : 'Koppelkansen in Drenthe';
}
function kkRows() {
  const R = [['Gemeente', 'Wijk', 'Buurt', 'Soort koppelkans', 'Score', 'Toelichting']];
  Object.entries(KP.kk).forEach(([k, L]) => L.forEach(([c, s, t]) => R.push([...k.split('|'), KKT[c][0], s, t])));
  return R;
}
/* meerjarenplanning */
const MJC = {
  tn: ['Hoogspanning (TenneT)', '#e8590c'],
  rn: ['Regionaal net (Enexis, RENDO, Liander)', '#f59f00'],
  cap: ['Netruimte beschikbaar', '#2b8a3e'],
  pm: ['pMIEK-projecten', '#7048e8'],
  h2: ['Waterstof', '#1c7ed6'],
  wb: ['Woningbouw', '#c2255c'],
  be: ['Beleid en energiebeeld', 'var(--mute)']
};
function yrs(s) {
  const m = String(s || '').match(/(19|20)\d{2}/g);
  if (!m) return null;
  const na = /^>/.test(String(s).trim()),
    a = na ? [+m[0]] : m.map(Number);
  return [Math.min(...a), Math.max(...a), na];
}
function mjItems() {
  const g = ebGem,
    I = [];
  const seen = new Set();
  N.tp
    .filter(t => t[1] === 'Drenthe')
    .forEach(t => {
      if (seen.has(t[0])) return;
      seen.add(t[0]);
      const e = +t[2],
        s = t[4] ? +t[4] : e - 1;
      I.push(['tn', t[0], s, e, FASE[t[3]] || t[3] || '']);
    });
  Object.entries(N.vg).forEach(([id, v]) => {
    if (g && !(v.gem || []).includes(g)) return;
    (v.pr || []).forEach(p => {
      const y = yrs(p[1]);
      if (!y || y[1] < 2025) return;
      I.push([
        'rn',
        p[0]
          .replace(/^Extra capaciteit op /i, 'Extra capaciteit ')
          .replace(/knooppunt OS (\S+).*/, '$1')
          .replace(/\b[A-Z]{4,}\b/g, w => w[0] + w.slice(1).toLowerCase()) + ` (${p[3]})`,
        y[0] - 1,
        y[1],
        FASE[p[2]] || p[2] || ''
      ]);
    });
    const c = v.cap || {};
    if (c.oaf && c.oaf > 2026) I.push(['cap', 'Ruimte voor afname: ' + v.n, c.oaf, c.oaf, 'volgens de Capaciteitskaart']);
    if (c.oin && c.oin > 2026) I.push(['cap', 'Ruimte voor teruglevering: ' + v.n, c.oin, c.oin, 'volgens de Capaciteitskaart']);
  });
  EB.pj.forEach(p => {
    if (p[0].startsWith('Uitbreiden station')) return; // staat al bij het regionale net
    if (g && p[3] && p[3] !== g) return;
    if (g && !p[3] && !(EB.cl[ebGemCl(g)] || []).includes(g)) return;
    const y = yrs(p[6]);
    if (!y) return;
    I.push([p[1] === 'h' ? 'h2' : 'pm', p[0], y[2] ? y[1] + 1 : y[0] === y[1] ? y[0] - 1 : y[0], y[2] ? 2040 : y[1], EBF[p[2]][0] + (p[6] ? ', ' + p[6] : '')]);
  });
  EB.mijl.forEach(([j, t, k]) => {
    const y = yrs(j);
    if (!y) return;
    I.push([k === 'h' ? 'h2' : k === 'e' ? 'tn' : 'be', t, y[0], y[1], j, 1]);
  });
  const wb = WB.t.filter(t => !g || t.gem === g),
    P = [
      [2026, 2030],
      [2031, 2035],
      [2036, 2040]
    ];
  P.forEach(([a, b], i) => {
    const n = wb.reduce((s, t) => s + ((t.f || [])[i] || 0), 0);
    if (n) I.push(['wb', nf(n) + ' woningen in plannen' + (g ? '' : ' (Drenthe)'), a, b, 'Nationale Woningbouwkaart, ' + a + '–' + b]);
  });
  // Een netproject telt vaak voor afname en voor teruglevering: dezelfde regel hoeft er maar één keer in.
  const gehad = new Set();
  return I.filter(r => !gehad.has((r = r.slice(0, 4).join('|'))) && gehad.add(r));
}
function ebMJ() {
  const el = $('mj-body');
  if (!el) return;
  const I = mjItems(),
    Y0 = 2025,
    Y1 = 2040,
    px = y => ((y - Y0) / (Y1 - Y0 + 1)) * 100;
  const yrsH = Array.from(
      { length: Y1 - Y0 + 1 },
      (_, i) => `<div style="position:absolute;left:${px(Y0 + i)}%;top:0;bottom:0;border-left:1px solid var(--rule);opacity:${(Y0 + i) % 5 === 0 ? 1 : 0.45}"></div>`
    ).join(''),
    axis = `<div class="leeg"></div><div style="position:relative;height:16px">${[2025, 2030, 2035, 2040].map(y => `<small class="mute" style="position:absolute;left:${px(y)}%;top:0;transform:translateX(${y === Y1 ? '-100%' : '2px'})">${y}</small>`).join('')}</div>`;
  const vandaag = new Date();
  const now = `<div style="position:absolute;left:${px(vandaag.getFullYear() + vandaag.getMonth() / 12 + vandaag.getDate() / 366)}%;top:0;bottom:0;border-left:2px solid var(--stop)" title="nu"></div>`;
  // Een moment is een rondje, een periode een balk; wat na 2040 begint staat als jaartal aan de rechterkant.
  const balk = (t, a, b, s, m, kleur) => {
    const titel = `title="${esc(t + ' · ' + s)}"`;
    if (a > Y1) return `<small ${titel} class="mute" style="position:absolute;right:0;top:3px;background:var(--bg);padding-left:6px">in ${a}</small>`;
    const van = px(Math.max(Y0, a));
    if (a === b) return `<div ${titel} style="position:absolute;top:4px;width:14px;height:14px;left:calc(${van + 50 / (Y1 - Y0 + 1)}% - 7px);background:${kleur};border-radius:50%;corner-shape:round"></div>`;
    return `<div ${titel} style="position:absolute;top:4px;height:14px;left:${van}%;width:${px(Math.min(Y1, b) + 1) - van}%;background:${kleur};opacity:${m ? 0.55 : 0.9};border-radius:4px"></div>`;
  };
  el.innerHTML =
    Object.entries(MJC)
      .map(([c, [n, col]]) => {
        const L = I.filter(x => x[0] === c).sort((a, b) => a[2] - b[2] || a[3] - b[3]);
        if (!L.length) return '';
        return `<details class="mjg"${innerWidth >= 600 || c === 'tn' ? ' open' : ''}><summary><h3>${esc(n)} <span class="tel">${L.length}</span></h3></summary><div class="mjr">${axis}${L.map(([, t, a, b, s, m]) => `<div class="sm" style="line-height:1.25">${esc(t)}</div><div style="position:relative;height:22px">${yrsH}${now}${balk(t, a, b, s, m, col)}</div>`).join('')}</div></details>`;
      })
      .join('') +
    `<p class="note">Balk: van start tot oplevering, voor zover bekend; een rondje is een moment. Rode lijn: nu. TenneT-projecten voor heel Drenthe; regionale netprojecten, netruimte en woningbouw ${ebGem ? 'voor ' + esc(ebGem) : 'voor alle gemeenten'}. Bronnen: TenneT, Enexis, RENDO en Liander (Capaciteitskaart), pMIEK 2.0, waterstofnetwerk, Nationale Woningbouwkaart, NPE.</p>`;
  $('mj-t').textContent = ebGem ? 'Meerjarenplanning ' + ebGem : 'Meerjarenplanning Drenthe';
}
/* koppelkansen op de kaart */
let ebKT = '';
/** Grijstint voor de sterkte (0 tot 100) van een koppelkans; de kleuren op de kaart zijn voor de iconen. */
let kkTint = () => 'var(--op)';
function kkTinten() {
  const van = colorOf('--op'),
    naar = colorOf('--mute');
  kkTint = sterkte => mix(van, naar, 0.1 + 0.5 * Math.min(1, sterkte / 100));
}
let kpBTm = null;
const kpBT = () => kpBTm || (kpBTm = Object.fromEntries(KP.bt.map((b, i) => [b.id, i])));
function kkGemInfo(g) {
  const m = KP?.gm?.[g];
  if (!m) return '';
  return `<p class="sm" style="margin-top:8px"><b>Koppelkansen:</b> ${nf(m.s / 1000, 1)} GWh overschot overdag per jaar, waarvan ${nf(m.m / 1000, 1)} GWh tegelijk valt met vraag in de buurt (${nf(m.fl)} energiestromen). ${nf(m.n)} buurten met een koppelkans.</p>`;
}
/* ---------- kaart: iconen, zoomniveaus, volledig scherm ---------- */
let TP = null;
async function loadTP() {
  if (TP) return TP;
  try {
    TP = await haalJson('topo');
  } catch (e) {
    TP = null;
  }
  return TP || (TP = { t: [] });
}
const KFAM = { d: ['Stroom delen en opslag', '#2b8a3e'], b: ['Bedrijven en waterstof', '#7048e8'], m: ['Laden logistiek', '#e8590c'], g: ['Wonen en warmte', '#c2255c'] };
const KK2F = { uit: 'd', ont: 'd', opsl: 'd', pv: 'd', hub: 'b', h2: 'b', laad: 'm', wbn: 'g', wko: 'g' };
const KKI = { uit: 'share', ont: 'share', opsl: 'battery', pv: 'sun', hub: 'factory', h2: 'h2', laad: 'plug', wbn: 'house', wko: 'flame' };
const EBI = { e: 'bolt', h: 'h2', w: 'flame', g: 'leaf' };
const ICODEFS = `<defs>
<symbol id="ic-sun" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.6" fill="currentColor"/><g stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 1.8v3M12 19.2v3M1.8 12h3M19.2 12h3M4.8 4.8l2.1 2.1M17.1 17.1l2.1 2.1M4.8 19.2l2.1-2.1M17.1 6.9l2.1-2.1"/></g></symbol>
<symbol id="ic-wind" viewBox="0 0 24 24"><g fill="currentColor"><path d="M11.2 10.5 12.4 1.5c.2-.9 1.5-.9 1.6 0l.1 8.6z"/><path d="M13.3 11.2l7.9 4.2c.8.5.3 1.7-.6 1.5l-8.3-2.6z"/><path d="M10.9 12.6l-7.6 4.8c-.8.5-1.6-.5-1-1.2l6.6-5.6z"/><circle cx="12" cy="11.6" r="1.9"/><path d="M11.1 13.5h1.8l.6 9.3h-3z"/></g></symbol>
<symbol id="ic-bolt" viewBox="0 0 24 24"><path d="M13.5 1.5 4 13.5h6.5L9.5 22.5 20 9.5h-6.5z" fill="currentColor"/></symbol>
<symbol id="ic-h2" viewBox="0 0 24 24"><text x="12" y="16.5" text-anchor="middle" style="font-size:12.5px;font-weight:800;font-family:system-ui,sans-serif" fill="currentColor">H₂</text></symbol>
<symbol id="ic-flame" viewBox="0 0 24 24"><path d="M12 1.5c.8 4.2 6.2 6.4 6.2 12.2A6.2 6.2 0 0 1 5.8 13.7c0-3.3 2-4.8 2.6-7.6 1.9 1.3 2.7 3.3 2.7 5.3 1.6-2.4 1.6-6.4.9-9.9z" fill="currentColor"/></symbol>
<symbol id="ic-leaf" viewBox="0 0 24 24"><path d="M4 20C4 9.5 11 3.5 21 3.5 21 13.5 15 20 4 20z" fill="currentColor"/><path d="M4 20 13 11" stroke="#fff" stroke-width="1.6" stroke-opacity=".7"/></symbol>
<symbol id="ic-factory" viewBox="0 0 24 24"><path d="M2 22V11l5.5 3.3V11l5.5 3.3V11l5.5 3.3V3h3.5v19z" fill="currentColor"/></symbol>
<symbol id="ic-plug" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M8.5 1.8v5M15.5 1.8v5M12 17v5.2"/></g><path d="M5.5 7h13v4.3a6.5 6.5 0 0 1-13 0z" fill="currentColor"/></symbol>
<symbol id="ic-house" viewBox="0 0 24 24"><path d="M12 2.5 1.8 11.4h3V21.5h5.5v-6h3.4v6h5.5V11.4h3z" fill="currentColor"/></symbol>
<symbol id="ic-battery" viewBox="0 0 24 24"><rect x="2" y="6.5" width="17.5" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="2.2"/><rect x="20" y="9.8" width="2.6" height="4.4" rx="1" fill="currentColor"/><rect x="4.6" y="9" width="8" height="6" fill="currentColor"/></symbol>
<symbol id="ic-share" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8h16M15 4l4 4-4 4M21 16H5M9 12l-4 4 4 4"/></g></symbol>
<symbol id="ic-station" viewBox="0 0 24 24"><rect x="2.5" y="2.5" width="19" height="19" rx="3" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M13.2 4.8 7 13.3h4.4l-.9 6 6.4-8.6h-4.5z" fill="currentColor"/></symbol>
<symbol id="ic-warehouse" viewBox="0 0 24 24"><path d="M1.5 9.5 12 3l10.5 6.5V22h-4.5v-9H6v9H1.5z" fill="currentColor"/><path d="M7.5 15h9M7.5 18h9" stroke="currentColor" stroke-width="1.8"/></symbol>
</defs>`;
function ico(n, x, y, px, c, o = {}) {
  const solid = o.solid !== false,
    act = o.data || o.title;
  return `<g class="eic" data-x="${Math.round(x)}" data-y="${Math.round(y)}" data-r="${px}" data-z="${o.z ?? 1}"${o.sel ? ' data-voor="-1"' : o.voor != null ? ` data-voor="${o.voor}"` : ''} ${o.data || ''}${act ? ` style="cursor:${o.data ? 'pointer' : 'default'}"` : ' pointer-events="none"'}><circle r="11.5" fill="${solid ? c : '#fff'}" stroke="${o.sel ? '#111' : solid ? '#fff' : c}" stroke-width="${o.sel ? 3.2 : 1.6}" ${o.dash ? 'stroke-dasharray="3.5 2.2"' : ''}/><use href="#ic-${n}" x="-7.5" y="-7.5" width="15" height="15" style="color:${solid ? '#fff' : c}"/>${o.badge ? `<circle cx="9.5" cy="-9.5" r="6.3" fill="#212529" stroke="#fff" stroke-width="1"/><text x="9.5" y="-9.5" dy=".36em" text-anchor="middle" style="font-size:8.5px;font-weight:700" fill="#fff">${o.badge}</text>` : ''}${o.title ? `<title>${esc(o.title)}</title>` : ''}</g>`;
}
const legI = (n, c, solid = true, dash = false) =>
  `<svg width="20" height="20" viewBox="-12 -12 24 24" aria-hidden="true" style="flex:none"><circle r="11" fill="${solid ? c : '#fff'}" stroke="${solid ? c : c}" stroke-width="1.6" ${dash ? 'stroke-dasharray="3.5 2.2"' : ''}/><use href="#ic-${n}" x="-7.5" y="-7.5" width="15" height="15" style="color:${solid ? '#fff' : c}"/></svg>`;
function ebZoom(vb, k0, svg) {
  const k = Math.max(vb[2] / Math.max(1, svg.clientWidth), vb[3] / Math.max(1, svg.clientHeight)),
    // Op een kleine kaart telt de zoom minder: dan staan er bij heel Drenthe alleen de sterkste kansen.
    z = (G.w / vb[2]) * Math.min(1, svg.clientWidth / 560) + 1e-6;
  svg.querySelectorAll('[data-z]').forEach(e => {
    e.style.display = +e.dataset.z <= z ? '' : 'none';
  });
  const iconen = [...svg.querySelectorAll('.eic')];
  iconen.forEach(e =>
    e.setAttribute(
      'transform',
      `translate(${e.dataset.x} ${e.dataset.y}) scale(${((k * +e.dataset.r) / 24).toFixed(3)})${e.dataset.rot ? ` rotate(${e.dataset.rot})` : ''}`
    )
  );
  // Iconen die grotendeels over een belangrijker icoon vallen, komen pas bij inzoomen tevoorschijn.
  const gezet = [];
  iconen
    .filter(e => e.style.display !== 'none' && !e.closest('[data-z][style*="none"]'))
    .map(e => ({ e, x: +e.dataset.x / k, y: +e.dataset.y / k, r: +e.dataset.r / 2, eerst: +(e.dataset.voor ?? e.dataset.z ?? 0) }))
    .sort((a, b) => a.eerst - b.eerst || b.r - a.r)
    .forEach(a => {
      const weg = gezet.some(q => Math.hypot(a.x - q.x, a.y - q.y) < (a.r + q.r) * 0.62);
      a.e.classList.toggle('weg', weg);
      if (!weg) gezet.push(a);
    });
  const zl = $('eb-zl');
  if (zl)
    zl.textContent =
      z < 2.5
        ? 'Heel Drenthe: alleen de belangrijkste kansen en projecten. Zoom in voor meer.'
        : z < 6
          ? 'Ingezoomd: meer kansen, energiestromen, distributiecentra en kleinere parken.'
          : 'Sterk ingezoomd: alle kansen en energiestromen, ook laadpunten en trafostations.';
}
const kkCen = {};
function bCen(k) {
  if (!kkCen[k]) {
    const [x0, y0, x1, y1] = bb(G.b[k]);
    kkCen[k] = [(x0 + x1) / 2, (y0 + y1) / 2];
  }
  return kkCen[k];
}
function kkColor(it) {
  const kans = ebKT ? KP?.kk?.[it.k]?.find(y => y[0] === ebKT) : KP?.kk?.[it.k]?.[0];
  return kans ? kkTint(kans[1]) : 'var(--op)';
}
function kkLegend() {
  return (
    `<div style="color:var(--ink);font-weight:600;width:100%">${ebKT ? esc(KKT[ebKT][0]) + ': hoe sterk is de kans per buurt' : 'Hoe sterk is de beste koppelkans per buurt'}</div>` +
    [
      [30, 'zwak'],
      [60, 'kansrijk'],
      [90, 'sterk']
    ]
      .map(([v, l]) => `<div><i style="background:${kkTint(v)}"></i>${l}</div>`)
      .join('') +
    `<div><i style="background:var(--op);border:1px solid var(--rand2)"></i>geen koppelkans</div>`
  );
}
function kkPins() {
  if (!KP) return '';
  const inG = k => !ebGem || k.startsWith(ebGem + '|'),
    sel = ebLock && ebLock[0] === 'k' ? ebLock[1] : null,
    rk = {};
  const L = Object.entries(KP.kk)
    .filter(([k]) => G.b[k] && inG(k))
    .map(([k, x]) => [k, ebKT ? x.find(y => y[0] === ebKT) : x[0]])
    .filter(([, x]) => x && x[1] >= 40)
    .sort((a, b) => b[1][1] - a[1][1]);
  return `<g>${L.map(([k, x]) => {
    const c = x[0],
      f = KK2F[c],
      r = (rk[f] = (rk[f] ?? -1) + 1),
      top = ebKT ? r < 10 : ebGem ? r < 4 : r < 3,
      z = r === 0 ? 0.5 : top ? 1 : ebGem ? (x[1] >= 80 ? 6 : 12) : x[1] >= 80 ? 2.5 : 6,
      [cx, cy] = bCen(k);
    return ico(KKI[c], cx, cy, top ? 28 : 20, KFAM[f][1], {
      z,
      voor: top ? r / 10 : null,
      data: `data-ebk="${esc(k)}"`,
      sel: k === sel,
      title: `${KKT[c][0]}: ${k.split('|')[2]} (${k.split('|')[0]}), score ${x[1]}`
    });
  }).join('')}</g>`;
}
let ebSelB = null,
  ebVG = null;
const ebFocus = () => (ebLock && ebLock[0] === 'k' ? ebLock[1] : ebSelB);
function ebVGs() {
  if (ebVG) return ebVG;
  const A = {};
  Object.entries(KP.sm).forEach(([k, v]) => {
    const id = N.b[k]?.vg;
    if (!id || !N.vg[id]) return;
    const a = A[id] || (A[id] = { id, S: 0, M: 0, n: 0, x: 0, y: 0, w: 0, gem: new Set() });
    a.S += v[0];
    a.M += v[2];
    a.n++;
    a.gem.add(k.split('|')[0]);
    if (G.b[k] && v[0] > 0) {
      const [x, y] = bCen(k);
      a.x += x * v[0];
      a.y += y * v[0];
      a.w += v[0];
    }
  });
  ebVG = Object.values(A)
    .filter(a => a.S >= 500 && a.w)
    .map(a => {
      const c = N.vg[a.id].c;
      return { ...a, cx: c ? c[0] : a.x / a.w, cy: c ? c[1] : a.y / a.w, gem: [...a.gem] };
    });
  return ebVG;
}
function donut(a, px, sel) {
  const f = Math.min(1, a.M / a.S),
    r = 10,
    C = 2 * Math.PI * r,
    on = f * C;
  return `<g class="eic" data-x="${Math.round(a.cx)}" data-y="${Math.round(a.cy)}" data-r="${px}" data-z="0.5" data-ebv="${esc(a.id)}" style="cursor:pointer"><circle r="11.6" fill="#fff" stroke="${sel ? '#111' : '#fff'}" stroke-width="${sel ? 2 : 1}"/><circle r="${r}" fill="none" stroke="#f08c00" stroke-width="3.4"/><circle r="${r}" fill="none" stroke="#2b8a3e" stroke-width="3.4" stroke-dasharray="${on.toFixed(2)} ${(C - on).toFixed(2)}" transform="rotate(-90)"/><text dy=".36em" text-anchor="middle" style="font-size:6.5px;font-weight:800" fill="#2b8a3e">${nf(f * 100)}%</text><title>${esc(N.vg[a.id].n)}: ${nf(a.S)} MWh zonne-overschot per jaar, waarvan ${nf(a.M)} MWh (${nf(f * 100)}%) tegelijk valt met vraag in een andere buurt onder dit station</title></g>`;
}
function ebFlows(all) {
  let s = '';
  const fk = ebFocus();
  if (fk) {
    const F = KP.flows.filter(f => f[0] === fk || f[1] === fk);
    s += `<g pointer-events="none">${F.map(([a, b]) => {
      const o = a === fk ? b : a;
      return G.b[o] ? `<path d="${G.b[o]}" fill="#2b8a3e" fill-opacity=".45" stroke="#2b8a3e" stroke-width="2" vector-effect="non-scaling-stroke"/>` : '';
    }).join('')}${G.b[fk] ? `<path d="${G.b[fk]}" fill="#f08c00" fill-opacity=".5" stroke="#c2410c" stroke-width="2.5" vector-effect="non-scaling-stroke"/>` : ''}${F.map(
      ([a, b, m]) => {
        const o = a === fk ? b : a;
        if (!G.b[o]) return '';
        const [x, y] = bCen(o);
        return `<g class="eic" data-x="${Math.round(x)}" data-y="${Math.round(y)}" data-r="24"><text text-anchor="middle" dy=".35em" style="font-size:8.5px;font-weight:700;stroke-width:3px" fill="var(--ink)" stroke="var(--bg)" paint-order="stroke">${a === fk ? '→ ' : '← '}${nf(m)} MWh</text></g>`;
      }
    ).join('')}</g>`;
  }
  if (all) {
    const V = ebVGs().filter(a => !ebGem || a.gem.includes(ebGem)),
      mx = Math.max(...ebVGs().map(a => a.S)),
      sel = ebLock && ebLock[0] === 'v' ? ebLock[1] : null;
    s += `<g>${V.sort((a, b) => b.S - a.S)
      .map(a => donut(a, Math.round(26 + 30 * Math.sqrt(a.S / mx)), a.id === sel))
      .join('')}</g>`;
  }
  return s;
}
function vgInfo(id) {
  const a = ebVGs().find(x => x.id === id);
  if (!a) return '';
  const F = KP.flows
    .filter(f => N.b[f[0]]?.vg === id)
    .sort((x, y) => y[2] - x[2])
    .slice(0, 6);
  return `<h3>Station ${esc(N.vg[id].n)}</h3><p class="mute sm">${esc(a.gem.join(', '))} · ${a.n} buurten</p>
  <p class="sm" style="margin-top:8px">Overdag leveren buurten onder dit station samen <b>${nf(a.S)} MWh</b> per jaar meer terug dan ze zelf gebruiken. Daarvan valt <b>${nf(a.M)} MWh (${nf((a.M / a.S) * 100)}%)</b> in hetzelfde kwartier samen met vraag in een andere buurt onder hetzelfde station: die stroom hoeft het station niet over.</p>
  ${F.length ? `<p class="sm" style="margin-top:8px"><b>Grootste koppels</b></p><ul class="sm" style="margin:4px 0 0 18px;padding:0">${F.map(([x, y, m]) => `<li>${esc(x.split('|')[2])} → ${esc(y.split('|')[2])}: ${nf(m)} MWh</li>`).join('')}</ul>` : ''}
  <p class="sm mute" style="margin-top:8px">Groen deel van de ring = lokaal te delen, oranje = overschot dat overblijft (opslag, flexibele vraag of transport nodig). Klik op een buurt voor haar eigen koppels.</p><button style="margin-top:10px" data-ebx="1">Sluiten</button>`;
}
function ebExtra() {
  let s = ICODEFS;
  const on = d => $('eb-' + d)?.checked;
  if (on('tp') && TP?.t?.length)
    s += `<g pointer-events="none">${TP.t
      .filter(t => t[0] !== 't')
      .map(
        t =>
          `<path d="${t[1]}" fill="${t[0] === 'z' ? OPS.z[1] : t[0] === 'w' ? OPS.w[1] : 'var(--mute)'}" fill-opacity=".55" stroke="${t[0] === 'z' ? '#c2410c' : 'var(--ink)'}" stroke-width="1" vector-effect="non-scaling-stroke"><title>${t[0] === 'z' ? 'Zonnepark' : t[0] === 'w' ? 'Windpark' : 'Elektriciteitscentrale'} (TOP10NL ${t[4]}, ${nf(t[3], 1)} ha)</title></path>`
      )
      .join('')}</g>`;
  if (on('ib')) {
    const BT = kpBT(),
      sel = ebLock && ebLock[0] === 't' ? ebLock[1] : -1;
    s += `<g>${IB.t
      .map(t => {
        if (!t.p) return '';
        const i = BT[t.id],
          b = i != null ? KP.bt[i] : null;
        return `<path d="${t.p}" ${b ? `data-ebt="${i}" style="cursor:pointer"` : 'pointer-events="none"'} fill="#7048e8" fill-opacity="${b ? (0.15 + (0.7 * b.hub) / 100).toFixed(2) : 0.12}" stroke="#5f3dc4" stroke-width="${i === sel ? 3 : 0.8}" vector-effect="non-scaling-stroke"><title>${esc(t.n)}${b ? ' · energiehubscore ' + b.hub : ''}</title></path>`;
      })
      .join('')}</g>`;
  }
  if (on('dg'))
    s += `<g pointer-events="none">${OP.dn.pmiek.map(([n, p, c]) => `<path d="${p}" fill="none" stroke="var(--ink)" stroke-width="2" stroke-dasharray="7 4" vector-effect="non-scaling-stroke"/><text x="${c[0]}" y="${c[1]}" data-s="12" text-anchor="middle" font-weight="700" fill="var(--ink)" stroke="var(--bg)" paint-order="stroke">${esc(n)}</text>`).join('')}</g>`;
  if (on('h'))
    s += `<g>${EB.lijn
      .map(([k, p]) => {
        const [, , f] = EB.ln[k],
          w = k === 'nieuw' || k === 'emmen' ? 4 : 3;
        return `<path d="${p}" fill="none" stroke="#fff" stroke-opacity=".9" stroke-width="${w + 3}" vector-effect="non-scaling-stroke" pointer-events="none"/><path d="${p}" data-ebl="${k}" fill="none" stroke="${k === 'hergebruik' ? '#6aa8e6' : EBD.h[1]}" stroke-width="${w}" ${f === 'k' ? '' : 'stroke-dasharray="9 5"'} stroke-linecap="round" vector-effect="non-scaling-stroke" style="cursor:pointer"><title>${esc(EB.ln[k][0])}</title></path><path d="${p}" data-ebl="${k}" fill="none" stroke="transparent" stroke-width="14" vector-effect="non-scaling-stroke" style="cursor:pointer"/>`;
      })
      .join('')}</g>`;
  if (on('wb'))
    s += `<g>${WB.t
      .filter(t => t.c && (!ebGem || t.gem === ebGem))
      .map(t =>
        ico('house', t.c[0], t.c[1], Math.min(26, 14 + Math.sqrt(Math.max(0, t.netto || 0)) / 2), '#c2255c', {
          z: (t.netto || 0) >= 250 ? 1.5 : 3,
          title: `${t.n}: ${nf(t.netto)} woningen netto`
        })
      )
      .join('')}</g>`;
  if (on('lg'))
    s += `<g>${LG.dc.map(d => ico('warehouse', d[0], d[1], 18, '#343a40', { z: 4, title: `Distributiecentrum${d[5] ? ' ' + d[5] : ''} (${nf(d[2])} m²)` })).join('')}${LG.cp.map(c => ico('plug', c[0], c[1], 15, '#3b5bdb', { z: 6, title: `Snellader ${c[4] || ''}, ${nf(c[2])} kW` })).join('')}</g>`;
  if (on('st'))
    s += `<g>${HS.stations.filter(t => t[4] || t[1] >= 220).map(([n, , x, y]) => ico('station', x, y, 22, '#212529', { z: 1, title: 'Hoogspanningsstation ' + n }) + `<text x="${x}" y="${y - 110}" data-s="10" data-z="2" text-anchor="middle" fill="var(--ink)" stroke="var(--bg)" paint-order="stroke" pointer-events="none">${esc(n)}</text>`).join('')}${
      on('tp') && TP?.t
        ? TP.t
            .filter(t => t[0] === 't')
            .map(t => ico('station', t[2][0], t[2][1], 14, '#868e96', { z: 3.5, title: `Transformatorstation (TOP10NL ${t[4]})` }))
            .join('')
        : ''
    }</g>`;
  if (on('z') || on('wi'))
    s += `<g>${ebRG
      .map((g, gi) => {
        if (g.so === 'w' ? !on('wi') : !on('z')) return '';
        const sel = ebLock && ebLock[0] === 'r' && ebLock[1] === gi;
        return ico(g.so === 'w' ? 'wind' : 'sun', g.x, g.y, Math.min(34, 17 + 4.5 * Math.sqrt(g.mw)), OPS[g.so][1], {
          solid: g.h,
          dash: !g.h,
          z: g.mw >= 5 || (!g.h && g.mw >= 10) ? 1 : 2.4,
          data: `data-ebr="${gi}"`,
          sel,
          title:
            g.ids
              .map(i => OP.pj[i][0])
              .slice(0, 5)
              .join(' · ') +
            (g.mw >= 0.1 ? ' · ' + nf(g.mw, 1) + ' MW' : '') +
            (g.h ? '' : ' (in de pijplijn)'),
          badge: g.ids.length > 1 ? g.ids.length : ''
        });
      })
      .join('')}</g>`;
  s += `<g>${ebGroups
    .map((ids, gi) => {
      const ps = ids.map(i => EB.pj[i]).filter(p => on(p[1] === 'g' ? 'w' : p[1]));
      if (!ps.length) return '';
      const p = ps[0],
        [x, y] = p[5],
        solid = ps.some(q => q[2] === 'k' || q[2] === 'u') && !ps.some(q => q[2] === 'v' || q[2] === 'p'),
        sel = ebLock && ebLock[0] === 'g' && ebLock[1] === gi;
      return ico(EBI[p[1]], x, y, 28, EBD[p[1]][1], {
        solid,
        dash: !solid,
        z: 1,
        data: `data-ebg="${gi}"`,
        sel,
        badge: ps.length > 1 ? ps.length : '',
        title: ps.map(q => q[0]).join(' · ')
      });
    })
    .join('')}</g>`;
  if (KP && (on('fl') || ebFocus())) s += ebFlows(on('fl'));
  if (on('kp')) s += kkPins();
  return s;
}
function ebLegend() {
  const on = d => $('eb-' + d)?.checked,
    L = [],
    D_ = (h, t) => `<div>${h}${t}</div>`;
  if (on('kp'))
    L.push(
      `<div style="color:var(--ink);font-weight:600;width:100%;margin-top:6px">Koppelkansen (heel Drenthe: de drie sterkste per soort)</div>`,
      ...Object.entries(KFAM).map(([f, [n, c]]) =>
        D_(
          [
            ...new Set(
              Object.entries(KK2F)
                .filter(([, x]) => x === f)
                .map(([k]) => KKI[k])
            )
          ]
            .map(i => legI(i, c))
            .join(''),
          n
        )
      )
    );
  if (on('fl') || ebFocus())
    L.push(
      `<div style="width:100%"><svg width="20" height="20" viewBox="-12 -12 24 24" style="flex:none"><circle r="10" fill="none" stroke="#f08c00" stroke-width="3.4"/><circle r="10" fill="none" stroke="#2b8a3e" stroke-width="3.4" stroke-dasharray="25 38" transform="rotate(-90)"/></svg><span>${ebFocus() ? '<b>Gekozen buurt</b> (oranje) en de buurten die op dezelfde momenten haar overschot kunnen gebruiken (groen), met MWh per jaar.' : '<b>Lokaal delen per station</b>: de ring toont het zonne-overschot van alle buurten onder één station (groter = meer). Groen = valt samen met vraag in een andere buurt onder hetzelfde station en kan lokaal blijven; oranje = blijft over. Klik op een ring of een buurt voor details.'}</span></div>`
    );
  const ex = ['e', 'h', 'w'].filter(on);
  if (ex.length || on('z') || on('wi'))
    L.push(
      `<div style="color:var(--ink);font-weight:600;width:100%;margin-top:6px">Opwek en energie-infrastructuur (vol = in bedrijf of in uitvoering, open = pijplijn, procedure of verkenning)</div>`
    );
  if (on('z')) L.push(D_(legI('sun', OPS.z[1]) + legI('sun', OPS.z[1], false, true), 'zonnepark'));
  if (on('wi')) L.push(D_(legI('wind', OPS.w[1]) + legI('wind', OPS.w[1], false, true), 'windpark of -turbine'));
  if (on('e')) L.push(D_(legI('bolt', EBD.e[1]), 'elektriciteitsnet (pMIEK)'));
  if (on('h')) L.push(D_(legI('h2', EBD.h[1]), 'waterstof') + `<div><i style="height:4px;background:${EBD.h[1]}"></i>waterstoftracé</div>`);
  if (on('w')) L.push(D_(legI('flame', EBD.w[1]), 'warmte') + D_(legI('leaf', EBD.g[1]), 'groen gas'));
  const ru = [];
  if (on('wb')) ru.push(D_(legI('house', '#c2255c'), 'woningbouwplan'));
  if (on('ib')) ru.push(`<div><i style="background:#7048e8;opacity:.7"></i>bedrijventerrein (voller = hogere energiehubscore)</div>`);
  if (on('lg')) ru.push(D_(legI('warehouse', '#343a40'), 'distributiecentrum') + D_(legI('plug', '#3b5bdb'), 'snellader'));
  if (on('st')) ru.push(D_(legI('station', '#212529'), 'hoogspanningsstation'));
  if (on('tp'))
    ru.push(
      `<div><i style="background:${OPS.z[1]};opacity:.6"></i>zonnepark (TOP10NL)</div><div><i style="background:${OPS.w[1]};opacity:.6"></i>windpark (TOP10NL)</div>`
    );
  if (on('dg')) ru.push(`<div><i style="background:none;border:2px dashed var(--ink)"></i>grens pocket (pMIEK 2.0)</div>`);
  if (ru.length) L.push(`<div style="color:var(--ink);font-weight:600;width:100%;margin-top:6px">Ruimte en net</div>`, ...ru);
  return L.join('');
}
/* volledig scherm */
function ebFS(on) {
  const w = $('eb-mapwrap'),
    b = $('m14').querySelector('.fsb');
  if (!w) return;
  w.classList.toggle('ebfs', on);
  document.body.classList.toggle('noscroll', on);
  if (b) b.innerHTML = on ? 'Sluiten' : 'Volledig scherm';
  if (on && w.requestFullscreen && !document.fullscreenElement) w.requestFullscreen().catch(() => {});
  if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => {});
  setTimeout(() => M14?.render(), 80);
}
document.addEventListener('fullscreenchange', () => {
  const w = $('eb-mapwrap');
  if (!document.fullscreenElement && w?.classList.contains('ebfs')) ebFS(false);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && $('eb-mapwrap')?.classList.contains('ebfs')) ebFS(false);
});
document.addEventListener('click', e => {
  const b = e.target.closest('.lagen button[data-cb]');
  if (!b) return;
  const c = $(b.dataset.cb);
  c.checked = !c.checked;
  b.setAttribute('aria-pressed', String(c.checked));
  c.dispatchEvent(new Event('change'));
});
