/* =====================================================================
   Простой вид сверху на Canvas 2D. Рабочий, не для показа: договор тот же, что у картинки (PLAN.md),
   поэтому на нём доводятся палец, дом, обучение, экраны и звук. Открывается по #plain.
   Часы — только из frame(now) и at в событиях.
   ===================================================================== */
import { CFG as RULES, lowOf as morningLow, ground, floodIn, wayHome, roadCells } from './core.js';
import { ICON } from './ui.js';

const PV = {
  smooth: 60,                          // мс: сглаживание хода героя
  heroRun: 0.62, heroBack: 0.44,       // где герой по высоте кадра: идёт в море и домой
  homeY: 0.70,                         // ряд y = 0 по высоте кадра дома
  camLag: 260,                         // мс
  washMs: 1500, lampMs: 4200, finalMs: 3800, towerMs: 900,
  soon: 5,                             // клетки, которые затопит за столько шагов, темнеют
  sand: [[236, 205, 160], [226, 190, 150], [206, 172, 146], [188, 164, 150], [172, 158, 158]], // песок по поясам
  sea: [46, 134, 142], deep: [16, 66, 88],
  home: { lamp: [2.1, -3.3], porch: [5, -1.0], boots: [6.6, -1.35], bag: [4.0, -1.35], road: [8.9, -0.75] },
};
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), css = (c, a = 1) => `rgba(${c.map(Math.round).join()},${a})`;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = t => t * t * (3 - 2 * t);

export async function createView(canvas, { onProgress } = {}) {
  const g = canvas.getContext('2d'), pics = {};
  await Promise.all(Object.entries(ICON).map(([k, svg]) => new Promise(ok => { const im = new Image(); im.onload = im.onerror = ok; pics[k] = im; im.src = 'data:image/svg+xml;utf8,' + encodeURIComponent(svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" ')); })));
  onProgress?.(1);
  let S = null, W = 390, H = 844, cell = 35, now = performance.now(), last = now, frames = 0, fpsAt = now, fps = 0;
  let mode = 'home', camY = 0, camSnap = true, back = 0;
  const hero = { x: 5, y: 0, x0: 5, y0: 0, x1: 5, y1: 0, at: 0, ms: 1, bump: null };
  let water = 0, tide = null, beam = null, danger = false, closes = -1, wave = null, lampFx = null, lens = null, rang = false, fx = [], steps = [], shut = new Set();

  function size() { const b = canvas.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2); if (!b.width) return; W = b.width; H = b.height; cell = W / RULES.W; if (canvas.width !== Math.round(W * d) || canvas.height !== Math.round(H * d)) { canvas.width = Math.round(W * d); canvas.height = Math.round(H * d); } g.setTransform(d, 0, 0, d, 0, 0); }
  const sx = x => (x + 0.5) * cell, sy = y => H * 0.5 - (y - camY) * cell;
  const lowOf = () => morningLow(S);

  function setWorld(s) { S = s; water = lowOf(); tide = null; fx = []; steps = []; danger = false; closes = -1; lampFx = wave = lens = null; camSnap = true; Object.assign(hero, { x: 5, y: 0, x0: 5, y0: 0, x1: 5, y1: 0, bump: null }); sync(s); }
  function sync(s) {
    S = s; const r = S.run; if (!r) { danger = false; closes = -1; beam = null; lens = null; if (!tide && Math.abs(water - lowOf()) > .01) tide = { from: water, to: lowOf(), at: now, ms: PV.washMs }; if (!S.done && (hero.x1 !== RULES.start || hero.y1)) go(RULES.start, 0, now, 420); }
    else { if (hero.x1 !== r.x || hero.y1 !== r.y) go(r.x, r.y, now, 1); if (!tide) water = r.water; const h = wayHome(S); beam = h.cells; lens = r.lens; if (danger && h.ok && h.margin > RULES.warn + 2) danger = false; }
    shut = new Set(S.world.solid.reduce((a, v, i) => (v && a.push(i), a), []));
  }
  function go(x, y, at, ms) { Object.assign(hero, { x0: hero.x1, y0: hero.y1, x1: x, y1: y, at, ms }); if (y !== hero.y0) back = y < hero.y0 ? 1 : 0; }

  function event(e) {
    const at = e.at ?? now;
    switch (e.k) {
      case 'step': go(e.x, e.y, at, e.ms || 250); if (S.run) tide = { from: water, to: S.run.water, at, ms: e.ms || 250 }; steps.push({ x: e.x, y: e.y, wade: e.wade }); if (steps.length > 90) steps.shift(); return e.ms || 250;
      case 'block': hero.bump = { dx: e.dx, dy: e.dy, at: now }; fx.push({ t: 'ring', x: hero.x1 + e.dx * .7, y: hero.y1 + e.dy * .7, at: now, ms: 420 }); return 0;
      case 'pick': fx.push({ t: 'fly', type: e.type, x: hero.x1, y: hero.y1, at: now, ms: 420 }); return 420;
      case 'lens': fx.push({ t: 'fly', type: 'lens', x: hero.x1, y: hero.y1, at: now, ms: 900 }, { t: 'ring', x: hero.x1, y: hero.y1, at: now, ms: 900, big: 1 }); return 900;
      case 'full': fx.push({ t: 'ring', x: hero.x1, y: hero.y1, at: now, ms: 300 }); return 300;
      case 'bell': danger = true; fx.push({ t: 'flash', at: now, ms: 700 }); return 700;
      case 'cut': danger = true; closes = e.closes; return 900;
      case 'tower': rang = true; fx.push({ t: 'ring', x: hero.x1, y: hero.y1, at: now, ms: PV.towerMs, big: 3 }); return PV.towerMs;
      case 'day': rang = false; steps = []; return 0;
      case 'swept': wave = { at: now, ms: 1700, moved: false }; return 1700;
      case 'lampUp': lampFx = { at: now, ms: PV.lampMs }; tide = { from: water, to: e.low, at: now + 1000, ms: 2300 }; return PV.lampMs;
      case 'final': lampFx = { at: now, ms: PV.finalMs, end: true }; return PV.finalMs;
      case 'buy': fx.push({ t: 'ring', ...{ x: PV.home[e.what][0], y: PV.home[e.what][1] }, at: now, ms: 600, big: .6 }); return 600;
    }
    return 0;
  }
  const camera = m => { mode = m; };
  const project = (x, y) => ({ px: sx(x), py: sy(y) });
  function spot(n) { if (n === 'hero') return { px: sx(hero.x), py: sy(hero.y) - cell * .3 }; const p = PV.home[n]; return p ? project(...p) : null; }
  function pick(px, py) {
    if (!S) return null; const fx = px / cell - .5, fy = camY + (H * .5 - py) / cell, x = Math.round(fx), y = Math.round(fy), w = S.world; let item = null, bd = .8;
    for (const o of [...w.items, ...w.lens]) { if (S.taken[o.id]) continue; const d = Math.hypot(o.x - fx, o.y - fy); if (d < bd) { bd = d; item = o; } }
    if (item) return { x: item.x, y: item.y, item: item.id }; return y < 0 || y >= w.L || x < 0 || x >= w.W ? null : { x, y, item: null };
  }

  function frame(t) {
    const dt = clamp(t - last, 0, 400); last = now = t; if (!S) return; frames++; const real = performance.now(); if (real - fpsAt > 1000) { fps = Math.round(frames * 1000 / (real - fpsAt)); frames = 0; fpsAt = real; } size();
    const k = hero.ms ? clamp((t - hero.at) / hero.ms, 0, 1) : 1, tx = hero.x0 + (hero.x1 - hero.x0) * k, ty = hero.y0 + (hero.y1 - hero.y0) * k, s = 1 - Math.exp(-dt / PV.smooth); hero.x += (tx - hero.x) * s; hero.y += (ty - hero.y) * s; hero.move = k < 1;
    if (tide) { const q = clamp((t - tide.at) / tide.ms, 0, 1); water = tide.from + (tide.to - tide.from) * (tide.ms > 600 ? ease(q) : q); if (q >= 1) tide = null; }
    // камера
    let want = mode === 'home' ? (PV.homeY - .5) * H / cell : hero.y + ((back ? PV.heroBack : PV.heroRun) - .5) * H / cell;
    if (mode === 'final') want = S.world.goal.y - 3;
    if (lampFx) { const q = (t - lampFx.at) / lampFx.ms; if (q >= 1) lampFx = null; else if (!lampFx.end) want += Math.sin(clamp((q - .15) / .8, 0, 1) * Math.PI) * RULES.tide[S.up.lamp] * .62; }
    if (camSnap) { camY = want; camSnap = false; } else camY += (want - camY) * (1 - Math.exp(-dt / (lampFx ? 420 : PV.camLag)));
    draw(t);
  }

  function draw(t) {
    const w = S.world, y0 = Math.floor(camY - H / cell / 2) - 1, y1 = Math.ceil(camY + H / cell / 2) + 1, road = new Set(roadCells(S));
    g.fillStyle = css(PV.deep); g.fillRect(0, 0, W, H);
    for (let y = Math.max(0, y0); y <= y1; y++) for (let x = 0; x < w.W; x++) {
      const px = Math.floor(sx(x) - cell / 2), py = Math.floor(sy(y) - cell / 2), c = Math.ceil(cell) + 1; if (y >= w.L) { g.fillStyle = css(PV.deep); g.fillRect(px, py, c, c); continue; }
      const i = y * w.W + x, h = ground(S, x, y), rel = clamp((w.h[i] + y + 5) / 10, 0, 1), deep = water - (road.has(i) ? h - RULES.roadUp : h);
      let col = mix(PV.sand[w.zone[i]].map(v => v * .8), PV.sand[w.zone[i]].map(v => Math.min(255, v * 1.06)), rel); if (w.solid[i]) col = [92, 84, 92];
      if (S.run && y && !w.solid[i] && deep <= 0) { const f = floodIn(S, x, y); if (f <= PV.soon) col = mix(col, [112, 104, 118], .35 + .4 * (1 - f / PV.soon)); }
      g.fillStyle = css(col); g.fillRect(px, py, c, c);
      if (deep > 0 && y) { const breathe = Math.sin(t / 900 + x * 1.7 + y) * .04; g.fillStyle = css(mix(PV.sea, PV.deep, clamp(deep / 7, 0, 1)), clamp(.42 + deep * .14, 0, .97) + breathe); g.fillRect(px, py, c, c); }
      if (road.has(i)) { g.fillStyle = '#9c6b43'; g.fillRect(px + 3, py + 1, c - 6, c - 2); g.fillStyle = '#c08d5c'; for (let n = 0; n < 3; n++) g.fillRect(px + 3, py + 3 + n * c / 3, c - 6, c / 3 - 3); }
      if (i === closes) { g.strokeStyle = css([229, 101, 75], .5 + .5 * Math.sin(t / 120)); g.lineWidth = 4; g.strokeRect(px + 3, py + 3, c - 6, c - 6); }
    }
    // пена: граница сухого и мокрого
    g.strokeStyle = 'rgba(255,250,240,.85)'; g.lineWidth = 2.5; g.beginPath(); const wet = (x, y) => y > 0 && (y >= w.L || (!w.solid[y * w.W + x] && water > ground(S, x, y))), wob = Math.sin(t / 700) * 1.5;
    for (let y = Math.max(0, y0); y <= Math.min(y1, w.L - 1); y++) for (let x = 0; x < w.W; x++) { const a = wet(x, y), X = sx(x) - cell / 2, Y = sy(y) - cell / 2; if (x + 1 < w.W && a !== wet(x + 1, y)) { g.moveTo(X + cell + wob, Y); g.lineTo(X + cell - wob, Y + cell); } if (a !== wet(x, y + 1)) { g.moveTo(X, Y + wob); g.lineTo(X + cell, Y - wob); } } g.stroke();
    for (const s of steps) if (!s.wade) { g.fillStyle = 'rgba(90,60,50,.28)'; g.beginPath(); g.ellipse(sx(s.x) - 4, sy(s.y), 3, 5, 0, 0, 7); g.ellipse(sx(s.x) + 4, sy(s.y) - 6, 3, 5, 0, 0, 7); g.fill(); }
    for (const m of w.marks) mark(m, t);
    drawHome(t);
    if (beam && beam.length && (danger || S.run?.lens)) { g.strokeStyle = danger ? 'rgba(235,70,50,.55)' : 'rgba(255,214,120,.45)'; g.lineWidth = cell * .55; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(sx(hero.x), sy(hero.y)); for (const i of beam) g.lineTo(sx(i % w.W), sy(i / w.W | 0)); g.lineTo(sx(PV.home.lamp[0]), sy(PV.home.lamp[1])); g.stroke(); }
    for (const o of w.items) if (!S.taken[o.id] && o.y >= y0 && o.y <= y1) pic(o.type, sx(o.x), sy(o.y), cell * 1.02, o.id[0] === 'f' ? Math.sin(t / 300) * 2 : 0);
    for (const o of w.lens) if (!S.taken[o.id] && o.y >= y0 && o.y <= y1) { glow(sx(o.x), sy(o.y), cell * (1.1 + .15 * Math.sin(t / 260)), '255,206,104'); pic('lens', sx(o.x), sy(o.y), cell * 1.15); }
    drawHero(t); effects(t);
  }
  function pic(n, x, y, s, up = 0) { const im = pics[n]; g.fillStyle = 'rgba(40,30,40,.22)'; g.beginPath(); g.ellipse(x, y + s * .34, s * .36, s * .12, 0, 0, 7); g.fill(); if (im) g.drawImage(im, x - s / 2, y - s / 2 - up, s, s); }
  function glow(x, y, r, c, a = .8) { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(${c},${a})`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  function mark(m, t) {
    const x = sx(m.x) - cell / 2, y = sy(m.y + m.l - 1) - cell / 2, ww = m.w * cell, hh = m.l * cell, cx = x + ww / 2, cy = y + hh / 2; if (y > H + 80 || y + hh < -80) return;
    const col = { steamship: 'rgba(150,70,48,.32)', whale: 'rgba(250,244,230,.28)', belltower: '#8d7f8e', house_a: '#a08a82', house_b: '#94858c', boat_a: '#4f8a8b', boat_b: '#7b5a4a', lighthouse_new: '#fff3df' }[m.model] || '#7e7680';
    g.fillStyle = col; g.beginPath(); g.roundRect(x + 2, y + 2, ww - 4, hh - 4, m.model.startsWith('rock') ? cell * .45 : 8); g.fill();
    if (m.model === 'belltower') pic('bell', cx, cy, cell * 1.3, rang ? 0 : Math.sin(t / 500) * 2); if (m.model === 'lighthouse_new') { glow(cx, cy, cell * (1.6 + (S.done ? 3 : .3 * Math.sin(t / 400))), '255,220,140'); g.fillStyle = '#d9574a'; g.beginPath(); g.arc(cx, cy, cell * .4, 0, 7); g.fill(); }
  }
  function drawHome(t) {
    const top = sy(0) + cell / 2; if (top > H) return; g.fillStyle = '#6f6672'; g.fillRect(0, top, W, H - top + 2); g.fillStyle = '#7f7480'; for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse(i * cell * 1.4, top + 4, cell, cell * .4, 0, 0, 7); g.fill(); }
    const at = PV.home, [lx, ly] = [sx(at.lamp[0]), sy(at.lamp[1])]; g.fillStyle = '#a5764c'; g.fillRect(sx(3), sy(-.6), cell * 4.6, cell * 1.5); g.fillStyle = '#c4915f'; for (let i = 0; i < 5; i++) g.fillRect(sx(3) + 2, sy(-.6) + i * cell * .3 + 2, cell * 4.6 - 4, cell * .3 - 3);
    g.fillStyle = '#e9dccb'; g.fillRect(sx(6.4), sy(-2.1), cell * 3, cell * 2); g.fillStyle = '#c4504a'; g.beginPath(); g.moveTo(sx(6.1), sy(-2.1)); g.lineTo(sx(7.9), sy(-3.5)); g.lineTo(sx(9.7), sy(-2.1)); g.fill();
    glow(lx, ly, cell * (2.1 + S.up.lamp * .8 + .1 * Math.sin(t / 500)), danger ? '240,80,50' : '255,214,120', .75); g.fillStyle = '#f7ecdc'; g.beginPath(); g.arc(lx, ly, cell * 1.05, 0, 7); g.fill(); g.fillStyle = '#d0544a'; g.beginPath(); g.arc(lx, ly, cell * .78, 0, 7); g.fill(); g.fillStyle = danger ? '#ff5a3c' : '#ffd36e'; g.beginPath(); g.arc(lx, ly, cell * .42, 0, 7); g.fill();
    for (const n of ['boots', 'bag', 'road']) pic(n, sx(at[n][0]), sy(at[n][1]), cell * 1.25);
  }
  function drawHero(t) {
    let x = sx(hero.x), y = sy(hero.y); if (hero.bump) { const q = (t - hero.bump.at) / 240; if (q >= 1) hero.bump = null; else { const b = Math.sin(q * Math.PI) * 7; x += hero.bump.dx * b; y -= hero.bump.dy * b; } }
    const hop = hero.move ? Math.abs(Math.sin(t / 75)) * 3 : Math.sin(t / 600); g.fillStyle = 'rgba(40,30,50,.3)'; g.beginPath(); g.ellipse(x, y + 7, 12, 5, 0, 0, 7); g.fill();
    g.fillStyle = '#39424e'; g.fillRect(x - 7, y + 1, 5, 7); g.fillRect(x + 2, y + 1, 5, 7); g.fillStyle = '#f4b52a'; g.beginPath(); g.roundRect(x - 11, y - 15 - hop, 22, 20, 8); g.fill(); const b = 5 + S.up.bag * 1.6; g.fillStyle = '#75563c'; g.beginPath(); g.roundRect(x - b, y - 11 - hop, b * 2, b * 1.7, 4); g.fill(); g.fillStyle = '#ffd257'; g.beginPath(); g.arc(x, y - 20 - hop, 9.5, 0, 7); g.fill();
    if (lens) { glow(x, y - 36 - hop, 20, '255,206,104'); pic('lens', x, y - 38 - hop, 26); }
    if (S.run?.bell > 0) for (let i = 0; i < RULES.freeze; i++) { const a = -Math.PI / 2 + i / RULES.freeze * Math.PI * 2; g.fillStyle = i < Math.ceil(S.run.bell) ? '#ffe9ae' : 'rgba(255,255,255,.2)'; g.beginPath(); g.arc(x + Math.cos(a) * 27, y - 6 + Math.sin(a) * 27, 3, 0, 7); g.fill(); }
  }
  function effects(t) {
    fx = fx.filter(f => t - f.at < f.ms); for (const f of fx) { const q = clamp((t - f.at) / f.ms, 0, 1); if (f.t === 'ring') { g.strokeStyle = `rgba(255,248,230,${1 - q})`; g.lineWidth = 3; g.beginPath(); g.arc(sx(f.x), sy(f.y), cell * (.3 + q * (1 + (f.big || 0) * 2)), 0, 7); g.stroke(); } else if (f.t === 'fly') { const s = cell * (1.1 + Math.sin(q * Math.PI) * .5) * (1 - q * .4); pic(f.type, sx(f.x) + (sx(hero.x) - sx(f.x)) * q, sy(f.y) + (sy(hero.y) - sy(f.y)) * q - Math.sin(q * Math.PI) * 40, s); } else if (f.t === 'flash') { g.fillStyle = `rgba(230,70,50,${.22 * (1 - q)})`; g.fillRect(0, 0, W, H); } }
    if (lampFx) { const q = (t - lampFx.at) / lampFx.ms, a = Math.sin(clamp(q * 1.2, 0, 1) * Math.PI); if (lampFx.end) { g.fillStyle = `rgba(255,226,160,${a * .5})`; g.fillRect(0, 0, W, H); } else glow(sx(PV.home.lamp[0]), sy(PV.home.lamp[1]), H * a, '255,220,140', .8); }
    if (wave) { const q = (t - wave.at) / wave.ms; if (q > .5 && !wave.moved) { wave.moved = true; camSnap = true; Object.assign(hero, { x: 5, y: 0, x0: 5, y0: 0, x1: 5, y1: 0 }); } if (q >= 1) wave = null; else { const y = q < .5 ? H * (q * 2.4 - 1.1) : H * ((q - .5) * 2.4), b = q < .5 ? H * 1.15 : H * 1.4; g.fillStyle = '#2f8f98'; g.fillRect(0, y, W, b); g.fillStyle = '#fff6e6'; g.fillRect(0, q < .5 ? y + b - 8 : y, W, 12); } }
  }
  addEventListener('resize', size); size();
  return { setWorld, sync, event, pick, camera, frame, warm() {}, project, spot, stats: () => ({ fps, calls: 0, tris: 0, scale: 1 }) };
}
