/* ---------- Tijdlijn (#tijdlijn) ---------- */

const TL = (() => {
  let IX = null,
    TS = null,
    i = 0,
    lvl = 'buurt',
    lay = 'net',
    norm = 'hh',
    span = 'dag',
    playing = null,
    M3 = null,
    selA = null,
    inited = false,
    frame = null,
    busy = false;
  const cache = new Map(),
    loading = new Map();
  const WD = ['zo', 'ma', 'di', 'wo', 'do', 'vr', 'za'];
  /** Negen kleuren van veel teruglevering naar veel afname; bij één richting de vijf stappen van die richting. */
  let DIV, RA;
  function kleuren() {
    DIV = tweezijdig('tl', 'af', [1, 2, 3, 4]);
    RA = { af: ramp('af'), inv: ramp('tl') };
  }
  const BRK = {
    hh: { af: [0.3, 0.6, 1.1, 2.5], inv: [0.1, 0.3, 0.9, 2.5], net: [0.25, 0.6, 1.2, 3] },
    abs: {
      buurt: { af: [0.05, 0.15, 0.5, 1.5], inv: [0.05, 0.15, 0.5, 1.5], net: [0.05, 0.15, 0.5, 1.5] },
      wijk: { af: [0.3, 1, 3, 8], inv: [0.3, 1, 3, 8], net: [0.3, 1, 3, 8] },
      gemeente: { af: [3, 8, 15, 30], inv: [3, 8, 15, 30], net: [3, 8, 15, 30] }
    }
  };
  const mi = x => {
    let k = 0;
    for (let j = 0; j < IX.months.length; j++) if (IX.months[j].start <= x) k = j;
    return k;
  };
  async function load(k) {
    const m = IX.months[k];
    if (cache.has(k)) return cache.get(k);
    if (loading.has(k)) return loading.get(k);
    const pr = (async () => {
      const b64 = await haalTekst('tijd/' + m.m + '.txt');
      const bin = atob(b64.trim());
      let u8 = new Uint8Array(bin.length);
      for (let j = 0; j < bin.length; j++) u8[j] = bin.charCodeAt(j);
      if (u8[0] === 0x1f && u8[1] === 0x8b) {
        const ds = new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream('gzip')));
        u8 = new Uint8Array(await ds.arrayBuffer());
      }
      const a = new Uint16Array(u8.buffer, u8.byteOffset, u8.byteLength / 2),
        n = m.n,
        S = a.length / n;
      for (let s = 0; s < S; s++) {
        let acc = 0;
        const o = s * n;
        for (let t = 0; t < n; t++) {
          acc = (acc + a[o + t]) & 0xffff;
          a[o + t] = acc;
        }
      }
      cache.set(k, a);
      loading.delete(k);
      if (cache.size > 4) {
        const far = [...cache.keys()].sort((x, y) => Math.abs(y - mi(i)) - Math.abs(x - mi(i)))[0];
        if (far !== k) cache.delete(far);
      }
      return a;
    })();
    loading.set(k, pr);
    return pr;
  }
  const get = (a, m, b, s, t) => {
    const v = a[(b * 2 + s) * m.n + (t - m.start)];
    return v === 65535 ? NaN : v;
  };
  function fmt(x, long) {
    const d = new Date(TS[x] * 60000);
    const p = n => String(n).padStart(2, '0');
    return `${long ? WD[d.getUTCDay()] + ' ' : ''}${d.getUTCDate()} ${MND[d.getUTCMonth()]} ${d.getUTCFullYear()}, ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
  }
  function keyOf(b, l) {
    const r = D.buurten[b];
    return l === 'buurt' ? r[0] + '|' + r[1] + '|' + r[2] : l === 'wijk' ? r[0] + '|' + r[1] : r[0] + '|Hele gemeente';
  }
  function items() {
    if (lvl === 'buurt') {
      const idx = new Map(D.buurten.map((b, j) => [b[0] + '|' + b[1] + '|' + b[2], j]));
      return Object.keys(G.b).map(k => ({ k, p: G.b[k], bs: idx.has(k) ? [idx.get(k)] : [], name: k.split('|')[2] + ', ' + k.split('|')[0] }));
    }
    const g = new Map();
    D.buurten.forEach((b, j) => {
      const k = keyOf(j, lvl);
      if (!g.has(k)) g.set(k, []);
      g.get(k).push(j);
    });
    return D.areas
      .filter(a => a.n === lvl)
      .map(a => {
        const k = a.g + '|' + a.w;
        return { k, p: lvl === 'wijk' ? G.w_[k] : G.g[a.g], bs: g.get(k) || [], name: nm(a) };
      });
  }
  let IT = [];
  function agg(bs, t) {
    const k = mi(t),
      m = IX.months[k],
      a = cache.get(k);
    if (!a) return null;
    let af = 0,
      iv = 0,
      nt = 0,
      ha = 0,
      hi = 0,
      hn = 0,
      na = 0,
      ni = 0,
      nn = 0;
    for (const b of bs) {
      const x = get(a, m, b, 0, t),
        y = get(a, m, b, 1, t),
        h = D.buurten[b][9] || 0;
      if (!isNaN(x)) {
        af += x;
        ha += h;
        na++;
      }
      if (!isNaN(y)) {
        iv += y;
        hi += h;
        ni++;
      }
      if (!isNaN(x) && !isNaN(y)) {
        nt += x - y;
        hn += h;
        nn++;
      }
    }
    return { af: na ? af : null, inv: ni ? iv : null, net: nn ? nt : null, ha, hi, hn };
  }
  function value(r) {
    if (!r) return null;
    const v = r[lay];
    if (v == null) return null;
    if (norm === 'hh') {
      const h = lay === 'af' ? r.ha : lay === 'inv' ? r.hi : r.hn;
      return h >= 10 ? v / h : null;
    }
    return v / 1000;
  }
  function color(v) {
    if (v == null || isNaN(v)) return 'var(--nodata)';
    const B = norm === 'hh' ? BRK.hh[lay] : BRK.abs[lvl][lay];
    if (lay === 'net') {
      if (Math.abs(v) <= B[0]) return DIV[4];
      let j = 0;
      while (j < 3 && Math.abs(v) > B[j + 1]) j++;
      return v > 0 ? DIV[5 + j] : DIV[3 - j];
    }
    let j = 0;
    while (j < 4 && v > B[j]) j++;
    return RA[lay][j];
  }
  function legend() {
    const B = norm === 'hh' ? BRK.hh[lay] : BRK.abs[lvl][lay],
      u = norm === 'hh' ? ' kW/hh' : ' MW',
      f = x => nf(x, x < 1 ? 2 : x < 10 ? 1 : 0);
    const T = { net: 'Netto (afname − teruglevering)', af: 'Afname', inv: 'Teruglevering' }[lay] + (norm === 'hh' ? ', per huishouden' : ', totaal');
    let h = `<div style="color:var(--ink);font-weight:600;width:100%">${T}</div>`;
    if (lay === 'net')
      h += [
        [DIV[0], 'terug > ' + f(B[3])],
        [DIV[1], 'terug ' + f(B[2]) + '–' + f(B[3])],
        [DIV[2], 'terug ' + f(B[1]) + '–' + f(B[2])],
        [DIV[3], 'terug ' + f(B[0]) + '–' + f(B[1])],
        [DIV[4], '± ' + f(B[0])],
        [DIV[5], 'afname ' + f(B[0]) + '–' + f(B[1])],
        [DIV[6], 'afname ' + f(B[1]) + '–' + f(B[2])],
        [DIV[7], 'afname ' + f(B[2]) + '–' + f(B[3])],
        [DIV[8], 'afname > ' + f(B[3])]
      ]
        .map(([c, l]) => `<div><i style="background:${c}"></i>${l}${u}</div>`)
        .join('');
    else
      h += RA[lay]
        .map((c, j) => `<div><i style="background:${c}"></i>${j === 0 ? 'tot ' + f(B[0]) : j === 4 ? 'vanaf ' + f(B[3]) : f(B[j - 1]) + ' – ' + f(B[j])}${u}</div>`)
        .join('');
    return h + '<div><i class="hatch"></i>geen data</div>';
  }
  function computeFrame() {
    frame = new Map();
    IT.forEach(it => frame.set(it, value(agg(it.bs, i))));
  }
  function custom() {
    kleuren();
    return { items: IT, color: it => color(frame ? frame.get(it) : null), legend: legend() };
  }
  async function ensure() {
    const k = mi(i);
    const need = [k];
    if (span === 'week') {
      need.push(mi(Math.max(0, i - 3 * 96)), mi(Math.min(IX.total - 1, i + 4 * 96)));
    } else {
      need.push(mi(Math.min(IX.total - 1, i - (TS[i] % 1440) / 15 + 95)));
    }
    const miss = [...new Set(need)].filter(x => !cache.has(x));
    if (miss.length) {
      $('tl-status').textContent = 'gegevens laden…';
      await Promise.all(miss.map(load));
      $('tl-status').textContent = '';
    }
    if (k + 1 < IX.months.length && !cache.has(k + 1) && !loading.has(k + 1)) load(k + 1).catch(() => {});
  }
  async function update(full) {
    if (busy) return;
    busy = true;
    try {
      await ensure();
      $('tl-r').value = i;
      $('tl-time').textContent = fmt(i, true);
      const fresh = !frame;
      computeFrame();
      if (full || fresh) M3.render();
      else M3.recolor();
      side();
      chart();
    } catch (e) {
      $('tl-status').textContent = 'Laden mislukt: ' + e.message;
    }
    busy = false;
  }
  function areaBs() {
    if (!selA) return D.buurten.map((_, j) => j);
    return selA.bs;
  }
  function side() {
    const bs = areaBs(),
      r = agg(bs, i);
    $('tl-aname').textContent = selA ? selA.name : 'Heel Drenthe';
    $('tl-open').hidden = !selA;
    if (!r) {
      $('tl-aval').textContent = '–';
      return;
    }
    const mw = x => (x == null ? '–' : Math.abs(x) < 1000 ? nf(x, 0) + ' kW' : nf(x / 1000, 1) + ' MW');
    $('tl-aval').textContent =
      r.net == null ? (r.af != null ? 'afname ' + mw(r.af) : 'geen data') : (r.net >= 0 ? 'netto afname ' : 'netto terug ') + mw(Math.abs(r.net));
    const hh = r.ha;
    $('tl-asub').textContent = `afname ${mw(r.af)} · teruglevering ${mw(r.inv)}${r.ha >= 10 && r.af != null ? ` · ${nf(r.af / r.ha, 2)} kW afname per huishouden` : ''}`;
  }
  function chart() {
    const s = $('tl-chart').querySelector('svg');
    if (!s || !s.clientWidth) return;
    const W = s.clientWidth,
      H = s.clientHeight;
    const day0 = i - Math.round((TS[i] % 1440) / 15);
    let a0 = span === 'week' ? day0 - 3 * 96 : day0,
      n = span === 'week' ? 7 * 96 : 96;
    a0 = Math.max(0, a0);
    n = Math.min(n, IX.total - a0);
    const bs = areaBs(),
      AF = [],
      IV = [],
      NT = [];
    for (let t = a0; t < a0 + n; t++) {
      const r = agg(bs, t);
      AF.push(r?.af ?? null);
      IV.push(r?.inv ?? null);
      NT.push(r?.net ?? null);
    }
    const all = [...AF, ...IV, ...NT].filter(v => v != null),
      big = Math.max(1, ...all.map(Math.abs)) >= 2000,
      dv = big ? 1000 : 1;
    $('tl-unit').textContent = big ? 'MW' : 'kW';
    const L = 46,
      R = 8,
      T = 8,
      B = 26;
    let lo = Math.min(0, ...all) / dv,
      hi = Math.max(0.001, ...all) / dv;
    const st = nice((hi - lo) / 4);
    lo = Math.floor(lo / st) * st;
    hi = Math.ceil(hi / st) * st;
    const X = t => L + ((W - L - R) * (t - a0)) / (n - 1),
      Y = v => T + (H - T - B) * (1 - (v - lo) / (hi - lo));
    let o = '';
    for (let v = lo; v <= hi + 1e-9; v += st)
      o += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="${Math.abs(v) < 1e-9 ? 'var(--mute)' : 'var(--rule)'}"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end" font-size="11" fill="var(--mute)">${nf(v, st < 1 ? 1 : 0)}</text>`;
    if (span === 'dag') {
      for (let h = 0; h <= 24; h += W < 420 ? 6 : 3) {
        const t = a0 + h * 4;
        o += `<text x="${X(Math.min(t, a0 + n - 1))}" y="${H - 6}" text-anchor="middle" font-size="11" fill="var(--mute)">${h}</text>`;
      }
    } else
      for (let d = 0; d < 7; d++) {
        const t = a0 + d * 96;
        if (t < a0 + n) {
          const dd = new Date(TS[t] * 60000);
          o += `<line x1="${X(t)}" x2="${X(t)}" y1="${T}" y2="${H - B}" stroke="var(--rule)"/><text x="${X(t) + 3}" y="${H - 6}" font-size="11" fill="var(--mute)">${WD[dd.getUTCDay()]} ${dd.getUTCDate()}</text>`;
        }
      }
    const P = (arr, c, w) => {
      let d = '',
        pen = false;
      arr.forEach((v, j) => {
        if (v == null) {
          pen = false;
          return;
        }
        d += (pen ? 'L' : 'M') + X(a0 + j).toFixed(1) + ' ' + Y(v / dv).toFixed(1);
        pen = true;
      });
      return `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linejoin="round"/>`;
    };
    o += P(AF, 'var(--af)', 1.8) + P(IV, 'var(--inv)', 1.8) + P(NT, 'var(--ink)', 1.4);
    if (i >= a0 && i < a0 + n) o += `<line x1="${X(i)}" x2="${X(i)}" y1="${T}" y2="${H - B}" stroke="var(--lilac)" stroke-width="2"/>`;
    s.innerHTML = o;
    s.onclick = e => {
      const r = s.getBoundingClientRect(),
        t = Math.round(a0 + ((e.clientX - r.left - L) / (W - L - R)) * (n - 1));
      if (t >= a0 && t < a0 + n) {
        i = t;
        update();
      }
    };
  }
  function setSeg(id, v) {
    $$('#' + id + ' button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === v)));
  }
  function stop() {
    if (playing) {
      clearInterval(playing);
      playing = null;
      $('tl-play').textContent = 'Afspelen';
    }
  }
  function play() {
    if (playing) return stop();
    $('tl-play').textContent = 'Pauze';
    const st = +$('tl-step').value;
    playing = setInterval(() => {
      if (busy) return;
      i = (i + st) % IX.total;
      update();
    }, +$('tl-speed').value);
  }
  let initP = null;
  function init() {
    return (initP ??= init2());
  }
  async function init2() {
    inited = true;
    IX = await haalJson('tijd/idx');
    const miss = new Set(IX.missing);
    TS = new Int32Array(IX.total);
    let x = 0;
    for (const m of IX.months) {
      const [d, tm] = m.t0.split(' '),
        [y, mo, dd] = d.split('-').map(Number),
        [hh, mm] = tm.split(':').map(Number);
      let t = Date.UTC(y, mo - 1, dd, hh, mm) / 60000;
      for (let c = 0; c < m.n;) {
        const dt = new Date(t * 60000),
          s = `${dt.toISOString().slice(0, 10)} ${dt.toISOString().slice(11, 16)}`;
        if (!miss.has(s)) {
          TS[x++] = t;
          c++;
        }
        t += 15;
      }
    }
    i = IX.jumps.find(j => j.label.startsWith('Midzomer'))?.i ?? 0;
    $('tl-r').max = IX.total - 1;
    $('tl-ticks').innerHTML = IX.months.map(m => `<span style="left:${((m.start / IX.total) * 100).toFixed(2)}%">${MND[+m.m.slice(5) - 1]}</span>`).join('');
    $('tl-jump').innerHTML = '<option value="">kies…</option>' + IX.jumps.map(j => `<option value="${j.i}">${esc(j.label)}</option>`).join('');
    M3 = makeMap('m3', {
      lvl: () => lvl,
      custom,
      leg: 'm3leg',
      hi: () => (selA ? selA.p : null),
      hover: it => {
        if (!it || !frame) return;
        const v = frame.get(it);
        $('tl-status').textContent = `${it.name}: ${v == null ? 'geen data' : nf(v, 2) + (norm === 'hh' ? ' kW/hh' : ' MW')}`;
      },
      click: it => {
        selA = it;
        M3.hilite();
        side();
        chart();
      }
    });
    const sec = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    $('tl-chart').append(sec);
    new ResizeObserver(() => chart()).observe(sec);
    $('tl-r').oninput = e => {
      i = +e.target.value;
      $('tl-time').textContent = fmt(i, true);
    };
    $('tl-r').onchange = () => update();
    $('tl-play').onclick = play;
    $('tl-back').onclick = () => {
      i = Math.max(0, i - +$('tl-step').value);
      update();
    };
    $('tl-fwd').onclick = () => {
      i = Math.min(IX.total - 1, i + +$('tl-step').value);
      update();
    };
    $('tl-dback').onclick = () => {
      i = Math.max(0, i - 96);
      update();
    };
    $('tl-dfwd').onclick = () => {
      i = Math.min(IX.total - 1, i + 96);
      update();
    };
    $('tl-speed').onchange = () => {
      if (playing) {
        stop();
        play();
      }
    };
    $('tl-jump').onchange = e => {
      if (e.target.value !== '') {
        i = +e.target.value;
        update();
      }
    };
    $('tl-lvl').onclick = e => {
      const b = e.target.closest('button');
      if (!b) return;
      lvl = b.dataset.v;
      setSeg('tl-lvl', lvl);
      selA = null;
      IT = items();
      update(true);
    };
    $('tl-lay').onclick = e => {
      const b = e.target.closest('button');
      if (!b) return;
      lay = b.dataset.v;
      setSeg('tl-lay', lay);
      update(true);
    };
    $('tl-norm').onclick = e => {
      const b = e.target.closest('button');
      if (!b) return;
      norm = b.dataset.v;
      setSeg('tl-norm', norm);
      update(true);
    };
    $('tl-span').onclick = e => {
      const b = e.target.closest('button');
      if (!b) return;
      span = b.dataset.v;
      setSeg('tl-span', span);
      update();
    };
    $('tl-drenthe').onclick = () => {
      selA = null;
      M3.hilite();
      side();
      chart();
    };
    $('tl-open').onclick = () => {
      if (!selA) return;
      const p = selA.k.split('|');
      stop();
      if (lvl === 'buurt') go(p[0], p[1], p[2]);
      else go(p[0], p[1]);
    };
    document.addEventListener('keydown', e => {
      if (location.hash !== '#tijdlijn' || /INPUT|SELECT/.test(e.target.tagName)) return;
      if (e.key === 'ArrowRight') {
        i = Math.min(IX.total - 1, i + +$('tl-step').value);
        update();
      }
      if (e.key === 'ArrowLeft') {
        i = Math.max(0, i - +$('tl-step').value);
        update();
      }
      if (e.key === ' ') {
        e.preventDefault();
        play();
      }
    });
    IT = items();
  }
  return {
    init: () => init().catch(e => console.error(e)),
    show: async () => {
      await init();
      if (!IT.length) IT = items();
      update(true);
    },
    stop,
    refresh: () => {
      if (inited && M3 && frame) M3.render();
    }
  };
})();
