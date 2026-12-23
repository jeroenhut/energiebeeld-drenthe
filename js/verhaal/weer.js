/** Zon en wind bij het verhaal: de stand van de zon, de naam bij een windsnelheid en de berekende stroom van de windmolens. */
const mix = (a, b, t) => a + (b - a) * t;
const WINDSTREKEN = ['noord', 'noordoost', 'oost', 'zuidoost', 'zuid', 'zuidwest', 'west', 'noordwest'];
export const streek = graden => WINDSTREKEN[Math.round(graden / 45) % 8];
/** Naam bij de windkracht (schaal van Beaufort, gemiddelde wind op 10 meter). */
export const windkracht = ms => ['windstil', 'zwakke wind', 'matige wind', 'vrij krachtige wind', 'krachtige wind', 'harde wind'][[.3, 3.4, 8, 10.8, 13.9].findIndex(g => ms < g)] || 'harde wind';

/** Berekende stroom van alle molens bij elke windsnelheid op 10 meter, per buurt en samen in MW. De tabel per soort molen staat in wind.json. */
export function windstroom(wind, molens, buurt, n) {
  const soort = new Map(wind.soorten.map(([s, kw]) => [s.join(), kw])), tabel = Array.from({ length: wind.soorten[0][1].length }, () => new Float32Array(n + 1));
  molens.forEach((m, i) => soort.get(m.slice(2).join()).forEach((kw, j) => { tabel[j][buurt[i] < 0 ? n : buurt[i]] += kw / 1000; }));
  const samen = tabel.map(t => t.reduce((a, b) => a + b, 0)), plek = ms => { const x = Math.max(0, Math.min(tabel.length - 1, ms / wind.stap)), a = Math.min(tabel.length - 2, Math.floor(x)); return [a, x - a]; };
  return {
    mw: ms => { const [a, f] = plek(ms); return mix(samen[a], samen[a + 1], f); },
    buurt: (i, ms) => { const [a, f] = plek(ms); return mix(tabel[a][i], tabel[a + 1][i], f); },
    top: Math.max(...tabel.at(-1).slice(0, n)), hoogste: (tabel.length - 1) * wind.stap,
  };
}

/** Richting naar de zon [oost, noord, omhoog] boven Drenthe, op een datum en een uur in Nederlandse zomertijd. */
export function zonnestand(datum, uur) {
  const rad = Math.PI / 180, dag = (new Date(datum + 'T00:00Z') - Date.UTC(+datum.slice(0, 4), 0, 0)) / 864e5;
  const b = 360 / 365 * (dag - 81) * rad, afwijking = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b);
  const helling = 23.45 * Math.sin(b) * rad, breedte = 52.9 * rad, h = (15 * (uur - 2 + 6.6 / 15 + afwijking / 60) - 180) * rad;
  return [-Math.cos(helling) * Math.sin(h), Math.cos(breedte) * Math.sin(helling) - Math.sin(breedte) * Math.cos(helling) * Math.cos(h), Math.sin(breedte) * Math.sin(helling) + Math.cos(breedte) * Math.cos(helling) * Math.cos(h)];
}
