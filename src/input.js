/* =====================================================================
   Палец. Две части:
   1) createInput — касания, мышь и клавиши превращаются в «куда ведут» и «куда ткнули»;
   2) chooseStep — из восьми соседних клеток выбирает ту, что лучше всего ведёт в сторону пальца.
   Правил игры здесь нет: можно ли ступить и сколько стоит шаг, отвечает ядро.
   ===================================================================== */
import { DIRS, canStep, floodIn, roadCells, CFG as RULES } from './core.js';

export const TOUCH = {
  slop: 10,            // px: меньше — палец не двигался, это тап
  hold: 110,           // мс: дольше — палец «держит», герой пошёл
  tap: 300,            // мс: неподвижное касание короче этого — тап по земле (по находке тап любой длины)
  stick: 22,           // px: протянули дальше и явно не туда, где герой, — ведём от точки касания
  stickTurn: 75,       // градусы: с какого расхождения жест считается «от точки касания»
  leash: 54,           // px: точка касания тянется за пальцем не дальше этого
  dead: 13,            // px: мёртвая зона вокруг точки касания
  wakeUp: 60,          // px: столько должен проехать палец, лежащий с прошлого похода, чтобы снова повести
  near: 0.5,           // доля клетки: палец на герое — стоим
};

export const STEER = {
  min: 0.2,            // косинус: шаг дальше 78° от пальца не предлагается
  snap: 9,             // градусы: почти ровно вдоль оси или диагонали — ровно
  drift: 0.5,          // насколько сильно выправлять накопленный увод вбок
  wade: 0.2,           // мокрая клетка хуже сухой на столько
  rail: 0.7,           // герой на мостках и палец примерно вдоль них (косинус) — ведут сами мостки, даже на изгибе
  roadHome: 0.5, roadOut: 0.35, // мостки притягивают; к дому сильнее
  find: 0.22,          // находка на соседней клетке притягивает
  dry: 0.03,           // при равных — туда, где вода придёт позже
  same: 0.05,          // и в ту же сторону, куда скользили
  keep: 30,            // градусы: палец повернул меньше — направление прежнее, на пройденные клетки не возвращаемся
  detour: 4,           // длина обхода препятствия, клеток
};

const rad = Math.PI / 180;
export const newSteer = () => ({ hx: 0, hy: 0, e: 0, side: 0, seen: new Set() });

/* hx, hy — направление пальца в клетках берега (y — в море). m — память между шагами одного касания.
   Возвращает { dx, dy } или { stop: why } — упёрлись, why: 'deep' | 'solid' | 'edge'. */
export function chooseStep(S, hx, hy, m) {
  const r = S.run, W = S.world.W, len = Math.hypot(hx, hy); if (!r || !len) return { stop: 'edge' };
  hx /= len; hy /= len;
  if (hx * m.hx + hy * m.hy < Math.cos(STEER.keep * rad)) { m.hx = hx; m.hy = hy; m.e = 0; m.seen.clear(); }
  m.seen.add(r.y * W + r.x);
  const a = Math.atan2(hy, hx), q = Math.round(a / (45 * rad)) * 45 * rad;
  if (Math.abs(a - q) < STEER.snap * rad) { hx = Math.cos(q); hy = Math.sin(q); m.e = 0; }
  const road = roadOf(S), room = r.bag.length < RULES.bag[S.up.bag];
  const rail = onRail(S, hx, hy, m); if (rail) { m.e = 0; return rail; }
  let best = null, bs = -Infinity, front = 'edge', fd = -2;
  for (const [dx, dy] of DIRS) {
    const l = Math.hypot(dx, dy), al = (dx * hx + dy * hy) / l; if (al < STEER.min) continue;
    const c = canStep(S, dx, dy); if (al > fd) { fd = al; front = c.ok ? '' : c.why; }
    const x = r.x + dx, y = r.y + dy, i = y * W + x; if (!c.ok || m.seen.has(i)) continue;
    const side = dx * hy - dy * hx, off = Math.abs(m.e + side), onRoad = road.has(i);
    let v = al - (onRoad ? 0 : STEER.drift * Math.max(0, off - 0.5));
    if (c.depth > 0) v -= STEER.wade;
    if (al > 0.5) { if (onRoad) v += hy < -0.5 ? STEER.roadHome : STEER.roadOut; if (findAt(S, x, y, room)) v += STEER.find; }
    v += STEER.dry * Math.min(30, floodIn(S, x, y)) / 30; if (m.side && Math.sign(side) === m.side) v += STEER.same;
    if (v > bs) { bs = v; best = { dx, dy, side, onRoad, straight: al > 0.92 }; }
  }
  if (!best) best = detour(S, hx, hy, m);
  if (!best) return { stop: front || 'deep' };
  m.e = best.onRoad || !best.straight && front ? 0 : m.e + best.side; m.side = Math.abs(best.side) > 0.3 ? Math.sign(best.side) : m.side;
  return best;
}
let roadKey = null, roadVal = null, roadList = [];
function roadOf(S) { const k = S.world, l = S.up.road; if (!roadKey || roadKey.k !== k || roadKey.l !== l) { roadKey = { k, l }; roadVal = new Set(roadList = roadCells(S)); } return roadVal; }
function onRail(S, hx, hy, m) { // куда мостки идут на ближайшие четыре клетки, в обе стороны
  const W = S.world.W, r = S.run, list = roadList, k = list.indexOf(r.y * W + r.x); if (k < 0) return null;
  for (const way of [-1, 1]) { const far = list[Math.max(0, Math.min(list.length - 1, k + way * 4))], next = list[k + way]; if (next === undefined || m.seen.has(next)) continue;
    const vx = far % W - r.x, vy = (far / W | 0) - r.y; if ((vx * hx + vy * hy) / Math.hypot(vx, vy) < STEER.rail) continue; const dx = next % W - r.x, dy = (next / W | 0) - r.y, room = S.run.bag.length < RULES.bag[S.up.bag];
    if (DIRS.some(([a, b]) => (a !== dx || b !== dy) && (a * hx + b * hy) / Math.hypot(a, b) > 0.8 && findAt(S, r.x + a, r.y + b, room))) return null; // палец точно на находке рядом
    if (canStep(S, dx, dy).ok) return { dx, dy, side: 0, onRoad: true, straight: true }; }
  return null;
}
function findAt(S, x, y, room) { const at = o => o.x === x && o.y === y && !S.taken[o.id]; return (room && S.world.items.some(at)) || (!S.run.lens && S.world.lens.some(at)); }

// Обход камня или лужи: короткий путь туда, где палец снова «впереди». Первый шаг проверяет ядро.
function detour(S, hx, hy, m) {
  const { W, L } = S.world, r = S.run, open = (x, y) => x >= 0 && x < W && y >= 0 && y < L && floodIn(S, x, y) > 0, seen = new Set([r.y * W + r.x]); let q = [{ x: r.x, y: r.y, d: null }];
  for (let k = 0; k < STEER.detour; k++) { const next = []; let win = null, ws = -Infinity;
    for (const n of q) for (const [dx, dy] of DIRS) { const x = n.x + dx, y = n.y + dy, i = y * W + x; if (seen.has(i) || m.seen.has(i) || !open(x, y) || (dx && dy && !open(n.x + dx, n.y) && !open(n.x, n.y + dy))) continue;
      if (!n.d && (!canStep(S, dx, dy).ok || (dx * hx + dy * hy) / Math.hypot(dx, dy) < -0.1)) continue;
      seen.add(i); const c = { x, y, d: n.d || { dx, dy } }, f = (x - r.x) * hx + (y - r.y) * hy, s = Math.abs((x - r.x) * hy - (y - r.y) * hx); next.push(c); if (f >= 1.4 && s <= 2.3 && f - s > ws) { ws = f - s; win = c; } }
    if (win) return { ...win.d, side: win.d.dx * hy - win.d.dy * hx, onRoad: false, straight: false }; q = next; }
  return null;
}

/* ---------- касания ----------
   on.down()            — палец лёг (рука-подсказка прячется);  on.tap(hit) — ткнули, hit = pick в момент касания
   on.flick(vx, vy)     — смахнули так быстро, что шага ещё не было
   hero()               — { px, py, cell } где герой на экране и сколько пикселей в клетке
   heading()            — { vx, vy } в пикселях экрана или null: спрашивает main перед каждым шагом */
export function createInput(el, { on, pick, hero, enabled, pace = () => 1, moving = () => false }) {
  let p = null; const keys = new Set(), now = () => performance.now();
  const local = e => { const b = el.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  const turn = (ax, ay, bx, by) => { const c = (ax * bx + ay * by) / ((Math.hypot(ax, ay) * Math.hypot(bx, by)) || 1); return Math.acos(Math.max(-1, Math.min(1, c))) / rad; };

  function down(e) {
    if (e.pointerType === 'mouse' && e.button) return; e.preventDefault();
    if (p) { if (p.id === e.pointerId) p = null; else return; } // второй палец не мешает первому
    const [x, y] = local(e); on.down(x, y); if (!enabled()) { p = { id: e.pointerId, mode: 'dead' }; return; }
    p = { id: e.pointerId, x0: x, y0: y, ax: x, ay: y, x, y, t0: now(), far: 0, mode: 'wait', calm: !moving(), steps: 0, // calm: герой стоял, только тогда жест может оказаться джойстиком
      hit: pick(x, y) };
    try { el.setPointerCapture(e.pointerId); } catch { /* палец уже ушёл */ }
  }
  function move(e) {
    if (!p || p.id !== e.pointerId || p.mode === 'dead') return; if (e.pointerType === 'mouse' && !e.buttons) return up(e);
    [p.x, p.y] = local(e); p.far = Math.max(p.far, Math.hypot(p.x - p.x0, p.y - p.y0));
  }
  function up(e) {
    if (!p || p.id !== e.pointerId) return; const q = p; p = null; if (q.mode === 'dead' || q.mode === 'rest') return;
    const still = q.far <= TOUCH.slop, held = now() - q.t0;
    if (still && (held < TOUCH.tap || q.hit?.item)) return on.tap(q.hit, held);
    if (!still && !q.steps) { const h = hero(), v = Math.hypot(q.x - q.x0, q.y - q.y0) > TOUCH.slop ? [q.x - q.x0, q.y - q.y0] : [q.x - h.px, q.y - h.py]; on.flick(v[0], v[1]); }
    on.release?.();
  }
  function cancel(e) { if (!p || (e && e.pointerId !== undefined && p.id !== e.pointerId)) return; p = null; on.release?.(); } // звонок, шторка, жест системы: стоим, тапа не было

  function heading() {
    if (keys.size) { let x = 0, y = 0; for (const k of keys) { x += KEYS[k][0]; y += KEYS[k][1]; } if (x || y) return { vx: x, vy: y, key: true }; }
    if (!p || p.mode === 'dead') return null;
    if (p.mode === 'rest') { if (Math.hypot(p.x - p.x0, p.y - p.y0) < TOUCH.wakeUp) return null; p.mode = 'follow'; p.steps = 1; }
    const h = hero(), fx = p.x - h.px, fy = p.y - h.py, sx = p.x - p.x0, sy = p.y - p.y0, drag = Math.hypot(sx, sy);
    if (p.mode === 'wait' || (p.mode === 'follow' && !p.steps)) {
      const apart = p.calm && drag > TOUCH.slop && turn(sx, sy, fx, fy) > TOUCH.stickTurn;
      if (apart && drag >= TOUCH.stick) { p.mode = 'stick'; p.ax = p.x0; p.ay = p.y0; }
      else if (p.mode === 'wait' && ((drag > TOUCH.slop && !apart) || now() - p.t0 >= TOUCH.hold / pace())) p.mode = 'follow';
      if (p.mode === 'wait') return null;
    }
    if (p.mode === 'stick') { let dx = p.x - p.ax, dy = p.y - p.ay; const l = Math.hypot(dx, dy); if (l > TOUCH.leash) { p.ax = p.x - dx / l * TOUCH.leash; p.ay = p.y - dy / l * TOUCH.leash; } return l < TOUCH.dead ? null : { vx: dx, vy: dy }; }
    return Math.hypot(fx, fy) < h.cell * TOUCH.near ? null : { vx: fx, vy: fy };
  }

  el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', cancel); el.addEventListener('lostpointercapture', cancel); el.addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('pointerup', up); addEventListener('blur', () => { keys.clear(); cancel(); }); addEventListener('pagehide', () => cancel());
  document.addEventListener('visibilitychange', () => { if (document.hidden) { keys.clear(); cancel(); } });
  for (const t of ['touchstart', 'touchmove', 'gesturestart', 'dblclick']) el.addEventListener(t, e => e.preventDefault(), { passive: false });
  addEventListener('keydown', e => { if (KEYS[e.code]) { if (!keys.size) on.down(-1, -1); keys.add(e.code); e.preventDefault(); } else on.key?.(e.code); });
  addEventListener('keyup', e => { keys.delete(e.code); });

  return { heading, stepped() { if (p) p.steps++; }, held: () => !!p && p.mode !== 'dead' && p.mode !== 'rest', mode: () => p?.mode || (keys.size ? 'keys' : null),
    drop() { if (p && p.mode !== 'dead') { p.mode = 'rest'; p.x0 = p.x; p.y0 = p.y; p.hit = null; } keys.clear(); } }; // дома палец, дошедший с похода, отдыхает: нужно новое касание или явное движение
}
const KEYS = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] };
