/** Wat elk verhaal bij een kaart nodig heeft: namen op de kaart, draaien en tikken, wisselen van hoofdstuk en de ruimte die de tekst overlaat. */
import { $, $$ } from '../kern/basis.js';

/** Op een smal scherm staat de kaart boven de tekst, anders eronder. */
export const smalBeeld = L => L.b < 820;

/**
 * Namen bij hun plek: { x, y, z of b (buurt), t: naam, s: regel eronder, kern: stip, onder: naam onder de plek, r: straal van een teken op die plek }.
 * Een naam krijgt een streepje naar zijn plek. Bij een teken komt hij ernaast, of anders erboven of eronder.
 * Wat over een eerdere naam of over een van de vlakken in `bezet` valt, blijft weg.
 */
export function schrijfNamen(c, L, namen, nacht = true, bezet = []) {
  const geweest = bezet.filter(Boolean), raakt = v => geweest.some(g => v[0] < g[2] && v[2] > g[0] && v[1] < g[3] && v[3] > g[1]);
  c.textBaseline = 'middle'; c.lineJoin = 'round'; c.textAlign = 'left';
  for (const p of namen) {
    const [x, y] = L.punt(p.x, p.y, p.b == null ? p.z ?? .012 : L.nu[p.b * 4 + 3]), r = p.r || 0; if (x < 0 || x > L.b || y > L.h) continue;
    c.font = '600 13px Archivo, sans-serif'; const b = Math.max(c.measureText(p.t).width, p.s ? c.measureText(p.s).width : 0), h = p.s ? 16 : 9;
    let tx, yy;
    if (r) {
      const rand = q => Math.max(8, Math.min(q, L.b - b - 8)), plek = [[x + r + 5, y], [x - r - 5 - b, y], [rand(x - b / 2), y - r - h - 2], [rand(x - b / 2), y + r + h + 2]].find(([q, w]) => q >= 6 && q + b <= L.b - 6 && !raakt([q, w - h, q + b, w + h]));
      if (!plek) continue; [tx, yy] = plek; geweest.push([tx - 3, yy - h, tx + b + 3, yy + h]);
    } else {
      yy = p.onder ? y + 34 : Math.max(23, y - 34); tx = Math.max(8, Math.min(p.links ? x - b : x, L.b - b - 10));
      const vak = [tx - 4, yy - 20, tx + b + 4, yy + 18]; if (raakt(vak)) continue; geweest.push(vak);
      c.strokeStyle = nacht ? '#ffffff80' : '#21142a80'; c.lineWidth = 1; c.beginPath(); c.moveTo(x, y); c.lineTo(x, p.onder ? yy - 17 : yy + 14); c.stroke();
    }
    if (p.kern) { c.beginPath(); c.arc(x, y, 3.5, 0, 7); c.fillStyle = '#fff'; c.fill(); }
    c.fillStyle = nacht ? '#fff' : '#21142a'; c.strokeStyle = nacht ? '#170b1e' : '#e6e9f2'; c.lineWidth = 4;
    const ty = p.s ? yy - 8 : yy; c.strokeText(p.t, tx, ty); c.fillText(p.t, tx, ty); if (!p.s) continue;
    c.font = '400 12px Archivo, sans-serif'; c.strokeText(p.s, tx, yy + 7); c.fillText(p.s, tx, yy + 7);
  }
}

/**
 * Opzij slepen draait de kaart, tikken kiest een buurt. Omhoog en omlaag vegen blijft gewoon scrollen.
 * @param {{ bijPak?:()=>void, bijDraai?:()=>void, bijTik:(buurt:number, x:number, y:number)=>void }} af  buurt is -1 naast de kaart; x en y in pixels
 */
export function draaibaar(L, { bijPak, bijDraai, bijTik }) {
  const vak = L.el; let pak = null;
  vak.addEventListener('pointerdown', e => { if (e.button) return; pak = { id: e.pointerId, x: e.clientX, y: e.clientY, draai: L.cam.draai, los: false }; bijPak?.(); });
  vak.addEventListener('pointermove', e => {
    if (!pak || e.pointerId !== pak.id) return;
    const dx = e.clientX - pak.x;
    if (!pak.los && Math.abs(dx) < 7) return;
    if (!pak.los) { pak.los = true; vak.setPointerCapture(e.pointerId); vak.classList.add('sleept'); }
    L.camera({ draai: pak.draai + dx * .006 }, 0); bijDraai?.();
  });
  const los = e => {
    if (!pak || e.pointerId !== pak.id) return;
    const was = pak; pak = null; vak.classList.remove('sleept');
    if (e.type !== 'pointerup' || was.los || Math.hypot(e.clientX - was.x, e.clientY - was.y) > 9) return;
    const v = vak.getBoundingClientRect(), x = e.clientX - v.left, y = e.clientY - v.top; bijTik(L.kies(x, y), x, y); L.vraag();
  };
  vak.addEventListener('pointerup', los); vak.addEventListener('pointercancel', los);
  return () => !!pak;
}

/** Roept naar(stap) aan als een hoofdstuk aan de beurt is. Op een telefoon ligt die grens lager, want de kaart staat daar boven de tekst. */
export function hoofdstukken(verhaal, L, naar) {
  let kijk = null, nu = -1, was = null;
  const begin = () => {
    const lijn = smalBeeld(L) ? 78 : 50; kijk?.disconnect(); was = smalBeeld(L);
    kijk = new IntersectionObserver(l => { for (const e of l) if (e.isIntersecting && +e.target.dataset.stap !== nu) { nu = +e.target.dataset.stap; naar(nu); $$('.hs', verhaal).forEach(h => h.classList.toggle('nu', +h.dataset.stap === nu)); } }, { rootMargin: `-${lijn}% 0px -${100 - lijn}% 0px` });
    $$('.hs', verhaal).forEach(h => kijk.observe(h));
  };
  begin();
  return { herpas: () => { if (was !== smalBeeld(L)) begin(); }, weg: () => kijk.disconnect() };
}

/** Hoeveel van het beeld de tekst, het paneel en de kop innemen; de kaart krijgt de rest. */
export function ruimte(verhaal, L, vak, stap, kop) {
  if (smalBeeld(L)) return { l: 0, r: 0, o: Math.min(vak.offsetHeight + 6, L.h * .55), b: kop?.vak ? kop.vak[3] : 6 };      // op een telefoon ligt het paneel als strook onder aan de kaart
  const tekst = $(`.hs[data-stap="${stap}"]`, verhaal).firstElementChild, links = tekst.getBoundingClientRect().right - verhaal.getBoundingClientRect().left + 24, rechts = L.b - vak.offsetLeft;
  // Is er rechts van de tekst veel ruimte, dan schuift de kaart naast het paneel; anders staat ze erboven.
  const naast = L.b - links - rechts > L.h * .95;
  return { l: Math.min(links, L.b * .5), r: naast ? rechts * .6 : 30, o: naast ? 30 : Math.min(vak.offsetHeight + 30, L.h * .24), b: kop ? 58 : 40 };
}
