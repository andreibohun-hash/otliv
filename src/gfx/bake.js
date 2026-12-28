// Запекание на видеокарте при старте: шумы, рябь, кружево пены и развёртка неба. Во время игры — только выборки.
import { NOISE, COMMON, SKY } from './glsl.js';
export const T = window.THREE;
const cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), scn = new T.Scene(), tri = new T.BufferGeometry();
tri.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const quad = new T.Mesh(tri); quad.frustumCulled = false; scn.add(quad);
export const VQ = 'out vec2 vQ; void main() { vQ = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';
export function pass(frag, uniforms = {}) { return new T.ShaderMaterial({ glslVersion: T.GLSL3, vertexShader: VQ, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false }); }
export function blit(renderer, mat, target) { quad.material = mat; renderer.setRenderTarget(target); renderer.render(scn, cam); }

export function bakeNoise(renderer) {
  const make = (size, body) => {
    const rt = new T.WebGLRenderTarget(size, size, { wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, generateMipmaps: true, depthBuffer: false, anisotropy: 8 });
    const m = pass(`precision highp float; precision highp int; in vec2 vQ; out vec4 o; ${NOISE} ${body}`); blit(renderer, m, rt); m.dispose(); return rt.texture; };
  // R, G — крупные мягкие пятна, B — мелкое зерно, A — мазки, вытянутые по горизонтали
  const n1 = make(512, `void main() { vec2 w = vec2(fbm(vQ, ivec2(5), 3, 40), fbm(vQ, ivec2(5), 3, 50)) * .05;
    float st = fbm(vQ + w * vec2(.4, .5), ivec2(5, 34), 4, 60); o = vec4(fbm(vQ + w, ivec2(4), 6, 1) * .95 + .5, fbm(vQ - w, ivec2(5), 6, 11) * .95 + .5, fbm(vQ, ivec2(38), 3, 21) * .9 + .5, st * 1.05 + .5); }`);
  // рябь: RG — наклон крупной, BA — мелкой
  const n2 = make(512, `float H(vec2 u) { vec2 w = vec2(fbm(u, ivec2(3), 2, 3), fbm(u, ivec2(3), 2, 7)) * .10; float a = gn((u + w) * 6., ivec2(6), 11), b = gn((u - w) * 13., ivec2(13), 12), c = gn((u + w.yx) * 27., ivec2(27), 13); return (1. - abs(a)) * .55 + b * .22 + c * .07; }
    float K(vec2 u) { vec2 w = vec2(fbm(u, ivec2(6), 2, 23), fbm(u, ivec2(6), 2, 27)) * .05; return gn((u + w) * 18., ivec2(18), 31) * .5 + gn((u - w) * 37., ivec2(37), 32) * .25; }
    void main() { float e = 1. / 512.; vec2 g = vec2(H(vQ + vec2(e, 0.)) - H(vQ - vec2(e, 0.)), H(vQ + vec2(0., e)) - H(vQ - vec2(0., e))) / (2. * e), f = vec2(K(vQ + vec2(e, 0.)) - K(vQ - vec2(e, 0.)), K(vQ + vec2(0., e)) - K(vQ - vec2(0., e))) / (2. * e); o = vec4(g * .055 + .5, f * .035 + .5); }`);
  // пена: R — до границы крупной ячейки, G — мелкой, B — пузыри, A — круглые выпуклости кромки
  const foam = make(512, `void main() { vec2 w = vec2(fbm(vQ, ivec2(4), 4, 5), fbm(vQ, ivec2(4), 4, 9)); vec2 a = voro(vQ + w * .085, ivec2(7), 1), b = voro(vQ + w * .05, ivec2(19), 2), c = voro(vQ + w * .02, ivec2(46), 3), d = voro(vQ - w * .03, ivec2(90), 4);
    float l = 1. - min(1., abs(gn((vQ + w * .04) * 5., ivec2(5), 71)) * 1.7); float l2 = 1. - min(1., abs(gn((vQ - w * .03) * 12., ivec2(12), 72)) * 1.7);
    o = vec4(a.y * 1.9, b.y * 1.9, (1. - c.x) * .62 + (1. - d.x) * .38, l * .68 + l2 * .32); }`);
  return { n1, n2, foam };
}

// Развёртка неба для отражений: перепекается, когда меняется пояс
export function skyBaker(renderer, U) {
  const rt = new T.WebGLRenderTarget(512, 256, { type: T.HalfFloatType, wrapS: T.RepeatWrapping, wrapT: T.ClampToEdgeWrapping, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, generateMipmaps: true, depthBuffer: false });
  const m = pass(COMMON + SKY + `in vec2 vQ; out vec4 o; void main() { float y = vQ.y * vQ.y, a = (vQ.x - .5) * 6.2831853, r = sqrt(max(0., 1. - y * y)); o = vec4(skyCol(vec3(sin(a) * r, y, -cos(a) * r), 0.), 1.); }`, { ...U, tSky: { value: null } });
  return { tex: rt.texture, bake() { blit(renderer, m, rt); } };
}
