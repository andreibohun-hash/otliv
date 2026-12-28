/* =====================================================================
   Экраны и надписи поверх картинки (DOM). Ничего не решает: показывает S и зовёт обратно main.js.
   ===================================================================== */
import { CFG as RULES, price, stepsLeft, wayHome } from './core.js';

/* ---------- слова: всё, что игрок может прочитать ---------- */
export const TEXT = {
  ru: { title: 'Отлив', sub: 'Собирай, пока море не вернулось', day: 'День', tap: 'Тапни находку: герой дойдёт сам', step: 'Каждый шаг — море ближе', back: 'Пора домой: добыча станет монетами', buy: 'Купи рюкзак побольше', full: 'Рюкзак полон. Домой!',
    late: 'Не успеешь вернуться', dare: 'Рискнёшь? Тапни ещё раз', sea: 'Туда не пройти', lens: 'Линза! Неси её на маяк', bell: 'Пора домой!', cut: 'Отрезало!', swept: 'Смыло. Половина добычи уплыла к берегу', tower: 'Колокол держит море: +10 шагов', tower10: '+10 шагов', prize: 'Линза', goal: 'Второй маяк',
    steps: 'шагов до прилива', home: 'Домой', cost: n => n + ' ' + many(n, 'шаг', 'шага', 'шагов'), homeIn: n => 'Домой: ' + n + ' ' + many(n, 'шаг', 'шага', 'шагов'), sea2: (a, b) => 'День длиннее: ' + a + ' → ' + b + ' ' + many(b, 'шаг', 'шага', 'шагов'),
    aim: (a, b) => 'Линза маяка: день ' + a + ' → ' + b + ' ' + many(b, 'шаг', 'шага', 'шагов'), aimEnd: 'Дойди до второго маяка', bag: 'Рюкзак', boots: 'Сапоги', road: 'Мостки', bagIs: (a, b) => a + ' → ' + b + ' ' + many(b, 'место', 'места', 'мест'), bootsIs: 'ходить по мелкой воде', roadIs: n => 'идти вдвое дальше, ' + n + ' ' + many(n, 'клетка', 'клетки', 'клеток'), max: 'куплено всё',
    end: 'Второй маяк горит', days: n => n + ' ' + many(n, 'день', 'дня', 'дней'), next: 'Новый берег', sound: 'Звук', lang: 'Русский', unlock: 'Открыть всё', lock: 'Вернуть мою игру', reset: 'Сбросить', sure: 'Точно сбросить?', shore: 'Берег', belts: ['Пляж', 'Лодки', 'Пароход', 'Деревня', 'Кости'], morning: 'Заново с утра', close: 'Закрыть' },
  en: { title: 'Ebbtide', sub: 'Gather before the sea returns', day: 'Day', tap: 'Tap a find: the hero walks there', step: 'Every step brings the sea closer', back: 'Go home: finds turn into coins', buy: 'Buy a bigger bag', full: 'Bag is full. Go home!',
    late: "You won't make it back", dare: 'Tap again to risk it', sea: "Can't get there", lens: 'A lens! Bring it to the lighthouse', bell: 'Time to go home!', cut: 'Cut off!', swept: 'Washed out. Half the finds drifted ashore', tower: 'The bell holds the sea: +10 steps', tower10: '+10 steps', prize: 'Lens', goal: 'Second lighthouse',
    steps: 'steps till high tide', home: 'Home', cost: n => n + (n === 1 ? ' step' : ' steps'), homeIn: n => 'Home: ' + n + (n === 1 ? ' step' : ' steps'), sea2: (a, b) => 'Longer day: ' + a + ' → ' + b + ' steps',
    aim: (a, b) => 'Lighthouse lens: day ' + a + ' → ' + b + ' steps', aimEnd: 'Reach the second lighthouse', bag: 'Bag', boots: 'Boots', road: 'Boardwalk', bagIs: (a, b) => a + ' → ' + b + ' slots', bootsIs: 'wade in shallow water', roadIs: n => 'go twice as far, ' + n + ' cells', max: 'all bought',
    end: 'The second light is lit', days: n => n + (n === 1 ? ' day' : ' days'), next: 'New shore', sound: 'Sound', lang: 'English', unlock: 'Unlock all', lock: 'Back to my game', reset: 'Reset', sure: 'Really reset?', shore: 'Shore', belts: ['Beach', 'Boats', 'Steamer', 'Village', 'Bones'], morning: 'Restart this morning', close: 'Close' },
};
function many(n, a, b, c) { return n % 10 === 1 && n % 100 !== 11 ? a : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? b : c; }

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
  feet: svg('<path d="M15 7c5 0 7 5 6 11-1 4-3 6-6 6s-6-2-6-7c0-6 2-10 6-10Z" fill="currentColor"/><path d="M12 28c3 1 6 1 8-1 1 4-1 7-4 7s-4-3-4-6Z" fill="currentColor"/><path d="M33 15c-5 0-7 5-6 11 1 4 3 6 6 6s6-2 6-7c0-6-2-10-6-10Z" fill="currentColor"/><path d="M36 36c-3 1-6 1-8-1-1 4 1 7 4 7s4-3 4-6Z" fill="currentColor"/>'),
  house: svg('<path d="M6 25 24 8l18 17" stroke="currentColor" stroke-width="6"/><path d="M12 23v18h24V23L24 12Z" fill="currentColor"/>'),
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

/* on: { buy(what), home(), sound(), lang(), unlock(), belt(k), shore(n), reset(), morning(), next(), open(), closed() } */
export function createUI(on) {
  const root = $('#ui'), hud = $('#hud'), clockEl = $('#clock'), leftEl = $('#left'), track = $('#track'), dayB = $('#day'), slots = $('#slots'), purse = $('#purse'), title = $('#title'), sheet = $('#sheet'), coach = $('#coach'), end = $('#end'), gear = $('#gear'), dock = $('#dock'), homeB = $('#home'), hintEl = $('#hint');
  let T = TEXT.ru, lang = 'ru', S = null, shown = 0, dockOn = false, L = null, say = null, sure = false, tip = null, now = 0;
  const press = (e, f) => e.addEventListener('click', ev => { ev.stopPropagation(); f(ev); });
  gear.innerHTML = ICON.gear; purse.innerHTML = ICON.coin + '<b>0</b>'; $('#clock .feet').innerHTML = ICON.feet; $('#track u').innerHTML = $('#home i').innerHTML = ICON.house;
  press(gear, () => openSheet()); press(dayB, () => openSheet()); press(homeB, () => on.home());

  /* покупки: три карточки словами — что это, что даст, сколько стоит */
  const cards = {}, row = $('#cards'); for (const w of ['bag', 'boots', 'road']) { const b = cards[w] = el('button', 'buy', `<span class="what">${ICON[w]}</span><b class="name"></b><span class="gain"></span><span class="cost">${ICON.coin}<b></b></span>`); b.dataset.what = w; row.append(b); press(b, () => { const ok = on.buy(w); b.classList.remove('yes', 'no'); void b.offsetWidth; b.classList.add(ok ? 'yes' : 'no'); }); }
  function gain(w) { const l = S.up[w]; return w === 'bag' ? T.bagIs(RULES.bag[l], RULES.bag[l + 1]) : w === 'boots' ? T.bootsIs : T.roadIs(RULES.roadLen[l + 1]); }
  function refreshDock() { dock.hidden = !dockOn || !!S.run; if (dock.hidden) return; const lamp = S.up.lamp, last = lamp >= RULES.day.length - 1; $('#aim').innerHTML = ICON.lens + '<span></span>'; $('#aim span').textContent = last ? T.aimEnd : T.aim(RULES.day[lamp], RULES.day[lamp + 1]);
    row.hidden = S.day === 1 && !S.money || Object.keys(cards).every(w => price(S, w) === null); for (const [w, b] of Object.entries(cards)) { const c = price(S, w); b.querySelector('.name').textContent = T[w]; b.querySelector('.gain').textContent = c === null ? T.max : gain(w); b.querySelector('.cost').hidden = c === null; b.querySelector('.cost b').textContent = c; b.classList.toggle('can', c !== null && S.money >= c); b.classList.toggle('done', c === null); } }

  /* шкала дня: сколько шагов до прилива; тёплая часть — столько нужно, чтобы дойти домой */
  let leftWas = -1; function steps(s) { S = s; const n = RULES.day[S.up.lamp], left = Math.ceil(stepsLeft(S) - 1e-6), way = S.run ? wayHome(S) : null, need = way ? (way.ok ? Math.ceil(way.cost) : left) : 0, spare = way && S.run.y ? way.margin : 99;
    if (left !== leftWas) { leftEl.textContent = left; leftWas = left; } const cap = Math.max(n, left); track.style.setProperty('--left', left / cap); track.style.setProperty('--need', Math.min(left, need) / cap); clockEl.classList.toggle('hot', !!S.run && spare <= 5); homeB.classList.toggle('hot', !!S.run && spare <= 5); clockEl.classList.toggle('idle', !S.run);
    homeB.hidden = !S.run || S.run.y < 1 || S.run.cut; if (!homeB.hidden) homeB.querySelector('b').textContent = T.home + ' · ' + T.cost(need); }

  function bagHud() { const r = S.run, n = RULES.bag[S.up.bag]; slots.hidden = !r; purse.hidden = !!r; if (!r) return;
    const want = r.bag.map(o => o.type).join() + '|' + n + '|' + (r.lens || ''); if (slots.dataset.k === want) return; slots.dataset.k = want; slots.classList.toggle('many', n > 7); slots.innerHTML = (r.lens ? `<i class="lens">${ICON.lens}</i>` : '') + '<div>' + Array.from({ length: n }, (_, i) => `<i class="${r.bag[i] ? 'got' : ''}">${r.bag[i] ? ICON[r.bag[i].type] : ''}</i>`).join('') + '</div>'; }
  function sync(s) { S = s; dayB.textContent = `${T.day} ${S.day}`; steps(S); bagHud(); if (!counting) money(S.money); refreshDock(); gear.hidden = !!S.run; }
  function money(v) { shown = v; purse.lastChild.textContent = Math.round(v); }

  /* добыча на крыльце: вещи по одной улетают в кошелёк */
  let counting = 0;
  function porch(items, lost, total, spot, ms) { counting++; const p = spot('porch') || { px: 195, py: 600 }, box = root.getBoundingClientRect(), q = purse.getBoundingClientRect(), all = items.concat(lost || []), step = Math.min(44, 320 / Math.max(1, all.length)); let have = total - items.reduce((a, o) => a + o.value, 0); money(have);
    all.forEach((o, i) => { const kept = i < items.length, e = el('div', 'loot', ICON[o.type]); root.append(e); const x = p.px + (i - (all.length - 1) / 2) * step - 24, y = p.py - 60; e.style.transform = `translate(${x}px,${y}px) scale(1.1)`;
      setTimeout(() => { e.style.transition = `transform ${ms * 1.6}ms cubic-bezier(.5,-.2,.7,1), opacity ${ms * 1.6}ms`; if (kept) e.style.transform = `translate(${q.left - box.left}px,${q.top - box.top}px) scale(.5)`; else { e.style.transform = `translate(${x}px,${y - 150}px) scale(.8)`; e.style.opacity = '.0'; } }, ms * (2 + i)); setTimeout(() => { e.remove(); if (kept) { have += o.value; money(have); purse.classList.remove('hit'); void purse.offsetWidth; purse.classList.add('hit'); on.coin?.(i); } }, ms * (3.6 + i)); });
    setTimeout(() => { counting--; money(S.money); }, ms * (4 + all.length)); return ms * (4 + all.length); }

  /* рука тычет в точку: { id, at: () => {px, py} } */
  coach.innerHTML = `<div class="touch"></div><div class="hand">${HAND.svg}</div>`; const handEl = coach.querySelector('.hand'), touch = coach.querySelector('.touch');
  Object.assign(handEl.style, { width: HAND.w + 'px', height: HAND.h + 'px', left: -HAND.tip[0] + 'px', top: -HAND.tip[1] + 'px', transformOrigin: `${HAND.tip[0]}px ${HAND.tip[1]}px` });
  function teach(l, at) { L = l ? { ...l, from: at } : null; if (!l) coach.hidden = true; }
  function hand() { const p = L && now >= L.from ? L.at() : null; coach.hidden = !p; if (!p) return; const q = (now - L.from) % 1400 / 1400, E = t => t * t * (3 - 2 * t), lift = reduced ? 0 : q < .35 ? 1 - E(q / .35) : q < .55 ? 0 : E(clamp((q - .55) / .3, 0, 1)), down = lift < .12, low = p.py > root.clientHeight - 200, sx = low ? 1.3 : 1; if (low) p.px += (p.w || 0) * .36;
    handEl.style.transform = `translate(${p.px + lift * 14 * sx}px,${p.py + (low ? 0 : lift * 20)}px) rotate(${(low ? -52 : -6) + lift * 8}deg) scale(${1 + lift * .08})`; touch.style.transform = `translate(${p.px}px,${p.py}px) scale(${down ? 1 : .4})`; touch.style.opacity = down ? .95 : 0; }

  /* одна строка: что происходит и что делать. sticky — убрать только подсказку руки */
  function hint(key, at = 0, ms = 0, sticky = false) { if (!key) { if (sticky && tip && !tip.hand) return; tip = null; hintEl.hidden = true; return; } if (tip && tip.key === key) { tip.until = at + ms; return; } tip = { key, until: at + ms, hand: ms > 1e8 }; hintEl.textContent = T[key]; hintEl.className = key === 'dare' || key === 'bell' || key === 'sea' ? 'hot' : ''; hintEl.hidden = false; void hintEl.offsetWidth; hintEl.classList.add('in'); }
  function caption(key, at, ms, v) { const s = $('#say'); s.textContent = v ? T.sea2(v.a, v.b) : T[key]; s.hidden = false; s.classList.remove('in'); void s.offsetWidth; s.classList.add('in'); say = { until: at + ms }; }
  let lift0 = -1; function frame(t) { now = t; if (say && t > say.until) { say = null; $('#say').hidden = true; } if (tip && t > tip.until) hint(null); if (tip) { const h = dock.hidden ? 0 : dock.offsetHeight; if (h !== lift0) { lift0 = h; hintEl.style.bottom = h ? h + 12 + 'px' : ''; } } hand(); }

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

  function setLang(l) { lang = l; T = TEXT[l]; document.documentElement.lang = l; title.innerHTML = '<b></b><span></span>'; title.firstChild.textContent = T.title; title.lastChild.textContent = T.sub; document.title = T.title; $('#clock .unit').textContent = T.steps; if (S) sync(S); if (!end.hidden) finale(end.dataset.d); }
  function finale(d) { end.dataset.d = d; end.innerHTML = `<h1>${T.end}</h1><p>${T.days(+d)}</p><button class="go">${T.next}</button>`; end.hidden = false; hud.hidden = true; press(end.querySelector('button'), () => { end.hidden = true; hud.hidden = false; on.next(); }); }
  const mid = e => { const r = e.getBoundingClientRect(), o = root.getBoundingClientRect(); return e.offsetParent ? { px: r.left - o.left + r.width / 2, py: r.top - o.top + r.height / 2, w: r.width } : null; };
  return { sync, steps, porch, teach, caption, hint, frame, finale, setLang, openSheet, closeSheet, word: (k, n) => (typeof T[k] === 'function' ? T[k](n) : T[k]), lesson: () => (coach.hidden ? null : L?.id), hinted: () => (hintEl.hidden ? null : tip?.key), busy: () => !sheet.hidden || !end.hidden,
    title(v) { title.classList.toggle('off', !v); }, dock(v) { dockOn = v; if (S) refreshDock(); }, cardAt: w => mid(cards[w]), homeAt: () => mid(homeB), pulse() { clockEl.classList.remove('beat'); void clockEl.offsetWidth; clockEl.classList.add('beat'); },
    full() { slots.classList.remove('full'); void slots.offsetWidth; slots.classList.add('full'); }, got() { const i = slots.querySelectorAll('.got'), e = i[i.length - 1]; if (e) e.classList.add('new'); }, bare() { hud.hidden = true; }, hideEnd() { end.hidden = true; hud.hidden = false; } };
}
