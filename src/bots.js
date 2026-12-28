/* Боты «Отлива»: играют в то же ядро теми же ходами, что и палец. Ничего не подсматривают, кроме того,
   что видно на экране: рельеф, находки, вода. Чем бот слабее, тем хуже он представляет обратный путь. */
import * as C from './core.js';
const { CFG } = C;

export const BOTS = {
  // see — какую долю подъёма воды на обратном пути бот учитывает; pad — личный запас шагов; mess — хватает одну из ближних целей наугад; hears — после колокола идёт домой (в игре колокол останавливает героя и показывает дорогу)
  новичок: { see: 0, pad: 1, mess: 4 },
  обычный: { see: .6, pad: 2, tower: true, hears: true },
  умелый: { see: 1, pad: 0, tower: true },
  грядой: { see: .6, pad: 2, tower: true, hears: true, ridge: true },   // ходит только по главной гряде и берёт только то, что на ней
  случайный: { random: true },
};
const LENS = 40, GOAL = 99, TOWER = 6;

export function mainBand(w) { const s = new Set(); for (const p of w.path) for (const [dx, dy] of [[0, 0], ...C.DIRS]) { const x = p % w.W + dx, y = (p / w.W | 0) + dy; if (x >= 0 && x < w.W && y >= 0 && y < w.L) s.add(y * w.W + x); } return s; }

function follow(S, cells, ev, bot, last) { const W = S.world.W;
  for (const i of cells) { if (!S.run) return; if (bot.tower && !S.run.bellUsed && C.nearTower(S)) ev.push(...C.ringTower(S));
    const dx = i % W - S.run.x, dy = (i / W | 0) - S.run.y; if (!dx && !dy) continue; const e = C.step(S, dx, dy); ev.push(...e); if (!e.length || (!last && e.some(o => o.k === 'cut'))) return; } }


// Один день. Возвращает события; opts.force — нарочно остаться, пока не отрежет.
export function playDay(S, bot, r, care = 0, opts = {}) {
  const ev = C.startDay(S), w = S.world, W = w.W, band = bot.ridge && mainBand(w); let far = 0, picks = 0, forks = 0; const seen = () => { for (const e of ev) if (e.k === 'step') far = Math.max(far, e.y); return { ev, far, picks, forks }; };
  if (bot.random) { for (let n = 0; n < 400 && S.run; n++) { const can = C.DIRS.filter(([a, b]) => C.canStep(S, a, b).ok); if (!can.length) { ev.push(...C.giveUp(S)); break; } ev.push(...C.step(S, ...can[r() * can.length | 0])); } if (S.run) ev.push(...C.giveUp(S)); return seen(); }
  for (let guard = 0; S.run && guard < 60; guard++) {
    const R = S.run; if (R.cut || (bot.hears && R.warned && S.up.lamp < 4)) break;
    const { T } = C.earliest(S, R.x, R.y, R.t), D = C.latest(S, bot.see).D, room = R.bag.length < CFG.bag[S.up.bag], cand = [];
    const want = (x, y, v, pad = bot.pad + care) => { const i = y * W + x; if (i !== R.y * W + R.x && T[i] + pad <= D[i]) cand.push([v / (T[i] - R.t + 2) * (opts.jit ? 1 + (r() - .5) * opts.jit : 1), i]); };
    if (room) for (const o of w.items) if (!S.taken[o.id] && (!band || band.has(o.y * W + o.x))) want(o.x, o.y, o.value);
    if (!R.lens) for (const o of w.lens) if (!S.taken[o.id]) want(o.x, o.y, LENS);
    if (S.up.lamp === 4) { const i = w.goal.y * W + w.goal.x; // в один конец, но так, чтобы волна не догнала по дороге
      if (T[i] < Infinity && C.route(S, w.goal.x, w.goal.y).every(c => C.floodIn(S, c % W, c / W | 0) > T[c] - R.t)) cand.push([GOAL, i]); }
    if (bot.tower && !R.bellUsed) for (const m of w.marks) if (m.model === 'belltower') { let b = -1; for (let y = m.y - 1; y <= m.y + m.l; y++) for (let x = m.x - 1; x <= m.x + m.w; x++) { const i = y * W + x; if (T[i] < (b < 0 ? Infinity : T[b])) b = i; } if (b >= 0) want(b % W, b / W | 0, TOWER); }
    if (!cand.length) break; cand.sort((a, b) => b[0] - a[0]);
    // развилка: вторая цель почти так же выгодна (разница меньше 20%), но лежит в другой стороне
    const away = (a, b) => Math.max(Math.abs(a % W - b % W), Math.abs((a / W | 0) - (b / W | 0))) >= 3; picks++; if (cand.some(c => c[0] > cand[0][0] * .8 && away(c[1], cand[0][1]))) forks++;
    const goal = cand[bot.mess ? r() * Math.min(bot.mess, cand.length) | 0 : 0][1]; follow(S, C.route(S, goal % W, goal / W | 0), ev, bot, S.up.lamp === 4 && goal === w.goal.y * W + w.goal.x); // к маяку идёт без оглядки
  }
  if (S.run && opts.force && S.run.y < 4) { // у самого дома волна не достанет: отойти подальше
    const { T } = C.earliest(S, S.run.x, S.run.y, S.run.t), row = Math.max(4, C.farRow(S) * .7 | 0); let b = -1; for (let x = 0; x < W; x++) if (T[row * W + x] < (b < 0 ? Infinity : T[b])) b = row * W + x; if (b >= 0) follow(S, C.route(S, b % W, b / W | 0), ev, bot, true); }
  if (S.run && opts.force) for (let n = 0; n < 400 && S.run && !S.run.cut; n++) { const ok = C.DIRS.filter(([a, b]) => S.run.y + b > 0 && C.canStep(S, a, b).ok), d = ok[0];
    if (!d) break; ev.push(...C.step(S, ...d)); }
  if (S.run && !S.run.y) ev.push(...C.step(S, 0, 1)); // ничего не выбрал: вышел на порог и вернулся, день прошёл впустую
  if (S.run && !S.run.cut) follow(S, C.wayHome(S).cells, ev, bot);
  if (S.run) ev.push(...C.giveUp(S));
  if (S.run) throw new Error('день не кончился: сид ' + S.seed + ', день ' + S.day);
  return seen();
}

// Дома покупает самое дешёвое из доступного.
export function shop(S) { const got = []; for (;;) { const o = ['road', 'bag', 'boots'].map(k => [C.price(S, k), k]).filter(e => e[0] !== null && e[0] <= S.money).sort((a, b) => a[0] - b[0])[0]; if (!o) return got; C.buy(S, o[1]); got.push(o[1]); } }

// На какой доле похода впервые ударил колокол; null — не бил.
function bellAt(ev) { let t = 0, at = null; for (const e of ev) { if (e.k === 'step') t += e.cost; else if (e.k === 'bell' && at === null) at = t; } return at === null ? null : at / t; }

export function career(seed, bot, { max = bot.random ? 20 : 60, force = 0, jit = 0, salt = 0, at = 0 } = {}) {
  const S = C.newGame(seed), r = C.mulberry32(seed * 7 + 1 + salt * 7919), log = []; let care = 0, best = 0, dry = 0, worst = 0;
  while (!S.done && log.length < max) {
    if (S.day === at) return C.dump(S);
    const day = S.day, room = CFG.bag[S.up.bag], { ev, far, picks, forks } = playDay(S, bot, r, care, { force: force === day, jit }), has = k => ev.some(e => e.k === k), cut = has('swept');
    care = cut ? Math.min(14, care + 5) : Math.max(0, care - 1); const got = S.done ? [] : shop(S), lens = has('lampUp'), d = { day, far, cut, lens, got, picks, forks, bell: bellAt(ev), full: ev.filter(e => e.k === 'pick').length >= room, steps: ev.reduce((a, e) => a + (e.k === 'step' ? e.cost : 0), 0),
      loot: ev.filter(e => e.k === 'pick').reduce((a, e) => a + e.value, 0), items: ev.filter(e => e.k === 'pick').length, dull: !S.done && far < best * .4, tower: has('tower'), ids: ev.filter(e => e.k === 'pick').map(e => e.id) };
    best = Math.max(best, far); dry = lens || got.length || S.done ? 0 : dry + 1; worst = Math.max(worst, dry); log.push(d);
  }
  const lensDays = log.filter(d => d.lens).map(d => d.day);
  return { seed, done: S.done, days: log.length, log, lensDays, gaps: lensDays.slice(1).map((d, i) => d - lensDays[i]), cuts: log.filter(d => d.cut).length, firstCut: log.find(d => d.cut)?.day ?? 99, firstBuy: log.find(d => d.got.length)?.day ?? 99, dull: log.filter(d => d.dull).length, drought: worst, up: S.up, money: S.money };
}

// Сохранение на утро дня day: к этому дню бот уже сыграл всё, что до него. null — партия кончилась раньше.
export function saveAt(day, seed = 1, bot = 'обычный') { const d = career(seed, BOTS[bot], { at: day }); return typeof d === 'string' ? d : null; }

// Вид берега утром: сколько рядов из 3–12, где вода есть по обе стороны гряды, и доля сухих клеток.
export function shoreShape(seed) { const S = C.newGame(seed), w = S.world, low = C.lowOf(S), wet = (x, y) => w.h[y * w.W + x] < low; let both = 0, dry = 0;
  for (let y = 3; y <= 12; y++) { const row = w.path.filter(i => (i / w.W | 0) === y).map(i => i % w.W), a = Math.min(...row), b = Math.max(...row); let l = false, r = false; for (let x = 0; x < w.W; x++) { if (!wet(x, y)) dry++; else if (x < a) l = true; else if (x > b) r = true; } if (l && r) both++; }
  return { both, dry: dry / (10 * w.W) }; }
