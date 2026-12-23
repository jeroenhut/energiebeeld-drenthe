/** Regie van het verhaal op de startpagina: elk hoofdstuk heeft een eigen licht, camera en betekenis van hoogte en kleur. */
import { html, zet, $, $$, nl, energie, datum } from '../kern/basis.js';
import { tussen } from '../kern/samen.js';
import { bogen } from '../kaart/bogen.js';
import { Klok, klokTijd } from '../kaart/klok.js';
import { NACHT, GOUD, KLEUR, overKleur } from '../kaart/nacht.js';
import { streek, windkracht, zonnestand } from './weer.js';

const rustig = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mix = (a, b, t) => a + (b - a) * t;
const DAG = { grond: [.845, .815, .87], top: [.86, .56, .03], lijn: [.25, .1, .3], sterk: .2 };
const BLAUW = [.36, .66, .95];
const STATUS = [[.18, .56, .42], [.79, .64, .05], [.81, .35, .12], [.62, .1, .21]];
const HEEL = [300, 0, 9900, 10083];
/** Nummer van elke gemeten dag in dagen.gz. */
const NR = { winter: 0, lente: 1, zonwind: 2 };
const kwartieren = uren => Array.from({ length: 96 }, (_, i) => { const [a, b, f] = tussen(i + .5); return mix(uren[a], uren[b], f); });

/**
 * @param {HTMLElement} verhaal
 * @param {object} w  alles wat het verhaal nodig heeft: L (landschap), m (model), d (gemeten dagen), W (windmolens), stroom (windstroom),
 *                    wind, stromen, koppel, samen (stroom tussen buurten), weg (windweg), buren (omtrek van de provincies eromheen)
 */
export function regie(verhaal, { L, m, d, W, stroom, wind, stromen, koppel, samen, weg, buren }) {
  const n = m.aantal, kl = new Float32Array(n * 3), ho = new Float32Array(n), leg = $('.toelegenda', verhaal), paneel = $('[data-klok]', verhaal);
  const smal = () => L.b < 820;
  let scene = -1, nu = null, labels = [], tik = null, pak = null, zweef = 0, zonAan = 0, zonUur = 15, gezien = 0, vorigT = 0, breed = L.b;

  /* ---------- blokken ---------- */
  /** Zet hoogte en kleur per buurt; f geeft [hoogte, kleur, hoeveel kleur]. */
  function blokken(f, duur, golf = .3) {
    const grond = (verhaal.dataset.licht === 'dag' ? DAG : NACHT).grond;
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
  const wijs = () => { klok.k('pijl').style.transform = `rotate(${Math.round(W.graden + 180 - L.cam.draai * 180 / Math.PI)}deg)`; };
  const dagnaam = s => datum(s).replace(/ \d{4}$/, '');
  const graden = (dag, kwart) => `${dagnaam(d.dagen[dag].datum)}, ${nl(d.dagen[dag].temp[Math.floor(kwart / 4) % 24])} °C`;
  const wijst = () => `${nl(W.ms, 1)} m/s${smal() ? '' : ', ' + streek(W.graden)}`;

  /* ---------- stromen van 28 april ---------- */
  const { stations, knopen } = weg.wegen, molen = (park, nr) => stromen.parken[park][3][nr * 7 % stromen.parken[park][3].length];
  const bij = i => { const g = m.buurt(i); return () => [g.x, g.y, L.nu[i * 4 + 3]]; }, vast = ([x, y], z = .012) => () => [x, y, z], bovenop = i => () => W.as(i);
  const PLEK = {
    zon: (a, b) => [bij(a), bij(b)], wind: (a, b, nr) => [bovenop(molen(a, nr)), bij(b)], 'wind-uit': (a, b, nr) => [bovenop(molen(a, nr)), vast(knopen[b])],
    'zon-uit': (a, b) => [vast(stations[a]), vast(knopen[b])], in: (a, b) => [vast(knopen[a]), vast(stations[b])],
  };
  /** Wat een windpark de provincie uit stuurt, vertrekt van een aantal molens tegelijk, en gaat verdeeld naar de knooppunten met het landelijke net. */
  const VANAF = 14, uitgang = Array.from({ length: VANAF }, (_, i) => { let deel = 0; return Object.keys(knopen).find(k => (deel += knopen[k][2]) > (i + .5) / VANAF) || Object.keys(knopen)[0]; });
  const etmaal = stromen.bogen.flatMap(([soort, a, b, eerste, mw], nr) => Array.from({ length: soort === 'wind-uit' ? VANAF : 1 }, (_, i) => {
    const uit = soort === 'wind-uit', doel = uit ? uitgang[i] : b, [van, naar] = PLEK[soort](a, doel, nr + i), deel = uit ? 1 / VANAF : 1;
    return { soort, a, b: doel, nr: nr + i, van, naar, bij: u => (mw[u - eerste] || 0) * deel };
  }));
  function etmaalBogen(kwart) {
    const [a, b, f] = tussen(kwart), uit = [], minst = smal() ? .4 : .15;
    for (const s of etmaal) { const mw = mix(s.bij(a), s.bij(b), f); if (mw >= minst) uit.push({ soort: s.soort, nr: s.nr, mw, van: s.van(), naar: s.naar(), b: s.b, a: s.a }); }
    return uit;
  }
  const buurtBogen = lijst => lijst.map(s => ({ ...s, van: s.soort === 'wind' ? W.as(molen(s.van, s.nr)) : bij(s.van)(), naar: bij(s.naar)() }));

  /* ---------- klok ---------- */
  const klok = new Klok(paneel, { bijTijd: (kwart, duur) => { nu.tijd?.(kwart, duur); wijs(); }, bijKeuze: id => nu.keuze(id) });
  const winterpiek = Math.max(...d.dagen.winter.af), kop = (getal, soort) => { klok.schrijf('getal', getal); klok.schrijf('soort', soort); };
  function voet(kwart, weer, mw) { klok.schrijf('tijd', klokTijd(kwart)); klok.schrijf('weer', weer); klok.spreek(`${klokTijd(kwart)}, ${mw}`); }
  const hoogste = (dag, richting, half, schaal, aantal = 3) => [...d.kw(dag, richting, half)].map((v, i) => [v / 1000, i]).sort((a, b) => b[0] - a[0]).slice(0, aantal)
    .map(([v, i]) => { const g = m.buurt(i); return { x: g.x, y: g.y, z: .004 + .62 * v / schaal, t: g.naam.replace('Verspreide huizen ', 'Rond '), s: nl(v, 1) + ' MW' }; });

  /* ---------- hoofdstukken ---------- */
  /** Een gemeten dag met één richting: de hoogste winterpiek of de zonnigste middag. */
  function gemeten(dag, richting, stil) {
    const r = richting ? d.dagen[dag].tl : d.dagen[dag].af, schaal = richting ? top.tl : top.af, P = richting ? DAG : NACHT, soort = richting ? 'MW teruglevering' : 'MW afname';
    klok.grafiek([{ kleur: richting ? '#e0a21a' : KLEUR.paars, vol: .25, rand: richting ? '#b06f00' : KLEUR.paars, v: r }]);
    klok.stel({ duur: 20000, stil: [[stil, 5500]] });
    labels = hoogste(NR[dag], richting, Math.floor(stil / 2), schaal);
    return (kwart, duur) => {
      waai(dag, kwart / 4); zonUur = kwart / 4;
      const v = halfuur(NR[dag], richting, kwart); blokken(i => { const x = v(i) / schaal; return [.004 + .62 * x, P.top, x ** .55]; }, duur);
      const mw = r[Math.round(kwart) % 96]; kop(nl(mw), soort); voet(kwart, graden(dag, kwart), `${nl(mw)} megawatt`);
    };
  }

  const HOOFDSTUK = [
    { // Een etmaal met zon en wind: wie heeft over, wie heeft nodig, en waar gaat het heen
      licht: 'nacht', beeld: () => beeld(.96, -.3, 0), buren: true,
      begin() {
        const g = d.dagen.zonwind, w = kwartieren(stromen.parken[0][4].map((v, u) => v + stromen.parken[1][4][u])), hoog = nettoTop('zonwind');
        klok.grafiek([{ naam: 'zon en overig', kleur: KLEUR.goud, v: g.tl }, { naam: 'wind', kleur: KLEUR.blauw, v: w }], { naam: 'vraag', kleur: KLEUR.paars, v: g.af });
        klok.stel({ duur: 30000 });
        this.tijd = (kwart, duur) => {
          waai('zonwind', kwart / 4); netto('zonwind', kwart, duur, hoog);
          const [a, b, f] = tussen(kwart), over = mix(stromen.uit[a] - stromen.in[a], stromen.uit[b] - stromen.in[b], f);
          kop(nl(Math.abs(over)), over >= 0 ? 'MW over, gaat Drenthe uit' : 'MW tekort, komt van buiten');
          voet(kwart, `${dagnaam(g.datum)}, ${wijst()}`, `${nl(Math.abs(over))} megawatt ${over >= 0 ? 'over' : 'tekort'}`);
        };
        klok.speel(rustig ? 32 : 18);
      },
      bogen: () => etmaalBogen(klok.q), schaal: 14,
      namen(lijst) {
        const som = {};
        for (const s of lijst) { if (s.soort.endsWith('uit')) som[s.b] = (som[s.b] || 0) + s.mw; if (s.soort === 'in') som[s.a] = (som[s.a] || 0) - s.mw; }
        return Object.entries(som).filter(([, v]) => Math.abs(v) > 4).map(([k, v]) => ({ x: knopen[k][0], y: knopen[k][1], z: .012, t: k, s: `${nl(Math.abs(v))} MW ${v > 0 ? 'eruit' : 'erin'}`, kern: true, onder: k === 'Zwolle' }));
      },
    },
    { // De hoogste winterpiek
      licht: 'nacht', beeld: () => beeld(.93, -.5, 1800),
      begin() { this.tijd = gemeten('winter', 0, 71); klok.op(60, 700); klok.speel(60); },
      uitleg: b => nl(halfuur(NR.winter, 0, klok.q)(b), 1) + ' MW afname',
    },
    { // De zonnige middag, met de dag ernaast waarop de grote zonneparken wel aanstonden
      licht: 'dag', beeld: () => beeld(.93, .12, 1800), dag: 'zonwind',
      begin() { klok.keuzes([['zonwind', dagnaam(d.dagen.zonwind.datum)], ['lente', dagnaam(d.dagen.lente.datum)]], this.dag); this.keuze(this.dag); },
      keuze(id) { this.dag = id; for (const e of $$('[data-dag]', verhaal)) e.hidden = e.dataset.dag !== id; this.tijd = gemeten(id, 1, d.dagen[id].tl.indexOf(Math.max(...d.dagen[id].tl))); klok.op(klok.loopt ? klok.q : 40, 700); if (!klok.loopt || klok.staatStil) klok.speel(46); },
      uitleg: b => nl(halfuur(NR[HOOFDSTUK[2].dag], 1, klok.q)(b), 1) + ' MW teruglevering',
    },
    { // Van dichtbij: hoe harder het waait, hoe meer stroom
      licht: 'nacht', slierten: .8, pijl: true, beeld: () => { zweef = .3; beeld(1.1, .22, 2600, smal() ? [7000, 1500, 9300, 5400] : [7350, 2350, 9750, 5300]); },
      begin() { klok.keuzes([['dag', dagnaam(d.dagen.zonwind.datum)], ['zelf', 'Kies de wind']], 'dag', 'Welke wind'); this.keuze('dag'); },
      keuze(id) {
        const zelf = id === 'zelf', zelfMs = kwart => kwart / 95 * stroom.hoogste, ms = kwart => zelf ? zelfMs(kwart) : uurwaarde(wind.dagen.zonwind.ms, kwart / 4), was = W.ms;
        klok.grafiek([{ kleur: KLEUR.blauw, vol: .3, rand: KLEUR.blauw, v: Array.from({ length: 96 }, (_, i) => stroom.mw(ms(i))) }]);
        klok.stel({ duur: zelf ? 9000 : 22000 }); paneel.classList.toggle('zelf', zelf);
        this.tijd = (kwart, duur) => {
          if (zelf) { W.ms = zelfMs(Math.min(95, kwart)); W.graden = 225; } else waai('zonwind', kwart / 4);
          blokken(i => { const v = stroom.buurt(i, W.ms) / stroom.top; return [.004 + .042 * v, BLAUW, v ** .5]; }, duur);
          const mw = stroom.mw(W.ms);
          kop(nl(mw), zelf ? `MW${smal() ? '' : ' wind'}, ${nl(mw / winterpiek * 100)}% van de winterpiek` : 'MW wind, berekend');
          klok.schrijf('tijd', zelf ? `${nl(W.ms, 1)} m/s` : klokTijd(kwart)); klok.schrijf('weer', zelf ? windkracht(W.ms) : wijst());
          klok.spreek(`${zelf ? '' : klokTijd(kwart) + ', '}${nl(mw)} megawatt, ${nl(W.ms, 1)} meter wind per seconde`, zelf ? 'Windsnelheid' : 'Tijdstip');
        };
        if (zelf) { klok.stop(); klok.op(Math.max(24, was / stroom.hoogste * 95), 300); } else { klok.op(0, 900); klok.speel(0); }
      },
      uitleg: b => nl(stroom.buurt(b, W.ms), 1) + ' MW wind',
    },
    { // De weg van de windstroom over het net, langs Groningen
      licht: 'nacht', beeld: () => beeld(.74, -.06, 2000, [900, -1100, 10300, 8900]), buren: true,
      begin() {
        const vg = Array.from({ length: n }, (_, i) => m.waarde('vg', m.eerste + i)), hoog = nettoTop('zonwind'), delen = Array.from({ length: 96 }, (_, i) => weg.verdeel(i + .5));
        klok.grafiek([{ kleur: '#d9ecff', vol: .95, v: delen.map(x => x.eigen) }, { kleur: KLEUR.blauw, vol: .85, v: delen.map(x => x.elders) }, { kleur: '#3d6f9e', vol: .8, v: delen.map(x => x.buiten) }]);
        klok.stel({ duur: 34000 });
        this.tijd = (kwart, duur) => {
          waai('zonwind', kwart / 4); const s = this.nu = weg.verdeel(kwart), v = samen.netto('zonwind', kwart);
          blokken(i => { const deel = s.gebied.get(vg[i])?.deel || 0, x = Math.max(0, v[i]) / hoog; return [.004 + .4 * x ** .8, BLAUW, deel * (.35 + .5 * x ** .4)]; }, duur);
          kop(nl(s.mw), 'MW van dit windpark, berekend'); klok.delen([{ naam: 'rond Gasselte', kleur: '#d9ecff', v: s.eigen }, { naam: 'elders in Drenthe', kleur: KLEUR.blauw, v: s.elders }, { naam: 'buiten Drenthe', kleur: '#3d6f9e', v: s.buiten }]);
          voet(kwart, wijst(), `${nl(s.eigen + s.elders)} van ${nl(s.mw)} megawatt blijft in Drenthe`);
        };
        this.kabels = stromen.parken[0][3].map((i, nr) => ({ i, nr })); klok.op(80, 900); klok.speel(80);
      },
      bogen() { const [x, y] = stations[weg.wegen.van]; return this.kabels.map(({ i, nr }) => ({ soort: 'wind-uit', nr, mw: this.nu.mw / 45, van: W.as(i), naar: [x, y, .012] })); }, schaal: 40, hoog: .3,
      onder(c, t) { weg.teken(c, L, this.nu, t, rustig); }, namen() { return weg.namen(this.nu, smal() ? 3 : 6); },
    },
    { // Waar het net vol zit
      licht: 'dag', beeld: () => beeld(.72, .05, 1500),
      begin() {
        zonUur = 16; legenda('Ruimte op het net voor extra afname', [['var(--s0)', 'ruimte'], ['var(--s1)', 'beperkte ruimte'], ['var(--s2)', 'in onderzoek, met wachtrij'], ['var(--s3)', 'tekort, met wachtrij']]);
        blokken(i => { const s = m.waarde('naf', m.eerste + i); return [.012 + (s || 0) * .035, STATUS[s] || DAG.grond, 1]; }, 1100, .5);
      },
      uitleg: b => ['ruimte', 'beperkte ruimte', 'in onderzoek, wachtrij', 'tekort, wachtrij'][m.waarde('naf', m.eerste + b)] || 'niet bekend',
    },
    { // Wat eraan komt: woningen in plannen
      licht: 'dag', beeld: () => beeld(.86, -.12, 1500),
      begin() {
        zonUur = 16; legenda('Woningen in plannen, per buurt', [['var(--vraag)', 'veel woningen in plannen'], ['var(--op3)', 'geen of weinig']]);
        const w = i => m.waarde('wbn', m.eerste + i) || 0, mx = Math.max(...[...Array(n).keys()].map(w)); blokken(i => [.004 + .42 * w(i) / mx, [.36, .2, .78], (w(i) / mx) ** .45], 1100, .5);
      },
      uitleg: b => nl(m.waarde('wbn', m.eerste + b) || 0) + ' woningen in plannen',
    },
    { // Buurten die elkaar helpen: het hele jaar, of een dag die speelt
      licht: 'nacht', beeld: () => beeld(.9, .12, 1500), dag: 'jaar',
      begin() { klok.keuzes([['jaar', 'Hele jaar'], ['zomer', 'Zomerdag'], ['winter', 'Winterdag']], this.dag, 'Welke periode'); this.keuze(this.dag); },
      keuze(id) {
        const jaar = id === 'jaar'; this.dag = id; paneel.classList.toggle('zonderdag', jaar); klok.stop(); labels = [];
        if (jaar) {
          const mx = Math.log1p(Math.max(...[...Array(n).keys()].map(i => m.waarde('over', m.eerste + i) || 0)));
          this.vast = koppel.flows.slice().sort((a, b) => b[2] - a[2]).slice(0, 90).map(([, , mwh, , a, b], nr) => ({ soort: 'zon', nr, mw: mwh, van: [...a, .004], naar: [...b, .004] })); this.schaal = this.vast[0].mw;
          blokken(i => { const o = Math.log1p(m.waarde('over', m.eerste + i) || 0) / mx, t = Math.max(0, o * 1.9 - .95); return [.003, [.86, .6, .12], t * .55]; }, 1100, .5);
          kop(energie(koppel.flows.reduce((s, f) => s + f[2], 0)).split(' ')[0], 'GWh per jaar, binnen enkele kilometers'); this.tijd = null; return;
        }
        const hoog = nettoTop(id), alle = new Set(Array(n).keys()), per = Array.from({ length: 24 }, (_, u) => samen.som(id, u, alle).onderling), dagsom = per.reduce((a, b) => a + b, 0);
        this.vast = null; this.schaal = 2.5; klok.grafiek([{ kleur: KLEUR.goud, vol: .3, rand: KLEUR.goud, v: kwartieren(per) }]); klok.stel({ duur: 22000 });
        this.tijd = (kwart, duur) => {
          netto(id, kwart, duur, hoog); const [a, b, f] = tussen(kwart), mw = mix(per[a], per[b], f);
          kop(nl(mw), 'MW van buurt naar buurt'); voet(kwart, `${nl(dagsom)} MWh per dag`, `${nl(mw)} megawatt van buurt naar buurt`);
        };
        klok.op(id === 'zomer' ? 28 : 36, 900); klok.speel(id === 'zomer' ? 28 : 36);
      },
      bogen() { return this.vast || buurtBogen(samen.nu(this.dag, klok.q).slice(0, smal() ? 90 : 170)); },
      uitleg(b) { const v = samen.netto(this.dag === 'jaar' ? 'zomer' : this.dag, klok.q)[b]; return this.dag === 'jaar' ? energie(m.waarde('over', m.eerste + b) || 0) + ' over per jaar' : `${nl(Math.abs(v), 1)} MW ${v > 0 ? 'nodig' : 'over'}`; },
    },
  ];
  const nettoUitleg = b => { const v = samen.netto('zonwind', klok.q)[b]; return `${nl(Math.abs(v), 1)} MW ${v > 0 ? 'nodig' : 'over'}`; };

  /* ---------- wisselen van hoofdstuk ---------- */
  function naar(s) {
    klok.stop(); klok.delen(null); klok.keuzes(null); paneel.classList.remove('zelf', 'zonderdag'); klok.k('leg').hidden = true; labels = []; tik = null;
    scene = s; nu = HOOFDSTUK[s];
    licht(nu.licht); paneel.classList.toggle('windpijl', !!nu.pijl);
    const metKlok = 'tijd' in nu || 'keuze' in nu || KLOK.has(s);
    paneel.hidden = !metKlok; leg.hidden = metKlok;
    nu.begin(); nu.beeld(); $$('.hs', verhaal).forEach(h => h.classList.toggle('nu', +h.dataset.stap === s));
  }
  const KLOK = new Set([0, 1, 2, 3, 4, 7]);
  function licht(s) {
    verhaal.dataset.licht = s; const P = s === 'nacht' ? NACHT : DAG;
    L.lijnKleur = P.lijn; L.lijnSterk = P.sterk;
    W.kleur = s === 'dag' ? [.3, .2, .36] : [.93, .9, .96]; W.sliert = [.72, .84, 1]; W.groeiDoel = scene < 5 || scene === 7 ? 1 : 0; W.sterkDoel = nu.slierten || 0;
    if (verhaal.getBoundingClientRect().bottom > 80) document.querySelector('.kop').classList.toggle('nacht', s === 'nacht');
  }
  function legenda(titel, r) { zet(leg, html`<b>${titel}</b><ul>${r.map(([k, t]) => html`<li><i style="background:${k}"></i>${t}</li>`)}</ul>`); }

  /** De kaart krijgt de ruimte die het tekstvak en het paneel overlaten. */
  function ruimte() {
    const hs = $(`.hs[data-stap="${Math.max(0, scene)}"]`, verhaal), vak = paneel.hidden ? leg : paneel, tekst = hs.firstElementChild;
    if (smal()) {
      // Op een telefoon staat de kaart bij de opening boven de tekst. Daarna heeft ze het hele scherm, tot de tekst eroverheen schuift.
      const onder = scene > 0 ? 24 : tekst.offsetHeight + 24 + Math.max(0, L.h - hs.offsetHeight);
      return { l: 0, r: 0, o: Math.min(onder, L.h * .52), b: Math.min(vak.offsetHeight + 24, L.h * .4) };
    }
    const links = tekst.getBoundingClientRect().right - verhaal.getBoundingClientRect().left + 24, rechts = L.b - vak.offsetLeft;
    // Is er rechts van de tekst veel ruimte, dan schuift de kaart naast het paneel; anders staat ze erboven.
    const naast = L.b - links - rechts > L.h * .95;
    return { l: Math.min(links, L.b * .5), r: naast ? rechts * .6 : 30, o: naast ? 30 : Math.min(vak.offsetHeight + 30, L.h * .24), b: 40 };
  }
  function beeld(kantel, draai, duur = 1500, vak = HEEL) { L.uitsnede = ruimte(); L.naarVak(vak, duur, { kantel, draai }); }

  L.perBeeld = t => {
    if (!nu) return false;
    if (t - gezien < 30) return 'rustig';           // dertig beelden per seconde is genoeg en spaart de batterij
    const dt = Math.min(.08, vorigT ? (t - vorigT) / 1000 : 0); gezien = vorigT = t;
    let door = klok.stap(t) && 'rustig';
    if (W.stap(dt, rustig)) door ||= 'rustig';
    // Het zonlicht komt op en verdwijnt samen met de overgang tussen dag en nacht.
    const wil = verhaal.dataset.licht === 'dag' ? 1 : 0;
    if (zonAan !== wil) { zonAan = rustig ? wil : wil > zonAan ? Math.min(1, zonAan + dt * 1.4) : Math.max(0, zonAan - dt * 2.4); door = true; }
    L.zon = null;
    if (zonAan > 0) {
      const [x, y, z] = zonnestand(d.dagen.lente.datum, zonUur), laag = Math.max(.2, z), f = Math.sqrt((1 - laag * laag) / (x * x + y * y));
      // Op de kaarten met een legenda blijft de schaduw licht, zodat de kleuren goed te lezen zijn.
      L.zon = [x * f, y * f, laag, zonAan * (paneel.hidden ? .4 : 1) * Math.max(0, Math.min(1, z * 9 + .3))];
    }
    // Van dichtbij schuift de camera langzaam om de molens heen.
    if (nu.slierten && !rustig && !pak && !L.camVan && zweef > 0) { const s = dt * Math.min(.022, zweef); L.cam.draai += s; zweef -= s; wijs(); door = true; }
    if (nu.bogen && !rustig) door ||= 'rustig';
    return door;
  };

  /* ---------- over de kaart heen ---------- */
  function omtrek(c) {
    c.save(); c.lineWidth = 1; c.font = '600 12px Archivo, sans-serif'; c.textAlign = 'center';
    for (const [naam, x, y, ringen] of buren) {
      c.beginPath(); for (const r of ringen) { for (let i = 0; i < r.length; i += 2) { const p = L.punt(r[i], r[i + 1]); i ? c.lineTo(...p) : c.moveTo(...p); } c.closePath(); }
      c.fillStyle = 'rgba(255,255,255,.028)'; c.fill(); c.strokeStyle = 'rgba(255,255,255,.16)'; c.stroke();
      if (scene === 0 && smal()) continue;         // daar staat de tekst over de buurprovincies heen
      c.fillStyle = 'rgba(207,195,216,.6)'; c.fillText(naam, ...L.punt(x, y));
    }
    c.restore();
  }
  function schrijf(c, namen) {
    const nacht = verhaal.dataset.licht === 'nacht', geweest = [];
    c.textBaseline = 'middle'; c.lineJoin = 'round';
    for (const p of namen) {
      c.font = '600 13px Archivo, sans-serif';
      const [x, y] = L.punt(p.x, p.y, p.b == null ? p.z ?? .012 : L.nu[p.b * 4 + 3]), b = Math.max(c.measureText(p.t).width, c.measureText(p.s).width), yy = p.onder ? y + 34 : y - 34;
      const tx = Math.max(8, Math.min(x, L.b - b - 10)), vak = [tx - 4, yy - 20, tx + b + 4, yy + 18];
      if (x < 0 || x > L.b || y > L.h || geweest.some(g => vak[0] < g[2] && vak[2] > g[0] && vak[1] < g[3] && vak[3] > g[1])) continue;
      geweest.push(vak);
      c.strokeStyle = nacht ? '#ffffff80' : '#21142a80'; c.lineWidth = 1; c.beginPath(); c.moveTo(x, y); c.lineTo(x, p.onder ? yy - 17 : yy + 14); c.stroke();
      if (p.kern) { c.beginPath(); c.arc(x, y, 3.5, 0, 7); c.fillStyle = '#fff'; c.fill(); }
      c.fillStyle = nacht ? '#fff' : '#21142a'; c.strokeStyle = nacht ? '#170b1e' : '#e6e9f2'; c.lineWidth = 4;
      c.strokeText(p.t, tx, yy - 8); c.fillText(p.t, tx, yy - 8); c.font = '400 12px Archivo, sans-serif'; c.strokeText(p.s, tx, yy + 7); c.fillText(p.s, tx, yy + 7);
    }
  }
  L.tekenLagen = c => {
    if (!nu) return;
    if (nu.buren) omtrek(c);
    nu.onder?.(c, gezien);
    const lijst = nu.bogen?.();
    if (lijst) bogen(c, L, lijst, gezien, { hoogste: nu.schaal, stil: rustig, hoog: nu.hoog });
    schrijf(c, tik ? [tik] : nu.namen ? nu.namen(lijst) : klok.staatStil ? labels : []);
  };

  /* ---------- bediening ---------- */
  // Opzij slepen draait de kaart, tikken noemt de buurt. Omhoog en omlaag vegen blijft gewoon scrollen.
  const vak = L.el;
  vak.addEventListener('pointerdown', e => { if (e.button) return; pak = { id: e.pointerId, x: e.clientX, y: e.clientY, draai: L.cam.draai, los: false }; zweef = 0; });
  vak.addEventListener('pointermove', e => {
    if (!pak || e.pointerId !== pak.id) return;
    const dx = e.clientX - pak.x;
    if (!pak.los && Math.abs(dx) < 7) return;
    if (!pak.los) { pak.los = true; vak.setPointerCapture(e.pointerId); vak.classList.add('sleept'); }
    L.camera({ draai: pak.draai + dx * .006 }, 0); wijs();
  });
  const los = e => {
    if (!pak || e.pointerId !== pak.id) return;
    const was = pak; pak = null; vak.classList.remove('sleept');
    if (e.type !== 'pointerup' || was.los || Math.hypot(e.clientX - was.x, e.clientY - was.y) > 9) return;
    const v = vak.getBoundingClientRect(), b = L.kies(e.clientX - v.left, e.clientY - v.top);
    if (b < 0 || tik?.b === b) tik = null; else { const g = m.buurt(b); tik = { b, x: g.x, y: g.y, t: g.naam, get s() { return nu.uitleg ? nu.uitleg(b) : nettoUitleg(b); } }; }
    L.vraag();
  };
  vak.addEventListener('pointerup', los); vak.addEventListener('pointercancel', los);

  const kijk = new IntersectionObserver(l => { for (const e of l) if (e.isIntersecting && +e.target.dataset.stap !== scene) naar(+e.target.dataset.stap); }, { rootMargin: '-50% 0px -50% 0px' });
  $$('.hs', verhaal).forEach(h => kijk.observe(h));
  const einde = new IntersectionObserver(([e]) => { const k = document.querySelector('.kop'); if (!e.isIntersecting && e.boundingClientRect.top < 0) k.classList.remove('nacht'); else k.classList.toggle('nacht', verhaal.dataset.licht === 'nacht'); }, { rootMargin: '0px 0px -92% 0px' });
  einde.observe(verhaal);
  L.herpas = () => { if (nu && Math.abs(L.b - breed) > 40) { breed = L.b; const c = L.camNaar || L.cam; L.uitsnede = ruimte(); nu.beeld(); L.camera({ kantel: c.kantel, draai: c.draai }, 0); } };
  return () => { kijk.disconnect(); einde.disconnect(); };
}
