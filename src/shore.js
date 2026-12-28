/* =====================================================================
   Отлив — берег: рельеф, приметы, находки. Берег 1 нарисован руками, остальные растут из сида.
   Без графики, DOM и времени; игровые правила — в sea.js.

   Координаты: x 0…10, y 0…L−1; y = 0 — берег у маяка, y растёт в море. Клетка i = y * W + x. Высота — в ступенях.
   Генератор проверяет сам себя «пробным отливом»: вода поднимается по ступени за шаг, и до каждой линзы и находки
   обязана быть дорога туда и обратно. Поэтому в CFG есть цены шагов — это мерка для берега, а не правила игры.
   ===================================================================== */
export const CFG = {
  W: 11,                              // ширина берега, клеток
  start: 5,                           // x крыльца
  shore: 5,                           // высота берега y = 0, не тонет никогда
  // ГЛАВНОЕ ПРАВИЛО. День — это столько шагов. Уклон гребня на клетку равен подъёму воды за шаг, поэтому кромка моря
  // возвращается к дому ровно по клетке за шаг: гребень в ряду y закрывается на шаге day − y.
  day: [24, 36, 55, 73, 100],          // шагов в дне по уровню маяка: туда и обратно, то есть уйти можно на половину
  rise: 0.62,                         // подъём воды за один потраченный шаг, он же уклон гребня на клетку
  bank: { top: 2.5 },                 // высота гребня у дома
  soft: 0.42,                          // во столько раз отмели и карманы мельче, чем записано в карте: они закрываются на несколько шагов раньше гребня
  dry: 1, wade: 2, plank: 0.5,        // цена шага: посуху, по воде, по мосткам
  diag: 1,                            // наискось — такой же шаг
  boots: [0, 1.5, 3, 4.5],            // глубина, в которую можно войти, по уровню сапог
  roadLen: [0, 8, 18, 28, 38],       // до какого ряда построены мостки
  roadUp: 2,                          // мостки выше дна на столько ступеней
  freeze: 10,                         // колокольня держит воду столько шагов
  // Каждое утро море добавляет находок, пока в досягаемости не наберётся freshTo, но не больше freshMax за раз и не гуще crowd.
  gap: 3, gapPocket: 2,               // расстояние между соседними находками: две пустые клетки между ними, в кармане одна
  early: 3,                           // столько находок за первым порогом видно сухими уже в первый день, остальные под водой
  slope: 2,                           // перепад между соседними клетками вне проток
  lensPad: 5,                         // запас шагов, меньше которого генератор линзу и цель не ставит
  lensAim: [6, 10, 6, 11],            // а к такому запасу стремится: дальние линзы щедрее, там у новичка кончаются силы
  sill: [0, 0, 0, 0, 0],      // порог главной гряды в каждом поясе относительно гребня: закрывается первым и держит дальность
  ford: [-6.5, -9, -9, -9, -9],       // перемычка в карман, по поясам
  spread: [2, 5],                     // находок в поясе: на гряде и в стороне (в кармане 2); на пляже меньше
  belts: [0, 10, 20, 31, 44],         // первый ряд каждого пояса
  value: { shell: 2, planks: 3, net: 5, lantern: 7, crate: 9, anchor: 12, chest: 16 },
  // чем богат пояс: на гряде, в стороне, в кармане
  loot: [
    { ridge: ['shell'], side: ['shell', 'planks'], pocket: ['net', 'lantern'] },
    { ridge: ['shell', 'planks'], side: ['planks', 'net'], pocket: ['lantern', 'crate'] },
    { ridge: ['planks'], side: ['net', 'lantern'], pocket: ['crate', 'anchor'] },
    { ridge: ['planks', 'net'], side: ['lantern', 'crate'], pocket: ['anchor', 'chest'] },
    { ridge: ['net'], side: ['crate', 'anchor'], pocket: ['chest'] },
  ],
};
CFG.tide = CFG.day.map(n => n * CFG.rise - CFG.bank.top); // глубина утреннего отлива по уровню маяка
export const NEVER = 999;             // «не закроется»
export const DIRS = [[0, -1], [0, 1], [1, 0], [-1, 0], [1, -1], [-1, -1], [1, 1], [-1, 1]];
const EPS = 1e-6, DX = DIRS.map(d => d[0]), DY = DIRS.map(d => d[1]);

export function mulberry32(a) {
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

class Heap {
  constructor() { this.k = []; this.v = []; }
  get size() { return this.k.length; }
  push(key, val) { const { k, v } = this; let i = k.length; k.push(key); v.push(val);
    while (i) { const p = i - 1 >> 1; if (k[p] <= key) break; k[i] = k[p]; v[i] = v[p]; i = p; } k[i] = key; v[i] = val; }
  pop() { const { k, v } = this, key = k[0], val = v[0], lk = k.pop(), lv = v.pop(), n = k.length;
    if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && k[c + 1] < k[c]) c++; if (k[c] >= lk) break; k[i] = k[c]; v[i] = v[c]; i = c; } k[i] = lk; v[i] = lv; }
    return [key, val]; }
}

const roadMemo = new WeakMap();
export function roadCells(S) {        // клетки мостков по порядку от дома
  const { path, W } = S.world, len = CFG.roadLen[S.up.road], out = [];
  for (const i of path || []) { if ((i / W | 0) > len) break; out.push(i); }
  return out;
}
function roadSet(S) { let m = roadMemo.get(S.world); if (!m) roadMemo.set(S.world, m = {}); return m[S.up.road] ||= new Set(roadCells(S)); }
export const lowOf = S => -CFG.tide[S.up.lamp] ; // утренняя вода

const tides = new WeakMap();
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
    for (let k = 0; k < 8; k++) { const dx = DX[k], dy = DY[k], X = x - dx, Y = y - dy; if (X < 0 || X >= W || Y < 1 || Y >= L) continue; const c = Y * W + X; if (done[c] || m.shut[c] === -Infinity) continue;
      const lim = openTill(m, X, Y, dx, dy), f = (dx && dy ? CFG.diag : 1) * rate, wet = Math.min(lim, D[i] - CFG.wade * f);
      const t = wet > m.dry[i] ? wet : Math.min(lim, m.dry[i], D[i] - (m.fast[i] ? CFG.plank : CFG.dry) * f);
      if (t > D[c]) { D[c] = t; next[c] = i; q.push(-t, c); } } }
  return m.late[rate] = { D, next };
}
// Самый ранний приход во все клетки, если выйти из (x, y) в момент t. Через берег дорога не идёт: дом кончает поход.
export function earliest(S, x, y, t) { // все цены кратны 1/8 шага, поэтому очередь — просто корзины по времени
  const m = tideMap(S), { W, L, n } = m, T = new Float64Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1), done = new Uint8Array(n), from = y * W + x, q = [[from]]; T[from] = t;
  for (let b = 0; b < q.length; b++) { const list = q[b]; if (!list) continue; for (const i of list) { if (done[i]) continue; done[i] = 1; if (i < W && i !== from) continue; const now = T[i], cx = i % W, cy = i / W | 0;
    for (let k = 0; k < 8; k++) { const dx = DX[k], dy = DY[k], X = cx + dx, Y = cy + dy; if (X < 0 || X >= W || Y < 0 || Y >= L) continue; const c = Y * W + X; if (done[c] || now > m.shut[c] + EPS || (dx && dy && now > openTill(m, cx, cy, dx, dy) + EPS)) continue;
      const a = now + costAt(m, c, now, dx && dy); if (a < T[c]) { T[c] = a; prev[c] = i; (q[Math.round((a - t) * 8)] ||= []).push(c); } } } }
  return { T, prev };
}
function trace(prev, to) { const out = []; for (let i = to; i >= 0; i = prev[i]) out.push(i); return out.reverse(); }

const here = S => S.run || { x: CFG.start, y: 0, t: 0 };
// Можно ли дойти до клетки и вернуться. cost — шагов туда, margin — запас на возврат после прихода.
export function zone(S) { const r = here(S), n = S.world.W * S.world.L, T = earliest(S, r.x, r.y, r.t).T, D = latest(S).D, cost = new Float64Array(n), spare = new Float64Array(n);
  for (let i = 0; i < n; i++) { cost[i] = T[i] - r.t; spare[i] = T[i] === Infinity ? -Infinity : D[i] === Infinity ? NEVER : D[i] - T[i] + EPS; }
  if (S.up.lamp === CFG.day.length - 1) { const g = S.world.goal.y * S.world.W + S.world.goal.x; if (T[g] < Infinity) spare[g] = Math.max(0, spare[g]); } // ко второму маяку идут в один конец
  return { cost, spare }; }
// Сколько шагов осталось до того, как море дойдёт до дома: одно число на весь день, каждый шаг его тратит.
function snug(W, cells, busy, gap, r) { const free = cells.filter(i => busy.every(b => apart(W, b, i) >= gap)); let best = -1, bs = Infinity;
  for (let n = Math.min(12, free.length); n > 0; n--) { const i = free[r() * free.length | 0]; let s = 0; for (const c of free) if (apart(W, c, i) < gap) s++; if (s < bs) { bs = s; best = i; } } return best; }
const apart = (W, a, b) => Math.max(Math.abs(a % W - b % W), Math.abs((a / W | 0) - (b / W | 0)));
const DECK = 10, LEVEL = [-21, -18, -15.5, -13, -10.5, -8, -6, -4, -2, 0], REL = c => c === '#' ? 1 : c === 'D' ? DECK : c === '_' ? -25 : 'vwxyz'.includes(c) ? CFG.sill['vwxyz'.indexOf(c)] : LEVEL[c];
export function crest(y) { return CFG.bank.top - CFG.rise * y; } // высота гребня в ряду y

// Берег 1, нарисован руками. Слева — рельеф, справа — что лежит: s ракушка, p доски, n сеть, l фонарь,
// c ящик, a якорь, h сундук, * линза, ! цель. Заглавная P в правом слое — клетка кармана без находки.
const HAND = [
  '55555555555 ...........', // 0 дом
  '45789987654 ...........', // 1 ПЛЯЖ. Гряда петляет между лужами; справа за протокой карман, слева островок
  '26589985654 .s..s..s..p',
  '11489911664 ...........',
  '10599811665 ...........',
  '11699511566 ..p.....nP.',
  '41599611465 .........Pl',
  '54159981111 ...........',
  '44115899511 ....p..n...',
  '21124899611 ...........',
  '1111vvvv411 ...........', // 10 ЛОДКИ. Порог: в первый день закрыт, с мостками открыт. За ним развилка вокруг острова
  '21145799521 ...........',
  '23651138962 .......*...',
  '26731112896 ...........',
  '37615411895 ....l......',
  '37644551795 .....Pc....',
  '27615511894 ...........',
  '26731111ww3 .........s.',
  '15763112981 ...........',
  '13568899851 ......*....',
  '26689987431 ...........', // 20 ПАРОХОД. Справа от дороги; палуба не тонет, за бортом ещё полка. Слева карман, на 29-м ряду порог
  '14589873211 ...........',
  '23598####42 ...........',
  '56498DDD#53 ...........',
  '25398#DD#63 ......l..l.',
  '42289#DDD62 ...n.......',
  '66289#DD#53 c..........',
  '67298#DD#42 P......l..c',
  '55388##D#31 .a..p......',
  '1xxxxxxxx11 ...........',
  '13689888411 .......n...',
  '13567998651 ..*........', // 31 ДЕРЕВНЯ. Высокая дорога справа, между домами и колокольней слева низко, под колокольней карман
  '24655789731 ...........',
  '136##579873 .....n...p.',
  '256##468982 .l.........',
  '36754336985 ...........',
  '244##yyyyyy .........n.',
  '1####346985 ...........',
  '2##65558896 ...l.......',
  '44665558985 .......l..c',
  '362##336985 ...........',
  '662##457962 a..........',
  '76654568951 P.....n....',
  '66668998651 .h.......*.',
  '13399875311 ...........', // 44 КОСТИ. Дорога под рёбрами кита, карман за ними, перед маяком — последний порог
  '11479973111 ....n......',
  '13358985___ ...........',
  '264#797#666 .c........h',
  '37327977766 .....n....P',
  '474#797#666 .........h.',
  '57647973355 .a.........',
  '4676##84223 ...........',
  '2465##97311 ...........',
  '12346896210 ....c......',
  '1247zzz5210 ...........',
  '24775689631 ...........',
  '24666799852 ..c....!...',
  '12456777531 ...........',
];
const HAND_MARKS = [
  ['boat_a', 8, 9, 2, 1, 80], ['rock_a', 0, 10, 1, 1, 0], ['boat_b', 5, 13, 1, 2, 20], ['rock_b', 4, 12, 1, 1, 40], ['boat_a', 0, 17, 1, 2, 10],
  ['steamship', 5, 22, 4, 7, 0], ['rock_c', 10, 28, 1, 1, 0], ['house_a', 3, 33, 2, 2, 0], ['house_b', 3, 36, 2, 2, 90], ['belltower', 1, 37, 2, 2, 0],
  ['house_a', 3, 40, 2, 2, 180], ['whale', 3, 47, 5, 6, 0], ['rock_a', 0, 52, 1, 1, 70], ['rock_b', 10, 54, 1, 1, 120], ['lighthouse_new', 7, 57, 2, 1, 0],
];
const GLYPH = { s: 'shell', p: 'planks', n: 'net', l: 'lantern', c: 'crate', a: 'anchor', h: 'chest' };

export function makeWorld(seed) { return seed === 1 ? handWorld() : grownWorld(seed); }

function blank(seed, L) { const W = CFG.W, w = { seed, W, L, h: new Float32Array(W * L), solid: new Uint8Array(W * L), zone: new Uint8Array(W * L), items: [], lens: [], goal: null, marks: [], path: [], pockets: [], gully: new Uint8Array(W * L) }; // gully — протоки, пороги и перемычки: только там дно обрывается
  for (let y = 0; y < L; y++) for (let x = 0; x < W; x++) w.zone[y * W + x] = CFG.belts.findLastIndex(b => y >= b); return w; }
function setRel(w, x, y, rel) { w.h[y * w.W + x] = y < 1 ? CFG.shore : crest(y) + (rel < 0 && rel > -11 ? rel * CFG.soft : rel); }
const BLOCK = /boat|rock|house_|belltower/; // сквозь это не пройти; у парохода и кита стены свои
function addMark(w, [model, x, y, ww, l, rot]) { if (BLOCK.test(model)) for (let Y = y; Y < y + l; Y++) for (let X = x; X < x + ww; X++) w.solid[Y * w.W + X] = 1;
  w.marks.push({ id: 'm' + w.marks.length, model, x, y, w: ww, l, rot }); }

function handWorld() {
  const w = blank(1, HAND.length), r = mulberry32(28122026), pocket = {};
  HAND.forEach((row, y) => { const [lay, put] = row.split(' '); for (let x = 0; x < w.W; x++) { const c = lay[x], g = put[x], i = y * w.W + x;
    if (c === '#') w.solid[i] = 1; if ('01234_vwxyz'.includes(c)) w.gully[i] = 1; setRel(w, x, y, REL(c) + (c === '#' || c === 'D' ? 0 : (r() - .5) * .8));
    if (GLYPH[g]) w.items.push({ id: 'i' + w.items.length, type: GLYPH[g], x, y, value: CFG.value[GLYPH[g]] }); else if (g === '*') w.lens.push({ id: 'L' + w.lens.length, x, y }); else if (g === '!') w.goal = { x, y };
    if (g === 'P') (pocket[w.zone[i]] ||= []).push(i); } });
  // Карман — клетки P и все соседние с ними находки.
  for (const [z, seedCells] of Object.entries(pocket)) { const near = w.items.map(o => o.y * w.W + o.x).filter(i => seedCells.some(p => Math.max(Math.abs(p % w.W - i % w.W), Math.abs((p / w.W | 0) - (i / w.W | 0))) <= 1)); w.pockets.push({ zone: +z, cells: [...new Set([...seedCells, ...near])] }); }
  for (const m of HAND_MARKS) addMark(w, m); w.path = mainPath(w); smooth(w); return w;
}

// Главная гряда: самый сухой путь от крыльца к цели. По нему же строятся мостки.
function mainPath(w) { const { W, L } = w, G = new Float64Array(W * L).fill(Infinity), prev = new Int32Array(W * L).fill(-1), q = new Heap(), to = w.goal.y * W + w.goal.x; G[W + CFG.start] = 0; q.push(0, W + CFG.start);
  while (q.size) { const [g, i] = q.pop(); if (g > G[i]) continue; if (i === to) break; const x = i % W, y = i / W | 0;
    for (const [dx, dy] of DIRS) { const X = x + dx, Y = y + dy, c = Y * W + X; if (X < 0 || X >= W || Y < 1 || Y >= L || w.solid[c] || (dx && dy && w.solid[y * W + X] && w.solid[Y * W + x])) continue;
      const rel = w.h[c] - crest(Y), a = g + (dx && dy ? 1.42 : 1) * (1 + Math.max(0, -rel) ** 2 * .06) + (rel > 5 ? 30 : 0); if (a < G[c]) { G[c] = a; prev[c] = i; q.push(a, c); } } }
  return trace(prev, to); }

// Дно без бугров: гряда ровная, от неё пологие плечи. Поднимаем, пока соседние клетки не сойдутся до CFG.slope; протоки не трогаем.
function smooth(w) { const { W, L, h, gully, solid } = w, land = i => !gully[i] && !solid[i] && h[i] - crest(i / W | 0) < DECK - 1;
  for (const i of w.path) if (land(i)) h[i] = crest(i / W | 0) + clamp(h[i] - crest(i / W | 0), -.3, .3);
  for (let on = true; on;) { on = false; for (let i = W; i < W * L; i++) if (land(i)) { const x = i % W, y = i / W | 0; for (const [dx, dy] of DIRS) { const X = x + dx, Y = y + dy, c = Y * W + X; if (X < 0 || X >= W || Y < 1 || Y >= L || !land(c)) continue; if (h[c] > h[i] + CFG.slope + 1e-5) { h[i] = h[c] - CFG.slope; on = true; } } } } }

function grownWorld(seed) { for (let k = 0; k < 60; k++) { const w = tryGrow(seed, mulberry32(seed * 1000003 + k * 7717)); if (w) return w; } throw new Error('берег ' + seed + ' не построился'); }

function tryGrow(seed, r) {
  const L = 56 + (r() * 7 | 0), w = blank(seed, L), W = w.W, rel = new Float32Array(W * L), ends = [...CFG.belts, L], pick = a => a[r() * a.length | 0], at = (x, y) => y * W + x;
  for (let i = 0; i < W * L; i++) rel[i] = -19 + (r() - .5) * 4;
  const lerp = (a, b, t) => a + (b - a) * t;
  // мазок: линия с высотой H и полушириной half, край сходит на нет за клетку
  const stroke = (x0, y0, x1, y1, H, half) => { const lx = x1 - x0, ly = y1 - y0, len2 = lx * lx + ly * ly || 1; for (let y = 1; y < L; y++) for (let x = 0; x < W; x++) { const t = clamp(((x - x0) * lx + (y - y0) * ly) / len2, 0, 1), d = Math.hypot(x - x0 - lx * t, y - y0 - ly * t), k = clamp(1.6 - d / half, 0, 1); if (k > 0) { const i = at(x, y); rel[i] = H < rel[i] ? lerp(rel[i], H, k) : Math.max(rel[i], lerp(rel[i], H, k)); } } };
  let px = CFG.start, side = r() < .5 ? -1 : 1; const belts = [];
  for (let z = 0; z < 5; z++) { const a = Math.max(1, ends[z]), b = z < 4 ? ends[z + 1] : L - 2, m = (a + b) / 2, nx = 5 + (r() * 3 | 0) - 1; if (z && r() < .65) side = -side;
    belts.push({ z, a, b, m, side, hi: 5 + side * [1.4, 3, 3.6, 3.6, 3][z], lo: 5 - side * [3.6, 3.5, 4, 4, 3.6][z], from: px, to: nx }); px = nx; }
  // Пароход правее, колокольня у левого края, дома между ними: от маяка видно всё порознь. Дорога обходит пароход слева, деревню справа.
  Object.assign(belts[2], { side: 1, hi: 3.6, lo: 1 }); Object.assign(belts[3], { side: 1, hi: 8, lo: 5.8 });
  for (const { a, b, m, hi, lo, from, to, z } of belts) { // протока уже есть: это дно; кладём низкую ветку, поверх — главную дорогу
    const q = (b - a) * .24, low = () => -5 - r() * 2.5;
    if (z) { stroke(from, a, lo, m - q, low(), .9); stroke(lo, m - q, lo, m + q, low(), .9); stroke(lo, m + q, to, b, low(), .9); }
    else for (const y of [m - q, m + q]) stroke(lo, y - .6, lo + (r() - .5), y + .6, -9 - r() * 2, 1); // в первом поясе вместо ветки островки
    const top = -r() * 1.2, half = z ? 1.05 : 1.25; stroke(from, a, hi, m - q, top, half); stroke(hi, m - q, hi, m + q, top, half); stroke(hi, m + q, to, b, top, half);
  }
  for (const { a, b, m, hi, to, z } of belts) { const q = (b - a) * .24; // пороги — поверх всех мазков, иначе следующий пояс их засыплет
    const y = z ? Math.round(m + (r() - .5) * q * 2) : 10, x0 = z ? hi : to, dip = CFG.sill[z] + (z ? (r() - .5) * 2 : 0); // седловина: в первом поясе — ворота к первой линзе
    for (let x = 0; x < W; x++) if (z ? Math.abs(x - x0) < 2.6 : true) for (const Y of z ? [y, y + 1] : [y]) { const i = at(x, Y); if (rel[i] > dip) rel[i] = dip; w.gully[i] = 1; } }
  for (let y = 1; y < 3; y++) for (let x = 0; x < W; x++) rel[at(x, y)] = Math.max(rel[at(x, y)], -2.2 * y * Math.max(0, Math.abs(x - 5) - 1.5) / 1.5 - r()); // у дома песок до краёв
  const wall = (x, y, ww, l, holes = []) => { for (let Y = y; Y < y + l; Y++) for (let X = x; X < x + ww; X++) if (!holes.some(h => h[0] === X - x && h[1] === Y - y)) { w.solid[at(X, Y)] = 1; rel[at(X, Y)] = 1; } };
  // приметы
  { const b = belts[1], y = Math.round(b.m); addMark(w, ['boat_a', b.side > 0 ? 0 : 10, b.a + 1, 1, 2, r() * 40 - 20 | 0]); b.isle = [5, y]; addMark(w, ['boat_b', 5, y - 1, 1, 2, r() * 180 | 0]); }
  { const y = Math.round(belts[2].m) - 3, mir = true, holes = [[1, 1], [2, 1], [3, 1], [1, 2], [2, 2], [0, 3], [1, 3], [2, 3], [1, 4], [2, 4], [1, 5], [2, 5], [1, 6]].map(([x, Y]) => [mir ? 3 - x : x, Y]), x0 = 5; wall(x0, y, 4, 7, holes); rel[at(4, y + 1)] = Math.max(rel[at(4, y + 1)], -4); for (const [x, Y] of holes) rel[at(x0 + x, y + Y)] = DECK; addMark(w, ['steamship', x0, y, 4, 7, 0]); belts[2].deck = holes.map(([x, Y]) => at(x0 + x, y + Y)); }
  { const b = belts[3], m = Math.round(b.m), houses = [m - 4, m + 1, m + 4].filter(() => r() < .85); stroke(b.lo, m, 1, m, -6, .8); wall(1, m - 3, 2, 2); addMark(w, ['belltower', 1, m - 3, 2, 2, 0]); houses.forEach((y, n) => { wall(3, y, 2, 2); addMark(w, [n % 2 ? 'house_b' : 'house_a', 3, y, 2, 2, pick([0, 90, 180])]); }); }
  { const b = belts[4], y = Math.round(b.m) - 3, x0 = clamp(Math.round(b.hi) - 2, 0, W - 5); for (const Y of [y, y + 2]) for (const X of [x0, x0 + 4]) wall(X, Y, 1, 1); addMark(w, ['whale', x0, y, 5, 5, 0]); }
  // карманы: пол повыше, вокруг жёлоб, внутрь ведёт одна перемычка со стороны низкой ветки
  const loose = [];
  for (const b of belts) { const inner = b.z === 1 || (b.z === 0 && r() < .5), y = b.z === 1 ? b.isle[1] : b.z === 0 ? 5 : b.z === 4 ? Math.round(b.m) : b.z === 3 ? Math.round(b.m) + 3 : Math.round(b.m + (b.b - b.a) * .2), x = inner ? 5 : b.z === 2 ? 0 : b.z === 3 || b.lo < 5 ? 1 : 9, cells = [];
    for (let Y = y - 2; Y <= y + 2; Y++) for (let X = x - 2; X <= x + 2; X++) if (X >= 0 && X < W && Y > 0 && !w.solid[at(X, Y)] && rel[at(X, Y)] < DECK) rel[at(X, Y)] = Math.min(rel[at(X, Y)], -17 - r() * 2);
    for (let Y = y - 1; Y <= y + 1; Y++) for (let X = x - 1; X <= x + 1; X++) if (X >= 0 && X < W && !w.solid[at(X, Y)] && rel[at(X, Y)] < DECK) { rel[at(X, Y)] = -6 - r() * 2; cells.push(at(X, Y)); }
    const gy = y - 2, gx = x, thr = CFG.ford[b.z]; if (gy > 0) for (const [X, Y] of [[gx, gy], [gx, gy - 1], ...(b.z ? [] : [[gx, gy - 2]])]) if (Y > 0 && !w.solid[at(X, Y)]) { rel[at(X, Y)] = Math.max(rel[at(X, Y)], thr); w.gully[at(X, Y)] = 1; }
    w.pockets.push({ zone: b.z, cells }); loose.push(...cells); }
  for (let y = 0; y < L; y++) for (let x = 0; x < W; x++) { const i = at(x, y); setRel(w, x, y, rel[i]); if (rel[i] < -9.5) w.gully[i] = 1; }
  // цель: клетка у воды перед вторым маяком
  const top = belts[4]; w.goal = { x: top.to, y: L - 2 }; addMark(w, ['lighthouse_new', clamp(top.to, 1, 9), L - 1, 2, 1, 0]); if (w.solid[at(w.goal.x, w.goal.y)]) return null; w.path = mainPath(w); if (!w.path.length || w.path[0] !== W + CFG.start) return null; smooth(w);
  // линзы: самая дальняя клетка своего этапа, откуда ещё можно вернуться с запасом
  const S = { seed, world: w, up: { lamp: 0, boots: 0, bag: 0, road: 0 }, taken: {}, run: null }, busy = new Set([at(w.goal.x, w.goal.y)]), inPocket = new Set(loose);
  const stage = k => { S.up = { lamp: k, boots: Math.min(3, k), road: Math.min(4, k + 1), bag: 0 }; const T = earliest(S, CFG.start, 0, 0).T, D = latest(S).D; return i => D[i] - T[i]; };
  const near = (i, y0, y1) => (i / W | 0) >= y0 && (i / W | 0) <= y1 && !w.solid[i] && !busy.has(i) && !inPocket.has(i) && w.h[i] - crest(i / W | 0) < DECK - 1;
  for (let k = 0; k < 4; k++) { const spare = stage(k), y1 = ends[k + 1] + 2, y0 = Math.max(6, y1 - 7); let best = -1, bs = -Infinity;
    for (let i = y0 * W; i < W * L; i++) if (near(i, y0, y1) && spare(i) >= CFG.lensPad) { const off = Math.min(...w.path.map(p => Math.max(Math.abs(p % W - i % W), Math.abs((p / W | 0) - (i / W | 0))))), s = (i / W | 0) + Math.min(off, 3) * .7 + r() * .5 - Math.max(0, CFG.lensAim[k] - spare(i)) * .9; if (s > bs) { bs = s; best = i; } }
    if (best < 0) return null; busy.add(best); w.lens.push({ id: 'L' + k, x: best % W, y: best / W | 0 }); }
  if (stage(4)(at(w.goal.x, w.goal.y)) < CFG.lensPad) return null;
  // камни по краям, в жёлобе: берегу для вида, дороге не мешают
  for (let n = 0, k = 0; n < 4 && k < 60; k++) { const x = r() < .5 ? 0 : 10, y = 6 + (r() * (L - 12) | 0), i = at(x, y); if (w.solid[i] || busy.has(i) || inPocket.has(i) || rel[i] > -12 || w.marks.some(m => x >= m.x && x < m.x + m.w && y >= m.y && y < m.y + m.l) || w.path.some(p => Math.max(Math.abs(p % W - x), Math.abs((p / W | 0) - y)) < 2)) continue; addMark(w, [pick(['rock_a', 'rock_b', 'rock_c']), x, y, 1, 1, r() * 360 | 0]); busy.add(i); n++; }
  tides.delete(w); for (let k = 0; k < 5; k++) { const o = w.lens[k] || w.goal; if (stage(k)(at(o.x, o.y)) < CFG.lensPad) return null; } if (w.marks.filter(m => /rock/.test(m.model)).length < 2) return null;
  // находки: бедная гряда, сытая сторона, богатый карман
  const main = new Set(); for (const p of w.path) for (const [dx, dy] of [[0, 0], ...DIRS]) main.add(p + dx + dy * W); const full = stage(4); let early = 0;
  const put = (cells, kinds, n, gap) => { cells = cells.filter(i => !busy.has(i) && !w.solid[i] && full(i) >= 0 && ((i / W | 0) < CFG.belts[1] || w.h[i] < -CFG.tide[0] || early < CFG.early));
    while (n-- > 0) { const near = [...busy].filter(b => !inPocket.has(b)), i = snug(W, gap < CFG.gap ? cells.filter(c => near.every(b => apart(W, b, c) >= CFG.gap)) : cells, [...busy], gap, r); if (i < 0) break;
      if (i / W >= CFG.belts[1] && w.h[i] >= -CFG.tide[0]) early++; busy.add(i); const type = pick(kinds); w.items.push({ id: 'i' + w.items.length, type, x: i % W, y: i / W | 0, value: CFG.value[type] }); } };
  for (const b of belts) { const own = []; for (let y = Math.max(2, b.a); y < Math.min(ends[b.z + 1], L - 2); y++) for (let x = 0; x < W; x++) own.push(at(x, y)); const t = CFG.loot[b.z];
    put(w.pockets[b.z].cells.slice(), t.pocket, 2, CFG.gapPocket); if (b.deck) put(b.deck.slice(), t.side, 2, CFG.gap);
    put(own.filter(i => main.has(i)), t.ridge, CFG.spread[0], CFG.gap); put(own.filter(i => !main.has(i) && !inPocket.has(i) && w.h[i] - crest(i / W | 0) > -11), t.side, b.z ? CFG.spread[1] : 4, CFG.gap); }
  return w;
}

