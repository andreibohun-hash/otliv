// Маяк изнутри: круглая комната в разрезе. Стоит далеко за берегом, у неё свой пол и свой свет; снаружи не видна.
import { T } from './bake.js';
import { Kit, box } from './props.js';
import { rnd } from './land.js';
import { SEA } from '../sea.js';

const V3 = T.Vector3, tone = (c, k) => c.map(v => v * k);
export const ROOM = { z: 200, floor: 10 };              // где стоит комната
export const roomAt = (x, y, h = 0) => new V3(x, ROOM.floor + h, ROOM.z - y);
const WOOD = [.36, .215, .115], DARK = [.20, .125, .07], LIME = [.62, .56, .47], TEAL = [.10, .27, .28], RED = [.52, .13, .085], CLOTH = [.62, .30, .13], CREAM = [.72, .62, .46], IRON = [.13, .15, .17];

export function makeRoom(U, scene, W, mat) {
  const g = new T.Group(), k = new Kit(), glow = new Kit(), r = rnd(77), F = ROOM.floor, Z = ROOM.z, R = 2.95, at = (x, h, y) => [x, F + h, Z - y]; g.visible = false; scene.add(g);
  // пол: доски вдоль, круг с деревянной кромкой
  for (let i = -8; i <= 8; i++) { const x = i * .345, half = Math.sqrt(Math.max(.1, R * R - x * x)), y0 = -Math.min(half, 2.35), y1 = half; k.add(box(.33, .08, y1 - y0, .012), tone(WOOD, .78 + r() * .34), 4, at(x, -.04, (y0 + y1) / 2)); }
  k.add(box(1.5, .07, .62, .02), tone(TEAL, .9), 0, at(0, .015, -1.62)); for (const s of [-1, 1]) k.add(box(1.5, .075, .07, .01), CREAM, 0, at(0, .018, -1.62 + s * .22)); // коврик у входа
  // стена полукругом: низ — тёмная доска, верх — белёный кирпич, по верху поясок
  const N = 19; for (let i = 0; i < N; i++) { const a = -.20 + (Math.PI + .40) * (i + .5) / N, x = Math.cos(a) * R, y = Math.sin(a) * R, len = R * (Math.PI + .40) / N + .03, turn = [0, a + Math.PI / 2, 0], win = i === 4 || i === 14; const put = (h0, h1, d, c, kind) => k.add(box(len, h1 - h0, d, .015), c, kind, at(x, (h0 + h1) / 2, y), turn);
    put(0, .78, .20, tone(TEAL, .85 + r() * .25), 4); put(.78, .86, .28, WOOD, 4); if (win) { put(.86, 1.06, .20, tone(LIME, .95), 6); put(1.86, 2.3, .20, tone(LIME, .95), 6); const p = at(x * 1.02, 1.46, y * 1.02); glow.add(box(len, .82, .03, .005), [.62, .50, .34], 1, p, turn, 1, .12); k.add(box(.05, .82, .12, .01), WOOD, 4, at(x, 1.46, y), turn); k.add(box(len, .05, .12, .01), WOOD, 4, at(x, 1.46, y), turn); }
    else for (let q = 0; q < 6; q++) put(.86 + q * .24, .86 + q * .24 + .236, .20 + (r() - .5) * .02, tone(LIME, .84 + r() * .2), 6); put(2.3, 2.42, .30, tone(RED, .95), 0); }
  const S = SEA.room.spots;
  // верстак: стол, тиски, полка с инструментом, моток, доски, лампа
  { const [x, y] = S.bench, a = .62, q = (dx, h, dy) => at(x + Math.cos(a) * dx - Math.sin(a) * dy, h, y + Math.sin(a) * dx + Math.cos(a) * dy), t = [0, a, 0]; k.add(box(1.35, .09, .72, .02), tone(WOOD, 1.1), 4, q(0, .80, .06), t); for (const [dx, dy] of [[-.58, -.22], [.58, -.22], [-.58, .34], [.58, .34]]) k.add(box(.10, .78, .10, .015), DARK, 4, q(dx, .39, dy), t); k.add(box(1.2, .06, .5, .01), DARK, 4, q(0, .22, .06), t);
    k.add(box(.24, .16, .17, .02), IRON, 3, q(.48, .92, -.12), t); k.add(box(.05, .05, .36, .01), IRON, 3, q(.48, .95, -.20), t); k.add(new T.TorusGeometry(.13, .045, 8, 18), CLOTH, 0, q(-.45, .89, .10), [Math.PI / 2, 0, 0]); k.add(new T.CylinderGeometry(.03, .03, .34, 8), WOOD, 4, q(.02, .87, -.10), [Math.PI / 2, 0, a + .8]); k.add(box(.17, .08, .08, .01), IRON, 3, q(.13, .88, -.02), t);
    for (let i = 0; i < 4; i++) k.add(box(.9, .04, .13, .01), tone(WOOD, .8 + r() * .5), 4, q(-.05 + r() * .06, .27 + i * .045, .06 + (r() - .5) * .1), [0, a + (r() - .5) * .1, 0]); }
  // лампа маяка: каменная тумба, сюда встаёт линза; над ней лестница наверх
  { const [x, y] = S.lamp; k.add(new T.CylinderGeometry(.42, .52, .62, 20), tone(LIME, .80), 7, at(x, .31, y + .1)); k.add(new T.CylinderGeometry(.47, .47, .09, 20), RED, 0, at(x, .66, y + .1)); for (let i = 0; i < 7; i++) k.add(box(.46, .05, .12, .01), WOOD, 4, at(x + .95, .32 + i * .31, y + .62 - i * .015)); for (const s of [-1, 1]) k.add(box(.06, 2.35, .07, .01), DARK, 4, at(x + .95 + s * .25, 1.18, y + .66)); }
  // кровать
  { const [x, y] = S.bed, a = -.12, t = [0, a, 0]; k.add(box(.98, .22, 1.62, .03), DARK, 4, at(x + .18, .22, y), t); k.add(box(.90, .16, 1.52, .05), CREAM, 0, at(x + .18, .40, y), t); k.add(box(.94, .14, 1.02, .05), RED, 0, at(x + .18, .455, y - .26), t); k.add(box(.95, .03, .14, .01), CREAM, 0, at(x + .18, .53, y - .05), t); k.add(box(.62, .15, .32, .06), [.75, .70, .62], 0, at(x + .20, .52, y + .56), t); k.add(box(1.02, .62, .08, .02), WOOD, 4, at(x + .16, .42, y + .82), t); }
  const mesh = (geo, m, shade = true) => { const o = new T.Mesh(geo, m); o.frustumCulled = false; if (shade) o.layers.enable(1); g.add(o); return o; }; mesh(k.geo(), mat); mesh(glow.geo(), mat, false);
  // вещи из общей коробки моделей
  const model = (n, s, x, h, y, ry = 0) => { const o = new T.Group(); for (const p of W.partsOf(n)) { const m = new T.Mesh(p.geo, p.mat); m.frustumCulled = false; m.layers.enable(1); o.add(m); } o.scale.setScalar(s); o.position.copy(roomAt(x, y, h)); o.rotation.y = ry; g.add(o); return o; };
  const lamp = model('lantern', .62, S.bench[0] - .10, .85, S.bench[1] + .38, .4), lens = model('lens', .78, S.lamp[0], .72, S.lamp[1] + .1), pile = [model('crate', .9, 1.55, 0, 1.75, .5), model('planks', .95, .98, 0, 2.05, .2), model('net', .85, 2.12, 0, 1.28, .7), model('anchor', .62, -2.35, .05, -.15, .6)];
  return { g, lens, pile, lampAt: roomAt(S.bench[0] - .10, S.bench[1] + .30, 1.25), spot: n => roomAt(S[n][0], S[n][1], n === 'lamp' ? 1.7 : n === 'bed' ? .9 : 1.35),
    show(v) { g.visible = v; }, frame(now, S) { lens.visible = S.lensHome || S.up.lamp > 0; lens.rotation.y = now / 1400; lens.position.y = ROOM.floor + .74 + Math.sin(now / 600) * .03; pile[0].visible = S.stock.wood > 2; pile[1].visible = S.stock.wood > 0; pile[2].visible = S.stock.cloth > 0; pile[3].visible = S.stock.iron > 0; } };
}
