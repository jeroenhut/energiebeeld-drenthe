/**
 * Een dag afspelen op de verkenkaart: per uur welke buurt stroom over heeft, welke buurt stroom nodig heeft, en wat er van buurt
 * naar buurt kan. Werkt voor elk gebied, van heel Drenthe tot één buurt, en voor vijf dagen (zie DAGEN in kern/samen.js).
 */
import { html, zet, $, nl, datum, hoofdletter } from '../kern/basis.js';
import { json } from '../kern/data.js';
import { Samen, DAGEN, tussen } from '../kern/samen.js';
import { bogen } from './bogen.js';
import { Klok, klokTijd } from './klok.js';
import { NACHT, KLEUR, overKleur } from './nacht.js';
import { Wind } from './wind.js';

const BEGIN = { zomer: 28, winter: 30, zonwind: 18, lente: 28, koud: 24 };        // kwartier waarop het afspelen start
const BUITEN = [.115, .068, .148];
const rustig = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mix = (a, b, t) => a + (b - a) * t;

export class Dagspel {
  static async maak(kaart, el) { return new Dagspel(kaart, el, ...await Promise.all([Samen.maak(kaart.m), json('wind'), json('lagen/opwek')])); }

  constructor(kaart, el, samen, wind, opwek) {
    Object.assign(this, { kaart, el, samen, wind, m: kaart.m, L: kaart.L, vorig: 0 });
    zet(el, html`<p class="dagspel-kop"></p><div data-klok></div><p class="klein dagspel-uitleg"></p>`);
    this.klok = new Klok($('[data-klok]', el), { bijTijd: (kwart, duur) => this.tijd(kwart, duur), bijKeuze: id => kaart.opDag(id) });
    this.W = new Wind(this.L, opwek.molens); this.W.kleur = [.93, .9, .96];
    this.kl = new Float32Array(this.m.aantal * 3); this.ho = new Float32Array(this.m.aantal);
  }

  /** Toont een dag voor een gebied. Loopt de klok al, dan gaat hij door op hetzelfde tijdstip. */
  toon(dag, gebied) {
    const eerste = !this.dag, andereDag = dag !== this.dag, g = this.m.gebieden[gebied], D = DAGEN[dag], { klok, samen } = this, liep = klok.loopt;
    this.dag = dag; this.gebied = gebied; this.leden = new Set(g.leden); this.el.hidden = false;
    const uren = Array.from({ length: 24 }, (_, u) => samen.som(dag, u, this.leden)), kwart = f => Array.from({ length: 96 }, (_, i) => { const [a, b, t] = tussen(i + .5); return mix(f(uren[a]), f(uren[b]), t); });
    this.uren = uren; this.som = uren.reduce((s, x) => s + x.onderling + x.erin + x.eruit, 0);
    // De hoogste waarde binnen het gebied bepaalt hoe hoog een blok is, zodat ook een kleine gemeente goed te zien is.
    this.top = Math.max(1e-6, ...Array.from({ length: 24 }, (_, u) => { const v = samen.uur(dag, u); return g.leden.reduce((x, i) => Math.max(x, Math.abs(v[i])), 0); }));
    // De dikste boog hoort bij een van de grootste stromen van buurt naar buurt; één uitschieter of een windpark maakt de rest niet dun.
    const mw = Array.from({ length: 24 }, (_, u) => [...samen.stromen(dag, u).values()].filter(s => s.soort === 'zon' && this.raakt(s)).map(s => s.mw)).flat().sort((a, b) => b - a);
    this.boogtop = Math.max(.02, mw[Math.min(mw.length - 1, 20)] || 0);
    this.hoeken = this.omvang();
    this.W.groeiDoel = D.datum ? Math.min(1, this.maat * .9) : 0;
    zet($('.dagspel-kop', this.el), html`<b>Stroom van buurt naar buurt</b> <span>${g.naam}, ${D.datum ? datum(D.datum) : D.naam.toLowerCase()}</span>`);
    zet($('.dagspel-uitleg', this.el), html`Goud blok: stroom over. Paars blok: stroom nodig. ${hoofdletter(D.lang)}, berekend uit gemeten cijfers per buurt.${dag === samen.wind.dag ? ' De twee grote windparken in het oosten zijn erbij gerekend.' : ''}`);
    if (eerste) klok.keuzes(Object.entries(DAGEN).map(([id, d]) => [id, d.naam]), dag); else klok.kies(dag);
    klok.grafiek([{ naam: 'over', kleur: KLEUR.goud, vol: .75, v: kwart(x => x.over) }, ...dag === samen.wind.dag && uren.some(x => x.wind) ? [{ naam: 'windstroom', kleur: KLEUR.blauw, v: kwart(x => x.wind) }] : []], { naam: 'nodig', kleur: KLEUR.paars, v: kwart(x => x.nodig) });
    klok.stel({ duur: 24000 });
    if (eerste || andereDag) { klok.op(eerste || !liep ? BEGIN[dag] : klok.q, 900); klok.speel(klok.q); } else { klok.op(klok.q, 900); if (liep) klok.speel(klok.q); }
  }
  raakt(s) { return this.leden.has(s.naar) || (s.soort === 'zon' && this.leden.has(s.van)); }

  /** Het deel van de kaart dat in beeld moet: het gebied zelf en de buurten waar het de meeste stroom mee ruilt. */
  omvang() {
    const vak = this.m.vak(this.gebied).slice(), per = new Map();
    for (let u = 0; u < 24; u++) for (const s of this.samen.stromen(this.dag, u).values()) if (s.soort === 'zon' && this.raakt(s)) for (const i of [s.van, s.naar]) if (!this.leden.has(i)) per.set(i, (per.get(i) || 0) + s.mw);
    let nog = .9 * [...per.values()].reduce((a, b) => a + b, 0);
    for (const [i, mw] of [...per].sort((a, b) => b[1] - a[1])) { if (nog <= 0) break; nog -= mw; const [x, y] = this.samen.plek[i]; vak[0] = Math.min(vak[0], x); vak[1] = Math.min(vak[1], y); vak[2] = Math.max(vak[2], x); vak[3] = Math.max(vak[3], y); }
    this.maat = Math.max(vak[2] - vak[0], vak[3] - vak[1]) / 5000;
    return vak;
  }

  tijd(kwart, duur) {
    const { m, samen, klok, dag, leden, kl, ho } = this, v = this.nu = samen.netto(dag, kwart), hoogte = Math.min(.52, .2 * this.maat + .012);
    for (let i = 0; i < m.aantal; i++) {
      const binnen = leden.has(i), [h, k, t] = overKleur(v[i], this.top, hoogte), grond = binnen ? NACHT.grond : BUITEN;
      ho[i] = binnen ? h : .002; for (let c = 0; c < 3; c++) kl[i * 3 + c] = mix(grond[c], k[c], binnen ? t : t * .3);
    }
    this.L.zet(kl, ho, duur, .3);
    this.lijst = samen.nu(dag, kwart, leden).slice(0, this.L.b < 640 ? 90 : 170);
    const [a, b, f] = tussen(kwart), nu = k => mix(this.uren[a][k], this.uren[b][k], f), mw = nu('onderling') + nu('erin') + nu('eruit');
    const D = DAGEN[dag], getal = x => nl(x, x < 10 ? 1 : 0);
    klok.schrijf('getal', getal(mw)); klok.schrijf('soort', 'MW van buurt naar buurt');
    klok.schrijf('tijd', klokTijd(kwart)); klok.schrijf('weer', `${getal(this.som)} MWh per dag`);
    klok.spreek(`${klokTijd(kwart)}, ${getal(mw)} megawatt van buurt naar buurt, ${getal(nu('nodig'))} megawatt nodig, ${getal(nu('over'))} megawatt over`);
    if (D.datum) { const w = this.wind.dagen[Object.keys(this.wind.dagen).find(k => this.wind.dagen[k].datum === D.datum)], u = Math.floor(kwart / 4) % 24; this.W.ms = w.ms[u]; this.W.graden = w.ri[u]; }
  }

  uitleg(b) {
    const v = this.nu[b], heeft = this.m.waarde('af', this.m.eerste + b) != null;
    return heeft ? `${nl(Math.abs(v), Math.abs(v) < 1 ? 2 : 1)} MW ${v > 0 ? 'nodig' : 'over'} om ${klokTijd(this.klok.q)}` : 'geen meting';
  }

  /** Eén beeld verder, aangeroepen door het landschap. */
  stap(t) {
    const dt = Math.min(.08, this.vorig ? (t - this.vorig) / 1000 : 0); this.vorig = t;
    const loopt = this.klok.stap(t), waait = this.W.stap(dt, rustig);
    return loopt || waait || !rustig ? 'rustig' : false;
  }

  teken(c, t) {
    const { L, samen, W } = this, park = samen.wind.parken, bij = i => [...samen.plek[i], L.nu[i * 4 + 3]];
    const lijst = this.lijst.map(s => ({ ...s, van: s.soort === 'wind' ? W.as(park[s.van][3][s.nr * 7 % park[s.van][3].length]) : bij(s.van), naar: bij(s.naar) }));
    bogen(c, L, lijst, t, { hoogste: this.boogtop, stil: rustig, hoog: Math.min(1, .2 + this.maat * .5) });
  }

  weg() { this.klok.stop(); this.el.hidden = true; this.dag = null; this.W.groeiDoel = this.W.groei = 0; }
}
