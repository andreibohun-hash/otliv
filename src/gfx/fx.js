// Эффекты: частицы одной пачкой, луч маяка, вспышка второго маяка, полёт находки в рюкзак, волна через экран.
import { T } from './bake.js';
import { COMMON } from './glsl.js';
import { rnd } from './land.js';

const V3 = T.Vector3, MAX = 320, clamp = (x, a, b) => x < a ? a : x > b ? b : x, ease = t => t * t * (3 - 2 * t);
const KIND = { drop: 0, ring: 1, spark: 2, dust: 3, foam: 4 };

export function makeFx(U, scene) {
  // частицы: место, скорость, время рождения, жизнь, размер, вид — всё движение считает вершинный шейдер
  const quad = new T.InstancedBufferGeometry(); quad.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); quad.setIndex([0, 1, 2, 0, 2, 3]); const A = n => new T.InstancedBufferAttribute(new Float32Array(MAX * n), n), aP = A(4), aV = A(4), aK = A(4); aP.array.fill(-1e6); quad.setAttribute('aP', aP); quad.setAttribute('aV', aV); quad.setAttribute('aK', aK); quad.instanceCount = MAX;
  const mat = new T.ShaderMaterial({ glslVersion: T.GLSL3, uniforms: U, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendEquation: T.AddEquation,
    vertexShader: `in vec4 aP, aV, aK; uniform float uT; out vec2 vU; out float vK, vL; out vec3 vW; void main() { float t = uT - aP.w, L = aV.w, k = t / L; vU = position.xy; vK = aK.y; vL = k; if (k < 0. || k > 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
      vec3 c = aP.xyz + aV.xyz * t - vec3(0., aK.z * .5 * t * t, 0.); float s = aK.x * (vK < .5 ? 1. - k * .5 : vK < 1.5 ? .25 + 1.1 * sqrt(k) : vK < 2.5 ? sin(k * 3.14) : .5 + k * .9); vec4 v;
      if (vK > .5 && vK < 1.5 || vK > 3.5) { c += vec3(position.x, 0., -position.y) * s; v = viewMatrix * vec4(c, 1.); } else { v = viewMatrix * vec4(c, 1.); v.xy += position.xy * s; } vW = c; gl_Position = projectionMatrix * v; }`,
    fragmentShader: COMMON + `in vec2 vU; in float vK, vL; in vec3 vW; out vec4 o; void main() { float r = length(vU), a = 0.; vec3 c = vec3(1.), E = uKeyC * .55 + uAmbU * 1.25;
      if (vK < .5) { a = sst(1., .55, r) * (1. - vL * vL); c = E * vec3(.95, 1.02, 1.04) + uKeyC * .5 * sst(.6, .0, length(vU - vec2(.3, .4))); }
      else if (vK < 1.5) { float n = texture(tFoam, vW.xz * .7 + vL * .1).b; a = sst(.16, .04, abs(r - .80 + (n - .5) * .22)) * (1. - vL) * .75; c = E; }
      else if (vK < 2.5) { float s = max(0., 1. - r) , q = max(0., 1. - abs(vU.x * vU.y) * 22.) * s; a = 0.; c = vec3(1.9, 1.15, .45) * (q * q * 1.6 + s * s * s); }
      else if (vK < 3.5) { a = sst(1., .1, r) * (1. - vL) * .30; c = uSandC * E * 1.5; }
      else { vec4 q = texture(tFoam, vW.xz * .46), z = texture(tFoam, vW.xz * 1.25 + .3); float k = sst(1., .25, r + (q.b - .5) * .8), th = mix(.34, .05, vL); a = max(sst(th, th * .3, q.r), sst(th * .8, th * .2, z.g) * .7) * k * sst(1., .55, vL); c = E; }
      o = vec4(c * (vK > 1.5 && vK < 2.5 ? 1. : a), a); }` });
  const mesh = new T.Mesh(quad, mat); mesh.frustumCulled = false; mesh.renderOrder = 20; scene.add(mesh); let head = 0, dirty = false, until = 0; const r = rnd(4711);
  const F = { r, emit(kind, x, y, z, vx, vy, vz, life, size, g, at) { const i = head++ % MAX; aP.array.set([x, y, z, at / 1000], i * 4); aV.array.set([vx, vy, vz, life], i * 4); aK.array.set([size, KIND[kind], g, r()], i * 4); dirty = true; until = Math.max(until, at + life * 1000); } };
  F.splash = (x, y, z, p, at) => { F.emit('ring', x, y + .015, z, 0, 0, 0, .75, .34 + p * .30, 0, at); const n = 3 + p * 7 | 0; for (let i = 0; i < n; i++) { const a = r() * 6.28, v = .35 + r() * .8 * p; F.emit('drop', x, y + .03, z, Math.cos(a) * v, .9 + r() * 1.5 * p, Math.sin(a) * v, .38 + r() * .22, .018 + r() * .026, 6.5, at); } };
  F.puff = (x, y, z, at) => { for (let i = 0; i < 2; i++) F.emit('dust', x + (r() - .5) * .1, y + .05, z, (r() - .5) * .3, .25 + r() * .2, .25 + r() * .2, .42, .10 + r() * .07, .3, at); };
  F.sparkle = (x, y, z, n, at, s = 1) => { for (let i = 0; i < n; i++) { const a = r() * 6.28, v = (.3 + r() * .9) * s; F.emit('spark', x, y, z, Math.cos(a) * v, .3 + r() * 1.3 * s, Math.sin(a) * v * .5, .45 + r() * .5, (.05 + r() * .09) * s, 1.6, at + i * 14); } };
  F.ring = (x, y, z, s, at, life = .7) => F.emit('ring', x, y + .02, z, 0, 0, 0, life, s, 0, at);

  // луч: конус из фонаря, в воздухе виден как мягкая полоса
  const cone = new T.BufferGeometry(), cp = [], cu = [], ci = []; for (let i = 0; i <= 28; i++) { const q = i / 28; cp.push(0, 0, q, 0, 1, q); cu.push(q, 0, q, 1); if (i < 28) { const b = i * 2; ci.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } } cone.setAttribute('position', new T.Float32BufferAttribute(cp, 3)); cone.setAttribute('aU', new T.Float32BufferAttribute(cu, 2)); cone.setIndex(ci);
  const uB = { uFrom: { value: new V3() }, uTo: { value: new V3() }, uWide: { value: new T.Vector2(.16, 1.5) }, uCol: { value: new V3() }, uFade: { value: 0 }, uTail: { value: 1.35 } };
  const beamMat = new T.ShaderMaterial({ glslVersion: T.GLSL3, uniforms: { ...U, ...uB }, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendEquation: T.AddEquation,
    vertexShader: 'in vec2 aU; uniform vec3 uFrom, uTo, uCam; uniform vec2 uWide; out vec2 vU; out vec3 vW; void main() { vec3 a = mix(uFrom, uTo, aU.x), d = normalize(uTo - uFrom), s = normalize(cross(d, normalize(uCam - a))); a += s * (aU.y - .5) * 2. * mix(uWide.x, uWide.y, aU.x); vU = aU; vW = a; gl_Position = projectionMatrix * viewMatrix * vec4(a, 1.); }',
    fragmentShader: COMMON + 'in vec2 vU; in vec3 vW; out vec4 o; uniform vec3 uCol; uniform float uFade, uTail; void main() { float e = max(0., 1. - abs(vU.y * 2. - 1.)), n = texture(tN1, vec2(vW.x * .05 + uT * .01, vW.y * .11 + vW.z * .03)).r; o = vec4(uCol * uFade * e * e * (.65 + .7 * n) * pow(max(1. - vU.x, 0.), uTail) * sst(0., .02, vU.x), 0.); }' });
  const beam = new T.Mesh(cone, beamMat); beam.frustumCulled = false; beam.renderOrder = 21; beam.visible = false; scene.add(beam);
  F.beam = (from, to, w0, w1, col, k, tail = 1.35) => { uB.uTail.value = tail; beam.visible = k > .004; if (!beam.visible) return; uB.uFrom.value.copy(from); uB.uTo.value.copy(to); uB.uWide.value.set(w0, w1); uB.uCol.value.set(...col); uB.uFade.value = k; };

  // второй маяк: точка света с ореолом поверх дымки и дорожка под ней
  const flare = new T.BufferGeometry(); flare.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); flare.setIndex([0, 1, 2, 0, 2, 3]); const uL = { uAt: { value: new V3() }, uK: { value: 0 } };
  const flareMat = new T.ShaderMaterial({ glslVersion: T.GLSL3, uniforms: { ...U, ...uL }, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendEquation: T.AddEquation,
    vertexShader: 'uniform vec3 uAt; uniform float uK; out vec2 vU; void main() { vU = position.xy; vec4 v = viewMatrix * vec4(uAt, 1.); float s = -v.z * .115; v.xy += position.xy * s; v.z += 1.6; gl_Position = projectionMatrix * v; }',
    fragmentShader: COMMON + 'in vec2 vU; out vec4 o; uniform float uK; void main() { float r = length(vU), h = exp(-r * r * 260.) * 5. + exp(-r * r * 34.) * .55 + exp(-r * 7.) * .22 + exp(-abs(vU.y) * 60.) * exp(-abs(vU.x) * 5.) * .8 + exp(-vU.x * vU.x * 700.) * step(vU.y, -.05) * exp(vU.y * 3.6) * .5; o = vec4(vec3(1.25, .82, .42) * h * uK * sst(1., .7, r), 0.); }' });
  const fl = new T.Mesh(flare, flareMat); fl.frustumCulled = false; fl.renderOrder = 22; scene.add(fl); F.flare = (at, k) => { uL.uAt.value.copy(at); uL.uK.value = k; fl.visible = k > .01; };

  // находка летит в рюкзак
  const fly = []; F.fly = (parts, from, s, ry, at, ms, to, done) => { const o = new T.Group(); for (const p of parts) o.add(new T.Mesh(p.geo, p.mat)); o.position.copy(from); o.rotation.y = ry; o.scale.setScalar(s); scene.add(o); fly.push({ o, from: from.clone(), s, ry, at, ms, to, done }); };
  // вещи уплывают: вылетают из рюкзака, падают на воду и качаются на ней
  const sail = []; F.sail = (parts, from, to, s, at, ms, level, glint) => { const o = new T.Group(); for (const p of parts) { const m = new T.Mesh(p.geo, p.mat); m.layers.enable(2); o.add(m); } o.scale.setScalar(s); o.visible = false; scene.add(o); sail.push({ o, from: from.clone(), to: to.clone(), s, at, ms, level, glint, ph: r() * 6, sp: (r() - .5) * 5, wet: false, tick: 0 }); };
  function sailing(now) { for (let i = sail.length - 1; i >= 0; i--) { const f = sail[i], t = now - f.at; if (t < 0) continue; if (t > f.ms) { scene.remove(f.o); sail.splice(i, 1); continue; } f.o.visible = true; const a = Math.min(1, t / 420), g = ease(clamp((t - 300) / (f.ms - 300), 0, 1)), wl = f.level(), hop = 1 - (1 - a) ** 2, x = f.from.x + (f.to.x - f.from.x) * (.35 * hop + .65 * g), z = f.from.z + (f.to.z - f.from.z) * (.25 * hop + .75 * g), bob = Math.sin(now / 210 + f.ph) * .045;
      f.o.position.set(x, a < 1 ? f.from.y + (wl - .10 - f.from.y) * a * a + Math.sin(a * Math.PI) * .75 : wl - .10 + bob, z); f.o.rotation.set(Math.sin(now / 260 + f.ph) * .22 + (1 - a) * 3, f.ph + t / 1000 * f.sp * .35, Math.cos(now / 300 + f.ph) * .20); if (a >= 1 && !f.wet) { f.wet = true; F.splash(x, wl, z, .9, now); } if (a >= 1 && now > f.tick) { f.tick = now + 130; F.emit('foam', x + (r() - .5) * .3, wl + .02, z - .2, 0, 0, 0, 1.1, .22 + r() * .14, 0, now); if (f.glint) F.sparkle(x, wl + .35, z, 2, now, 1.1); } } }
  F.clear = () => { for (const f of sail) scene.remove(f.o); sail.length = 0; for (const f of fly) scene.remove(f.o); fly.length = 0; aP.array.fill(-1e6); aP.needsUpdate = true; };
  F.update = now => { sailing(now); if (dirty) { aP.needsUpdate = aV.needsUpdate = aK.needsUpdate = true; dirty = false; } mesh.visible = now < until + 50;
    for (let i = fly.length - 1; i >= 0; i--) { const f = fly[i], q = clamp((now - f.at) / f.ms, 0, 1), to = f.to(), a = 1 - (1 - Math.min(1, q / .50)) ** 2, b = clamp((q - .55) / .45, 0, 1), top = to.y + 1.02; // вверх над капюшоном, миг висит, падает в рюкзак
      f.o.position.set(f.from.x + (to.x - f.from.x) * (.45 * a + .55 * b), f.from.y + (top - f.from.y) * a + (to.y - top) * b * b, f.from.z + (to.z + .30 - f.from.z) * a - .30 * b); f.o.rotation.set(-.25 * a, f.ry * (1 - a) + Math.sin(q * 6.3) * .45, 0); f.o.scale.setScalar(f.s * (1 + .30 * a) * (1 - .62 * b * b)); if (q >= 1) { scene.remove(f.o); fly.splice(i, 1); f.done && f.done(now); } } };
  return F; }
