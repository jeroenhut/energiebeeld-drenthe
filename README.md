# Energiebeeld Drenthe

Een website die laat zien waar energie in Drenthe wordt gebruikt en opgewekt, waar het elektriciteitsnet vol zit en wat eraan komt: van de hele provincie tot een buurt. De site is een hulpmiddel bij het maken van het energiebeeld en de gebiedsuitwerkingen daarna.

> **Proef van de Drentse Energieaanpak.** De site is niet samen met de netbeheerders gemaakt en niet door hen gecontroleerd. De cijfers zijn indicatief en gelden voor de peildatum. Er kunnen geen rechten aan worden ontleend. Wat uit het plan van aanpak voor het energiebeeld komt, is een concept: dat plan is nog niet vastgesteld.

- [Hoe de site is opgebouwd](#hoe-de-site-is-opgebouwd)
- [Bekijken en hosten](#bekijken-en-hosten)
- [Iets aanpassen](#iets-aanpassen)
- [Nieuwe data](#nieuwe-data)
- [Controles](#controles)
- [Bronnen en voorwaarden](#bronnen-en-voorwaarden)
- [Verplichte bronvermelding en beperkingen](#verplichte-bronvermelding-en-beperkingen)
- [Licentie](#licentie)

## Hoe de site is opgebouwd

De bezoeker gaat van begrijpen naar verkennen, vooruitkijken en uitwerken. Bij het verkennen wissel je op elk punt tussen een thema (voor heel Drenthe) en een gebied (met alle thema's).

| Deel | Adres | Wat je er doet |
|---|---|---|
| Begrijpen | `#start` | Het verhaal van een winterdag en een lentedag, waar het energiebeeld voor is en hoe ver we zijn |
| Verkennen | `#thema/net`, `#gebied/emmen` | Acht thema's en 885 gebieden op één kaart, met cijfers, trends en knelpunten |
| Vooruitkijken | `#vooruit/nu`, `#vooruit/uren?g=groningen` | Drenthe, de buurprovincies en Nederland in 2023, 2040 en 2050 volgens het Energietransitiemodel, wat afzonderlijke keuzes uitmaken, en de uitgangspunten om na te lopen en zelf door te rekenen |
| Uitwerken | `#uitwerken/drenthe?h=5`, `#uitwerken/emmen` | Het rapport Energiebeeld Drenthe in opbouw, per hoofdstuk en vraag uit de landelijke handreiking, en een dossier per gebied. Allebei mee te nemen als Word-bestand |
| Stand van zaken | `#stand` | Planning, stappen, rollen en ontbrekende gegevens |
| Bronnen | `#bronnen` | Herkomst, voorwaarden en beperkingen per bron |
| Verdieping | `verdieping/#net`, `verdieping/#woningbouw?g=Emmen` | Zestien pagina's met alle kaarten, tabellen en rekenhulpen; `g` kiest alvast een gebied |

De site is statisch: HTML, CSS en JavaScript zonder framework en zonder bouwstap voor de code. De browser haalt per pagina alleen de bestanden op die daar nodig zijn.

| Map | Inhoud |
|---|---|
| `index.html`, `css/`, `js/` | De hoofdsite. `js/kern/` bevat de gedeelde onderdelen, `js/kaart/` de 3D-kaart, `js/inhoud/` de teksten en rekenregels, `js/paginas/` één bestand per pagina en `js/vooruit/` één bestand per tabblad van Vooruitkijken |
| `verdieping/` | De verdiepingspagina's, met een eigen script per pagina |
| `data/` | De gegevens die de site leest, gemaakt door de scripts |
| `bronnen/` | Opgehaalde open bronnen, uitgeknipt voor Drenthe, en `register.json` met de herkomst en voorwaarden van alle bronnen |
| `scripts/` | Python-scripts die van bronnen de bestanden in `data/` maken |
| `tests/` | Automatische test die alle pagina's opent, en een test van het doorrekenen in het ETM |
| `.github/workflows/` | Bronnen ophalen, ETM-cijfers ophalen en controleren op GitHub |

Alle bestanden gebruiken dezelfde sleutels. Een buurt is `gemeente|wijk|buurt`, een voedingsgebied is de code van de Capaciteitskaart (bijvoorbeeld `ZYV`). In links heeft een gebied een leesbaar adres, zoals `emmen/klazienaveen`. Coördinaten zijn kaarteenheden van ongeveer 6,5 meter; de omrekening staat in `scripts/site/gemeen.py`.

## Bekijken en hosten

- **GitHub Pages**: Settings, Pages, *Deploy from a branch*, branch `main`, map `/ (root)`. De site staat op <https://jeroenhut.github.io/energiebeeld-drenthe/>.
- **Andere hosting**: zet de hele map op een webserver. Pas dan in `index.html` en `verdieping/index.html` het adres bij `og:url` en `og:image` aan. Die regels en `voorbeeld.jpg` bepalen wat je ziet als iemand de link deelt.
- **Lokaal**: start in deze map `python -m http.server` en open <http://localhost:8000>. Dubbelklikken op `index.html` werkt niet, omdat browsers dan geen databestanden mogen laden.

## Iets aanpassen

| Wat | Waar |
|---|---|
| Tekst, cijfers en vragen bij een thema | `js/inhoud/themas.js` |
| Regels voor knelpunten, ontwikkelingen en kansen in een gebied | `js/inhoud/signalen.js` |
| Planning, rollen en ontbrekende gegevens | `js/inhoud/proces.js` |
| Namen, kleuren en advies bij de cijfers uit het ETM | `js/inhoud/etm.js` |
| Welke schuifjes van het ETM op de site staan | `scripts/etm_schuifjes.json` |
| Welke keuzes bij Verschilmakers staan | `scripts/etm_knoppen.json`, daarna de ETM-cijfers ophalen met *alleen verschilmakers* |
| Wat er bij Verschilmakers opvalt | `OPVALLEND` in `js/inhoud/etm.js`; elke zin heeft een voorwaarde en verdwijnt als de cijfers hem niet meer dragen |
| Lokale cijfers naast een schuifje | `scripts/site/etm_lokaal.py` |
| Namen en bronnen van de verdiepingspagina's | `js/inhoud/verdieping.js` |
| Een bron toevoegen of wijzigen | `bronnen/register.json` |
| Een regel op de pagina Wijzigingen | `js/inhoud/wijzigingen.js` |
| Kleuren en vormgeving | `css/stijl.css` (gedeeld), `css/paginas.css` en `verdieping/stijl.css` |

Draai daarna, voordat je vastlegt:

```
pip install -r scripts/requirements.txt
python scripts/bouw.py
python scripts/controle.py
```

`bouw.py` maakt alle data die uit deze repository te maken is opnieuw, werkt de bronnentabel hieronder bij en zet achter elk bestand een kenmerk van de inhoud. Daardoor haalt een browser na een wijziging alleen op wat er anders is. De twee workflows hieronder doen dit zelf.

## Nieuwe data

**Open bronnen.** Start op GitHub *Actions*, *Open bronnen ophalen*, *Run workflow*. Leeg laten haalt alles op; met bijvoorbeeld `cbs knmi` alleen die bronnen. Het script `scripts/bronnen/ophalen.py` knipt Drenthe eruit en zet het resultaat in `bronnen/`.

**Energietransitiemodel (ETM).** Start *Actions*, *ETM-cijfers ophalen*, *Run workflow*. Dit draait ook elke eerste van de maand. Het script `scripts/bronnen/etm.py` haalt voor twaalf provincies, Nederland en de twaalf Drentse gemeenten de cijfers op en zet ze in `bronnen/etm/`; `scripts/site/bouw_etm.py` maakt er de bestanden in `data/etm/` van.

- `scripts/etm_scenarios.json`: welke gebieden en scenario's. Vul hier de scenarionummers in zodra de landelijke basisset voor de energiebeelden er is.
- `scripts/etm_vragen.json`: welke uitkomsten. De namen komen uit [etsource](https://github.com/quintel/etsource/tree/production/gqueries).
- `scripts/etm_knoppen.json`: de verschilmakers. Voor elke regel maakt het script een kopie van het scenario voor 2050, zet alleen die schuifjes anders en laat het model opnieuw rekenen. Kies bij *Run workflow* voor *alleen verschilmakers* als je hier iets verandert; dat duurt een paar minuten.
- Verandert het aandeel warmtenetten, dan groeien of krimpen de warmtebronnen mee. Anders vult het ETM het verschil aan met gasketels. `scripts/etm_schuifjes.json` zegt welke schuifjes bij welk warmtenet horen; de site doet hetzelfde als een bezoeker zelf rekent.
- De hoogste afname en teruglevering per netvlak rekent het script zelf uit, op dezelfde manier als het ETM zijn pieken bepaalt: per uur het verschil tussen vraag en aanbod, en op hoogspanning vraag en aanbod apart.
- Er zijn twee versies van het model. De maandelijkse versie begint in 2023 en is de basis van de site. De vaste versie begint in 2019 en staat er bij 2050 naast waar die iets anders laat zien. Voor Nederland is er alleen een scenario in de vaste versie.

Op het tabblad Uitgangspunten rekent de bezoeker eigen waarden door. Dat gaat rechtstreeks van de browser naar de server van Quintel, die er een openbare kopie van het scenario voor maakt. Alleen de waarden van de schuifjes gaan mee.

**Bronnen die niet in deze repository staan.** Ze zijn te groot of mogen niet openbaar. De scripts lezen ze van je eigen computer en schrijven naar `data/`. Draai ze in deze volgorde en daarna `scripts/bouw.py`:

| Script | Invoer | Maakt |
|---|---|---|
| `bouw_website_data.py` | Voorbewerkte energiegebiedsprofielen (map `wijkanalyse_drenthe`) en buurtgrenzen van het CBS | `data.json`, `geo.json` |
| `bouw_tijd_data.py` | Kwartierdata van de energiegebiedsprofielen (`drenthe.parquet`) | `tijd/`, `buurt/`, `kwartier/` |
| `bouw_net_data.py` | Map `netcapaciteit`: export van de Capaciteitskaart, middelpunten van postcodes, open data van Enexis en profielen grootverbruik | `net.json`, `verrijking.json`, `stroom.json` |
| `bouw_kansen.py` | Tussenbestand `tijd_kw.npy` van `bouw_tijd_data.py` | `kansen.json` |
| `bouw_ibis.py` | IBIS Bedrijventerreinen (gpkg) | `ibis.json` |
| `bouw_woningbouw.py` | Planniveau (xlsx) en plangrenzen (geojson) van de Nationale Woningbouwkaart | `woningbouw.json` |
| `bouw_warmte.py` | Drie potentiekaarten van RVO (gpkg) | `warmte.json` |
| `bouw_logistiek.py` | Rustplaatsen van het CBS, distributiecentra van de TU Delft, laadpunten en truckparkings van NDW, hoofdwegen van IenW | `logistiek.json` |
| `bouw_opwek.py` | Projectenlijst van de RES (xlsx) en reststromen van RVO (gpkg) | `opwek.json` |
| `bouw_topo.py` | Energieobjecten uit de TOP10NL | `topo.json`, en plaatsen in `opwek.json` |

Bovenaan elk script staat hoe je het start. De voorbewerking van de energiegebiedsprofielen (`filter_drenthe.py`, `wijkanalyse.py` en `risico.py`) staat niet in deze repository.

## Controles

Bij elke wijziging op `main` draait GitHub drie controles (`.github/workflows/controle.yml`). Voor een werkbranch start je ze zelf, met *Actions*, *Controle*, *Run workflow*:

1. `python scripts/bouw.py --controle`: hoort de data bij de bronnen en scripts die in de repository staan?
2. `python scripts/controle.py`: kloppen de sleutels, heeft elk bestand een bron, staan er geen links die niet mogen en geen persoonsgegevens of niet-openbare gegevens in?
3. `node tests/rooktest.mjs`: opent elke pagina op een groot scherm en op telefoonformaat, in de lichte en de donkere stand, en let op fouten, lege grafieken en tekst die buiten beeld valt.

`node tests/doorrekenen.mjs` controleert of het doorrekenen in het ETM werkt. Start die met *Actions*, *ETM-cijfers ophalen*, *doorrekenen testen* als je iets aan de uitgangspunten verandert. Elke keer komen er twee openbare scenario's bij op de server van Quintel.

Na elke publicatie opent `.github/workflows/live.yml` dezelfde pagina's nog een keer, maar dan op de site die online staat. Een keer per maand kijkt `scripts/links.py` of de links naar de bronnen nog werken.

## Bronnen en voorwaarden

De voorwaarden zijn in december 2026 nagekeken op data.overheid.nl, PDOK en de site van de bronhouder. Staat er *geen licentie vermeld*, dan is er geen gevonden. Kijk bij een nieuwe versie van een bron of de voorwaarden nog gelden.

<!-- bronnen: gemaakt door scripts/bronnenlijst.py -->

### Stroom, opwek en het net

| Bron | Wat | Periode | Voorwaarden | Bestanden |
|---|---|---|---|---|
| Energiegebiedsprofielen, Gezamenlijke regionale netbeheerders | Afname en teruglevering per kwartier en per buurt. Zonder schriftelijke toestemming mag er geen link staan naar het portaal of naar netbeheerders. Kleine buurten zijn afgeschermd. Aansluitingen direct op het net van TenneT en een deel van de grote parken ontbreken. | 1 okt 2025 tot en met 30 sep 2026 | Gebruiksvoorwaarden Energie Dataportaal, bronvermelding verplicht | `data/gebied.json`<br>`data/dagen.gz`<br>`data/profielen.gz`<br>`data/data.json`<br>`data/tijd/`<br>`data/kwartier/`<br>`data/buurt/`<br>`data/stroom.json`<br>`data/koppel.json`<br>`data/kansen.json` |
| Energiegebiedsprofielen grootverbruik, Gezamenlijke regionale netbeheerders en VNG | Profielen van grote aansluitingen per gebied. | mei 2025 tot en met apr 2026 | Gebruiksvoorwaarden Energie Dataportaal, bronvermelding verplicht | `data/verrijking.json` |
| Open data over aansluitingen en opwek, Enexis Netbeheer | Aansluitingen, zonnepanelen en gasgebruik van kleine aansluitingen, middenspanningsstations. | 2025 en 1 jul 2026 | CC0 1.0 | `data/gebied.json`<br>`data/verrijking.json`<br>`data/net.json`<br>`data/kansen.json` |
| Capaciteitskaart elektriciteitsnet, Netbeheerders | Ruimte, wachtrij en verwacht jaar van uitbreiding per voedingsgebied. Indicatief en een momentopname. De netbeheerder beslist per aanvraag. | 30 nov 2026 | Geen licentie vermeld; openbaar ter informatie | `data/net.json`<br>`data/lagen/net.json`<br>`data/gebied.json`<br>`data/kansen.json`<br>`data/buren.json` |
| Congestieonderzoeken Drenthe, TenneT | Congestiegebieden, knelpunten, deelnetten en nieuwe stations op het 110 kV-net. De plek van de nieuwe stations is bij benadering. De route van een knelpunt is de kortste weg over de lijnen op de kaart, niet een opgave van TenneT. | aug 2023, okt 2024 en dec 2025 | Geen licentie vermeld; openbaar ter informatie | `data/net.json`<br>`data/lagen/net.json`<br>`data/lagen/osm.json` |
| [OpenStreetMap](https://www.openstreetmap.org/copyright), OpenStreetMap-bijdragers | Hoogspanningslijnen en stations in en rond Drenthe met hun spanning, en de contouren van zonneparken. Een bewerking van deze gegevens valt onder dezelfde licentie. Ze staan daarom in een eigen bestand. Vrijwilligers houden de kaart bij; hij kan onvolledig zijn. | dec 2026 | ODbL 1.0 | [`bronnen/osm/energie.geojson`](bronnen/osm/energie.geojson)<br>[`bronnen/osm/hoogspanning.geojson`](bronnen/osm/hoogspanning.geojson)<br>`data/lagen/osm.json` |
| [TOP10NL, hoogspanningslijnen](https://www.pdok.nl/introductie/-/article/basisregistratie-topografie-brt-topnl), Kadaster | Bovengrondse hoogspanningslijnen. Alleen gebruikt als controle: 99% van deze lijnen ligt binnen 100 meter van een lijn uit OpenStreetMap. De spanning staat er niet bij. | dec 2026 | CC BY 4.0 | [`bronnen/kadaster/hoogspanningslijnen.geojson`](bronnen/kadaster/hoogspanningslijnen.geojson) |
| [TOP10NL, energieobjecten](https://www.pdok.nl/introductie/-/article/basisregistratie-topografie-brt-topnl), Kadaster | Zonneparken, windparken, centrales en transformatorstations. | 2016 tot en met 2022 | CC BY 4.0 | `data/topo.json` |
| [Windturbines, vermogen en ashoogte](https://data.overheid.nl/en/dataset/54341-windturbines---vermogen), RIVM | Plaats, vermogen, ashoogte en rotor van elke windmolen. | dec 2026 | Public Domain Mark 1.0 | [`bronnen/rivm/windturbines.geojson`](bronnen/rivm/windturbines.geojson)<br>`data/lagen/opwek.json`<br>`data/gebied.json`<br>`data/wind.json` |
| Projectenlijst RES Drenthe, Drentse Energieaanpak | Projecten voor zon en wind met hun fase. Projecten in het voortraject of met een lopende vergunningaanvraag zijn niet openbaar; die staan er alleen opgeteld in. | dec 2025 | Openbaar | `data/opwek.json`<br>`data/lagen/opwek.json`<br>`data/gebied.json` |
| Begrippenkader RES, Nationaal Programma RES | Definities van projectfasen en wat openbaar mag. | jan 2026 | Geen licentie vermeld | `data/opwek.json` |
| [Zonnestroom; vermogen per gemeente](https://opendata.cbs.nl/statline/#/CBS/nl/dataset/85005NED/table), CBS | Zonnepanelen op kleine daken, grote daken en veld. | 2019 tot en met 2025 | CC BY 4.0 | [`bronnen/cbs/zonnestroom-gemeenten-2019-2025.csv`](bronnen/cbs/zonnestroom-gemeenten-2019-2025.csv)<br>`data/trends.json`<br>`data/gebied.json`<br>`data/etm/start.json` |
| [Zonnestroom van woningen per buurt](https://opendata.cbs.nl/statline/#/CBS/nl/dataset/86044NED/table), CBS | Aantal installaties met zonnepanelen op woningen en hun vermogen. Nog niet op de site. De cijfers van Enexis zijn nieuwer (1 juli 2026), maar gelden alleen waar Enexis de netbeheerder is. | 2022 | CC BY 4.0 | [`bronnen/cbs/zonnestroom-woningen-buurten-2022.csv`](bronnen/cbs/zonnestroom-woningen-buurten-2022.csv) |
| [Windenergie op land per provincie](https://opendata.cbs.nl/statline/#/CBS/nl/dataset/70960ned/table), CBS | Aantal windmolens en vermogen vanaf 1990. | 1990 tot en met 2025 | CC BY 4.0 | [`bronnen/cbs/wind-op-land-provincies-1990-2025.csv`](bronnen/cbs/wind-op-land-provincies-1990-2025.csv)<br>`data/trends.json`<br>`data/wind.json` |
| [Hernieuwbare energie per RES-regio](https://opendata.cbs.nl/statline/#/CBS/nl/dataset/85004NED/table), CBS | Opwek voor de Regionale Energiestrategie. Opgehaald als controle; nog niet op de site. | 2018 tot en met 2025 | CC BY 4.0 | [`bronnen/cbs/hernieuwbaar-res-regio-2018-2025.csv`](bronnen/cbs/hernieuwbaar-res-regio-2018-2025.csv) |
| [Hernieuwbare elektriciteit per provincie](https://opendata.cbs.nl/statline/#/CBS/nl/dataset/85004NED/table), CBS | Vermogen en productie van zonnepanelen en van windmolens op land, om Drenthe met andere provincies te vergelijken. | 2018 tot en met 2025 | CC BY 4.0 | [`bronnen/cbs/zon-en-wind-provincies-2018-2025.csv`](bronnen/cbs/zon-en-wind-provincies-2018-2025.csv)<br>`data/buren.json` |
| [SDE-projecten in beheer](https://www.rvo.nl/subsidies-financiering/sde/aanvragen/feiten-en-cijfers), RVO | Aantal projecten met subsidie per gemeente en techniek. Alleen aantallen; namen van aanvragers zijn weggelaten. Nog niet op de site. | okt 2026 | Geen licentie vermeld | [`bronnen/rvo/sde-projecten-okt2026.csv`](bronnen/rvo/sde-projecten-okt2026.csv) |
| [Uurgegevens Eelde en Hoogeveen](https://www.knmi.nl/nederland-nu/klimatologie/uurgegevens), KNMI | Temperatuur, zon, windsnelheid en windrichting per uur. | okt 2025 tot en met sep 2026 | CC BY 4.0 | [`bronnen/knmi/uurgegevens-hoogeveen-eelde-okt2025-sep2026.csv`](bronnen/knmi/uurgegevens-hoogeveen-eelde-okt2025-sep2026.csv)<br>`data/dagen.json`<br>`data/wind.json` |

### Energievraag

| Bron | Wat | Periode | Voorwaarden | Bestanden |
|---|---|---|---|---|
| [Kerncijfers wijken en buurten 2025](https://opendata.cbs.nl/statline/#/CBS/nl/dataset/86165NED/table), CBS | Inwoners, huishoudens, woningen, bedrijven, gas en stroom per woning. | 2025 | CC BY 4.0 | [`bronnen/cbs/kerncijfers-buurten-2025.csv`](bronnen/cbs/kerncijfers-buurten-2025.csv)<br>`data/gebied.json` |
| [Energieverbruik van woningen](https://opendata.cbs.nl/statline/#/CBS/nl/dataset/81528NED/table), CBS | Gas en stroom per woning, per buurt en als reeks per gemeente. Niet gecorrigeerd voor het weer. Stroom is wat het net levert, dus zonder eigen zonnestroom. | 2010 tot en met 2025 | CC BY 4.0 | [`bronnen/cbs/energieverbruik-woningen-gemeenten-2010-2025.csv`](bronnen/cbs/energieverbruik-woningen-gemeenten-2010-2025.csv)<br>[`bronnen/cbs/energieverbruik-woningen-buurten-2025.csv`](bronnen/cbs/energieverbruik-woningen-buurten-2025.csv)<br>`data/trends.json` |
| [Levering aan bedrijven per gemeente](https://opendata.cbs.nl/statline/#/CBS/nl/dataset/82538NED/table), CBS | Stroom en gas voor bedrijven, per branche. Het CBS houdt een branche geheim als er een enkel bedrijf in te herkennen is. | 2010 tot en met 2025 | CC BY 4.0 | [`bronnen/cbs/levering-bedrijven-gemeenten-2010-2025.csv`](bronnen/cbs/levering-bedrijven-gemeenten-2010-2025.csv)<br>`data/trends.json`<br>`data/gebied.json`<br>`data/etm/start.json` |
| [Energieverbruik van woningen per provincie](https://opendata.cbs.nl/statline/#/CBS/nl/dataset/81528NED/table), CBS | Gemiddeld gas- en stroomgebruik per woning. | 2019 tot en met 2025 | CC BY 4.0 | [`bronnen/cbs/energieverbruik-woningen-provincies-2019-2025.csv`](bronnen/cbs/energieverbruik-woningen-provincies-2019-2025.csv)<br>`data/buren.json` |
| [Levering van energie aan bedrijven per provincie](https://opendata.cbs.nl/statline/#/CBS/nl/dataset/82538NED/table), CBS | Stroom en aardgas per bedrijfstak. | 2019 tot en met 2025 | CC BY 4.0 | [`bronnen/cbs/levering-bedrijven-provincies-2019-2025.csv`](bronnen/cbs/levering-bedrijven-provincies-2019-2025.csv)<br>`data/buren.json` |
| [Levering aan bedrijventerreinen](https://www.cbs.nl/nl-nl/maatwerk/2023/29/levering-aardgas-en-elektriciteit-aan-bedrijventerreinen-2020-en-2021), CBS | Stroom en gas per bedrijventerrein. Opgehaald, nog niet op de site. | 2020 en 2021 | CC BY 4.0 | [`bronnen/cbs/levering-bedrijventerreinen-2020-2021.csv`](bronnen/cbs/levering-bedrijventerreinen-2020-2021.csv) |
| [Monitor Energiearmoede](https://www.cbs.nl/nl-nl/maatwerk/2026/30/monitor-energiearmoede-2019-2024), CBS | Huishoudens met een laag inkomen en hoge energiekosten of een slecht geïsoleerd huis. Voor 188 van de 679 buurten bekend. | 2019 tot en met 2024 | CC BY 4.0 | [`bronnen/cbs/energiearmoede-buurten-2019-2024.csv`](bronnen/cbs/energiearmoede-buurten-2019-2024.csv)<br>`data/gebied.json` |
| [Uitstoot van industrie per installatie](https://www.emissieautoriteit.nl/documenten/2024/04/24/industriele-emissies-per-installatie-2021-2023), Nederlandse Emissieautoriteit | CO₂-uitstoot van installaties onder de CO₂-heffing. De bron noemt geen plaats. Die hebben wij per installatie opgezocht. | 2021 tot en met 2025 | CC0 1.0 | [`bronnen/nea/uitstoot-installaties-2021-2025.csv`](bronnen/nea/uitstoot-installaties-2021-2025.csv)<br>`data/lagen/uitstoot.json`<br>`data/gebied.json` |
| [Klimaatmonitor](https://klimaatmonitor.databank.nl/), Rijkswaterstaat | Energiegebruik, hernieuwbare energie en CO₂-uitstoot per gemeente. | 2010 tot en met 2024 | Public Domain Mark 1.0 | [`bronnen/klimaatmonitor/drenthe-2010-2024.csv`](bronnen/klimaatmonitor/drenthe-2010-2024.csv)<br>`data/trends.json`<br>`data/buren.json` |
| [Landbouw per gemeente](https://opendata.cbs.nl/statline/#/CBS/nl/dataset/80781ned/table), CBS | Landbouwbedrijven, vee en glastuinbouw. Opgehaald voor groen gas en warmte; nog niet op de site. | 2020 tot en met 2025 | CC BY 4.0 | [`bronnen/cbs/landbouw-gemeenten.csv`](bronnen/cbs/landbouw-gemeenten.csv) |

### Warmte

| Bron | Wat | Periode | Voorwaarden | Bestanden |
|---|---|---|---|---|
| [Startanalyse aardgasvrije buurten 2026](https://www.pbl.nl/publicaties/actualisatie-startanalyse-aardgasvrije-buurten-2026), Planbureau voor de Leefomgeving | Warmteoptie met de laagste nationale kosten, labels en bouwjaren per buurt. Een startpunt, geen keuze. Het rapport gebruikt in de hoofdberekening geen klimaatneutraal gas voor losse installaties, de gemeentedata wel. Daarom tonen we beide uitkomsten. | 2026 | CC BY 4.0 | [`bronnen/pbl/startanalyse-2026-strategie-buurten.csv`](bronnen/pbl/startanalyse-2026-strategie-buurten.csv)<br>[`bronnen/pbl/startanalyse-2026-gebouwen-buurten.csv`](bronnen/pbl/startanalyse-2026-gebouwen-buurten.csv)<br>`data/gebied.json` |
| [Hoofdverwarming van woningen](https://opendata.cbs.nl/statline/#/CBS/nl/dataset/85677NED/table), CBS | Cv-ketel, stadswarmte of elektrisch per buurt. | 2022 | CC BY 4.0 | [`bronnen/cbs/hoofdverwarming-buurten-2022.csv`](bronnen/cbs/hoofdverwarming-buurten-2022.csv)<br>`data/gebied.json` |
| [Potentiekaarten uit de WarmteAtlas](https://www.pdok.nl/introductie/-/article/potentiekaart-omgevingswarmte), RVO | Bodemenergie, geothermie, biogas en biomassa. Oude, indicatieve kaarten. | rond 2014 | Public Domain Mark 1.0 | `data/warmte.json`<br>`data/opwek.json`<br>`data/gebied.json` |
| [Warmte uit afvalwater](https://data.overheid.nl/dataset/57011-thermische-energie-afvalwater--tea---potentie--rwzi-s-en-rioolgemalen), RVO, waterschappen | Rioolwaterzuiveringen, gemalen en leidingen met gezuiverd water. Theoretische hoeveelheden. Hoeveel ervan bruikbaar is, hangt af van afstand en vraag. | 2024 | Public Domain Mark 1.0 | [`bronnen/rvo/aquathermie-rwzi.geojson`](bronnen/rvo/aquathermie-rwzi.geojson)<br>[`bronnen/rvo/aquathermie-rioolgemalen.geojson`](bronnen/rvo/aquathermie-rioolgemalen.geojson)<br>[`bronnen/rvo/aquathermie-effluentleidingen.geojson`](bronnen/rvo/aquathermie-effluentleidingen.geojson)<br>`data/lagen/warmte.json` |
| [Warmtenetten](https://www.warmteatlas.nl/), RVO | Buurten met een warmtenet en netten in ontwikkeling. | 2023 en jun 2026 | CC0 1.0 en Public Domain Mark 1.0 | [`bronnen/rvo/warmtenetten.geojson`](bronnen/rvo/warmtenetten.geojson)<br>[`bronnen/rvo/warmtenetten-in-ontwikkeling.geojson`](bronnen/rvo/warmtenetten-in-ontwikkeling.geojson)<br>`data/lagen/warmte.json` |
| [Glastuinbouw](https://www.warmteatlas.nl/), RVO, Kadaster | Kassen met hun oppervlak. | 2020 | CC0 1.0 | [`bronnen/rvo/glastuinbouw.geojson`](bronnen/rvo/glastuinbouw.geojson)<br>`data/lagen/warmte.json` |

### Vervoer

| Bron | Wat | Periode | Voorwaarden | Bestanden |
|---|---|---|---|---|
| [Voertuigen per buurt](https://opendata.cbs.nl/statline/#/CBS/nl/dataset/86489NED/table), CBS | Personenauto's per buurt. | 2025 | CC BY 4.0 | [`bronnen/cbs/voertuigen-buurten-2025.csv`](bronnen/cbs/voertuigen-buurten-2025.csv)<br>`data/gebied.json` |
| [Gereden kilometers per gemeente](https://opendata.cbs.nl/statline/#/CBS/nl/dataset/86409NED/table), CBS | Personenauto's en kilometers naar brandstof. | 2025 | CC BY 4.0 | [`bronnen/cbs/personenautos-gemeenten-2025.csv`](bronnen/cbs/personenautos-gemeenten-2025.csv)<br>`data/gebied.json` |
| [Openbare laadpunten](https://docs.ndw.nu/algemeen/data-gebruiksvoorwaarden), Nationaal Dataportaal Wegverkeer | Alle openbare laadpunten met hun vermogen. | dec 2026 | CC0 1.0 | [`bronnen/ndw/laadpunten.geojson`](bronnen/ndw/laadpunten.geojson)<br>`data/lagen/laden.json`<br>`data/gebied.json`<br>`data/logistiek.json` |
| [Truckparkings](https://docs.ndw.nu/algemeen/data-gebruiksvoorwaarden), Nationaal Dataportaal Wegverkeer | Parkeerplaatsen voor vrachtauto's. | dec 2026 | CC0 1.0 | `data/logistiek.json` |
| [Rustplaatsen van bedrijfsvoertuigen](https://www.cbs.nl/nl-nl/maatwerk/2026/16/rustplaatsen-bedrijfsvoertuigen-2024), CBS, in opdracht van IenW | Waar vracht- en bestelauto's overnachten. | 2024 | CC BY 4.0 | `data/logistiek.json`<br>`data/gebied.json` |
| [Dutch Distribution Centres 2021](https://data.4tu.nl/datasets/61e28011-f96d-4b01-900e-15145b77ee59), TU Delft | Distributiecentra. Een bewerking moet onder dezelfde licentie worden gedeeld. | 2021 | CC BY-SA 4.0 | `data/logistiek.json` |
| [Geluidbron hoofdwegen](https://data.overheid.nl/dataset/76174-hoofdwegen-volgens-richtlijn-omgevingslawaai-2022--inspire-), Ministerie van IenW | Hoofdwegen met verkeersintensiteit. | 2022, uitgegeven in 2023 | Public Domain Mark 1.0 | `data/logistiek.json` |
| [Outlook Logistiek 2025](https://elaad.nl/wp-content/uploads/downloads/Outlook_Logistiek_2025Q1_def.pdf), ElaadNL | Kentallen voor de laadvraag van logistiek in 2030. | 2025 | Publicatie; alleen kentallen overgenomen | `data/logistiek.json` |

### Ruimte

| Bron | Wat | Periode | Voorwaarden | Bestanden |
|---|---|---|---|---|
| [Wijk- en buurtkaart 2025](https://www.pdok.nl/introductie/-/article/cbs-wijken-en-buurten), CBS, Kadaster | Grenzen van gemeenten, wijken en buurten. | 2025 | CC BY 4.0 | [`bronnen/cbs/buurtgrenzen-2025.geojson`](bronnen/cbs/buurtgrenzen-2025.geojson)<br>`data/kaart.json`<br>`data/geo.json` |
| [Regionale kerncijfers per provincie](https://opendata.cbs.nl/statline/#/CBS/nl/dataset/70072ned/table), CBS | Inwoners, woningen, auto’s, vee en grondgebruik. | tot en met 2026 | CC BY 4.0 | [`bronnen/cbs/kerncijfers-provincies.csv`](bronnen/cbs/kerncijfers-provincies.csv)<br>`data/buren.json` |
| [Provinciegrenzen 2025](https://www.pdok.nl/introductie/-/article/cbs-gebiedsindelingen), CBS, Kadaster | Grenzen van de twaalf provincies. | 2025 | CC BY 4.0 | [`bronnen/cbs/provinciegrenzen-2025.geojson`](bronnen/cbs/provinciegrenzen-2025.geojson)<br>`data/provincies.json`<br>`data/buren.json` |
| [Postcodes, middelpunten 2024](https://www.cbs.nl/nl-nl/longread/diversen/2025/statistische-gegevens-per-vierkant-en-postcode-2022-2023-2024), CBS | Koppelt postcodes aan buurten. De postcodevlakken zijn gemaakt door ESRI Nederland. | 2024 | CC BY 4.0 | `data/net.json`<br>`data/verrijking.json` |
| [Nationale Woningbouwkaart](https://nationalewoningbouwkaart.nl/toelichting), ABF Research in opdracht van het ministerie van BZK | Woningbouwplannen met aantallen en planfase. Vertrouwelijke plannen ontbreken en van Aa en Hunze staat er geen enkel plan in. 113 van de 299 plannen hebben geen plangrens; die staan op buurt-, wijk- of gemeenteniveau. | voorjaar 2026 | Geen licentie vermeld; alleen openbare plannen | `data/woningbouw.json`<br>`data/lagen/ruimte.json`<br>`data/gebied.json` |
| [IBIS Bedrijventerreinen](https://data.overheid.nl/dataset/ibis-bedrijventerreinen), Interprovinciaal Overleg | Ligging, oppervlak en uitgeefbare hectares. | 2024 | CC0 1.0 | `data/ibis.json`<br>`data/lagen/ruimte.json`<br>`data/gebied.json` |
| [Natura 2000](https://www.pdok.nl/datasets), RVO | Begrenzing van Natura 2000-gebieden. | 2026 | Public Domain Mark 1.0 | [`bronnen/rvo/natura2000.geojson`](bronnen/rvo/natura2000.geojson)<br>`data/lagen/natuur.json`<br>`data/gebied.json` |
| [Natuurnetwerk Nederland](https://www.pdok.nl/introductie/-/article/natuurnetwerk-nederland-nnn-), Gezamenlijke provincies | Begrenzing van het Natuurnetwerk. | 2026 | CC BY 4.0 | [`bronnen/provincies/natuurnetwerk.geojson`](bronnen/provincies/natuurnetwerk.geojson)<br>`data/lagen/natuur.json`<br>`data/gebied.json` |
| [Grondwaterbeschermingsgebieden](https://www.pdok.nl/introductie/-/article/grondwaterbeschermingsgebieden), Gezamenlijke provincies | Gebieden waar grondwater voor drinkwater wordt beschermd. | 2026 | Public Domain Mark 1.0 | [`bronnen/provincies/grondwaterbescherming.geojson`](bronnen/provincies/grondwaterbescherming.geojson)<br>`data/lagen/natuur.json`<br>`data/gebied.json` |

### Toekomst

| Bron | Wat | Periode | Voorwaarden | Bestanden |
|---|---|---|---|---|
| [Koersvaste Middenweg (KM25)](https://docs.energytransitionmodel.com/main/intro), Netbeheer Nederland, uitgewerkt in het Energietransitiemodel | Landelijk scenario voor 2040 en 2050, verdeeld over de provincies. Landelijke versie, nog niet door Drenthe aangepast. In januari 2027 volgt de basisset voor de energiebeelden. Er zijn twee versies van het model: een die elke maand verandert en een vaste. Voor 2050 verschillen ze, vooral bij wind en warmtenetten. | Editie 2025; twaalf provincies en Nederland | Openbaar scenario; het model is open source (MIT) | [`bronnen/etm/`](bronnen/etm/)<br>`data/etm/kern.json`<br>`data/etm/stromen.json`<br>`data/etm/schuifjes.json`<br>`data/etm/groepen.json`<br>`data/etm/warmtenetten.json`<br>`data/etm/knoppen.json`<br>`data/etm/knoppen.gz`<br>`data/etm/saldo.gz`<br>`data/etm/uren/` |
| [Energietransitiemodel (ETM), startsituatie](https://github.com/quintel/etsource), Quintel | Vraag, opwek en import in 2023 per gemeente, provincie en voor Nederland. In de provinciale en gemeentelijke startcijfers zitten zonneparken twee keer: bij gebouwen en bij zon op land. In Drenthe is dat 2.268 tegen 1.342 GWh volgens het CBS. | dec 2026 | MIT (model en definities) | [`bronnen/etm/`](bronnen/etm/)<br>`data/etm/kern.json`<br>`data/etm/stromen.json`<br>`data/etm/schuifjes.json`<br>`data/etm/saldo.gz`<br>`data/etm/uren/`<br>`data/etm/start.json` |
| [Regionale bevolkingsprognose](https://opendata.cbs.nl/statline/#/CBS/nl/dataset/85171NED/table), CBS | Inwoners tot en met 2050 voor Drenthe en de grotere gemeenten. | 2023 tot en met 2050 | CC BY 4.0 | [`bronnen/cbs/prognose-bevolking-gemeenten-2023-2050.csv`](bronnen/cbs/prognose-bevolking-gemeenten-2023-2050.csv)<br>`data/trends.json` |
| [Regionale bevolkingsprognose per provincie](https://opendata.cbs.nl/statline/#/CBS/nl/dataset/85171NED/table), CBS en PBL | Inwoners tot en met 2050. | 2023 tot en met 2050 | CC BY 4.0 | [`bronnen/cbs/prognose-bevolking-provincies-2023-2050.csv`](bronnen/cbs/prognose-bevolking-provincies-2023-2050.csv)<br>`data/buren.json` |

### Beleid en eigen berekeningen

| Bron | Wat | Periode | Voorwaarden | Bestanden |
|---|---|---|---|---|
| [pMIEK 2.0, uitvoeringsagenda en plan van aanpak pMIEK 3.0](https://www.provincie.drenthe.nl/onderwerpen/natuur-milieu/energietransitie/drents-actieprogramma-netcongestie/pmiek/), Provincie Drenthe | Projecten voor energie-infrastructuur, energieclusters, de indeling in pockets en de planning van de volgende ronde. | 2025 | Openbaar document | `data/energiebeeld.json`<br>`data/lagen/ruimte.json`<br>`data/gebied.json`<br>`js/inhoud/proces.js` |
| [Nationaal Plan Energiesysteem, Nota Ruimte en Kamerbrief netcongestie](https://www.rvo.nl/onderwerpen/nationaal-plan-energiesysteem-npe), Rijksoverheid | Landelijke kaders voor energie en ruimte. | 2026 | Openbare stukken | `verdieping/index.html` |
| [Waterstofnetwerk Drenthe Overijssel](https://www.rvo.nl/onderwerpen/bureau-energieprojecten/lopende-projecten/waterstofnetwerk-do), Ministerie van KGG | Voorkeurstracé, door ons overgetrokken. Indicatief. | 2025 en 2026 | Openbaar document | [`bronnen/eigen/waterstofnetwerk-trace.json`](bronnen/eigen/waterstofnetwerk-trace.json)<br>`data/energiebeeld.json`<br>`data/lagen/ruimte.json` |
| Handreiking energiebeelden, Landelijk ondersteuningsprogramma energiebeelden (in oprichting) | Processtappen, vijf elementen, rollen en kaartlagen. | dec 2026 | Openbaar document | `js/inhoud/proces.js` |
| Plan van aanpak Energiebeeld Drenthe, Projectgroep energiebeeld | Planning en rollen. Zonder namen, uren en bedragen. | okt 2026 | Concept, niet vastgesteld | `js/inhoud/proces.js` |
| Programmakader Drentse Energieaanpak 2027–2030, Drentse Energieaanpak | Samenhang met het programma. | 2026 | Concept, niet vastgesteld | `verdieping/index.html` |
| [Koppelkansen](https://github.com/jeroenhut/energiebeeld-drenthe/blob/main/scripts/bouw_koppel.py), Drentse Energieaanpak, eigen berekening | Plekken waar vraag, opwek, warmte of ruimte samenvallen. Verkennend. Signalen om samen na te lopen, geen advies. | 2026 | EUPL-1.2 | `data/koppel.json`<br>`data/gebied.json` |

### Bekeken, niet gebruikt

- Eigendommen van TenneT (ArcGIS): alle rechten voorbehouden.
- Netschema 110 kV Groningen en Drenthe: niet openbaar; in december 2026 vervangen door lijnen en stations uit OpenStreetMap.
- Deelnetten 2025, 2035 en 2045: niet openbaar; in december 2026 uit de site en de geschiedenis gehaald.
- Energielevering aan bedrijven per wijk 2023 en 2024 (CBS): bestand niet gevonden op de aangegeven plek.
- Grote batterijen (CBS): alleen een landelijk totaal.
- Prognose van huishoudens (CBS): tabel tijdelijk niet beschikbaar.
- Personenauto's naar brandstof (CBS): alleen per provincie.
- Energielabels per gebouw (RIVM): 3,5 GB; de labels per buurt komen nu uit de Startanalyse.
- Warmte uit oppervlaktewater (RVO): betekenis van de kolommen niet duidelijk genoeg.
- Kaartviewer van de provincie Drenthe: vraagt om een account.

<!-- /bronnen -->

## Verplichte bronvermelding en beperkingen

**Energiegebiedsprofielen.** Deze tekst moet bij de gegevens staan. Hij staat onderaan elke pagina en op de pagina Bronnen:

> Gezamenlijke netbeheerders 2026. De gezamenlijke regionale netbeheerders behouden hun intellectuele eigendomsrechten (zoals het databankenrecht).

De gebruiksvoorwaarden van het Energie Dataportaal staan geen links naar dat portaal of naar websites van netbeheerders toe zonder schriftelijke toestemming. Voeg die dus niet toe.

**CC BY 4.0** (onder andere CBS, Kadaster en PBL): noem de bron bij de kaart of tabel. **CC BY-SA 4.0** (TU Delft): noem de bron en deel een bewerking onder dezelfde licentie; dat geldt voor de distributiecentra in `data/logistiek.json`. **ODbL** (OpenStreetMap): vermeld *© OpenStreetMap-bijdragers* en deel een bewerking van de gegevens onder dezelfde licentie; dat geldt voor `bronnen/osm/` en `data/lagen/osm.json`.

**Niet openbaar.** Deze repository is openbaar. Zet er geen bestanden in die dat niet zijn, zoals netschema's, netgrenzen op postcodeniveau of ruwe kwartierdata per aansluiting. Opwekprojecten in voortraject of vergunningaanvraag zijn volgens het Begrippenkader RES niet openbaar en staan alleen opgeteld per gemeente op de site. De uitzondering, met akkoord, is Zonneroute A37.

**Eigen berekeningen.** Pieken per huishouden, het netsignaal bij woningbouw, kansen per buurt, koppelkansen, stromen tussen buurten en de score voor energiehubs zijn berekend door de Drentse Energieaanpak en verkennend. De rekenwijze staat in de scripts en op de pagina *Rekenwijze en beperkingen*.

## Licentie

De code valt onder de **European Union Public Licence 1.2** (EUPL-1.2), zie [`LICENSE`](LICENSE). Je mag de code gebruiken, aanpassen en verspreiden. Een aangepaste versie die je verspreidt, valt onder dezelfde of een verenigbare licentie.

© 2026 Drentse Energieaanpak

De EUPL geldt niet voor `data/`, `bronnen/` en het logo: voor de gegevens gelden de voorwaarden per bron. Het lettertype Archivo (`fonts/`) valt onder de SIL Open Font License en `js/vendor/earcut.js` onder de ISC-licentie.
