/** Bestanden ophalen: één keer per bezoek, met de versie uit index.html in de link zodat een update meteen zichtbaar is. */
const versies = JSON.parse(document.getElementById('versies')?.textContent || '{}');
const BASIS = new URL('../../', import.meta.url);
const bewaard = new Map();

export const link = pad => new URL(pad + (versies[pad] ? '?v=' + versies[pad] : ''), BASIS);

function een(pad, lees) {
  if (!bewaard.has(pad)) bewaard.set(pad, fetch(link(pad)).then(r => {
    if (!r.ok) throw new Error(`${pad}: ${r.status}`);
    return lees(r);
  }).catch(e => { bewaard.delete(pad); throw e; }));
  return bewaard.get(pad);
}

export const json = naam => een(`data/${naam}.json`, r => r.json());

/** Een .gz-bestand uitpakken in de browser. Pages stuurt het als bestand, niet als gecomprimeerde overdracht. */
export const uitgepakt = naam => een(`data/${naam}.gz`, async r => {
  const b = new Uint8Array(await r.arrayBuffer());
  if (b[0] !== 0x1f || b[1] !== 0x8b) return b.buffer;             // de server pakte het al uit
  return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
});

/** Drie gemeten dagen per buurt: kw(dag 0 koudste piek | 1 zonnigste middag | 2 zon en wind, richting 0 afname | 1 teruglevering, halfuur) geeft 679 waarden. */
export async function dagen() {
  const [uitleg, b] = await Promise.all([json('dagen'), uitgepakt('dagen')]), a = new Uint16Array(b), n = a.length / (Object.keys(uitleg.dagen).length * 2 * 48);
  return { ...uitleg, n, kw: (dag, richting, half) => { const o = ((dag * 2 + richting) * 48 + half) * n; return a.subarray(o, o + n); } };
}

/** Gemiddelde winter- en zomerdag en maandsommen van alle gebieden: mw(gebied, 0 winter | 1 zomer, 0 afname | 1 teruglevering, uur) en mwh(gebied, richting, maand). */
export async function profielen() {
  const b = await uitgepakt('profielen'), n = b.byteLength / (8 + 2 * 96 + 2 * 24);
  const schaal = new Float32Array(b, 0, n * 2), dag = new Uint16Array(b, n * 8, n * 96), maand = new Uint16Array(b, n * 8 + n * 192, n * 24);
  return {
    mw: (i, seizoen, richting, uur) => dag[i * 96 + (seizoen * 2 + richting) * 24 + uur] * schaal[i * 2] / 65535 / 1000,
    mwh: (i, richting, mnd) => maand[i * 24 + richting * 12 + mnd] * schaal[i * 2 + 1] / 65535,
  };
}

/** Gemiddelde winter- en zomerdag (MW per uur, [afname, teruglevering]) en maandsom (MWh) van één gebied. */
export async function profiel(i) {
  const p = await profielen(), paar = s => Array.from({ length: 24 }, (_, u) => [p.mw(i, s, 0, u), p.mw(i, s, 1, u)]);
  const maand = r => Array.from({ length: 12 }, (_, k) => p.mwh(i, r, k));
  return { dag: { Winter: paar(0), Zomer: paar(1) }, maand: { af: maand(0), tl: maand(1) } };
}
