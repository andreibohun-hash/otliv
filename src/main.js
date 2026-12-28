/* =====================================================================
   Отлив — игра целиком: палец → ядро → картинка, экраны, звук, сохранение.
   Правила — только в core.js. Здесь — темп, порядок показа и подсказки.
   Круг игры: ткнул место → герой идёт сам → каждый шаг приближает море → вернулся домой → купил → завтра дальше.
   ===================================================================== */
import * as C from './core.js';
import { createInput } from './input.js';
import { createUI } from './ui.js';
import { createMarks } from './marks.js';
import { createAudio } from './audio.js';

const VIEW = './gfx/view.js';                            // картинка; простой вид сверху — по #plain, строка замеров — по #perf
const NEEDS = ['setWorld', 'sync', 'event', 'pick', 'camera', 'frame', 'warm', 'stats', 'project', 'spot'];
export const PLAY = {
  dry: 215, plank: 125, wade: 340,                       // мс на клетку: посуху, по мосткам, по воде
  diag: 1.25,                                            // наискось клетка длиннее
  home: 0.62,                                            // по кнопке «Домой» герой бежит во столько раз быстрее
  chain: 60,                                             // мс: опоздавший кадр не съедает время, шаги идут встык
  cutPause: 1300,                                        // мс между «отрезало» и волной
  coins: 95,                                             // мс на одну вещь на крыльце
  dare: 3500,                                            // мс: второй тап туда же, откуда не вернуться, — осознанный риск
  idle: 5000,                                            // мс покоя, после которых рука подскажет снова
  rush: 8,                                               // во столько раз быстрее идёт сцена после тапа
  low: 5,                                                // запас шагов, с которого шкала краснеет
};
const KEY = 'otliv.v2', $ = s => document.querySelector(s), hash = () => location.hash.slice(1);
const errors = [], log = (kind, name, info = '') => console.log('[game] ' + JSON.stringify({ t: +(clock.now() / 1000).toFixed(3), kind, name, info: String(info) }));

/* ---------- часы: абсолютные, скорость меняется без скачка; boost — ускорение сцены тапом ---------- */
const clock = { speed: 1, boost: 1, real: performance.now(), at: performance.now(), get rate() { return this.speed * this.boost; }, now() { return this.at + (performance.now() - this.real) * this.rate; }, set(x, boost = 1) { const n = this.now(); this.real = performance.now(); this.at = n; this.speed = x; this.boost = boost; }, skip(ms) { this.at += ms; } };

/* ---------- сохранение ---------- */
let mem = null; const fresh = () => ({ v: 2, game: null, learned: {}, mute: false, lang: /^(ru|uk|be|kk)/i.test(navigator.language || '') ? 'ru' : 'en', mine: null });
function readSave() { try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && d.v === 2) return { ...fresh(), ...d }; } catch { /* пусто или битый сейв */ } return fresh(); }
function save() { mem.game = C.dump(S); try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch { /* приватный режим: играем без сохранения */ } }

let S, view, ui, marks, audio, input, mode = 'load', busy = 0, titled = true, due = [], dockAt = 0, lastAct = 0, firstTouch = false;
const walk = { until: 0, cells: [], fast: false, tower: false, goal: false }, aim = { hit: null, way: null }, dare = { key: -1, at: -1e9 };
const stage = () => $('#stage').getBoundingClientRect(), W = () => S.world.W, at = (x, y) => y * S.world.W + x;
const learned = k => !!mem.learned[k], learn = k => { if (!mem.learned[k]) { mem.learned[k] = 1; log('event', 'learned', k); save(); } };
const heroCell = () => S.run || { x: C.CFG.start, y: 0 }, bagFull = () => !!S.run && S.run.bag.length >= C.CFG.bag[S.up.bag];

/* =====================================================================
   КУДА: клетка под пальцем → дорога, цена и ответ «успею ли вернуться»
   ===================================================================== */
let zoneKey = '', zoneVal = null; // зона считается один раз на состояние: шаг, день, покупки
function zone() { const r = S.run, k = [S.seed, S.day, r ? r.x + ',' + r.y + ',' + r.t + ',' + r.rang : 'дом', S.up.lamp, S.up.boots, S.up.road].join('|'); if (k !== zoneKey) { zoneKey = k; zoneVal = C.zone(S); } return zoneVal; }
const towerOf = (x, y) => S.world.marks.find(m => m.model === 'belltower' && x >= m.x - .5 && x < m.x + m.w + .5 && y >= m.y - .5 && y <= m.y + m.l + 1.5);
const towerOn = () => !!S.run && !S.run.bellUsed;
// Возвращает { x, y, cells, cost, ok, why, home, tower }: why — 'late' (не вернуться), 'sea' (туда не пройти)
function resolve(hit) {
  if (!hit) return null; const h = heroCell(), z = zone(); let { x, y } = hit, tower = false;
  if (y < 1) return S.run && S.run.y > 0 ? homeWay() : null;
  const m = !hit.item && towerOn() && towerOf(x, y); if (m) { let b = null; for (let Y = m.y - 1; Y <= m.y + m.l; Y++) for (let X = m.x - 1; X <= m.x + m.w; X++) { if (X < 0 || X >= W() || S.world.solid[at(X, Y)]) continue; const c = z.cost[at(X, Y)]; if (z.spare[at(X, Y)] >= 0 && (!b || c < b.c)) b = { x: X, y: Y, c }; } if (b) { x = b.x; y = b.y; tower = true; } }
  if (z.cost[at(x, y)] === Infinity && !hit.item) { let b = null, bd = 1.5; for (let Y = y - 2; Y <= y + 2; Y++) for (let X = x - 2; X <= x + 2; X++) { if (X < 0 || X >= W() || Y < 1 || Y >= S.world.L || z.spare[at(X, Y)] < 0) continue; const d = Math.hypot(X - x, Y - y); if (d < bd) { bd = d; b = [X, Y]; } } if (b) [x, y] = b; } // промахнулся в воду у берега — ближайшая сухая
  const i = at(x, y), cost = z.cost[i]; if (x === h.x && y === h.y) return tower ? { x, y, cells: [], cost: 0, ok: true, tower } : null;
  if (cost === Infinity) return { x, y, cells: [], cost, ok: false, why: 'sea' };
  return { x, y, cells: C.route(S, x, y), cost, ok: z.spare[i] >= 0, why: z.spare[i] >= 0 ? '' : 'late', tower, goal: S.up.lamp === 4 && x === S.world.goal.x && y === S.world.goal.y };
}
function homeWay() { const w = C.wayHome(S); if (!w.ok || !w.cells.length) return null; const e = w.cells[w.cells.length - 1]; return { x: e % W(), y: e / W() | 0, cells: w.cells, cost: w.cost, ok: true, why: '', home: true }; }

function onAim(hit) { aim.hit = hit; aim.way = resolve(hit); lastAct = clock.now(); }
function onGo(hit) {
  aim.hit = aim.way = null; const now = clock.now(), w = resolve(hit); lastAct = now; if (!w || busy > now) return;
  if (w.why === 'sea') return refuse(w, 'sea');
  if (w.why === 'late') { const k = at(w.x, w.y); if (dare.key !== k || now - dare.at > PLAY.dare) { dare.key = k; dare.at = now; return refuse(w, 'late'); } log('event', 'dare', w.x + ',' + w.y); }
  go(w);
}
function refuse(w, why) { const h = heroCell(); view.event({ k: 'block', dx: Math.sign(w.x - h.x), dy: Math.sign(w.y - h.y), why: 'far', at: clock.now() }); audio.play.block(); buzz(12); ui.hint(why === 'late' ? 'dare' : why, clock.now(), why === 'late' ? PLAY.dare : 2600); note.way = why === 'late' ? w : null; note.until = clock.now() + 1500; log('event', 'refuse', why); }
const note = { way: null, until: 0 }; // отказ ещё немного показывает красную дорогу
function go(w) {
  if (!w) return; if (!S.run) { if (w.home) return; begin(clock.now()); } note.way = null; view.look?.(0, true); Object.assign(walk, { cells: w.cells.slice(), fast: !!w.home, tower: !!w.tower, goal: !!w.goal }); audio.play.tap();
  if (w.tower && !w.cells.length) ring(); if (!learned('tap')) learn('tap'); log('input', w.home ? 'home' : 'go', w.x + ',' + w.y + ' за ' + w.cost); }
const stopWalk = () => { walk.cells = []; walk.fast = walk.tower = walk.goal = false; };
function goHomeNow() { if (!S.run || busy > clock.now()) return; lastAct = clock.now(); if (!S.run.y) return; const w = homeWay(); if (w) go(w); }

/* =====================================================================
   ШАГ
   ===================================================================== */
function decide() {
  const i = walk.cells[0]; if (i === undefined || !S.run) return null; const h = heroCell(), dx = i % W() - h.x, dy = (i / W() | 0) - h.y;
  if (!C.canStep(S, dx, dy).ok) { stopWalk(); return null; } walk.cells.shift(); return { dx, dy };
}
const stepMs = (e, diag) => (e.wade ? PLAY.wade : e.road ? PLAY.plank : PLAY.dry) * (diag ? PLAY.diag : 1) * (walk.fast ? PLAY.home : 1);
const ENDS = new Set(['swept', 'home', 'final']);
function doStep(d, t0) {
  const fx = heroCell().x, fy = heroCell().y, ev = C.step(S, d.dx, d.dy); if (!ev.length) { stopWalk(); return; }
  G.steps++; G.paid += ev[0].cost; if (S.run && Math.abs(G.paid - S.run.t) > 1e-6) G.debt++; if (Math.max(Math.abs(ev[0].x - fx), Math.abs(ev[0].y - fy)) !== 1) G.jumps++;
  lastAct = t0; const e = ev[0], ms = stepMs(e, d.dx && d.dy), end = t0 + ms; walk.until = end; G.walked += ms; const goal = walk.goal, last = !walk.cells.length, tower = walk.tower;
  view.event({ ...e, at: t0, ms }); audio.play.step(e); if (S.run) ui.steps(S);
  later(end, now => { for (const x of ev.slice(1)) if (x.k !== 'swept' || !ev.some(q => q.k === 'cut')) show({ ...x, at: now, ms: 0 }, now); refresh(); input.again(); if (last && tower && C.nearTower(S)) ring(); });
  if (ev.some(x => x.k === 'cut') && !goal) { stopWalk(); washing = true; busy = Infinity; // отрезало: сначала видно, что закрылось, потом волна
    const swept = ev.find(x => x.k === 'swept'); later(end + PLAY.cutPause, now => { busy = now; for (const x of swept ? [swept] : C.giveUp(S)) show({ ...x, at: now, ms: 0 }, now); refresh(); }); }
  if (ev.some(x => x.k === 'full')) stopWalk();
  if (ev.some(x => ENDS.has(x.k))) { stopWalk(); busy = Infinity; save(); input.drop(); aim.way = null; }
}
function later(t, f) { let i = due.length; while (i && due[i - 1].at > t) i--; due.splice(i, 0, { at: t, f }); }
function flush(now) { while (due.length && due[0].at <= now) { const d = due.shift(); d.f(d.at); } }

function begin(now) { // утро → поход
  G.paid = 0; const ev = C.startDay(S); save(); mode = 'run'; titled = false; dockAt = 0; ui.dock(false); ui.title(false); guardHistory(); for (const e of ev) view.event({ ...e, at: now, ms: 0 }); view.camera('run'); refresh(); log('event', 'day', S.day); log('screen', 'run'); }

/* =====================================================================
   ПОКАЗ СОБЫТИЙ
   ===================================================================== */
// Сцена (волна, линза, финал): тап её торопит. Часы у игры и картинки одни, поэтому ничего не рассинхронится.
let scene = null; const startScene = (name, now, ms) => { if (ms > 1000) scene = { name, end: now + ms }; };
function rush() { const now = clock.now(); if (!scene || now >= scene.end || scene.rushed) return; scene.rushed = true; view.skip?.(now); clock.set(clock.speed, PLAY.rush); log('input', 'rush', scene.name); }
function endScene(now) { if (scene && now >= scene.end) { scene = null; if (clock.boost !== 1) clock.set(clock.speed); } }

let washing = false; // смывает: шкала, рюкзак и лавка ждут, пока герой не окажется дома
function refresh() { view.sync(S); if (!washing) ui.sync(S); }
function show(e, now) {
  const ms = view.event(e) || 0; if (e.k !== 'pick') log('event', e.k, JSON.stringify(e).slice(0, 120));
  switch (e.k) {
    case 'pick': { audio.play.pick(e); buzz(10); const h = heroCell(); marks.float(h.x, h.y, '+' + e.value, now); ui.sync(S); ui.got(); log('event', 'pick', e.type); if (!learned('step')) { learn('step'); ui.hint('step', now, 5200); ui.pulse(); } else if (bagFull()) { ui.full(); ui.hint('full', now, 3600); } break; }
    case 'full': audio.play.full(); ui.full(); ui.hint('full', now, 3000); buzz(20); break;
    case 'lens': audio.play.lens(); buzz([15, 40, 25]); ui.hint('lens', now, 4200); learn('lens'); break;
    case 'bell': audio.play.bell(); buzz([30, 60, 30]); if (!S.run?.cut) ui.hint('bell', now, 2600); break;
    case 'cut': audio.play.cut(); buzz(60); ui.hint(null); if (!(S.up.lamp === 4 && walk.goal)) ui.caption('cut', now, 1900); break;
    case 'tower': audio.play.tower(); buzz([40, 30, 40]); busy = now + Math.min(ms, 700); ui.hint('tower', now, 2600); learn('tower'); ui.pulse(); break;
    case 'home': arrive(e.items, [], S.money, now); audio.play.home(); break;
    case 'lampUp': lampUp(e, now, ms); break;
    case 'swept': audio.play.swept(); buzz([60, 40, 90]); busy = now + ms; later(now + ms * .6, t => { arrive(e.kept, e.washed.map(w => S.world.items.find(o => o.id === w.id)).filter(Boolean), S.money, t); ui.hint('swept', t + 300, 4200); }); startScene('swept', now, ms); break;
    case 'final': audio.play.final(); mode = 'final'; titled = false; ui.title(false); ui.bare(); ui.dock(false); ui.hint(null); view.camera('final'); log('screen', 'final'); save(); startScene('final', now, ms); later(now + ms, () => ui.finale(S.day)); break;
  }
}
function arrive(items, lost, money, now) { // дома: добыча на крыльцо, потом покупки
  mode = 'home'; washing = false; stopWalk(); walk.until = now; input.drop(); aim.way = null; marks.clear(); view.camera('home'); refresh(); save(); learn('home'); log('screen', 'home'); if (items.length || lost.length) learn('sold');
  const d = items.length || lost.length ? ui.porch(items, lost, money, view.spot, PLAY.coins / clock.speed) : 0; busy = Math.max(Number.isFinite(busy) ? busy : 0, now + 350); dockAt = now + 350; G.shown += d; ui.dock(false); lastAct = now + d; }
function lampUp(e, now, ms) { startScene('lampUp', now, ms); busy = dockAt = now + 300 + ms; G.shown += ms + 300; ui.dock(false); view.camera('lamp'); audio.play.lampUp(); buzz([20, 50, 40, 50, 80]); log('screen', 'lamp'); ui.hint(null); later(now + 900, t => { ui.caption('sea', t, ms - 1200, { a: C.CFG.day[e.level - 1], b: C.CFG.day[e.level] }); });
  later(now + ms, t => { view.camera('home'); busy = t + 100; dockAt = t + 250; lastAct = t; }); }

function buy(what) { const ev = C.buy(S, what); if (!ev) { audio.play.no(); log('event', 'poor', what); return false; } for (const e of ev) view.event({ ...e, at: clock.now(), ms: 0 }); audio.play.buy(); buzz(25); learn('buy'); refresh(); ui.dock(true); save(); lastAct = clock.now(); log('event', 'buy', what + ' ' + S.up[what]); return true; }
function ring() { const now = clock.now(), ev = C.ringTower(S); if (!ev.length) return false; stopWalk(); for (const e of ev) show({ ...e, at: now, ms: 0 }, now); refresh(); return true; }

/* =====================================================================
   ПОДСКАЗКИ: рука тычет туда, куда надо ткнуть; одна строка — почему
   ===================================================================== */
function seen(x, y, pad = 0) { const p = view.project(x, y), r = stage(); return p.px >= pad && p.px <= r.width - pad && p.py >= 100 && p.py <= r.height - Math.max(pad, 90); }
function nearest() { if (bagFull()) return null; const z = zone(); let best = null, bc = 1e9; for (const o of S.world.items) { const i = at(o.x, o.y); if (S.taken[o.id] || z.spare[i] < 0 || !seen(o.x, o.y, 26)) continue; if (z.cost[i] < bc) { bc = z.cost[i]; best = o; } } return best; }
let lessonKey = '';
function lessons(now) {
  if (input.held() || walk.cells.length || busy > now || walk.until > now || ui.busy() || (mode !== 'home' && mode !== 'run')) return hideHand();
  let L = null; const still = now - lastAct, spot = o => () => view.project(o.x, o.y);
  if (!S.run) { if (dockAt) L = null;
    else if (!learned('buy') && C.price(S, 'bag') <= S.money) L = { id: 'buy', say: 'buy', key: 'bag', at: () => ui.cardAt('bag') };
    else if (!learned('tap') || (S.day <= 2 && still > PLAY.idle)) { const o = nearest(); if (o) L = { id: 'tap', say: 'tap', key: o.id, at: spot(o) }; } }
  else { const o = nearest(), m = C.wayHome(S).margin, empty = !o;
    if (S.day <= 3 && S.run.y > 0 && (empty || S.run.lens || m <= PLAY.low)) L = { id: 'back', say: 'back', key: 'дом', at: () => ui.homeAt() };
    else if (o && (S.day === 1 ? still > 1600 : S.day <= 3 && still > PLAY.idle)) L = { id: 'tap', say: S.run.bag.length ? null : 'tap', key: o.id, at: spot(o) }; }
  const k = L ? L.id + L.key : ''; if (k === lessonKey) return; lessonKey = k; if (!L) return ui.teach(null); ui.teach(L, Math.max(now + 200, lastAct + 700)); if (L.say) ui.hint(L.say, now, 1e9); log('event', 'coach', L.id); }
function hideHand() { if (!lessonKey) return; lessonKey = ''; ui.teach(null); ui.hint(null, 0, 0, true); }

/* =====================================================================
   ПОМЕТКИ НА БЕРЕГУ
   ===================================================================== */
function draw(now) {
  const run = mode === 'run', home = mode === 'home', d = { now, items: [], project: view.project, roof: run && C.CFG.bag[S.up.bag] > 8 ? 124 : 106 }; if (!run && !home || scene || run && !S.run) return marks.draw(d);
  const z = zone(), full = bagFull(), P = (x, y) => view.project(x, y); for (const o of S.world.items) { if (S.taken[o.id] || z.spare[at(o.x, o.y)] < 0) continue; d.items.push({ ...P(o.x, o.y), value: o.value, soft: full }); }
  if (!S.run?.lens && !titled) { const next = S.world.lens.filter(o => !S.taken[o.id]).sort((a, b) => a.y - b.y)[0] || (S.up.lamp === 4 ? S.world.goal : null); if (next) { const near = z.spare[at(next.x, next.y)] >= 0; const q = P(next.x, next.y); d.prize = { ...q, near, up: q.py < 118, text: S.up.lamp === 4 && next === S.world.goal ? ui.word('goal') : ui.word('prize') }; } }
  if (towerOn() || home) for (const m of S.world.marks) if (m.model === 'belltower' && z.spare.some((s, i) => s >= 0 && Math.abs(i % W() - m.x) <= 2 && Math.abs((i / W() | 0) - m.y) <= 2)) d.tower = { ...P(m.x + .5, m.y + m.l), text: ui.word('tower10') };
  let w = aim.way, live = false; if (!w && now < note.until) w = note.way; if (!w && walk.cells.length) { const e = walk.cells[walk.cells.length - 1]; w = { x: e % W(), y: e / W() | 0, cells: walk.cells, ok: true, walking: true }; live = true; }
  if (w && w.cells.length) { const h = view.spot('hero'), hc = heroCell(), foot = walk.until > now ? { px: h.px, py: h.py + 14 } : P(hc.x, hc.y); d.route = { pts: [foot, ...w.cells.map(i => P(i % W(), i / W() | 0))], late: w.why === 'late', live, text: w.walking ? '' : w.why === 'late' ? ui.word('late') : ui.word(w.home ? 'homeIn' : 'cost', Math.ceil(w.cost)) }; }
  marks.draw(d);
}

/* =====================================================================
   КАДР
   ===================================================================== */
function tick() {
  const now = clock.now(); let n = 0; endScene(now);
  while (n++ < 400) { flush(now); if (busy > now || walk.until > now || ui.busy() || mode !== 'run') break;
    const free = Math.max(walk.until, busy), t = now - free < PLAY.chain * clock.rate ? free : now, d = decide(); if (!d) break; doStep(d, t); }
  if (S && !S.run && mode === 'home' && dockAt && now >= dockAt) { dockAt = 0; ui.dock(true); }
  lessons(now); view.frame(now); draw(now); ui.frame(now);
  if (now - soundAt > 200) { soundAt = now; audio.frame(waterNear(), S.up.lamp, !!S.run && (S.run.warned || S.run.cut), !!S.run && S.run.bell > 0); }
}
let soundAt = 0; function waterNear() { const h = heroCell(), w = S.world; if (!S.run) return 4; for (let d = 1; d <= 5; d++) for (let y = h.y - d; y <= h.y + d; y++) for (let x = h.x - d; x <= h.x + d; x++) { if (Math.max(Math.abs(x - h.x), Math.abs(y - h.y)) !== d || x < 0 || x >= w.W || y < 1 || y >= w.L) continue; if (S.run.water > C.ground(S, x, y)) return d; } return 6; }
function safeTick() { try { tick(); } catch (e) { if (errors.length < 30) { errors.push(String(e && e.stack || e)); console.error(e); } if (busy === Infinity && !due.length) busy = 0; } }
let lastRaf = 0; function raf() { const p = performance.now(); if (perf) perf.add(p - lastRaf, p); requestAnimationFrame(raf); lastRaf = performance.now(); if (!G.frozen) safeTick(); }
const buzz = p => { if (!mem.mute && firstTouch) try { navigator.vibrate?.(p); } catch { /* нет моторчика */ } };
// Telegram на iOS закрывает страницу свайпом вправо, если ей некуда вернуться назад.
let guarded = false; function guardHistory() { if (guarded !== false || window.top !== window) return; guarded = location.hash; try { window.history.pushState({ run: 1 }, ''); } catch { /* песочница */ } }

/* =====================================================================
   ЭКРАНЫ И ЧИТ
   ===================================================================== */
function use(game) { S = game; due = []; washing = false; scene = null; zoneKey = ''; if (clock.boost !== 1) clock.set(clock.speed); stopWalk(); walk.until = busy = 0; aim.way = note.way = null; input?.drop(); marks?.clear(); hideHand(); ui.hint(null); ui.hideEnd(); view.setWorld(S); }
function goHome(title = false) { if (S.run) use(C.load(C.dump(S))); mode = 'home'; titled = title; ui.title(title); view.camera('home'); refresh(); dockAt = 0; ui.dock(true); lastAct = clock.now() - 1000; log('screen', title ? 'menu' : 'home'); }
const STAGES = [{ day: 1, up: [0, 0, 0, 0] }, { day: 4, up: [1, 1, 1, 1] }, { day: 6, up: [2, 1, 2, 2] }, { day: 14, up: [3, 2, 3, 3] }, { day: 18, up: [4, 3, 4, 4] }]; // день, маяк, сапоги, рюкзак, мостки
function stageGame(seed, k, day) { const g = C.newGame(seed), t = STAGES[k]; [g.up.lamp, g.up.boots, g.up.bag, g.up.road] = t.up; g.day = day || t.day; g.money = 6 + k * 6; for (let i = 0; i < k; i++) g.taken['L' + i] = true; const from = C.CFG.belts[k]; for (const o of g.world.items) if (o.y < from - 2 && !g.world.pockets.some(p => p.cells.includes(o.y * g.world.W + o.x))) g.taken[o.id] = true; return g; } // берег позади обобран, карманы целы
function atDay(n) { let k = 0; while (k < 4 && STAGES[k + 1].day <= n) k++; use(stageGame(S.seed, k, n)); teachAll(); goHome(); }
function teachAll() { for (const k of ['tap', 'step', 'home', 'sold', 'buy', 'lens', 'tower']) mem.learned[k] = 1; }
function unlockAll(v = !mem.mine) { if (v && !mem.mine) { mem.mine = { game: C.dump(S), learned: { ...mem.learned } }; teachAll(); use(stageGame(S.seed, 4)); S.money = 999; } else if (!v && mem.mine) { const m = mem.mine; mem.mine = null; mem.learned = m.learned; use(C.load(m.game)); } goHome(); save(); log('event', 'unlockAll', v); }
function goto(name) {
  const [k, v] = String(name).split('='); log('input', 'goto', name);
  if (k === 'menu') goHome(true); else if (k === 'home') goHome(); else if (k === 'unlock') unlockAll(true); else if (k === 'day') atDay(Math.max(1, +v || 1));
  else if (k === 'run') { goHome(); begin(clock.now()); refresh(); } else if (k === 'settings') ui.openSheet();
  else if (k === 'lamp') { goHome(); if (S.up.lamp < 4) S.up.lamp++; const now = clock.now(); show({ k: 'lampUp', level: S.up.lamp, low: C.lowOf(S), at: now, ms: 0 }, now); refresh(); }
  else if (k === 'final') { use(stageGame(S.seed, 4)); S.done = true; const now = clock.now(); show({ k: 'final', at: now, ms: 0 }, now); refresh(); } else return false; return true; }
const G = { frozen: false, walked: 0, shown: 0, steps: 0, paid: 0, debt: 0, jumps: 0 }; // walked, shown — мс ходьбы и показов, для замера длины партии

function hooks() {
  const px = p => { const r = stage(); return [p.px + r.left, p.py + r.top]; };
  window.OTLIV = {
    G, PLAY, C, errors, state: () => ({ mode, titled, time: clock.now(), walked: G.walked, shown: G.shown, day: S.day, money: S.money, up: { ...S.up }, seed: S.seed, taken: Object.keys(S.taken).length, busy: busy > clock.now(), moving: walk.until > clock.now() || walk.cells.length > 0, lesson: ui.lesson(), hint: ui.hinted(), learned: Object.keys(mem.learned), held: input.held(), aim: aim.way && { x: aim.way.x, y: aim.way.y, ok: aim.way.ok, why: aim.way.why, cost: aim.way.cost }, sound: audio.state, errors: errors.length, left: C.stepsLeft(S),
      run: S.run && { x: S.run.x, y: S.run.y, t: S.run.t, water: S.run.water, bag: S.run.bag.length, lens: S.run.lens, cut: S.run.cut, bell: S.run.bell, warned: S.run.warned, margin: C.wayHome(S).margin } }),
    get S() { return S; }, get view() { return view; }, audio, nearest, zone, resolve, rate: () => clock.rate, project: (x, y) => px(view.project(x, y)), heroAt: () => px(view.spot('hero')), pick: (x, y) => view.pick(x, y), stats: () => view.stats(),
    step: (dx, dy) => { const now = clock.now(); flush(Infinity); busy = 0; if (!S.run) begin(now); doStep({ dx, dy }, now); flush(Infinity); return S.run; }, tap: (x, y) => onGo({ x, y, item: S.world.items.find(o => o.x === x && o.y === y && !S.taken[o.id])?.id || null }), homeward: goHomeNow,
    goto, day: atDay, stage: (seed, k) => { use(stageGame(seed, k)); teachAll(); goHome(); return window.OTLIV.state(); }, unlockAll, reset, speed: x => { clock.set(x); return x; }, drive: (sec, dt = 16) => { G.frozen = true; for (let i = 0; i < sec * 1000 / dt; i++) { clock.skip(dt); safeTick(); } G.frozen = false; return window.OTLIV.state(); },
    async play(n = 1) { const B = await import('./bots.js'); const r = C.mulberry32(S.seed * 31 + S.day); goHome(); for (let i = 0; i < n && !S.done; i++) { B.playDay(S, B.BOTS['обычный'], r); if (!S.done) B.shop(S); } teachAll(); goHome(); save(); return window.OTLIV.state(); },
  };
}
function reset() { const { mute, lang } = mem; mem = { ...fresh(), mute, lang }; use(C.newGame(1)); goHome(true); save(); log('event', 'reset'); }

// Строка замеров по #perf: снимок экрана с телефона — уже отчёт.
let perf = null; const FLAGS = ['plain', 'gfx', 'perf'], flag = n => hash().split('&').includes(n), screenOf = h => h.split('&').find(k => k && !FLAGS.includes(k));
function makePerf() { const el = document.createElement('div'); el.id = 'perf'; $('#frame').append(el); let list = [], at = 0, gpu = ''; try { const g = $('#cv').getContext('webgl2'), x = g.getExtension('WEBGL_debug_renderer_info'); gpu = g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER); } catch { gpu = 'простой вид'; }
  return { add(ms, p) { if (ms > 0 && ms < 1000) list.push(ms); if (p - at < 1000 || !list.length) return; at = p; const s = view.stats(), sum = list.reduce((a, b) => a + b, 0), worst = Math.max(...list), r = $('#cv').getBoundingClientRect(); el.textContent = `${Math.round(list.length * 1000 / sum)} к/с · худший ${worst.toFixed(0)} мс · вызовы ${s.calls} · треуг. ${(s.tris / 1000).toFixed(0)}к · масштаб ${(+s.scale || 1).toFixed(2)} · ${Math.round(r.width)}×${Math.round(r.height)}@${devicePixelRatio} · старт ${(startMs / 1000).toFixed(1)} с · ${gpu}`; list = []; } }; }
let startMs = 0; const progress = p => { $('#load i').style.transform = `scaleX(${Math.max(.04, p)})`; };
const script = src => new Promise((ok, no) => { const e = document.createElement('script'); e.src = src; e.onload = ok; e.onerror = () => no(new Error('не загрузился ' + src)); document.head.append(e); });
async function start() {
  mem = readSave(); S = (mem.game && C.load(mem.game)) || C.newGame(1); audio = createAudio(n => log('sound', n)); audio.setMute(mem.mute); const canvas = $('#cv'), plain = flag('plain');
  const opts = { quality: 'auto', onProgress: p => progress(plain ? p : .3 + .62 * p) }; progress(.1);
  try { if (!plain) { await script('./vendor/three.js'); progress(.3); } view = await (await import(plain ? './plainview.js' : VIEW)).createView(canvas, opts); const miss = NEEDS.filter(k => typeof view[k] !== 'function'); if (miss.length) throw new Error('в картинке нет: ' + miss.join(', ')); } catch (e) { if (plain) throw e; errors.push('картинка: ' + (e.stack || e)); console.error(e); const c = canvas.cloneNode(); canvas.replaceWith(c); view = await (await import('./plainview.js')).createView(c, opts); }
  marks = createMarks($('#marks'));
  ui = createUI({ buy, home: goHomeNow, coin: i => audio.play.coin(i), open: () => { stopWalk(); aim.way = null; input.drop(); audio.play.tap(); }, closed: () => { lastAct = clock.now(); save(); }, state: () => ({ mute: mem.mute, unlock: !!mem.mine, run: !!S.run }), sound: () => { mem.mute = !mem.mute; audio.setMute(mem.mute); save(); }, lang: () => { mem.lang = mem.lang === 'ru' ? 'en' : 'ru'; ui.setLang(mem.lang); save(); },
    unlock: () => unlockAll(), belt: k => { use(stageGame(S.seed, k)); S.money = 999; goHome(); save(); }, shore: n => { use(stageGame(n, 0)); goHome(); save(); }, reset, morning: () => goHome(), next: () => { use(C.newGame(S.seed + 1)); goHome(); save(); } });
  input = createInput($('#stage'), { pick: (x, y) => view.pick(x, y), enabled: () => busy <= clock.now() && !ui.busy() && (mode === 'home' || mode === 'run'),
    on: { wake() { firstTouch = true; audio.wake(); hideHand(); if (titled) { titled = false; ui.title(false); log('screen', 'home'); } }, busy: rush, aim: onAim, go: onGo, pan(dy) { lastAct = clock.now(); if (!walk.cells.length) view.look?.(dy); }, nudge(dx, dy) { const h = heroCell(); onGo({ x: h.x + dx, y: h.y + dy, item: null }); }, key(c) { if (c === 'Space') goHomeNow(); if (c === 'Escape') ui.openSheet(); } } });
  addEventListener('pointerup', () => audio.wake(), true); ui.setLang(mem.lang); view.setWorld(S); view.warm(); audio.prepare(); hooks(); goHome(true); { const h = screenOf(hash()); if (h) goto(h); } if (flag('perf')) perf = makePerf(); if (S.done && mode === 'home') ui.finale(S.day);
  addEventListener('hashchange', () => { const h = screenOf(hash()); if (h) goto(h); }); addEventListener('popstate', () => { if (mode === 'run' && guarded === location.hash) { guarded = false; ui.openSheet(); guardHistory(); } });
  raf(); setInterval(() => { if (!G.frozen && performance.now() - lastRaf > 60) safeTick(); }, 40); progress(1); requestAnimationFrame(() => requestAnimationFrame(() => { startMs = performance.now(); const l = $('#load'); l.classList.add('gone'); setTimeout(() => { l.hidden = true; }, 380); log('event', 'ready', (plain ? 'plain ' : 'gfx ') + Math.round(startMs) + ' мс'); })); // первый кадр уже на экране
}
start().catch(e => { errors.push(String(e.stack || e)); console.error(e); const l = $('#load'); l.classList.add('bad'); l.onclick = () => location.reload(); });
