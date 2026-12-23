/** Wat er per datum aan de site is veranderd, nieuwste eerst. Een regel is [soort, tekst]; soort is nieuw, gewijzigd of verbeterd. */
export const WIJZIGINGEN = [
  { datum: '2026-12-17', regels: [
    ['gewijzigd', 'Kaartlaag Deelnet vervangen door de pocketindeling van het pMIEK 2.0 per gemeente (Pocket A tot en met D). De aangeleverde netgrenzen per jaar zijn niet openbaar en staan niet meer op de site.'],
    ['nieuw', 'Pagina ETM-scenario’s (onder 1 Cijfers): vraag per sector en energiedrager, elektriciteitsproductie per bron, residuele last per dag en besparing uit het Energie Transitie Model, per gebied en scenario, naast de gemeten afname. De cijfers worden opgehaald met een GitHub-workflow; tot de ETM-basisset van het LOE er is, toont de pagina de startsituatie van het ETM.'],
    ['gewijzigd', 'De site staat op GitHub (jeroenhut/energiebeeld-drenthe). Eén README met per bron de herkomst, het databestand, de peildatum en de licentie. Code onder EUPL-1.2.'],
  ] },
  { datum: '2026-12-15', regels: [
    ['nieuw', 'Pagina Proces en planning: waar het Energiebeeld Drenthe staat (stap 1 van 5), planning 2026–2027 naast de LOE-momenten, wie wat doet, wat de definitieve handreiking vraagt ten opzichte van het concept-plan van aanpak, en welke kaartlagen uit de handreiking nog ontbreken.'],
    ['gewijzigd', 'Navigatie ingedeeld naar de vijf elementen van het energiebeeld uit de handreiking: Cijfers, Ruimte, Energie-infra, Energie-opgaven en Onderbouwing. Elke pagina toont bij welk element hij hoort. Warmtebronnen staat nu onder Ruimte, de Energiebeeld-kaart onder Energie-opgaven.'],
    ['gewijzigd', 'Overzicht laat zien waar het energiebeeld staat. Statuslabels beter leesbaar.'],
  ] },
  { datum: '2026-12-10', regels: [
    ['nieuw', 'Pagina Wijzigingen (deze pagina), onder Over de data.'],
    ['gewijzigd', 'Energiebeeld-kaart: lokaal delen per station als ring (groen = overschot dat samenvalt met vraag in een andere buurt onder hetzelfde station, oranje = blijft over). De lijnen tussen buurten zijn weg; klik op een buurt om de buurten te zien die haar overschot kunnen gebruiken.'],
    ['verbeterd', 'Iconen in volledig scherm op de juiste grootte. De inhoudsopgave springt niet meer achter het menu. Gebiedsprofiel heeft nu ook een inhoudsopgave, die meeverandert met het gekozen gebied.'],
    ['nieuw', 'Energiebeeld-kaart met iconen (zon, wind, stations, bedrijven, laden, woningbouw, waterstof, warmte) en zoomniveaus: op Drenthe-niveau alleen de belangrijkste kansen en projecten, meer bij inzoomen. Volledig-scherm-modus met alle lagen.'],
    ['nieuw', 'Inhoudsopgave per pagina (rechts op brede schermen, anders via een knop rechtsonder).'],
    ['gewijzigd', 'Overzicht opent met het energiebeeld: vijf bouwstenen, kerncijfers en wat er nog ontbreekt.'],
    ['nieuw', 'Achtergrond Biogas uit GFT (GJ per hectare per jaar). Laag zonneparken, windparken, centrales en trafostations uit TOP10NL (EnergieTopo); 7 RES-projecten staan nu op hun TOP10NL-locatie. Lijst met ontbrekende data voor het energiebeeld.'],
    ['nieuw', 'Koppelkansen per buurt (stroom delen, overschot opnemen, opslag, laden op zonnestroom, netbewust bouwen, WKO, waterstof, zon in de pijplijn) en een energiehub-score per bedrijventerrein, op basis van de kwartierprofielen.'],
    ['nieuw', 'Meerjarenplanning: netverzwaringen TenneT en regionale netbeheerders, netruimte, pMIEK, waterstof, woningbouw en beleid op één tijdlijn.'],
    ['verbeterd', 'Energiebeeld-kaart per gemeente te kiezen; Zonneroute A37 op de kaart; keuzelijst Kleur op (Kaart) ingedeeld in categorieën.'],
    ['nieuw', 'Energiebeeld-kaart met alles over elkaar: achtergronden (energiecluster, afname, teruglevering, deelnet, opwek, biogas) en lagen (pMIEK, waterstof, RES, woningbouw, bedrijventerreinen, logistiek, stations, deelnetgrenzen).'],
    ['nieuw', 'Opwek RES uit de projectenlijst (december 2025) volgens het Begrippenkader RES; voortraject en vergunningaanvraag alleen opgeteld. Deelnetten 2025, 2035 en 2045. Biogaspotentie naast het gasverbruik (Warmtebronnen). Startlijst pMIEK 3.0.'],
    ['nieuw', 'Beleidskaders (NPE 2026, Nota Ruimte, netcongestie) op de themapagina’s.'],
    ['nieuw', 'Pagina Energiebeeld en gebiedsuitwerking: projecten pMIEK 2.0 en waterstofnetwerk Drenthe Overijssel, gebiedsuitwerking per energiecluster, mijlpalen en de vijf elementen uit de handreiking.'],
    ['nieuw', 'Pagina Laden logistiek (CBS rustplaatsen bedrijfsvoertuigen, distributiecentra, snelladers, hoofdwegen). Kansen per buurt op Oplossingen per gebied. Gebiedsprofiel uitgebreid met warmte, laden, ruimtelijke ontwikkeling en kansen.'],
    ['nieuw', 'Pagina Warmtebronnen (RVO WarmteAtlas): open en gesloten WKO, geothermie, biogas en biomassa.'],
  ] },
  { datum: '2026-12-09', regels: [
    ['verbeterd', 'Vergelijken ook op buurtniveau.'],
    ['verbeterd', 'Kaartlagen als knoppen in plaats van losse vinkjes; vormgeving van vinkjes en hoeken.'],
    ['gewijzigd', 'Navigatie in thema’s met submenu (Energieprofielen, Het net, Oplossingen, Ruimtelijke ontwikkeling). Schema en kaarten per netniveau samengevoegd.'],
  ] },
  { datum: '2026-12-07', regels: [
    ['nieuw', 'Pagina Woningbouw (Nationale Woningbouwkaart, voorjaar 2026) met netsignaal per plan; kaartlaag woningbouwplannen. Eerste versie op de testpagina.'],
  ] },
  { naam: 'Vóór 7 december 2026', regels: [
    ['nieuw', 'Eerste versie: Overzicht, Kaart, Tijdlijn, Gebiedsprofiel, Pieken, Vergelijken, Opbouw van het net, Netcapaciteit, Oplossingen per gebied, Rekenhulp, Bedrijventerreinen en Over de data. De exacte data van deze eerste versie staan niet in dit project.'],
  ] },
];
