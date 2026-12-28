/* =====================================================================
   Отлив — ядро: правила, берег, рост. Без графики, DOM и времени.
   Один и тот же файл исполняют игра, симулятор и тесты.

   Координаты: x 0…10, y 0…L−1; y = 0 — берег у маяка, y растёт в море. Клетка i = y * W + x.
   Высота и вода — в ступенях, в одних и тех же числах: клетка сухая, если water <= ground.
   Время похода t — потраченные шаги. Вода зависит только от t, поэтому «когда закроется» считается точно.
   ===================================================================== */
export const CFG = {
  W: 11,                              // ширина берега, клеток
  start: 5,                           // x крыльца
  shore: 5,                           // высота берега y = 0, не тонет никогда
  slope: 1,                           // дно уходит вниз на ступень за клетку
  tide: [19, 33, 51, 70, 92],         // глубина утреннего отлива по уровню маяка
  rise: 0.7,                         // подъём воды за один потраченный шаг
  dry: 1, wade: 2, plank: 0.5,        // цена шага: посуху, по воде, по мосткам
  diag: 1.5,                          // множитель хода наискось
  boots: [0, 1.5, 3, 4.5],            // глубина, в которую можно войти, по уровню сапог
  bootCost: [0, 22, 54, 56],
  bag: [4, 6, 8, 11, 14],             // мест в рюкзаке
  bagCost: [0, 12, 35, 70, 90],
  roadLen: [0, 7, 15, 26, 38],        // до какого ряда построены мостки
  roadCost: [0, 18, 46, 58, 58],
  roadUp: 2,                          // мостки выше дна на столько ступеней
  warn: 8,                            // колокол: запас стал таким или меньше
  freeze: 10,                         // колокольня держит воду столько шагов
  keep: 0.5,                          // доля добычи, которая остаётся, если отрезало
  bigTide: 12,                        // большой отлив: утром после волны море один раз отходит ещё на столько
  bigRest: 10,                        // но не чаще раза в столько дней
  drift: 0.7,                         // куда прибивает смытое: доля прежнего пути от берега
  fresh: 3,                           // новых находок каждое утро
  freshRich: 1,                       // из них столько — богатых, как в карманах: пустой берег не должен оставлять без покупок
  freshFrom: 0.6,                     // не ближе этой доли сегодняшней дальности
  lensPad: 5,                         // запас шагов, меньше которого генератор линзу и цель не ставит
  lensAim: [6, 6, 9, 10],             // а к такому запасу стремится: дальние линзы щедрее, там у новичка кончаются силы
  saddle: [-2, -4.5],                 // глубина провала на главной гряде: он закрывает обратный путь первым
  belts: [0, 10, 20, 31, 44],         // первый ряд каждого пояса
  value: { shell: 1, planks: 2, net: 3, lantern: 4, crate: 5, anchor: 7, chest: 10 },
  // чем богат пояс: на гряде, в стороне, в кармане
  loot: [
    { ridge: ['shell'], side: ['shell', 'planks'], pocket: ['net', 'lantern'] },
    { ridge: ['shell', 'planks'], side: ['planks', 'net'], pocket: ['lantern', 'crate'] },
    { ridge: ['planks'], side: ['net', 'lantern'], pocket: ['crate', 'anchor'] },
    { ridge: ['planks', 'net'], side: ['lantern', 'crate'], pocket: ['anchor', 'chest'] },
    { ridge: ['net'], side: ['crate', 'anchor'], pocket: ['chest'] },
  ],
};
export const NEVER = 999;             // «не закроется»
export const DIRS = [[0, -1], [0, 1], [1, 0], [-1, 0], [1, -1], [-1, -1], [1, 1], [-1, 1]];
const EPS = 1e-6;

export function mulberry32(a) {
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ---------- куча по ключу: основа всех поисков пути ---------- */
class Heap {
  constructor() { this.k = []; this.v = []; }
  get size() { return this.k.length; }
  push(key, val) { const { k, v } = this; let i = k.length; k.push(key); v.push(val);
    while (i) { const p = i - 1 >> 1; if (k[p] <= key) break; k[i] = k[p]; v[i] = v[p]; i = p; } k[i] = key; v[i] = val; }
  pop() { const { k, v } = this, key = k[0], val = v[0], lk = k.pop(), lv = v.pop(), n = k.length;
    if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && k[c + 1] < k[c]) c++; if (k[c] >= lk) break; k[i] = k[c]; v[i] = v[c]; i = c; } k[i] = lk; v[i] = lv; }
    return [key, val]; }
}

/* =====================================================================
   ПРИЛИВ: когда какая клетка закроется. Всё — во времени похода t.
   ===================================================================== */
const roadMemo = new WeakMap();
export function roadCells(S) {        // клетки мостков по порядку от дома
  const { path, W } = S.world, len = CFG.roadLen[S.up.road], out = [];
  for (const i of path || []) { if ((i / W | 0) > len) break; out.push(i); }
  return out;
}
function roadSet(S) { let m = roadMemo.get(S.world); if (!m) roadMemo.set(S.world, m = {}); return m[S.up.road] ||= new Set(roadCells(S)); }
export function ground(S, x, y) { const i = y * S.world.W + x; return S.world.h[i] + (roadSet(S).has(i) ? CFG.roadUp : 0); } // верх дна или настила
export const lowOf = S => -CFG.tide[S.up.lamp] - (S.big ? CFG.bigTide : 0); // утренняя вода: наутро после волны море отходит дальше

function waterAt(run, t) { // вода после t потраченных шагов с учётом остановки колокольней
  const held = run.rang < 0 ? 0 : clamp(t - run.rang, 0, CFG.freeze); return run.low + CFG.rise * (t - held); }
export function spend(run, n) { run.t += n; run.water = waterAt(run, run.t); run.bell = run.rang < 0 ? 0 : clamp(run.rang + CFG.freeze - run.t, 0, CFG.freeze); }

// Для каждой клетки: dry — до какого t она сухая, shut — до какого t в неё можно войти, fast — мостки.
const tides = new WeakMap();
export const bigDue = S => !S.bigDay || S.day + 1 - S.bigDay >= CFG.bigRest; // придёт ли большой отлив, если смоет сегодня
function tideMap(S) {
  const run = S.run, low = run ? run.low : lowOf(S), rang = run ? run.rang : -1, key = [low, rang, S.up.boots, S.up.road].join();
  let m = tides.get(S.world); if (!m || m.key !== key) {
    const { W, L, h, solid } = S.world, n = W * L, road = roadSet(S), deep = CFG.boots[S.up.boots];
    const when = level => { const t = (level - low) / CFG.rise; return rang >= 0 && t >= rang - EPS ? t + CFG.freeze : t; };
    m = { key, W, L, n, dry: new Float64Array(n), shut: new Float64Array(n), fast: new Uint8Array(n), late: {} };
    for (let i = 0; i < n; i++) { const g = h[i] + (road.has(i) ? CFG.roadUp : 0); m.fast[i] = road.has(i) ? 1 : 0;
      m.dry[i] = i < W ? Infinity : when(g); m.shut[i] = solid[i] ? -Infinity : i < W ? Infinity : when(g + deep); }
    tides.set(S.world, m);
  }
  return m;
}
// До какого t можно сделать этот ход: клетка открыта, а угол не зажат двумя закрытыми.
function openTill(m, x, y, dx, dy) { const s = m.shut[(y + dy) * m.W + x + dx];
  return dx && dy ? Math.min(s, Math.max(m.shut[y * m.W + x + dx], m.shut[(y + dy) * m.W + x])) : s; }
function costAt(m, i, t, diag) { return (t > m.dry[i] + EPS ? CFG.wade : m.fast[i] ? CFG.plank : CFG.dry) * (diag ? CFG.diag : 1); }

// Последний момент, когда из клетки ещё можно уйти домой. rate < 1 — взгляд бота, который недооценивает обратный путь.
// Идём от берега в море: у дома момент бесконечен, у соседа — раньше на цену хода и не позже, чем закроется ход.
export function latest(S, rate = 1) {
  const m = tideMap(S); if (m.late[rate]) return m.late[rate];
  const { W, L, n } = m, D = new Float64Array(n).fill(-Infinity), next = new Int32Array(n).fill(-1), done = new Uint8Array(n), q = new Heap();
  for (let x = 0; x < W; x++) if (m.shut[x] > 0) { D[x] = Infinity; q.push(-Infinity, x); }
  while (q.size) { const [, i] = q.pop(); if (done[i]) continue; done[i] = 1; const x = i % W, y = i / W | 0;
    for (const [dx, dy] of DIRS) { const X = x - dx, Y = y - dy; if (X < 0 || X >= W || Y < 1 || Y >= L) continue; const c = Y * W + X; if (done[c] || m.shut[c] === -Infinity) continue;
      const lim = openTill(m, X, Y, dx, dy), f = (dx && dy ? CFG.diag : 1) * rate, wet = Math.min(lim, D[i] - CFG.wade * f);
      const t = wet > m.dry[i] ? wet : Math.min(lim, m.dry[i], D[i] - (m.fast[i] ? CFG.plank : CFG.dry) * f);
      if (t > D[c]) { D[c] = t; next[c] = i; q.push(-t, c); } } }
  return m.late[rate] = { D, next };
}
// Самый ранний приход во все клетки, если выйти из (x, y) в момент t. Через берег дорога не идёт: дом кончает поход.
export function earliest(S, x, y, t) {
  const m = tideMap(S), { W, L, n } = m, T = new Float64Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1), done = new Uint8Array(n), q = new Heap(), from = y * W + x;
  T[from] = t; q.push(t, from);
  while (q.size) { const [now, i] = q.pop(); if (done[i]) continue; done[i] = 1; if (i < W && i !== from) continue; const cx = i % W, cy = i / W | 0;
    for (const [dx, dy] of DIRS) { const X = cx + dx, Y = cy + dy; if (X < 0 || X >= W || Y < 0 || Y >= L) continue; const c = Y * W + X; if (done[c] || now > openTill(m, cx, cy, dx, dy) + EPS) continue;
      const a = now + costAt(m, c, now, dx && dy); if (a < T[c]) { T[c] = a; prev[c] = i; q.push(a, c); } } }
  return { T, prev };
}
function trace(prev, to) { const out = []; for (let i = to; i >= 0; i = prev[i]) out.push(i); return out.reverse(); }

const here = S => S.run || { x: CFG.start, y: 0, t: 0 };
// Можно ли дойти до клетки и вернуться. cost — шагов туда, margin — запас на возврат после прихода.
export function reach(S, x, y) { const r = here(S), i = y * S.world.W + x, a = earliest(S, r.x, r.y, r.t).T[i], d = latest(S).D[i], ok = a <= d + EPS;
  return { ok, cost: a - r.t, margin: ok ? Math.min(NEVER, Math.floor(d - a + EPS)) : 0 }; }
export function route(S, x, y) { const r = here(S), e = earliest(S, r.x, r.y, r.t), i = y * S.world.W + x; return e.T[i] === Infinity ? [] : trace(e.prev, i).slice(1); } // клетки до цели, без своей
export function closesAt(S, x, y) { return latest(S).D[y * S.world.W + x]; } // момент t, после которого из клетки уже не уйти домой
export function farRow(S) { const e = earliest(S, CFG.start, 0, 0).T, D = latest(S).D; let far = 1; for (let i = S.world.W; i < e.length; i++) if (e[i] + 1 <= D[i]) far = i / S.world.W | 0; return far; } // дальний ряд, до которого сегодня можно дойти и вернуться

export function floodIn(S, x, y) { const s = tideMap(S).shut[y * S.world.W + x], t = here(S).t;
  return t > s + EPS ? 0 : Math.min(NEVER, Math.floor(s - t + EPS) + 1); }

export function wayHome(S) {
  const r = S.run; if (!r || r.y === 0) return { ok: true, cost: 0, margin: NEVER, cells: [], closes: -1 };
  const { W } = S.world, i = r.y * W + r.x, { D, next } = latest(S), ok = D[i] >= r.t - EPS, margin = ok ? Math.min(NEVER, Math.floor(D[i] - r.t + EPS)) : 0;
  const far = trace2(next, i, W), closes = D[i] === Infinity ? -1 : blockedAt(S, far, ok ? r.t + margin + 1 : r.t);
  if (!ok) return { ok, cost: Infinity, margin: 0, cells: [], closes };
  // Показываем самую короткую из дорог, которые дождутся (до 8 шагов промедления): по ней и ложится луч.
  const e = earliest(S, r.x, r.y, r.t + Math.min(margin, CFG.warn)); let h = -1; for (let x = 0; x < W; x++) if (e.T[x] < (h < 0 ? Infinity : e.T[h])) h = x;
  const cells = h < 0 ? far : trace(e.prev, h), m = tideMap(S); let t = r.t;
  for (let k = 1; k < cells.length; k++) t += costAt(m, cells[k], t, cells[k] % W !== cells[k - 1] % W && (cells[k] / W | 0) !== (cells[k - 1] / W | 0));
  return { ok, cost: t - r.t, margin, cells: cells.slice(1), closes };
}
function trace2(next, i, W) { const out = [i]; while (i >= W && next[i] >= 0) out.push(i = next[i]); return out; }
// Первая клетка на дороге, которая не пустит, если выйти в момент t.
function blockedAt(S, cells, t) { const m = tideMap(S), W = m.W;
  for (let k = 1; k < cells.length; k++) { const a = cells[k - 1], b = cells[k], x = a % W, y = a / W | 0, dx = b % W - x, dy = (b / W | 0) - y;
    if (t > m.shut[b] + EPS) return b;
    if (t > openTill(m, x, y, dx, dy) + EPS) { const p = y * W + x + dx, q = (y + dy) * W + x; return m.shut[p] > m.shut[q] ? p : q; }
    t += costAt(m, b, t, dx && dy); }
  return cells.length > 1 ? cells[1] : cells[0]; }

/* =====================================================================
   ПОХОД
   ===================================================================== */
export function newGame(seed) {
  return { v: 1, seed, day: 1, money: 0, up: { lamp: 0, boots: 0, bag: 0, road: 0 }, world: makeWorld(seed), taken: {}, run: null, done: false, freshDay: 0, big: false, bigDay: 0 };
}
export function startDay(S) {
  if (S.run || S.done) return [];
  const low = lowOf(S), items = morning(S);
  S.run = { x: CFG.start, y: 0, t: 0, water: low, low, bag: [], lens: null, bell: 0, bellUsed: false, cut: false, rang: -1, left: false, warned: false };
  return [{ k: 'day', day: S.day, low, ...(S.big && { big: true }) }, { k: 'fresh', items }];
}
// Утренние находки: у дальней границы сегодняшнего отлива, только там, откуда можно вернуться.
function morning(S) {
  const pre = 'f' + S.day + '_', w = S.world; if (S.freshDay === S.day) return w.items.filter(o => o.id.startsWith(pre) && !S.taken[o.id]);
  S.freshDay = S.day; const r = mulberry32(S.seed * 7919 + S.day * 104729), e = earliest(S, CFG.start, 0, 0).T, D = latest(S).D, far = farRow(S), busy = busyCells(S), spots = [], out = [];
  for (let i = w.W * 2; i < e.length; i++) if (e[i] + 2 <= D[i] && (i / w.W | 0) >= far * CFG.freshFrom && !busy.has(i)) spots.push(i);
  while (out.length < CFG.fresh && spots.length) { const i = spots.splice(r() * spots.length | 0, 1)[0], kinds = CFG.loot[w.zone[i]][out.length < CFG.freshRich ? 'pocket' : 'side'], type = kinds[r() * kinds.length | 0];
    out.push({ id: pre + out.length, type, x: i % w.W, y: i / w.W | 0, value: CFG.value[type] }); }
  w.items.push(...out); return out.slice();
}
function busyCells(S) { const w = S.world, at = o => o.y * w.W + o.x; return new Set([...w.items, ...w.lens].filter(o => !S.taken[o.id]).map(at).concat(at(w.goal))); }

export function canStep(S, dx, dy) {
  const r = S.run, w = S.world; if (!r) return { ok: false, cost: 0, depth: 0, why: 'edge' };
  const x = r.x + dx, y = r.y + dy; if ((!dx && !dy) || x < 0 || y < 0 || x >= w.W || y >= w.L) return { ok: false, cost: 0, depth: 0, why: 'edge' };
  const m = tideMap(S), i = y * w.W + x, depth = y ? r.water - ground(S, x, y) : -NEVER; if (w.solid[i]) return { ok: false, cost: 0, depth, why: 'solid' };
  if (r.t > openTill(m, r.x, r.y, dx, dy) + EPS) { const walls = r.t <= m.shut[i] + EPS && w.solid[r.y * w.W + x] && w.solid[y * w.W + r.x]; return { ok: false, cost: 0, depth, why: walls ? 'solid' : 'deep' }; }
  return { ok: true, cost: costAt(m, i, r.t, dx && dy), depth, why: '' };
}

export function step(S, dx, dy) {
  const c = canStep(S, dx, dy); if (!c.ok) return [];
  const r = S.run, w = S.world, m = tideMap(S), wade = r.t > m.dry[(r.y + dy) * w.W + r.x + dx] + EPS; r.x += dx; r.y += dy; const i = r.y * w.W + r.x;
  spend(r, c.cost); if (r.y) r.left = true;
  const ev = [{ k: 'step', x: r.x, y: r.y, cost: c.cost, wade, road: m.fast[i] === 1 }], lying = o => o.x === r.x && o.y === r.y && !S.taken[o.id];
  const lens = w.lens.find(lying); if (lens && !r.lens) { r.lens = lens.id; S.taken[lens.id] = true; ev.push({ k: 'lens', id: lens.id }); }
  const it = w.items.find(lying);
  if (it) { if (r.bag.length < CFG.bag[S.up.bag]) { r.bag.push(it); S.taken[it.id] = true; ev.push({ k: 'pick', id: it.id, type: it.type, value: it.value }); } else ev.push({ k: 'full' }); }
  if (r.x === w.goal.x && r.y === w.goal.y) { S.done = true; cash(S, r.bag); S.run = null; ev.push({ k: 'final' }); return ev; }
  if (r.y === 0) return r.left ? ev.concat(comeHome(S)) : ev;
  if (!r.cut) { const left = latest(S).D[i] - r.t; // только запас: саму дорогу считает wayHome, когда её спросят
    if (left < -EPS) { r.cut = true; ev.push({ k: 'cut', closes: wayHome(S).closes }); }
    else if (!r.warned && Math.floor(left + EPS) <= CFG.warn) { r.warned = true; ev.push({ k: 'bell', margin: Math.floor(left + EPS) }); } }
  if (r.cut && (r.t > m.shut[i] + EPS || !DIRS.some(([a, b]) => canStep(S, a, b).ok))) ev.push(...sweep(S));
  return ev;
}
function cash(S, items) { const money = items.reduce((a, o) => a + o.value, 0); S.money += money; return money; }
function comeHome(S) {
  const r = S.run, ev = [{ k: 'home', items: r.bag.slice(), money: cash(S, r.bag) }]; S.big = false;
  if (r.lens) { S.up.lamp = Math.min(CFG.tide.length - 1, S.up.lamp + 1); ev.push({ k: 'lampUp', level: S.up.lamp, low: lowOf(S) }); }
  S.run = null; S.day++; return ev;
}
export function giveUp(S) { return S.run && S.run.cut ? sweep(S) : []; }
function sweep(S) { // половина добычи (через одну, начиная с лучшей) остаётся, остальное и линзу прибивает ближе к берегу
  const r = S.run, w = S.world, best = r.bag.slice().sort((a, b) => b.value - a.value), kept = best.filter((o, n) => n % 2 === 0), gone = best.filter((o, n) => n % 2);
  const washed = []; cash(S, kept); S.run = null; S.big = bigDue(S); S.day++; if (S.big) S.bigDay = S.day;
  const lens = r.lens && w.lens.find(o => o.id === r.lens);
  for (const o of lens ? [lens, ...gone] : gone) { delete S.taken[o.id]; const c = ashore(S, o); o.x = c % w.W; o.y = c / w.W | 0; washed.push({ id: o.id, x: o.x, y: o.y }); }
  return [{ k: 'swept', kept, washed }];
}
function ashore(S, o) { // свободная клетка на 30% ближе к берегу, поближе к главной гряде: туда точно можно вернуться
  const w = S.world, y = Math.max(2, Math.round(o.y * CFG.drift)), D = latest(S).D, busy = busyCells(S), main = (w.path || []).filter(i => Math.abs((i / w.W | 0) - y) <= 1); let best = -1, bs = Infinity;
  for (let Y = y - 1; Y <= y + 1; Y++) for (let x = 0; x < w.W; x++) { const i = Y * w.W + x; if (Y < 1 || Y >= w.L || w.solid[i] || busy.has(i) || D[i] === -Infinity) continue;
    const off = Math.min(...main.map(p => Math.abs(p % w.W - x)), w.W), s = Math.abs(Y - y) * 3 + Math.max(0, off - 1) * 4 + Math.abs(x - o.x) * .2; if (s < bs) { bs = s; best = i; } }
  return best < 0 ? o.y * w.W + o.x : best;
}
export function ringTower(S) {
  const r = S.run; if (!r || r.bellUsed || !nearTower(S)) return [];
  r.bellUsed = true; r.rang = r.t; r.warned = false; spend(r, 0); return [{ k: 'tower' }];
}
export function nearTower(S) { const r = S.run; return !!r && S.world.marks.some(k => k.model === 'belltower' && r.x >= k.x - 1 && r.x <= k.x + k.w && r.y >= k.y - 1 && r.y <= k.y + k.l); }

/* ---------- покупки и сохранение ---------- */
const COST = { boots: 'bootCost', bag: 'bagCost', road: 'roadCost' };
export function price(S, what) { return CFG[COST[what]][S.up[what] + 1] ?? null; }
export function buy(S, what) { const p = price(S, what); if (S.run || p === null || S.money < p) return null; S.money -= p; return [{ k: 'buy', what, level: ++S.up[what] }]; }

// Сохраняется утро: всё поднятое в незаконченном походе снова лежит на месте.
export function dump(S) {
  const base = makeWorld(S.seed), taken = { ...S.taken }, pos = {}, extra = []; if (S.run) { for (const o of S.run.bag) delete taken[o.id]; if (S.run.lens) delete taken[S.run.lens]; }
  const was = {}; for (const o of [...base.items, ...base.lens]) was[o.id] = o;
  for (const o of [...S.world.items, ...S.world.lens]) { if (!was[o.id]) { if (!taken[o.id]) extra.push([o.id, o.type, o.x, o.y]); else delete taken[o.id]; } else if (!taken[o.id] && (was[o.id].x !== o.x || was[o.id].y !== o.y)) pos[o.id] = [o.x, o.y]; }
  return JSON.stringify({ v: 1, seed: S.seed, day: S.day, money: S.money, up: S.up, taken: Object.keys(taken), pos, extra, freshDay: S.freshDay, done: S.done, big: S.big, bigDay: S.bigDay });
}
export function load(json) {
  let d; try { d = typeof json === 'string' ? JSON.parse(json) : json; } catch { return null; } if (!d || d.v !== 1) return null;
  const S = newGame(d.seed), w = S.world; Object.assign(S, { day: d.day, money: d.money, up: { ...d.up }, freshDay: d.freshDay, done: d.done, big: !!d.big, bigDay: d.bigDay || 0 }); for (const id of d.taken) S.taken[id] = true;
  for (const o of [...w.items, ...w.lens]) if (d.pos[o.id]) [o.x, o.y] = d.pos[o.id];
  for (const [id, type, x, y] of d.extra) w.items.push({ id, type, x, y, value: CFG.value[type] });
  return S;
}

/* =====================================================================
   БЕРЕГ
   Рельеф клетки = −y·slope + относительная высота. Ниже она записана цифрой 0…9: 5 — ровное дно, 8 — гряда,
   1 — жёлоб, '_' — ещё глубже; '#' — стена, 'D' — палуба парохода, которая не тонет.
   ===================================================================== */
const DECK = 14, REL = c => c === '#' ? 6 : c === 'D' ? DECK : c === '_' ? -6 : Number(c) - 5;

// Берег 1, нарисован руками. Слева — рельеф, справа — что лежит: s ракушка, p доски, n сеть, l фонарь,
// c ящик, a якорь, h сундук, * линза, ! цель. Заглавная P в правом слое — клетка кармана без находки.
const HAND = [
  '55555555555 ...........', //  0 дом
  '45678876554 ...........', //  1 ПЛЯЖ. Гряда уходит влево и огибает большую лужу
  '45688754554 ....s......',
  '35786411211 ...........', //    низкая перемычка справа: вход в карман за лужей
  '35874211454 s..........',
  '46862113665 ..s.....n.l',
  '46862112664 ........PnP',
  '35874222321 p..........',
  '24787542111 ....s......',
  '13578865311 .p.........',
  '12457888642 .......*...', // 10 ЛОДКИ. Развилка: высокая дорога справа, низкая слева, между ними бухта с островом
  '13665578742 ..p........',
  '26642247863 .......s...',
  '36521125874 .n.........',
  '46414513874 ....l...p..',
  '46326612784 ....Pc...p.',
  '36515622685 .p..l......',
  '26722113784 ........s..',
  '15763236862 ..n........',
  '03666578741 ...p*......',
  '12455568852 .......s...', // 20 ПАРОХОД. Дорога справа с провалом на 27-м ряду; палуба — обход, который не тонет
  '24653236874 .n.........',
  '365####3785 .........p.',
  '364#DDD2686 ....l......',
  '255#DD#1586 .l.........',
  '521DDD#2585 ........p..',
  '661#DD#5674 cP.........',
  '672#DD#3433 Pa..l......',
  '551#D##4654 cP.....n...',
  '11246667763 ...........',
  '01357887531 .n...p.....',
  '13687666642 .......*...', // 31 ДЕРЕВНЯ. Три улицы: высокая слева, средняя справа, низкая между домами
  '36863235763 ........l..',
  '486##214774 .p...c.....',
  '485##11##75 .....l...l.',
  '48632122475 ..n........',
  '37842234565 ....c...l..',
  '26865##5464 ...........',
  '25876##6223 ..p........',
  '397345612## ....l......',
  '487##347211 .......c...',
  '387##225265 ..n......aP',
  '27742112166 .........Ph',
  '15875321155 ..l.*....a.',
  '03688642111 .p.........', // 44 КОСТИ. Дорога под рёбрами кита, карман за ними, перед маяком — последний провал
  '02468863111 ......n....',
  '13357873___ ...........',
  '254#686#255 .c........P',
  '36226863066 .....n...hP',
  '463#686#156 ..a......Ph',
  '46536862155 ...........',
  '3565##74223 ..c........',
  '2354##86311 .......n...',
  '12345785210 ....a......',
  '12465364210 ...........',
  '24664578631 ..h........',
  '24555788742 .......!...',
  '12345666531 ...........',
];
const HAND_MARKS = [
  ['boat_a', 8, 9, 2, 1, 80], ['rock_a', 0, 10, 1, 1, 0], ['boat_b', 5, 13, 1, 2, 20], ['rock_b', 4, 12, 1, 1, 40], ['boat_a', 0, 17, 1, 2, 10],
  ['steamship', 3, 22, 4, 7, 0], ['rock_c', 10, 27, 1, 1, 0], ['house_a', 3, 33, 2, 2, 0], ['house_b', 7, 34, 2, 2, 90], ['belltower', 5, 37, 2, 2, 0],
  ['house_a', 9, 39, 2, 1, 90], ['house_b', 3, 40, 2, 2, 0], ['whale', 3, 47, 5, 6, 0], ['rock_a', 0, 52, 1, 1, 70], ['rock_b', 10, 54, 1, 1, 120], ['lighthouse_new', 7, 57, 2, 1, 0],
];
const GLYPH = { s: 'shell', p: 'planks', n: 'net', l: 'lantern', c: 'crate', a: 'anchor', h: 'chest' };

export function makeWorld(seed) { return seed === 1 ? handWorld() : grownWorld(seed); }

function blank(seed, L) { const W = CFG.W, w = { seed, W, L, h: new Float32Array(W * L), solid: new Uint8Array(W * L), zone: new Uint8Array(W * L), items: [], lens: [], goal: null, marks: [], path: [], pockets: [] };
  for (let y = 0; y < L; y++) for (let x = 0; x < W; x++) w.zone[y * W + x] = CFG.belts.findLastIndex(b => y >= b); return w; }
function setRel(w, x, y, rel) { w.h[y * w.W + x] = y < 1 ? CFG.shore : -CFG.slope * y + rel; }
const BLOCK = /boat|rock|house_|belltower/; // сквозь это не пройти; у парохода и кита стены свои
function addMark(w, [model, x, y, ww, l, rot]) { if (BLOCK.test(model)) for (let Y = y; Y < y + l; Y++) for (let X = x; X < x + ww; X++) w.solid[Y * w.W + X] = 1;
  w.marks.push({ id: 'm' + w.marks.length, model, x, y, w: ww, l, rot }); }

function handWorld() {
  const w = blank(1, HAND.length), r = mulberry32(28122026), pocket = {};
  HAND.forEach((row, y) => { const [lay, put] = row.split(' '); for (let x = 0; x < w.W; x++) { const c = lay[x], g = put[x], i = y * w.W + x;
    if (c === '#') w.solid[i] = 1; setRel(w, x, y, REL(c) + (c === '#' || c === 'D' ? 0 : (r() - .5) * .5));
    if (GLYPH[g]) w.items.push({ id: 'i' + w.items.length, type: GLYPH[g], x, y, value: CFG.value[GLYPH[g]] }); else if (g === '*') w.lens.push({ id: 'L' + w.lens.length, x, y }); else if (g === '!') w.goal = { x, y };
    if (g === 'P') (pocket[w.zone[i]] ||= []).push(i); } });
  // Карман — клетки P и все соседние с ними находки.
  for (const [z, seedCells] of Object.entries(pocket)) { const near = w.items.map(o => o.y * w.W + o.x).filter(i => seedCells.some(p => Math.max(Math.abs(p % w.W - i % w.W), Math.abs((p / w.W | 0) - (i / w.W | 0))) <= 1)); w.pockets.push({ zone: +z, cells: [...new Set([...seedCells, ...near])] }); }
  for (const m of HAND_MARKS) addMark(w, m); w.path = mainPath(w); return w;
}

// Главная гряда: самый сухой путь от крыльца к цели. По нему же строятся мостки.
function mainPath(w) { const { W, L } = w, G = new Float64Array(W * L).fill(Infinity), prev = new Int32Array(W * L).fill(-1), q = new Heap(), to = w.goal.y * W + w.goal.x; G[W + CFG.start] = 0; q.push(0, W + CFG.start);
  while (q.size) { const [g, i] = q.pop(); if (g > G[i]) continue; if (i === to) break; const x = i % W, y = i / W | 0;
    for (const [dx, dy] of DIRS) { const X = x + dx, Y = y + dy, c = Y * W + X; if (X < 0 || X >= W || Y < 1 || Y >= L || w.solid[c] || (dx && dy && w.solid[y * W + X] && w.solid[Y * W + x])) continue;
      const rel = w.h[c] + CFG.slope * Y, a = g + (dx && dy ? 1.42 : 1) * (1 + Math.max(0, 3 - rel) ** 2 * .35) + (rel > 5 ? 30 : 0); if (a < G[c]) { G[c] = a; prev[c] = i; q.push(a, c); } } }
  return trace(prev, to); }

/* ---------- генератор: берег по номеру ----------
   Та же грамматика, что у ручного: в каждом поясе высокая дорога с одной стороны, низкая ветка с другой, между ними
   жёлоб с приметой, а за низкой перемычкой — карман. Стороны, провалы, места карманов и находок решает сид. */
function grownWorld(seed) { for (let k = 0; k < 60; k++) { const w = tryGrow(seed, mulberry32(seed * 1000003 + k * 7717)); if (w) return w; } throw new Error('берег ' + seed + ' не построился'); }

function tryGrow(seed, r) {
  const L = 56 + (r() * 7 | 0), w = blank(seed, L), W = w.W, rel = new Float32Array(W * L).fill(-1), ends = [...CFG.belts, L], pick = a => a[r() * a.length | 0], at = (x, y) => y * W + x;
  for (let i = 0; i < W * L; i++) rel[i] = -1.6 + (r() - .5) * 1.6;
  const lerp = (a, b, t) => a + (b - a) * t;
  // мазок: линия с высотой H и полушириной half, край сходит на нет за клетку
  const stroke = (x0, y0, x1, y1, H, half) => { const lx = x1 - x0, ly = y1 - y0, len2 = lx * lx + ly * ly || 1; for (let y = 1; y < L; y++) for (let x = 0; x < W; x++) { const t = clamp(((x - x0) * lx + (y - y0) * ly) / len2, 0, 1), d = Math.hypot(x - x0 - lx * t, y - y0 - ly * t), k = clamp(1.6 - d / half, 0, 1); if (k > 0) { const i = at(x, y); rel[i] = H < rel[i] ? lerp(rel[i], H, k) : Math.max(rel[i], lerp(rel[i], H, k)); } } };
  let px = CFG.start, side = r() < .5 ? -1 : 1; const belts = [];
  for (let z = 0; z < 5; z++) { const a = Math.max(1, ends[z]), b = z < 4 ? ends[z + 1] : L - 2, m = (a + b) / 2, nx = 5 + (r() * 3 | 0) - 1; if (z && r() < .65) side = -side;
    belts.push({ z, a, b, m, side, hi: 5 + side * (z === 2 || z === 3 ? 4 : 3.4), lo: 5 - side * (z === 2 || z === 3 ? 4 : 3.4), from: px, to: nx }); px = nx; }
  for (const { a, b, m, hi, lo, from, to, z } of belts) { // сначала жёлоб и низкая ветка, поверх — главная дорога
    const q = (b - a) * .24; stroke(5, a + 2, 5, b - 2, -4, 1.5);
    stroke(from, a, lo, m - q, .6, .9); stroke(lo, m - q, lo, m + q, 1, .9); stroke(lo, m + q, to, b, .6, .9);
    const top = 2.6 + r() * .7; stroke(from, a, hi, m - q, top, .95); stroke(hi, m - q, hi, m + q, top, .95); stroke(hi, m + q, to, b, top, .95);
    if (z) { const y = Math.round(m + (r() - .5) * q * 2), dip = CFG.saddle[0] + r() * (CFG.saddle[1] - CFG.saddle[0]); for (let x = 0; x < W; x++) if (Math.abs(x - hi) < 2.6) for (const Y of [y, y + 1]) rel[at(x, Y)] = Math.min(rel[at(x, Y)], dip); } }
  const wall = (x, y, ww, l, holes = []) => { for (let Y = y; Y < y + l; Y++) for (let X = x; X < x + ww; X++) if (!holes.some(h => h[0] === X - x && h[1] === Y - y)) { w.solid[at(X, Y)] = 1; rel[at(X, Y)] = 6; } };
  // приметы
  { const b = belts[1], y = Math.round(b.m); addMark(w, ['boat_a', b.side > 0 ? 0 : 10, b.a + 1, 1, 2, r() * 40 - 20 | 0]); b.isle = [5, y]; addMark(w, ['boat_b', 5, y - 1, 1, 2, r() * 180 | 0]); }
  { const y = Math.round(belts[2].m) - 3, mir = belts[2].side < 0, holes = [[1, 1], [2, 1], [3, 1], [1, 2], [2, 2], [0, 3], [1, 3], [2, 3], [1, 4], [2, 4], [1, 5], [2, 5], [1, 6]].map(([x, Y]) => [mir ? 3 - x : x, Y]), x0 = mir ? 4 : 3; wall(x0, y, 4, 7, holes); for (const [x, Y] of holes) rel[at(x0 + x, y + Y)] = DECK; addMark(w, ['steamship', x0, y, 4, 7, 0]); belts[2].deck = holes.map(([x, Y]) => at(x0 + x, y + Y)); }
  { const b = belts[3], ty = Math.round(b.m), houses = [[3, b.a + 2], [6, b.a + 3], [3, b.b - 4], [6, b.b - 3]].filter(() => r() < .85); wall(5, ty, 2, 2); addMark(w, ['belltower', 5, ty, 2, 2, 0]); houses.forEach(([x, y], n) => { wall(x, y, 2, 2); addMark(w, [n % 2 ? 'house_b' : 'house_a', x, y, 2, 2, pick([0, 90, 180])]); }); stroke(5 + b.side * 2, ty, b.hi, ty, 1.5, .8); }
  { const b = belts[4], y = Math.round(b.m) - 3, x0 = clamp(Math.round(b.hi) - 2, 0, W - 5); for (const Y of [y, y + 2]) for (const X of [x0, x0 + 4]) wall(X, Y, 1, 1); addMark(w, ['whale', x0, y, 5, 5, 0]); }
  // карманы: пол повыше, вокруг жёлоб, внутрь ведёт одна перемычка со стороны низкой ветки
  const loose = [];
  for (const b of belts) { const inner = b.z === 1 || (b.z === 0 && r() < .5), y = b.z === 1 ? b.isle[1] : b.z === 0 ? 5 : b.z === 4 ? Math.round(b.m) : Math.round(b.m + (b.b - b.a) * .2), x = inner ? 5 : b.lo < 5 ? 1 : 9, cells = [];
    for (let Y = y - 2; Y <= y + 2; Y++) for (let X = x - 2; X <= x + 2; X++) if (X >= 0 && X < W && Y > 0 && !w.solid[at(X, Y)] && rel[at(X, Y)] < DECK) rel[at(X, Y)] = Math.min(rel[at(X, Y)], -3.6 + r() * .6);
    for (let Y = y - 1; Y <= y + 1; Y++) for (let X = x - 1; X <= x + 1; X++) if (X >= 0 && X < W && !w.solid[at(X, Y)] && rel[at(X, Y)] < DECK) { rel[at(X, Y)] = .4 + r() * .8; cells.push(at(X, Y)); }
    const gy = y - 2, gx = x, thr = b.z === 0 ? -3.4 : -2.9; if (gy > 0) for (const [X, Y] of [[gx, gy], [gx, gy - 1]]) if (Y > 0 && !w.solid[at(X, Y)]) rel[at(X, Y)] = Math.max(rel[at(X, Y)], thr);
    w.pockets.push({ zone: b.z, cells }); loose.push(...cells); }
  for (let y = 0; y < L; y++) for (let x = 0; x < W; x++) setRel(w, x, y, rel[at(x, y)]);
  // цель: клетка у воды перед вторым маяком
  const top = belts[4]; w.goal = { x: top.to, y: L - 2 }; addMark(w, ['lighthouse_new', clamp(top.to, 1, 9), L - 1, 2, 1, 0]); if (w.solid[at(w.goal.x, w.goal.y)]) return null; w.path = mainPath(w); if (!w.path.length || w.path[0] !== W + CFG.start) return null;
  // линзы: самая дальняя клетка своего этапа, откуда ещё можно вернуться с запасом
  const S = { seed, world: w, up: { lamp: 0, boots: 0, bag: 0, road: 0 }, taken: {}, run: null }, busy = new Set([at(w.goal.x, w.goal.y)]), inPocket = new Set(loose);
  const stage = k => { S.up = { lamp: k, boots: Math.min(3, k), road: Math.min(4, k + 1), bag: 0 }; const T = earliest(S, CFG.start, 0, 0).T, D = latest(S).D; return i => D[i] - T[i]; };
  const near = (i, y0, y1) => (i / W | 0) >= y0 && (i / W | 0) <= y1 && !w.solid[i] && !busy.has(i) && !inPocket.has(i);
  for (let k = 0; k < 4; k++) { const spare = stage(k), y1 = ends[k + 1] + 2, y0 = Math.max(6, y1 - 7); let best = -1, bs = -Infinity;
    for (let i = y0 * W; i < W * L; i++) if (near(i, y0, y1) && spare(i) >= CFG.lensPad) { const off = Math.min(...w.path.map(p => Math.max(Math.abs(p % W - i % W), Math.abs((p / W | 0) - (i / W | 0))))), s = (i / W | 0) + Math.min(off, 3) * .7 + r() * .5 - Math.max(0, CFG.lensAim[k] - spare(i)) * .9; if (s > bs) { bs = s; best = i; } }
    if (best < 0) return null; busy.add(best); w.lens.push({ id: 'L' + k, x: best % W, y: best / W | 0 }); }
  if (stage(4)(at(w.goal.x, w.goal.y)) < CFG.lensPad) return null;
  // камни по краям, в жёлобе: берегу для вида, дороге не мешают
  for (let n = 0, k = 0; n < 4 && k < 60; k++) { const x = r() < .5 ? 0 : 10, y = 6 + (r() * (L - 12) | 0), i = at(x, y); if (w.solid[i] || busy.has(i) || inPocket.has(i) || rel[i] > -1 || w.marks.some(m => x >= m.x && x < m.x + m.w && y >= m.y && y < m.y + m.l) || w.path.some(p => Math.max(Math.abs(p % W - x), Math.abs((p / W | 0) - y)) < 2)) continue; addMark(w, [pick(['rock_a', 'rock_b', 'rock_c']), x, y, 1, 1, r() * 360 | 0]); busy.add(i); n++; }
  tides.delete(w); for (let k = 0; k < 5; k++) { const o = w.lens[k] || w.goal; if (stage(k)(at(o.x, o.y)) < CFG.lensPad) return null; } if (w.marks.filter(m => /rock/.test(m.model)).length < 2) return null;
  // находки: бедная гряда, сытая сторона, богатый карман
  const main = new Set(); for (const p of w.path) for (const [dx, dy] of [[0, 0], ...DIRS]) main.add(p + dx + dy * W); const full = stage(4);
  const put = (cells, kinds, n, gap) => { cells = cells.filter(i => !busy.has(i) && !w.solid[i] && full(i) >= 0); while (n > 0 && cells.length) { const i = cells.splice(r() * cells.length | 0, 1)[0]; if ([...busy].some(b => Math.max(Math.abs(b % W - i % W), Math.abs((b / W | 0) - (i / W | 0))) < gap)) continue; busy.add(i); n--; const type = pick(kinds); w.items.push({ id: 'i' + w.items.length, type, x: i % W, y: i / W | 0, value: CFG.value[type] }); } };
  for (const b of belts) { const own = []; for (let y = Math.max(2, b.a); y < Math.min(ends[b.z + 1], L - 2); y++) for (let x = 0; x < W; x++) own.push(at(x, y)); const t = CFG.loot[b.z];
    put(w.pockets[b.z].cells.slice(), t.pocket, 3, 1); if (b.deck) put(b.deck.slice(), t.side, 2, 2);
    put(own.filter(i => main.has(i)), t.ridge, 3, 2); put(own.filter(i => !main.has(i) && !inPocket.has(i) && w.h[i] + (i / W | 0) > -3), t.side, 6, 2); }
  return w;
}
