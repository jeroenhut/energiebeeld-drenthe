/**
 * Waar belangen op dezelfde plek samenkomen. Elke situatie is een vraag met twee kanten, en wijst op de kaart precies de plannen aan
 * waar het om gaat. De aantallen komen uit data/effecten.json; wat elke kant wil, hebben wij in gewone woorden opgeschreven.
 */
import { html, nl, opsom, icoon, energie } from '../kern/basis.js';
import { teken, SOORTEN } from '../kaart/ruimteclaims.js';
import { WARMTE, kort, laadEffecten, mw, woonMw, werkMw } from './effecten.js';
import { bronregel } from '../paginas/bronnen.js';

const NAAM = Object.fromEntries(SOORTEN.map(s => [s.id, s.naam])), hectare = v => `${nl(v, v < 10 ? 1 : 0)} hectare`;
const woningen = n => `${nl(n)} ${n === 1 ? 'woning' : 'woningen'}`;

/** Alle situaties in een gebied: { id, kans, soorten, vraag, getal, kanten, net, helpt, letop, plekken, op, bron }. */
export function zaken(e, m, i) {
  const leden = new Set(m.gebieden[i].leden), deel = x => x.b.reduce((s, [b, f]) => s + (leden.has(b) ? f : 0), 0), binnen = m.ligtIn(i), uit = [];
  const won = e.wonen.map((x, nr) => ({ x, nr, n: x.a * deel(x) })).filter(q => q.n >= 1), ter = e.werken.map(x => ({ x, n: x.uit * deel(x) })).filter(q => q.n >= .1), stat = e.net.filter(x => binnen(...x.c)), zon = e.zon.filter(x => binnen(...x.c));
  const som = l => Math.round(l.reduce((s, q) => s + q.n, 0) * 10) / 10, vol = x => x.b.some(([b]) => leden.has(b) && (m.waarde('naf', m.eerste + b) ?? 0) >= 2);
  const plek = (w, t = []) => [...w.map(q => [q.x.n, woningen(Math.round(q.n)), q.n]), ...t.map(q => [q.x.n, hectare(q.n), q.n * 20])].sort((a, b) => b[2] - a[2]);
  const op = (w = [], t = [], s = [], z = []) => ({ wonen: new Set(w.map(q => q.nr)), werken: new Set(t.map(q => q.x.id)), net: new Set(s.map(x => x.n)), zon: new Set(z.map(x => x.nr)) });
  const getal = (w, t = []) => opsom([som(w) >= 1 ? woningen(Math.round(som(w))) : '', som(t) >= .1 ? `${hectare(som(t))} bedrijventerrein` : ''].filter(Boolean));
  const voeg = z => uit.push({ letop: '', plekken: [], ...z });

  const w1 = won.filter(q => vol(q.x)), t1 = ter.filter(q => vol(q.x));
  if (w1.length || t1.length) voeg({ id: 'net', soorten: ['wonen', 'werken', 'energie'], vorm: [], vraag: 'Wie krijgt als eerste stroom?', getal: `${getal(w1, t1)} in de wachtrij`, op: op(w1, t1), plekken: plek(w1, t1),
    kanten: [['wonen', 'Wil nieuwe huizen zonder gas, zo snel mogelijk. De drukste uren zijn ’s avonds.'], ['werken', 'Wil groeien en van het gas af. De drukste uren zijn overdag.']],
    net: `Samen vragen ze op een koude dag ongeveer ${mw(woonMw(e, som(w1)) + werkMw(e, som(t1)))} extra, op een net waar nu al een wachtrij is.`, helpt: 'De pieken vallen niet op hetzelfde uur. Wie wijk en bedrijventerrein samen plant, heeft minder ruimte op het net nodig.',
    letop: 'Wie eerst aan de beurt is, bepaalt de netbeheerder volgens landelijke regels. Deze kaart zegt daar niets over.', bron: ['woningbouwkaart', 'ibis', 'eigen-effecten'] });
  const w2 = won.filter(q => q.x.gwb), w2w = w2.filter(q => q.x.warmte), t2 = ter.filter(q => q.x.gwb);
  if (w2.length || t2.length) voeg({ id: 'water', soorten: ['wonen', 'water'], vorm: ['gwb'], vraag: 'Bodemwarmte of schoon drinkwater?', getal: `${getal(w2, t2)} in beschermd gebied`, op: op(w2, t2), plekken: plek(w2, t2),
    kanten: [['wonen', 'Wil graag een bodemwarmtepomp: die is stil en gebruikt op koude dagen weinig stroom.'], ['water', 'Wil dat niemand dieper boort dan 3 meter, zodat het grondwater schoon blijft om te drinken.']],
    net: som(w2) >= 20 ? `Met luchtwarmtepompen vragen deze woningen op een koude dag samen ongeveer ${mw(som(w2) * (e.ken.lucht - e.ken.bodem) / 1000)} meer dan met bodemwarmtepompen.` : 'Een luchtwarmtepomp vraagt op een koude dag meer stroom dan een bodemwarmtepomp.',
    helpt: w2w.length ? `Voor ${woningen(Math.round(som(w2w)))} ligt een warmtenet of een andere warmtebron dichtbij.` : 'Een warmtenet, of heel goed isoleren.', bron: ['provincies-water', 'omgevingsverordening', 'eigen-effecten'] });
  const w3 = won.filter(q => q.x.zone), t3 = ter.filter(q => q.x.zone);
  if (w3.length || t3.length) voeg({ id: 'natuur', soorten: ['wonen', 'werken', 'natuur'], vorm: ['zone'], vraag: 'Bouwen naast kwetsbare natuur?', getal: `${getal(w3, t3)} binnen 500 meter`, op: op(w3, t3), plekken: plek(w3, t3),
    kanten: [[w3.length ? 'wonen' : 'werken', 'Wil dicht bij het dorp bouwen, op grond die al is aangewezen.'], ['natuur', 'Wil minder stikstof. Heide en hoogveen gaan er nu al door achteruit.']],
    net: 'Loopt een plan door de stikstofregels uit, dan staat gereserveerde ruimte op het net zo lang stil.', helpt: 'Elektrisch bouwen en huizen zonder gas stoten minder stikstof uit. Dat geeft de natuur en andere plannen ruimte.',
    letop: 'De 500 meter is onze eigen grens. Een vergunning kijkt naar de berekende neerslag, ook verder weg.', bron: ['pdok-natura2000', 'eigen-effecten'] });
  const s4 = stat.filter(x => x.zone || x.nnn != null || x.gwb || x.erf);
  if (s4.length) voeg({ id: 'station', soorten: ['energie', 'natuur', 'water', 'erfgoed'], vorm: ['nnn', 'gwb', 'erf'], vraag: 'Een stroomstation op een gevoelige plek?', getal: `${nl(s4.length)} van de ${nl(stat.length)} geplande stations`, op: op([], [], s4),
    plekken: s4.map(x => [kort(x.n).replace(/^./, c => c.toUpperCase()), opsom([x.zone || x.nnn != null ? 'natuur' : '', x.gwb ? 'grondwater' : '', x.erf ? 'landschap' : ''].filter(Boolean)), 1]),
    kanten: [['energie', 'Wil een station dicht bij de kabels en de gebruikers. Een grote plek, met een hek en hoge masten.'], ['natuur', 'Wil rust en geen verharding. Ook het open landschap en het grondwater hebben daar baat bij.']],
    net: 'Zonder station blijven woningen, bedrijven en zonneparken in de omgeving wachten.', helpt: 'Naast een bestaand bedrijventerrein of langs een weg valt een station minder op. Een brede groene rand kan natuur juist verbinden.',
    letop: 'De plek van een station op de kaart is bij benadering.', bron: ['pmiek', 'provincies-natuur', 'eigen-effecten'] });
  const w5 = won.filter(q => q.x.erf), t5 = ter.filter(q => q.x.erf);
  if (w5.length || t5.length) voeg({ id: 'erfgoed', soorten: ['wonen', 'werken', 'erfgoed'], vorm: ['erf'], vraag: 'Nieuw bouwen in een oud landschap?', getal: `${getal(w5, t5)} in waardevol landschap`, op: op(w5, t5), plekken: plek(w5, t5),
    kanten: [[som(w5) ? 'wonen' : 'werken', 'Wil dat het dorp kan groeien, met huizen voor jongeren en ouderen.'], ['erfgoed', 'Wil dat je essen, lanen en beekdalen blijft herkennen. Wat hier verdwijnt, komt niet terug.']],
    net: 'Zonnepanelen, warmtepompen en trafohuisjes vallen hier meer op. Een warmtenet onder de grond kan dan een voordeel hebben.', helpt: 'Bouwen in de maat van het dorp, met groene randen. Oude gebouwen opknappen in plaats van slopen.',
    letop: 'Waardevol betekent niet dat er niets mag. Een gemeente moet wel laten zien hoe een plan bij het landschap past.', bron: ['rce-erfgoed', 'eigen-effecten'] });
  const z6 = zon.filter(x => x.erf);
  if (z6.length) voeg({ id: 'zon', soorten: ['energie', 'erfgoed'], vorm: ['erf'], vraag: 'Zonnestroom of open landschap?', getal: `${nl(z6.length)} van de ${nl(zon.length)} zonneparken`, op: op([], [], [], z6), plekken: z6.map(x => [x.n || 'Zonnepark zonder naam', hectare(x.ha), x.ha]).sort((a, b) => b[2] - a[2]),
    kanten: [['energie', 'Wil veel panelen bij elkaar, vlak bij een station. Dat is per kilowattuur het goedkoopst.'], ['erfgoed', 'Wil vergezichten, oude verkaveling en zichtbare hoogteverschillen houden.']],
    net: 'Een zonnepark levert de meeste stroom op zonnige middagen, als het net daar vaak al vol is.', helpt: 'Eerst daken, parkeerplaatsen en de berm van de A37. In het veld: lage panelen achter een haag, en ruimte ertussen.', letop: 'Dit zijn parken die er al liggen. Ze hebben een vergunning.', bron: ['osm', 'rce-erfgoed', 'eigen-effecten'] });
  const w7 = won.filter(q => q.x.veen), t7 = ter.filter(q => q.x.veen);
  if (w7.length || t7.length) voeg({ id: 'veen', soorten: ['wonen', 'werken', 'water'], vorm: ['veen'], vraag: 'Bouwen op veen?', getal: `${getal(w7, t7)} op veengrond`, op: op(w7, t7), plekken: plek(w7, t7),
    kanten: [[som(w7) ? 'wonen' : 'werken', 'Wil droge, stevige grond, en dus een laag waterpeil.'], ['water', 'Wil het veen nat houden. Droog veen zakt in en stoot CO₂ uit.']],
    net: 'In zakkende grond hebben kabels en leidingen meer te lijden, en een zwaar station heeft er palen nodig.', helpt: 'Bouwen op de zandrug ernaast, en het veen gebruiken om water vast te houden.', letop: 'De bodemkaart is grof. Of er op een plek nog veen ligt, blijkt pas uit een boring.', bron: ['bro-bodemkaart', 'eigen-effecten'] });

  const w8 = won.filter(q => q.x.warmte), bron = [...new Set(w8.slice().sort((a, b) => b.n - a.n).map(q => WARMTE[q.x.warmte[0]](q.x.warmte[1])))];
  if (w8.length) voeg({ id: 'warmte', kans: true, soorten: ['wonen', 'energie'], vorm: [], vraag: 'Kan de buurt aan de warmte?', getal: `${getal(w8)} dicht bij een warmtebron`, op: op(w8), plekken: plek(w8),
    kanten: [['wonen', 'Zoekt warmte zonder gas, en liefst zonder grote stroomvraag.'], ['energie', `Heeft misschien warmte over: ${opsom(bron.slice(0, 2))}${bron.length > 2 ? ` en ${bron.length - 2} andere` : ''}.`]],
    net: 'Een woning op een warmtenet vraagt op een koude dag veel minder stroom. Die ruimte blijft over voor anderen.', helpt: 'Begin met het gesprek voordat de straat opengaat: dan kunnen de buizen meteen mee.', letop: 'Of er genoeg warmte is en wat het kost, is niet onderzocht.', bron: ['rvo-aquathermie', 'rvo-warmtenetten', 'eigen-effecten'] });
  const t9 = ter.filter(q => q.x.over >= 500);
  if (t9.length) voeg({ id: 'overschot', kans: true, soorten: ['werken', 'energie'], vorm: ['zon'], vraag: 'Zonnestroom direct naar de buren?', getal: `${hectare(som(t9))} bedrijventerrein bij stroom die over is`, op: { ...op([], t9), zon: null }, plekken: t9.slice().sort((a, b) => b.x.over - a.x.over).map(q => [q.x.n, energie(q.x.over), q.x.over]),
    kanten: [['energie', 'Kan op zonnige middagen de stroom niet altijd kwijt.'], ['werken', 'Zoekt stroom, maar kan op het net geen grotere aansluiting krijgen.']],
    net: 'Stroom die binnen 3 kilometer wordt gebruikt, hoeft niet over het hoogspanningsnet.', helpt: 'Een directe kabel of een gedeelde aansluiting. Dat past het best bij bedrijven die in de zomer overdag veel gebruiken.', letop: 'Bedrijven pieken meestal in de winter. Dan levert de zon bijna niets.', bron: ['eigen-koppelkansen', 'ibis', 'eigen-effecten'] });
  return uit;
}

const kaart = (z, open, naar) => html`<li class="zaak ${z.kans ? 'kans' : ''}"><a class="zaakkop" data-f="z-${z.id}" href="${naar(open ? null : z.id)}" role="button" aria-expanded="${String(open)}"><span class="soortjes">${z.soorten.slice(0, 2).map(teken)}</span><span><b>${z.vraag}</b><span>${z.getal}</span></span><i class="pijltje" aria-hidden="true"></i></a>
  ${open ? html`<div class="zaakblad"><div class="kanten">${z.kanten.map(([s, t]) => html`<div style="--c:var(--c-${s})"><p class="wie">${teken(s)}${NAAM[s]}</p><p>${t}</p></div>`)}</div>
    <dl><div>${icoon('net')}<dt>Voor het net</dt><dd>${z.net}</dd></div><div class="helpt">${icoon('koppel')}<dt>Wat kan helpen</dt><dd>${z.helpt}</dd></div></dl>
    ${z.plekken.length ? html`<details><summary>Welke plekken zijn dit?</summary><ul class="planlijst">${z.plekken.slice(0, 8).map(([n, t]) => html`<li><span>${n}</span><b>${t}</b></li>`)}</ul>${z.plekken.length > 8 ? html`<p class="klein stiller">En nog ${z.plekken.length - 8}.</p>` : ''}</details>` : ''}
    ${z.letop ? html`<p class="klein stil">${z.letop}</p>` : ''}<p class="naarkaart"><button type="button" class="meer" data-naarkaart>Bekijk op de kaart</button></p>${bronregel(z.bron)}</div>` : ''}</li>`;

/** De lijst met situaties; hoogstens één staat open. `naar(id)` geeft het adres dat een situatie kiest, of loslaat met null. */
export async function belangen(m, i, kies, naar) {
  const l = zaken(await laadEffecten(m), m, i), nu = l.find(z => z.id === kies), lijst = f => html`<ul class="zaken">${l.filter(f).map(z => kaart(z, z === nu, naar))}</ul>`;
  if (!l.length) return { nu: null, beeld: html`<p class="stil">In ${m.gebieden[i].naam} vonden we geen plannen die elkaar op dezelfde plek raken.</p>` };
  return { nu, beeld: html`${l.some(z => !z.kans) ? html`<h2 class="kantkop weg">${icoon('botst')}Hier moet iemand kiezen</h2>${lijst(z => !z.kans)}` : ''}${l.some(z => z.kans) ? html`<h2 class="kantkop help">${icoon('koppel')}Hier kan het samen</h2>${lijst(z => z.kans)}` : ''}` };
}
