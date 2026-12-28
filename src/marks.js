/* =====================================================================
   Пометки поверх картинки: джойстик, что лежит в находке, кольцо подъёма, силы, стрелка «куда», станции в маяке, «+1».
   Обычный 2D-холст. Ничего не решает: рисует то, что дал main.js, по координатам картинки.
   ===================================================================== */
const INK = '#17363f', CREAM = '#fff2dd', AMBER = '#ffb648', CORAL = '#e5654b', SEA = '#2f9aa0';
export function createMarks(cv, icons) {
  const g = cv.getContext('2d'); let W = 0, H = 0, D = 1; const floats = [], img = {};
  for (const k in icons) { const i = img[k] = new Image(); i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(icons[k].replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" ').replaceAll('currentColor', INK)); }
  function fit() { const w = cv.clientWidth, h = cv.clientHeight, d = Math.min(3, devicePixelRatio || 1); if (w === W && h === H && d === D) return; W = w; H = h; D = d; cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
  const font = (px, k = 900) => { g.font = `${k} ${px}px "Otliv",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; };
  const icon = (k, x, y, s) => { if (img[k]?.complete && img[k].naturalWidth) g.drawImage(img[k], x - s / 2, y - s / 2, s, s); };
  const disc = (x, y, r, fill, line, w = 3) => { g.beginPath(); g.arc(x, y, r, 0, 7); if (line) { g.lineWidth = w; g.strokeStyle = line; g.stroke(); } g.fillStyle = fill; g.fill(); };
  const arc = (x, y, r, k, c, w = 5, back = 'rgba(18,50,60,.45)') => { g.lineCap = 'round'; g.lineWidth = w + 2; g.beginPath(); g.arc(x, y, r, 0, 7); g.strokeStyle = back; g.stroke(); g.lineWidth = w; g.beginPath(); g.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(.001, Math.min(1, k))); g.strokeStyle = c; g.stroke(); };
  const chevron = (x, y, a, s, c) => { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(-s * .55, -s * .8); g.lineTo(s * .75, 0); g.lineTo(-s * .55, s * .8); g.lineTo(-s * .12, 0); g.closePath(); g.lineJoin = 'round'; g.lineWidth = 7; g.strokeStyle = INK; g.stroke(); g.fillStyle = c; g.fill(); g.lineWidth = 1.5; g.strokeStyle = c; g.stroke(); g.restore(); };
  function pill(x, y, text, { fill = CREAM, ink = INK, px = 14, ic = null } = {}) { font(px); const w = g.measureText(text).width + px * 1.4 + (ic ? 22 : 0), h = px * 1.9; x = Math.max(w / 2 + 8, Math.min(W - w / 2 - 8, x)); g.save(); g.shadowColor = 'rgba(16,40,50,.35)'; g.shadowBlur = 10; g.shadowOffsetY = 3; g.beginPath(); g.roundRect(x - w / 2, y - h / 2, w, h, h / 2); g.fillStyle = fill; g.fill(); g.restore(); if (ic) icon(ic, x - w / 2 + 16, y, 22); g.fillStyle = ink; g.fillText(text, x + (ic ? 11 : 0), y + px * .06); return x; }
  const LOW = 96; let TOP = 118;
  return {
    float(at, text, ic, now) { floats.push({ at, text, ic, t: now }); if (floats.length > 12) floats.shift(); },
    clear() { floats.length = 0; },
    /* d: { now, stick, items: [{px, py, kind, n, k}], hold: {px, py, k}, breath: {px, py, k}, guide: {px, py, hero, far}, far: [{px, py, text, icon, hot}], spots: [{px, py, icon, on, now}] } */
    draw(d) { fit(); g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, W, H); const { now } = d; TOP = d.roof || 118; // ниже шкалы и рюкзака
      for (const o of d.items || []) { if (o.px < -10 || o.px > W + 10 || o.py < TOP - 24 || o.py > H) continue; g.globalAlpha = o.k; disc(o.px, o.py - 30, 12.5, CREAM, 'rgba(23,54,63,.32)'); icon(o.kind, o.px, o.py - 30, 18); if (o.n > 1) { font(12); g.lineWidth = 4; g.lineJoin = 'round'; g.strokeStyle = CREAM; g.strokeText('×' + o.n, o.px + 17, o.py - 22); g.fillStyle = INK; g.fillText('×' + o.n, o.px + 17, o.py - 22); } g.globalAlpha = 1; }
      for (const s of d.spots || []) { if (s.on) continue; const bob = s.now ? Math.sin(now / 210) * 4 : 0, r = s.on ? 25 : 21; g.globalAlpha = s.dim ? .72 : 1; disc(s.px, s.py + bob, r, CREAM, s.now || s.on ? AMBER : 'rgba(23,54,63,.35)', s.now || s.on ? 10 : 4); icon(s.icon, s.px, s.py + bob, r * 1.25); g.globalAlpha = 1; }
      if (d.hold) arc(d.hold.px, d.hold.py - 30, 17, d.hold.k, AMBER, 5);
      for (const f of d.far || []) { const cx = Math.max(54, Math.min(W - 54, f.px)), cy = Math.max(TOP + 16, Math.min(H - LOW - 16, f.py)), off = cx !== f.px || cy !== f.py; if (off) { const a = Math.atan2(f.py - cy, f.px - cx), x = pill(cx, cy, f.text, { fill: f.hot ? AMBER : 'rgba(255,242,221,.92)', ic: f.icon }); if (Math.abs(Math.sin(a)) > .5) chevron(x, cy + Math.sign(Math.sin(a)) * 25, a > 0 ? Math.PI / 2 : -Math.PI / 2, 8, f.hot ? AMBER : CREAM); }
        else { const q = now % 1500 / 1500; g.beginPath(); g.ellipse(f.px, f.py, 18 + q * 28, (18 + q * 28) * .7, 0, 0, 7); g.lineWidth = 4 * (1 - q); g.strokeStyle = `rgba(255,214,120,${1 - q})`; g.stroke(); pill(f.px, f.py - 48, f.name, { fill: AMBER, ic: f.icon }); } }
      if (d.guide) { const { hero: h } = d.guide, dx = d.guide.px - h.px, dy = d.guide.py - h.py, l = Math.hypot(dx, dy), a = Math.atan2(dy, dx), j = Math.sin(now / 150) * 4; if (l > 105) chevron(h.px + Math.cos(a) * (62 + j), h.py + Math.sin(a) * (58 + j), a, 17, AMBER); else if (l > 46) chevron(d.guide.px, d.guide.py - 62 + j, Math.PI / 2, 14, AMBER); }
      if (d.breath) { const b = d.breath, hot = b.k < .45; arc(b.px, b.py, 15, b.k, hot ? CORAL : '#7fd6e6', 6); if (hot && now % 400 < 200) disc(b.px, b.py, 6, CORAL); }
      for (let i = floats.length - 1; i >= 0; i--) { const f = floats[i], q = (now - f.t) / 850; if (q >= 1) { floats.splice(i, 1); continue; } if (q < 0) continue; const p = f.at(), y = p.py - 34 - 44 * (1 - (1 - q) ** 3); g.globalAlpha = q > .65 ? (1 - q) / .35 : 1; font(24); const w = g.measureText(f.text).width; g.lineWidth = 6; g.lineJoin = 'round'; g.strokeStyle = 'rgba(23,54,63,.75)'; g.strokeText(f.text, p.px - 14, y); g.fillStyle = '#ffe08a'; g.fillText(f.text, p.px - 14, y); icon(f.ic, p.px - 14 + w / 2 + 16, y, 26); g.globalAlpha = 1; }
      if (d.aim) { const e = d.aim, r = 15 + Math.sin(now / 170) * 2; g.beginPath(); g.ellipse(e.px, e.py, r, r * .72, 0, 0, 7); g.lineWidth = 4; g.strokeStyle = 'rgba(255,242,221,.95)'; g.stroke(); }
      if (d.stick) { const s = d.stick, dx = s.x - s.px, dy = s.y - s.py, l = Math.hypot(dx, dy) || 1, k = Math.min(1, 41 / l); g.beginPath(); g.arc(s.px, s.py, 46, 0, 7); g.fillStyle = 'rgba(18,50,60,.26)'; g.fill(); g.lineWidth = 3; g.strokeStyle = 'rgba(255,242,221,.62)'; g.stroke(); disc(s.px + dx * k, s.py + dy * k, 21, 'rgba(255,242,221,.92)', 'rgba(23,54,63,.25)'); }
    },
  };
}
export const COLORS = { INK, CREAM, AMBER, CORAL, SEA };
