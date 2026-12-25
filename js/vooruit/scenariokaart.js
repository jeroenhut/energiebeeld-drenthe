/**
 * Jouw scenario op de 3D-kaart: hoe een dag in 2050 eruitziet met de gekozen opwek, met bestaande en extra windmolens en zonneparken.
 * De verdeling over buurten is een eigen schatting (opwekplan.js); het ETM rekent alleen met heel Drenthe.
 */
import { html, zet, $, nl, bijna, opsom } from '../kern/basis.js';
import { dagnaam } from '../kern/etm.js';
import { Landschap } from '../kaart/landschap.js';
import { Klok, klokTijd } from '../kaart/klok.js';
import { Wind } from '../kaart/wind.js';
import { Zonneveld } from '../kaart/zonneveld.js';
import { NACHT, KLEUR, overKleur } from '../kaart/nacht.js';
import { laadPlan, DAGEN, PLEK, MOLEN, VELD } from './opwekplan.js';

const rustig = matchMedia('(prefers-reduced-motion: reduce)').matches, BLAUW = [.45, .82, 1], WIT = [.95, .92, .98];

export function scenariokaart(el, b) {
  let klaar = null;
  zet(el, html`<div class="scenkop"><div><h2>Zo ziet jouw scenario eruit</h2><p data-s="tekst">De kaart laat een dag in 2050 zien met wat jij kiest.</p></div></div>
    <div class="scenvak nachtvak"><div class="scendoek" role="img" aria-label="Kaart van Drenthe met per buurt of er stroom over of nodig is in jouw scenario"></div><p class="scentip" hidden></p>
      <ul class="scenleg"><li><i class="over"></i>stroom over</li><li><i class="nodig"></i>stroom nodig</li><li><i class="nieuw"></i>extra opwek, voorbeeldplek</li></ul>
      <div class="scenpaneel"><div data-klok></div></div></div>
    <p class="klein stiller">De plekken zijn een voorbeeld en geen plan of voorstel. Ze liggen buiten beschermde natuur en op afstand van huizen, maar niemand heeft ze verder onderzocht. Molens en panelen zijn veel groter getekend dan ze zijn. Het ETM rekent met heel Drenthe; hoe vraag en opwek over de buurten zijn verdeeld, schatten wij zelf.</p>`);
  const S = n => $(`[data-s=${n}]`, el);

  const stil = bijna(el, async () => {
    const plan = await laadPlan(); if (!el.isConnected) return;
    const { m } = plan, L = new Landschap($('.scendoek', el), m.kaart, { vast: true }), kl = new Float32Array(m.aantal * 3), ho = new Float32Array(m.aantal);
    L.lijnKleur = NACHT.lijn; L.lijnSterk = NACHT.sterk;
    const W = new Wind(L, plan.molens); W.kleur = WIT; W.groeiDoel = 1; W.graden = 230;
    const Z = new Zonneveld(L, plan.parken, m); Z.groeiDoel = 1;
    let extraW = null, extraZ = null, stand = null, uren = [], dag = 'zon', merk = '', vorig = 0, top = 1, nu = null;
    const weg = d => { const i = L.decor.indexOf(d); if (i >= 0) L.decor.splice(i, 1); };
    const klok = new Klok($('[data-klok]', el), { bijTijd: tijd, bijKeuze: id => { dag = id; rekenDag(); klok.speel(id === 'zon' ? 26 : 0, 700); } });
    klok.keuzes(Object.entries(DAGEN), dag, 'Welke dag in 2050'); klok.stel({ duur: 22000 });

    function rekenDag() {
      uren = plan.dag(b, stand, plan.dagen[dag]);
      const kwart = f => Array.from({ length: 96 }, (_, i) => { const t = i / 4, a = Math.floor(t), c = Math.min(23, a + 1); return f(uren[a]) + (f(uren[c]) - f(uren[a])) * (t - a); });
      klok.grafiek([{ naam: 'zon', kleur: KLEUR.goud, v: kwart(x => x.land + x.dak) }, { naam: 'wind', kleur: KLEUR.blauw, v: kwart(x => x.wind) }], { naam: 'nog nodig', kleur: KLEUR.paars, v: kwart(x => x.nodig) });
    }
    function tijd(kwart, duur) {
      if (!uren.length) return;
      const t = kwart / 4, a = Math.floor(t) % 24, c = (a + 1) % 24, f = t - Math.floor(t), A = uren[a], C = uren[c], mix = k => A[k] + (C[k] - A[k]) * f;
      nu = Float32Array.from(A.v, (v, i) => v + (C.v[i] - v) * f);
      for (let i = 0; i < m.aantal; i++) { const [h, k, s] = overKleur(nu[i], top, .17); ho[i] = h; for (let q = 0; q < 3; q++) kl[i * 3 + q] = NACHT.grond[q] + (k[q] - NACHT.grond[q]) * s; }
      L.zet(kl, ho, duur, .3);
      const saldo = mix('over') - mix('nodig'), zon = mix('land') / Math.max(1, b.opwek.land), wind = mix('wind') / Math.max(1, b.opwek.wind);
      for (const z of [Z, extraZ]) if (z) { z.staat.fill(Math.min(1, zon * 2.2)); z.nieuw = true; }
      for (const w of [W, extraW]) if (w) w.ms = wind < .02 ? 1 : 3 + 8 * wind;
      klok.schrijf('getal', nl(Math.round(Math.abs(saldo) / 10) * 10)); klok.schrijf('soort', saldo > 0 ? 'MW over in heel Drenthe' : 'MW te kort in heel Drenthe');
      klok.schrijf('tijd', klokTijd(kwart)); klok.schrijf('weer', dagnaam(plan.dagen[dag]));
      klok.spreek(`${klokTijd(kwart)}, ${nl(Math.abs(saldo))} megawatt ${saldo > 0 ? 'over' : 'te kort'}`);
    }
    /** Een andere keuze: nieuwe plekken zoeken, de dag opnieuw rekenen en de tekst bijwerken. */
    function alles() {
      const nieuw = b.aan.join() + b.plek; if (nieuw === merk) return; merk = nieuw;
      stand = plan.metSaldi(b, plan.maak(b));
      weg(extraW); weg(extraZ);
      extraW = stand.molens.length ? new Wind(L, stand.molens.map(q => [q[0], q[1], MOLEN * 1000, 120, 150])) : null;
      if (extraW) { extraW.kleur = BLAUW; extraW.graden = 230; extraW.groeiDoel = 1; }
      extraZ = stand.velden.length ? new Zonneveld(L, stand.velden.map((q, i) => ['veld ' + i, VELD, [[q[0], q[1]]]]), m) : null;
      if (extraZ) extraZ.groeiDoel = 1;
      rekenDag(); klok.op(klok.q, 600);
      const st = b.opwek, mis = [stand.wil.molens - stand.molens.length, stand.wil.velden - stand.velden.length], erbij = [stand.molens.length ? `${nl(stand.molens.length)} extra windmolens` : '', stand.velden.length ? `${nl(stand.velden.length * VELD)} hectare extra zonnepark` : ''].filter(Boolean);
      zet(S('tekst'), html`${erbij.length ? html`Op de kaart ${stand.molens.length === 1 || (!stand.molens.length) ? 'staat' : 'staan'} <b>${opsom(erbij)}</b>, naast wat er nu al is.` : 'Er komen geen windmolens of zonneparken bij.'} Op vier heel verschillende dagen samen wordt <b>${nl(plan.dichtbij(b))}%</b> van de zon- en windstroom in de buurt zelf of binnen 5 kilometer gebruikt.
        ${mis[0] > 0 || mis[1] > 0 ? html`<b>Dit past niet helemaal in de visies.</b> Er is geen plek voor ${opsom([mis[0] > 0 ? `${nl(mis[0])} windmolens` : '', mis[1] > 0 ? `${nl(mis[1] * VELD)} hectare zonnepark` : ''].filter(Boolean))}. Voor zon tellen de hectares per gemeente uit het ontwerp van de provinciale regels van 2021.` : ''}
        ${stand.minder ? 'Het vermogen aan wind is iets lager dan nu, dus een deel van de molens die er staan, komt niet terug.' : ''}${st.smr ? html` De kleine kerncentrale staat niet op de kaart, want er is geen plek gekozen. Ze levert ${nl(st.smr)} MW, en die telt hier niet mee.` : ''}`);
    }
    // Eén vaste schaal, uit het landelijke scenario, zodat je scenario's met elkaar kunt vergelijken.
    { const nul = { ...b, aan: [], plek: 'dicht', opwek: b.opwekVan([]), opwekVan: b.opwekVan.bind(b), d: b.d }, p = plan.metSaldi(nul, plan.maak(nul, 'dicht')), l = Object.values(plan.dagen).flatMap(d => plan.dag(nul, p, d).flatMap(x => Array.from(x.v, Math.abs))).sort((x, y) => x - y); top = l[Math.floor(l.length * .995)]; }

    L.herpas = () => { const smal = L.b < 760; L.uitsnede = { l: 10, r: smal ? 10 : 340, o: smal ? 46 : 20, b: smal ? 6 : 20 }; L.naarVak(m.vak(0), 0, { kantel: .82, draai: 0 }); };
    L.herpas();
    L.tekenLagen = c => {
      c.lineWidth = 1.6; c.strokeStyle = 'rgba(115,209,255,.9)';
      const ring = (x, y, i, r) => { const [a, d] = L.punt(x, y, L.nu[i * 4 + 3]); c.beginPath(); c.ellipse(a, d, r, r * .6, 0, 0, 7); c.stroke(); };
      if (!stand) return;
      for (const q of stand.velden) ring(q[0], q[1], q[2], 9);
      for (let i = 0; i < stand.molens.length; i++) ring(...stand.molens[i].slice(0, 3), 4);
      c.font = `600 ${L.b < 640 ? 12 : 13}px Archivo, sans-serif`; c.textAlign = 'center'; c.lineWidth = 3.5; c.lineJoin = 'round'; c.strokeStyle = '#170b1ecc'; c.fillStyle = '#f6f1f8';
      if (L.b >= 520) for (const j of m.gemeenten) { const g = m.gebieden[j], [x, y] = L.punt(g.x, g.y, .02); c.strokeText(g.naam, x, y); c.fillText(g.naam, x, y); }
    };
    L.perBeeld = t => { const dt = Math.min(.08, vorig ? (t - vorig) / 1000 : 0); vorig = t; let door = klok.stap(t); for (const d of [W, extraW, Z, extraZ]) if (d && d.stap(dt, rustig)) door = true; return door ? 'rustig' : false; };
    const tip = $('.scentip', el);
    L.el.addEventListener('pointermove', e => {
      const r = L.el.getBoundingClientRect(), i = L.kies(e.clientX - r.left, e.clientY - r.top); tip.hidden = i < 0 || !nu; if (tip.hidden) return;
      zet(tip, html`<b>${m.buurt(i).naam}</b> ${nl(Math.abs(nu[i]), Math.abs(nu[i]) < 10 ? 1 : 0)} MW ${nu[i] > 0 ? 'nodig' : 'over'}`);
      tip.style.left = Math.min(r.width - 200, e.clientX - r.left + 14) + 'px'; tip.style.top = Math.max(8, e.clientY - r.top - 34) + 'px';
    });
    L.el.addEventListener('pointerleave', () => { tip.hidden = true; });
    alles(); klok.speel(34, 900);
    const stop = b.volg(alles);
    klaar = () => { stop(); klok.stop(); L.weg(); };
    el.dataset.klaar = 'ja';
  });
  return () => { stil(); klaar?.(); };
}
/** Voor elke manier om plekken te kiezen hoeveel stroom dichtbij wordt gebruikt. */
export const perPlek = async b => { const p = await laadPlan(); return Object.fromEntries(Object.keys(PLEK).map(k => { const z = p.zoek(b.opwek, k); return [k, [p.dichtbij(b, k), z.molens.length < z.wil.molens || z.velden.length < z.wil.velden]]; })); };
