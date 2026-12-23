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
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { VERDIEPING } from '../js/inhoud/verdieping.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SOORT = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2', '.gz': 'application/gzip' };
const RONDES = [
  { naam: 'scherm, licht', viewport: { width: 1280, height: 800 }, colorScheme: 'light' },
  { naam: 'telefoon, donker', viewport: { width: 390, height: 844 }, colorScheme: 'dark', hasTouch: true, isMobile: true },
];

const woorden = process.argv.slice(2), plek = woorden.indexOf('--site'), site = plek < 0 ? null : woorden.splice(plek, 2)[1];

const server = createServer(async (vraag, antwoord) => {
  const pad = normalize(decodeURIComponent(new URL(vraag.url, 'http://x').pathname)), bestand = join(ROOT, pad.endsWith('/') ? pad + 'index.html' : pad);
  try {
    const inhoud = await readFile(bestand);
    antwoord.writeHead(200, { 'content-type': SOORT[extname(bestand)] || 'application/octet-stream' }).end(inhoud);
  } catch { antwoord.writeHead(404).end(); }
});
if (!site) await new Promise(klaar => server.listen(0, '127.0.0.1', klaar));
const BASIS = site || `http://127.0.0.1:${server.address().port}/`;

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
const diep = VERDIEPING.flatMap(g => g.paginas.map(p => p.id)), bronnen = new Set(register.bronnen.map(b => b.id));
const zonderMeting = gebieden[gebied.w.af.lastIndexOf(null)];
const sleutels = new Set(gebied.gebieden.map(g => g[7])), laatste = encodeURIComponent(gebied.gebieden.at(-1)[7]);

const ADRESSEN = [
  '#start', ...themas.map(t => `#thema/${t}`), '#thema/net?g=emmen', '#gebied/drenthe', '#gebied/cluster-b', '#gebied/emmen', '#gebied/emmen?t=warmte',
  `#gebied/${gebieden.at(-1).split('/').slice(0, 2).join('/')}`, `#gebied/${gebieden.at(-1)}`, `#gebied/${zonderMeting}`,
  '#uitwerken', '#uitwerken/cluster-a', '#uitwerken/hoogeveen', `#uitwerken/${gebieden.at(-1)}`, '#stand', '#bronnen', '#bronnen?b=osm',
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
  return { uit, links: [...document.querySelectorAll('a[href]')].map(a => a.href) };
}

/** Geeft terug wat er mis is met een link binnen de site, of niets. */
function linkfout(link) {
  if (!link.startsWith(BASIS)) return null;
  const [pad, hash = ''] = link.slice(BASIS.length).split('#'), [route, vraag = ''] = decodeURI(hash).split('?'), [deel, ...rest] = route.split('/'), doel = rest.join('/'), q = new URLSearchParams(vraag);
  if (pad.startsWith('verdieping/') && q.has('g') && !sleutels.has(q.get('g'))) return 'onbekend gebied';
  if (pad.startsWith('verdieping/')) return !hash || hash === 'inhoud' || diep.includes(deel) || idsVerdieping.has(deel) ? null : 'onbekende verdiepingspagina';
  if (pad && pad !== 'index.html') return null;
  if (q.has('b') && !bronnen.has(q.get('b'))) return 'onbekende bron';
  if (q.has('g') && deel === 'thema' && !gebieden.includes(q.get('g'))) return 'onbekend gebied';
  if (q.has('t') && deel === 'gebied' && !themas.includes(q.get('t'))) return 'onbekend thema';
  if (deel === 'thema') return themas.includes(doel) ? null : 'onbekend thema';
  if (deel === 'gebied') return gebieden.includes(doel) ? null : 'onbekend gebied';
  if (deel === 'uitwerken') return !doel || gebieden.includes(doel) ? null : 'onbekend gebied';
  return ['', 'start', 'stand', 'bronnen', 'inhoud', 'verkennen'].includes(deel) ? null : 'onbekende pagina';
}
const idsVerdieping = new Set([...(await readFile(join(ROOT, 'verdieping/index.html'), 'utf8')).matchAll(/id="([\w-]+)"/g)].map(m => m[1]));

const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
const fouten = [], begin = Date.now();
for (const { naam: ronde, ...scherm } of RONDES) {
  const rij = [...adressen];
  await Promise.all(Array.from({ length: 4 }, async () => {
    const context = await browser.newContext(scherm);
    for (let adres; (adres = rij.shift()) != null;) {
      const pagina = await context.newPage(), meld = tekst => fouten.push(`${ronde}, ${adres}: ${tekst}`);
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
server.close();
console.log(`Klaar in ${Math.round((Date.now() - begin) / 1000)} seconden. ${fouten.length ? `${fouten.length} fouten:\n- ${[...new Set(fouten)].join('\n- ')}` : 'Geen fouten.'}`);
process.exitCode = fouten.length ? 1 : 0;
