/**
 * Vijf speurtochten door de cijfers, van heel Drenthe tot één bedrijventerrein. De bezoeker raadt eerst, daarna laat de kaart het zien.
 * Elke speurtocht werkt op elke plek waar de gegevens er zijn: `plekken` noemt ze, `stappen` maakt de vragen met de cijfers van die plek.
 * De tekst komt dus nooit los van de data te staan. Pagina: js/paginas/ontdek.js; verwijzingen elders: js/inhoud/gids.js.
 */
import { html, nl, opsom, energie, hoofdletter } from '../kern/basis.js';
import { json } from '../kern/data.js';
import { Samen, DAGEN } from '../kern/samen.js';
import { balken } from '../kern/grafiek.js';
import { laadEffecten, mw, piek, WARMTE, woonMw, werkMw } from './effecten.js';
import { KORT, kop, lees, past, reken, zwak } from './sectoren.js';
import { ZONDER_PARKEN } from './signalen.js';
import { laadClaims } from '../kaart/ruimteclaims.js';
import { anders, uitslag } from '../paginas/terrein.js';

const KM = 1000 / 6.532, afstand = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) / KM, som = (l, f = x => x) => l.reduce((s, x) => s + f(x), 0), hectare = v => `${nl(v, v < 10 ? 1 : 0)} hectare`;
const leeg = () => ({ wonen: new Set(), werken: new Set(), net: new Set(), zon: new Set() }), pct = v => `${nl(v)}%`;

/* ---------- gegevens ---------- */
let licht, zwaar;
/** Genoeg om te weten welke plekken er zijn; de meeste pagina's hebben dit al geladen. */
export const laadPlekken = m => licht ||= Promise.all([laadEffecten(m), lees(), json('ibis'), json('koppel')])
  .then(([e, [{ t }, { p, zon }], ibis, koppel]) => ({ m, e, sec: t, p, zon, ter: new Map(ibis.t.map(x => [x.id, x])), bt: new Map(koppel.bt.map(x => [x.id, x])) })).catch(f => { licht = null; throw f; });
/** Ook de stroom per buurt en per uur, voor de speurtocht zelf. */
export const laadAlles = m => zwaar ||= Promise.all([laadPlekken(m), Samen.maak(m), laadClaims()]).then(([c, samen, claims]) => ({ ...c, samen, vlak: new Map(claims.terreinen.map(t => [t[8], t[7]])) })).catch(f => { zwaar = null; throw f; });

/* ---------- raden ---------- */
const zaad = s => [...s].reduce((a, x) => (a * 31 + x.charCodeAt(0)) % 9973, 7);
/** Drie getallen om uit te kiezen, van klein naar groot. Welke het goede is, verschilt per plek. */
function getallen(goed, toon, sleutel, max = Infinity) {
  const kan = [[.35, .65], [.5, 1.7], [1.5, 2.3]].filter(f => f.every(x => goed * x <= max) && new Set([1, ...f].map(x => toon(goed * x))).size === 3), f = kan[zaad(sleutel) % kan.length] || [.3, .6];
  const l = [1, ...f].sort((a, b) => a - b);
  return { keuzes: l.map(x => toon(goed * x)), goed: l.indexOf(1) };
}
const vast = (keuzes, goed) => ({ keuzes, goed: keuzes.indexOf(goed) });

/* ---------- beelden ---------- */
/** Per uur wat er over is en wat er nodig is, in dezelfde schaal. */
function uurbeeld(over, nodig, titel) {
  const top = Math.max(...over, ...nodig), b = v => `${(v / top * 100).toFixed(1)}%`;
  return html`<figure class="uurbeeld"><div role="img" aria-label="${titel}">${over.map((v, u) => html`<span><i class="o" style="height:${b(v)}"></i><i class="n" style="height:${b(nodig[u])}"></i></span>`)}</div><p aria-hidden="true"><span>0 uur</span><span>6</span><span>12</span><span>18</span><span>24</span></p>
    <ul class="stapelleg"><li><i style="background:var(--opwek-vlak)"></i>stroom over</li><li><i style="background:var(--vraag)"></i>stroom nodig</li></ul></figure>`;
}
/** 24 vakjes: op welke uren er genoeg stroom over is. */
const strook = (naam, l) => html`<div class="urenrij"><b>${naam}</b><span role="img" aria-label="${som(l)} van de 24 uur genoeg stroom over">${l.map((v, u) => html`<i class="${v ? 'ja' : ''}" title="${u} uur"></i>`)}</span><b>${som(l)} uur</b></div>`;

/* ---------- 1. heel Drenthe of een gemeente: genoeg stroom, verkeerd uur ---------- */
function zelfCijfers(c, i) {
  const leden = new Set(c.m.gebieden[i].leden), per = Array.from({ length: 24 }, (_, u) => c.samen.som('lente', u, leden)), over = som(per, x => x.over), nodig = som(per, x => x.nodig), weg = som(per, x => x.onderling + x.eruit);
  return { per, over, nodig, deel: over / nodig * 100, benut: weg / over * 100 };
}
const zelf = {
  id: 'zelf', icoon: 'flex', schaal: 'Heel Drenthe', kleur: 'opwek', thema: 'flex', naam: 'Genoeg stroom, verkeerd uur', lok: g => `Kan ${g} op een zonnige dag op eigen stroom draaien?`,
  plekken: c => [0, ...c.m.gemeenten].map(i => ({ id: c.m.gebieden[i].id, naam: c.m.gebieden[i].naam, gem: i ? c.m.gebieden[i].id : null, gebied: i, score: i ? 1 : 1e9 })),
  maat: (c, p) => [zelfCijfers(c, p.gebied).deel, v => `${pct(v)} over`],
  kop: 'Hoeveel er op 21 april over was, vergeleken met wat er nodig was',
  stappen(c, p) {
    const z = zelfCijfers(c, p.gebied), kaart = { kolom: 'paf', gebied: p.gebied, claims: false };
    return [
      { vooraf: 'Het is 21 april, een zonnige lentedag. Sommige buurten hebben stroom over, andere hebben stroom nodig.', vraag: `Hoeveel is er in ${p.naam} over, vergeleken met wat er nodig is?`, hulp: 'Tel de hele dag bij elkaar op, dag en nacht.', ...getallen(z.deel, pct, 'a' + p.id), voor: { ...kaart, kolom: 'tl', ramp: 'opwek' }, na: { ...kaart, dag: 'lente' },
        getal: pct(z.deel), uitleg: html`<p>${z.deel >= 100 ? `Over de hele dag was er meer over dan er nodig was: ${energie(z.over)} tegen ${energie(z.nodig)}.` : z.deel >= 80 ? `Dat is bijna genoeg: ${energie(z.over)} over, ${energie(z.nodig)} nodig.` : `Er was ${energie(z.over)} over en ${energie(z.nodig)} nodig. Ook op deze dag blijft er dus stroom van buiten nodig.`} De kaart speelt die dag af: goud heeft over, paars heeft nodig.</p>` },
      { vraag: 'Hoeveel van die stroom kan op hetzelfde uur naar een buurt die hem nodig heeft?', hulp: 'Het gaat om buurten die op hetzelfde deel van het stroomnet zitten.', ...getallen(z.benut, pct, 'b' + p.id, 97), voor: { ...kaart, dag: 'lente' }, na: { ...kaart, dag: 'lente' },
        getal: pct(z.benut), uitleg: html`${uurbeeld(z.per.map(x => x.over), z.per.map(x => x.nodig), `Stroom over en stroom nodig per uur op 21 april in ${p.naam}`)}<p>Rond het middaguur heeft bijna elke buurt tegelijk over. ’s Avonds en ’s nachts heeft bijna elke buurt nodig.</p>` },
    ];
  },
  vondst(c, p) {
    const z = zelfCijfers(c, p.gebied), mis = p.gebied && ZONDER_PARKEN.includes(p.id);
    return { zin: `Op een zonnige dag heeft ${p.naam} ${pct(z.deel)} over van wat er nodig is, maar ${pct(100 - z.benut)} van die stroom komt op een uur dat geen buurt in de omgeving hem kan gebruiken.`,
      tekst: z.deel >= 80 ? 'De hoeveelheid is niet het probleem, het uur wel. Verschuiven en opslaan leveren hier dus meer op dan je zou denken.' : 'Hier spelen er twee dingen: er is te weinig stroom, en hij komt op het verkeerde uur.',
      doen: [[`Speel ook een winterdag af in ${p.naam}`, `#gebied/${p.id}?dag=winter`], ['Kijk wat batterijen in 2050 doen', '#start?naar=scenario']],
      letop: `Berekend uit metingen per buurt op één dag. Wat overblijft, gaat via het hoogspanningsnet naar elders; het is dus niet weg.${mis ? ` In ${p.naam} ontbreken grote zonneparken in de meting: in het echt is er meer over.` : ''}`, bron: ['netbeheerders-kwartierdata', 'eigen-koppelkansen'] };
  },
};

/* ---------- 2. voedingsgebied: wat er achter één station ligt ---------- */
const rijen = new WeakMap();
function stations(c) {
  if (rijen.has(c.e)) return rijen.get(c.e);
  const uit = new Map(), { m, e } = c, bij = (b, k, n, nr) => { const id = m.waarde('vg', m.eerste + b), v = e.vg[id]; if (!v || v.af < 2) return; const s = uit.get(id) || uit.set(id, { ...v, id, won: 0, ha: 0, op: leeg(), b: new Set() }).get(id); s[k] += n; if (nr != null && n) { s.op[k === 'won' ? 'wonen' : 'werken'].add(nr); s.b.add(b); } };
  e.wonen.forEach((x, nr) => { for (const [b, f] of x.b) bij(b, 'won', x.a * f, nr); });
  for (const x of e.werken) for (const [b, f] of x.b) bij(b, 'ha', x.uit * f, x.id);
  const l = [...uit.values()].filter(s => s.won >= 100 || s.ha >= 5).map(s => { const u = e.vorm.wonen.map((v, k) => v * woonMw(e, s.won) + e.vorm.werken[k] * werkMw(e, s.ha)), t = new Map(); for (const b of s.b) { const g = m.gemeenteVan(m.eerste + b); t.set(g, (t.get(g) || 0) + 1); } return { ...s, mw: Math.max(...u), gemeenten: [...t].sort((a, b) => b[1] - a[1]).map(q => q[0]) }; }).sort((a, b) => b.mw - a.mw);
  rijen.set(e, l); return l;
}
const watStation = s => opsom([s.won >= 5 ? `${nl(s.won)} woningen` : '', s.ha >= .5 ? `${hectare(s.ha)} bedrijventerrein` : ''].filter(Boolean));
const vakVan = (m, buurten) => { const v = [1e9, 1e9, -1e9, -1e9]; for (const b of buurten) { const q = m.vakken[b]; v[0] = Math.min(v[0], q[0]); v[1] = Math.min(v[1], q[1]); v[2] = Math.max(v[2], q[2]); v[3] = Math.max(v[3], q[3]); } return v; };
const station = {
  id: 'station', icoon: 'net', schaal: 'Regio', kleur: 'c-energie', thema: 'net', naam: 'Alles wacht op één station', lok: g => g ? `Hoeveel plannen wachten achter station ${g}?` : 'Achter welk station liggen de meeste plannen?',
  plekken: c => stations(c).flatMap((s, k) => s.gemeenten.map((g, j) => ({ id: s.id, naam: s.naam, gem: c.m.gebieden[g].id, gebied: g, score: s.mw - j * 1e-3, s, nr: k, hoofd: !j }))),
  maat: (c, p) => [p.s.mw, () => watStation(p.s)],
  kop: 'Andere stations met een wachtrij, en wat er in de plannen staat',
  stappen(c, p) {
    const { s } = p, l = stations(c), drie = l.slice(0, 3), keer = s.waf / s.mw, alles = leeg(), op = { ...s.op }; for (const x of l) for (const k of ['wonen', 'werken']) for (const n of x.op[k]) alles[k].add(n);
    const basis = { kolom: 'paf', gebied: 0, claims: true, lagen: ['stations'], zaak: { vraag: 'Plannen waar een wachtrij is voor stroom', vorm: [], op: alles } }, dicht = { ...basis, vak: vakVan(c.m, s.b), zaak: { vraag: `Plannen achter station ${s.naam}`, vorm: [], op } }, won = s.won >= 20;
    const eerste = !p.nr ? { vooraf: 'De kaart toont alle bouwplannen in gebieden waar nu een wachtrij is voor extra stroom.', vraag: 'Achter welk station liggen de meeste nieuwe woningen en bedrijven?', hulp: '', ...vast(drie.map(x => x.naam).sort((a, b) => a.localeCompare(b, 'nl')), s.naam), getal: s.naam }
      : { vraag: won ? `Hoeveel nieuwe woningen staan er gepland achter station ${s.naam}?` : `Hoeveel hectare bedrijventerrein is er nog uit te geven achter station ${s.naam}?`, hulp: 'Voor extra stroom is daar nu een wachtrij.', ...getallen(won ? s.won : s.ha, won ? v => nl(v) : hectare, 's' + s.id), getal: won ? nl(s.won) : hectare(s.ha) };
    return [
      { ...eerste, voor: p.nr ? { ...dicht, zaak: basis.zaak } : basis, na: dicht, uitleg: html`<p>Station ${s.naam} voedt een gebied met plannen voor ${watStation(s)}. Op het drukste uur vragen die samen ongeveer ${mw(s.mw)}.</p>` },
      { vooraf: `In de wachtrij bij ${s.naam} staan al aanvragen. Openbaar is alleen het totaal.`, vraag: 'Hoeveel keer zoveel vermogen is dat als deze plannen samen?', hulp: '', ...getallen(keer, v => `${nl(v, v < 10 ? 1 : 0)} keer`, 'w' + s.id), voor: dicht, na: dicht, getal: `${nl(keer, keer < 10 ? 1 : 0)} keer`,
        uitleg: html`${balken([{ naam: 'Plannen op de kaart', v: s.mw, tekst: mw(s.mw) }, { naam: 'In de wachtrij', v: s.waf, tekst: mw(s.waf) }], { kleur: 'var(--c-energie)' })}<p>Wie er in de rij staat, is niet openbaar. Niet elke aanvraag wordt een project, en of deze plannen er al bij zitten weten we niet.</p>` },
    ];
  },
  vondst(c, { s }) {
    const g = c.m.gebieden[s.gemeenten[0]];
    return { zin: `Achter station ${s.naam} liggen plannen voor ${watStation(s)}. In de wachtrij staat al ${nl(s.waf / s.mw, s.waf / s.mw < 10 ? 1 : 0)} keer zoveel vermogen als die plannen samen vragen.`,
      tekst: `${s.oaf ? `De capaciteitskaart noemt ${s.oaf} als verwacht jaar voor nieuwe ruimte.${parseInt(s.oaf, 10) <= new Date().getFullYear() ? ' Vraag na of dat gehaald wordt.' : ''}` : 'Wanneer er weer ruimte komt, is nog niet bekend.'} Een goede vraag voor de netbeheerder: zitten deze plannen al in de rij?`,
      doen: [[`Bekijk het net in ${g.naam}`, `#thema/net?g=${g.id}`], [`Alle plannen in ${g.naam}`, `#thema/ruimte?g=${g.id}`]],
      letop: 'De vraag van de plannen is een schatting met vaste kentallen. Of een aansluiting eerder kan, bepaalt de netbeheerder per plan.', bron: ['capaciteitskaart', 'woningbouwkaart', 'ibis', 'eigen-effecten'] };
  },
};

/* ---------- 3. gemeente: warmte bij nieuwbouw ---------- */
function warmteCijfers(c, i) {
  const leden = new Set(c.m.gebieden[i].leden), l = c.e.wonen.map((x, nr) => ({ x, nr, n: x.a * som(x.b, ([b, f]) => leden.has(b) ? f : 0) })).filter(q => q.n >= 1), kies = f => l.filter(q => f(q.x)), T = l2 => Math.round(som(l2, q => q.n));
  const gwb = kies(x => x.gwb), beide = kies(x => x.gwb && x.warmte), warm = kies(x => x.warmte), bron = new Map(); for (const q of beide) { const n = WARMTE[q.x.warmte[0]](q.x.warmte[1]); bron.set(n, (bron.get(n) || 0) + q.n); }
  return { l, gwb, beide, warm, n: T(l), nGwb: T(gwb), nBeide: T(beide), nWarm: T(warm), bron: [...bron].sort((a, b) => b[1] - a[1]) };
}
const warmte = {
  id: 'warmte', icoon: 'warmte', schaal: 'Gemeente', kleur: 'c-water', thema: 'warmte', naam: 'Warmte die er al ligt', lok: g => `Waarmee worden de nieuwe huizen in ${g} warm als boren niet mag?`,
  plekken: c => c.m.gemeenten.map(i => ({ i, z: warmteCijfers(c, i) })).filter(q => q.z.nGwb >= 20).map(({ i, z }) => ({ id: c.m.gebieden[i].id, naam: c.m.gebieden[i].naam, gem: c.m.gebieden[i].id, gebied: i, score: z.nBeide * 100 + z.nGwb, z })),
  maat: (c, p) => [p.z.nGwb, v => `${nl(v)} woningen`],
  kop: 'Gemeenten met nieuwbouw waar een bodemwarmtepomp niet mag',
  stappen(c, p) {
    const { z } = p, op = l => ({ ...leeg(), wonen: new Set(l.map(q => q.nr)) }), basis = { kolom: 'paf', gebied: p.gebied, claims: true }, extra = z.nGwb * (c.e.ken.lucht - c.e.ken.bodem) / 1000, veel = z.nBeide >= 20;
    const na = { ...basis, zaak: { vraag: 'Bodemwarmtepomp mag niet', vorm: ['gwb'], op: op(z.gwb) } };
    return [
      { vooraf: 'Een bodemwarmtepomp is zuinig met stroom, maar waar het grondwater beschermd is, mag je niet diep boren.', vraag: `Voor hoeveel van de ${nl(z.n)} geplande woningen in ${p.naam} geldt dat?`, hulp: '', ...getallen(z.nGwb, v => nl(v), 'g' + p.id, z.n), voor: { ...basis, zaak: { vraag: 'Geplande woningen', vorm: [], op: op(z.l) } }, na,
        getal: `${nl(z.nGwb)} woningen`, uitleg: html`<p>Het blauw gestreepte gebied beschermt het grondwater. Dieper dan 3 meter boren voor bodemenergie mag daar niet. Met luchtwarmtepompen vragen deze huizen op een koude dag samen ongeveer ${mw(extra)} meer stroom.</p>` },
      veel ? { vooraf: 'Dan maar meer stroom? Misschien niet. Een warmtenet of rioolwaterzuivering kan ook warmte leveren.', vraag: 'Voor hoeveel van die woningen ligt zo’n bron dichtbij?', hulp: '', ...getallen(z.nBeide, v => nl(v), 'h' + p.id, z.nGwb * 1.001), voor: na, na: { ...basis, lagen: ['warmtenetten', 'warmtebronnen'], zaak: { vraag: 'Bodemwarmtepomp mag niet, andere warmte dichtbij', vorm: ['gwb'], op: op(z.beide) } },
        getal: `${nl(z.nBeide)} woningen`, uitleg: html`<p>Ze liggen vlak bij ${opsom(z.bron.slice(0, 2).map(([n, v]) => `${n} (${nl(v)} woningen)`))}. Een woning op een warmtenet vraagt op koude dagen veel minder stroom.</p>` }
        : { vooraf: 'Dan maar meer stroom? Misschien niet. Een warmtenet of rioolwaterzuivering kan ook warmte leveren.', vraag: 'Ligt zo’n bron dicht bij deze woningen?', hulp: '', ...vast(['Ja, voor de meeste', z.nBeide ? 'Voor een paar' : 'Nee, die staat niet in de gegevens'], z.nBeide ? 'Voor een paar' : 'Nee, die staat niet in de gegevens'), voor: na, na: { ...na, lagen: ['warmtenetten', 'warmtebronnen'] }, getal: z.nBeide ? `${nl(z.nBeide)} woningen` : 'Geen bekende bron',
          uitleg: html`<p>We vonden ${z.nBeide ? 'bijna ' : ''}geen warmtenet of zuivering vlak bij deze plannen.${z.nWarm >= 20 ? ` Voor ${nl(z.nWarm)} andere nieuwe woningen in ${p.naam} is die er wel.` : ''} Restwarmte van bedrijven staat niet in openbare bronnen. Misschien weet jij er een.</p>` },
    ];
  },
  vondst(c, p) {
    const { z } = p, veel = z.nBeide >= 20;
    return { zin: veel ? `In ${p.naam} mag voor ${nl(z.nGwb)} nieuwe woningen geen bodemwarmtepomp komen, maar voor ${nl(z.nBeide)} daarvan ligt een andere warmtebron dichtbij.` : `In ${p.naam} mag voor ${nl(z.nGwb)} nieuwe woningen geen bodemwarmtepomp komen, en een andere warmtebron is ${z.nBeide ? 'er maar voor een paar' : 'nog niet bekend'}.`,
      tekst: veel ? 'Drinkwater, nieuwbouw en warmte komen hier op één plek samen. Wie dat gesprek voert voordat de straat opengaat, kan de buizen meteen meenemen.' : 'Dat is een open vraag die je vroeg wilt stellen: zijn er bedrijven, water of kassen in de buurt met warmte over?',
      doen: [['Lees wat beide kanten willen', `#thema/ruimte?g=${p.id}&z=water`], [`Bekijk warmte in ${p.naam}`, `#thema/warmte?g=${p.id}`]],
      letop: 'Of er genoeg warmte is en wat het kost, is niet onderzocht. Plannen zonder precieze plek zijn bij benadering ingetekend.', bron: ['woningbouwkaart', 'provincies-water', 'omgevingsverordening', 'rvo-warmtenetten', 'eigen-effecten'] };
  },
};

/* ---------- 4. bedrijventerrein: wie past er nog bij ---------- */
const terreinen = c => [...c.ter.values()].filter(x => c.sec[x.id]?.piek && !zwak(c.sec[x.id])), gemId = (c, naam) => c.m.gebieden[c.m.gemeenten.find(i => c.m.gebieden[i].naam === naam)];
const profielen = new Map(), profiel = (c, id) => { if (!profielen.has(id)) { const t = c.sec[id]; profielen.set(id, { ...reken(t, c.p), moment: `op een ${t.piek[1]} in de ${t.piek[0]} rond ${t.piek[2]} uur` }); } return profielen.get(id); };
const terreinkaart = (c, x, meer = {}) => { const r = (meer.ruim || 1.2) * KM; return { kolom: 'paf', gebied: gemId(c, x.gem).i, claims: true, vak: [x.c[0] - r, x.c[1] - r, x.c[0] + r, x.c[1] + r], licht: c.vlak.get(x.id), ...meer }; };
const NACHT = 'laden-nacht', BASIS = { seizoen: 0, dag: 0, erbij: '', groot: 20, zon: 0, accu: 0 };
const zonwinst = (c, id) => { const r = profiel(c, id); return (1 - Math.max(...anders(r, c.p, c.zon, { ...BASIS, zon: 100 })) / r.piek) * 100; };
const buur = {
  id: 'buur', icoon: 'werken', schaal: 'Bedrijventerrein', kleur: 'c-werken', thema: 'werken', naam: 'De buur die niemand merkt', lok: g => `Welk nieuw bedrijf past op ${g} zonder dat de piek groeit?`,
  plekken: c => terreinen(c).map(x => ({ id: x.id, naam: x.n, gem: gemId(c, x.gem).id, gebied: gemId(c, x.gem).i, x, score: x.id === '447' ? 1e9 : x.uit * 10 + x.netto / 100 })),
  maat: (c, p) => [p.x.uit, v => v ? `${hectare(v)} vrij` : 'geen grond vrij'],
  kop: 'Andere bedrijventerreinen, met hoeveel grond er nog uit te geven is',
  stappen(c, p) {
    const r = profiel(c, p.id), t = c.sec[p.id], v = zonwinst(c, p.id), l = past(r, c.p), mis = l.filter(x => x.s !== 'continu' && !x.s.startsWith('laden')).at(-1), midden = l.find(x => x.s !== NACHT && x.v > 30 && x.v < 97 && x.s !== mis.s) || l[1], kaart = terreinkaart(c, p.x, { zaak: { vraag: `Bedrijventerrein ${p.naam}`, vorm: [], op: { ...leeg(), werken: new Set([p.id]) } } });
    const drie = [NACHT, midden.s, mis.s].sort((a, b) => zaad(a + p.id) - zaad(b + p.id)), top = l.filter(x => x.s !== 'continu');
    return [
      { vooraf: `${p.naam} vraagt de meeste stroom ${r.moment}. Leg er zonnepanelen neer met evenveel vermogen als die piek.`, vraag: 'Hoeveel lager wordt de piek van het jaar?', hulp: r.kw ? '' : 'Eén bedrijf gebruikt hier het meeste. Daarom zie je alleen percentages.', ...vast([pct(v), '25%', '60%'], pct(v)), voor: kaart, na: kaart, getal: pct(v),
        uitleg: html`${uitslag(r, c.p, c.zon, { ...BASIS, zon: 100 })}<p>${t.piek[0] === 'winter' ? 'De piek valt in de winter, en dan levert zon weinig.' : 'De piek valt op uren waarop de zon niet genoeg helpt.'} Panelen leveren wel stroom op, maar maken de aansluiting nauwelijks kleiner.</p>` },
      { vooraf: 'Er komt een bedrijf bij. De piek daarvan is een vijfde van die van het hele terrein.', vraag: 'Van welk bedrijf merkt het net niets?', hulp: 'Denk aan het uur, niet aan de hoeveelheid.', ...vast(drie.map(s => KORT[s]), KORT[NACHT]), voor: kaart, na: kaart, getal: KORT[NACHT],
        uitleg: html`${balken([...top.slice(0, 4), ...top.slice(-2)].map(x => ({ naam: KORT[x.s], v: x.v, tekst: `${nl(x.v)}%` })), { max: 100, kleur: 'var(--vraag)' })}<p>De balk laat zien hoeveel van de eigen piek van een nieuw bedrijf boven op de piek van ${p.naam} komt. Wie ’s nachts laadt, zit in het dal.</p>` },
    ];
  },
  vondst(c, p) {
    const v = zonwinst(c, p.id);
    return { zin: `Op ${p.naam} halen zonnepanelen met evenveel vermogen als de piek daar maar ${pct(v)} van af. Een laadplein dat ’s nachts laadt, past er wel bij zonder dat de piek groeit.`,
      tekst: p.x.uit ? `Er is nog ${hectare(p.x.uit)} vrij. Het uur waarop een nieuw bedrijf stroom nodig heeft, telt hier zwaarder dan hoeveel het gebruikt.` : 'Er is geen grond meer vrij, maar ook bedrijven die er al zitten kunnen vrachtwagens ’s nachts laden.',
      doen: [['Probeer andere bedrijven en een batterij', `#terrein/${p.id}`], ['Vergelijk de terreinen in de gemeente', `#thema/werken?g=${p.gem}`]],
      letop: 'Gerekend met gemiddelden per sector. Voor een gedeelde aansluiting zijn de kwartiergegevens van de bedrijven zelf nodig.', bron: ['eigen-sectoren', 'liander-sectorprofielen', 'overture', 'ibis', 'knmi'] };
  },
};

/* ---------- 5. bedrijventerrein: stroom van de buren ---------- */
const burenUren = new Map();
/** Op welke uren de buurten binnen 3 kilometer genoeg over hebben voor het hele terrein, op een gemiddelde zomer- en winterdag. */
function burenCijfers(c, x) {
  if (burenUren.has(x.id)) return burenUren.get(x.id);
  const r = profiel(c, x.id), bij = c.samen.plek.map((q, i) => [i, afstand(q, x.c)]).filter(q => q[1] <= 3).map(q => q[0]), over = (d, u) => som(bij, i => Math.max(0, -c.samen.uur(d, u)[i])) * 1000;
  const dag = (d, s) => Array.from({ length: 24 }, (_, u) => over(d, u) >= r.samen[s * 72 + u] ? 1 : 0), avond = c.samen.uur('winter', 18), grootst = bij.slice().sort((a, b) => avond[a] - avond[b])[0], uit = { zomer: dag('zomer', 2), winter: dag('winter', 0), bron: grootst == null ? null : c.m.buurt(grootst).naam };
  burenUren.set(x.id, uit); return uit;
}
const buren = {
  id: 'buren', icoon: 'opwek', schaal: 'Bedrijventerrein', kleur: 'opwek', thema: 'opwek', naam: 'Stroom van over de sloot', lok: g => `Hoe lang kan ${g} op de stroom van de buren draaien?`,
  plekken: c => terreinen(c).filter(x => !c.sec[x.id].een && c.sec[x.id].gwh && c.bt.get(x.id)?.sn >= 500).map(x => ({ id: x.id, naam: x.n, gem: gemId(c, x.gem).id, gebied: gemId(c, x.gem).i, x, score: x.id === '120001' ? 1e9 : c.bt.get(x.id).sn })),
  maat: (c, p) => [som(burenCijfers(c, p.x).zomer), v => `${v} uur per zomerdag`],
  kop: 'Andere terreinen met buurten die stroom over hebben',
  stappen(c, p) {
    const z = burenCijfers(c, p.x), a = som(z.zomer), b = som(z.winter), parken = c.e.zon.filter(q => afstand(q.c, p.x.c) <= 3.5);
    const kaart = terreinkaart(c, p.x, { ruim: 3.4, kolom: 'tl', ramp: 'opwek', claims: false, relief: false, lagen: b >= 12 ? ['zonneparken', 'warmtebronnen'] : ['zonneparken'] }), uren = (n, k) => { const l = [...new Set([n, ...(n < 3 ? [n + 4, n + 9] : n > 20 ? [n - 7, n - 13] : zaad(k) % 2 ? [n - Math.min(n, 5), n + 4] : [n + 3, Math.min(24, n + 8)])])].filter(v => v >= 0 && v <= 24).sort((x, y) => x - y); return vast(l.map(v => `${v} uur`), `${n} uur`); };
    return [
      { vooraf: 'Het is een gemiddelde zomerdag. Buurten binnen 3 kilometer hebben soms stroom over.', vraag: `Hoeveel uur per dag is dat genoeg voor heel ${p.naam}?`, hulp: parken.length ? `Het omlijnde vlak is het terrein. In de omgeving ${parken.length === 1 ? 'ligt één zonnepark' : `liggen ${parken.length} zonneparken`}.` : 'Het omlijnde vlak is het terrein.', ...uren(a, 'z' + p.id), voor: kaart, na: kaart, getal: `${a} uur`, uitleg: html`${strook('Zomer', z.zomer)}<p>Elk vakje is een uur, van middernacht tot middernacht. Goud betekent dat er genoeg over is.</p>` },
      { vraag: 'Hoeveel uur is het genoeg op een gemiddelde winterdag?', hulp: '', ...uren(b, 'w' + p.id), voor: kaart, na: kaart, getal: `${b} uur`, uitleg: html`${strook('Zomer', z.zomer)}${strook('Winter', z.winter)}<p>${b >= 12 ? `Ook ’s winters en ’s nachts is er stroom over. Dat kan geen zon zijn. In de avond komt het meeste uit ${z.bron}.${/tuinbouw/i.test(z.bron) ? ' Dat past bij kassen die met een gasmotor zelf warmte en stroom maken.' : ' Welke bron dat is, staat niet in de open gegevens.'}` : b ? 'Alleen midden op de dag is er dan genoeg.' : 'Dan is er op geen enkel uur genoeg. Juist in de winter vraagt een bedrijventerrein meestal het meeste.'}</p>` },
    ];
  },
  vondst(c, p) {
    const z = burenCijfers(c, p.x), a = som(z.zomer), b = som(z.winter);
    return { zin: b >= 12 ? `Rond ${p.naam} is op een winterdag ${b === 24 ? 'dag en nacht' : `${b} uur`} genoeg stroom over voor het hele terrein, ook als de zon niet schijnt.` : `${p.naam} kan op een zomerdag ${a} uur draaien op stroom die buren over hebben, en op een winterdag ${b ? `${b} uur` : 'geen enkel uur'}.`,
      tekst: b >= 12 ? 'Een bron die ook in de winter levert, is zeldzaam. Het loont om uit te zoeken wat het is en hoe lang die blijft.' : 'Een energiehub met de buren scheelt hier dus stroom in de zomer, maar maakt de aansluiting voor de winter niet kleiner.',
      doen: [['Volg zulke stroom uur voor uur, bij Coevorden', '#zonnepark'], [`Alles over ${p.naam}`, `#terrein/${p.id}`]],
      letop: 'Een vergelijking van hoeveelheden per uur: gemeten overschot per buurt tegen een schatting van het terrein. Of de stroom er echt heen kan, hangt af van kabels en afspraken.', bron: ['netbeheerders-kwartierdata', 'eigen-sectoren', 'osm', 'eigen-koppelkansen'] };
  },
};

export const VONDSTEN = [zelf, station, warmte, buur, buren];
export const VONDST = Object.fromEntries(VONDSTEN.map(v => [v.id, v]));

/** De plek waar een speurtocht begint: de sterkste in deze gemeente, of anders de sterkste van Drenthe. */
export function besteplek(c, v, gem) { const l = v.plekken(c).filter(p => !gem || p.gem === gem).sort((a, b) => b.score - a.score); return l[0] || null; }
/** Hoe een plek in een vraag heet. */
export const lokzin = (v, p) => hoofdletter(v.lok(v.id === 'station' && !p.nr ? null : p.naam));

/* ---------- wat de bezoeker al vond ---------- */
const lezen = (k, niets) => { try { return JSON.parse(localStorage.getItem(k)) ?? niets; } catch { return niets; } }, schrijf = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* de browser bewaart niets */ } };
export const gevonden = () => lezen('vondsten', {});
export const bewaarVondst = (v, p, zin) => { const l = gevonden(); l[`${v}|${p}`] = { zin, op: new Date().toISOString().slice(0, 10) }; schrijf('vondsten', l); };
export const wisVondsten = () => schrijf('vondsten', {});
/** De gemeente die iemand eerder koos; de hele site begint daar. */
export const eigenGemeente = m => { const id = lezen('gemeente', null); return m.gemeenten.some(i => m.gebieden[i].id === id) ? id : null; };
export const kiesGemeente = id => schrijf('gemeente', id || null);
