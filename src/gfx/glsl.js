// Общие куски шейдеров: небо, свет, туман, взгляд сквозь воду. Всё считается в линейном HDR, тон ставит последний проход (post.js).
import { LOOK } from './look.js';
const DK = (.085 / LOOK.VS).toFixed(4); // цвет воды считается от глубины в ступенях: плоский берег не обедняет бирюзу
const v3 = a => `vec3(${a.map(x => x.toFixed(4)).join(', ')})`;

// Шум с повтором: нужен только запеканию текстур (bake.js).
export const NOISE = `
uint hsh(ivec2 p, ivec2 per, int s) { p = ((p % per) + per) % per; uint n = uint(p.x) * 1597334677u ^ uint(p.y) * 3812015801u ^ uint(s) * 2798796415u; n = (n ^ (n >> 15)) * 2246822519u; n ^= n >> 13; n *= 3266489917u; return n ^ (n >> 16); }
float h1(ivec2 p, ivec2 per, int s) { return float(hsh(p, per, s) >> 8) / 16777216.; }
vec2 h2(ivec2 p, ivec2 per, int s) { uint n = hsh(p, per, s); return vec2(float(n & 65535u), float(n >> 16)) / 65536.; }
float gn(vec2 p, ivec2 per, int s) { ivec2 i = ivec2(floor(p)); vec2 f = fract(p), u = f * f * f * (f * (f * 6. - 15.) + 10.); vec4 g;
  for (int k = 0; k < 4; k++) { ivec2 o = ivec2(k & 1, k >> 1); float a = h1(i + o, per, s) * 6.2831853; g[k] = dot(vec2(cos(a), sin(a)), f - vec2(o)); }
  return mix(mix(g.x, g.y, u.x), mix(g.z, g.w, u.x), u.y) * 1.41; }
float fbm(vec2 uv, ivec2 per, int oct, int s) { float a = .5, r = 0.; for (int k = 0; k < oct; k++) { r += a * gn(uv * vec2(per), per, s + k); a *= .5; per *= 2; } return r; }
// ближайшая точка, расстояние до границы ячейки
vec2 voro(vec2 uv, ivec2 per, int s) { vec2 p = uv * vec2(per); ivec2 n = ivec2(floor(p)); vec2 f = fract(p), mr = vec2(0.); ivec2 mg = ivec2(0); float md = 9.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { ivec2 g = ivec2(i, j); vec2 r = vec2(g) + .12 + .76 * h2(n + g, per, s) - f; float d = dot(r, r); if (d < md) { md = d; mr = r; mg = g; } }
  float ed = 9.; for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) { ivec2 g = mg + ivec2(i, j); vec2 r = vec2(g) + .12 + .76 * h2(n + g, per, s) - f; if (dot(mr - r, mr - r) > 1e-5) ed = min(ed, dot(.5 * (mr + r), normalize(r - mr))); }
  return vec2(sqrt(md), ed); }
`;

export const COMMON = `
precision highp float; precision highp sampler2D;
uniform float uT, uWL, uTrend, uPass, uSoon, uFarK; uniform vec3 uCam, uSunD, uKeyD, uKeyC, uAmbU, uAmbD, uAmbG, uMistA, uMistB, uSandC, uBody; uniform vec2 uRes; uniform vec4 uDom, uSDom, uLampP, uLampC;
uniform sampler2D tSky, tN1, tN2, tFoam, tLandA, tLandB, tSurf, tShadow, tRefl, tMask; uniform mat4 uShM;
#define sat(x) clamp(x, 0., 1.)
#define FARK .42 // камера стоит далеко и сверху: дальность для мелочей, пены и дымки считается короче
float sst(float a, float b, float x) { x = clamp((x - a) / (b - a), 0., 1.); return x * x * (3. - 2. * x); }
vec2 landUV(vec2 p) { return (vec2(p.x, -p.y) - uDom.xy) * uDom.zw; }
vec2 surfUV(vec2 p) { return (vec2(p.x, -p.y) - uSDom.xy) * uSDom.zw; }
// небо из запечённой развёртки: v — корень из высоты, чтобы у горизонта хватало точек; lod размывает отражение
vec3 skyTex(vec3 d, float lod) { return textureLod(tSky, vec2(atan(d.x, -d.z) * .15915494 + .5, sqrt(sat(d.y))), lod).rgb; }
float sunAz(vec3 d) { return max(0., dot(normalize(d.xz + 1e-5), normalize(uSunD.xz))); }
// рассеянный свет: сверху небо, снизу песок, со стороны солнца широкое зарево
vec3 ambient(vec3 n) { return mix(uAmbD, uAmbU, sat(n.y * .5 + .5)) + uAmbG * pow(sat(dot(n, normalize(vec3(uSunD.x, .25, uSunD.z))) * .6 + .4), 2.); }
float wrapL(vec3 n, float w) { return sat((dot(n, uKeyD) + w) / (1. + w)); }
// свет фонаря маяка: тёплое пятно вокруг дома, в сумерках заметнее
vec3 lampLight(vec3 w, vec3 n) { vec3 d = uLampP.xyz - w; float r2 = dot(d, d); return uLampC.rgb * uLampC.a * sat(dot(n, d) / sqrt(r2) * .6 + .4) / (1. + r2 * .34); }
// дымка: ближние 30 м чистые, дальше густеет; у воды вдали лежит полосами
vec3 mist(vec3 c, vec3 w) { vec3 d = w - uCam; float m = length(d); d /= m; m *= FARK; float s = pow(sunAz(d), 90.);
  float f = 1. - exp(-max(m - 30., 0.) * .0068), n = texture(tN1, w.xz * vec2(.013, .040) + uT * vec2(.0014, .0004)).r;
  float low = exp(-max(w.y - uWL, 0.) / 1.3) * sst(34., 62., m) * sst(.40, .70, n) * .72; f = max(f, low);
  return mix(c, mix(uMistA, uMistB, s * .85), sat(f)); }
// взгляд сквозь воду: красный гаснет первым, сетка бликов на дне, снизу добавляется цвет толщи
vec3 underwater(vec3 c, vec3 w, float cau) { float dz = (uWL - w.y) * ${DK}; if (dz <= 0.) return c; vec3 V = normalize(uCam - w); float path = dz * (1. + 1. / sqrt(1. - (1. - V.y * V.y) * .56));
  vec3 T = exp(-path * ${v3(LOOK.waterAbs)}); vec2 q = w.xz * .21 + (texture(tN2, w.xz * .11 + uT * .008).xy - .5) * .30;
  float a = texture(tFoam, q + uT * vec2(.011, .006)).r, b = texture(tFoam, q * 1.31 - uT * vec2(.007, .012) + .37).r; float k = pow(sat(1. - min(a, b) * 1.7), 3.);
  c *= 1. + vec3(.46, .40, .30) * k * cau * sst(.02, .10, dz) * exp(-dz * 2.4);
  return c * T + uBody * (1. - T); }
float shadowAt(vec3 w, float bias) { vec4 q = uShM * vec4(w, 1.); vec3 s = q.xyz * .5 + .5; if (any(lessThan(s.xy, vec2(.01))) || any(greaterThan(s.xy, vec2(.99))) || s.z > 1.) return 1.;
  float r = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.283, z = s.z - bias; mat2 m = mat2(cos(r), sin(r), -sin(r), cos(r)); float bl = 0., n = 0.;
  const vec2 P[8] = vec2[8](vec2(-.33, .12), vec2(.21, -.41), vec2(.52, .33), vec2(-.61, -.38), vec2(.08, .74), vec2(-.72, .49), vec2(.83, -.22), vec2(-.12, -.88));
  for (int i = 0; i < 4; i++) { float d = texture(tShadow, s.xy + m * P[i * 2] * .006).r; if (d < z) { bl += d; n++; } }
  float rad = n < .5 ? .0016 : clamp((z - bl / n) * .055, .0009, .0062); float o = 0.; for (int i = 0; i < 8; i++) o += step(z, texture(tShadow, s.xy + m * P[i] * rad).r); return o * .125; }
`;

// Процедурное небо: прямой показ и запекание для отражений
export const SKY = `
uniform vec3 uSky[8]; uniform float uSunEl;
float cn(vec2 p) { return texture(tN1, p).r * .50 + texture(tN1, p * 2.7 + .31).g * .28 + texture(tN1, p * 6.3 + .7).r * .22; }
vec3 skyCol(vec3 d, float disc) { float e = degrees(asin(clamp(d.y, -1., 1.))), az = degrees(atan(d.x, -d.z)) - ${LOOK.sunAz.toFixed(2)}, aa = abs(az), sn = exp(-aa * aa / 130.), sw = exp(-aa * aa / 1800.); e = max(e, 0.);
  vec3 hor = mix(uSky[0], uSky[1], sw * .40 + sn * .60), mid = mix(uSky[2], uSky[3], sw * .55 + sn * .35);
  vec3 c = mix(hor, mid, sst(.2, 2.6, e)); c = mix(c, uSky[4], sst(2.4, 9., e)); c = mix(c, uSky[5], sst(8., 30., e)); c = mix(c, uSky[6], sst(28., 80., e));
  float dd = length(vec2(az, (e - uSunEl) * 1.15)); c += uSky[1] * (exp(-dd * dd / 7.) * .26 + exp(-dd / 6.) * .24);
  // облака: у горизонта тонкие полосы, выше — комья; снизу их подсвечивает солнце
  vec2 q = vec2(az * .0150, .90 * log(1. + e * .135)) + vec2(uT * .00016, 0.); float n = cn(q), m = cn(q + vec2(clamp(-az * .2, -1., 1.) * .0035, -.017));
  float th = mix(.475, .40, sst(.8, 4.5, e)) + .06 * sst(20., 60., e), k = sst(th, th + .085, n) * sst(.22, .75, e), lit = sat((n - m) * 7. + .28) * (.35 + .65 * sw) * exp(-e * .035);
  vec3 body = mix(uSky[7], uSky[7] * vec3(1.5, 1.08, .78), sn * .7); body = mix(body, uSky[5] * 1.15, sst(10., 40., e)); vec3 cl = mix(body, mix(uSky[3] * vec3(.95, .98, 1.15), uSky[1] * 1.22, sn), sat(lit)); c = mix(c, cl, k * mix(.86, .55, sst(14., 50., e)));
  // солнце: персиковый диск, к краю краснее, вокруг мягкий ореол
  if (disc > 0.) { float r = length(vec2(az, degrees(asin(clamp(d.y, -1., 1.))) - uSunEl)); c += vec3(1.25, .42, .15) * exp(-max(r - .6, 0.) * 1.7) * .42; c = mix(c, mix(vec3(2.6, 1.42, .66), vec3(2.3, .72, .24), sst(.15, .70, r)), sst(.74, .66, r)); }
  return c; }
`;
