// Дно: гладкая поверхность через высоты клеток, запечённый свет рельефа, лужи в замкнутых низинах, линия прибоя, песок.
import { LOOK } from './look.js';
import { T } from './bake.js';
import { COMMON } from './glsl.js';
import { ZONE } from './zone.js';

const half = T.DataUtils.toHalfFloat, { VS } = LOOK, clamp = (x, a, b) => x < a ? a : x > b ? b : x, sst = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
export function rnd(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export function noise2(seed) { const r = rnd(seed), g = Float32Array.from({ length: 4096 }, () => r()), q = (x, y) => g[((x & 63) + (y & 63) * 64)], s = t => t * t * (3 - 2 * t);
  const n = (x, y) => { const X = Math.floor(x), Y = Math.floor(y), u = s(x - X), v = s(y - Y); return (q(X, Y) * (1 - u) + q(X + 1, Y) * u) * (1 - v) + (q(X, Y + 1) * (1 - u) + q(X + 1, Y + 1) * u) * v; };
  return (x, y) => n(x, y) * .6 + n(x * 2.1 + 9, y * 2.1 + 4) * .28 + n(x * 4.3 + 3, y * 4.3 + 7) * .12; }

// Кубический сплайн через клетки: после предфильтра поверхность проходит ровно через высоту каждой клетки
function prefilter(a, W, H) { const z = Math.sqrt(3) - 2, line = (o, st, n) => { const at = i => o + i * st; let s = 0, p = 1; for (let i = 0; i < Math.min(n, 24); i++) { s += a[at(i)] * p; p *= z; } for (let i = 0; i < n; i++) a[at(i)] *= 6; let c = s * 6; a[at(0)] = c;
    for (let i = 1; i < n; i++) c = a[at(i)] += z * c; c = a[at(n - 1)] = (z / (z * z - 1)) * (a[at(n - 1)] + z * a[at(n - 2)]); for (let i = n - 2; i >= 0; i--) c = a[at(i)] = z * (c - a[at(i)]); };
  for (let y = 0; y < H; y++) line(y * W, 1, W); for (let x = 0; x < W; x++) line(x, W, H); }
const bs = t => [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t * t + 4) / 6, (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6, t ** 3 / 6];
function blur(src, W, H, r) { let a = src, b = new Float32Array(W * H); for (let k = 0; k < 3; k++) for (const [st, n, m, ln] of [[1, W, H, W], [W, H, W, 1]]) { for (let j = 0; j < m; j++) { const o = j * ln; let s = 0; const g = i => a[o + clamp(i, 0, n - 1) * st]; for (let i = -r; i <= r; i++) s += g(i); for (let i = 0; i < n; i++) { b[o + i * st] = s / (2 * r + 1); s += g(i + r + 1) - g(i - r); } } [a, b] = [b, a === src ? new Float32Array(W * H) : a]; } return a; }

// Берег у дома строит картинка: каменистая площадка под маяком, справа песок сходит к воде. X — метры, y — ряд (меньше нуля).
function homeRel(X, y) { const left = Math.max(0, -5.2 - X), right = Math.max(0, X - (y > -2 ? 2.6 : y > -4 ? 2.2 : .6));
  const top = [5, 5, 5.1, 4.6, .5, -8, -17, -23, -26, -28][Math.min(9, -y)]; return top - left * 2.6 - right * (y > -2 ? 1.5 : 2.9) - (y < -3 ? left * 1.5 : 0); }

// глубокие ямы — это море ядра, оно стоит по уровню прилива; когда море ушло, на дне ямы остаётся мелкая лужа
function shallow(h, fill, W, H, max) { const seen = new Uint8Array(W * H), q = []; for (let s = 0; s < W * H; s++) { if (seen[s] || fill[s] - h[s] < .004) continue; q.length = 0; q.push(s); seen[s] = 1; let deep = 0, low = 1e9;
    for (let n = 0; n < q.length; n++) { const o = q[n], x = o % W, y = o / W | 0; deep = Math.max(deep, fill[o] - h[o]); low = Math.min(low, h[o]); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + a, Y = y + b, i = Y * W + X; if (X < 0 || Y < 0 || X >= W || Y >= H || seen[i] || fill[i] - h[i] < .004) continue; seen[i] = 1; q.push(i); } }
    if (deep > max) for (const o of q) fill[o] = Math.max(h[o], Math.min(fill[o], low + max)); } }

// клетки парохода: в ядре это палуба и борта, а на берегу под ними обычное дно
export const shipCells = w => { const s = new Set(); for (const m of w.marks) if (m.model === 'steamship') for (let y = m.y; y < m.y + m.l; y++) for (let x = m.x; x < m.x + m.w; x++) s.add(y * w.W + x); return s; };

export function buildLand(w) {
  const { x0, x1, y0, y1pad, px, surfPx } = LOOK.land, y1 = w.L + y1pad, sl = 1, nz = noise2(w.seed * 31 + 5), nz2 = noise2(w.seed * 17 + 2);
  // высота клетки с полями: по бокам берег уходит в море; под палубой — обычное дно
  const ship = shipCells(w), rel = (x, y) => { const i = y * w.W + x; let r = w.h[i] + sl * y; if (ship.has(i)) { let a = 0, n = 0; for (let k = 0; k < w.W; k++) if (!ship.has(y * w.W + k) && w.h[y * w.W + k] + sl * y < 4) { a += w.h[y * w.W + k] + sl * y; n++; } r = n ? a / n : -5; } else if (w.solid[i]) r = Math.min(r, 2); return r; };
  const cell = (x, y) => { const cx = clamp(x, 0, w.W - 1), cy = clamp(y, 0, w.L - 1), dx = Math.abs(x - cx); if (y < 0) return Math.max(-30, homeRel(x - 5, y)); let r = rel(cx, cy) - sl * cy;
    if (dx) r += -1.0 - 1.05 * dx ** 1.2 + (nz(x * .45 + 40, y * .30 + 40) - .5) * 5.5 * Math.min(1, dx / 2); if (y >= w.L) r -= sl * (y - cy) + 2 + 2.4 * (y - w.L);
    const fl = -sl * Math.max(y, 0) - 20; return r < fl ? fl + (r - fl) * .15 : r; };
  const gx0 = x0 - 4 + 5, gy0 = y0 - 4, GW = x1 - x0 + 9, GH = y1 - y0 + 9, g = new Float64Array(GW * GH); for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) g[j * GW + i] = cell(i + gx0, j + gy0); prefilter(g, GW, GH);
  const W = (x1 - x0) * px, H = (y1 - y0) * px, h = new Float32Array(W * H), WX = []; for (let i = 0; i < W; i++) { const cx = x0 + (i + .5) / px + 5 - gx0, I = Math.floor(cx); WX.push([I - 1, ...bs(cx - I)]); }
  for (let j = 0; j < H; j++) { const cy = y0 + (j + .5) / px - gy0, J = Math.floor(cy), wy = bs(cy - J), Y = cy + gy0; for (let i = 0; i < W; i++) { const X = x0 + (i + .5) / px, q = WX[i]; let s = 0;
      for (let b = 0; b < 4; b++) { const o = (J - 1 + b) * GW + q[0]; s += wy[b] * (q[1] * g[o] + q[2] * g[o + 1] + q[3] * g[o + 2] + q[4] * g[o + 3]); }
      h[j * W + i] = (s + (nz2(X * .62 + 20, Y * .80 + 20) - .5) * 1.0 + (Math.max(0, 1 - Math.abs(nz(X * .30 + 9, Y * .46 + 5 + X * .10) - .5) * 9) ** 1.5) * .6) * VS; } }
  // у дома: гряда наискось, ложбина с лужей, вмятины — чтобы склон не был пустым пятном
  const dig = (X, Y, rx, ry, a, d) => { const R = Math.max(rx, ry) * 2.2, c = Math.cos(a), s = Math.sin(a); for (let j = Math.max(0, Math.floor((Y - R - y0) * px)); j < Math.min(H, (Y + R - y0) * px); j++) for (let i = Math.max(0, Math.floor((X - R - x0) * px)); i < Math.min(W, (X + R - x0) * px); i++) { const u = x0 + (i + .5) / px - X, v = y0 + (j + .5) / px - Y, p = (u * c + v * s) / rx, q = (v * c - u * s) / ry, e = Math.exp(-(p * p + q * q)); h[j * W + i] += d * e * VS; } };
  dig(3.9, -.75, 1.15, .62, .25, -2.6); dig(3.1, .35, 1.9, .30, -.35, 1.5); dig(-4.4, .7, 1.3, .32, .5, 1.3); dig(4.9, .6, .7, .4, 0, -1.2); dig(-2.2, -.9, .9, .35, .2, .9);
  const hB = blur(h, W, H, Math.round(px * .55)), hS = blur(h, W, H, 1), rd = rnd(w.seed * 5 + 9);
  // вмятины и бугорки — только в свете, границу воды не трогают
  for (let n = 0; n < 900; n++) { const X = x0 + 7 + rd() * (x1 - x0 - 14), Y = -5 + rd() * (w.L + 5), r = .10 + rd() ** 2 * .34, d = (rd() < .72 ? -1 : .8) * (.10 + r * 1.1) * VS, R = Math.ceil(r * 2 * px), ci = (X - x0) * px, cj = (Y - y0) * px; for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) { const I = Math.round(ci) + a, J = Math.round(cj) + b; if (I < 0 || J < 0 || I >= W || J >= H) continue; const q = Math.hypot(I + .5 - ci, (J + .5 - cj) * 1.35) / px / r; hS[J * W + I] += d * Math.exp(-q * q * 1.4); } }
  // лужи: вода, которой некуда стечь из низины
  const fill = pourFill(h, W, H); shallow(h, fill, W, H, 1.7 * VS);
  // лужи-зеркала в сантиметр глубиной: только вид, рельеф не трогают. Лежат там, где почти ровно; больше всего их у моря
  const pud = new Float32Array(W * H), hW = blur(h, W, H, Math.round(px * 1.7)); for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) { const o = j * W + i, X = x0 + (i + .5) / px, Y = y0 + (j + .5) / px, gx = (hB[o + 1] - hB[o - 1]) * px / 2 / VS, gy = (hB[o + W] - hB[o - W]) * px / 2 / VS, flat = clamp(2.1 - Math.hypot(gx, gy) * .60, 0, 1); if (!flat || Y < 1) continue;
    const n = nz(X * .40 + 70, Y * .66 + 30) * .80 + nz2(X * 1.05 + 12, Y * 1.5 + 44) * .20, deep = clamp((hW[o] - h[o]) / VS / 2.6, 0, 1); pud[o] = clamp((n - .60 + deep * .20) * 9, 0, 1) * flat; }
  // мокрая лента вдоль главной гряды: по ней рассвет ведёт взгляд; ширина гуляет, край рвётся шумом
  const film = new Float32Array(W * H); let P = (w.path || []).map(p => [p % w.W, p / w.W | 0]); if (P.length < 4) { P = []; for (let y = 0; y < w.L; y++) { let b = 0; for (let x = 1; x < w.W; x++) if (w.h[y * w.W + x] > w.h[y * w.W + b]) b = x; P.push([b, y]); } }
  P.unshift([w.W / 2 - .5, -1.2]); const PC = P.slice(); for (let k = 0; k < 3; k++) P = P.map((p, i) => i && i < P.length - 1 ? [(P[i - 1][0] + 2 * p[0] + P[i + 1][0]) / 4, (P[i - 1][1] + 2 * p[1] + P[i + 1][1]) / 4] : p);
  for (let i = 0; i + 1 < P.length; i++) for (let k = 0; k < 8; k++) { const t = k / 8, yy = P[i][1] + (P[i + 1][1] - P[i][1]) * t, xx = P[i][0] + (P[i + 1][0] - P[i][0]) * t - 5 + (nz2(yy * .32, 3) - .5) * 1.5 + Math.sin(yy * .95 + .6) * .40, wd = .58 + .70 * nz(yy * .37, 9) ** 1.3, R = Math.ceil(px * wd * 2.1), ci = (xx - x0) * px, cj = (yy - y0) * px;
    for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) { const I = Math.round(ci) + a, J = Math.round(cj) + b; if (I < 0 || J < 0 || I >= W || J >= H) continue; const d = Math.hypot(I + .5 - ci, J + .5 - cj) / px / wd, v = Math.exp(-d * d * 1.5), o = J * W + I; if (v > film[o]) film[o] = v; } }
  // протоки: узкие ручейки по песку, чуть врезаны в дно
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const X = x0 + (i + .5) / px, Y = y0 + (j + .5) / px, o = j * W + i, a = Math.abs(nz2(X * .26 + 50 + Y * .07, Y * .20 + 11) - .5), v = Math.exp(-((a / .022) ** 2)) * clamp(nz(X * .33 + 7, Y * .33) * 2.6 - .75, 0, 1); hS[o] -= v * .30 * VS; if (v * .8 > film[o]) film[o] = v * .8; }
  // свет рельефа: мягкая тень гряд и затенение низин
  const L = new T.Vector3(...LOOK.key).normalize(), A = new Uint16Array(W * H * 4), B = new Uint16Array(W * H * 4), rk = LOOK.relief, trend = sl * VS;
  const stepX = L.x / Math.hypot(L.x, L.z), stepY = -L.z / Math.hypot(L.x, L.z), rise = L.y / Math.hypot(L.x, L.z), SK = []; for (let k = 1; k < 14; k++) { const s = k * k * .16 + 1; SK.push([Math.round(stepX * s), Math.round(stepY * s), s / px]); }
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const o = j * W + i, l = Math.max(i - 1, 0), r = Math.min(i + 1, W - 1), u = Math.max(j - 1, 0), d = Math.min(j + 1, H - 1);
    const dx = (hS[j * W + r] - hS[j * W + l]) / (r - l) * px, dy = (hS[d * W + i] - hS[u * W + i]) / (d - u) * px + trend; // уклон берега целиком в свет не идёт
    let vis = 1; for (const [a, b, m] of SK) { const I = i + a, J = j + b; if (I < 0 || J < 0 || I >= W || J >= H) break; const up = (hS[J * W + I] - hS[o] + b / px * trend) * rk; vis = Math.min(vis, 1 - (up - m * rise * .62) / (m * .30 + .03)); }
    const ao = clamp(1 - (hB[o] - h[o]) * 1.9, .55, 1.12), y = y0 + (j + .5) / px, k4 = o * 4;
    A[k4] = half(h[o] + trend * y); A[k4 + 1] = half(Math.max(pud[o], Math.min(1, (fill[o] - h[o]) / VS))); A[k4 + 2] = half(film[o]); A[k4 + 3] = half(hB[o] - h[o]);
    const sc = rk / Math.sqrt(1 + (dx * dx + dy * dy) * rk * rk * .55); B[k4] = half(-dx * sc); B[k4 + 1] = half(dy * sc); B[k4 + 2] = half(clamp(vis, 0, 1)); B[k4 + 3] = half(ao); }
  const tex = d => { const t = new T.DataTexture(d, W, H, T.RGBAFormat, T.HalfFloatType); t.minFilter = t.magFilter = T.LinearFilter; t.needsUpdate = true; return t; };
  const at = (arr, X, Y) => { const u = clamp((X - x0) * px - .5, 0, W - 1.001), v = clamp((Y - y0) * px - .5, 0, H - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, o = j * W + i; return (arr[o] * (1 - a) + arr[o + 1] * a) * (1 - b) + (arr[o + W] * (1 - a) + arr[o + W + 1] * a) * b; };
  const height = (X, Z) => at(h, X, -Z), pool = (X, Z) => Math.max(at(pud, X, -Z) > .3 ? .03 : 0, at(fill, X, -Z) - at(h, X, -Z)); // X, Z — мировые; высота и глубина лужи в метрах
  return { A: tex(A), B: tex(B), dom: [x0, y0, 1 / (x1 - x0), 1 / (y1 - y0)], trend, height, pool, surf: makeSurf(hB, W, H, px, surfPx, y0), mask: makeMask(x0, y0, x1, y1), y1, stain: (X, Y, r, k) => stamp(B, W, H, (X - x0) * px, (Y - y0) * px, r * px, k), path: PC };
}
// тёмное пятно под неподвижным предметом
function stamp(B, W, H, u, v, r, k) { const f = T.DataUtils.fromHalfFloat, R = Math.ceil(r * 1.5); for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) { const i = Math.round(u) + a, j = Math.round(v) + b; if (i < 0 || j < 0 || i >= W || j >= H) continue; const d = Math.hypot(a, b) / r, o = (j * W + i) * 4 + 3; B[o] = half(f(B[o]) * (1 - k * Math.exp(-d * d * 2.2))); } }
function pourFill(h, W, H) { const F = new Float32Array(h), seen = new Uint8Array(W * H), hp = new Int32Array(W * H + 1); let n = 0;
  const push = i => { let c = n++; while (c) { const p = c - 1 >> 1; if (F[hp[p]] <= F[i]) break; hp[c] = hp[p]; c = p; } hp[c] = i; }, pop = () => { const top = hp[0], x = hp[--n]; let c = 0; for (;;) { let k = 2 * c + 1; if (k >= n) break; if (k + 1 < n && F[hp[k + 1]] < F[hp[k]]) k++; if (F[hp[k]] >= F[x]) break; hp[c] = hp[k]; c = k; } hp[c] = x; return top; };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (!i || !j || i === W - 1 || j === H - 1) { const o = j * W + i; seen[o] = 1; push(o); }
  while (n) { const o = pop(), i = o % W, j = o / W | 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const I = i + a, J = j + b; if (I < 0 || J < 0 || I >= W || J >= H) continue; const k = J * W + I; if (seen[k]) continue; seen[k] = 1; if (F[k] < F[o]) F[k] = F[o]; push(k); } } return F; }

// Свет на песке: луч маяка на дороге домой и метка клетки, которая закрыла дорогу
function makeMask(x0, y0, x1, y1) { const q = 4, W = (x1 - x0) * q, H = (y1 - y0) * q, d = new Uint8Array(W * H * 4), tex = new T.DataTexture(d, W, H, T.RGBAFormat, T.UnsignedByteType); tex.minFilter = tex.magFilter = T.LinearFilter; tex.needsUpdate = true; let key = '';
  return { tex, draw(road, closes, washed = []) { const k = JSON.stringify([road, closes, washed]); if (k === key) return; key = k; d.fill(0); // road — точки [x, y] в метрах, closes — точка или null
      const spot = (X, Y, r, c, a) => { const ci = (X - x0) * q, cj = (Y - y0) * q, R = Math.ceil(r * q * 1.6); for (let b = -R; b <= R; b++) for (let e = -R; e <= R; e++) { const I = Math.round(ci) + e, J = Math.round(cj) + b; if (I < 0 || J < 0 || I >= W || J >= H) continue; const v = a * 255 * Math.exp(-((I + .5 - ci) ** 2 + (J + .5 - cj) ** 2) / (r * q) ** 2), o = (J * W + I) * 4 + c; if (v > d[o]) d[o] = v; } };
      for (let i = 0; i + 1 < road.length; i++) for (let t = 0; t < 1; t += .25) spot(road[i][0] + (road[i + 1][0] - road[i][0]) * t, road[i][1] + (road[i + 1][1] - road[i][1]) * t, .62, 0, 1); if (closes) spot(closes[0], closes[1], .75, 1, 1);
      // след волны у прибитой вещи: язык с моря, который огибает её со стороны дома; значение падает от середины к краю
      for (const [X, Y] of washed) for (let j = Math.max(0, Math.floor((Y - 1.6 - y0) * q)); j < Math.min(H, (Y + 5 - y0) * q); j++) for (let i = Math.max(0, Math.floor((X - 2.2 - x0) * q)); i < Math.min(W, (X + 2.2 - x0) * q); i++) { const u = x0 + (i + .5) / q - X, v = y0 + (j + .5) / q - Y, w = 1.18 - .10 * v, a = v < .3 ? Math.hypot(u / w, (v - .3) / 1.25) : Math.abs(u) / w, k = clamp(1.25 - a * .75, 0, 1) * clamp((4.6 - v) / 2.6, 0, 1), o = (j * W + i) * 4 + 2; d[o] = Math.max(d[o], k * 255); }
      tex.needsUpdate = true; } }; }

// Линия прибоя: расстояние до границы сглаженного моря и связь с открытой водой. Считается окном вокруг камеры, один раз на отрезок подъёма;
// в текстуре лежат оба конца отрезка (RG — откуда, BA — куда), между ними смешивает шейдер.
function makeSurf(hB, W, H, px, sp, y0) { const k = px / sp, w = W / k, h = H / k, N = w * h, cs = 1 / sp, f = new Float32Array(N); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) f[j * w + i] = (hB[(j * k + (k >> 1)) * W + i * k + (k >> 1)] + hB[(j * k + (k >> 1) - 1) * W + i * k + (k >> 1) - 1]) / 2;
  const data = new Uint16Array(N * 4), tex = new T.DataTexture(data, w, h, T.RGBAFormat, T.HalfFloatType); tex.minFilter = tex.magFilter = T.LinearFilter; const ROWS = 48 * sp, d = new Float32Array(N), S = new Float32Array(N), open = new Uint8Array(N);
  function solve(wl, row) { const j0 = clamp(Math.round((row - 13 - y0) * sp), 0, h - ROWS), j1 = j0 + ROWS, q = [], last = (j1 - 1) * w; d.fill(99, j0 * w, j1 * w); open.fill(0, j0 * w, j1 * w);
    for (let j = j0 + 1; j < j1 - 1; j++) for (let i = 1; i < w - 1; i++) { const o = j * w + i, v = wl - f[o], s = v > 0; if ((wl > f[o - 1]) !== s || (wl > f[o + 1]) !== s || (wl > f[o - w]) !== s || (wl > f[o + w]) !== s) d[o] = Math.min(cs * 1.2, Math.abs(v) / (Math.hypot(f[o + 1] - f[o - 1], f[o + w] - f[o - w]) / (2 * cs) + 1e-4)); }
    const up = (i, j) => { const o = j * w + i, x = Math.min(i ? d[o - 1] : 99, i < w - 1 ? d[o + 1] : 99), y = Math.min(j > j0 ? d[o - w] : 99, j < j1 - 1 ? d[o + w] : 99); let t = Math.min(x, y) + cs; if (Math.abs(x - y) < cs) t = (x + y + Math.sqrt(2 * cs * cs - (x - y) ** 2)) / 2; if (t < d[o]) d[o] = t; };
    for (let r = 0; r < 2; r++) { for (let j = j0; j < j1; j++) { for (let i = 0; i < w; i++) up(i, j); for (let i = w - 1; i >= 0; i--) up(i, j); } for (let j = j1 - 1; j >= j0; j--) { for (let i = w - 1; i >= 0; i--) up(i, j); for (let i = 0; i < w; i++) up(i, j); } }
    for (let o = j0 * w; o < j1 * w; o++) S[o] = f[o] < wl ? d[o] : -d[o]; const lo = j0 * w, hi = j1 * w, add = o => { if (!open[o] && S[o] > 1.55) { open[o] = 1; q.push(o); } }; for (let i = 0; i < w; i++) { add(lo + i); add(last + i); } for (let j = j0; j < j1; j++) { add(j * w); add(j * w + w - 1); }
    while (q.length) { const o = q.pop(), i = o % w; if (i) add(o - 1); if (i < w - 1) add(o + 1); if (o >= lo + w) add(o - w); if (o < hi - w) add(o + w); }
    // от открытого моря прибой доходит на 1,75 м: у закрытой лужи пены нет
    const R = Math.round(1.75 * sp), big = new Float32Array(ROWS * w); for (let j = j0; j < j1; j++) for (let i = 0; i < w; i++) { const o = j * w + i; if (!open[o]) continue; if (i && i < w - 1 && j > j0 && j < j1 - 1 && open[o - 1] && open[o + 1] && open[o - w] && open[o + w]) { big[o - lo] = 1; continue; } for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) { const I = i + a, J = j + b; if (I >= 0 && J >= j0 && I < w && J < j1 && a * a + b * b <= R * R + 1) big[(J - j0) * w + I] = 1; } }
    const wide = blur(big, w, ROWS, 1), out = new Uint16Array(ROWS * w * 2); for (let o = 0; o < ROWS * w; o++) { out[o * 2] = half(S[o + lo]); out[o * 2 + 1] = half(wide[o]); } return { out, j0, wl, row }; }
  const far = half(9), one = half(1), put = (r, c) => { for (let o = 0; o < N; o++) { data[o * 4 + c] = f[o] < r.wl ? far : half(-9); data[o * 4 + c + 1] = one; } for (let o = 0, b = r.j0 * w; o < ROWS * w; o++) { data[(b + o) * 4 + c] = r.out[o * 2]; data[(b + o) * 4 + c + 1] = r.out[o * 2 + 1]; } };
  let a = null, b = null, fresh = false; const SEG = 1.6 * LOOK.VS;
  // level — где вода сейчас, goal — куда идёт, row — ряд, на который смотрит камера. Возвращает долю смеси.
  function update(level, goal, row) { if (fresh) { fresh = false; }
    const past = b && (b.wl >= a.wl ? level > b.wl + 1e-4 || level < a.wl - 1e-4 : level < b.wl - 1e-4 || level > a.wl + 1e-4), done = b && Math.abs(level - b.wl) < 1e-4, off = b && Math.abs(b.row - row) > 6;
    if (!b || past && Math.abs(level - b.wl) > SEG * 2) { a = b = solve(level, row); put(a, 0); put(b, 2); tex.needsUpdate = true; return 1; }
    if ((done || past) && Math.abs(goal - level) > 1e-4) { a = b; b = solve(level + clamp(goal - level, -SEG, SEG), row); put(a, 0); put(b, 2); tex.needsUpdate = true; }
    else if (off) { b = solve(b.wl, row); if (done) { a = b; put(a, 0); } put(b, 2); tex.needsUpdate = true; }
    return a === b || Math.abs(b.wl - a.wl) < 1e-5 ? 1 : clamp((level - a.wl) / (b.wl - a.wl), 0, 1); }
  return { tex, update, reset() { a = b = null; } }; }

// Сетка дна и моря: одна на всё, едет вместе с камерой. Высоту берёт вершинный шейдер, шаг 1 м — чтобы вершины не плавали по песку.
export function gridGeo() { const xs = [0], zs = [2]; for (let x = .27; x <= 8.2; x += .27) xs.push(x, -x); for (let x = 8.6, s = .5; x < 1100; x += s, s *= 1.34) xs.push(x, -x); xs.sort((a, b) => a - b);
  let z = 2; for (; z > -5; z -= 1) zs.push(z - 1); for (; z > -22; z -= .25) zs.push(z - .25); for (; z > -36; z -= .5) zs.push(z - .5); for (; z > -72; z -= 1) zs.push(z - 1); for (let s = 2; z > -2600; z -= s, s *= 1.45) zs.push(z - s);
  const nx = xs.length, nz = zs.length, p = new Float32Array(nx * nz * 3), ix = new Uint16Array((nx - 1) * (nz - 1) * 6); let k = 0; for (const Z of zs) for (const X of xs) { p[k++] = X; p[k++] = 0; p[k++] = Z; }
  k = 0; for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1; ix[k++] = a; ix[k++] = b; ix[k++] = c; ix[k++] = b; ix[k++] = d; ix[k++] = c; }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setIndex(new T.BufferAttribute(ix, 1)); return g; }
export function seaGeo() { const g = new T.PlaneGeometry(2200, 2604, 12, 48).rotateX(-Math.PI / 2); g.translate(0, 0, 4 - 1302); return g; } // море ровное: хватает редкой сетки
export const GRID = 'precision highp float; precision highp sampler2D; uniform float uGridZ, uTrend; uniform vec4 uDom; uniform sampler2D tLandA; float bedAt(vec2 p) { return textureLod(tLandA, (vec2(p.x, -p.y) - uDom.xy) * uDom.zw, 0.).r + uTrend * p.y; }\n';

const v3 = a => `vec3(${a.map(x => x.toFixed(4)).join(', ')})`, DK = (.085 / VS).toFixed(4);
export function sandMaterial(U) {
  return new T.ShaderMaterial({ glslVersion: T.GLSL3, uniforms: U, vertexShader: GRID + 'out vec3 vW; void main() { vec3 q = vec3(position.x, 0., position.z + uGridZ); q.y = bedAt(q.xz); vW = q; gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.); }',
    fragmentShader: COMMON + ZONE + `in vec3 vW; out vec4 o; uniform vec3 uRoadC;
void main() { vec2 p = vW.xz; vec4 B = texture(tLandB, landUV(p)); vec3 V = uCam - vW; float m = length(V); V /= m; m *= FARK;
  // под водой рябь двигает рисунок дна — дешёвое преломление
  float dz = (uWL - vW.y) * ${DK}; vec2 wob = (texture(tN2, p * .22 + uT * .013).xy + texture(tN2, p * .31 - uT * vec2(.016, .009)).xy - 1.) * .16 * sst(.0, .16, dz); p += wob; vec4 A = texture(tLandA, landUV(p)); A.b *= .42; vec4 M = texture(tMask, landUV(p));
  vec4 n1 = texture(tN1, p * .083), n2 = texture(tN1, p * .37 + .2), n3 = texture(tN1, p * vec2(.95, 1.5) + .6); float near = sst(34., 9., m);
  vec3 N = normalize(vec3(B.r + (n2.r - .5) * .16 + (n3.b - .5) * .08 * near, 1., B.g + (n2.g - .5) * .16 + (n3.b - .5) * .08 * near));
  float up = (vW.y - uWL) * ${DK}, upS = (vW.y - uWL) / ${VS.toFixed(4)}, wet = sst(uSoon, min(.02, uSoon * .3), up / ${DK} + (n1.g - .5) * .04);
  vec4 ds = texture(tN1, p * vec2(.24, .62) + .15), dt = texture(tN1, p * vec2(.80, 1.9) + .55); float brk = (ds.g - .5) * .34 + (dt.g - .5) * .12;
  // мокрое: лужи-зеркала, широкая полоса плёнки вдоль воды и в низинах
  float pg = A.g + (n2.r - .5) * .10, pud = sst(.16, .26, pg) * sst(.3, .9, upS), rim = sst(.0, .16, pg) * (1. - pud), low = sst(.012, .080, A.a * ${DK} + (n2.r - .5) * .05) * sst(.0, .6, upS), shore = sst(6., .6, upS + (n1.g - .5) * 6. + (n2.r - .5) * 2.) * sst(-.2, .3, upS), wv = M.b + (n2.r - .5) * .16 + (n1.g - .5) * .12, wash = sst(.44, .58, wv), lip = exp(-pow((wv - .47) / .035, 2.)) * step(.02, M.b), sheet = max(max(shore, low * .85), wash * 1.6) * (1. - pud);
  // крупные пятна тёплого и холодного песка, зерно мелкое и тихое
  vec3 alb = uSandC * mix(vec3(.90, .92, .99), vec3(1.10, 1.05, .94), sst(.30, .72, n1.r)) * (.92 + .16 * n2.r); alb *= 1. + (n3.b - .5) * .20 * near; alb *= 1. - .10 * A.b;
  // всё, что ночью было под водой, сырое: песок темнее и холоднее, сухой только пригорок у дома
  float damp = .30 + .70 * sst(${(4.8 * VS).toFixed(4)}, ${(1.8 * VS).toFixed(4)}, vW.y + (n1.g - .5) * .10); alb *= mix(vec3(1.), ${v3(LOOK.damp)}, damp);
  // лента плёнки по гряде: край рвётся крупным и средним шумом, внутри цельная
  float rib = A.b + (n2.g - .5) * .30 + brk * .55, film = sst(.46 + .10 * near, .92 + .06 * near, rib) * (.55 + .45 * sst(-.10, .10, brk + (A.b - .62) * .5)) * (1. - pud), core = sst(.62, 1.0, A.b + (n2.g - .5) * .20);
  float halo = sst(.10, .52, A.b + (n2.r - .5) * .20);   // вокруг ленты песок просто мокрый и тёмный
  alb *= mix(vec3(1.), vec3(.64, .64, .70), max(max(wet, max(pud, rim)), max(sheet * .8, max(film * .8, halo * .60))));
  float sh = shadowAt(vW, .0022) , nl = wrapL(N, .30) * mix(.42, 1., B.b), ao = B.a; vec3 E = uKeyC * nl * sh + ambient(N) * ao + lampLight(vW, N); float rd = M.r * (.42 + .22 * n2.r + .85 * sst(.45, 1., sin(p.y * 1.25 - uT * 5.5))); E += uRoadC * rd;
  vec3 c = alb * E;
  float nv = max(dot(normalize(mix(N, vec3(0., 1., 0.), .55)), V), 0.), F = .03 + .97 * pow(1. - nv, 5.);
  // зеркало: в луже ровное, в плёнке дрожит. Отражение берётся ближе к горизонту, чем честное: сверху оно было бы тёмно-синим
  float s1 = texture(tN1, p * vec2(.17, .23) + (n2.rg - .5) * .12).r, s2 = texture(tN1, p * vec2(.61, .83) + .4).g, st = s1 * .62 + s2 * .38; vec2 pr = (texture(tN2, p * vec2(.10, .16) + uT * vec2(.006, .010)).xy - .5) * .10;
  vec3 Nf = normalize(mix(vec3(N.x * .22 + (s2 - .5) * .10, 1., N.z * .22 + (s2 - .5) * .22), vec3(pr.x, 1., pr.y), pud)), R0 = reflect(-V, Nf); float el = abs(R0.y);
  vec3 R = normalize(vec3(R0.x, .010 + el * .030, R0.z)), Rs = normalize(vec3(R0.x, .012 + el * mix(.26, .36 + (s1 - .5) * .26, pud), R0.z));
  vec4 ob = textureLod(tRefl, gl_FragCoord.xy / uRes + vec2((s2 - .5) * .010, (n2.g - .5) * .012) * (1. - pud * .7), mix(2.2, .6, pud));
  vec3 rc = skyTex(R, 3.8); rc = mix(rc, dot(rc, vec3(.5, .35, .15)) * mix(vec3(.98, .52, .37), vec3(1.40, .68, .32), core), .92 * sst(34., 10., m)); rc = mix(rc, ob.rgb, ob.a);
  vec3 rs = skyTex(Rs, mix(3., 1.6, pud)); rs = mix(mix(rs * vec3(.86, .84, .88), uAmbU * 1.45 + uBody * .7, mix(.20, .42, pud) + (s2 - .5) * .25) * .90, ob.rgb, ob.a * .92);   // к отражению подмешано общее небо: иначе на рассвете лужи лиловые
  float gl = (.45 + .9 * sst(.25, .75, st)) * film, gr = sst(.70, .84, n3.b + (st - .5) * .3) * max(film, sheet * .6) * near;   // gr — искры мокрых песчинок
  // плёнка неба
  float ks = sheet * (.20 + .14 * sst(.30, .70, st)) + pud * mix(.30, .80, sst(.10, .95, A.g + (s1 - .5) * .9)) + wet * .14 * (1. - pud); c = mix(c, rs, sat(ks + F * .5 * max(sheet, pud)) * mix(.80, 1., sh));
  float k = film * (.30 + .24 * core) * (.76 + .34 * gl) * (1. - .30 * near) * (1. - sheet * .5) + F * .55 * max(film, .10) * (1. - max(sheet, pud)); c = mix(c, rc, sat(k) * mix(.72, 1., sh));
  // зарево в плёнке воды: золото вдоль азимута солнца
  float az = pow(sunAz(R), 10.); c += uKeyC * vec3(.80, .48, .36) * (az * .8 + .2) * (gl * (.07 + .17 * core) + gr * .10) * (.35 + .65 * sh) * (1. - ob.a) * (1. - pud) * step(0., up);
  c += uRoadC * rd * .085;
  // край следа волны: засохшее кружево пены
  if (lip > .01) { vec4 fx = texture(tFoam, p * .62), fy = texture(tFoam, p * 1.7 + .3); float la = lip * sst(.30, .05, fx.r) + lip * .75 * sst(.16, .03, fy.g) + lip * .28; c = mix(c, vec3(.96, .95, .97) * E, sat(la) * .85 * step(0., up)); }
  c += vec3(1.6, .16, .08) * M.g * (.35 + .35 * sin(uT * 7.)) * step(-.5, up);
  c = zoned(c, vW.xz, step(-.35, up)); c = underwater(c, vec3(vW.x, vW.y, vW.z), 1.); o = vec4(mist(c, vW), 1.); }` });
}
