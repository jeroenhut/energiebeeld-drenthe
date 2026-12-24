/**
 * Wat ruimteclaims met het energiebeeld doen, en waar ze elkaar in de weg zitten of juist helpen.
 * Voor het thema Ruimte, de andere thema's, de gebiedspagina, het dossier en de uitleg op de kaart.
 *
 * De aantallen komen uit data/effecten.json (scripts/site/bouw_effecten.py). Wat ze betekenen, hebben wij erbij gezet.
 */
import { html, nl, nlv, opsom, icoon, energie } from '../kern/basis.js';
import { json } from '../kern/data.js';
import { Samen } from '../kern/samen.js';
import { dagstapel } from '../kern/grafiek.js';
import { teken, SOORTEN } from '../kaart/ruimteclaims.js';
import { laadOpgaven, opgavenHier, opgaveThema } from './opgaven.js';
import { soortVan } from '../kaart/opgavenkaart.js';
import { bronregel, haal } from '../paginas/bronnen.js';

/** Wat een soort ruimteclaim met de vier delen van het energiebeeld doet. */
export const EFFECT = {
  wonen: 'Nieuwe woningen krijgen geen aardgas. Met een warmtepomp vraagt een woning op een koude avond gemiddeld ongeveer 1,8 kilowatt van het net. Met een warmtenet is dat een stuk minder.',
  werken: 'Een nieuw bedrijventerrein vraagt naar schatting 30 kilowatt per hectare op het drukste uur, meestal op een winterochtend. Hoeveel het echt wordt, hangt af van de bedrijven die er komen.',
  energie: 'Stations en kabels maken ruimte voor nieuwe woningen en bedrijven. Zonneparken en molens leveren stroom, maar hebben daar zelf ook een plek op het net voor nodig.',
  water: 'Water vraagt zelf weinig energie, maar bepaalt wat er in de bodem kan. In een grondwaterbeschermingsgebied mag geen bodemenergiesysteem dieper dan 3 meter. Veen zakt in als het droogvalt.',
  erfgoed: 'Oud landschap en erfgoed vragen geen stroom, maar bepalen mee hoe hoog, hoe groot en hoe zichtbaar een zonnepark, molen of station mag zijn.',
  natuur: 'Natuur vraagt geen stroom, maar bepaalt wel waar stations, kabels, zonneparken en windmolens kunnen komen, en hoeveel stikstof de bouw mag uitstoten.',
  land: 'Elektrisch rijden op het spoor en de weg vraagt stroom op vaste plekken. Rond het vliegveld en oefenterreinen is minder mogelijk met bouwen en windmolens.',
};

/** Per tweetal soorten: wat kan botsen, en wat kan helpen. */
const PAREN = {
  'wonen-werken': ['Ze vragen allebei ruimte op hetzelfde station. Bij zware bedrijven is ook afstand nodig, vanwege geluid en veiligheid.', 'Woningen pieken in de avond, bedrijventerreinen in de ochtend. Achter één station tellen die pieken dus niet volledig op. En bedrijven kunnen warmte over hebben voor woningen.'],
  'wonen-energie': ['Op de strook voor een kabel, leiding of station kun je niet bouwen. Komt de verzwaring later dan de woningen, dan wacht de wijk op stroom.', 'Wie wijk en station samen tekent, legt de grond op tijd vast. Een batterij in de buurt kan de avondpiek van woningen verlagen.'],
  'wonen-water': ['In beschermd grondwatergebied mag geen bodemenergiesysteem dieper dan 3 meter. Een luchtwarmtepomp vraagt op een koude dag meer stroom: 0,7 tegen 0,4 kilowatt per nieuwe woning.', 'Gezuiverd rioolwater kan een warmtenet voeden. Water en groen in de wijk houden het in de zomer koeler, en dat scheelt airco’s.'],
  'wonen-natuur': ['Vlak bij kwetsbare natuur telt de stikstof van de bouw zwaar mee. Een plan kan daardoor later klaar zijn dan de aansluiting op het net.', 'Elektrisch bouwen en wonen zonder gas stoten minder stikstof uit. Groen in de wijk geeft schaduw en houdt water vast.'],
  'wonen-land': ['Geluid en veiligheid rond spoor, vliegveld en oefenterrein bepalen mee waar woningen kunnen.', 'Wonen bij een station scheelt autoritten, en dus stroom om te laden.'],
  'werken-energie': ['Bedrijven en zonneparken vragen allebei een zware aansluiting, vaak op hetzelfde station.', 'Een terrein naast een zonnepark kan de stroom direct gebruiken, vooral in de zomer. In de winter, als de meeste terreinen pieken, helpt zon weinig.'],
  'werken-water': ['Koelen of verwarmen met bodemenergie mag in beschermd grondwatergebied niet dieper dan 3 meter. Ook bedrijven vragen om drinkwater.', 'Een waterzuivering en bedrijven kunnen warmte, biogas en gezuiverd water uitwisselen.'],
  'werken-natuur': ['Een bedrijf dat stikstof uitstoot, heeft bij kwetsbare natuur weinig ruimte. Overstappen op stroom kan dat oplossen, maar vraagt weer ruimte op het net.', 'Bedrijven die van gas af gaan en elektrisch rijden, stoten minder stikstof uit. Dat kan ook andere plannen ruimte geven.'],
  'werken-land': ['Een laadplein, goederenvervoer en een terrein vragen op dezelfde plek een zware aansluiting.', 'Een laadplein bij een terrein langs de weg kan een aansluiting delen: bedrijven vooral overdag, vrachtwagens vooral ’s nachts.'],
  'energie-water': ['Zware fundamenten passen slecht in nat land, en voor heien en boren in beschermd grondwatergebied gelden regels.', 'Een zonnepark heeft geen mest nodig. Dat kan het grondwater eronder schoner houden.'],
  'energie-natuur': ['Kabels moeten om natuur heen of eronderdoor, en een station of park mag de natuur niet schaden.', 'Een zonnepark met brede groene randen kan natuurgebieden met elkaar verbinden. Minder gas en diesel betekent ook minder stikstof.'],
  'energie-land': ['Rond vliegveld Eelde kan weinig wind. Spoor, weg en kabels zoeken vaak dezelfde strook.', 'Langs spoor en weg kunnen kabels en zonnepanelen mee, zoals bij de Zonneroute A37.'],
  'wonen-erfgoed': ['Een nieuwe wijk kan een es, een laan of een vergezicht laten verdwijnen. Panelen en buitenunits vallen bij oude huizen meer op.', 'Een oud gebouw dat een nieuwe functie krijgt, blijft bestaan. Een warmtenet onder de grond laat daken en gevels met rust.'],
  'werken-erfgoed': ['Grote hallen zijn van ver te zien in een open landschap.', 'Een rand met bomen en houtwallen past een terrein in, en geeft schaduw en minder koelvraag.'],
  'energie-erfgoed': ['Molens, masten en zonneparken veranderen het uitzicht voor tientallen jaren.', 'De provincie vraagt bij een zonnepark om een plan dat bij het landschap past. Houtwallen en hagen kunnen zo terugkomen.'],
  'water-erfgoed': ['Meer water in een beekdal kan oude resten in de bodem of een oude verkaveling veranderen.', 'Nat houden beschermt juist wat er in veen en beekdal bewaard is gebleven.'],
  'natuur-erfgoed': ['Bos planten kan een open es of heide dichtmaken.', 'Heide, houtwallen en beekdalen zijn natuur en erfgoed tegelijk. Eén plan kan beide helpen.'],
  'land-erfgoed': ['Een nieuwe spoorlijn of weg knipt oude verbindingen door.', 'Een oud spoor of kanaal kan opnieuw gebruikt worden, bijvoorbeeld als strook voor kabels.'],
  'natuur-water': ['Meer grondwater oppompen kan natuur droger maken. Dat maakt de keuze voor plekken kleiner, ook voor energie.', 'Natte beekdalen houden water vast en vullen het grondwater aan. Ze laten ook vroeg zien waar een station of zonnepark niet past.'],
  'land-water': ['Een spoorlijn of weg door een beekdal moet ruimte laten voor water. Dat geldt ook voor kabels die meelopen.', 'Wie spoor, waterberging en een kabelstrook in één keer ontwerpt, hoeft de grond maar één keer open te maken.'],
  'land-natuur': ['Een spoorlijn of oefenterrein geeft geluid en kan natuur doorsnijden. Natuur die daarvoor elders terugkomt, vraagt ook weer grond.', 'Groene bermen langs spoor en weg verbinden natuur. Elektrisch rijden stoot geen stikstof uit.'],
};
const NAAM = Object.fromEntries(SOORTEN.map(s => [s.id, s.naam]));
/** [kan botsen, kan helpen] voor twee soorten claims. */
export const paar = (a, b) => PAREN[`${a}-${b}`] || PAREN[`${b}-${a}`];

let klaar;
export const laadEffecten = m => klaar ||= Promise.all([json('effecten'), json('lagen/net'), json('lagen/ruimte'), json('sectoren/terreinen'), laadOpgaven(m), haal()])
  .then(([d, net, ruimte, sectoren, opgaven]) => ({ ...d, vg: net.vg, projecten: ruimte.projecten, sectoren: sectoren.t, opgaven })).catch(e => { klaar = null; throw e; });

/** Megawatt in gewone woorden: klein in kilowatt. */
export const mw = v => v < .995 ? `${nl(Math.round(v * 100) * 10)} kilowatt` : `${nl(v, v < 10 ? 1 : 0)} megawatt`;
export const woonMw = (e, n) => n * e.ken.woning / 1000, werkMw = (e, ha) => ha * e.ken.ha / 1000;
const hectare = v => nl(v, v < 10 ? 1 : 0) + ' hectare';
/** Deel van een plan dat voor 2031 klaar moet zijn. */
export const vroeg = x => { const som = x.f.reduce((a, b) => a + b, 0); return som ? x.f[0] / som : 0; };
/** Pieken van woningen en terreinen samen, per uur van een koude dag, in MW. */
const uren = (e, won, ha) => e.vorm.wonen.map((v, u) => woonMw(e, won) * v + werkMw(e, ha) * e.vorm.werken[u]);

/** Woningen en hectares in de plannen van een gebied. Een plan zonder vaste buurt telt naar rato mee in de buurten van zijn wijk. */
export function plannen(e, m, i) {
  const leden = new Set(m.gebieden[i].leden), deel = x => x.b.reduce((s, [b, f]) => s + (leden.has(b) ? f : 0), 0);
  return { won: Math.max(m.waarde('wbn', i) || 0, e.los[m.gebieden[i].id] || 0, Math.round(e.wonen.reduce((s, x) => s + x.a * deel(x), 0))), ha: m.waarde('uitg', i) || 0 };
}

/** Hoeveel megawatt alle plannen op het drukste uur van een koude dag samen extra vragen. */
export const extraPiek = (e, m, i) => { const { won, ha } = plannen(e, m, i); return Math.max(...uren(e, won, ha)); };

/** De grootste drie met naam, en hoeveel er nog zijn: 'A (40), B (12) en nog 4 andere'. */
function noem(lijst, f, hoeveel = 3) {
  const l = [...lijst].sort((a, b) => b.n - a.n), kop = l.slice(0, l.length === hoeveel + 1 ? hoeveel + 1 : hoeveel).map(q => `${q.x.n} (${f(q.n)})`), rest = l.length - kop.length;
  return rest ? `${kop.join(', ')} en nog ${rest} andere` : opsom(kop);
}
const som = l => l.reduce((s, q) => s + q.n, 0), hoofd = t => t[0].toUpperCase() + t.slice(1);

export const WARMTE = { zuivering: n => `de rioolwaterzuivering ${n}`, net: n => `het warmtenet ${n}`, plan: n => `een warmtenet dat wordt voorbereid (${n})` };

/**
 * Waar plannen in een gebied elkaar raken: { kant: 'weg' | 'help', soorten, themas, titel, tekst, bron }.
 * `soorten` zijn soorten ruimteclaims; `themas` de thema's van de site waar het punt over gaat, het eerste is het hoofdthema.
 */
export function raakvlakken(e, m, i) {
  const binnen = m.ligtIn(i), g = m.gebieden[i], leden = new Set(g.leden), W = (k, j = i) => m.waarde(k, j), uit = [];
  const voeg = (kant, soorten, themas, titel, tekst, bron, id) => uit.push({ kant, soorten, themas, titel, tekst, bron, id });
  const deel = x => x.b.reduce((s, [b, f]) => s + (leden.has(b) ? f : 0), 0), in_ = (lijst, k, min) => lijst.map(x => ({ x, n: x[k] * deel(x) })).filter(q => q.n >= min);
  const groot = !['wijk', 'buurt'].includes(g.soort), minWon = groot ? 20 : 5, minHa = groot ? 2 : .5;          // kleine aantallen tellen alleen op een kleine schaal
  const wonen = in_(e.wonen, 'a', 1), werken = in_(e.werken, 'uit', .1), kies = (l, f) => l.filter(q => f(q.x));
  const alleen = werken.length === 1 && g.soort === 'buurt';

  /* ---------- in de weg ---------- */
  // Dezelfde wachtrij: per voedingsgebied woningen en hectares samen, met het jaar waarin er ruimte komt.
  const rij = new Map(), bij = (b, f, k, n, vr = 0) => {
    const j = m.eerste + b, id = W('vg', j); if (!leden.has(b) || !e.vg[id] || (W('naf', j) ?? 0) < 2) return;
    const v = rij.get(id) || rij.set(id, { ...e.vg[id], won: 0, ha: 0, vroeg: 0 }).get(id); v[k] += n * f; v.vroeg += vr * f;
  };
  for (const x of e.wonen) for (const [b, f] of x.b) bij(b, f, 'won', x.a, x.a * vroeg(x));
  for (const x of e.werken) for (const [b, f] of x.b) bij(b, f, 'ha', x.uit);
  const vol = [...rij.values()].map(v => ({ ...v, mw: woonMw(e, v.won) + werkMw(e, v.ha) })).sort((a, b) => b.mw - a.mw), T = k => vol.reduce((s, v) => s + v[k], 0);
  if (T('won') >= minWon || T('ha') >= minHa) {
    const jaren = new Map(), w = T('won') >= minWon, h = T('ha') >= minHa, wat = v => opsom([v.won >= 5 ? `${nl(v.won)} woningen` : '', v.ha >= .5 ? hectare(v.ha) : ''].filter(Boolean)), l = vol.filter(v => wat(v)), geen = l.filter(v => v.af === 3 && !v.oaf), wel = l.filter(v => v.oaf).sort((a, b) => a.oaf - b.oaf);
    for (const v of wel) jaren.set(v.oaf, [...jaren.get(v.oaf) || [], v.naam]);
    voeg('weg', [...w ? ['wonen'] : [], ...h ? ['werken'] : [], 'energie'], ['net', ...w ? ['wonen'] : [], ...h ? ['werken'] : []], w && h ? 'Woningen en bedrijven wachten op dezelfde ruimte op het net' : w ? 'Woningen waar een wachtrij is voor stroom' : 'Bedrijventerrein waar een wachtrij is voor stroom',
      `${opsom([w ? `${nl(T('won'))} woningen in plannen` : '', h ? `${hectare(T('ha'))} uitgeefbaar bedrijventerrein` : ''].filter(Boolean))} ${w ? 'liggen' : 'ligt'} waar een wachtrij is voor extra afname. ${l.length === 1 ? `Dat is allemaal voedingsgebied ${l[0].naam}, en vraagt op het drukste uur ongeveer ${mw(l[0].mw)}.` : `Per voedingsgebied: ${l.slice(0, 3).map(v => `${v.naam} met ${wat(v)}, ongeveer ${mw(v.mw)}`).join('; ')}${l.length > 3 ? `; en nog ${l.length - 3} andere` : ''}.`}${w && T('vroeg') >= 10 ? T('vroeg') > T('won') * .97 ? ' De woningen staan bijna allemaal voor 2031 op de planning.' : ` ${nl(T('vroeg'))} van de woningen staan al voor 2031 op de planning.` : ''}${geen.length ? ` Voor ${opsom(geen.map(v => v.naam))} is nog niet bekend wanneer er weer ruimte is.` : ''}${wel.length ? ` De capaciteitskaart noemt als verwacht jaar voor nieuwe ruimte ${[...jaren].map(([j, n]) => `${j} voor ${opsom(n)}`).join('; ')}.` : ''} Of een aansluiting eerder kan, bepaalt de netbeheerder per plan.`, ['woningbouwkaart', 'capaciteitskaart', 'eigen-effecten']);
  }
  const gw = kies(wonen, x => x.gwb), gn = kies(gw, x => x.warmte), gt = kies(werken, x => x.gwb);
  if (som(gw) >= minWon) voeg('weg', ['wonen', 'water'], ['warmte', 'wonen'], `${nl(som(gw))} woningen waar een bodemwarmtepomp niet mag`,
    `Deze plannen liggen in een grondwaterbeschermingsgebied: ${noem(gw, n => nl(n))}. Een bodemenergiesysteem dieper dan 3 meter is daar verboden. ${som(gw) >= 150 ? `Met luchtwarmtepompen vragen de woningen op een koude dag samen ongeveer ${mw(som(gw) * (e.ken.lucht - e.ken.bodem) / 1000)} meer dan met bodemwarmtepompen.` : 'Een luchtwarmtepomp vraagt op een koude dag meer stroom dan een bodemwarmtepomp.'} ${som(gn) >= minWon ? `Voor ${nl(som(gn))} van deze woningen ligt een warmtenet of een andere warmtebron dichtbij.` : 'Een warmtenet kan een andere mogelijkheid zijn.'}`, ['omgevingsverordening', 'kentallen-warmtepomp', 'eigen-effecten']);
  if (som(gt) >= minHa) voeg('weg', ['werken', 'water'], ['warmte', 'werken'], `Bodemenergie mag niet op ${hectare(som(gt))} uitgeefbaar bedrijventerrein`,
    `${alleen ? 'Het terrein ligt' : `${noem(gt, hectare)} ${gt.length > 1 ? 'liggen' : 'ligt'}`} in een grondwaterbeschermingsgebied. Kantoren en hallen die willen koelen en verwarmen met de bodem, moeten hier iets anders bedenken. Dat kan de stroomvraag verhogen.`, ['omgevingsverordening', 'eigen-effecten']);
  const zw = kies(wonen, x => x.zone), zt = kies(werken, x => x.zone);
  if (som(zw) >= 5 || som(zt) >= .5) voeg('weg', ['natuur', ...som(zw) >= 5 ? ['wonen'] : [], ...som(zt) >= .5 ? ['werken'] : []], [...som(zw) >= 5 ? ['wonen'] : [], ...som(zt) >= .5 ? ['werken'] : [], 'ruimte'], 'Plannen vlak bij kwetsbare natuur',
    `Binnen 500 meter van een beschermd natuurgebied dat gevoelig is voor stikstof: ${opsom([som(zw) >= 5 ? `${nl(som(zw))} woningen (${opsom(zw.slice(0, 4).map(q => q.x.n))})` : '', som(zt) >= .5 ? `${hectare(som(zt))} uitgeefbaar bedrijventerrein (${opsom(zt.slice(0, 4).map(q => q.x.n))})` : ''].filter(Boolean))}. De regels voor stikstof kunnen de bouw vertragen. Loopt een plan uit, dan staat gereserveerde ruimte op het net zo lang stil.`, ['provincies-natuur', 'eigen-effecten']);
  const st = e.net.filter(x => (x.zone || x.nnn != null || x.gwb) && binnen(...x.c));
  if (st.length) voeg('weg', ['energie', 'natuur', 'water'], ['net', 'ruimte'], st.length === 1 ? 'Een station bij natuur of beschermd grondwater' : `${st.length} stations bij natuur of beschermd grondwater`,
    `${hoofd(st.slice(0, 5).map(x => `${kort(x.n)} (${opsom([x.zone || x.nnn != null ? 'natuur' : '', x.gwb ? 'beschermd grondwater' : ''].filter(Boolean))})`).join('; '))}${st.length > 5 ? `; en nog ${st.length - 5} andere` : ''}. Onderzoek en vergunningen kunnen daar meer tijd vragen. Loopt het station uit, dan wachten ook woningen en bedrijven langer. De plek op de kaart is bij benadering.`, ['pmiek', 'eigen-effecten']);
  const sec = x => e.sectoren[x.id] || {}, sterk = x => sec(x).zeker && !/zwak|weinig/.test(sec(x).zeker), gelijk = kies(werken, x => sterk(x) && sec(x).oordeel === 'piekt tegelijk'), mix = kies(werken, x => sterk(x) && /vult|vlak/.test(sec(x).oordeel));
  if (som(gelijk) >= minHa) voeg('weg', ['werken'], ['werken', 'flex'], alleen ? 'Bedrijven die hier al zitten, pieken tegelijk' : 'Ruimte op terreinen waar bedrijven al tegelijk pieken',
    `Op ${noem(gelijk, hectare)} gebruiken de sectoren die er nu zitten hun stroom op dezelfde uren, meestal op een werkdag in de winter rond 11 uur. Komt er meer van hetzelfde bij, dan groeit de piek even hard mee. Een bedrijf dat ’s nachts laadt of dag en nacht hetzelfde gebruikt, telt minder zwaar mee op dat uur.`, ['eigen-sectoren', 'ibis']);

  /* ---------- helpen ---------- */
  const { won, ha } = plannen(e, m, i);
  const s = uren(e, won, ha), los = woonMw(e, won) + werkMw(e, ha), top = Math.max(...s);
  if (won >= 20 && ha >= 1 && top / los < .975) {
    voeg('help', ['wonen', 'werken'], ['flex', 'wonen', 'werken', 'net'], 'Woningen en bedrijven pieken op een ander uur', `Woningen vragen de meeste stroom rond ${piek(e.vorm.wonen)} uur, bedrijventerreinen rond ${piek(e.vorm.werken)} uur. Komen alle plannen er, dan is de extra piek samen ongeveer ${mw(top)}. Tel je de losse pieken op, dan kom je op ${mw(los)}. Achter één station scheelt dat ${nl((1 - top / los) * 100)}%.`, ['eigen-effecten']);
  }
  const warm = kies(wonen, x => x.warmte), bron = new Map();
  for (const q of warm) { const k = q.x.warmte.slice(0, 2).join('|'); bron.set(k, [...bron.get(k) || [], q]); }
  if (som(warm) >= 10) voeg('help', ['wonen', 'energie'], ['warmte', 'wonen'], `${nl(som(warm))} woningen dicht bij een warmtebron`,
    `${[...bron].sort((a, b) => som(b[1]) - som(a[1])).slice(0, 3).map(([k, l]) => { const [s, n] = k.split('|'), t = WARMTE[s](n); return `Bij ${t} ${l.length > 1 ? 'liggen' : 'ligt'} ${noem(l, n2 => nl(n2))}.`; }).join(' ')} Een woning op een warmtenet vraagt op koude dagen veel minder stroom. Dat laat ruimte over voor andere plannen.`, ['rvo-aquathermie', 'rvo-warmtenetten', 'eigen-effecten']);
  const over = werken.filter(q => q.x.over >= 500);
  if (over.length) voeg('help', ['werken', 'energie'], ['opwek', 'werken'], 'Zonnestroom die over is, vlak bij ruimte voor bedrijven',
    `In een jaar blijft binnen 3 kilometer van ${over.length === 1 ? over[0].x.n : 'deze terreinen'} stroom over: ${opsom(over.sort((a, b) => b.x.over - a.x.over).slice(0, 3).map(q => `${over.length === 1 ? '' : q.x.n + ' '}${energie(q.x.over)}`))}.${over.length > 1 ? ' Dezelfde stroom kan bij meer terreinen meetellen.' : ''} Nieuwe bedrijven die in de zomer overdag veel gebruiken, kunnen die direct afnemen. De meeste terreinen pieken in de winter; daarvoor helpt zon weinig.`, ['eigen-koppelkansen', 'ibis']);
  const h2 = kies(werken, x => x.h2 != null);
  if (h2.length) voeg('help', ['werken', 'energie'], ['werken'], 'Bedrijventerrein met ruimte dicht bij de waterstofroute', `${h2.sort((a, b) => a.x.h2 - b.x.h2).slice(0, 4).map(q => `${q.x.n} (${q.x.h2 ? nl(q.x.h2, 1) + ' kilometer' : 'tegen de route'}, ${hectare(q.n)})`).join('; ')}${h2.length > 4 ? `; en nog ${h2.length - 4} andere` : ''}. Een bedrijf dat hoge temperaturen nodig heeft en op waterstof overstapt, vraagt minder extra stroom. Of en wanneer een aansluiting kan, is nog niet bekend.`, ['pmiek', 'ibis', 'eigen-effecten'], 'h2');
  const a37 = kies(werken, x => x.a37 != null);
  if (a37.length) voeg('help', ['werken', 'land', 'energie'], ['vervoer', 'opwek', 'werken'], 'Laden en zonnestroom langs de A37', `${noem(a37, hectare)} ${a37.length > 1 ? 'liggen' : 'ligt'} vlak langs de snelweg. Zonnepanelen langs de weg, bedrijven en een laadplein voor vrachtwagens kunnen daar in één plan. Vrachtwagens die ’s nachts laden, gebruiken uren waarop bedrijven weinig vragen.`, ['ruimtelijke-opgaven', 'ibis', 'eigen-effecten']);
  const jaar = p => +p[5].match(/20[2-4]\d/)[0], nieuw = e.projecten.filter(p => p[1] !== 'p' && /station|^Nieuwbouw/i.test(p[0]) && !/^studie/i.test(kort(p[0])) && /20[2-4]\d/.test(p[5]) && jaar(p) > 2026 && binnen(p[3], p[4])).sort((a, b) => jaar(a) - jaar(b));
  if (nieuw.length) voeg('help', ['energie', 'wonen', 'werken'], ['net', 'ruimte'], nieuw.length === 1 ? 'Een station met een jaartal' : `${nieuw.length} stations met een jaartal`, `${hoofd(nieuw.slice(0, 5).map(p => `${kort(p[0])} (${planning(p[5])})`).join('; '))}${nieuw.length > 5 ? `; en nog ${nieuw.length - 5} andere` : ''}. Wie weet waar en wanneer er ruimte komt, kan woningen, bedrijven, laadpleinen en opslag daarop laten aansluiten, en de grond op tijd vastleggen.`, ['pmiek']);
  if (som(mix) >= .5) voeg('help', ['werken'], ['werken', 'flex'], 'Terreinen waar het stroomgebruik beter is verdeeld', `Op ${noem(mix, hectare)} is het stroomgebruik beter over de dag verdeeld dan op de meeste terreinen. Meestal komt dat door bedrijven die dag en nacht draaien. Een nieuw bedrijf kan daar kijken op welke uren nog ruimte is. Of een aansluiting te delen is, blijkt pas uit de meetgegevens van de bedrijven zelf.`, ['eigen-sectoren', 'ibis']);
  const naast = kies(wonen, x => x.ter);
  if (som(naast) >= 10) voeg('help', ['wonen', 'werken'], ['warmte', 'wonen', 'werken'], `${nl(som(naast))} woningen naast een bedrijventerrein`, `${noem(naast, n => nl(n))} ${naast.length > 1 ? 'liggen' : 'ligt'} binnen 500 meter van een terrein. Het loont om daar te vragen of er warmte over is, en of zonnedaken van bedrijven in het weekend de wijk kunnen voeden. Waar restwarmte vrijkomt, is niet openbaar. Let ook op geluid en veiligheid.`, ['woningbouwkaart', 'ibis', 'eigen-effecten']);

  /* ---------- opgaven die hier echt over gaan ---------- */
  const grens = g.soort === 'cluster' ? 2 : 4;
  const eigen = new Set(m.gemeenten.filter(x => m.inGebied(x, i) || m.inGebied(i, x)).map(x => m.gebieden[x].id));
  if (i) for (const o of opgavenHier(m, i, e.opgaven.lijst).sort((a, b) => a.gem.length - b.gem.length)) {
    if (o.gem.length > grens || (o.raakt && !o.raakt.some(x => eigen.has(x))) || (['wijk', 'buurt'].includes(g.soort) && !o.plek.some(p => binnen(p[2], p[3])))) continue;
    const t = [...new Set([opgaveThema(o), 'ruimte'])];
    voeg('weg', [soortVan(o)], t, o.naam, o.hindert, ['ruimtelijke-opgaven'], o); voeg('help', [soortVan(o)], t, o.naam, o.helpt, ['ruimtelijke-opgaven'], o);
  }
  // Wat alleen over dit gebied gaat, staat vooraan.
  return uit.sort((a, b) => (b.id?.gem?.length === 1) - (a.id?.gem?.length === 1));
}
export const piek = l => l.indexOf(Math.max(...l));
/** Naam van een pMIEK-project zonder de spanning en het voorvoegsel. */
/** De planning van een netproject in gewone woorden. */
export const planning = t => t.replace(/;.*/, '').replace(/>\s*(\d{4})/g, 'na $1').replace('IP 2026', 'het investeringsplan van 2026').replace('na netvisie 2050', 'na de netvisie voor 2050');
export const kort = n => n.replace(/^Deelnet Emmen: /, '').replace(/^Nieuwbouw (.)/, 'nieuw station $1').replace(/^Uitbreiden station/, 'groter station').replace(/^Studie station/, 'studie naar station').replace(/^Station (.*) en tracés.*/, 'nieuw station $1').replace(/ \([^)]*\)/g, '').replace(/ [\d/]+ kV/, '');

/* ---------- blokken op de pagina ---------- */
/** Wat er op de koudste werkdag bij komt als alle plannen er staan. */
export async function dagbij(e, m, i) {
  const { won, ha } = plannen(e, m, i), g = m.gebieden[i];
  if (won < 1 && ha < .1) return '';
  const samen = await Samen.maak(m), gemeten = m.waarde('af', i) != null, nu = Array.from({ length: 24 }, (_, u) => gemeten ? g.leden.reduce((s, b) => s + (samen.gemeten.kw(0, 0, u * 2)[b] + samen.gemeten.kw(0, 0, u * 2 + 1)[b]) / 2000, 0) : 0);
  const w = e.vorm.wonen.map(v => v * woonMw(e, won)), h = e.vorm.werken.map(v => v * werkMw(e, ha)), extra = w.map((v, u) => v + h[u]), alles = nu.map((v, u) => v + extra[u]);
  const delen = [...gemeten ? [{ naam: 'nu gemeten', kleur: 'var(--rust)', w: nu }] : [], ...won ? [{ naam: `${nl(won)} woningen`, kleur: 'var(--c-wonen)', w }] : [], ...ha ? [{ naam: `${hectare(ha)} bedrijventerrein`, kleur: 'var(--c-werken)', w: h }] : []];
  const p0 = piek(nu), p1 = piek(alles), op = Math.max(...nu), z = Math.max(...alles);
  return html`<h3>Een koude werkdag, met alle plannen erbij</h3>${dagstapel({ delen, eenheid: 'MW', titel: `Stroomvraag in ${g.naam} per uur op een koude werkdag` })}
    <p>${gemeten ? html`Op de drukste werkdag van het meetjaar vroeg ${g.naam} rond ${p0} uur <b>${mw(op)}</b> van het net. Staan alle woningen uit de plannen er, met warmtepompen, en is al het uitgeefbare terrein bebouwd, dan wordt dat rond ${p1} uur ongeveer <b>${mw(z)}</b>: ${nl((z / op - 1) * 100, z / op < 1.1 ? 1 : 0)}% meer.` : html`Hoeveel stroom hier nu wordt gevraagd, is afgeschermd. Alle plannen samen vragen op een koude dag rond ${piek(extra)} uur ongeveer <b>${mw(Math.max(...extra))}</b>.`}${i ? '' : ' Voor heel Drenthe is dat een bescheiden groei. De vraag is vooral waar en wanneer: veel plannen liggen bij stations die nu al vol zijn.'}</p>
    <p class="klein stiller">Schatting. Woningen: 1,8 kilowatt per woning met een warmtepomp, gemeten bij verbouwde huurwoningen. Bedrijven: 30 kilowatt per hectare, met een ruime marge (20 tot 45). Laden van auto’s, huizen die van het gas af gaan en bedrijven die overstappen op stroom, zitten er niet in.${e.los[g.id] ? ` De ${nl(won)} woningen komen uit een lijst van de gemeente; in de landelijke bron staan ze niet.` : i ? '' : ' De 929 woningen die Aa en Hunze zelf noemt, zijn niet meegeteld.'}</p>`;
}

const KANTEN = [['weg', 'botst', 'Kan elkaar in de weg zitten'], ['help', 'koppel', 'Kan elkaar helpen']];
/** De punten als twee lijsten; het eerste punt van elke lijst staat open. */
export const puntenlijst = (lijst, open = 1) => KANTEN.map(([kant, ic, naam]) => { const l = lijst.filter(x => x.kant === kant); return l.length ? html`<h3 class="kantkop ${kant}">${icoon(ic)}${naam}</h3>${rij(l.slice(0, 5), open)}${l.length > 5 ? html`<details class="rest"><summary>Nog ${l.length - 5} ${l.length === 6 ? 'punt' : 'punten'}</summary>${rij(l.slice(5), 0)}</details>` : ''}` : ''; });
const rij = (l, open) => html`<ul class="raakt">${l.map((x, k) => html`<li><details ${k < open ? html`open` : ''}><summary><span class="soortjes">${x.soorten.map(teken)}</span><b>${x.titel}</b></summary><div><p>${x.tekst}</p>${bronregel(x.bron)}</div></details></li>`)}</ul>`;

/** Voor de voorpagina: één voorbeeld van botsen en één van helpen. */
export function raaktzin(e, m) {
  const tel = f => Math.round(e.wonen.filter(f).reduce((s, x) => s + x.a, 0) / 100) * 100;
  return html`Plannen kunnen elkaar in de weg zitten. Zo liggen er ongeveer <b>${nl(tel(x => x.gwb))} woningen</b> in beschermd grondwatergebied, waar een bodemwarmtepomp niet mag. Ze kunnen elkaar ook helpen: ongeveer <b>${nl(tel(x => x.warmte))} woningen</b> komen dicht bij een warmtebron.`;
}

/** Voor één gebied: de grafiek en alle punten. */
export async function effectblok(m, i, kort = false) {
  const e = await laadEffecten(m), l = raakvlakken(e, m, i), g = m.gebieden[i], grafiek = await dagbij(e, m, i);
  if (!l.length && !grafiek) return '';
  if (kort) return grafiek;                 // bij het thema Ruimte staan de punten al bovenaan, als situaties
  return html`<h2 class="tussenkop">Plannen en het energiebeeld${i ? ` in ${g.naam}` : ''}</h2><p>Nieuwe woningen, bedrijven, stations, natuur en water vragen ruimte op de kaart, en vaak ook op het net. Hieronder staat wat dat voor energie doet, en waar plannen elkaar raken.</p>
    ${grafiek}${l.length ? puntenlijst(l) : html`<p class="stil">We vonden in dit gebied geen plannen die elkaar raken.</p>`}
    <p class="klein stiller">Afgeleid met vaste regels uit openbare gegevens. Het zijn punten om samen na te lopen, geen conclusies. De volgorde zegt niets over belang.</p>`;
}

/** Voor één thema: wat ruimteclaims met dit thema doen, met hooguit vier punten. */
export async function themaEffect(m, i, thema) {
  const e = await laadEffecten(m), alle = raakvlakken(e, m, i).filter(x => x.themas.includes(thema)), g = m.gebieden[i], { won, ha } = plannen(e, m, i);
  const l = KANTEN.flatMap(([kant]) => alle.filter(x => x.kant === kant).sort((a, b) => (a.id?.gem?.length > 1) - (b.id?.gem?.length > 1) || a.themas.indexOf(thema) - b.themas.indexOf(thema)).slice(0, 2));
  const wm = woonMw(e, won), hm = werkMw(e, ha), kop = {
    wonen: won ? `De ${nl(won)} woningen in plannen vragen met warmtepompen op een koude avond samen ongeveer ${mw(wm)}. Hoe een wijk warm wordt, hangt vaak af van de plek.` : '',
    werken: ha >= .1 ? `${hectare(ha)} nieuw terrein vraagt op het drukste uur naar schatting ${mw(hm)}, en in een jaar ${energie(ha * e.ken.mwh)}. Dat hangt sterk af van de bedrijven die er komen.` : '',
    vervoer: 'Nieuwe woningen, bedrijventerreinen en spoorlijnen veranderen waar mensen reizen en waar voertuigen laden. Hoeveel stroom dat per plek vraagt, is nog niet bekend.',
    opwek: 'Natuur, water, woningen en het vliegveld bepalen mee waar nieuwe opwek kan. Nieuwe bedrijven kunnen juist stroom gebruiken die nu over is.',
    warmte: 'Waar een woning komt, bepaalt hoe hij warm kan worden: met de bodem, met lucht of met een warmtenet. Dat maakt op een koude dag veel uit voor het net.',
    net: won || ha ? `Alle plannen samen vragen op een koude dag ongeveer ${mw(Math.max(...uren(e, won, ha)))} extra. Of dat past, hangt af van het station en van het jaar.` : '',
    flex: 'Wat naast elkaar ligt, hoeft niet op hetzelfde moment stroom te vragen. Dat scheelt ruimte op het net.',
  }[thema];
  if (!l.length && !(kop && (won || ha))) return '';
  return html`<h2 class="tussenkop">Wat ruimteclaims hiermee doen</h2>${kop ? html`<p>${kop}</p>` : ''}${puntenlijst(l, 0)}<p class="middel"><a href="#thema/ruimte${i ? '?g=' + g.id : ''}">Bekijk alle ruimteclaims en hoe ze elkaar raken</a></p>`;
}

/** Kies een soort claim en zie per andere soort wat kan botsen en wat kan helpen. */
export const parenblok = (kies = 'wonen') => html`<h3>Hoe claims elkaar raken</h3><p>Kies een soort. Per andere soort staat er wat kan botsen, en wat kan helpen als je ze samen plant.</p>
  <div class="claimkeuze" role="group" aria-label="Soort ruimteclaim">${SOORTEN.map(s => html`<button type="button" data-paar="${s.id}" aria-pressed="${String(s.id === kies)}">${teken(s.id)}<span>${s.naam}</span></button>`)}</div><div class="paren" aria-live="polite">${parenlijst(kies)}</div>`;
export const parenlijst = kies => html`<p class="paarkop">${EFFECT[kies]}</p><ul>${SOORTEN.filter(s => s.id !== kies).map(s => { const [a, b] = paar(kies, s.id); return html`<li>${teken(s.id)}<div><b>${NAAM[kies]} en ${s.naam.toLowerCase()}</b><p class="weg">${icoon('botst')}<span>${a}</span></p><p class="help">${icoon('koppel')}<span>${b}</span></p></div></li>`; })}</ul>`;
