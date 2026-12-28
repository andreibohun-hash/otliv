/* =====================================================================
   Палец. Два привычных жеста, как на карте в телефоне:
   ткнул — герой идёт туда сам (пока палец лежит на месте, видно путь и цену);
   повёл — берег прокручивается, чтобы посмотреть, что дальше. Правил игры здесь нет.
   on.aim(hit | null) — палец указывает сюда (или жест отменён);  on.go(hit) — отпустил;
   on.pan(dy) — повели на dy пикселей вниз;
   on.busy() — касание, когда идёт сцена: её можно ускорить;       on.nudge(dx, dy), on.key(code) — клавиши
   ===================================================================== */
const SLOP = 14; // px: меньше — палец просто дрогнул, это тап
export function createInput(el, { on, pick, enabled }) {
  let p = null;
  const local = e => { const b = el.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  function down(e) {
    if (e.pointerType === 'mouse' && e.button) return; e.preventDefault(); if (p && p.id !== e.pointerId) return; // второй палец не мешает первому
    on.wake(); if (!enabled()) { on.busy(); return; }
    const [x, y] = local(e); p = { id: e.pointerId, x, y, x0: x, y0: y, pan: false }; try { el.setPointerCapture(e.pointerId); } catch { /* палец уже ушёл */ } on.aim(pick(x, y));
  }
  function move(e) { if (!p || p.id !== e.pointerId) return; if (e.pointerType === 'mouse' && !e.buttons) return up(e); const [x, y] = local(e);
    if (!p.pan && Math.hypot(x - p.x0, y - p.y0) > SLOP) { p.pan = true; p.y = y; on.aim(null); } if (p.pan) { on.pan(y - p.y); p.x = x; p.y = y; } }
  function up(e) { if (!p || p.id !== e.pointerId) return; const q = p; p = null; if (!q.pan) on.go(pick(q.x0, q.y0)); }
  function cancel(e) { if (!p || (e && e.pointerId !== undefined && p.id !== e.pointerId)) return; p = null; on.aim(null); } // звонок, шторка, жест системы: никуда не идём
  el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', cancel); el.addEventListener('lostpointercapture', cancel); el.addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('blur', () => cancel()); addEventListener('pagehide', () => cancel()); document.addEventListener('visibilitychange', () => { if (document.hidden) cancel(); });
  for (const t of ['touchstart', 'touchmove', 'gesturestart', 'dblclick']) el.addEventListener(t, e => e.preventDefault(), { passive: false });
  addEventListener('keydown', e => { const k = KEYS[e.code]; if (k) { on.wake(); if (enabled()) on.nudge(...k); e.preventDefault(); } else on.key?.(e.code); });
  return { held: () => !!p, again() { if (p && !p.pan) on.aim(pick(p.x0, p.y0)); }, drop() { p = null; } }; // again: герой или камера сдвинулись, а палец лежит
}
const KEYS = { ArrowUp: [0, 1], KeyW: [0, 1], ArrowDown: [0, -1], KeyS: [0, -1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] };
