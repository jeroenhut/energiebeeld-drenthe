/** Zeven jaren van vroeger bij het stroombeeld van Drenthe: de teksten per jaar en de indeling van de grafiek. De cijfers staan in data/vroeger.json. */
import { nl } from '../kern/basis.js';

export const VROEGER = [1500, 1800, 1900, 1950, 1990, 2010, 2020];
/**
 * De jaren die standaard in beeld staan. Elk jaar laat een ander Drenthe zien: trekdieren en turf (1800), turf voor het hele land (1900),
 * steenkool en de eerste olie (1950), aardgas en het hoogste gebruik (2010), nu (2023) en het scenario (2050). De rest staat achter "Alle jaren".
 */
export const KERNJAREN = [1800, 1900, 1950, 2010, 2023, 2050];
/** Tot en met dit jaar is het gebruik zo klein dat het stroombeeld een eigen schaal krijgt. */
export const EIGEN_SCHAAL = 1950;

/** Hoe hard een getal is: [naam, uitleg]. */
export const HARD = { geteld: 'Geteld of gemeten', landelijk: 'Landelijk cijfer', schatting: 'Schatting' };
export const zeker = marge => marge <= 5 ? 'Gemeten' : marge <= 15 ? `Teruggerekend uit 2010, onzekerheid ongeveer ${marge}%` : `Reconstructie, onzekerheid ongeveer ${marge}%`;

/** Eén regel per jaar, ook tijdens het afspelen. */
export const KOP = {
  1500: 'Haardvuur en trekdieren', 1800: 'Turf uit het eigen veen', 1900: 'Drenthe levert turf aan het hele land', 1950: 'Kolen in de kachel, olie in de grond',
  1990: 'Aardgas en de auto', 2010: 'Aardgas op het hoogtepunt', 2020: 'Zonnepanelen op het dak en in het veld',
  2023: 'Nu nog vooral gas en olie', 2040: 'Minder gas, meer stroom', 2050: 'Vooral stroom, van zon en van buiten',
};
const keer = (a, b) => nl(a / b);
/** Het verhaal per jaar. c geeft de cijfers: tot (PJ), deel (0-1 per bron), stroom (PJ van bron naar gebruik), mensen en bodem. */
export const VERHAAL = {
  1500: c => `In heel Drenthe wonen ongeveer ${nl(c.mensen(1500))} mensen, minder dan nu in de kleinste gemeente. Zij stoken turf, hout en heideplaggen. Het zware werk doen paarden en ossen: hun voer is met ${nl(c.deel(1500, 'dier') * 100)}% de grootste bron. Alles komt van het eigen land.`,
  1800: c => `Er wonen ${keer(c.mensen(1800), c.mensen(1500))} keer zoveel mensen als in 1500. In bijna elk huis brandt turf, en trekdieren doen nog altijd het zware werk. Molens malen het graan: de wind doet mee, al is dat nog geen 1% van alle energie.`,
  1900: c => `Uit de Drentse venen komt ongeveer ${c.bodem(1900, 'turf')} PJ turf per jaar, ${keer(c.bodem(1900, 'turf'), c.tot(1900))} keer zoveel energie als Drenthe zelf gebruikt. Het meeste gaat over de kanalen naar de rest van Nederland. In de lampen brandt petroleum, en op het spoor rijden stoomtreinen op steenkool.`,
  1950: c => `Steenkool is de grootste bron, met ${nl(c.deel(1950, 'kool') * 100)}%. Stroom is er ook, maar telt voor nog geen 4% mee. Bij Schoonebeek komt ongeveer ${c.bodem(1950, 'olie')} PJ olie per jaar uit de grond, ${keer(c.bodem(1950, 'olie'), c.tot(1950))} keer zoveel als Drenthe aan energie gebruikt. In 1951 koken de eerste huishoudens in Coevorden op aardgas.`,
  1990: c => `In veertig jaar is het energiegebruik bijna ${keer(c.tot(1990), c.tot(1950))} keer zo groot geworden. Aardgas verwarmt bijna elk huis en levert ${nl(c.deel(1990, 'gas') * 100)}% van alle energie. Olie gaat bijna helemaal naar het verkeer. Vrijwel alle stroom komt van buiten Drenthe.`,
  2010: c => `Vanaf hier zijn de cijfers gemeten. Per inwoner gaat er ${nl(c.per(2010))} GJ doorheen, ${nl(c.per(2010) / c.per(1950), 1)} keer zoveel als in 1950. Zon en wind leveren samen nog geen duizendste van alle energie.`,
  2020: c => `Woningen en gebouwen gebruiken samen ${nl((1 - c.stroom(2020, 'gas', 'wonen', 'gebouwen') / c.stroom(2010, 'gas', 'wonen', 'gebouwen')) * 100)}% minder gas dan in 2010. Er ligt 603 MW aan zonnepanelen, ruim twee keer zoveel als twee jaar eerder. Zon en wind leveren samen ${nl((c.stroom(2020, 'zon') + c.stroom(2020, 'wind')) / (c.stroom(2020, 'stroom')) * 100)}% van de stroom die Drenthe gebruikt.`,
};

/** Bronnen in de grafiek over vijf eeuwen, van onder naar boven: [id, naam, bronnen, kleur]. */
export const EEUWDELEN = [
  ['oud', 'Turf, hout en voer', ['dier', 'hout', 'turf'], 'turf'], ['kool', 'Steenkool', ['kool'], 'kool'], ['olie', 'Olie', ['olie'], 'olie'], ['gas', 'Aardgas', ['gas'], 'gas'],
  ['buiten', 'Stroom en waterstof van buiten', ['invoer', 'h2in', 'kern'], 'stroom'], ['bio', 'Biomassa, afval en bodem', ['bio', 'bodem'], 'bio'], ['zon', 'Zon en wind', ['zon', 'wind'], 'zon'],
];
/** Onder de kolommen: hoe een jaar aan zijn cijfers komt. */
export const herkomst = j => j < 2000 ? 'Reconstructie' : j < 2023 ? 'Gemeten' : 'Model';
/** Wat er in vijf eeuwen opvalt. */
export const OPVALT = [
  c => ['Tot 1900 draait Drenthe op eigen grond', `Turf, hout en voer leveren in 1500 en 1800 ${nl(Math.min(...[1500, 1800].map(j => c.groep(j, 'oud'))) * 100)}% of meer van alle energie. In 1900 is dat nog ${nl(c.groep(1900, 'oud') * 100)}%.`],
  c => ['Eerder ging er ook al energie de provincie uit', `Rond 1900 was dat turf, rond 1950 olie uit Schoonebeek. In 2050 is het zonnestroom: het scenario rekent dan met ${nl(c.stroom(2050, 'stroom', 'uitvoer') / 3.6, 1)} TWh naar buiten.`],
  c => ['De grote sprong ligt tussen 1950 en 1990', `Het gebruik per inwoner gaat van ${nl(c.per(1950))} naar ${nl(c.per(1990))} GJ per jaar. Er komen auto’s, centrale verwarming en fabrieken bij, en ${nl((c.mensen(1990) - c.mensen(1950)) / 1000)} duizend inwoners.`],
  c => ['Straks minder dan nu, maar veel meer dan vroeger', `In 2050 rekent het scenario met ${nl(c.per(2050))} GJ per inwoner, ${nl((1 - c.per(2050) / c.per(2023)) * 100)}% minder dan in 2023 en ruim ${nl(Math.floor(c.per(2050) / c.per(1900)))} keer zoveel als in 1900.`],
];
