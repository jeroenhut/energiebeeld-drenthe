/** Hoofdsite: het adres lezen en de juiste pagina laden. */
import { $, zet, html, begrippenAan, springNaar } from './kern/basis.js';
import { grafiekenAan } from './kern/grafiek.js';
import { schilAan, navigatie } from './kern/schil.js';
import { THEMAS, THEMA } from './inhoud/themas.js';

const PAGINAS = {
  start: () => import('./paginas/start.js'), ontdek: () => import('./paginas/ontdek.js'), verkennen: () => import('./paginas/verkennen.js'), vooruit: () => import('./paginas/vooruit.js'), uitwerken: () => import('./paginas/uitwerken.js'),
  stand: () => import('./paginas/stand.js'), zonnepark: () => import('./paginas/zonnepark.js'), terrein: () => import('./paginas/terrein.js'), bronnen: () => import('./paginas/bronnen.js'),
};

/** '#thema/warmte?g=emmen' wordt { pagina, ingang, thema, gebied, vraag }. */
export function leesAdres(hash = location.hash) {
  const [pad, vraag = ''] = decodeURI(hash).replace(/^#\/?/, '').split('?'), [deel, ...rest] = pad.split('/'), q = Object.fromEntries(new URLSearchParams(vraag));
  if (deel === 'thema' && q.terrein) return { pagina: 'terrein', id: q.terrein, q };       // oude links naar het profiel van een terrein
  if (deel === 'terrein') return { pagina: 'terrein', id: rest[0], q };
  if (deel === 'thema') return { pagina: 'verkennen', ingang: 'thema', thema: THEMA[rest[0]] ? rest[0] : THEMAS[0].id, gebied: q.g || 'drenthe', q };
  if (deel === 'gebied') return { pagina: 'verkennen', ingang: 'gebied', gebied: rest.join('/') || 'drenthe', thema: THEMA[q.t] ? q.t : null, q };
  if (deel === 'uitwerken') return { pagina: 'uitwerken', gebied: rest.join('/') || null, q };
  if (deel === 'vooruit' || deel === 'etm') return { pagina: 'vooruit', tab: rest[0] || 'nu', q };
  if (deel === 'ontdek') return { pagina: 'ontdek', id: rest[0] || null, q };
  if (deel === 'proces') return { pagina: 'stand', q };
  return { pagina: PAGINAS[deel] ? deel : 'start', q };
}

/** Soms mislukt het ophalen van één bestand. Eén keer opnieuw laden lost dat bijna altijd op; pas daarna krijgt de bezoeker een melding. */
function herkans(mis) {
  try {
    if (!mis) sessionStorage.removeItem('herkansing');
    else if (!sessionStorage.getItem('herkansing')) { sessionStorage.setItem('herkansing', '1'); location.reload(); return true; }
  } catch { /* de browser bewaart niets: dan meteen de melding */ }
  return false;
}

let nu = null, beurt = 0, bezig = false;
async function ga() {
  if (location.hash === '#inhoud') { $('#inhoud').focus(); return; }
  const r = leesAdres(), mijn = ++beurt, el = $('#inhoud');
  if (nu?.pagina === r.pagina && nu.werkBij) { navigatie(r); nu.werkBij(r); return; }
  if (nu?.pagina !== r.pagina) {
    const wacht = setTimeout(() => el.setAttribute('aria-busy', 'true'), 150);
    try {
      const mod = await PAGINAS[r.pagina]();
      if (mijn !== beurt) return;
      nu?.weg?.(); nu = { pagina: r.pagina };
      const nieuw = document.createElement('main');
      nieuw.id = 'inhoud'; nieuw.tabIndex = -1; nieuw.className = 'p-' + r.pagina;
      el.replaceWith(nieuw);
      document.body.dataset.pagina = r.pagina;
      scrollTo(0, 0); navigatie(r);
      const uit = await mod.toon(nieuw, r);
      if (mijn !== beurt && nu.pagina !== r.pagina) { (typeof uit === 'function' ? uit : uit?.weg)?.(); return; }
      if (typeof uit === 'function') nu.weg = uit; else { nu.weg = uit?.weg; nu.werkBij = uit?.werkBij; }
      if (bezig) nieuw.focus({ preventScroll: true });
      bezig = true; herkans(false);
    } catch (e) {
      console.error(e);
      if (herkans(true)) return;
      zet($('#inhoud'), html`<div class="wikkel" style="padding:64px 0"><h1>Dit laadt niet</h1><p style="margin:16px 0 24px">Een bestand is niet opgehaald. Meestal helpt het om de pagina te vernieuwen.</p><button class="knop" type="button" onclick="location.reload()">Vernieuwen</button></div>`);
    } finally { clearTimeout(wacht); }
  }
  const doel = r.q?.naar && document.getElementById(r.q.naar);
  if (doel) springNaar(doel);
}

schilAan(); begrippenAan(); grafiekenAan();
addEventListener('hashchange', ga);
ga();
