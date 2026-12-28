// Герой: путь по клеткам, клипы по пройденному расстоянию (ноги не скользят), следы, брызги, рюкзак и сапоги по уровню.
import { LOOK } from './look.js';
import { T } from './bake.js';
import { propMaterial } from './props.js';

const BIG = 1.5; // герой крупнее клетки: камера сверху, его нужно видеть первым
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, V3 = T.Vector3, TAU = Math.PI * 2;
// метров за полный цикл при скорости v. Стопа в клипе проходит за опору 0,5 м за 0,42 цикла; SWING добавляет размах бедра, чтобы шаг был длиннее без скольжения
const STRIDE = { walk: v => .62 + .14 * v, run: v => .98 + .11 * v, wade: v => .72 + .10 * v }, SWING = { walk: .10, run: .20, wade: .08 };
const BOOTS = [[.20, .19, .18, .0], [.115, .17, .075, .30], [.30, .085, .055, .36], [.085, .10, .16, .44]]; // цвет и высота сапог по уровню; 0 — как в модели

export function makeHero(U, models, scene, solid) {
  const g = new T.Group(); scene.add(g); const parts = models.hero, rig = parts && parts.rig, uBoot = { value: new T.Vector4(0, 0, 0, 0) }, uWet = { value: 0 }; const legs = [], qa = new T.Quaternion(), qb = new T.Quaternion(), qg = new T.Quaternion(), ax0 = new V3(1, 0, 0); let mixer = null, act = {}, bag = null, meshes = [];
  if (rig) { const skel = new T.Skeleton(rig.bones, rig.inverses); g.add(rig.root); g.updateMatrixWorld(true);
    for (const p of parts) { const mat = propMaterial({ ...U, tMap: { value: p.map }, uBrick: { value: 0 }, uGlow: { value: 0 }, uBoot, uWet }, { MAPPED: '', HERO: '' }); solid.push(mat); const m = new T.SkinnedMesh(p.geo, mat); m.bind(skel, new T.Matrix4()); m.frustumCulled = false; for (const l of [1, 2]) m.layers.enable(l); g.add(m); meshes.push(m); if (p.grow.length) bag = { m, base: p.geo.attributes.position.array.slice(), n0: p.geo.attributes.normal.array.slice(), d: p.grow[0], w: -1 }; }
    rig.bones.forEach(b => { if (/LeftUpLeg$/.test(b.name)) legs[0] = b; if (/RightUpLeg$/.test(b.name)) legs[1] = b; }); mixer = new T.AnimationMixer(g); const upper = c => new T.AnimationClip(c.name + 'Up', c.duration, c.tracks.filter(t => /Spine|Arm|Head/.test(t.name)));
    for (const n in parts.clips) { const c = parts.clips[n]; act[n] = mixer.clipAction(c); if (n === 'pick' || n === 'look') act[n + 'Up'] = mixer.clipAction(upper(c)); } for (const n in act) { act[n].play(); act[n].setEffectiveWeight(n === 'idle' ? 1 : 0); act[n].paused = false; }
  } else { const src = parts || null; for (const p of src || [{ geo: null }]) if (p.geo) { const m = new T.Mesh(p.geo, p.mat); for (const l of [1, 2]) m.layers.enable(l); g.add(m); } }

  const H = { g, x: 5, y: 0, pos: new V3(), yaw: Math.PI, moving: false, speed: 0, wade: false, seg: null, phase: 0, foot: 0, hidden: false, bump: null, one: null, lift: 0, ground: 0, bagTop: new V3() }, w = { idle: 1, walk: 0, run: 0, wade: 0 }; let sx = 5, sy = 0, yawTo = Math.PI, last = 0, popAt = -1e9;
  H.teleport = (x, y) => { H.seg = null; H.x = sx = x; H.y = sy = y; H.moving = false; H.speed = 0; H.one = null; H.bump = null; yawTo = H.yaw = Math.PI; for (const k in w) w[k] = k === 'idle' ? 1 : 0; };
  H.go = (x, y, at, ms, o = {}) => { const s = H.seg, x0 = s ? s.x1 : H.x, y0 = s ? s.y1 : H.y; if (x0 === x && y0 === y) return; H.seg = { x0, y0, x1: x, y1: y, at, ms: Math.max(1, ms), wade: !!o.wade, road: !!o.road }; yawTo = Math.atan2(x - x0, -(y - y0)); };
  // свободный бег: каждый кадр место, высота ног и скорость; jump — перенесли, а не пришёл
  H.drive = (x, y, g, vx, vy, jump) => { const v = Math.hypot(vx, vy); H.free = { x, y, g, v }; if (jump) { sx = x; sy = y; H.speed = 0; } if (v > .25) yawTo = Math.atan2(vx, -vy); else if (jump && (vx || vy)) yawTo = H.yaw = Math.atan2(vx, -vy); };
  H.target = () => H.seg ? [H.seg.x1, H.seg.y1] : [H.x, H.y];
  H.play = (name, at, ms) => { H.one = { name, at, ms: ms || (parts?.clips?.[name]?.duration || .8) * 1000 }; };
  H.pop = at => { popAt = at; };
  H.block = (dx, dy, at) => { H.bump = { dx, dy, at }; if (dx || dy) yawTo = Math.atan2(dx, -dy); };
  H.gear = (up, fill) => { const c = BOOTS[clamp(up.boots, 0, 3)]; uBoot.value.set(...c); if (bag) { const k = clamp(up.bag * .21 + fill * .16, 0, 1); if (Math.abs(k - bag.w) > .004) { bag.w = k; const P = bag.m.geometry.attributes.position, N = bag.m.geometry.attributes.normal; for (let i = 0; i < P.array.length; i++) P.array[i] = bag.base[i] + bag.d.position[i] * k; P.needsUpdate = true; if (bag.d.normal) { for (let i = 0; i < N.array.length; i++) N.array[i] = bag.n0[i] + bag.d.normal[i] * k; N.needsUpdate = true; } } } };

  // on: { print(X, Z, yaw, side), splash(X, Y, Z, power), puff(X, Y, Z) }; stand(x0, y0, x1, y1, t) — высота ног
  H.update = (now, wl, stand, natural, on) => { const dt = clamp(now - last, 0, 100); last = now; const s = H.seg; let tx = H.x, ty = H.y, q = 1, ax = H.x, ay = H.y, bx = H.x, by = H.y;
    if (s) { q = clamp((now - s.at) / s.ms, 0, 1); tx = s.x0 + (s.x1 - s.x0) * q; ty = s.y0 + (s.y1 - s.y0) * q; ax = s.x0; ay = s.y0; bx = s.x1; by = s.y1; H.wade = s.wade; H.road = s.road; if (now > s.at + s.ms + 70) { H.seg = null; H.x = s.x1; H.y = s.y1; } }
    const fr = H.free; if (fr) { tx = ax = bx = fr.x; ty = ay = by = fr.y; H.wade = false; } H.moving = fr ? fr.v > .25 : !!H.seg; const px = sx, py = sy, e = fr ? 1 : 1 - Math.exp(-dt / 55); sx += (tx - sx) * e; sy += (ty - sy) * e; if (!H.seg && Math.hypot(tx - sx, ty - sy) < .002) { sx = tx; sy = ty; } const moved = Math.hypot(sx - px, sy - py), v = fr ? fr.v : s ? Math.hypot(s.x1 - s.x0, s.y1 - s.y0) / s.ms * 1000 : 0; H.speed += ((H.moving ? v : 0) - H.speed) * (1 - Math.exp(-dt / 80));
    let bx2 = 0, by2 = 0; if (H.bump) { const u = (now - H.bump.at) / 260; if (u >= 1 || u < 0) H.bump = u < 0 ? H.bump : null; else { const b = Math.sin(u * Math.PI) * .20; bx2 = H.bump.dx * b; by2 = H.bump.dy * b; } }
    const Lx = bx - ax, Ly = by - ay, LL = Lx * Lx + Ly * Ly, u = LL ? clamp(((sx - ax) * Lx + (sy - ay) * Ly) / LL, 0, 1) : 0, gy = fr ? fr.g : LL ? stand(ax, ay, bx, by, u) : stand(tx, ty, tx, ty, 0); H.ground = gy; H.off = LL ? 0 : 0; const X = sx - 5 + bx2, Z = -(sy + by2); H.pos.set(X, gy, Z);
    let da = (yawTo - H.yaw) % TAU; if (da > Math.PI) da -= TAU; if (da < -Math.PI) da += TAU; H.yaw += da * (1 - Math.exp(-dt / 75)); g.position.set(X, gy + H.lift, Z); g.rotation.set(0, H.yaw, 0); g.visible = !H.hidden;
    const depth = wl - gy, kind = !H.moving ? 'idle' : H.wade || depth > .06 ? 'wade' : H.speed > 2.1 ? 'run' : 'walk'; uWet.value = Math.max(0, depth);
    for (const k in w) w[k] += ((k === kind ? 1 : 0) - w[k]) * (1 - Math.exp(-dt / (kind === 'idle' ? 95 : 65)));
    if (moved > 0 && kind !== 'idle') { const b = H.phase; H.phase = (H.phase + moved / BIG / STRIDE[kind](H.speed / BIG)) % 1; for (const [f, side] of [[.02, 1], [.52, -1]]) if (b < f && H.phase >= f || b > H.phase && (b < f || H.phase >= f)) step(side); }
    function step(side) { const X1 = X - Math.cos(H.yaw) * side * .11, Z1 = Z + Math.sin(H.yaw) * side * .11; if (depth > .02) on.splash(X1, wl, Z1, clamp(.35 + depth * 1.6 + H.speed * .06, .3, 1.2)); else if (Math.abs(gy - natural(X, Z)) < .03) { const pool = on.pool(X1, Z1); if (pool > .02) on.splash(X1, gy + pool, Z1, .35); else { on.print(X1, Z1, H.yaw, side); if (H.speed > 3) on.puff(X1, gy, Z1); } } }
    if (mixer) { let one = 0; if (H.one) { const o = H.one, t = now - o.at; if (t > o.ms) H.one = null; else if (t >= 0) { const f = Math.min(1, t / 90, (o.ms - t) / 150), full = !H.moving && o.name !== 'none' || o.name === 'swept' || o.name === 'wave', nm = full ? o.name : act[o.name + 'Up'] ? o.name + 'Up' : o.name; one = clamp(f, 0, 1); for (const n of [o.name, o.name + 'Up']) if (act[n]) { act[n].time = clamp(t / o.ms, 0, .999) * act[n].getClip().duration; act[n].setEffectiveWeight(n === nm ? full ? one : one * 7 : 0); } H.full = full; } }
      if (!H.one) for (const n of ['pick', 'pickUp', 'look', 'lookUp', 'wave', 'swept']) act[n]?.setEffectiveWeight(0); const rest = H.one && H.full ? 1 - one : 1; for (const k in w) if (act[k]) { act[k].setEffectiveWeight(Math.max(w[k], k === 'idle' ? .001 : 0) * rest); act[k].time = (k === 'idle' ? now / 1000 / act[k].getClip().duration % 1 : H.phase) * act[k].getClip().duration; } mixer.update(0); const sw = (w.run * SWING.run + w.walk * SWING.walk + w.wade * SWING.wade) * rest; if (sw > .002 && legs[1]) { g.updateWorldMatrix(false, true); g.getWorldQuaternion(qg); for (const [i, s] of [[0, 1], [1, -1]]) { const b = legs[i], a = -s * sw * Math.cos((H.phase - .25) * TAU); b.parent.getWorldQuaternion(qa); qb.setFromAxisAngle(ax0, a); qa.invert().multiply(qg); b.quaternion.premultiply(qa.clone().multiply(qb).multiply(qa.invert())); } } }
    const pk = (now - popAt) / 260, sc = pk > 0 && pk < 1 ? 1 + Math.sin(pk * Math.PI) * .08 : 1; g.scale.set(BIG / Math.sqrt(sc), BIG * sc, BIG / Math.sqrt(sc)); H.bagTop.set(X - Math.sin(H.yaw) * .30 * BIG, gy + BIG, Z - Math.cos(H.yaw) * .30 * BIG); };
  return H; }
