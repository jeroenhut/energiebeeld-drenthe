/**
 * Wat de provincie en de gemeenten zelf over energie hebben opgeschreven, en aan welke regels van Europa, het Rijk en de provincie
 * ze gebonden zijn. Samengevat uit openbare stukken (bronnen/eigen/visies.json en regels.json); bij alles staat een link naar het stuk zelf.
 */
import { html, nl, icoon, opsom, datum } from '../kern/basis.js';
import { json } from '../kern/data.js';
import { bronregel } from '../paginas/bronnen.js';

let klaar;
export const laadBeleid = () => klaar ||= json('beleid').catch(e => { klaar = null; throw e; });

/** Hoe een gemeente of de provincie tegenover nieuwe opwek of een warmtenet staat. Het teken verschilt per vorm, niet alleen per kleur. */
export const HOUDING = { ja: 'Ja, met plannen', mits: 'Onder voorwaarden', nee: 'Geen nieuwe grote parken', open: 'Geen uitspraak' };
const VAK = { wind: ['wind', 'Windmolens'], zon: ['opwek', 'Zonneparken'], warmte: ['warmte', 'Warmte'] };
/** Welke onderwerpen uit de visies bij een thema horen. */
const BIJ = { opwek: ['wind', 'zon'], warmte: ['warmte'], wonen: ['warmte'], ruimte: ['wind', 'zon', 'warmte'] };
export const houding = (h, tekst = true) => html`<span class="houding ${h}"><i aria-hidden="true"></i>${tekst ? HOUDING[h] : html`<span class="vh">${HOUDING[h]}</span>`}</span>`;

const stukken = v => html`<ul class="stukken">${v.stukken.map(s => html`<li>${s.link ? html`<a href="${s.link}" rel="noopener">${s.naam}</a>` : html`<b>${s.naam}</b>`}<span>${s.stand}, ${s.datum.length > 7 ? datum(s.datum) : s.datum.length === 7 ? datum(s.datum + '-01').replace(/^\d+ /, '') : s.datum}</span></li>`)}</ul>`;
const rijen = (v, welke) => html`<dl class="visie">${welke.map(k => html`<div><dt>${icoon(VAK[k][0])}<span>${VAK[k][1]}</span></dt><dd><p class="visiekop"><b>${v[k].kort}</b>${houding(v[k].houding)}</p><p>${v[k].tekst}</p></dd></div>`)}</dl>`;

/** De visies voor een gebied: in een gemeente wat die gemeente wil, voor heel Drenthe alle gemeenten naast elkaar. */
export async function visieblok(m, i, thema) {
  const d = await laadBeleid(), g = m.gebieden[i], gem = i ? m.gemeenteVan(i) : null, welke = thema ? BIJ[thema] : ['wind', 'zon', 'warmte'];
  if (!welke) return '';
  if (gem != null) {
    const naam = m.gebieden[gem].naam, v = d.gemeenten[naam]; if (!v) return '';
    return html`<h2 class="tussenkop">Wat wil ${naam} zelf?</h2>${rijen(v, welke)}${v.let ? html`<p class="visielet">${v.let}</p>` : ''}
      <h3 class="groepkop">Gelezen stukken</h3>${stukken(v)}
      <h3 class="groepkop">En de provincie?</h3>${rijen(d.provincie, welke)}<p class="klein stiller">Samengevat uit openbare stukken, stand ${datum(d.peil)}. Een visie geeft richting; wat echt mag, staat in het omgevingsplan en de omgevingsverordening.</p>${bronregel('visies')}`;
  }
  const lijst = m.gemeenten.filter(j => m.inGebied(j, i)).map(j => m.gebieden[j]).sort((a, b) => a.naam.localeCompare(b.naam, 'nl')), tel = k => lijst.filter(x => d.gemeenten[x.naam][k].houding === 'nee').map(x => x.naam);
  const nee = ['wind', 'zon'].filter(k => welke.includes(k)).map(k => [k, tel(k)]).filter(([, l]) => l.length);
  return html`<h2 class="tussenkop">Wat willen provincie en gemeenten zelf?</h2>
    ${nee.length ? html`<p>${nee.map(([k, l]) => `Geen nieuwe grote ${k === 'wind' ? 'windparken' : 'zonneparken'} in ${opsom(l)}. `)}De provincie wil na de afspraken uit de Regionale Energiestrategie (RES) vooral zon op daken.</p>` : ''}
    <div class="schuif"><table class="visies"><thead><tr><th scope="col">Gemeente</th>${welke.map(k => html`<th scope="col">${icoon(VAK[k][0])} ${VAK[k][1]}</th>`)}</tr></thead>
      <tbody>${[...i ? [] : [['Provincie Drenthe', d.provincie, null]], ...lijst.map(x => [x.naam, d.gemeenten[x.naam], x.id])].map(([naam, v, id]) => html`<tr class="${id ? '' : 'provincie'}"><th scope="row">${id ? html`<a href="#gebied/${id}">${naam}</a>` : naam}</th>${welke.map(k => html`<td>${houding(v[k].houding, false)}${v[k].kort}</td>`)}</tr>`)}</tbody></table></div>
    <ul class="houdingleg">${Object.keys(HOUDING).map(h => html`<li>${houding(h)}</li>`)}</ul>
    <p class="klein stiller">Kies een gemeente om te lezen wat er staat en in welk stuk. Van Hoogeveen en Aa en Hunze vonden we geen omgevingsvisie; daar gebruiken we het programma energietransitie en de duurzaamheidsvisie. Samengevat uit openbare stukken, stand ${datum(d.peil)}.</p>${bronregel('visies')}`;
}

/** Europese, landelijke en provinciale regels die bij een thema horen, met wat ze voor energie betekenen. */
export async function regelblok(thema) {
  const { regels } = await laadBeleid(), l = regels.filter(r => r.thema.includes(thema)); if (!l.length) return '';
  const per = new Map(); for (const r of l) { const n = r.niveau === 'Europa en wereld' ? 'Europa' : r.niveau; per.set(n, [...per.get(n) || [], r]); }
  return html`<h2 class="tussenkop">Aan welke regels zit je vast?</h2><p>Provincie en gemeenten kiezen veel zelf, maar niet alles. Deze regels gelden hoe dan ook.</p>
    ${['Europa', 'Rijk', 'Provincie'].filter(n => per.has(n)).map(n => html`<h3 class="groepkop">${n === 'Rijk' ? 'Van het Rijk' : n === 'Europa' ? 'Uit Europa' : 'Van de provincie'}</h3><ul class="regels">${per.get(n).map(regel)}</ul>`)}
    <p class="klein stiller">In gewone taal samengevat, en geen juridisch advies.</p>${bronregel('regels')}`;
}
const regel = r => html`<li><details><summary>${icoon(r.icoon)}<span><b>${r.naam}</b><span>${r.stand}</span></span></summary><div><p>${r.wat}</p><p><b>Voor energie:</b> ${r.energie}</p><p class="middel">${r.kaart && r.kaart !== 'erf' ? html`<button type="button" class="knop stil2 klein2" data-laag="${r.kaart === 'gwb' ? 'grondwater' : 'natuur'}" data-naarkaart aria-pressed="false">Toon op de kaart</button> ` : ''}<a href="${r.link}" rel="noopener">Lees de regel zelf</a></p></div></details></li>`;

/** De laatste stand van de Drentse stikstofplannen. */
export async function stikstofblok() {
  const { stikstof: s } = await laadBeleid();
  return html`<h2 class="tussenkop">${s.kop}</h2><dl class="stand">${s.punten.map(([k, t]) => html`<div><dt>${k}</dt><dd>${t}</dd></div>`)}</dl><p><b>Voor energie:</b> ${s.energie}</p>
    <p class="klein stiller">Stand ${datum(s.stand)}. Bron: ${s.bronnen.map(([n, l], k) => html`${k ? '; ' : ''}<a href="${l}" rel="noopener">${n}</a>`)}.</p>`;
}

/** Hetzelfde voor in een Word-bestand. */
export async function visieWord(w, m, i) {
  const d = await laadBeleid(), lijst = m.gemeenten.filter(j => m.inGebied(j, i) || m.gemeenteVan(i) === j).map(j => m.gebieden[j].naam);
  w.kop(1, 'Beleid en regels');
  w.alinea(`Samengevat uit openbare stukken, stand ${datum(d.peil)}. Een visie geeft richting; wat echt mag, staat in het omgevingsplan en de omgevingsverordening.`);
  for (const [naam, v] of [...lijst.map(n => [n, d.gemeenten[n]]), ['Provincie Drenthe', d.provincie]]) {
    w.kop(2, naam);
    w.tabel(['Onderwerp', 'Houding', 'Wat er staat'], Object.keys(VAK).map(k => [VAK[k][1], HOUDING[v[k].houding], v[k].tekst]), [2, 2, 6]);
    if (v.let) w.alinea(v.let);
    w.alinea([{ t: `Stukken: ${v.stukken.map(s => `${s.naam} (${s.stand}, ${s.datum})`).join('; ')}.`, klein: true, grijs: true }]);
  }
  w.kop(2, 'Regels van Europa, het Rijk en de provincie');
  w.tabel(['Regel', 'Stand', 'Wat het voor energie betekent'], d.regels.map(r => [`${r.naam} (${r.niveau})`, r.stand, r.energie]), [3, 2, 5]);
  w.kop(2, d.stikstof.kop); for (const [k, t] of d.stikstof.punten) w.punt([{ t: k + ': ', vet: true }, t]);
}
