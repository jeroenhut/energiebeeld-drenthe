/**
 * Grote opgaven die in Drenthe een plek moeten krijgen, samengevat uit openbare stukken van het Rijk, de provincie, waterschappen en Defensie.
 * Voor de startpagina, het thema Ruimte, de gebiedspagina en het uitwerkdossier.
 */
import { html, icoon, nl, opsom } from '../kern/basis.js';
import { json } from '../kern/data.js';
import { soortVan } from '../kaart/opgavenkaart.js';

export const NOTA = 'https://www.ruimtelijkeordening.nl/onderwerpen/nota-ruimte';
export const STAND = { vast: ['Besloten', 'goed'], bezig: ['In voorbereiding', 'let'], idee: ['Wordt verkend', 'leeg'] };

/** De opgaven, met het actuele aantal woningen in plannen in de tekst. */
export async function laadOpgaven(m) {
  const d = await json('lagen/opgaven');
  return { ...d, lijst: d.lijst.map(o => ({ ...o, wat: o.wat.replace('{wbn}', nl(m.waarde('wbn', 0))) })) };
}
const gemeentenVan = (m, i) => { const g = m.gemeenteVan(i); return g != null ? [g] : m.gemeenten.filter(x => m.inGebied(x, i)); };
/** De opgaven met een plek in dit gebied. */
export function opgavenHier(m, i, lijst) {
  const ids = new Set(gemeentenVan(m, i).map(g => m.gebieden[g].id));
  return lijst.filter(o => o.gem.some(g => ids.has(g)));
}

/** Het thema waar een opgave bij hoort, voor de punten per gebied. */
export const opgaveThema = o => ({ wonen: 'wonen', werken: 'werken', net: 'net', leiding: 'net', opwek: 'opwek', flex: 'flex', trein: 'vervoer' })[o.icoon] || 'ruimte';

/** Hoeveel huishoudens in deze gemeenten in een gebied met een wachtrij voor extra afname wonen, in procenten. */
function wachtrij(m, gemeenten) {
  let som = 0, wacht = 0;
  for (const g of gemeenten) for (const b of m.gebieden[g].leden) { const j = m.eerste + b, h = m.waarde('hh', j) || 0; som += h; if (m.waarde('naf', j) >= 2) wacht += h; }
  return som ? wacht / som * 100 : 0;
}

function regel(m, i, o) {
  const eigen = gemeentenVan(m, i).filter(g => o.gem.includes(m.gebieden[g].id)), [naam, klasse] = STAND[o.stand[0]];
  const net = o.groep !== 'natuur' && !['ondergrond', 'vliegveld'].includes(o.icoon) && eigen.length && eigen.length <= 5 ? wachtrij(m, eigen) : null;
  return html`<li><details data-opgave="${o.id}"><summary style="--k:var(--c-${soortVan(o)})">${icoon(o.icoon)}<span><b>${o.naam}</b><span class="klein stil">${o.wanneer}</span></span><span class="staat ${klasse}">${naam}</span></summary>
    <div><p>${o.wat}</p><p><b>Voor energie:</b> ${o.energie}</p>
    <p class="botst">${icoon('botst')}<span><b>Kan botsen:</b> ${o.hindert}</span></p><p class="helpt">${icoon('koppel')}<span><b>Kan helpen:</b> ${o.helpt}</span></p>
    ${net == null ? '' : html`<p><b>Het net nu:</b> ${nl(net)}% van de huishoudens in ${opsom(eigen.map(g => m.gebieden[g].naam))} woont in een gebied met een wachtrij voor extra afname.</p>`}
    <p class="klein stiller">${o.stand[1]}. ${o.bron.length > 1 ? 'Bronnen' : 'Bron'}: ${o.bron.map(([n, l], k) => html`${k ? ', ' : ''}<a href="${l}">${n}</a>`)}</p>
    ${o.plek.length ? html`<button type="button" class="meer naarkaart" data-naarkaart>Bekijk op de kaart</button>` : ''}</div></details></li>`;
}

/** Alle opgaven op een rij: voor Drenthe per soort, voor een gemeente eerst wat daar speelt. */
export async function opgavenblok(m, i) {
  const d = await laadOpgaven(m), hier = opgavenHier(m, i, d.lijst), g = m.gebieden[m.gemeenteVan(i) ?? i], heel = d.lijst.filter(o => !o.gem.length);
  const groep = (naam, l) => l.length ? html`<h4 class="groepkop">${naam}</h4><ul class="opgaven">${l.map(o => regel(m, i, o))}</ul>` : '';
  return html`<h3>${i ? `Grote opgaven die ${g.naam} raken` : `${d.lijst.length} grote opgaven die een plek nodig hebben`}</h3>
    <p>In de <a href="${NOTA}">Nota Ruimte</a> kiest het Rijk welke grote opgaven waar een plek krijgen. Daarin staat ook dat overheden en netbeheerders hun energieafspraken maken op basis van energiebeelden en gebiedsuitwerkingen. De provincie, de waterschappen, Rijkswaterstaat en Defensie hebben daarnaast eigen plannen. Klap een opgave open om te zien waar hij ligt, wat hij voor energie betekent, en waar hij andere plannen kan hinderen of helpen.</p>
    ${i ? html`${groep(`In ${g.naam}`, hier)}${groep('In heel Drenthe', heel)}` : Object.entries(d.groepen).map(([id, naam]) => groep(naam, d.lijst.filter(o => o.groep === id)))}
    <p class="klein stiller opgavenvoet">Samengevat uit openbare stukken, gelezen op ${d.peil}. Wat een opgave voor energie en voor andere plannen betekent, hebben wij erbij gezet. De lijst is niet volledig en de volgorde zegt niets over belang.</p>`;
}
