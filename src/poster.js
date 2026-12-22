import { svg } from './face.js';
import { facts, plural } from './facts.js';
import { QR } from './qr.js';
import { CFG } from './config.js';

export const W = 1080, H = 1350;
export const PAPERS = [
  { n: 'Жёлтый', bg: '#ffd21f', ink: '#17130f', cells: ['#ffffff', '#ff8a5c', '#9fd3ff', '#ffffff', '#b8e6b0', '#ffc1dc'] },
  { n: 'Белый', bg: '#ffffff', ink: '#17130f', cells: ['#ffd21f', '#9fd3ff', '#ff8a5c', '#ffd21f', '#ffc1dc', '#b8e6b0'] },
  { n: 'Красный', bg: '#e5341f', ink: '#ffffff', cells: ['#ffffff', '#ffd21f', '#9fd3ff', '#ffffff', '#ffc1dc', '#b8e6b0'] },
];
const ROWS = { 1: [1], 2: [2], 3: [1, 2], 4: [2, 2], 5: [2, 3], 6: [3, 3], 7: [2, 3, 2], 8: [3, 2, 3], 9: [3, 3, 3] };

const load = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('image')); i.src = src; });

function fit(c, text, font, size, max) {
  do { c.font = font.replace('$', size); size -= 2; } while (c.measureText(text).width > max && size > 14);
}

export async function drawPoster(items, { name = '', captions = true, paper = 0 } = {}) {
  await Promise.all([document.fonts.load('80px "Dela Gothic One"', 'РАЗЫСКИВАЕТСЯ'), document.fonts.load('600 30px "Golos Text"', 'Версия')]).catch(() => {});
  const P = PAPERS[paper] || PAPERS[0];
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const c = cv.getContext('2d');
  const big = '$px "Dela Gothic One", Impact, sans-serif', txt = '600 $px "Golos Text", Arial, sans-serif';
  c.fillStyle = P.bg; c.fillRect(0, 0, W, H);
  c.strokeStyle = P.ink; c.lineWidth = 8; c.strokeRect(28, 28, W - 56, H - 56);
  c.fillStyle = P.ink; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  fit(c, 'РАЗЫСКИВАЕТСЯ', big, 120, W - 130);
  c.fillText('РАЗЫСКИВАЕТСЯ', W / 2, 146);
  const n = items.length;
  const sub = `${n} ${plural(n, 'версия', 'версии', 'версий')} меня${name ? `. Имя: ${name}` : ''}`;
  fit(c, sub, big, 46, W - 140);
  c.fillText(sub, W / 2, 212);

  // Портреты
  const top = 244, bottom = CFG.ad ? 1016 : 1108, gap = 16, cap = captions ? 42 : 0;
  const rows = ROWS[n];
  const rowH = (bottom - top - gap * (rows.length - 1)) / rows.length;
  const maxW = (W - 130 - gap * (Math.max(...rows) - 1)) / Math.max(...rows);
  let i = 0;
  for (let r = 0; r < rows.length; r++) {
    const ih = rowH - cap, iw = Math.min(maxW, ih * 1.02);
    const total = rows[r] * iw + (rows[r] - 1) * gap;
    for (let k = 0; k < rows[r]; k++, i++) {
      const x = (W - total) / 2 + k * (iw + gap), y = top + r * (rowH + gap);
      c.fillStyle = P.cells[i % P.cells.length]; c.fillRect(x, y, iw, rowH);
      const scale = Math.max(iw / 320, ih / 380);
      const vw = iw / scale, vh = ih / scale;
      const img = await load(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg(items[i].face, { view: `${160 - vw / 2} ${vh < 380 ? Math.min(380 - vh, 14) : 0} ${vw} ${vh}`, w: Math.round(iw * 1.5), h: Math.round(ih * 1.5) }))}`);
      c.drawImage(img, x, y, iw, ih);
      if (cap) {
        c.fillStyle = '#17130f'; c.fillRect(x, y + ih, iw, cap);
        c.fillStyle = '#ffffff';
        const t = items[i].self ? 'автопортрет' : items[i].from || 'без подписи';
        fit(c, t, txt, 27, iw - 20);
        c.fillText(t, x + iw / 2, y + ih + 30);
      }
      c.strokeStyle = '#17130f'; c.lineWidth = 6; c.strokeRect(x, y, iw, rowH);
    }
  }

  // Низ: факты, QR и плашка SkyrimVPN
  const dy = CFG.ad ? -92 : 0;
  c.textAlign = 'left'; c.fillStyle = P.ink;
  let y = 1158 + dy;
  for (const line of facts(items.map((v) => v.face))) { fit(c, line, txt, 32, W - 330); c.fillText(line, 64, y); y += 42; }
  c.font = txt.replace('$', 25); c.fillText('Составлено по памяти, без фото, за 40 секунд', 64, 1246 + dy);
  c.fillText(`Собери своё: ${CFG.short}`, 64, 1284 + dy);
  if (CFG.ad) {
    c.fillStyle = '#17130f'; c.fillRect(28, 1214, W - 56, H - 1214 - 28);
    const logo = await load(new URL('vpn.png', document.baseURI).href);
    const lh = 88, lw = (lh * logo.naturalWidth) / logo.naturalHeight;
    c.drawImage(logo, 64, 1224, lw, lh);
    c.fillStyle = '#ffffff'; c.font = big.replace('$', 46); c.fillText('SkyrimVPN', 64 + lw + 24, 1284);
    c.textAlign = 'right'; c.fillStyle = '#ffd21f'; c.font = txt.replace('$', 38); c.fillText('@SkyrimVPN_bot', W - 60, 1270);
    c.fillStyle = '#ffffff'; c.font = txt.replace('$', 22); c.fillText('Реклама. 3 дня бесплатно', W - 60, 1302);
  }
  const q = 150, qx = W - 64 - q, qy = 1130 + dy;
  c.fillStyle = '#fff'; c.fillRect(qx - 10, qy - 10, q + 20, q + 20);
  c.fillStyle = '#17130f';
  const s = q / QR.length;
  QR.forEach((row, ry) => { for (let rx = 0; rx < row.length; rx++) if (row[rx] === '1') c.fillRect(qx + rx * s, qy + ry * s, s + 0.4, s + 0.4); });
  return cv;
}
export const toBlob = (cv) => new Promise((ok, no) => cv.toBlob((b) => (b ? ok(b) : no(new Error('blob'))), 'image/png'));
