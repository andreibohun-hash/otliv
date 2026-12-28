// Последний проход: свечение ярких мест, мягкое плечо яркости, цветовая сборка кадра.
import { T, pass, blit } from './bake.js';
export function makePost(renderer, foam) {
  const type = T.HalfFloatType, opt = { type, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter }; let main = null, down = [], up = []; const P = 'precision highp float; in vec2 vQ; out vec4 o; uniform sampler2D tI; uniform vec2 uPx;';
  const bright = pass(P + 'void main() { vec3 c = vec3(0.); for (int i = 0; i < 4; i++) { vec2 d = vec2(i & 1, i >> 1) * 2. - 1.; vec3 s = min(texture(tI, vQ + d * uPx).rgb, vec3(8.)); c += s / (1. + max(s.r, max(s.g, s.b))); } c *= .25; float l = max(c.r, max(c.g, c.b)); o = vec4(c / max(1. - l, .08) * smoothstep(.42, .66, l), 1.); }', { tI: { value: null }, uPx: { value: new T.Vector2() } });
  const dn = pass(P + 'void main() { vec3 c = texture(tI, vQ).rgb * 4.; c += texture(tI, vQ + uPx).rgb + texture(tI, vQ - uPx).rgb + texture(tI, vQ + uPx * vec2(1., -1.)).rgb + texture(tI, vQ - uPx * vec2(1., -1.)).rgb; o = vec4(c / 8., 1.); }', { tI: { value: null }, uPx: { value: new T.Vector2() } });
  const upm = pass(P + 'uniform sampler2D tB; void main() { vec3 c = texture(tI, vQ).rgb * 2.; for (int i = 0; i < 4; i++) { vec2 d = (vec2(i & 1, i >> 1) * 2. - 1.) * uPx; c += texture(tI, vQ + d).rgb; } o = vec4(c / 6. * .86 + texture(tB, vQ).rgb, 1.); }', { tI: { value: null }, tB: { value: null }, uPx: { value: new T.Vector2() } });
  const fin = pass(`precision highp float; in vec2 vQ; out vec4 o; uniform sampler2D tI, tB, tFoam; uniform float uFade, uWash, uAsp; uniform vec3 uTint;
vec3 shoulder(vec3 c) { vec3 a = max(c - .55, 0.); return min(c, .55) + .45 * (1. - exp(-a / .52)); }
void main() { vec3 c = texture(tI, vQ).rgb + texture(tB, vQ).rgb * .085; float l0 = dot(c, vec3(.3, .55, .15)); c = mix(shoulder(c), c * shoulder(vec3(l0)) / max(l0, .001), .25); c = clamp(c, 0., 1.);
  float l = dot(c, vec3(.3, .55, .15)); c = mix(vec3(l), c, 1.0); c = mix(c * vec3(.97, .99, 1.07), c * vec3(1.03, 1., .96), smoothstep(.04, .45, l));
  c = pow(max(c, 0.), vec3(1. / 2.2)); c = mix(c, c * c * (3. - 2. * c), .40); vec2 q = vQ - .5; c *= 1. - smoothstep(.16, .52, dot(q * vec2(1.05, .80), q * vec2(1.05, .80))) * .16;
  c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255.; 
  c *= uTint;
  // волна через экран: 0 — нет, 1 — закрыла всё, 2 — стекла вниз
  if (uWash > 0. && uWash < 2.) { vec2 p = vec2(vQ.x * uAsp, vQ.y); vec4 f = texture(tFoam, p * 1.1 + vec2(0., uWash * .35)), g = texture(tFoam, p * 2.7 - vec2(.1, uWash * .55)); float n = (f.a - .5) * .16 + (g.a - .5) * .07 + sin(vQ.x * 5. + uWash * 3.) * .03, top = 1.25 - uWash * 1.45, low = 1.25 - (uWash - 1.) * 1.55;
    float in1 = smoothstep(top - .012, top + .012, vQ.y + n), in2 = uWash > 1. ? smoothstep(low + .012, low - .012, vQ.y + n) : 1., k = in1 * in2, e = uWash < 1. ? vQ.y + n - top : low - vQ.y - n; vec3 w = mix(vec3(.10, .40, .42), vec3(.20, .55, .55), f.b), foam = vec3(.97, .94, .92) * (.84 + .22 * g.b); float fo = clamp(smoothstep(.30, .02, e) + smoothstep(.10, .02, f.r) * .75 + smoothstep(.12, .03, g.g) * .35, 0., 1.); c = mix(c, mix(w, foam, fo), k); }
  o = vec4(c * (1. - uFade), 1.); }`, { tI: { value: null }, tB: { value: null }, tFoam: { value: foam }, uFade: { value: 0 }, uWash: { value: 0 }, uAsp: { value: .5 }, uTint: { value: new T.Vector3(1, 1, 1) } });
  const go = (m, src, dst, px, extra) => { m.uniforms.tI.value = src; if (px) m.uniforms.uPx.value.set(1 / px.width, 1 / px.height); if (extra) m.uniforms.tB.value = extra; blit(renderer, m, dst); };
  return { get main() { return main; }, fade: fin.uniforms.uFade, wash: fin.uniforms.uWash, tint: fin.uniforms.uTint,
    size(w, h, samples) { fin.uniforms.uAsp.value = w / h; for (const r of [main, ...down, ...up]) r && r.dispose(); main = new T.WebGLRenderTarget(w, h, { type, samples, minFilter: T.LinearFilter, magFilter: T.LinearFilter }); down = []; up = []; let a = w >> 1, b = h >> 1; for (let i = 0; i < 5; i++) { down.push(new T.WebGLRenderTarget(Math.max(2, a), Math.max(2, b), opt)); if (i < 4) up.push(new T.WebGLRenderTarget(Math.max(2, a), Math.max(2, b), opt)); a >>= 1; b >>= 1; } },
    render() { go(bright, main.texture, down[0], main); for (let i = 1; i < 5; i++) go(dn, down[i - 1].texture, down[i], down[i - 1]); let s = down[4]; for (let i = 3; i >= 0; i--) { go(upm, s.texture, up[i], s, down[i].texture); s = up[i]; } go(fin, main.texture, null, null, s.texture); } };
}
