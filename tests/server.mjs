/** Eenvoudige webserver voor de controles: geeft de bestanden uit deze map terug. */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SOORT = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2', '.gz': 'application/gzip' };

/** Start op een vrije poort. @returns {Promise<{adres: string, stop: () => void}>} */
export async function start() {
  const server = createServer(async (vraag, antwoord) => {
    const pad = normalize(decodeURIComponent(new URL(vraag.url, 'http://x').pathname)), bestand = join(ROOT, pad.endsWith('/') ? pad + 'index.html' : pad);
    try {
      const inhoud = await readFile(bestand);
      antwoord.writeHead(200, { 'content-type': SOORT[extname(bestand)] || 'application/octet-stream' }).end(inhoud);
    } catch { antwoord.writeHead(404).end(); }
  });
  await new Promise(klaar => server.listen(0, '127.0.0.1', klaar));
  return { adres: `http://127.0.0.1:${server.address().port}/`, stop: () => server.close() };
}
