import { encode } from './vendor/uqr.js';

// QR con módulos redondeados que se funden entre vecinos, ojos propios y un corazón al centro.
// Corrección M: menos módulos y más grandes se leen mejor que Q; el corazón tapa menos del 3 %.
export function prettyQR(text) {
  const { data, size } = encode(text, { ecc: 'M', border: 0 });
  const mid = (size - 1) / 2, hole = 2.9;
  const eye = (x, y) => (x < 7 && y < 7) || (x >= size - 7 && y < 7) || (x < 7 && y >= size - 7);
  const on = (x, y) => x >= 0 && y >= 0 && x < size && y < size && data[y][x] && !eye(x, y)
    && Math.hypot(x - mid, y - mid) > hole;

  let d = '';
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    if (!on(x, y)) continue;
    const n = on(x, y - 1), e = on(x + 1, y), s = on(x, y + 1), w = on(x - 1, y);
    const r = (a, b) => (a || b ? 0 : 0.5);
    const [tl, tr, br, bl] = [r(n, w), r(n, e), r(s, e), r(s, w)];
    d += `M${x + tl} ${y}H${x + 1 - tr}a${tr} ${tr} 0 0 1 ${tr} ${tr}V${y + 1 - br}a${br} ${br} 0 0 1-${br} ${br}H${x + bl}a${bl} ${bl} 0 0 1-${bl}-${bl}V${y + tl}a${tl} ${tl} 0 0 1 ${tl}-${tl}z`;
  }
  const eyes = [[0, 0], [size - 7, 0], [0, size - 7]].map(([x, y]) =>
    `<rect x="${x + 0.5}" y="${y + 0.5}" width="6" height="6" rx="1.4" fill="none" stroke="#4d5224"/><rect x="${x + 2}" y="${y + 2}" width="3" height="3" rx=".8" fill="#9c1f33"/>`).join('');
  const c = size / 2;
  return `<svg viewBox="-3 -3 ${size + 6} ${size + 6}" role="img" aria-label="Código QR del álbum">
    <path d="${d}" fill="#3f362f"/>${eyes}
    <path transform="translate(${c} ${c + 0.3}) scale(.22)" d="M0 9C-14-1-9-12-3-10q3 1 3 4 0-3 3-4C9-12 14-1 0 9z" fill="#d93349"/></svg>`;
}
