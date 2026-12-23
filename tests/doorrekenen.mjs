/**
 * Controleert of doorrekenen vanuit de site werkt met het echte Energietransitiemodel, op twee plekken:
 * 1. Uitgangspunten: vult de lokale cijfers in en vergelijkt 2050 met dezelfde berekening door scripts/bronnen/etm.py (keuze 'lokaal').
 * 2. Bouw je scenario: zet drie keuzes aan en vergelijkt met de proefcombinatie die dat script al doorrekende.
 * Maakt drie openbare scenario's aan bij Quintel, dus alleen met de hand starten:
 * Actions > ETM-cijfers ophalen > Run workflow > doorrekenen testen.
 */
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { start } from './server.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const { adres, stop } = await start(), browser = await chromium.launch(), pagina = await browser.newPage();
const fout = [];
pagina.on('pageerror', e => fout.push(e.message));
pagina.on('response', async r => { if (r.url().includes('/api/v3/') && !r.ok()) fout.push(`${r.status()} ${r.url()} ${(await r.text().catch(() => '')).slice(0, 600)}`); });
pagina.on('requestfailed', r => fout.push(`mislukt: ${r.url()} ${r.failure()?.errorText}`));

await pagina.goto(adres + '#vooruit/uitgangspunten');
await pagina.click('[data-doe=lokaal]');
const begin = Date.now();
await pagina.click('[data-doe=reken]');
await pagina.waitForFunction(() => !document.querySelector('[data-doe=reken]')?.textContent.includes('wordt') && document.querySelector('.auit, .amelding'), null, { timeout: 300000 }).catch(() => fout.push('geen uitkomst binnen vijf minuten'));
console.log(`Klaar na ${Math.round((Date.now() - begin) / 1000)} seconden`);
for (const jaar of [2040, 2050]) {
  await pagina.click(`[data-uitjaar="${jaar}"]`).catch(() => fout.push(`geen uitkomst voor ${jaar}`));
  console.log(await pagina.innerText('.auit').catch(() => ''));
}
console.log(await pagina.innerText('.amelding').catch(() => ''));
const bewaard = await pagina.evaluate(() => JSON.parse(localStorage.getItem('uitgangspunten:drenthe')).uit.lokaal);
console.log(JSON.stringify(bewaard, null, 1));
for (const jaar of [2040, 2050]) for (const [k, v] of Object.entries(bewaard[jaar]?.q ?? { leeg: null })) if (!Number.isFinite(v)) fout.push(`${jaar} ${k}: geen getal`);
/** Het script en de site vullen groepen aan en schalen warmtebronnen in hun eigen code. Dat moet op hetzelfde uitkomen. */
const lees = pad => JSON.parse(readFileSync(new URL('../' + pad, import.meta.url))), kern = lees('data/etm/kern.json'), k = lees('data/etm/knoppen.json'), nr = k.knoppen.findIndex(x => x.id === 'lokaal') + 1;
for (const [sleutel, rij] of Object.entries(k.q)) {
  const v = bewaard[2050]?.q?.[kern.q[sleutel]?.q], w = rij[nr];
  if (v != null && Math.abs(v - w) > Math.max(.02, (k.ruis[sleutel] ?? 0) * .015) * Math.abs(w)) fout.push(`${sleutel}: de site komt op ${v}, het script op ${w}`);
}
/** De eerste proefcombinatie uit het script: kolom 4, na groep, cijfer en basis. */
const [kop, ...proef] = readFileSync(new URL('../bronnen/etm/knoppen_proef.csv', import.meta.url), 'utf8').trim().split(/\r?\n/).map(r => r.split(',')), combinatie = kop[3];
await pagina.goto(adres + '#vooruit/verschil?k=' + combinatie.replaceAll('+', ','));
await pagina.click('[data-doe=reken]');
await pagina.waitForSelector('.jpacties a.knop[href*="/scenarios/"]', { timeout: 180000 }).catch(async () => fout.push('Bouw je scenario: geen uitkomst. ' + await pagina.innerText('.jpmelding').catch(() => '')));
const gebouwd = await pagina.evaluate(() => Object.values(JSON.parse(localStorage.getItem('bouwer:berekend') || '{}'))[0]);
console.log(combinatie, JSON.stringify(gebouwd, null, 1), await pagina.getAttribute('.jpacties a.knop', 'href').catch(() => ''));
for (const [sleutel, v] of Object.entries(gebouwd?.q ?? {})) {
  const w = +proef.find(r => `${r[0]}.${r[1]}` === sleutel)[3];
  if (Math.abs(v - w) > Math.max(.02, (k.ruis[sleutel] ?? 0) * .015) * Math.abs(w)) fout.push(`Bouw je scenario, ${sleutel}: de site komt op ${v}, het script op ${w}`);
}
await browser.close(); stop();
if (fout.length) { console.error('Mis:\n' + fout.join('\n')); process.exit(1); }
console.log('Doorrekenen werkt.');
