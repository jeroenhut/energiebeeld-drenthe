/** De nachtkaart: kleuren voor de donkere kaart waarop stroom van buurt naar buurt gaat. Goud is stroom over, paars is stroom nodig, blauw is windstroom. */
export const NACHT = { grond: [.205, .125, .255], top: [.78, .67, 1], lijn: [1, 1, 1], sterk: .13 };
export const GOUD = [.95, .7, .2];
export const KLEUR = { goud: '#e9b13d', blauw: '#66c8ff', paars: '#a78af7', bleek: '#cfc3d8' };

/** Blok voor een buurt met `mw` nodig (boven nul) of over (onder nul): [hoogte, kleur, hoeveel kleur]. */
export function overKleur(mw, hoogste, hoogte) {
  const x = Math.min(1, Math.abs(mw) / hoogste);
  return [.004 + hoogte * x ** .8, mw > 0 ? NACHT.top : GOUD, x ** .5];
}
