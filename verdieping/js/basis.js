/* Gedeelde hulpmiddelen van de verdieping.
   De bestanden in deze map zijn gewone scripts die hun namen delen. De volgorde staat in index.html; start.js komt als laatste. */

const $ = id => document.getElementById(id),
  $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
/** Getal in Nederlandse notatie met d decimalen; onbekend wordt een streepje. */
const nf = (v, d = 0) => (v == null || isNaN(v) ? '–' : new Intl.NumberFormat('nl-NL', { minimumFractionDigits: d, maximumFractionDigits: d }).format(v).replace('-', '−'));

/** Datum voluit in Nederlandse tijd, bijvoorbeeld 23 december 2026. */
const datumNL = t => new Intl.DateTimeFormat('nl-NL', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Amsterdam' }).format(new Date(t));

/* ---------- gegevens ---------- */
const VERSIES = JSON.parse($('versies')?.textContent || '{}');
const antwoord = async pad => {
  const r = await fetch('../data/' + pad + (VERSIES['data/' + pad] ? '?v=' + VERSIES['data/' + pad] : ''));
  if (!r.ok) throw new Error(`${pad}: ${r.status}`);
  return r;
};
const haalJson = async naam => (await antwoord(naam + '.json')).json();
const haalTekst = async pad => (await antwoord(pad)).text();

/** D = data.json (cijfers per gebied), G = geo.json (grenzen), N = net.json (netcapaciteit), VR = verrijking.json (aansluitingen en opwek),
    HS = lagen/osm.json (hoogspanningslijnen en stations). */
let D = null,
  G = null,
  N = null,
  HS = { lijnen: [], stations: [], knel: [] },
  VR = null;
/** Het gekozen gebied: gemeente, wijk ('Hele gemeente' = geen wijk) en buurt. Blijft bewaard tussen bezoeken. */
let sel = { g: null, w: 'Hele gemeente', b: null };
/** Middelste waarden per niveau, om een gebied mee te vergelijken. */
const MED = {};

const slug = g =>
  g
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
/** Gemiddelde kwartieren per maand (KQ) en de profielen per buurt (BP), per gemeente opgehaald wanneer ze nodig zijn. */
const KQ = {},
  BP = {};
const loadKQ = async g => (KQ[g] ??= await haalJson('kwartier/' + slug(g)));
const loadBP = async g => (BP[g] ??= await haalJson('buurt/' + slug(g)));

const area = () => {
  if (!D) return null;
  if (sel.b) {
    const row = D.buurten.find(b => b[0] === sel.g && b[1] === sel.w && b[2] === sel.b),
      pr = BP[sel.g]?.[sel.w + '|' + sel.b];
    return row && pr ? { n: 'buurt', g: sel.g, w: sel.w, b: sel.b, row, ...pr } : null;
  }
  return D.areas.find(a => a.g === sel.g && a.w === sel.w);
};
function save() {
  try {
    localStorage.setItem('epd2', JSON.stringify(sel));
  } catch {
    /* opslag staat uit: de keuze geldt dan alleen voor dit bezoek */
  }
}
/** Opent het gebiedsprofiel van een gemeente, wijk of buurt. */
function go(g, w, b) {
  sel = { g, w: w || 'Hele gemeente', b: b || null };
  allB = false;
  save();
  if (location.hash === '#gebied') renderGebied();
  else location.hash = 'gebied';
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-go]');
  if (b) go(...b.dataset.go.split('|'));
});

/* ---------- namen en teksten ---------- */
const wn = w => String(w).replace(/^Wijke?\s+\d+\s*/, '');
const nm = a => (a.n === 'buurt' ? `${a.b}, ${a.g}` : a.n === 'wijk' ? `${wn(a.w)}, ${a.g}` : a.g);
const MND = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
const mom = s => {
  if (!s) return '–';
  const [d, t] = s.split(' '),
    [y, m, dd] = d.split('-');
  return `${+dd} ${MND[m - 1]} ${y}, ${t}`;
};
const isW = a => a.r.typ === 'wonen/gemengd',
  KW = (a, k) => (isW(a) ? a.r[k] : null),
  TY = t => (t === 'wonen/gemengd' ? 'wonen' : 'bedrijf/buiten');
const med = l => {
  const v = l.filter(x => x != null).sort((a, b) => a - b);
  return v.length ? v[Math.floor(v.length / 2)] : null;
};
const MAATGEVEND = { terug: 'teruglevering maatgevend', gelijk: 'pieken vergelijkbaar', afname: 'afname maatgevend' };
const chip = k => (k ? `<span class="chip k-${esc(k)}">${esc(MAATGEVEND[k] || k)}</span>` : '–');

/* ---------- kleur ---------- */
const dark = () => document.documentElement.dataset.kleur === 'donker';
/** Waarde van een kleur uit de stijl, bijvoorbeeld css('--af'). */
const css = v => getComputedStyle(document.body).getPropertyValue(v).trim();
/** Kleurschalen in vijf stappen van weinig naar veel, voor de lichte en de donkere stand.
    af = afname, tl = teruglevering; de andere namen zijn thema's. Dezelfde tonen als op de rest van de site. */
const SCHAAL = {
  af: [
    ['#ded6ff', '#baa8ff', '#987bf3', '#7850d7', '#5828b0'],
    ['#412a7a', '#6446b2', '#8868e6', '#ad90ff', '#d4bdff']
  ],
  tl: [
    ['#f3dab6', '#dbb16e', '#bf881f', '#9f6200', '#7a4000'],
    ['#583400', '#845300', '#af7600', '#d79d35', '#fbc875']
  ],
  warmte: [
    ['#ffd0c5', '#f69d8c', '#df6d58', '#bf3f2a', '#961100'],
    ['#6b2013', '#9f3827', '#cf5943', '#fa816a', '#ffb09a']
  ],
  net: [
    ['#c3e6ea', '#86c5cc', '#49a3ad', '#00818c', '#005e69'],
    ['#00464d', '#026c75', '#2d939d', '#5cbac4', '#92e0e9']
  ],
  ruimte: [
    ['#d7e4c4', '#adc18b', '#859f55', '#617c24', '#415a00'],
    ['#344410', '#526823', '#748e40', '#9ab568', '#c3dc99']
  ]
};
const ramp = naam => SCHAAL[naam][+dark()];
/** Het neutrale midden van een tweezijdige schaal. */
const neutraal = () => (dark() ? '#574a61' : '#f8f5fa');
/** Tweezijdige schaal: van sterk 'links' via neutraal naar sterk 'rechts'. stappen kiest de tinten per kant, van licht naar sterk. */
const tweezijdig = (links, rechts, stappen) => [...stappen].reverse().map(i => ramp(links)[i]).concat(neutraal(), stappen.map(i => ramp(rechts)[i]));
/** Seizoenen: naam, kleur licht, kleur donker en streepjespatroon, zodat ze ook zonder kleur te onderscheiden zijn. */
const SEZ = [
  ['Winter', '#2a78d6', '#4a93ee', ''],
  ['Lente', '#008300', '#1f8a3a', '7 4'],
  ['Zomer', '#eb8a00', '#cf8a00', ''],
  ['Herfst', '#b03a78', '#d9489a', '2 4']
];
const sz = c => (dark() ? c[2] : c[1]);

/* ---------- kopiëren ---------- */
/** Zet rijen als CSV met puntkomma's op het klembord. */
async function copy(btn, rows) {
  const cel = v => (/[;"\n]/.test((v = String(v ?? ''))) ? '"' + v.replace(/"/g, '""') + '"' : v),
    t = btn.textContent;
  try {
    await navigator.clipboard.writeText(rows.map(r => r.map(cel).join(';')).join('\n'));
    btn.textContent = 'Gekopieerd';
  } catch {
    btn.textContent = 'Kopiëren lukte niet';
  }
  setTimeout(() => (btn.textContent = t), 1800);
}

/* ---------- tabellen op een telefoon ---------- */
const RIJEN_SMAL = 5; // zoveel rijen toont een smal scherm eerst; stijl.css verbergt bij .stack.kort de rest

/** Zet onder een lange tabel de knop die op een smal scherm de rest van de rijen toont. */
function rijenKnop(tabel) {
  const aantal = tabel.tBodies[0]?.rows.length || 0,
    lang = aantal > RIJEN_SMAL + 1,
    vak = tabel.closest('.scroll') || tabel;
  let knop = vak.nextElementSibling?.matches('.rijen') ? vak.nextElementSibling : null;
  tabel.classList.toggle('kort', lang);
  if (!knop) {
    if (!lang) return;
    knop = document.createElement('button');
    knop.className = 'rijen';
    knop.onclick = () => {
      tabel.classList.add('alles');
      knop.hidden = true;
    };
    vak.after(knop);
  }
  const tekst = `Toon alle ${aantal} rijen`;
  if (knop.textContent !== tekst) knop.textContent = tekst;
  knop.hidden = !lang || tabel.classList.contains('alles');
}

/** Op een smal scherm staat elke rij als blokje onder elkaar; elke cel krijgt dan de kop van zijn kolom ervoor. */
new MutationObserver(() => {
  $$('table.stack').forEach(rijenKnop);
  for (const cel of $$('.stack td:not([data-l])')) {
    let i = 0;
    for (let c = cel.previousElementSibling; c; c = c.previousElementSibling) i += c.colSpan;
    const kop = cel.closest('table').rows[0].cells[i];
    cel.dataset.l = kop?.textContent.replace(/[↓↑]/g, '').trim() || '';
    if (!cel.parentNode.querySelector('.naam') && /[a-z]{2}/i.test(cel.textContent)) cel.classList.add('naam');
  }
  $$('th[data-k]:not([tabindex]),tr.click:not([tabindex])').forEach(e => (e.tabIndex = 0));
}).observe($('inhoud'), { childList: true, subtree: true });

/** Enter of spatie op een kolomkop sorteert, op een rij opent die. De tabel wordt daarna opnieuw getekend: zet de focus terug op dezelfde kop. */
$('inhoud').addEventListener('keydown', e => {
  if ((e.key !== 'Enter' && e.key !== ' ') || !e.target.matches('th[data-k],tr.click')) return;
  e.preventDefault();
  const { k } = e.target.dataset,
    tabel = e.target.closest('table'),
    kop = e.target.matches('th');
  e.target.click();
  const nieuw = kop && tabel.querySelector(`th[data-k="${CSS.escape(k)}"]`);
  if (!nieuw) return;
  nieuw.tabIndex = 0;
  nieuw.focus({ preventScroll: true });
});
