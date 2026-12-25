/** Kleine hulpfuncties: veilige HTML, Nederlandse getallen, iconen, uitleg bij begrippen. */

const TEKENS = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => TEKENS[c]);

/** HTML die al veilig is; html`` laat die ongemoeid en ontsnapt al het andere. */
class Veilig { constructor(s) { this.s = s; } toString() { return this.s; } }
export const ruw = s => new Veilig(s);
export function html(delen, ...waarden) {
  let uit = delen[0];
  waarden.forEach((w, i) => {
    const f = v => v == null || v === false ? '' : Array.isArray(v) ? v.map(f).join('') : v instanceof Veilig ? v.s : esc(v);
    uit += f(w) + delen[i + 1];
  });
  return new Veilig(uit);
}
export const zet = (el, h) => { el.innerHTML = String(h); return el; };
export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];

/* ---------- getallen ---------- */
const vormen = new Map();
export function nl(v, d = 0) {
  if (v == null || Number.isNaN(v)) return '–';
  if (!vormen.has(d)) vormen.set(d, new Intl.NumberFormat('nl-NL', { minimumFractionDigits: d, maximumFractionDigits: d }));
  return vormen.get(d).format(v);
}
/** Kiest zelf een leesbaar aantal decimalen. */
export const nlv = v => v == null ? '–' : nl(v, Math.abs(v) >= 100 || Number.isInteger(v) ? 0 : Math.abs(v) >= 10 ? 1 : Math.abs(v) >= 1 ? 1 : 2);
/** Energie met een passende eenheid; invoer in MWh. */
export const energie = mwh => mwh == null ? '–' : Math.abs(mwh) >= 1e6 ? nl(mwh / 1e6, 2) + ' TWh' : Math.abs(mwh) >= 1000 ? nl(mwh / 1000, mwh >= 1e5 ? 0 : 1) + ' GWh' : nl(mwh, 0) + ' MWh';
export const opsom = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' en ' + l.at(-1);
const MAAND = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
export const datum = s => { const [j, m, d] = String(s).slice(0, 10).split('-').map(Number); return d ? `${d} ${MAAND[m - 1]} ${j}` : m ? `${MAAND[m - 1]} ${j}` : String(s); };
/** Laat de browser een bestand opslaan. */
export function bewaarAls(blob, naam) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = naam; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
/** Roept f één keer aan zodra el bijna in beeld komt. Geeft een functie terug die daarmee ophoudt. */
export function bijna(el, f) {
  const kijk = new IntersectionObserver(([e]) => { if (e.isIntersecting) { kijk.disconnect(); f(); } }, { rootMargin: '900px' });
  kijk.observe(el);
  return () => kijk.disconnect();
}
/** Scrolt naar el, en blijft daar terwijl blokken erboven nog laden. Stopt zodra de bezoeker zelf iets doet. */
export function springNaar(el) {
  const ga = () => el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }), af = new AbortController();
  let eerst = true;
  const kijk = new ResizeObserver(() => { if (!eerst) ga(); eerst = false; }), stop = () => { kijk.disconnect(); af.abort(); };
  for (const s of ['wheel', 'touchstart', 'pointerdown', 'keydown']) addEventListener(s, stop, { passive: true, signal: af.signal });
  setTimeout(stop, 5000); kijk.observe(document.body); ga();
}
export const hoofdletter = s => s ? s[0].toUpperCase() + s.slice(1) : s;

/* ---------- iconen: één set, 20 × 20, lijn 1,6 ---------- */
const PAD = {
  wonen: '<path d="M3 9.5 10 3.5l7 6V17H3z"/><path d="M8 17v-5h4v5"/>',
  werken: '<path d="M3 17V9l5 3V9l5 3V4h4v13z"/><path d="M6.5 14.5h.01M10 14.5h.01M13.5 14.5h.01"/>',
  vervoer: '<path d="M3 13.5v-3l2-4.5h10l2 4.5v3z"/><path d="M3 10.5h14"/><circle cx="6" cy="14.5" r="1.5"/><circle cx="14" cy="14.5" r="1.5"/>',
  opwek: '<circle cx="10" cy="10" r="3.2"/><path d="M10 2.5v1.8M10 15.7v1.8M2.5 10h1.8M15.7 10h1.8M4.7 4.7l1.3 1.3M14 14l1.3 1.3M4.7 15.3 6 14M14 6l1.3-1.3"/>',
  warmte: '<path d="M10 17.5c3 0 5-2 5-4.7 0-3.6-3.3-4.7-3-9.3-2.6 1.3-4 3.6-3.7 6-.9-.4-1.4-1.2-1.5-2.2C5.6 8.7 5 10.6 5 12.8c0 2.7 2 4.7 5 4.7z"/>',
  net: '<path d="M10 2.5 6 17.5M10 2.5l4 15M7.7 11h4.6M4.5 6.5h11M6.9 14.5h6.2M4.5 6.5v1.7M15.5 6.5v1.7"/>',
  flex: '<rect x="2.5" y="6" width="13" height="8" rx="1.5"/><path d="M17.5 8.5v3M9.5 7.5 7 10.3h4l-2.5 2.8"/>',
  ruimte: '<path d="m3 5 4.7-2 4.6 2L17 3v12l-4.7 2-4.6-2L3 17z"/><path d="M7.7 3v12M12.3 5v12"/>',
  zoek: '<circle cx="9" cy="9" r="5.5"/><path d="m13.2 13.2 4 4"/>', menu: '<path d="M3 6h14M3 10h14M3 14h14"/>', sluit: '<path d="m5 5 10 10M15 5 5 15"/>',
  klok: '<circle cx="10" cy="10" r="7"/><path d="M10 5.8V10l2.8 1.8"/>', licht: '<path d="M10 3a7 7 0 1 0 7 7 5.2 5.2 0 0 1-7-7z"/>', pijl: '<path d="M4 10h12M11 5l5 5-5 5"/>', neer: '<path d="M10 4v12M5 11l5 5 5-5"/>', uit: '<path d="M6 14 14.5 5.5M7.5 5h7.5v7.5"/>',
  gebied: '<path d="M10 17.5s5.5-4.8 5.5-9a5.5 5.5 0 0 0-11 0c0 4.2 5.5 9 5.5 9z"/><circle cx="10" cy="8.5" r="2"/>', thema: '<path d="M3 3h6v6H3zM11 3h6v6h-6zM3 11h6v6H3zM11 11h6v6h-6z"/>',
  speel: '<path d="M6.5 4v12l9-6z"/>', pauze: '<path d="M7 4.5v11M13 4.5v11"/>', print: '<path d="M6 7V3h8v4M6 14H3V7h14v7h-3"/><path d="M6 12h8v5H6z"/>', laad: '<path d="M10 3v10M6 9.5l4 4 4-4M4 17h12"/>',
  vink: '<path d="m4.5 10.5 3.8 3.8 7.2-8.3"/>', kaart: '<path d="M3 8V3h5M17 8V3h-5M3 12v5h5M17 12v5h-5"/>', wind: '<circle cx="10" cy="7.5" r="1.2"/><path d="M10 6.3V1.8M9 8.2 5.2 10.6M11 8.2l3.8 2.4M10 8.7v9"/>',
  start: '<path d="M4 17V4M4 4h10l-2 3 2 3H4"/>', bron: '<path d="M4 3h9l3 3v11H4z"/><path d="M7 8h6M7 11h6M7 14h4"/>', natuur: '<path d="M10 17.5v-5"/><path d="M10 2.5c-3 0-4.6 2-4.4 4.2C3.9 7.3 3.4 9 4.2 10.6c.7 1.4 2 1.9 3.3 1.9h5c1.3 0 2.6-.5 3.3-1.9.8-1.6.3-3.3-1.4-3.9.2-2.2-1.4-4.2-4.4-4.2z"/>', water: '<path d="M10 2.5c2.8 3.6 5 6.2 5 9.2a5 5 0 0 1-10 0c0-3 2.2-5.6 5-9.2z"/>',
  trein: '<path d="M5.5 3.5h9A1.5 1.5 0 0 1 16 5v7.5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 4 12.5V5a1.5 1.5 0 0 1 1.5-1.5z"/><path d="M4 9h12M7 14l-2 3.5M13 14l2 3.5M7.5 11.5h.01M12.5 11.5h.01"/>', ondergrond: '<path d="M2.5 6.5h15M10 2.5v9"/><path d="M4 14.5c0-1.7 2.7-3 6-3s6 1.3 6 3-2.7 3-6 3-6-1.3-6-3z"/>', vliegveld: '<path d="M10 2.5c.8 0 1.2.9 1.2 2v3.4l6 3.6v1.6l-6-1.8v3.4l1.8 1.4v1.2l-3-.7-3 .7v-1.2l1.8-1.4v-3.4l-6 1.8v-1.6l6-3.6V4.5c0-1.1.4-2 1.2-2z"/>',
  defensie: '<path d="M10 2.5 16 5v4.5c0 4-2.6 6.6-6 8-3.4-1.4-6-4-6-8V5z"/>', leiding: '<path d="M2.5 7.5h15M2.5 12.5h15M6 5.5v9M14 5.5v9"/>',
  erfgoed: '<path d="M2.5 7.5h15l-2-3h-11z"/><path d="M4.5 7.5V16M10 7.5V16M15.5 7.5V16M2.5 16h15"/>',
  botst: '<path d="M10 3.2 17.5 16.5h-15z"/><path d="M10 8.3v3.9M10 14.3h.01"/>', koppel: '<path d="M8.6 11.4a3.2 3.2 0 0 0 4.6 0l2.6-2.6a3.25 3.25 0 0 0-4.6-4.6L10 5.4"/><path d="M11.4 8.6a3.2 3.2 0 0 0-4.6 0l-2.6 2.6a3.25 3.25 0 0 0 4.6 4.6l1.2-1.2"/>',
  uitwerken: '<path d="M5 3h10v14H5z"/><path d="m7.5 7 1 1 2-2M7.5 12l1 1 2-2M12.5 7.5h.5M12.5 12.5h.5"/>',
};
export const icoon = (n, k = '') => ruw(`<svg class="icoon ${k}" viewBox="0 0 20 20" aria-hidden="true">${PAD[n] || ''}</svg>`);
/** De lijnen van een icoon als tekenpaden, voor op een canvas. */
export const paden = n => [...PAD[n].matchAll(/ d="([^"]+)"/g)].map(x => new Path2D(x[1]));
export const diepte = n => ruw(`<span class="diepte" data-n="${n}" aria-hidden="true"><i></i><i></i><i></i></span>`);
export const soort = s => ruw(`<span class="soort ${s}">${{ feit: 'Feit', signaal: 'Signaal', mist: 'Ontbreekt' }[s]}</span>`);

/* ---------- begrippen ---------- */
export const BEGRIP = {
  afname: 'De elektriciteit die aansluitingen van het net halen.',
  teruglevering: 'De elektriciteit die aansluitingen terugleveren aan het net, vooral van zon en wind.',
  mw: 'Megawatt: vermogen, dus hoeveel stroom er op één moment loopt. 1 MW is 1.000 kilowatt.',
  gwh: 'Gigawattuur: hoeveelheid energie over een periode. Een Drentse woning haalt gemiddeld 2.800 kWh per jaar van het net; 1 GWh is dus het gebruik van ongeveer 360 woningen.',
  pj: 'Petajoule: hoeveelheid energie, los van de drager. 1 PJ is 278 GWh.',
  congestie: 'Netcongestie: de vraag naar transport is groter dan het net op piekmomenten aankan. Nieuwe of zwaardere aansluitingen komen dan op een wachtlijst.',
  voedingsgebied: 'Het gebied dat zijn stroom krijgt via één hoogspanningsstation.',
  wko: 'Warmte-koudeopslag: warmte en koude tijdelijk opslaan in de bodem om gebouwen te verwarmen en te koelen.',
  aquathermie: 'Warmte uit oppervlaktewater, afvalwater of drinkwater, meestal met een warmtepomp.',
  energiehub: 'Bedrijven die lokaal opwek, vraag en opslag op elkaar afstemmen, zodat ze samen minder van het net vragen.',
  pmiek: 'Provinciaal Meerjarenprogramma Infrastructuur Energie en Klimaat: de provinciale programmering van energieprojecten.',
  etm: 'Energietransitiemodel: het open rekenmodel waarmee alle regio’s hun energiebeeld doorrekenen.',
  loe: 'Landelijk ondersteuningsprogramma energiebeelden (in oprichting): levert basisdata en begeleiding.',
  ave: 'Aanpak Versnelling Energietransitie: de landelijke werkwijze van energiebeeld naar gebiedsuitwerking en energie-afspraken.',
  weq: 'Woningequivalent: rekeneenheid om woningen en gebouwen te vergelijken; 130 m² utiliteit telt als één woning.',
};
export const begrip = (sleutel, tekst) => ruw(`<button type="button" class="begrip" data-begrip="${sleutel}">${esc(tekst)}</button>`);

let vak;
function toon(el, tekst) {
  if (!vak) { vak = document.body.appendChild(document.createElement('div')); vak.className = 'zweefvak'; vak.setAttribute('role', 'tooltip'); vak.id = 'zweefvak'; }
  vak.hidden = false; vak.textContent = tekst;
  const r = el.getBoundingClientRect(), b = vak.getBoundingClientRect();
  vak.style.left = Math.max(16, Math.min(innerWidth - b.width - 16, r.left + r.width / 2 - b.width / 2)) + 'px';
  vak.style.top = (r.top > b.height + 20 ? r.top - b.height - 8 : r.bottom + 8) + 'px';
  el.setAttribute('aria-describedby', 'zweefvak');
}
const verberg = () => { if (vak) vak.hidden = true; };
export function begrippenAan() {
  const doe = e => { const b = e.target.closest?.('[data-begrip]'); if (b) toon(b, BEGRIP[b.dataset.begrip]); else verberg(); };
  document.addEventListener('mouseover', doe); document.addEventListener('focusin', doe); document.addEventListener('click', doe);
  addEventListener('scroll', verberg, { passive: true });
}

/** Ligt een kaartpunt binnen deze ringen? */
export function binnen(ringen, x, y) {
  let in_ = false;
  for (const r of ringen) for (let a = 0, b = r.length - 2; a < r.length; b = a, a += 2) if ((r[a + 1] > y) !== (r[b + 1] > y) && x < (r[b] - r[a]) * (y - r[a + 1]) / (r[b + 1] - r[a + 1]) + r[a]) in_ = !in_;
  return in_;
}
