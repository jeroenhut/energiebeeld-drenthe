/* ---------- Kaart van Drenthe: tekenen, zoomen, kiezen en kleurschalen ---------- */

/* Keuzes voor 'Kleur op' in de kaart: naam, waarde per gebied, kleurschaal en aantal decimalen.
   AV geldt voor gemeenten en wijken, BV voor buurten. Schaal 'd' is tweezijdig: afname tegenover teruglevering. */
const AV = {
  omk: ['Piekverhouding: teruglevering ÷ afname', a => a.r.omk, 'd', 2],
  ntk: ['Grootste netto teruglevering per huishouden (kW)', a => KW(a, 'ntk'), 'tl', 2],
  nak: ['Grootste netto afname per huishouden (kW)', a => KW(a, 'nak'), 'af', 2],
  kwa: ['Piek afname per huishouden (kW)', a => KW(a, 'kwa'), 'af', 2],
  kwi: ['Piek teruglevering per huishouden (kW)', a => KW(a, 'kwi'), 'tl', 2],
  afi: ['Afvlakpotentieel teruglevering (MW)', a => a.r.afi, 'tl', 2],
  afa: ['Afvlakpotentieel afname (MW)', a => a.r.afa, 'af', 2],
  pct: ['Teruglevering als % van afname', a => a.s.teruglevering_pct, 'tl', 0],
  uren: ['Uren netto teruglevering per jaar', a => a.s.uren_netto_teruglevering, 'tl', 0],
  pvp: ['% kleinverbruikaansluitingen met zonnepanelen (Enexis)', a => VRa(a, r => (r.kva ? (r.kvpv / r.kva) * 100 : null)), 'tl', 0],
  kwpa: ['Zonnepanelen kleinverbruik per aansluiting (kWp, Enexis)', a => VRa(a, r => (r.kva ? r.kwp / r.kva : null)), 'tl', 2],
  gvz: ['Zon op grootverbruik in bedrijf (MW, Enexis)', a => VRa(a, r => r.zb || null), 'tl', 1],
  sjaa: ['Jaarverbruik per kleinverbruikaansluiting (kWh, Enexis)', a => VRa(a, r => (r.en ? (r.sja / r.en) * 1000 : null)), 'af', 0],
  gasa: ['Gasverbruik per aansluiting (m³, Enexis)', a => VRa(a, r => (r.gn ? r.gas / r.gn : null)), 'warmte', 0],
  paf: ['Piek afname (MW)', a => a.s.piek_afname_MW, 'af', 1],
  pinv: ['Piek teruglevering (MW)', a => a.s.piek_invoeding_MW, 'tl', 1]
};
const BV = {
  kwa: ['Piek afname per huishouden (kW)', b => b[10], 'af', 2],
  kwi: ['Piek teruglevering per huishouden (kW)', b => b[11], 'tl', 2],
  pct: ['Teruglevering als % van afname', b => b[5], 'tl', 0],
  paf: ['Piek afname (MW)', b => b[6], 'af', 2],
  pinv: ['Piek teruglevering (MW)', b => b[7], 'tl', 2],
  af: ['Afname per jaar (MWh)', b => b[3], 'af', 0],
  inv: ['Teruglevering per jaar (MWh)', b => b[4], 'tl', 0],
  pvp: ['% kleinverbruikaansluitingen met zonnepanelen (Enexis)', b => VRb(b, r => (r.kva ? (r.kvpv / r.kva) * 100 : null)), 'tl', 0],
  kwpa: ['Zonnepanelen kleinverbruik per aansluiting (kWp, Enexis)', b => VRb(b, r => (r.kva ? r.kwp / r.kva : null)), 'tl', 2],
  gvz: ['Zon op grootverbruik in bedrijf (MW, Enexis)', b => VRb(b, r => r.zb || null), 'tl', 1],
  sjaa: ['Jaarverbruik per kleinverbruikaansluiting (kWh, Enexis)', b => VRb(b, r => (r.en >= 10 ? (r.sja / r.en) * 1000 : null)), 'af', 0],
  gasa: ['Gasverbruik per aansluiting (m³, Enexis)', b => VRb(b, r => (r.gn >= 10 ? r.gas / r.gn : null)), 'warmte', 0]
};
const VRa = (a, f) => {
    if (!VR) return null;
    const r = a.n === 'wijk' ? VR.w[a.g + '|' + a.w] : VR.g[a.g];
    return r ? f(r) : null;
  },
  VRb = (b, f) => {
    if (!VR) return null;
    const r = VR.b[b[0] + '|' + b[1] + '|' + b[2]];
    return r ? f(r) : null;
  };
const bbC = {};
function bb(p) {
  if (bbC[p]) return bbC[p];
  let x0 = 1e9,
    y0 = 1e9,
    x1 = -1e9,
    y1 = -1e9;
  for (const seg of p.split('M').slice(1)) {
    const n = seg.replace(/[lz]/g, ' ').trim().split(/\s+/).map(Number);
    let x = n[0],
      y = n[1];
    for (let i = 0; i + 1 < n.length; i += 2) {
      if (i) {
        x += n[i];
        y += n[i + 1];
      }
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
  }
  return (bbC[p] = [x0, y0, x1, y1]);
}
function brk(vals, v) {
  const s = vals.filter(x => x != null).sort((a, b) => a - b);
  if (!s.length) return [0, 0, 0, 0];
  return [0.2, 0.4, 0.6, 0.8].map(q => s[Math.min(s.length - 1, Math.floor(q * s.length))]);
}
function makeMap(id, o) {
  const host = $(id),
    svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  host.replaceChildren(svg);
  if (o.zoom !== false) {
    const z = document.createElement('div');
    z.className = 'zb';
    z.innerHTML =
      '<button aria-label="Inzoomen">+</button><button aria-label="Uitzoomen">−</button><button aria-label="Hele provincie" style="font-size:14px">⤢</button>';
    host.append(z);
    const [zi, zo, zr] = z.children;
    zi.onclick = () => zoomBy(0.6);
    zo.onclick = () => zoomBy(1 / 0.6);
    zr.onclick = () => {
      vb = full();
      setVB();
    };
  }
  const full = () => (o.full ? o.full() : [0, 0, G.w, G.h]);
  let vb = full(),
    items = [],
    lockK = null;
  const pill = document.createElement('div');
  pill.className = 'lockpill';
  pill.hidden = true;
  host.append(pill);
  const lname = it =>
    !it
      ? ''
      : o.label
        ? o.label(it)
        : it.vg
          ? vgN(it.vg)
          : it.b
            ? (it.k || '').split('|')[2]
            : it.d?.w && !/^Hele gemeente/.test(it.d.w)
              ? wn(it.d.w)
              : it.d?.g || it.name || '';
  function setLock(it) {
    lockK = it ? it.k : null;
    pill.hidden = !it;
    if (it) pill.innerHTML = `<span>Vastgezet: <b>${esc(lname(it))}</b></span><button type="button" aria-label="Selectie opheffen">Opheffen</button>`;
    hilite();
  }
  function unlock() {
    setLock(null);
    o.unlock?.();
  }
  pill.addEventListener('click', e => {
    if (e.target.closest('button')) unlock();
  });
  if (o.click && o.hover)
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && lockK != null && host.offsetParent) unlock();
    });
  function setVB() {
    svg.setAttribute('viewBox', vb.join(' '));
    const k = vb[2] / Math.max(1, svg.clientWidth || 600);
    $$('text', svg).forEach(t => {
      t.setAttribute('font-size', (+t.dataset.s || 12) * k);
      t.setAttribute('stroke-width', 3 * k);
    });
    const zoomed = vb[2] < G.w * 0.4;
    $$('.wl', svg).forEach(t => (t.style.display = zoomed ? '' : 'none'));
    $$('.gl', svg).forEach(t => (t.style.display = zoomed && o.lvl() !== 'gemeente' ? 'none' : ''));
    // Niet ingezoomd scrolt een veeg omhoog of omlaag de pagina; ingezoomd verschuift hij de kaart.
    host.style.touchAction = vb[2] > G.w * 0.98 ? 'pan-y' : 'none';
    host.classList.toggle('krap', svg.clientWidth < 500 && vb[2] > G.w * 0.6);
    o.onzoom?.(vb, k, svg);
    ruimNamen();
  }
  /**
   * Houdt de namen op de kaart leesbaar. Een naam die rechts buiten beeld valt, komt links van zijn punt
   * (alleen namen met data-dx, de afstand tot dat punt). De naam van een vlak schuift een of twee regels op
   * als hij over een andere naam of een icoon valt. Wat dan nog over een belangrijkere naam valt, verdwijnt.
   */
  function ruimNamen() {
    const rand = svg.getBoundingClientRect(),
      namen = $$('text[data-s]', svg);
    if (!rand.width) return;
    const klap = t => {
      const links = t.dataset.klap !== '1';
      t.setAttribute('x', +t.getAttribute('x') + (links ? -2 : 2) * +t.dataset.dx);
      t.setAttribute('text-anchor', links ? 'end' : 'start');
      t.dataset.klap = links ? '1' : '';
    };
    for (const t of namen) {
      t.classList.remove('weg');
      t.removeAttribute('dy');
      if (t.dataset.klap === '1') klap(t);
    }
    namen.filter(t => t.dataset.dx && t.getBoundingClientRect().right > rand.right - 2).forEach(klap);
    const gewicht = t => (+t.getAttribute('font-weight') || 400) * +t.dataset.s,
      vak = e => e.getBoundingClientRect(),
      iconen = $$('.eic:not(.weg)', svg)
        .map(vak)
        .filter(r => r.width),
      schaal = vb[2] / rand.width,
      gezet = [],
      plek = [];
    for (const [t, r] of namen
      .map(t => [t, vak(t)])
      .filter(([, r]) => r.width)
      .sort((a, b) => gewicht(b[0]) - gewicht(a[0]))) {
      const speling = r.height * 0.22,
        vrij = (lijst, dy) =>
          !lijst.some(q => r.left < q.right && r.right > q.left && r.top + dy + speling < q.bottom && r.bottom + dy - speling > q.top),
        stappen = (t.getAttribute('text-anchor') === 'middle' ? [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8] : [0]).map(f => f * r.height),
        dy = stappen.find(d => vrij(gezet, d) && vrij(iconen, d)) ?? stappen.find(d => vrij(gezet, d));
      plek.push([t, dy]);
      if (dy !== undefined) gezet.push({ left: r.left, right: r.right, top: r.top + dy, bottom: r.bottom + dy });
    }
    // De naam van een punt dat net buiten beeld ligt, zou half zichtbaar zijn.
    const half = t => t.getAttribute('text-anchor') !== 'middle' && (vak(t).left < rand.left - 2 || vak(t).right > rand.right + 2);
    for (const [t, dy] of plek)
      if (dy === undefined || half(t)) t.classList.add('weg');
      else if (dy) t.setAttribute('dy', dy * schaal);
  }
  function zoomBy(f, cx, cy) {
    cx ??= vb[0] + vb[2] / 2;
    cy ??= vb[1] + vb[3] / 2;
    const w = Math.min(G.w * 1.2, Math.max(G.w / 40, vb[2] * f)),
      h = (w * vb[3]) / vb[2];
    vb = [cx - ((cx - vb[0]) * w) / vb[2], cy - ((cy - vb[1]) * h) / vb[3], w, h];
    setVB();
  }
  function zoomTo(p) {
    const [x0, y0, x1, y1] = bb(p),
      pd = Math.max(x1 - x0, y1 - y0) * 0.12;
    const w = Math.max(x1 - x0, y1 - y0) + 2 * pd;
    vb = [(x0 + x1) / 2 - w / 2, (y0 + y1) / 2 - w / 2, w, w];
    setVB();
  }
  function pt(e) {
    const r = svg.getBoundingClientRect(),
      s = Math.max(vb[2] / r.width, vb[3] / r.height);
    const ox = (r.width * s - vb[2]) / 2,
      oy = (r.height * s - vb[3]) / 2;
    return [vb[0] - ox + (e.clientX - r.left) * s, vb[1] - oy + (e.clientY - r.top) * s, s];
  }
  if (o.zoom !== false) {
    svg.addEventListener(
      'wheel',
      e => {
        e.preventDefault();
        const [x, y] = pt(e);
        zoomBy(e.deltaY > 0 ? 1.25 : 0.8, x, y);
      },
      { passive: false }
    );
  }
  let drag = null,
    moved = 0;
  const ptrs = new Map();
  let downI = null;
  svg.addEventListener('pointerdown', e => {
    ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    downI = e.target.dataset?.i ?? null;
    moved = 0;
    if (o.zoom === false) return;
    drag = [e.clientX, e.clientY, vb.slice()];
    moved = 0;
    svg.setPointerCapture(e.pointerId);
  });
  svg.addEventListener('pointermove', e => {
    if (ptrs.size === 2 && o.zoom !== false) {
      const pr = [...ptrs.values()],
        d0 = Math.hypot(pr[0][0] - pr[1][0], pr[0][1] - pr[1][1]);
      ptrs.set(e.pointerId, [e.clientX, e.clientY]);
      const pn = [...ptrs.values()],
        d1 = Math.hypot(pn[0][0] - pn[1][0], pn[0][1] - pn[1][1]);
      if (d0 && d1) zoomBy(d0 / d1);
      moved = 99;
      return;
    }
    if (drag) {
      const r = svg.getBoundingClientRect(),
        s = Math.max(vb[2] / r.width, vb[3] / r.height),
        dx = e.clientX - drag[0],
        dy = e.clientY - drag[1];
      moved = Math.max(moved, Math.abs(dx) + Math.abs(dy));
      if (moved > 4) {
        svg.classList.add('drag');
        vb = [drag[2][0] - dx * s, drag[2][1] - dy * s, vb[2], vb[3]];
        setVB();
      }
      return;
    }
    if (lockK != null) return;
    const i = e.target.dataset?.i;
    if (i != null) o.hover?.(items[+i]);
  });
  const end = e => {
    ptrs.delete(e.pointerId);
    svg.classList.remove('drag');
    const was = drag;
    drag = null;
    if (moved > 4) return;
    const i = downI;
    downI = null;
    if (i != null && e.type === 'pointerup' && o.click) {
      const it = items[+i];
      if (o.hover && lockK != null && it.k === lockK) {
        unlock();
        return;
      }
      if (o.hover) setLock(it);
      o.click(it);
    }
  };
  svg.addEventListener('pointerup', end);
  svg.addEventListener('pointercancel', end);
  svg.addEventListener('pointerleave', () => {
    if (lockK == null) o.hover?.(null);
  });
  let colf = () => 'var(--nodata)';
  function render() {
    if (!G || !D) return;
    const lvl = o.lvl();
    let list, legend;
    if (o.custom) {
      const c = o.custom();
      list = c.items;
      colf = c.color;
      legend = c.legend;
    } else {
      const v = o.v();
      let def;
      if (lvl === 'buurt') {
        def = BV[v] || BV.kwa;
        const map = new Map(D.buurten.map(b => [b[0] + '|' + b[1] + '|' + b[2], b]));
        list = Object.keys(G.b).map(k => ({ k, p: G.b[k], d: map.get(k) || null, b: true }));
      } else {
        def = AV[v] || AV.omk;
        list = D.areas.filter(a => a.n === lvl).map(a => ({ k: a.g + '|' + a.w, p: lvl === 'wijk' ? G.w_[a.g + '|' + a.w] : G.g[a.g], d: a }));
      }
      const val = it => (it.d ? def[1](it.d) : null);
      if (def[2] === 'd') {
        const DB = [0.5, 0.67, 0.9, 1.11, 1.5, 2],
          DC = tweezijdig('af', 'tl', [1, 3, 4]);
        colf = it => {
          const x = val(it);
          if (x == null) return 'var(--nodata)';
          let i = 0;
          while (i < 6 && x > DB[i]) i++;
          return DC[i];
        };
        legend =
          `<div style="color:var(--ink);font-weight:600;width:100%">${esc(def[0])}</div>` +
          [
            ['afname > 2× teruglevering', 0],
            ['afname 1,5–2×', 1],
            ['afname 1,1–1,5×', 2],
            ['vergelijkbaar (0,9–1,1)', 3],
            ['teruglevering 1,1–1,5×', 4],
            ['teruglevering 1,5–2×', 5],
            ['teruglevering > 2× afname', 6]
          ]
            .map(([l, i]) => `<div><i style="background:${DC[i]}"></i>${l}</div>`)
            .join('') +
          '<div><i style="background:var(--nodata)"></i>geen of afgeschermde data</div>';
      } else {
        const b = brk(list.map(val), v),
          R = ramp(def[2]);
        colf = it => {
          const x = val(it);
          if (x == null) return 'var(--nodata)';
          let i = 0;
          while (i < 4 && x > b[i]) i++;
          return R[i];
        };
        const f = x => nf(x, def[3]);
        legend =
          `<div style="color:var(--ink);font-weight:600;width:100%">${esc(def[0])}</div>` +
          R.map((c, i) => `<div><i style="background:${c}"></i>${i === 0 ? 'tot ' + f(b[0]) : i === 4 ? 'vanaf ' + f(b[3]) : f(b[i - 1]) + ' – ' + f(b[i])}</div>`).join(
            ''
          ) +
          '<div><i style="background:var(--nodata)"></i>geen of afgeschermde data</div>';
      }
    }
    items = list;
    let s =
      (o.under ? o.under() : '') +
      list
        .map((it, i) => {
          const f = colf(it);
          return `<path d="${it.p || ''}" data-i="${i}" fill="${f}" ${o.pst ? o.pst(it, f) : `stroke="var(--bg)" stroke-width="${lvl === 'buurt' ? 0.5 : 0.8}"`} vector-effect="non-scaling-stroke"/>`;
        })
        .join('');
    if (lvl !== 'gemeente')
      s += Object.values(G.g)
        .map(p => `<path d="${p}" fill="none" stroke="var(--ink)" stroke-width="1.2" stroke-opacity=".7" vector-effect="non-scaling-stroke" pointer-events="none"/>`)
        .join('');
    s += (o.extra ? o.extra() : '') + '<g class="hi"></g>';
    s += D.areas
      .filter(a => a.n === 'gemeente')
      .map(a => {
        const c = G.c[a.g + '|Hele gemeente'];
        return c
          ? `<text class="gl" x="${c[0]}" y="${c[1]}" data-s="13" text-anchor="middle" font-weight="600" fill="var(--ink)" stroke="var(--bg)" paint-order="stroke">${esc(a.g)}</text>`
          : '';
      })
      .join('');
    if (lvl === 'wijk')
      s += D.areas
        .filter(a => a.n === 'wijk')
        .map(a => {
          const c = G.c[a.g + '|' + a.w];
          return c
            ? `<text class="wl" x="${c[0]}" y="${c[1]}" data-s="11" text-anchor="middle" fill="var(--ink)" stroke="var(--bg)" paint-order="stroke">${esc(wn(a.w))}</text>`
            : '';
        })
        .join('');
    svg.innerHTML = s;
    hilite();
    setVB();
    if (o.leg) $(o.leg).innerHTML = legend;
  }
  function hilite() {
    const g = svg.querySelector('.hi');
    if (!g) return;
    let hp;
    if (o.hi) hp = o.hi();
    else if (o.lvl() !== 'vg') {
      const cur = area();
      hp = cur ? (cur.n === 'buurt' ? G.b[cur.g + '|' + cur.w + '|' + cur.b] : cur.n === 'wijk' ? G.w_[cur.g + '|' + cur.w] : G.g[cur.g]) : null;
    }
    const lk = lockK != null ? items.find(x => x.k === lockK) : null;
    g.innerHTML =
      (hp ? `<path d="${hp}" fill="none" stroke="var(--ink)" stroke-width="3" vector-effect="non-scaling-stroke" pointer-events="none"/>` : '') +
      (lk && lk.p && lk.p !== hp
        ? `<path d="${lk.p}" fill="none" stroke="var(--ink)" stroke-width="3.5" stroke-dasharray="6 3" vector-effect="non-scaling-stroke" pointer-events="none"/>`
        : '');
  }
  function recolor() {
    svg.querySelectorAll('path[data-i]').forEach(p => p.setAttribute('fill', colf(items[+p.dataset.i])));
  }
  return {
    render,
    recolor,
    hilite,
    zoomTo,
    unlock,
    lockBy: k => {
      const it = items.find(x => x.k === k);
      if (!it) return;
      setLock(it);
      o.click?.(it);
      if (it.zp || it.p) zoomTo(it.zp || it.p);
    },
    reset: () => {
      vb = full();
      setVB();
    }
  };
}
const MVG = [
  ['Pieken en netbelasting', ['omk', 'ntk', 'nak', 'kwa', 'kwi', 'paf', 'pinv']],
  ['Flexibiliteit', ['afi', 'afa', 'uren']],
  ['Energie over het jaar', ['pct', 'af', 'inv', 'sjaa', 'gasa']],
  ['Zonnepanelen', ['pvp', 'kwpa', 'gvz']]
];
function mvarHTML(V) {
  const seen = new Set(MVG.flatMap(x => x[1])),
    rest = Object.keys(V).filter(k => !seen.has(k));
  return [...MVG, ['Overig', rest]]
    .map(([t, ks]) => {
      const o = ks
        .filter(k => V[k])
        .map(k => `<option value="${k}">${esc(V[k][0])}</option>`)
        .join('');
      return o ? `<optgroup label="${esc(t)}">${o}</optgroup>` : '';
    })
    .join('');
}
