// Dibujos de línea con una mancha de color detrás, en el espíritu de los de la invitación.
const wrap = (tint, line) => `<svg class="drawing" viewBox="0 0 100 100" aria-hidden="true"><g class="tint">${tint}</g><g class="line">${line}</g></svg>`;

const glass = `<path d="M20 28h27c0 15-4 25-13.500 25S20 43 20 28zM33.500 53v25M24 79h19"/>`;
const heart = (x, y, s) => `<path transform="translate(${x} ${y}) scale(${s})" style="stroke-width:${(1.8 / s).toFixed(2)}" d="M0 9C-14-1-9-12-3-10q3 1 3 4 0-3 3-4C9-12 14-1 0 9z"/>`;
// Corazón de los "me gusta"
export const heartIcon = '<svg class="heart" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.500C3.500 14.500 2.500 9.500 4 6.800 5.800 3.600 10 3.800 12 7.400c2-3.600 6.200-3.800 8-.6 1.500 2.700.5 7.700-8 13.700z"/></svg>';

const rose = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}"/><path d="M${x - r * 0.5} ${y}a${r * 0.5} ${r * 0.5} 0 1 1 ${r * 0.6} ${r * 0.5}M${x} ${y + r * 0.1}a${r * 0.2} ${r * 0.2} 0 1 1 ${r * 0.2}-${r * 0.2}"/>`;

export const drawings = {
  brindis: wrap(
    `<path transform="rotate(12 33 55)" d="M24 37h25c-1 11-5 19-12 19S25 48 24 37z"/><path transform="rotate(-12 67 55)" d="M56 37h25c-1 11-5 19-12 19S57 48 56 37z"/>`,
    `<g transform="rotate(12 33 55)">${glass}<path d="M21 36h25"/></g><g transform="rotate(-12 67 55) translate(33 0)">${glass}<path d="M21 36h25"/></g><path d="M50 7v9M39 10l4 7M61 10l-4 7"/>`),
  torta: wrap(
    `<path d="M26 66h56v20H26zM34 46h40v19H34zM42 30h24v15H42z"/>`,
    `<path d="M22 63h56v20H22zM30 44h40v19H30zM38 28h24v16H38zM13 84h74"/><path d="M22 67q7 8 14 0 7 8 14 0 7 8 14 0 7 8 14 0M30 48q6.600 7 13.300 0 6.700 7 13.300 0 6.700 7 13.400 0"/>${heart(50, 17, 0.8)}`),
  ramo: wrap(
    `<circle cx="38" cy="36" r="12"/><circle cx="62" cy="33" r="11"/><circle cx="53" cy="51" r="11"/><path d="M36 62h34L54 92z"/>`,
    `${rose(35, 33, 12)}${rose(59, 28, 11)}${rose(51, 48, 10)}${rose(71, 45, 9)}<path d="M26 45c2 9 7 14 12 17l10 28h6l11-28c5-3 8-5 9-8M39 63c8 4 18 4 26 0M50 90l-9 5M52 90l9 5M23 38c-9-1-13 4-13 10 7 1 12-2 14-7M80 50c7 1 10 6 9 12-6 0-10-3-11-9"/>`),
  anillos: wrap(
    `<path d="M29 24h20l-10 12zM43 63a21 21 0 1 0 42 0 21 21 0 1 0-42 0zm7 0a14 14 0 1 1 28 0 14 14 0 1 1-28 0z" fill-rule="evenodd"/>`,
    `<circle cx="37" cy="56" r="22"/><circle cx="37" cy="56" r="17"/><circle cx="63" cy="60" r="22"/><circle cx="63" cy="60" r="17"/><path d="M27 24l5-7h10l5 7-10 10zM27 24h20M33 24l4 10 4-10M60 20v7M72 23l-4 6M82 31l-6 4"/>`),
  pista: wrap(
    `<circle cx="54" cy="59" r="28"/>`,
    `<circle cx="50" cy="55" r="29"/><ellipse cx="50" cy="55" rx="11" ry="29"/><path d="M50 5v16M45 26v-5h10v5M50 26v58M22 47h56M22 63h56M29 35h42M29 75h42M12 18v10M7 23h10M88 80v8M84 84h8M86 20l4 4M90 20l-4 4"/>`),
  selfie: wrap(
    `<path d="M20 38h68v43H20z"/>`,
    `<path d="M32 34l5-11h19l5 11h16q7 0 7 7v31q0 7-7 7H18q-7 0-7-7V41q0-7 7-7z"/><circle cx="47" cy="55" r="15"/><circle cx="47" cy="55" r="8"/><path d="M73 43h4M80 12v9M90 17l-6 6"/>`),
  beso: wrap(
    `<path transform="translate(44 60) scale(2.7)" d="M0 9C-14-1-9-12-3-10q3 1 3 4 0-3 3-4C9-12 14-1 0 9z"/>`,
    `${heart(40, 55, 2.7)}${heart(72, 34, 1.5)}<path d="M20 20l5 5M30 14l1 7M14 30l7 1M82 62l7 3M78 70l5 6"/>`),
  gala: wrap(
    `<path d="M22 40l26 13-26 17zM82 40L56 53l26 17z"/>`,
    `<path d="M16 34q-3 15 0 32 15-4 26-12v-8q-11-8-26-12zM84 34q3 15 0 32-15-4-26-12v-8q11-8 26-12zM43 42h14q3 8 0 16H43q-3-8 0-16zM24 45l10 4M24 56l10-4M76 45l-10 4M76 56l-10-4M50 72v.500M50 84v.500M50 14v8M38 18l3 6M62 18l-3 6"/>`),
  libro: wrap(
    `<path d="M18 36q18-9 36 3v42q-18-10-36-3zM54 39q17-12 34-3v42q-17-7-34 3z"/>`,
    `<path d="M14 32q19-9 36 3v42q-17-10-36-3zM50 35q17-12 36-3v42q-19-7-36 3zM22 44q10-3 20 1M22 54q10-3 20 1M22 64q10-3 20 1M50 14v8M38 17l3 7M62 17l-3 7"/>${heart(68, 53, 1.1)}`),
  disco: wrap(
    `<circle cx="54" cy="54" r="38"/>`,
    `<circle cx="50" cy="50" r="38"/><circle cx="50" cy="50" r="28"/><circle cx="50" cy="50" r="13"/><circle cx="50" cy="50" r="3"/><path d="M50 17a33 33 0 0 1 28 16M50 83a33 33 0 0 1-28-16"/>`),
};

// Gerberas burdeos con hojas, como las del marco de la cuenta regresiva.
function gerbera(x, y, s, turn) {
  const ring = (n, len, w, fill, off) => Array.from({ length: n }, (_, i) =>
    `<ellipse cy="${-len * 0.58}" rx="${w}" ry="${len * 0.46}" fill="${fill}" transform="rotate(${off + (i * 360) / n})"/>`).join('');
  return `<g transform="translate(${x} ${y}) scale(${s}) rotate(${turn})"><g class="bloom">${ring(14, 40, 6.5, '#8f2233', 0)}${ring(14, 34, 5.5, '#b3334a', 13)}${ring(10, 20, 3.6, '#cf5a6b', 5)}<circle r="8" fill="#541420"/><circle r="4" fill="#c7a15a"/></g></g>`;
}
const leaf = (x, y, s, turn, fill) =>
  `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${s})"><g class="bloom"><path d="M0 0C-16-18-14-46 0-66 14-46 16-18 0 0z" fill="${fill}"/><path d="M0 0v-54" stroke="#fcf9ef" stroke-width="1.500" opacity=".5"/></g></g>`;

export const flowers = `<svg class="flowers" viewBox="0 0 200 170" aria-hidden="true">
  ${leaf(70, 80, 1, -72, '#73785b')}${leaf(80, 66, 0.9, -22, '#8b9072')}${leaf(120, 70, 1, 38, '#646931')}${leaf(132, 96, 1, 88, '#8b9072')}${leaf(84, 112, 0.8, -140, '#646931')}${leaf(116, 116, 0.8, 150, '#73785b')}
  ${gerbera(76, 88, 0.95, 0)}${gerbera(126, 76, 0.8, 20)}${gerbera(112, 122, 0.7, 40)}</svg>`;

// Gerbera grande de la entrada: 38 pétalos que se animan por separado (florecer con .petal, volar con .petal-fly)
const petals = (n, len, w, fill, off) => Array.from({ length: n }, (_, i) =>
  `<g transform="rotate(${off + (i * 360) / n})"><g class="petal-fly"><g class="petal"><path d="M0 0C${-w * 1.2} ${-len * 0.35} ${-w} ${-len} 0 ${-len} ${w} ${-len} ${w * 1.2} ${-len * 0.35} 0 0z" fill="${fill}"/></g></g></g>`).join('');
export const bigGerbera = `<svg viewBox="-100 -100 200 200" aria-hidden="true">
  ${petals(14, 94, 16, '#8f2233', 0)}${petals(14, 78, 13, '#b3334a', 13)}${petals(10, 50, 10, '#cf5a6b', 5)}
  <g class="core"><circle r="17" fill="#5a2a22"/><circle r="17" fill="none" stroke="#e2c078" stroke-width="3" stroke-dasharray="1.500 3" stroke-linecap="round"/><path transform="translate(0 .5) scale(.85)" d="M0 9C-14-1-9-12-3-10q3 1 3 4 0-3 3-4C9-12 14-1 0 9z" fill="#f7ded3"/></g></svg>`;
