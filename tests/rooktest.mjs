/**
 * Opent elke pagina van de site en meldt wat er misgaat: scriptfouten, mislukte verzoeken, inhoud die buiten beeld valt,
 * lege grafieken, 'undefined' of 'NaN' in de tekst, knoppen zonder naam en links die nergens heen gaan.
 * Twee rondes: een groot scherm in de lichte stand, en een telefoon in de donkere stand.
 *
 *   node tests/rooktest.mjs                 alle pagina's
 *   node tests/rooktest.mjs net emmen       alleen adressen waar een van deze woorden in staat
 *   node tests/rooktest.mjs --site <url>    de site die online staat, in plaats van deze map
 *
 * Nodig: npm install playwright && npx playwright install chromium
 */
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { VERDIEPING } from '../js/inhoud/verdieping.js';
import { TABS } from '../js/inhoud/etm.js';
import { VROEGER } from '../js/inhoud/vroeger.js';
import { ROOT, start } from './server.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const RONDES = [
  { naam: 'scherm, licht', viewport: { width: 1280, height: 800 }, colorScheme: 'light' },
  { naam: 'telefoon, donker', viewport: { width: 390, height: 844 }, colorScheme: 'dark', hasTouch: true, isMobile: true },
];

const woorden = process.argv.slice(2), plek = woorden.indexOf('--site'), site = plek < 0 ? null : woorden.splice(plek, 2)[1];

const server = site ? null : await start(), BASIS = site || server.adres;

/** Na een publicatie duurt het even voordat de nieuwe versie online staat. index.html noemt van elk bestand het kenmerk, dus die ene vergelijking is genoeg. */
async function wachtOpPublicatie() {
  const hier = await readFile(join(ROOT, 'index.html'), 'utf8');
  for (let poging = 0; poging < 20; poging++) {
    const antwoord = await fetch(BASIS + 'index.html', { cache: 'no-store' }).catch(() => null);
    if (antwoord?.ok && await antwoord.text() === hier) return;
    await new Promise(klaar => setTimeout(klaar, 15000));
  }
  throw new Error(`${BASIS} toont na vijf minuten nog een andere versie dan deze map.`);
}
if (site) await wachtOpPublicatie();

const lees = async pad => JSON.parse(await readFile(join(ROOT, pad), 'utf8'));
const [gebied, register] = await Promise.all([lees('data/gebied.json'), lees('bronnen/register.json')]);
const gebieden = gebied.gebieden.map(g => g[0]), themas = [...(await readFile(join(ROOT, 'js/inhoud/themas.js'), 'utf8')).matchAll(/^ {2,4}id: '(\w+)'|^ {2}\{ id: '(\w+)'/gm)].map(m => m[1] || m[2]);
const diep = VERDIEPING.flatMap(g => g.paginas.map(p => p.id)), tabs = TABS.map(t => t[0]), bronnen = new Set(register.bronnen.map(b => b.id));
const zonderMeting = gebieden[gebied.w.af.lastIndexOf(null)];
const sleutels = new Set(gebied.gebieden.map(g => g[7])), laatste = encodeURIComponent(gebied.gebieden.at(-1)[7]);

const sectoren = Object.entries((await lees('data/sectoren/terreinen.json')).t), terreinen = new Set(sectoren.map(t => t[0]));
const TERREINEN = [t => t.een, t => !t.piek, t => !t.een && /zwak/.test(t.zeker), t => t.kw || t.gwh].map(f => `#terrein/${sectoren.find(t => f(t[1]))[0]}`);   // van elke soort één

const VONDSTEN = [...(await readFile(join(ROOT, 'js/inhoud/vondsten.js'), 'utf8')).matchAll(/^  id: '(\w+)', icoon/gm)].map(m => m[1]);
const HOOFDSTUK = [...'123456789abce'];                              // de hoofdstukken en bijlagen van het rapport

const ADRESSEN = [
  '#start', '#start?naar=tijd', '#ontdek', ...VONDSTEN.flatMap(v => [`#ontdek/${v}`, `#ontdek/${v}?s=vondst`]), '#ontdek/buur?p=486&s=vondst', ...gebied.gebieden.filter(g => gebied.soorten[g[2]] === 'gemeente').map(g => `#ontdek/eigen?p=${g[0]}&s=vondst`), '#ontdek/onbekend', ...themas.map(t => `#thema/${t}`), '#thema/net?g=emmen', '#thema/wonen?dag=koud', '#gebied/drenthe', '#gebied/cluster-b', '#gebied/emmen', '#gebied/emmen?t=warmte', '#gebied/emmen?dag=zomer',
  `#gebied/${gebieden.at(-1).split('/').slice(0, 2).join('/')}`, `#gebied/${gebieden.at(-1)}`, `#gebied/${zonderMeting}`,
  '#vooruit', '#vooruit/nu?g=nederland&j=2040', '#vooruit/nu?j=2023', ...VROEGER.map(j => `#vooruit/nu?j=${j}`), '#vooruit/nu?j=1900&naar=eeuwen', '#vooruit/nu?kijk=wonen', '#vooruit/nu?g=friesland&j=2040&kijk=zon',
  '#vooruit/uren', '#vooruit/uren?g=groningen&j=2040', '#vooruit/buren', '#vooruit/verschil', '#vooruit/verschil?k=wind-dubbel,isolatie,geen-batterijen', '#vooruit/verschil?k=res-daken,smr&plek=visies', '#vooruit/verschil?naar=r-hybride', '#vooruit/uitgangspunten', '#vooruit/uitgangspunten?naar=basis',
  '#uitwerken', '#uitwerken/drenthe', ...HOOFDSTUK.map(h => `#uitwerken/drenthe?h=${h}`), '#uitwerken/cluster-a', '#uitwerken/hoogeveen', `#uitwerken/${gebieden.at(-1)}`, '#stand', '#zonnepark', ...TERREINEN, '#terrein', '#thema/werken?terrein=120001', '#thema/ruimte?z=water', '#thema/ruimte?z=erfgoed&g=westerveld', '#bronnen', '#bronnen?b=osm',
  'verdieping/', ...diep.map(d => `verdieping/#${d}`), `verdieping/#gebied?g=${laatste}`, 'verdieping/#energiebeeld?g=Emmen', '404.html',
];
const adressen = ADRESSEN.filter(a => !woorden.length || woorden.some(w => a.includes(w)));

/** Draait in de browser. */
function meet() {
  const zichtbaar = e => e.checkVisibility({ visibilityProperty: true }), uit = [], breed = document.documentElement.clientWidth;
  const naam = e => `${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''}${typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/).join('.') : ''}`;
  if (document.documentElement.scrollWidth > breed + 1) {
    const te = [...document.querySelectorAll('main *')].filter(e => e.getBoundingClientRect().right > breed + 1 && !e.closest('svg')).slice(-2).map(naam);
    uit.push(`te breed: ${document.documentElement.scrollWidth} bij ${breed} pixels (${te.join(', ')})`);
  }
  const fout = document.body.innerText.match(/.{0,40}(?:\bundefined\b|\bNaN\b|\bInfinity\b|\bnull\b|\[object \w+\]).{0,20}/);
  if (fout) uit.push(`rare tekst: "${fout[0].trim()}"`);
  const koppen = [...document.querySelectorAll('h1')].filter(zichtbaar);
  if (koppen.length !== 1) uit.push(`${koppen.length} hoofdkoppen (h1)`);
  for (const s of document.querySelectorAll('main svg')) if (zichtbaar(s) && s.clientWidth > 60 && !s.childElementCount) uit.push(`lege grafiek: ${naam(s.parentElement)}`);
  for (const b of document.querySelectorAll('button,a[href],select,input')) {
    if (!zichtbaar(b) || b.type === 'hidden') continue;
    const tekst = b.innerText?.trim() || b.getAttribute('aria-label') || b.title || b.labels?.[0]?.innerText || b.querySelector('img[alt]')?.alt || (b.getAttribute('aria-labelledby') && document.getElementById(b.getAttribute('aria-labelledby'))?.innerText);
    if (!tekst) uit.push(`zonder naam: ${naam(b)} in ${naam(b.parentElement)}`);
  }
  const ids = [...document.querySelectorAll('[id]')].map(e => e.id), dubbel = ids.filter((v, i) => ids.indexOf(v) !== i);
  if (dubbel.length) uit.push(`id staat er dubbel in: ${[...new Set(dubbel)].slice(0, 3).join(', ')}`);
  return { uit, links: [...document.querySelectorAll('a[href]')].map(a => new URL(a.getAttribute('href'), document.baseURI).href) };
}

/** Geeft terug wat er mis is met een link binnen de site, of niets. */
function linkfout(link) {
  if (!link.startsWith(BASIS)) return null;
  const [pad, hash = ''] = link.slice(BASIS.length).split('#'), [route, vraag = ''] = decodeURI(hash).split('?'), [deel, ...rest] = route.split('/'), doel = rest.join('/'), q = new URLSearchParams(vraag);
  if (pad.startsWith('verdieping/') && q.has('g') && !sleutels.has(q.get('g'))) return 'onbekend gebied';
  if (pad.startsWith('verdieping/')) return !hash || hash === 'inhoud' || diep.includes(deel) || idsVerdieping.has(deel) ? null : 'onbekende verdiepingspagina';
  if (pad && pad !== 'index.html') return null;
  if (q.has('b') && !bronnen.has(q.get('b'))) return 'onbekende bron';
  if (q.has('j') && !jaren.has(+q.get('j'))) return 'onbekend jaar';
  if (q.has('kijk') && !panelen.includes(q.get('kijk'))) return 'onbekend paneel';
  if (q.has('dag') && !dagen.includes(q.get('dag'))) return 'onbekende dag';
  if (q.has('g') && deel === 'thema' && !gebieden.includes(q.get('g'))) return 'onbekend gebied';
  if (q.has('t') && deel === 'gebied' && !themas.includes(q.get('t'))) return 'onbekend thema';
  if (deel === 'thema') return themas.includes(doel) ? null : 'onbekend thema';
  if (deel === 'gebied') return gebieden.includes(doel) ? null : 'onbekend gebied';
  if (deel === 'uitwerken' && q.has('h') && !HOOFDSTUK.includes(q.get('h'))) return 'onbekend hoofdstuk';
  if (deel === 'uitwerken') return !doel || gebieden.includes(doel) ? null : 'onbekend gebied';
  if (deel === 'vooruit') return !doel || tabs.includes(doel) ? null : 'onbekend tabblad';
  if (deel === 'ontdek') return !doel || VONDSTEN.includes(doel) ? null : 'onbekende speurtocht';
  if (deel === 'terrein') return !doel || terreinen.has(doel) ? null : 'onbekend terrein';
  return ['', 'start', 'stand', 'bronnen', 'inhoud', 'verkennen', 'zonnepark'].includes(deel) ? null : 'onbekende pagina';
}
const idsVerdieping = new Set([...(await readFile(join(ROOT, 'verdieping/index.html'), 'utf8')).matchAll(/id="([\w-]+)"/g)].map(m => m[1]));

const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
const fouten = [], nogeens = new Set(), jaren = new Set([...VROEGER, 2023, 2040, 2050]), begin = Date.now();
// Deze lijsten staan in modules die alleen in een browser werken.
const hulp = await browser.newPage();
await hulp.goto(BASIS + '404.html');
const [panelen, dagen] = await hulp.evaluate(basis => Promise.all([import(basis + 'js/inhoud/dieper.js').then(m => Object.keys(m.DIEPER)), import(basis + 'js/kern/samen.js').then(m => Object.keys(m.DAGEN))]), BASIS);
await hulp.close();
for (const { naam: ronde, ...scherm } of RONDES) {
  const rij = [...adressen];
  await Promise.all(Array.from({ length: 4 }, async () => {
    const context = await browser.newContext(scherm);
    for (let adres; (adres = rij.shift()) != null;) {
      const pagina = await context.newPage(), hier = [], meld = tekst => hier.push(`${ronde}, ${adres}: ${tekst}`);
      pagina.on('pageerror', e => meld(`scriptfout: ${e.message}`));
      pagina.on('console', m => m.type() === 'error' && meld(`console: ${m.text().slice(0, 200)}`));
      pagina.on('response', r => r.status() >= 400 && meld(`${r.status()} bij ${r.url().replace(BASIS, '')}`));
      try {
        await pagina.goto(BASIS + adres, { waitUntil: 'networkidle', timeout: 45000 });
        await pagina.waitForFunction(() => !document.querySelector('[aria-busy=true]') && document.querySelector('h1'), null, { timeout: 20000 });
        await pagina.waitForTimeout(600);
        const { uit, links } = await pagina.evaluate(meet);
        uit.forEach(meld);
        for (const l of new Set(links)) { const f = linkfout(l); if (f) meld(`${f}: ${l.replace(BASIS, '')}`); }
      } catch (e) { meld(`laadt niet: ${e.message.split('\n')[0]}`); }
      await pagina.close();
      // De server van GitHub geeft vlak na een publicatie soms even een 5xx. Zo'n adres krijgt online één herkansing.
      if (site && !nogeens.has(ronde + adres) && hier.some(f => /: 5\d\d bij /.test(f))) { nogeens.add(ronde + adres); rij.push(adres); console.log(`${ronde}, ${adres}: straks nog een keer`); } else fouten.push(...hier);
    }
    await context.close();
  }));
  console.log(`${ronde}: ${adressen.length} adressen bekeken`);
}

// Oude links van de site van vóór december 2026 komen op de juiste pagina uit.
if (!woorden.length) {
  const pagina = await browser.newPage();
  for (const [oud, nieuw] of [['#net', 'verdieping/#net'], ['#woningbouw', 'verdieping/#woningbouw'], ['#proces', '#proces']]) {
    await pagina.goto('about:blank');
    await pagina.goto(BASIS + oud, { waitUntil: 'networkidle' });
    if (!pagina.url().endsWith(nieuw)) fouten.push(`oude link ${oud} komt uit op ${pagina.url().replace(BASIS, '')}`);
  }
}

// Een onbekend adres geeft online de eigen 404-pagina, met opmaak en met links die terug naar de site gaan.
if (site && !woorden.length) {
  const pagina = await browser.newPage(), adres = BASIS + 'bestaat/niet';
  pagina.on('response', r => r.status() >= 400 && r.url() !== adres && fouten.push(`404-pagina: ${r.status()} bij ${r.url()}`));
  const antwoord = await pagina.goto(adres, { waitUntil: 'networkidle' }), links = await pagina.$$eval('a[href]', l => l.map(a => a.href));
  if (antwoord.status() !== 404 || !links.length || links.some(l => !l.startsWith(BASIS))) fouten.push(`404-pagina: code ${antwoord.status()}, links ${links.join(' ')}`);
}
await browser.close();
server?.stop();
console.log(`Klaar in ${Math.round((Date.now() - begin) / 1000)} seconden. ${fouten.length ? `${fouten.length} fouten:\n- ${[...new Set(fouten)].join('\n- ')}` : 'Geen fouten.'}`);
process.exitCode = fouten.length ? 1 : 0;
