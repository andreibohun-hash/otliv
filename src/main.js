/* =====================================================================
   Отлив — игра целиком: палец → ядро → картинка, экраны, звук, сохранение.
   Правила — только в sea.js. Здесь — темп, порядок показа и подсказки.
   Круг игры: море ушло → бегаешь по дну и собираешь → прилив гонит домой → в маяке мастеришь → снова отлив, дальше прежнего.
   ===================================================================== */
import * as M from './sea.js';
import { createInput } from './input.js';
import { createUI, ICON } from './ui.js';
import { createMarks } from './marks.js';
import { createAudio } from './audio.js';

const VIEW = './gfx/view.js';                            // картинка; строка замеров — по #perf
const { SEA, KINDS } = M;
export const PLAY = {
  dt: 1 / 60,                                            // шаг ядра, с
  repath: 0.5,                                           // с: пока герой бежит к точке сам, дорога пересчитывается — вода меняется
  stride: 0.92,                                          // метров между звуками шагов
  near: 7.5,                                             // в скольких метрах видно, что лежит в находке
  lampSea: 2.4,                                          // пока горит сцена лампы, море уходит во столько раз быстрее
  rush: 8,                                               // во столько раз быстрее идёт сцена после тапа
  idle: 6000,                                            // мс покоя, после которых рука покажет джойстик снова
  hot: 4,                                                // с: вода так близко — пора бежать
};
const KEY = 'otliv.v3', $ = s => document.querySelector(s), hash = () => location.hash.slice(1), clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const errors = [], log = (kind, name, info = '') => console.log('[game] ' + JSON.stringify({ t: +(clock.now() / 1000).toFixed(3), kind, name, info: String(info) }));

/* ---------- часы: абсолютные, скорость меняется без скачка; boost — ускорение сцены тапом ---------- */
const clock = { speed: 1, boost: 1, real: performance.now(), at: performance.now(), get rate() { return this.speed * this.boost; }, now() { return this.at + (performance.now() - this.real) * this.rate; }, set(x, boost = 1) { const n = this.now(); this.real = performance.now(); this.at = n; this.speed = x; this.boost = boost; }, skip(ms) { this.at += ms; } };

/* ---------- сохранение ---------- */
let mem = null; const fresh = () => ({ v: 3, game: null, learned: {}, mute: false, lang: /^(ru|uk|be|kk)/i.test(navigator.language || '') ? 'ru' : 'en', mine: null });
function readSave() { try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && d.v === 3) return { ...fresh(), ...d }; } catch { /* пусто или битый сейв */ } return fresh(); }
function save() { mem.game = M.dump(S); try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch { /* приватный режим: играем без сохранения */ } }

let S, view, ui, marks, audio, input, mode = 'load', due = [], scene = null, auto = null, risk = false, last = 0, lastAct = 0, firstTouch = false, stride = 0, dry = 0; // mode: title | play | final
const stage = () => $('#stage').getBoundingClientRect(), learned = k => !!mem.learned[k], learn = k => { if (!mem.learned[k]) { mem.learned[k] = 1; log('event', 'learned', k); } };
const later = (t, f) => { let i = due.length; while (i && due[i - 1].at > t) i--; due.splice(i, 0, { at: t, f }); }, flush = now => { while (due.length && due[0].at <= now) { const d = due.shift(); d.f(d.at); } };
const frozen = () => ui.busy() || mode !== 'play' || S.done || (scene && scene.name !== 'lampUp');

/* =====================================================================
   КУДА БЕЖАТЬ: джойстик важнее; тап и кнопка «К маяку» ведут героя сами
   ===================================================================== */
function control(dt) { if (scene) return [0, 0]; const v = input.vec(); if (v[0] || v[1]) { auto = null; lastAct = clock.now(); if (!learned('move')) { learn('move'); lastAct = clock.now(); } return v; } return auto ? follow(dt) : [0, 0]; }
function toward(x, y, stop) { const dx = x - S.hero.x, dy = y - S.hero.y, d = Math.hypot(dx, dy); if (d < stop) return null; const k = Math.min(1, d * 3 + .15); return [dx / d * k, dy / d * k]; }
function follow(dt) { const a = auto, h = S.hero; a.t += dt; if (a.t > 40) return stop(); lastAct = clock.now();
  if (S.room) return toward(a.x, a.y, .1) || stop();
  if (a.home && Math.hypot(h.x - SEA.yard.gate[0], h.y - SEA.yard.gate[1]) < 1) return toward(...SEA.yard.door, .05) || stop();
  a.age += dt; if (!a.cells || a.age > PLAY.repath) { a.age = 0; const p = M.path(S, h.x, h.y, a.home ? SEA.yard.gate[0] : a.x, a.home ? SEA.yard.gate[1] : a.y); if (!p) { refuse(); return stop(); } a.cells = p; }
  while (a.cells.length && Math.hypot(a.cells[0][0] - h.x, a.cells[0][1] - h.y) < .42) a.cells.shift(); return a.cells.length ? toward(...a.cells[0], .01) : a.home ? toward(...SEA.yard.gate, .05) || stop() : toward(a.x, a.y, .12) || stop(); }
function stop() { auto = null; return [0, 0]; }
function refuse() { audio.play.no(); buzz(12); ui.hint('sea', 1600); log('event', 'refuse'); }
function homeward() { if (S.room || scene || S.done) return; auto = { home: true, t: 0, age: 0 }; audio.play.tap(); log('input', 'home'); }
function tap(px, py) { if (scene || S.done) return; lastAct = clock.now();
  if (S.room) { let best = null, bd = 74; for (const n of ['bench', 'lamp', 'bed', 'door']) { const p = view.spot(n === 'door' ? 'exit' : n), d = Math.hypot(p.px - px, p.py - py); if (d < bd) { bd = d; best = n; } }
    if (best === 'door') auto = { x: 0, y: SEA.room.y0 - .4, t: 0 }; else if (best) { const [x, y] = SEA.room.spots[best], l = Math.hypot(x, y); auto = { x: x * (1 - .86 / l), y: y * (1 - .86 / l), t: 0 }; } else { const q = view.pickRoom(px, py); if (!q) return; auto = { x: clamp(q.x, -SEA.room.x, SEA.room.x), y: clamp(q.y, SEA.room.y0 + .15, SEA.room.y1), t: 0 }; } audio.play.tap(); log('input', 'tap', best || 'room'); return; }
  const h = view.pick(px, py); if (!h) return; const near = Math.hypot(h.x - SEA.yard.tower[0], h.y - SEA.yard.tower[1]) < 2.2 || h.y < -1; if (near) return homeward(); audio.play.tap(); auto = { x: h.x, y: h.y, t: 0, age: 0 }; log('input', 'tap', h.x + ',' + h.y); }

/* =====================================================================
   ВРЕМЯ
   ===================================================================== */
function sim(dt) { const [mx, my] = control(dt), x = S.hero.x, y = S.hero.y, inside = S.room, ev = M.tick(S, scene?.name === 'lampUp' ? dt * PLAY.lampSea : dt, mx, my), now = clock.now(); for (const e of ev) show(e, now);
  if (S.room !== inside || S.done) return; stride += Math.hypot(S.hero.x - x, S.hero.y - y); if (stride > PLAY.stride) { stride = 0; audio.play.step({ wade: !inside && M.depth(S, S.hero.x, S.hero.y) > .5, road: inside || M.onRoad(S, S.hero.x, S.hero.y) }); G.steps++; } }
let riskAt = 0; function danger(now) { if (now - riskAt < 200 && riskAt <= now) return; riskAt = now; const h = S.hero, p = M.phase(S).name, was = risk; risk = mode === 'play' && !S.room && !scene && !S.done && h.y > 1.5 && (S.breath < .7 || (p === 'flood' && S.held <= 0 && (M.comesIn(S, h.y) < PLAY.hot || M.homeTime(S) === Infinity)) || p === 'high'); if (risk !== was) view.danger(risk); }

/* =====================================================================
   ПОКАЗ СОБЫТИЙ
   ===================================================================== */
// Сцена (волна, лампа, финал): тап её торопит. Часы у игры и картинки одни, поэтому ничего не рассинхронится.
const startScene = (name, now, ms) => { scene = { name, end: now + ms }; auto = null; input.drop(); marks.clear(); };
function rush() { const now = clock.now(); if (!scene || now >= scene.end || scene.rushed) return; scene.rushed = true; clock.set(clock.speed, PLAY.rush); log('input', 'rush', scene.name); }
function endScene(now) { if (scene && now >= scene.end) { const s = scene; scene = null; if (clock.boost !== 1) clock.set(clock.speed); s.name === 'lampUp' && ui.blink(); lastAct = now; ui.live(mode === 'play'); refresh(); } }
function refresh() { view.sync(S); ui.sync(S); }
const loot = type => Object.entries(SEA.loot[type]);
function show(e, now) {
  const ms = view.event({ ...e, at: now }) || 0; if (e.k !== 'pick' && e.k !== 'spot') log('event', e.k, JSON.stringify(e).slice(0, 120));
  switch (e.k) {
    case 'pick': { const o = S.bag[S.bag.length - 1], L = loot(e.type); audio.play.pick({ value: L.reduce((a, [, n]) => a + n, 0) }); buzz(10); L.forEach(([k, n], i) => marks.float(() => view.spot('head'), '+' + n, k, now + i * 160)); refresh(); ui.got(); log('event', 'pick', o.type); learn('pick'); if (S.bag.length >= SEA.bag[S.up.bag]) { ui.full(); ui.hint('full', 3200); } break; }
    case 'full': audio.play.full(); ui.full(); ui.hint('full', 2600); buzz(20); break;
    case 'lens': audio.play.lens(); buzz([15, 40, 25]); refresh(); ui.hint('lens', 4200); break;
    case 'flood': audio.play.bell(); buzz([30, 60, 30]); if (!S.room) ui.hint('flood', 3800); break;
    case 'tower': audio.play.tower(); buzz([40, 30, 40]); ui.hint('tower', 3000); break;
    case 'enter': { auto = null; learn('home'); const brought = e.items.length || S.lensHome; if (brought) learn('brought'); risk = false; view.danger(false); ui.blink(); ui.hint(null); marks.clear(); refresh(); audio.play.home(); G.shown += ui.deliver(e.items, view.spot('hero')) || 0; save(); break; }
    case 'leave': auto = null; ui.blink(); ui.dock(null); refresh(); learn('out'); break;
    case 'spot': ui.dock(e.name); if (e.name) audio.play.tap(); break;
    case 'day': refresh(); save(); if (!e.lamp && !(scene && scene.name === 'swept')) ui.hint('morning', 3200); if (S.room && !e.lamp && e.slept) ui.blink(900); break;
    case 'buy': audio.play.buy(); buzz(25); learn('craft'); refresh(); save(); break;
    case 'lampUp': learn('craft'); learn('lamp'); refresh(); startScene('lampUp', now, ms); ui.blink(); ui.live(false); ui.hint(null); view.camera('lamp'); audio.play.lampUp(); buzz([20, 50, 40, 50, 80]); later(now + 1500, () => ui.caption('light', ms - 2000)); later(now + ms, () => view.camera('run')); save(); break;
    case 'swept': startScene('swept', now, ms); risk = false; view.danger(false); audio.play.swept(); buzz([60, 40, 90]); ui.live(false); ui.hint(null); save(); later(now + ms, () => { ui.hint('swept', 4200); }); break;
    case 'final': startScene('final', now, ms); mode = 'final'; risk = false; view.danger(false); audio.play.final(); ui.live(false); ui.bare(); ui.dock(null); ui.hint(null); view.camera('final'); log('screen', 'final'); save(); later(now + ms, () => ui.finale(S.day)); break;
  }
}
function craft(what) { if (scene) return false; const ev = M.craft(S, what); if (!ev.length) { audio.play.no(); return false; } const now = clock.now(); for (const e of ev) show(e, now); log('event', 'craft', what + ' ' + S.up[what]); return true; }
function sleep() { if (scene) return false; const ev = M.sleep(S); if (!ev.length) { audio.play.no(); return false; } audio.play.home(); learn('slept'); for (const e of ev) show(e, clock.now()); return true; }

/* =====================================================================
   ПОДСКАЗКИ: стрелка показывает куда, рука — как, одна строка — зачем. Каждая — пока не сделаешь сам
   ===================================================================== */
const crafts = () => ['bag', 'boots', 'road'].filter(w => M.canCraft(S, w)), nearest = () => { let b = null, bd = 1e9; const e = M.edge(S); for (const o of M.visible(S)) { if (o.y > e) continue; const d = Math.hypot(o.x - S.hero.x, o.y - S.hero.y); if (d < bd) { bd = d; b = o; } } return b; };
let guide = null, lessonKey = '', guideAt = 0;
function lesson(now) { // → { say, hand, to } — to: точка берега { x, y } или станция
  if (scene || ui.busy() || mode === 'final') return null; const p = M.phase(S).name, novice = S.day <= 2, door = { x: SEA.yard.door[0], y: SEA.yard.door[1] };
  if (!learned('move') || (mode === 'title')) return { id: mode === 'title' ? 'title' : 'move', say: mode === 'title' ? null : 'move', hand: 'joy' };
  if (!S.room) { if (S.lens) return { id: 'lens', to: door }; if (risk || (p === 'flood' && novice)) return { id: 'run', to: door }; if (S.day > 3 && learned('craft')) return null;
    if (!learned('pick')) { const o = nearest(); return o && { id: 'pick', say: 'pick', to: o }; } if (!learned('brought') && (S.bag.length >= 3 || S.bag.length >= SEA.bag[S.up.bag])) return { id: 'bring', say: 'bring', to: door }; if (S.bag.length >= SEA.bag[S.up.bag] && novice) return { id: 'bring', to: door };
    if (novice && !learned('craft')) { const o = nearest(); return o && { id: 'pick', to: o }; } return null; }
  const at = S.spot; if (M.canCraft(S, 'lamp')) return at === 'lamp' ? { id: 'fire', hand: 'lamp' } : { id: 'lensIn', say: 'lensIn', to: 'lamp' };
  if (!learned('craft') && crafts().length) return at === 'bench' ? { id: 'make', say: 'make', hand: crafts()[0] } : { id: 'bench', say: 'bench', to: 'bench' };
  if ((p === 'flood' || p === 'high') && S.day <= 3 && !crafts().length) return at === 'bed' ? { id: 'sleep', hand: 'sleep' } : { id: 'bed', say: 'bed', to: 'bed' };
  if (p !== 'flood' && p !== 'high' && novice && !crafts().length) return { id: 'out', say: learned('craft') ? 'out' : 'more', to: 'exit' }; return null; }
function lessons(now) { if (now - guideAt < 120 && now >= guideAt) return; guideAt = now; let L = lesson(now); if (!L && !S.room && mode === 'play' && S.day === 1 && now - lastAct > PLAY.idle) L = { id: 'move', hand: 'joy' }; guide = L && L.to ? L.to : null; const k = L ? L.id + (L.hand || '') : ''; if (k === lessonKey) return; const old = lessonKey; lessonKey = k;
  if (!L) { ui.teach(null); if (old) ui.hint(null); return; } ui.teach(L.hand ? { id: L.id, joy: L.hand === 'joy', at: L.hand === 'joy' ? () => { const r = stage(); return { px: r.width / 2, py: r.height - 190 }; } : () => ui.card(L.hand) } : null, now + (L.hand === 'joy' ? 0 : 250)); if (L.say) ui.hint(L.say, Infinity); else if (ui.hinted() && !['flood', 'full', 'swept', 'lens', 'morning', 'tower'].includes(ui.hinted())) ui.hint(null); log('event', 'coach', L.id); }

/* =====================================================================
   ПОМЕТКИ
   ===================================================================== */
function draw(now) { const d = { now, stick: input.stick(), roof: SEA.bag[S.up.bag] > 8 ? 138 : 118 }; if (scene || mode !== 'play') return marks.draw(mode === 'title' ? d : { now }); const h = S.hero, H = view.spot('hero');
  if (S.room) { const p = M.phase(S).i > 1, item = (n, icon, on, hot) => ({ ...view.spot(n), icon, on, now: hot, dim: !on && !hot }); d.spots = [item('bench', 'hammer', S.spot === 'bench', crafts().length > 0), item('lamp', 'lens', S.spot === 'lamp', M.canCraft(S, 'lamp')), item('bed', 'moon', S.spot === 'bed', p && !crafts().length), item('exit', 'door', false, false)]; if (typeof guide === 'string') d.guide = { ...view.spot(guide), hero: H }; }
  else { const e = M.edge(S); d.items = M.visible(S).filter(o => o.y < e + .3 && Math.hypot(o.x - h.x, o.y - h.y) < PLAY.near).map(o => { const [k, n] = loot(o.type)[0], r = Math.hypot(o.x - h.x, o.y - h.y); return { ...view.project(o.x, o.y), kind: o.type === 'chest' ? 'chest' : k, n: o.type === 'chest' ? 0 : n, k: clamp((PLAY.near - r) / 1.6, 0, 1) * clamp((r - .5) / .5, 0, 1) }; }).sort((a, b) => a.py - b.py);
    if (S.hold) d.hold = { ...view.project(S.hold.x, S.hold.y), k: S.hold.t / S.hold.need }; if (S.breath < .985) d.breath = { px: H.px + 34, py: H.py - 34, k: S.breath }; if (guide && typeof guide === 'object') d.guide = { ...(guide.id ? view.project(guide.x, guide.y) : view.spot('door')), hero: H }; if (auto && !auto.home && auto.cells) d.aim = view.project(auto.x, auto.y);
    const L = S.up.lamp === 4 ? S.world.goal : M.nextLens(S); const n = L && Math.round(Math.hypot(L.x - h.x, L.y - h.y)); if (L && !S.taken[L.id] && L.y < SEA.reach[S.up.lamp] && learned('craft') && !risk && M.phase(S).i < 2 && n > 1) { const w = ui.word(S.up.lamp === 4 ? 'goal' : 'prize'); d.far = [{ ...view.project(L.x, L.y), text: ui.word('far', w, n), name: w, icon: S.up.lamp === 4 ? 'house' : 'lens', hot: true }]; } }
  marks.draw(d); }

/* =====================================================================
   КАДР
   ===================================================================== */
function tick() { const now = clock.now(); let left = clamp((now - last) / 1000, 0, .1 * Math.max(1, clock.rate)); last = now; endScene(now); flush(now);
  while (left > 1e-6 && !frozen()) { const h = Math.min(left, PLAY.dt); sim(h); left -= h; }
  danger(now); if (mode === 'play' && !scene) ui.clock(S, risk || (!S.room && M.phase(S).name === 'flood' && S.hero.y > 3)); if (risk && S.breath < .7) ui.hint('deep', 900); lessons(now); view.frame(now); draw(now); ui.frame(now);
  if (now - soundAt > 200 || soundAt > now) { soundAt = now; const p = M.phase(S).name; audio.frame(S.room ? 5 : clamp(M.edge(S) - S.hero.y, 0, 6), S.up.lamp, risk || (p === 'flood' && !S.room), S.held > 0); } }
let soundAt = 0; function safeTick() { try { tick(); } catch (e) { if (errors.length < 30) { errors.push(String(e && e.stack || e)); console.error(e); } } }
let lastRaf = 0; function raf() { const p = performance.now(); if (perf) perf.add(p - lastRaf, p); requestAnimationFrame(raf); lastRaf = performance.now(); if (!G.frozen) safeTick(); }
const buzz = p => { if (!mem.mute && firstTouch) try { navigator.vibrate?.(p); } catch { /* нет моторчика */ } };
// Telegram на iOS закрывает страницу свайпом вправо, если ей некуда вернуться назад.
let guarded = false; function guardHistory() { if (guarded !== false || window.top !== window) return; guarded = location.hash; try { window.history.pushState({ run: 1 }, ''); } catch { /* песочница */ } }

/* =====================================================================
   ЭКРАНЫ И ЧИТ
   ===================================================================== */
function use(game) { S = game; due = []; scene = null; auto = null; risk = false; stride = 0; guide = null; lessonKey = ''; if (clock.boost !== 1) clock.set(clock.speed); input?.drop(); marks?.clear(); ui.hint(null); ui.teach(null); ui.dock(null); ui.hideEnd(); view.setWorld(S); view.danger(false); last = clock.now(); lastAct = last; }
function play() { mode = 'play'; ui.title(false); ui.live(true); view.camera('run'); refresh(); last = lastAct = clock.now(); log('screen', S.room ? 'room' : 'run'); }
function menu() { mode = 'title'; ui.title(true); ui.live(false); view.camera(S.room ? 'room' : 'title'); refresh(); log('screen', 'menu'); }
const STAGES = [{ day: 1, up: [0, 0, 0, 0] }, { day: 3, up: [1, 1, 1, 1] }, { day: 6, up: [2, 1, 2, 2] }, { day: 9, up: [3, 2, 3, 3] }, { day: 14, up: [4, 3, 4, 4] }]; // день, маяк, сапоги, рюкзак, мостки
function stageGame(seed, k, day) { const d = M.dump(M.newGame(seed)), t = STAGES[k]; if (!k && !day) return M.newGame(seed); const g = M.newGame(seed), w = g.world; [g.up.lamp, g.up.boots, g.up.bag, g.up.road] = t.up; g.day = day || t.day; g.time = 0; g.open = SEA.reach[k]; for (const n of KINDS) g.stock[n] = k * 3; for (let i = 0; i < k; i++) g.taken[w.lens[i].id] = true; const from = k ? SEA.reach[k - 1] * .75 : 0; for (const o of w.items) if (o.y < from) g.taken[o.id] = true; return M.load({ ...M.dump(g), v: d.v }); } // берег позади обобран
function atDay(n) { let k = 0; while (k < 4 && STAGES[k + 1].day <= n) k++; use(stageGame(S.seed, k, n)); teachAll(); play(); }
function teachAll() { for (const k of ['move', 'pick', 'home', 'brought', 'craft', 'out', 'slept', 'lamp']) mem.learned[k] = 1; }
function unlockAll(v = !mem.mine) { if (v && !mem.mine) { mem.mine = { game: M.dump(S), learned: { ...mem.learned } }; teachAll(); use(stageGame(S.seed, 4)); for (const n of KINDS) S.stock[n] = 99; } else if (!v && mem.mine) { const m = mem.mine; mem.mine = null; mem.learned = m.learned; use(M.load(m.game)); } play(); save(); log('event', 'unlockAll', v); }
function at(phase, k = 0) { const D = [SEA.ebb, SEA.low, SEA.flood].map(a => a[S.up.lamp]); S.time = { ebb: 0, low: D[0], flood: D[0] + D[1], high: D[0] + D[1] + D[2] }[phase] + k; } // поставить море на нужную часть суток
function put(x, y) { if (S.room) M.leave(S); S.room = false; S.hero = { x, y, vx: 0, vy: .01 }; view.snap(); view.sync(S); ui.dock(null); ui.sync(S); }
function inRoom(n) { S.room = true; const p = n && SEA.room.spots[n]; S.hero = p ? { x: p[0] * .42, y: p[1] * .42, vx: p[0] * .01, vy: p[1] * .01 } : { x: 0, y: -.7, vx: 0, vy: .01 }; view.snap(); view.sync(S); ui.sync(S); }
function goto(name) { const [k, v] = String(name).split('='); log('input', 'goto', name); const now = clock.now();
  if (k === 'menu') menu(); else if (k === 'unlock') unlockAll(true); else if (k === 'day') atDay(Math.max(1, +v || 1)); else if (k === 'stage') { use(stageGame(S.seed, clamp(+v || 0, 0, 4))); teachAll(); play(); }
  else if (k === 'run') { play(); at('low', 4); put(5, 5); } else if (k === 'flood') { play(); at('flood', 5); put(5, 7); } else if (k === 'night') { play(); at('high', 3); put(5, .1); }
  else if (k === 'room' || k === 'bench' || k === 'bed') { play(); if (k === 'bed') at('high', 2); inRoom(k === 'room' ? null : k); } else if (k === 'settings') { play(); ui.openSheet(); }
  else if (k === 'lamp') { play(); inRoom('lamp'); S.lensHome = true; for (const n of KINDS) S.stock[n] += 20; if (v) craft('lamp'); refresh(); }
  else if (k === 'swept') { play(); at('high', 1); put(5, 6); S.breath = .01; } else if (k === 'final') { use(stageGame(S.seed, 4)); play(); at('low', 1); const g = S.world.goal; put(g.x, g.y - 2.4); auto = { x: g.x, y: g.y, t: 0, age: 0 }; } else return false; return true; }
const G = { frozen: false, steps: 0, shown: 0 };

function hooks() { const px = p => { const r = stage(); return [p.px + r.left, p.py + r.top]; }; let bot = null;
  window.OTLIV = {
    G, PLAY, M, errors, state: () => ({ mode, day: S.day, time: S.time, phase: M.phase(S).name, left: M.phase(S).left, room: S.room, spot: S.spot, hero: { ...S.hero }, up: { ...S.up }, stock: { ...S.stock }, bag: S.bag.length, lens: S.lens, lensHome: S.lensHome, breath: S.breath, risk, scene: scene && scene.name, auto: !!auto, done: S.done, seed: S.seed, taken: Object.keys(S.taken).length, lesson: ui.lesson(), hint: ui.hinted(), guide: guide && (typeof guide === 'string' ? guide : guide.id || 'door'), learned: Object.keys(mem.learned), stick: input.stick(), sound: audio.state, errors: errors.length, swept: S.stats.swept, now: clock.now() }),
    get S() { return S; }, get view() { return view; }, audio, nearest, project: (x, y) => px(view.project(x, y)), spotAt: n => px(view.spot(n)), heroAt: () => px(view.spot('hero')), pick: (x, y) => view.pick(x, y), stats: () => view.stats(), rate: () => clock.rate,
    goto, at, put, inRoom, craft, sleep, play, homeward, day: atDay, stage: (seed, k) => { use(stageGame(seed, k)); teachAll(); play(); return window.OTLIV.state(); }, unlockAll, reset, speed: x => { clock.set(x); return x; },
    // прогнать sec секунд кадрами по dt мс без ожидания
    drive(sec, dt = 16) { G.frozen = true; for (let i = 0; i < sec * 1000 / dt; i++) { clock.skip(dt); safeTick(); } G.frozen = false; return window.OTLIV.state(); },
    // бот вместо пальца: та же игра, те же кадры
    async bot(name = 'обычный', sec = 60, dt = 33) { const R = await import('./runner.js'); if (!bot || bot.S !== S) bot = { S, drive: R.makeRunner(S, R.BOTS[name], S.seed) }; if (mode === 'title') play(); teachAll(); const keep = input.vec; G.frozen = true; let v = [0, 0, null]; input.vec = () => [v[0], v[1]]; for (let i = 0; i < sec * 1000 / dt && !S.done; i++) { clock.skip(dt); if (!frozen() && !scene) { v = bot.drive(dt / 1000); if (v[2]) v[2][0] === 'craft' ? craft(v[2][1]) : sleep(); } safeTick(); } input.vec = keep; G.frozen = false; return window.OTLIV.state(); },
  }; }
function reset() { const { mute, lang } = mem; mem = { ...fresh(), mute, lang }; use(M.newGame(1)); menu(); save(); log('event', 'reset'); }

// Строка замеров по #perf: снимок экрана с телефона — уже отчёт.
let perf = null; const FLAGS = ['gfx', 'perf'], flag = n => hash().split('&').includes(n), screenOf = h => h.split('&').find(k => k && !FLAGS.includes(k));
function makePerf() { const el = document.createElement('div'); el.id = 'perf'; $('#frame').append(el); let list = [], at = 0, gpu = ''; try { const g = $('#cv').getContext('webgl2'), x = g.getExtension('WEBGL_debug_renderer_info'); gpu = g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER); } catch { gpu = '?'; }
  return { add(ms, p) { if (ms > 0 && ms < 1000) list.push(ms); if (p - at < 1000 || !list.length) return; at = p; const s = view.stats(), sum = list.reduce((a, b) => a + b, 0), worst = Math.max(...list), r = $('#cv').getBoundingClientRect(); el.textContent = `${Math.round(list.length * 1000 / sum)} к/с · худший ${worst.toFixed(0)} мс · вызовы ${s.calls} · треуг. ${(s.tris / 1000).toFixed(0)}к · масштаб ${(+s.scale || 1).toFixed(2)} · ${Math.round(r.width)}×${Math.round(r.height)}@${devicePixelRatio} · старт ${(startMs / 1000).toFixed(1)} с · ${gpu}`; list = []; } }; }
let startMs = 0; const progress = p => { $('#load i').style.transform = `scaleX(${Math.max(.04, p)})`; };
const script = src => new Promise((ok, no) => { const e = document.createElement('script'); e.src = src; e.onload = ok; e.onerror = () => no(new Error('не загрузился ' + src)); document.head.append(e); });
async function start() {
  mem = readSave(); S = (mem.game && M.load(mem.game)) || M.newGame(1); audio = createAudio(n => log('sound', n)); audio.setMute(mem.mute); progress(.1); await script('./vendor/three.js'); progress(.3); view = await (await import(VIEW)).createView($('#cv'), { quality: 'auto', onProgress: p => progress(.3 + .62 * p) }); marks = createMarks($('#marks'), ICON);
  ui = createUI({ craft, sleep, home: homeward, coin: i => audio.play.coin(i), open: () => { auto = null; input.drop(); audio.play.tap(); }, closed: () => { last = lastAct = clock.now(); if (mode === 'title') play(); save(); }, state: () => ({ mute: mem.mute, unlock: !!mem.mine }), sound: () => { mem.mute = !mem.mute; audio.setMute(mem.mute); save(); }, lang: () => { mem.lang = mem.lang === 'ru' ? 'en' : 'ru'; ui.setLang(mem.lang); save(); },
    unlock: () => unlockAll(), belt: k => { use(stageGame(S.seed, k)); for (const n of KINDS) S.stock[n] = 99; play(); save(); }, shore: n => { use(stageGame(n, 0)); play(); save(); }, reset, next: () => { use(M.newGame(S.seed + 1)); play(); save(); } });
  input = createInput($('#stage'), { enabled: () => !scene && !ui.busy() && mode !== 'final', on: { wake() { firstTouch = true; audio.wake(); if (mode === 'title') { play(); guardHistory(); } }, busy: rush, tap, key(c) { if (c === 'Space') homeward(); if (c === 'Escape') ui.openSheet(); } } });
  addEventListener('pointerup', () => audio.wake(), true); ui.setLang(mem.lang); view.setWorld(S); view.warm(); audio.prepare(); hooks(); last = clock.now(); menu(); { const h = screenOf(hash()); if (h) goto(h); } if (flag('perf')) perf = makePerf(); if (S.done) { mode = 'final'; ui.title(false); ui.finale(S.day); }
  addEventListener('hashchange', () => { const h = screenOf(hash()); if (h) goto(h); }); addEventListener('popstate', () => { if (mode === 'play' && guarded === location.hash) { guarded = false; ui.openSheet(); guardHistory(); } });
  raf(); setInterval(() => { if (!G.frozen && performance.now() - lastRaf > 60) safeTick(); }, 40); progress(1); requestAnimationFrame(() => requestAnimationFrame(() => { startMs = performance.now(); const l = $('#load'); l.classList.add('gone'); setTimeout(() => { l.hidden = true; }, 380); log('event', 'ready', Math.round(startMs) + ' мс'); })); // первый кадр уже на экране
}
start().catch(e => { errors.push(String(e.stack || e)); console.error(e); const l = $('#load'); l.classList.add('bad'); l.onclick = () => location.reload(); });
