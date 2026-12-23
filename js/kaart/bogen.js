/**
 * Stroom van de ene plek naar de andere, als boog boven de kaart. Een boog is een parabool in de ruimte; op het scherm is dat
 * op een haar na een kwadratische kromme, dus drie punten per boog zijn genoeg. Het lopende licht is een stippellijn die verschuift.
 */
const KM = .006532;                       // één kaarteenheid in kilometer
const GOUD = '233,177,61', BLAUW = '102,200,255', PAARS = '167,138,247', BLEEK = '236,228,242';
/** Kleur aan het begin en aan het eind. Goud is zonnestroom, blauw is windstroom, paars is waar stroom nodig is, bleek is buiten Drenthe. */
export const TINT = { zon: [GOUD, PAARS], wind: [BLAUW, PAARS], 'zon-uit': [GOUD, BLEEK], 'wind-uit': [BLAUW, BLEEK], in: [BLEEK, PAARS] };

/**
 * @param {CanvasRenderingContext2D} c
 * @param {Landschap} L
 * @param {{van:number[], naar:number[], mw:number, soort:string, nr:number}[]} lijst  plekken als [x, y, hoogte] op de kaart
 * @param {number} t  tijd in milliseconden, voor het lopende licht
 * @param {{hoogste:number, stil?:boolean, dik?:number, hoog?:number}} o  hoogste: MW die de dikste boog krijgt
 */
export function bogen(c, L, lijst, t, { hoogste, stil = false, dik = 1, hoog = 1 }) {
  c.save(); c.lineCap = 'round';
  for (const { van, naar, mw, soort, nr } of lijst) {
    const w = Math.min(1, Math.sqrt(mw / hoogste)), km = Math.hypot(van[0] - naar[0], van[1] - naar[1]) * KM;
    const A = L.punt(...van), B = L.punt(...naar);
    if (w < .04 || Math.abs(A[0] - B[0]) + Math.abs(A[1] - B[1]) < 3) continue;
    const C = L.punt((van[0] + naar[0]) / 2, (van[1] + naar[1]) / 2, (van[2] + naar[2]) / 2 + (.03 + Math.min(.42, km * .015)) * hoog);
    const [begin, eind] = TINT[soort], verloop = c.createLinearGradient(...A, ...B);
    verloop.addColorStop(0, `rgba(${begin},${.2 + .6 * w})`); verloop.addColorStop(1, `rgba(${eind},${.16 + .6 * w})`);
    c.beginPath(); c.moveTo(...A); c.quadraticCurveTo(...C, ...B);
    c.strokeStyle = verloop; c.lineWidth = (.6 + 2.9 * w) * dik; c.stroke();
    if (stil) continue;
    const stap = 44 + nr % 5 * 9;
    c.setLineDash([.01, stap]); c.lineDashOffset = -((t * .045 + nr * 17) % (stap + .01));
    c.strokeStyle = `rgba(255,255,255,${.45 + .55 * w})`; c.lineWidth = (1.3 + 2.1 * w) * dik; c.stroke(); c.setLineDash([]);
  }
  c.restore();
}
