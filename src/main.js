/* =====================================================================
   Отлив — игра целиком: палец → ядро → картинка, экраны, звук, сохранение.
   Правила — только в core.js. Здесь — темп, порядок показа и обучение.
   ===================================================================== */
import * as C from './core.js';
import { createInput, chooseStep, newSteer } from './input.js';
import { createUI } from './ui.js';
import { createAudio } from './audio.js';

const VIEW = './gfx/view.js'; // картинка готова → оставить './gfx/view.js'; простой вид всегда открывается по #plain
const NEEDS = ['setWorld', 'sync', 'event', 'pick', 'camera', 'frame', 'warm', 'stats', 'project', 'spot'];
export const PLAY = {
  dry: 250, plank: 158, wade: 430,                       // мс на клетку: 4 клетки в секунду посуху, быстрее по мосткам, медленнее по воде
  diag: 1.41,
  run: { after: 4, over: 6, home: 0.60, out: 0.72, empty: 3 }, // разгон: с какого шага подряд, за сколько шагов, во сколько раз короче шаг домой и в море; в море — только если на столько клеток вокруг пусто
  chain: 60,                                             // мс: опоздавший кадр не съедает время, шаги идут встык
  cutPause: 1100,                                        // мс между «дорога закрылась» и волной, если они пришли вместе
  coins: 95,                                             // мс на одну вещь на крыльце
  blockAgain: 1100,                                      // мс: упёрся и держит — отклик повторяется не чаще
  idle: 6500,                                            // мс покоя, после которых рука тихо подскажет снова
  handGap: 1300,
};
const KEY = 'otliv.v1', $ = s => document.querySelector(s), hash = () => location.hash.slice(1);
const errors = [], log = (kind, name, info = '') => console.log('[game] ' + JSON.stringify({ t: +(clock.now() / 1000).toFixed(3), kind, name, info: String(info) }));

/* ---------- часы: абсолютные, скорость меняется без скачка ---------- */
const clock = { speed: 1, real: performance.now(), at: performance.now(), now() { return this.at + (performance.now() - this.real) * this.speed; }, set(x) { const n = this.now(); this.real = performance.now(); this.at = n; this.speed = x; }, skip(ms) { this.at += ms; } };

/* ---------- сохранение ---------- */
let mem = null; const fresh = () => ({ v: 1, game: null, learned: {}, mute: false, lang: /^(ru|uk|be|kk)/i.test(navigator.language || '') ? 'ru' : 'en', mine: null });
function readSave() { try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && d.v === 1) return { ...fresh(), ...d }; } catch { /* пусто или битый сейв */ } return fresh(); }
function save() { mem.game = C.dump(S); try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch { /* приватный режим: играем без сохранения */ } }

let S, view, ui, audio, input, mode = 'load', busy = 0, titled = true, due = [], tagsAt = 0, lastAct = 0, firstTouch = false;
const walk = { until: 0, streak: 0, auto: null, steer: newSteer(), block: 0, blockKey: '', flick: null };
const stage = () => $('#stage').getBoundingClientRect();
const learned = k => !!mem.learned[k], learn = k => { if (!mem.learned[k]) { mem.learned[k] = 1; log('event', 'learned', k); save(); } };
const lensOf = id => S.world.lens.find(o => o.id === id);

/* =====================================================================
   ШАГ
   ===================================================================== */
const heroCell = () => S.run || { x: C.CFG.start, y: 0 };
function heroOnScreen() { const h = heroCell(), a = view.project(h.x, h.y), b = view.project(h.x + 1, h.y); return { px: a.px, py: a.py, cell: Math.hypot(b.px - a.px, b.py - a.py) }; }
// Направление на экране → направление по берегу: обратная матрица вокруг героя, поэтому верно и в перспективе.
function toShore(vx, vy) { const h = heroCell(), o = view.project(h.x, h.y), a = view.project(h.x + .5, h.y), b = view.project(h.x, h.y + .5), ax = a.px - o.px, ay = a.py - o.py, bx = b.px - o.px, by = b.py - o.py, d = ax * by - bx * ay; if (Math.abs(d) < 1e-6) return { hx: vx, hy: -vy }; const hx = (vx * by - bx * vy) / d, hy = (ax * vy - vx * ay) / d, l = Math.hypot(hx, hy) || 1; return { hx: hx / l, hy: hy / l }; }

function decide(now) {
  const v = walk.flick || input.heading(), flick = walk.flick; walk.flick = null;
  if (v) {
    walk.auto = null; const { hx, hy } = toShore(v.vx, v.vy);
    if (!S.run) { if (hy < .25) return null; begin(now); }                  // из дома в море: новый день начинается сам, с первого шага
    const c = chooseStep(S, hx, hy, walk.steer);
    if (c.stop) { bump(c.stop, hx, hy, now); if (S.run.t === 0 && S.run.y === 0) walk.streak = 0; return null; } if (flick) walk.streak = 0; return c;
  }
  if (walk.auto) { const W = S.world.W, h = heroCell(), i = walk.auto.cells[0]; if (i === undefined) { walk.auto = null; return null; } const dx = i % W - h.x, dy = (i / W | 0) - h.y;
    if (!S.run) begin(now); if (!C.canStep(S, dx, dy).ok) { walk.auto = null; bump('deep', dx, dy, now); return null; } walk.auto.cells.shift(); return { dx, dy }; }
  return null;
}
function bump(why, hx, hy, now) { walk.streak = 0; const k = Math.round(Math.atan2(hy, hx) / .8) + '|' + heroCell().x + '|' + heroCell().y; if (k === walk.blockKey && now - walk.block < PLAY.blockAgain) return; const again = k === walk.blockKey; walk.blockKey = k; walk.block = now; if (again) return; view.event({ k: 'block', dx: Math.round(hx), dy: Math.round(hy), why, at: now }); audio.play.block(); buzz(8); log('event', 'block', why); }

const empty = () => { const h = heroCell(), d = PLAY.run.empty, near = o => !S.taken[o.id] && Math.abs(o.x - h.x) <= d && Math.abs(o.y - h.y) <= d; return !S.world.items.some(near) && !S.world.lens.some(near); }; // берег вокруг обобран
function stepMs(e, diag, down) { const base = e.wade ? PLAY.wade : e.road ? PLAY.plank : PLAY.dry, k = Math.min(1, Math.max(0, (walk.streak - PLAY.run.after) / PLAY.run.over)), fast = e.wade ? 1 : 1 + ((down ? PLAY.run.home : empty() ? PLAY.run.out : 1) - 1) * k; return base * fast * (diag ? PLAY.diag : 1); }
function doStep(d, at) {
  const was = heroCell(), fx = was.x, fy = was.y, ev = C.step(S, d.dx, d.dy); if (!ev.length) { walk.auto = null; return; }
  G.steps++; G.paid += ev[0].cost; if (S.run && Math.abs(G.paid - S.run.t) > 1e-6) G.debt++; // каждый шаг оплачен ровно один раз
  if (Math.max(Math.abs(ev[0].x - fx), Math.abs(ev[0].y - fy)) !== 1) G.jumps++;
  walk.streak++; input.stepped(); lastAct = at; const e = ev[0], ms = stepMs(e, d.dx && d.dy, d.dy < 0), end = at + ms; walk.until = end; G.walked += ms;
  if (!learned('lead')) { G.first = (G.first || 0) + 1; if (G.first >= 3) learn('lead'); }
  view.event({ ...e, at, ms }); audio.play.step(e); later(end, now => { const cut = ev.some(x => x.k === 'cut');
    for (const x of ev.slice(1)) { if (cut && x.k === 'swept') { later(now + PLAY.cutPause, t => { show({ ...x, at: t, ms: 0 }, t); refresh(); }); return; } show({ ...x, at: now, ms: 0 }, now); } refresh(); }); // отрезало и смыло одним шагом: сначала видно, что закрылось
  if (ev.some(x => STOPS.has(x.k))) { walk.auto = null; if (ev.some(x => ENDS.has(x.k))) { busy = Infinity; save(); input.drop(); } } // конец похода: до показа новых шагов нет
}
const STOPS = new Set(['bell', 'cut', 'swept', 'home', 'final']), ENDS = new Set(['swept', 'home', 'final']);
function later(at, f) { let i = due.length; while (i && due[i - 1].at > at) i--; due.splice(i, 0, { at, f }); }
function flush(now) { while (due.length && due[0].at <= now) { const d = due.shift(); d.f(d.at); } }

function begin(now) { // утро → поход
  G.paid = 0;  const ev = C.startDay(S); save(); mode = 'run'; titled = false; ui.title(false); ui.tags(false); walk.steer = newSteer(); walk.streak = 0; guardHistory(); for (const e of ev) view.event({ ...e, at: now, ms: 0 }); view.camera('run'); view.sync(S); ui.sync(S); log('event', 'day', S.day); log('screen', 'run'); }

/* =====================================================================
   ПОКАЗ СОБЫТИЙ
   ===================================================================== */
function refresh() { view.sync(S); ui.sync(S); }
function show(e, now) {
  const ms = view.event(e) || 0; if (e.k !== 'pick') log('event', e.k, JSON.stringify(e).slice(0, 120));
  switch (e.k) {
    case 'pick': audio.play.pick(e); buzz(10); ui.sync(S); ui.got(); log('event', 'pick', e.type); if (S.run && S.run.bag.length >= C.CFG.bag[S.up.bag]) { G.homeward = true; ui.full(); } break;
    case 'full': audio.play.full(); ui.full(); buzz(20); G.homeward = true; break;
    case 'lens': audio.play.lens(); buzz([15, 40, 25]); if (!learned('lens')) ui.caption('lens', now, 2600); G.homeward = true; learn('lens'); break;
    case 'bell': audio.play.bell(); buzz([30, 60, 30]); G.homeward = true; break;
    case 'cut': audio.play.cut(); buzz(60); break;
    case 'tower': audio.play.tower(); buzz([40, 30, 40]); busy = now + ms; learn('tower'); break;
    case 'home': arrive(e.items, [], S.money, now); audio.play.home(); break;
    case 'lampUp': lampUp(e, now, ms); break;
    case 'swept': audio.play.swept(); buzz([60, 40, 90]); busy = now + ms; later(now + ms * .6, t => arrive(e.kept, e.washed.map(w => S.world.items.find(o => o.id === w.id)).filter(Boolean), S.money, t)); if (S.big) later(now + ms + 300, t => { ui.caption('big', t, 2600); log('event', 'big'); }); break;
    case 'final': audio.play.final(); mode = 'final'; titled = false; ui.title(false); ui.tags(false); view.camera('final'); log('screen', 'final'); save(); later(now + ms, () => ui.finale(S.day)); break;
  }
}
function arrive(items, lost, money, now) { // дома: добыча на крыльцо, потом цены
  mode = 'home'; walk.auto = null; walk.streak = 0; walk.until = now; input.drop(); G.homeward = false; view.camera('home'); refresh(); save(); if (!learned('home')) learn('home'); log('screen', 'home');
  const ms = PLAY.coins, d = items.length || lost.length ? ui.porch(items, lost, money, view.spot, ms / clock.speed) : 0; busy = Math.max(Number.isFinite(busy) ? busy : 0, now + 350); tagsAt = now + 350; G.shown += d; ui.tags(false); lastAct = now + d; }
function lampUp(e, now, ms) { busy = tagsAt = now + 700 + ms; G.shown += ms + 700; ui.tags(false); view.camera('lamp'); audio.play.lampUp(); buzz([20, 50, 40, 50, 80]); log('screen', 'lamp'); log('fx.start', 'lampUp', e.level); if (!learned('sea')) later(now + 1500, t => { ui.caption('sea', t, 2600); learn('sea'); });
  later(now + ms, t => { view.camera('home'); busy = t + 100; tagsAt = t + 300; lastAct = t; log('fx.end', 'lampUp'); }); }
const only = () => (S.day <= 3 && !S.up.bag && !S.up.boots && !S.up.road && !mem.mine ? 'bag' : null); // первой на крыльце видна одна вещь

function buy(what) { const ev = C.buy(S, what); if (!ev) { audio.play.no(); log('event', 'poor', what); return false; } for (const e of ev) view.event({ ...e, at: clock.now(), ms: 0 }); audio.play.buy(); buzz(25); learn('buy'); refresh(); ui.tags(true, only()); save(); lastAct = clock.now(); log('event', 'buy', what + ' ' + S.up[what]); return true; }
function ring() { const now = clock.now(), ev = C.ringTower(S); if (!ev.length) return false; walk.auto = null; for (const e of ev) show({ ...e, at: now, ms: 0 }, now); refresh(); return true; }
function surrender() { const now = clock.now(), ev = C.giveUp(S); if (!ev.length) return; walk.auto = null; for (const e of ev) show({ ...e, at: now, ms: 0 }, now); refresh(); ui.sync(S); }

/* ---------- тап ---------- */
function tapped(hit) {
  G.tap = { hit, busy: busy - clock.now(), run: S.run && [S.run.x, S.run.y] }; if (busy > clock.now() || !hit) return; lastAct = clock.now(); const near = S.run && C.nearTower(S) && !S.run.bellUsed && S.world.marks.some(m => m.model === 'belltower' && hit.x >= m.x && hit.x < m.x + m.w && hit.y >= m.y && hit.y <= m.y + m.l + 1);
  if (near && !hit.item) return ring(); if (!S.run && hit.y < 1) return; const h = heroCell(); if (hit.x === h.x && hit.y === h.y) return;
  if (!S.run) { // первый тап из дома: сначала утро, потом дорога
    if (!C.route(S, hit.x, hit.y).length) return nope(hit); begin(clock.now()); }
  const cells = C.route(S, hit.x, hit.y); if (!cells.length) return nope(hit); walk.auto = { cells, item: hit.item }; walk.streak = 0; log('input', 'tap', hit.item || hit.x + ',' + hit.y);
}
function nope(hit) { const h = heroCell(), dx = Math.sign(hit.x - h.x), dy = Math.sign(hit.y - h.y); view.event({ k: 'block', dx, dy, why: 'far', at: clock.now() }); audio.play.block(); log('event', 'block', 'far'); }

/* =====================================================================
   ПЕРВЫЕ МИНУТЫ: рука показывает жест на самой вещи, одно правило за раз
   ===================================================================== */
const line = cells => { const W = S.world.W; return () => { const h = view.spot('hero'), f = view.project(heroCell().x, heroCell().y); return [{ px: f.px, py: f.py }, ...cells.map(i => view.project(i % W, i / W | 0))].map((p, i) => (i ? p : { px: (p.px + h.px) / 2, py: p.py })); }; };
function nearest() { let best = null, bc = 1e9; if (S.run && S.run.bag.length >= C.CFG.bag[S.up.bag]) return null; for (const o of S.world.items) { if (S.taken[o.id] || o.y > heroCell().y + 9) continue; const c = C.reach(S, o.x, o.y); if (c.ok && c.cost < bc) { bc = c.cost; best = o; } } return best; }
let lessonKey = '';
function lessons(now) {
  if (input.held() || walk.auto || busy > now || ui.busy() || (mode !== 'home' && mode !== 'run')) return hideHand();
  let L = null; const h = heroCell(), still = now - lastAct;
  if (!S.run) { if (now < tagsAt) L = null;
    else if (!learned('lead')) { const o = nearest(); if (o) L = { id: 'lead', kind: 'lead', word: 'lead', key: o.id, cells: () => C.route(S, o.x, o.y).slice(0, 3) }; }
    else if (!learned('buy') && C.price(S, 'bag') <= S.money && !S.up.bag) L = { id: 'buy', kind: 'tap', key: 'bag', path: () => { const p = ui.tagAt('bag'); return p ? [p] : null; } };
    else if (still > (S.day < 3 ? 2600 : PLAY.idle * 2) && S.day < 6) { const o = nearest(); if (o) L = { id: 'again', kind: 'lead', key: 'd' + S.day, cells: () => C.route(S, o.x, o.y).slice(0, 3) }; } }
  else if (!S.run.cut) {
    if (C.nearTower(S) && !S.run.bellUsed && !learned('tower')) L = { id: 'tower', kind: 'tap', key: 't', path: () => [ui.ringAt()] };
    else if (!learned('lead')) { const o = nearest(); if (o) L = { id: 'lead', kind: 'lead', word: 'lead', key: o.id + h.x + h.y, cells: () => C.route(S, o.x, o.y).slice(0, 3) }; }
    else if (!learned('home') && G.homeward) L = { id: 'back', kind: 'lead', word: 'back', key: h.x + ',' + h.y, cells: () => C.wayHome(S).cells.slice(0, 4) };
    else if (S.day <= 3 && still > PLAY.idle) { const o = G.homeward ? null : nearest(); L = { id: 'idle', kind: 'lead', key: h.x + ',' + h.y, cells: () => (o ? C.route(S, o.x, o.y) : C.wayHome(S).cells).slice(0, 3) }; } }
  const k = L ? L.id + L.key : ''; if (k === lessonKey) return; lessonKey = k; if (!L) return ui.teach(null); const path = L.path || line(L.cells()); ui.teach({ id: L.id, kind: L.kind, word: L.word, path }, Math.max(now + 250, lastAct + PLAY.handGap)); log('event', 'coach', L.id); }
function hideHand() { if (!lessonKey) return; lessonKey = ''; ui.teach(null); }

/* =====================================================================
   КАДР
   ===================================================================== */
function tick() {
  const now = clock.now(); let n = 0;
  while (n++ < 400) { flush(now); if (busy > now || walk.until > now || ui.busy() || !['home', 'run'].includes(mode)) break;
    const free = Math.max(walk.until, busy), at = now - free < PLAY.chain * clock.speed ? free : now, d = decide(at); if (!d) { walk.streak = 0; break; } doStep(d, at); }
  if (S && !S.run && mode === 'home' && tagsAt && now >= tagsAt) { tagsAt = 0; ui.tags(true, only()); }
  const R = stage(); lessons(now); view.frame(now); ui.place(view.spot, R.width, R.height); ui.hand(now, R.width, R.height);
  const m = S.run && mode === 'run' && busy <= now && C.nearTower(S) && !S.run.bellUsed && S.world.marks.find(k => k.model === 'belltower'); ui.ring(m ? view.project(m.x + m.w / 2 - .5, m.y + m.l) : null, R.width);
  if (now - soundAt > 200) { soundAt = now; audio.frame(waterNear(), S.up.lamp, !!S.run && (S.run.warned || S.run.cut), !!S.run && S.run.bell > 0); }
}
let soundAt = 0; function waterNear() { const h = heroCell(), w = S.world; if (!S.run) return 4; for (let d = 1; d <= 5; d++) for (let y = h.y - d; y <= h.y + d; y++) for (let x = h.x - d; x <= h.x + d; x++) { if (Math.max(Math.abs(x - h.x), Math.abs(y - h.y)) !== d || x < 0 || x >= w.W || y < 1 || y >= w.L) continue; if (S.run.water > C.ground(S, x, y)) return d; } return 6; }
function safeTick() { try { tick(); } catch (e) { if (errors.length < 30) { errors.push(String(e && e.stack || e)); console.error(e); } if (busy === Infinity && !due.length) busy = 0; } }
let lastRaf = 0; function raf() { requestAnimationFrame(raf); lastRaf = performance.now(); if (!G.frozen) safeTick(); }
const buzz = p => { if (!mem.mute && firstTouch) try { navigator.vibrate?.(p); } catch { /* нет моторчика */ } };
// Telegram на iOS закрывает страницу свайпом вправо, если ей некуда вернуться назад.
let guarded = false; function guardHistory() { if (guarded !== false || window.top !== window) return; guarded = location.hash; try { window.history.pushState({ run: 1 }, ''); } catch { /* песочница */ } }

/* =====================================================================
   ЭКРАНЫ И ЧИТ
   ===================================================================== */
function use(game) { S = game; due = []; walk.auto = null; walk.until = busy = 0; walk.steer = newSteer(); walk.flick = null; input?.drop(); G.homeward = false; hideHand(); ui.hideEnd(); view.setWorld(S); }
function goHome(title = false) { if (S.run) { S = C.load(C.dump(S)); use(S); } mode = 'home'; titled = title; ui.title(title); view.camera('home'); refresh(); tagsAt = 0; ui.tags(true, only()); lastAct = clock.now() - 1000; log('screen', title ? 'menu' : 'home'); }
const STAGES = [{ day: 1, up: [0, 0, 0, 0] }, { day: 4, up: [1, 1, 1, 1] }, { day: 8, up: [2, 2, 2, 2] }, { day: 13, up: [3, 3, 3, 3] }, { day: 17, up: [4, 3, 4, 4] }]; // день, маяк, сапоги, рюкзак, мостки
function stageGame(seed, k, day) { const g = C.newGame(seed), t = STAGES[k]; [g.up.lamp, g.up.boots, g.up.bag, g.up.road] = t.up; g.day = day || t.day; g.money = 6 + k * 6; for (let i = 0; i < k; i++) g.taken['L' + i] = true; const from = C.CFG.belts[k]; for (const o of g.world.items) if (o.y < from - 2 && !g.world.pockets.some(p => p.cells.includes(o.y * g.world.W + o.x))) g.taken[o.id] = true; return g; } // берег позади обобран, карманы целы
function atDay(n) { let k = 0; while (k < 4 && STAGES[k + 1].day <= n) k++; use(stageGame(S.seed, k, n)); teachAll(); goHome(); }
function teachAll() { for (const k of ['lead', 'home', 'buy', 'lens', 'sea']) mem.learned[k] = 1; }
function unlockAll(v = !mem.mine) { if (v && !mem.mine) { mem.mine = { game: C.dump(S), learned: { ...mem.learned } }; teachAll(); use(stageGame(S.seed, 4)); S.money = 999; } else if (!v && mem.mine) { const m = mem.mine; mem.mine = null; mem.learned = m.learned; use(C.load(m.game)); } goHome(); save(); log('event', 'unlockAll', v); }
function goto(name) {
  const [k, v] = String(name).split('='); log('input', 'goto', name);
  if (k === 'menu') goHome(true); else if (k === 'home') goHome(); else if (k === 'unlock') unlockAll(true); else if (k === 'day') atDay(Math.max(1, +v || 1));
  else if (k === 'run') { goHome(); begin(clock.now()); refresh(); } else if (k === 'settings') ui.openSheet();
  else if (k === 'lamp') { goHome(); if (S.up.lamp < 4) S.up.lamp++; const now = clock.now(); show({ k: 'lampUp', level: S.up.lamp, low: C.lowOf(S), at: now, ms: 0 }, now); refresh(); }
  else if (k === 'final') { use(stageGame(S.seed, 4)); S.done = true; const now = clock.now(); show({ k: 'final', at: now, ms: 0 }, now); refresh(); } else return false; return true; }
const G = { first: 0, homeward: false, frozen: false, walked: 0, shown: 0, steps: 0, paid: 0, debt: 0, jumps: 0 }; // walked, shown — мс ходьбы и показов, для замера длины партии

function hooks() {
  window.OTLIV = {
    G, PLAY, C, errors, state: () => ({ mode, titled, time: clock.now(), walked: G.walked, shown: G.shown, day: S.day, money: S.money, up: { ...S.up }, seed: S.seed, taken: Object.keys(S.taken).length, busy: busy > clock.now(), lesson: ui.lesson(), learned: Object.keys(mem.learned), auto: !!walk.auto, held: input.held(), inputMode: input.mode(), sound: audio.state, errors: errors.length,
      run: S.run && { x: S.run.x, y: S.run.y, t: S.run.t, water: S.run.water, bag: S.run.bag.length, lens: S.run.lens, cut: S.run.cut, bell: S.run.bell, warned: S.run.warned, margin: C.wayHome(S).margin } }),
    get S() { return S; }, audio, project: (x, y) => { const p = view.project(x, y), r = stage(); return [p.px + r.left, p.py + r.top]; }, heroAt: () => { const p = view.spot('hero'), r = stage(); return [p.px + r.left, p.py + r.top]; }, stats: () => view.stats(),
    step: (dx, dy) => { const now = clock.now(); flush(Infinity); busy = 0; if (!S.run) begin(now); doStep({ dx, dy }, now); flush(Infinity); return S.run; }, tap: (x, y) => tapped({ x, y, item: S.world.items.find(o => o.x === x && o.y === y && !S.taken[o.id])?.id || null }),
    goto, day: atDay, stage: (seed, k) => { use(stageGame(seed, k)); teachAll(); goHome(); return window.OTLIV.state(); }, unlockAll, reset, speed: x => { clock.set(x); return x; }, drive: (sec, dt = 16) => { G.frozen = true; for (let i = 0; i < sec * 1000 / dt; i++) { clock.skip(dt); safeTick(); } G.frozen = false; return window.OTLIV.state(); },
    async play(n = 1) { const B = await import('./bots.js'); const r = C.mulberry32(S.seed * 31 + S.day); goHome(); for (let i = 0; i < n && !S.done; i++) { B.playDay(S, B.BOTS['обычный'], r); if (!S.done) B.shop(S); } teachAll(); goHome(); save(); return window.OTLIV.state(); },
  };
}
function reset() { const { mute, lang } = mem; mem = { ...fresh(), mute, lang }; G.first = 0; use(C.newGame(1)); goHome(true); save(); log('event', 'reset'); }

const script = src => new Promise((ok, no) => { const e = document.createElement('script'); e.src = src; e.onload = ok; e.onerror = () => no(new Error('не загрузился ' + src)); document.head.append(e); });
async function start() {
  mem = readSave(); S = (mem.game && C.load(mem.game)) || C.newGame(1); audio = createAudio(n => log('sound', n)); audio.setMute(mem.mute); const canvas = $('#cv'), plain = VIEW.includes('plain') || /plain/.test(hash());
  const opts = { quality: 'auto', onProgress: p => { $('#load i').style.transform = `scaleX(${p})`; } };
  try { if (!plain) await script('./vendor/three.js'); view = await (await import(plain ? './plainview.js' : VIEW)).createView(canvas, opts); const miss = NEEDS.filter(k => typeof view[k] !== 'function'); if (miss.length) throw new Error('в картинке нет: ' + miss.join(', ')); } catch (e) { if (plain) throw e; errors.push('картинка: ' + (e.stack || e)); console.error(e); const c = canvas.cloneNode(); canvas.replaceWith(c); view = await (await import('./plainview.js')).createView(c, opts); }
  ui = createUI({ buy, ring, give: surrender, coin: i => audio.play.coin(i), open: () => { walk.auto = null; input.drop(); audio.play.tap(); }, closed: () => { lastAct = clock.now(); save(); }, state: () => ({ mute: mem.mute, unlock: !!mem.mine, run: !!S.run }), sound: () => { mem.mute = !mem.mute; audio.setMute(mem.mute); save(); }, lang: () => { mem.lang = mem.lang === 'ru' ? 'en' : 'ru'; ui.setLang(mem.lang); save(); },
    unlock: () => unlockAll(), belt: k => { use(stageGame(S.seed, k)); S.money = 999; goHome(); save(); }, shore: n => { use(stageGame(n, 0)); goHome(); save(); }, reset, morning: () => goHome(), next: () => { use(C.newGame(S.seed + 1)); goHome(); save(); } });
  input = createInput($('#stage'), { enabled: () => busy <= clock.now() && !ui.busy() && (mode === 'home' || mode === 'run'), hero: heroOnScreen, pace: () => clock.speed, moving: () => walk.until > clock.now() || !!walk.auto, pick: (x, y) => view.pick(x, y),
    on: { down() { firstTouch = true; audio.wake(); hideHand(); walk.auto = null; walk.blockKey = ''; walk.steer = newSteer(); lastAct = clock.now() + PLAY.handGap; if (titled) { titled = false; ui.title(false); log('screen', 'home'); } }, release() { lastAct = clock.now(); }, tap: tapped, flick(vx, vy) { if (busy <= clock.now()) walk.flick = { vx, vy }; }, key(c) { if (c === 'Space') ring(); if (c === 'Escape') ui.openSheet(); } } });
  addEventListener('pointerup', () => audio.wake(), true); ui.setLang(mem.lang); view.setWorld(S); view.warm(); audio.prepare(); hooks(); goHome(true); { const h = hash().split('&').find(h => h && h !== 'plain' && h !== 'gfx'); if (h) goto(h); } if (S.done && mode === 'home') ui.finale(S.day);
  addEventListener('hashchange', () => { const h = hash().split('&').find(h => h !== 'plain' && h !== 'gfx'); if (h) goto(h); }); addEventListener('popstate', () => { if (mode === 'run' && guarded === location.hash) { guarded = false; ui.openSheet(); guardHistory(); } });
  raf(); setInterval(() => { if (!G.frozen && performance.now() - lastRaf > 60) safeTick(); }, 40); $('#load').hidden = true; log('event', 'ready', plain ? 'plain' : 'gfx');
}
start().catch(e => { errors.push(String(e.stack || e)); console.error(e); const l = $('#load'); l.classList.add('bad'); l.onclick = () => location.reload(); });
