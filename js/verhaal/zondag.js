/** De kaart bij het voorbeeld van Coevorden: zonneparken, een bedrijventerrein en het station, van zonsopkomst tot diep in de nacht. */
import { $$, nl, datum } from '../kern/basis.js';
import { bogen } from '../kaart/bogen.js';
import { Klok, klokTijd } from '../kaart/klok.js';
import { NACHT, KLEUR, overKleur } from '../kaart/nacht.js';
import { draaibaar, hoofdstukken, ruimte, schrijfNamen, smalBeeld } from './toneel.js';
import { zonnestand } from './weer.js';

const rustig = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mix = (a, b, t) => a + (b - a) * t, klem = x => Math.max(0, Math.min(1, x));
const VAK = [5720, 9060, 6640, 9860];                    // de omgeving van Coevorden, in kaartcoördinaten
const OVERDAG = [.43, .35, .5], ERBUITEN = [.115, .068, .148];
const BUITEN = '#8d7f9b';                                // stroom die via het station van buiten komt

/** De twee dagen met hun reeksen per kwartier. Alle getallen zijn MW. */
export class Zondag {
  constructor(d) {
    Object.assign(this, d); this.park = new Set(d.parken);
    this.per = Object.fromEntries(Object.entries(d.dagen).map(([id, dag]) => [id, this.reeksen(dag)]));
  }
  reeksen({ datum, netto, stromen }) {
    const { park, terrein } = this, optel = f => { const uit = new Float32Array(96); for (const [van, naar, mw] of stromen) if (f(van, naar)) mw.forEach((v, i) => { uit[i] += v; }); return uit; };
    const nodig = Float32Array.from(netto[terrein], v => Math.max(0, v)), zon = optel((a, b) => b === terrein && park.has(a)), buren = optel((a, b) => b === terrein && a !== 'net' && !park.has(a));
    return {
      datum, netto, stromen, nodig, zon, buren, buiten: nodig.map((v, i) => Math.max(0, v - zon[i] - buren[i])),
      over: Float32Array.from({ length: 96 }, (_, i) => this.parken.reduce((s, p) => s + Math.max(0, -netto[p][i]), 0)),
      weg: optel((a, b) => park.has(a) && b === 'net'), gebied: Float32Array.from({ length: 96 }, (_, i) => this.leden.reduce((s, b) => s + netto[b][i], 0)),
    };
  }
}
export const mwh = reeks => reeks.reduce((a, b) => a + b, 0) / 4;
/** Waarde op een kwartier van de dag, vloeiend ertussen. */
const op = (reeks, kwart) => { const a = Math.floor(kwart) % 96; return mix(reeks[a], reeks[(a + 1) % 96], kwart - Math.floor(kwart)); };
/** Hoe hoog de zon staat; zonnestand rekent met zomertijd, in de winter is het een uur vroeger. */
const zonOp = (dag, kwart) => zonnestand(dag, kwart / 4 + (/-(0[4-9]|10)-/.test(dag) ? 0 : 1));

/**
 * @param {HTMLElement} verhaal
 * @param {{ L, m, z:Zondag, osm, terreinen, station:number[], knoop:number[], stappen:{dag:string, kwart:number}[] }} w
 */
export function zondag(verhaal, { L, m, z, osm, terreinen, station, knoop, stappen }) {
  const n = m.aantal, kl = new Float32Array(n * 3), ho = new Float32Array(n), paneel = verhaal.querySelector('[data-klok]'), lid = new Set(z.leden);
  const binnen = ([x, y]) => x > VAK[0] - 300 && x < VAK[2] + 300 && y > VAK[1] - 300 && y < VAK[3] + 300;
  // Elk zonnepark en elk bedrijventerrein ligt boven op het blok van zijn buurt.
  const vorm = (naam, ringen) => { const p = ringen[0], k = p.length / 2, x = p.reduce((s, v, i) => s + (i % 2 ? 0 : v), 0) / k, y = p.reduce((s, v, i) => s + (i % 2 ? v : 0), 0) / k; return { naam, ringen, x, y, b: L.buurtOp(x, y) }; };
  const parken = osm.zonneparken.map(p => vorm(p[0], p[2])).filter(p => p.b >= 0 && z.park.has(p.b)), werk = terreinen.map(t => vorm(t[0], t[7])).filter(t => t.b === z.terrein);
  const lijnen = osm.lijnen.filter(l => l[0] === 110).flatMap(l => l[2]).filter(r => { for (let i = 0; i < r.length; i += 2) if (binnen([r[i], r[i + 1]])) return true; return false; });
  const midden = l => [l.reduce((s, p) => s + p.x, 0) / l.length, l.reduce((s, p) => s + p.y, 0) / l.length];
  const parkplek = midden(parken), werkplek = midden(werk);
  const hoogste = Math.max(...z.leden.flatMap(b => Object.values(z.per).map(d => Math.max(...d.netto[b].map(Math.abs)))));
  const thuis = L.buurtOp(...station), opStation = () => [station[0], station[1], L.nu[thuis * 4 + 3] + .002];       // ook het station ligt op het blok van zijn buurt
  let dag = null, d = null, nu = [], tik = null, gezien = 0, breed = L.b;

  /* ---------- klok ---------- */
  const klok = new Klok(paneel, { bijTijd: tijd, bijKeuze: id => { kies(id); klok.speel(klok.q); } });
  function kies(id) {
    if (id === dag) return;
    dag = id; d = z.per[id];
    klok.kies(id);
    klok.grafiek([{ kleur: KLEUR.goud, vol: .9, v: d.zon }, { kleur: '#f2d68f', vol: .8, v: d.buren }, { kleur: BUITEN, vol: .9, v: d.buiten }]);
  }
  function tijd(kwart, duur) {
    const [, , hoogte] = zonOp(d.datum, kwart), licht = klem(hoogte * 3.2 + .12), v = [op(d.zon, kwart), op(d.buren, kwart), op(d.buiten, kwart)], nodig = v[0] + v[1] + v[2];
    for (let i = 0; i < n; i++) {
      const in_ = lid.has(i), [h, k, t] = in_ ? overKleur(op(d.netto[i], kwart), hoogste, .046) : [.002, ERBUITEN, 0];
      ho[i] = h; for (let c = 0; c < 3; c++) kl[i * 3 + c] = mix(in_ ? mix(NACHT.grond[c], OVERDAG[c], licht) : mix(ERBUITEN[c], NACHT.grond[c], licht), k[c], t);
    }
    L.zet(kl, ho, duur, .2);
    nu = d.stromen.map(([van, naar, mw], nr) => ({ van, naar, nr, mw: op(mw, kwart) })).filter(s => s.mw >= (smalBeeld(L) ? .12 : .05));
    klok.schrijf('getal', nl(nodig, 1)); klok.schrijf('soort', 'MW nodig op het bedrijventerrein');
    klok.delen([{ naam: 'zonneparken', kleur: KLEUR.goud, v: v[0] }, { naam: 'andere buurten', kleur: '#f2d68f', v: v[1] }, { naam: 'van buiten', kleur: BUITEN, v: v[2] }], 'MW', 1);
    klok.schrijf('tijd', klokTijd(kwart)); klok.schrijf('weer', `${datum(d.datum).replace(/ \d{4}$/, '')}, zon ${hoogte > 0 ? 'op' : 'onder'}`);
    klok.spreek(`${klokTijd(kwart)}, ${nl(nodig, 1)} megawatt nodig, waarvan ${nl(v[2], 1)} van buiten`);
  }
  klok.keuzes([['zomer', 'Zomerdag'], ['winter', 'Winterdag']], 'zomer'); klok.stel({ duur: 32000 }); kies('zomer');

  /* ---------- over de kaart heen ---------- */
  const veelhoek = (c, { ringen, b }) => { const h = L.nu[b * 4 + 3] + .001; c.beginPath(); for (const r of ringen) { for (let i = 0; i < r.length; i += 2) { const p = L.punt(r[i], r[i + 1], h); i ? c.lineTo(...p) : c.moveTo(...p); } c.closePath(); } };
  /** Waar een stroom begint of eindigt: de zonneparken om de beurt, het bedrijventerrein, het station of het midden van een buurt. */
  function plek(wie, nr) {
    if (wie === 'net') return opStation();
    const eigen = z.park.has(wie) ? parken.filter(p => p.b === wie) : wie === z.terrein ? werk : [], p = eigen[nr % eigen.length] || m.buurt(wie);
    return [p.x, p.y, L.nu[wie * 4 + 3]];
  }
  const soort = ({ van, naar }) => van === 'net' ? 'in' : naar === 'net' ? 'zon-uit' : 'zon';
  L.tekenLagen = c => {
    if (!d) return;
    const kracht = klem(op(d.over, klok.q) / 40), saldo = op(d.gebied, klok.q);
    c.save(); c.lineJoin = 'round';
    c.strokeStyle = 'rgba(236,228,242,.4)'; c.lineWidth = 1.2;
    for (const r of lijnen) { c.beginPath(); for (let i = 0; i < r.length; i += 2) { const p = L.punt(r[i], r[i + 1], .006); i ? c.lineTo(...p) : c.moveTo(...p); } c.stroke(); }
    for (const p of parken) { veelhoek(c, p); c.fillStyle = `rgba(255,208,92,${.16 + .74 * kracht ** .6})`; c.fill('evenodd'); c.strokeStyle = `rgba(255,232,170,${.45 + .5 * kracht})`; c.lineWidth = 1; c.stroke(); }
    for (const p of werk) { veelhoek(c, p); c.fillStyle = 'rgba(200,176,255,.2)'; c.fill('evenodd'); c.strokeStyle = 'rgba(226,212,255,.95)'; c.lineWidth = 1.4; c.stroke(); }
    c.restore();
    const lijst = nu.map(s => ({ ...s, soort: soort(s), van: plek(s.van, s.nr), naar: plek(s.naar, s.nr) }));
    const ver = [knoop[0], knoop[1], .004];
    if (Math.abs(saldo) > .1) lijst.push(saldo > 0 ? { soort: 'in', nr: 3, mw: saldo, van: ver, naar: opStation() } : { soort: 'zon-uit', nr: 3, mw: -saldo, van: opStation(), naar: ver });
    bogen(c, L, lijst, gezien, { hoogste: 16, stil: rustig, hoog: .3, dik: 1.25 });
    const mw = v => `${nl(v, v < 10 ? 1 : 0)} MW`, som = op(d.over, klok.q);
    schrijfNamen(c, L, tik ? [tik] : [
      { x: parkplek[0], y: parken.reduce((t, p) => Math.max(t, p.y), 0), z: L.nu[z.parken[0] * 4 + 3], t: 'Zonneparken', s: som > .05 ? `${mw(som)} over` : 'geen zon', onder: true, links: smalBeeld(L) },
      { x: werkplek[0], y: werkplek[1], z: L.nu[z.terrein * 4 + 3], t: 'ROC en Europark', s: `${mw(op(d.nodig, klok.q))} nodig`, onder: true },
      { x: station[0], y: station[1], z: opStation()[2], kern: true, t: 'Station Coevorden', s: Math.abs(saldo) < .1 ? 'in evenwicht' : `${mw(Math.abs(saldo))} ${saldo > 0 ? 'van buiten' : 'naar buiten'}` },
    ]);
  };
  L.perBeeld = t => {
    if (t - gezien < 30) return 'rustig';
    gezien = t; const door = klok.stap(t), [x, y, h] = zonOp(d.datum, klok.q);
    L.zon = null;
    if (h > -.06) { const laag = Math.max(.12, h), f = Math.sqrt((1 - laag * laag) / (x * x + y * y)); L.zon = [x * f, y * f, laag, klem(h * 7 + .4)]; }
    return door || !rustig ? 'rustig' : false;
  };

  /* ---------- hoofdstukken en bediening ---------- */
  const beeld = (duur, draai = -.25) => { L.uitsnede = ruimte(verhaal, L, paneel, Math.max(0, stap)); L.naarVak(VAK, duur, { kantel: .86, draai }); };
  let stap = -1;
  const hs = hoofdstukken(verhaal, L, s => {
    const eerste = stap < 0, { dag: id, kwart, draai } = stappen[s]; stap = s; tik = null;
    kies(id); klok.op(kwart, 800); klok.speel(kwart); beeld(eerste ? 0 : 1800, draai);
  });
  draaibaar(L, { bijTik(b) {
    if (b < 0 || tik?.b === b || !lid.has(b)) { tik = null; return; }
    const g = m.buurt(b); tik = { b, x: g.x, y: g.y, t: g.naam, get s() { const v = op(d.netto[b], klok.q); return `${nl(Math.abs(v), 1)} MW ${v > 0 ? 'nodig' : 'over'}`; } };
  } });
  L.lijnKleur = NACHT.lijn; L.lijnSterk = .16;
  L.herpas = () => { if (stap >= 0 && Math.abs(L.b - breed) > 40) { breed = L.b; hs.herpas(); beeld(0, L.cam.draai); } };
  return () => { klok.stop(); hs.weg(); };
}
