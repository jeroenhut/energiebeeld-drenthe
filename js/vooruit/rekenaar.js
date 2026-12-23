/**
 * Rekent eigen waarden door in het Energietransitiemodel, rechtstreeks vanuit de browser van de gebruiker.
 * Het ETM maakt daarvoor een openbare kopie van het landelijke scenario. Er gaan alleen waarden van schuifjes naartoe.
 */
const GEDULD = 120000;

/** soort: 'bereik' (geen antwoord), 'grens' (waarde buiten wat het model toestaat) of 'anders'. */
export class RekenFout extends Error { constructor(soort, meer = {}) { super(soort); this.soort = soort; Object.assign(this, meer); } }

async function vraag(adres, methode, inhoud) {
  let r;
  try {
    r = await fetch(adres, { method: methode, headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(inhoud), signal: AbortSignal.timeout(GEDULD) });
  } catch { throw new RekenFout('bereik'); }
  const d = await r.json().catch(() => null);
  if (r.ok && d) return d;
  const tekst = JSON.stringify(d?.errors ?? r.status), m = /Input (\w+) cannot be (less|greater) than ([\d.e+-]+)/.exec(tekst);
  throw m ? new RekenFout('grens', { id: m[1], hoger: m[2] === 'greater', grens: +m[3] }) : new RekenFout('anders', { uitleg: tekst });
}

/**
 * @param {{motor:string, bron:number, waarden:Record<string, number>, vragen:string[]}} wat bron: nummer van het landelijke scenario; vragen: namen van uitkomsten in het ETM
 * @returns {Promise<{id:number, q:Record<string, number|number[]>}>} een uurverloop komt terug als lijst van 8.760 waarden
 */
export async function reken({ motor, bron, waarden, vragen }) {
  const scenarios = `${motor}/api/v3/scenarios`;
  const { id } = await vraag(scenarios, 'POST', { scenario: { scenario_id: bron } });
  const { gqueries } = await vraag(`${scenarios}/${id}`, 'PUT', { scenario: { user_values: waarden }, gqueries: vragen });
  return { id, q: Object.fromEntries(vragen.map(v => [v, gqueries?.[v]?.future ?? null])) };
}

/** Het cijfer van de site uit een antwoord van het ETM. Pieken op het net komen uit het uurverloop, net als in netpieken() in scripts/bronnen/etm.py. */
export function cijferUit(sleutel, antwoord) {
  if (!Array.isArray(antwoord)) return antwoord;
  // op laag- en middenspanning is teruglevering de negatieve kant van één verloop; hoogspanning heeft er een eigen verloop voor
  const keer = sleutel.endsWith('_terug') && !sleutel.startsWith('net.hv') ? -1 : 1;
  return antwoord.reduce((top, w) => Math.max(top, keer * w), 0);
}
