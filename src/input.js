/* =====================================================================
   Палец. Джойстик под пальцем в любом месте экрана: повёл — герой бежит туда, чем дальше палец, тем быстрее.
   Палец ушёл далеко — круг подтягивается за ним, поэтому развернуться можно всегда. Короткий тап — «беги к этой точке».
   Правил игры здесь нет. vec() — куда и как сильно тянут: x вправо, y вперёд, к морю.
   on.wake() — любое касание;  on.busy() — касание во время сцены;  on.tap(x, y);  on.key(code)
   ===================================================================== */
export const STICK = { dead: 7, reach: 41, pull: 1.72, tap: 11, tapMs: 320 }; // px и мс
export function createInput(el, { on, enabled }) {
  let p = null; const keys = new Set();
  const local = e => { const b = el.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  function down(e) {
    if (e.pointerType === 'mouse' && e.button) return; e.preventDefault(); if (p && p.id !== e.pointerId) return; // второй палец не мешает первому
    on.wake(); if (!enabled()) { on.busy(); return; }
    const [x, y] = local(e); p = { id: e.pointerId, x, y, cx: x, cy: y, x0: x, y0: y, far: 0, at: performance.now() }; try { el.setPointerCapture(e.pointerId); } catch { /* палец уже ушёл */ }
  }
  function move(e) { if (!p || p.id !== e.pointerId) return; if (e.pointerType === 'mouse' && !e.buttons) return up(e); [p.x, p.y] = local(e); p.far = Math.max(p.far, Math.hypot(p.x - p.x0, p.y - p.y0));
    const dx = p.x - p.cx, dy = p.y - p.cy, d = Math.hypot(dx, dy), lim = STICK.reach * STICK.pull; if (d > lim) { p.cx = p.x - dx / d * lim; p.cy = p.y - dy / d * lim; } }
  function up(e) { if (!p || p.id !== e.pointerId) return; const q = p; p = null; if (q.far < STICK.tap && performance.now() - q.at < STICK.tapMs) on.tap(q.x0, q.y0); }
  function cancel(e) { if (!p || (e && e.pointerId !== undefined && p.id !== e.pointerId)) return; p = null; } // звонок, шторка, жест системы: герой встаёт
  const release = () => { cancel(); keys.clear(); };
  el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', cancel); el.addEventListener('lostpointercapture', cancel); el.addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('blur', release); addEventListener('pagehide', release); document.addEventListener('visibilitychange', () => { if (document.hidden) release(); });
  for (const t of ['touchstart', 'touchmove', 'gesturestart', 'dblclick']) el.addEventListener(t, e => e.preventDefault(), { passive: false });
  addEventListener('keydown', e => { if (KEYS[e.code]) { if (!e.repeat) on.wake(); if (enabled()) keys.add(e.code); e.preventDefault(); } else if (!e.repeat) on.key?.(e.code); }); addEventListener('keyup', e => keys.delete(e.code));
  function vec() { if (p) { const dx = p.x - p.cx, dy = p.y - p.cy, d = Math.hypot(dx, dy); if (p.far < STICK.dead || d < STICK.dead) return [0, 0]; const k = Math.min(1, d / STICK.reach); return [dx / d * k, -dy / d * k]; }
    let x = 0, y = 0; for (const c of keys) { x += KEYS[c][0]; y += KEYS[c][1]; } const m = Math.hypot(x, y); return m ? [x / m, y / m] : [0, 0]; }
  return { vec, held: () => !!p, stick: () => p && p.far >= STICK.dead ? { px: p.cx, py: p.cy, x: p.x, y: p.y } : null, drop() { p = null; keys.clear(); } };
}
const KEYS = { ArrowUp: [0, 1], KeyW: [0, 1], ArrowDown: [0, -1], KeyS: [0, -1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] };
