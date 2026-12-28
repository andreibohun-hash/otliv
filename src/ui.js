/* =====================================================================
   Экраны и надписи поверх картинки (DOM). Ничего не решает: показывает S и зовёт обратно main.js.
   ===================================================================== */
import { CFG as RULES, price } from './core.js';

/* ---------- слова: всё, что игрок может прочитать ---------- */
export const TEXT = {
  ru: { title: 'Отлив', day: 'День', lead: 'Веди', back: 'Домой', lens: 'Неси домой', sea: 'Море отступило', big: 'Большой отлив', give: 'Отдаться волне', end: 'Второй маяк горит', days: 'дней', next: 'Новый берег',
    sound: 'Звук', lang: 'Русский', unlock: 'Открыть всё', lock: 'Вернуть мою игру', reset: 'Сбросить', sure: 'Точно сбросить?', shore: 'Берег', belts: ['Пляж', 'Лодки', 'Пароход', 'Деревня', 'Кости'], morning: 'Заново с утра', close: 'Закрыть', fail: 'Не загрузилось. Нажми, чтобы повторить.' },
  en: { title: 'Ebbtide', day: 'Day', lead: 'Lead', back: 'Go home', lens: 'Bring it home', sea: 'The sea drew back', big: 'Great ebb', give: 'Let the wave take me', end: 'The second light is lit', days: 'days', next: 'New shore',
    sound: 'Sound', lang: 'English', unlock: 'Unlock all', lock: 'Back to my game', reset: 'Reset', sure: 'Really reset?', shore: 'Shore', belts: ['Beach', 'Boats', 'Steamer', 'Village', 'Bones'], morning: 'Restart this morning', close: 'Close', fail: 'Could not load. Tap to retry.' },
};

/* ---------- рисунки: одни и те же в рюкзаке, на ценниках и в простом виде ---------- */
const svg = s => `<svg viewBox="0 0 48 48" fill="none" stroke-linecap="round" stroke-linejoin="round">${s}</svg>`;
export const ICON = {
  shell: svg('<path d="M24 41c-3 0-5-1.500-6-4C9 33 5 25 7 18 12 9 19 7 24 7s12 2 17 11c2 7-2 15-11 19-1 2.500-3 4-6 4Z" fill="#f3a79b"/><path d="M24 38V11M19 36 13 15M29 36l6-21M15 33 8 21M33 33l7-12" stroke="#d57a74" stroke-width="2.600"/><path d="M12 15c4-4 8-5 12-5" stroke="#ffd9cd" stroke-width="3"/>'),
  planks: svg('<path d="m6 32 30-20 5 7-30 20Z" fill="#8a5a38"/><path d="m5 21 35 12-3 8L3 29Z" fill="#b98050"/><path d="m9 25 26 9M15 31l24-15" stroke="#7a4d30" stroke-width="2"/><circle cx="9" cy="26" r="1.500" fill="#5b3a28"/><circle cx="35" cy="35" r="1.500" fill="#5b3a28"/>'),
  net: svg('<path d="M7 17c4 16 8 24 17 24s13-8 17-24c-8 5-26 5-34 0Z" fill="#6f9c8a"/><path d="M13 21c3 9 7 15 11 19M24 21v20M35 21c-3 9-7 15-11 19M9 26c9 5 21 5 30 0M13 34c7 3 15 3 22 0" stroke="#3f6d62" stroke-width="2"/><path d="M7 17c8 5 26 5 34 0" stroke="#c9a06a" stroke-width="4"/><circle cx="13" cy="19" r="3.600" fill="#e8735a"/><circle cx="35" cy="19" r="3.600" fill="#e8735a"/><circle cx="24" cy="21" r="3.600" fill="#e8735a"/>'),
  lantern: svg('<path d="M16 14c0-10 16-10 16 0" stroke="#6b4a3a" stroke-width="3"/><path d="M15 14h18l3 6H12Z" fill="#a5533f"/><path d="M14 20h20l-2 17H16Z" fill="#ffd36e"/><path d="M24 24c4 4 3 9 0 10-3-1-4-6 0-10Z" fill="#fff6d8"/><path d="M19 20v17M29 20v17" stroke="#a5533f" stroke-width="2"/><path d="M12 37h24v5H12Z" fill="#a5533f"/>'),
  crate: svg('<path d="M7 12h34v29H7Z" fill="#b98050"/><path d="m11 16 26 21M37 16 11 37" stroke="#8a5a38" stroke-width="4"/><path d="M9 14h30v25H9Z" stroke="#7a4d30" stroke-width="4"/>'),
  anchor: svg('<circle cx="24" cy="9" r="4" stroke="#53616b" stroke-width="4"/><path d="M24 13v28M15 19h18" stroke="#53616b" stroke-width="5"/><path d="M8 27c1 10 8 14 16 14s15-4 16-14" stroke="#6d7d87" stroke-width="5"/><path d="m4 31 4-7 6 5ZM44 31l-4-7-6 5Z" fill="#6d7d87"/>'),
  chest: svg('<path d="M7 21C7 9 41 9 41 21v3H7Z" fill="#9c5a38"/><path d="M7 24h34v17H7Z" fill="#b56f43"/><path d="M7 24h34M13 13v28M35 13v28" stroke="#e9b44c" stroke-width="3.400"/><path d="M20 21h8v9h-8Z" fill="#ffd36e"/><circle cx="24" cy="25" r="1.700" fill="#7a4d30"/>'),
  lens: svg('<path d="m24 4 14 9v18L24 44 10 31V13Z" fill="#ffd36e"/><path d="m24 4 14 9-14 7-14-7Z" fill="#fff3c9"/><path d="M24 20v24L10 31V13Z" fill="#ffbf4a"/><path d="M15 19v9" stroke="#fff8e2" stroke-width="3"/>'),
  coin: svg('<circle cx="24" cy="24" r="18" fill="#e79a2e"/><circle cx="24" cy="22" r="17" fill="#ffc857"/><circle cx="24" cy="22" r="12" stroke="#e79a2e" stroke-width="2.600"/><path d="M21 29h6l-1-11h-4ZM20 17h8" stroke="#c97a1c" stroke-width="2.600"/>'),
  boots: svg('<path d="M13 6h13v21c4 3 11 3 13 8v5H13Z" fill="#4c5f66"/><path d="M13 6h13v6H13Z" fill="#e8735a"/><path d="M12 38h28v4H12Z" fill="#2f3c43"/><path d="M17 17v13" stroke="#7d929a" stroke-width="3"/>'),
  bag: svg('<path d="M15 14c0-11 18-11 18 0" stroke="#6b4a3a" stroke-width="4"/><path d="M9 20c0-12 30-12 30 0v17c0 6-30 6-30 0Z" fill="#a87148"/><path d="M9 20c4 7 26 7 30 0" stroke="#6b4a3a" stroke-width="3"/><path d="M16 29h16v9H16Z" fill="#c48e5f"/><path d="M22 24h4v7h-4Z" fill="#ffd36e"/>'),
  road: svg('<path d="M19 6h10l10 36H9Z" fill="#8a5a38"/><path d="M18.500 10h11M17 17h14M15 24h18M13 31h22M11 38h26" stroke="#d2a06c" stroke-width="4.600"/>'),
  bell: svg('<path d="M24 5c-10 0-12 9-12 17 0 6-2 9-5 12h34c-3-3-5-6-5-12 0-8-2-17-12-17Z" fill="#f0b64a"/><path d="M17 15c1-4 3-6 6-6" stroke="#fff0c4" stroke-width="3"/><path d="M7 34h34" stroke="#c98a26" stroke-width="4"/><circle cx="24" cy="40" r="4.500" fill="#c98a26"/>'),
  wave: svg('<path d="M4 34C8 14 22 6 33 11c6 3 7 9 4 12-3-4-9-4-11 0-3 6 4 12 18 12v7H4Z" fill="#54b4b6"/><path d="M4 34C8 14 22 6 33 11c6 3 7 9 4 12" stroke="#fff6e6" stroke-width="4"/>'),
  gear: svg('<path d="M9 14h30M9 24h30M9 34h30" stroke="currentColor" stroke-width="4"/><circle cx="17" cy="14" r="4.500" fill="currentColor"/><circle cx="31" cy="24" r="4.500" fill="currentColor"/><circle cx="20" cy="34" r="4.500" fill="currentColor"/>'),
};

// Рука в рукаве жёлтого дождевика: та же, что у героя. Кончик пальца — точка (17, 9) в кадре 92×124.
const HAND = { w: 92, h: 124, tip: [17, 9], svg: `<svg viewBox="0 0 92 124" fill="none" stroke-linecap="round" stroke-linejoin="round"><defs>
<linearGradient id="hs" x1="10" y1="10" x2="70" y2="86" gradientUnits="userSpaceOnUse"><stop stop-color="#ffe4cb"/><stop offset=".55" stop-color="#f6c3a0"/><stop offset="1" stop-color="#dd9478"/></linearGradient>
<linearGradient id="hc" x1="34" y1="82" x2="84" y2="120" gradientUnits="userSpaceOnUse"><stop stop-color="#ffd25a"/><stop offset="1" stop-color="#e79a2e"/></linearGradient></defs>
<path d="M11 13c-3-8 9-13 13-5l13 28c1-6 11-7 14 0 2-5 11-4 13 2 3-4 10-2 12 4l6 20c3 11 0 19-3 25l-35 14c-8-6-19-13-26-23-4-6-9-10-12-15-4-7 4-13 10-8l8 7Z" fill="url(#hs)"/>
<path d="m37 36 6 14M51 36l5 12M64 38l4 10" stroke="#c97f66" stroke-width="2.400" opacity=".7"/><path d="M14 11c1-3 5-4 7-1l2 4-6 3Z" fill="#fff1e4" opacity=".9"/><path d="M24 62c5 3 9 8 11 13" stroke="#c97f66" stroke-width="2.400" opacity=".55"/>
<path d="M40 92 82 75c4-1 6 1 7 4l3 12v33H50L38 99c-1-3-1-5 2-7Z" fill="url(#hc)"/><path d="m44 101 42-17" stroke="#fff0b8" stroke-width="3" opacity=".7"/></svg>` };

const $ = s => document.querySelector(s), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const el = (tag, cls, html = '') => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; return e; };
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* on: { buy(what), ring(), give(), sound(), lang(), unlock(), belt(k), shore(n), reset(), morning(), next(), open(), closed() } */
export function createUI(on) {
  const root = $('#ui'), hud = $('#hud'), dayB = $('#day'), slots = $('#slots'), purse = $('#purse'), title = $('#title'), sheet = $('#sheet'), coach = $('#coach'), give = $('#give'), ring = $('#ring'), end = $('#end'), tagsEl = $('#tags'), gear = $('#gear');
  let T = TEXT.ru, lang = 'ru', S = null, shown = 0, tagsOn = false, only = null, L = null, handEl, wordEl, trail, say = null, sure = false;
  const press = (e, f) => e.addEventListener('click', ev => { ev.stopPropagation(); f(ev); });
  $('#gear').innerHTML = ICON.gear; ring.innerHTML = ICON.bell; purse.innerHTML = ICON.coin + '<b>0</b>';
  press(gear, () => openSheet()); press(dayB, () => openSheet()); press(ring, () => on.ring()); press(give, () => on.give());

  /* ценники на предметах */
  const tags = {}; for (const w of ['bag', 'boots', 'road']) { const b = tags[w] = el('button', 'tag', `<span class="what">${ICON[w]}</span><span class="gain"></span><span class="cost">${ICON.coin}<b></b></span><i class="fill"></i>`); b.dataset.what = w; tagsEl.append(b); press(b, () => { if (on.buy(w)) { b.classList.remove('yes'); void b.offsetWidth; b.classList.add('yes'); } else { b.classList.remove('no'); void b.offsetWidth; b.classList.add('no'); } }); }
  const lamp = el('div', 'lamp', ICON.lens.repeat(4)); tagsEl.append(lamp);

  /* рука */
  coach.innerHTML = `<svg class="trail"><path/></svg><div class="touch"></div><div class="hand">${HAND.svg}</div><b class="word"></b>`;
  handEl = coach.querySelector('.hand'); wordEl = coach.querySelector('.word'); trail = coach.querySelector('path'); const touch = coach.querySelector('.touch');
  Object.assign(handEl.style, { width: HAND.w + 'px', height: HAND.h + 'px', left: -HAND.tip[0] + 'px', top: -HAND.tip[1] + 'px', transformOrigin: `${HAND.tip[0]}px ${HAND.tip[1]}px` });

  // что даст покупка — рисунком, без слов
  function gain(w) {
    const l = S.up[w]; if (w === 'bag') return `${RULES.bag[l]}<u></u>${RULES.bag[l + 1]}`;
    if (w === 'boots') { const y = k => 43 - k * 9, wave = (k, c, t) => `<path d="M2 ${y(k)}q5.500-5 11 0t11 0 11 0 11 0" stroke="${c}" stroke-width="${t}" fill="none" stroke-linecap="round"/>`; return ICON.boots.replace('</svg>', (l ? wave(l, 'var(--dim)', 3) : '') + wave(l + 1, 'var(--sea)', 5) + '</svg>'); }
    const p = n => 6 + RULES.roadLen[n] / S.world.L * 76; return `<svg viewBox="0 0 88 24" class="wide"><path d="M6 14H82" stroke="var(--dim)" stroke-width="4" stroke-dasharray="1 7" stroke-linecap="round"/><path d="M6 14H${p(l + 1)}" stroke="var(--amber)" stroke-width="7" stroke-linecap="round"/><path d="M6 14H${p(l) + .1}" stroke="var(--wood)" stroke-width="7" stroke-linecap="round"/><circle cx="82" cy="14" r="5" fill="var(--coral)"/></svg>`;
  }
  function refreshTags() { for (const [w, b] of Object.entries(tags)) { const c = price(S, w), off = !tagsOn || c === null || (only && only !== w); b.hidden = off; if (off) continue; b.querySelector('.gain').innerHTML = gain(w); b.querySelector('.cost b').textContent = c; b.classList.toggle('can', S.money >= c); b.querySelector('.fill').style.transform = `scaleX(${clamp(S.money / c, 0, 1)})`; } lamp.hidden = !tagsOn; [...lamp.children].forEach((e, i) => e.classList.toggle('on', i < S.up.lamp)); }
  function place(spot, W, H) { // каждый кадр: ценник над предметом, не вылезая за край и не наезжая на соседа
    if (tagsOn) { const list = Object.entries(tags).filter(([, b]) => !b.hidden).map(([w, b]) => ({ b, p: spot(w), w: b.offsetWidth, h: b.offsetHeight })).filter(o => o.p).sort((a, b) => a.p.px - b.p.px); const low = Math.max(0, ...list.map(o => o.p.py)); let left = 8;
      list.forEach((o, i) => { const rest = list.slice(i).reduce((a, q) => a + q.w + 6, 0); o.x = clamp(o.p.px - o.w / 2, left, W - 2 - rest); left = o.x + o.w + 6; o.b.style.transform = `translate(${Math.round(o.x)}px,${Math.round(clamp(low + 26, 90, H - o.h - 14))}px)`; });
      const l = spot('lamp'); if (l) lamp.style.transform = `translate(${Math.round(clamp(l.px - lamp.offsetWidth / 2, 8, W - lamp.offsetWidth - 8))}px,${Math.round(clamp(l.py - 74, 60, Math.min(H, list.length ? low + 26 : H) - 40))}px)`; }
  }

  function bagHud() { const r = S.run, n = RULES.bag[S.up.bag]; hud.classList.toggle('run', !!r); slots.hidden = !r; purse.hidden = !!r; if (!r) return;
    const want = r.bag.map(o => o.type).join() + '|' + n + '|' + (r.lens || ''); if (slots.dataset.k === want) return; slots.dataset.k = want; slots.classList.toggle('many', n > 8); slots.innerHTML = (r.lens ? `<i class="lens">${ICON.lens}</i>` : '') + '<div>' + Array.from({ length: n }, (_, i) => `<i class="${r.bag[i] ? 'got' : ''}">${r.bag[i] ? ICON[r.bag[i].type] : ''}</i>`).join('') + '</div>'; }
  function sync(s) { S = s; dayB.textContent = `${T.day} ${S.day}`; bagHud(); if (!counting) money(S.money); refreshTags(); give.hidden = !S.run?.cut; }
  function money(v) { shown = v; purse.lastChild.textContent = Math.round(v); }

  /* добыча на крыльце: вещи по одной улетают в кошелёк */
  let counting = 0;
  function porch(items, lost, total, spot, ms) { counting++; const p = spot('porch') || { px: 195, py: 600 }, box = root.getBoundingClientRect(), q = purse.getBoundingClientRect(), all = items.concat(lost || []), step = Math.min(44, 320 / Math.max(1, all.length)); let have = total - items.reduce((a, o) => a + o.value, 0); money(have);
    all.forEach((o, i) => { const kept = i < items.length, e = el('div', 'loot', ICON[o.type]); root.append(e); const x = p.px + (i - (all.length - 1) / 2) * step - 24, y = p.py - 60; e.style.transform = `translate(${x}px,${y}px) scale(1.1)`;
      setTimeout(() => { e.style.transition = `transform ${ms * 1.6}ms cubic-bezier(.5,-.2,.7,1), opacity ${ms * 1.6}ms`; if (kept) e.style.transform = `translate(${q.left - box.left}px,${q.top - box.top}px) scale(.5)`; else { e.style.transform = `translate(${x}px,${y - 150}px) scale(.8)`; e.style.opacity = '.0'; } }, ms * (2 + i)); setTimeout(() => { e.remove(); if (kept) { have += o.value; money(have); purse.classList.remove('hit'); void purse.offsetWidth; purse.classList.add('hit'); on.coin?.(i); } }, ms * (3.6 + i)); });
    setTimeout(() => { counting--; money(S.money); }, ms * (4 + all.length)); return ms * (4 + all.length); }

  /* рука: { id, kind: 'lead' | 'tap', path: () => [{px,py}…], word } */
  function teach(l, now) { if (l && L?.id === l.id) { L.path = l.path; return; } L = l ? { ...l, at: now } : null; if (!l) coach.hidden = true; }
  function hush(now, wait = 1300) { if (L) L.at = now + wait; coach.hidden = true; }
  function hand(now, W, H) {
    if (say && now > say.until) { say = null; $('#say').hidden = true; } if (!L || now < L.at) { coach.hidden = true; return; }
    const pts = L.path(); if (!pts || pts.length < (L.kind === 'tap' ? 1 : 2)) { coach.hidden = true; return; }
    const tap = L.kind === 'tap', loop = tap ? 1500 : 2300, q = ((now - L.at) % loop) / loop, w = L.word ? T[L.word] : ''; coach.hidden = false; if (wordEl.textContent !== w) wordEl.textContent = w; wordEl.hidden = !w;
    let x, y, lift, a = 1; const E = t => t * t * (3 - 2 * t), at = t => { const n = (pts.length - 1) * t, i = Math.min(pts.length - 2, n | 0), f = n - i; return pts.length < 2 ? pts[0] : { px: pts[i].px + (pts[i + 1].px - pts[i].px) * f, py: pts[i].py + (pts[i + 1].py - pts[i].py) * f }; };
    if (tap) { const p = pts[0]; x = p.px; y = p.py; lift = q < .35 ? 1 - E(q / .35) : q < .55 ? 0 : E(clamp((q - .55) / .3, 0, 1)); trail.style.opacity = 0; }
    else { const p = at(E(clamp((q - .18) / .55, 0, 1))); x = p.px; y = p.py; lift = q < .16 ? 1 - E(q / .16) : q < .78 ? 0 : E(clamp((q - .78) / .15, 0, 1)); a = q < .08 ? .55 + q / .08 * .45 : q > .9 ? 1 - (q - .9) * 6 : 1; trail.style.opacity = a; trail.setAttribute('d', pts.map((p, i) => (i ? 'L' : 'M') + p.px.toFixed(1) + ' ' + p.py.toFixed(1)).join('')); }
    if (reduced) lift = 0; handEl.style.transform = `translate(${x + lift * 14}px,${y + lift * 20}px) rotate(${-6 + lift * 8}deg) scale(${1 + lift * .08})`; handEl.style.opacity = a; const down = lift < .1; touch.style.transform = `translate(${x}px,${y}px) scale(${down ? 1 : .4})`; touch.style.opacity = down ? .9 : 0;
    if (w) { const n = pts[pts.length - 1], ww = wordEl.offsetWidth; wordEl.style.transform = `translate(${clamp(n.px - ww / 2, 10, W - ww - 10)}px,${clamp(n.py - (n.py > pts[0].py ? -58 : 84), 70, H - 60)}px)`; }
  }
  function caption(key, now, ms) { const s = $('#say'); s.textContent = T[key]; s.hidden = false; s.classList.remove('in'); void s.offsetWidth; s.classList.add('in'); say = { until: now + ms }; }

  /* листок настроек и чит */
  let state = {};
  function openSheet() { sure = false; drawSheet(); sheet.hidden = false; on.open(); }
  function closeSheet() { if (sheet.hidden) return; sheet.hidden = true; on.closed(); }
  press(sheet, e => { if (e.target === sheet) closeSheet(); });
  function drawSheet() { const s = state = on.state(), b = (id, txt, cls = '') => `<button data-do="${id}" class="${cls}">${txt}</button>`;
    sheet.innerHTML = `<div class="card"><button class="x" data-do="close" aria-label="${T.close}">×</button><div class="row">${b('sound', `${T.sound}<em class="sw ${s.mute ? '' : 'on'}"></em>`)}${b('lang', T.lang)}</div>${s.run ? b('morning', T.morning) : ''}
      <div class="cheat">${b('unlock', s.unlock ? T.lock : T.unlock, 'dash')}${s.unlock ? `<div class="grid">${T.belts.map((t, i) => b('belt' + i, t, S.up.lamp === i ? 'on' : '')).join('')}</div><div class="row">${[1, 2, 3].map(n => b('shore' + n, `${T.shore} ${n}`, S.seed === n ? 'on' : '')).join('')}</div>` : ''}${b('reset', sure ? T.sure : T.reset, 'dash' + (sure ? ' hot' : ''))}</div></div>`;
    for (const x of sheet.querySelectorAll('[data-do]')) press(x, () => act(x.dataset.do)); }
  function act(d) { if (d === 'close') return closeSheet(); if (d === 'reset' && !sure) { sure = true; return drawSheet(); } sure = false;
    if (d.startsWith('belt')) { on.belt(+d.slice(4)); return closeSheet(); } if (d.startsWith('shore')) { on.shore(+d.slice(5)); return closeSheet(); } on[d](); if (d === 'reset' || d === 'morning') return closeSheet(); drawSheet(); }

  function setLang(l) { lang = l; T = TEXT[l]; document.documentElement.lang = l; title.textContent = T.title; document.title = T.title; give.innerHTML = ICON.wave + `<span>${T.give}</span>`; if (S) sync(S); if (!end.hidden) finale(end.dataset.d); }
  function finale(d) { end.dataset.d = d; end.innerHTML = `<h1>${T.end}</h1><p>${d} ${lang === 'ru' ? plural(d) : T.days}</p><button class="go">${T.next}</button>`; end.hidden = false; hud.hidden = true; press(end.querySelector('button'), () => { hud.hidden = end.hidden = true; hud.hidden = false; on.next(); }); }
  const plural = n => (n % 10 === 1 && n % 100 !== 11 ? 'день' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'дня' : 'дней');
  return {
    sync, place, porch, teach, hush, hand, caption, finale, setLang, openSheet, closeSheet, lesson: () => (coach.hidden ? null : L?.id), busy: () => !sheet.hidden || !end.hidden,
    title(v) { title.classList.toggle('off', !v); }, tags(v, just = null) { tagsOn = v; only = just; gear.hidden = !!S?.run; if (S) refreshTags(); }, tagAt(w) { const b = tags[w]; if (b.hidden) return null; const r = b.getBoundingClientRect(), o = root.getBoundingClientRect(); return { px: r.left - o.left + r.width * .5, py: r.top - o.top + r.height * .72 }; },
    ring(p, W) { ring.hidden = !p; if (p) ring.style.transform = `translate(${Math.round(clamp(p.px - 34, 8, W - 76))}px,${Math.round(Math.max(80, p.py - 100))}px)`; }, ringAt() { const r = ring.getBoundingClientRect(), o = root.getBoundingClientRect(); return { px: r.left - o.left + 34, py: r.top - o.top + 40 }; },
    full() { slots.classList.remove('full'); void slots.offsetWidth; slots.classList.add('full'); }, got() { const i = slots.querySelectorAll('.got'); const e = i[i.length - 1]; if (e) e.classList.add('new'); }, hideEnd() { end.hidden = true; hud.hidden = false; },
  };
}
