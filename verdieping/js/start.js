/* ---------- starten: gegevens laden en de gekozen pagina tonen ---------- */

/** Wat er getekend wordt als een pagina opengaat. Overzicht, rekenwijze en wijzigingen zijn vaste tekst. */
const TEKEN = {
  kaart: () => M2.render(),
  tijdlijn: () => TL.show(),
  gebied: () => renderGebied(),
  pieken: () => renderRisk(),
  vergelijken: () => renderCmp(),
  woningbouw: () => renderWoningbouw(),
  bedrijven: () => renderBedrijven(),
  laden: () => renderLaden(),
  warmte: () => renderWarmte(),
  netwerk: () => renderNetwerk(),
  net: () => renderNet(),
  energiebeeld: () => renderEB(),
  oplossingen: () => {
    renderOpl();
    renderBk();
  },
  kansen: () => renderKansen()
};

/** Pagina's met een eigen keuzelijst voor de gemeente. */
const GEMEENTELIJST = { woningbouw: 'wb-gem', bedrijven: 'ib-gem', laden: 'la-gem', energiebeeld: 'eb-gem' };

/** '#gebied?g=Assen|Centrum' opent een pagina met dat gebied gekozen. Geeft de naam van de gemeente terug. */
function kiesUitAdres(vraag) {
  const g = new URLSearchParams(vraag).get('g');
  if (!g) return null;
  const [gem, w = 'Hele gemeente', b = null] = g.split('|');
  if (!D.areas.some(a => a.g === gem && a.w === w)) return null;
  sel = { g: gem, w, b: D.buurten.some(r => r[0] === gem && r[1] === w && r[2] === b) ? b : null };
  save();
  return gem;
}
function kiesInLijst(lijst, naam) {
  const keuze = [...lijst.options].find(o => o.text === naam);
  if (!keuze || keuze.selected) return;
  keuze.selected = true;
  lijst.dispatchEvent(new Event('change'));
}

let open = null;
function route() {
  const [id, vraag = ''] = location.hash.slice(1).split('?'),
    v = id && $('v-' + id) ? id : 'overzicht';
  if (id === 'etm') return location.replace('../#vooruit');           // de ETM-cijfers staan sinds december 2026 op de hoofdsite
  $$('.view').forEach(x => (x.hidden = x.id !== 'v-' + v));
  if (v !== open) scrollTo(0, 0);
  open = v;
  if (!D) return;
  const gem = kiesUitAdres(vraag);
  if (v !== 'tijdlijn') TL.stop();
  const getekend = TEKEN[v]?.();
  if (gem && GEMEENTELIJST[v]) getekend.then(() => kiesInLijst($(GEMEENTELIJST[v]), gem));
}

async function laad() {
  [D, G, N, VR, HS] = await Promise.all([haalJson('data'), haalJson('geo'), haalJson('net').catch(() => null), haalJson('verrijking').catch(() => null), haalJson('lagen/osm').catch(() => HS)]);
  D.areas.forEach(a => (a.r.klasse = PK(a.r.omk)));
  for (const n of ['wijk', 'gemeente']) {
    const l = D.areas.filter(a => a.n === n && a.r.typ === 'wonen/gemengd');
    MED[n + 'kwa'] = med(l.map(a => a.r.kwa));
    MED[n + 'kwi'] = med(l.map(a => a.r.kwi));
  }
  const groot = D.buurten.filter(b => b[9] >= 50);
  MED.bkwa = med(groot.map(b => b[10]));
  MED.bkwi = med(groot.map(b => b[11]));
  const gem = D.areas
    .filter(a => a.n === 'gemeente')
    .map(a => a.g)
    .sort((a, b) => a.localeCompare(b, 'nl'));
  $('gem').innerHTML = gem.map(g => `<option value="${esc(g)}">${esc(g)}</option>`).join('');
  $('areas').innerHTML = [...D.areas.map(nm), ...D.buurten.map(b => b[2] + ', ' + b[0])].map(t => `<option value="${esc(t)}">`).join('');
  try {
    const s = JSON.parse(localStorage.getItem('epd2'));
    if (s && D.areas.some(a => a.g === s.g && a.w === s.w)) sel = s;
  } catch {
    /* geen bewaarde keuze */
  }
  sel.g ??= 'Assen';
  startKaart();
  legS();
  TL.init();
  $('laadt').hidden = true;
}

addEventListener('hashchange', route);
/* Kaarten en grafieken lezen hun kleuren bij het tekenen: opnieuw tekenen als de weergave licht of donker wordt. */
addEventListener('kleurstand', () => {
  if (!D) return;
  legS();
  redraw();
  TEKEN[open]?.();
});
route();
laad()
  .then(route)
  .catch(e => {
    console.error(e);
    $('laadt').textContent = 'De gegevens konden niet worden geladen. Vernieuw de pagina om het opnieuw te proberen.';
  });
