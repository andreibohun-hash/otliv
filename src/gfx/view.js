// Картинка целиком: читает состояние ядра, сама ничего не решает. Договор — PLAN.md, «Договор: картинка».
// Мир: X = x − 5 (клетка — метр), Z = −y (море впереди), высота = ступени × LOOK.VS. Все часы — только из frame(now) и at в событиях.
import { LOOK } from './look.js';
import { T, bakeNoise, skyBaker } from './bake.js';
import { buildLand, sandMaterial, gridGeo, seaGeo } from './land.js';
import { waterMaterial } from './water.js';
import { printMaterial, domeMaterial } from './props.js';
import { makePost } from './post.js';
import { loadModels } from './glb.js';
import { makeWorldView } from './world.js';
import { makeHero } from './hero.js';
import { makeFx } from './fx.js';
import { CFG as RULES, lowOf, wayHome } from '../core.js';

const { VS } = LOOK, V3 = T.Vector3, clamp = (x, a, b) => x < a ? a : x > b ? b : x, ease = t => t * t * (3 - 2 * t), lerp = (a, b, t) => a + (b - a) * t, deg = Math.PI / 180, PRINTS = 160;
const AMBER = [1.55, .74, .22], RED = [1.9, .20, .08], TIDE_MS = 1600, LAMP_MS = 5200, FINAL_MS = 5600, SWEPT_MS = 2300;

export async function createView(canvas, opts = {}) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' }); renderer.autoClear = false; renderer.info.autoReset = false; renderer.outputColorSpace = T.LinearSRGBColorSpace; renderer.toneMapping = T.NoToneMapping;
  const val = v => ({ value: v }), vec = () => val(new V3()), sky = Array.from({ length: 8 }, () => new V3()), U = { uT: val(0), uWL: val(0), uTrend: val(VS), uPass: val(0), uSoon: val(.3), uGridZ: val(0), uSurfK: val(1), uCam: vec(), uSunD: vec(), uSunEl: val(.4), uKeyD: val(new V3(...LOOK.key).normalize()), uKeyC: vec(), uAmbU: vec(), uAmbD: vec(), uAmbG: vec(), uMistA: vec(), uMistB: vec(), uSandC: vec(), uBody: vec(), uRoadC: vec(), uGhostAt: val(new T.Vector4()), uSky: val(sky), uSky1: val(sky[1]),
    uLampP: val(new T.Vector4()), uLampC: val(new T.Vector4()), uRes: val(new T.Vector2(1, 1)), uDom: val(new T.Vector4()), uSDom: val(new T.Vector4()), uShM: val(new T.Matrix4()), tSky: val(null), tN1: val(null), tN2: val(null), tFoam: val(null), tLandA: val(null), tLandB: val(null), tSurf: val(null), tShadow: val(null), tRefl: val(null), tMask: val(null) };
  const nt = bakeNoise(renderer); U.tN1.value = nt.n1; U.tN2.value = nt.n2; U.tFoam.value = nt.foam; const skyRT = skyBaker(renderer, U); U.tSky.value = skyRT.tex; opts.onProgress && opts.onProgress(.2);

  const scene = new T.Scene(), cam = new T.PerspectiveCamera(50, 1, .3, 3000), shCam = new T.OrthographicCamera(-15, 15, 15, -15, 1, 70), post = makePost(renderer, nt.foam);
  const mSand = sandMaterial(U), mWater = waterMaterial(U), mPrint = printMaterial(U), mDome = domeMaterial(U), grid = gridGeo(), sand = new T.Mesh(grid, mSand), sea = new T.Mesh(seaGeo(), mWater); sand.frustumCulled = sea.frustumCulled = false; sand.renderOrder = 1; sea.renderOrder = 10; scene.add(sand, sea);
  const mShadow = new T.ShaderMaterial({ glslVersion: T.GLSL3, colorWrite: false, side: T.DoubleSide, vertexShader: `#include <common>
#include <skinning_pars_vertex>
void main() { vec3 transformed = position; mat4 mm = modelMatrix;
#ifdef USE_INSTANCING
mm = modelMatrix * instanceMatrix;
#endif
#include <skinbase_vertex>
#include <skinning_vertex>
gl_Position = projectionMatrix * viewMatrix * mm * vec4(transformed, 1.); }`, fragmentShader: 'out vec4 o; void main() { o = vec4(1.); }' });
  const SH = opts.shadow || 2048, shRT = new T.WebGLRenderTarget(SH, SH, { depthTexture: new T.DepthTexture(SH, SH, T.UnsignedIntType) }); shRT.depthTexture.minFilter = shRT.depthTexture.magFilter = T.NearestFilter; U.tShadow.value = shRT.depthTexture;
  const reRT = new T.WebGLRenderTarget(64, 64, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter }); U.tRefl.value = reRT.texture;
  const tri = new T.BufferGeometry(); tri.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); const dome = new T.Mesh(tri, mDome); dome.frustumCulled = false; dome.renderOrder = 5; scene.add(dome);
  const printGeo = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), prints = new T.InstancedMesh(printGeo, mPrint, PRINTS), ages = new T.InstancedBufferAttribute(new Float32Array(PRINTS), 1); printGeo.setAttribute('aAge', ages); prints.frustumCulled = false; prints.renderOrder = 2; prints.count = 0; scene.add(prints); let printN = 0, side = 1;

  const models = await loadModels(opts.models || 'assets/models', opts.only, p => opts.onProgress && opts.onProgress(.2 + .7 * p)), W = makeWorldView(U, models, scene), hero = makeHero(U, models, scene, W.solid), fx = makeFx(U, scene);

  let S = null, world = null, land = null, mode = 'home', now = 0, last = 0, scale = 1, w = 0, h = 0, cw = 390, ch = 844, camP = null, fps = 60, override = null, belt = -1;
  let water = 0, tide = null, danger = 0, dangerTo = 0, lampFx = null, wash = null, goingHome = 0, bagFill = 0, lensUp = null, rang = 0, ended = false, lensMesh = null, shakeAt = -1e9;
  const natural = (X, Z) => land.height(X, Z), on = { print: (X, Z, yaw, sd) => print(X, Z, yaw + Math.PI, .40, sd), splash: (x, y, z, p) => fx.splash(x, y, z, p, now), puff: (x, y, z) => fx.puff(x, y, z, now), pool: (X, Z) => Math.min(.12, land.pool(X, Z)) };

  /* ---------- мир и состояние ---------- */
  function setWorld(s) { S = s; if (world !== s.world || !land) { if (land) { for (const t of [land.A, land.B, land.surf.tex, land.mask.tex]) t.dispose(); } world = s.world; land = buildLand(world); U.tLandA.value = land.A; U.tLandB.value = land.B; U.tSurf.value = land.surf.tex; U.tMask.value = land.mask.tex; U.uDom.value.set(...land.dom); U.uSDom.value.set(...land.dom); U.uTrend.value = land.trend; W.build(s, land); land.B.needsUpdate = true; }
    prints.count = 0; printN = 0; tide = lampFx = wash = null; danger = dangerTo = 0; rang = 0; ended = false; fx.clear(); post.wash.value = 0; jump(s); }
  function jump(s) { S = s; const r = S.run; hero.teleport(r ? r.x : RULES.start, r ? r.y : 0); hero.hidden = false; water = (r ? r.water : lowOf(S)) * VS; tide = null; land.surf.reset(); camP = null; belt = -1; sync(S); }
  function sync(s) { S = s; const r = S.run; W.sync(S); bagFill = r ? r.bag.length / RULES.bag[S.up.bag] : 0; hero.gear(S.up, bagFill);
    const [hx, hy] = hero.target(); if (!r) { dangerTo = 0; lensUp = null; if (!tide && !lampFx && Math.abs(water - lowOf(S) * VS) > .002) flow(lowOf(S) * VS, now, TIDE_MS); if (!S.done && (hx !== RULES.start || hy)) hero.teleport(RULES.start, 0); land.mask.draw([], null); }
    else { if (hx !== r.x || hy !== r.y) hero.go(r.x, r.y, now, 1); if (!tide && Math.abs(water - r.water * VS) > 1e-4) water = r.water * VS; lensUp = r.lens; way(); if (!r.cut && !r.warned) dangerTo = 0; } }
  // дорога домой: на неё ложится луч, пока звонит колокол или в руках линза
  function way() { const r = S.run; if (!r || !(dangerTo || lensUp || r.cut)) return land.mask.draw([], null); const q = wayHome(S), W0 = world.W, c = q.closes >= 0 && r.cut ? [q.closes % W0 - 5, q.closes / W0 | 0] : null; land.mask.draw(q.cells.length ? [[r.x - 5, r.y], ...q.cells.map(i => [i % W0 - 5, i / W0 | 0]), [-.6, -1.2]] : [], c); }
  function flow(to, at, ms) { tide = { from: water, to, at, ms }; }

  /* ---------- события ядра: возвращает длительность в мс ---------- */
  const flyers = new Set();
  function event(e) { const at = e.at ?? now, p = hero.pos;
    switch (e.k) {
      case 'day': rang = 0; prints.count = 0; printN = 0; if (S && S.run) { const low = (e.low ?? S.run.water) * VS; if (Math.abs(low - water) > .002) flow(low, at, 900); } return 0;
      case 'step': { const [hx0, hy0] = hero.target(); hero.go(e.x, e.y, at, e.ms || 250, e); goingHome = e.y < hy0 ? 1 : e.y > hy0 ? 0 : goingHome; if (S && S.run) flow(S.run.water * VS, at, e.ms || 250); return e.ms || 250; }
      case 'block': hero.block(e.dx || 0, e.dy || 0, at); if (e.why === 'deep') { const X = p.x + (e.dx || 0) * .7, Z = p.z - (e.dy || 0) * .7; fx.ring(X, Math.max(water, land.height(X, Z)), Z, .55, at); fx.splash(X, Math.max(water, land.height(X, Z)), Z, .4, at); } else fx.puff(p.x + (e.dx || 0) * .35, p.y, p.z - (e.dy || 0) * .35, at); return 240;
      case 'pick': case 'lens': { const it = W.itemAt(e.id), big = e.k === 'lens', ms = big ? 900 : 430; if (it) { const from = new V3(it.x, it.y + .15, it.z); fx.fly(W.partsOf(it.type), from, it.s, it.ry, at, ms, () => hero.bagTop, t => { hero.pop(t); if (big) fx.sparkle(hero.bagTop.x, hero.bagTop.y + .3, hero.bagTop.z, 16, t, 1.3); }); fx.sparkle(it.x, it.y + .35, it.z, big ? 18 : 6, at, big ? 1.4 : .8); fx.ring(it.x, Math.max(water, it.y), it.z, big ? 1.3 : .55, at, big ? .9 : .5); } hero.play('pick', at, big ? 860 : 520); return ms; }
      case 'full': hero.play('look', at, 700); fx.puff(p.x, p.y, p.z, at); return 300;
      case 'bell': dangerTo = 1; hero.play('look', at, 1150); way(); return 900;
      case 'cut': dangerTo = 1; way(); shakeAt = at; hero.play('look', at, 1100); return 900;
      case 'tower': rang = at; hero.play('wave', at, 1300); for (let i = 0; i < 3; i++) fx.ring(p.x, Math.max(water, p.y), p.z, 2.4 + i * 1.6, at + i * 170, 1.1); return 1300;
      case 'swept': wash = { at, ms: SWEPT_MS, moved: false }; hero.play('swept', at + 260, 1100); return SWEPT_MS;
      case 'home': hero.play('wave', at + 250, 1300); return 0;
      case 'lampUp': lampFx = { at, ms: LAMP_MS, level: e.level }; flow(water, at, 1); tide = { from: water, to: e.low * VS, at: at + 1500, ms: 2500 }; return LAMP_MS;
      case 'final': ended = true; lampFx = { at, ms: FINAL_MS, end: true }; hero.play('wave', at + 900, 1580); return FINAL_MS;
      case 'buy': { const g = W.h.goods?.[e.what] || W.h.porch; if (g) { fx.sparkle(g.x, g.y + .35, g.z, 14, at, 1.1); fx.ring(g.x, g.y, g.z, .8, at); } hero.pop(at); return 600; }
    } return 0; }

  /* ---------- следы ---------- */
  function print(X, Z, ang, s = .40, sd = 1) { const e = .12, n = new V3(land.height(X - e, Z) - land.height(X + e, Z), 2 * e, land.height(X, Z - e) - land.height(X, Z + e)).normalize(), q = new T.Quaternion().setFromUnitVectors(new V3(0, 1, 0), n).multiply(new T.Quaternion().setFromAxisAngle(new V3(0, 1, 0), ang)), i = printN++ % PRINTS; prints.setMatrixAt(i, new T.Matrix4().compose(new V3(X, land.height(X, Z) + .012, Z), q, new V3(s * sd, 1, s))); ages.array[i] = 1; ages.needsUpdate = prints.instanceMatrix.needsUpdate = true; prints.count = Math.min(printN, PRINTS); }
  function trail(cells) { let d = 0; for (let i = 0; i + 1 < cells.length; i++) { const [ax, ay] = cells[i], [bx, by] = cells[i + 1], L = Math.hypot(bx - ax, by - ay), dx = (bx - ax) / L, dz = -(by - ay) / L; for (; d < L; d += .40) { side = -side; const X = ax - 5 + dx * d, Z = -ay + dz * d; print(X - dz * side * .115, Z + dx * side * .115, Math.atan2(dx, dz) + Math.PI + side * .08, .40, side); } d -= L; } }

  /* ---------- свет пояса ---------- */
  function light(row) { const B = RULES.belts, L = LOOK.belts; let b = 0; for (let i = 1; i < B.length; i++) b += clamp((row - B[i] + 2.5) / 5, 0, 1); b = clamp(b, 0, L.length - 1); if (Math.abs(b - belt) < .004) return; belt = b; const i = Math.min(L.length - 2, b | 0), t = ease(b - i), p = L[i], q = L[i + 1], mix = (u, a, c) => u.set(lerp(a[0], c[0], t), lerp(a[1], c[1], t), lerp(a[2], c[2], t));
    mix(U.uKeyC.value, p.key, q.key); mix(U.uAmbU.value, p.ambU, q.ambU); mix(U.uAmbD.value, p.ambD, q.ambD); mix(U.uAmbG.value, p.ambG, q.ambG); mix(U.uMistA.value, p.mistA, q.mistA); mix(U.uMistB.value, p.mistB, q.mistB); mix(U.uSandC.value, p.sand, q.sand); mix(U.uBody.value, p.body, q.body); sky.forEach((v, k) => mix(v, p.sky[k], q.sky[k])); const el = lerp(p.sunEl, q.sunEl, t); U.uSunEl.value = el; U.uSunD.value.set(Math.sin(LOOK.sunAz * deg) * Math.cos(el * deg), Math.sin(el * deg), -Math.cos(LOOK.sunAz * deg) * Math.cos(el * deg)); skyRT.bake(); }

  /* ---------- камера ---------- */
  const camera = (m, o = null) => { if (m !== mode && (m === 'home' && !camP)) camP = null; mode = m; override = o; };
  function moveCam(dt) { const c = { ...LOOK.cam[mode], ...override }, run = mode === 'run', px = hero.pos.x, base = mode === 'home' || mode === 'lamp' ? 5 * VS : hero.pos.y, z0 = mode === 'home' || mode === 'lamp' ? 0 : hero.pos.z; let tx = px * c.follow + (c.dx || 0), ty = base + c.h, tz = z0 + c.back + (run ? goingHome * c.home : 0), tp = c.pitch, tf = c.fov;
    if (run) { ty += goingHome * .5; } if (mode === 'final') { tx = LOOK.far.near[0] * .55 + px * .2; tz = -LOOK.far.near[1] + 15; ty = land.height(px, hero.pos.z) + 4.6; }
    if (lampFx && !lampFx.end) { const q = clamp((now - lampFx.at) / lampFx.ms, 0, 1), k = ease(clamp((q - .20) / .30, 0, 1)) * (1 - ease(clamp((q - .78) / .22, 0, 1))), far = RULES.belts[Math.min(4, lampFx.level)] - 3; tz -= far * k; ty += lerp(0, -far * VS * .8 + 1.2, k); tp -= 1.5 * k; }
    if (!camP) camP = { x: tx, y: ty, z: tz, p: tp, f: tf }; const lag = lampFx ? 420 : run ? LOOK.lag.move : mode === 'home' ? LOOK.lag.home : LOOK.lag.lamp, k = 1 - Math.exp(-dt / lag); camP.x += (tx - camP.x) * k; camP.y += (ty - camP.y) * k; camP.z += (tz - camP.z) * k; camP.p += (tp - camP.p) * k; camP.f += (tf - camP.f) * k;
    const sh = (now - shakeAt) / 520, j = sh > 0 && sh < 1 ? (1 - sh) ** 2 * .05 : 0; cam.position.set(camP.x + Math.sin(now * .09) * j, camP.y + Math.sin(now * .117) * j, camP.z); cam.rotation.set(-camP.p * deg, 0, 0); cam.fov = camP.f; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); U.uCam.value.copy(cam.position); }

  /* ---------- маяк, луч, второй маяк ---------- */
  function lights() { const lv = S.up.lamp, H = W.h, L = H.lamp; if (!L) return; let k = .34 + lv * .20 + Math.sin(now / 700) * .02, c = AMBER, burst = 0; if (lampFx && !lampFx.end) { const q = (now - lampFx.at) / lampFx.ms; burst = Math.exp(-(((q - .13) / .07) ** 2)) + .45 * clamp(q * 6, 0, 1) * clamp((1 - q) * 4, 0, 1); } const d = danger; c = c.map((v, i) => lerp(v, RED[i], d)); k = k * (1 + d * (.4 + .35 * Math.sin(now / 130))) + burst * 1.6;
    U.uLampP.value.set(L.x, L.y, L.z, 0); U.uLampC.value.set(...c, k); const pulse = .75 + .25 * Math.sin(now / 170); if (danger > .01) U.uRoadC.value.set(1.45 * d * pulse, .16 * d * pulse, .06 * d * pulse); else if (lensUp) U.uRoadC.value.set(.55, .34, .12); else U.uRoadC.value.set(0, 0, 0);
    // куда светит: на дорогу героя, когда опасно или в руках линза; иначе медленно обводит море
    const p = hero.pos; let to, w1, f; if (S.run && (danger > .01 || lensUp)) { to = new V3(p.x, p.y + .3, p.z - 1.5); w1 = 1.5 + L.distanceTo(p) * .03; f = danger > .01 ? .34 * danger : .13; } else { const a = lampFx && !lampFx.end ? 0 : Math.sin(now / 5200) * .55 + .12, r = 16 + lv * 11; to = new V3(L.x + Math.sin(a) * r, L.y + 1.5 + lv * .4, L.z - Math.cos(a) * r); w1 = 1.3 + lv * .7; f = .035 + lv * .035 + burst * .30; } fx.beam(L, to, .13, w1, c, f);
    const t = now / 1000 % 4.2, bl = Math.exp(-(((t - .5) / .20) ** 2)) + .55 * Math.exp(-(((t - 1.15) / .16) ** 2)), on2 = ended ? 1.1 + .9 * clamp((now - lampFx?.at || 9e9) / 1800, 0, 1) : .10 + bl * .85; if (H.far) fx.flare(H.far, on2 * (lampFx && !lampFx.end ? 1.25 : 1)); }

  /* ---------- кадр ---------- */
  const swap = s => { for (const m of W.solid) m.side = s; };
  function resize(a, b, sc) { cw = a; ch = b; scale = sc; w = Math.max(2, Math.round(a * sc)); h = Math.max(2, Math.round(b * sc)); renderer.setPixelRatio(1); renderer.setSize(w, h, false); post.size(w, h, 4); reRT.setSize(w >> 1, h >> 1); U.uRes.value.set(w, h); cam.aspect = a / b; }
  const auto = opts.auto !== false, fit = () => { const a = canvas.clientWidth || 390, b = canvas.clientHeight || 844; if (Math.abs(a - cw) > .5 || Math.abs(b - ch) > .5 || !w) resize(a, b, Math.min(devicePixelRatio || 1, opts.maxScale || 1.5)); };
  function frame(t) { if (!S) return; if (auto) fit(); const dt = clamp(t - last, 0, 100); if (dt > 0) fps += (1000 / dt - fps) * .05; now = last = t; U.uT.value = (t / 1000) % 3600;
    if (tide) { const q = clamp((t - tide.at) / tide.ms, 0, 1); water = tide.from + (tide.to - tide.from) * (tide.ms > 600 ? ease(q) : q); if (q >= 1) tide = null; }
    if (lampFx && t > lampFx.at + lampFx.ms && !lampFx.end) lampFx = null;
    danger += (dangerTo - danger) * (1 - Math.exp(-dt / 260)); const froz = S.run ? S.run.bell : 0; U.uSoon.value = Math.max(.6, (LOOK.soon - froz) * RULES.rise - RULES.boots[S.up.boots]) * VS;
    U.uWL.value = water; let lift = 0;
    if (wash) { const q = (t - wash.at) / wash.ms; if (q >= 1) { wash = null; post.wash.value = 0; } else { const up = clamp(q / .45, 0, 1); if (!wash.moved) { lift = up * up * .9; U.uWL.value = water + up * up * (.95 + Math.max(0, hero.ground - water)); if (q > .30 && q < .5 && !(Math.floor(t / 60) % 2)) fx.splash(hero.pos.x + (fx.r() - .5) * 1.4, U.uWL.value, hero.pos.z + (fx.r() - .5), 1.2, t); } post.wash.value = clamp((q - .22) / .34, 0, 1) + clamp((q - .62) / .38, 0, 1); if (q > .58 && !wash.moved) { wash.moved = true; hero.teleport(RULES.start, 0); camP = null; land.surf.reset(); } } }
    const surfaceY = U.uWL.value; hero.lift = 0; hero.update(t, surfaceY, W.stand, natural, on); if (lift) { hero.g.position.y = Math.max(hero.g.position.y, surfaceY - .75); }
    light(mode === 'home' || mode === 'lamp' ? 0 : -hero.pos.z); moveCam(dt); lights(); U.uGridZ.value = Math.floor(cam.position.z); const row = -cam.position.z + 14; U.uSurfK.value = land.surf.update(surfaceY, tide ? tide.to : surfaceY, row); lensShow(); fx.update(t); W.farAt(mode === 'final' ? 99 : mode === 'home' ? 0 : -hero.pos.z, Math.round(surfaceY * 20) / 20);
    U.uGhostAt.value.set(hero.pos.x, hero.pos.z, mode === 'run' ? 1 : 0, 0);
    renderer.info.reset(); const kd = U.uKeyD.value, cx = Math.round(camP.x * 4) / 4, cz = Math.round((camP.z - 16) * 4) / 4, cy = camP.y - 6; shCam.position.set(cx + kd.x * 34, cy + kd.y * 34, cz + kd.z * 34); shCam.lookAt(cx, cy, cz); shCam.updateMatrixWorld(); shCam.updateProjectionMatrix(); U.uShM.value.multiplyMatrices(shCam.projectionMatrix, shCam.matrixWorldInverse); W.cull(cam, cz);
    shCam.layers.set(1); scene.overrideMaterial = mShadow; renderer.setRenderTarget(shRT); renderer.clear(); renderer.render(scene, shCam); scene.overrideMaterial = null;
    // отражения: те же предметы, перевёрнутые каждый вокруг своей земли, с той же камеры
    U.uPass.value = 1; swap(T.BackSide); cam.layers.set(2); renderer.setRenderTarget(reRT); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(scene, cam); U.uPass.value = 0; swap(T.FrontSide);
    cam.layers.set(0); renderer.setRenderTarget(post.main); renderer.clear(); renderer.render(scene, cam); post.render(); }
  function lensShow() { if (!lensUp) { if (lensMesh) lensMesh.visible = false; return; } if (!lensMesh) { lensMesh = new T.Group(); for (const p of W.partsOf('lens')) { const m = new T.Mesh(p.geo, p.mat); m.layers.enable(1); m.layers.enable(2); lensMesh.add(m); } lensMesh.scale.setScalar(.52); scene.add(lensMesh); } lensMesh.visible = !hero.hidden; lensMesh.position.set(hero.bagTop.x, hero.bagTop.y + .28 + Math.sin(now / 320) * .02, hero.bagTop.z); lensMesh.rotation.y = hero.yaw + Math.PI + Math.sin(now / 900) * .2; if (now % 700 < 17) fx.sparkle(hero.bagTop.x, hero.bagTop.y + .45, hero.bagTop.z, 1, now, .8); }

  /* ---------- экран и мир ---------- */
  const ray = new T.Raycaster(), v = new V3(), toPx = (x, y, z) => { v.set(x, y, z).project(cam); return { px: (v.x * .5 + .5) * cw, py: (.5 - v.y * .5) * ch }; };
  function project(x, y) { const X = x - 5, Z = -y, i = clamp(Math.round(x), 0, world.W - 1), j = clamp(Math.round(y), 0, world.L - 1), top = W.cellTop(i, j); let yy = top ?? land.height(X, Z), k = v.set(X, yy, Z).applyMatrix4(cam.matrixWorldInverse).z; if (k > -.5) { const z = cam.position.z - 1.2 / Math.cos(camP.p * deg); return toPx(X, yy, Math.min(Z, z)); } return toPx(X, yy, Z); }
  function spot(n) { const H = W.h; if (n === 'hero') return toPx(hero.pos.x, hero.g.position.y + .85, hero.pos.z); if (n === 'lamp') return H.lamp ? toPx(H.lamp.x, H.top, H.lamp.z) : null; if (n === 'porch') return H.porch ? toPx(H.porch.x, H.porch.y + .1, H.porch.z) : null; const g = H.goods && H.goods[n]; return g ? toPx(g.x, g.y + .2, g.z) : null; }
  function pick(px, py) { if (!land) return null; ray.setFromCamera(new T.Vector2(px / cw * 2 - 1, 1 - py / ch * 2), cam); const o = ray.ray.origin, d = ray.ray.direction; if (d.y > -.01) return null; let t = 2; for (let i = 0; i < 90; i++) { const g = o.y + d.y * t - Math.max(land.height(o.x + d.x * t, o.z + d.z * t), U.uWL.value); if (g < .01) break; t += Math.max(.02, g / -d.y * .5); } const X = o.x + d.x * t, Z = o.z + d.z * t; let item = null, b = .8, best = null; for (const it of [...world.items, ...world.lens]) { if (S.taken[it.id]) continue; const q = Math.hypot(it.x - 5 - X, -it.y - Z), s = project(it.x, it.y), e = Math.min(q, Math.hypot(s.px - px, s.py - 10 - py) / 44); if (e < b) { b = e; item = it.id; best = it; } } if (best) return { x: best.x, y: best.y, item }; const x = Math.round(X + 5), y = Math.round(-Z); return x < 0 || x >= world.W || y < 0 || y >= world.L ? null : { x, y, item: null }; }
  function warm() { const m = mode; frame(last || 1); renderer.compile(scene, cam); fx.sparkle(0, -50, 0, 2, last, 1); fx.splash(0, -50, 0, .5, last); fx.beam(new V3(), new V3(0, 0, -5), .1, .2, AMBER, .01); post.wash.value = .5; frame(last || 1); post.wash.value = 0; frame(last || 1); mode = m; }
  if (auto) { fit(); addEventListener('resize', fit); } opts.onProgress && opts.onProgress(1);
  return { setWorld, sync, event, pick, camera, frame, project, spot, warm, resize, trail, print, jump, renderer, U, LOOK, hero, W, cut() { camP = null; belt = -1; }, get land() { return land; }, cam, stats() { return { fps: Math.round(fps), calls: renderer.info.render.calls, tris: renderer.info.render.triangles, scale }; } };
}
