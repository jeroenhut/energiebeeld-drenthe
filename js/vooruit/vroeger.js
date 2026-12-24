/** Energie in Drenthe vanaf 1500: rekent met data/vroeger.json en tekent de feiten, de verantwoording en de grafieken bij het stroombeeld. */
import { html, zet, nl, icoon } from '../kern/basis.js';
import { json } from '../kern/data.js';
import { JAREN, SOORT } from '../kern/etm.js';
import { BRON, KLEUR, plek } from '../inhoud/etm.js';
import { VROEGER, KERNJAREN, HARD, VERHAAL, EEUWDELEN, OPVALT, herkomst, zeker } from '../inhoud/vroeger.js';
import { provinciestrook, strookleg } from './beelden.js';
import { adres } from '../paginas/vooruit.js';

/** De jaren in beeld: een keuze, of alle tien. */
export const jarenlijst = alle => alle ? [...VROEGER, ...JAREN] : KERNJAREN;
const WEG = ['uitvoer', 'afgeregeld'];
export const pj = v => nl(v, v < 1 ? 2 : v < 10 ? 1 : 0);
const som = (l, f) => l.filter(f).reduce((t, x) => t + x[2], 0);

/** De cijfers van alle tien jaren. Stroom die Drenthe uitgaat of niet wordt opgewekt, telt niet als gebruik; die gaat af van zon en wind. */
export class Eeuwen {
  constructor(vroeger, stromen, inwoners) { Object.assign(this, { vroeger, stromen, inwoners }); }
  static async laad() {
    const [vroeger, stromen, schuifjes] = await Promise.all([json('vroeger'), json('etm/stromen'), json('etm/schuifjes')]);
    const w = schuifjes.find(x => x.id === 'households_number_of_inhabitants').w.PV22;
    return new Eeuwen(vroeger, stromen.PV22, Object.fromEntries(JAREN.map((j, i) => [j, w[i] * 1e6])));
  }
  lijst(j) { return this.vroeger[j]?.stromen || this.stromen[SOORT[j]]; }
  mensen(j) { return this.vroeger[j]?.inwoners || this.inwoners[j]; }
  /** PJ uit een bron, naar alles of alleen naar de genoemde gebruikers. */
  stroom(j, van, ...naar) { return som(this.lijst(j), x => x[0] === van && (!naar.length || naar.includes(x[1]))); }
  bruto(j) { return som(this.lijst(j), x => BRON[x[0]]); }
  weg(j) { return som(this.lijst(j), x => WEG.includes(x[1])); }
  tot(j) { return this.bruto(j) - this.weg(j); }
  per(j) { return this.tot(j) * 1e6 / this.mensen(j); }
  deel(j, bron) { return this.stroom(j, bron) / this.tot(j); }
  bodem(j, soort) { return this.vroeger[j].bodem[soort]; }
  /** PJ per groep van de grafiek. */
  groepen(j) { return EEUWDELEN.map(([id, naam, bronnen, kleur]) => ({ id, naam, kleur: KLEUR(kleur), v: Math.max(0, bronnen.reduce((t, b) => t + this.stroom(j, b), 0) - (id === 'zon' ? this.weg(j) : 0)) })); }
  groep(j, id) { return this.groepen(j).find(x => x.id === id).v / this.tot(j); }
  grootste(j) { return Object.keys(BRON).map(b => [b, this.stroom(j, b)]).sort((a, b) => b[1] - a[1])[0]; }
}

/** Vier cijfers, het verhaal en de verantwoording van één jaar. */
export function jaarblok(e, j) {
  const [bron, v] = e.grootste(j), { marge, lijst } = e.vroeger[j];
  return html`<p class="jaarverhaal">${VERHAAL[j](e)}</p>
    <dl class="feiten vier">
      <div><dt>Energie in heel Drenthe</dt><dd class="getal">${pj(e.tot(j))} <small>PJ</small></dd><dd class="klein stil">in 2023: ${pj(e.tot(2023))}</dd></div>
      <div><dt>Per inwoner</dt><dd class="getal">${nl(e.per(j))} <small>GJ</small></dd><dd class="klein stil">in 2023: ${nl(e.per(2023))}</dd></div>
      <div><dt>Inwoners</dt><dd class="getal">${nl(e.mensen(j))}</dd><dd class="klein stil">in 2023: ${nl(e.mensen(2023))}</dd></div>
      <div><dt>Grootste bron</dt><dd class="getal">${BRON[bron]}</dd><dd class="klein stil">${nl(v / e.tot(j) * 100)}% van alle energie</dd></div></dl>
    <details class="uitklap"><summary>Zo is ${j} berekend</summary><div><p>${zeker(marge)}. Net als bij de latere jaren telt wat in Drenthe zelf wordt gebruikt. Voor paarden en ossen telt het voer, zoals voor een trekker de diesel telt; het eten van mensen telt niet mee.</p>
      <div class="schuif" style="margin-top:14px"><table class="rekenlijst"><thead><tr><th scope="col">Wat</th><th scope="col" class="r">Getal</th><th scope="col">Hoe zeker</th><th scope="col">Toelichting</th></tr></thead><tbody>
      ${lijst.map(([naam, w, eenheid, soort, bron, uitleg]) => html`<tr><td>${naam}</td><td class="r">${w == null ? '' : getal(w, eenheid)}</td><td>${HARD[soort]}</td><td>${uitleg}${bron ? html`${uitleg ? '. ' : ''}<a href="#bronnen?b=${bron}">Bron</a>` : ''}</td></tr>`)}</tbody></table></div>
      <p class="klein stil" style="margin-top:12px">Weet je een beter cijfer? De lijst en de berekening staan <a href="https://github.com/jeroenhut/energiebeeld-drenthe/blob/main/bronnen/eigen/vroeger.csv" rel="noopener">open op GitHub</a>.</p></div></details>`;
}
const getal = (w, eenheid) => `${nl(w, Number.isInteger(w) ? 0 : w < 1 ? 2 : 1)}${eenheid === '%' ? '%' : eenheid ? ' ' + eenheid : ''}`;

/* ---------- de jaren naast elkaar ---------- */
const lees = (e, j) => `${j}: ${pj(e.tot(j))} PJ. ${e.groepen(j).filter(g => g.v / e.tot(j) >= .005).sort((a, b) => b.v - a.v).map((g, i) => `${i ? g.naam.toLowerCase() : g.naam} ${nl(g.v / e.tot(j) * 100)}%`).join(', ')}.`;
const leesPer = (e, j) => `${j}: ${nl(e.per(j))} GJ per inwoner, met ${nl(e.mensen(j))} inwoners.`;
/** Een kolom per jaar; maat geeft het getal, inhoud de vlakken in de kolom. */
function kolommen(jaren, maat, inhoud, tekst, label, soort = '') {
  const top = Math.max(...jaren.map(maat));
  return html`<ol class="kolommen ${soort}" style="--n:${jaren.length}">${jaren.map(j => html`<li><a href="${adres('nu', 'drenthe', j)}" data-j="${j}" aria-label="${label(j)}"><b>${tekst(maat(j))}</b><span class="staaf" style="height:${(maat(j) / top * 100).toFixed(2)}%">${inhoud(j)}</span></a><small aria-hidden="true">${j}</small></li>`)}</ol>`;
}
/** Per soort cijfer het aantal jaren op rij. */
const soorten = jaren => [...new Set(jaren.map(herkomst))].map(naam => [naam, jaren.filter(j => herkomst(j) === naam).length]);
const gestapeld = (e, jaren) => html`${kolommen(jaren, j => e.tot(j), j => e.groepen(j).filter(g => g.v > 0).map(g => html`<i style="flex-grow:${g.v.toFixed(3)};background:${g.kleur}"></i>`), pj, j => lees(e, j))}
  <div class="eeuwsoort" style="--n:${jaren.length}" aria-hidden="true">${soorten(jaren).map(([naam, n]) => html`<span style="grid-column:span ${n}">${naam}</span>`)}</div>
  <p class="eeuwlees"></p>
  <ul class="stapelleg">${EEUWDELEN.map(([, naam, , k]) => html`<li><i style="background:${KLEUR(k)}"></i>${naam}</li>`)}</ul>`;
/** Onder de kolommen staat het jaar dat je aanwijst, en anders het jaar dat vast() geeft. */
function wijsbaar(el, toon, vast) {
  const wijs = ev => { const a = ev.target.closest('[data-j]'); toon(a ? +a.dataset.j : vast()); };
  el.addEventListener('pointerover', wijs); el.addEventListener('focusin', wijs); el.addEventListener('pointerleave', () => toon(vast()));
  toon(vast());
}

/** De sectie onder het stroombeeld. Geeft een functie terug die het gekozen jaar aanwijst. */
export function eeuwbeeld(el, e) {
  let gekozen = 2050, jaren = null, regel, regelPer;
  const toon = j => { regel.textContent = lees(e, j); regelPer.textContent = leesPer(e, j); };
  const bouw = () => { zet(el, html`<header><h2>Van turf naar zon, op één schaal</h2><p>De energie die Drenthe zelf gebruikt, van ${jaren[0]} tot het scenario voor 2050. Klik op een jaar om de stromen te zien. De jaren staan op gelijke afstand, ook al zit er de ene keer een eeuw tussen en de andere keer dertien jaar.</p>
      <p><button type="button" class="knop stil2 klein2" data-allejaren aria-pressed="${jaren.length > KERNJAREN.length}">${jaren.length > KERNJAREN.length ? 'Minder jaren' : 'Alle jaren, vanaf 1500'}</button></p></header>
    <div class="eeuwen">
      <figure class="kaartje"><figcaption><h3>Heel Drenthe</h3><p class="klein stil">petajoule per jaar</p></figcaption>${gestapeld(e, jaren)}</figure>
      <figure class="kaartje"><figcaption><h3>Per inwoner</h3><p class="klein stil">gigajoule per jaar</p></figcaption>
        ${kolommen(jaren, j => e.per(j), () => html`<i></i>`, nl, j => leesPer(e, j), 'enkel')}
        <p class="eeuwlees"></p>
        <p class="klein stil">Eén gigajoule is 278 kWh, of ruim 28 m³ aardgas.</p></figure>
    </div>
    <ol class="opvalt">${OPVALT.map(f => { const [kop, tekst] = f(e); return html`<li><h3>${kop}</h3><p>${tekst}</p></li>`; })}</ol>`); [regel, regelPer] = el.querySelectorAll('.eeuwlees'); };
  jaren = jarenlijst(false); bouw(); wijsbaar(el, toon, () => gekozen);
  return (j, lijst) => {
    if (lijst.length !== jaren.length) { const terug = el.contains(document.activeElement); jaren = lijst; bouw(); if (terug) el.querySelector('[data-allejaren]').focus(); }
    gekozen = j; toon(j); el.querySelectorAll('[data-j]').forEach(a => a.toggleAttribute('data-nu', +a.dataset.j === j));
  };
}

/** Het blok op de hoofdpagina: dezelfde jaren, met ernaast waarin Drenthe verschilt van de andere provincies. */
export async function tijdblok(el) {
  const [e, b] = await Promise.all([Eeuwen.laad(), json('buren')]), K = Object.fromEntries(b.k.map(k => [k.id, k])), meest = id => plek(K[id]) === 'hoogste van alle provincies';
  if (!el.isConnected) return;
  zet(el, html`<header><h2>Van turf naar zon, en anders dan de buren</h2><p>Drenthe wisselde al vaker van energiebron. Rond 1900 ging er turf naar het hele land, na 1950 kwamen aardgas en olie, en nu komen zon en wind op. Hoe dat uitpakt, verschilt per provincie.${meest('zoni') && meest('gasw') ? ' Nergens liggen per inwoner zoveel zonnepanelen als in Drenthe, en nergens gebruikt een woning zoveel aardgas.' : ''}</p></header>
    <div class="eeuwen">
      <figure class="kaartje"><figcaption><h3>Wat Drenthe gebruikt, van 1800 tot 2050</h3><p class="klein stil">In petajoule per jaar. Klik op een jaar voor de stromen.</p></figcaption>${gestapeld(e, KERNJAREN)}
        <p><a class="knop stil2 klein2" href="#vooruit/nu?j=1900&amp;naar=eeuwen">Bekijk elk jaar van dichtbij ${icoon('pijl')}</a></p></figure>
      <div class="kaartje"><h3>Waarin Drenthe verschilt</h3><p class="klein stil">Elk streepje is een provincie.</p>${strookleg()}
        <ul class="straksbuur">${['zoni', 'gasw', 'auto', 'dicht'].map(id => html`<li><a class="strook" href="#vooruit/buren?naar=c-${id}">${provinciestrook(K[id])}</a></li>`)}</ul>
        <p><a class="knop stil2 klein2" href="#vooruit/buren">Vergelijk met de buren ${icoon('pijl')}</a></p></div>
    </div>`);
  wijsbaar(el, j => { el.querySelector('.eeuwlees').textContent = lees(e, j); }, () => 2023);
}
