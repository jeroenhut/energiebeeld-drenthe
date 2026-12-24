/**
 * De acht thema's. Elk thema beantwoordt één vraag, voor heel Drenthe of voor een gekozen gebied.
 *
 * kolommen: cijfers uit gebied.json die de kaart kan tonen; de eerste is de standaard.
 * hoofd: het cijfer in overzichten; staan er meer, dan telt het eerste dat voor dat gebied bestaat.
 * antwoord(m, i): kort antwoord voor gebied i. grafiek(m, i): titel, beeld en leeswijzer.
 * uitwerking: vragen voor de gebiedsuitwerking. onbekend: wat deze cijfers niet laten zien.
 */
import { html, nl, nlv, energie, opsom, begrip } from '../kern/basis.js';
import { opgavenblok } from './opgaven.js';
import { sectorenblok, sectorenLeef } from './sectoren.js';
import { json, profiel, dagen } from '../kern/data.js';
import { lijnen, balken, stapel, dagprofiel } from '../kern/grafiek.js';

const GRIJS = 'var(--inkt3)';
export const PBL_KLEUR = ['var(--k1)', 'var(--k2)', 'var(--k3)', 'var(--k4)'];
export const PBL_KORT = ['een elektrische warmtepomp', 'een warmtenet op midden- of hoge temperatuur', 'een warmtenet op lage temperatuur', 'een hybride ketel op klimaatneutraal gas'];
export const STATUS_KORT = ['ruimte', 'beperkte ruimte', 'in onderzoek, met wachtrij', 'tekort, met wachtrij'];

/** Het gebied waarvoor een gemeentereeks bestaat: de gemeente zelf, of Drenthe voor de provincie en de clusters. */
const reeksgebied = (m, i) => m.gebieden[m.gemeenteVan(i) ?? 0];
const pct = v => v == null ? '–' : nl(v) + '%';
const vergelijk = (v, d, meer = 'meer', minder = 'minder') => {
  if (v == null || !d) return '';
  const p = Math.round((v / d - 1) * 100);
  return Math.abs(p) < 4 ? 'ongeveer gelijk aan het Drentse gemiddelde' : `${Math.abs(p)}% ${p > 0 ? meer : minder} dan gemiddeld in Drenthe`;
};
const w = (m, k, i) => m.waarde(k, i);
const niveauzin = (m, i, k) => { const j = m.metWaarde(k, i); return j < 0 || j === i ? '' : ` Dit cijfer geldt voor ${m.gebieden[j].naam} als geheel.`; };

/** Reeks van een gemeente naast Drenthe (en Nederland) als lijngrafiek. */
async function trend(m, i, sleutel, { titel, uitleg, kleur, nederland = false }) {
  const t = (await json('trends')).reeksen[sleutel], g = reeksgebied(m, i), punten = id => (t.w[id] || []).map((v, j) => [t.van + j, v]);
  const reeksen = [{ naam: g.naam, kleur, dik: true, punten: punten(g.id) }];
  if (g.i) reeksen.push({ naam: 'Drenthe', kleur: GRIJS, punten: punten('drenthe') });
  if (nederland) reeksen.push({ naam: 'Nederland', kleur: 'var(--rand2)', punten: punten('nederland') });
  return { titel, uitleg, bron: t.bron, beeld: lijnen({ reeksen, eenheid: t.eenheid, titel }) };
}

/** Aandeel woningen per warmteoptie binnen een gebied. */
export function pblVerdeling(m, i, k) {
  const t = [0, 0, 0, 0];
  let buurten = 0;
  for (const b of m.gebieden[i].leden) { const v = w(m, k, m.eerste + b); if (v != null) { t[v] += w(m, 'won', m.eerste + b) || 0; buurten++; } }
  return { t, som: t.reduce((a, b) => a + b, 0), buurten };
}

/** Voedingsgebieden die een gebied raken, met het deel van de huishoudens dat eronder valt. */
export function voedingsgebieden(m, i) {
  const t = new Map();
  for (const b of m.gebieden[i].leden) { const v = w(m, 'vg', m.eerste + b); if (v) t.set(v, (t.get(v) || 0) + (w(m, 'hh', m.eerste + b) || 0) + .01); }
  const som = [...t.values()].reduce((a, b) => a + b, 0);
  return [...t].sort((a, b) => b[1] - a[1]).map(([id, n]) => ({ id, deel: n / som }));
}

/** Wat bedrijven per wijk geleverd kregen: een reeks voor een wijk of buurt, de grootste wijken voor een groter gebied. */
function perWijk(m, i, { jaren, wijk }) {
  const g = m.gebieden[i], eigen = g.soort === 'wijk' ? g : g.soort === 'buurt' ? m.gebieden[g.ouder] : null;
  const bron = html`<p class="klein stiller">CBS, energieleveringen aan bedrijven en instellingen per wijk, om het jaar van 2017 tot en met 2025. Waar een bedrijf te herkennen zou zijn, geeft het CBS geen cijfer.</p>`;
  if (eigen) {
    const [stroom] = wijk[eigen.id], punten = jaren.map((j, k) => [j, stroom[k]]).filter(p => p[1] != null);
    if (punten.length < 2) return '';
    const [van, tot] = [punten[0], punten.at(-1)], p = van[1] ? Math.round((tot[1] / van[1] - 1) * 100) : null;
    return html`<h3>Stroom voor bedrijven in de wijk ${eigen.naam}</h3>${lijnen({ titel: `Stroom geleverd aan bedrijven in ${eigen.naam}`, eenheid: 'GWh', dec: tot[1] < 10 ? 1 : 0, reeksen: [{ naam: eigen.naam, kleur: 'var(--vraag)', dik: true, punten }] })}
      ${p == null ? '' : html`<p class="klein">In ${tot[0]} was dat ${nlv(tot[1])} GWh, ${Math.abs(p) < 3 ? `ongeveer evenveel als in ${van[0]}` : `${nl(Math.abs(p))}% ${p > 0 ? 'meer' : 'minder'} dan in ${van[0]}`}.</p>`}${bron}`;
  }
  const r = m.gebieden.filter(x => x.soort === 'wijk' && m.inGebied(x.i, i) && w(m, 'belec', x.i) != null).sort((a, b) => w(m, 'belec', b.i) - w(m, 'belec', a.i)).slice(0, 6);
  return r.length < 2 ? '' : html`<h3>Wijken waar bedrijven de meeste stroom gebruiken</h3>${balken(r.map(x => ({ naam: g.soort === 'gemeente' || x.naam === m.gebieden[m.gemeenteVan(x.i)].naam ? x.naam : `${x.naam} (${m.gebieden[m.gemeenteVan(x.i)].naam})`, v: w(m, 'belec', x.i) })), { eenheid: 'GWh', kleur: 'var(--vraag)' })}${bron}`;
}

/** Hoeveel adressen middelgroot, groot en zeer groot in energiegebruik zijn. Bestaat per gemeente. */
function groteGebruikers(m, i, { groot }) {
  const g = reeksgebied(m, i), r = groot.w[g.id], [oud, nu] = [r[0], r.at(-1)], rij = (naam, uitleg, k) => html`<tr><th scope="row">${naam}<br><span class="klein stil licht">${uitleg}</span></th><td>${nl(oud[k])}</td><td>${nl(nu[k])}</td></tr>`;
  return html`<h3>Grote energiegebruikers in ${g.naam}</h3><table><thead><tr><th scope="col">Adressen van bedrijven en instellingen</th><th scope="col">${groot.van}</th><th scope="col">2025</th></tr></thead><tbody>
    ${rij('Middelgroot', 'vanaf 50.000 kWh stroom of 25.000 m³ gas per jaar', 0)}${rij('Groot', 'vanaf 200.000 kWh of 75.000 m³', 1)}${rij('Zeer groot', 'vanaf 10 miljoen kWh of 170.000 m³', 2)}</tbody></table>
    <p class="klein stiller">CBS, energieleveringen naar verbruiksklasse. Per gemeente afgerond op vijf adressen. Bedrijven vanaf middelgroot moeten energie besparen als een maatregel zich binnen vijf jaar terugverdient.</p>`;
}

/** Of bedrijven met een wagenpark straks op hun eigen stroomaansluiting kunnen laden. */
function ladenOpEigenTerrein(m, i, park) {
  const g = reeksgebied(m, i), [n, tekort, klein] = park[g.id] || [], bekend = m.gemeenten.map(j => m.gebieden[j]).filter(x => park[x.id][1] != null);
  const deel = x => park[x][1] / park[x][0] * 100, som = k => bekend.reduce((t, x) => t + park[x.id][k], 0), uitg = w(m, 'uitg', i);
  const eigen = g.soort === 'gemeente' ? (tekort == null ? html`In ${g.naam} zijn ${nl(n)} van zulke aansluitingen; hoeveel er te krap worden, geeft het CBS hier niet vrij.` : html`In ${g.naam} zijn er ${nl(n)}; op ${nl(tekort)} daarvan ontstaat een flink tekort en op ${nl(klein)} een klein tekort.`)
    : html`In de elf gemeenten waarvoor het CBS een cijfer geeft, ontstaat op ${nl(som(1))} van de ${nl(som(0))} aansluitingen een flink tekort: ${nl(som(1) / som(0) * 100)}%, tegen ${nl(deel('nederland'))}% landelijk.`;
  return html`<h3>Laden op de eigen aansluiting</h3>
    <p>Bedrijven met minstens zes bestelauto's of twee vrachtauto's gaan vaak op hun eigen terrein laden. Het CBS rekende uit wat er gebeurt als 28% van de bestelauto's en 17% van de vrachtauto's elektrisch is, met minstens één voertuig per bedrijf. ${eigen}</p>
    ${balken(bekend.map(x => ({ naam: x.naam, v: deel(x.id), nu: x.i === g.i })).sort((a, b) => b.v - a.v), { eenheid: '%', dec: 0, kleur: 'var(--vraag)' })}
    <p class="klein stil grafuitleg">Aandeel van de aansluitingen met een flink tekort. In kleine gemeenten gaat het om enkele tientallen aansluitingen. Worden alle voertuigen elektrisch, dan is het contract in Drenthe op twee van de drie aansluitingen te krap, en met slim laden op ruim de helft.</p>
    ${uitg ? html`<p>Nieuwe terreinen trekken ook verkeer aan. Landelijk rijden er per hectare bedrijventerrein ruim vijf vrachtritten per werkdag van of naar het terrein. Voor de ${nlv(uitg)} hectare die in ${m.gebieden[i].naam} direct uitgeefbaar is, komt dat neer op ongeveer ${nl(Math.round(uitg * 5.4 / (uitg > 50 ? 100 : 10)) * (uitg > 50 ? 100 : 10))} ritten per werkdag.</p>` : ''}
    <p class="klein stiller">CBS, elektriciteit op bedrijfsadressen met bedrijfsvoertuigen, 2022 (voorlopige cijfers), en ritten van en naar bedrijventerreinen, 2022 tot en met 2024. Bij een flink tekort vraagt het laden minstens anderhalf keer zoveel als het contract toelaat, en bij een grote aansluiting minstens 1,25 keer.</p>`;
}

export const THEMAS = [
  {
    id: 'wonen', naam: 'Wonen', icoon: 'wonen', ramp: 'vraag', kleur: 'var(--vraag)', hoofd: ['gasw'],
    vraag: 'Hoeveel energie vragen woningen, nu en straks?',
    kolommen: ['gasw', 'elw', 'lab', 'arm', 'oud', 'wbn'], lagen: ['woningbouw'],
    antwoord(m, i) {
      const g = m.gebieden[i], gas = w(m, 'gasw', i), pl = w(m, 'wbn', i);
      return html`<p>${g.naam} telt ${nl(w(m, 'won', i))} woningen. ${gas == null ? 'Het gemiddelde gebruik is hier niet openbaar, omdat er te weinig woningen zijn.' : html`Een woning gebruikt gemiddeld ${nl(gas)} m³ gas en ${nl(w(m, 'elw', i))} kWh stroom van het net per jaar${i ? html`; het gas is ${vergelijk(gas, w(m, 'gasw', 0))}` : ''}.`}</p>
      <p>${w(m, 'oud', i) == null ? '' : html`${pct(w(m, 'oud', i))} van de woningen is van vóór 1976. `}${pl ? html`Er zijn plannen voor ${nl(pl)} extra woningen, waarvan ${nl(w(m, 'wbh', i))} in harde plannen.` : m.gebieden[m.gemeenteVan(i) ?? i].id === 'aa-en-hunze' ? 'De woningbouwplannen van Aa en Hunze staan niet in de landelijke bron. De gemeente noemt zelf 34 projecten met 929 woningen, zonder plek.' : 'Er staan hier geen woningbouwplannen in de openbare gegevens.'}</p>`;
    },
    grafiek: (m, i) => trend(m, i, 'gasw', { titel: 'Gas per woning, 2010 tot 2025', kleur: 'var(--vraag)', nederland: true, uitleg: 'Sinds 2021 is het gebruik sterk gedaald. Koude jaren zoals 2010 en 2013 springen eruit, want de cijfers zijn niet voor het weer gecorrigeerd.' }),
    uitwerking: ['Waar vallen hoog gasgebruik, slechte labels en energiearmoede samen? Daar levert isoleren het meeste op.', 'Past de aansluiting van nieuwe woningen op het net van die plek, en op welk moment?', 'Hoe sluit de isolatie-aanpak aan op de warmteoptie van de buurt?'],
    onbekend: ['Zonnestroom die een woning zelf gebruikt, telt niet mee in de levering.', 'Energiearmoede is voor 188 van de 679 buurten bekend.', 'Vertrouwelijke woningbouwplannen ontbreken.'],
    verdiep: [['woningbouw', 'Alle woningbouwplannen op de kaart']],
  },
  {
    id: 'werken', naam: 'Werken', icoon: 'werken', ramp: 'vraag', kleur: 'var(--vraag)', hoofd: ['belec', 'ter'],
    vraag: 'Waar zit de energievraag van bedrijven?',
    kolommen: ['bedr', 'ter', 'uitg', 'belec', 'bgas', 'bgroot', 'ets'], lagen: ['terreinen'],
    antwoord(m, i) {
      const g = m.gebieden[i], j = m.metWaarde('belec', i), naam = m.gebieden[j].naam, gas = w(m, 'bgas', j), ets = w(m, 'ets', j);
      return html`<p>Bedrijven in ${naam} kregen in 2025 ${nl(w(m, 'belec', j))} GWh stroom${gas == null ? '' : html` en ${nlv(gas)} miljoen m³ gas`} geleverd.${ets ? html` Grote industrie onder de CO₂-heffing stootte er ${nl(ets / 1000)} kiloton CO₂ uit.` : ''}</p>
      <p>${w(m, 'ter', i) ? html`${g.naam} heeft ${nl(w(m, 'ter', i))} hectare bedrijventerrein; ${nl(w(m, 'uitg', i))} hectare is direct uitgeefbaar.` : html`In ${g.naam} ligt geen bedrijventerrein uit de landelijke lijst.`}</p>`;
    },
    async grafiek(m, i) {
      const t = (await json('trends')).takken, g = reeksgebied(m, i), v = t.elek[g.id];
      return { titel: `Stroom voor bedrijven in ${g.naam}, 2025`, bron: 'cbs-bedrijven-energie', uitleg: g.i ? 'Het CBS houdt een branche geheim als daar een enkel bedrijf in te herkennen is.' : 'Van het deel Industrie, winning en afval gaat ruim een derde naar delfstoffenwinning, zoals gas en olie.',
        beeld: balken(t.namen.map((naam, k) => ({ naam, v: v[k], uit: k === t.namen.length - 1 })).filter(r => r.v > .05).sort((a, b) => a.uit - b.uit || b.v - a.v), { eenheid: 'GWh', kleur: 'var(--vraag)' }) };
    },
    leef: sectorenLeef,
    async extra(m, i, terrein) {
      const [sectoren, u, bedrijf] = await Promise.all([sectorenblok(m, i, terrein), json('lagen/uitstoot'), json('bedrijven')]), van = m.gemeenteVan(i) ?? i, namen = new Set(m.gemeenten.filter(g => m.inGebied(g, van)).map(g => m.gebieden[g].naam));
      const l = u.installaties.filter(x => x[3].at(-1) && namen.has(x[2]));
      return html`${sectoren}${perWijk(m, i, bedrijf)}${groteGebruikers(m, i, bedrijf)}${l.length ? html`<h3>Grootste uitstoters</h3><ul class="lijst">${l.slice(0, 6).map(x => html`<li><span>${x[0]}<br><span class="klein stiller">${x[1]}</span></span><b>${nl(x[3].at(-1) / 1000, 1)} kton</b></li>`)}</ul><p class="klein stiller">Industriële uitstoot onder de CO₂-heffing in 2025 (NEa). De plaats per installatie is door ons toegevoegd.</p>` : ''}`;
    },
    uitwerking: ['Welke bedrijven willen elektrificeren, en wat doet dat met de piek op het net?', 'Welke terreinen kunnen samen een energiehub vormen, met opwek, opslag en afspraken over het net?', 'Is er restwarmte, of juist vraag naar waterstof of groen gas?'],
    onbekend: ['Bedrijven met een aansluiting direct op het landelijke net ontbreken in de meetdata per buurt.', 'Restwarmte en plannen van bedrijven zijn niet openbaar.', 'Nieuwe bedrijventerreinen staan nog niet in de landelijke lijst.'],
    verdiep: [['#zonnepark', 'Voorbeeld: een bedrijventerrein op stroom van zonneparken in de buurt'], ['bedrijven', 'Bedrijventerreinen en hun netruimte']],
  },
  {
    id: 'vervoer', naam: 'Vervoer', icoon: 'vervoer', ramp: 'vraag', kleur: 'var(--vraag)', hoofd: ['autohh'],
    vraag: 'Wat vraagt elektrisch vervoer straks van het net?',
    kolommen: ['autohh', 'laad', 'snel', 'rust', 'km'], lagen: ['laadpunten'],
    antwoord(m, i) {
      const g = m.gebieden[i], a = w(m, 'auto', i), r = w(m, 'rust', i);
      return html`<p>${g.naam} telt ${a == null ? 'een onbekend aantal' : nl(a)} personenauto's${a == null ? '' : html`, ${nl(w(m, 'autohh', i), 2)} per huishouden`}. Er zijn ${nl(w(m, 'laad', i))} openbare laadpunten en ${nl(w(m, 'snel', i))} plekken met een snellader.</p>
      <p>${r == null ? 'Voor bedrijfsvoertuigen is hier geen cijfer.' : html`'s Nachts staan er ongeveer ${nl(r)} vracht- en bestelauto's. Als die elektrisch worden, laden ze vooral op die plek.`}</p>`;
    },
    async grafiek(m, i) {
      const r = m.gemeenten.map(g => ({ naam: m.gebieden[g].naam, v: w(m, 'laad', g) / w(m, 'auto', g) * 1000, nu: g === m.gemeenteVan(i) })).sort((a, b) => b.v - a.v);
      return { titel: 'Openbare laadpunten per 1.000 auto’s', bron: 'ndw-laadpunten', beeld: balken(r, { dec: 1, kleur: 'var(--vraag)' }), uitleg: 'Gemeenten met veel eigen opritten hebben minder openbare laadpunten nodig; een laag cijfer is dus niet vanzelf een tekort.' };
    },
    extra: async (m, i) => ladenOpEigenTerrein(m, i, (await json('bedrijven')).wagenpark),
    uitwerking: ['Waar komen laadpleinen voor vracht- en bestelauto’s, en is daar ruimte op het net?', 'Kan laden verschuiven naar uren met veel zon of weinig vraag?', 'Kunnen laadpleinen samen met een bedrijventerrein of zonnepark één aansluiting delen?'],
    onbekend: ['Laden thuis en op het werk is niet te zien.', 'Het aantal elektrische auto’s is niet per gemeente openbaar.', 'Laden van bussen en walstroom voor schepen ontbreekt.'],
    verdiep: [['laden', 'Laden van vracht- en bestelauto’s']],
  },
  {
    id: 'opwek', naam: 'Zon en wind', icoon: 'opwek', ramp: 'opwek', kleur: 'var(--opwek-vlak)', hoofd: ['ptl'],
    vraag: 'Hoeveel zon en wind is er, en waar gaat die stroom heen?',
    kolommen: ['tl', 'ptl', 'pvd', 'kwpa', 'wind', 'zon', 'resh', 'resp'], lagen: ['molens', 'zonneparken'],
    antwoord(m, i) {
      const g = m.gebieden[i], j = m.metWaarde('zon', i), t = w(m, 'tl', i);
      return html`<p>${m.gebieden[j].naam} heeft ${nl(w(m, 'zon', j))} MWp aan zonnepanelen, waarvan ${nl(w(m, 'zonv', j))} op veld.${w(m, 'windn', i) ? html` In ${g.naam} staan ${nl(w(m, 'windn', i))} windmolens met samen ${nl(w(m, 'wind', i))} MW.` : html` In ${g.naam} staan geen windmolens.`}</p>
      <p>${t == null ? 'De teruglevering is hier niet gemeten of afgeschermd.' : html`Over een jaar ging ${energie(t)} terug naar het net. Van die stroom werd ${pct(w(m, 'gelijk', i))} op hetzelfde moment binnen ${g.naam} gebruikt.`}</p>`;
    },
    async grafiek(m, i) {
      const t = (await json('trends')).reeksen, g = reeksgebied(m, i), p = k => t[k].w[g.id].map((v, j) => [t[k].van + j, v]);
      return { titel: `Zonnepanelen in ${g.naam}, vermogen in MWp`, bron: 'cbs-zonnestroom', uitleg: g.i ? 'Kleine daken zijn installaties tot en met 15 kWp, grote daken alles daarboven.' : 'In zes jaar is het vermogen bijna vijf keer zo groot geworden. Sinds 2023 vlakt de groei af.',
        beeld: lijnen({ titel: 'Zonnepanelen', eenheid: 'MWp', reeksen: [{ naam: 'Zonnevelden', kleur: 'var(--opwek)', dik: true, punten: p('zonv') }, { naam: 'Kleine daken', kleur: 'var(--vraag)', punten: p('zonk') }, { naam: 'Grote daken', kleur: 'var(--net)', punten: p('zond') }] }) };
    },
    async extra(m, i) {
      const { w: p } = (await json('trends')).panelen, eigen = m.gebieden[m.gemeenteVan(i)]?.id || 'drenthe', namen = Object.fromEntries(m.gemeenten.map(g => [m.gebieden[g].id, m.gebieden[g].naam])), t = p[eigen];
      const rijen = Object.entries(p).filter(([g]) => namen[g]).map(([g, v]) => ({ naam: namen[g], v: v.at(-1), was: v[0], tekst: `${nl(v[0])}% naar ${nl(v.at(-1))}%`, nu: g === eigen })).sort((a, b) => b.v - a.v);
      return html`<h3>Steeds meer aansluitingen met zonnepanelen</h3>
        <p>In ${namen[eigen] || 'Drenthe'} heeft nu ${pct(t.at(-1))} van de kleine aansluitingen zonnepanelen. Begin 2023 was dat ${pct(t[0])}.</p>${balken(rijen, { max: 100, kleur: 'var(--opwek)' })}
        <p class="klein stiller">Balk: 1 juli 2026. Streepje: 1 januari 2023. Kleine aansluitingen zijn woningen en kleine bedrijven. Van Hoogeveen telt maar een klein deel mee, want in de stad beheert RENDO het stroomnet.</p>`;
    },
    uitwerking: ['Waar kan opwek direct naast vraag komen, zodat er minder over het net hoeft?', 'Wat doen we met het overschot op zonnige middagen: opslaan, verschuiven of omzetten?', 'Welke projecten in de pijplijn hebben al een plek op het net?'],
    onbekend: ['Van de 46 grotere zonneparken zijn er 13 te herkennen in de meetdata van hun eigen buurt. De teruglevering is dus hoger dan deze cijfers laten zien.', 'Vermogen en ligging per zonnepark zijn bij de provincie opgevraagd.', 'Projecten die nog geen vergunning hebben, tonen we alleen als totaal.'],
    verdiep: [['#zonnepark', 'Voorbeeld: van zonnepark naar bedrijventerrein, van middag tot nacht'], ['tijdlijn', 'Teruglevering per kwartier'], ['energiebeeld', 'Projecten op de kaart']],
  },
  {
    id: 'warmte', naam: 'Warmte en gas', icoon: 'warmte', ramp: 'warmte', kleur: 'var(--warmte)', hoofd: ['cv'],
    vraag: 'Waarmee verwarmen we onze gebouwen straks?',
    kolommen: ['pbl', 'pblz', 'gasb', 'cv', 'elv', 'gasvrij', 'wko', 'bio'], lagen: ['warmtebronnen', 'warmtenetten'],
    antwoord(m, i) {
      const g = m.gebieden[i], a = pblVerdeling(m, i, 'pbl'), top = a.t.indexOf(Math.max(...a.t));
      return html`<p>${w(m, 'cv', i) == null ? '' : html`${pct(w(m, 'cv', i))} van de woningen in ${g.naam} heeft een eigen cv-ketel${w(m, 'elv', i) == null ? '' : html`, ${pct(w(m, 'elv', i))} verwarmt vooral elektrisch`}. `}${a.som ? html`Volgens de landelijke Startanalyse heeft ${PBL_KORT[top]} voor ${nl(a.t[top] / a.som * 100)}% van de woningen de laagste nationale kosten.` : 'Voor dit gebied is geen warmteoptie doorgerekend.'}</p>
      <p>Dat is een startpunt, geen keuze. Vaak liggen de kosten dicht bij elkaar, en lokale plannen en bronnen zitten er niet in. De gemeente beslist.</p>`;
    },
    async grafiek(m, i) {
      const a = pblVerdeling(m, i, 'pbl'), z = pblVerdeling(m, i, 'pblz'), K = m.kolommen.pbl.klassen, s = q => stapel(K.map((naam, k) => ({ naam, v: q.t[k], kleur: PBL_KLEUR[k] })));
      return { titel: `Goedkoopste warmteoptie in ${m.gebieden[i].naam}, naar aantal woningen`, bron: 'pbl-startanalyse',
        beeld: html`<h4 class="tussen">Met klimaatneutraal gas voor buurten waar dat het goedkoopst is</h4>${s(a)}<h4 class="tussen">Zonder klimaatneutraal gas</h4>${s(z)}`,
        uitleg: 'Klimaatneutraal gas, zoals groen gas, is schaars. Daarom staat de uitkomst zonder dat gas ernaast. Nationale kosten zijn zonder subsidies en belastingen.' };
    },
    async extra(m, i) {
      const l = await json('lagen/warmte'), vak = m.vak(i), in_ = p => p[0] >= vak[0] && p[0] <= vak[2] && p[1] >= vak[1] && p[1] <= vak[3];
      const r = l.rwzi.filter(in_).sort((a, b) => b[3] - a[3]);
      return r.length ? html`<h3>Rioolwaterzuiveringen als warmtebron</h3><ul class="lijst">${r.slice(0, 6).map(x => html`<li><span>${x[2]}</span><b>${nl(x[5] / 1000)} TJ per jaar</b></li>`)}</ul><p class="klein stiller">Theoretische hoeveelheid warmte uit gezuiverd rioolwater (RVO WarmteAtlas), in en rond dit gebied.</p>` : '';
    },
    uitwerking: ['Welke buurten hebben een duidelijke voorkeur, en waar liggen de opties dicht bij elkaar?', 'Is er een warmtebron dichtbij: rioolwater, bodem, restwarmte of kassen?', 'Wat betekent een elektrische oplossing voor de winterpiek van deze buurt?'],
    onbekend: ['De Startanalyse rekent met landelijke kentallen en één optie per buurt.', 'Restwarmte en warmte uit oppervlaktewater ontbreken.', 'De tracés van warmtenetten zijn niet openbaar.'],
    verdiep: [['warmte', 'Bodemenergie, geothermie en biogas']],
  },
  {
    id: 'net', naam: 'Het net', icoon: 'net', ramp: 'net', kleur: 'var(--net)', hoofd: ['naf'],
    vraag: 'Waar is nog ruimte op het net, en wanneer komt er ruimte bij?',
    kolommen: ['naf', 'nop', 'paf', 'ptl', 'af', 'nuren'], lagen: ['hoogspanning', 'stations'],
    antwoord(m, i) {
      const g = m.gebieden[i], [a, o] = [w(m, 'naf', i), w(m, 'nop', i)];
      return html`<p>${i ? html`Voor nieuwe of zwaardere aansluitingen geldt in ${g.naam}: ` : 'Wat in Drenthe het vaakst voorkomt: '}bij afname <b>${STATUS_KORT[a] ?? 'onbekend'}</b>, bij opwek <b>${STATUS_KORT[o] ?? 'onbekend'}</b>.</p>
      <p>${w(m, 'paf', i) == null ? 'De belasting is hier niet gemeten of afgeschermd.' : html`De hoogste ${begrip('afname', 'afname')} was ${nlv(w(m, 'paf', i))} MW${w(m, 'ptl', i) == null ? '' : html`, de hoogste ${begrip('teruglevering', 'teruglevering')} ${nlv(w(m, 'ptl', i))} MW`}. Dat is wat aansluitingen samen vroegen, niet hoe vol een kabel of station was.`}</p>`;
    },
    async grafiek(m, i) {
      const n = await json('lagen/net'), l = voedingsgebieden(m, i).filter(v => n.vg[v.id] && (v.deel > .02 || i === 0)).slice(0, i ? 8 : 23);
      const cel = (status, mw, jaar) => html`<td><span class="stip s${status}"></span>${STATUS_KORT[status].split(',')[0]}<br><span class="klein stil">${mw ? `${nl(mw)} MW in de rij` : 'geen wachtrij'}${status > 1 && jaar ? `, opgelost in ${jaar}` : ''}</span></td>`;
      return { titel: i ? 'Wachtrij per voedingsgebied' : 'Wachtrij per voedingsgebied dat Drenthe raakt', bron: 'capaciteitskaart',
        beeld: html`<table><thead><tr><th scope="col">Voedingsgebied</th><th scope="col">Extra afname</th><th scope="col">Extra opwek</th></tr></thead><tbody>${l.map(({ id }) => { const v = n.vg[id]; return html`<tr><th scope="row">${v.naam}</th>${cel(v.af, v.waf, v.oaf)}${cel(v.op, v.win, v.oin)}</tr>`; })}</tbody></table>`,
        uitleg: 'Een voedingsgebied krijgt zijn stroom via één hoogspanningsstation en kan over de provinciegrens lopen. De wachtrij telt aanvragen, ook van wie wacht op ruimte in het landelijke net; daarom kan er een rij zijn waar de kaart ruimte laat zien. Het jaar is de verwachting van de netbeheerder.' };
    },
    uitwerking: ['Welke ontwikkelingen passen binnen de ruimte die er nu is, en welke moeten wachten op verzwaring?', 'Waar valt extra vraag samen met opwek achter hetzelfde station?', 'Welke stations en tracés vragen ruimte, en is die gereserveerd?'],
    onbekend: ['De belasting per station en het deel dat bedrijven gecontracteerd hebben, staan niet in openbare data.', 'De status geldt voor grote aansluitingen (boven 3 × 80 ampère) en is afgeleid van het voedingsgebied. De netbeheerder bepaalt per aanvraag.'],
    verdiep: [['net', 'Netcapaciteit en planning tot 2031'], ['netwerk', 'Hoe het net is opgebouwd'], ['pieken', 'Alle pieken op een rij']],
  },
  {
    id: 'flex', naam: 'Flexibiliteit', icoon: 'flex', ramp: 'opwek', kleur: 'var(--opwek-vlak)', hoofd: ['kk'],
    vraag: 'Hoeveel druk gaat er van het net af als we slim schuiven?',
    kolommen: ['kk', 'over', 'gelijk', 'u90af', 'bataf', 'battl', 'deel'], lagen: ['stromen'],
    antwoord(m, i) {
      const g = m.gebieden[i], u = w(m, 'u90af', i);
      return html`<p>${u == null ? 'Voor dit gebied zijn geen meetgegevens.' : html`De afname in ${g.naam} zit maar ${nl(u)} uur per jaar boven 90% van de piek. Met ${nlv(w(m, 'bataf', i))} MWh aan opslag, of door vraag te verschuiven, wordt die piek 10% lager.`}</p>
      <p>${w(m, 'over', i) == null ? '' : html`Op ${nl(w(m, 'nuren', i))} uur per jaar levert het gebied meer terug dan het gebruikt, samen ${energie(w(m, 'over', i))}. `}${w(m, 'deel', i) > 50 ? html`Volgens onze berekening kan ${energie(w(m, 'deel', i))} per jaar op hetzelfde moment naar een buurt in de buurt.` : ''}</p>`;
    },
    async grafiek(m, i) {
      if (i) { const p = await profiel(i); return { titel: `Een gemiddelde winter- en zomerdag in ${m.gebieden[i].naam}`, bron: 'netbeheerders-kwartierdata', beeld: dagprofiel(p.dag), uitleg: 'Paars is afname, goud is teruglevering, in MW per uur. Hoe minder de twee op hetzelfde moment vallen, hoe meer opslag of verschuiven oplevert.' }; }
      const d = (await dagen()).duur;
      return { titel: 'Hoeveel uur per jaar het net in Drenthe hoe zwaar belast is', bron: 'netbeheerders-kwartierdata', beeld: duurkromme(d), uitleg: 'Links de zwaarste uren. De steile punt linksboven laat zien dat de hoogste pieken maar kort duren.' };
    },
    uitwerking: ['Welke bedrijven kunnen hun gebruik verschuiven, en wat hebben ze daarvoor nodig?', 'Waar helpt een batterij het net, en waar maakt die het juist drukker?', 'Kunnen buren met een overschot en buren met een tekort afspraken maken?'],
    onbekend: ['De berekening kijkt naar aansluitingen, niet naar de kabels ertussen.', 'Grote batterijen zijn alleen als landelijk totaal bekend.', 'Contracten met flexibele tarieven of tijden zijn niet openbaar.'],
    verdiep: [['#zonnepark', 'Voorbeeld: van zonnepark naar bedrijventerrein, van middag tot nacht'], ['oplossingen', 'Oplossingen per gebied'], ['kansen', 'Rekenhulp: wat bespaart het op de piek?'], ['energiebeeld', 'Koppelkansen op de kaart']],
  },
  {
    id: 'ruimte', naam: 'Ruimte', icoon: 'ruimte', ramp: 'ruimte', kleur: 'var(--ruimte)', hoofd: ['wbn'],
    vraag: 'Wat ligt er al, en wat moet er nog een plek krijgen?',
    kolommen: ['nnn', 'n2k', 'gwb', 'wbn', 'uitg'], lagen: ['opgaven', 'natuur', 'grondwater', 'projecten'], aan: ['opgaven'], claims: true, claimlagen: ['hoogspanning', 'molens'], extra: opgavenblok,
    kort: '<p>Wonen, werken, energie, water, natuur, spoor en Defensie willen allemaal ruimte, vaak op dezelfde plek. Op de kaart staan ze over elkaar. Kies iets op de kaart en lees wat het voor het energiebeeld betekent, wat het in de weg kan zitten en waar het kan helpen.</p>',
    antwoord(m, i) {
      const g = m.gebieden[i];
      return html`<p>${pct(w(m, 'nnn', i))} van ${g.naam} hoort bij het Natuurnetwerk en ${pct(w(m, 'n2k', i))} is Natura 2000-gebied. Op ${pct(w(m, 'gwb', i))} wordt het grondwater beschermd voor drinkwater; daar gelden regels voor boren en bodemenergie.</p>
      <p>${w(m, 'wbn', i) || w(m, 'uitg', i) ? html`Er komt ook ruimtevraag bij: ${opsom([w(m, 'wbn', i) ? nl(w(m, 'wbn', i)) + ' woningen in plannen' : '', w(m, 'uitg', i) ? nl(w(m, 'uitg', i)) + ' hectare uitgeefbaar bedrijventerrein' : ''].filter(Boolean))}.` : 'Grote woningbouw- of terreinplannen staan hier niet in de openbare gegevens.'}</p>`;
    },
    async grafiek(m, i) {
      const l = m.gelijken(i).map(j => ({ naam: m.gebieden[j].naam, v: w(m, 'nnn', j), nu: j === i })).filter(r => r.v != null).sort((a, b) => b.v - a.v).slice(0, 14);
      return { titel: 'Aandeel Natuurnetwerk Nederland', bron: 'provincies-natuur', beeld: balken(l, { eenheid: '%', dec: 0, kleur: 'var(--ruimte)' }), uitleg: 'Een deel van de gebieden overlapt: Natura 2000 ligt vaak ook in het Natuurnetwerk.' };
    },
    uitwerking: ['Waar botsen energieplannen met natuur, drinkwater of landschap?', 'Welke functies kunnen op één plek samen, zoals zon boven parkeren of een station bij een bedrijventerrein?', 'Is er ruimte gereserveerd voor stations, kabels en opslag?'],
    onbekend: ['Van de plannen van Rijk, provincie en gemeenten staan alleen de grootste opgaven erin.', 'Landschap, cultuurhistorie en bodem ontbreken.', 'De kaart laat zien waar stations en kabels ongeveer komen, niet het precieze terrein. Voor batterijen is nog geen plek bekend.'],
    verdiep: [['energiebeeld', 'Alle lagen over elkaar'], ['woningbouw', 'Woningbouw'], ['bedrijven', 'Bedrijventerreinen']],
  },
];
export const THEMA = Object.fromEntries(THEMAS.map(t => [t.id, t]));

/** Het cijfer waarmee een thema in overzichten staat, voor een van deze gebieden. */
export const hoofdcijfer = (m, t, gebieden) => t.hoofd.find(k => gebieden.some(i => m.waarde(k, i) != null)) || t.hoofd[0];

/** Belastingduurkromme voor afname en teruglevering in Drenthe. */
function duurkromme(d) {
  const b = 560, h = 230, L = 44, R = 112, T = 12, B = 30, top = 500, X = u => L + u / 8760 * (b - L - R), Y = v => h - B - v / top * (h - T - B);
  const lijn = (p, k) => `<path class="lijn" d="${p.map(([u, v], i) => `${i ? 'L' : 'M'}${X(u).toFixed(1)} ${Y(v).toFixed(1)}`).join('')}" style="stroke:${k}"/>`;
  let g = '';
  for (let v = 0; v <= top; v += 100) g += `<line class="as${v ? '' : ' nul'}" x1="${L}" x2="${b - R}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${L - 8}" y="${Y(v) + 4}" text-anchor="end">${v}</text>`;
  for (const u of [0, 2000, 4000, 6000, 8000]) g += `<text x="${X(u)}" y="${h - 8}" text-anchor="middle">${nl(u)} uur</text>`;
  g += lijn(d.tl, 'var(--opwek)') + lijn(d.af, 'var(--vraag)') + `<text class="sterk" x="${b - R + 10}" y="${Y(d.af.at(-1)[1]) + 4}">Afname</text><text class="sterk" x="${b - R + 10}" y="${Y(0) + 2}">Teruglevering</text>`;
  return html([`<svg class="graf" viewBox="0 0 ${b} ${h}" role="img" aria-label="Belastingduurkromme in MW. De afname loopt van ${nl(d.af[0][1])} MW in het zwaarste uur naar ${nl(d.af.at(-1)[1])} MW in het lichtste. De teruglevering loopt van ${nl(d.tl[0][1])} MW naar bijna nul.">${g}</svg>`]);
}
