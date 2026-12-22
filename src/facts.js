// Что общего у версий. Только то, что реально есть в собранных лицах.
import { CATS, HAIR_NAMES } from './parts.js';

export function plural(n, one, few, many) {
  const a = n % 10, b = n % 100;
  return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many;
}
export const versions = (n) => `${n} ${plural(n, 'версия', 'версии', 'версий')}`;

const EMPTY = { 0: [], 1: [0], 3: [0], 6: [0], 7: [0], 8: [6] };
export function facts(faces) {
  const n = faces.length;
  if (n < 2) return ['Показания дал один свидетель'];
  const cols = [
    ...[1, 2, 4, 5, 6, 7, 0].map((c) => ({ title: CATS[c].n, vals: faces.map((f) => ((EMPTY[c] || []).includes(f.p[c][0]) ? null : CATS[c].list[f.p[c][0]][0])) })),
    { title: 'Цвет волос', vals: faces.map((f) => (f.p[1][0] ? HAIR_NAMES[f.hair] : null)) },
  ];
  let best = null, worst = null;
  for (const { title, vals } of cols) {
    const count = new Map();
    for (const v of vals) if (v) count.set(v, (count.get(v) || 0) + 1);
    for (const [v, c] of count) if (c > 1 && (!best || c > best.c)) best = { title, v, c };
    if (count.size > 1 && (!worst || count.size > worst.c)) worst = { title, c: count.size };
  }
  const out = [];
  out.push(best ? `Сходятся: ${best.title.toLowerCase()} «${best.v.toLowerCase()}», ${best.c} из ${n}` : 'Свидетели не сошлись ни в чём');
  if (worst) out.push(`Расходятся: ${worst.title.toLowerCase()}, ${worst.c} ${plural(worst.c, 'вариант', 'варианта', 'вариантов')}`);
  return out;
}
