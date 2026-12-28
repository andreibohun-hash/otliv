/* Боты: бегают по той же игре, что и палец. Видят находки на своём экране, воду и часы. */
import * as M from './sea.js';
const { SEA } = M;
// see — на сколько рядов вперёд смотрит; pad — запас секунд на дорогу домой; slack — доля времени, когда просто стоит; want — что мастерит первым
export const BOTS = {
  новичок: { see: 9, pad: 1, slack: .30, wrong: .30 },
  обычный: { see: 11, pad: 4, slack: .15, wrong: .10 },
  умелый: { see: 14, pad: 3, slack: .04, wrong: 0 },
};
export function makeRunner(S, bot, seed = 1) {
  const r = M.mulberry32(seed * 131 + 7); let way = null, goal = null, idle = 0, think = 0, late = 0;
  const wish = () => { const order = ['bag', 'lamp', 'boots', 'road'], out = []; for (const w of order) if (M.price(S, w) && (w !== 'lamp' || S.lensHome)) out.push(w); return out; };
  const need = k => { let n = 0; for (const w of ['bag', 'lamp', 'boots', 'road']) n += Math.max(0, (M.price(S, w)?.[k] || 0) - S.stock[k]); return n; };
  function choose() { const h = S.hero, tHome = M.homeTime(S), room = SEA.bag[S.up.bag] - S.bag.length, L = M.nextLens(S); let best = null, bs = 0;
    const back = y => { const t = M.comesIn(S, Math.max(1, y - 3)); return t; }; if (S.up.lamp < 4 && (S.lens || !room)) return 'home'; if (tHome + bot.pad > back(h.y) && h.y > 2) return 'home'; if (M.phase(S).name === 'flood' && h.y < 3) return 'home';
    const e = M.edge(S), see = o => o.y < h.y + bot.see && o.y > h.y - 7, test = (o, val) => { const d = Math.hypot(o.x - h.x, o.y - h.y), t = d / 3 + SEA.lift[o.type || 'lens']; if (o.y > e + 2 || t + o.y / 3 + bot.pad > back(o.y)) return; const s = val / (d + 2.5) * (r() < bot.wrong ? r() : 1); if (s > bs) { bs = s; best = o; } };
    if (S.up.lamp === 4) { const g = S.world.goal; if (e > g.y - 1) return g; }
    if (room > 0) for (const o of M.visible(S)) if (see(o)) { let v = .35; for (const k in SEA.loot[o.type]) v += SEA.loot[o.type][k] * (need(k) > 0 ? 1.6 : .25); test(o, v); } if (L && see(L)) test(L, 9);
    if (best) return best; if (S.bag.length >= 2 && h.y > 6 && r() < .5) return 'home'; const lens = L && L.y < e ? L.y : e - 3; return { x: 2 + r() * 6, y: Math.max(2, Math.min(e - 1.5, h.y + 5, lens)), roam: true }; }
  // возвращает направление и, если пора, действие в маяке
  return function drive(dt) { const h = S.hero; if (idle > 0) { idle -= dt; return [0, 0, null]; }
    if (S.room) { way = null; for (const w of wish()) if (M.canCraft(S, w)) return toSpot(w === 'lamp' ? 'lamp' : 'bench', ['craft', w]); const p = M.phase(S).name; if (p === 'high' || p === 'flood') return toSpot('bed', ['sleep']); return aim(0, SEA.room.y0 - .4); }
    think -= dt; if (!way || !way.length || think <= 0) { think = .5; const was = goal; goal = choose(); if (goal !== was && r() < bot.slack) { idle = .3 + r() * 1.1; } const g = goal === 'home' ? { x: SEA.yard.gate[0], y: SEA.yard.gate[1] } : goal; way = M.path(S, h.x, h.y, g.x, g.y) || []; if (goal !== 'home' && !way.length) late += dt; }
    if (!goal) return [0, 0, null]; if (goal === 'home' && Math.hypot(h.x - SEA.yard.gate[0], h.y - SEA.yard.gate[1]) < 1) return aim(...SEA.yard.door); if (!goal.roam && goal !== 'home' && Math.hypot(goal.x - h.x, goal.y - h.y) < .5) { return [0, 0, null]; }
    while (way.length && Math.hypot(way[0][0] - h.x, way[0][1] - h.y) < .35) way.shift(); if (!way.length) { if (goal !== 'home' && !goal.roam) return aim(goal.x, goal.y); return [0, 0, null]; } return aim(way[0][0], way[0][1]); };
  function aim(x, y) { const dx = x - S.hero.x, dy = y - S.hero.y, d = Math.hypot(dx, dy) || 1; return [dx / d, dy / d, null]; }
  function toSpot(n, act) { const [x, y] = SEA.room.spots[n]; if (S.spot === n) return [0, 0, act]; return aim(x, y); }
}
export function career(seed, name, { max = 45 * 60, salt = 1, dt = 1 / 20 } = {}) { const S = M.newGame(seed), drive = makeRunner(S, BOTS[name], seed * 17 + salt), log = { lamps: [], first: null, crafts: [], swept: [] }; let t = 0, last = 0, drought = 0, picks = 0;
  while (!S.done && t < max) { const [x, y, act] = drive(dt); let ev = []; if (act) ev = act[0] === 'craft' ? M.craft(S, act[1]) : M.sleep(S); ev = ev.concat(M.tick(S, dt, x, y)); t += dt;
    for (const e of ev) { if (e.k === 'buy' || e.k === 'lampUp') { if (log.first === null) log.first = t; drought = Math.max(drought, t - last); last = t; log.crafts.push([Math.round(t), e.what || 'lamp', e.level]); } if (e.k === 'lampUp') log.lamps.push(Math.round(t)); if (e.k === 'swept') log.swept.push(Math.round(t)); if (e.k === 'pick') picks++; } }
  return { seed, name, done: S.done, t, day: S.day, picks, drought, stock: S.stock, up: S.up, ...log }; }
