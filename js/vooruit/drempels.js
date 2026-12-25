/**
 * Wat er eerst moet veranderen voordat een scenario werkelijkheid kan worden: beleid, wetten, geld, net, ruimte en uitvoering.
 * Elk punt heeft een voorwaarde op het scenario van de bezoeker (`als`), de tekst rekent mee, en er staat bij wie aan zet is.
 * De feiten komen uit openbare bronnen; bij elk punt staat de link. Wat er nodig is om de drempel weg te nemen, is onze duiding.
 */
import { html, nl, icoon, opsom } from '../kern/basis.js';
import { laadBeleid } from '../inhoud/beleid.js';
import { NU, MOLEN, PER_HA } from './opwekplan.js';

export const SOORT = {
  beleid: ['Beleid', 'uitwerken', 'Afspraken en visies van provincie en gemeenten'], wet: ['Wet en vergunning', 'erfgoed', 'Regels waar iedereen aan vastzit'], geld: ['Geld', 'werken', 'Wie betaalt, en wanneer'],
  net: ['Het net', 'net', 'Kabels, stations en opslag'], uitvoering: ['Uitvoering', 'klok', 'Mensen, materiaal en draagvlak'],
};
const BRON = {
  visie: ['Energievisie 2050 van de provincie', 'https://www.provincie.drenthe.nl/publish/pages/143437/energievisie_2050_een_bouwsteen_voor_de_omgevingsvisie.pdf'],
  cfd: ['Solar Magazine over de nieuwe contracten', 'https://solarmagazine.nl/nieuws-zonne-energie/i44784/kabinet-bevestigt-eerste-cfd-openstellingsronde-voor-zonnepanelen-en-windmolens-start-in-2027'],
  dak: ['Studie naar draagkracht van daken, 2021', 'https://solarmagazine.nl/nieuws-zonne-energie/i25958/nieuwe-studie-85-procent-grote-daken-na-kleine-aanpassing-geschikt-voor-zonnepanelen'],
  rij: ['Solar Magazine over de wachtrij', 'https://solarmagazine.nl/nieuws-zonne-energie/i44985/bijna-15-500-transportverzoeken-wachten-op-stroom-kabinet-mist-overzicht-naar-sector-en-bedrijfstype'],
};

/** De drempels bij dit scenario: [{soort, kop, tekst, doen, wie, bron}]. */
export async function drempels(b) {
  const { regels, gemeenten, res } = await laadBeleid(), R = id => { const r = regels.find(x => x.id === id); return [r.naam, r.link]; };
  const st = b.opwek, heeft = id => b.heeft(id), uit = [], voeg = (soort, kop, tekst, doen, wie, ...bron) => uit.push({ soort, kop, tekst, doen, wie, bron }), rond = (v, op) => nl(Math.round(v / op) * op);
  const nee = k => Object.entries(gemeenten).filter(([, g]) => g[k].houding === 'nee').map(([n]) => n).sort(), meerWind = st.wind - NU.wind, meerLand = st.land - NU.land, molens = Math.round(meerWind / MOLEN), ha = st.land / NU.land * NU.ha, mag = Object.values(gemeenten).reduce((t, g) => t + g.zonha, 0), meerDak = st.dak - 1733;

  /* beleid */
  if (meerLand > 60) voeg('beleid', 'Er is meer zonnepark nodig dan afgesproken', `Dit scenario telt ongeveer ${rond(ha, 50)} hectare zonnepark. Er ligt nu ruim ${rond(NU.ha, 50)} hectare. Het ontwerp van de provinciale regels noemde in 2021 hoogstens ${nl(mag)} hectare voor alle gemeenten samen.`, ha > mag ? 'De provinciale regels over het aantal hectares aanpassen, of de panelen ergens anders leggen.' : 'De ruimte die er nog is, verdelen over gemeenten.', 'Provinciale Staten en gemeenteraden', R('zonregel'));
  if (meerWind > 20) voeg('beleid', 'Niet elke gemeente wil nieuwe windparken', `Er zijn ongeveer ${nl(molens)} grote molens extra nodig. De visies van ${opsom(nee('wind'))} zeggen nu nee; in Borger-Odoorn geldt dat tot 2030. Ook de provincie wil na de RES niets groots erbij.`, 'Samen kiezen waar het wel kan, en dat in omgevingsvisies vastleggen.', 'Provincie en gemeenten', R('windregel'), BRON.visie);
  if (heeft('opwek-nu') || (heeft('geen-zonneparken') && !heeft('wind-dubbel'))) voeg('beleid', 'De afspraak uit de RES wordt niet gehaald', `Drenthe sprak af in 2030 ${nl(res.doel, 2)} TWh per jaar op te wekken. In ${res.peil} was ${nl(res.klaar)}% daarvan klaar. Zonder nieuwe parken moet de rest van daken komen.`, 'De afspraak opnieuw maken, of het verschil op daken vinden.', 'Partners van de RES', BRON.visie);
  if (st.smr) voeg('beleid', 'Er is geen plek voor een kleine kerncentrale', 'De provincie sluit een kleine kerncentrale vooraf niet uit, maar koos geen plek. Het kabinet kijkt nu naar de Eemshaven en Gelderland. Stroom zou er rond 2040 zijn.', 'Een plek laten opnemen in het onderzoek van het Rijk, met koelwater en een zware netaansluiting.', 'Rijk, provincie en gemeente', R('kern'), BRON.visie);
  if (!heeft('geen-warmtenet')) voeg('beleid', heeft('startanalyse') || heeft('lokaal') ? 'Ruim vier op de tien woningen op een warmtenet' : 'Een op de vijf woningen op een warmtenet', `Zoveel gebruikt dit scenario. Gemeenten als Tynaarlo en De Wolden vinden een groot net bij hen niet passen; Assen wil er juist een voor de hele stad.`, 'Per wijk kiezen in het warmteprogramma, en dat naast dit aandeel leggen.', 'Gemeenten', R('wgiw'));

  /* wet */
  if (meerWind > 20) voeg('wet', 'De landelijke regels voor windmolens zijn er nog niet', 'Aangekondigd is een afstand tot huizen van twee keer de hoogte van de molen. Tot die regel geldt, moet een gemeente eigen normen onderbouwen.', 'De regels vaststellen, en daarna de plekken opnieuw bekijken.', 'Rijk', R('windnorm'));
  if (meerWind > 20 || meerLand > 300) voeg('wet', 'Elk plan moet eerst de natuur onderzoeken', 'Vogels en beschermde natuur zijn door Europese regels beschermd. Voor windmolens is vaak een heel jaar onderzoek nodig, en ook een plan buiten een natuurgebied kan een vergunning nodig hebben.', 'Vroeg onderzoek doen voor meer plekken tegelijk.', 'Initiatiefnemers, met de provincie', R('vogel'), R('habitat'));
  voeg('wet', 'Stikstof vertraagt de bouw', 'Ook de bouw van stations, leidingen, huizen en parken kan stikstof uitstoten bij kwetsbare natuur.', 'Schoon bouwen, en ruimte vrijmaken voor projecten die het net helpen.', 'Rijk en provincie', R('stikstof'));
  if (!heeft('geen-warmtenet')) voeg('wet', 'Een warmtenet moet voor meer dan de helft publiek zijn', 'Dat regelt de Wet collectieve warmte vanaf 1 januari 2027.', 'Samen een warmtebedrijf opzetten, of aansluiten bij een ander.', 'Gemeenten en provincie', R('wcw'));
  if (st.smr) voeg('wet', 'Een vergunning voor kernenergie duurt jaren', 'De Kernenergiewet stelt eisen aan veiligheid, afval en omgeving. Volgens de planning van het kabinet volgt na 2028 een definitieve keuze voor plekken.', 'Vergunning, veiligheidsregio en opslag van afval regelen.', 'Rijk', R('kern'));
  if (heeft('hybride') || heeft('geen-warmtenet')) voeg('wet', 'Bodemwarmte mag niet overal', 'Waar het grondwater wordt beschermd, mag een bodemwarmtepomp niet. Een luchtwarmtepomp mag wel, maar vraagt op koude dagen meer stroom.', 'Per wijk vooraf aangeven welke warmtepomp kan.', 'Gemeenten en provincie', R('diep'));

  /* geld */
  if (meerWind > 20 || meerLand > 60 || meerDak > 100) voeg('geld', 'De subsidie voor zon en wind verandert', 'Vanaf 2027 komen er contracten waarbij de maker van stroom een vaste prijs krijgt en bij hoge prijzen terugbetaalt. Zonneprojecten kleiner dan 200 kilowattpiek krijgen dan geen landelijke subsidie meer. De wet moet nog door de Kamers.', 'De wet afronden, en kijken of kleinere daken zonder subsidie uit kunnen.', 'Rijk', BRON.cfd);
  if (!heeft('geen-warmtenet')) voeg('geld', 'Een warmtenet moet betaalbaar zijn', 'De buizen liggen er tientallen jaren en worden vooraf betaald. Of een net uit kan, hangt af van hoeveel woningen meedoen.', 'Garanties en een eerlijke bijdrage per woning afspreken voordat de straat opengaat.', 'Gemeenten, Rijk en woningcorporaties', R('wcw'));
  if (heeft('isolatie')) voeg('geld', 'Alle oude woningen een kwart zuiniger', 'Dat is vooral een rekening voor bewoners en woningcorporaties. De winst komt pas later, in lagere kosten.', 'Aanpak per wijk, met leningen en subsidies die er al zijn.', 'Gemeenten, corporaties en bewoners', R('epbd'));
  if (heeft('thuisbatterijen')) voeg('geld', 'Een thuisbatterij moet lonen op het juiste moment', 'Een batterij helpt het net alleen als hij laadt en levert op de uren waarop dat nodig is. De prijs moet dat belonen.', 'Tarieven die per uur verschillen.', 'Toezichthouder en netbeheerders', R('energiewet'));

  /* net */
  voeg('net', 'Het stroomnet zit vol', `In Nederland stonden op 1 juli 2026 bijna 15.500 aanvragen in de rij voor extra stroom. ${b.aan.length && !b.klein('net.hv_terug') && b.pct('net.hv_terug') > 3 ? `Jouw keuzes maken de hoogste teruglevering op hoogspanning ${nl(b.pct('net.hv_terug'))}% hoger dan in het landelijke scenario.` : 'Ook in Drenthe is er op veel plekken een wachtrij.'}`, 'Stations op tijd bouwen, en opwek, opslag en gebruik bij hetzelfde station zetten.', 'Netbeheerders, provincie en gemeenten', BRON.rij);
  if (!heeft('geen-batterijen')) voeg('net', 'Ruimte voor grote batterijen', 'Het scenario rekent met ruim 1.100 MW aan losse batterijen in Drenthe. In het buitengebied mag een grote batterij alleen bij een station, bedrijf of energiepark, en hij mag het net niet zwaarder belasten.', 'Plekken bij stations vrijhouden, met regels voor veiligheid.', 'Gemeenten, provincie en netbeheerders', R('opslag'));
  if (heeft('thuis-laden') || heeft('geen-warmtenet')) voeg('net', 'De kabel in de straat moet zwaarder', heeft('thuis-laden') ? 'Als veel mensen na het werk thuis laden, valt de vraag in de straat vaker samen.' : 'Zonder warmtenetten krijgt elk huis een eigen oplossing. Op koude dagen vragen warmtepompen dan tegelijk stroom.', 'Slim laden standaard maken, en de straat maar één keer openmaken.', 'Netbeheerders en gemeenten', R('energiewet'));
  if (heeft('waterstof')) voeg('net', 'Waterstof heeft een leiding en een afnemer nodig', 'Een fabriek van 500 MW helpt alleen als er een waterstofleiding, water en genoeg klanten dichtbij zijn.', 'Fabriek, leiding en industrie tegelijk plannen.', 'Rijk, provincie en industrie', ['Waterstofleiding in de ruimtelijke opgaven', '#thema/ruimte']);
  if (heeft('niet-aftoppen')) voeg('net', 'Panelen aftoppen is nu juist een oplossing', 'Door de hoogste piek van zonnepanelen af te knippen, past er meer opwek op hetzelfde net. Zonder aftoppen moet het net zwaarder.', 'Kiezen: meer kabels, of af en toe een beetje zon laten liggen.', 'Netbeheerders en eigenaren', R('energiewet'));
  if (b.plek === 'ver' && (meerWind > 20 || meerLand > 60)) voeg('net', 'Opwek ver van de vraag vraagt meer kabels', 'Waar weinig mensen wonen, zijn de kabels dun. De stroom moet dan verder reizen naar wie hem gebruikt.', 'Nieuwe kabels en stations meebetalen vanuit de parken.', 'Netbeheerders en initiatiefnemers', R('energiewet'));

  /* uitvoering */
  if (meerDak > 100) voeg('uitvoering', 'Niet elk dak kan panelen dragen', `Dit scenario legt ongeveer ${rond(st.dak, 10)} MW op daken. Van de grote daken in Nederland kan ongeveer 40% panelen zo dragen. Bij 45% is een lichte aanpassing nodig, bij 15% een zware.`, 'Constructeurs langs de grote daken sturen, en meeliften als een dak toch vernieuwd wordt.', 'Eigenaren, met gemeenten', BRON.dak, R('epbd'));
  if (meerWind > 20 || meerLand > 60) voeg('uitvoering', 'De omgeving moet mee willen doen', 'Het streven is dat bewoners en bedrijven uit de buurt de helft van een nieuw park bezitten. Afdwingen kan een gemeente dat niet.', 'Vroeg beginnen met een lokale coöperatie.', 'Gemeenten en initiatiefnemers', R('energiewet'));
  if (b.plek === 'dicht' && (meerWind > 20 || meerLand > 60)) voeg('uitvoering', 'Stroom delen met de buren', 'Opwek dicht bij de vraag werkt het best als buren die stroom ook echt krijgen. Dat mag sinds 2026, maar nu moeten ze nog dezelfde leverancier hebben.', 'Delen eenvoudiger maken, en hulp bieden bij het opzetten.', 'Rijk en gemeenten', R('energiewet'));
  if (heeft('datacenters')) voeg('beleid', 'Datacenters mogen niet groeien', 'Het scenario verwacht er in 2050 veel meer. Of dat gebeurt, bepalen vooral markt en Rijk.', 'Afspreken wie voorrang krijgt op schaarse stroom.', 'Rijk en gemeenten', R('eed'));
  return uit;
}

export function drempelblad(l) {
  const per = Object.keys(SOORT).map(k => [k, l.filter(x => x.soort === k)]).filter(([, q]) => q.length);
  return html`<div class="drempels">${per.map(([k, q]) => html`<section><h3>${icoon(SOORT[k][1])}<span>${SOORT[k][0]}<small>${SOORT[k][2]}</small></span></h3><ul>${q.map(x => html`<li><details><summary><b>${x.kop}</b><span>Aan zet: ${x.wie}</span></summary><div><p>${x.tekst}</p><p><b>Wat kan helpen:</b> ${x.doen}</p><p class="klein stiller">Bron: ${x.bron.map(([n, a], i) => html`${i ? '; ' : ''}<a href="${a}" ${a[0] === '#' ? '' : html`rel="noopener"`}>${n}</a>`)}</p></div></details></li>`)}</ul></section>`)}</div>`;
}
/** Dezelfde lijst als gewone tekst, om in een document te plakken. */
export const drempeltekst = l => Object.keys(SOORT).flatMap(k => { const q = l.filter(x => x.soort === k); return q.length ? ['', SOORT[k][0], ...q.map(x => `- ${x.kop}. ${x.tekst} Wat kan helpen: ${x.doen} Aan zet: ${x.wie}. Bron: ${x.bron.map(([n, a]) => a[0] === '#' ? n : `${n} (${a})`).join('; ')}`)] : []; }).join('\n').trim();
