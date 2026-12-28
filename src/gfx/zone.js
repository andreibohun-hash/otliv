// Граница дня на песке: внутри — «дойду и успею вернуться», снаружи — уже нет. Поле 4 точки на клетку, края сглажены;
// в текстуре два состояния (R — новое, G — прежнее), между ними перетекает шейдер.
import { T } from './bake.js';
const Q = 4, PAD = 2, R = 3, K = []; for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const v = Math.exp(-(i * i + j * j) / 4.2); if (v > .03) K.push([i, j, v]); }
export function makeZone() {
  let w = 0, h = 0, L = 0, d = null, tex = null, cell = null, now = null, key = ''; const dom = new T.Vector4(), st = { value: new T.Vector4(1, 0, 0, 0) }; // st: доля нового, видимость, тревога, —
  function size(l) { if (l === L) return; L = l; w = (11 + PAD * 2) * Q; h = (L + PAD * 2) * Q; tex && tex.dispose(); d = new Uint8Array(w * h * 4); now = new Uint8Array(w * h); cell = new Float32Array(w * h); tex = new T.DataTexture(d, w, h, T.RGBAFormat, T.UnsignedByteType); tex.minFilter = tex.magFilter = T.LinearFilter; key = ''; dom.set(-5.5 - PAD, -.5 - PAD, 1 / (11 + PAD * 2), 1 / (L + PAD * 2)); }
  // ok — по клеткам: 1, если отсюда успеть домой
  function set(ok, l, jump) { size(l); const k = ok.join(''); if (k === key) return false; const first = !key || jump; key = k;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const x = (i / Q | 0) - PAD, y = (j / Q | 0) - PAD; cell[j * w + i] = x < 0 || x > 10 ? 0 : y < 0 ? 1 : y >= L ? 0 : ok[y * 11 + x]; }
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { let s = 0, n = 0; for (const [a, b, v] of K) { const I = i + a, J = j + b; if (I < 0 || J < 0 || I >= w || J >= h) continue; s += cell[J * w + I] * v; n += v; } const o = j * w + i, v = s / n * 255; d[o * 4 + 1] = first ? v : now[o]; d[o * 4] = now[o] = v; }
    tex.needsUpdate = true; return true; }
  return { set, dom, st, get tex() { return tex; } };
}
export const ZONE = `uniform sampler2D tZone; uniform vec4 uZDom, uZone;
float zoneAt(vec2 p) { vec2 z = texture(tZone, (vec2(p.x, -p.y) - uZDom.xy) * uZDom.zw).rg; return mix(z.g, z.r, uZone.x); }
// снаружи песок гаснет и холодеет, граница — светлая черта с тёплым отсветом внутрь
vec3 zoned(vec3 c, vec2 p, float line) { float z = zoneAt(p), g = max(length(vec2(dFdx(z), dFdy(z))), 1e-4), px = (z - .5) / g; float inside = sst(-.9, .9, px); vec3 off = mix(vec3(dot(c, vec3(.35, .5, .15))), c, .42) * vec3(.50, .58, .70);
  vec3 r = mix(off, c * 1.10, inside); vec3 hot = mix(vec3(1.55, 1.18, .62), vec3(1.9, .42, .20), uZone.z); r += hot * .16 * sst(.98, .5, z) * inside * line; r = mix(r, hot, sst(2.6, 1.3, abs(px)) * line); return mix(c, r, uZone.y); }
`;
