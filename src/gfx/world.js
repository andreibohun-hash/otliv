// Всё, что стоит на берегу: приметы, находки, камни, водоросли, дом с крыльцом, мостки.
// Одинаковые предметы рисуются пачкой: вблизи — модель целиком, вдали, в тени и в отражении — её упрощённая копия.
// Слои: 0 — основной кадр, 1 — тень, 2 — отражение.
import { LOOK } from './look.js';
import { T } from './bake.js';
import { rnd, shipCells } from './land.js';
import { lod } from './glb.js';
import { Kit, box, propMaterial, rockGeo, weedGeo, stub } from './props.js';
import { roadCells } from '../core.js';

const { VS } = LOOK, V3 = T.Vector3, M4 = T.Matrix4, deg = Math.PI / 180, clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const tone = (c, k) => c.map(v => v * k);
const GHOST = { boat_a: .8, boat_b: 1, house_a: .9, house_b: .9, belltower: .9, steamship: 3.5, whale: 3 }; // полудлина: дальше за героем предмет просвечивает
const LODN = { steamship: 30, whale: 26, belltower: 16, hero: 20, lighthouse_old: 20, lighthouse_new: 20, hut: 16 };

export function makeWorldView(U, models, scene) {
  const mProp = propMaterial(U), mWeed = propMaterial(U, { WEED: '' }), solid = [mProp], geoms = new Map();
  for (const n in models) for (const p of models[n]) { p.mat = propMaterial({ ...U, tMap: { value: p.map }, uBrick: { value: /lighthouse|hut|house/.test(n) ? .85 : /hero/.test(n) ? 0 : .35 }, uGlow: { value: n === 'lantern' ? 2.2 : 0 }, uGhost: { value: GHOST[n] || 0 } }, p.name === 'lamp' ? { MAPPED: '', LAMP: '' } : { MAPPED: '' }); solid.push(p.mat); }
  // части модели с упрощённой копией; нет модели — заглушка
  function partsOf(n) { if (geoms.has(n)) return geoms.get(n); const src = models[n] || [{ name: n, geo: stub(n), mat: mProp, stub: true }]; const out = src.map(p => ({ name: p.name, geo: p.geo, mat: p.mat, low: p.stub ? p.geo : lod(p.geo, p.name === 'lamp' ? 8 : LODN[n] || 9) })); let r = 0, top = 0; for (const p of out) { p.geo.boundingBox || p.geo.computeBoundingBox(); p.geo.boundingSphere || p.geo.computeBoundingSphere(); r = Math.max(r, p.geo.boundingSphere.center.length() + p.geo.boundingSphere.radius); top = Math.max(top, p.geo.boundingBox.max.y); } out.r = r; out.top = top; geoms.set(n, out); return out; }

  const root = new T.Group(); scene.add(root); let pools = new Map(), decor = [], S = null, land = null, world = null, sig = '', roadLen = -1, home = {}, lamp = null, fr = new T.Frustum(), pm = new M4(), sp = new T.Sphere(), lastKey = '';

  // пачка одинаковых предметов
  function pool(name, parts, max, { near = 1, cast = true } = {}) { const P = { name, parts, list: [], near, cast, meshes: [] }; const mk = (geo, mat, layer) => { const m = new T.InstancedMesh(geo, mat, max); m.frustumCulled = false; m.layers.set(layer); m.count = 0; m.visible = false; root.add(m); return m; };
    for (const p of parts) P.meshes.push({ near: mk(p.geo, p.mat, 0), far: p.low === p.geo ? null : mk(p.low, p.mat, 0), shade: cast ? mk(p.low, p.mat, 1) : null, mirror: cast ? mk(p.low, p.mat, 2) : null }); pools.set(name, P); return P; }
  function put(P, x, y, z, ry = 0, s = 1, tilt = [0, 0], id = null) { const q = new T.Quaternion().setFromEuler(new T.Euler(tilt[0], ry, tilt[1], 'YXZ')), sc = Array.isArray(s) ? new V3(...s) : new V3(s, s, s), e = { m: new M4().compose(new V3(x, y, z), q, sc), x, y, z, r: (P.parts.r || 1) * Math.max(sc.x, sc.y, sc.z), id, on: true, ry, s: sc.x }; P.list.push(e); return e; }

  // второй маяк издали стоит на горизонте и правее солнца, а к приходу героя — на своём месте
  let farRow = -1; function farAt(row, wl) { const F = LOOK.far, q = clamp((row - F.rows[0]) / (F.rows[1] - F.rows[0]), 0, 1), t = q * q * (3 - 2 * q), key = t * 1e3 + wl; if (key === farRow || !home.farE) return; farRow = key; lastKey = ''; const [X, Y, s] = F.near.map((v, i) => F.far[i] + (v - F.far[i]) * t), g = Math.max(land.height(F.near[0], -F.near[1]) + .5, wl + .9 - 1.4 * t), k = models.lighthouse_new ? s : s * .97, set = (e, x, y, z, sc) => { const q = new T.Quaternion(), p = new V3(), v = new V3(); e.m.decompose(p, q, v); e.m.compose(new V3(x, y, z), q, new V3(sc, sc, sc)); e.x = x; e.y = y; e.z = z; e.r = 9 * sc; };
    set(home.farE, X, g, -Y, k); for (const [e, a, b, sc, dy] of home.isle || []) set(e, X + a * s, g + dy * s, -Y + b * s, sc * s); home.far.set(X, g + partsOf('lighthouse_new').top * k * .80, -Y); }

  // отбор по кадру: раз в кадр, если камера сдвинулась
  function cull(cam, shZ) { const k = `${cam.position.x.toFixed(2)},${cam.position.y.toFixed(2)},${cam.position.z.toFixed(2)},${cam.rotation.x.toFixed(3)},${sig},${cam.fov.toFixed(1)}`; if (k === lastKey) return; lastKey = k; fr.setFromProjectionMatrix(pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const c = cam.position;
    for (const P of pools.values()) { const n = [0, 0, 0, 0]; for (const e of P.list) { if (!e.on) continue; const d = Math.hypot(e.x - c.x, e.y - c.y, e.z - c.z); if (d > 95 && e.r < 6) continue; sp.center.set(e.x, e.y + e.r * .3, e.z); sp.radius = e.r * 1.1; const seen = fr.intersectsSphere(sp), big = d < 9 + e.r * 9 * P.near;
        for (const g of P.meshes) { if (seen) (big || !g.far ? g.near : g.far).setMatrixAt(big || !g.far ? n[0] : n[1], e.m); } if (seen) { if (big || !P.meshes[0].far) n[0]++; else n[1]++; }
        if (P.cast) { if (Math.abs(e.z - shZ) < 17 + e.r && Math.abs(e.x) < 15 + e.r) { for (const g of P.meshes) g.shade.setMatrixAt(n[2], e.m); n[2]++; } if ((seen || d < 12) && d < 26 + e.r * 14) { for (const g of P.meshes) g.mirror.setMatrixAt(n[3], e.m); n[3]++; } } }
      for (const g of P.meshes) [g.near, g.far, g.shade, g.mirror].forEach((m, i) => { if (!m) return; m.count = n[i]; m.visible = n[i] > 0; if (n[i]) m.instanceMatrix.needsUpdate = true; }); } }

  const cellTop = (x, y) => { const i = y * world.W + x; if (roadAt.has(i)) return Math.max(world.h[i], land.height(x - 5, -y) / VS) * VS + 2 * VS; return deck.has(i) ? world.h[i] * VS : null; }; let roadAt = new Set(), deck = new Set(); // палуба парохода — клетки, где можно стоять
  // высота ног между двумя клетками: по песку — как лежит песок, по палубе и мосткам — по прямой
  function stand(ax, ay, bx, by, t) { const a = cellTop(ax, ay), b = cellTop(bx, by), X = ax + (bx - ax) * t - 5, Z = -(ay + (by - ay) * t); if (a === null && b === null) return land.height(X, Z); const ha = a ?? land.height(ax - 5, -ay), hb = b ?? land.height(bx - 5, -by); return ha + (hb - ha) * t; }

  function build(state, landView) { S = state; land = landView; world = S.world; for (const o of [...root.children]) { root.remove(o); if (o.isInstancedMesh) o.dispose(); } for (const g of decor) g.dispose(); decor = []; pools = new Map(); home = {}; sig = ''; roadLen = -1; lastKey = ''; roadAt = new Set(); deck = new Set([...shipCells(world)].filter(i => !world.solid[i]));
    const r = rnd(world.seed * 77 + 3), stain = land.stain, H = LOOK.home, gh = (X, Z) => land.height(X, Z);
    // приметы: пачка на каждую модель
    for (const m of world.marks) { if (/^rock/.test(m.model) || m.model === 'lighthouse_new') continue; const parts = partsOf(m.model), P = pools.get(m.model) || pool(m.model, parts, 6), X = m.x + (m.w - 1) / 2 - 5, y = m.y + (m.l - 1) / 2; let ry = -m.rot * deg, s = 1, Y = gh(X, -y) - .06, tilt = [0, 0];
      if (m.model === 'steamship') { const real = !!models.steamship, info = real && models.steamship.info || {}, deck = world.h[m.y * world.W + m.x] !== undefined ? deckOf(m) : null; if (real) { const sz = info.size, fp = info.footprint || [4, 7]; s = [fp[0] * 1.06 / sz[0], .62, fp[1] * 1.04 / sz[2]]; const dy = (info.deckY || info.meta?.deckY || 3.9) * s[1]; tilt = [Math.atan(VS), 0]; Y = deck - dy; ry = 0; } else { s = .56; ry = Math.PI / 2; Y = gh(X, -y) - .5; } }
      else if (/^boat/.test(m.model)) { s = 1; tilt = [(r() - .5) * .10, (r() < .5 ? -1 : 1) * (.10 + r() * .12)]; Y -= .10; } else if (/^house/.test(m.model)) { s = .78; Y = low(X, y, 1.1) - .10; } else if (m.model === 'belltower') Y = low(X, y, 1) - .1; else if (m.model === 'whale') Y -= .12;
      put(P, X, Y, -y, ry, s, tilt, m.id); if (!/steam|whale/.test(m.model)) stain(X, y, /boat/.test(m.model) ? 1.0 : 1.5, .45); }
    // второй маяк: на своём каменном островке правее колокольни, виден с первого дня
    { const n = 'lighthouse_new', P = pool(n, partsOf(n), 2); home.farE = put(P, 0, 0, 0, .5, 1, [0, 0], 'far'); home.far = new V3(); farRow = -1; }
    // дом
    const [lx, lz] = H.lamp, gy = Math.max(gh(lx, lz), 5 * VS); { const n = models['lighthouse_' + (S.up.lamp >= 3 ? 'new' : 'old')] ? 'lighthouse_' + (S.up.lamp >= 3 ? 'new' : 'old') : 'lighthouse_old', parts = partsOf(n), P = pools.get(n) || pool(n, parts, 2), k = models[n] ? H.s : H.s * 1.02; put(P, lx, gy + .10, lz, -.55, k, [0, 0], 'home'); const lp = parts.find(p => p.name === 'lamp'); home.lamp = new V3(lx, gy + .10 + (lp ? (lp.geo.boundingBox.min.y + lp.geo.boundingBox.max.y) / 2 : 5.2) * k, lz); home.top = gy + .1 + parts.top * k; }
    { const P = pool('hut', partsOf('hut'), 1), [hx, hz, hr] = H.hut; put(P, hx, 5 * VS + .10, hz, hr, H.s * 1.05, [0, 0], 'hut'); }
    porch(); rocks(r, stain, gh); weeds(r, gh); pebbles(r, gh); sync(S); }
  const deckOf = m => { let s = 0, n = 0; for (let y = m.y; y < m.y + m.l; y++) for (let x = m.x; x < m.x + m.w; x++) { const i = y * world.W + x; if (deck.has(i)) { s += world.h[i] + y; n++; } } const cy = m.y + (m.l - 1) / 2; return (n ? s / n - cy : world.h[m.y * world.W + m.x]) * VS; };
  const low = (X, y, r) => Math.min(...[[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].map(([a, b]) => land.height(X + a, -(y + b))));
  const single = (geo, mat = mProp, order = 0, cast = true) => { geo.computeBoundingSphere(); const m = new T.Mesh(geo, mat); m.layers.set(0); if (cast) { m.layers.enable(1); m.layers.enable(2); } m.renderOrder = order; root.add(m); decor.push(geo); return m; };

  // крыльцо: настил с товаром — сапоги, рюкзак, доски
  function porch() { const p = LOOK.home.porch, k = new Kit(), top = 5 * VS + .13, r = rnd(41), W = p.x1 - p.x0, n = Math.round(W / .19); for (let i = 0; i < n; i++) k.add(box(.172, .045, p.z1 - p.z0 + (r() - .5) * .08, .012), tone([.36, .215, .115], .80 + r() * .36), 4, [p.x0 + (i + .5) * W / n, top - .022 + (r() - .5) * .008, (p.z0 + p.z1) / 2 + (r() - .5) * .03]);
    for (const z of [p.z0 + .1, p.z1 - .1]) k.add(box(W, .07, .08, .015), [.22, .13, .075], 4, [(p.x0 + p.x1) / 2, top - .08, z]); for (const [x, z] of [[p.x0 + .08, p.z1 - .04], [p.x1 - .06, p.z1 - .04], [p.x1 - .06, p.z0 + .06], [(p.x0 + p.x1) / 2, p.z1 - .04]]) { const g = land.height(x, z); k.add(box(.095, top + .42 - g + .3, .095, .02), [.27, .165, .09], 4, [x, (top + .42 + g - .3) / 2, z]); k.add(box(.125, .04, .125, .015), [.33, .20, .11], 4, [x, top + .43, z]); }
    single(k.geo()); home.porch = new V3((p.x0 + p.x1) / 2, top, (p.z0 + p.z1) / 2); home.goods = {}; const G = LOOK.home.goods; for (const n in G) home.goods[n] = new V3(G[n][0], top, G[n][1]);
    // сапоги
    const b = new Kit(), boot = [.050, .050, .046], sole = [.16, .115, .06]; for (const s of [-1, 1]) { const a = s * .17, x = s * .125, at = (px, py, pz) => [x + Math.cos(a) * px + Math.sin(a) * pz, py, -Math.sin(a) * px + Math.cos(a) * pz]; b.add(new T.CylinderGeometry(.082, .070, .25, 14), boot, 0, at(0, .20, -.03), [0, a, 0]); b.add(new T.TorusGeometry(.080, .014, 6, 16), sole, 0, at(0, .322, -.03), [Math.PI / 2, 0, 0]); b.add(new T.SphereGeometry(.082, 14, 9), boot, 0, at(0, .075, .055), [0, a, 0], [.92, .80, 1.42]); b.add(box(.155, .032, .29, .012), sole, 0, at(0, .018, .03), [0, a, 0]); }
    const g = b.geo(), mb = single(g); mb.position.copy(home.goods.boots); mb.rotation.y = .25; home.boots = mb;
    // рюкзак — тот же, что на герое; доски — та же находка
    const pack = models.hero && models.hero.find(q => q.name === 'backpack'); if (pack) { const gg = new T.BufferGeometry(); for (const a of ['position', 'normal', 'uv']) gg.setAttribute(a, pack.geo.attributes[a]); gg.setIndex(pack.geo.index); gg.computeBoundingBox(); const q = gg.boundingBox, m = single(gg, pack.mat); m.scale.setScalar(.78); m.rotation.set(-.12, Math.PI + .35, 0); m.position.copy(home.goods.bag); m.position.y -= q.min.y * .78 - .02; m.position.z -= .05; home.bag = m; decor.pop(); }
    const wood = new Kit(); for (let i = 0; i < 7; i++) wood.add(box(.74 + r() * .1, .045, .13, .012), tone([.40, .25, .135], .8 + r() * .4), 4, [(r() - .5) * .05, .03 + (i / 3 | 0) * .05, (i % 3 - 1) * .14 + (r() - .5) * .02], [0, (r() - .5) * .12, 0]); wood.add(new T.TorusGeometry(.17, .013, 6, 18), [.42, .33, .20], 0, [.12, .09, 0], [0, Math.PI / 2, 0], [1.25, .62, 1]); const mw = single(wood.geo()); mw.position.copy(home.goods.road); mw.rotation.y = .3; home.road = mw; }

  function rocks(r, stain, gh) { const names = ['rock_a', 'rock_b', 'rock_c'], real = names.every(n => models[n]), P = names.map(n => pool(n, real ? partsOf(n) : [{ name: n, geo: rockGeo(n.charCodeAt(5) * 7, .7, 5), low: rockGeo(n.charCodeAt(5) * 7, .7, 2), mat: mProp }], 90, { near: .55 })); if (!real) P.forEach(p => { p.parts.r = 1.05; }); const k = real ? .92 : .62;
    const face = i => real ? (r() - .5) * (i === 2 ? .7 : 1.3) : r() * 6.28; // модели камней сделаны лицом вперёд: сзади пусто
    const rock = (X, Z, s, sink = .16, Y = null) => { const i = r() * 3 | 0, p = P[i]; put(p, X, (Y ?? gh(X, Z)) - s * sink, Z, face(i), [s * k, s * k * (.85 + r() * .3), s * k * (.85 + r() * .3)], [(r() - .5) * .18, (r() - .5) * .18]); stain(X, -Z, s * .85, .50); };
    for (const m of world.marks) if (/^rock/.test(m.model)) { const p = pools.get(m.model); put(p, m.x - 5, gh(m.x - 5, -m.y) - .12, -m.y, face(+(m.model === 'rock_c') * 2), real ? .78 : .66); stain(m.x - 5, m.y, .8, .5); }
    // площадка маяка: камни держат край, на дорогу не лезут
    const [lx, lz] = LOOK.home.lamp; for (const [a, b, s, y] of [[-1.35, -.5, .85, -.1], [-1.5, .75, 1.05, -.2], [-.55, 1.35, .95, -.25], [.55, 1.75, .80, -.3], [-2.3, .1, .8, -.35], [-2.2, 1.7, 1.1, -.6], [-1.0, 2.6, 1.15, -.65], [.45, 2.9, 1.05, -.75], [1.7, 2.55, .95, -.55], [2.9, 2.2, .85, -.45], [4.1, 1.9, .80, -.5], [5.2, 1.6, .62, -.55], [-3.4, 1.0, .9, -.8], [6.2, .9, .75, -.75], [5.9, 2.7, .85, -1.0], [3.4, 3.4, 1.1, -1.05], [1.4, 4.0, 1.2, -1.2], [-.6, 4.0, 1.2, -1.2]]) rock(lx + a, lz + b, s, .05, Math.max(gh(lx + a, lz + b) + .10, 5 * VS + y));
    for (const [X, Z, s] of [[5.7, -.2, .42], [5.35, .75, .6], [-5.6, -.4, .5], [-5.2, .55, .75], [4.55, 1.45, .32], [-6.4, -1.6, .8], [6.7, -1.3, .75]]) rock(X, Z, s);
    // по бокам берега — за пределами клеток, где не ходят; дальше к морю реже и крупнее
    for (let i = 0; i < 64; i++) { const sd = i & 1 ? 1 : -1, Y = 1.5 + r() * (world.L + 6), X = sd * (6.3 + r() ** 1.5 * 8.5), s = .32 + r() ** 2 * 1.15; rock(X, -Y, s); if (r() < .5) rock(X + (r() - .5) * 2.2 * s + sd * .6, -Y + .5 * s + r() * .6, s * (.35 + r() * .25)); }
    home.isle = []; for (let i = 0; i < 11; i++) { const a = i * .57 + r() * .3, d = .9 + r() * 1.5, p = P[i % 3]; home.isle.push([put(p, 0, 0, 0, face(i % 3), 1), Math.cos(a) * d * 1.5, Math.sin(a) * d, (.9 + r() * .8) * k, -.35 - r() * .45]); } // островок второго маяка
    // плоские камешки на дне луж: ниже колена, ходить не мешают
    for (let i = 0, n = 0; i < 600 && n < 30; i++) { const X = -5.4 + r() * 10.8, Y = 2 + r() * (world.L - 6), y0 = gh(X, -Y); if (y0 / VS + Y > -1.6) continue; n++; const s = .13 + r() ** 2 * .24; put(P[2], X, y0 - s * .10, -Y, face(2), [s, s * .55, s * .85]); } }

  function weeds(r, gh) { const P = pool('weed', [0, 1].map(i => ({ name: 'weed', geo: weedGeo(5 + i * 9, 7), low: null, mat: mWeed })).slice(0, 1), 120, { cast: false }), at = []; P.parts.r = 1; P.meshes[0].near.renderOrder = 3; P.meshes[0].far && root.remove(P.meshes[0].far); P.meshes[0].far = null; const [lx, lz] = LOOK.home.lamp;
    for (let i = 0; i < 3000 && at.length < 110; i++) { const X = -9 + r() * 18, Y = -3 + r() * (world.L + 3), y0 = gh(X, -Y), rel = y0 / VS + Math.max(Y, 0), near = Math.min(...[[.9, 0], [-.9, 0], [0, .9], [0, -.9]].map(([a, b]) => gh(X + a, -Y - b))); if (rel > -1.1 || y0 > near + .10 || Math.abs(X - lx) + Math.abs(Y + lz) < 1.5 || at.some(([a, b]) => Math.hypot(a - X, b - Y) < 1.35)) continue; at.push([X, Y]); const s = .62 + r() * .42; put(P, X, y0 - .02, -Y, (r() - .5) * 1.4 + (X > 0 ? -.8 : .8), s); } }

  // галька горстями: даёт песку масштаб
  function pebbles(r, gh) { const g = rockGeo(71, .62, 0), P = pool('pebble', [{ name: 'p', geo: g, low: g, mat: mProp }], 700, { cast: false }); P.parts.r = .1; for (let c = 0; c < 90; c++) { const X = -6.5 + r() * 13, Y = -1.5 + r() * (world.L + 2), n = 3 + r() * 7 | 0; for (let i = 0; i < n; i++) { const a = r() * 6.28, d = r() ** .7 * (.25 + n * .045), x = X + Math.cos(a) * d * 1.5, y = Y + Math.sin(a) * d, s = .020 + r() ** 3 * .062; put(P, x, gh(x, -y) + s * .12, -y, a * 3, [s, s * .75, s * .85]); } } }

  // мостки: доски поперёк, кол на каждой клетке; сходни к палубе парохода
  function road() { const lv = S.up.road; if (lv === roadLen) return; roadLen = lv; const cells = roadCells(S); roadAt = new Set(cells); if (home.walk) { root.remove(home.walk); home.walk.geometry.dispose(); } home.walk = null; const k = new Kit(), r = rnd(91), W = world.W, col = () => tone([.37, .225, .12], .74 + r() * .5);
    const run = (A, B, wide, step = .20) => { const d = B.clone().sub(A), L = d.length(), n = Math.max(1, Math.round(L / step)), yaw = Math.atan2(d.x, d.z), pit = -Math.asin(d.y / L); for (let i = 0; i < n; i++) { const p = A.clone().addScaledVector(d, (i + .5) / n); k.add(box(wide * (.94 + r() * .1), .042, L / n * .90, .010), col(), 4, [p.x, p.y - .022 + (r() - .5) * .010, p.z], [pit, yaw + (r() - .5) * .05, 0]); } for (const s of [-1, 1]) { const o = new V3(Math.cos(yaw) * s * wide * .36, -.062, -Math.sin(yaw) * s * wide * .36), c = A.clone().add(B).multiplyScalar(.5).add(o); k.add(box(.05, .045, L + .06, .01), [.18, .11, .06], 4, [c.x, c.y, c.z], [pit, yaw, 0]); } };
    let prev = new V3(0, 5 * VS + .04, -.25); for (const i of cells) { const x = i % W, y = i / W | 0, P = new V3(x - 5, cellTop(x, y), -y); run(prev, P, .74); for (const s of [-1, 1]) { const g = land.height(P.x + s * .36, P.z); k.add(new T.CylinderGeometry(.036, .042, P.y - g + .42 + r() * .10, 7), [.21, .135, .08], 4, [P.x + s * .38, (P.y + .12 + g - .3) / 2, P.z + (r() - .5) * .1], [(r() - .5) * .08, 0, (r() - .5) * .08]); } prev = P; }
    for (const m of world.marks) if (m.model === 'steamship') for (let y = m.y; y < m.y + m.l; y++) for (let x = m.x; x < m.x + m.w; x++) { const i = y * W + x; if (!deck.has(i)) continue; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy, j = Y * W + X; if (X < 0 || X >= W || world.solid[j] || deck.has(j)) continue; const a = new V3(x - 5 + dx * .42, world.h[i] * VS + .01, -(y + dy * .42)), b = new V3(X - 5 + dx * .30, land.height(X - 5, -Y) + .03, -(Y + dy * .30)); run(b, a, .62, .17); } } // сходни в проломе борта
    if (!k.p.length) return; home.walk = single(k.geo()); home.walk.frustumCulled = false; }

  // находки: лежат, пока не подняты; смытые переезжают
  // находки не выше колена героя, кроме сундука и фонаря
  const SIZE = { shell: .50, planks: .60, net: .56, lantern: .64, crate: .62, anchor: .64, chest: .64, lens: .66 }, TYPES = ['shell', 'planks', 'net', 'lantern', 'crate', 'anchor', 'chest', 'lens'], hide = new Set();
  function sync(state) { S = state; road(); const list = [...world.items, ...world.lens.map(l => ({ ...l, type: 'lens' }))].filter(o => !S.taken[o.id] && !hide.has(o.id)), k = list.map(o => o.id + o.x + ',' + o.y).join('|') + S.up.road; if (k === sig) return; sig = k; for (const t of TYPES) { const P = pools.get(t) || pool(t, partsOf(t), 70); P.list.length = 0; }
    for (const o of list) { const a = [...o.id].reduce((s, c) => s * 31 + c.charCodeAt(0) | 0, 7) >>> 0, f = a % 1000 / 1000, X = o.x - 5, top = cellTop(o.x, o.y), g = top ?? land.height(X, -o.y), n = land.height(X + .3, -o.y) - land.height(X - .3, -o.y); put(pools.get(o.type), X, g - (top === null ? .035 : 0), -o.y, o.type === 'lens' ? f * .5 - .25 : o.type === 'crate' || o.type === 'chest' ? f * 1.4 - .7 : f * 6.28, SIZE[o.type] || .66, [top === null ? (f - .5) * .16 : 0, top === null ? clamp(-n * .9, -.25, .25) : 0], o.id); } home.sig = sig; }
  const itemAt = id => { for (const t of TYPES) { const e = pools.get(t)?.list.find(o => o.id === id); if (e) return { ...e, type: t }; } return null; };

  return { build, sync, cull, farAt, stand, solid, partsOf, itemAt, mWeed, home, get h() { return home; }, get pools() { return pools; }, hide(id, v) { v ? hide.add(id) : hide.delete(id); sync(S); }, cellTop: (x, y) => cellTop(x, y) };
}
