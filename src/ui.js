/* =====================================================================
   Экраны и надписи поверх картинки (DOM). Ничего не решает: показывает S и зовёт обратно main.js.
   ===================================================================== */
import * as M from './sea.js';
import { CFG as LAND } from './shore.js';
const { SEA, KINDS } = M;

/* ---------- слова: всё, что игрок может прочитать ---------- */
export const TEXT = {
  ru: { title: 'Отлив', sub: 'Море уходит — беги собирать', day: 'День', move: 'Веди пальцем — беги', pick: 'Собирай, что оставило море', bring: 'Неси находки в маяк', bench: 'Подойди к верстаку', make: 'Смастери рюкзак побольше', out: 'Выходи: снаружи отлив', more: 'Выходи и собери ещё', flood: 'Прилив! Беги к маяку', full: 'Рюкзак полон. Неси в маяк', deep: 'Сносит! На берег!', bed: 'Прилив. Поспи до отлива', morning: 'Отлив. Море принесло новое',
    lens: 'Линза! Неси её в маяк', lensIn: 'Поставь линзу в лампу', swept: 'Смыло. Половина находок уплыла к берегу', tower: 'Колокол держит море', sea: 'Туда не пройти', prize: 'Линза', goal: 'Второй маяк', light: 'Море уйдёт дальше',
    tLow: 'до прилива', tFlood: 'вода у маяка', tHigh: 'до отлива', tBell: 'море ждёт', home: n => 'К маяку · ' + n + ' м', far: (w, n) => w + ' · ' + n + ' м', bag: 'Рюкзак', boots: 'Сапоги', road: 'Мостки', bagIs: (a, b) => a + ' → ' + b + ' ' + many(b, 'место', 'места', 'мест'), bootsIs: 'глубже заходишь в воду', roadIs: n => n + ' м, бег быстрее', max: 'готово',
    lamp: 'Лампа маяка', lampIs: (a, b) => 'Море уйдёт дальше: ' + a + ' → ' + b + ' м', lampNo: 'Найди линзу на дне', lampEnd: 'Горит на всё море. Дойди до второго маяка', fire: 'Зажечь', sleep: 'Спать до отлива', awake: 'Отлив идёт — спать рано',
    end: 'Второй маяк горит', days: n => n + ' ' + many(n, 'день', 'дня', 'дней'), next: 'Новый берег', sound: 'Звук', lang: 'Русский', unlock: 'Открыть всё', lock: 'Вернуть мою игру', reset: 'Сбросить', sure: 'Точно сбросить?', shore: 'Берег', belts: ['Пляж', 'Лодки', 'Пароход', 'Деревня', 'Кости'], close: 'Закрыть' },
  en: { title: 'Ebbtide', sub: 'The sea is out — run and gather', day: 'Day', move: 'Drag to run', pick: 'Pick up what the sea left', bring: 'Take the finds to the lighthouse', bench: 'Walk up to the workbench', make: 'Make a bigger bag', out: 'Go out: the tide is low', more: 'Go out and gather more', flood: 'Tide! Run to the lighthouse', full: 'Bag is full. Take it home', deep: 'Current! Get ashore!', bed: 'High tide. Sleep till it ebbs', morning: 'Low tide. New finds ashore',
    lens: 'A lens! Bring it to the lighthouse', lensIn: 'Put the lens in the lamp', swept: 'Washed out. Half the finds drifted ashore', tower: 'The bell holds the sea', sea: "Can't get there", prize: 'Lens', goal: 'Second lighthouse', light: 'The sea goes out further',
    tLow: 'till the tide', tFlood: 'sea at the door', tHigh: 'till the ebb', tBell: 'sea is waiting', home: n => 'Lighthouse · ' + n + ' m', far: (w, n) => w + ' · ' + n + ' m', bag: 'Bag', boots: 'Boots', road: 'Boardwalk', bagIs: (a, b) => a + ' → ' + b + ' slots', bootsIs: 'wade deeper', roadIs: n => n + ' m, run faster', max: 'done',
    lamp: 'Lighthouse lamp', lampIs: (a, b) => 'The sea goes out further: ' + a + ' → ' + b + ' m', lampNo: 'Find the lens on the seabed', lampEnd: 'It lights the whole sea. Reach the second lighthouse', fire: 'Light it', sleep: 'Sleep till the ebb', awake: 'The tide is out, no time to sleep',
    end: 'The second light is lit', days: n => n + (n === 1 ? ' day' : ' days'), next: 'New shore', sound: 'Sound', lang: 'English', unlock: 'Unlock all', lock: 'Back to my game', reset: 'Reset', sure: 'Really reset?', shore: 'Shore', belts: ['Beach', 'Boats', 'Steamer', 'Village', 'Bones'], close: 'Close' },
};
function many(n, a, b, c) { return n % 10 === 1 && n % 100 !== 11 ? a : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? b : c; }

/* ---------- рисунки: одни и те же в рюкзаке, на ценниках и в простом виде ---------- */
const svg = s => `<svg viewBox="0 0 48 48" fill="none" stroke-linecap="round" stroke-linejoin="round">${s}</svg>`;
export const ICON = {
  planks: svg('<path d="m6 32 30-20 5 7-30 20Z" fill="#8a5a38"/><path d="m5 21 35 12-3 8L3 29Z" fill="#b98050"/><path d="m9 25 26 9M15 31l24-15" stroke="#7a4d30" stroke-width="2"/><circle cx="9" cy="26" r="1.500" fill="#5b3a28"/><circle cx="35" cy="35" r="1.500" fill="#5b3a28"/>'),
  net: svg('<path d="M7 17c4 16 8 24 17 24s13-8 17-24c-8 5-26 5-34 0Z" fill="#6f9c8a"/><path d="M13 21c3 9 7 15 11 19M24 21v20M35 21c-3 9-7 15-11 19M9 26c9 5 21 5 30 0M13 34c7 3 15 3 22 0" stroke="#3f6d62" stroke-width="2"/><path d="M7 17c8 5 26 5 34 0" stroke="#c9a06a" stroke-width="4"/><circle cx="13" cy="19" r="3.600" fill="#e8735a"/><circle cx="35" cy="19" r="3.600" fill="#e8735a"/><circle cx="24" cy="21" r="3.600" fill="#e8735a"/>'),
  lantern: svg('<path d="M16 14c0-10 16-10 16 0" stroke="#6b4a3a" stroke-width="3"/><path d="M15 14h18l3 6H12Z" fill="#a5533f"/><path d="M14 20h20l-2 17H16Z" fill="#ffd36e"/><path d="M24 24c4 4 3 9 0 10-3-1-4-6 0-10Z" fill="#fff6d8"/><path d="M19 20v17M29 20v17" stroke="#a5533f" stroke-width="2"/><path d="M12 37h24v5H12Z" fill="#a5533f"/>'),
  crate: svg('<path d="M7 12h34v29H7Z" fill="#b98050"/><path d="m11 16 26 21M37 16 11 37" stroke="#8a5a38" stroke-width="4"/><path d="M9 14h30v25H9Z" stroke="#7a4d30" stroke-width="4"/>'),
  anchor: svg('<circle cx="24" cy="9" r="4" stroke="#53616b" stroke-width="4"/><path d="M24 13v28M15 19h18" stroke="#53616b" stroke-width="5"/><path d="M8 27c1 10 8 14 16 14s15-4 16-14" stroke="#6d7d87" stroke-width="5"/><path d="m4 31 4-7 6 5ZM44 31l-4-7-6 5Z" fill="#6d7d87"/>'),
  chest: svg('<path d="M7 21C7 9 41 9 41 21v3H7Z" fill="#9c5a38"/><path d="M7 24h34v17H7Z" fill="#b56f43"/><path d="M7 24h34M13 13v28M35 13v28" stroke="#e9b44c" stroke-width="3.400"/><path d="M20 21h8v9h-8Z" fill="#ffd36e"/><circle cx="24" cy="25" r="1.700" fill="#7a4d30"/>'),
  lens: svg('<path d="m24 4 14 9v18L24 44 10 31V13Z" fill="#ffd36e"/><path d="m24 4 14 9-14 7-14-7Z" fill="#fff3c9"/><path d="M24 20v24L10 31V13Z" fill="#ffbf4a"/><path d="M15 19v9" stroke="#fff8e2" stroke-width="3"/>'),
  boots: svg('<path d="M13 6h13v21c4 3 11 3 13 8v5H13Z" fill="#4c5f66"/><path d="M13 6h13v6H13Z" fill="#e8735a"/><path d="M12 38h28v4H12Z" fill="#2f3c43"/><path d="M17 17v13" stroke="#7d929a" stroke-width="3"/>'),
  bag: svg('<path d="M15 14c0-11 18-11 18 0" stroke="#6b4a3a" stroke-width="4"/><path d="M9 20c0-12 30-12 30 0v17c0 6-30 6-30 0Z" fill="#a87148"/><path d="M9 20c4 7 26 7 30 0" stroke="#6b4a3a" stroke-width="3"/><path d="M16 29h16v9H16Z" fill="#c48e5f"/><path d="M22 24h4v7h-4Z" fill="#ffd36e"/>'),
  road: svg('<path d="M19 6h10l10 36H9Z" fill="#8a5a38"/><path d="M18.500 10h11M17 17h14M15 24h18M13 31h22M11 38h26" stroke="#d2a06c" stroke-width="4.600"/>'),
  bell: svg('<path d="M24 5c-10 0-12 9-12 17 0 6-2 9-5 12h34c-3-3-5-6-5-12 0-8-2-17-12-17Z" fill="#f0b64a"/><path d="M17 15c1-4 3-6 6-6" stroke="#fff0c4" stroke-width="3"/><path d="M7 34h34" stroke="#c98a26" stroke-width="4"/><circle cx="24" cy="40" r="4.500" fill="#c98a26"/>'),
  wave: svg('<path d="M4 34C8 14 22 6 33 11c6 3 7 9 4 12-3-4-9-4-11 0-3 6 4 12 18 12v7H4Z" fill="#54b4b6"/><path d="M4 34C8 14 22 6 33 11c6 3 7 9 4 12" stroke="#fff6e6" stroke-width="4"/>'),
  house: svg('<path d="M6 25 24 8l18 17" stroke="currentColor" stroke-width="6"/><path d="M12 23v18h24V23L24 12Z" fill="currentColor"/>'),
  wood: svg('<path d="m7 15 27-8 7 7-27 9Z" fill="#d2a06c"/><path d="m14 23 27-9v8l-27 9Z" fill="#a87148"/><path d="m7 15 7 8v8l-7-8Z" fill="#8a5a38"/><path d="m10 30 27-8 5 5-27 9Z" fill="#c48e5f"/><path d="m15 36 27-9v7l-27 9Z" fill="#8a5a38"/><path d="m10 30 5 6v7l-5-7Z" fill="#6b4430"/>'),
  cloth: svg('<path d="M8 16c0-4 5-7 12-7h14c5 0 7 3 7 6v19c0 4-3 6-7 6H18c-6 0-10-3-10-7Z" fill="#4fa39b"/><path d="M8 16c0 4 4 6 9 6h24" stroke="#2f7f7c" stroke-width="3"/><path d="M8 25c0 4 4 6 9 6h24" stroke="#2f7f7c" stroke-width="3"/><path d="M27 9v31" stroke="#fff2dd" stroke-width="4"/><path d="M13 14c3-2 6-2 9-2" stroke="#a6dcd2" stroke-width="3"/>'),
  iron: svg('<path d="m12 25 5-12h16l5 12Z" fill="#a9bac2"/><path d="M7 38 12 25h26l5 13Z" fill="#76898f"/><path d="m12 25 5-12h16l5 12" stroke="#dbe6ea" stroke-width="2.6"/><path d="M7 38h36" stroke="#4d5f68" stroke-width="4"/><path d="M19 32h12" stroke="#5b6e77" stroke-width="3"/>'),
  hammer: svg('<path d="m21 21 18 18" stroke="#8a5a38" stroke-width="7"/><path d="m8 19 11-11c4-3 9-2 12 1l-4 4 2 3-9 9-4-3-4 4Z" fill="#53616b"/><path d="m11 19 9-9" stroke="#a9bac2" stroke-width="3"/>'),
  moon: svg('<path d="M33 31C20 33 12 21 19 8 8 11 4 23 10 32c6 9 20 10 27-2-1 .600-2.500 1-4 1Z" fill="#5b78b8"/><path d="M28 9h10L28 20h10M36 23h7l-7 8h7" stroke="#17363f" stroke-width="3.400"/>'),
  door: svg('<path d="M10 42V16C10 3 32 3 32 16v26Z" fill="#8a5a38"/><path d="M14 42V17c0-8 14-8 14 0v25Z" fill="#c48e5f"/><circle cx="24" cy="27" r="2" fill="#5b3a28"/><path d="M27 30h16m-6-6 6 6-6 6" stroke="#2f9aa0" stroke-width="5"/>'),
  tide: svg('<path d="M3 31c5 0 6-5 11-5s6 5 11 5 6-5 11-5 5 5 9 5v13H3Z" fill="currentColor"/><path d="M24 4v15m-7-7 7 8 7-8" stroke="currentColor" stroke-width="5"/>'),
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
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches, replay = (e, c) => { e.classList.remove(c); void e.offsetWidth; e.classList.add(c); }, set = (e, t) => { if (e.textContent !== t) e.textContent = t; };

/* on: { craft(what), sleep(), home(), sound(), lang(), unlock(), belt(k), shore(n), reset(), next(), open(), closed() } */
export function createUI(on) {
  const root = $('#ui'), hud = $('#hud'), clockEl = $('#clock'), leftEl = $('#left'), capEl = $('#clock em'), track = $('#track'), dayB = $('#day'), slots = $('#slots'), stock = $('#stock'), title = $('#title'), sheet = $('#sheet'), coach = $('#coach'), end = $('#end'), gear = $('#gear'), dock = $('#dock'), homeB = $('#home'), hintEl = $('#hint'), fade = $('#fade');
  let T = TEXT.ru, lang = 'ru', S = null, spot = null, L = null, say = null, sure = false, tip = null, now = 0, flying = 0, shown = { wood: 0, cloth: 0, iron: 0 };
  const press = (e, f) => e.addEventListener('click', ev => { ev.stopPropagation(); f(ev); });
  gear.innerHTML = ICON.gear; $('#clock .ico').innerHTML = ICON.tide; $('#track .house').innerHTML = $('#home i').innerHTML = ICON.house; stock.innerHTML = KINDS.map(k => `<span data-k="${k}">${ICON[k]}<b>0</b></span>`).join('');
  press(gear, () => openSheet()); press(homeB, () => on.home());

  /* шкала моря: слева маяк, справа море; кромка воды ползёт навстречу герою */
  function clock(s, hot) { S = s; const p = M.phase(S), R = SEA.reach[S.up.lamp], bell = S.held > 0, low = p.name === 'ebb' ? p.left + SEA.low[S.up.lamp] : p.left, sec = Math.ceil(bell ? S.held : low); set(leftEl, (sec / 60 | 0) + ':' + String(sec % 60).padStart(2, '0')); set(capEl, bell ? T.tBell : p.name === 'flood' ? T.tFlood : p.name === 'high' ? T.tHigh : T.tLow);
    track.style.setProperty('--sea', (1 - clamp(M.edge(S) / R, 0, 1)).toFixed(4)); track.style.setProperty('--me', clamp(S.room ? 0 : S.hero.y / R, 0, 1).toFixed(4)); track.classList.toggle('in', S.room); clockEl.classList.toggle('hot', !!hot); clockEl.classList.toggle('up', p.name === 'flood' || p.name === 'high'); homeB.classList.toggle('hot', !!hot);
    const far = Math.round(Math.hypot(S.hero.x - SEA.yard.door[0], S.hero.y - SEA.yard.door[1])); homeB.hidden = S.room || far < 6 || !live; if (!homeB.hidden) set(homeB.lastChild, T.home(far)); }

  /* рюкзак снаружи, запасы в маяке */
  function bagHud() { const n = SEA.bag[S.up.bag], want = S.bag.map(o => o.type).join() + '|' + n + '|' + (S.lens || S.lensHome); slots.hidden = S.room; stock.hidden = !S.room; if (slots.dataset.k === want) return; slots.dataset.k = want; slots.classList.toggle('many', n > 7); slots.innerHTML = (S.lens ? `<i class="lens">${ICON.lens}</i>` : '') + '<div>' + Array.from({ length: n }, (_, i) => `<i class="${S.bag[i] ? 'got' : ''}">${S.bag[i] ? ICON[S.bag[i].type] : ''}</i>`).join('') + '</div>'; }
  function stockHud() { for (const e of stock.children) set(e.lastChild, String(flying ? shown[e.dataset.k] : S.stock[e.dataset.k])); }
  let live = false; function sync(s) { S = s; set(dayB, T.day + ' ' + S.day); bagHud(); stockHud(); drawDock(); }

  /* принёс домой: находки по одной разлетаются по запасам */
  function deliver(items, from, ms = 90) { if (!items.length) return 0; flying++; shown = { ...S.stock }; const box = root.getBoundingClientRect(); for (const o of items) for (const k in SEA.loot[o.type]) shown[k] -= SEA.loot[o.type][k]; stockHud(); const gap = Math.min(ms, 900 / items.length);
    items.forEach((o, i) => { const kinds = Object.keys(SEA.loot[o.type]), cell = stock.querySelector(`[data-k="${kinds[0]}"]`), q = cell.getBoundingClientRect(), e = el('div', 'loot', ICON[o.type]); root.append(e); e.style.transform = `translate(${from.px - 24 + (i - (items.length - 1) / 2) * Math.min(26, 220 / items.length)}px,${from.py - 90}px) scale(1.05)`;
      setTimeout(() => { e.style.transition = 'transform 380ms cubic-bezier(.5,-.2,.7,1)'; e.style.transform = `translate(${q.left - box.left}px,${q.top - box.top - 8}px) scale(.55)`; }, 260 + gap * i); setTimeout(() => { e.remove(); for (const k of kinds) { shown[k] += SEA.loot[o.type][k]; replay(stock.querySelector(`[data-k="${k}"]`), 'hit'); } stockHud(); on.coin?.(i); }, 640 + gap * i); });
    const all = 700 + gap * items.length; setTimeout(() => { flying--; stockHud(); drawDock(); }, all); return all; }

  /* низ в маяке: у верстака — три вещи, у лампы — линза, у кровати — сон */
  const cost = (what, big) => { const p = M.price(S, what); return p ? KINDS.filter(k => p[k]).map(k => `<span class="${S.stock[k] >= p[k] ? 'ok' : ''}">${ICON[k]}${Math.min(S.stock[k], big ? 99 : p[k])}/${p[k]}</span>`).join('') : ''; };
  const gain = w => { const l = S.up[w]; return w === 'bag' ? T.bagIs(SEA.bag[l], SEA.bag[l + 1]) : w === 'boots' ? T.bootsIs : T.roadIs(LAND.roadLen[l + 1]); };
  let dockKey = ''; function drawDock() { if (!S) return; const at = S.room && live ? spot : null, key = at && [lang, at, JSON.stringify(S.stock), JSON.stringify(S.up), S.lensHome, M.phase(S).i > 1].join(); dock.hidden = !at; if (!at) { dockKey = ''; return; } if (key === dockKey) return; dockKey = key; dock.className = at;
    if (at === 'bench') { dock.innerHTML = ['bag', 'boots', 'road'].map(w => { const p = M.price(S, w), can = M.canCraft(S, w); return `<button class="make ${can ? 'can' : ''} ${p ? '' : 'done'}" data-what="${w}"><i>${ICON[w]}</i><b>${T[w]}</b><em>${p ? gain(w) : T.max}</em><u>${cost(w)}</u></button>`; }).join(''); }
    else if (at === 'lamp') { const l = S.up.lamp, last = !M.price(S, 'lamp'), can = M.canCraft(S, 'lamp'); dock.innerHTML = `<button class="wide ${can ? 'can' : ''}" data-what="lamp"><i class="${S.lensHome || last ? '' : 'no'}">${ICON.lens}</i><span><b>${T.lamp}</b><em>${last ? T.lampEnd : S.lensHome ? T.lampIs(Math.round(SEA.reach[l]), Math.round(SEA.reach[l + 1])) : T.lampNo}</em><u>${cost('lamp', true)}</u></span>${can ? `<strong>${T.fire}</strong>` : ''}</button>`; }
    else { const can = M.phase(S).i > 1; dock.innerHTML = `<button class="wide bed ${can ? 'can' : ''}" data-what="sleep"><i>${ICON.moon}</i><span><b>${can ? T.sleep : T.awake}</b></span></button>`; }
    for (const b of dock.children) press(b, () => { const ok = b.dataset.what === 'sleep' ? on.sleep() : on.craft(b.dataset.what); const c = dock.querySelector(`[data-what="${b.dataset.what}"]`); if (c) replay(c, ok ? 'yes' : 'no'); }); }

  /* рука: показывает джойстик или жмёт в точку. { id, joy, at: () => {px, py} } */
  coach.innerHTML = `<div class="ring"></div><div class="touch"></div><div class="hand">${HAND.svg}</div>`; const handEl = coach.querySelector('.hand'), touch = coach.querySelector('.touch'), ring = coach.querySelector('.ring');
  Object.assign(handEl.style, { width: HAND.w + 'px', height: HAND.h + 'px', left: -HAND.tip[0] + 'px', top: -HAND.tip[1] + 'px', transformOrigin: `${HAND.tip[0]}px ${HAND.tip[1]}px` });
  function teach(l, at) { L = l ? { ...l, from: at } : null; if (!l) coach.hidden = true; }
  function hand() { const p = L && now >= L.from ? L.at() : null; coach.hidden = !p; if (!p) return; const E = t => t * t * (3 - 2 * t); ring.hidden = !L.joy;
    if (L.joy) { const q = (now - L.from) % 2200 / 2200, a = -Math.PI / 2 + Math.sin(q * Math.PI * 2) * .75, r = reduced ? 34 : 38 * E(clamp(q < .85 ? q / .16 : (1 - q) / .15, 0, 1)), x = p.px + Math.cos(a) * r, y = p.py + Math.sin(a) * r; ring.style.transform = `translate(${p.px}px,${p.py}px)`; touch.style.transform = `translate(${x}px,${y}px)`; touch.style.opacity = 1; handEl.style.transform = `translate(${x}px,${y}px) rotate(-6deg)`; return; }
    const q = (now - L.from) % 1400 / 1400, lift = reduced ? 0 : q < .35 ? 1 - E(q / .35) : q < .55 ? 0 : E(clamp((q - .55) / .3, 0, 1)), down = lift < .12, low = p.py > root.clientHeight - 200; if (low) p.px += (p.w || 0) * .30;
    handEl.style.transform = `translate(${p.px + lift * 14}px,${p.py + (low ? 0 : lift * 20)}px) rotate(${(low ? -52 : -6) + lift * 8}deg) scale(${1 + lift * .08})`; touch.style.transform = `translate(${p.px}px,${p.py}px) scale(${down ? 1 : .4})`; touch.style.opacity = down ? .95 : 0; }

  /* одна строка: что происходит и что делать. ms = Infinity — висит, пока не сменят */
  const HOT = new Set(['flood', 'deep', 'sea']);
  function hint(key, ms = 0) { if (!key) { tip = null; hintEl.hidden = true; return; } if (tip && tip.key === key) { tip.until = now + ms; return; } tip = { key, until: now + ms, stay: ms === Infinity }; hintEl.textContent = T[key]; hintEl.className = HOT.has(key) ? 'hot' : ''; hintEl.hidden = false; replay(hintEl, 'in'); }
  function caption(key, ms) { const s = $('#say'); s.textContent = T[key]; s.hidden = false; replay(s, 'in'); say = { until: now + ms }; }
  let lift0 = -1; function frame(t) { now = t; if (say && t > say.until) { say = null; $('#say').hidden = true; } if (tip && t > tip.until) hint(null); const h = dock.hidden ? 0 : dock.offsetHeight; if (h !== lift0) { lift0 = h; hintEl.style.bottom = h ? h + 12 + 'px' : ''; } hand(); }

  /* листок настроек и чит */
  let state = {};
  function openSheet() { sure = false; drawSheet(); sheet.hidden = false; on.open(); }
  function closeSheet() { if (sheet.hidden) return; sheet.hidden = true; on.closed(); }
  press(sheet, e => { if (e.target === sheet) closeSheet(); });
  function drawSheet() { const s = state = on.state(), b = (id, txt, cls = '') => `<button data-do="${id}" class="${cls}">${txt}</button>`;
    sheet.innerHTML = `<div class="card"><button class="x" data-do="close" aria-label="${T.close}">×</button><div class="row">${b('sound', `${T.sound}<em class="sw ${s.mute ? '' : 'on'}"></em>`)}${b('lang', T.lang)}</div>
      <div class="cheat">${b('unlock', s.unlock ? T.lock : T.unlock, 'dash')}${s.unlock ? `<div class="grid">${T.belts.map((t, i) => b('belt' + i, t, S.up.lamp === i ? 'on' : '')).join('')}</div><div class="row">${[1, 2, 3].map(n => b('shore' + n, `${T.shore} ${n}`, S.seed === n ? 'on' : '')).join('')}</div>` : ''}${b('reset', sure ? T.sure : T.reset, 'dash' + (sure ? ' hot' : ''))}</div></div>`;
    for (const x of sheet.querySelectorAll('[data-do]')) press(x, () => act(x.dataset.do)); }
  function act(d) { if (d === 'close') return closeSheet(); if (d === 'reset' && !sure) { sure = true; return drawSheet(); } sure = false;
    if (d.startsWith('belt')) { on.belt(+d.slice(4)); return closeSheet(); } if (d.startsWith('shore')) { on.shore(+d.slice(5)); return closeSheet(); } on[d](); if (d === 'reset') return closeSheet(); drawSheet(); }


  function setLang(l) { lang = l; T = TEXT[l]; document.documentElement.lang = l; title.innerHTML = '<b></b><span></span>'; title.firstChild.textContent = T.title; title.lastChild.textContent = T.sub; document.title = T.title; if (tip) hintEl.textContent = T[tip.key]; if (S) sync(S); if (!end.hidden) finale(end.dataset.d); }
  function finale(d) { end.dataset.d = d; end.innerHTML = `<h1>${T.end}</h1><p>${T.days(+d)}</p><button class="go">${T.next}</button>`; end.hidden = false; hud.hidden = true; press(end.querySelector('button'), () => { end.hidden = true; hud.hidden = false; on.next(); }); }
  const mid = e => { if (!e || !e.offsetParent) return null; const r = e.getBoundingClientRect(), o = root.getBoundingClientRect(); return { px: r.left - o.left + r.width / 2, py: r.top - o.top + r.height / 2, w: r.width }; };
  return { sync, clock, deliver, teach, caption, hint, frame, finale, setLang, openSheet, closeSheet, word: (k, ...a) => (typeof T[k] === 'function' ? T[k](...a) : T[k]), lesson: () => (coach.hidden ? null : L?.id), hinted: () => (hintEl.hidden ? null : tip?.key), busy: () => !sheet.hidden || !end.hidden,
    title(v) { title.classList.toggle('off', !v); }, live(v) { live = v; hud.classList.toggle('off', !v); if (S) drawDock(); if (!v) homeB.hidden = true; }, dock(n) { spot = n; drawDock(); }, card: w => { const b = dock.querySelector(`[data-what="${w}"]`), s = b && b.querySelector('strong'), p = mid(s || b); if (p && s) { p.w = 0; p.py += 19; } return p; },
    full() { replay(slots, 'full'); }, got() { const i = slots.querySelectorAll('.got'), e = i[i.length - 1]; if (e) e.classList.add('new'); }, blink(ms = 380) { fade.style.transition = 'none'; fade.style.opacity = 1; void fade.offsetWidth; fade.style.transition = `opacity ${ms}ms ease-out`; fade.style.opacity = 0; }, bare() { hud.hidden = true; homeB.hidden = true; }, hideEnd() { end.hidden = true; hud.hidden = false; } };
}
