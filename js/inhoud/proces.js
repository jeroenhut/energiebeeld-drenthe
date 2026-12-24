/**
 * Waar het Energiebeeld Drenthe staat: stappen, planning, rollen en ontbrekende data.
 * Bronnen: Handreiking energiebeelden (LOE i.o., december 2026), het concept-plan van aanpak (oktober 2026, niet vastgesteld)
 * en het plan van aanpak voor de derde ronde pMIEK (provincie Drenthe, juni 2025).
 * Pas bij nieuws eerst PEIL en NU aan; de pagina's Start en Stand van zaken lezen allebei dit bestand.
 */
export const PEIL = '2026-12-23';

export const NU = [
  ['Nu', 'Stap 1: organiseren en plannen. Het concept-plan van aanpak is aangepast na de workshop van oktober. De landelijke handreiking is sinds december definitief.'],
  ['Hierna', 'De opdracht via AOE en DOE en het bevestigen van de kernrollen. In januari 2027 komen de basisset voor het ETM en de landelijke kaartlagen beschikbaar. Dan is ook de vaststelling van het pMIEK 3.0 gepland, dat dezelfde plannen van gemeenten gebruikt.'],
  ['Let op', 'Landelijk wordt eind september 2027 een ambtelijk energiebeeld verwacht, de Drentse planning rondt in het vierde kwartaal af. Er moet dus een afspraak komen over welke versie in september klaar is.'],
];

/** [nr, naam, periode, stand, wat er ligt, wat er nog moet] */
export const STAPPEN = [
  [1, 'Organiseren en plannen', 'okt 2026 – mrt 2027', 'bezig', 'Er ligt een concept-plan van aanpak.', 'Opdracht via het DOE, kernrollen en capaciteit bevestigen, afspraken over data en een gezamenlijke dataplek.'],
  [2, 'Vraag, aanbod en flexibiliteit', 'jan – jun 2027', 'voorbereid', 'De bouwstenen per buurt staan op deze site.', 'De landelijke basisset (Koersvaste Middenweg, basisjaar 2023) inlezen en per gemeente controleren en aanvullen.'],
  [3, 'Energie-infrastructuur', 'jan – jun 2027', 'voorbereid', 'Voedingsgebieden, wachtrijen en geplande stations staan op deze site.', 'Beschrijving en duiding van capaciteit en belasting door de netbeheerders.'],
  [4, 'Energiebeeld uitwerken', 'apr – sep 2027', 'gepland', 'Deze site laat zien waar signalen samenkomen.', 'Concept-energiebeeld met twee scenario’s voor 2050, een werksessie over de energie-opgaven en de rapportage.'],
  [5, 'Verankeren en vervolg', 'jul – dec 2027', 'gepland', '', 'Bespreking in AOE en DOE, landelijke check, eindproduct en afspraken over beheer en actualisatie.'],
];
export const STAND = {
  bezig: ['bezig', 'nu'], voorbereid: ['deels voorbereid', 'let'], gepland: ['gepland', ''], ok: ['belegd', 'goed'], deels: ['deels', 'let'], open: ['open', 'stop'],
  past: ['past', 'goed'], aanvullen: ['aanvullen', 'let'], keuze: ['keuze nodig', 'stop'], info: ['afspreken', 'let'],
  site: ['op deze site', 'goed'], mist: ['ontbreekt', 'stop'], loe: ['komt in januari', 'let'], nb: ['landelijk nog niet', ''],
};

/** Van beeld naar uitvoering (Aanpak Versnelling Energietransitie). */
export const ROUTE = [
  { naam: 'Energiebeeld', jaar: '2027', tekst: 'Eén gedeeld beeld van vraag, aanbod, transport en flexibiliteit, nu en in 2050. Het signaleert de energie-opgaven en maakt geen keuzes.', wie: 'Provinciaal, opgebouwd uit cijfers van gemeenten', hier: true },
  { naam: 'Gebiedsuitwerking', jaar: '2027 – 2028', tekst: 'Per gebied uitwerken waar de opgaven landen, welke alternatieven er zijn en wat ze van de ruimte vragen.', wie: 'Gemeenten, provincie, waterschappen en netbeheerders samen' },
  { naam: 'Energie-afspraken', jaar: '2028 – 2029', tekst: 'Wederzijdse, langjarige afspraken met zicht op ruimte, middelen en mensen.', wie: 'Rijk en regio' },
  { naam: 'Uitvoering', jaar: 'vanaf 2029', tekst: 'Bouwen, volgen en bijsturen. De energiebeelden zijn in 2029 ook input voor het Nationaal Plan Energiesysteem.', wie: 'Iedere partij vanuit de eigen rol' },
];

/** Planning: [van, tot, tekst, baan]. */
export const PLANNING = {
  start: '2026-10-01', eind: '2027-12-31',
  banen: ['Projectteam', 'Databouwstenen', 'Toetsing'],
  balken: [['2026-10-01', '2026-12-31', 'Opdracht en rollen', 0], ['2027-01-01', '2027-03-31', 'Bronnen en afspraken', 0], ['2027-04-01', '2027-06-30', 'Concept-energiebeeld', 0], ['2027-10-01', '2027-12-31', 'Afronden', 0],
    ['2027-01-01', '2027-06-30', 'Cijfers per gemeente controleren en aanvullen', 1], ['2027-04-01', '2027-09-30', 'Met werkgroepen, energieclusters en bronhouders', 2]],
  momenten: [['2026-12-11', 'Handreiking definitief', 'Landelijk', true], ['2027-01-20', 'Basisset ETM en kaartlagen', 'Landelijk'], ['2027-02-15', 'Startinformatie raden en Staten', 'Bestuur'], ['2027-03-31', 'Plan van aanpak naar het LOE', 'Landelijk'],
    ['2027-06-20', 'Bijeenkomst raden en Staten', 'Bestuur'], ['2027-06-30', 'Concept naar het LOE', 'Landelijk'], ['2027-09-15', 'AOE en DOE', 'Bestuur'], ['2027-09-30', 'Ambtelijk energiebeeld', 'Landelijk'], ['2027-11-15', 'Eindinformatie raden en Staten', 'Bestuur']],
};

/** Rollen zonder namen: [wie, wat, grens]. */
export const ROLLEN = [
  ['Drents Overleg Energie (DOE)', 'Bestuurlijk opdrachtgever binnen de bestaande samenwerking. Bespreekt de opdracht bij de start, een wezenlijke afwijking als die optreedt, en het eindproduct.', 'Besluit niet over inzet, middelen of bevoegdheden van afzonderlijke deelnemers.'],
  ['Ambtelijk Overleg Energie (AOE)', 'Voorportaal van het DOE: toetst op inhoud, samenhang, uitvoerbaarheid en capaciteit.', 'Reguliere voortgang wordt kort en schriftelijk gedeeld.'],
  ['Provincie', 'Levert de projectleider, is penvoerder en geeft de opdracht voor ondersteuning met het ETM.', 'Gedeputeerde Staten besluiten afzonderlijk over provinciaal gebruik en beheer.'],
  ['Themaregisseur Energiesystemen (DEA)', 'Adviseert over de regionale samenwerking en ondersteunt de afstemming met gemeenten en de controle van uitgangspunten.', 'Geen zelfstandige projectsturing.'],
  ['Kernteam', 'Medewerkers van provincie, gemeenten en netbeheerders. Stelt de feitenbasis op en beoordeelt bronnen, datagaten, aannames en tussenproducten.', 'Neemt geen formele besluiten over beleid, inzet of middelen.'],
  ['Gemeenten', 'Controleren en vullen de cijfers over hun gebied aan en leveren lokale duiding.', 'Maken geen twaalf eigen energiebeelden; dat vraagt een aparte opdracht.'],
  ['Energieclusters A tot en met D', 'Leveren gebiedskennis, toetsen of het beeld klopt en signaleren verbanden tussen gemeenten en infrastructuur.', 'Adviseren het kernteam.'],
  ['Netbeheerders en andere bronhouders', 'Leveren en controleren de gegevens waarvan zij bronhouder zijn en bepalen wat openbaar mag.', 'Het energiebeeld zegt niets toe over aansluiting, transportcapaciteit of investeringen.'],
  ['Extern modelbureau', 'Technische ondersteuning: datagaten, beide scenario’s, exports en overdracht.', 'Maakt geen beleidskeuzes.'],
  ['Landelijk programma (LOE i.o.)', 'Levert de basisset voor het ETM en de kaartlagen, begeleiding en feedback op plan, concept en eindversie.', 'Bewaakt dat de twaalf energiebeelden optelbaar en vergelijkbaar zijn.'],
  ['Data en Monitoring DEA (deze site)', 'Brengt cijfers, kaarten en datagaten bij elkaar als voorbereiding.', 'Geen formele rol in het plan van aanpak; dit is een proef.'],
];

/** Wat de handreiking vraagt en hoe het concept-plan dat invult: [onderwerp, handreiking, plan, stand]. */
export const VERSCHIL = [
  ['Planning', 'Plan van aanpak in het eerste kwartaal van 2027, concept eind juni, ambtelijk energiebeeld eind september.', 'Concept in het tweede kwartaal, bespreking in AOE en DOE in het derde, eindproduct in het vierde.', 'keuze'],
  ['Werken met het ETM', 'Kies een van vier varianten, van één scenario per gemeente tot een opgeteld model per regio.', 'Eén provinciaal model met bouwstenen per gemeente. Welke variant dat is, staat er nog niet.', 'keuze'],
  ['Rollen', 'Projectleider, coördinatoren voor ETM, geodata en infrastructuur, en aanspreekpunten bij TenneT en Gasunie.', 'Projectleider en ETM-werkpakket zijn belegd. De coördinator infrastructuur en de aanspreekpunten nog niet.', 'aanvullen'],
  ['Gezamenlijke dataplek', 'Vanaf de start een digitale werkplek en kaartomgeving voor alle partners.', 'Data-afspraken volgen begin 2027. Welke omgeving en wie die beheert, staat er nog niet in.', 'aanvullen'],
  ['Netbeheerders', 'Belasting per hoogspanningsstation: huidige vraag, bekende plannen en prognose. Een concrete vraag werkt beter dan een brede uitvraag.', 'Tijd voor netinformatie, controle en publicatieniveau is geraamd; de concrete vraag nog niet.', 'aanvullen'],
  ['Resultaten uit het ETM', 'Een vaste set van negen indicatoren, voor beide scenario’s.', 'Twee scenario’s voor 2050 met basisjaar 2023; de set indicatoren staat er niet in.', 'aanvullen'],
  ['Energie-opgaven', 'Een lijst met beschrijving, op een kaart. Een sterkte-zwakteanalyse per gebied helpt.', 'Agenda met systeemvraagstukken, mismatches en onzekerheden, zonder prioritering.', 'past'],
  ['Bestuurlijke status', 'Vaststellen is niet nodig; bespreken bij de start en bij de oplevering wel.', 'Het DOE onderschrijft het als gezamenlijke feitenbasis.', 'past'],
  ['Openbaarheid', 'Het concept gaat vertrouwelijk naar het LOE; het bestuur bepaalt of en wanneer het openbaar wordt.', 'Wordt per bron vastgelegd; voor het eindproduct nog niet geregeld.', 'info'],
];

/** Kaartlagen uit bijlage 3 van de handreiking: [groep, laag, stand, toelichting, thema]. */
export const LAGEN = [
  ['Vraag', 'Woningen per buurt', 'site', 'Woningen, huishoudens en bouwjaren', 'wonen'],
  ['Vraag', 'Energiegebruik van woningen per buurt', 'site', 'Gas en stroom per woning; warmtelevering ontbreekt', 'wonen'],
  ['Vraag', 'Geplande woningbouw', 'site', 'Nationale Woningbouwkaart, 299 plannen; vertrouwelijke plannen ontbreken', 'wonen'],
  ['Vraag', 'Bedrijventerreinen', 'deels', '120 bestaande terreinen; nieuwe locaties ontbreken', 'werken'],
  ['Vraag', 'Losse industrie (cluster 6)', 'deels', 'Uitstoot van 11 grote installaties; energievraag en plannen ontbreken', 'werken'],
  ['Vraag', 'Glastuinbouw', 'site', 'Kassen met hun oppervlak (TOP10NL)', 'warmte'],
  ['Vraag', 'Laden van personenauto’s', 'site', '3.870 openbare laadpunten; laden thuis ontbreekt', 'vervoer'],
  ['Vraag', 'Laden van vracht- en bestelauto’s', 'deels', 'Waar voertuigen overnachten; plannen voor laadpleinen ontbreken', 'vervoer'],
  ['Vraag', 'Laden van bussen, walstroom', 'mist', '', 'vervoer'],
  ['Vraag', 'Vraag naar waterstof', 'deels', 'Projecten en voorkeurstracé; vraag per bedrijf ontbreekt', 'werken'],
  ['Aanbod', 'Wind', 'site', '122 windmolens met vermogen en ashoogte', 'opwek'],
  ['Aanbod', 'Zon op veld en op dak', 'deels', 'Vermogen per gemeente, parken uit OpenStreetMap; exacte ligging en vermogen per park opgevraagd', 'opwek'],
  ['Aanbod', 'Bodemenergie en geothermie', 'site', 'Potentie, geen vergunde systemen', 'warmte'],
  ['Aanbod', 'Rioolwaterzuiveringen en warmte uit water', 'deels', '12 zuiveringen en 168 gemalen; oppervlaktewater ontbreekt', 'warmte'],
  ['Aanbod', 'Restwarmte van bedrijven', 'mist', '', 'warmte'],
  ['Aanbod', 'Warmtenetten', 'deels', 'Vier buurten met stadswarmte en een initiatief; de tracés ontbreken', 'warmte'],
  ['Aanbod', 'Groen gas en waterstofproductie', 'deels', 'Potentie uit reststromen; invoedpunten ontbreken', 'warmte'],
  ['Aanbod', 'Mogelijke locaties voor kleine kerncentrales', 'mist', '', 'opwek'],
  ['Net en flexibiliteit', 'Stations, lijnen en voedingsgebieden', 'site', 'Capaciteit en wachtrij per voedingsgebied', 'net'],
  ['Net en flexibiliteit', 'Geplande stations en verbindingen', 'site', 'Projecten uit het pMIEK 2.0', 'net'],
  ['Net en flexibiliteit', 'Pockets van TenneT', 'deels', 'Indeling per gemeente uit het pMIEK 2.0; de indeling voor 2035 en 2045 is niet openbaar', 'net'],
  ['Net en flexibiliteit', 'Waterstofleidingen', 'site', 'Voorkeurstracé, indicatief', 'werken'],
  ['Net en flexibiliteit', 'Grote batterijen', 'mist', 'Het CBS geeft alleen een landelijk totaal', 'flex'],
  ['Achtergrond', 'Natuur', 'site', 'Natura 2000 en Natuurnetwerk Nederland', 'ruimte'],
  ['Achtergrond', 'Drinkwater en grondwaterbescherming', 'site', 'Grondwaterbeschermingsgebieden; geplande wingebieden ontbreken', 'ruimte'],
  ['Achtergrond', 'Landschap en cultuurhistorie', 'deels', 'Werelderfgoed, dorpsgezichten en archeologische rijksmonumenten; de aardkundige waarden van de provincie ontbreken', 'ruimte'],
  ['Achtergrond', 'Bodem', 'site', 'Veengrond uit de Bodemkaart', 'ruimte'],
  ['Cijfers', 'Negen indicatoren uit het ETM, twee scenario’s', 'loe', 'Voor het landelijke scenario staan ze al op deze site; de twee Drentse scenario’s volgen na de basisset', '#vooruit'],
];

/** Vragen uit de checklist gebiedsgerichte aanpak (bijlage 3 van het concept-plan), geschikt gemaakt voor één gebied. */
export const CHECK = [
  ['indeling', 'Is helder welke gebiedsindeling je gebruikt en waarom?'],
  ['basis', 'Liggen basisjaar, peildata, het perspectief 2050, definities en modelinstellingen vast?'],
  ['onderdelen', 'Zijn energievraag, warmte, opwek, opslag, omzetting, flexibiliteit, besparing en netknelpunten in beeld?'],
  ['ruimte', 'Zijn woningbouw, bedrijventerreinen, mobiliteit, landbouw, water en natuur meegenomen?'],
  ['samenloop', 'Is duidelijk waar ontwikkelingen samenkomen en waar afhankelijkheden of risico’s ontstaan?'],
  ['gemeente', 'Heeft de gemeente de lokale gegevens gecontroleerd en gaten aangevuld?'],
  ['cluster', 'Is met het energiecluster gekeken naar verbanden over de gemeentegrens?'],
  ['netbeheerder', 'Heeft de netbeheerder de onderdelen gecontroleerd waarvoor die bronhouder is?'],
  ['onzeker', 'Zijn verschillen, onzekerheden, datagaten en aannames zichtbaar?'],
  ['gebruik', 'Is vastgelegd hoe de uitkomsten als feitelijke input dienen, bijvoorbeeld voor energie-afspraken, het pMIEK en omgevingsvisies?'],
  ['besluit', 'Is duidelijk welke onderwerpen later een apart besluit vragen?'],
];
