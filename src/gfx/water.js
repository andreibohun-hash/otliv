// Поверхность моря: отражение неба и предметов, прибой с кружевом пены, тонкая плёнка у самой кромки.
// Толща воды (бирюза, блики на дне) считается в шейдере дна и предметов — функция underwater в glsl.js.
import { LOOK } from './look.js';
import { T } from './bake.js';
import { COMMON } from './glsl.js';

const DK = (.085 / LOOK.VS).toFixed(4); // глубина в шейдере — в прежних единицах, от высоты ступени не зависит
export const FOAM = `
// s — метры за кромкой пены в сторону моря; возвращает (пена, высота валика, s, тень перед валиком)
vec4 foamAt(vec2 p, float S, float ex, float m) { float ph = texture(tN1, p * .031).r * 9.4 + texture(tN1, p * .012 + .4).g * 6.; float sw = sin(uT * .68 + ph), adv = cos(uT * .68 + ph) * .5 + .5;
  vec4 a = texture(tFoam, p * .21 + uT * .0012), b = texture(tFoam, p * .74 + .3 - uT * .002); float s = S + sw * .20 - .10 + (a.a - .5) * .62 + (b.a - .5) * .16;
  vec4 c = texture(tFoam, p * vec2(.23, .33) + (b.ba - .5) * .03 + vec2(uT * .004, -uT * .003)), e = texture(tFoam, p * .47 + .17 + (a.ba - .5) * .04);
  float w = mix(.20, .34, adv) * (.80 + .4 * b.a), rim = sst(-.010, .030, s) * sst(w * 1.75, w * .70, s + (e.b - .45) * .20 + (c.r - .4) * .20);
  float age = sst(.05, 2.1, s + (a.a - .5) * .8), th = mix(.30, .018, sqrt(age)); float l1 = sst(th, th * .30, c.r + (e.b - .5) * .05), l2 = sst(th * .95, th * .25, e.g) * sst(.95, .10, s);
  float lace = max(l1, l2 * .75) * sst(0., .05, s) * sst(2.0, .40, s + (a.a - .5) * 1.5) * (.55 + .45 * e.b);
  float k = sst(.34, .60, ex), f = max(rim, lace * mix(.85, .40, age)) * k; float x = sat(s / (w * 1.7)); return vec4(f, rim * sqrt(max(0., 4. * x * (1. - x))) * k, s, sst(-.13, -.01, s) * step(s, .02) * k); }
`;
export function waterMaterial(U) {
  return new T.ShaderMaterial({ glslVersion: T.GLSL3, uniforms: U, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendEquation: T.AddEquation,
    // поверхность — ровная плита; к камере подтянута на полтора процента, чтобы накат пены ложился на песок, а не нырял под него
    vertexShader: 'uniform float uGridZ, uWL; out vec3 vW; void main() { vec3 q = vec3(position.x, uWL + .010, position.z + uGridZ); vW = q; gl_Position = projectionMatrix * viewMatrix * vec4(mix(q, cameraPosition, .014), 1.); }',
    fragmentShader: COMMON + FOAM + `in vec3 vW; out vec4 o; uniform float uSurfK; uniform vec3 uSky1;
vec2 surf(vec2 su) { vec4 t = texture(tSurf, su); return mix(t.rg, t.ba, uSurfK); }
void main() { vec2 p = vW.xz; float bed = texture(tLandA, landUV(p)).r + uTrend * p.y, d = (uWL - bed) * ${DK}; if (d < -.085) discard; vec2 su = surfUV(p); vec2 sf = mix(surf(su), vec2(9., 1.), max(sst(.955, .985, su.y), sst(.46, .49, abs(su.x - .5)))); vec3 V = uCam - vW; float m = length(V); V /= m; m *= FARK;
  float ex = sf.g; vec4 fo = vec4(0., 0., -1., 0.); if (ex > .3 && sf.r > -1.2 && sf.r < 5.) fo = foamAt(p, sf.r, ex, m);
  float run = d > 0. ? 1. : sst(-.005, .015, fo.z) * sst(-.050, -.015, d) * sst(.4, .6, ex); if (run <= 0. && fo.w <= 0.) discard;
  // рябь: в луже почти стекло, в открытом море крупнее
  float open = sat(sf.r * .35) * sst(.4, .8, ex), amp = mix(.030, .085, open), calm = sst(.0, .10, d) * mix(1., .50, sst(12., 40., m)); vec2 dr = vec2(.012, .020) * uT;
  vec4 r1 = texture(tN2, p * vec2(.075, .125) + dr * .55), r2 = texture(tN2, p * vec2(.20, .36) - dr.yx * .8); vec2 sl = ((r1.xy - .5) * 1.5 + (r2.xy - .5)) * amp * 2.2 + ((texture(tN2, p * vec2(.16, .25) + dr * 1.7).zw - .5) + (r2.zw - .5)) * amp * .55; sl *= calm; vec2 sr = (r1.xy - .5) * amp * 3.3 * calm;   // sr — крупная рябь: ею ломаем отражения предметов
  // пологая зыбь идёт к берегу
  vec2 e = vec2(.30, 0.); vec2 gS = vec2(surf(surfUV(p + e.xy)).r - surf(surfUV(p - e.xy)).r, surf(surfUV(p + e.yx)).r - surf(surfUV(p - e.yx)).r) / .6; float gl = max(length(gS), .2); gS /= gl;
  float swell = cos(sf.r * 2.3 + uT * 1.05 + r1.x * 3.) * exp(-max(sf.r - 1., 0.) * .12) * open * sst(60., 30., m); sl += gS * swell * .055;
  // вдали море ложится полосами: спокойные держат цвет горизонта, взъерошенные — цвет неба повыше
  float far = sst(14., 46., m), b1 = texture(tN1, p * vec2(.0065, .046) + uT * vec2(.0007, .0011)).r, b2 = texture(tN1, p * vec2(.021, .165) - uT * vec2(.0016, .0009)).g, b3 = texture(tN1, p * vec2(.0022, .013) + .3).r, band = sst(.40, .62, b1 * .46 + b2 * .32 + b3 * .22 + (r1.y - .5) * .10);
  sl *= mix(1., .35 + .9 * band, far);
  vec3 n = normalize(vec3(-sl.x, 1., -sl.y)); float nv = sat(dot(n, V)), F = .022 + .978 * pow(1. - nv, 5.); F = sat(F * 1.22);
  vec3 R = reflect(-V, n); R.y = mix(abs(R.y) * .80, .010 + abs(R.y) * .20 + .46 * band * band, far); R = normalize(R); float lod = mix(1.0, 2.4, far);
  vec3 c = skyTex(R, lod) * mix(vec3(1.), mix(vec3(.96), vec3(.62), band) * mix(vec3(.66, .90, 1.06), vec3(1.), pow(sunAz(R), 60.)), far); vec2 suv = gl_FragCoord.xy / uRes + vec2(mix(sr.x, sl.x, .3) * .20, mix(-abs(sr.y) * .55 + sr.y * .15, -abs(sl.y) * .40, .3)) * mix(1., .30, far); vec4 ob = textureLod(tRefl, suv, .8 + 1.5 * sst(8., 40., m)); c = mix(c, ob.rgb, ob.a * mix(.94, .80, far));
  // дорожка солнца
  float az = sunAz(R), spark = sst(.50, .76, texture(tN1, vec2(p.x * .085, p.y * .30) + vec2(uT * .004, -uT * .011) + sl * .35).a * .7 + texture(tN1, vec2(p.x * .19, p.y * .62) - vec2(uT * .006, uT * .017)).a * .3 + (r1.x - .5) * .15); c += uSky1 * vec3(1.5, 1.35, 1.1) * (pow(az, mix(300., 900., sst(20., 120., m))) * (.10 + 1.7 * spark) + pow(az, 60.) * .10 * spark) * mix(.40, 1.1, far) * (1. - ob.a);
  float a = F * run; vec3 col = c * a, body = uBody * .75 + uMistA * .06 + uMistA * .06 * far; float solid = sst(24., 64., m) * run; col += body * (1. - a) * solid; a = mix(a, 1., solid);
  // кромка воды: тонкий светлый валик и тёмный подмыв
  vec4 lb = texture(tLandB, landUV(p)); float ed = d / ${DK} / (length(lb.xy) * .75 + .02); float edge = sst(.0, .008, ed) * sst(.030, .012, ed) * sst(19., 8., m) * (1. - fo.x); col += (c * .5 + uAmbU * .45) * edge * .30; a = max(a, edge * .20);
  // пена
  float dark = max(fo.w * .38, 0.) * sst(-.06, -.01, d); col *= 1. - dark; a = a + (1. - a) * dark;
  if (fo.x > .002) { float bub = texture(tFoam, p * 1.35 + uT * .003).b; vec2 g = gS * (sat(fo.z / .13) * 2. - 1.) * -.55 * step(.02, fo.y); vec3 fn = normalize(vec3(g.x + (bub - .5) * .9, 1.15, g.y + (bub - .5) * .9));
    float nl = wrapL(fn, .45), sh = shadowAt(vW, .003); vec3 E = uKeyC * nl * sh * .70 + ambient(fn) * vec3(1.02, 1.04, 1.10) + lampLight(vW, fn); vec3 fc = vec3(1.02, 1.01, 1.02) * E * (.66 + .56 * bub) * (.84 + .32 * fo.y); float fa = sat(fo.x); col = mix(col, fc, fa); a = mix(a, 1., fa); }
  // дымка: ложится и на прозрачную часть, долей a
  vec3 mc = mist(col / max(a, .001), vW); o = vec4(mc * a, a); }` });
}
