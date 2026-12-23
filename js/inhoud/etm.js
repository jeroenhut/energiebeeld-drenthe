/** Namen, kleuren en uitleg bij de cijfers uit het Energietransitiemodel (ETM). De cijfers zelf staan in data/etm/. */
export const GEBIEDEN = [['drenthe', 'PV22', 'Drenthe'], ['groningen', 'PV20', 'Groningen'], ['friesland', 'PV21', 'Friesland'], ['overijssel', 'PV23', 'Overijssel'], ['nederland', 'NL', 'Nederland']];
/** De buurprovincies: code, naam en het teken in de grafieken. */
export const BUREN = [['PV20', 'Groningen', 'gr'], ['PV21', 'Friesland', 'fr'], ['PV23', 'Overijssel', 'ov']];
export const TABS = [['nu', 'Van nu naar 2050'], ['verschil', 'Bouw je scenario'], ['uren', 'Uur voor uur'], ['buren', 'Drenthe en de buren'], ['uitgangspunten', 'Uitgangspunten']];

/* ---------- energiestromen: bronnen, tussenstappen en gebruik, van boven naar beneden ---------- */
export const BRON = { zon: 'Zon', wind: 'Wind', invoer: 'Stroom van buiten', kern: 'Kernenergie', bodem: 'Bodem en omgeving', bio: 'Biomassa en afval', dier: 'Voer voor trekdieren', hout: 'Hout en plaggen', turf: 'Turf', kool: 'Steenkool', h2in: 'Waterstof van buiten', gas: 'Aardgas', olie: 'Olie' };
export const MIDDEN = { stroom: 'Stroom', net: 'Warmtenet', h2: 'Waterstof' };
export const GEBRUIK = { wonen: 'Woningen', gebouwen: 'Gebouwen', vervoer: 'Vervoer', industrie: 'Industrie', ict: 'Datacenters', landbouw: 'Landbouw', grondstof: 'Grondstof', uitvoer: 'Stroom naar buiten', afgeregeld: 'Niet gebruikt', verlies: 'Verlies' };
/** Stroomkleuren staan in css/vooruit.css als --e-<naam>, met een eigen waarde voor licht en donker. */
export const KLEUR = n => `var(--e-${n})`;

/* ---------- uurcijfers: hoe de groepen uit het ETM samen in de grafiek komen ---------- */
export const AANBOD = [['wind', 'Wind', ['wind']], ['zon', 'Zon', ['zon_dak', 'zon_land']], ['bio', 'Afval, biogas en overig', ['overig']], ['accu', 'Uit batterijen', ['batterij_uit']], ['buiten', 'Van buiten', ['invoer']]];
export const VRAAG = [['bedrijven', 'Bedrijven', ['bedrijven', 'ict', 'omzetting']], ['gebouwen', 'Woningen en gebouwen', ['gebouwen']], ['warmte', 'Verwarming', ['warmte']], ['vervoer', 'Vervoer', ['vervoer']], ['accu', 'Naar batterijen', ['batterij_in']], ['buiten', 'Naar buiten', ['uitvoer']], ['weg', 'Niet gebruikt', ['afgeregeld']]];

/* ---------- vaste indicatoren uit de landelijke handreiking ---------- */
const pj = (groep, rijen) => rijen.map(([k, n, ...c]) => ({ k, naam: n, c: c.map(x => `${groep}.${x}`) }));
export const SECTOREN = pj('sector', [['wonen', 'Woningen', 'households'], ['gebouwen', 'Gebouwen', 'buildings'], ['vervoer', 'Vervoer', 'transport'], ['industrie', 'Industrie', 'industry'], ['landbouw', 'Landbouw', 'agriculture']]);
export const DRAGERS = pj('drager', [['stroom', 'Stroom', 'electricity'], ['net', 'Warmte', 'heat', 'solar', 'geothermal'], ['h2', 'Waterstof', 'hydrogen', 'ammonia'], ['bio', 'Biomassa', 'biomass_products'], ['gas', 'Gas uit het net', 'natural_gas_and_derivatives'], ['olie', 'Olie en kolen', 'oil_and_derivatives', 'coal_and_derivatives']]);
export const OPWEK = pj('stroomaanbod', [['wind', 'Wind op land', 'wind_onshore'], ['zee', 'Wind op zee, hier aan land', 'wind_offshore'], ['zon', 'Zon op land', 'solar_pv_on_land'], ['dak', 'Zon op daken', 'solar_pv_roof'], ['kern', 'Kernenergie', 'nuclear_power'], ['bio', 'Afval, biomassa en biogas', 'waste_power', 'waste_chp', 'biomass_chp', 'biomass_power'], ['gas', 'Aardgas, kolen en waterstof', 'gas_chp', 'gas_power', 'hydrogen_power', 'coal_power', 'hydro']]);
export const NETTEN = [['lv', 'Laagspanning', 'de kabels in de straat'], ['mv', 'Middenspanning', 'tussen dorpen en bedrijven'], ['hv', 'Hoogspanning', 'de grote masten']];
/* ---------- verschilmakers: wat er in de berekeningen opvalt ----------
   Elke zin staat er alleen zolang de cijfers hem dragen (als). V.pct(knop, cijfer) is het verschil met het scenario in procenten. */
const IMPORT = 'stroomaanbod.import', REST = 'stroomvraag.curtailment', heel = v => Math.round(Math.abs(v)) + '%';
export const OPVALLEND = [
  { titel: 'Zonneparken bepalen de piek op hoogspanning', als: V => V.pct('geen-zonneparken', 'net.hv_terug') < -20 && V.pct('geen-zonneparken', IMPORT) > 20,
    tekst: V => `Zonder nieuwe zonneparken is de hoogste teruglevering op hoogspanning ${heel(V.pct('geen-zonneparken', 'net.hv_terug'))} lager. Daar staat tegenover dat er ${heel(V.pct('geen-zonneparken', IMPORT))} meer stroom van buiten moet komen.` },
  { titel: 'Wind levert op andere uren dan zon', als: V => V.pct('wind-dubbel', IMPORT) < -15 && V.pct('wind-dubbel', 'net.hv_terug') < 3,
    tekst: V => `Met twee keer zoveel windvermogen als nu komt er ${heel(V.pct('wind-dubbel', IMPORT))} minder stroom van buiten. De hoogste piek op hoogspanning wordt daar niet hoger van.` },
  { titel: 'In de straat tellen aftoppen en thuisbatterijen', als: V => V.pct('niet-aftoppen', 'net.lv_terug') > 15 && V.pct('thuisbatterijen', 'net.lv_terug') < -10,
    tekst: V => `Mogen zonnepanelen altijd alles leveren, dan is de hoogste teruglevering op laagspanning ${heel(V.pct('niet-aftoppen', 'net.lv_terug'))} hoger. Met drie keer zoveel thuisbatterijen is die ${heel(V.pct('thuisbatterijen', 'net.lv_terug'))} lager.` },
  { titel: 'Warmte bepaalt de afname in de straat', als: V => V.pct('geen-warmtenet', 'net.lv_afname') > 8 && V.pct('isolatie', 'net.lv_afname') < -4,
    tekst: V => `Komen er geen warmtenetten, dan verwarmen meer huizen met een warmtepomp en is de hoogste afname op laagspanning ${heel(V.pct('geen-warmtenet', 'net.lv_afname'))} hoger. Zijn alle bestaande woningen een kwart zuiniger, dan is die ${heel(V.pct('isolatie', 'net.lv_afname'))} lager.` },
  { titel: 'Grote batterijen helpen de balans, niet elk net', als: V => V.pct('geen-batterijen', REST) > 30 && V.pct('geen-batterijen', 'net.mv_afname') < -8,
    tekst: V => `Zonder losse batterijen blijft er ${heel(V.pct('geen-batterijen', REST))} meer stroom liggen en komt er ${heel(V.pct('geen-batterijen', IMPORT))} meer van buiten. Maar ze laden ook tegelijk: zonder die batterijen is de hoogste afname op middenspanning ${heel(V.pct('geen-batterijen', 'net.mv_afname'))} lager.` },
  { titel: 'Drenthe groeit waarschijnlijk minder hard', als: V => V.pct('lokaal', 'drager.electricity') < -4 && V.pct('lokaal', IMPORT) < -8,
    tekst: V => `Met de cijfers die lokaal al bekend zijn, vooral over inwoners en nieuwe woningen, gebruikt Drenthe ${heel(V.pct('lokaal', 'drager.electricity'))} minder stroom dan in het scenario en komt er ${heel(V.pct('lokaal', IMPORT))} minder van buiten.` },
];
/** Waar Drenthe staat tussen de twaalf provincies, van hoog naar laag. */
export function plek(k) {
  const l = Object.entries(k.w).filter(([c]) => c !== 'NL').map(x => x[1]), d = k.w.PV22, r = l.filter(x => x > d).length + 1, n = l.length, gelijk = l.filter(x => x === d).length > 1 ? 'gedeeld ' : '';
  return gelijk + (r === 1 ? 'hoogste van alle provincies' : r === n ? 'laagste van alle provincies' : r === 2 ? 'op één na hoogste' : r === n - 1 ? 'op één na laagste' : `plek ${r} van ${n}`);
}
const Q = 'https://github.com/quintel/etsource/tree/production/gqueries';
export const BRONCODE = { model: 'https://github.com/quintel/etsource', vragen: Q, start: 'https://github.com/quintel/etlocal', uitleg: 'https://docs.energytransitionmodel.com/main/intro' };

/* ---------- advies per schuifje uit bijlage 2 van de landelijke handreiking, kort samengevat; het eerste patroon dat past, geldt ---------- */
const TIPS = [
  [/number_of_inhabitants/, 'Ga uit van de bevolkingsprognose van Primos (ABF Research) en scherp die aan met het lokale beleid voor wonen.'],
  [/residences_new$/, 'Vul in elk geval het totale aantal nieuwe woningen in. De verdeling over woningtypen is optioneel.'],
  [/share_of_(apartments|terraced|semi|detached)/, 'Alleen invullen als de verdeling bekend is. Er komen naar verhouding steeds meer kleine woningen.'],
  [/^households_insulation|^buildings_insulation/, 'Het gaat om hoeveel minder warmte het gebouw zelf nodig heeft dan nu, los van ventilatie en zonnepanelen.'],
  [/^households_heater_district/, 'Begin met het deel van de woningen dat volgens het warmteprogramma op een warmtenet komt. Splits dat in middentemperatuur en lage temperatuur. De warmtebronnen groeien of krimpen vanzelf mee, tenzij je ze zelf invult.'],
  [/^households_heater_heatpump/, 'Verdeel wat er na de warmtenetten overblijft: 65% luchtwarmtepomp en 35% bodemwarmtepomp.'],
  [/^buildings_space_heater_district/, 'Begin met het deel van de gebouwen dat volgens het warmteprogramma op een warmtenet komt. Splits dat in middentemperatuur en lage temperatuur. De warmtebronnen groeien of krimpen vanzelf mee, tenzij je ze zelf invult.'],
  [/^buildings_space_heater_(heatpump|collective)/, 'Verdeel wat er na de warmtenetten overblijft: 65% luchtwarmtepomp en 35% bodemwarmtepomp met opslag.'],
  [/buildings_number_of_buildings_new/, 'Gebruik de omgevingsvisie, het programma werklocaties of de visie op bedrijventerreinen. Reken de vierkante meters om naar gemiddelde woningen.'],
  [/^curtailment/, 'Vooral bedoeld om te zien wat aftoppen doet met de piek op het net. Bij ongeveer 40% aftoppen gaat zo’n 7% van de opbrengst verloren.'],
  [/battery_(wind|solar)/, 'Schat welk deel een eigen batterij krijgt, bijvoorbeeld omdat het net vol is.'],
  [/wind_turbine_inland/, 'Neem al het vermogen dat je verwacht: RES-afspraken, lokale kaders en de vervanging van oude molens. In het visiescenario mag je verder gaan.'],
  [/capacity_of_(households|buildings)_solar/, 'Neem de ruimte op daken en schat welk deel daarvan benut wordt. Overheden gaan vaak uit van 70 tot 100%.'],
  [/power_solar_pv_solar_radiation/, 'Neem al het vermogen dat je verwacht: RES-afspraken, lokale kaders en de vervanging van oude panelen. In het visiescenario mag je verder gaan.'],
  [/^(capacity_of_energy_heat|volume_of_.t_residual)/, 'Warmtebronnen verschillen per plek. Vul de bronnen in die er volgens het warmteprogramma zijn en die haalbaar zijn.'],
  [/interconnector/, 'Vul de echte capaciteit van de verbinding naar buiten in. Dan zie je in welke uren die te klein is.'],
  [/p2p_electricity/, 'Kijk of er lokaal beleid is om thuisbatterijen te stimuleren.'],
  [/electricity_availability/, 'Kijk of er lokale projecten zijn die autobatterijen gebruiken voor het net.'],
  [/mv_batteries/, 'Let op: er staan in dit scenario al veel grote batterijen.'],
  [/charging_share/, 'Vooral bedoeld om te zien wat ander laadgedrag doet met de piek op de kabels in de straat.'],
];
export const tipVoor = id => TIPS.find(([patroon]) => patroon.test(id))?.[1];
