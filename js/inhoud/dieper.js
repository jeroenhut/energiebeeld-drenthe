/**
 * Wat er achter elke sector, energiebron en elk deel van het net zit. Opent vanuit het stroombeeld en de indicatoren.
 *
 * Elk onderdeel krijgt c: de cijfers van het gekozen gebied (zie cijfers() in vooruit/dieper.js).
 * wat: wat hoort erbij, als tekst of wat(c). hoofd(c, jaar, gebied): het hoofdcijfer in PJ, ook voor de vergelijking per inwoner.
 * delen(c): de opbouw per jaar, met kop. tekst(c): wat er verandert. rijen(c): waar het scenario mee rekent, [naam, waarde per jaar, schuifje].
 * deel: noem ook het deel van alle energie. kaal: het aandeel in de legenda in plaats van het verschil met 2023, omdat 2023 anders is geteld. buren: false zonder vergelijking per inwoner, 'provincies' zonder Nederland, omdat het cijfer daar iets anders telt. let(c): klopt dit voor Drenthe. gemeente(c): wat er nu per gemeente is gemeten. knoppen: keuzes die verschil maken, of meet: de cijfers waar die op letten.
 */
import { nl } from '../kern/basis.js';
import { JAREN, PJ_TWH, UREN } from '../kern/etm.js';
import { BRON, MIDDEN, KLEUR, NETTEN } from './etm.js';
import { pblVerdeling } from './themas.js';

const TWH = ['TWh', PJ_TWH], PJ = ['PJ', 1], GRIJS = 'var(--e-buiten)';
const pct = (v, d = 0) => nl(v, d) + '%', twh = (v, d = v * PJ_TWH < 10 ? 1 : 0) => nl(v * PJ_TWH, d) + ' TWh', pj = v => nl(v, v < 10 ? 1 : 0) + ' PJ', mw = v => nl(v) + ' MW';
const anders = (a, b) => `${pct(Math.abs(b / a - 1) * 100)} ${b < a ? 'minder' : 'meer'}`;
/** Een rij in de tabel: per jaar een waarde, met het schuifje erbij als de bezoeker die kan aanpassen. Alles nul: dan blijft de rij weg. */
const rij = (naam, f, vorm, schuifje) => { const w = JAREN.map(f), leeg = !w.some(Boolean); return [naam, w.map(v => v == null || leeg ? '' : vorm(v)), schuifje]; };

/* ---------- opbouw van een balk ---------- */
const DRAGER = { ...BRON, ...MIDDEN };
/** Waar de energie voor deze gebruikers vandaan komt. */
const uit = (c, ...naar) => j => ['stroom', 'net', 'h2', 'bio', 'bodem', 'gas', 'olie'].map(k => ({ k, naam: DRAGER[k], kleur: KLEUR(k), v: naar.reduce((t, n) => t + c.stroom(j, k, n), 0) }));
const DOEL = [['wonen', 'Woningen', 's-wonen'], ['gebouwen', 'Gebouwen', 's-gebouwen'], ['vervoer', 'Vervoer', 's-vervoer'], ['industrie', 'Industrie', 's-industrie', 'ict'], ['landbouw', 'Landbouw', 's-landbouw'], ['grondstof', 'Grondstof', 'olie'], ['stroom', 'Om stroom te maken', 'stroom'], ['net', 'Naar warmtenetten', 'net'], ['h2', 'Om waterstof te maken', 'h2'], ['uitvoer', 'Naar buiten', 'buiten'], ['verlies', 'Verlies', 'v-weg']];
/** Waar deze bron voor wordt gebruikt. */
const naar = (c, van) => j => DOEL.map(([k, naam, kleur, ...ook]) => ({ k, naam, kleur: KLEUR(kleur), v: [k, ...ook].reduce((t, n) => t + c.stroom(j, van, n), 0) }));
const los = (naam, kleur, f) => j => [{ k: 'x', naam, kleur, v: f(j) }];
const som = l => l.reduce((t, d) => t + d.v, 0);

/* ---------- groepen cijfers die vaker terugkomen ---------- */
const LAND = ['ruimte.zon_land', 'ruimte.zon_land_batterij'], WIND = ['ruimte.wind_groot', 'ruimte.wind_batterij'];
const DAK = ['ruimte.zon_dak_woningen', 'ruimte.zon_dak_gebouwen'];
const plus = (c, l, wat, j) => c.som(l.map(k => `${k}_${wat}`), j);
const VERWARMING = ['stroomvraag.households_final_demand_for_space_heating_and_hot_water', 'stroomvraag.buildings_final_demand_for_space_heating'];
const WARMTENET = ['households_heater_district_heating_mt_steam_hot_water_share', 'households_heater_district_heating_lt_steam_hot_water_share'];
const POMP = ['households_heater_heatpump_air_water_electricity_share', 'households_heater_heatpump_ground_water_electricity_share'], HYBRIDE = ['households_heater_hybrid_heatpump_air_water_electricity_share'];
/** De bronnen van warmtenetten, op alle temperaturen samen. */
const WARMTEBRON = [['aarde', 'Aardwarmte en bodemwarmte', KLEUR('bodem'), /well_(deep|shallow)/], ['water', 'Water en afvalwater', KLEUR('h2'), /(surface|waste)_water|heatpump_water_water/], ['rest', 'Restwarmte en zonnewarmte', KLEUR('zon'), /residual|solar/], ['stroom', 'Stroom', KLEUR('stroom'), /p2h/], ['bio', 'Hout, afval en biogas', KLEUR('bio'), /pellets|waste_mix|biogas/], ['gas', 'Aardgas', KLEUR('gas'), /network_gas/]];
const warmtebronnen = c => j => WARMTEBRON.map(([k, naam, kleur, p]) => ({ k, naam, kleur, v: c.som(Object.keys(c.etm.q).filter(q => /^warmtenet_.t\.(energy|residual)/.test(q) && p.test(q)), j) }));
/** Uren per jaar: [over, tekort, GWh over, GWh tekort, langste tekort, hoogste tekort]. */
const uren = (c, i) => j => c.balans(j)?.[i];
/** Stroom over of te kort in PJ, geteld over de uren. Het jaartotaal van het model streept uren tegen elkaar weg voor 2023. */
const perUur = i => (c, j, g) => (c.balans(j, g)?.[i] ?? 0) * .0036;
/** Zonnestroom die panelen kunnen maken en die ze na het aftoppen op zonnige uren leveren, in PJ. */
const ZONMAAT = ['zon_dak_woningen', 'zon_dak_gebouwen', 'zon_land', 'zon_land_batterij'];
const zonstroom = (c, wat, j) => c.som(ZONMAAT.map(k => `zon.${k}_${wat}`), j);
/** Wanneer er in 2050 stroom over of te kort is, geteld in het saldo per uur van het scenario. */
const WANNEER = {
  over: { PV22: ', vooral overdag in het voorjaar en de zomer', PV21: ', vooral in het voorjaar en de zomer', PV23: ', bijna altijd op een zonnige dag', PV20: ', het hele jaar door. Dat komt door de wind op zee', NL: '' },
  tekort: { PV22: ', vooral ’s nachts en in de winter', PV21: ', vooral ’s nachts en in de winter', PV23: ', het hele jaar door', PV20: '', NL: ', het hele jaar door' },
};
const tak = (c, nr, soort = 'elek') => i => { const w = c.takken[soort][c.m.gebieden[i].id]; return nr.reduce((t, n) => t + (w[n] || 0), 0); };
const GEHEIM = 'Het CBS laat een branche weg als er één bedrijf in te herkennen is. De echte waarde kan dus hoger zijn.';

export const DIEPER = {
  /* ---------- waar energie voor nodig is ---------- */
  wonen: {
    naam: 'Woningen', thema: 'wonen', deel: true, wat: 'Alles wat huishoudens thuis gebruiken: verwarming, warm water, koken, licht en apparaten. De auto telt bij vervoer, ook als die thuis laadt.',
    maat: PJ, hoofd: (c, j, g) => c.w('sector.households', j, g), kop: 'Waar die energie vandaan komt', delen: c => uit(c, 'wonen'),
    tekst: c => { const per = j => c.w('sector.households', j) / c.w('dashboard.woningen', j) * 1e6;
      return `Eén woning gebruikte in 2023 gemiddeld ${nl(per(2023))} gigajoule per jaar, in 2050 is dat ${nl(per(2050))}. Dat komt vooral door de warmtepomp: die haalt de meeste warmte uit de lucht of de bodem en heeft daar weinig stroom voor nodig. Extra isolatie van bestaande woningen zit niet in het scenario.`; },
    rijen: c => [rij('Woningen', j => c.w('dashboard.woningen', j), nl, 'households_number_of_residences_new'), rij('Op een warmtenet', j => c.zet(WARMTENET, j), pct, WARMTENET[0]), rij('Met een warmtepomp', j => c.zet(POMP, j), pct, POMP[0]), rij('Met een hybride warmtepomp', j => c.zet(HYBRIDE, j), pct, HYBRIDE[0]), rij('Stroom voor verwarming', j => c.w(VERWARMING[0], j), twh), rij('Overige stroom', j => c.w('stroomvraag.households_final_demand_excl_space_heating_and_hot_water', j), twh)],
    let: c => { const inw = c.schuif.get('households_number_of_inhabitants'), nieuw = c.schuif.get('households_number_of_residences_new');
      return `Het scenario rekent in 2050 op ${nl(inw.w[c.g][2] * 1e6)} inwoners en ${nl(nieuw.w[c.g][2])} nieuwe woningen. De prognose van CBS en PBL komt uit op ${nl(inw.lokaal.w.km50 * 1e6)} inwoners, en in de bekende plannen staan ${nl(nieuw.lokaal.w.km50)} woningen.`; },
    gemeente: c => ({ kop: 'Aardgas per woning in 2025', eenheid: 'm³', w: i => c.m.waarde('gasw', i) }), knoppen: ['isolatie', 'geen-warmtenet', 'bevolking'],
  },
  gebouwen: {
    naam: 'Gebouwen', thema: 'werken', deel: true, wat: 'Kantoren, winkels, scholen, horeca, zorg en andere gebouwen waar mensen werken of komen. Fabrieken en datacenters staan bij industrie.',
    maat: PJ, hoofd: (c, j, g) => c.w('sector.buildings', j, g), kop: 'Waar die energie vandaan komt', delen: c => uit(c, 'gebouwen'),
    tekst: c => { const t = som(uit(c, 'gebouwen')(2050)), s = c.stroom(2050, 'stroom', 'gebouwen'), n = c.stroom(2050, 'net', 'gebouwen'), [x, y] = [2023, 2050].map(j => c.som([VERWARMING[1], 'stroomvraag.buildings_final_demand_excl_space_heating'], j));
      return `Ook gebouwen gaan van het gas af. ${t ? `In 2050 komt ${pct(s / t * 100)} van hun energie uit stroom en ${pct(n / t * 100)} uit een warmtenet. ` : ''}${Math.abs(y / x - 1) < .1 ? 'Het stroomgebruik verandert weinig: verwarmen' : 'Verwarmen'} vraagt meer stroom, maar lampen en apparaten worden zuiniger.`; },
    rijen: c => [rij('Op een warmtenet', j => c.zet(['buildings_space_heater_district_heating_mt_steam_hot_water_share', 'buildings_space_heater_district_heating_lt_steam_hot_water_share'], j), pct, 'buildings_space_heater_district_heating_mt_steam_hot_water_share'), rij('Met een warmtepomp of bodemopslag', j => c.zet(['buildings_space_heater_heatpump_air_water_electricity_share', 'buildings_space_heater_collective_heatpump_water_water_ts_electricity_share'], j), pct, 'buildings_space_heater_heatpump_air_water_electricity_share'), rij('Met een hybride warmtepomp', j => c.zet(['buildings_space_heater_hybrid_heatpump_air_water_electricity_share'], j), pct, 'buildings_space_heater_hybrid_heatpump_air_water_electricity_share'), rij('Zuiniger door isolatie', j => c.zet(['buildings_insulation_existing_buildings'], j), pct, 'buildings_insulation_existing_buildings'), rij('Stroom voor verwarming', j => c.w(VERWARMING[1], j), twh), rij('Overige stroom', j => c.w('stroomvraag.buildings_final_demand_excl_space_heating', j), twh)],
    gemeente: c => ({ kop: 'Stroom voor handel, diensten, onderwijs en zorg in 2025', eenheid: 'GWh', w: tak(c, [4, 5, 6]), noot: GEHEIM }), knoppen: ['geen-warmtenet', 'kouder'],
  },
  vervoer: {
    naam: 'Vervoer', thema: 'vervoer', deel: true, wat: 'Auto’s, bestelbussen, vrachtwagens, bussen, treinen en schepen. Internationale lucht- en scheepvaart telt niet mee.',
    maat: PJ, hoofd: (c, j, g) => c.w('sector.transport', j, g), kop: 'Waar die energie vandaan komt', delen: c => uit(c, 'vervoer'),
    tekst: c => `Een elektromotor zet bijna alle stroom om in beweging, een brandstofmotor maar een klein deel van de benzine of diesel. Daardoor is er in 2050 ${anders(c.w('sector.transport', 2023), c.w('sector.transport', 2050))} energie nodig, terwijl er meer kilometers worden gereden. Vervoer vraagt dan ${twh(c.w('stroomvraag.national_transport_final_demand', 2050))} stroom: ${pct(c.w('stroomvraag.national_transport_final_demand', 2050) / c.w('drager.electricity', 2050) * 100)} van al het stroomgebruik.`,
    rijen: c => [...[['Personenauto’s op stroom', 'car'], ['Bestelbussen op stroom', 'van'], ['Vrachtwagens op stroom', 'truck'], ['Bussen op stroom', 'bus']].map(([n, k]) => rij(n, j => c.zet([`transport_${k}_using_electricity_share`], j), pct, `transport_${k}_using_electricity_share`)), rij('Vrachtwagens op waterstof', j => c.zet(['transport_truck_using_hydrogen_share'], j), pct, 'transport_truck_using_hydrogen_share'), rij('Laden gebeurt thuis', j => c.zet(['transport_car_using_electricity_home_charging_share'], j), pct, 'transport_car_using_electricity_home_charging_share')],
    let: c => `Voor elke provincie is hetzelfde aandeel elektrische voertuigen ingevuld. Drenthe heeft wel meer auto’s: ${nl(c.buur('auto', 'PV22'))} per 1.000 inwoners, tegen ${nl(c.buur('auto', 'NL'))} in heel Nederland.`,
    gemeente: c => ({ kop: 'Openbare laadpunten per 1.000 auto’s, december 2026', eenheid: '', dec: 1, w: i => c.m.waarde('laad', i) / c.m.waarde('auto', i) * 1000 }), knoppen: ['thuis-laden'],
  },
  industrie: {
    naam: 'Industrie', thema: 'werken', deel: true, wat: 'Fabrieken, voedselverwerking, winning van delfstoffen en datacenters.',
    maat: PJ, hoofd: (c, j, g) => c.w('sector.industry', j, g), kop: 'Waar die energie vandaan komt', delen: c => uit(c, 'industrie', 'ict'),
    tekst: c => { const f = k => c.w('sector.' + k, 2050) / c.w('sector.' + k, 2023), enige = f('industry') > 1.02 && ['households', 'buildings', 'transport', 'agriculture'].every(k => f(k) < 1), i = c.w('stroomvraag.industry_final_demand_ict', 2050), s = i + c.w('stroomvraag.industry_final_demand_excl_ict', 2050);
      return `${enige ? 'Industrie is de enige sector die in het scenario meer energie gaat gebruiken. ' : ''}Fabrieken ruilen aardgas in voor stroom, waterstof en groen gas. Datacenters zijn in 2050 goed voor ${pct(i / s * 100)} van het stroomgebruik in deze groep.`; },
    rijen: c => [rij('Stroom voor fabrieken', j => c.w('stroomvraag.industry_final_demand_excl_ict', j), twh), rij('Stroom voor datacenters', j => c.w('stroomvraag.industry_final_demand_ict', j), v => twh(v, 2), 'industry_useful_demand_for_other_ict'), rij('Omvang voedselindustrie', j => c.zet(['industry_useful_demand_for_other_food'], j), pct, 'industry_useful_demand_for_other_food'), rij('Omvang chemie', j => c.zet(['industry_useful_demand_for_chemical_other'], j), pct, 'industry_useful_demand_for_chemical_other'), rij('Omvang overige industrie', j => c.zet(['industry_useful_demand_for_aggregated_other_energetic'], j), pct, 'industry_useful_demand_for_aggregated_other_energetic')],
    let: () => 'Het scenario verdeelt de landelijke groei en krimp en weet niet welke bedrijven hier staan of wat hun plannen zijn. Dat is een van de eerste dingen om met bedrijven na te lopen.',
    gemeente: c => ({ kop: 'Stroom geleverd aan alle bedrijven in 2025', eenheid: 'GWh', w: i => c.m.waarde('belec', i) }), knoppen: ['datacenters', 'waterstof'],
  },
  ict: {
    naam: 'Datacenters', thema: 'werken', buren: false, wat: 'De stroom voor servers en koeling, van een serverruimte tot een groot rekencentrum.',
    maat: TWH, hoofd: (c, j, g) => c.w('stroomvraag.industry_final_demand_ict', j, g), kop: 'Stroom per jaar', delen: c => los('Datacenters', KLEUR('s-industrie'), j => c.w('stroomvraag.industry_final_demand_ict', j)),
    tekst: c => { const [a, b] = [2023, 2050].map(j => c.w('stroomvraag.industry_final_demand_ict', j)); return `In het scenario gaan datacenters ${nl(b / a)} keer zoveel stroom gebruiken. Dat is de landelijke groei, die voor elke provincie gelijk is ingevuld. Een datacenter draait dag en nacht door en vraagt dus ook stroom als er geen zon of wind is.`; },
    rijen: c => [rij('Omvang datacenters en ICT', j => c.zet(['industry_useful_demand_for_other_ict'], j), pct, 'industry_useful_demand_for_other_ict'), rij('Deel van het stroomgebruik', j => c.w('stroomvraag.industry_final_demand_ict', j) / c.w('drager.electricity', j) * 100, v => pct(v, 1))],
    let: () => 'Plannen voor grote datacenters in Drenthe staan niet in de openbare gegevens die deze site gebruikt. Komen die er niet, dan valt deze post grotendeels weg.', knoppen: ['datacenters'],
  },
  landbouw: {
    naam: 'Landbouw', deel: true, wat: 'Stroom en warmte voor stallen, kassen, koeling en pompen.',
    maat: PJ, hoofd: (c, j, g) => c.w('sector.agriculture', j, g), kop: 'Waar die energie vandaan komt', delen: c => uit(c, 'landbouw'),
    tekst: c => `Landbouw is de kleinste sector in het ETM, maar dat beeld is niet compleet. Diesel voor trekkers en andere machines staat niet in de regionale cijfers van het ETM, dus in werkelijkheid ligt het gebruik hoger.`,
    rijen: c => [rij('Stroom', j => c.w('stroomvraag.agriculture_final_demand_excl_space_heating', j) + c.w('stroomvraag.agriculture_final_demand_for_space_heating', j), twh), rij('Deel van het stroomgebruik', j => (c.w('stroomvraag.agriculture_final_demand_excl_space_heating', j) + c.w('stroomvraag.agriculture_final_demand_for_space_heating', j)) / c.w('drager.electricity', j) * 100, pct)],
    let: c => { const [d, e] = ['drenthe', 'emmen'].map(g => c.takken.gas[g][0]); return `Volgens het CBS ging er in 2025 aardgas naar de Drentse landbouw: ${nl(d)} miljoen m³. Daarvan ging ${nl(e)} miljoen naar Emmen, waar de meeste kassen staan. Wat er met die warmtevraag gebeurt, is een vraag voor het energiebeeld.`; },
    gemeente: c => ({ kop: 'Stroom geleverd aan landbouw in 2025', eenheid: 'GWh', w: tak(c, [0]) }), knoppen: [],
  },
  grondstof: {
    naam: 'Grondstof', thema: 'werken', wat: 'Olie, gas en biomassa waar iets van wordt gemaakt, bijvoorbeeld plastic of asfalt. Die energie wordt niet verbrand, maar zit in het product.',
    maat: PJ, hoofd: (c, j, g) => c.naarDoel(j, 'grondstof', g), kop: 'Waar het van wordt gemaakt', delen: c => uit(c, 'grondstof'),
    tekst: () => 'Dit deel verandert weinig, want voor grondstoffen bestaat nog bijna geen vervanging. Het telt niet mee in de energievraag per sector.', knoppen: [],
  },

  /* ---------- in welke vorm ---------- */
  stroom: {
    naam: 'Stroom', thema: 'flex', deel: true, wat: 'De stroom die woningen, bedrijven en vervoer hier gebruiken, waar die ook vandaan komt.',
    maat: TWH, hoofd: (c, j, g) => c.w('drager.electricity', j, g), kop: 'Waar de stroom voor nodig is',
    delen: c => j => { const s = k => c.som(Object.keys(c.etm.q).filter(q => q.startsWith('stroomvraag.' + k)), j); return [['Woningen', 's-wonen', 'households'], ['Gebouwen', 's-gebouwen', 'buildings'], ['Vervoer', 's-vervoer', 'national_transport'], ['Industrie en datacenters', 's-industrie', 'industry_final'], ['Landbouw', 's-landbouw', 'agriculture'], ['Energiebedrijven zelf', 'net', 'energy_final'], ['Internationaal vervoer', 'olie', 'international_transport']].map(([naam, kleur, k]) => ({ k, naam, kleur: KLEUR(kleur), v: s(k) })); },
    tekst: c => { const t = c.w('drager.electricity', 2050), ook = [['central_heating', 'warmtenetten'], ['electrolysis', 'het maken van waterstof']].map(([k, n]) => [c.som(Object.keys(c.etm.q).filter(q => q.startsWith('stroomvraag.' + k)), 2050), n]).filter(x => x[0] > .1).map(([v, n]) => `${twh(v)} naar ${n}`);
      return `Woningen, vervoer en bedrijven stappen over op stroom. Daardoor is er in 2050 ${nl(t / c.w('drager.electricity', 2023), 1)} keer zoveel stroom nodig als in 2023${c.totaal(2050) < c.totaal(2023) ? ', terwijl er in totaal minder energie nodig is' : ''}. Van al die stroom gaat ${pct(c.w('stroomvraag.national_transport_final_demand', 2050) / t * 100)} naar vervoer en ${pct(c.som(VERWARMING, 2050) / t * 100)} naar verwarming.${ook.length ? ` Daarbovenop gaat er ${ook.join(' en ')}.` : ''}`; },
    rijen: c => [rij('Uit zon en wind van hier', j => c.eigen(j), twh), rij('Verwarming van woningen en gebouwen', j => c.som(VERWARMING, j), twh), rij('Verlies in kabels en opslag', j => c.som(['stroomvraag.distribution_losses', 'stroomvraag.storage_losses'], j), v => twh(v, 2)), rij('Uren met stroom te kort', uren(c, 1), nl), rij('Uren met stroom over', uren(c, 0), nl)],
    let: c => `Met de cijfers die lokaal al bekend zijn, vooral over inwoners en nieuwe woningen, is er in 2050 ${pct(Math.abs(c.knop.pct('lokaal', 'drager.electricity')))} minder stroom nodig.`,
    gemeente: c => ({ kop: 'Afname van het net, okt 2025 tot en met sep 2026', eenheid: 'GWh', w: i => c.m.waarde('af', i) / 1000 }), meet: ['drager.electricity', 'stroomaanbod.import'], verder: [['uren', 'Elk uur van het jaar']],
  },
  gas: {
    naam: 'Gas', thema: 'warmte', deel: true, wat: 'Gas uit het net: nu bijna alleen aardgas, straks vooral groen gas uit mest, afval en andere resten.',
    maat: PJ, hoofd: (c, j, g) => c.w('drager.natural_gas_and_derivatives', j, g), kop: 'Waar aardgas voor wordt gebruikt', delen: c => naar(c, 'gas'),
    tekst: c => { const t = c.w('drager.natural_gas_and_derivatives', 2050), a = ['wonen', 'gebouwen', 'industrie', 'vervoer', 'landbouw'].reduce((s, n) => s + c.stroom(2050, 'gas', n), 0);
      return `Woningen, bedrijven en vervoer gebruiken in 2050 nog ${pj(t)} gas uit het net, tegen ${pj(c.w('drager.natural_gas_and_derivatives', 2023))} in 2023. ${a && t > a ? `Daarvan is ${pct((1 - a / t) * 100)} groen gas. ` : ''}Dat is vooral voor de industrie en voor hybride warmtepompen op koude dagen. Groen gas telt in het stroombeeld bij biomassa.${c.stroom(2050, 'gas', 'h2') > 1 ? ` Daarnaast wordt er waterstof gemaakt van ${pj(c.stroom(2050, 'gas', 'h2'))} aardgas.` : ''}`; },
    rijen: c => [rij('Woningen met een gasketel', j => c.zet(['households_heater_combined_network_gas_share'], j), pct, 'households_heater_combined_network_gas_share'), rij('Woningen met een hybride warmtepomp', j => c.zet(HYBRIDE, j), pct, HYBRIDE[0]), rij('Gas uit het net, bij gebruikers', j => c.w('drager.natural_gas_and_derivatives', j), pj)],
    let: () => 'Groen gas is schaars en gewild. Hoeveel er voor Drenthe is, hangt af van de verdeling over het land en van wat hier zelf wordt gemaakt.',
    gemeente: c => ({ kop: 'Aardgas voor woningen en bedrijven in 2025', eenheid: 'mln m³', dec: 1, w: i => c.m.waarde('gasw', i) * c.m.waarde('won', i) / 1e6 + (c.m.waarde('bgas', i) || 0) }), meet: ['drager.natural_gas_and_derivatives'],
  },
  olie: {
    naam: 'Olie', thema: 'vervoer', buren: 'provincies', wat: 'Benzine, diesel en andere producten uit aardolie. Een klein deel is grondstof.',
    maat: PJ, hoofd: (c, j, g) => c.uitBron(j, 'olie', g) ?? c.w('drager.oil_and_derivatives', j, g), kop: 'Waar olie voor wordt gebruikt', delen: c => naar(c, 'olie'),
    tekst: c => `${c.uitBron(2023, 'olie') ? `Nu gaat ${pct(c.stroom(2023, 'olie', 'vervoer') / c.uitBron(2023, 'olie') * 100)} van de olie naar vervoer. ` : ''}${c.stroom(2050, 'olie', 'vervoer') < .05 * c.stroom(2023, 'olie', 'vervoer') ? 'In 2050 rijdt in het scenario alles op stroom, waterstof of biobrandstof. Wat overblijft is vooral grondstof.' : ''}`,
    rijen: c => [rij('Personenauto’s op stroom', j => c.zet(['transport_car_using_electricity_share'], j), pct, 'transport_car_using_electricity_share'), rij('Vrachtwagens op stroom', j => c.zet(['transport_truck_using_electricity_share'], j), pct, 'transport_truck_using_electricity_share')], knoppen: [],
    gemeente: c => ({ kop: 'Personenauto’s per huishouden in 2025', eenheid: '', dec: 2, w: i => c.m.waarde('autohh', i) }),
  },
  net: {
    naam: 'Warmtenetten', thema: 'warmte', wat: 'Warmte die als heet of lauw water door buizen naar woningen, gebouwen en kassen gaat.',
    maat: PJ, hoofd: (c, j, g) => som(warmtebronnen({ ...c, som: (k, y) => c.som(k, y, g) })(j)), kop: 'Waar de warmte vandaan komt', delen: warmtebronnen,
    tekst: c => { const l = warmtebronnen(c)(2050), d = c.som(['warmtenet_mt.energy_heat_well_deep_geothermal'], 2050); const a = som(warmtebronnen(c)(2023)); return `Warmtenetten ${som(l) > a * 1.1 ? 'groeien' : 'gaan'} in het scenario van ${pj(a)} naar ${pj(som(l))}. Diepe aardwarmte levert daarvan ${pct(d / som(l) * 100)}. In elke provincie staat ongeveer hetzelfde aandeel, want het scenario verdeelt de landelijke bronnen. Of de ondergrond hier genoeg warmte kan geven, is niet getoetst.`; },
    rijen: c => [rij('Woningen op een warmtenet', j => c.zet(WARMTENET, j), pct, WARMTENET[0]), rij('Gebouwen op een warmtenet', j => c.zet(['buildings_space_heater_district_heating_mt_steam_hot_water_share', 'buildings_space_heater_district_heating_lt_steam_hot_water_share'], j), pct, 'buildings_space_heater_district_heating_mt_steam_hot_water_share'), rij('Warmte uit diepe aardwarmte', j => c.zet(['capacity_of_energy_heat_well_deep_mt_geothermal'], j), mw, 'capacity_of_energy_heat_well_deep_mt_geothermal')],
    let: c => { const L = WARMTENET.reduce((t, id) => t + c.schuif.get(id).lokaal.w.km50, 0); return `Het scenario zet ${pct(c.zet(WARMTENET, 2050))} van de woningen op een warmtenet. De Startanalyse, die per buurt de goedkoopste oplossing uitrekent, komt op ${pct(L)}. De gemeente beslist.`; },
    gemeente: c => ({ kop: 'Woningen waarvoor een warmtenet het goedkoopst is, volgens de Startanalyse', eenheid: '%', w: i => { const v = pblVerdeling(c.m, i, 'pbl'); return (v.t[1] + v.t[2]) / v.som * 100; } }), knoppen: ['geen-warmtenet', 'startanalyse'],
  },
  bio: {
    naam: 'Biomassa en afval', thema: 'warmte', buren: 'provincies', wat: 'Hout, mest, gft, restafval en brandstof uit planten. Groen gas uit mest en afval telt hier ook.',
    maat: PJ, hoofd: (c, j, g) => c.uitBron(j, 'bio', g), kop: 'Waar het voor wordt gebruikt', delen: c => naar(c, 'bio'),
    tekst: c => { const t = c.uitBron(2050, 'bio'), v = c.stroom(2050, 'bio', 'verlies'); return t ? `Van alle biomassa en afval gaat in 2050 ${pct(v / t * 100)} verloren bij het maken van groen gas, stroom en brandstof. Wat overblijft is waardevol: je kunt het bewaren en gebruiken op dagen zonder zon en wind.` : 'Biomassa kun je bewaren en gebruiken op dagen zonder zon en wind.'; },
    rijen: c => [rij('Stroom uit afval', j => c.zet(['capacity_of_energy_power_supercritical_waste_mix'], j), mw, 'capacity_of_energy_power_supercritical_waste_mix'), rij('Komt van buiten', j => c.som(['invoer.biomass_products', 'invoer.non_biogenic_waste'], j), pj)],
    let: c => { const w = JAREN.map(j => c.zet(['capacity_of_energy_power_supercritical_waste_mix'], j)); return `In Wijster staat een grote afvalcentrale. ${w[1] < w[0] * .2 && w[2] > w[0] * .8 ? 'Het scenario zet die in 2040 bijna stil en laat die in 2050 weer op vol vermogen draaien. ' : ''}Vraag de eigenaar wat de plannen zijn, want van deze centrale hangt een groot deel van de stroom en warmte uit afval af.`; }, knoppen: [],
  },
  bodem: {
    naam: 'Bodem en omgeving', thema: 'warmte', wat: 'Aardwarmte, warmte uit water, zonnewarmte en restwarmte. De warmte die een warmtepomp thuis uit de lucht haalt, telt het ETM hier niet mee.',
    maat: PJ, hoofd: (c, j, g) => c.uitBron(j, 'bodem', g), kop: 'Waar deze warmte heen gaat', delen: c => naar(c, 'bodem'),
    tekst: c => { const t = c.uitBron(2050, 'bodem'); return t ? `Deze bron is er nu nauwelijks. In 2050 levert die ${pj(t)}. Daarvan gaat ${pct(c.stroom(2050, 'bodem', 'net') / t * 100)} via een warmtenet.` : 'Deze bron is er nu nauwelijks en groeit in het scenario mee met de warmtenetten.'; },
    rijen: c => [rij('Diepe aardwarmte', j => c.w('warmtenet_mt.energy_heat_well_deep_geothermal', j), pj, 'capacity_of_energy_heat_well_deep_mt_geothermal'), rij('Ondiepe bodemwarmte', j => c.som(['warmtenet_mt.energy_heat_well_shallow_heatpump_geothermal', 'warmtenet_lt.energy_heat_well_shallow_geothermal'], j), pj, 'capacity_of_energy_heat_well_shallow_heatpump_mt_geothermal'), rij('Restwarmte', j => c.w('warmtenet_mt.residual_heat_in_heat_network', j), pj, 'volume_of_mt_residual_heat')],
    let: () => 'Deze bronnen zijn landelijk verdeeld. Kijk bij Warmte en gas welke bronnen er in Drenthe echt liggen, zoals rioolwaterzuiveringen en bodemenergie.', knoppen: ['geen-warmtenet'],
  },
  h2: {
    naam: 'Waterstof', thema: 'flex', buren: 'provincies', wat: 'Een gas dat je met stroom kunt maken en lang kunt bewaren. Het scenario gebruikt het in de industrie en voor zware vrachtwagens.',
    maat: PJ, hoofd: (c, j, g) => c.uitBron(j, 'h2', g) ?? c.som(['drager.hydrogen', 'drager.ammonia'], j, g), kop: 'Waar waterstof voor wordt gebruikt', delen: c => naar(c, 'h2'),
    tekst: c => { const s = c.w('stroomvraag.electrolysis', 2050); return s > .5 ? `Hier wordt in 2050 waterstof gemaakt met ${twh(s)} stroom per jaar.` : `In ${c.naam} wordt in het scenario geen waterstof gemaakt: alles komt van buiten.${c.g === 'PV22' ? ` In Groningen wel, met ${twh(c.w('stroomvraag.electrolysis', 2050, 'PV20'))} stroom per jaar.` : ''}`; },
    rijen: c => [rij('Vrachtwagens op waterstof', j => c.zet(['transport_truck_using_hydrogen_share'], j), pct, 'transport_truck_using_hydrogen_share'), rij('Waterstof maken uit stroom', j => c.zet(['capacity_of_energy_hydrogen_flexibility_p2g_electricity'], j), mw, 'capacity_of_energy_hydrogen_flexibility_p2g_electricity')], knoppen: ['waterstof'],
  },

  /* ---------- stroom van hier ---------- */
  zon: {
    naam: 'Zon', thema: 'opwek', kaal: true, wat: 'Stroom uit zonnepanelen, op land en op daken.',
    maat: TWH, hoofd: (c, j, g) => j === 2023 ? c.etm.gemeten[g]?.zon : c.som(['stroomaanbod.solar_pv_roof', 'stroomaanbod.solar_pv_on_land'], j, g), kop: 'Waar de panelen liggen',
    delen: c => j => { const w = k => plus(c, k, 'opwek', j) / 1000 / PJ_TWH, nu = j === 2023; return [{ k: 'land', naam: 'Op land', kleur: KLEUR('zon'), v: nu ? 0 : w(LAND) }, { k: 'dakw', naam: 'Op woningen', kleur: KLEUR('dak'), v: nu ? 0 : w([DAK[0]]) }, { k: 'dakg', naam: 'Op andere daken', kleur: 'color-mix(in srgb,var(--e-zon) 55%,var(--e-olie))', v: nu ? 0 : w([DAK[1]]) }, { k: 'gemeten', naam: 'Gemeten in 2023, alles samen', kleur: 'color-mix(in srgb,var(--e-zon) 60%,var(--op3))', v: nu ? c.etm.gemeten[c.g].zon : 0 }]; },
    tekst: c => `In 2050 staat er ${mw(plus(c, LAND, 'vermogen', 2050))} op land en ${mw(plus(c, DAK, 'vermogen', 2050))} op daken. Om pieken op het net te voorkomen leveren veel panelen op de zonnigste uren niet alles. Daardoor gaat ${pct((1 - zonstroom(c, 'geleverd', 2050) / zonstroom(c, 'mogelijk', 2050)) * 100)} van de zonnestroom verloren.`,
    rijen: c => [rij('Op land', j => j === 2023 ? null : plus(c, LAND, 'vermogen', j), mw, 'capacity_of_energy_power_solar_pv_solar_radiation'), rij('Waarvan met een batterij', j => j === 2023 ? null : c.w('ruimte.zon_land_batterij_vermogen', j), mw, 'capacity_of_energy_battery_solar_pv_solar_radiation'), rij('Op daken', j => j === 2023 ? null : plus(c, DAK, 'vermogen', j), mw, 'capacity_of_households_solar_pv_solar_radiation'), rij('Ruimte voor zonneparken', j => j === 2023 ? null : plus(c, LAND, 'ruimte', j), v => nl(v) + ' km²')],
    let: c => { const nu = c.schuif.get('capacity_of_energy_power_solar_pv_solar_radiation').lokaal.w.nu, v = plus(c, LAND, 'vermogen', 2050); return `Nu ligt er ${mw(nu)} op land. Het scenario gaat naar ${nl(v / nu, 1)} keer zoveel. Dat vraagt ${pct(plus(c, LAND, 'ruimte', 2050) / c.etm.gebieden[c.g].km2 * 100, 1)} van de oppervlakte van Drenthe, en het scenario zegt niet waar.`; },
    gemeente: c => ({ kop: 'Zonnepanelen op land en daken in 2025', eenheid: 'MWp', w: i => c.m.waarde('zon', i) }), knoppen: ['geen-zonneparken', 'niet-aftoppen', 'thuisbatterijen'],
  },
  wind: {
    naam: 'Wind op land', thema: 'opwek', wat: 'Stroom uit windmolens op land.',
    maat: TWH, hoofd: (c, j, g) => j === 2023 ? c.etm.gemeten[g]?.wind : c.w('stroomaanbod.wind_onshore', j, g), kop: 'Stroom per jaar', delen: c => los('Wind op land', KLEUR('wind'), j => j === 2023 ? c.etm.gemeten[c.g].wind : c.w('stroomaanbod.wind_onshore', j)),
    tekst: c => { const [a, b, d] = JAREN.map(j => plus(c, WIND, 'vermogen', j)); return `${b > d * 1.05 ? `Het vermogen groeit eerst van ${nl(a)} naar ${nl(b)} megawatt in 2040 en daalt daarna naar ${nl(d)} in 2050.` : `Het vermogen gaat van ${nl(a)} naar ${nl(d)} megawatt in 2050.`} Wind levert ook ’s nachts en in de winter, als zonnepanelen weinig doen. Per megawatt levert een molen ruim drie keer zoveel stroom als een zonnepaneel.`; },
    rijen: c => [rij('Vermogen', j => plus(c, WIND, 'vermogen', j), mw, 'capacity_of_energy_power_wind_turbine_inland'), rij('Molens van 3 MW', j => plus(c, WIND, 'aantal', j), nl), rij('Deel van het stroomgebruik', j => (j === 2023 ? c.etm.gemeten[c.g].wind : c.w('stroomaanbod.wind_onshore', j)) / c.w('drager.electricity', j) * 100, pct)],
    let: c => { const nu = c.schuif.get('capacity_of_energy_power_wind_turbine_inland').lokaal.w.nu, id = ['capacity_of_energy_power_wind_turbine_inland', 'capacity_of_energy_battery_wind_turbine_inland'], [m, v] = [c.zet(id, 2050), c.zet(id, 2050, true)]; return `Nu staat er ${mw(nu)}. ${m < nu ? `Het scenario rekent in 2050 dus met minder wind dan er al is. ` : ''}Dat is een aanname uit de landelijke verdeling, geen Drents besluit.${Math.abs(v / m - 1) > .1 ? ` Een eerdere versie van hetzelfde scenario rekende met ${mw(v)}.` : ''}`; },
    gemeente: c => ({ kop: 'Windmolens, december 2026', eenheid: 'MW', w: i => c.m.waarde('wind', i) || 0, leeg: 'In de andere gemeenten staan geen grote windmolens.' }), knoppen: ['wind-dubbel'],
  },
  zee: {
    naam: 'Wind op zee', wat: 'Stroom van windparken op de Noordzee die hier aan land komt.',
    maat: TWH, hoofd: (c, j, g) => c.w('stroomaanbod.wind_offshore', j, g), kop: 'Stroom per jaar', delen: c => los('Wind op zee', KLEUR('zee'), j => c.w('stroomaanbod.wind_offshore', j)),
    tekst: c => !c.w('stroomaanbod.wind_offshore', 2050) ? 'Windparken op zee komen in het noorden in Groningen aan land. In uren met een tekort heeft Groningen daardoor vaak stroom over voor de buren.' : `In 2050 komt er ${twh(c.w('stroomaanbod.wind_offshore', 2050))} per jaar aan land. ${c.g === 'PV20' ? 'Dat is veel meer dan Groningen zelf nodig heeft. Een deel wordt waterstof, de rest gaat naar andere provincies, ook naar Drenthe.' : ''}`, knoppen: [],
  },
  kern: { naam: 'Kernenergie', wat: 'Stroom uit kerncentrales.', maat: TWH, hoofd: (c, j, g) => c.w('stroomaanbod.nuclear_power', j, g), kop: 'Stroom per jaar', delen: c => los('Kernenergie', KLEUR('kern'), j => c.w('stroomaanbod.nuclear_power', j)), tekst: c => `${c.g === 'NL' ? `In 2050 levert kernenergie in dit scenario ${twh(c.w('stroomaanbod.nuclear_power', 2050))} per jaar. ` : ''}In Drenthe, Groningen, Friesland en Overijssel staat er in dit scenario geen kerncentrale.`, knoppen: [] },

  /* ---------- over en tekort ---------- */
  invoer: {
    naam: 'Stroom van buiten', thema: 'flex', wat: 'Stroom die hier nodig is op een moment dat zon, wind en batterijen te weinig leveren.',
    maat: TWH, hoofd: perUur(3), kop: 'Stroom per jaar', delen: c => los('Stroom van buiten', KLEUR('invoer'), j => perUur(3)(c, j)),
    tekst: c => { const b = c.balans(2050); return !b ? '' : b[4] < 48 ? `In ${nl(b[1])} van de ${nl(UREN)} uren is er in 2050 te weinig. Het langste tekort duurt ${nl(b[4])} uur.` : `In ${nl(b[1])} van de ${nl(UREN)} uren is er in 2050 te weinig${WANNEER.tekort[c.g]}. Het langste tekort duurt ${nl(b[4] / 24)} dagen. Voor zo’n lange periode zijn batterijen te klein: dan helpen wind, bewaarde energie en verbindingen met ${c.g === 'NL' ? 'het buitenland' : 'andere provincies'}.`; },
    rijen: c => [rij('Uren met stroom te kort', uren(c, 1), nl), rij('Langste tekort', j => uren(c, 4)(j) / 24, v => nl(v, v < 10 ? 1 : 0) + ' dagen'), rij('Hoogste tekort', uren(c, 5), mw), rij('Alle energie van buiten', j => c.w('dashboard.import', j) * 100, pct)],
    let: c => { const s = c.etm.samen.km50; return `Als Drenthe te weinig heeft, heeft Groningen in ${pct(s.PV20[1])} van die uren stroom over, Friesland in ${pct(s.PV21[1])} en Overijssel in ${pct(s.PV23[1])}. In 2023 was er in werkelijkheid vaker te weinig dan hier staat, omdat het model de zonneparken in dat jaar dubbel telt.`; },
    meet: ['stroomaanbod.import'], verder: [['uren', 'Elk uur van het jaar'], ['buren', 'Drenthe en de buren']],
  },
  uitvoer: {
    naam: 'Stroom naar buiten', thema: 'flex', wat: c => `Stroom die op dat moment niemand hier gebruikt of opslaat en naar ${c.g === 'NL' ? 'het buitenland' : 'de rest van het land'} gaat.`,
    maat: TWH, hoofd: perUur(2), kop: 'Stroom per jaar', delen: c => los('Naar buiten', KLEUR('buiten'), j => perUur(2)(c, j)),
    tekst: c => { const b = c.balans(2050); return b ? `In ${nl(b[0])} uur van 2050 is er stroom over${WANNEER.over[c.g]}.${c.g === 'PV22' ? ` In ${pct(c.etm.samen.km50.PV20[0])} van die uren heeft Groningen ook stroom over en in ${pct(c.etm.samen.km50.PV21[0])} Friesland. Dan is er weinig vraag naar en is de prijs laag.` : ''}` : ''; },
    rijen: c => [rij('Uren met stroom over', uren(c, 0), nl), rij('Blijft daarnaast liggen', j => c.w('stroomvraag.curtailment', j), v => twh(v, 2))],
    gemeente: c => ({ kop: 'Uren per jaar dat er nu al meer teruggaat dan er wordt afgenomen', eenheid: 'uur', w: i => c.m.waarde('nuren', i) }), knoppen: ['geen-zonneparken', 'thuisbatterijen'], verder: [['uren', 'Elk uur van het jaar']],
  },
  afgeregeld: {
    naam: 'Stroom die blijft liggen', thema: 'flex', wat: 'Stroom die zonnepanelen en windmolens hadden kunnen leveren op een moment dat die nergens heen kon.',
    maat: TWH, hoofd: (c, j, g) => c.w('stroomvraag.curtailment', j, g), kop: 'Stroom per jaar', delen: c => los('Blijft liggen', KLEUR('v-weg'), j => c.w('stroomvraag.curtailment', j)),
    tekst: c => `In 2050 gaat het om ${twh(c.w('stroomvraag.curtailment', 2050), 2)}, zoveel als ${nl(Math.round(c.w('stroomvraag.curtailment', 2050) * PJ_TWH * 1e9 / 2800 / 1000) * 1000)} huishoudens nu in een jaar van het net halen. Daarnaast worden zonnepanelen op de zonnigste uren afgetopt, om pieken op het net te voorkomen. Dat scheelt nog eens ${twh(zonstroom(c, 'mogelijk', 2050) - zonstroom(c, 'geleverd', 2050), 2)}.`,
    rijen: c => [rij('Zon op land afgetopt', j => c.zet(['curtailment_of_energy_power_solar_pv_solar_radiation'], j), pct, 'curtailment_of_energy_power_solar_pv_solar_radiation'), rij('Zon op gebouwen afgetopt', j => c.zet(['curtailment_of_buildings_solar_pv_solar_radiation'], j), pct, 'curtailment_of_buildings_solar_pv_solar_radiation'), rij('Zon op woningen afgetopt', j => c.zet(['curtailment_of_households_solar_pv_solar_radiation'], j), pct, 'curtailment_of_households_solar_pv_solar_radiation')], meet: ['stroomvraag.curtailment'],
  },
  verlies: {
    naam: 'Verlies', wat: 'Energie die verloren gaat bij het omzetten, vervoeren en opslaan, meestal als warmte.',
    maat: PJ, hoofd: (c, j, g) => c.naarDoel(j, 'verlies', g), kop: 'Waar het verlies ontstaat', delen: c => uit(c, 'verlies'),
    tekst: c => { const l = uit(c, 'verlies')(2050).sort((a, b) => b.v - a.v), t = som(l); return `${t ? `In 2050 ontstaat ${pct(l[0].v / t * 100)} van het verlies bij ${l[0].naam.toLowerCase()} en ${pct(l[1].v / t * 100)} bij ${l[1].naam.toLowerCase()}. ` : ''}Bij stroom gaat er energie verloren in kabels en in batterijen, bij biomassa als er groen gas of stroom van wordt gemaakt.`; }, knoppen: [],
  },

  /* ---------- het net ---------- */
  ...Object.fromEntries(NETTEN.map(([id, naam, uitleg]) => [id, {
    naam, thema: 'net', wat: { lv: 'De kabels in de straat, waar woningen, winkels en laadpalen op zitten.', mv: 'De kabels tussen dorpen en naar grotere bedrijven, en de aansluiting van veel zonneparken.', hv: 'De grote masten en stations die provincies en landen met elkaar verbinden.' }[id], uitleg, net: true,
    tekst: c => ({ lv: 'De afname piekt op koude winteravonden door warmtepompen en laadpalen, de teruglevering op zonnige middagen.', mv: 'Grote batterijen drukken de ene piek en maken soms een nieuwe, als ze allemaal tegelijk laden.', hv: `Hier komt alles samen.${c.g === 'PV22' ? ' Zonneparken bepalen de hoogste teruglevering.' : ''}` })[id],
    let: () => 'Het ETM rekent met één net voor heel Drenthe en ziet dus niet welk station of welke kabel vol raakt. Dat weten de netbeheerders. Wat er openbaar is, staat bij Net.',
    gemeente: id === 'lv' ? c => ({ kop: 'Hoogste teruglevering, gemeten okt 2025 tot en met sep 2026', eenheid: 'MW', dec: 1, w: i => c.m.waarde('ptl', i) }) : null, meet: [`net.${id}_afname`, `net.${id}_terug`],
  }])),
};

/** De onderdelen op een rij, zoals je er in het paneel doorheen bladert. */
export const DIEPGROEPEN = [
  ['Waar energie voor nodig is', ['wonen', 'gebouwen', 'vervoer', 'industrie', 'ict', 'landbouw', 'grondstof']],
  ['In welke vorm', ['stroom', 'gas', 'olie', 'net', 'bio', 'bodem', 'h2']],
  ['Stroom van hier', ['zon', 'wind', 'zee', 'kern']],
  ['Over, tekort en verlies', ['invoer', 'uitvoer', 'afgeregeld', 'verlies']],
  ['Het net', NETTEN.map(n => n[0])],
];
/** Andere namen voor hetzelfde onderdeel, uit het stroombeeld en de indicatoren. */
const OOK = { dak: 'zon', h2in: 'h2' };
export const diepId = k => DIEPER[OOK[k] || k] ? OOK[k] || k : null;
/** Voor de zoekfunctie. */
export const DIEPNAMEN = Object.entries(DIEPER).filter(([k]) => !['zee', 'kern'].includes(k)).map(([k, d]) => [`${d.naam} in 2050`, k]);
