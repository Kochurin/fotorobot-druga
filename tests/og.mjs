// Картинки для превью и иконка: node tests/og.mjs, затем python tests/og.py
import { writeFileSync, mkdirSync } from 'node:fs';
import { svg, blank, random } from '../src/face.js';
let seed = +process.argv[2] || 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const icon = { ...blank(), hair: 5, skin: 1, p: [[0,0,0,0],[12,0,0,0],[8,1,0,0],[8,0,0,0],[4,0,0,0],[2,0,0,0],[4,0,0,0],[0,0,0,0],[0,0,0,0]] };
mkdirSync('.tmp', { recursive: true });
writeFileSync('static/icon.svg', svg(icon, { view: '40 14 240 240', bg: '#ffd21f' }));
const col = ['#fff', '#ff8a5c', '#9fd3ff', '#ffc1dc', '#b8e6b0', '#fff', '#fff', '#9fd3ff', '#ff8a5c'];
const cells = Array.from({ length: 8 }, (_, i) => `<div style="background:${col[i]}">${svg(random(rnd), { view: '0 0 320 322' })}</div>`).join('');
writeFileSync('.tmp/og.html', `<meta charset=utf8><style>@font-face{font-family:D;src:url(../src/fonts/dela-cyr.woff2)}@font-face{font-family:D2;src:url(../src/fonts/dela-lat.woff2)}@font-face{font-family:G;src:url(../src/fonts/golos-cyr.woff2);font-weight:400 900}
body{margin:0;width:1200px;height:630px;background:#ffd21f;color:#17130f;box-sizing:border-box;padding:36px 44px;display:grid;grid-template-rows:auto 1fr;gap:20px}h1{font:92px/1 D,D2;margin:0;white-space:nowrap}
.r{display:grid;grid-template-columns:1fr 636px;gap:34px}.g{display:grid;grid-template-columns:repeat(4,1fr);gap:5px;background:#17130f;border:5px solid #17130f;align-self:start}.g div{height:204px;overflow:hidden}svg{width:100%;display:block}
h2{font:46px/1.12 D,D2;margin:6px 0 22px}p{font:600 29px/1.35 G;margin:0}</style><h1>РАЗЫСКИВАЕТСЯ</h1><div class=r><div><h2>8 версий одного лица</h2><p>Собери друга по памяти. Без фото, за 40 секунд</p></div><div class=g>${cells}</div></div>`);
writeFileSync('.tmp/icon.html', `<style>body{margin:0}svg{width:180px;height:180px;display:block}</style>${svg(icon, { view: '40 14 240 240', bg: '#ffd21f' })}`);
