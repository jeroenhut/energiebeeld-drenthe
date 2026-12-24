/**
 * Het energiebeeld van Drenthe in opbouw. De hoofdstukken en leidende vragen komen uit bijlage 4 van de Handreiking
 * energiebeelden. Per vraag staat hier wat er nu al te zeggen is, wat er nog nodig is en wie dat kan leveren.
 *
 * Een antwoord is een lijst blokken die op het scherm en in Word hetzelfde zeggen:
 *   'tekst' of ['tekst ', { t, vet, naar }]                 alinea; naar is een plek op deze site of een webadres
 *   { punten: [alinea, …], titel }                          opsomming
 *   { kop: […], rijen: [[…], …], deel, titel, getal, dicht } tabel; getal: na de eerste kolom staan getallen; dicht: op het scherm ingeklapt
 *   { stromen: jaar, onder }                                tekening van de energiestromen
 * stand: 'er' is een eerste antwoord, 'deels' een begin, 'mist' nog niets. Het mag ook een functie van de feiten zijn.
 */
import { nl, nlv, opsom, datum, BEGRIP } from '../kern/basis.js';
import { json } from '../kern/data.js';
import { JAREN, PJ_TWH } from '../kern/etm.js';
import { SECTOREN, DRAGERS, OPWEK, NETTEN, GEBRUIK, OPVALLEND, BRONCODE, plek } from './etm.js';
import { etmfeiten, zonneparken } from './straks.js';
import { voedingsgebieden } from './themas.js';
import { signalen, aandeelStatus } from './signalen.js';
import { laadOpgaven, NOTA, STAND as OPGAVESTAND } from './opgaven.js';
import { laadEffecten, raakvlakken, plannen, extraPiek, mw } from './effecten.js';
import { ROUTE, STAPPEN, STAND, PLANNING, ROLLEN, LAGEN } from './proces.js';
import { Aannames, SCENARIO } from '../vooruit/aannames.js';

export const DEEL = { er: 'eerste antwoord', deels: 'een begin', mist: 'nog niets' };
const DR = 'PV22', ZON = ['stroomaanbod.solar_pv_roof', 'stroomaanbod.solar_pv_on_land'], WIND = ['stroomaanbod.wind_onshore'], STROOM = 'drager.electricity';
const vet = t => ({ t, vet: true }), link = (t, naar) => ({ t, naar });
const pj = v => nl(v, Math.abs(v) < 10 ? 1 : 0), twh = v => nl(v * PJ_TWH, Math.abs(v * PJ_TWH) < 10 ? 1 : 0), pct = v => `${nl(v)}%`;
const anders = (a, b) => a < .05 ? (b < .05 ? '' : 'nieuw') : b / a < .01 ? 'vrijwel weg' : Math.abs(b / a - 1) < .005 ? 'gelijk' : `${b > a ? '+' : '−'}${nl(Math.abs(b / a - 1) * 100)}%`;
const groei = (v, d = 0) => `${nl(Math.abs(v), d)}% ${v < 0 ? 'minder' : 'meer'}`;
const wanneer = d => (+d.slice(8) >= 28 ? 'eind ' : '') + datum(d.slice(0, 7));

/** Alles waar de antwoorden uit putten: het model van Drenthe, het ETM en wat er openbaar bekend is. */
export async function feitenbasis(m, register) {
  const [c, trends, ruimte, net, punten, opgaven, effect] = await Promise.all([etmfeiten(), json('trends'), json('lagen/ruimte'), json('lagen/net'), signalen(m, 0), laadOpgaven(m), laadEffecten(m)]), reeksen = trends.reeksen;
  return {
    ...c, m, punten, register, opgaven, effect, projecten: ruimte.projecten, aannames: new Aannames(), W: k => m.waarde(k, 0), vg: voedingsgebieden(m, 0).map(v => net.vg[v.id]).filter(Boolean),
    reeks: k => { const { van, w } = reeksen[k], l = w.drenthe.filter(v => v != null); return { eerst: l[0], laatst: l.at(-1), van: van + w.drenthe.findIndex(v => v != null), tot: van + w.drenthe.length - 1 }; },
  };
}

/* ---------- veelgebruikte stukken ---------- */
const jaren = (titel, rijen, deel = [4, 1.4, 1.4, 1.4, 1.6]) => ({ titel, kop: ['', ...JAREN.map(String), 'Verschil met nu'], rijen, deel, getal: true });
const perJaar = (c, delen, f) => delen.map((d, i) => { const l = JAREN.map(j => c.delen(delen, j)[i].v); return [d.naam, ...l.map(f), anders(l[0], l[2])]; }).filter(r => r.slice(1, 4).some(v => v !== f(0)));
const eigen = (c, j) => c.som([...ZON, ...WIND], j);
const km = ['Dit is het landelijke scenario Koersvaste Middenweg, nog niet aangepast door Drenthe. ', link('Bekijk het van nu naar 2050', '#vooruit'), '.'];
const dubbel = 'In het startjaar 2023 telt het ETM de zonneparken dubbel. In werkelijkheid was er toen vaker stroom te kort en minder vaak stroom over.';
const kortWaar = p => p[0].replace(/ \d+(\/\d+)* kV/g, '').replace(/^Deelnet \w+: /, '').replace(/^./, x => x.toUpperCase());

export const HOOFDSTUKKEN = [
  { id: '1', kort: 'Samen\u00advatting', titel: 'Samenvatting', vragen: [
    { v: 'Het energiebeeld in één oogopslag', stand: 'deels', mist: 'De uitkomsten van de twee Drentse scenario’s en een samenvatting die de partners delen.', wie: 'Kernteam, vanaf april 2027',
      antwoord: c => {
        const vraag = JAREN.map(j => c.totaal(SECTOREN, j)), el = JAREN.map(j => c.w(STROOM, j)), zw = JAREN.map(j => j === 2023 ? c.gemeten.zon + c.gemeten.wind : eigen(c, j)), b = JAREN.map(c.balans);
        return [
          `In het landelijke scenario gebruikt Drenthe in 2050 ${pj(vraag[2])} petajoule energie. In 2023 was dat ${pj(vraag[0])}. De vraag naar stroom gaat van ${twh(el[0])} naar ${twh(el[2])} terawattuur per jaar. Zon en wind op land leveren dan ${twh(zw[2])} terawattuur, ${pct(zw[2] / el[2] * 100)} van de stroomvraag over een heel jaar. Toch moet er in ${nl(b[2][1])} uur van het jaar stroom van buiten komen. In ${nl(b[2][0])} uur is er stroom over.`,
          { stromen: 2050, onder: 'Energiestromen in 2050 in het landelijke scenario, in petajoule per jaar. Links waar de energie vandaan komt, rechts waar die voor nodig is.' },
          { kop: ['', ...JAREN.map(String)], deel: [4, 1.4, 1.4, 1.4], getal: true, titel: 'Zes cijfers op een rij', rijen: [['Energievraag, PJ', ...vraag.map(pj)], ['Stroomvraag, TWh', ...el.map(twh)], ['Zon en wind op land, TWh', ...zw.map(twh)], ['Energie van buiten Drenthe', ...JAREN.map(j => pct(c.w('dashboard.import', j) * 100))], ['Uren met stroom te kort', ...b.map(x => nl(x[1]))], ['Uren met stroom over', ...b.map(x => nl(x[0]))]] },
          dubbel, km];
      } },
  ] },

  { id: '2', kort: 'Aanleiding en context', titel: 'Aanleiding en context', vragen: [
    { v: 'Wat is in Drenthe de aanleiding voor het energiebeeld?', stand: 'er',
      antwoord: c => [
        `${pct(aandeelStatus(c.m, 0, 'naf', 3))} van de Drentse huishoudens woont in een gebied waar het net te weinig ruimte heeft voor extra afname. Voor extra opwek is dat ${pct(aandeelStatus(c.m, 0, 'nop', 3))}. Tegelijk staan er ${nl(c.W('wbn'))} extra woningen in plannen, is er ${nl(c.W('uitg'))} hectare bedrijventerrein uitgeefbaar en zit er ${nl(c.W('resp'))} gigawattuur aan zon en wind in de pijplijn. Woningen, bedrijven en vervoer stappen intussen over van gas en olie op stroom en warmte.`,
        'Al die ontwikkelingen gebruiken hetzelfde net en dezelfde ruimte. Een gezamenlijk beeld laat zien waar ze elkaar raken.'] },
    { v: 'Welke trends spelen er?', stand: 'er',
      antwoord: c => {
        const gas = c.reeks('gasw'), be = c.reeks('belec'), bg = c.reeks('bgas'), zon = ['zonv', 'zonk', 'zond'].map(c.reeks), g = c.buur.groei.w, inw = c.w('dashboard.inwoners', 2050) / c.w('dashboard.inwoners', 2023) * 100 - 100;
        return [{ punten: [
          [vet('Ruimte. '), `Van de ${nl(c.W('wbn'))} extra woningen zitten er ${nl(c.W('wbh'))} in harde plannen. Samen is dat ${nl(c.W('wbn') / c.W('won') * 100, 1)}% van het aantal woningen nu.`],
          [vet('Economie. '), `Bedrijven kregen in ${be.tot} ${nl(be.laatst)} GWh stroom en ${nl(bg.laatst)} miljoen m³ gas geleverd. In ${be.van} was dat ${nl(be.eerst)} GWh en ${nl(bg.eerst)} miljoen m³.`],
          [vet('Bevolking. '), `Volgens het CBS en het Planbureau voor de Leefomgeving wonen er in 2050 ${groei(g[DR], 1)} mensen in Drenthe dan nu, tegen ${groei(g.NL, 1)} in heel Nederland. Het landelijke energiescenario rekent voor Drenthe met ${groei(inw)} inwoners dan in 2023.`],
          [vet('Energie. '), `Een woning gebruikte in ${gas.tot} gemiddeld ${nl(gas.laatst)} m³ gas; in ${gas.van} was dat ${nl(gas.eerst)} m³. Het vermogen aan zonnepanelen ging van ${nl(zon.reduce((t, z) => t + z.eerst, 0))} MWp in ${zon[0].van} naar ${nl(zon.reduce((t, z) => t + z.laatst, 0))} MWp in ${zon[0].tot}.`]] }];
      } },
    { v: 'In welke context maken de partners dit samen?', stand: 'er',
      antwoord: () => ['Het energiebeeld is de eerste stap van de landelijke Aanpak Versnelling Energietransitie. Daarna volgen de gebiedsuitwerking en de energie-afspraken tussen Rijk en regio.',
        'In Drenthe werken gemeenten, provincie, waterschappen, netbeheerders en maatschappelijke partners samen in de Drentse Energieaanpak. Het Ambtelijk Overleg Energie bereidt voor, het Drents Overleg Energie is bestuurlijk opdrachtgever.'] },
  ] },

  { id: '3', kort: 'Uitgangs\u00adpunten', titel: 'Uitgangspunten', vragen: [
    { v: 'Wat is het doel?', stand: 'er', antwoord: () => [`${ROUTE[0].tekst} Het zegt ook niets toe over aansluitingen, transportcapaciteit of investeringen.`] },
    { v: 'Wat hoort erbij en wat niet?', stand: 'deels', mist: 'De keuze hoe het ETM wordt gebruikt: één model voor de provincie, of een model per gemeente dat wordt opgeteld.', wie: 'Projectleider en kernteam, begin 2027',
      antwoord: () => [{ punten: [[vet('Gebied: '), 'heel Drenthe, opgebouwd uit cijfers van twaalf gemeenten en bekeken per energiecluster.'], [vet('Tijd: '), 'basisjaar 2023 en zichtjaar 2050, met 2040 als tussenstap.'], [vet('Onderwerpen: '), 'vraag, aanbod, flexibiliteit en transport van elektriciteit, warmte, gas en waterstof.']] }] },
    { v: 'Welke definities gebruiken we?', stand: 'deels', mist: 'Een vergelijking met de begrippenkaders uit de handreiking.', wie: 'Kernteam', antwoord: () => [[`Bijlage A legt ${Object.keys(BEGRIP).length} begrippen uit zoals ze op deze site worden gebruikt. `, link('Naar bijlage A', '#uitwerken/drenthe?h=a')]] },
    { v: 'Welke uitgangspunten, bronnen en welk referentiejaar?', stand: 'deels', mist: 'De landelijke basisset voor energiebeelden en de Drentse aanpassingen daarop.', wie: 'Landelijk programma in januari 2027, daarna gemeenten en netbeheerders',
      antwoord: c => [`Vertrekpunt is het landelijke scenario Koersvaste Middenweg in het Energietransitiemodel (ETM), opgehaald op ${datum(c.etm.opgehaald)}. Het referentiejaar is 2023.`,
        [`Daarnaast gebruikt dit beeld ${c.register.bronnen.length} bronnen, zoals meetgegevens van de netbeheerders, het CBS en de provincie. Ze staan in `, link('bijlage B', '#uitwerken/drenthe?h=b'), '. Welke aannames in het scenario zitten, loop je na bij ', link('Uitgangspunten', '#vooruit/uitgangspunten'), '.']] },
    { v: 'Wie doen er mee en hoe werken ze samen?', stand: 'deels', mist: 'Een coördinator voor infrastructuur en aanspreekpunten bij TenneT en Gasunie.', wie: 'AOE en DOE, bij de opdracht',
      antwoord: () => ['Deze rollen staan in het concept-plan van aanpak. Dat is nog niet vastgesteld.', { kop: ['Wie', 'Doet'], deel: [2, 5], rijen: ROLLEN.map(([wie, doet]) => [[vet(wie)], doet]) }] },
  ] },

  { id: '4', kort: 'Huidig energie\u00adsysteem', titel: 'Het huidige energiesysteem', vragen: [
    { v: 'Wat kenmerkt het energiesysteem van Drenthe?', stand: 'er',
      antwoord: c => {
        const k = id => { const b = c.buur[id]; return `${nl(b.w[DR])}${b.eenheid ? ' ' + b.eenheid : ''} (${plek(b)}); landelijk ${nl(b.w.NL)}`; }, v = c.buren.voeding;
        return [{ punten: [
          [vet('Inwoners per vierkante kilometer: '), k('dicht') + '.'], [vet('Gas per woning: '), k('gasw') + '.'], [vet('Stroom uit zon en wind per inwoner: '), k('opwi') + '.'],
          [vet('Stroom voor bedrijven per inwoner: '), k('belec') + '.'], [vet('Auto’s per 1.000 inwoners: '), k('auto') + '.'],
          [vet('Verbonden met de buren: '), `${nl(v.PV20[0])} huishoudens in Drenthe krijgen stroom via een station in Groningen en ${nl(v.PV23[0])} via een station in Overijssel.`]] },
        [link('Vergelijk Drenthe met de buurprovincies', '#vooruit/buren')]];
      } },
    { v: 'Wat valt op in vastgesteld beleid?', stand: 'deels', mist: 'Wat omgevingsvisies, warmteprogramma’s en de RES al vastleggen. Hier staan alleen de grote opgaven uit landelijke en provinciale stukken.', wie: 'Gemeenten, provincie en waterschappen',
      antwoord: c => [
        ['Het kabinet stemde op 13 november 2026 in met de ', link('Nota Ruimte', NOTA), '. Daarin staat dat overheden en netbeheerders hun energieafspraken maken op basis van energiebeelden en gebiedsuitwerkingen. Uit die nota en uit andere openbare stukken komen ', vet(`${c.opgaven.lijst.length} grote opgaven`), ' die in Drenthe een plek moeten krijgen.'],
        { titel: `Grote opgaven, stand op ${c.opgaven.peil}`, kop: ['Opgave', 'Wanneer', 'Stand'], deel: [4, 3, 1.8], rijen: c.opgaven.lijst.map(o => [[vet(o.naam)], o.wanneer, OPGAVESTAND[o.stand[0]][0]]) },
        [link('Bekijk per opgave wat hij voor energie betekent', '#thema/ruimte')]] },
    { v: 'Hoe zien vraag en aanbod er nu uit, per drager en per sector?', stand: 'er', mist: 'Controle van de startcijfers per gemeente. Voor bedrijven zijn ze deels geschat.', wie: 'Gemeenten en bronhouders',
      antwoord: c => {
        const DRG = [['stroom', 'Stroom'], ['gas', 'Aardgas'], ['olie', 'Olie'], ['net', 'Warmtenet'], ['bio', 'Biomassa']], rij = ['wonen', 'gebouwen', 'vervoer', 'industrie', 'landbouw', 'ict'], cel = v => v < .05 ? '–' : nl(v, 1);
        const rijen = rij.map(s => [GEBRUIK[s], ...DRG.map(([d]) => c.stroom(2023, d, s))]).map(r => [...r, r.slice(1).reduce((a, b) => a + b, 0)]), som = rijen[0].slice(1).map((_, i) => rijen.reduce((t, r) => t + r[i + 1], 0));
        return [{ titel: 'Energiegebruik in 2023 volgens het ETM, in petajoule', kop: ['', ...DRG.map(d => d[1]), 'Samen'], deel: [2.2, 1, 1, 1, 1.2, 1.2, 1], getal: true, rijen: [...rijen.map(r => [r[0], ...r.slice(1).map(cel)]), [[vet('Samen')], ...som.map(v => [vet(cel(v))])]] },
          ['Zonnepanelen leverden in 2023 ', `${nl(c.gemeten.zon * PJ_TWH, 2)} TWh stroom en windmolens ${nl(c.gemeten.wind * PJ_TWH, 2)} TWh, volgens het CBS. In het ETM tellen zonneparken in 2023 dubbel, daarom staat hier het cijfer van het CBS. `, link('Vergelijk de startcijfers per gemeente', '#vooruit/uitgangspunten?naar=basis')]];
      } },
    { v: 'Welke bedrijven bepalen de stroomvraag op bedrijventerreinen?', stand: 'deels', mist: 'Kwartiergegevens van bedrijven zelf, en de bedrijven die in openbare bronnen ontbreken.', wie: 'Gemeenten, bedrijven en netbeheerders',
      antwoord: c => {
        const l = Object.values(c.effect.sectoren), n = o => l.filter(t => t.oordeel === o).length, met = l.filter(t => t.piek);
        return [`Van ${nl(met.length)} van de ${nl(l.length)} bedrijventerreinen is geschat welke sectoren er stroom gebruiken en wanneer. Op ${nl(n('piekt tegelijk'))} terreinen pieken de sectoren vrijwel tegelijk. Op ${nl(n('vult elkaar deels aan'))} vullen ze elkaar deels aan en op ${nl(n('vrij vlak'))} is het gebruik vrij vlak. Voor ${nl(n('gemengd'))} is er geen duidelijk beeld.`,
          `De piek valt op ${nl(met.filter(t => t.piek[0] === 'winter').length)} van deze terreinen in de winter. Verschillende sectoren bij elkaar zetten verlaagt de piek meestal maar 1%. Bedrijven die dag en nacht draaien, of ’s nachts laden, maken meer verschil.`,
          ['Het zijn schattingen met gemiddelden per sector. ', link('Bekijk het verloop per terrein', '#thema/werken')]];
      } },
    { v: 'Welke infrastructuur, omzetting en opslag is er nu?', stand: 'deels', mist: 'De belasting per station, het gasnet, de tracés van warmtenetten en de grote batterijen.', wie: 'Netbeheerders, TenneT en Gasunie',
      antwoord: c => [{ punten: [
        [vet('Stroomnet: '), `Drenthe krijgt stroom uit ${c.vg.length} voedingsgebieden. In ${nl(c.vg.filter(v => v.af === 3).length)} daarvan is er een tekort voor extra afname, in ${nl(c.vg.filter(v => v.op === 3).length)} voor extra opwek.`],
        [vet('Belasting: '), `de hoogste afname was ${nl(c.W('paf'))} MW en de hoogste teruglevering ${nl(c.W('ptl'))} MW, gemeten van oktober 2025 tot en met september 2026. Een deel van de grote parken telt daarin niet mee.`],
        [vet('Zon en wind: '), `${nl(c.W('windn'))} windmolens met samen ${nl(c.W('wind'))} MW en ${nl(c.W('zon'))} MWp aan zonnepanelen, waarvan ${nl(c.W('zonv'))} MWp op veld.`],
        [vet('Warmte: '), `${nl(c.W('cv'))}% van de woningen heeft een eigen cv-ketel. Vier buurten hebben stadswarmte en er loopt één initiatief voor een warmtenet.`],
        [vet('Opslag: '), 'hoeveel grote batterijen er staan, is niet openbaar.']] }, [link('Bekijk het net op de kaart', '#thema/net')]] },
    { v: 'Hoe groot is nu het verschil tussen vraag en hernieuwbaar aanbod?', stand: 'er',
      antwoord: c => { const zw = c.gemeten.zon + c.gemeten.wind, el = c.w(STROOM, 2023); return [
        `Zon en wind leverden in 2023 samen ${twh(zw)} TWh, de stroomvraag was ${twh(el)} TWh. Over een heel jaar is dat ${pct(zw / el * 100)}.`,
        `Per uur ziet het er anders uit. In het gemeten jaar leverde Drenthe in ${nl(c.W('nuren'))} uur meer stroom terug dan het van het net haalde. In alle andere uren kwam er stroom bij van buiten. Omdat een deel van de grote parken in de meting ontbreekt, zijn het er in werkelijkheid meer.`,
        `Tel je ook gas en brandstof mee, dan is ${nl(c.buur.groen.w[DR], 1)}% van alle energie hernieuwbaar (landelijk ${nl(c.buur.groen.w.NL, 1)}%).`]; } },
  ] },

  { id: '5', kort: 'Vraag en aanbod straks', titel: 'Toekomstige ontwikkeling van vraag en aanbod', vragen: [
    { v: 'Hoe ziet de vraag eruit in 2040 en 2050?', stand: 'deels', mist: 'Dezelfde cijfers voor de twee Drentse scenario’s.', wie: 'Kernteam en gemeenten, vanaf januari 2027',
      antwoord: c => [jaren('Energievraag per sector, in petajoule', perJaar(c, SECTOREN, v => nl(v, 1))), jaren('Energievraag per drager, in petajoule', perJaar(c, DRAGERS, v => nl(v, 1))), km] },
    { v: 'Hoe ziet het aanbod eruit in 2040 en 2050?', stand: 'deels', mist: 'Het aanbod dat past bij Drents beleid, en welke warmtebronnen haalbaar zijn.', wie: 'Gemeenten, provincie en waterschappen',
      antwoord: c => {
        const zon = JAREN.map(j => j === 2023 ? c.gemeten.zon : c.som(ZON, j)), wind = JAREN.map(j => j === 2023 ? c.gemeten.wind : c.som(WIND, j)), f = v => nl(v * PJ_TWH, 2), rest = OPWEK.filter(d => !['wind', 'zon', 'dak'].includes(d.k));
        const bron = [['bodem', 'bodem en omgeving'], ['stroom', 'stroom'], ['bio', 'biomassa en afval'], ['gas', 'gas']].map(([k, n]) => [n, c.stroom(2050, k, 'net')]).filter(x => x[1] > .05).sort((a, b) => b[1] - a[1]);
        return [jaren('Stroom die in Drenthe wordt opgewekt, in terawattuur', [['Zon', ...zon.map(f), anders(zon[0], zon[2])], ['Wind op land', ...wind.map(f), anders(wind[0], wind[2])], ...perJaar(c, rest, f)]),
          'Voor zon en wind in 2023 staan hier de cijfers van het CBS.',
          `Warmtenetten krijgen in 2050 ${pj(bron.reduce((t, x) => t + x[1], 0))} petajoule warmte, uit ${opsom(bron.map(([n, v]) => `${n} (${pj(v)})`))}. Nu is dat ${pj(c.stroom(2023, null, 'net'))} petajoule.`];
      } },
    { v: 'Hoe groot is dan het verschil tussen vraag en aanbod?', stand: 'deels', mist: 'De uitkomst met Drentse uitgangspunten.', wie: 'Kernteam, vanaf april 2027',
      antwoord: c => {
        const b = JAREN.map(c.balans), dag = u => nl(u / 24, u < 240 ? 1 : 0), s = c.etm.samen.km50, inv = (k, j) => c.som(k.map(x => 'invoer_nu.' + x), j), gas = ['natural_gas', 'lng'], olie = ['oil_products', 'crude_oil'], bio = ['biomass_products', 'non_biogenic_waste'];
        return [{ titel: 'Stroom te kort en stroom over', kop: ['', ...JAREN.map(String)], deel: [4, 1.4, 1.4, 1.4], getal: true, rijen: [['Uren met stroom te kort', ...b.map(x => nl(x[1]))], ['Tekort over het jaar, TWh', ...b.map(x => nl(x[3] / 1000, 1))], ['Hoogste tekort in één uur, MW', ...b.map(x => nl(x[5]))], ['Langste tekort, dagen', ...b.map(x => dag(x[4]))], ['Uren met stroom over', ...b.map(x => nl(x[0]))], ['Overschot over het jaar, TWh', ...b.map(x => nl(x[2] / 1000, 1))]] },
          dubbel,
          `Naast stroom komt er in 2050 ${pj(inv(bio, 2050))} petajoule biomassa en afval en ${pj(c.stroom(2050, 'h2in'))} petajoule waterstof van buiten. Aardgas gaat van ${pj(inv(gas, 2023))} naar ${pj(inv(gas, 2050))} petajoule, olie van ${pj(inv(olie, 2023))} naar ${pj(inv(olie, 2050))}.`,
          [`Als Drenthe in 2050 stroom te kort heeft, heeft Groningen in ${pct(s.PV20[1])} van die uren stroom over. Voor Friesland is dat ${pct(s.PV21[1])} en voor Overijssel ${pct(s.PV23[1])}. `, link('Bekijk elk uur van het jaar', '#vooruit/uren')]];
      } },
    { v: 'Wat doet flexibiliteit met dat verschil?', stand: 'er',
      antwoord: c => {
        const kol = [['Stroom van buiten', 'stroomaanbod.import'], ['Stroom die blijft liggen', 'stroomvraag.curtailment'], ['Afname laag\u00adspanning', 'net.lv_afname'], ['Terug\u00adlevering laag\u00adspanning', 'net.lv_terug'], ['Terug\u00adlevering hoog\u00adspanning', 'net.hv_terug']];
        const accu = c.zet('capacity_of_energy_flexibility_mv_batteries_electricity', 2050) + c.zet('capacity_of_energy_flexibility_flow_batteries_electricity', 2050);
        return [`In het scenario staat er in 2050 ${nl(accu)} MW aan losse batterijen in Drenthe en heeft ${nl(c.zet('households_flexibility_p2p_electricity_market_penetration', 2050))}% van de woningen een thuisbatterij. Zon op daken en velden wordt op piekmomenten afgetopt. Dit verandert er als je één van die dingen anders doet:`,
          { kop: ['', ...kol.map(k => k[0])], deel: [3, 1.3, 1.3, 1.3, 1.3, 1.3], getal: true, rijen: ['geen-batterijen', 'thuisbatterijen', 'niet-aftoppen', 'thuis-laden'].filter(id => id in c.knop.nr).map(id => [c.knop.knoppen[c.knop.nr[id] - 1].naam, ...kol.map(([, k]) => { const v = Math.round(c.knop.pct(id, k)); return c.knop.klein(id, k) || !v ? 'gelijk' : `${v > 0 ? '+' : '−'}${nl(Math.abs(v))}%`; })]) },
          ['Per regel is het hele model opnieuw doorgerekend. Een verschil dat binnen de ruis van het model valt, heet hier gelijk. ', link('Bekijk alle keuzes en bouw een eigen scenario', '#vooruit/verschil')]];
      } },
    { v: 'Wat verandert er aan de infrastructuur?', stand: 'deels', mist: 'Een prognose per station, en hoeveel ruimte de uitbreidingen op het net opleveren.', wie: 'Netbeheerders en TenneT, eerste helft van 2027',
      antwoord: c => {
        const nieuw = c.projecten.filter(p => /station|nieuwbouw/i.test(p[0]) && !/^uitbreiden|waterstof|hydrogen/i.test(p[0])), breder = c.projecten.filter(p => /^uitbreiden/i.test(p[0]));
        return [{ titel: 'Hoogste belasting in het landelijke scenario, in megawatt', kop: ['', 'Afname 2040', 'Afname 2050', 'Terug\u00adlevering 2040', 'Terug\u00adlevering 2050'], deel: [2.4, 1.3, 1.3, 1.5, 1.5], getal: true, rijen: NETTEN.map(([k, n]) => [n, ...['afname', 'terug'].flatMap(x => [2040, 2050].map(j => nl(c.w(`net.${k}_${x}`, j))))]) },
          'Het ETM rekent met één net voor heel Drenthe. Op hoogspanning telt ook stroom mee die daarna wordt afgeregeld.',
          { titel: 'Nieuwe stations volgens het pMIEK 2.0', kop: ['Station', 'Gemeente', 'Planning'], deel: [4, 2, 3], rijen: nieuw.map(p => [kortWaar(p), p[2], p[5] || 'niet bekend']) },
          `Daarnaast worden ${nl(breder.length)} bestaande stations uitgebreid: ${opsom(breder.map(p => p[0].replace(/^Uitbreiden station /, '')))}.`];
      } },
  ] },

  { id: '6', kort: 'Ruimtelijk beeld', titel: 'Ruimtelijk beeld', vragen: [
    { v: 'Waar landen vraag en aanbod?', stand: 'deels', mist: 'Een kaart met waar zon, wind, warmte en laden kunnen landen.', wie: 'Coördinator geodata, gemeenten en provincie',
      antwoord: c => {
        const z = zonneparken(c, c.W('zonv')), wind = c.w('ruimte.wind_groot_vermogen', 2050) + c.w('ruimte.wind_batterij_vermogen', 2050);
        return [`Zonneparken nemen in het landelijke scenario in 2050 ongeveer ${nl(z.vlak(2050))} vierkante kilometer in, ${nl(z.deel, 1)}% van Drenthe. De parken van nu zijn met dezelfde rekenmaat ongeveer ${nl(z.nu)} vierkante kilometer. Voor wind rekent het scenario in 2050 met ${nl(wind)} MW; er staat nu ${nl(c.W('wind'))} MW.`,
          ['Het ETM zegt hoeveel er komt, niet waar. Voor woningbouw en bedrijventerreinen zijn de plekken wel bekend. ', link('Bekijk ze op de kaart', '#thema/ruimte')]];
      } },
    { v: 'Waar komen opslag en infrastructuur?', stand: 'deels', mist: 'Plekken voor batterijen en warmtenetten, en de verbindingen bij nieuwe stations.', wie: 'Netbeheerders, TenneT en gemeenten',
      antwoord: c => [`De nieuwe stations uit hoofdstuk 5 en het tracé voor waterstof staan op de kaart, vaak nog als zoekgebied. Voor de losse batterijen in het scenario is geen plek bekend.`, [link('Bekijk de projecten op de kaart', '#gebied/drenthe?t=net')]] },
    { v: 'Waar zitten plannen elkaar in de weg, en waar helpen ze elkaar?', stand: 'deels', mist: 'De plannen van gemeenten die niet in landelijke bronnen staan, en de ruimte per station.', wie: 'Gemeenten, provincie, waterschappen en netbeheerders',
      antwoord: c => {
        const l = raakvlakken(c.effect, c.m, 0), { won, ha } = plannen(c.effect, c.m, 0), zet = k => l.filter(x => x.kant === k).map(x => [vet(x.titel + '. '), x.tekst]);
        return [`Staan alle ${nl(won)} woningen er en is de ${nl(ha)} hectare bedrijventerrein bebouwd, dan vraagt dat op een koude dag ongeveer ${mw(extraPiek(c.effect, c.m, 0))} extra. Belangrijker is waar en wanneer: veel plannen liggen bij stations die nu al vol zijn.`,
          { titel: 'Kan elkaar in de weg zitten', punten: zet('weg') }, { titel: 'Kan elkaar helpen', punten: zet('help') },
          ['Dit is afgeleid met vaste regels uit openbare gegevens. ', link('Bekijk alle ruimteclaims op de kaart', '#thema/ruimte')]];
      } },
    { v: 'Hoe ziet dat er per energiecluster uit?', stand: 'er',
      antwoord: c => [{ kop: ['', 'Woningen in plannen', 'Uitgeef\u00adbaar terrein, ha', 'Extra vraag door die plannen, MW', 'Zon en wind in de pijplijn, GWh', 'Huishoudens met tekort voor afname', 'Huishoudens met tekort voor opwek'], deel: [2.4, 1.3, 1.3, 1.3, 1.4, 1.5, 1.5], getal: true,
        rijen: c.m.gebieden[0].kinderen.map(i => { const g = c.m.gebieden[i], W = k => c.m.waarde(k, i) || 0; return [[link(g.naam, '#uitwerken/' + g.id)], nl(W('wbn')), nl(W('uitg')), nl(extraPiek(c.effect, c.m, i), 1), nl(W('resp')), pct(aandeelStatus(c.m, i, 'naf', 3)), pct(aandeelStatus(c.m, i, 'nop', 3))]; }) },
      'Per cluster en per gemeente staat er een eigen dossier klaar.'] },
  ] },

  { id: '7', kort: 'Energie-opgaven', titel: 'Energie-opgaven en verschilmakers', vragen: [
    { v: 'Wat zijn de grootste knelpunten en verschilmakers?', stand: 'deels', mist: 'Een werksessie waarin de partners bepalen welke opgaven in het energiebeeld komen.', wie: 'Kernteam, energieclusters en netbeheerders, april tot en met september 2027',
      antwoord: c => [{ titel: 'Knelpunten nu', punten: c.punten.filter(p => p.groep === 'knelpunten').map(p => [vet(p.titel + '. '), p.tekst]) }, { titel: 'Wat in 2050 het verschil maakt', punten: OPVALLEND.filter(o => o.als(c.knop)).map(o => [vet(o.titel + '. '), o.tekst(c.knop)]) },
        'Dit zijn signalen uit de cijfers. De volgorde zegt niets over belang.'] },
    { v: 'Op welk niveau spelen ze?', stand: 'deels', mist: 'Welke opgave bij welk station en in welk gebied speelt.', wie: 'Netbeheerders',
      antwoord: c => {
        const top = k => c.knop.knoppen.filter(x => x.soort !== 'samen' && !c.knop.klein(x.id, k)).map(x => [x.naam, c.knop.pct(x.id, k)]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 3).map(([n, v]) => `${n} (${v > 0 ? '+' : '−'}${nl(Math.abs(v))}%)`).join(', ');
        return ['Per netvlak de drie berekeningen die de hoogste belasting in 2050 het meest veranderen.', { kop: ['Niveau', 'Hoogste afname', 'Hoogste teruglevering'], deel: [2, 4, 4], rijen: NETTEN.map(([k, n, u]) => [[vet(n), `, ${u}`], top(`net.${k}_afname`), top(`net.${k}_terug`)]) }];
      } },
  ] },

  { id: '8', kort: 'Conclusie', titel: 'Conclusie', vragen: [
    { v: 'Wat kun je concluderen?', stand: 'mist', mist: 'Conclusies die de partners samen trekken, als de Drentse scenario’s en de opgaven er liggen.', wie: 'Kernteam, AOE en DOE' },
    { v: 'Welke blinde vlekken gaan mee naar het vervolg?', stand: 'er',
      antwoord: c => {
        const mist = LAGEN.filter(l => l[2] === 'mist').map(l => l[1].replace(/^./, x => x.toLowerCase())), W = (id, vast) => ['', 'battery_'].reduce((t, x) => t + (c.schuif.get(`capacity_of_energy_${x || 'power_'}wind_turbine_inland`)?.w[DR][vast ? 4 : 2] || 0), 0), inw = c.w('dashboard.inwoners', 2050) / c.w('dashboard.inwoners', 2023) * 100 - 100;
        return [{ titel: 'Gegevens', punten: [`Niet openbaar of nog niet gevonden: ${opsom(mist)}.`, 'De belasting per station, en de plannen van bedrijven om van gas op stroom over te stappen.', `Van ${nl(LAGEN.filter(l => l[2] === 'deels').length)} andere kaartlagen is een deel bekend. Bijlage C noemt ze.`] },
          { titel: 'Het model', punten: ['Het ETM rekent met één net voor heel Drenthe en met een verbinding naar buiten die nooit vol is. Het laat niet zien welk station vol raakt.', 'In het startjaar tellen zonneparken dubbel. Voor 2040 en 2050 maakt dat niet uit.', `Het landelijke scenario gaat uit van ${groei(inw)} inwoners in 2050, de bevolkingsprognose van ${groei(c.buur.groei.w[DR], 1)}.`, `Er zijn twee versies van het model. Voor wind in 2050 rekent de ene met ${nl(W('w', false))} MW en de andere met ${nl(W('w', true))} MW.`] }];
      } },
    { v: 'Welk handelingsperspectief is er per schaalniveau?', stand: 'mist', mist: 'Wie welke stap kan zetten. De tabel in hoofdstuk 7 laat alleen zien welke keuze op welk netvlak telt.', wie: 'Gemeenten, provincie, waterschappen en netbeheerders' },
  ] },

  { id: '9', kort: 'Besluit en vervolg', titel: 'Besluitvorming en vervolg', vragen: [
    { v: 'Hoe wordt het energiebeeld verankerd?', stand: 'deels', mist: 'De bespreking zelf. Die staat voor september 2027 gepland.', wie: 'AOE en DOE',
      antwoord: () => ['Volgens de landelijke handreiking is vaststellen niet nodig, bespreken bij de start en bij de oplevering wel. In het concept-plan van aanpak onderschrijft het Drents Overleg Energie het energiebeeld als gezamenlijke feitenbasis.'] },
    { v: 'Hoe gaat het daarna verder?', stand: 'er', antwoord: () => [{ kop: ['Stap', 'Wanneer', 'Wat', 'Wie'], deel: [2, 1.6, 4, 3], rijen: ROUTE.slice(1).map(r => [[vet(r.naam)], r.jaar, r.tekst, r.wie]) }, [link('Bekijk het dossier van een gemeente of cluster', '#uitwerken')]] },
  ] },

  { id: 'a', kort: 'Definities', titel: 'Definities', vragen: [
    { v: 'Welke begrippen gebruiken we?', stand: 'deels', mist: 'De begrippenkaders uit de handreiking.', wie: 'Kernteam',
      antwoord: () => [{ kop: ['Begrip', 'Betekenis'], deel: [2, 5], rijen: Object.entries(BEGRIP).map(([k, t]) => { const [, n, u] = t.match(/^([^:.]{3,80}): (.+)$/) || [null, k.replace(/^./, x => x.toUpperCase()), t]; return [[vet(n)], u.replace(/^./, x => x.toUpperCase())]; }).sort((a, b) => a[0][0].t.localeCompare(b[0][0].t, 'nl')) }] },
  ] },

  { id: 'b', kort: 'Data en aannames', titel: 'Data en onderbouwing', vragen: [
    { v: 'Welke bronnen zijn gebruikt?', stand: 'er', antwoord: c => [{ dicht: `Toon alle ${c.register.bronnen.length} bronnen`, kop: ['Bron', 'Periode', 'Voorwaarden'], deel: [5, 2.4, 3], rijen: c.register.bronnen.map(b => [`${b.houder}, ${b.naam}`, b.peil || '', b.licentie || '']) }, [link('Bekijk wat elke bron bevat en wat eraan ontbreekt', '#bronnen')]] },
    { v: 'Hoe is het doorgerekend?', stand: 'er',
      antwoord: c => [['Alle uitkomsten voor 2040 en 2050 zijn na te lopen in het Energietransitiemodel zelf: ', link('het scenario voor 2040', c.etm.adres(DR, 2040)), ' en ', link('het scenario voor 2050', c.etm.adres(DR, 2050)), '. Op GitHub staan ', link('de rekenregels', BRONCODE.model), ' en ', link('de startcijfers per gebied', BRONCODE.start), ' open. De scripts waarmee deze site de cijfers ophaalt, staan in ', link('de code van deze site', 'https://github.com/jeroenhut/energiebeeld-drenthe'), '.']] },
    { v: 'Welke aannames zijn gedaan en wat is er aan het ETM toegevoegd?', stand: c => c.aannames.isLeeg ? 'mist' : 'deels', mist: 'De Drentse uitgangspunten met onderbouwing, voor een lokaal scenario en een visiescenario.', wie: 'Gemeenten, provincie en netbeheerders',
      antwoord: c => {
        const a = c.aannames, ids = [...new Set(Object.keys(SCENARIO).flatMap(s => Object.keys(a.d[s])))].filter(id => c.schuif.has(id)), maal = x => x.eenheid === 'mln' ? 1e6 : 1, toon = (x, v) => v == null ? '' : nlv(v * maal(x)) + (x.eenheid === '%' ? '%' : ''), naar = link('Loop de uitgangspunten na', '#vooruit/uitgangspunten');
        if (!ids.length) return [['Er is nog niets aangepast. Vul je eigen waarden in, dan komen ze hier en in het Word-bestand te staan. ', naar]];
        return ['Deze waarden zijn in deze browser ingevuld, voor het jaar 2050.', { kop: ['Uitgangspunt', 'Landelijk', ...Object.values(SCENARIO).map(s => s[0]), 'Toelichting'], deel: [3, 1.4, 1.4, 1.4, 4], rijen: ids.map(id => { const x = c.schuif.get(id), p = Object.keys(SCENARIO).map(s => a.van(id, s)); return [x.toon, toon(x, x.w[DR][2]), ...p.map(q => !q ? '' : q.keuze === 'houden' ? 'aanhouden' : toon(x, q.w2050)), [...new Set(p.map(q => q?.tekst).filter(Boolean))].join(' ')]; }) }, [naar]];
      } },
  ] },

  { id: 'c', kort: 'Geodata', titel: 'Overzicht geodata', vragen: [
    { v: 'Welke kaartlagen zijn gebruikt?', stand: 'deels', mist: 'De lagen die ontbreken of maar deels bekend zijn.', wie: 'Coördinator geodata, met de bronhouders',
      antwoord: () => [{ kop: ['Kaartlaag', 'Stand', 'Toelichting'], deel: [3, 1.6, 5], rijen: LAGEN.filter(l => l[0] !== 'Cijfers').map(([, laag, stand, uitleg]) => [laag, STAND[stand][0], uitleg]) }, [link('Bekijk de lagen per thema', '#stand?naar=data')]] },
    { v: 'Welke aannames zijn daarbij gedaan?', stand: 'er',
      antwoord: () => [{ punten: ['Of er ruimte is op het net, is bekend per voedingsgebied. Elke buurt krijgt de stand van het voedingsgebied waar die in ligt.', 'Nieuwe stations staan bij de plaats of het zoekgebied dat de bron noemt. De precieze plek ligt meestal nog niet vast.', 'Zonneparken komen uit OpenStreetMap. Hun vermogen is alleen per gemeente bekend.', 'Projecten zonder vergunning staan niet op de kaart en zijn alleen opgeteld.'] }] },
  ] },

  { id: 'e', kort: 'Proces', titel: 'Proces', vragen: [
    { v: 'Welk proces is doorlopen?', stand: 'deels', mist: 'De stappen die nog komen.', wie: 'Projectleider',
      antwoord: () => [{ kop: ['Stap', 'Periode', 'Wat er ligt'], deel: [3, 2, 5], rijen: STAPPEN.map(([nr, naam, periode, , ligt]) => [`${nr}. ${naam}`, periode, ligt || 'Nog niet begonnen']) }, [link('Bekijk de planning', '#stand?naar=planning')]] },
    { v: 'Met welke partners, en in welke rol?', stand: 'deels', antwoord: () => [['De rollen staan in ', link('hoofdstuk 3', '#uitwerken/drenthe?h=3'), '.']] },
    { v: 'Hoe is er gecommuniceerd?', stand: 'mist', mist: 'De communicatie begint na de opdracht.', wie: 'Projectleider en communicatieadviseurs',
      antwoord: () => [`Gepland: ${opsom(PLANNING.momenten.filter(x => /raden/.test(x[1])).map(([d, t]) => `${t.replace(/^./, x => x.toLowerCase())} (${wanneer(d)})`))}.`] },
    { v: 'Hoe zag de besluitvorming eruit?', stand: 'mist', mist: 'De bespreking van de opdracht en van het eindproduct.', wie: 'AOE en DOE' },
  ] },
];

/** Hoeveel vragen een eerste antwoord hebben, een begin of nog niets. */
export function telling(c, lijst = HOOFDSTUKKEN) {
  const t = { er: 0, deels: 0, mist: 0 };
  for (const h of lijst) for (const q of h.vragen) t[standVan(q, c)]++;
  return { ...t, samen: t.er + t.deels + t.mist };
}
export const standVan = (q, c) => typeof q.stand === 'function' ? q.stand(c ?? { aannames: new Aannames() }) : q.stand;
