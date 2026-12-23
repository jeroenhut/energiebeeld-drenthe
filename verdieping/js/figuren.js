/* ---------- Grafieken: tekenen, schalen en lijnen ---------- */

const figs = [];
function fig(id, draw) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  $(id).replaceChildren(s);
  const f = () => {
    if (s.clientWidth) draw(s, s.clientWidth, s.clientHeight);
  };
  figs.push(f);
  new ResizeObserver(f).observe(s);
}
const redraw = () => figs.forEach(f => f());
function rgb(c) {
  if (c.startsWith('#')) {
    const h = c.slice(1);
    return [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16));
  }
  const m = c.match(/\d+(\.\d+)?/g);
  return m ? m.slice(0, 3).map(Number) : [255, 255, 255];
}
function mix(a, b, t) {
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',')})`;
}
/** Rood, groen en blauw van een kleur uit de stijl: '--af' of 'var(--af)'. */
function colorOf(name) {
  const p = document.createElement('i');
  p.style.color = name.startsWith('--') ? `var(${name})` : name;
  document.body.append(p);
  const c = getComputedStyle(p).color;
  p.remove();
  return rgb(c);
}
function nice(x) {
  const p = 10 ** Math.floor(Math.log10(x || 1)),
    f = x / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
}
function lines(s, W, H, series, n, { xt, xl, zero } = {}) {
  const L = 46,
    R = 16,
    T = 8,
    B = 26,
    all = series.flatMap(x => x.v).filter(v => v != null);
  let lo = Math.min(0, ...all),
    hi = Math.max(...all, 0.001);
  const step = nice((hi - lo) / 4);
  lo = Math.floor(lo / step) * step;
  hi = Math.ceil(hi / step) * step;
  const X = i => L + ((W - L - R) * i) / (n - 1),
    Y = v => T + (H - T - B) * (1 - (v - lo) / (hi - lo));
  let o = '';
  for (let v = lo; v <= hi + 1e-9; v += step)
    o += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="${Math.abs(v) < 1e-9 && zero ? 'var(--mute)' : 'var(--rule)'}"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end" font-size="12" fill="var(--mute)">${nf(v, step < 1 ? 1 : 0)}</text>`;
  (xt || []).forEach(i => (o += `<text x="${X(i)}" y="${H - 6}" text-anchor="middle" font-size="12" fill="var(--mute)">${xl ? xl(i) : i}</text>`));
  series.forEach(x => {
    let d = '',
      pen = false;
    x.v.forEach((v, i) => {
      if (v == null) {
        pen = false;
        return;
      }
      d += (pen ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1);
      pen = true;
    });
    o += `<path d="${d}" fill="none" stroke="${x.c}" stroke-width="2.2" stroke-linejoin="round"${x.s ? ` stroke-dasharray="${x.s}"` : ''}/>`;
  });
  s.innerHTML = o;
}
