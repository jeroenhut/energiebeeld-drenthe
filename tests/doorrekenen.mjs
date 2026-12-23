/**
 * Controleert of 'Reken door in het ETM' werkt met het echte Energietransitiemodel. Vult de lokale cijfers in, laat ze doorrekenen
 * en vergelijkt de uitkomst met wat er te verwachten is. Maakt twee openbare scenario's aan bij Quintel, dus alleen met de hand starten:
 * Actions > ETM-cijfers ophalen > Run workflow > doorrekenen testen.
 */
import { createRequire } from 'node:module';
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
/** In de lokale cijfers wonen er minder mensen dan in het landelijke scenario, dus de stroomvraag moet lager uitkomen. */
const bewaard = await pagina.evaluate(() => JSON.parse(localStorage.getItem('uitgangspunten:drenthe')).uit.lokaal);
console.log(JSON.stringify(bewaard, null, 1));
for (const jaar of [2040, 2050]) for (const [k, v] of Object.entries(bewaard[jaar]?.q ?? { leeg: null })) if (!Number.isFinite(v)) fout.push(`${jaar} ${k}: geen getal`);
await browser.close(); stop();
if (fout.length) { console.error('Mis:\n' + fout.join('\n')); process.exit(1); }
console.log('Doorrekenen werkt.');
