/* =====================================================================
   Отлив — правила. Без графики и DOM: одно и то же ядро у игры, ботов и проверок.
   Море дышит само: отлив → низкая вода → прилив → ночь. Герой бегает по дну, носит найденное в маяк и там мастерит.
   Берег (рельеф, приметы, находки) строит shore.js. Длины — клетки (метр), высоты — ступени, время — секунды.
   ===================================================================== */
import { CFG as LAND, DIRS, crest, makeWorld, mulberry32, roadCells } from './shore.js';
export { DIRS, crest, mulberry32, roadCells };

export const SEA = {
  // Море. По уровню маяка: до какого ряда уходит вода и сколько длится каждая часть.
  reach: [14.5, 22, 34, 46, 59.5],
  ebb: [13, 14, 16, 18, 20], low: [27, 30, 34, 40, 46], flood: [21, 24, 28, 33, 40], high: 16,
  rim: 0.55,                          // ряд, до которого вода доходит ночью: у порога маяка всегда сухо
  start: 5,                           // первый отлив застаём на ходу: ждать не надо
  // Герой
  speed: 3.9, road: 1.3, load: 0.26,  // клеток в секунду; по мосткам быстрее; полный рюкзак тормозит
  bootSpeed: 0.05,                    // прибавка скорости за уровень сапог
  wet: 7, slow: 0.52,                 // на такой глубине вода тормозит сильнее всего — до slow
  size: 0.27,                         // радиус тела
  boots: [1.6, 3.4, 6, 10],           // глубина, где ещё держишься на ногах
  breath: [4.2, 5, 6, 7],             // секунд, пока течение не собьёт
  rest: 1.7,                          // во сколько раз быстрее силы возвращаются
  bag: [4, 6, 9, 12, 16],
  // Находки: что даёт и сколько секунд поднимать
  grab: 0.86,
  loot: { planks: { wood: 1 }, crate: { wood: 3 }, net: { cloth: 1 }, lantern: { iron: 1 }, anchor: { iron: 2 }, chest: { wood: 2, cloth: 2, iron: 2 } },
  lift: { planks: 0.15, net: 0.25, lantern: 0.25, crate: 0.8, anchor: 1.1, chest: 1.4, lens: 0.7 },
  // Мастерская: чего стоит каждая ступень
  cost: {
    bag: [{ cloth: 2, wood: 1 }, { cloth: 4, wood: 3 }, { cloth: 7, wood: 5, iron: 3 }, { cloth: 10, wood: 8, iron: 6 }],
    boots: [{ cloth: 2, iron: 1 }, { cloth: 4, iron: 3 }, { cloth: 7, iron: 5 }],
    road: [{ wood: 4 }, { wood: 7, iron: 2 }, { wood: 11, iron: 4 }, { wood: 15, iron: 7 }],
    lamp: [{ wood: 3, iron: 1 }, { wood: 7, iron: 4, cloth: 2 }, { wood: 11, iron: 7, cloth: 5 }, { wood: 14, iron: 9, cloth: 7 }],
  },
  fresh: [11, 15, 18, 21, 24], freshMax: 10, near: 0.38, rich: [.10, .24, .34, .44, .5], // каждое утро море приносит вещи к дальней воде: ближе near — пусто
  keep: 0.5, drift: 0.62,             // смыло: половина добычи остаётся, остальное прибивает ближе
  toll: 10,                           // колокольня держит прилив столько секунд
  // Дом
  yard: { x0: -0.3, x1: 10.3, y0: -2.4, tower: [0, -0.9, 1.3], door: [1.12, -2.1], gate: [2, -1] }, // gate — клетка перед дверью: сюда ведут все дороги
  room: { x: 2.35, y0: -1.75, y1: 1.75, exit: 0.62, spots: { bench: [-1.45, 0.95], lamp: [0, 1.5], bed: [1.55, 0.35] }, near: 1.12 },
};
export const KINDS = ['wood', 'cloth', 'iron'];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, ease = t => t * t * (3 - 2 * t);

/* ---------- партия ---------- */
export function newGame(seed = 1) {
  const S = { v: 3, seed, day: 1, time: SEA.start, open: SEA.reach[0], up: { lamp: 0, boots: 0, bag: 0, road: 0 }, stock: { wood: 0, cloth: 0, iron: 0 }, world: shore(seed), taken: {}, bag: [], lens: null, lensHome: false,
    hero: { x: 3.4, y: -.8, vx: 0, vy: .01 }, room: false, breath: 1, hold: null, hush: 0, rang: -1, held: 0, warned: false, done: false, spot: null, stats: { swept: 0, steps: 0 } };
  restock(S); return S;
}
// Ракушки в этой игре ни на что не идут: вместо них доски и сети.
function shore(seed) { const w = makeWorld(seed); w.items.forEach((o, i) => { if (o.type === 'shell') o.type = i % 2 ? 'net' : 'planks'; });
  // линза должна стоять там, куда в свой отлив дойдёшь посуху: иногда генератор ставит её на шаг в сторону
  w.lens.forEach((o, k) => { const R = reachable({ world: w, up: { lamp: k, boots: 0, road: 0 } }); if (R[o.y * w.W + o.x]) return; let b = null, bd = 9; for (let y = o.y - 3; y <= o.y + 3; y++) for (let x = 0; x < w.W; x++) { const d = Math.hypot(x - o.x, y - o.y); if (d < bd && R[y * w.W + x] && !w.items.some(i => i.x === x && i.y === y)) { bd = d; b = [x, y]; } } if (b) [o.x, o.y] = b; }); return w; }

/* ---------- море ---------- */
export function phase(S) { const k = S.up.lamp, D = [SEA.ebb[k], SEA.low[k], SEA.flood[k], SEA.high]; let t = S.time; for (let i = 0; i < 4; i++) { if (t < D[i] || i === 3) return { name: ['ebb', 'low', 'flood', 'high'][i], i, k: clamp(t / D[i], 0, 1), left: D[i] - t }; t -= D[i]; } }
export const cycle = S => SEA.ebb[S.up.lamp] + SEA.low[S.up.lamp] + SEA.flood[S.up.lamp] + SEA.high;
// ряд, где сейчас кромка воды на гребне
export function edgeAt(S, time = S.time) { const p = phase({ ...S, time }), R = S.open, a = SEA.rim; return p.name === 'ebb' ? a + (R - a) * ease(p.k) : p.name === 'low' ? R : p.name === 'flood' ? R + (a - R) * (p.k * .7 + ease(p.k) * .3) : a; }
export const edge = S => edgeAt(S);
export const waterOf = S => crest(edge(S));
// через сколько секунд вода дойдёт до ряда y; Infinity — сегодня уже не дойдёт
export function comesIn(S, y) { const k = S.up.lamp, from = SEA.ebb[k] + SEA.low[k], end = from + SEA.flood[k]; if (S.time >= end) return 0; if (y <= SEA.rim) return Infinity; let a = Math.max(S.time, from), b = end; if (edgeAt(S, a) <= y) return a - S.time; for (let i = 0; i < 18; i++) { const m = (a + b) / 2; if (edgeAt(S, m) > y) a = m; else b = m; } return b - S.time; }

const roads = new WeakMap();
const roadSet = S => { let m = roads.get(S.world); if (!m || m.k !== S.up.road) roads.set(S.world, m = { k: S.up.road, s: new Set(roadCells(S)) }); return m.s; };
export const onRoad = (S, x, y) => y >= .5 && roadSet(S).has(Math.round(y) * S.world.W + Math.round(x));
// высота дна под ногами: между клетками — плавно
export function floor(S, x, y) { const w = S.world, W = w.W; if (y <= 0) return LAND.shore; const X = clamp(x, 0, W - 1), Y = Math.min(y, w.L - 1), x0 = Math.min(W - 2, X | 0), y0 = Math.min(w.L - 2, Y | 0), u = X - x0, v = Y - y0, h = (a, b) => b < 1 ? LAND.shore : Math.min(w.h[b * W + a], crest(b) + 10.5);
  const g = (h(x0, y0) * (1 - u) + h(x0 + 1, y0) * u) * (1 - v) + (h(x0, y0 + 1) * (1 - u) + h(x0 + 1, y0 + 1) * u) * v; return onRoad(S, x, y) ? Math.max(g, w.h[Math.round(y) * W + Math.round(x)] + LAND.roadUp) : g; }
export const depth = (S, x, y) => S.room ? -99 : waterOf(S) - floor(S, x, y);

/* ---------- один шаг времени ---------- */
export function tick(S, dt, mx = 0, my = 0) {
  const ev = []; if (S.done) return ev; clock(S, dt, ev); const h = S.hero, m = Math.hypot(mx, my); if (m > 1) { mx /= m; my /= m; }
  if (S.room) { walkRoom(S, dt, mx, my, ev); S.breath = Math.min(1, S.breath + dt); return ev; }
  const d = depth(S, h.x, h.y), lim = SEA.boots[S.up.boots], full = S.bag.length / SEA.bag[S.up.bag];
  let v = SEA.speed * (1 + SEA.bootSpeed * S.up.boots) * (1 - SEA.load * full) * (S.lens ? .88 : 1); if (d > .3) v *= 1 - (1 - SEA.slow) * clamp(d / SEA.wet, 0, 1); else if (onRoad(S, h.x, h.y)) v *= SEA.road;
  const k = 1 - Math.exp(-dt / .055); h.vx += (mx * v - h.vx) * k; h.vy += (my * v - h.vy) * k; if (!m && Math.hypot(h.vx, h.vy) < .05) h.vx = h.vy = 0;
  const x0 = h.x, y0 = h.y; [h.x, h.y] = push(S, h.x + h.vx * dt, h.y + h.vy * dt); S.stats.steps += Math.hypot(h.x - x0, h.y - y0); // упёрся в стену — скользишь вдоль неё
  // силы: на глубине течение сбивает с ног
  const cap = SEA.breath[S.up.boots], now = depth(S, h.x, h.y); S.breath = clamp(S.breath + (now > lim ? -dt / cap : dt * SEA.rest / cap), 0, 1); if (S.breath <= 0) { ev.push(sweep(S)); return ev; }
  if (S.up.lamp === 4 && Math.hypot(h.x - S.world.goal.x, h.y - S.world.goal.y) < 1.1) { S.done = true; unload(S); ev.push({ k: 'final' }); return ev; }
  grab(S, dt, ev);
  const p = phase(S); if (p.name === 'flood' && S.rang !== S.day && S.world.marks.some(o => o.model === 'belltower' && h.x > o.x - 1.1 && h.x < o.x + o.w + .1 && h.y > o.y - 1.1 && h.y < o.y + o.l + .1)) { S.rang = S.day; S.held = SEA.toll; ev.push({ k: 'tower' }); }
  if (Math.hypot(h.x - SEA.yard.door[0], h.y - SEA.yard.door[1]) < .5) enter(S, ev);
  return ev;
}
function clock(S, dt, ev) {
  const to = SEA.reach[S.up.lamp]; if (S.open < to) S.open = Math.min(to, S.open + dt * 7); if (S.held > 0) { S.held -= dt; return; } const was = phase(S).name; S.time += dt; if (S.time >= cycle(S)) return morning(S, ev); const is = phase(S).name;
  if (is !== was) ev.push({ k: is }); // 'low' — вода внизу, 'flood' — пошла назад, 'high' — ночь
}
function morning(S, ev) { S.time = 0; S.day++; S.held = 0; ev.push({ k: 'day', items: restock(S) }); }
export function sleep(S) { const p = phase(S).name; if (!S.room || (p !== 'flood' && p !== 'high')) return []; const ev = []; morning(S, ev); ev[0].slept = true; return ev; }

// Тело — круг: выталкиваем из стен, края и маяка.
export function push(S, x, y) { const w = S.world, r = SEA.size, H = SEA.yard; x = clamp(x, H.x0, H.x1); y = clamp(y, H.y0, w.L - 1.1);
  for (let n = 0; n < 2; n++) { for (let cy = Math.max(1, Math.round(y) - 1); cy <= Math.min(w.L - 1, Math.round(y) + 1); cy++) for (let cx = Math.max(0, Math.round(x) - 1); cx <= Math.min(w.W - 1, Math.round(x) + 1); cx++) { if (!w.solid[cy * w.W + cx]) continue;
    const px = clamp(x, cx - .5, cx + .5), py = clamp(y, cy - .5, cy + .5), dx = x - px, dy = y - py, d = Math.hypot(dx, dy); if (d >= r) continue; if (d > 1e-6) { x = px + dx / d * r; y = py + dy / d * r; } else { const ox = x - cx, oy = y - cy; if (Math.abs(ox) > Math.abs(oy)) x = cx + Math.sign(ox || 1) * (.5 + r); else y = cy + Math.sign(oy || 1) * (.5 + r); } }
    const [tx, ty, tr] = H.tower, a = x - tx, b = y - ty, q = Math.hypot(a, b); if (q < tr + r && q > 1e-6) { x = tx + a / q * (tr + r); y = ty + b / q * (tr + r); } x = clamp(x, H.x0, H.x1); y = clamp(y, H.y0, w.L - 1.1); }
  return [x, y]; }

/* ---------- находки ---------- */
export const nextLens = S => S.lensHome || S.lens ? null : S.world.lens[S.up.lamp] || null; // светится только следующая линза
export const visible = S => S.world.items.filter(o => !S.taken[o.id]);
function grab(S, dt, ev) {
  const h = S.hero, L = nextLens(S); let best = null, bd = SEA.grab; for (const o of S.world.items) { if (S.taken[o.id] || Math.abs(o.y - h.y) > 1) continue; const d = Math.hypot(o.x - h.x, o.y - h.y); if (d < bd) { bd = d; best = o; } }
  if (L && !S.taken[L.id]) { const d = Math.hypot(L.x - h.x, L.y - h.y); if (d < SEA.grab + .1) best = L; } if (S.hush > 0) S.hush -= dt;
  if (!best) { S.hold = null; return; } const type = best.type || 'lens'; if (type !== 'lens' && S.bag.length >= SEA.bag[S.up.bag]) { S.hold = null; if (S.hush <= 0) { S.hush = 2.6; ev.push({ k: 'full' }); } return; }
  if (!S.hold || S.hold.id !== best.id) S.hold = { id: best.id, type, t: 0, need: SEA.lift[type], x: best.x, y: best.y }; S.hold.t += dt; if (S.hold.t < S.hold.need) return;
  S.hold = null; S.taken[best.id] = true; if (type === 'lens') { S.lens = best.id; ev.push({ k: 'lens', id: best.id }); } else { S.bag.push(best); ev.push({ k: 'pick', id: best.id, type }); if (S.bag.length >= SEA.bag[S.up.bag]) S.hush = 2.6; }
}
function unload(S) { const got = S.bag; for (const o of got) for (const k in SEA.loot[o.type]) S.stock[k] += SEA.loot[o.type][k]; S.bag = []; return got; }
// Смыло: герой дома, половина добычи с ним, остальное и линзу прибило ближе.
function sweep(S) { const lost = S.bag.filter((o, i) => i % 2 === 0 && S.bag.length > 1 || S.bag.length === 1 && false), kept = S.bag.filter(o => !lost.includes(o)), washed = [], lens = S.lens && S.world.lens.find(o => o.id === S.lens), from = { x: S.hero.x, y: S.hero.y };
  for (const o of lens ? [lens, ...lost] : lost) { delete S.taken[o.id]; const c = ashore(S, o); [o.x, o.y] = c; washed.push({ id: o.id, x: o.x, y: o.y }); } S.bag = kept; const got = unload(S); S.lens = null; S.hold = null; S.breath = 1; S.stats.swept++; S.room = true; S.hero = { x: 1.0, y: -.3, vx: 0, vy: -.01 }; return { k: 'swept', kept: got, washed, from }; }
function freeCells(S, y0, y1, gap) { const w = S.world, out = [], busy = [...visible(S), ...w.lens.filter(o => !S.taken[o.id]), w.goal], R = reachable(S); for (let y = Math.max(2, Math.ceil(y0)); y <= Math.min(w.L - 3, y1); y++) for (let x = 0; x < w.W; x++) { const i = y * w.W + x; if (w.solid[i] || !R[i] || onRoad(S, x, y) || busy.some(o => Math.max(Math.abs(o.x - x), Math.abs(o.y - y)) < gap)) continue; out.push([x, y]); } return out; }
function ashore(S, o) { const y = Math.max(3, Math.round(o.y * SEA.drift)); for (const g of [3, 2, 1]) { const c = freeCells(S, y - 2, y + 2, g).sort((a, b) => Math.abs(a[1] - y) + Math.abs(a[0] - o.x) * .3 - Math.abs(b[1] - y) - Math.abs(b[0] - o.x) * .3)[0]; if (c) return c; } return [o.x, o.y]; }
// Клетки, куда в низкую воду дойдёшь не сбившись с ног.
export function reachable(S, open = SEA.reach[S.up.lamp]) { const w = S.world, W = w.W, wl = crest(open), lim = SEA.boots[S.up.boots], R = new Uint8Array(W * w.L), road = roadSet(S), q = []; for (let x = 0; x < W; x++) { R[x] = 1; q.push(x); }
  while (q.length) { const i = q.pop(), x = i % W, y = i / W | 0; for (const [dx, dy] of DIRS) { const X = x + dx, Y = y + dy, c = Y * W + X; if (X < 0 || X >= W || Y < 0 || Y >= w.L || R[c] || w.solid[c] || (dx && dy && (w.solid[y * W + X] || w.solid[Y * W + x]))) continue; if (Y > 0 && wl - w.h[c] - (road.has(c) ? LAND.roadUp : 0) > lim) continue; R[c] = 1; q.push(c); } } return R; }
// Утро: море приносит новое к дальней воде. Рядом с домом пусто.
function restock(S) { const w = S.world, r = mulberry32(S.seed * 7919 + S.day * 104729), R = SEA.reach[S.up.lamp], A = reachable(S), have = visible(S).filter(o => A[o.y * w.W + o.x]).length, want = Math.min(SEA.freshMax, SEA.fresh[S.up.lamp] - have), out = [];
  if (S.day === 1) return out; for (let n = 0; n < want; n++) { const c = freeCells(S, Math.max(3, R * SEA.near), R - 1.5, 3); if (!c.length) break; const [x, y] = c[r() * c.length | 0], z = w.zone[y * w.W + x], rich = r() < SEA.rich[z], type = rich && z > 1 && r() < .22 ? 'chest' : [['planks', 'crate'], ['net', 'net'], ['lantern', 'anchor'], ['planks', 'crate'], ['net', 'net']][(n + S.day) % 5][+rich], o = { id: 'f' + S.day + '_' + n, type, x, y, value: 1 }; w.items.push(o); out.push(o); } return out; }

/* ---------- маяк изнутри ---------- */
function enter(S, ev) { S.room = true; S.hold = null; S.hero = { x: 0, y: SEA.room.y0 + .45, vx: 0, vy: .01 }; S.breath = 1; if (S.lens) { S.lensHome = true; S.lens = null; } const items = unload(S); ev.push({ k: 'enter', items }); }
export function leave(S) { S.room = false; S.spot = null; const [x, y] = SEA.yard.door; S.hero = { x: x + .62, y: y + .12, vx: .01, vy: 0 }; return { k: 'leave' }; }
function walkRoom(S, dt, mx, my, ev) { const h = S.hero, R = SEA.room, v = 2.7, k = 1 - Math.exp(-dt / .055); h.vx += (mx * v - h.vx) * k; h.vy += (my * v - h.vy) * k; if (!mx && !my && Math.hypot(h.vx, h.vy) < .05) h.vx = h.vy = 0; let x = h.x + h.vx * dt, y = h.y + h.vy * dt;
  for (const n in R.spots) { const [a, b] = R.spots[n], r = .62 + SEA.size * .5, d = Math.hypot(x - a, y - b); if (d < r && d > 1e-6) { x = a + (x - a) / d * r; y = b + (y - b) / d * r; } } if (y < R.y0 && Math.abs(x) < R.exit) { ev.push(leave(S)); return; }
  y = clamp(y, R.y0, R.y1); const wide = R.x * Math.sqrt(Math.max(.2, 1 - Math.max(0, y / 2.5) ** 2)); h.x = clamp(x, -wide, wide); h.y = Math.abs(h.x) >= R.exit ? Math.max(y, R.y0 + .12) : y;
  let near = null, nd = R.near; for (const n in R.spots) { const d = Math.hypot(h.x - R.spots[n][0], h.y - R.spots[n][1]); if (d < nd) { nd = d; near = n; } } if (near !== S.spot) { S.spot = near; ev.push({ k: 'spot', name: near }); } }
export const price = (S, what) => SEA.cost[what][S.up[what]] || null;
export function canCraft(S, what) { const p = price(S, what); return !!p && (what !== 'lamp' || S.lensHome) && Object.keys(p).every(k => S.stock[k] >= p[k]); }
export function craft(S, what) { if (!S.room || !canCraft(S, what)) return []; const p = price(S, what); for (const k in p) S.stock[k] -= p[k]; S.up[what]++; if (what === 'lamp') { S.lensHome = false; const ev = [{ k: 'lampUp', level: S.up.lamp }]; morning(S, ev); ev[1].lamp = true; return ev; } return [{ k: 'buy', what, level: S.up[what] }]; }

/* ---------- дорога: для тапа, кнопки «к маяку» и ботов ---------- */
// Клетки от (x, y) до (tx, ty) по текущей воде: сушу предпочитаем, глубокое — только если иначе никак. ahead — смотреть, что затопит, пока дойдёшь.
export function path(S, x, y, tx, ty, { deep = 1.5, ahead = true } = {}) {
  const w = S.world, W = w.W, L = w.L, n = W * (L + 2), id = (a, b) => (b + 2) * W + a, sx = clamp(Math.round(x), 0, W - 1), sy = clamp(Math.round(y), -1, L - 2), ex = clamp(Math.round(tx), 0, W - 1), ey = clamp(Math.round(ty), -1, L - 2), G = new Float64Array(n).fill(Infinity), P = new Int32Array(n).fill(-1), lim = SEA.boots[S.up.boots], road = roadSet(S), q = [], v = SEA.speed * .8, rise = phase(S).name === 'flood' ? S.open * LAND.rise / SEA.flood[S.up.lamp] : 0, wl0 = waterOf(S); G[id(sx, sy)] = 0; push2(q, 0, id(sx, sy));
  const cost = (a, b, g) => { if (Math.hypot(a - SEA.yard.tower[0], b - SEA.yard.tower[1]) < SEA.yard.tower[2] + SEA.size) return Infinity; if (b < 1) return 1; const c = b * W + a; if (w.solid[c]) return Infinity; const d = wl0 + (ahead ? rise * g / v : 0) - w.h[c] - (road.has(c) ? LAND.roadUp : 0); return d < .3 ? (road.has(c) ? .8 : 1) : d < lim ? 1.35 + d * .06 : d < lim + deep * 12 ? 4 + (d - lim) * .3 : Infinity; };
  while (q.length) { const [g, i] = pop2(q); if (g > G[i]) continue; const cx = i % W, cy = (i / W | 0) - 2; if (cx === ex && cy === ey) break;
    for (const [dx, dy] of DIRS) { const X = cx + dx, Y = cy + dy; if (X < 0 || X >= W || Y < -1 || Y >= L - 1) continue; const c = cost(X, Y, g); if (c === Infinity) continue; if (dx && dy && ((cy > 0 && w.solid[cy * W + X]) || (Y > 0 && w.solid[Y * W + cx]))) continue; const a = g + c * (dx && dy ? 1.414 : 1), t = id(X, Y); if (a < G[t]) { G[t] = a; P[t] = i; push2(q, a, t); } } }
  const e = id(ex, ey); if (G[e] === Infinity) return null; const out = []; for (let i = e; i >= 0 && i !== id(sx, sy); i = P[i]) out.push([i % W, (i / W | 0) - 2]); out.reverse(); out.cost = G[e]; return out;
}
function push2(q, g, v) { let i = q.length; q.push([g, v]); while (i) { const p = i - 1 >> 1; if (q[p][0] <= g) break; q[i] = q[p]; i = p; } q[i] = [g, v]; }
function pop2(q) { const top = q[0], e = q.pop(), n = q.length; if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && q[c + 1][0] < q[c][0]) c++; if (q[c][0] >= e[0]) break; q[i] = q[c]; i = c; } q[i] = e; } return top; }
// Сколько секунд бежать домой отсюда; Infinity — по суше уже никак
export function homeTime(S) { const h = S.hero, p = path(S, h.x, h.y, ...SEA.yard.gate, { deep: 0 }), v = SEA.speed * (1 + SEA.bootSpeed * S.up.boots) * (1 - SEA.load * S.bag.length / SEA.bag[S.up.bag]); return p ? p.cost / v : Infinity; }

/* ---------- сохранение: всегда «герой в маяке» ---------- */
export function dump(S) { const base = shore(S.seed), was = {}, taken = { ...S.taken }, pos = {}, extra = []; for (const o of [...base.items, ...base.lens]) was[o.id] = o; for (const o of S.bag) delete taken[o.id]; if (S.lens) delete taken[S.lens];
  for (const o of [...S.world.items, ...S.world.lens]) { if (!was[o.id]) { if (!taken[o.id]) extra.push([o.id, o.type, o.x, o.y]); else delete taken[o.id]; } else if (!taken[o.id] && (was[o.id].x !== o.x || was[o.id].y !== o.y)) pos[o.id] = [o.x, o.y]; }
  return { v: 3, seed: S.seed, day: S.day, time: +S.time.toFixed(2), up: { ...S.up }, stock: { ...S.stock }, lensHome: S.lensHome, taken: Object.keys(taken), pos, extra, done: S.done, stats: { ...S.stats } }; }
export function load(d) { if (!d || d.v !== 3) return null; const S = newGame(d.seed), w = S.world; Object.assign(S, { day: d.day, time: d.time, up: { ...d.up }, stock: { ...d.stock }, lensHome: !!d.lensHome, done: d.done, stats: { ...S.stats, ...d.stats }, open: SEA.reach[d.up.lamp] }); for (const id of d.taken) S.taken[id] = true; for (const o of [...w.items, ...w.lens]) if (d.pos[o.id]) [o.x, o.y] = d.pos[o.id]; for (const [id, type, x, y] of d.extra) w.items.push({ id, type, x, y, value: 1 });
  S.room = true; S.hero = { x: 0, y: -.6, vx: 0, vy: .01 }; return S; }
