// Предметы: общий матовый материал, заглушки моделей (пока нет assets/models), камни, водоросли, следы.
import { LOOK } from './look.js';
import { T } from './bake.js';
import { COMMON, SKY } from './glsl.js';
import { rnd } from './land.js';
const M4 = T.Matrix4, V3 = T.Vector3, lin = h => { const c = new T.Color(h); return [c.r, c.g, c.b]; };
// вид поверхности: 0 матовая краска, 1 светится, 2 камень с мхом, 3 ржавчина, 4 дерево, 5 водоросль, 6 штукатурка, 7 дальняя кладка
export const K = { paint: 0, glow: 1, rock: 2, rust: 3, wood: 4, weed: 5, plaster: 6, stone: 7 };
const VERT = `in vec4 aCol; in float aKind; uniform float uWL, uPass, uT, uTrend; uniform vec4 uDom; uniform sampler2D tLandA; uniform vec3 uCam; uniform mat4 uShM; uniform vec4 uGhostAt; uniform float uGhost, uInside; out float vG; out vec3 vW, vN, vO; out vec4 vC; out float vK, vCl;
#ifdef MAPPED
uniform vec2 uUvAdd; out vec2 vUv;
#endif
#ifdef SWING
uniform vec2 uSwing;
#endif
#include <common>
#include <skinning_pars_vertex>
void main() { vec3 objectNormal = normal, transformed = position; vC = aCol; vK = aKind; vO = position; mat4 mm = modelMatrix;
#ifdef SWING
  { float a = uSwing.x, s = sin(a), c = cos(a); vec3 q = transformed - vec3(0., uSwing.y, 0.); transformed = vec3(c * q.x - s * q.y, s * q.x + c * q.y + uSwing.y, q.z); objectNormal = vec3(c * objectNormal.x - s * objectNormal.y, s * objectNormal.x + c * objectNormal.y, objectNormal.z); }
#endif
#ifdef MAPPED
  vUv = uv + uUvAdd;
#endif

#ifdef USE_INSTANCING
  mm = modelMatrix * instanceMatrix; vO += instanceMatrix[3].xyz;
#endif
#include <skinbase_vertex>
#include <skinnormal_vertex>
#include <skinning_vertex>
  // крупное, что оказалось между камерой и героем, просвечивает
  vG = uGhost > 0. ? mix(1., uInside > 0. ? 0. : .30, smoothstep(uGhost + .2, uGhost + 1.5, mm[3].z - uGhostAt.y) * uGhostAt.z) : 1.;
  // внутри парохода и кита просвечивает только то, что ближе к камере и выше ног
  if (uInside > 0.) { vec4 wp = mm * vec4(transformed, 1.); vG = min(vG, mix(1., .26, smoothstep(.45, 1.3, wp.z - uGhostAt.y) * smoothstep(.10, .45, wp.y - uGhostAt.w) * smoothstep(uInside + 1., uInside + .2, abs(uGhostAt.x - mm[3].x)) * uGhostAt.z)); }
  float y0 = max(uWL, mm[3].y); vec4 w = mm * vec4(transformed, 1.);
#ifdef WEED
  // водоросль: корень стоит, верх несёт течением; без воды ложится на песок
  float h = aCol.a, dep = max(0., uWL - mm[3].y), ph = dot(mm[3].xz, vec2(1.7, 2.3)) + position.x * 3.; w.x += sin(uT * .8 + ph + h * 3.4) * .11 * h * smoothstep(.02, .2, dep); w.z += cos(uT * .63 + ph * 1.3 + h * 2.7) * .07 * h * smoothstep(.02, .2, dep);
  float gr = texture(tLandA, (vec2(w.x, -w.z) - uDom.xy) * uDom.zw).r + uTrend * w.z, top = max(uWL - .03, gr + .035 + .030 * sin(h * 11. + ph)); w.y = max(min(gr + w.y - mm[3].y, top), gr + .012 + .02 * (.5 + .5 * sin(h * 17. + ph * 2.)));
#endif
  vN = mat3(mm) * objectNormal; vCl = w.y - y0; vW = w.xyz; if (uPass > .5 && uPass < 1.5) { w.y = 2. * y0 - w.y; }
  gl_Position = projectionMatrix * viewMatrix * w; }`;
const FRAG = COMMON + `in vec3 vW, vN, vO; in vec4 vC; in float vK, vCl, vG; out vec4 o;
#ifdef MAPPED
uniform sampler2D tMap; uniform float uBrick, uGlow; in vec2 vUv;
#ifdef HERO
uniform vec4 uBoot;
#endif
#endif
float tri3(vec3 q, vec3 n) { vec3 w = pow(abs(n), vec3(5.)); w /= w.x + w.y + w.z; return texture(tN1, q.zy).r * w.x + texture(tN1, q.xz).r * w.y + texture(tN1, q.xy).r * w.z; }
float tri(vec3 q, vec3 n) { vec3 a = abs(n); return a.y > a.x && a.y > a.z ? texture(tN1, q.xz).r : a.x > a.z ? texture(tN1, q.zy).r : texture(tN1, q.xy).r; }
void main() { if (uPass > .5 && uPass < 1.5 && vCl < -.01) discard; if (uPass > 1.5) { o = vec4(1.); return; } vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N; if (uPass > .5) N = normalize(vN); vec3 V = uCam - vW; float m = length(V); V /= m; vec3 alb = vC.rgb; int k = int(vK + .5);
#ifdef MAPPED
  alb = texture(tMap, vUv).rgb; k = 0;
#ifdef HERO
  // сапоги: цвет и высота голенища по уровню покупки
  if (uBoot.w > 0. && vO.y < uBoot.w) alb = mix(alb, uBoot.rgb * (.55 + 1.1 * dot(alb, vec3(.333))), sst(uBoot.w, uBoot.w - .03, vO.y) * sst(.42, .30, alb.r - alb.b));
#endif
  // красная краска — к кирпичной; жёлтое и дерево не трогаем
  float rd = sat((alb.r - max(alb.g, alb.b)) * 3.2) * sst(.10, .02, alb.g - alb.b), lu = dot(alb, vec3(.42, .43, .15)); alb = mix(alb, vec3(1.62, .70, .47) * (lu * .86 + .012), rd * uBrick);
#endif
  float mid = tri(vO * .55 + .3, N), ao = 1.;
#ifndef MAPPED
  float big = tri(vO * .16, N), sm = tri(vO * 1.9 + .7, N);
  alb *= .86 + .28 * mid + (sm - .5) * .10;
#endif
#ifndef MAPPED
  float up = N.y; if (k == 2) { vec2 f = vec2(tri3(vO * .8 + .1, N), tri3(vO * .8 + .6, N)) - .5, f2 = vec2(tri3(vO * 2.6 + .3, N), tri3(vO * 2.6 + .8, N)) - .5; f += f2 * .7; mid = tri3(vO * .55 + .3, N); sm = tri3(vO * 1.9 + .7, N); N = normalize(N + vec3(f.x, (f.x + f.y) * .5, f.y) * 1.1); }
  if (k == 2) { alb *= .78 + .5 * big; alb = mix(alb, alb * vec3(1.16, 1.02, .90), sst(.2, .9, up)); float drip = texture(tN1, vec2(atan(N.z, N.x) * .34, vO.y * .10)).r, h = vW.y - max(uWL, vW.y - vCl);
    vec3 an = abs(N); vec2 cq = (an.y > an.x && an.y > an.z ? vO.xz : an.x > an.z ? vO.zy : vO.xy) + (vec2(mid, big) - .5) * .5; float cr = texture(tFoam, cq * .17).r; alb *= mix(.50, 1., sst(.0, .10, cr)) * (.86 + .28 * sst(.1, .9, cr)); alb *= .74 + .52 * tri3(vO * 6.1, N); float mo = sst(.47, .56, mid * .32 + tri3(vO * 3.1 + .2, N) * .34 + tri3(vO * 9., N) * .10 - .11 + drip * .5 + (.52 - vC.a) * .55 - max(0., up - .6) * .45); alb = mix(alb, mix(vec3(.075, .070, .012), vec3(.25, .235, .035), sat(sm * 1.4 - .35 + up * .35)), mo * .92); ao *= mix(.45, 1., sst(-.05, .55, vC.a)); }
  else if (k == 3) { float r = sst(.36, .66, big * .55 + mid * .5), dr = texture(tN1, vec2((vO.x + vO.z) * .35, vO.y * .06)).r; alb = mix(alb, vec3(.19, .075, .043), r * .70); alb = mix(alb, vec3(.12, .075, .07), sst(.52, .74, dr) * .7); alb *= .7 + .55 * sm; }
  else if (k == 4) { float g = texture(tN1, vO.yx * vec2(.35, 1.6) + vO.z * .7).a; alb *= .84 + .32 * g; }
  else if (k == 5) { alb = mix(alb * .55, alb * 1.7, sst(.35, .8, abs(vC.a - .5) * .6 + sm * .6)); }
  else if (k == 6) { float p = sst(.60, .66, mid * .6 + sm * .4 + (.35 - vC.a) * .25); alb = mix(alb, vec3(.24, .15, .115), p * .85); alb *= mix(.78, 1.06, sst(0., .5, vC.a)); }
  else if (k == 7) { alb *= .75 + .5 * mid; }
#endif
  // у воды всё мокрое и темнее
  float wl = vW.y - uWL, wet = sst(.16, .0, wl + (mid - .5) * .12); alb *= mix(1., .55, wet);
  float sh = m < 40. ? shadowAt(vW + N * .03, .004) : 1.; vec3 c = alb * (uKeyC * wrapL(N, .25) * sh + ambient(N) * ao * 1.02 + lampLight(vW, N));
  // тёплая кайма от рассвета за спиной
  float fr = pow(1. - sat(dot(N, V)), 3.); c += alb * uKeyC * fr * sat(dot(N, uKeyD) * .7 + .35) * sh * .42;
  vec3 R = reflect(-V, N); c += skyTex(vec3(R.x, abs(R.y), R.z), 6.) * (.03 + .35 * fr) * wet * .9;
  if (k == 1) c = vC.rgb * vec3(1.35, .95, .70) * (1.0 + vC.a * 2.2);
#ifdef LAMP
  // фонарь: тёплый янтарь, к середине стекла ярче, почти погасший — тёмный; цвет и силу даёт маяк (красный — опасность)
  // второй маяк (далеко в море) живёт своим светом
  bool far = vW.z < -30.; vec3 lc = far ? vec3(1.55, .74, .22) : uLampC.rgb; float la = far ? uFarK : uLampC.a, nz = sat(dot(normalize(N.xz + 1e-4), normalize(V.xz))); c = (alb * .55 + .10) * lc * mix(.55, 1.5, nz * nz) + lc * pow(nz, 7.) * sst(.02, .4, alb.r) * (.5 + la * .7); c *= mix(.14, 1., sat(la * 3.2));
#elif defined(MAPPED)
  c += alb * alb * uGlow;
#endif
  c = underwater(c, vW, .8); o = vec4(mist(c, vW), uPass > .5 ? 1. : vG); }`;
export function propMaterial(U, defs = {}) { return new T.ShaderMaterial({ glslVersion: T.GLSL3, uniforms: { uGhost: { value: 0 }, uInside: { value: 0 }, uUvAdd: { value: new T.Vector2() }, ...U }, alphaToCoverage: true, vertexShader: VERT, fragmentShader: FRAG, defines: defs, side: defs.WEED !== undefined ? T.DoubleSide : T.FrontSide }); }

// Сборка заглушки в одну сетку: форма + цвет + вид поверхности
export class Kit { constructor() { this.p = []; this.n = []; this.c = []; this.k = []; this.i = []; }
  add(g, color, kind = 0, at = [0, 0, 0], rot = [0, 0, 0], sc = 1, a = null) { const m = new M4().compose(new V3(...at), new T.Quaternion().setFromEuler(new T.Euler(...rot)), Array.isArray(sc) ? new V3(...sc) : new V3(sc, sc, sc)); return this.put(g, color, kind, m, a); }
  put(g, color, kind, m, a) { const P = g.attributes.position, N = g.attributes.normal, c = typeof color === 'number' ? lin(color) : color, nm = new T.Matrix3().getNormalMatrix(m), v = new V3(), base = this.p.length / 3, flip = m.determinant() < 0;
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m); this.p.push(v.x, v.y, v.z); const y = v.y; v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); this.n.push(v.x, v.y, v.z); const A = typeof a === 'function' ? a(this.p[this.p.length - 3], y, this.p[this.p.length - 1]) : a ?? .5; const C = g.attributes.aCol; if (C) this.c.push(C.getX(i), C.getY(i), C.getZ(i), C.getW(i)); else this.c.push(c[0], c[1], c[2], A); this.k.push(kind); }
    const ix = g.index; const n = ix ? ix.count : P.count; for (let i = 0; i < n; i += 3) { const q = [0, 1, 2].map(j => base + (ix ? ix.getX(i + j) : i + j)); if (flip) q.reverse(); this.i.push(...q); } return this; }
  geo() { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3)); g.setAttribute('aCol', new T.Float32BufferAttribute(this.c, 4)); g.setAttribute('aKind', new T.Float32BufferAttribute(this.k, 1)); g.setIndex(this.i); g.computeBoundingSphere(); return g; } }
export const box = (w, h, d, b = .02) => { // коробка с фаской
  const s = new T.Shape(), x = w / 2 - b, y = h / 2 - b; s.moveTo(-x, -y); s.lineTo(x, -y); s.lineTo(x, y); s.lineTo(-x, y); s.closePath(); const g = new T.ExtrudeGeometry(s, { depth: Math.max(.001, d - 2 * b), bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 1 }); g.translate(0, 0, -d / 2 + b); return smooth(g, .8); };
const cyl = (a, b, h, n = 18, open = false) => new T.CylinderGeometry(a, b, h, n, 1, open), ball = (r, n = 18) => new T.SphereGeometry(r, n, Math.round(n * .7)), tor = (r, t, n = 24, arc = Math.PI * 2) => new T.TorusGeometry(r, t, 8, n, arc);
const lathe = (pts, n = 28) => new T.LatheGeometry(pts.map(p => new T.Vector2(p[0], p[1])), n);
// общие нормали там, где грани почти в одной плоскости
function smooth(g, lim) { g = g.index ? g.toNonIndexed() : g; const P = g.attributes.position, n = P.count, F = [], M = new Map(), a = new V3(), b = new V3(), c = new V3(); for (let i = 0; i < n; i += 3) { a.fromBufferAttribute(P, i); b.fromBufferAttribute(P, i + 1); c.fromBufferAttribute(P, i + 2); F.push(b.clone().sub(a).cross(c.clone().sub(a))); }
  const key = i => `${P.getX(i).toFixed(4)},${P.getY(i).toFixed(4)},${P.getZ(i).toFixed(4)}`; for (let i = 0; i < n; i++) { const k = key(i); M.has(k) ? M.get(k).push(i / 3 | 0) : M.set(k, [i / 3 | 0]); } const N = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const f = F[i / 3 | 0], u = f.clone().normalize(), s = new V3(); for (const j of M.get(key(i))) if (F[j].clone().normalize().dot(u) > lim) s.add(F[j]); s.normalize(); N.set([s.x, s.y, s.z], i * 3); } g.setAttribute('normal', new T.BufferAttribute(N, 3)); g.deleteAttribute('uv'); return g; }
const beam = (kit, a, b, r, col, kind = 4) => { const A = new V3(...a), B = new V3(...b), d = B.clone().sub(A), L = d.length(); const m = new M4().compose(A.clone().add(B).multiplyScalar(.5), new T.Quaternion().setFromUnitVectors(new V3(0, 1, 0), d.normalize()), new V3(1, 1, 1)); kit.put(cyl(r, r, L, 8), col, kind, m); };

// Валун: пересечение мягко сглаженных плоскостей — крупные грани, а не шум
export function rockGeo(seed, flat = .66, detail = 8) { const r = rnd(seed), pl = []; for (let i = 0; i < 24; i++) { const a = r() * 6.283, y = r() * 1.7 - .62, q = Math.sqrt(Math.max(0, 1 - Math.min(1, y * y))); pl.push([new V3(Math.cos(a) * q, y, Math.sin(a) * q).normalize(), .70 + r() * .34]); } pl.push([new V3(.1, 1, .05).normalize(), .80]);
  const nz = Array.from({ length: 5 }, () => [new V3(r() * 6 - 3, r() * 6 - 3, r() * 6 - 3), r() * 6]), rad = d => { let s = 0; for (const [n, o] of pl) { const c = d.dot(n); if (c > .05) s += Math.pow(c / o, 24); } let v = Math.pow(s, -1 / 24); for (const [k, p] of nz) v += Math.sin(d.dot(k) * 1.7 + p) * .018; return Math.min(v, 1.35); };
  const g0 = new T.IcosahedronGeometry(1, detail), P = g0.attributes.position, M = new Map(), p = [], n = [], c = [], ix = [], d = new V3(), at = q => { const u = q.clone().normalize(); u.multiplyScalar(rad(u)); u.y *= flat; return u; };
  for (let i = 0; i < P.count; i++) { d.fromBufferAttribute(P, i).normalize(); const k = `${d.x.toFixed(3)},${d.y.toFixed(3)},${d.z.toFixed(3)}`; let j = M.get(k); if (j === undefined) { j = p.length / 3; M.set(k, j); const t = Math.abs(d.y) < .9 ? new V3(0, 1, 0) : new V3(1, 0, 0), a = t.cross(d).normalize().multiplyScalar(.03), b = a.clone().cross(d).normalize().multiplyScalar(.03), q = at(d), N = at(d.clone().add(a)).sub(at(d.clone().sub(a))).cross(at(d.clone().add(b)).sub(at(d.clone().sub(b)))).normalize(); if (N.dot(d) < 0) N.negate(); p.push(q.x, q.y, q.z); n.push(N.x, N.y, N.z); c.push(.135, .110, .110, Math.max(0, Math.min(1, (q.y + .15) / (flat * 1.1)))); } ix.push(j); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); g.setAttribute('aCol', new T.Float32BufferAttribute(c, 4)); g.setAttribute('aKind', new T.Float32BufferAttribute(new Float32Array(p.length / 3).fill(2), 1)); g.setIndex(ix); return g; }

// Куст водорослей: широкие волнистые ленты, лежащие по течению
export function weedGeo(seed, blades = 9) { const r = rnd(seed), p = [], n = [], c = [], ix = []; for (let b = 0; b < blades; b++) { const a = (r() - .5) * 1.5, len = .75 + r() * .75, w = .045 + r() * .03, sx = (r() - .5) * .28, sz = (r() - .5) * .28, ph = r() * 6.28, tone = .75 + r() * .5, H = .24 + r() * .30, base = p.length / 3, S = 18;
    for (let i = 0; i <= S; i++) { const t = i / S, bend = a + Math.sin(t * 3.6 + ph) * .34, x = sx + Math.sin(bend) * len * t * .75, z = sz - Math.cos(bend) * len * t, y = Math.sin(Math.min(1, t * 1.5) * 1.57) * H + Math.sin(t * 9 + ph) * .022, ww = w * Math.sin(Math.min(1, t * 5 + .25) * 1.57) * (1 - t ** 5 * .85), ruf = Math.sin(t * 24 + ph) * .022;
      for (let s = -1; s <= 1; s++) { p.push(x + Math.cos(bend) * ww * s, y + (s ? ruf * s + .014 : 0), z + Math.sin(bend) * ww * s); const q = new V3(-s * .45 * Math.cos(bend), 1, -s * .45 * Math.sin(bend) + Math.cos(t * 9 + ph) * .4).normalize(); n.push(q.x, q.y, q.z); const e = s ? 1.5 : .7; c.push(.135 * tone * e, .108 * tone * e, .022 * tone * e, t); } if (i < S) for (let s = 0; s < 2; s++) { const q = base + i * 3 + s; ix.push(q, q + 1, q + 3, q + 1, q + 4, q + 3); } } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); g.setAttribute('aCol', new T.Float32BufferAttribute(c, 4)); g.setAttribute('aKind', new T.Float32BufferAttribute(new Float32Array(p.length / 3).fill(5), 1)); g.setIndex(ix); return g; }

/* ---------- заглушки моделей: имя → сетка. Пропорции и размеры — из таблицы PLAN.md ---------- */
const PLANK = 0x9a7452, DARKW = 0x6d4d36, RUST = 0x6b4a42, IRON = 0x5b3b35, YEL = 0xf0a51c, WHITE = 0xe9dcd2, RED = 0x9f3a3f;
const roof = (w, d, h, t = .06) => { const s = new T.Shape(); s.moveTo(-w / 2, 0); s.lineTo(0, h); s.lineTo(w / 2, 0); s.lineTo(w / 2 - .02, -t); s.lineTo(0, h - t * 1.3); s.lineTo(-w / 2 + .02, -t); s.closePath(); const g = new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }); g.translate(0, 0, -d / 2); return smooth(g, .8); };
const gable = (w, d, h, r) => { const s = new T.Shape(); s.moveTo(-w / 2, 0); s.lineTo(-w / 2, h); s.lineTo(0, h + r); s.lineTo(w / 2, h); s.lineTo(w / 2, 0); s.closePath(); const g = new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }); g.translate(0, 0, -d / 2); return smooth(g, .8); };
function tower(k, H, R, bands) { const n = 20, c = new T.Color(); for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, ra = R * (1 - .30 * a ** .85), rb = R * (1 - .30 * b ** .85), red = bands.some(([x, y]) => (a + b) / 2 > x && (a + b) / 2 < y); k.add(cyl(rb, ra, H / n * 1.002, 36, true), red ? RED : WHITE, 6, [0, H * (a + b) / 2, 0], [0, 0, 0], 1, (x, y) => y / H * 1.0); } return R * .70; }
export const STUBS = {
  hero() { const k = new Kit(), boot = 0x4a4744; for (const s of [-1, 1]) { k.add(lathe([[0, 0], [.13, .0], [.145, .05], [.12, .12], [.115, .30], [.135, .33], [.12, .35], [0, .35]], 16), boot, 0, [s * .145, 0, 0], [0, 0, 0], [1, 1, 1.05]); k.add(ball(.125, 14), boot, 0, [s * .15, .075, .10], [0, 0, 0], [1, .62, 1.25]); k.add(cyl(.085, .085, .16, 12), 0x6b5648, 0, [s * .14, .40, 0]); }
    k.add(lathe([[0, .42], [.335, .42], [.345, .45], [.30, .62], [.25, .84], [.205, .98], [.10, 1.03], [0, 1.04]], 26), YEL, 0); for (const s of [-1, 1]) { k.add(lathe([[0, 0], [.085, .0], [.105, .03], [.085, .22], [.075, .34], [0, .37]], 14), YEL, 0, [s * .335, .60, .02], [0, 0, s * .36]); k.add(ball(.062, 12), 0xd99a7c, 0, [s * .345, .575, .02]); }
    k.add(ball(.265, 26), YEL, 0, [0, 1.19, .0], [-.12, 0, 0], [1, 1.02, 1.04]); k.add(lathe([[0, .16], [.05, .10], [.12, .02], [.15, -.05]], 18), YEL, 0, [0, 1.40, -.055], [-.45, 0, 0]);
    const G = 0x77694a, L = 0x6a3626; k.add(box(.46, .46, .22, .07), G, 0, [0, .79, -.29]); k.add(box(.30, .20, .10, .035), G, 0, [0, .70, -.42]); for (const s of [-1, 1]) { k.add(box(.10, .22, .17, .035), 0x7c6549, 0, [s * .27, .70, -.29]); k.add(box(.042, .50, .02, .008), L, 0, [s * .13, .82, -.405]); k.add(tor(.105, .020, 20), L, 0, [s * .13, 1.06, -.31], [0, Math.PI / 2, 0]); }
    k.add(cyl(.095, .095, .50, 18), 0x8a7c58, 0, [0, 1.06, -.31], [0, 0, Math.PI / 2]); for (const s of [-1, 1]) k.add(tor(.055, .014, 16), 0x584c34, 0, [s * .252, 1.06, -.31], [0, Math.PI / 2, 0]); k.add(cyl(.05, .045, .09, 14), 0xdad4cc, 0, [.02, .69, -.50]); return k.geo(); },
  lighthouse_old() { const k = new Kit(), H = 4.35, R = 1.16; const top = tower(k, H, R, [[.25, .50]]); k.add(lathe([[R * 1.0, -.6], [R * 1.12, .0], [R * 1.10, .12], [R * 1.0, .16]], 36), 0x8d8078, 7);
    k.add(lathe([[top, H - .10], [top + .10, H], [top + .30, H + .10], [top + .34, H + .16], [top + .34, H + .30], [top + .28, H + .34], [0, H + .34]], 40), RED, 0); const y = H + .34; k.add(cyl(.60, .60, .92, 28, true), [1.0, .47, .10], 1, [0, y + .50, 0], [0, 0, 0], 1, .06); k.add(ball(.21, 18), [1.6, 1.0, .42], 1, [0, y + .50, 0], [0, 0, 0], 1, 1); k.add(cyl(.66, .66, .08, 28), 0x8e2b30, 0, [0, y + .06, 0]);
    for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; k.add(cyl(.026, .026, .95, 6), 0x7a4028, 0, [Math.cos(a) * .625, y + .5, Math.sin(a) * .625]); } for (const h of [.33, .66]) k.add(tor(.622, .018, 32), 0x7a4028, 0, [0, y + h, 0], [Math.PI / 2, 0, 0]);
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; k.add(cyl(.024, .028, .44, 6), 0xa06038, 0, [Math.cos(a) * (top + .24), y + .20, Math.sin(a) * (top + .24)]); } for (const h of [.22, .42]) k.add(tor(top + .24, .025, 40), 0xa8683e, 0, [0, y + h, 0], [Math.PI / 2, 0, 0]);
    k.add(lathe([[0, y + 1.72], [.16, y + 1.69], [.45, y + 1.52], [.70, y + 1.26], [.82, y + 1.04], [.85, y + .97], [.80, y + .93], [0, y + .93]], 36), RED, 0); k.add(lathe([[.17, 0], [.15, .07], [.07, .10], [.07, .14]], 16), RED, 0, [0, y + 1.68, 0]); k.add(ball(.17, 18), RED, 0, [0, y + 1.94, 0]); k.add(cyl(.008, .014, .26, 6), 0x5a3a30, 0, [0, y + 2.2, 0]);
    for (const a of [.35, 1.35, 2.6]) k.add(box(.22, .32, .12, .02), 0x7b6152, 0, [Math.cos(a) * R * .72, H * .86, Math.sin(a) * R * .72], [0, -a + Math.PI / 2, 0]); return k.geo(); },
  hut() { const k = new Kit(); k.add(gable(2.0, 1.9, 1.55, .72), 0xcbb8a6, 6, [0, .3, 0], [0, Math.PI / 2, 0], 1, .8); for (let i = 0; i < 9; i++) k.add(box(.03, 1.5, .02, .006), 0xa8917e, 4, [-.9 + i * .225, 1.05, 1.005]); k.add(roof(2.5, 2.35, .86, .08), 0xa83c3c, 4, [0, 1.80, 0], [0, Math.PI / 2, 0]); for (let i = 0; i < 6; i++) for (const s of [-1, 1]) k.add(box(.03, .02, 1.46, .006), 0x7d2629, 4, [-1.0 + i * .4, 2.27, s * .60], [s * .60, 0, 0]);
    k.add(box(.50, 1.05, .07, .02), 0x7c5236, 4, [-.42, .85, 1.02]); k.add(box(.62, 1.15, .05, .02), 0x9c7a5c, 4, [-.42, .87, 1.0]); k.add(box(.56, .62, .05, .02), 0x8a5a38, 4, [.45, 1.15, 1.01]); k.add(box(.44, .50, .05, .01), [1., .55, .13], 1, [.45, 1.15, 1.03], [0, 0, 0], 1, .10); for (const [w, h] of [[.03, .5], [.44, .03]]) k.add(box(w, h, .03, .005), 0x8a5a38, 4, [.45, 1.15, 1.065]);
    for (let i = 0; i < 11; i++) k.add(box(.25, .07, 1.5, .015), i % 3 ? PLANK : 0x8a6547, 4, [-1.25 + i * .27, .28, 1.75]); for (const [x, z] of [[-1.3, 2.4], [1.55, 2.4], [1.55, 1.1], [.2, 2.4]]) { k.add(box(.15, 1.75, .15, .03), PLANK, 4, [x, -.05, z]); } beam(k, [-1.3, .74, 2.4], [.2, .70, 2.4], .018, 0xb59a72); beam(k, [.2, .70, 2.4], [1.55, .74, 2.4], .018, 0xb59a72); beam(k, [1.55, .74, 2.4], [1.55, .70, 1.1], .018, 0xb59a72);
    for (let i = 0; i < 4; i++) k.add(box(.8, .06, .26, .015), PLANK, 4, [-.55, .12 - i * .19, 2.62 + i * .24]); k.add(lathe([[0, 0], [.17, 0], [.215, .16], [.22, .24], [.215, .34], [.17, .48], [0, .48]], 18), 0x8d5f3a, 4, [-1.1, .32, 1.35]); for (const h of [.42, .68]) k.add(tor(.217, .012, 20), 0x4a3630, 0, [-1.1, h, 1.35], [Math.PI / 2, 0, 0]); return k.geo(); },
  crate() { const k = new Kit(), s = .86, h = .68; k.add(box(s * .93, h * .93, s * .93, .02), 0x7a5940, 4, [0, h / 2, 0]); const t = .10; for (const a of [-1, 1]) for (const b of [-1, 1]) { k.add(box(t, h, t, .015), PLANK, 4, [a * (s / 2 - t / 2), h / 2, b * (s / 2 - t / 2)]); k.add(box(s, t, t, .015), PLANK, 4, [0, b > 0 ? h - t / 2 : t / 2, a * (s / 2 - t / 2)]); k.add(box(t, t, s, .015), PLANK, 4, [a * (s / 2 - t / 2), b > 0 ? h - t / 2 : t / 2, 0]); }
    const L = Math.hypot(s - t, h - 2 * t), an = Math.atan2(h - 2 * t, s - t); for (let f = 0; f < 4; f++) for (const q of [-1, 1]) { const g = box(L, t * .8, .035, .01), m = new M4().makeRotationY(f * Math.PI / 2).multiply(new M4().makeTranslation(0, h / 2, s / 2 - .03 + (q > 0 ? .012 : 0))).multiply(new M4().makeRotationZ(q * an)); k.put(g, 0xa27c58, 4, m); } for (const q of [-1, 1]) k.add(box((s - t) * 1.36, .03, t * .8, .01), 0xa27c58, 4, [0, h - .03 + (q > 0 ? .01 : 0), 0], [0, q * Math.PI / 4, 0]); return k.geo(); },
  planks() { const k = new Kit(); k.add(box(1.35, .085, .24, .018), 0xb08a5e, 4, [0, .05, .05], [0, .16, 0]); k.add(box(1.30, .085, .17, .018), 0xbb9464, 4, [.02, .165, -.05], [.02, -.42, .06]); k.add(box(1.30, .085, .15, .018), 0xa9814f, 4, [-.05, .16, .10], [.02, -.42, .06]); return k.geo(); },
  shell() { const k = new Kit(), S = 34, R = 9, p = [], n = [], ix = [], c = []; for (let j = 0; j <= R; j++) for (let i = 0; i <= S; i++) { const a = (i / S - .5) * 2.5, r = j / R, rib = Math.abs(Math.cos(i / S * 11 * Math.PI)) ** .6, x = Math.sin(a) * r * .30 * (1 + .04 * rib), z = -Math.cos(a) * r * .27 + .12, y = Math.sqrt(Math.max(0, 1 - (r * .93) ** 2)) * .17 * Math.min(1, r * 3 + .4) + (rib - .5) * .030 * r; p.push(x, y, z); const t = .78 + .3 * rib; c.push(.74 * t, .40 * t, .35 * t, .5); if (j < R && i < S) { const q = j * (S + 1) + i; ix.push(q, q + 1, q + S + 1, q + 1, q + S + 2, q + S + 1); } } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('aCol', new T.Float32BufferAttribute(c, 4)); g.setIndex(ix); g.computeVertexNormals(); if (g.attributes.normal.getY(S * 4) < 0) { ix.reverse(); g.setIndex(ix); g.computeVertexNormals(); } k.put(g, 0, 0, new M4()); k.add(box(.15, .05, .08, .02), 0xd99a8c, 0, [0, .05, .13]); return k.geo(); },
  anchor() { const k = new Kit(), m = 0x7a4636; k.add(cyl(.055, .075, 1.15, 12), m, 3, [.10, .62, 0], [0, 0, -.42]); k.add(tor(.13, .038, 22), m, 3, [.37, 1.22, 0]); const A = tor(.46, .065, 26, 2.5); k.add(A, m, 3, [-.02, .52, 0], [0, 0, -Math.PI / 2 - 1.25 - .42 + .02]); for (const s of [-1, 1]) k.add(new T.ConeGeometry(.13, .26, 4), m, 3, [-.02 + Math.cos(-1.57 - .42 + s * 1.25) * .46, .52 + Math.sin(-1.57 - .42 + s * 1.25) * .46, 0], [0, 0, -.42 + s * .35], [1, 1, .5]); beam(k, [.06, .98, -.32], [.44, .90, .32], .035, m, 3); return k.geo(); },
  lantern() { const k = new Kit(); k.add(cyl(.16, .19, .08, 16), IRON, 3, [0, .04, 0]); k.add(cyl(.12, .12, .28, 16, true), [1., .55, .16], 1, [0, .23, 0], [0, 0, 0], 1, .05); for (let i = 0; i < 6; i++) k.add(cyl(.013, .013, .3, 5), IRON, 3, [Math.cos(i * 1.047) * .14, .23, Math.sin(i * 1.047) * .14]); k.add(lathe([[.17, .38], [.15, .43], [.07, .50], [0, .52]], 16), IRON, 3); k.add(tor(.11, .014, 18), IRON, 3, [0, .56, 0]); return k.geo(); },
  net() { const k = new Kit(); k.add(ball(.42, 20), 0x7c7252, 5, [0, .06, 0], [0, 0, 0], [1.15, .42, .9]); for (let i = 0; i < 5; i++) k.add(ball(.09, 12), i % 2 ? 0xb95434 : 0xc98b4e, 0, [Math.cos(i * 1.3) * .40, .12, Math.sin(i * 1.3) * .32]); return k.geo(); },
  chest() { const k = new Kit(); k.add(box(.86, .40, .56, .03), 0x7a4d30, 4, [0, .20, 0]); k.add(cyl(.28, .28, .86, 20), 0x86583a, 4, [0, .40, 0], [0, 0, Math.PI / 2], [1, 1, 1]); for (const x of [-.32, 0, .32]) { k.add(box(.07, .42, .58, .01), 0xa9793a, 0, [x, .205, 0]); k.add(cyl(.29, .29, .07, 20), 0xa9793a, 0, [x, .40, 0], [0, 0, Math.PI / 2]); } return k.geo(); },
  lens() { const k = new Kit(); k.add(ball(.34, 24), [.50, .66, .72], 0, [0, .42, 0], [0, 0, .25], [1, 1, .42]); for (const r of [.14, .24, .34]) k.add(tor(r, .022, 28), 0xc8963e, 0, [0, .42, .13 - r * .30], [0, 0, 0]); k.add(tor(.36, .035, 30), 0xb27d32, 0, [0, .42, 0]); return k.geo(); },
  boat_a(broken) { const k = new Kit(), S = 16, R = 10, p = [], ix = []; for (let j = 0; j <= S; j++) { const t = j / S * 2 - 1, w = .82 * Math.sqrt(Math.max(.0001, 1 - Math.abs(t) ** 2.6)), z = t * 1.9, lift = .28 * t * t; for (let i = 0; i <= R; i++) { const a = i / R * Math.PI, y = .85 - Math.sin(a) * (.80 - .15 * Math.abs(t)) + lift; p.push(-Math.cos(a) * w * (1 - .16 * Math.sin(a)), y, z); if (i < R && j < S) { const q = j * (R + 1) + i; ix.push(q, q + 1, q + R + 1, q + 1, q + R + 2, q + R + 1); } } } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); k.put(g, 0x4f6f78, 4, new M4()); const g2 = g.clone(); g2.setIndex([...ix].reverse()); g2.computeVertexNormals(); k.put(g2, 0x7b5a42, 4, new M4().makeScale(.95, 1, .97));
    for (const z of [-.7, .1, .9]) k.add(box(1.35, .06, .26, .015), PLANK, 4, [0, .68, z]); for (const s of [-1, 1]) for (let j = 0; j < S; j++) { const q = i => [p[(j + i) * (R + 1) * 3 + (s > 0 ? R * 3 : 0)], p[(j + i) * (R + 1) * 3 + (s > 0 ? R * 3 : 0) + 1], p[(j + i) * (R + 1) * 3 + 2]]; beam(k, q(0), q(1), .045, 0xb79068); } return k.geo(); },
  boat_b() { return STUBS.boat_a(); },
  steamship() { // пароход: борт из сечений, рубка, труба, мачта; уже с наклоном
    const k = new Kit(), S = 26, R = 12, p = [], ix = [], Lh = 6.4, tilt = new M4().makeRotationZ(-.13).multiply(new M4().makeRotationY(0)); const wd = t => 1.75 * Math.pow(Math.max(0, 1 - Math.abs(t > 0 ? t : t * .92) ** (t > 0 ? 2.1 : 3.2)), .62), dk = t => 2.55 + .95 * Math.max(0, t) ** 2 + .25 * t * t;
    for (let j = 0; j <= S; j++) { const t = j / S * 2 - 1, w = wd(t) + .02, d = dk(t); for (let i = 0; i <= R; i++) { const a = i / R * 2 - 1, s = Math.sign(a) * Math.pow(Math.abs(a), .55), y = d - (1 - Math.abs(a) ** 2.2) * (d + .9), rake = Math.max(0, t) ** 6 * (y - 1) * .28; p.push(t * Lh + rake, y, s * w * (.70 + .30 * Math.min(1, (y + .9) / 2.4))); if (i < R && j < S) { const q = j * (R + 1) + i; ix.push(q, q + 1, q + R + 1, q + 1, q + R + 2, q + R + 1); } } } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); const probe = (R >> 1) + (S >> 1) * (R + 1); if (g.attributes.normal.getY(probe) > 0) { ix.reverse(); g.setIndex(ix); g.computeVertexNormals(); } k.put(g, RUST, 3, tilt);
    const put = (g, c, kd, x, y, z, r = [0, 0, 0], s = 1) => { const m = new M4().compose(new V3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(...r)), new V3(s, s, s)); k.put(g, c, kd, tilt.clone().multiply(m)); }; const line = (a, b, r, c) => { const A = new V3(...a).applyMatrix4(tilt), B = new V3(...b).applyMatrix4(tilt); beam(k, A.toArray(), B.toArray(), r, c, 3); };
    { const dg = [], di = []; for (let j = 0; j <= S; j++) { const t = j / S * 2 - 1; for (const s of [-1, 1]) dg.push(t * Lh, dk(t) - .12, s * wd(t) * .97); if (j < S) { const q = j * 2; di.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(dg, 3)); g.setIndex(di); g.computeVertexNormals(); if (g.attributes.normal.getY(4) < 0) { di.reverse(); g.setIndex(di); g.computeVertexNormals(); } k.put(g, 0x6a5148, 4, tilt); }
    put(box(3.0, 1.15, 2.3, .04), 0x9a7a6c, 3, -.6, 3.25, 0); put(box(3.3, .12, 2.6, .03), 0x6a4438, 3, -.6, 3.86, 0); put(box(1.7, .95, 1.8, .04), 0xa08274, 3, -1.0, 4.35, 0); put(box(2.0, .10, 2.1, .03), 0x6a4438, 3, -1.0, 4.87, 0); for (const x of [-1.7, -1.05, -.4, .3]) put(box(.42, .42, .05, .01), 0x1d1519, 0, x, 3.35, 1.14); for (const x of [-1.5, -1.0, -.5]) put(box(.34, .34, .05, .01), 0x1d1519, 0, x, 4.45, .90);
    put(cyl(.52, .58, 2.3, 24, true), 0x74463a, 3, 1.75, 4.1, 0, [0, 0, -.06]); put(cyl(.56, .55, .50, 24), 0x2c2226, 3, 1.82, 5.2, 0, [0, 0, -.06]); put(cyl(.10, .15, 6.2, 10), 0x6b473a, 4, -2.9, 5.4, 0, [0, 0, .20]); line([-3.9, 7.1, -.7], [-3.6, 7.2, .7], .05, 0x5b3b35); for (const [x, y, z] of [[-6, 2.7, 0], [-1.7, 3.9, 1.1], [-1.7, 3.9, -1.1], [1.5, 5.3, 0]]) line([-3.45, 8.2, 0], [x, y, z], .014, 0x4c3b3c);
    for (const s of [-1, 1]) { let q = null; for (let j = 1; j < S; j++) { const t = j / S * 2 - 1, a = [t * Lh, dk(t) + .5, s * wd(t) * .98]; if (t > -.1 || t < -.55) line([t * Lh, dk(t) - .1, s * wd(t) * .98], a, .024, 0x7a5040); if (q && (t > -.05 || t < -.6)) line(q, a, .024, 0x7a5040); q = a; } } return k.geo(); },
  house_a() { const k = new Kit(); k.add(gable(2.6, 3.2, 2.2, 1.1), 0x86787c, 7); k.add(roof(3.1, 3.5, 1.28, .1), 0x64545a, 7, [0, 2.12, 0]); for (const [x, y, w, h] of [[-.5, .7, .6, 1.3], [.6, 1.2, .5, .6]]) k.add(box(w, h, .06, .01), 0x2a2228, 0, [x, y, 1.6]); k.add(box(.06, .7, .6, .01), 0x2a2228, 0, [1.31, 1.2, .3]); return k.geo(); },
  house_b() { const k = new Kit(); k.add(gable(2.2, 2.4, 1.9, .9), 0x807276, 7); k.add(roof(2.6, 1.4, 1.05, .1), 0x64545a, 7, [0, 1.84, -.5]); k.add(box(.55, 1.2, .06, .01), 0x2a2228, 0, [0, .65, 1.21]); return k.geo(); },
  belltower() { const k = new Kit(); k.add(box(2.0, 5.6, 2.0, .06), 0x8a7c80, 7, [0, 2.8, 0]); k.add(box(2.3, .22, 2.3, .05), 0x75676c, 7, [0, 5.65, 0]); for (const a of [-1, 1]) for (const b of [-1, 1]) k.add(box(.42, 1.7, .42, .04), 0x8a7c80, 7, [a * .74, 6.5, b * .74]); k.add(box(2.2, .22, 2.2, .05), 0x75676c, 7, [0, 7.4, 0]); k.add(new T.ConeGeometry(1.65, 1.5, 4), 0x64545a, 7, [0, 8.2, 0], [0, Math.PI / 4, 0]); k.add(lathe([[0, .7], [.12, .68], [.2, .45], [.26, .15], [.36, 0]], 16), 0x5a4438, 0, [0, 6.3, 0]); k.add(box(.05, .6, .05, .01), 0x4a3b40, 0, [0, 9.15, 0]); k.add(box(.32, .05, .05, .01), 0x4a3b40, 0, [0, 9.2, 0]); k.add(box(.6, 1.2, .06, .01), 0x2a2228, 0, [0, .7, 1.02]); return k.geo(); },
  whale() { const k = new Kit(); for (let i = 0; i < 7; i++) for (const s of [-1, 1]) k.add(tor(2.2 - Math.abs(i - 2.5) * .22, .13, 18, 1.9), 0xd9c8bb, 0, [0, .9, -3 + i], [0, s > 0 ? 0 : Math.PI, 0]); return k.geo(); },
  lighthouse_new() { const k = new Kit(), H = 5.2; const t = tower(k, H, .95, [[.18, .40], [.62, .84]]); k.add(cyl(t + .25, t + .2, .22, 28), RED, 0, [0, H + .05, 0]); k.add(cyl(.42, .42, .8, 20, true), [1.2, .62, .16], 1, [0, H + .5, 0], [0, 0, 0], 1, .9); k.add(lathe([[0, .62], [.3, .42], [.58, .05], [.52, 0], [0, 0]], 24), RED, 0, [0, H + .9, 0]); return k.geo(); },
};
export function stub(name) { if (/^rock_/.test(name)) return rockGeo(name.charCodeAt(5) * 7, .7); return (STUBS[name] || STUBS.crate)(); }

// Следы: оттиск подошвы множит цвет песка (0,5 — без изменений), поэтому лежит на любом свете
export function printMaterial(U) { return new T.ShaderMaterial({ glslVersion: T.GLSL3, uniforms: U, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, blending: T.CustomBlending, blendSrc: T.DstColorFactor, blendDst: T.SrcColorFactor,
    vertexShader: 'in float aAge; out vec2 vU; out vec3 vW; out float vA; flat out vec2 vX; void main() { vU = position.xz * 2.; vA = aAge; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); vX = normalize(vec2(instanceMatrix[0].x, instanceMatrix[0].z)); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: COMMON + `in vec2 vU; in vec3 vW; in float vA; flat in vec2 vX; out vec4 o;
float sole(vec2 u) { u.x += .05 * u.y; float a = length(vec2(u.x / .44, (u.y + .26) / .50)) - 1., b = length(vec2((u.x + .02) / .35, (u.y - .52) / .30)) - 1.; a *= .44; b *= .32; float h = clamp(.5 + .5 * (b - a) / .16, 0., 1.); return mix(b, a, h) - .16 * h * (1. - h); }
float hh(vec2 u) { float d = sole(u); return -sst(.10, -.16, d) * .8 + .13 * exp(-pow((d - .13) / .11, 2.)) - .10 * sst(.0, -.1, d) * step(.5, fract(u.y * 5.)) ; }
void main() { vec2 u = vU + (texture(tN1, vW.xz * 1.7).rg - .5) * .16; float d = sole(u), m = length(uCam - vW); if (d > .42) discard; float h = hh(u); const float e = .04; vec2 g = vec2(hh(u + vec2(e, 0.)) - h, hh(u + vec2(0., e)) - h) / e; vec2 w = g.x * vX + g.y * vec2(-vX.y, vX.x);
  vec3 N = normalize(vec3(-w.x * .30, 1., -w.y * .30)); float flat_ = wrapL(vec3(0., 1., 0.), .3); float k = mix(1., wrapL(N, .3) / flat_, .85) * (1. - .20 * sst(.04, -.14, d)); float fade = sst(.40, .16, d) * vA * sst(26., 14., m) * step(uWL + .005, vW.y);
  vec3 c = mix(vec3(1.), vec3(k) * mix(vec3(1.), vec3(.86, .82, .90), sst(.02, -.1, d)), fade); o = vec4(c * .5, 1.); }` }); }

export function domeMaterial(U) { return new T.ShaderMaterial({ glslVersion: T.GLSL3, uniforms: U, depthWrite: false, vertexShader: 'out vec3 vD; void main() { vec4 q = vec4(position.xy, 1., 1.); vec4 v = inverse(projectionMatrix) * q; vD = transpose(mat3(viewMatrix)) * (v.xyz / v.w); gl_Position = vec4(position.xy, .999999, 1.); }', fragmentShader: COMMON + SKY + 'in vec3 vD; out vec4 o; void main() { o = vec4(skyCol(normalize(vD), 1.), 1.); }' }); }
