/* =====================================================================
   Звук: только синтез WebAudio, ни одного файла. Просыпается по первому касанию (iOS).
   Волны слышны тем громче, чем ближе вода. Музыка — редкие ноты, растёт вместе с маяком.
   ===================================================================== */
import { mulberry32 } from './shore.js';

export const SND = {
  master: 0.8, waves: 0.16, wavesNear: 0.30, steps: 0.34, music: 0.10,
  scale: [0, 2, 4, 7, 9],              // пентатоника: любые две ноты ладят
  root: 196,                           // соль малой октавы
  every: [2.6, 1.9],                   // секунд между нотами: первый пояс и последний
};
const hz = n => SND.root * 2 ** (n / 12), note = i => hz(SND.scale[((i % 5) + 5) % 5] + 12 * Math.floor(i / 5));

export function createAudio(log = () => {}) {
  let ac = null, out = null, noise = null, hall = null, surf = null, mute = false, near = .3, lvl = 0, tense = false, held = false, next = 0, idx = 4, n = 0; const r = mulberry32(28122026);

  function prepare() { // заранее, за полосой загрузки: создание контекста держит страницу до 170 мс
    if (!ac) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; try { build(new A()); } catch { ac = null; } } }
  function wake() { prepare(); if (ac && ac.state !== 'running') ac.resume().catch(() => {}); } // зовётся из обработчика касания: иначе iOS молчит
  function build(c) {
    ac = c; out = ac.createGain(); out.gain.value = mute ? 0 : SND.master; const lim = ac.createDynamicsCompressor(); lim.threshold.value = -12; lim.ratio.value = 5; out.connect(lim).connect(ac.destination);
    noise = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1;
    hall = ac.createDelay(1); hall.delayTime.value = .31; const fb = ac.createGain(), lp = ac.createBiquadFilter(); fb.gain.value = .38; lp.type = 'lowpass'; lp.frequency.value = 1700; hall.connect(lp).connect(fb).connect(hall); lp.connect(out);
    // прибой: шум через фильтр, громкость и тембр дышат двумя медленными волнами
    const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), l1 = ac.createOscillator(), l2 = ac.createOscillator(), a1 = ac.createGain(), a2 = ac.createGain(); src.buffer = noise; src.loop = true; f.type = 'lowpass'; f.frequency.value = 520; g.gain.value = SND.waves;
    l1.frequency.value = .13; l2.frequency.value = .085; a1.gain.value = .05; a2.gain.value = 210; l1.connect(a1).connect(g.gain); l2.connect(a2).connect(f.frequency); src.connect(f).connect(g).connect(out); src.start(); l1.start(); l2.start(); surf = { f, g }; next = ac.currentTime + 1.2;
  }
  const on = () => ac && !mute && ac.state === 'running';
  function tone(f, { t = 0, d = .3, v = .2, type = 'sine', to = 0, a = .006, wet = .25 } = {}) { if (!on()) return; const at = ac.currentTime + t, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, at); if (to) o.frequency.exponentialRampToValueAtTime(to, at + d); g.gain.setValueAtTime(.0001, at); g.gain.exponentialRampToValueAtTime(v, at + a); g.gain.exponentialRampToValueAtTime(.0001, at + d); o.connect(g).connect(out); if (wet) { const w = ac.createGain(); w.gain.value = wet; g.connect(w).connect(hall); } o.start(at); o.stop(at + d + .05); }
  function hiss({ t = 0, d = .1, v = .2, f = 900, to = 0, q = .8, type = 'bandpass', a = .004 } = {}) { if (!on()) return; const at = ac.currentTime + t, s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; b.type = type; b.frequency.setValueAtTime(f, at); if (to) b.frequency.exponentialRampToValueAtTime(to, at + d); b.Q.value = q; g.gain.setValueAtTime(.0001, at); g.gain.exponentialRampToValueAtTime(v, at + a); g.gain.exponentialRampToValueAtTime(.0001, at + d); s.connect(b).connect(g).connect(out); s.start(at, r() * 2.5); s.stop(at + d + .05); }
  function bell(base, v, d, t = 0) { for (const [k, a, l] of [[1, 1, 1], [2.01, .55, .7], [2.76, .4, .5], [5.4, .18, .25]]) tone(base * k, { t, d: d * l, v: v * a, wet: .5 }); } // неровные обертоны делают из синусов металл
  const say = (name, f) => { if (on()) f(); log(name); };

  const play = {
    step: e => { const j = .9 + r() * .2, v = SND.steps * (.8 + r() * .3); if (!on()) return; if (e.wade) { hiss({ d: .2, v: v * .9, f: 700 * j, to: 1500, q: .7, a: .03 }); tone(170 * j, { d: .1, v: .05, to: 320, wet: 0 }); } else if (e.road) { tone(150 * j, { d: .09, v: v * .55, type: 'triangle', to: 95, wet: 0 }); hiss({ d: .035, v: v * .35, f: 1900 }); } else { hiss({ d: .085, v: v * .55, f: 520 * j, q: .6 }); hiss({ t: .03, d: .06, v: v * .22, f: 2300 * j }); } },
    pick: e => say('pick', () => { const k = Math.min(6, Math.round(Math.log2(e.value + 1) * 2)); tone(note(5 + k), { d: .22, v: .16, type: 'triangle' }); tone(note(7 + k), { t: .07, d: .34, v: .15, type: 'triangle' }); if (e.value >= 5) tone(note(9 + k), { t: .15, d: .5, v: .14, type: 'triangle' }); hiss({ d: .06, v: .1, f: 1200 }); }),
    full: () => say('full', () => { tone(190, { d: .1, v: .15, type: 'triangle', to: 150 }); tone(150, { t: .1, d: .16, v: .14, type: 'triangle', to: 115 }); }),
    block: () => say('block', () => { hiss({ d: .26, v: .12, f: 420, to: 900, a: .05 }); }),
    lens: () => say('lens', () => { [5, 7, 9, 10, 12].forEach((k, i) => tone(note(k), { t: i * .09, d: 1.1, v: .13, wet: .6 })); hiss({ d: .9, v: .04, f: 5200, q: 3, a: .3 }); }),
    bell: () => say('bell', () => { bell(330, .24, 2.4); bell(330, .2, 2.4, .62); }),
    tower: () => say('tower', () => { bell(147, .34, 4.5); }),
    cut: () => say('cut', () => { hiss({ d: 1.1, v: .3, f: 260, to: 1100, type: 'lowpass', a: .3 }); tone(98, { d: .9, v: .2, to: 62, type: 'triangle' }); }),
    swept: () => say('swept', () => { hiss({ d: 1.9, v: .5, f: 300, to: 2400, type: 'lowpass', a: .7 }); hiss({ t: .9, d: 1.6, v: .25, f: 2600, to: 400, a: .2 }); }),
    home: () => say('home', () => { tone(note(5), { d: .5, v: .12, type: 'triangle' }); tone(note(8), { t: .1, d: .7, v: .11, type: 'triangle' }); }),
    coin: i => say('coin', () => tone(note(10 + Math.min(7, i)), { d: .16, v: .1, type: 'triangle' })),
    buy: () => say('buy', () => { hiss({ d: .07, v: .22, f: 900 }); [5, 8, 10].forEach((k, i) => tone(note(k), { t: .05 + i * .07, d: .45, v: .13, type: 'triangle' })); }),
    no: () => say('no', () => tone(165, { d: .12, v: .12, type: 'triangle', to: 130 })),
    lampUp: () => say('lampUp', () => { [0, 4, 7, 12, 16].forEach((k, i) => tone(hz(k), { t: .1 + i * .13, d: 3, v: .11, a: .2, wet: .5 })); hiss({ t: .9, d: 2.8, v: .28, f: 1900, to: 240, type: 'lowpass', a: .5 }); }),
    final: () => say('final', () => { [0, 7, 12, 16, 19, 24].forEach((k, i) => tone(hz(k), { t: i * .22, d: 4, v: .12, a: .1, wet: .6 })); }),
    tap: () => { tone(620, { d: .05, v: .05, wet: 0 }); },
  };

  // Раз в кадр: прибой по расстоянию до воды и редкие ноты.
  function frame(dist, level, warn, frozen) {
    if (!on()) return; near = Math.max(0, 1 - Math.max(0, dist - 1) / 5); const t = ac.currentTime; surf.g.gain.setTargetAtTime(frozen ? .02 : SND.waves * .5 + SND.wavesNear * near, t, frozen ? .08 : .5); surf.f.frequency.setTargetAtTime(380 + near * 520, t, .5); lvl = level; tense = warn; held = frozen;
    if (t < next) return; const beat = SND.every[0] + (SND.every[1] - SND.every[0]) * lvl / 4; next = t + beat * (.7 + r() * .6) * (tense ? .62 : 1); if (held || (n++ % 7 === 6 && !tense)) return; // пауза — тоже музыка
    idx = Math.max(0, Math.min(11, idx + Math.round((r() - .5) * 5))); const f = note(idx) * (tense ? .5 : 1); tone(f, { d: 2.4, v: SND.music, a: .03, wet: .55 }); if (n % 4 === 0) tone(note(idx % 5) / 2, { d: 3.6, v: SND.music * .8, a: .4, wet: .3 }); if (lvl > 1 && r() < .3) tone(note(idx + 2), { t: .16, d: 1.8, v: SND.music * .6, wet: .55 });
  }
  function setMute(v) { mute = v; if (ac) out.gain.setTargetAtTime(v ? 0 : SND.master, ac.currentTime, .03); }
  document.addEventListener('visibilitychange', () => { if (!ac) return; if (document.hidden) ac.suspend(); else ac.resume().catch(() => {}); });
  return { prepare, wake, play, frame, setMute, get state() { return ac ? ac.state : 'none'; } };
}
