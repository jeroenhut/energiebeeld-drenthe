/**
 * Het energielandschap: alle buurten van Drenthe als blokken met een eigen hoogte en kleur.
 * Eigen WebGL2-tekenaar zonder bibliotheek. Zonder WebGL2 tekent hij dezelfde kaart plat in 2D.
 *
 * Coördinaten: de kaartdata gebruikt 0..10000 (oost) bij 0..10083 (zuid). In de wereld van de
 * camera is dat ongeveer -1..1, met y naar het noorden en z omhoog.
 */
import earcut from '../vendor/earcut.js';

const MX = 5000, MY = 5041, S = 1 / 5000;
export const naarWereld = (x, y) => [(x - MX) * S, (MY - y) * S];
export const naarKaart = (X, Y) => [X / S + MX, MY - Y / S];

const VS = `#version 300 es
precision highp float;
in vec2 p; in float h; in vec2 n; in float id;
uniform sampler2D uB; uniform mat4 uM, uZ;
out vec3 k; out vec3 s; out vec2 m; out float hoog;
void main(){
  vec4 b = texelFetch(uB, ivec2(int(id), 0), 0);
  vec4 w = vec4(p, b.a * h, 1.);
  gl_Position = uM * w; s = (uZ * w).xyz * .5 + .5;
  k = b.rgb; m = n; hoog = h;
}`;
/* Zonder zon krijgen de wanden vast licht uit het noordwesten. Met zon (uZon.w > 0) telt de stand van de zon en valt er schaduw. */
const FS = `#version 300 es
precision highp float;
in vec3 k; in vec3 s; in vec2 m; in float hoog;
uniform highp sampler2DShadow uS; uniform vec4 uZon; uniform float uKorrel;
out vec4 o;
void main(){
  float wand = step(.1, dot(m, m)), licht = mix(1., .66 + .2 * dot(m, normalize(vec2(-.55, .83))), wand);
  vec3 tint = vec3(1.);
  if (uZon.w > 0.) {
    float vrij = 0.;
    for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) vrij += texture(uS, vec3(s.xy + vec2(i, j) * uKorrel, s.z - .0025));
    vrij /= 9.;
    float raak = mix(1., max(0., dot(m, uZon.xy)), wand), zon = mix(mix(.74, 1.02, vrij), .5 + .5 * raak * vrij, wand);
    licht = mix(licht, zon, uZon.w);
    tint = mix(vec3(1.), mix(vec3(1., .86, .74), vec3(1.), smoothstep(.1, .6, uZon.z)), vrij * raak * uZon.w);
  }
  licht *= mix(1., mix(.72, 1., hoog), wand);
  o = vec4(k * licht * tint, 1.);
}`;
const VZ = `#version 300 es
precision highp float;
in vec2 p; in float h; in float id;
uniform sampler2D uB; uniform mat4 uZ;
void main(){ gl_Position = uZ * vec4(p, texelFetch(uB, ivec2(int(id), 0), 0).a * h, 1.); }`;
const FZ = `#version 300 es
precision mediump float;
void main(){}`;
const FL = `#version 300 es
precision mediump float;
in vec3 k; out vec4 o;
void main(){ o = vec4(k, 1.); }`;
const VL = `#version 300 es
precision highp float;
in vec2 p; in float id;
uniform sampler2D uB; uniform mat4 uM; uniform vec3 uLijn; uniform float uSterk;
out vec3 k;
void main(){
  vec4 b = texelFetch(uB, ivec2(int(id), 0), 0);
  gl_Position = uM * vec4(p, b.a + .0012, 1.);
  k = mix(b.rgb, uLijn, uSterk);
}`;

export function programma(gl, vs, fs, vast = []) {
  const p = gl.createProgram();
  for (const [t, bron] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(t);
    gl.shaderSource(s, bron);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  vast.forEach((naam, i) => gl.bindAttribLocation(p, i, naam));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  return p;
}

/* ---------- 4x4-matrices, kolom voor kolom ---------- */
function maal(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
    o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  return o;
}
function omgekeerd(m) {
  const a = Array.from(m), o = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  for (let i = 0; i < 4; i++) {
    let p = i;
    for (let r = i + 1; r < 4; r++) if (Math.abs(a[i * 4 + r]) > Math.abs(a[i * 4 + p])) p = r;
    if (p !== i) for (let c = 0; c < 4; c++) {
      [a[c * 4 + i], a[c * 4 + p]] = [a[c * 4 + p], a[c * 4 + i]];
      [o[c * 4 + i], o[c * 4 + p]] = [o[c * 4 + p], o[c * 4 + i]];
    }
    const d = a[i * 4 + i];
    for (let c = 0; c < 4; c++) { a[c * 4 + i] /= d; o[c * 4 + i] /= d; }
    for (let r = 0; r < 4; r++) if (r !== i) {
      const f = a[i * 4 + r];
      for (let c = 0; c < 4; c++) { a[c * 4 + r] -= f * a[c * 4 + i]; o[c * 4 + r] -= f * o[c * 4 + i]; }
    }
  }
  return o;
}

const zacht = t => 1 - Math.pow(1 - t, 3);
const inuit = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const BEELD = 26 * Math.PI / 180;         // beeldhoek van de camera
const rustig = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export class Landschap {
  /**
   * @param {HTMLElement} el      houder; het landschap maakt zelf twee canvassen
   * @param {{ringen:number[][][]}} kaart  per buurt een lijst ringen, elk [x0,y0,x1,y1,…]
   * @param {{vast?:boolean, rand?:number}} opties  vast: niet te bedienen (achtergrond van het verhaal)
   */
  constructor(el, kaart, opties = {}) {
    this.el = el; this.kaart = kaart; this.n = kaart.ringen.length; this.opties = opties;
    this.doek = el.appendChild(document.createElement('canvas'));
    this.lagen = el.appendChild(document.createElement('canvas'));
    this.doek.className = 'ls-doek'; this.lagen.className = 'ls-lagen';
    this.ctx = this.lagen.getContext('2d');
    this.van = new Float32Array(this.n * 4); this.naar = new Float32Array(this.n * 4); this.nu = new Float32Array(this.n * 4);
    this.tBegin = 0; this.tDuur = 0; this.golf = 0;
    this.cam = { x: 0, y: 0, afstand: 5.2, kantel: 0, draai: 0 }; this.camVan = null;
    this.uitsnede = { l: 0, r: 0, o: 0, b: 0 };      // hoeveel van het beeld tekst en panelen innemen
    this.rand = { ...this.uitsnede };                 // hetzelfde, zoals het nu getekend is: schuift mee met de camera
    this.lijnKleur = [1, 1, 1]; this.lijnSterk = .28;
    this.tekenLagen = null; this.luister = { klik: [], zweef: [], camera: [] };
    this.vuil = true; this.loopt = false; this.zichtbaar = true;
    this.decor = [];                      // tekent mee in hetzelfde beeld, zie wind.js
    this.zon = null;                      // stand van de zon: [oost, noord, omhoog, sterkte], voor licht en schaduw
    this.grenzen();
    try { this.start(); } catch (e) { console.warn('WebGL2 niet beschikbaar, platte kaart:', e.message); this.gl = null; }
    if (!this.gl) { const c = document.createElement('canvas'); c.className = 'ls-doek'; this.doek.replaceWith(c); this.doek = c; this.ctx2 = c.getContext('2d'); }
    this.meet = new ResizeObserver(() => this.maat()); this.meet.observe(el); this.maat();
    this.zicht = new IntersectionObserver(e => { this.zichtbaar = e[0].isIntersecting; if (this.zichtbaar) this.vraag(); }); this.zicht.observe(el);
    if (!opties.vast) this.bediening();
  }

  weg() { this.gestopt = true; this.meet.disconnect(); this.zicht.disconnect(); this.gl?.getExtension('WEBGL_lose_context')?.loseContext(); this.el.replaceChildren(); }

  op(wat, f) { this.luister[wat].push(f); return this; }

  grenzen() {
    this.vak = this.kaart.ringen.map(rs => {
      let a = 1e9, b = 1e9, c = -1e9, d = -1e9;
      const r = rs[0] || [];
      for (let i = 0; i < r.length; i += 2) { a = Math.min(a, r[i]); c = Math.max(c, r[i]); b = Math.min(b, r[i + 1]); d = Math.max(d, r[i + 1]); }
      for (const q of rs.slice(1)) for (let i = 0; i < q.length; i += 2) { a = Math.min(a, q[i]); c = Math.max(c, q[i]); b = Math.min(b, q[i + 1]); d = Math.max(d, q[i + 1]); }
      return [a, b, c, d];
    });
  }

  start() {
    const gl = this.gl = this.doek.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: 'low-power' });
    if (!gl) throw new Error('geen context');
    const pos = [], hoog = [], nor = [], id = [], idx = [], lp = [], lid = [];
    this.kaart.ringen.forEach((ringen, b) => {
      for (const deel of groepeer(ringen)) {
        const plat = [], gaten = [], basis = pos.length / 2;
        deel.forEach((r, k) => { if (k) gaten.push(plat.length / 2); for (const v of r) plat.push(v); });
        for (let i = 0; i < plat.length; i += 2) { const [X, Y] = naarWereld(plat[i], plat[i + 1]); pos.push(X, Y); hoog.push(1); nor.push(0, 0); id.push(b); }
        for (const t of earcut(plat, gaten.length ? gaten : undefined, 2)) idx.push(basis + t);
        for (const r of deel) {
          const m = r.length / 2;
          let opp = 0;
          for (let i = 0; i < m; i++) { const j = (i + 1) % m; opp += r[i * 2] * r[j * 2 + 1] - r[j * 2] * r[i * 2 + 1]; }
          const kant = (opp > 0 ? 1 : -1) * (r === deel[0] ? 1 : -1);
          for (let i = 0; i < m; i++) {
            const j = (i + 1) % m, A = naarWereld(r[i * 2], r[i * 2 + 1]), B = naarWereld(r[j * 2], r[j * 2 + 1]);
            const dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l * kant, ny = dx / l * kant, s = pos.length / 2;
            for (const [P, z] of [[A, 0], [B, 0], [B, 1], [A, 1]]) { pos.push(P[0], P[1]); hoog.push(z); nor.push(nx, ny); id.push(b); }
            idx.push(s, s + 1, s + 2, s, s + 2, s + 3);
            lp.push(A[0], A[1], B[0], B[1]); lid.push(b, b);
          }
        }
      }
    });
    this.aantal = idx.length; this.lijnen = lid.length;
    const plek = ['p', 'h', 'n', 'id'];
    this.pv = programma(gl, VS, FS, plek); this.pz = programma(gl, VZ, FZ, plek); this.pl = programma(gl, VL, FL); this.schaduw = null;
    const buf = (doel, data) => { const x = gl.createBuffer(); gl.bindBuffer(doel, x); gl.bufferData(doel, data, gl.STATIC_DRAW); return x; };
    const attr = (p, naam, b, g) => { const l = gl.getAttribLocation(p, naam); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, g, gl.FLOAT, false, 0, 0); };
    this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao);
    attr(this.pv, 'p', buf(gl.ARRAY_BUFFER, new Float32Array(pos)), 2); attr(this.pv, 'h', buf(gl.ARRAY_BUFFER, new Float32Array(hoog)), 1);
    attr(this.pv, 'n', buf(gl.ARRAY_BUFFER, new Float32Array(nor)), 2); attr(this.pv, 'id', buf(gl.ARRAY_BUFFER, new Float32Array(id)), 1);
    buf(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(idx));
    this.vaoL = gl.createVertexArray(); gl.bindVertexArray(this.vaoL);
    attr(this.pl, 'p', buf(gl.ARRAY_BUFFER, new Float32Array(lp)), 2); attr(this.pl, 'id', buf(gl.ARRAY_BUFFER, new Float32Array(lid)), 1);
    gl.bindVertexArray(null);
    this.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, this.n, 1, 0, gl.RGBA, gl.FLOAT, this.nu);
    for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
    const w = (p, n) => gl.getUniformLocation(p, n);
    this.u = { M: w(this.pv, 'uM'), Z: w(this.pv, 'uZ'), S: w(this.pv, 'uS'), zon: w(this.pv, 'uZon'), korrel: w(this.pv, 'uKorrel'), zZ: w(this.pz, 'uZ'), lM: gl.getUniformLocation(this.pl, 'uM'), lk: gl.getUniformLocation(this.pl, 'uLijn'), ls: gl.getUniformLocation(this.pl, 'uSterk') };
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1, 1);
    this.doek.addEventListener('webglcontextlost', e => { e.preventDefault(); this.kwijt = true; });
    this.doek.addEventListener('webglcontextrestored', () => { this.kwijt = false; this.start(); for (const d of this.decor) d.start(this.gl); this.vraag(); });
  }

  /* ---------- toestand ---------- */
  /** Zet kleur (0..1) en hoogte per buurt; vloeiend in `duur` ms, met een golf van west naar oost. */
  zet(kleur, hoogte, duur = 900, golf = .45) {
    const nu = performance.now();
    this.stap(nu); this.van.set(this.nu);
    for (let i = 0; i < this.n; i++) { this.naar[i * 4] = kleur[i * 3]; this.naar[i * 4 + 1] = kleur[i * 3 + 1]; this.naar[i * 4 + 2] = kleur[i * 3 + 2]; this.naar[i * 4 + 3] = hoogte ? hoogte[i] : 0; }
    this.tBegin = nu; this.tDuur = rustig() ? 0 : duur; this.golf = golf;
    if (!this.tDuur) this.nu.set(this.naar);
    this.vraag();
  }

  stap(nu) {
    if (!this.tDuur) return false;
    const t = Math.min(1, (nu - this.tBegin) / this.tDuur), g = this.golf;
    for (let i = 0; i < this.n; i++) {
      const v = this.vak[i], w = g * ((v[0] + v[2]) / 2 / 10000), k = zacht(Math.max(0, Math.min(1, (t * (1 + g) - w)))), o = i * 4;
      for (let c = 0; c < 4; c++) this.nu[o + c] = this.van[o + c] + (this.naar[o + c] - this.van[o + c]) * k;
    }
    if (t >= 1) { this.tDuur = 0; this.nu.set(this.naar); }
    return true;
  }

  /** Beweegt de camera; ontbrekende waarden blijven gelijk. */
  camera(doel, duur = 1100) {
    const d = { ...(this.camNaar || this.cam), ...doel };
    d.kantel = Math.max(0, Math.min(1.12, d.kantel)); d.afstand = Math.max(.28, Math.min(9, d.afstand));
    if (!duur || rustig()) { this.cam = d; this.camVan = this.camNaar = null; } else { this.camVan = { ...this.cam }; this.randVan = { ...this.rand }; this.camNaar = d; this.camT = performance.now(); this.camDuur = duur; }
    this.vraag();
  }

  /** Laat een kaartvak [x0,y0,x1,y1] (kaartcoördinaten) precies in beeld komen. */
  naarVak([a, b, c, d], duur = 1100, extra = {}) {
    const [x0, y0] = naarWereld(a, d), [x1, y1] = naarWereld(c, b), u = this.uitsnede;
    const br = Math.max(80, this.b - u.l - u.r), ho = Math.max(80, this.h - u.o - u.b), kantel = extra.kantel ?? (this.camNaar || this.cam).kantel;
    const t = Math.tan(BEELD / 2), hoogte = (y1 - y0) * Math.cos(kantel * .82) * 1.14 + .015, breedte = (x1 - x0) * 1.12 + .015;
    const afstand = Math.max(hoogte / 2 / t * (this.h / ho), breedte / 2 / t * (this.h / br)) * (1 + kantel * .1);
    this.camera({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, afstand, ...extra }, duur);
  }

  /** Schuift de kaart zo dat wat nu op schermpunt `van` staat, op schermpunt `naar` komt. */
  verschuif(van, naar, duur = 500) {
    const a = naarWereld(...this.terug(...van)), b = naarWereld(...this.terug(...naar)), c = this.camNaar || this.cam;
    this.camera({ x: c.x + a[0] - b[0], y: c.y + a[1] - b[1] }, duur);
  }

  maat() {
    const r = this.el.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
    if (!r.width || !r.height) return;
    this.b = r.width; this.h = r.height; this.dpr = dpr;
    for (const c of [this.doek, this.lagen]) { c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr); }
    if (this.herpas) this.herpas();
    this.vraag();
  }

  matrix() {
    if (!this.camVan) Object.assign(this.rand, this.uitsnede);
    const { x, y, afstand, kantel, draai } = this.cam, u = this.rand, a = this.b / this.h, f = 1 / Math.tan(BEELD / 2);
    const near = Math.max(.02, afstand * .05), far = afstand + 6;
    const P = new Float32Array([f / a, 0, 0, 0, 0, f, 0, 0, (u.r - u.l) / this.b, (u.b - u.o) / this.h, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0]);
    const ck = Math.cos(kantel), sk = Math.sin(kantel), cd = Math.cos(draai), sd = Math.sin(draai);
    // Eerst draaien om de as omhoog, dan kantelen: de camera staat in het zuiden en kijkt naar het noorden.
    const R = new Float32Array([cd, ck * sd, -sk * sd, 0, -sd, ck * cd, -sk * cd, 0, 0, sk, ck, 0, 0, 0, 0, 1]);
    const T = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -x, -y, 0, 1]), V = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -afstand, 1]);
    this.M = maal(P, maal(V, maal(R, T))); this.Mi = null;
    return this.M;
  }

  /** Kaartcoördinaat (en hoogte) naar pixels op het scherm. */
  punt(x, y, z = 0) {
    const m = this.M, X = (x - MX) * S, Y = (MY - y) * S, w = m[3] * X + m[7] * Y + m[11] * z + m[15];
    return [((m[0] * X + m[4] * Y + m[8] * z + m[12]) / w * .5 + .5) * this.b, (.5 - (m[1] * X + m[5] * Y + m[9] * z + m[13]) / w * .5) * this.h];
  }

  /** Schermpixel naar kaartcoördinaat op hoogte z. */
  terug(px, py, z = 0) {
    const m = this.Mi || (this.Mi = omgekeerd(this.M)), nx = px / this.b * 2 - 1, ny = 1 - py / this.h * 2;
    const t = d => { const w = m[3] * nx + m[7] * ny + m[11] * d + m[15]; return [0, 1, 2].map(i => (m[i] * nx + m[4 + i] * ny + m[8 + i] * d + m[12 + i]) / w); };
    const A = t(-1), B = t(1), k = (z - A[2]) / (B[2] - A[2]);
    return naarKaart(A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k);
  }

  buurtOp(x, y) {
    for (let i = 0; i < this.n; i++) {
      const v = this.vak[i];
      if (x < v[0] || x > v[2] || y < v[1] || y > v[3]) continue;
      let in_ = false;
      for (const r of this.kaart.ringen[i]) for (let a = 0, b = r.length - 2; a < r.length; b = a, a += 2)
        if ((r[a + 1] > y) !== (r[b + 1] > y) && x < (r[b] - r[a]) * (y - r[a + 1]) / (r[b + 1] - r[a + 1]) + r[a]) in_ = !in_;
      if (in_) return i;
    }
    return -1;
  }

  /** Welke buurt ligt onder deze pixel, rekening houdend met de hoogte van de blokken. */
  kies(px, py) {
    if (!this.M) return -1;
    let top = 0;
    for (let i = 0; i < this.n; i++) top = Math.max(top, this.nu[i * 4 + 3]);
    const stappen = top > .004 ? 24 : 0;
    for (let s = 0; s <= stappen; s++) {
      const z = stappen ? top * (1 - s / stappen) : 0, [x, y] = this.terug(px, py, z), b = this.buurtOp(x, y);
      if (b >= 0 && this.nu[b * 4 + 3] >= z - 1e-4) return b;
    }
    return -1;
  }

  /* ---------- tekenen ---------- */
  /** Kijkt vanuit de zon en legt vast wat het eerst geraakt wordt; de rest ligt in de schaduw. */
  tekenSchaduw(gl) {
    const maat = this.schaduw?.maat || Math.min(this.b < 820 ? 1024 : 2048, gl.getParameter(gl.MAX_TEXTURE_SIZE)), [x, y, z] = this.zon, straal = 1.5;
    if (!this.schaduw) {
      const tex = gl.createTexture(), fbo = gl.createFramebuffer();
      gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, maat, maat);
      for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0);
      gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
      this.schaduw = { maat, tex, fbo };
    }
    // Assen van het zonbeeld: rechts, omhoog en de richting naar de zon.
    const p = Math.hypot(x, y) || 1, r = [-y / p, x / p, 0], o = [-z * x / p, -z * y / p, p], k = 1 / straal;
    const Z = new Float32Array([r[0] * k, o[0] * k, -x * k / 1.4, 0, r[1] * k, o[1] * k, -y * k / 1.4, 0, 0, o[2] * k, -z * k / 1.4, 0, 0, 0, 0, 1]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.schaduw.fbo); gl.viewport(0, 0, maat, maat); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.useProgram(this.pz); gl.uniformMatrix4fv(this.u.zZ, false, Z);
    gl.bindVertexArray(this.vao); gl.drawElements(gl.TRIANGLES, this.aantal, gl.UNSIGNED_INT, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return Z;
  }

  vraag() { this.vuil = true; if (!this.loopt && !this.gestopt) { this.loopt = true; requestAnimationFrame(t => this.beeld(t)); } }

  beeld(t) {
    if (this.gestopt) return;
    if (!this.zichtbaar || !this.b) { this.loopt = false; return; }
    let door = this.stap(t);
    if (this.camVan) {
      const k = Math.min(1, (t - this.camT) / this.camDuur), e = inuit(k);
      for (const s of Object.keys(this.cam)) this.cam[s] = s === 'afstand' ? Math.exp(Math.log(this.camVan[s]) * (1 - e) + Math.log(this.camNaar[s]) * e) : this.camVan[s] + (this.camNaar[s] - this.camVan[s]) * e;
      for (const s of Object.keys(this.rand)) this.rand[s] = this.randVan[s] + (this.uitsnede[s] - this.randVan[s]) * e;
      if (k >= 1) { this.cam = this.camNaar; this.camVan = this.camNaar = null; }
      door = true;
      for (const f of this.luister.camera) f(this.cam);
    }
    const verder = this.perBeeld?.(t);
    // Alleen draaiende molens of bewegende lijnen: 30 beelden per seconde is genoeg en spaart de batterij.
    if (verder === 'rustig' && !door && !this.vuil && t - (this.laatst || 0) < 30) { requestAnimationFrame(q => this.beeld(q)); return; }
    this.laatst = t; if (verder) door = true;
    this.teken();
    this.vuil = false;
    if (door || this.vuil) requestAnimationFrame(q => this.beeld(q)); else this.loopt = false;
  }

  teken() {
    this.matrix();
    const gl = this.gl;
    if (gl && !this.kwijt) {
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, this.n, 1, gl.RGBA, gl.FLOAT, this.nu);
      const Z = this.zon && this.zon[3] > 0 ? this.tekenSchaduw(gl) : null;
      gl.viewport(0, 0, this.doek.width, this.doek.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(this.pv); gl.uniformMatrix4fv(this.u.M, false, this.M); gl.uniform1i(this.u.S, 1); gl.uniform4f(this.u.zon, ...(Z ? this.zon : [0, 0, 0, 0]));
      if (Z) { gl.uniformMatrix4fv(this.u.Z, false, Z); gl.uniform1f(this.u.korrel, 1 / this.schaduw.maat); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.schaduw.tex); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex); }
      gl.bindVertexArray(this.vao); gl.drawElements(gl.TRIANGLES, this.aantal, gl.UNSIGNED_INT, 0);
      gl.useProgram(this.pl); gl.uniformMatrix4fv(this.u.lM, false, this.M); gl.uniform3fv(this.u.lk, this.lijnKleur); gl.uniform1f(this.u.ls, this.lijnSterk);
      gl.bindVertexArray(this.vaoL); gl.drawArrays(gl.LINES, 0, this.lijnen);
      for (const d of this.decor) d.teken(gl);
    } else if (this.ctx2) this.tekenPlat();
    const c = this.ctx;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); c.clearRect(0, 0, this.b, this.h);
    if (this.tekenLagen) this.tekenLagen(c, this);
  }

  /** Het beeld van nu als één canvas, voor een document of afdruk. */
  foto(achtergrond = '#fff') {
    this.teken();                         // direct ervoor tekenen: daarna wist de browser het WebGL-beeld
    const d = document.createElement('canvas'), c = d.getContext('2d');
    d.width = this.doek.width; d.height = this.doek.height;
    c.fillStyle = achtergrond; c.fillRect(0, 0, d.width, d.height);
    c.drawImage(this.doek, 0, 0); c.drawImage(this.lagen, 0, 0);
    return d;
  }

  tekenPlat() {
    const c = this.ctx2, k = v => Math.round(Math.max(0, Math.min(1, v)) * 255);
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); c.clearRect(0, 0, this.b, this.h);
    c.lineWidth = .6; c.strokeStyle = `rgba(${this.lijnKleur.map(k).join()},${this.lijnSterk + .2})`;
    this.kaart.ringen.forEach((rs, i) => {
      c.beginPath();
      for (const r of rs) { for (let a = 0; a < r.length; a += 2) { const [x, y] = this.punt(r[a], r[a + 1]); a ? c.lineTo(x, y) : c.moveTo(x, y); } c.closePath(); }
      const o = i * 4; c.fillStyle = `rgb(${k(this.nu[o])},${k(this.nu[o + 1])},${k(this.nu[o + 2])})`; c.fill('evenodd'); c.stroke();
    });
  }

  /* ---------- bediening ---------- */
  bediening() {
    const el = this.el, punten = new Map();
    let begin = null, bewogen = 0;
    const plek = e => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const zoom = (px, py, f) => {
      this.camVan = this.camNaar = null; this.matrix();
      const [x, y] = this.terug(px, py), oud = this.cam.afstand, nieuw = Math.max(.28, Math.min(9, oud / f));
      this.cam = { ...this.cam, afstand: nieuw }; this.matrix();
      const [x2, y2] = this.terug(px, py), w = naarWereld(x, y), w2 = naarWereld(x2, y2);
      this.cam.x += w[0] - w2[0]; this.cam.y += w[1] - w2[1];
      for (const g of this.luister.camera) g(this.cam);
      this.vraag();
    };
    this.zoom = f => { const u = this.uitsnede; zoom((this.b + u.l - u.r) / 2, (this.h + u.b - u.o) / 2, f); };
    el.addEventListener('wheel', e => { e.preventDefault(); zoom(...plek(e), Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * (e.ctrlKey ? .012 : .0035))); }, { passive: false });
    el.addEventListener('pointerdown', e => {
      if (e.target.closest('button,a,input,select,label')) return;
      el.setPointerCapture(e.pointerId); punten.set(e.pointerId, plek(e)); bewogen = 0;
      this.camVan = this.camNaar = null; begin = { cam: { ...this.cam }, p: plek(e), draai: e.button === 2 || e.shiftKey };
    });
    el.addEventListener('contextmenu', e => e.preventDefault());
    el.addEventListener('pointermove', e => {
      const p = plek(e);
      if (!punten.has(e.pointerId)) { if (e.pointerType === 'mouse') this.zweef(p); return; }
      const oud = punten.get(e.pointerId);
      if (punten.size === 1) {
        bewogen += Math.hypot(p[0] - oud[0], p[1] - oud[1]);
        if (begin?.draai) { this.cam.draai += (p[0] - oud[0]) * .006; this.cam.kantel = Math.max(0, Math.min(1.12, this.cam.kantel - (p[1] - oud[1]) * .005)); }
        else if (bewogen > 4) { const a = naarWereld(...this.terug(...oud)), b = naarWereld(...this.terug(...p)); this.cam.x += a[0] - b[0]; this.cam.y += a[1] - b[1]; el.classList.add('sleept'); }
        for (const g of this.luister.camera) g(this.cam);
      } else if (punten.size === 2) {
        const [q] = [...punten].filter(([k]) => k !== e.pointerId).map(x => x[1]);
        const d0 = Math.hypot(oud[0] - q[0], oud[1] - q[1]), d1 = Math.hypot(p[0] - q[0], p[1] - q[1]), m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
        bewogen = 99; punten.set(e.pointerId, p);
        if (d0 > 8) zoom(m[0], m[1], d1 / d0);
        this.cam.draai += Math.atan2(p[1] - q[1], p[0] - q[0]) - Math.atan2(oud[1] - q[1], oud[0] - q[0]);
        this.vraag(); return;
      }
      punten.set(e.pointerId, p); this.vraag();
    });
    const los = e => {
      if (!punten.delete(e.pointerId)) return;
      el.classList.remove('sleept');
      if (e.type === 'pointerup' && bewogen <= 6 && !punten.size) { const p = plek(e), b = this.kies(...p); for (const f of this.luister.klik) f(b, p); }
    };
    el.addEventListener('pointerup', los); el.addEventListener('pointercancel', los);
    el.addEventListener('pointerleave', () => { for (const f of this.luister.zweef) f(-1, null); });
  }

  zweef(p) {
    if (this.zweefT) return;
    this.zweefT = requestAnimationFrame(() => { this.zweefT = 0; const b = this.kies(...p); for (const f of this.luister.zweef) f(b, p); });
  }
}

/** Verdeelt losse ringen in vlakken: elke buitenring met de gaten die erin liggen. */
function groepeer(ringen) {
  if (ringen.length < 2) return ringen.length ? [ringen] : [];
  const binnen = (r, x, y) => { let w = false; for (let a = 0, b = r.length - 2; a < r.length; b = a, a += 2) if ((r[a + 1] > y) !== (r[b + 1] > y) && x < (r[b] - r[a]) * (y - r[a + 1]) / (r[b + 1] - r[a + 1]) + r[a]) w = !w; return w; };
  const diep = ringen.map((r, i) => ringen.reduce((n, q, j) => n + (i !== j && binnen(q, r[0] + .01, r[1] + .01) ? 1 : 0), 0));
  const uit = ringen.map((r, i) => diep[i] % 2 ? null : [r]);
  ringen.forEach((r, i) => { if (diep[i] % 2) { const j = ringen.findIndex((q, k) => !(diep[k] % 2) && diep[k] === diep[i] - 1 && binnen(q, r[0] + .01, r[1] + .01)); if (j >= 0) uit[j].push(r); } });
  return uit.filter(Boolean);
}
