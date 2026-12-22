// Лист всех деталей для просмотра глазами: node tests/list.mjs out.html
import { writeFileSync } from 'node:fs';
import { CATS, MARKS } from '../src/parts.js';
import { blank, random, svg, toggleMark, clone } from '../src/face.js';
const cell = (s, t) => `<figure>${s}<figcaption>${t}</figcaption></figure>`;
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const rows = CATS.map((c, i) => c.list.map((d, id) => { const f = clone(blank()); if (i === 0) f.p[1][0] = 0; f.p[i][0] = id; f.hair = i === 1 || i === 6 ? 2 + (id % 4) : 1; return cell(svg(f), d[0]); }).join('')).map((x) => `<section>${x}</section>`);
const marks = `<section>${MARKS.map((m, i) => cell(svg(toggleMark(clone({ ...blank(), p: blank().p.map((q, j) => (j === 1 ? [4, 0, 0, 0] : q)) }), i)), m.n)).join('')}</section>`;
const rand = `<section>${Array.from({ length: 48 }, () => cell(svg(random(rnd)), '')).join('')}</section>`;
writeFileSync(process.argv[2], `<meta charset=utf8><style>body{background:#ffd21f;font:12px sans-serif;margin:8px;width:1300px}section{display:grid;grid-template-columns:repeat(11,1fr);gap:4px;margin-bottom:10px}figure{margin:0;background:#fff;text-align:center}svg{width:100%;display:block}</style>${rows.join('')}${marks}${rand}`);
