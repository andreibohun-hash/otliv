/* =====================================================================
   Пометки поверх берега: сколько стоит находка, путь точками (точка — это шаг), цель, цена пути, «+5».
   Обычный 2D-холст. Ничего не решает: рисует то, что дал main.js, по координатам картинки.
   ===================================================================== */
const INK = '#17363f', CREAM = '#fff2dd', AMBER = '#ffb648', CORAL = '#e5654b', SEA = '#2f9aa0';
export function createMarks(cv) {
  const g = cv.getContext('2d'); let W = 0, H = 0, D = 1; const floats = [];
  function fit() { const w = cv.clientWidth, h = cv.clientHeight, d = Math.min(3, devicePixelRatio || 1); if (w === W && h === H && d === D) return; W = w; H = h; D = d; cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
  const font = (px, k = 900) => { g.font = `${k} ${px}px "Otliv",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; };
  const pill = (x, y, w, h, fill, line) => { g.beginPath(); g.roundRect(x - w / 2, y - h / 2, w, h, h / 2); if (line) { g.lineWidth = 3; g.strokeStyle = line; g.stroke(); } g.fillStyle = fill; g.fill(); };
  const coin = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = '#e79a2e'; g.fill(); g.beginPath(); g.arc(x, y - r * .12, r * .72, 0, 7); g.fillStyle = '#ffd36e'; g.fill(); };
  let roof = 106; // ниже шкалы и рюкзака
  function label(x, y, text, { fill = CREAM, ink = INK, px = 17, line = null } = {}) { font(px); const lines = text.split('\n'), w = Math.max(...lines.map(t => g.measureText(t).width)) + px * 1.3, h = lines.length * px * 1.15 + px * .75; x = Math.max(w / 2 + 8, Math.min(W - w / 2 - 8, x)); y = Math.max(h / 2 + roof, Math.min(H - h / 2 - 8, y));
    g.save(); g.shadowColor = 'rgba(16,40,50,.35)'; g.shadowBlur = 12; g.shadowOffsetY = 4; g.beginPath(); g.roundRect(x - w / 2, y - h / 2, w, h, Math.min(h / 2, 17)); g.fillStyle = fill; g.fill(); g.restore(); if (line) { g.lineWidth = 3; g.strokeStyle = line; g.stroke(); } g.fillStyle = ink; lines.forEach((t, i) => g.fillText(t, x, y + (i - (lines.length - 1) / 2) * px * 1.15 + px * .06)); }
  // path: [{px,py}…] от героя до цели; late — вернуться не успеть
  function path(P, { late = false, live = false, now }) { if (P.length < 2) return; const c = late ? CORAL : CREAM; g.save(); g.shadowColor = 'rgba(16,40,50,.55)'; g.shadowBlur = 5; g.shadowOffsetY = 1.5;
    for (let i = 1; i < P.length - 1; i++) { const p = P[i], pulse = live ? 1 + .22 * Math.max(0, Math.sin(now / 130 - i * .8)) : 1; g.beginPath(); g.arc(p.px, p.py, 4.2 * pulse, 0, 7); g.fillStyle = c; g.fill(); }
    const e = P[P.length - 1], r = 17 + Math.sin(now / 190) * 1.5; g.beginPath(); g.ellipse(e.px, e.py, r, r * .84, 0, 0, 7); g.lineWidth = 4.5; g.strokeStyle = late ? CORAL : AMBER; g.stroke(); g.restore(); }
  return {
    float(x, y, text, now) { floats.push({ x, y, text, at: now }); },
    clear() { floats.length = 0; },
    // d: { now, items: [{px, py, value, soft}], prize: {px, py, text, near}, tower: {px, py, text}, route: {pts, late, live, text}, project }
    draw(d) { fit(); g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, W, H); const { now } = d; roof = d.roof || 106;
      for (const o of d.items) { if (o.px < -10 || o.px > W + 10 || o.py < 96 || o.py > H - 40) continue; o.px = Math.max(24, Math.min(W - 24, o.px)); g.globalAlpha = o.soft ? .45 : 1; font(14); const t = String(o.value), w = g.measureText(t).width + 27; pill(o.px, o.py + 21, w, 20, 'rgba(255,242,221,.94)', 'rgba(23,54,63,.28)'); coin(o.px - w / 2 + 11, o.py + 21, 6.5); g.fillStyle = INK; font(14); g.fillText(t, o.px + 8, o.py + 22); g.globalAlpha = 1; }
      if (d.prize) { const o = d.prize; if (o.up) label(Math.max(60, Math.min(W - 60, o.px)), 0, '↑ ' + o.text, { px: 14, fill: o.near ? AMBER : 'rgba(255,242,221,.88)' }); else if (o.near) { const q = now % 1500 / 1500; g.beginPath(); g.ellipse(o.px, o.py, 20 + q * 26, (20 + q * 26) * .84, 0, 0, 7); g.lineWidth = 4 * (1 - q); g.strokeStyle = `rgba(255,214,120,${1 - q})`; g.stroke(); } if (!o.up && o.text && o.py < H - 60) label(o.px, o.py - 34, o.text, { px: 14, fill: o.near ? AMBER : 'rgba(255,242,221,.88)' }); }
      if (d.tower && d.tower.py > 100 && d.tower.py < H - 60) label(d.tower.px, d.tower.py - 20, d.tower.text, { px: 15, fill: AMBER });
      if (d.route) { path(d.route.pts, { ...d.route, now }); const e = d.route.pts[d.route.pts.length - 1]; if (d.route.text && e) label(e.px, e.py - 58, d.route.text, d.route.late ? { fill: CORAL, ink: '#fff', px: 17 } : { px: 18 }); }
      for (let i = floats.length - 1; i >= 0; i--) { const f = floats[i], q = (now - f.at) / 900; if (q >= 1) { floats.splice(i, 1); continue; } if (q < 0) continue; const p = d.project(f.x, f.y), y = p.py - 40 - 46 * (1 - (1 - q) ** 3); g.globalAlpha = q > .65 ? (1 - q) / .35 : 1; font(25); g.lineWidth = 6; g.lineJoin = 'round'; g.strokeStyle = 'rgba(23,54,63,.75)'; g.strokeText(f.text, p.px, y); g.fillStyle = '#ffe08a'; g.fillText(f.text, p.px, y); g.globalAlpha = 1; }
    },
  };
}
export const COLORS = { INK, CREAM, AMBER, CORAL, SEA };
