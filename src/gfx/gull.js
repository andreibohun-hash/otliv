// Чайки: сидят у вещей, которые прибила волна, и взлетают, когда герой подходит. Крылья машут на процессоре — птиц мало.
import { T } from './bake.js';
import { Kit, propMaterial } from './props.js';
import { rnd } from './land.js';

const V3 = T.Vector3, clamp = (x, a, b) => x < a ? a : x > b ? b : x, ease = t => t * t * (3 - 2 * t), FLY = 2400, MAX = 3;
const WHITE = [.78, .74, .70], GREY = [.30, .33, .40], DARK = [.05, .05, .06], BEAK = [.80, .36, .06];

// тело клювом вперёд, +Z; ноги отдельно: в полёте поджаты
function bodyGeo() { const k = new Kit(), s = (r, at, sc, c, rot = [0, 0, 0]) => k.add(new T.SphereGeometry(r, 16, 11), c, 0, at, rot, sc);
  s(.10, [0, .20, -.01], [.80, .78, 1.55], WHITE, [-.18, 0, 0]); s(.060, [0, .315, .125], [.92, .98, 1.08], WHITE); s(.052, [0, .262, .095], [.85, 1.25, .95], WHITE, [.45, 0, 0]);
  k.add(new T.ConeGeometry(.017, .085, 8), BEAK, 0, [0, .306, .222], [Math.PI / 2 + .12, 0, 0]); for (const x of [-1, 1]) s(.0095, [x * .046, .328, .160], 1, DARK);
  s(.060, [0, .205, -.185], [.75, .22, 1.45], WHITE, [.12, 0, 0]); s(.036, [0, .205, -.262], [.8, .2, 1.2], DARK, [.12, 0, 0]);
  for (const x of [-1, 1]) { k.add(new T.CylinderGeometry(.007, .007, .13, 6), BEAK, 0, [x * .035, .065, .01]); k.add(new T.SphereGeometry(.024, 8, 5), BEAK, 0, [x * .035, .008, .025], [0, 0, 0], [.8, .25, 1.4]); } return k.geo(); }
// крыло: плоская капля вдоль +X, к концу темнее
function wingGeo() { const k = new Kit(), g = new T.SphereGeometry(1, 18, 9), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = (P.getX(i) + 1) / 2, back = x * x * .05; P.setXYZ(i, x * .46, P.getY(i) * .013 + Math.sin(x * 3) * .022, P.getZ(i) * (.082 * (1 - x * .72)) - back - .01); } g.computeVertexNormals(); k.add(g, GREY); const geo = k.geo(), C = geo.attributes.aCol, Q = geo.attributes.position; for (let i = 0; i < C.count; i++) { const t = clamp((Q.getX(i) - .33) / .05, 0, 1); for (let j = 0; j < 3; j++) C.array[i * 4 + j] = GREY[j] + (DARK[j] - GREY[j]) * t; } return geo; }

export function makeGulls(U, scene, solid) {
  const body = bodyGeo(), wing = wingGeo(), mat = propMaterial(U), matL = propMaterial(U); matL.side = mat.side = T.DoubleSide; const r = rnd(77), list = [];
  for (let i = 0; i < MAX; i++) { const g = new T.Group(), b = new T.Mesh(body, mat), R = new T.Mesh(wing, mat), L = new T.Mesh(wing, matL); L.scale.x = -1; g.add(b, R, L); R.position.set(.05, .235, .03); L.position.set(-.05, .235, .03); for (const m of [b, R, L]) { m.layers.enable(1); m.layers.enable(2); } g.scale.setScalar(1.15); g.visible = false; scene.add(g); list.push({ g, b, R, L, id: null, state: 'off', at: 0, home: new V3(), yaw: 0, ph: r() * 9 }); }
  const wings = (q, up, fold) => { for (const [m, s] of [[q.R, 1], [q.L, -1]]) { m.rotation.set(0, s * fold * 1.45, s * up); } };
  return { list,
    // spots — [{ id, x, y, z }] вещей, у которых сидеть; кто уже улетел от вещи, к ней не возвращается
    seat(spots, gone) { for (const q of list) if (q.state === 'sit' && !spots.some(s => s.id === q.id)) { q.state = 'off'; q.g.visible = false; } for (const s of spots) { if (gone.has(s.id) || list.some(q => q.id === s.id && q.state !== 'off')) continue; const q = list.find(q => q.state === 'off'); if (!q) break; const a = r() * 1.6 - .8; q.id = s.id; q.state = 'sit'; q.home.set(s.x, s.y, s.z); q.yaw = Math.PI * .75 + a; q.g.visible = true; } },
    off() { for (const q of list) { q.state = 'off'; q.g.visible = false; } },
    update(now, hero, gone, puff) { for (const q of list) { if (q.state === 'off') continue; const t = now / 1000 + q.ph;
        if (q.state === 'sit') { if (Math.hypot(hero.x - q.home.x, hero.z - q.home.z) < 2.3) { q.state = 'fly'; q.at = now; gone.add(q.id); q.side = q.home.x > hero.x ? 1 : -1; puff(q.home.x, q.home.y, q.home.z); continue; }
          const hop = t % 5.3, h = hop < .28 ? Math.sin(hop / .28 * Math.PI) * .07 : 0, pk = (t + 2) % 3.7, dip = pk < .7 ? Math.sin(pk / .7 * Math.PI) ** 2 : 0, turn = Math.floor(t / 5.3); q.g.position.set(q.home.x, q.home.y + h, q.home.z); q.g.rotation.set(dip * .75, q.yaw + Math.sin(turn * 2.4) * .8, 0); wings(q, -.12 + (hop < .28 ? .5 : 0), 1); }
        else { const u = (now - q.at) / FLY; if (u >= 1) { q.state = 'off'; q.g.visible = false; continue; } const e = u * u * .5 + u * .5; q.g.position.set(q.home.x + q.side * e * 6.5, q.home.y + e * 5.2 + Math.sin(Math.min(1, u * 5) * Math.PI / 2) * .35, q.home.z - e * 7.5); q.g.rotation.set(-.30 + u * .25, Math.PI - q.side * .75, 0); wings(q, .15 + Math.sin(now / 1000 * 22 * (1 - u * .35)) * .85, 0); } } } };
}
