/** Regie van het verhaal op de startpagina: elk hoofdstuk heeft een eigen licht, camera en betekenis van hoogte en kleur. */
import { $, $$, html, zet, nl, energie, datum } from '../kern/basis.js';
import { tussen } from '../kern/samen.js';
import { bogen } from '../kaart/bogen.js';
import { Netstroom } from '../kaart/netstroom.js';
import { Klok, klokTijd } from '../kaart/klok.js';
import { NACHT, KLEUR, overKleur } from '../kaart/nacht.js';
import { Opgavenkaart, OPGAVEKLEUR } from '../kaart/opgavenkaart.js';
import { Windroos } from '../kaart/windroos.js';
import { Zonneveld } from '../kaart/zonneveld.js';
import { Beeldkop } from './beeldkop.js';
import { draaibaar, hoofdstukken, ruimte as vrij, schrijfNamen, smalBeeld } from './toneel.js';
import { streek, windkracht, zonnestand } from './weer.js';

const rustig = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mix = (a, b, t) => a + (b - a) * t, klem = x => Math.max(0, Math.min(1, x)), zacht = t => 1 - (1 - t) ** 3;
const DAG = { grond: [.845, .815, .87], top: [.86, .56, .03], lijn: [.25, .1, .3], sterk: .2 };
const BLAUW = [.36, .66, .95];
const STATUS = [[.18, .56, .42], [.79, .64, .05], [.81, .35, .12], [.62, .1, .21]];
const HEEL = [300, 0, 9900, 10083];
/** Nummer van elke gemeten dag in dagen.gz, en de naam van dezelfde dag in kern/samen.js. */
const NR = { winter: 0, lente: 1, zonwind: 2 }, SAMEN = { winter: 'koud', lente: 'lente', zonwind: 'zonwind' };
const kwartieren = uren => Array.from({ length: 96 }, (_, i) => { const [a, b, f] = tussen(i + .5); return mix(uren[a], uren[b], f); });
/** Hoe het ene beeld overgaat in het andere, in milliseconden: het oude vervaagt, het nieuwe komt op, de blokken groeien. */
const WISSEL = { uit: 380, van: 240, tot: 860, groei: 900 };

/**
 * @param {HTMLElement} verhaal
 * @param {object} w  alles wat het verhaal nodig heeft: L (landschap), m (model), d (gemeten dagen), W (windmolens), stroom (windstroom),
 *                    wind, stromen, koppel, samen (stroom tussen buurten), weg (windweg), buren (omtrek van de provincies eromheen),
 *                    zonneparken (omtrekken uit OpenStreetMap), opgaven (grote ruimtelijke opgaven)
 */
export function regie(verhaal, { L, m, d, W, stroom, wind, stromen, koppel, samen, weg, buren, zonneparken, opgaven }) {
  const n = m.aantal, kl = new Float32Array(n * 3), ho = new Float32Array(n), paneel = $('[data-klok]', verhaal), kop = new Beeldkop($('.beeldkop', verhaal)), Z = new Zonneveld(L, zonneparken, m), O = new Opgavenkaart(L, opgaven);
  const smal = () => smalBeeld(L);
  let scene = -1, nu = null, labels = [], tik = null, zweef = 0, zonAan = 0, buurAan = 0, zonUur = 15, gezien = 0, vorigT = 0, breed = L.b;
  let oud = null, op = 1, getoond = [];               // het vorige hoofdstuk dat nog vervaagt, hoe ver het nieuwe op is en welke namen er staan

  /* ---------- blokken ---------- */
  /** Zet hoogte en kleur per buurt; f geeft [hoogte, kleur, hoeveel kleur]. */
  function blokken(f, duur, golf = .3) {
    const grond = (nu.licht === 'dag' ? DAG : NACHT).grond;
    for (let i = 0; i < n; i++) { const [h, k, t] = f(i); ho[i] = h; for (let c = 0; c < 3; c++) kl[i * 3 + c] = mix(grond[c], k[c], t); }
    L.zet(kl, ho, duur, golf);
  }
  const halfuur = (dag, richting, kwart) => { const a = Math.floor(kwart / 2) % 48, b = (a + 1) % 48, f = kwart / 2 - Math.floor(kwart / 2), A = d.kw(dag, richting, a), B = d.kw(dag, richting, b); return i => mix(A[i], B[i], f) / 1000; };
  const hoogsteVan = (dagen, richting) => Math.max(...dagen.map(dag => Math.max(...[...Array(48).keys()].map(h => Math.max(...d.kw(dag, richting, h)))))) / 1000;
  const top = { af: hoogsteVan([NR.winter], 0), tl: hoogsteVan([NR.lente, NR.zonwind], 1) };
  const nettoTop = dag => Math.max(...[...Array(24).keys()].map(u => samen.uur(dag, u).reduce((x, v) => Math.max(x, Math.abs(v)), 0)));
  const netto = (dag, kwart, duur, hoogste) => { const v = samen.netto(dag, kwart); blokken(i => overKleur(v[i], hoogste, .52), duur); };

  /* ---------- weer ---------- */
  const uurwaarde = (r, u) => { const a = Math.floor(u) % 24; return mix(r[a], r[(a + 1) % 24], u - Math.floor(u)); };
  function waai(dag, u) {
    const w = wind.dagen[dag], a = Math.floor(u) % 24, b = (a + 1) % 24, draai = ((w.ri[b] - w.ri[a] + 540) % 360) - 180;
    W.ms = uurwaarde(w.ms, u); W.graden = (w.ri[a] + draai * (u - a) + 360) % 360;
  }
  const wijs = () => { const gedraaid = L.cam.draai * 180 / Math.PI; klok.k('pijl').style.transform = `rotate(${Math.round(W.vlot - gedraaid)}deg)`; roos.kaart(gedraaid); };
  const dagnaam = s => datum(s).replace(/ \d{4}$/, '');
  const graden = (dag, kwart) => `${dagnaam(d.dagen[dag].datum)}, ${nl(d.dagen[dag].temp[Math.floor(kwart / 4) % 24])} °C`;
  const wijst = () => `${nl(W.ms, 1)} m/s${smal() ? '' : ', ' + streek(W.graden)}`;

  /* ---------- stromen ---------- */
  const { stations, knopen } = weg.wegen, molen = (park, nr) => stromen.parken[park][3][nr * 7 % stromen.parken[park][3].length];
  const bij = i => { const g = m.buurt(i); return [g.x, g.y, L.nu[i * 4 + 3]]; };
  const netstroom = new Netstroom(weg.wegen, stromen, samen, Array.from({ length: n }, (_, i) => m.waarde('vg', m.eerste + i))), NETHOOG = .03;
  const buurtBogen = lijst => lijst.map(s => ({ ...s, van: s.soort === 'wind' ? W.as(molen(s.van, s.nr)) : bij(s.van), naar: bij(s.naar) }));
  const tekenNet = (c, net, sterk) => { c.globalAlpha = sterk; netstroom.teken(c, L, net, gezien, { hoog: NETHOOG, stil: rustig, minst: smal() ? 1.2 : .5, molen: nr => W.as(nr), vrij: L.rand.l, dag: zonAan }); };
  /** De drie plekken waar stroom Drenthe in of uit gaat. */
  const knoopnamen = net => Object.entries(net.uit).filter(([, v]) => Math.abs(v) > 4).map(([k, v]) => ({ x: knopen[k][0], y: knopen[k][1], z: NETHOOG, t: k, s: `${nl(Math.abs(v))} MW ${v > 0 ? 'eruit' : 'erin'}`, kern: true, onder: k === 'Zwolle' && !smal() }));

  /* ---------- klok ---------- */
  const klok = new Klok(paneel, { bijTijd: (kwart, duur) => { nu.tijd?.(kwart, duur); wijs(); }, bijKeuze: id => verschoon(() => { nu.keuze(id); zetKop(); }) });
  const roos = new Windroos(g => { W.graden = g; klok.op(klok.q); L.vraag(); }); paneel.append(roos.el);
  const winterpiek = Math.max(...d.dagen.winter.af), schrijf = (getal, soort) => { klok.schrijf('getal', getal); klok.schrijf('soort', soort); };
  function voet(kwart, weer, mw) { klok.schrijf('tijd', klokTijd(kwart)); klok.schrijf('weer', weer); klok.spreek(`${klokTijd(kwart)}, ${mw}`); }
  const hoogste = (dag, richting, half, schaal, aantal = 3) => [...d.kw(dag, richting, half)].map((v, i) => [v / 1000, i]).sort((a, b) => b[0] - a[0]).slice(0, aantal)
    .map(([v, i]) => { const g = m.buurt(i); return { x: g.x, y: g.y, z: .004 + .62 * v / schaal, t: g.naam.replace('Verspreide huizen ', 'Rond '), s: nl(v, 1) + ' MW' }; });

  /* ---------- hoofdstukken ---------- */
  /** Een gemeten dag met één richting, afname of teruglevering, en de stroom die daarbij over het net loopt. */
  function gemeten(h, dag, richting, stil) {
    const r = richting ? d.dagen[dag].tl : d.dagen[dag].af, schaal = richting ? top.tl : top.af, P = richting ? DAG : NACHT, soort = richting ? 'MW teruglevering' : 'MW afname';
    klok.grafiek([{ kleur: richting ? '#e0a21a' : KLEUR.paars, vol: .25, rand: richting ? '#b06f00' : KLEUR.paars, v: r }]);
    klok.stel({ duur: 20000, stil: [[stil, 5500]] });
    labels = hoogste(NR[dag], richting, Math.floor(stil / 2), schaal);
    h.tijd = (kwart, duur) => {
      waai(dag, kwart / 4); zonUur = kwart / 4; h.net = netstroom.nu(SAMEN[dag], kwart);
      const v = halfuur(NR[dag], richting, kwart); blokken(i => { const x = v(i) / schaal; return [.004 + .62 * x, P.top, x ** .55]; }, duur);
      if (richting) Z.zet(v);
      const mw = r[Math.round(kwart) % 96]; schrijf(nl(mw), soort); voet(kwart, graden(dag, kwart), `${nl(mw)} megawatt`);
    };
  }
  const metHoogste = net => [...klok.staatStil ? labels : [], ...knoopnamen(net)];
  const OVER = ['trap', KLEUR.goud, 'heeft over'], NODIG = ['trap', KLEUR.paars, 'heeft nodig'], VAN_BUITEN = ['lijn', '#ece4f2', 'van buiten'];

  const HOOFDSTUK = [
    { // Een etmaal met zon en wind: wie heeft over, wie heeft nodig, en waar gaat het heen
      licht: 'nacht', buren: true, beeld: eerste => beeld(.96, -.3, eerste ? 0 : 1800),
      kop: { t: 'Stroom over en stroom nodig', s: 'Per buurt, een etmaal lang', sleutel: [OVER, NODIG, ['lijn', KLEUR.goud, 'zonnestroom'], ['lijn', KLEUR.blauw, 'windstroom'], VAN_BUITEN] },
      begin() {
        const g = d.dagen.zonwind, w = kwartieren(stromen.parken[0][4].map((v, u) => v + stromen.parken[1][4][u])), hoog = nettoTop('zonwind');
        klok.grafiek([{ naam: 'zon en overig', kleur: KLEUR.goud, v: g.tl }, { naam: 'wind', kleur: KLEUR.blauw, v: w }], { naam: 'vraag', kleur: KLEUR.paars, v: g.af });
        klok.stel({ duur: 30000 });
        this.tijd = (kwart, duur) => {
          waai('zonwind', kwart / 4); netto('zonwind', kwart, duur, hoog); this.net = netstroom.nu('zonwind', kwart);
          const { over } = this.net;
          schrijf(nl(Math.abs(over)), over >= 0 ? 'MW over, gaat Drenthe uit' : 'MW tekort, komt van buiten');
          voet(kwart, `${dagnaam(g.datum)}, ${wijst()}`, `${nl(Math.abs(over))} megawatt ${over >= 0 ? 'over' : 'tekort'}`);
        };
        klok.speel(rustig ? 32 : 18, WISSEL.groei);
      },
      namen() { return knoopnamen(this.net); },
    },
    { // De hoogste winterpiek
      licht: 'nacht', beeld: () => beeld(.93, -.5, 1800),
      kop: { t: 'Afname', s: 'Stroom die elke buurt van het net haalt', sleutel: [['trap', KLEUR.paars, 'hoe hoger, hoe meer'], ['lijn', KLEUR.blauw, 'windstroom'], VAN_BUITEN] },
      begin() { gemeten(this, 'winter', 0, 71); klok.speel(58, WISSEL.groei); },
      namen() { return metHoogste(this.net); },
      uitleg: b => nl(halfuur(NR.winter, 0, klok.q)(b), 1) + ' MW afname',
    },
    { // De zonnige middag, met de dag ernaast waarop de grote zonneparken wel aanstonden
      licht: 'dag', beeld: () => beeld(.93, .12, 1800), dag: 'zonwind', parken: true,
      kop: { t: 'Teruglevering', s: 'Stroom die elke buurt teruggeeft aan het net', sleutel: [['trap', '#c98a08', 'hoe hoger, hoe meer'], ['lijn', '#c98a08', 'zonnestroom'], ['lijn', '#2f7fd0', 'windstroom'], ['paneel', 'aan', 'zonnepark levert'], ['paneel', 'uit', 'staat uit'], ['paneel', 'open', 'niet te herkennen']] },
      begin() { klok.keuzes([['zonwind', dagnaam(d.dagen.zonwind.datum)], ['lente', dagnaam(d.dagen.lente.datum)]], this.dag); this.keuze(this.dag, true); },
      keuze(id, eerste) {
        this.dag = id; for (const e of $$('[data-dag]', verhaal)) e.hidden = e.dataset.dag !== id;
        gemeten(this, id, 1, d.dagen[id].tl.indexOf(Math.max(...d.dagen[id].tl)));
        klok.speel(eerste || klok.staatStil ? 40 : klok.q, WISSEL.groei);
      },
      namen() { return metHoogste(this.net); },
      uitleg(b) { const p = Z.parken.filter(p => p.b === b); return `${nl(halfuur(NR[this.dag], 1, klok.q)(b), 1)} MW teruglevering${p.length ? `, ${nl(p[0].samen)} ha zonnepark${p[0].herkend ? '' : ' dat niet in dit cijfer te herkennen is'}` : ''}`; },
    },
    { // Van dichtbij: hoe harder het waait, hoe meer stroom, en de molens draaien mee met de wind
      licht: 'nacht', slierten: .8, pijl: true, beeld: () => { zweef = .3; beeld(1.1, .22, 2600, smal() ? [7000, 1500, 9300, 5400] : [7350, 2350, 9750, 5300]); },
      kop: { t: 'Windstroom', s: 'Wat de molens in elke buurt opwekken, berekend uit de wind', sleutel: [['trap', KLEUR.blauw, 'hoe hoger, hoe meer']] },
      begin() { klok.keuzes([['dag', dagnaam(wind.dagen.draai.datum)], ['zelf', 'Kies de wind']], 'dag', 'Welke wind'); this.keuze('dag'); },
      keuze(id) {
        const zelf = id === 'zelf', zelfMs = kwart => kwart / 95 * stroom.hoogste, ms = kwart => zelf ? zelfMs(kwart) : uurwaarde(wind.dagen.draai.ms, kwart / 4), was = W.ms;
        klok.grafiek([{ kleur: KLEUR.blauw, vol: .3, rand: KLEUR.blauw, v: Array.from({ length: 96 }, (_, i) => stroom.mw(ms(i))) }]);
        klok.stel({ duur: zelf ? 9000 : 26000 }); paneel.classList.toggle('zelf', zelf); if (zelf) { roos.op(W.graden); W.graden = roos.graden; }
        this.tijd = (kwart, duur) => {
          if (zelf) W.ms = zelfMs(Math.min(95, kwart)); else waai('draai', kwart / 4);
          blokken(i => { const v = stroom.buurt(i, W.ms) / stroom.top; return [.004 + .042 * v, BLAUW, v ** .5]; }, duur);
          const mw = stroom.mw(W.ms), kracht = windkracht(W.ms);
          schrijf(nl(mw), zelf ? `MW${smal() ? '' : ' wind'}, ${nl(mw / winterpiek * 100)}% van de winterpiek` : 'MW wind, berekend');
          klok.schrijf('tijd', zelf ? `${nl(W.ms, 1)} m/s` : klokTijd(kwart)); klok.schrijf('weer', zelf ? (kracht === 'windstil' ? kracht : `${kracht}${smal() ? '' : `, ${streek(W.graden)}`}`) : wijst());
          klok.spreek(`${zelf ? '' : klokTijd(kwart) + ', '}${nl(mw)} megawatt, ${nl(W.ms, 1)} meter wind per seconde`, zelf ? 'Windsnelheid' : 'Tijdstip');
        };
        if (zelf) { klok.stop(); klok.op(Math.max(24, was / stroom.hoogste * 95), 300); } else klok.speel(0, WISSEL.groei);
      },
      uitleg: b => nl(stroom.buurt(b, W.ms), 1) + ' MW wind',
    },
    { // De weg van de windstroom over het net, langs Groningen
      licht: 'nacht', beeld: () => beeld(.74, -.06, 2000, [900, -1100, 10300, 8900]), buren: true,
      kop: { t: 'Windstroom onderweg', s: 'Van één windpark over het hoogspanningsnet', sleutel: [['lijn', KLEUR.blauw, 'hoe dikker, hoe meer'], ['trap', KLEUR.blauw, 'krijgt windstroom']] },
      begin() {
        const vg = Array.from({ length: n }, (_, i) => m.waarde('vg', m.eerste + i)), hoog = nettoTop('zonwind'), delen = Array.from({ length: 96 }, (_, i) => weg.verdeel(i + .5));
        klok.grafiek([{ kleur: '#d9ecff', vol: .95, v: delen.map(x => x.eigen) }, { kleur: KLEUR.blauw, vol: .85, v: delen.map(x => x.elders) }, { kleur: '#3d6f9e', vol: .8, v: delen.map(x => x.buiten) }]);
        klok.stel({ duur: 34000 });
        this.tijd = (kwart, duur) => {
          waai('zonwind', kwart / 4); const s = this.nu = weg.verdeel(kwart), v = samen.netto('zonwind', kwart);
          blokken(i => { const deel = s.gebied.get(vg[i])?.deel || 0, x = Math.max(0, v[i]) / hoog; return [.004 + .4 * x ** .8, BLAUW, deel * (.35 + .5 * x ** .4)]; }, duur);
          schrijf(nl(s.mw), 'MW van dit windpark, berekend'); klok.delen([{ naam: 'rond Gasselte', kleur: '#d9ecff', v: s.eigen }, { naam: 'elders in Drenthe', kleur: KLEUR.blauw, v: s.elders }, { naam: 'buiten Drenthe', kleur: '#3d6f9e', v: s.buiten }]);
          voet(kwart, wijst(), `${nl(s.eigen + s.elders)} van ${nl(s.mw)} megawatt blijft in Drenthe`);
        };
        this.kabels = stromen.parken[0][3].map((i, nr) => ({ i, nr })); klok.speel(80, WISSEL.groei);
      },
      bogen() { const [x, y] = stations[weg.wegen.van]; return this.kabels.map(({ i, nr }) => ({ soort: 'wind-uit', nr, mw: this.nu.mw / 45, van: W.as(i), naar: [x, y, .012] })); }, schaal: 40, hoog: .3,
      onder(c, t) { weg.teken(c, L, this.nu, t, rustig); }, namen() { return weg.namen(this.nu, smal() ? 3 : 6); },
    },
    { // Waar het net vol zit
      licht: 'dag', zonderDag: true, molens: false, beeld: () => beeld(.72, .05, 1500), soort: 'naf',
      kop: () => ({ t: 'Ruimte op het net', s: HOOFDSTUK[5].soort === 'naf' ? 'Per buurt, voor wie meer stroom wil afnemen' : 'Per buurt, voor wie stroom wil terugleveren', sleutel: [['vlak', 'var(--s0)', 'ruimte'], ['vlak', 'var(--s1)', 'beperkte ruimte'], ['vlak', 'var(--s2)', 'in onderzoek, wachtrij'], ['vlak', 'var(--s3)', 'tekort, wachtrij']] }),
      begin() { zonUur = 16; klok.keuzes([['naf', 'Stroom afnemen'], ['nop', 'Stroom terugleveren']], this.soort, 'Waarvoor is er ruimte'); this.keuze(this.soort); },
      keuze(id) {
        this.soort = id; const s = i => m.waarde(id, m.eerste + i);
        blokken(i => [.012 + (s(i) || 0) * .035, STATUS[s(i)] || DAG.grond, 1], 1100, .5);
        schrijf(nl([...Array(n).keys()].filter(i => s(i) >= 2).length), `van de ${nl(n)} buurten met een wachtrij`);
      },
      uitleg(b) { return ['ruimte', 'beperkte ruimte', 'in onderzoek, wachtrij', 'tekort, wachtrij'][m.waarde(this.soort, m.eerste + b)] || 'niet bekend'; },
    },
    { // Wat eraan komt: de grote opgaven samen, of alleen woningen of bedrijventerrein
      licht: 'dag', zonderDag: true, molens: false, beeld: () => beeld(.8, -.06, 1500), soort: 'opgaven',
      kop: () => ({ t: 'Wat erbij komt', ...{
        opgaven: { s: 'Grote opgaven die een plek nodig hebben', sleutel: [['stip', OPGAVEKLEUR.wonen, 'wonen'], ['stip', OPGAVEKLEUR.werken, 'werken'], ['stip', OPGAVEKLEUR.energie, 'energie'], ['stip', OPGAVEKLEUR.water, 'water'], ['stip', OPGAVEKLEUR.natuur, 'natuur'], ['stip', OPGAVEKLEUR.land, 'spoor, vliegveld en defensie']] },
        wbn: { s: 'Woningen in plannen, per buurt', sleutel: [['trap', '#6d43dc', 'hoe hoger, hoe meer woningen']] },
        uitg: { s: 'Uitgeefbaar bedrijventerrein, per buurt', sleutel: [['trap', '#6d43dc', 'hoe hoger, hoe meer hectare']] },
      }[HOOFDSTUK[6].soort] }),
      begin() { zonUur = 16; klok.keuzes([['opgaven', 'Opgaven'], ['wbn', 'Woningen'], ['uitg', 'Bedrijven']], this.soort, 'Wat erbij komt'); this.keuze(this.soort); },
      keuze(id) {
        this.soort = id; tik = O.gekozen = null; O.doel = id === 'opgaven' ? 1 : 0; labels = []; klok.k('getal').classList.remove('naam');
        if (id === 'opgaven') { blokken(() => [.004, DAG.grond, 0], 1100, .5); this.bijPlek(null); return; }
        const w = i => m.waarde(id, m.eerste + i) || 0, orde = [...Array(n).keys()].sort((a, b) => w(b) - w(a)), mx = w(orde[0]), eenheid = id === 'wbn' ? 'woningen' : 'hectare';
        blokken(i => [.004 + .42 * w(i) / mx, [.36, .2, .78], (w(i) / mx) ** .45], 1100, .5);
        labels = orde.slice(0, smal() ? 3 : 5).map(b => { const g = m.buurt(b); return { b, x: g.x, y: g.y, t: g.naam.replace('Verspreide huizen ', 'Rond '), s: `${nl(w(b))} ${eenheid}` }; });
        schrijf(nl(m.waarde(id, 0)), id === 'wbn' ? 'woningen in plannen' : 'hectare uitgeefbaar bedrijventerrein');
      },
      onder(c, t, sterk) { O.teken(c, sterk); }, namen() { return this.soort === 'opgaven' ? O.namen() : labels; }, vakken: () => O.vakken(),
      raak(x, y) { const v = this.soort === 'opgaven' && O.raak(x, y); return v && O.naam(v); },
      /** Een aangetikte opgave valt op, en het paneel vertelt wat hij voor energie betekent. */
      bijPlek(v) { if (this.soort !== 'opgaven') return; O.gekozen = v; klok.k('getal').classList.toggle('naam', !!v); v ? schrijf(v.t, `${v.s}, ${v.o.wanneer}.\n${v.o.energie}`) : schrijf(nl(opgaven.lijst.length), 'grote opgaven uit openbare plannen'); },
      uitleg(b) { const g = m.eerste + b; return this.soort === 'uitg' ? `${nl(m.waarde('uitg', g) || 0, 1)} hectare uitgeefbaar` : `${nl(m.waarde('wbn', g) || 0)} woningen in plannen`; },
    },
    { // Buurten die elkaar helpen: het hele jaar, of een dag die speelt
      licht: 'nacht', beeld: () => beeld(.9, .12, 1500), dag: 'jaar',
      kop: () => ({ t: 'Buurten helpen elkaar', s: HOOFDSTUK[7].dag === 'jaar' ? 'Stroom die een buurt verderop op hetzelfde moment nodig heeft' : 'Wie heeft over, wie heeft nodig, en waar kan het heen', sleutel: HOOFDSTUK[7].dag === 'jaar' ? [['trap', KLEUR.goud, 'heeft vaak over'], ['lijn', KLEUR.goud, 'hoe dikker, hoe meer']] : [OVER, NODIG] }),
      begin() { klok.keuzes([['jaar', 'Hele jaar'], ['zomer', 'Zomerdag'], ['winter', 'Winterdag']], this.dag, 'Welke periode'); this.keuze(this.dag); },
      keuze(id) {
        const jaar = id === 'jaar'; this.dag = id; paneel.classList.toggle('zonderdag', jaar); klok.stop();
        if (jaar) {
          const mx = Math.log1p(Math.max(...[...Array(n).keys()].map(i => m.waarde('over', m.eerste + i) || 0)));
          this.vast = koppel.flows.slice().sort((a, b) => b[2] - a[2]).slice(0, 90).map(([, , mwh, , a, b], nr) => ({ soort: 'zon', nr, mw: mwh, van: [...a, .004], naar: [...b, .004] })); this.schaal = this.vast[0].mw;
          blokken(i => { const o = Math.log1p(m.waarde('over', m.eerste + i) || 0) / mx, t = Math.max(0, o * 1.9 - .95); return [.003, [.86, .6, .12], t * .55]; }, 1100, .5);
          schrijf(energie(koppel.flows.reduce((s, f) => s + f[2], 0)).split(' ')[0], 'GWh per jaar, binnen enkele kilometers'); this.tijd = null; return;
        }
        const hoog = nettoTop(id), alle = new Set(Array(n).keys()), per = Array.from({ length: 24 }, (_, u) => samen.som(id, u, alle).onderling), dagsom = per.reduce((a, b) => a + b, 0);
        this.vast = null; this.schaal = 2.5; klok.grafiek([{ kleur: KLEUR.goud, vol: .3, rand: KLEUR.goud, v: kwartieren(per) }]); klok.stel({ duur: 22000 });
        this.tijd = (kwart, duur) => {
          netto(id, kwart, duur, hoog); const [a, b, f] = tussen(kwart), mw = mix(per[a], per[b], f);
          schrijf(nl(mw), 'MW van buurt naar buurt'); voet(kwart, `${nl(dagsom)} MWh per dag`, `${nl(mw)} megawatt van buurt naar buurt`);
        };
        klok.speel(id === 'zomer' ? 28 : 36, WISSEL.groei);
      },
      bogen(q) { return this.vast || buurtBogen(samen.nu(this.dag, q).slice(0, smal() ? 90 : 170)); },
      uitleg(b) { const v = samen.netto(this.dag === 'jaar' ? 'zomer' : this.dag, klok.q)[b]; return this.dag === 'jaar' ? energie(m.waarde('over', m.eerste + b) || 0) + ' over per jaar' : `${nl(Math.abs(v), 1)} MW ${v > 0 ? 'nodig' : 'over'}`; },
    },
  ];
  const nettoUitleg = b => { const v = samen.netto('zonwind', klok.q)[b]; return `${nl(Math.abs(v), 1)} MW ${v > 0 ? 'nodig' : 'over'}`; };

  /* ---------- wisselen van hoofdstuk ---------- */
  function naar(s) {
    const eerste = scene < 0;
    if (!eerste && !rustig) oud = { hs: nu, net: nu.net, q: klok.q, namen: getoond, vakken: nu.vakken?.() || [], nacht: nu.licht === 'nacht', sterk: op, t: performance.now() };
    verschoon(() => {
      klok.stop(); klok.delen(null); klok.keuzes(null); klok.k('leg').hidden = true; klok.k('getal').classList.remove('naam'); labels = []; tik = O.gekozen = null;
      scene = s; nu = HOOFDSTUK[s]; paneel.hidden = false;
      paneel.classList.remove('zelf'); paneel.classList.toggle('zonderdag', !!nu.zonderDag); paneel.classList.toggle('windpijl', !!nu.pijl);
      licht(nu.licht); nu.begin(); zetKop(true); nu.beeld(eerste);
    });
  }
  /** Voert f uit en laat het paneel daarna rustig naar zijn nieuwe inhoud en hoogte gaan. */
  function verschoon(f) {
    const was = paneel.hidden ? 0 : paneel.offsetHeight;
    for (const a of paneel.getAnimations()) a.cancel();
    f();
    if (rustig || !was) return;
    const is = paneel.offsetHeight;
    if (Math.abs(is - was) > 1) paneel.animate({ height: [`${was}px`, `${is}px`] }, { duration: 460, easing: 'cubic-bezier(.3,.7,.2,1)' });
    for (const e of paneel.children) e.animate({ opacity: [0, 1] }, { duration: 420, easing: 'ease-out' });
  }
  function licht(s) {
    verhaal.dataset.licht = s; W.sliert = [.72, .84, 1];
    W.groeiDoel = nu.molens === false ? 0 : 1; W.sterkDoel = nu.slierten || 0; Z.groeiDoel = nu.parken ? 1 : 0; if (nu !== HOOFDSTUK[6]) O.doel = 0;
    if (verhaal.getBoundingClientRect().bottom > 80) document.querySelector('.kop').classList.toggle('nacht', s === 'nacht');
  }
  zet($('[data-v=parken]', verhaal), html`De zonneparken staan als panelen op de kaart. Van de ${Z.parken.length} grotere parken herkennen we er ${Z.parken.filter(p => p.herkend).length} in de cijfers van hun eigen buurt. De andere ontbreken daar, dus in het echt ging er meer stroom terug.`);
  let kopNu = '';
  function zetKop(anders) {
    const k = typeof nu.kop === 'function' ? nu.kop() : nu.kop, sleutel = JSON.stringify(k);
    if (anders || sleutel !== kopNu) kop.toon(k, ruimte().l); kopNu = sleutel;
  }

  let kolom = null;                                  // de tekstkolom links: daar komt geen naam overheen
  const ruimte = () => { const r = vrij(verhaal, L, paneel, Math.max(0, scene), kop); kolom = r.l ? [0, 0, r.l - 16, L.h] : null; return r; };
  function beeld(kantel, draai, duur = 1500, vak = HEEL) { L.uitsnede = ruimte(); L.naarVak(vak, duur, { kantel, draai }); }

  L.perBeeld = t => {
    if (!nu) return false;
    if (t - gezien < 30) return 'rustig';           // dertig beelden per seconde is genoeg en spaart de batterij
    const dt = Math.min(.08, vorigT ? (t - vorigT) / 1000 : 0); gezien = vorigT = t;
    let door = klok.stap(t) && 'rustig';
    if (W.stap(dt, rustig)) { door ||= 'rustig'; if (nu.pijl) wijs(); }
    if ([Z.stap(dt, rustig), O.stap(dt, rustig), oud].some(Boolean)) door = true;
    // Het zonlicht komt op en verdwijnt samen met de overgang tussen dag en nacht; de lijnen en de molens kleuren mee.
    const wil = nu.licht === 'dag' ? 1 : 0, omtrekWil = nu.buren ? 1 : 0, naartoe = (is, doel, vaart) => rustig ? doel : doel > is ? Math.min(doel, is + dt * vaart) : Math.max(doel, is - dt * vaart);
    if (zonAan !== wil || buurAan !== omtrekWil) { zonAan = naartoe(zonAan, wil, wil ? 1.4 : 2.4); buurAan = naartoe(buurAan, omtrekWil, 1.8); door = true; }
    const kleur = (nacht, dag) => nacht.map((x, i) => mix(x, dag[i], zonAan));
    L.lijnKleur = kleur(NACHT.lijn, DAG.lijn); L.lijnSterk = mix(NACHT.sterk, DAG.sterk, zonAan); W.kleur = kleur([.93, .9, .96], [.3, .2, .36]);
    L.zon = null;
    if (zonAan > 0) {
      const [x, y, z] = zonnestand(d.dagen.lente.datum, zonUur), laag = Math.max(.2, z), f = Math.sqrt((1 - laag * laag) / (x * x + y * y));
      // Op de kaarten zonder klok blijft de schaduw licht, zodat de kleuren goed te lezen zijn.
      L.zon = [x * f, y * f, laag, zonAan * (nu.zonderDag ? .4 : 1) * Math.max(0, Math.min(1, z * 9 + .3))];
    }
    // Van dichtbij schuift de camera langzaam om de molens heen.
    if (nu.slierten && !rustig && !gepakt() && !L.camVan && zweef > 0) { const s = dt * Math.min(.022, zweef); L.cam.draai += s; zweef -= s; wijs(); door = true; }
    if ((nu.bogen || nu.net) && !rustig) door ||= 'rustig';
    return door;
  };

  /* ---------- over de kaart heen ---------- */
  function omtrek(c) {
    c.save(); c.lineWidth = 1; c.font = '600 12px Archivo, sans-serif'; c.textAlign = 'center'; c.globalAlpha = buurAan;
    for (const [naam, x, y, ringen] of buren) {
      c.beginPath(); for (const r of ringen) { for (let i = 0; i < r.length; i += 2) { const p = L.punt(r[i], r[i + 1]); i ? c.lineTo(...p) : c.moveTo(...p); } c.closePath(); }
      c.fillStyle = 'rgba(255,255,255,.028)'; c.fill(); c.strokeStyle = 'rgba(255,255,255,.16)'; c.stroke();
      c.fillStyle = 'rgba(207,195,216,.6)'; c.fillText(naam, ...L.punt(x, y));
    }
    c.restore();
  }
  /** Lijnen en bogen van één hoofdstuk, met kracht `sterk`. */
  function laag(c, h, q, sterk) {
    c.globalAlpha = sterk; h.onder?.(c, gezien, sterk);
    const lijst = h.bogen?.(q); if (lijst) bogen(c, L, lijst, gezien, { hoogste: h.schaal, stil: rustig, hoog: h.hoog });
  }
  L.tekenLagen = c => {
    if (!nu) return;
    const over = oud ? performance.now() - oud.t : Infinity, uit = oud ? oud.sterk * (1 - klem(over / WISSEL.uit)) : 0;
    op = klem((over - WISSEL.van) / (WISSEL.tot - WISSEL.van));
    if (buurAan > 0) omtrek(c);
    // Tonen beide hoofdstukken het net, dan blijft het staan en keert alleen de stroom om.
    if (oud?.net && nu.net) tekenNet(c, netstroom.onderweg(oud.net, nu.net, zacht(klem(over / WISSEL.groei))), 1);
    else { if (oud?.net && uit) tekenNet(c, oud.net, uit); if (nu.net && op) tekenNet(c, nu.net, op); }
    if (uit) { laag(c, oud.hs, oud.q, uit); schrijfNamen(c, L, oud.namen, oud.nacht, [kop.vak, kolom, ...oud.vakken]); }
    laag(c, nu, klok.q, op);
    getoond = tik ? [tik] : nu.namen ? nu.namen() : []; schrijfNamen(c, L, getoond, nu.licht === 'nacht', [kop.vak, kolom, ...tik ? [] : nu.vakken?.() || []]);
    c.globalAlpha = 1;
    if (over > Math.max(WISSEL.tot, WISSEL.groei)) oud = null;
  };

  /* ---------- bediening ---------- */
  const gepakt = draaibaar(L, {
    bijPak: () => { zweef = 0; }, bijDraai: wijs,
    bijTik(b, x, y) { const plek = nu.raak?.(x, y); if (plek) tik = tik?.plek === plek.plek ? null : plek; if (plek || tik?.plek) { if (!plek) tik = null; nu.bijPlek(tik?.plek || null); return; } if (b < 0 || tik?.b === b) { tik = null; return; } const g = m.buurt(b); tik = { b, x: g.x, y: g.y, t: g.naam, get s() { return nu.uitleg ? nu.uitleg(b) : nettoUitleg(b); } }; },
  });
  const hs = hoofdstukken(verhaal, L, naar);
  const einde = new IntersectionObserver(([e]) => { const k = document.querySelector('.kop'); if (!e.isIntersecting && e.boundingClientRect.top < 0) k.classList.remove('nacht'); else k.classList.toggle('nacht', verhaal.dataset.licht === 'nacht'); }, { rootMargin: '0px 0px -92% 0px' });
  einde.observe(verhaal);
  L.herpas = () => { if (nu && Math.abs(L.b - breed) > 40) { hs.herpas(); breed = L.b; const c = L.camNaar || L.cam; nu.beeld(); L.camera({ kantel: c.kantel, draai: c.draai }, 0); kop.plaats(ruimte().l); } };
  return () => { hs.weg(); einde.disconnect(); };
}
