/** Voorbeeld bij Coevorden: overdag draait een bedrijventerrein op zonneparken in de buurt, na zonsondergang komt de stroom van buiten. */
import { html, zet, $, nl, icoon, datum } from '../kern/basis.js';
import { json } from '../kern/data.js';
import { laadModel } from '../kern/model.js';
import { Landschap } from '../kaart/landschap.js';
import { klokTijd } from '../kaart/klok.js';
import { Zondag, zondag, mwh } from '../verhaal/zondag.js';

/** Bij elk hoofdstuk hoort een dag en het kwartier waarop de klok begint; daarna speelt die gewoon door. */
const STAPPEN = [
  { dag: 'zomer', kwart: 40, draai: -.25 }, { dag: 'zomer', kwart: 46, draai: -.4 }, { dag: 'zomer', kwart: 73, draai: -.1 },
  { dag: 'zomer', kwart: 86, draai: .15 }, { dag: 'winter', kwart: 40, draai: -.2 }, { dag: 'zomer', kwart: 66, draai: -.3 },
];

export async function toon(el) {
  const kop = document.querySelector('.kop'), opruimen = [() => kop.classList.remove('nacht')], klaar = () => opruimen.forEach(f => f());
  kop.classList.add('nacht');
  const [m, d, osm, ruimte, wegen] = await Promise.all([laadModel(), json('zonnepark'), json('lagen/osm'), json('lagen/ruimte'), json('lagen/osm-wegen')]);
  if (!el.isConnected) return klaar;
  const z = new Zondag(d), station = wegen.stations[z.gebied];
  zet(el, pagina(z));
  const verhaal = $('.verhaal', el), L = new Landschap($('.ls', verhaal), m.kaart, { vast: true });
  opruimen.push(() => L.weg(), zondag(verhaal, { L, m, z, osm, terreinen: ruimte.terreinen, station, knoop: wegen.knopen[station[2]], stappen: STAPPEN }));
  return klaar;
}

function pagina(z) {
  const { zomer: s, winter: w } = z.per, dag = x => datum(x.datum).replace(/ \d{4}$/, ''), deel = (a, b) => nl(mwh(a) / mwh(b) * 100) + '%', mw = (r, uur) => nl(r[uur * 4], r[uur * 4] < 10 ? 1 : 0);
  const reeks = [...s.buiten.keys()], zonder = reeks.filter(i => s.buiten[i] < .05), eerste = klokTijd(zonder[0]), laatste = klokTijd(zonder.at(-1) + 1);
  const piek = Math.max(...s.over), eruit = -Math.min(...s.gebied), erin = Math.max(...s.gebied), pieknodig = Math.max(...s.nodig), minnodig = Math.min(...s.nodig), avond = Math.max(...s.gebied.slice(72)), wanneer = klokTijd(s.gebied.indexOf(avond));
  return html`
<section class="verhaal voorbeeld" data-licht="nacht" aria-label="Van zonnepark naar bedrijventerrein">
  <div class="toneel"><div class="ls" aria-hidden="true"></div><div data-klok></div></div>
  <div class="hoofdstukken">
    <article class="hs hero" data-stap="0"><div>
      <p class="kruimel"><a href="#thema/opwek">Zon en wind</a> / Voorbeeld</p>
      <h1>Van zonnepark naar bedrijventerrein</h1>
      <p class="intro">Bij Coevorden liggen grote zonneparken op een paar kilometer van de bedrijventerreinen ROC en Europark. Overdag kan het terrein op de zon van de buren draaien. Gaat de zon onder, dan draait de stroom om.</p>
      <p class="hint klein">De goudkleurige vlakken zijn zonneparken, de lichte omlijning is het bedrijventerrein. Sleep de kaart opzij om te draaien, tik op een blok voor het cijfer.</p>
    </div></article>
    <article class="hs" data-stap="1"><div>
      <h2>Overdag komt alles uit de buurt</h2>
      <p>Op ${datum(s.datum)} had het terrein steeds tussen de ${nl(minnodig)} en ${nl(pieknodig)} megawatt nodig. Van ${eerste} tot ${laatste} kwam dat vrijwel helemaal van dichtbij, vooral van de zonneparken.</p>
      <p>Die hadden veel meer over: op het hoogste punt ${nl(piek)} megawatt. Wat Coevorden zelf niet gebruikte, ging via het station het hoogspanningsnet op. Samen met de zon uit andere buurten was dat tot ${nl(eruit)} megawatt.</p>
    </div></article>
    <article class="hs" data-stap="2"><div>
      <h2>De zon zakt en de stroom draait om</h2>
      <p>Om 18:00 hebben de parken nog ${mw(s.over, 18)} megawatt over, om 19:00 is dat ${mw(s.over, 19)}, om 20:00 ${mw(s.over, 20)} en om 21:00 ${mw(s.over, 21)}. Het terrein vraagt intussen gewoon door.</p>
      <p>Station Coevorden gaat in die uren van leveren naar halen: van ${nl(-s.gebied[72])} megawatt eruit om 18:00 naar ${nl(avond)} megawatt erin om ${wanneer}. Het net moet dus twee kanten op groot genoeg zijn.</p>
    </div></article>
    <article class="hs" data-stap="3"><div>
      <h2>’s Nachts komt alles van buiten</h2>
      <p>Na zonsondergang haalt het terrein al zijn stroom via het station van het landelijke net. Over de hele dag kwam ${deel(s.zon, s.nodig)} van de zonneparken en ${deel(s.buiten, s.nodig)} van buiten.</p>
      <p>Tegelijk stuurden de parken die dag ${nl(mwh(s.weg))} megawattuur weg, ruim ${nl(Math.floor(mwh(s.weg) / mwh(s.buiten)))} keer zoveel als het terrein van buiten nodig had. Er is dus genoeg zon, alleen niet op het goede moment.</p>
    </div></article>
    <article class="hs" data-stap="4"><div>
      <h2>In de winter valt er weinig te delen</h2>
      <p>Op ${datum(w.datum)}, een donkere dag met weinig wind, hadden de parken samen hoogstens ${nl(Math.max(...w.over), 1)} megawatt over. Het meeste daarvan ging naar buurten die nog dichterbij liggen. Het terrein haalde ${deel(w.buiten, w.nodig)} van zijn stroom van buiten.</p>
      <p>Over een heel jaar viel ${nl(z.dekking * 100)}% van de vraag van het terrein samen met stroom die de parken over hadden.</p>
    </div></article>
    <article class="hs" data-stap="5"><div>
      <h2>Wat je hiervan leert</h2>
      <p>Een zonnepark naast een bedrijventerrein scheelt overdag transport over het hoogspanningsnet. Voor de avond is opslag of schuiven met de vraag nodig: op deze zomerdag ging het om ongeveer ${nl(mwh(s.buiten))} megawattuur. In de winter helpt dat niet, want dan is er niets over om op te slaan.</p>
      <p>Of partijen echt samen kunnen, hangt af van de aansluitingen, de contracten en de bedrijven zelf. Dat zoek je uit in een gebiedsuitwerking.</p>
      <ul class="verderop">
        <li><a href="#gebied/coevorden?dag=zomer">Speel een dag af in heel Coevorden ${icoon('pijl')}</a></li>
        <li><a href="#uitwerken/coevorden">Bekijk het dossier van Coevorden ${icoon('pijl')}</a></li>
        <li><a href="#thema/flex">Waar kan dit nog meer in Drenthe? ${icoon('pijl')}</a></li>
      </ul>
      <p class="klein bij">Dit is een berekening, geen meting van wie aan wie levert. Gemeten is per kwartier wat elke buurt van het net haalt en teruglevert. Een buurt met stroom over levert in de berekening eerst aan de dichtstbijzijnde buurt die stroom nodig heeft. De cijfers van de parken zijn die van de twee buurten waar ze hun stroom terugleveren; daar staan ook een paar windmolens. Het bedrijventerrein is de buurt De Heege en De Mars; welke bedrijven er stroom gebruiken, is niet te zien. Bron: <a href="#bronnen?b=netbeheerders-kwartierdata">Gezamenlijke netbeheerders 2026</a>. Lijnen en zonneparken: <a href="#bronnen?b=osm">© OpenStreetMap-bijdragers</a>.</p>
    </div></article>
  </div>
</section>`;
}
