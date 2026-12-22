import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CATS, MARKS } from '../src/parts.js';
import { blank, clone, pack, unpack, random, valid, svg, toggleMark, nudge, LIM } from '../src/face.js';
import { askLink, replyLink, albumLink, parseHash, parseText, cleanName, newRid, ALBUM_MAX } from '../src/links.js';
import * as store from '../src/store.js';
import { facts, versions } from '../src/facts.js';

let seed = 3;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const base = 'https://kochurin.github.io/fotorobot-druga/';
const hash = (url) => url.slice(url.indexOf('#'));

test('наборы деталей достаточно большие и помещаются в ссылку', () => {
  for (const c of CATS) { assert.ok(c.list.length >= 7, c.n); assert.ok(c.list.length <= 63, c.n); }
  assert.ok(MARKS.length <= 16);
});

test('лицо переживает упаковку без потерь', () => {
  for (let i = 0; i < 3000; i++) {
    const f = random(rnd), code = pack(f);
    assert.ok(valid(f));
    assert.match(code, /^[a-z2-7]{39}$/);
    assert.deepEqual(unpack(code), f);
  }
});

test('каждая деталь рисуется без NaN и undefined', () => {
  CATS.forEach((c, i) => c.list.forEach((_, id) => {
    for (const edge of [-LIM, 0, LIM]) {
      const f = clone(blank()); f.p[i] = [id, edge, edge, edge];
      assert.doesNotMatch(svg(f), /NaN|undefined|\[object/, `${c.n} ${id}`);
    }
  }));
  MARKS.forEach((m, i) => assert.doesNotMatch(svg(toggleMark(blank(), i)), /NaN|undefined/, m.n));
});

test('испорченный код лица отвергается', () => {
  const code = pack(random(rnd));
  for (const bad of ['', 'a', code.slice(0, -1), `${code}a`, code.toUpperCase() + '!', `${code.slice(0, -2)}<>`, null, 5]) assert.equal(unpack(bad), null, String(bad));
  let passed = 0;
  for (let i = 0; i < 38; i++) { const c = code[i] === 'b' ? 'c' : 'b'; if (unpack(code.slice(0, i) + c + code.slice(i + 1))) passed += 1; }
  assert.equal(passed, 0, 'одна заменённая буква не должна проходить контроль');
});

test('головные уборы взаимоисключающие, подстройка ограничена', () => {
  const hats = MARKS.map((m, i) => (m.hat ? i : -1)).filter((i) => i >= 0);
  const f = toggleMark(toggleMark(blank(), hats[0]), hats[1]);
  assert.equal(f.marks, 1 << hats[1]);
  let g = blank(); for (let i = 0; i < 20; i++) g = nudge(g, 2, 1, 1);
  assert.equal(g.p[2][1], LIM); assert.ok(valid(g));
});

test('ссылка-просьба и ссылка-ответ', () => {
  const rid = newRid(), f = random(rnd);
  assert.deepEqual(parseHash(hash(askLink(base, rid, 'Вася Пупкин'))), { kind: 'ask', rid, name: 'Вася Пупкин' });
  assert.deepEqual(parseHash(hash(askLink(base, rid, ''))), { kind: 'ask', rid, name: '' });
  const url = replyLink(base, rid, f, 'Аня 🌸', 'Вася');
  assert.match(url.slice(base.length), /^#o=[a-z0-9.]+$/);
  assert.ok(url.length < 280, String(url.length));
  assert.deepEqual(parseHash(hash(url)), { kind: 'reply', rid, face: f, from: 'Аня 🌸', to: 'Вася' });
  assert.equal(parseHash(`${hash(url)}.`).kind, 'reply', 'точка от конца предложения не мешает');
  assert.equal(parseHash(hash(url).toUpperCase()).from, 'Аня 🌸', 'телефон мог сделать буквы заглавными');
});

test('обрезанные и чужие хеши не проходят', () => {
  const url = hash(replyLink(base, newRid(), random(rnd), 'а', 'б'));
  for (const bad of [url.slice(0, -20), '#o=abc', '#x=1', '', '#tgWebAppData=query_id%3D1', '#p=aaaaaaaaaa', `#p=aaaaaaaaaa.${'a'.repeat(9000)}!`]) assert.equal(parseHash(bad), null, bad.slice(0, 40));
});

test('несколько ответов из одного куска чата', () => {
  const rid = newRid();
  const chat = `Аня: держи ${replyLink(base, rid, random(rnd), 'Аня', 'В')}\n[12:00] Лёха: ха-ха ${replyLink(base, rid, random(rnd), 'Лёха', 'В')}.`;
  assert.deepEqual(parseText(chat).map((x) => x.from), ['Аня', 'Лёха']);
  assert.deepEqual(parseText('просто текст'), []);
});

test('перенос папки', () => {
  const rid = newRid(), items = Array.from({ length: ALBUM_MAX + 5 }, (_, i) => ({ face: random(rnd), from: `д${i}` }));
  const a = parseHash(hash(albumLink(base, rid, 'Вася', items)));
  assert.equal(a.items.length, ALBUM_MAX); assert.deepEqual(a.items[7], items[7]);
});

test('подписи: разметка, ссылки, мат и длина', () => {
  assert.equal(cleanName('<img src=x>'), 'img src=x');
  assert.equal(cleanName('Заходи t.me/spam'), 'Заходи');
  assert.equal(cleanName('casino.com бонус'), 'бонус');
  assert.equal(cleanName('а‮б\nв'), 'а б в');
  assert.equal([...cleanName('я'.repeat(99))].length, 20);
  for (const s of ['пизда', 'ты сука', 'ЕБАНЫЙ', 'заебал']) assert.equal(cleanName(s), '', s);
  for (const s of ['Глеба', 'Ребане', 'Люба', 'Мебель', 'Сукачёв']) assert.equal(cleanName(s), s, s);
});

test('папка: повторы, лимит, восстановление после мусора', () => {
  const s = store.ensureRid(store.restore(null)), f = random(rnd);
  assert.equal(store.add(s, { face: f, from: 'Аня' }), 'added');
  assert.equal(store.add(s, { face: f, from: 'Аня' }), 'dup');
  assert.equal(s.list[0].on, false, 'новое не попадает в плакат без решения владельца');
  const back = store.restore(store.dump(s));
  assert.deepEqual(back.list[0].face, f); assert.equal(back.rid, s.rid);
  for (let i = 0; i < 100; i++) store.add(s, { face: random(rnd), from: '' });
  assert.equal(s.list.length, store.MAX);
  for (const junk of ['{', 'null', '[]', '{"list":[{"face":"x"}],"rid":"<b>","link":"javascript:1"}']) {
    const r = store.restore(junk); assert.equal(r.list.length, 0); assert.equal(r.rid, ''); assert.equal(r.link, '');
  }
  const old = s.rid; store.rotate(s); assert.ok(!store.isMine(s, old));
});

test('факты на плакате берутся только из лиц', () => {
  const a = blank(); a.p[4][0] = 2; const b = clone(a); b.p[5][0] = 1; const c = clone(a); c.p[5][0] = 2;
  const out = facts([a, b, c]).join(' | ');
  assert.match(out, /3 из 3/); assert.match(out, /рот, 3 варианта/);
  assert.equal(versions(1), '1 версия'); assert.equal(versions(3), '3 версии'); assert.equal(versions(7), '7 версий'); assert.equal(versions(11), '11 версий');
});
