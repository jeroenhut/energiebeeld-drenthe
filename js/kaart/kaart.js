/** De verkenkaart: het landschap met een cijfer als kleur en hoogte, het gekozen gebied, namen, extra lagen en een legenda. */
import { Landschap } from './landschap.js';
import { LAAG, teken, opVolgorde } from './lagen.js';
import { uitgelicht } from './opgavenkaart.js';
import { claimlegenda, laadClaims, ondergrond, Ruimteclaims, SOORTEN } from './ruimteclaims.js';
import { html, zet, $, $$, nl, icoon } from '../kern/basis.js';
import { kl, vlak } from './tekenen.js';
import { schaal, klassen, uitCss, css, donker, LEEG, NUL } from '../kern/kleur.js';

const STATUS = ['--s0', '--s1', '--s2', '--s3'], OPTIE = ['--k1', '--k2', '--k3', '--k4'];
const NIVEAU = { buurt: 'buurten', wijk: 'wijken', gemeente: 'gemeenten' };
const meng = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

export class Kaart {
  /**
   * @param {(i:number)=>void} opGebied wordt aangeroepen als iemand een gebied op de kaart kiest
   * @param {(dag:string|null)=>void} [opDag] als iemand een dag kiest om af te spelen; zonder deze functie is die knop er niet
   */
  constructor(el, m, opGebied, opDag) {
    this.el = el; this.m = m; this.opGebied = opGebied; this.opDag = opDag; this.s = {}; this.data = new Map(); this.hang = -1; this.spel = null; this.beurt = 0;
    zet(el, html`<div class="ls" role="img" aria-label="Kaart van Drenthe"></div><div class="kaartknoppen">
      <button type="button" data-doe="in" aria-label="Inzoomen">+</button><button type="button" data-doe="uit" aria-label="Uitzoomen">−</button>
      <button type="button" data-doe="reliëf" aria-pressed="false" title="Hoogte aan of uit">3D</button><button type="button" data-doe="vol" aria-label="Volledig scherm" aria-pressed="false">${icoon('kaart')}</button></div>
      <button type="button" class="losknop" data-doe="los" hidden></button>
      ${opDag ? html`<button type="button" class="dagknop" data-doe="dag"></button><div class="dagspel" hidden></div>` : ''}<div class="legenda"></div><div class="kaarttip" hidden></div>`);
    this.soorten = new Set(SOORTEN.map(x => x.id)); this.claims = null;
    this.L = new Landschap($('.ls', el), m.kaart);
    this.tip = $('.kaarttip', el);
    this.L.tekenLagen = c => this.teken(c);
    this.L.op('klik', (b, p) => this.klik(b, p)).op('zweef', (b, p) => this.wijs(b, p));
    this.L.perBeeld = t => { this.t = t; return this.spel ? this.spel.stap(t) : false; };
    $('.dagknop', el)?.addEventListener('click', () => opDag(this.s.dag ? null : 'zomer'));
    this.L.herpas = () => { if (this.s.gebied != null && Math.hypot(this.L.b - (this.breed || 0), this.L.h - (this.hoog || 0)) > 60) this.kijk(0); };
    $('.losknop', el).addEventListener('click', () => this.los());
    $('.kaartknoppen', el).addEventListener('click', e => { const d = e.target.closest('[data-doe]')?.dataset.doe; if (d === 'in' || d === 'uit') this.L.zoom(d === 'in' ? 1.5 : 1 / 1.5); else if (d === 'vol') this.vol(); else if (d) { this.eigenRelief = !this.s.relief; this.zet({ relief: this.eigenRelief }); } });
    $('.legenda', el).addEventListener('click', e => {
      const soort = e.target.closest('[data-soort]')?.dataset.soort;
      if (soort) { this.soorten.has(soort) ? this.soorten.delete(soort) : this.soorten.add(soort); this.legenda(); this.losknop(); $(`[data-soort=${soort}]`, el).focus({ preventScroll: true }); this.L.vraag(); return; }
      const n = e.target.closest('[data-niveau]')?.dataset.niveau; if (n) { this.eigenNiveau = n; this.zet({ niveau: n }); } });
    this.herkleur = () => { this.claims?.vergeet(); this.kleur(0); }; addEventListener('kleurstand', this.herkleur);
    this.toets = e => { if (e.key === 'Escape' && this.el.classList.contains('vol')) this.vol(); }; addEventListener('keydown', this.toets);
  }
  weg() { this.beurt++; this.spel?.weg(); removeEventListener('kleurstand', this.herkleur); removeEventListener('keydown', this.toets); document.body.classList.remove('kaartvol'); this.L.weg(); }
  vol() { const v = this.el.classList.toggle('vol'); document.body.classList.toggle('kaartvol', v); $('[data-doe=vol]', this.el).setAttribute('aria-pressed', v); }

  /** Welke niveaus zijn zinvol: niet grover dan het gekozen gebied, en niet fijner dan het cijfer zelf. */
  niveaus(kolom, gebied) {
    if (this.m.kolommen[kolom].niveau === 'gemeente') return ['gemeente'];
    const s = this.m.gebieden[gebied].soort;
    if (this.m.kolommen[kolom].niveau === 'wijk') return s === 'provincie' || s === 'cluster' ? ['wijk', 'gemeente'] : ['wijk'];
    return s === 'provincie' || s === 'cluster' ? ['buurt', 'wijk', 'gemeente'] : s === 'gemeente' ? ['buurt', 'wijk'] : ['buurt'];
  }

  /** Past de kaart aan; wat niet genoemd wordt, blijft gelijk. */
  zet(d) {
    const oud = this.s, s = this.s = { ...oud, ...d }, kan = this.niveaus(s.kolom, s.gebied);
    s.niveau = kan.includes(s.niveau) ? s.niveau : kan.includes(this.eigenNiveau) ? this.eigenNiveau : kan[0];
    if (s.claims) { s.relief = false; this.haalClaims(); }
    else if (d.kolom && (d.kolom !== oud.kolom || oud.claims) && d.relief == null) s.relief = this.eigenRelief ?? (this.m.alsHoogte(s.kolom) && this.L.b > 480);
    const eerste = oud.gebied == null, ander = oud.gebied !== s.gebied;
    if (eerste || ander || oud.kolom !== s.kolom || oud.niveau !== s.niveau || oud.relief !== s.relief || oud.ramp !== s.ramp || oud.claims !== s.claims) this.kleur(eerste ? 0 : 800);
    if (eerste || ander || oud.relief !== s.relief || oud.claims !== s.claims) this.kijk(eerste ? 0 : 1100);
    if (d.lagen) this.haal(d.lagen);
    this.losknop();
    if (this.opDag && (eerste || oud.dag !== s.dag || (s.dag && ander))) this.speel(oud.dag);
    this.L.vraag();
  }

  /** Begint, vervolgt of stopt het afspelen van een dag. Het spel tekent dan de blokken, de bogen en de klok in plaats van het cijfer. */
  async speel(vorige) {
    const { dag } = this.s, beurt = ++this.beurt, knop = $('.dagknop', this.el);
    this.el.classList.toggle('nacht', !!dag); knop.setAttribute('aria-pressed', !!dag);
    zet(knop, dag ? html`${icoon('sluit')} Stop met afspelen` : html`${icoon('speel')} Speel een dag af`);
    if (!dag) { this.spel?.weg(); this.spel = null; if (vorige) { this.kleur(800); this.kijk(1100); } return; }
    try {
      const spel = this.spel || await import('./dagspel.js').then(x => x.Dagspel.maak(this, $('.dagspel', this.el)));
      if (beurt !== this.beurt) return;
      this.spel = spel; this.L.lijnKleur = [1, 1, 1]; this.L.lijnSterk = .13;
      spel.toon(dag, this.s.gebied); this.kijk(1300); this.L.vraag();
      $('.ls', this.el).setAttribute('aria-label', `Kaart van ${this.m.gebieden[this.s.gebied].naam}: per uur welke buurt stroom over heeft en welke buurt stroom nodig heeft. Het paneel op de kaart noemt de cijfers.`);
    } catch (e) { console.error(e); if (beurt === this.beurt) this.opDag(null); }
  }

  /** Gebied (rijnummer) waar buurt b op het gekozen niveau bij hoort. */
  cel(b) {
    let i = this.m.eerste + b;
    if (this.s.dag) return i;
    if (this.s.niveau === 'gemeente') return this.m.gemeenteVan(i);
    return this.s.niveau === 'wijk' ? this.m.gebieden[i].ouder : i;
  }

  kleur(duur) {
    if (this.s.dag) return;
    if (this.s.claims) return this.rustig(duur);
    const { m, s } = this, n = m.aantal, kl = new Float32Array(n * 3), ho = new Float32Array(n), k = m.kolommen[s.kolom], leden = new Set(m.gebieden[s.gebied].leden), heel = leden.size === n;
    const cel = [...Array(n).keys()].map(b => this.cel(b)), v = cel.map(i => m.waarde(s.kolom, i)), leeg = LEEG(), vaag = donker() ? .62 : .6;
    let kies;
    if (k.klassen) { const kleuren = (s.kolom.startsWith('pbl') ? OPTIE : STATUS).map(uitCss); kies = x => kleuren[x]; this.leg = { soort: 'klassen', kleuren, namen: k.klassen }; }
    else {
      // De klassen gelden voor heel Drenthe, zodat een kleur overal hetzelfde betekent.
      const uniek = [...new Set(cel)].map(i => m.waarde(s.kolom, i)), q = klassen(uniek), ramp = schaal(s.ramp || 'vraag'), nul = NUL();
      kies = x => { const c = q.klasse(x); return c === -1 ? nul : ramp[c]; };
      this.leg = { soort: 'schaal', q, ramp, nul, leeg: uniek.includes(null) };
    }
    const ruim = m.vak(s.gebied), maat = Math.max(ruim[2] - ruim[0], ruim[3] - ruim[1]) / 5000;
    const hoog = v.filter((x, b) => x != null && (heel || leden.has(b))).sort((a, b) => a - b), top = hoog[Math.floor(hoog.length * .995)] || hoog.at(-1) || 1;
    for (let b = 0; b < n; b++) {
      const c = v[b] == null ? leeg : kies(v[b]), binnen = heel || leden.has(b);
      kl.set(binnen ? c : meng(c, donker() ? [.1, .06, .13] : [.93, .92, .945], vaag), b * 3);
      ho[b] = s.relief && binnen && v[b] != null && !k.klassen ? .002 + Math.min(1.15, v[b] / top) * maat * .16 : .001;
    }
    this.L.lijnKleur = donker() ? [1, 1, 1] : [.2, .1, .26]; this.L.lijnSterk = donker() ? .12 : .14;
    this.L.zet(kl, ho, duur, .3);
    $('[data-doe=reliëf]', this.el).setAttribute('aria-pressed', !!s.relief); $('[data-doe=reliëf]', this.el).hidden = !!k.klassen;
    $('.ls', this.el).setAttribute('aria-label', `Kaart van ${m.gebieden[s.gebied].naam}: ${k.naam}, per ${s.niveau}. De lijst naast de kaart geeft dezelfde cijfers.`);
    this.legenda();
  }

  /** Ondergrond voor de ruimteclaims: één rustige tint, het gekozen gebied iets helderder dan de rest. */
  rustig(duur) {
    const { m, s } = this, n = m.aantal, kl = new Float32Array(n * 3), leden = new Set(m.gebieden[s.gebied].leden), land = ondergrond(donker()), rest = donker() ? [.115, .07, .142] : [.945, .937, .958];
    for (let b = 0; b < n; b++) kl.set(leden.has(b) ? land : rest, b * 3);
    this.L.lijnKleur = donker() ? [1, 1, 1] : [.2, .1, .26]; this.L.lijnSterk = .045;
    this.L.zet(kl, new Float32Array(n).fill(.001), duur, .3);
    $('[data-doe=reliëf]', this.el).hidden = true;
    $('.ls', this.el).setAttribute('aria-label', `Kaart van ${m.gebieden[s.gebied].naam} met alle ruimteclaims: wonen, werken, energie, water en bodem, natuur, landschap en erfgoed, spoor, vliegveld en defensie. De lijst naast de kaart noemt ze ook.`);
    this.legenda();
  }
  async haalClaims() {
    if (this.claims) return;
    try { this.claimdata ??= laadClaims(); const d = await this.claimdata; this.claims ??= new Ruimteclaims(this.L, d, this.soorten); this.claims.zaak = this.nuZaak || null; this.L.vraag(); } catch (e) { console.error(e); this.claimdata = null; }
  }

  kijk(duur) {
    const { b, h } = this.L, smal = b < 640;
    this.breed = b; this.hoog = h;
    // Op een telefoon en in een dossier staat de legenda onder de kaart; anders houdt het gebied er ruimte voor vrij.
    if (this.spel) {
      const paneel = $('.dagspel', this.el), los = getComputedStyle(paneel).position === 'absolute';
      this.L.uitsnede = { l: smal ? 10 : 30, r: smal ? 10 : 60, o: los ? paneel.offsetHeight + (this.el.classList.contains('vol') ? 24 : 60) : 20, b: smal ? 44 : 34 };
      this.L.naarVak(this.spel.hoeken, duur, { kantel: .84, draai: -.16 });
      return;
    }
    const erop = getComputedStyle($('.legenda', this.el)).position === 'absolute';
    this.L.uitsnede = { l: 20, r: smal ? 20 : 64, o: !erop ? 16 : this.s.claims ? $('.legenda', this.el).offsetHeight + 62 : smal ? 190 : 130, b: smal || !erop ? 16 : 40 };
    this.L.naarVak(this.s.vak || this.m.vak(this.s.gebied), duur, this.s.relief ? { kantel: .82, draai: -.16 } : { kantel: 0, draai: 0 });
  }

  legenda() {
    if (this.s.dag) return;               // het klokpaneel vervangt de legenda
    this.el.classList.toggle('claims', !!this.s.claims);
    const { m, s, leg } = this, k = m.kolommen[s.kolom], kan = this.niveaus(s.kolom, s.gebied), g = $('.legenda', this.el);
    const kop = html`<b>${k.naam}${k.eenheid && !leg?.namen ? html` <span>${k.eenheid}</span>` : ''}</b>`;
    const lagen = (s.lagen || []).filter(l => LAAG[l]);
    const lagenleg = lagen.length ? html`<ul class="lagenleg">${lagen.map(l => html`<li>${teken(l)}<span>${LAAG[l].naam}${LAAG[l].noot ? html`<small>${LAAG[l].noot}</small>` : ''}</span></li>`)}</ul>` : '';
    if (s.claims) { zet(g, html`${claimlegenda(this.nuZaak ? null : this.soorten, this.nuZaak, lagen.some(l => LAAG[l].bron === 'osm'))}${lagenleg}`); return; }
    let vulling;
    if (leg.soort === 'klassen') vulling = html`<ul>${leg.namen.map((x, i) => html`<li><i style="background:${css(leg.kleuren[i])}"></i>${x}</li>`)}</ul>`;
    else {
      const { q, ramp } = leg, d = m.kolommen[s.kolom].d, f = v => nl(v, v && Math.abs(v) < 10 && d ? Math.min(d, Math.abs(v) < 1 ? 2 : 1) : 0), n = q.grenzen.length + 1;
      vulling = html`<div class="trap">${q.min === q.max && !q.grenzen.length ? '' : Array.from({ length: n }, (_, i) => html`<i style="background:${css(ramp[q.stap(i)])}"></i>`)}</div>
        <div class="trapmaat" style="--n:${n}">${q.grenzen.map((v, i) => html`<span style="left:${(i + 1) / n * 100}%">${f(v)}</span>`)}</div>
        ${q.metNul || leg.leeg ? html`<ul class="naast">${q.metNul ? html`<li><i style="background:${css(leg.nul)}"></i>geen</li>` : ''}${leg.leeg ? html`<li><i style="background:${css(LEEG())}"></i>niet bekend</li>` : ''}</ul>` : ''}`;
    }
    zet(g, html`${kop}${vulling}${lagen.length ? html`${lagenleg}${lagen.some(l => LAAG[l].bron === 'osm') ? html`<p class="klein"><a href="#bronnen?b=osm">© OpenStreetMap-bijdragers</a></p>` : ''}` : ''}
      ${kan.length > 1 ? html`<div class="niveaus" role="group" aria-label="Niveau op de kaart">${kan.map(n => html`<button type="button" data-niveau="${n}" aria-pressed="${n === s.niveau}">${NIVEAU[n]}</button>`)}</div>` : k.niveau === 'gemeente' ? html`<p class="klein">Alleen per gemeente bekend</p>` : ''}`);
  }

  /** Haalt de bestanden van de gekozen lagen op; een laag die niet laadt, wordt overgeslagen. */
  haal(lagen) {
    for (const l of lagen) if (LAAG[l] && !this.data.has(l)) { this.data.set(l, null); LAAG[l].haal().then(d => { this.data.set(l, d); this.L.vraag(); }).catch(() => this.data.delete(l)); }
    this.legenda();
  }

  teken(c) {
    const { L, m, s } = this;
    if (s.gebied == null) return;
    const nacht = donker() || s.dag, p = (x, y, z = 0) => L.punt(x, y, z), inkt = nacht ? '#f4eff7' : '#21142a', hal = nacht ? '#130a18' : '#f3f0f6';
    const omlijn = (i, kleur, dik, z = 0) => { const r = m.rand(i); c.beginPath(); for (let a = 0; a < r.length; a += 4) { c.moveTo(...p(r[a], r[a + 1], z)); c.lineTo(...p(r[a + 2], r[a + 3], z)); } c.strokeStyle = kleur; c.lineWidth = dik; c.lineCap = 'round'; c.stroke(); };
    const soort = m.gebieden[s.gebied].soort;
    if (!s.relief && !s.dag && (soort === 'provincie' || soort === 'cluster')) for (const g of m.gemeenten) omlijn(g, donker() ? '#ffffff59' : '#21142a59', 1);
    if (s.gebied) omlijn(s.gebied, s.dag ? '#ffffffb0' : inkt, s.dag ? 1.5 : 2.5);
    const claims = s.claims && !s.dag && this.claims;
    if (claims) { c.save(); claims.teken(c, p); c.restore(); }
    if (s.licht) for (const [kleur, dik] of [[hal, 7], [inkt, 3.5]]) vlak(c, p, s.licht, null, kleur, dik);       // het vlak waar de pagina over gaat
    if (s.plekken) {                                                                                                  // de plekken bij een punt uit 'Wat valt op'
      const dicht = s.plekken.map(i => [i, p(m.gebieden[i].x, m.gebieden[i].y)]);
      for (const [i] of dicht) for (const b of m.gebieden[i].leden) vlak(c, p, m.kaart.ringen[b], kl('--accent', .34), null);
      for (const [i] of dicht) { omlijn(i, hal, 6); omlijn(i, kl('--accent'), 3); }
    }
    for (const l of opVolgorde(s.lagen || [])) { const d = this.data.get(l); if (d) { c.save(); LAAG[l].toon(c, p, d, L); c.restore(); } }
    this.spel?.teken(c, this.t);
    if (this.hang >= 0) omlijn(this.hang, inkt, 2, L.nu[m.gebieden[this.hang].leden[0] * 4 + 3]);
    // Namen: één niveau onder het gekozen gebied, grootste eerst, zonder overlap. Een gemeentenaam mag daarvoor verder opschuiven dan een wijknaam.
    const kind = soort === 'buurt' ? m.gebieden[m.gebieden[s.gebied].ouder].kinderen : m.onder(s.gebied);
    const geweest = (s.lagen || []).flatMap(l => this.data.get(l) && LAAG[l].vakken?.(this.data.get(l), p, L) || []).concat(claims ? claims.vakken : []);       // tekens waar geen naam overheen mag
    const schuif = soort === 'provincie' || soort === 'cluster' || geweest.length ? [0, 9, -9, 17, -17, 25, -25] : [0, 7, -7];
    c.font = `600 ${L.b < 480 ? 12 : 13}px Archivo, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    for (const i of [...(s.plekken || []).slice(0, 14), ...kind.filter(i => !s.plekken?.includes(i))].sort((a, b) => (s.plekken?.includes(b) || 0) - (s.plekken?.includes(a) || 0) || (b === s.gebied) - (a === s.gebied) || (m.waarde('inw', b) || 0) - (m.waarde('inw', a) || 0)).slice(0, s.dag && soort !== 'provincie' ? 9 : 99)) {   // bij het afspelen minder namen, zodat de bogen vrij blijven
      const g = m.gebieden[i], [x, y0] = p(g.x, g.y, s.relief || s.dag ? L.nu[(g.leden[0]) * 4 + 3] * (g.leden.length > 1 ? 0 : 1) : 0), b = c.measureText(g.naam).width / 2 + 4;
      if (x < b || x > L.b - b) continue;
      const y = schuif.map(d => y0 + d).find(y => y > 12 && y < L.h - 12 && !geweest.some(q => x - b < q[2] && x + b > q[0] && y - 9 < q[3] && y + 9 > q[1]));
      if (y === undefined) continue;
      geweest.push([x - b, y - 9, x + b, y + 9]); c.strokeStyle = hal; c.lineWidth = 4; c.strokeText(g.naam, x, y); c.fillStyle = inkt; c.fillText(g.naam, x, y);
    }
    c.textAlign = 'start';
  }

  wijs(b, p) {
    const i = b < 0 || !p ? -1 : this.cel(b), { m, s } = this;
    let tekst = null;
    const claims = s.claims && !s.dag && this.claims;
    const raak = !p ? [] : [...claims ? claims.raak(p, this.L.terug(...p), (x, y) => this.L.punt(x, y)) : [], ...opVolgorde(s.lagen || []).reverse().map(l => this.data.get(l) && LAAG[l].raak?.(this.data.get(l), (x, y) => this.L.punt(x, y), p, this.L.terug(...p)))].filter(Boolean);
    const top = claims?.gekozen && raak.length ? claims.onder(p, this.L.terug(...p), (x, y) => this.L.punt(x, y))[0] : null;
    if (top && top.type === claims.gekozen.type && top.naam === claims.gekozen.naam) { this.tip.hidden = true; return; }          // de uitleg staat al open
    if (raak.length) tekst = html`${raak.slice(0, claims ? 5 : 3).map(t => html`<div>${t}</div>`)}`;
    if (!tekst && i >= 0) { const g = m.gebieden[i], gem = m.gemeenteVan(i); tekst = html`<b>${g.naam}</b>${gem !== i ? html`<br><span>${m.gebieden[gem].naam}</span>` : ''}${claims ? '' : html`<br>${this.spel ? this.spel.uitleg(b) : m.tekst(s.kolom, m.waarde(s.kolom, i))}`}`; }
    $('.ls', this.el).classList.toggle('wijst', i >= 0);
    this.tip.hidden = !tekst;
    if (tekst) { zet(this.tip, tekst); const w = this.tip.offsetWidth, h = this.tip.offsetHeight; this.tip.style.transform = `translate(${Math.min(this.L.b - w - 10, Math.max(10, p[0] + 16))}px,${p[1] - h - 14 < 8 ? p[1] + 18 : p[1] - h - 14}px)`; }
    if (i !== this.hang) { this.hang = i; this.L.vraag(); }
  }

  /** Klik: één niveau dieper als je binnen het gekozen gebied klikt, anders naar het buurgebied op hetzelfde niveau. Op een ruimteclaim: de uitleg. */
  klik(b, p) {
    const claims = this.s.claims && !this.s.dag && this.claims, open = claims?.gekozen, items = claims ? claims.onder(p, this.L.terug(...p), (x, y) => this.L.punt(x, y)) : [];
    if (claims && (items.length || open)) { this.tip.hidden = true; this.kies(items[0] || null); this.opClaim?.(items, b, p); return; }
    if (b < 0) return;
    const doel = this.doel(b);
    this.tip.hidden = true; this.hang = -1;
    if (doel !== this.s.gebied) this.opGebied(doel);
  }
  /** Het gebied waar een klik op buurt b heen gaat. */
  doel(b) {
    const { m, s } = this, pad = m.pad(m.eerste + b);
    let i = s.gebied;
    while (!pad.includes(i)) i = m.gebieden[i].ouder;
    const k = pad.indexOf(i), doel = pad[Math.min(pad.length - 1, k + 1)];
    return m.gebieden[doel].soort === 'cluster' ? pad[k + 2] : doel;
  }
  /** Zet een rand om de gekozen claim; een opgave licht op zoals wanneer hij in de lijst openstaat. */
  kies(item) { if (this.claims) this.claims.gekozen = item; uitgelicht.id = item?.type === 'opgave' ? item.d.o.id : null; this.losknop(); this.L.vraag(); }

  /** Toont alleen de plannen en gebieden van één situatie (inhoud/belangen.js), of alles met null. */
  zaak(z) {
    this.nuZaak = z; if (this.claims) this.claims.zaak = z || null;
    if (this.s.claims) this.legenda();
    this.losknop(); this.L.vraag();
  }
  /** Laat alles los wat de kaart nu beperkt: de gekozen claim, de situatie en de soorten die uit staan. */
  los() { for (const x of SOORTEN) this.soorten.add(x.id); this.kies(null); this.opLos?.(); this.legenda(); this.losknop(); }
  losknop() {
    const k = $('.losknop', this.el), aan = !!this.s.claims && !this.s.dag && (this.nuZaak || this.claims?.gekozen || uitgelicht.id || this.soorten.size < SOORTEN.length);
    k.hidden = !aan; if (aan) zet(k, html`${icoon('sluit')} Toon alles weer`);
  }
}
