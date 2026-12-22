import { CATS, MARKS, SKINS, HAIRS, SKIN_NAMES, HAIR_NAMES } from './parts.js';
import { blank, random, svg, toggleMark, nudge, clone, LIM, pack } from './face.js';
import { askLink, replyLink, albumLink, cleanName, parseHash, parseText, NAME_MAX } from './links.js';
import * as store from './store.js';
import { versions } from './facts.js';
import { drawPoster, toBlob, PAPERS } from './poster.js';
import * as tg from './telegram.js';
import { CFG } from './config.js';

const SECONDS = 40;
const root = document.getElementById('app');
const base = location.origin + location.pathname.replace(/index\.html$/, '');
const channel = (() => { const v = new URLSearchParams(location.search).get('ot') || ''; return /^[a-z0-9_]{1,24}$/.test(v) ? v : ''; })();
let S = store.load();
let stop = () => {};

// ---------- мелочи
function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k === 'svg') n.innerHTML = v; // только рисунки из face.js, без текста людей
    else if (k === 'value' || k === 'checked' || k === 'disabled') n[k] = v;
    else n.setAttribute(k === 'cls' ? 'class' : k, v === true ? '' : v);
  }
  n.append(...kids.flat().filter((x) => x != null && x !== false));
  return n;
}
const btn = (text, onclick, cls = '') => el('button', { type: 'button', cls: `btn ${cls}`, onclick }, text);
const lnk = (text, onclick) => el('button', { type: 'button', cls: 'link', onclick }, text);
const ico = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="#17130f" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
let tt;
function toast(text) { const t = document.getElementById('toast'); t.textContent = text; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 3200); }
function keep() { if (!store.save(S)) toast('Браузер не даёт сохранить папку. Не закрывай вкладку'); }
function show(...kids) {
  stop(); stop = () => {};
  const plain = kids[0]?.classList?.contains('clock');
  root.className = ''; root.replaceChildren(...[plain ? null : adBlock(), ...kids].flat().filter(Boolean));
  scrollTo(0, 0);
  const h = root.querySelector('h1'); if (h) { h.tabIndex = -1; h.style.outline = 'none'; h.focus({ preventScroll: true }); }
  if (tg.app?.BackButton) { root.querySelector('[data-root]') ? tg.app.BackButton.hide() : tg.app.BackButton.show(); }
}
async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* запасной путь ниже */ }
  const t = el('textarea', { readonly: true, style: 'position:fixed;top:0;opacity:0' }); t.value = text; document.body.append(t); t.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch { /* не вышло */ }
  t.remove(); return ok;
}
const touch = matchMedia('(pointer:coarse)').matches;
const canShare = () => !!navigator.share && touch && !tg.app;
async function copyLink(text, url, done) { (await copy(`${text}\n${url}`)) ? toast(done) : prompt('Скопируй ссылку', url); }
function shareRow(text, url, done, mainText) {
  const tgUrl = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
  const toTg = () => tg.openTg(tgUrl);
  const toCopy = () => copyLink(text, url, done);
  const sys = async () => { try { await navigator.share({ text: `${text}\n${url}` }); } catch (e) { if (e.name !== 'AbortError') toCopy(); } };
  if (canShare()) return el('div', { cls: 'stack' }, btn(mainText, sys, 'main'), el('div', { cls: 'row' }, btn('В Telegram', toTg), btn('Скопировать', toCopy)));
  return el('div', { cls: 'stack' }, tg.app ? btn(mainText, toTg, 'main') : btn('Скопировать ссылку', toCopy, 'main'), el('div', { cls: 'row' }, tg.app ? btn('Скопировать ссылку', toCopy) : btn('Отправить в Telegram', toTg)));
}
const nameField = (label, value, ph, oninput) => el('label', { cls: 'field' }, label, el('input', { type: 'text', value: value || '', placeholder: ph, maxlength: NAME_MAX + 10, autocomplete: 'off', enterkeyhint: 'done', oninput }));

// Реклама SkyrimVPN: полоса сверху, крупный блок на итоге, строка в подвале. Во время сборки лица её нет.
const adUrl = `https://t.me/SkyrimVPN_bot?start=fotorobot${channel ? `_${channel}` : ''}`;
function adBlock(big) {
  if (!CFG.ad) return null;
  return el('aside', { cls: big ? 'vpn big' : 'vpn', 'aria-label': 'Реклама SkyrimVPN' },
    el('img', { src: 'vpn.png', alt: '', width: big ? 59 : 27, height: big ? 96 : 44 }),
    el('p', {}, el('small', {}, 'Реклама'), el('b', {}, 'SkyrimVPN'), el('span', {}, '3 дня бесплатно в Telegram'), big ? el('span', {}, 'Минимум 3 устройства в любом тарифе') : null),
    el('a', { cls: 'btn', href: adUrl, target: '_blank', rel: 'noopener', onclick: (e) => { if (tg.app) { e.preventDefault(); tg.openTg(adUrl); } } }, 'Попробовать'));
}

function footer() {
  const ad = CFG.ad ? el('p', { cls: 'ad' }, 'Реклама: проект сделали в SkyrimVPN, ', el('a', { href: adUrl, target: '_blank', rel: 'noopener' }, '3 дня бесплатно в Telegram')) : null;
  return el('footer', { cls: 'foot' },
    tg.app ? null : el('p', {}, 'Есть и в Telegram: ', el('a', { href: 'https://t.me/fotorobot_druga_bot', target: '_blank', rel: 'noopener' }, '@fotorobot_druga_bot')),
    el('details', {}, el('summary', {}, 'Кто увидит портреты'),
      el('p', {}, CFG.api && tg.online() ? 'Ответы друзей доставляет бот, они лежат на его сервере до удаления. Кнопка «Удалить всё» стирает их.' : 'Портреты лежат в самих ссылках и в твоём браузере, у сайта нет сервера с лицами. Ленты и поиска людей тоже нет.'),
      el('p', {}, 'Кто получил ссылку с портретом, тот может его открыть. Поэтому друг отправляет ответ лично, а в плакат идёт только то, что отметит владелец.'),
      el('p', {}, 'Пришло обидное? Удали версию и смени ссылку в папке: по старой ответы сами больше не примутся.')),
    ad);
}

// ---------- главная
function home() {
  let name = S.name;
  const faces = Array.from({ length: 6 }, () => random());
  const colors = ['#fff', '#ff8a5c', '#9fd3ff', '#ffc1dc', '#fff', '#b8e6b0'];
  const cells = faces.map((f, i) => el('div', { style: `background:${colors[i]}`, svg: svg(f, { view: '0 0 320 326' }) }));
  const go = () => { S.name = cleanName(name); startCase(); };
  show(el('section', { cls: 'home', 'data-root': '1' },
    el('div', { cls: 'stack' },
      el('h1', {}, 'Твоё лицо помнят без фото?'),
      el('p', {}, 'Друзья собирают твоё лицо за 40 секунд. Из версий выйдет плакат «Разыскивается».'),
      nameField('Как тебя зовут друзья', name, 'Имя или прозвище', (e) => { name = e.target.value; }),
      btn('Попросить друзей', go, 'main'),
      lnk('Сначала автопортрет', () => { S.name = cleanName(name); maker({ self: true }); })),
    el('div', { cls: 'wanted', 'aria-hidden': 'true' }, cells)), footer());
  if (!matchMedia('(prefers-reduced-motion:reduce)').matches) {
    let i = 0;
    const t = setInterval(() => { cells[i % 6].innerHTML = svg(random(), { view: '0 0 320 326' }); i += 1; }, 1300);
    stop = () => clearInterval(t);
  }
}
async function startCase() {
  store.ensureRid(S);
  if (tg.online()) { try { const d = await tg.call('/request', { name: S.name }); S.rid = d.rid; S.rids = [...new Set([...S.rids, d.rid])]; S.link = d.link; } catch { toast('Бот не ответил. Работаем через ссылки'); } }
  keep(); folder();
}
const rootScreen = () => (S.list.length || S.rid ? folder() : home());

// ---------- папка владельца
const ASK_TEXT = 'Собери моё лицо по памяти. Без фото, 40 секунд:';
const myLink = () => (tg.online() && S.link) || askLink(base, S.rid, S.name);
let linkTried = false;
function folder() {
  if (tg.online() && !S.link && !linkTried) { linkTried = true; startCase(); return; }
  store.ensureRid(S);
  const fresh = S.list.filter((v) => !v.seen), seen = S.list.filter((v) => v.seen);
  const chosen = seen.filter((v) => v.on);
  const paste = el('input', { type: 'text', placeholder: 'Вставь сюда сообщение друга', autocomplete: 'off', oninput: (e) => { const v = e.target.value; if (parseText(v).length) { e.target.value = ''; take(parseText(v)); } else if (v.length > 12) toast('В этом тексте нет ссылки с ответом'); } });
  const toPoster = btn(`Собрать плакат: ${versions(chosen.length)}`, () => (chosen.length > store.POSTER_MAX ? toast(`На плакат помещается ${store.POSTER_MAX}. Сними лишние галочки`) : poster()), 'main');
  show(el('div', { cls: 'case', 'data-root': '1' },
    el('div', { cls: 'stack' }, el('h1', {}, S.name ? `Дело: ${S.name}` : 'Твоё дело'),
      el('p', {}, S.list.length ? `В папке ${versions(S.list.length)}. На плакат попадут только отмеченные.` : 'Пока пусто. Отправь ссылку двум-трём друзьям, лучше каждому лично.')),
    fresh.length ? btn(fresh.length === 1 ? 'Посмотреть новую версию' : `Посмотреть новые: ${fresh.length}`, () => reveal(fresh[0]), 'main') : null,
    el('section', { cls: 'panel' }, el('h2', {}, S.list.length ? 'Позвать ещё друзей' : 'Попроси друзей'), shareRow(ASK_TEXT, myLink(), 'Скопировано. Теперь вставь в чат с другом', 'Отправить друзьям')),
    S.list.length ? el('ul', { cls: 'grid' }, [...fresh, ...seen].map(card)) : null,
    chosen.length ? el('div', { cls: 'sticky' }, toPoster) : null,
    tg.online() ? null : el('section', { cls: 'panel' }, el('label', { cls: 'field' }, 'Получить ответ', paste), el('p', { cls: 'small' }, 'Обычно хватает нажать на ссылку друга. Если она открылась в другом браузере, скопируй сообщение и вставь сюда. Можно несколько сразу.')),
    el('div', { cls: 'row' },
      S.list.some((v) => v.self) ? null : lnk('Добавить автопортрет', () => maker({ self: true })),
      S.list.length ? lnk('Перенести в другой браузер', () => copyLink('Моя папка фотороботов:', albumLink(base, S.rid, S.name, S.list), 'Скопировано. Открой ссылку в другом браузере')) : null,
      lnk('Сменить ссылку', async () => { if (!confirm('Старая ссылка перестанет складывать ответы в папку. Сменить?')) return; if (tg.online()) { try { const d = await tg.call('/rotate', {}); Object.assign(S, { rid: d.rid, rids: [d.rid], link: d.link }); } catch { return toast('Бот не ответил, ссылка прежняя'); } } else store.rotate(S); keep(); folder(); toast('Ссылка новая. Отправь её друзьям'); }),
      lnk('Удалить всё', async () => { if (!confirm('Удалить папку и все портреты? Вернуть их не получится.')) return; if (tg.online()) { try { await tg.call('/wipe', {}); } catch { return toast('Бот не ответил, данные ещё на месте'); } } store.wipe(); S = store.load(); home(); }))), footer());
}
function card(v) {
  const who = v.self ? 'Автопортрет' : v.from || 'Без подписи';
  if (!v.seen) return el('li', { cls: 'card' }, el('button', { type: 'button', cls: 'pic back', onclick: () => reveal(v), 'aria-label': `Открыть новую версию: ${who}` }, '?'), el('p', { cls: 'who', style: 'padding-bottom:12px' }, who));
  return el('li', { cls: 'card' }, el('button', { type: 'button', cls: 'pic', onclick: () => reveal(v), 'aria-label': `Открыть версию: ${who}`, svg: svg(v.face, { view: '0 0 320 336' }) }),
    el('div', {}, el('p', { cls: 'who' }, who), el('label', {}, el('input', { type: 'checkbox', checked: v.on, onchange: (e) => { const y = scrollY; v.on = e.target.checked; keep(); folder(); scrollTo(0, y); } }), 'В плакат')));
}
async function remove(v, block) {
  if (v.srv && tg.online()) { try { await tg.call(block ? '/block' : '/delete', { id: v.srv }); } catch { toast('Бот не ответил, попробуй ещё раз'); return; } }
  S.list = S.list.filter((x) => x !== v); keep(); next();
  toast(block ? 'Удалено. Больше от этого человека не придёт' : 'Версия удалена');
}
const next = () => { const f = S.list.find((v) => !v.seen); f ? reveal(f) : rootScreen(); };
function reveal(v) {
  const isNew = !v.seen;
  v.seen = true; keep(); tg.haptic('ok');
  const set = (on) => { v.on = on; keep(); next(); };
  show(el('section', { cls: 'one' }, el('h1', {}, v.self ? 'Так видишь себя ты' : v.from ? `Версия: ${v.from}` : 'Версия без подписи'),
    el('div', { cls: `portrait${isNew ? ' stamp' : ''}`, svg: svg(v.face) }),
    btn('Взять в плакат', () => set(true), 'main'),
    el('div', { cls: 'row' }, btn('Оставить себе', () => set(false)), btn('Удалить', () => remove(v))),
    v.srv ? lnk('Удалить и заблокировать отправителя', () => confirm('Этот человек больше не сможет присылать тебе версии. Заблокировать?') && remove(v, true)) : null,
    el('p', { cls: 'small' }, 'Пока портрет видишь только ты и тот, кто его собрал.')));
}

// ---------- приём ссылок
function take(items) {
  let added = 0, full = false, foreign = null;
  for (const it of items) {
    if (it.kind === 'reply') {
      if (!store.isMine(S, it.rid)) { foreign = foreign || it; continue; }
      const r = store.add(S, it); if (r === 'added') added += 1; if (r === 'full') full = true;
    } else if (it.kind === 'album') return album(it);
    else if (items.length === 1) return invite(it);
  }
  keep();
  if (added) { next(); if (added > 1) toast(`Новых версий: ${added}`); } else if (foreign) gate(foreign);
  else { rootScreen(); toast(full ? `В папке уже ${store.MAX} версий, удали лишние` : 'Эта версия уже в папке'); }
}
function gate(it) {
  const who = it.to || 'тот, кто отправил ссылку';
  show(el('section', { cls: 'one', 'data-root': '1' }, el('h1', {}, it.to ? `Портрет ждёт: ${it.to}` : 'Здесь чей-то портрет'),
    el('div', { cls: 'back', 'aria-hidden': 'true' }, '?'),
    el('p', {}, `Первым на него смотрит ${who}. Это ты?`),
    btn('Да, это мой портрет', () => {
      if (!S.name) S.name = it.to;
      if (!S.rid) S.rid = it.rid;
      if (!S.rids.includes(it.rid)) S.rids.push(it.rid);
      if (store.add(S, it) === 'full') toast('Папка полная, удали лишние версии');
      keep(); next();
    }, 'main'),
    btn('Нет, хочу свой', () => (S.list.length || S.rid ? folder() : home()))), footer());
}
function album(it) {
  const ok = () => {
    if (!S.name) S.name = it.name;
    if (!S.rid) S.rid = it.rid;
    if (!S.rids.includes(it.rid)) S.rids.push(it.rid);
    for (const v of it.items) store.add(S, { ...v, seen: false });
    keep(); folder();
  };
  if (store.isMine(S, it.rid)) return ok();
  show(el('section', { cls: 'one', 'data-root': '1' }, el('h1', {}, it.name ? `Папка: ${it.name}` : 'Папка с портретами'), el('p', {}, `Внутри ${versions(it.items.length)}. Открывай, если это твоя папка из другого браузера.`), btn('Это моя папка', ok, 'main'), btn('Не моя', rootScreen)), footer());
}

// ---------- друг собирает лицо
function invite(it) {
  const who = it.name || 'твой друг';
  show(el('section', { cls: 'one', 'data-root': '1' },
    el('h1', {}, `Вспомни лицо: ${who}`),
    el('div', { cls: 'portrait', style: 'background:#9fd3ff', svg: svg(blank()) }),
    el('p', {}, 'Собери портрет из нарисованных деталей. На всё 40 секунд, в фото не подглядывай.'),
    btn('Начать, время пошло', () => maker({ ask: it }), 'main'),
    el('p', { cls: 'small' }, 'Рисуй смешно, но так, чтобы друг тоже посмеялся.')), footer());
}

function maker({ ask, self }) {
  let f = blank(), cat = 0, done = false;
  const end = Date.now() + SECONDS * 1000;
  const num = el('b', { role: 'timer', 'aria-label': 'Осталось секунд' }, String(SECONDS)), bar = el('i');
  const clock = el('div', { cls: 'clock' }, num, el('div', { cls: 'bar' }, bar), btn('Готово', () => finish()));
  const face = el('div', { cls: 'face', role: 'img', 'aria-label': 'Портрет, который ты собираешь' });
  const pads = [];
  const pad = (axis, by, d, label) => { const b = el('button', { type: 'button', 'aria-label': label, svg: ico(d), onclick: () => { f = nudge(f, cat, axis, by); tg.haptic(); paint(); } }); pads.push([b, axis, by]); return b; };
  const left = el('div', { cls: 'pad l' }, pad(1, 1, 'M12 5v14M5 12h14', 'Крупнее'), pad(1, -1, 'M5 12h14', 'Мельче'), pad(3, 1, 'M8 7l-5 5 5 5M16 7l5 5-5 5M3 12h18', 'Шире'), pad(3, -1, 'M3 7l5 5-5 5M21 7l-5 5 5 5', 'Уже'));
  const right = el('div', { cls: 'pad r' }, pad(2, -1, 'M12 19V5M6 11l6-6 6 6', 'Выше'), pad(2, 1, 'M12 5v14M6 13l6 6 6-6', 'Ниже'),
    el('button', { type: 'button', cls: 'dice', 'aria-label': 'Случайно', title: 'Случайно', onclick: () => { f = random(); tg.haptic(); paint(); options(); }, svg: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="4" fill="#d42a16" stroke="#17130f" stroke-width="2.5"/><g fill="#fff"><circle cx="8" cy="8" r="2"/><circle cx="16" cy="8" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="8" cy="16" r="2"/><circle cx="16" cy="16" r="2"/></g></svg>' }));
  const names = [...CATS.map((c) => c.n), 'Приметы'];
  const tabs = el('div', { cls: 'tabs', role: 'tablist', 'aria-label': 'Детали лица' }, names.map((n, i) => el('button', { type: 'button', role: 'tab', onclick: () => pick(i) }, n)));
  const tray = el('div', { cls: 'tray' });
  const stage = el('div', { cls: 'stage' }, face, left, right);
  stage.addEventListener('click', (e) => { const g = e.target.closest?.('[data-cat]'); if (g) pick(+g.dataset.cat); });

  function paint() {
    face.innerHTML = svg(f);
    for (const [b, axis, by] of pads) b.disabled = cat > 8 || Math.abs(f.p[cat][axis] + by) > LIM;
  }
  function pick(i) {
    cat = i;
    [...tabs.children].forEach((b, k) => b.setAttribute('aria-selected', k === i));
    const t = tabs.children[i]; tabs.scrollTo({ left: t.offsetLeft - tabs.clientWidth / 2 + t.offsetWidth / 2, behavior: 'smooth' });
    paint(); options(true);
  }
  function options(reset) {
    const old = tray.querySelector('.opts')?.scrollLeft || 0;
    const kids = [];
    const colors = cat === 0 || cat === 8 ? ['skin', SKINS, SKIN_NAMES] : [1, 3, 6].includes(cat) ? ['hair', HAIRS, HAIR_NAMES] : null;
    kids.push(colors ? el('div', { cls: 'dots' }, colors[1].map((c, i) => el('button', { type: 'button', style: `background:${c}`, 'aria-label': colors[2][i], 'aria-pressed': String(f[colors[0]] === i), onclick: () => { f = { ...f, [colors[0]]: i }; paint(); options(); } }))) : el('div', { cls: 'dots small' }, cat > 8 ? 'Можно выбрать несколько' : 'Кнопки у портрета двигают деталь'));
    const list = cat > 8
      ? MARKS.map((m, i) => { const g = toggleMark({ ...f, marks: 0 }, i); return el('button', { type: 'button', 'aria-label': m.n, title: m.n, 'aria-pressed': String(!!((f.marks >> i) & 1)), onclick: () => { f = toggleMark(f, i); tg.haptic(); paint(); options(); }, svg: svg(g, { view: '10 0 300 380' }) }); })
      : CATS[cat].list.map((d, i) => { const g = clone(f); g.p[cat] = [i, 0, 0, 0]; g.marks = 0; if (cat !== 7) g.p[7][0] = 0; if (cat === 0) g.p[1][0] = 0; return el('button', { type: 'button', 'aria-label': d[0], title: d[0], 'aria-pressed': String(f.p[cat][0] === i), onclick: () => { f = clone(f); f.p[cat][0] = i; tg.haptic(); paint(); options(); }, svg: svg(g, { view: CATS[cat].view }) }); });
    const box = el('div', { cls: 'opts' }, list);
    const had = tray.contains(document.activeElement) ? document.activeElement.getAttribute('aria-label') : null;
    tray.replaceChildren(...kids, box);
    if (!reset) box.scrollLeft = old;
    if (had) [...tray.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === had)?.focus({ preventScroll: true });
  }
  function finish() {
    if (done) return; done = true; tg.haptic('ok');
    if (self) { const r = store.add(S, { face: f, from: S.name, self: true }); store.ensureRid(S); if (r === 'full') toast('Папка полная'); keep(); next(); } else send(ask, f);
  }
  show(clock, stage, tabs, tray);
  root.className = 'maker';
  pick(0);
  const timer = setInterval(() => {
    const leftMs = Math.max(0, end - Date.now());
    num.textContent = String(Math.ceil(leftMs / 1000));
    bar.style.transform = `scaleX(${leftMs / (SECONDS * 1000)})`;
    clock.classList.toggle('hot', leftMs <= 10000);
    if (!leftMs) finish();
  }, 200);
  stop = () => clearInterval(timer);
}

function send(ask, f) {
  const who = ask.name || 'друг';
  let by = S.by;
  const box = el('div');
  const viaBot = tg.online() && ask.srv;
  const draw = () => {
    if (viaBot) {
      const b = btn('Отправить портрет', async () => {
        b.disabled = true;
        try { await tg.call('/answer', { rid: ask.rid, face: pack(f) }); tg.haptic('ok'); sent(who); } catch (e) { b.disabled = false; toast({ rate: 'Слишком часто. Подожди минуту', gone: 'Эта просьба уже закрыта', self: 'Это твоя собственная ссылка', auth: 'Открой страницу из бота заново' }[e.code] || 'Не отправилось. Попробуй ещё раз'); }
      }, 'main');
      box.replaceChildren(b);
    } else box.replaceChildren(shareRow('Твой фоторобот по памяти готов. Открой:', replyLink(base, ask.rid, f, by, ask.name), 'Скопировано. Вставь в чат, откуда пришла просьба', 'Отправить портрет'));
  };
  draw();
  show(el('section', { cls: 'one', 'data-root': '1' }, el('h1', {}, 'Готово. Похоже?'),
    el('div', { cls: 'portrait stamp', svg: svg(f) }),
    viaBot ? el('p', { cls: 'small' }, 'Бот подпишет портрет твоим именем из Telegram.') : nameField('Подпись, если хочешь', by, 'Как тебя зовут', (e) => { by = cleanName(e.target.value); S.by = by; keep(); draw(); }),
    box,
    el('p', { cls: 'small' }, viaBot ? `Портрет получит только ${who}.` : `Отправь лично, не в общий чат. Адресат: ${who}.`),
    el('div', { cls: 'row' }, lnk('Собрать заново', () => maker({ ask })), lnk('Пусть и меня соберут', () => (S.rid ? folder() : home()))), adBlock(true)), footer());
}
function sent(who) { show(el('section', { cls: 'one', 'data-root': '1' }, el('h1', {}, 'Портрет доставлен'), el('p', {}, `Получатель: ${who}. Теперь узнай, как помнят тебя.`), btn('Пусть и меня соберут', () => (S.rid ? folder() : home()), 'main'), adBlock(true)), footer()); }

// ---------- плакат
let opt = { captions: true, paper: 0, name: true };
function poster() {
  const items = S.list.filter((v) => v.on && v.seen).slice(0, store.POSTER_MAX);
  if (!items.length) return folder();
  const img = el('img', { alt: `Плакат «Разыскивается: ${versions(items.length)} меня»`, width: 1080, height: 1350 });
  let blob = null, url = '', run = 0;
  const file = () => new File([blob], 'razyskivaetsya.png', { type: 'image/png' });
  const save = btn('Скачать плакат', async () => {
    if (!blob) return;
    if (tg.app || (touch && /iPhone|iPad/.test(navigator.userAgent))) {
      if (navigator.canShare?.({ files: [file()] })) { try { await navigator.share({ files: [file()] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
      if (tg.app) return toast('Зажми плакат пальцем и выбери «Сохранить»');
    }
    const a = el('a', { href: url, download: 'razyskivaetsya.png' }); document.body.append(a); a.click(); a.remove(); toast('Плакат сохранён в загрузки');
  }, 'main');
  const nextN = items.length + 1;
  const text = `Разыскивается: ${versions(items.length)} меня. Собери ещё одну по памяти, без фото:`;
  const share = canShare() ? btn('Поделиться плакатом', async () => { if (!blob) return; const d = { files: [file()], text: `${text}\n${myLink()}` }; try { navigator.canShare?.(d) ? await navigator.share(d) : await copyLink(text, myLink(), 'Подпись со ссылкой скопирована'); } catch { /* отмена */ } }) : null;
  const chips = el('div', { cls: 'stack' });
  const chip = (t, on, f) => el('button', { type: 'button', cls: 'btn', 'aria-pressed': String(on), onclick: () => { f(); draw(); } }, t);
  async function draw() {
    const my = ++run; save.disabled = true;
    chips.replaceChildren(el('div', { cls: 'chips' }, chip('Подписи друзей', opt.captions, () => { opt.captions = !opt.captions; }), S.name ? chip('Моё имя', opt.name, () => { opt.name = !opt.name; }) : null),
      el('div', { cls: 'chips', role: 'group', 'aria-label': 'Цвет плаката' }, PAPERS.map((p, i) => chip(p.n, opt.paper === i, () => { opt.paper = i; }))));
    try {
      const b = await toBlob(await drawPoster(items, { name: opt.name ? S.name : '', captions: opt.captions, paper: opt.paper }));
      if (my !== run) return;
      blob = b; if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(b); img.src = url; save.disabled = false;
    } catch { toast('Плакат не нарисовался. Обнови страницу'); }
  }
  show(el('section', { cls: 'poster' }, el('div', { cls: 'sheet', style: 'border:0' }, img),
    el('div', { cls: 'stack' }, el('h1', {}, 'Плакат готов'), chips, save, share,
      items.length < 9 ? el('div', { cls: 'panel' }, el('h2', {}, `Нужен свидетель № ${nextN}`), el('p', {}, 'Выложи плакат вместе с подписью. По ссылке в ней любой соберёт следующую версию, а решать про неё будешь ты.'), btn('Скопировать подпись со ссылкой', () => copyLink(text, myLink(), 'Подпись скопирована'))) : null,
      adBlock(true), btn('Назад в папку', folder))), footer());
  draw();
}

// ---------- старт
async function sync() {
  if (!tg.online()) return;
  try {
    const d = await tg.call('/my');
    if (d.rid) { S.rid = d.rid; S.rids = [d.rid]; S.link = d.link; S.name = cleanName(d.name) || S.name; }
    const items = d.list.map((v) => ({ ...v, p: parseHash(`#o=${'a'.repeat(10)}.${v.face}.0.0`) })).filter((v) => v.p);
    const ids = new Set(items.map((v) => v.id));
    S.list = S.list.filter((v) => !v.srv || ids.has(v.srv));
    for (const v of items) store.add(S, { face: v.p.face, from: v.from, srv: v.id });
    keep();
  } catch (e) { toast(e.code === 'auth' ? 'Открой страницу из бота заново' : 'Бот не ответил. Показываю то, что есть в телефоне'); }
}
function route() {
  const it = parseHash(location.hash);
  const bad = !it && /^#[pov]=/i.test(location.hash);
  if (it || bad) history.replaceState(null, '', location.pathname + location.search);
  if (!it) { rootScreen(); if (bad) toast('Ссылка обрезана. Попроси прислать её ещё раз'); return; }
  if (it.kind === 'ask') return store.isMine(S, it.rid) ? (folder(), toast('Это твоя ссылка. Отправь её другу')) : invite(it);
  take([it]);
}
async function boot() {
  await tg.initTelegram();
  if (tg.app?.BackButton) tg.app.BackButton.onClick(rootScreen);
  const rid = tg.startRid();
  if (rid && tg.online()) {
    try { const d = await tg.call(`/request/${rid}`); return invite({ rid, name: cleanName(d.name), srv: true }); } catch (e) { await sync(); rootScreen(); return toast({ self: 'Это твоя ссылка. Отправь её другу', gone: 'Эта просьба уже закрыта', auth: 'Открой страницу из бота заново' }[e.code] || 'Бот не ответил. Попробуй открыть ссылку ещё раз'); }
  }
  if (tg.online()) { await sync(); const f = S.list.find((v) => !v.seen); return f ? reveal(f) : rootScreen(); }
  route();
  addEventListener('hashchange', () => { if (/^#[pov]=/i.test(location.hash)) route(); });
  store.onOtherTab(() => { S = store.load(); if (root.querySelector('.case')) folder(); });
}
boot();
