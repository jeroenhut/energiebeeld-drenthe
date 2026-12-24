/** De uitleg bij een gekozen ruimteclaim: op een breed scherm een blad op de kaart, op een telefoon onderaan het scherm. */
import { zet, $ } from '../kern/basis.js';

/**
 * Laat een klik op een ruimteclaim de uitleg openen. `naar(b)` geeft de links onderaan voor een klik in buurt b.
 * Geeft een functie terug die de uitleg sluit; die zegt of er iets openstond.
 */
export function uitlegAan(kaart, vak, m, naar) {
  const blad = document.createElement('aside'); blad.className = 'claimkaart'; blad.hidden = true; blad.setAttribute('aria-label', 'Uitleg bij deze ruimteclaim'); vak.append(blad);
  let keuze = 0;
  function sluit() { keuze++; if (blad.hidden) return false; const was = blad.contains(document.activeElement); blad.hidden = true; kaart.kies(null); if (was) $('[data-doe=in]', vak)?.focus({ preventScroll: true }); return true; }
  kaart.opClaim = async (items, b, p) => {
    if (!items.length) return sluit();
    const mijn = ++keuze, h = await import('../inhoud/claimkaart.js').then(x => x.claimkaart(m, items, b, naar(b)));
    if (mijn !== keuze) return;
    zet(blad, h); blad.hidden = false; blad.scrollTop = 0; $('h2', blad).focus({ preventScroll: true });
    // De uitleg mag niet op de gekozen plek liggen: op een breed scherm wisselt hij van kant, op een telefoon schuift de kaart omhoog.
    const r = vak.getBoundingClientRect(), smal = getComputedStyle(blad).position === 'fixed', boven = Math.max(r.top, 0);
    blad.classList.toggle('rechts', !smal && p[0] < 430);
    const rand = blad.getBoundingClientRect().top; if (smal && r.top + p[1] > rand - 36) kaart.L.verschuif(p, [p[0], (boven + rand) / 2 - r.top]);
  };
  blad.addEventListener('click', e => { if (e.target.closest('[data-doe=sluitkaart]')) sluit(); });
  return sluit;
}
