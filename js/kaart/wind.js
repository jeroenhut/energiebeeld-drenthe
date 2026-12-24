/**
 * Wind in het landschap: de echte windmolens van Drenthe, die met hun neus in de wind draaien, en slierten die meewaaien.
 * Tekent mee in het WebGL-beeld van Landschap (zie `decor` daar). De molens zijn sterk vergroot, hun onderlinge maat klopt.
 */
import { programma, naarWereld } from './landschap.js';

const METER = 1 / (5000 * 6.532);         // één meter in de wereld van de camera
const GROOT = 9;                          // zoveel keer groter dan echt, anders zijn de molens niet te zien
const TIP = 75;                           // hoogste snelheid van de wiekpunt in m/s

/** Maakt van een lijnstuk een strook met een breedte in pixels, zodat dunne dingen ook ver weg zichtbaar blijven. */
const STROOK = `
uniform mat4 uM; uniform vec2 uB2;
vec4 strook(vec3 a, vec3 b, float t, float kant, float breed, float minpx){
  vec4 A = uM * vec4(a, 1.), B = uM * vec4(b, 1.), P = mix(A, B, t);
  vec2 d = (B.xy / B.w - A.xy / A.w) * uB2, n = length(d) > 1e-4 ? normalize(vec2(-d.y, d.x)) : vec2(1., 0.);
  float px = max(breed * uB2.y * 4.33 / P.w, minpx);
  P.xy += n * kant * px / uB2 * P.w;
  return P;
}`;
const VM = `#version 300 es
precision highp float;
in vec3 g; in vec4 plek; in float id;
uniform sampler2D uB; uniform vec2 uGier; uniform float uHoek, uGroei, uDpr;
out float a;
${STROOK}
void main(){
  float voet = texelFetch(uB, ivec2(int(id), 0), 0).a * step(-.5, id), as = plek.z * uGroei, r = plek.w * uGroei;
  // Als de wind draait, volgt de ene molen vlotter dan de andere.
  float gier = uGier.x + uGier.y * fract(plek.x * 37. + plek.y * 91.);
  vec3 wind = vec3(sin(gier), cos(gier), 0.), as_ = vec3(plek.xy, voet + as), naaf = as_ - wind * r * .1;
  if (g.x < 0.) { gl_Position = strook(vec3(plek.xy, voet), as_, g.y, g.z, as * mix(.03, .016, g.y), .55 * uDpr); a = .8; }
  else if (g.x > 2.5) { gl_Position = strook(naaf - wind * r * .03, as_ + wind * r * .27, g.y, g.z, r * mix(.07, .05, g.y), .8 * uDpr); a = 1.; }
  else {
    float h = uHoek / plek.w + plek.x * 40. + g.x * 2.0944;
    vec3 top = naaf + (vec3(0., 0., cos(h)) + vec3(-wind.y, wind.x, 0.) * sin(h)) * r;
    gl_Position = strook(naaf, top, g.y, g.z, r * mix(.05, .012, g.y), .6 * uDpr); a = 1.;
  }
  a *= step(.01, uGroei);
}`;
const VS = `#version 300 es
precision highp float;
in vec3 g; in vec4 zaad;
uniform vec2 uR; uniform float uWeg, uLang, uSterk, uDpr;
out float a;
${STROOK}
vec3 punt(float l, float d, float z){
  d += .035 * sin(l * 3.1 + zaad.w * 6.28) + .012 * sin(l * 9. + zaad.y * 40.);
  return vec3(uR * l + vec2(-uR.y, uR.x) * d, z + .012 * sin(l * 5. + zaad.x * 30.));
}
void main(){
  float kop = fract(zaad.x + uWeg * (.75 + .5 * zaad.z) / 3.) * 3. - 1.5, d = zaad.y * 2.5 - 1.25, z = .05 + .17 * zaad.w;
  float lang = uLang * (.6 + .8 * zaad.z), l = kop - g.x * lang;
  vec3 A = punt(l, d, z), B = punt(l - .04 * lang, d, z);
  gl_Position = strook(A, B, g.y, g.z, 0., (.5 + .5 * zaad.z) * uDpr);
  a = uSterk * (1. - g.x) * smoothstep(0., .08, g.x + .04) * (1. - smoothstep(.85, 1.3, length(A.xy))) * (.35 + .65 * zaad.z) * smoothstep(.35, .9, gl_Position.w);
}`;
const FS = `#version 300 es
precision mediump float;
in float a; uniform vec3 uK; out vec4 o;
void main(){ o = vec4(uK * a, a); }`;

/** Kortste draai van de ene naar de andere richting, in graden. */
const verschil = (van, naar) => (((naar - van) % 360) + 540) % 360 - 180;

export class Wind {
  /** @param {Landschap} L  @param {number[][]} molens  [x, y, kW, ashoogte, rotor] in kaartcoördinaten en meters */
  constructor(L, molens) {
    this.L = L; this.molens = molens; this.buurt = molens.map(m => L.buurtOp(m[0], m[1]));
    this.ms = 0; this.graden = 270; this.kleur = [1, 1, 1]; this.sliert = [1, 1, 1];
    this.hoek = 0; this.weg = 0;
    this.vlot = this.traag = 90;            // waar de wind heen waait volgens de molens: ze draaien niet in één klap mee
    this.groei = this.groeiDoel = 0; this.sterk = this.sterkDoel = 0;
    L.decor.push(this);
    if (L.gl) this.start(L.gl);
  }

  start(gl) {
    const buf = d => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d), gl.STATIC_DRAW); return b; };
    const maak = (vs, meetkunde, delen, uniformen) => {
      const p = programma(gl, vs, FS), vao = gl.createVertexArray(), u = {};
      gl.bindVertexArray(vao);
      for (const [naam, data, g, per] of [['g', meetkunde, 3, 0], ...delen]) {
        const l = gl.getAttribLocation(p, naam);
        buf(data); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, g, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(l, per);
      }
      for (const n of ['uM', 'uB2', 'uK', 'uDpr', ...uniformen]) u[n] = gl.getUniformLocation(p, n);
      gl.bindVertexArray(null);
      return { p, vao, u, n: meetkunde.length / 3 };
    };
    // Een lijnstuk is twee driehoeken: [welk deel, plek langs het stuk, kant].
    const stuk = d => [[0, -1], [1, -1], [1, 1], [0, -1], [1, 1], [0, 1]].flatMap(([t, k]) => [d, t, k]);
    this.pm = maak(VM, [-1, 0, 1, 2, 3].flatMap(stuk), [
      ['plek', this.molens.flatMap(m => [...naarWereld(m[0], m[1]), m[3] * METER * GROOT, m[4] / 2 * METER * GROOT]), 4, 1],
      ['id', this.buurt, 1, 1]], ['uGier', 'uHoek', 'uGroei']);
    const delen = 24, lint = [];
    for (let i = 0; i < delen; i++) for (const [t, k] of [[0, -1], [1, -1], [1, 1], [0, -1], [1, 1], [0, 1]]) lint.push((i + t) / delen, 0, k);
    this.aantal = this.L.b < 820 ? 260 : 520;
    let z = 7;                            // vaste reeks, zodat het beeld elke keer gelijk is
    const kans = () => (z = z * 16807 % 2147483647) / 2147483647;
    this.ps = maak(VS, lint, [['zaad', Array.from({ length: this.aantal * 4 }, kans), 4, 1]], ['uR', 'uWeg', 'uLang', 'uSterk']);
  }

  /** Plek van de as van molen i: [x, y, hoogte], om er een lijn te laten beginnen. */
  as(i) { const [x, y, , hoog] = this.molens[i]; return [x, y, hoog * METER * GROOT * this.groei]; }

  /** Eén tijdstap in seconden; geeft terug of er iets beweegt. */
  stap(dt, stil) {
    const naar = (nu, doel) => Math.abs(doel - nu) < .004 ? doel : nu + (doel - nu) * (stil ? 1 : Math.min(1, dt * 3.2));
    const meteen = stil || !this.groei, draai = (nu, vaart) => { const d = verschil(nu, this.graden + 180); return meteen || Math.abs(d) < .1 ? nu + d : nu + d * Math.min(1, dt * vaart); };
    this.vlot = draai(this.vlot, 3.4); this.traag = draai(this.traag, 1.3);
    this.groei = naar(this.groei, this.groeiDoel); this.sterk = naar(this.sterk, this.sterkDoel);
    if (stil) return false;
    // De wiekpunt gaat ongeveer zeven keer zo snel als de wind op ashoogte, tot een maximum. Onder 3 m/s staat de molen stil.
    const op = this.ms * 1.63, tip = op < 3 ? 0 : Math.min(TIP, op * 7);
    this.hoek += dt * tip * METER * GROOT;
    this.weg += dt * this.ms * .03;
    return (this.groei > 0 && (tip > 0 || Math.abs(verschil(this.traag, this.graden + 180)) > .1)) || this.sterk > 0 || this.groei !== this.groeiDoel;
  }

  teken(gl) {
    const L = this.L, rad = Math.PI / 180, a = this.vlot * rad;
    const begin = ({ p, vao, u }, k) => {
      gl.useProgram(p); gl.bindVertexArray(vao); gl.uniformMatrix4fv(u.uM, false, L.M);
      gl.uniform2f(u.uB2, L.doek.width / 2, L.doek.height / 2); gl.uniform3fv(u.uK, k); gl.uniform1f(u.uDpr, L.dpr);
    };
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (this.groei > .01) {
      begin(this.pm, this.kleur);
      gl.uniform2f(this.pm.u.uGier, a, verschil(this.vlot, this.traag) * rad); gl.uniform1f(this.pm.u.uHoek, this.hoek); gl.uniform1f(this.pm.u.uGroei, this.groei);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, this.pm.n, this.molens.length);
    }
    if (this.sterk > .01 && this.ms > .2) {
      begin(this.ps, this.sliert); gl.depthMask(false);
      gl.uniform2f(this.ps.u.uR, Math.sin(a), Math.cos(a)); gl.uniform1f(this.ps.u.uWeg, this.weg); gl.uniform1f(this.ps.u.uLang, .05 + this.ms * .045); gl.uniform1f(this.ps.u.uSterk, this.sterk * Math.min(1, .15 + this.ms / 9));
      gl.drawArraysInstanced(gl.TRIANGLES, 0, this.ps.n, this.aantal);
      gl.depthMask(true);
    }
    gl.disable(gl.BLEND);
  }
}
