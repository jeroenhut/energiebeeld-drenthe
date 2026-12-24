/**
 * De zonneparken in het landschap: panelen op het zuiden, veel groter dan echt; hoe groter het park, hoe groter het paneel.
 * Tekent mee in het WebGL-beeld van Landschap (zie `decor` daar). De kleur volgt de meting: een gouden paneel levert, een donker
 * paneel staat uit. Een open paneel is een park dat we niet terugzien in het cijfer van zijn buurt.
 */
import { programma, naarWereld } from './landschap.js';

const KLEINSTE = 2;                       // hectare; kleinere parken staan niet op de kaart
const PER_HA = .5;                        // MW per hectare waarbij een park op volle kracht levert
const HERKEND = .2;                       // MW per hectare die de buurt op haar hoogste moment minstens moet terugleveren

const VS = `#version 300 es
precision highp float;
in vec2 g; in vec3 plek; in float id, staat;
uniform sampler2D uB; uniform mat4 uM; uniform float uGroei;
out vec2 uv; flat out float s, cellen;
void main(){
  float voet = texelFetch(uB, ivec2(int(id), 0), 0).a, b = plek.z * uGroei, l = b * .58;
  vec3 p = vec3(plek.xy, voet + .004) + vec3((g.x * 2. - 1.) * b, (g.y * 2. - 1.) * l * .74, g.y * 2. * l * .67);
  gl_Position = uM * vec4(p, 1.); uv = g; s = staat; cellen = clamp(floor(plek.z / .0075), 2., 6.);
}`;
const FS = `#version 300 es
precision highp float;
in vec2 uv; flat in float s, cellen; out vec4 o;
void main(){
  vec2 n = vec2(cellen, max(2., floor(cellen * .5))), c = uv * n, d = fwidth(c), bij = abs(fract(c - .5) - .5) / d, zij = min(c, n - c) / d;
  float lijn = 1. - clamp(min(bij.x, bij.y) - .15, 0., 1.), kader = 1. - clamp(min(zij.x, zij.y) - .7, 0., 1.);
  vec3 donker = vec3(.16, .13, .33), goud = vec3(.98, .7, .1);
  if (s < 0.) { float a = max(kader * .95, .34 + lijn * .16); o = vec4(mix(vec3(1.), donker, max(kader, lijn * .5)) * a, a); return; }
  vec3 vlak = mix(donker, goud, s);
  o = vec4(mix(mix(vlak, mix(vec3(.62, .6, .82), vec3(.62, .38, 0.), s), lijn * .75), mix(vec3(.9, .89, .96), vec3(.45, .27, 0.), s), kader), 1.);
}`;

export class Zonneveld {
  /** @param {Landschap} L  @param {[string, number, number[][]][]} parken  naam, hectare en omtrek  @param {Model} m */
  constructor(L, parken, m) {
    this.L = L; this.groei = this.groeiDoel = 0;
    const ha = new Map(), piek = b => m.waarde('ptl', m.eerste + b) || 0;
    this.parken = parken.filter(p => p[1] >= KLEINSTE).map(([naam, h, [r]]) => {
      const k = r.length / 2, x = r.reduce((s, v, i) => s + (i % 2 ? 0 : v), 0) / k, y = r.reduce((s, v, i) => s + (i % 2 ? v : 0), 0) / k;
      return { naam, ha: h, x, y, b: L.buurtOp(x, y) };
    }).filter(p => p.b >= 0);
    for (const p of this.parken) ha.set(p.b, (ha.get(p.b) || 0) + p.ha);
    for (const p of this.parken) { p.samen = ha.get(p.b); p.herkend = piek(p.b) >= HERKEND * p.samen; }
    this.staat = Float32Array.from(this.parken, p => p.herkend ? 0 : -1);
    L.decor.push(this);
    if (L.gl) this.start(L.gl);
  }

  start(gl) {
    const p = this.p = programma(gl, VS, FS), n = this.parken.length; this.vao = gl.createVertexArray(); this.u = {};
    gl.bindVertexArray(this.vao);
    const zet = (naam, data, g, per, soort = gl.STATIC_DRAW) => {
      const b = gl.createBuffer(), l = gl.getAttribLocation(p, naam);
      gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), soort);
      gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, g, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(l, per); return b;
    };
    zet('g', [0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2, 0);
    zet('plek', this.parken.flatMap(q => [...naarWereld(q.x, q.y), .0082 * Math.sqrt(q.ha) + .006]), 3, 1);
    zet('id', this.parken.map(q => q.b), 1, 1);
    this.buf = zet('staat', new Float32Array(n), 1, 1, gl.DYNAMIC_DRAW);
    for (const naam of ['uM', 'uGroei']) this.u[naam] = gl.getUniformLocation(p, naam);
    gl.bindVertexArray(null); this.nieuw = true;
  }

  /** Zet per park hoeveel het levert. `mw` geeft de teruglevering van een buurt op dit moment. */
  zet(mw) { this.parken.forEach((p, i) => { if (p.herkend) this.staat[i] = Math.min(1, mw(p.b) / p.samen / PER_HA); }); this.nieuw = true; }

  /** Eén tijdstap in seconden; geeft terug of er iets beweegt. */
  stap(dt, stil) {
    const d = this.groeiDoel - this.groei; if (!d) return false;
    this.groei = stil || Math.abs(d) < .004 ? this.groeiDoel : this.groei + d * Math.min(1, dt * 4);
    return true;
  }

  teken(gl) {
    if (this.groei < .01) return;
    gl.useProgram(this.p); gl.bindVertexArray(this.vao);
    if (this.nieuw) { gl.bindBuffer(gl.ARRAY_BUFFER, this.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.staat); this.nieuw = false; }
    gl.uniformMatrix4fv(this.u.uM, false, this.L.M); gl.uniform1f(this.u.uGroei, this.groei);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, this.parken.length);
    gl.disable(gl.BLEND); gl.bindVertexArray(null);
  }
}
