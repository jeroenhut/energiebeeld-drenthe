# Energieprofielen Drenthe

Bouwstenen voor het Energiebeeld Drenthe. De site laat per gemeente, wijk en buurt zien hoeveel elektriciteit er wordt afgenomen en teruggeleverd en wanneer de pieken vallen. Daarnaast staan er netcapaciteit, ruimtelijke ontwikkelingen (woningbouw, bedrijventerreinen, laden logistiek, warmtebronnen), energie-opgaven en koppelkansen op, en de stand van het proces rond het energiebeeld. De indeling volgt de vijf elementen van de *Handreiking energiebeelden*: 1 Cijfers, 2 Ruimte, 3 Energie-infra, 4 Energie-opgaven en 5 Onderbouwing.

> **Prototype van de Drentse Energieaanpak.** De site is niet samen met de netbeheerders gemaakt en niet door hen gecontroleerd. Alle cijfers zijn indicatief en geven de stand op de peildatum. Er kunnen geen rechten aan worden ontleend. Gegevens uit het plan van aanpak Energiebeeld Drenthe zijn een concept: het plan is nog niet vastgesteld.

## Inhoud

- [Mappen en bestanden](#mappen-en-bestanden)
- [Bekijken en hosten](#bekijken-en-hosten)
- [Bijwerken met nieuwe data](#bijwerken-met-nieuwe-data)
- [Bronnen en rechten](#bronnen-en-rechten)
- [Verplichte bronvermelding en beperkingen](#verplichte-bronvermelding-en-beperkingen)
- [Eigen bewerkingen](#eigen-bewerkingen)
- [Licentie van deze repository](#licentie-van-deze-repository)

## Mappen en bestanden

| Pad | Inhoud | Gemaakt door |
|---|---|---|
| `index.html` | De hele website in één bestand: opmaak, JavaScript en eigen SVG-kaarten en -grafieken. Geen framework en geen bouwstap. | handwerk en patchscripts |
| `logo.png` | Logo van de Drentse Energieaanpak | |
| `.nojekyll` | Zorgt dat GitHub Pages de bestanden ongewijzigd serveert | |
| `data/data.json` | Jaarcijfers afname, teruglevering en pieken per gemeente, wijk en buurt | `bouw_website_data.py` |
| `data/geo.json` | Gemeente-, wijk- en buurtgrenzen, vereenvoudigd en geprojecteerd | `bouw_website_data.py` |
| `data/tijd/` | Kwartierdata per buurt per maand, gecomprimeerd, voor de Tijdlijn | `bouw_tijd_data.py` |
| `data/buurt/`, `data/kwartier/` | Buurtprofielen en kwartierreeksen per gemeente | `bouw_tijd_data.py` |
| `data/net.json` | Capaciteitskaart per buurt, wijk, gemeente en voedingsgebied, TenneT-netkaart en het schematische 110 kV-net | `bouw_net_data.py`, `net110.py` |
| `data/verrijking.json` | Aansluitingen, opwek en verbruik klein- en grootverbruik per gebied | `bouw_net_data.py` |
| `data/stroom.json` | Netto belasting per voedingsgebied per uur | `bouw_net_data.py` |
| `data/kansen.json` | Piekduur, batterij, aftoppen en energiehub-scan | `bouw_kansen.py` |
| `data/ibis.json` | Bedrijventerreinen | `bouw_ibis.py` |
| `data/woningbouw.json` | Woningbouwplannen, gekoppeld aan buurten | `bouw_woningbouw.py` |
| `data/warmte.json` | Warmtepotentie: WKO-raster 250 m, diepe geothermie, biogas en biomassa | `bouw_warmte.py` |
| `data/logistiek.json` | Bedrijfsvoertuigen per buurt, distributiecentra, snelladers, hoofdwegen | `bouw_logistiek.py` |
| `data/energiebeeld.json` | Projecten energie-infrastructuur, tracé waterstofnetwerk, energieclusters, mijlpalen | `bouw_energiebeeld.py` |
| `data/opwek.json` | RES-projecten, voortgang RES, biogaspotentie, pMIEK-pockets per gemeente | `bouw_opwek.py`, `pmiek_pockets.py` |
| `data/topo.json` | Zonneparken, windparken, centrales en transformatorstations | `bouw_topo.py` |
| `data/etm.json` | ETM-cijfers per gebied en scenario: vraag per sector en drager, elektriciteitsproductie, import, residuele last per dag | `bouw_etm.py` (via GitHub Actions) |
| `data/koppel.json` | Koppelkansen per buurt, energiestromen tussen buurten, energiehub-score per bedrijventerrein | `bouw_koppel.py` |
| `scripts/` | De bouwscripts (Python); `etm_scenarios.json` bepaalt welke ETM-scenario's worden opgehaald | |
| `.github/workflows/etm.yml` | Workflow die de ETM-cijfers ophaalt en `data/etm.json` vastlegt | |
| `scripts/patch/` | Patchscripts waarmee onderdelen aan `index.html` zijn toegevoegd | |

Alle bestanden gebruiken dezelfde sleutels. Een buurt is `gemeente|wijk|buurt` (zoals in `data.json`), een voedingsgebied is de id van de Capaciteitskaart (bijvoorbeeld `ZYV`). Nieuwe bronnen kunnen in een eigen bestand in `data/` met die sleutels.

## Bekijken en hosten

De site is statisch: `index.html` plus de map `data/`. Er is geen database of serversoftware nodig.

- **GitHub Pages**: Settings, Pages, *Deploy from a branch*, branch `main`, map `/ (root)`. De site staat daarna op `https://jeroenhut.github.io/energiebeeld-drenthe/`.
- **Andere hosting**: zet de hele map op een webserver of statische hosting.
- **Lokaal**: dubbelklikken op `index.html` werkt niet, omdat browsers lokale databestanden blokkeren. Start in deze map `python -m http.server` en open `http://localhost:8000`.

## Bijwerken met nieuwe data

De ruwe brondata staat niet in deze repository (te groot, en niet alles mag openbaar). De scripts lezen hun invoer uit de map waarin je ze draait of uit de bestanden die je meegeeft, en schrijven naar `data/` in deze repository. Een ander uitvoerpad kan als laatste argument.

Benodigd: Python 3.10 of nieuwer met `pip install duckdb pandas numpy shapely openpyxl geopandas pyogrio pyproj`.

Draai de scripts in deze volgorde:

1. **Energiegebiedsprofielen voorbereiden**: `filter_drenthe.py`, `wijkanalyse.py` en `risico.py`. Deze voorbewerking staat niet in de repository; de invoer is de download van de Energiegebiedsprofielen.
2. `python scripts/bouw_website_data.py` maakt `data.json` en `geo.json`.
3. `python scripts/bouw_tijd_data.py` maakt `tijd/`, `buurt/` en `kwartier/` (draaien in de map met `drenthe.parquet` en `tijd_kw.npy`).
4. `python scripts/bouw_net_data.py` maakt `net.json`, `verrijking.json` en `stroom.json`. Invoer in de map `netcapaciteit/`: de CSV-export van de Capaciteitskaart, `pc6_centroid_2024.csv`, de lijnen uit de TenneT-netkaart, de Enexis-bestanden en de grootverbruikprofielen.
5. `python scripts/net110.py data/net.json` voegt het schematische 110 kV-net toe.
6. `python scripts/bouw_kansen.py` maakt `kansen.json`.
7. `python scripts/bouw_ibis.py <ibis.gpkg> data/ibis.json` maakt `ibis.json`.
8. `python scripts/bouw_woningbouw.py <planniveau.xlsx> <projecten-shapes.geojson>` maakt `woningbouw.json`. Plannen zonder plangrens worden op naam aan een buurt of wijk gekoppeld, anders aan de gemeente.
9. `python scripts/bouw_warmte.py <bodemenergieopslag.gpkg> <omgevingswarmte.gpkg> <reststromen.gpkg>` maakt `warmte.json`.
10. `python scripts/bouw_logistiek.py <rustplaatsen_deel1.xlsx> <rustplaatsen_deel2.xlsx> <dc.gpkg> <Truckparking.xml> <charging.geojson.gz> <DF1_5_major_road_source.gpkg> <omgevingswarmte.gpkg>` maakt `logistiek.json`. De buurtlaag 2014 uit `omgevingswarmte.gpkg` koppelt CBS-buurtcodes 2024 aan de buurten van 2025.
11. `python scripts/bouw_energiebeeld.py <wndo_trace_wgs84.json>` maakt `energiebeeld.json`. De projecten en mijlpalen staan in het script zelf. Het tracé is gedigitaliseerd uit de overzichtskaart van het voorkeursalternatief.
12. `python scripts/bouw_opwek.py <RES_projecten.xlsx> <reststromen.gpkg>` maakt `opwek.json`, met de pocketindeling van het pMIEK 2.0 per gemeente (`pmiek_pockets.py`). De RES-download heeft geen coördinaten, dus projecten zijn op naam aan dorp, buurt of wijk gekoppeld (tabel `HAND` in het script). Zodra er geodata van de RES-projecten is, vervangt die deze koppeling.
13. `python scripts/bouw_topo.py <EnergieTopo.json>` maakt `topo.json` (na stap 12).
14. `python scripts/bouw_koppel.py` maakt `koppel.json`. Dit script leest bijna alle andere bestanden, dus draai het als laatste.
15. **ETM-cijfers**: start op GitHub *Actions*, *ETM-cijfers ophalen*, *Run workflow* (draait ook elke eerste van de maand). Het script `bouw_etm.py` haalt via de ETM-API de cijfers op voor de gebieden en scenario's in `scripts/etm_scenarios.json` en legt `data/etm.json` vast. Vul daar de scenario-id's in zodra de ETM-basisset van het LOE er is; zonder id gebruikt het script de startsituatie van het ETM. Lokaal kan ook: `python scripts/bouw_etm.py`.
16. Verhoog `VER` in `index.html` (bijvoorbeeld `20270115a`), zodat browsers de nieuwe bestanden ophalen in plaats van de oude uit hun cache.

### Pagina's aanpassen

`index.html` is de bron. Pas die direct aan. De patchscripts in `scripts/patch/` laten zien hoe onderdelen zijn toegevoegd en zijn al verwerkt; je hoeft ze niet opnieuw te draaien. De scripts in `scripts/patch/energiebeeld/` kunnen veilig opnieuw draaien (`python apply6.py ../../../index.html`), in de volgorde `apply2` tot en met `apply6`.

Nieuwe regels voor de pagina *Wijzigingen* gaan in de lijst `LOG` in `scripts/patch/energiebeeld/apply5.py`; draai dat script daarna op `index.html`.

## Bronnen en rechten

Per bron: waar de data vandaan komt, in welk bestand hij terechtkomt en onder welke voorwaarden hij gebruikt mag worden. De licenties zijn gecontroleerd op data.overheid.nl, PDOK en de sites van de bronhouders (december 2026). Waar een bron geen licentie noemt, staat dat er zo bij. Controleer bij een nieuwe versie van een bron of de voorwaarden nog gelden.

### Energiedata en netten

| Bron | Wat | Bestand | Peildatum | Licentie en voorwaarden |
|---|---|---|---|---|
| Energiegebiedsprofielen, gezamenlijke regionale netbeheerders (Energie Dataportaal) | Afname en teruglevering per kwartier per gebied | `data.json`, `tijd/`, `buurt/`, `kwartier/`, `stroom.json` | 1 okt 2025 tot en met 30 sep 2026 | Open data onder de gebruiksvoorwaarden van het Energie Dataportaal. Verplichte bronvermelding (zie hieronder). Geen links naar het portaal of naar sites van netbeheerders zonder schriftelijke toestemming. De netbeheerders behouden hun databankenrecht. |
| Energiegebiedsprofielen Grootverbruik (netbeheerders, gepubliceerd met VNG) | Profielen grootverbruik per gebied | `verrijking.json` | mei 2025 tot en met apr 2026 | Zelfde voorwaarden als de Energiegebiedsprofielen |
| Enexis Netbeheer, open data (verbruiksdata en assetdata) | Aansluitingen, opwek en kleinverbruik per postcode; middenspanningsstations | `verrijking.json`, `net.json` | verbruik 2025 (stand 1 jan 2026), opwek 1 jul 2026 | **CC0 1.0** (data.overheid.nl). Bronvermelding wel zo netjes. |
| Capaciteitskaart elektriciteitsnet (netbeheerders via Netbeheer Nederland) | Beschikbare transportcapaciteit afname en invoeding per voedingsgebied | `net.json` | export 30 nov 2026 | Geen licentie vermeld. Openbaar ter informatie, indicatief en een momentopname. Alleen met bronvermelding. |
| TenneT, netkaart en congestieonderzoeken | Hoogspanningsnet en congestiegebieden | `net.json` | 2026 | Geen licentie vermeld. Openbaar ter informatie. De lijnen zijn overgetrokken uit de netkaart. |
| **Netschema 110 kV Groningen–Drenthe** (14-10-2024) | Schematisch 110 kV-net met stations | `net.json` (`tk.s110`), `net110.py` | 14-10-2024 | **Niet openbaar.** Aangeleverd voor intern gebruik. Zie [Beperkingen](#verplichte-bronvermelding-en-beperkingen). |

### Ruimte, warmte en mobiliteit

| Bron | Wat | Bestand | Peildatum | Licentie en voorwaarden |
|---|---|---|---|---|
| CBS en Kadaster, Wijk- en Buurtkaart 2025 (via PDOK) | Gemeente-, wijk- en buurtgrenzen, huishoudens | `geo.json`, `data.json` | 2025 | **CC BY 4.0**. Bronvermelding: CBS, Kadaster. |
| CBS, postcode-6 centroïden 2024 | Koppeling postcode aan buurt | `net.json`, `verrijking.json` | 2024 | **CC BY 4.0** (CBS) |
| IBIS Bedrijventerreinen (Interprovinciaal Overleg) | Ligging en kenmerken bedrijventerreinen | `ibis.json` | 2024 | **CC0 1.0** (data.overheid.nl) |
| Nationale Woningbouwkaart (Landelijke Monitor Voortgang Woningbouw, ABF Research, in opdracht van BZK) | Woningbouwplannen op planniveau met plangrenzen | `woningbouw.json` | voorjaar 2026 | Geen licentie vermeld. Alleen openbare plannen; vertrouwelijke plannen ontbreken. Momentopname, geen rechten aan te ontlenen. Bronvermelding: Nationale Woningbouwkaart. |
| RVO, Potentiekaarten (WarmteAtlas Nederland) via PDOK: omgevingswarmte, bodemenergie, reststromen | WKO-potentie, diepe geothermie, biogas en biomassa | `warmte.json`, `opwek.json` | rond 2014 (gebiedsindeling 2014) | Openbaar, op PDOK aangeduid als *Public Domain Mark 1.0*. Indicatief; RVO aanvaardt geen aansprakelijkheid. |
| Kadaster, BRT TOP10NL (EnergieTopo) | Zonneparken, windparken, centrales, transformatorstations | `topo.json` | 2016 tot 2022 | **CC BY 4.0**. Bronvermelding: Kadaster. |
| CBS, Rustplaatsen bedrijfsvoertuigen 2024 (maatwerk voor IenW, met ElaadNL) | Vracht- en bestelauto's van bedrijven per buurt | `logistiek.json` | 2024 (km en verbruik 2023) | **CC BY 4.0** (CBS). Bronvermelding: CBS. |
| TU Delft, Dutch Distribution Centres 2021 (4TU.ResearchData) | Distributiecentra | `logistiek.json` | 2021 | **CC BY-SA 4.0**. Bronvermelding verplicht, en een bewerking moet onder dezelfde licentie worden gedeeld. |
| NDW, open data (laadpunten en truckparkings) | Snelladers vanaf 50 kW, truckparkings | `logistiek.json` | 10 dec 2026 | Open data van NDW. Licentie niet op de site vermeld; gebruik met bronvermelding: NDW. |
| Ministerie van IenW, geluidbron hoofdwegen 2023 (via PDOK) | Hoofdwegen met intensiteit | `logistiek.json` | 2023 | Open data via PDOK. Bronvermelding: IenW. |
| ElaadNL, Outlook Logistiek 2025 | Kentallen laadvraag logistiek (2030, middenscenario) | `logistiek.json`, in het script | 2025 | Publicatie. Alleen kentallen overgenomen, met bronvermelding. |

### Energie Transitie Model

| Bron | Wat | Bestand | Peildatum | Licentie en voorwaarden |
|---|---|---|---|---|
| Energie Transitie Model, Quintel Intelligence ([energytransitionmodel.com](https://energytransitionmodel.com/), [API](https://docs.energytransitionmodel.com/api/intro)) | Uitkomsten van ETM-scenario's per gebied: vraag, aanbod, import, residuele last | `etm.json` | datum van ophalen, in het bestand | Het ETM is open source (MIT); de definities van de cijfers staan in [quintel/etsource](https://github.com/quintel/etsource) en de regionale datasets in [quintel/etlocal](https://github.com/quintel/etlocal), beide onder de MIT-licentie. Bronvermelding: Energie Transitie Model (Quintel). De scenario's zelf zijn van wie ze maakt. |

### Beleid, plannen en proces

Uit deze documenten zijn feiten en kentallen overgenomen en samengevat. De documenten zelf staan niet in de repository.

| Bron | Wat | Bestand | Status |
|---|---|---|---|
| Provincie Drenthe, pMIEK 2.0 (2025) en uitvoeringsagenda | Projecten energie-infrastructuur, energieclusters, pocketstructuur per gemeente (figuur 5) | `energiebeeld.json` (in `bouw_energiebeeld.py`), `opwek.json` (in `pmiek_pockets.py`) | Openbaar |
| Provincie Drenthe, uitvraag pMIEK 3.0 | Opzet van de uitvraag per CBS-buurt | `index.html` | Opzet |
| Ministerie van KGG, Waterstofnetwerk Drenthe Overijssel | Voorkeursalternatief (2025), ontwerp-projectbesluit (2026); tracé gedigitaliseerd | `energiebeeld.json` | Openbaar |
| RES Drenthe, projectenlijst (december 2025) | Opwekprojecten zon en wind met fase | `opwek.json` | Openbaar. Projecten in voortraject of vergunningaanvraag zijn volgens het Begrippenkader RES niet openbaar en staan alleen opgeteld per gemeente op de site. Uitzondering met akkoord: Zonneroute A37. |
| NP RES, Begrippenkader RES (januari 2026) | Definities van projectfasen | `bouw_opwek.py` | Openbaar |
| Nationaal Plan Energiesysteem, actualisatie 2026; Nota Ruimte (november 2026); Kamerbrief voortgang aanpak netcongestie | Beleidskaders | `index.html` | Openbaar |
| LOE i.o., Handreiking energiebeelden (december 2026) | Processtappen, vijf elementen, rollen, GEO-lagen | `index.html` (pagina Proces) | Openbaar |
| Plan van aanpak Energiebeeld Drenthe (oktober 2026) | Planning en rollen, zonder namen, uren en bedragen | `index.html` (pagina Proces) | **Concept, niet vastgesteld** |
| Concept-programmakader Drentse Energieaanpak 2027–2030 | Samenhang met het programma | `index.html` | **Concept** |

## Verplichte bronvermelding en beperkingen

**Energiegebiedsprofielen.** Deze tekst moet bij de data staan (staat in de voettekst en op de pagina *Over de data*):

> Gezamenlijke netbeheerders 2026. De gezamenlijke regionale netbeheerders behouden hun intellectuele eigendomsrechten (zoals het databankenrecht).

De gebruiksvoorwaarden van het Energie Dataportaal staan geen links naar het portaal of naar sites van netbeheerders toe zonder schriftelijke toestemming. Voeg die dus niet toe.

**CC BY 4.0** (CBS, Kadaster): noem de bron bij de kaart of tabel. **CC BY-SA 4.0** (TU Delft): noem de bron, en de bewerkte distributiecentra in `data/logistiek.json` vallen onder dezelfde licentie.

**Niet openbare en onduidelijke bronnen.** Deze repository is openbaar. Eén onderdeel is afgeleid van een bron die niet openbaar is: het schematische 110 kV-net in `data/net.json` (`tk.s110`) en in `scripts/net110.py`, op basis van het netschema 110 kV Groningen–Drenthe (14-10-2024). Vraag de bronhouder om toestemming, of haal het uit de data en de geschiedenis.

De aangeleverde deelnetten (netgrenzen 2025, 2035 en 2045 op PC6-niveau) zijn op 17 december 2026 uit de site en uit de geschiedenis van deze repository gehaald. In plaats daarvan staat de openbare pocketindeling per gemeente uit het pMIEK 2.0 op de kaart.

## Eigen bewerkingen

De Drentse Energieaanpak heeft de brondata bewerkt: gefilterd op Drenthe, gekoppeld aan CBS-buurten 2025, opgeteld, vereenvoudigd en omgerekend naar kaartcoördinaten. Afgeleide indicatoren zijn eigen werk en verkennend: omkeerfactor, pieken per huishouden, netsignaal woningbouw (aanname 1, 2 of 3 kW per woning), kansen per buurt, koppelkansen, energiestromen tussen buurten en de energiehub-score. De methode staat in de scripts en op de pagina *Over de data*.

## Licentie van deze repository

De code (`index.html` en `scripts/`) valt onder de **European Union Public Licence 1.2** (EUPL-1.2), zie [`LICENSE`](LICENSE). Je mag de code vrij gebruiken, aanpassen en verspreiden. Een aangepaste versie die je verspreidt, valt onder dezelfde of een verenigbare licentie.

© 2026 Drentse Energieaanpak

De EUPL geldt niet voor de data in `data/` en ook niet voor het logo. Voor de data gelden de voorwaarden van de bronnen hierboven.
