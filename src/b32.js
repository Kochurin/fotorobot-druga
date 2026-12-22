// base32 без заглавных, «_» и «-»: мессенджеры не портят такие ссылки разметкой и не отрезают хвост.
const A = 'abcdefghijklmnopqrstuvwxyz234567';

export function b32(bytes) {
  let out = '', acc = 0, n = 0;
  for (const x of bytes) {
    acc = (acc << 8) | x; n += 8;
    while (n >= 5) { n -= 5; out += A[(acc >> n) & 31]; }
    acc &= (1 << n) - 1;
  }
  return n ? out + A[(acc << (5 - n)) & 31] : out;
}

export function unb32(str) {
  const out = [];
  let acc = 0, n = 0;
  for (const ch of str.toLowerCase()) {
    const v = A.indexOf(ch);
    if (v < 0) return null;
    acc = (acc << 5) | v; n += 5;
    if (n >= 8) { n -= 8; out.push((acc >> n) & 255); acc &= (1 << n) - 1; }
  }
  return acc ? null : new Uint8Array(out);
}
