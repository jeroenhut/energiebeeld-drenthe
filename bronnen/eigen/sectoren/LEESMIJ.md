# Bedrijven per sector: hoe deze tabellen zijn gemaakt

Eigen berekening van de Drentse Energieaanpak, december 2026. De tabellen laten per bedrijventerrein en per buurt zien welke sectoren er zitten, hoe die de stroom ongeveer verdelen en of ze tegelijk pieken. Het zijn schattingen op basis van sectorgemiddelden. Voor een besluit, bijvoorbeeld over een gedeelde aansluiting, zijn de kwartiergegevens van de bedrijven zelf nodig.

| Bestand | Inhoud |
|---|---|
| `terreinen.csv` | Een regel per bedrijventerrein (IBIS, 120 terreinen) met het oordeel, de piek en een uitleg in gewone taal |
| `terreinen-sectoren.csv` | Per terrein en sector het aantal bedrijven, het aandeel in het verbruik en het aandeel op het drukste uur |
| `buurten.csv`, `buurten-sectoren.csv` | Hetzelfde per buurt (CBS 2025), met de woningen erbij. Het drukste uur is dat van een gewone werkdag in de winter |
| `sectorprofielen.csv` | Verbruik per uur op twaalf gewone dagen (vier seizoenen; werkdag, zaterdag, zondag), in kW per GWh jaarverbruik |

## Zo is het berekend

1. **Bedrijven.** Overture Maps en OpenStreetMap samen, na het samenvoegen van dubbele vermeldingen: ruim 36.700 bedrijven, 60% van wat het CBS telt. Vooral eenpitters en boerenbedrijven ontbreken. Elk bedrijf kreeg een SBI-code op basis van de kaart, de naam of de categorie in de lijst. Bij grote bedrijven en op bedrijventerreinen is die code aan de hand van de naam nagelopen.
2. **Plek.** Het adres bepaalt de buurt en het pand. Een terrein is de contour uit IBIS, bij benadering. Van panden zonder bekend bedrijf telt het oppervlak mee als "sector onbekend".
3. **Verbruik.** Oppervlak van het pand maal het gebruik per vierkante meter van die sector (kentallen van het CBS, voor de industrie een eigen inschatting). Een klein bedrijf in een groot pand krijgt niet meer ruimte dan in zijn sector gebruikelijk is. Daarna geschaald op de levering per gemeente en sector volgens het CBS. In buurten waar vooral bedrijven zitten, is het geijkt op de meting van de netbeheerders. Afgeschermde buurten zijn niet teruggerekend.
4. **Profiel.** Per sector één profiel: sectorprofielen van Liander over 2023. Voor winkels, horeca, sport, cultuur en persoonlijke diensten heeft Liander geen bruikbaar profiel; die zijn afgeleid uit gemeten Drentse buurten in de winter en voor alle seizoenen gebruikt.
5. **Oordeel.** `winst_pct` is hoeveel lager de gezamenlijke piek ligt dan de losse pieken van de sectoren opgeteld. *Vult elkaar deels aan*: 4% of meer. *Vrij vlak*: het gemiddelde verbruik is minstens 66% van de piek, dus 5.800 vollasturen of meer. *Piekt tegelijk*: minder dan 2%. *Gemengd*: de rest. Zonder vijf bedrijven, de helft van het pandoppervlak bekend en 0,1 GWh verbruik is er geen oordeel.
6. **Hoe vast staat het oordeel?** Elk terrein is 400 keer opnieuw doorgerekend. Daarbij gebruikt elk bedrijf een willekeurig ander bedrag, meestal tussen de helft en het dubbele, en krijgen panden zonder bekend bedrijf een willekeurige sector. `oordeel_vast_pct` is hoe vaak dan hetzelfde oordeel uitkomt. Samen met de dekking en de meting bepaalt dat de kolom `zekerheid`.

De piek is die van een gewone dag. Op de veertien terreinen met een meting was de hoogste piek van het jaar 1,2 tot 1,4 keer zo hoog.

## Hoe goed klopt het?

- Op bedrijventerreinen is de lijst completer dan in heel Drenthe. Het CBS telt niet per terrein, wel per buurt. In de 28 buurten die voor minstens de helft uit bedrijventerrein bestaan, staan 4.199 bedrijven in de lijst, tegen 3.800 bij het CBS. Industrie, energie en bouw kloppen vrijwel (787 tegen 810). Handel en horeca (1.580 tegen 1.250) en sport, cultuur en overige diensten (294 tegen 165) zitten er te vaak in, bijvoorbeeld door gestopte bedrijven. Financiële diensten en vastgoed ontbreken juist vaak (126 tegen 220).
- Het berekende verbruik van bedrijven ligt in 82% van de 174 wijken met een CBS-cijfer binnen een factor twee van dat cijfer. Het wijkcijfer is niet in de berekening gebruikt, het gemeentecijfer en de meting van de netbeheerders wel. De berekening komt gemiddeld lager uit, onder meer omdat het CBS ook verlichting, gemalen, spoor en zendmasten meetelt.
- Het verloop op een winterse werkdag past in de meeste buurten goed bij de meting (mediaan van de samenhang 0,98). Het profiel van woningen komt uit dezelfde meting, dus dit is geen onafhankelijke toets.
- Op bedrijventerreinen klopt het verloop over de dag, maar het verbruik in de nacht en het weekend valt lager uit dan gemeten als er een groot bedrijf continu draait. De kolommen `weekend_` en `nacht_` zetten meting en berekening naast elkaar: verbruik in het weekend ten opzichte van een werkdag, en in de nacht ten opzichte van overdag.

## Wat er niet in staat

- Namen, adressen en het verbruik van één bedrijf. De bedrijvenlijst zelf is niet openbaar.
- Bij minder dan drie bedrijven in een sector is het aandeel afgerond op 5%. Bepaalt één bedrijf meer dan de helft van een terrein (`een_bedrijf` is 1), dan staat er geen verbruik in GWh.
- In de buurttabellen zijn aantallen afgerond op vijftallen, zoals het CBS doet. Een 1 betekent één tot en met vier.

## Voorwaarden

De tabellen zijn voor een deel afgeleid van OpenStreetMap en vallen daarom onder de ODbL 1.0: © OpenStreetMap-bijdragers, Overture Maps Foundation. Ook gebruikt: CBS (CC BY 4.0), IBIS (CC0) en de energiegebiedsprofielen van de gezamenlijke netbeheerders. `sectorprofielen.csv` is een bewerking van profielen van Liander (bron: Liander 2024).
