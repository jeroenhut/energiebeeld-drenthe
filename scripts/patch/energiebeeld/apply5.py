"""Pagina Wijzigingen (#wijzigingen, onder Over de data). Gebruik: py apply5.py index.html  (veilig om opnieuw te draaien)
Nieuwe regels bovenaan LOG toevoegen bij elke publicatie."""
import sys,html
p=sys.argv[1];s=open(p,encoding='utf-8').read()
LOG=[
 ('17 december 2026',[
  ('11:45','Gewijzigd','Kaartlaag Deelnet vervangen door de pocketindeling van het pMIEK 2.0 per gemeente (Pocket A tot en met D). De aangeleverde netgrenzen per jaar zijn niet openbaar en staan niet meer op de site.'),
  ('11:30','Nieuw','Pagina ETM-scenario’s (onder 1 Cijfers): vraag per sector en energiedrager, elektriciteitsproductie per bron, residuele last per dag en besparing uit het Energie Transitie Model, per gebied en scenario, naast de gemeten afname. De cijfers worden opgehaald met een GitHub-workflow; tot de ETM-basisset van het LOE er is, toont de pagina de startsituatie van het ETM.'),
  ('09:50','Gewijzigd','De site staat op GitHub (jeroenhut/energiebeeld-drenthe). Eén README met per bron de herkomst, het databestand, de peildatum en de licentie. Code onder EUPL-1.2.')]),
 ('15 december 2026',[
  ('16:20','Nieuw','Pagina Proces en planning: waar het Energiebeeld Drenthe staat (stap 1 van 5), planning 2026–2027 naast de LOE-momenten, wie wat doet, wat de definitieve handreiking vraagt ten opzichte van het concept-plan van aanpak, en welke kaartlagen uit de handreiking nog ontbreken.'),
  ('16:20','Gewijzigd','Navigatie ingedeeld naar de vijf elementen van het energiebeeld uit de handreiking: Cijfers, Ruimte, Energie-infra, Energie-opgaven en Onderbouwing. Elke pagina toont bij welk element hij hoort. Warmtebronnen staat nu onder Ruimte, de Energiebeeld-kaart onder Energie-opgaven.'),
  ('16:20','Gewijzigd','Overzicht laat zien waar het energiebeeld staat. Statuslabels beter leesbaar.')]),
 ('10 december 2026',[
  ('22:35','Nieuw','Pagina Wijzigingen (deze pagina), onder Over de data.'),
  ('22:30','Gewijzigd','Energiebeeld-kaart: lokaal delen per station als ring (groen = overschot dat samenvalt met vraag in een andere buurt onder hetzelfde station, oranje = blijft over). De lijnen tussen buurten zijn weg; klik op een buurt om de buurten te zien die haar overschot kunnen gebruiken.'),
  ('22:20','Verbeterd','Iconen in volledig scherm op de juiste grootte. De inhoudsopgave springt niet meer achter het menu. Gebiedsprofiel heeft nu ook een inhoudsopgave, die meeverandert met het gekozen gebied.'),
  ('21:22','Nieuw','Energiebeeld-kaart met iconen (zon, wind, stations, bedrijven, laden, woningbouw, waterstof, warmte) en zoomniveaus: op Drenthe-niveau alleen de belangrijkste kansen en projecten, meer bij inzoomen. Volledig-scherm-modus met alle lagen.'),
  ('21:22','Nieuw','Inhoudsopgave per pagina (rechts op brede schermen, anders via een knop rechtsonder).'),
  ('21:22','Gewijzigd','Overzicht opent met het energiebeeld: vijf bouwstenen, kerncijfers en wat er nog ontbreekt.'),
  ('21:22','Nieuw','Achtergrond Biogas uit GFT (GJ per hectare per jaar). Laag zonneparken, windparken, centrales en trafostations uit TOP10NL (EnergieTopo); 7 RES-projecten staan nu op hun TOP10NL-locatie. Lijst met ontbrekende data voor het energiebeeld.'),
  ('18:40','Nieuw','Koppelkansen per buurt (stroom delen, overschot opnemen, opslag, laden op zonnestroom, netbewust bouwen, WKO, waterstof, zon in de pijplijn) en een energiehub-score per bedrijventerrein, op basis van de kwartierprofielen.'),
  ('18:40','Nieuw','Meerjarenplanning: netverzwaringen TenneT en regionale netbeheerders, netruimte, pMIEK, waterstof, woningbouw en beleid op één tijdlijn.'),
  ('18:40','Verbeterd','Energiebeeld-kaart per gemeente te kiezen; Zonneroute A37 op de kaart; keuzelijst Kleur op (Kaart) ingedeeld in categorieën.'),
  ('17:33','Nieuw','Energiebeeld-kaart met alles over elkaar: achtergronden (energiecluster, afname, teruglevering, deelnet, opwek, biogas) en lagen (pMIEK, waterstof, RES, woningbouw, bedrijventerreinen, logistiek, stations, deelnetgrenzen).'),
  ('17:33','Nieuw','Opwek RES uit de projectenlijst (december 2025) volgens het Begrippenkader RES; voortraject en vergunningaanvraag alleen opgeteld. Deelnetten 2025, 2035 en 2045. Biogaspotentie naast het gasverbruik (Warmtebronnen). Startlijst pMIEK 3.0.'),
  ('17:33','Nieuw','Beleidskaders (NPE 2026, Nota Ruimte, netcongestie) op de themapagina’s.'),
  ('16:58','Nieuw','Pagina Energiebeeld en gebiedsuitwerking: projecten pMIEK 2.0 en waterstofnetwerk Drenthe Overijssel, gebiedsuitwerking per energiecluster, mijlpalen en de vijf elementen uit de handreiking.'),
  ('16:41','Nieuw','Pagina Laden logistiek (CBS rustplaatsen bedrijfsvoertuigen, distributiecentra, snelladers, hoofdwegen). Kansen per buurt op Oplossingen per gebied. Gebiedsprofiel uitgebreid met warmte, laden, ruimtelijke ontwikkeling en kansen.'),
  ('16:17','Nieuw','Pagina Warmtebronnen (RVO WarmteAtlas): open en gesloten WKO, geothermie, biogas en biomassa.')]),
 ('9 december 2026',[
  ('11:40','Verbeterd','Vergelijken ook op buurtniveau.'),
  ('11:24','Verbeterd','Kaartlagen als knoppen in plaats van losse vinkjes; vormgeving van vinkjes en hoeken.'),
  ('10:59','Gewijzigd','Navigatie in thema’s met submenu (Energieprofielen, Het net, Oplossingen, Ruimtelijke ontwikkeling). Schema en kaarten per netniveau samengevoegd.')]),
 ('7 december 2026',[
  ('14:58','Nieuw','Pagina Woningbouw (Nationale Woningbouwkaart, voorjaar 2026) met netsignaal per plan; kaartlaag woningbouwplannen. Eerste versie op de testpagina.')]),
 ('Vóór 7 december 2026',[
  ('','Nieuw','Eerste versie: Overzicht, Kaart, Tijdlijn, Gebiedsprofiel, Pieken, Vergelijken, Opbouw van het net, Netcapaciteit, Oplossingen per gebied, Rekenhulp, Bedrijventerreinen en Over de data. De exacte data van deze eerste versie staan niet in dit project.')])]
C={'Nieuw':'#2a7f62','Gewijzigd':'#1c7ed6','Verbeterd':'#7048e8'}
body=''.join(f'<h2 style="margin-top:28px">{html.escape(d)}</h2><div class="scroll"><table class="stack" style="margin-top:8px"><tbody>'+''.join(f'<tr><td class="l sm" style="width:64px;white-space:nowrap">{t}</td><td class="l" style="width:96px"><span class="chip" style="background:{C[k]};color:#fff">{k}</span></td><td class="l">{html.escape(x)}</td></tr>' for t,k,x in rows)+'</tbody></table></div>' for d,rows in LOG)
sec=f'''<!-- WIJZIGINGEN -->
<section class="view" id="v-wijzigingen" hidden>
  <div class="band"><div class="wrap">
    <h1 style="font-size:clamp(26px,3.2vw,40px)">Wijzigingen</h1>
    <p class="lead">Wat er wanneer is toegevoegd of veranderd. Tijden zijn de momenten waarop de testversie is bijgewerkt (Nederlandse tijd). De peildata van de bronnen staan bij Over de data.</p>
    {body}
  </div></div>
</section>
<!-- /WIJZIGINGEN -->
'''
if '<!-- WIJZIGINGEN -->' in s:
    a=s.index('<!-- WIJZIGINGEN -->');b=s.index('<!-- /WIJZIGINGEN -->')+len('<!-- /WIJZIGINGEN -->\n');s=s[:a]+sec+s[b:]
else:
    i=s.index('<section class="view" id="v-over"');j=s.index('</section>',i)+len('</section>\n');s=s[:j]+sec+s[j:]
s=s.replace("['Over de data',[['over','Over de data']]]","['Over de data',[['over','Over de data'],['wijzigingen','Wijzigingen']]]")
open(p,'w',encoding='utf-8').write(s);print('apply5 ok')
