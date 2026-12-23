/** De pagina's van de verdieping, gegroepeerd naar de vijf elementen van een energiebeeld. Bronnen verwijzen naar bronnen/register.json. */
const PROFIEL = 'netbeheerders-kwartierdata', GROOT = 'netbeheerders-grootverbruik', NET = 'capaciteitskaart', ENEXIS = 'enexis-assetdata', GRENS = 'cbs-grenzen';

export const VERDIEPING = [
  { groep: 'Cijfers', paginas: [
    { id: 'kaart', naam: 'Kaart met alle cijfers', kort: 'Pieken, zonnepanelen en verbruik per gemeente, wijk en buurt op één kaart.', bronnen: [PROFIEL, ENEXIS, GRENS, 'ibis', 'woningbouwkaart'] },
    { id: 'tijdlijn', naam: 'Tijdlijn', kort: 'Een jaar elektriciteit per kwartier, af te spelen op de kaart.', bronnen: [PROFIEL, GRENS] },
    { id: 'gebied', naam: 'Gebiedsprofiel', kort: 'Dagprofiel, maandverloop, belastingduurkromme en buurttabel van één gebied.', bronnen: [PROFIEL, NET, ENEXIS, GRENS] },
    { id: 'pieken', naam: 'Pieken', kort: 'Welke piek is in elke wijk het hoogst: afname of teruglevering?', bronnen: [PROFIEL, GRENS] },
    { id: 'vergelijken', naam: 'Vergelijken', kort: 'Gemeenten, wijken of buurten naast elkaar in een grafiek en een tabel.', bronnen: [PROFIEL, GRENS] },
    { id: 'etm', naam: 'ETM-cijfers', kort: 'Vraag, aanbod en uurprofiel per gemeente volgens het Energietransitiemodel.', bronnen: ['etm', 'etm-km', PROFIEL, 'handreiking'] },
  ] },
  { groep: 'Ruimte', paginas: [
    { id: 'woningbouw', naam: 'Woningbouw', kort: 'Alle openbare plannen op de kaart, met een schatting van wat ze van het net vragen.', bronnen: ['woningbouwkaart', PROFIEL, NET, GRENS] },
    { id: 'bedrijven', naam: 'Bedrijventerreinen', kort: 'Alle terreinen met uitgeefbare ruimte, wachtrij en de kans op een energiehub.', bronnen: ['ibis', PROFIEL, NET, ENEXIS, GRENS] },
    { id: 'laden', naam: 'Laden logistiek', kort: 'Waar vracht- en bestelauto’s van bedrijven straks laden, en wat dat vraagt.', bronnen: ['cbs-rustplaatsen', 'elaad', 'tudelft-dc', 'ndw-laadpunten', 'ienw-wegen', NET, PROFIEL, ENEXIS, 'ibis'] },
    { id: 'warmte', naam: 'Warmtebronnen', kort: 'Bodemenergie, geothermie en biogas, naast het gasverbruik per gemeente.', bronnen: ['rvo-potentie', ENEXIS, GRENS] },
  ] },
  { groep: 'Energie-infra', paginas: [
    { id: 'netwerk', naam: 'Opbouw van het net', kort: 'Van hoogspanning tot de meterkast: welk station voedt welk gebied, en waar stroom heen gaat.', bronnen: ['osm', 'tennet', NET, ENEXIS, PROFIEL, GROOT] },
    { id: 'net', naam: 'Netcapaciteit', kort: 'Capaciteit, wachtrij en geplande uitbreidingen per voedingsgebied, naast de gemeten pieken.', bronnen: [NET, 'tennet', 'osm', PROFIEL, GRENS] },
  ] },
  { groep: 'Energie-opgaven', paginas: [
    { id: 'energiebeeld', naam: 'Energiebeeld-kaart', kort: 'Koppelkansen, projecten, opwek en de meerjarenplanning over elkaar gelegd.', bronnen: ['eigen-koppelkansen', 'res-projectenlijst', 'res-begrippen', 'pmiek', 'waterstof', 'rijksbeleid', 'handreiking', NET, PROFIEL, ENEXIS, 'woningbouwkaart', 'ibis', 'cbs-rustplaatsen', 'rvo-potentie', 'kadaster-energietopo', 'osm', GRENS] },
    { id: 'oplossingen', naam: 'Oplossingen per gebied', kort: 'Waar past sturen, opslag, een hub of juist meer opwek het best?', bronnen: [PROFIEL, NET, ENEXIS, GROOT, 'ibis'] },
    { id: 'kansen', naam: 'Rekenhulp', kort: 'Reken uit wat een batterij, slim laden of begrenzen op de piek scheelt.', bronnen: [PROFIEL, NET, ENEXIS, GROOT] },
  ] },
  { groep: 'Onderbouwing', paginas: [
    { id: 'over', naam: 'Rekenwijze en beperkingen', kort: 'Hoe de cijfers op deze pagina’s zijn berekend en wat je er niet uit kunt aflezen.', bronnen: [] },
    { id: 'wijzigingen', naam: 'Wijzigingen', kort: 'Wat er per datum aan de site is veranderd.', bronnen: [] },
  ] },
];

export const DIEP = Object.fromEntries(VERDIEPING.flatMap(g => g.paginas.map(p => [p.id, { ...p, groep: g.groep }])));
