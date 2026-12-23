/**
 * Per thema: wat het landelijke scenario voor Drenthe in 2050 zegt, wat daar lokaal al over bekend is, waar Drenthe
 * tussen de andere provincies staat en welke keuze het meeste uitmaakt. Alle zinnen volgen uit de cijfers in data/etm/.
 */
import { html, nl, icoon, opsom } from '../kern/basis.js';
import { json } from '../kern/data.js';
import { laadEtm, knoppen, SOORT, JAREN, PJ_TWH, UREN } from '../kern/etm.js';
import { BRON, MIDDEN, GEBRUIK, KLEUR, BUREN, NETTEN } from './etm.js';
import { jaarbalken, netbalken, provinciestrook, strookleg } from '../vooruit/beelden.js';

const DR = 'PV22';

/** Het ETM voor Drenthe, met wat er gemeten en lokaal bekend is. Ook de basis onder het energiebeeld in opbouw. */
export async function etmfeiten() {
  const [etm, knop, stromen, schuif, buren] = await Promise.all([laadEtm(), knoppen(), json('etm/stromen'), json('etm/schuifjes'), json('buren')]), bij = new Map(schuif.map(x => [x.id, x]));
  return {
    etm, knop, buren, schuif: bij, w: (k, j) => etm.w(k, DR, j) ?? 0, som: (sleutels, j) => etm.som(sleutels, DR, j), delen: (deel, j) => etm.delen(deel, DR, j), totaal: (deel, j) => etm.delen(deel, DR, j).reduce((t, d) => t + d.v, 0),
    /** [uren over, uren te kort, GWh over, GWh te kort, langste tekort in uren, hoogste tekort in MW] */
    balans: j => etm.balans[DR][SOORT[j]],
    stromen: j => stromen[DR][SOORT[j]], stroomtop: j => stromen[DR][SOORT[j]].filter(([a]) => !['stroom', 'net', 'h2'].includes(a)).reduce((t, x) => t + x[2], 0),
    stroom: (j, van, naar) => stromen[DR][SOORT[j]].filter(x => (!van || x[0] === van) && (!naar || x[1] === naar)).reduce((t, x) => t + x[2], 0),
    /** De stand van een schuifje in het scenario; vast: in de modelversie die niet verandert. */
    zet: (id, j, vast) => bij.get(id)?.w[DR][JAREN.indexOf(j) + (vast ? 2 : 0)] ?? 0,
    buur: Object.fromEntries(buren.k.map(k => [k.id, k])),
    /** Zon en wind in het startjaar zoals het CBS ze telde: in het ETM staan zonneparken dan dubbel. */
    gemeten: etm.gemeten[DR],
  };
}

/* ---------- hulp ---------- */
const pct = (v, d = 0) => nl(v, d) + '%', keer = (a, b) => nl(b / a, b / a < 3 ? 1 : 0), DRAGER = { ...BRON, ...MIDDEN };
/** Energie per bron voor een of meer gebruikers, als balken per jaar. */
const perBron = (c, ...naar) => jaarbalken(j => ['gas', 'olie', 'bio', 'bodem', 'net', 'h2', 'stroom'].map(k => ({ k, naam: DRAGER[k], kleur: KLEUR(k), v: naar.reduce((t, n) => t + c.stroom(j, k, n), 0) })), 2050, 'PJ', 1);
const energie = (c, j, ...naar) => naar.reduce((t, n) => t + c.stroom(j, null, n), 0);
const minder = (a, b) => `${pct(Math.abs(b / a - 1) * 100)} ${b < a ? 'minder' : 'meer'}`;
const WARMTENET = ['households_heater_district_heating_mt_steam_hot_water_share', 'households_heater_district_heating_lt_steam_hot_water_share'], POMP = ['households_heater_heatpump_air_water_electricity_share', 'households_heater_heatpump_ground_water_electricity_share'], HYBRIDE = ['households_heater_hybrid_heatpump_air_water_electricity_share'], KACHEL = ['households_heater_electricity_share'];
const zetsom = (c, ids, j, vast) => ids.reduce((t, id) => t + c.zet(id, j, vast), 0);
const LAND = ['capacity_of_energy_power_solar_pv_solar_radiation', 'capacity_of_energy_battery_solar_pv_solar_radiation'], WIND = ['capacity_of_energy_power_wind_turbine_inland', 'capacity_of_energy_battery_wind_turbine_inland'], DAK = ['capacity_of_households_solar_pv_solar_radiation', 'capacity_of_buildings_solar_pv_solar_radiation'];
/** De ruimte die zonneparken vragen, in vierkante kilometer; de parken van nu met de rekenmaat van het scenario. */
export function zonneparken(c, nuMwp) {
  const vlak = j => c.w('ruimte.zon_land_ruimte', j) + c.w('ruimte.zon_land_batterij_ruimte', j), mw = c.w('ruimte.zon_land_vermogen', 2050) + c.w('ruimte.zon_land_batterij_vermogen', 2050);
  return { nu: nuMwp * vlak(2050) / mw, vlak, deel: vlak(2050) / c.etm.gebieden[DR].km2 * 100 };
}

/* ---------- per thema: titel, beeld, tekst, tafel (wat het scenario aanneemt naast wat bekend is), buur, knoppen en welke cijfers daarbij tellen ---------- */
const VRAAGKANT = k => !k.endsWith('_terug') && k !== 'stroomvraag.curtailment';
const STRAKS = {
  wonen: {
    titel: c => c.stroom(2050, 'gas', 'wonen') < .2 * c.stroom(2023, 'gas', 'wonen') ? 'Woningen stappen over van gas op stroom' : 'Zo komen woningen aan hun energie',
    eenheid: 'Energie voor woningen, in petajoule per jaar', beeld: c => perBron(c, 'wonen'),
    tekst: c => { const [a, b] = [2023, 2050].map(j => energie(c, j, 'wonen')); return `Alle woningen samen gebruiken in 2050 ${minder(a, b)} energie dan in 2023${b < a ? ', vooral doordat een warmtepomp veel zuiniger is dan een cv-ketel' : ''}. Extra isolatie van bestaande woningen zit niet in het scenario.`; },
    tafel: c => {
      const inw = c.schuif.get('households_number_of_inhabitants'), nieuw = c.schuif.get('households_number_of_residences_new');
      return { kop: ['Nu', 'Scenario 2050', 'Prognose, plannen'], rijen: [['Inwoners', nl(inw.lokaal.w.nu * 1e6), nl(inw.w[DR][2] * 1e6), nl(inw.lokaal.w.km50 * 1e6), inw.id], ['Nieuwe woningen', '', nl(nieuw.w[DR][2]), nl(nieuw.lokaal.w.km50), nieuw.id]],
        uitleg: inw.w[DR][2] > inw.lokaal.w.nu && inw.lokaal.w.km50 < inw.lokaal.w.nu ? 'Het scenario verdeelt de landelijke groei over de provincies. CBS en PBL verwachten in Drenthe juist krimp.' : '' };
    },
    buur: ['groei'], knoppen: ['bevolking', 'isolatie'], meet: VRAAGKANT,
  },
  werken: {
    titel: c => c.stroom(2050, 'gas', 'industrie') + c.stroom(2050, 'gas', 'gebouwen') < .2 * (c.stroom(2023, 'gas', 'industrie') + c.stroom(2023, 'gas', 'gebouwen')) ? 'Bedrijven ruilen gas in voor stroom' : 'Zo komen bedrijven aan hun energie',
    eenheid: 'Energie voor industrie, gebouwen en datacenters, in petajoule per jaar', beeld: c => perBron(c, 'industrie', 'gebouwen', 'ict'),
    tekst: c => { const [a, b] = [2023, 2050].map(j => ['industrie', 'gebouwen', 'ict'].reduce((t, n) => t + c.stroom(j, 'stroom', n), 0)), i = [2023, 2050].map(j => c.stroom(j, 'stroom', 'ict') * PJ_TWH * 1000);
      return `De vraag naar stroom gaat van ${nl(a * PJ_TWH, 1)} naar ${nl(b * PJ_TWH, 1)} terawattuur per jaar. Een deel daarvan komt door datacenters: die groeien in het scenario van ${nl(i[0])} naar ${nl(i[1])} gigawattuur, omdat het scenario overal met de landelijke groei rekent. Plannen voor grote datacenters in Drenthe staan niet in de openbare gegevens die wij gebruiken.`; },
    buur: ['belec'], knoppen: ['datacenters', 'waterstof'], meet: VRAAGKANT,
  },
  vervoer: {
    titel: c => { const s = Object.keys(GEBRUIK).filter(k => !['uitvoer', 'afgeregeld', 'verlies', 'grondstof'].includes(k)).map(k => [k, c.stroom(2050, 'stroom', k)]).sort((a, b) => b[1] - a[1]); return s[0][0] === 'vervoer' ? 'Vervoer wordt de grootste gebruiker van stroom' : 'Vervoer stapt over van olie op stroom'; },
    eenheid: 'Energie voor vervoer, in petajoule per jaar', beeld: c => perBron(c, 'vervoer'),
    tekst: c => { const s = c.stroom(2050, 'stroom', 'vervoer'), [a, b] = [2023, 2050].map(j => energie(c, j, 'vervoer')); return `In 2050 vraagt vervoer ${nl(s * PJ_TWH, 1)} terawattuur stroom per jaar, ${pct(s / c.w('drager.electricity', 2050) * 100)} van alle stroom in Drenthe. Toch is er ${minder(a, b)} energie nodig dan in 2023, want een elektromotor is zuiniger dan een brandstofmotor.`; },
    tafel: c => ({ titel: 'Deel van de kilometers op stroom', kop: JAREN.map(String), rijen: [['Personenauto’s', 'car'], ['Bestelauto’s', 'van'], ['Vrachtwagens', 'truck'], ['Bussen', 'bus']].map(([n, k]) => { const id = `transport_${k}_using_electricity_share`; return [n, ...JAREN.map(j => pct(c.zet(id, j))), id]; }) }),
    buur: ['auto'], knoppen: ['thuis-laden'], meet: VRAAGKANT,
  },
  opwek: {
    titel: c => { const z = c.som(['stroomaanbod.solar_pv_roof', 'stroomaanbod.solar_pv_on_land'], 2050) - c.gemeten.zon, w = c.w('stroomaanbod.wind_onshore', 2050) - c.gemeten.wind; return z > 5 * Math.max(0, w) ? 'Er komt vooral zon bij, nauwelijks wind' : 'Zon en wind groeien allebei'; },
    eenheid: 'Stroom uit zon en wind, in terawattuur per jaar',
    beeld: c => jaarbalken(j => [{ k: 'zon', naam: 'Zon', kleur: KLEUR('zon'), v: j === 2023 ? c.gemeten.zon : c.som(['stroomaanbod.solar_pv_roof', 'stroomaanbod.solar_pv_on_land'], j) }, { k: 'wind', naam: 'Wind op land', kleur: KLEUR('wind'), v: j === 2023 ? c.gemeten.wind : c.w('stroomaanbod.wind_onshore', j) }], 2050, 'TWh', PJ_TWH),
    tekst: c => { const e = c.som(['stroomaanbod.solar_pv_roof', 'stroomaanbod.solar_pv_on_land', 'stroomaanbod.wind_onshore'], 2050) / c.w('drager.electricity', 2050) * 100, [m, v] = [zetsom(c, WIND, 2050), zetsom(c, WIND, 2050, true)];
      return `Over een heel jaar is dat ${pct(e)} van de stroom die Drenthe dan gebruikt. Hoeveel wind erbij komt, is een aanname: de versie van het scenario die elke maand wordt bijgewerkt, rekent met ${nl(m)} megawatt${Math.abs(v / m - 1) > .1 ? `, de vaste versie met ${nl(v)}` : ''}.`; },
    tafel: c => ({ titel: 'Vermogen in megawatt', kop: ['Nu', 'Scenario 2050'], rijen: [['Zon op land', nl(c.schuif.get(LAND[0]).lokaal.w.nu), nl(zetsom(c, LAND, 2050)), LAND[0]], ['Zon op daken', nl(DAK.reduce((t, id) => t + c.schuif.get(id).lokaal.w.nu, 0)), nl(zetsom(c, DAK, 2050)), DAK[0]], ['Wind op land', nl(c.schuif.get(WIND[0]).lokaal.w.nu), nl(zetsom(c, WIND, 2050)), WIND[0]]] }),
    buur: ['zoni', 'windi'], knoppen: ['geen-zonneparken', 'wind-dubbel'],
  },
  warmte: {
    titel: c => c.zet('households_heater_combined_network_gas_share', 2050) < 5 ? 'De cv-ketel op gas verdwijnt' : 'Zo verwarmen woningen in 2050',
    eenheid: 'Waarmee woningen verwarmen, in procenten',
    beeld: c => jaarbalken(j => [['gas', 'Gasketel', ['households_heater_combined_network_gas_share'], KLEUR('gas')], ['bio', 'Hout of pellets', ['households_heater_wood_pellets_share'], KLEUR('bio')], ['hybride', 'Hybride warmtepomp', HYBRIDE, 'var(--k4)'], ['pomp', 'Warmtepomp', POMP, KLEUR('stroom')], ['kachel', 'Elektrische (bij)verwarming', KACHEL, KLEUR('accu')], ['net', 'Warmtenet', WARMTENET, KLEUR('net')]].map(([k, naam, ids, kleur]) => ({ k, naam, kleur, v: zetsom(c, ids, j) })), 2050, '%', 1),
    tekst: c => { const ids = [...WARMTENET, ...POMP, ...HYBRIDE], gelijk = ids.every(id => { const w = [...BUREN.map(b => b[0]), 'NL'].map(g => c.schuif.get(id).w[g]?.[2] ?? 0); return w.every(v => Math.abs(v - c.zet(id, 2050)) < .5); });
      return `${gelijk ? 'Dit is geen Drentse keuze. In Groningen, Friesland, Overijssel en heel Nederland staan dezelfde percentages: het landelijke gemiddelde is overal ingevuld.' : 'Het scenario verdeelt de landelijke aantallen over de provincies.'} De Startanalyse rekent per buurt uit wat het goedkoopste is, en komt op een heel andere verdeling.`; },
    tafel: c => { const L = id => c.schuif.get(id).lokaal.w.km50, elektrisch = 100 - [...WARMTENET, ...HYBRIDE].reduce((t, id) => t + L(id), 0);
      return { titel: 'Deel van de woningen', kop: ['Scenario 2050', 'Startanalyse'], rijen: [['Warmtenet', pct(zetsom(c, WARMTENET, 2050)), pct(WARMTENET.reduce((t, id) => t + L(id), 0)), WARMTENET[0]], ['Volledig elektrisch', pct(zetsom(c, [...POMP, ...KACHEL], 2050)), pct(elektrisch), POMP[0]], ['Hybride', pct(zetsom(c, HYBRIDE, 2050)), pct(L(HYBRIDE[0])), HYBRIDE[0]]] }; },
    buur: ['gasw'], knoppen: ['geen-warmtenet', 'startanalyse', 'hybride'], meet: VRAAGKANT,
  },
  net: {
    titel: c => { const l = NETTEN.filter(([k]) => c.w(`net.${k}_terug`, 2050) > c.w(`net.${k}_afname`, 2050)); return l.length ? `Op ${opsom(l.map(([, naam]) => naam.toLowerCase()))} is teruglevering de hoogste piek` : 'Op het hele net is afname de hoogste piek'; },
    eenheid: 'Hoogste piek in 2050 per deel van het net', beeld: c => netbalken(c.etm, DR, 2050, false),
    tekst: () => 'Het ETM rekent met één net voor heel Drenthe. Welk station vol raakt, zie je er niet in. Op hoogspanning telt ook stroom mee die daarna wordt afgeregeld. Cijfers over 2023 staan er niet bij, omdat het model de zonneparken in dat jaar dubbel telt.',
    extra: c => { const [gr, ov] = ['PV20', 'PV23'].map(g => c.buren.voeding[g][0]); return html`<h3>Het net stopt niet bij de grens</h3><p>${nl(gr)} Drentse huishoudens krijgen stroom via een station in Groningen en ${nl(ov)} via een station in Overijssel. <a href="#vooruit/buren?naar=verbonden">Bekijk waar we aan elkaar vastzitten</a></p>`; },
    knoppen: ['geen-zonneparken', 'niet-aftoppen', 'geen-warmtenet'], meet: k => k.startsWith('net.'),
  },
  flex: {
    titel: c => `In ${nl(c.balans(2050)[1])} uur van 2050 is er stroom te kort`,
    eenheid: 'Uren per jaar waarin Drenthe zelf genoeg stroom maakt of niet',
    beeld: c => jaarbalken(j => { const [over, tekort] = c.balans(j); return [{ k: 'tekort', naam: 'Stroom te kort', kleur: 'var(--vraag)', v: tekort }, { k: 'gelijk', naam: 'In balans', kleur: 'color-mix(in srgb,var(--inkt3) 40%,var(--op))', v: UREN - over - tekort }, { k: 'over', naam: 'Stroom over', kleur: 'var(--opwek-vlak)', v: over }]; }, 2050, 'uur', 1, false),
    tekst: c => { const lang = c.balans(2050)[4] / 24, sa = c.etm.samen.km50; const [gr, ...rest] = BUREN.map(([g, naam]) => [naam, sa[g][1]]);
      return `Het langste tekort duurt ${nl(lang)} dagen; dat vangt geen batterij op. ${gr[0]} heeft dan in ${pct(gr[1])} van de uren stroom over, ${opsom(rest.map(([naam, v]) => `${naam} ${v ? 'in ' + pct(v) : 'nooit'}`))}. In 2023 was er in werkelijkheid vaker te weinig dan hier staat, omdat het model de zonneparken in dat jaar dubbel telt.`; },
    buur: ['opwi'], knoppen: ['geen-batterijen', 'thuisbatterijen', 'waterstof'],
  },
  ruimte: {
    titel: (c, m) => { const z = zonneparken(c, m.waarde('zonv', 0)); return `Zonneparken groeien van ${nl(z.nu)} naar ${nl(z.vlak(2050))} vierkante kilometer`; },
    eenheid: 'Ruimte voor zonneparken, in vierkante kilometer',
    beeld: (c, m) => { const z = zonneparken(c, m.waarde('zonv', 0)); return jaarbalken(j => [{ k: 'zon', naam: 'Zonneparken', kleur: KLEUR('zon'), v: j === 2023 ? z.nu : z.vlak(j) }], 2050, 'km²', 1, false, ['Nu', '2040', '2050']); },
    tekst: (c, m) => `In 2050 is dat ${pct(zonneparken(c, m.waarde('zonv', 0)).deel, 1)} van Drenthe. Het scenario zegt hoeveel er komt, niet waar. Waar het past naast natuur, drinkwater, landbouw en woningen, is een vraag voor het energiebeeld.`,
    buur: ['dicht', 'boer'], knoppen: ['geen-zonneparken'],
  },
};

/* ---------- wat een knop doet, in woorden ---------- */
const PIEK = Object.fromEntries(NETTEN.flatMap(([k, naam]) => [['afname', 'afname'], ['terug', 'teruglevering']].map(([r, n]) => [`net.${k}_${r}`, `hoogste ${n} op ${naam.toLowerCase()}`])));
const HEEL = { 'stroomaanbod.import': 'stroom van buiten', 'stroomvraag.curtailment': 'stroom die blijft liggen', 'drager.electricity': 'stroomgebruik', 'drager.natural_gas_and_derivatives': 'gas uit het net' };
/** Teruglevering op middenspanning komt vooral van grote batterijen en zegt weinig over de keuze zelf: alleen noemen als er niets anders is. */
const LAATST = 'net.mv_terug';
/** De twee grootste verschillen met het scenario die boven de ruis van het model uitkomen. */
export function verschil(c, id, meet = () => true) {
  const l = [...Object.keys(HEEL), ...Object.keys(PIEK)].filter(k => meet(k) && !c.knop.klein(id, k)).map(k => [k, c.knop.pct(id, k)]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).filter((x, n, l) => x[0] !== LAATST || l.length === 1).slice(0, 2);
  const zin = opsom(l.map(([k, v]) => HEEL[k] ? `${pct(Math.abs(v))} ${v > 0 ? 'meer' : 'minder'} ${HEEL[k]}` : `${PIEK[k]} ${pct(Math.abs(v))} ${v > 0 ? 'hoger' : 'lager'}`));
  return zin ? zin[0].toUpperCase() + zin.slice(1) : 'Maakt in het model bijna niets uit';
}

/** Het blok Naar 2050 op de pagina van een thema. Gaat altijd over heel Drenthe. */
export async function straks(thema, m) {
  const s = STRAKS[thema]; if (!s) return null;
  const c = await etmfeiten(), t = s.tafel?.(c), knop = id => c.knop.knoppen[c.knop.nr[id] - 1];
  return html`<header><p>Heel Drenthe in het landelijke scenario</p><h2>${s.titel(c, m)}</h2></header>
    <figure><figcaption>${s.eenheid}</figcaption>${s.beeld(c, m)}</figure>
    <p>${s.tekst(c, m)}</p>
    ${t ? html`<table class="kaal straktafel"><thead><tr><th scope="col">${t.titel ? t.titel : html`<span class="vh">Uitgangspunt</span>`}</th>${t.kop.map(k => html`<th scope="col" class="r">${k}</th>`)}</tr></thead><tbody>${t.rijen.map(r => html`<tr><th scope="row"><a href="#vooruit/uitgangspunten?naar=s-${r.at(-1)}">${r[0]}</a></th>${r.slice(1, -1).map(v => html`<td class="r">${v}</td>`)}</tr>`)}</tbody></table>${t.uitleg ? html`<p>${t.uitleg}</p>` : ''}` : ''}
    ${s.extra ? s.extra(c) : ''}
    ${s.buur ? html`<h3>Drenthe naast de andere provincies</h3><ul class="straksbuur">${s.buur.map(k => html`<li><a class="strook" href="#vooruit/buren?naar=c-${k}">${provinciestrook(c.buur[k])}</a></li>`)}</ul>${strookleg()}` : ''}
    <h3>${s.knoppen.length > 1 ? 'Keuzes die verschil maken' : 'Een keuze die verschil maakt'}</h3>
    <ul class="straksknop">${s.knoppen.map(id => html`<li><a href="#vooruit/verschil?naar=r-${id}"><b>${knop(id).naam}</b><span>${verschil(c, id, s.meet)}</span>${icoon('pijl')}</a></li>`)}</ul>
    <p class="klein stil">Koersvaste Middenweg is het landelijke scenario waar elk energiebeeld mee begint. Drenthe heeft het nog niet aangepast. <a href="#vooruit/uitgangspunten?naar=a-${thema}">Loop de uitgangspunten na</a></p>`;
}
