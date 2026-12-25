/**
 * De gids: op elke pagina één of twee vragen die je op die plek zelf kunt uitzoeken, zodat niemand hoeft te raden wat hier te vinden is.
 * De vragen komen uit de speurtochten (js/inhoud/vondsten.js) en gaan altijd over het gebied, het thema of het terrein dat open staat.
 */
import { html, icoon } from '../kern/basis.js';
import { VONDSTEN, laadPlekken, besteplek, lokzin, gevonden } from './vondsten.js';

const BIJ = { ruimte: ['eigen', 'station'], wonen: ['warmte', 'zelf'], werken: ['buur', 'buren'], vervoer: ['buur'], opwek: ['buren', 'zelf'], warmte: ['warmte'], net: ['station', 'zelf'], flex: ['zelf', 'buren'] };

/** @param {{gebied?:number, thema?:string, terrein?:string}} waar rijnummer van het gebied, id van het thema of id van het terrein */
export async function gids(m, { gebied = 0, thema, terrein }) {
  const c = await laadPlekken(m), af = gevonden(), gem = gebied ? m.gebieden[m.gemeenteVan(gebied)]?.id : null, kies = terrein ? ['buur', 'buren'] : thema ? BIJ[thema] : gem ? ['eigen', 'station', 'warmte', 'zelf'] : ['zelf', 'station'];
  const l = kies.map(id => VONDSTEN.find(v => v.id === id)).map(v => [v, terrein ? v.plekken(c).find(p => p.id === terrein) : besteplek(c, v, gem)]).filter(([, p]) => p).slice(0, 2);
  if (!l.length) return '';
  return html`<aside class="gids" aria-label="Zelf uitzoeken"><h2>Zoek het hier zelf uit</h2><ul>${l.map(([v, p]) => { const klaar = af[`${v.id}|${p.id}`]; return html`<li><a href="#ontdek/${v.id}?p=${p.id}${klaar ? '&s=vondst' : ''}">${icoon(klaar ? 'vink' : v.icoon)}<span>${lokzin(v, p)}</span>${icoon('pijl')}</a></li>`; })}</ul></aside>`;
}
