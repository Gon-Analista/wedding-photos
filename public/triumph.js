// Celebración al cumplir un reto: cae el sello sobre su tarjeta, con confeti y música.
import { createTimeline, stagger } from './vendor/anime.js';
import { drawings } from './drawings.js';
import { MISSIONS, missionText } from './missions.js';
import { fanfare } from './sound.js';
import { shower } from './motion.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const el = (tag, cls, text = '') => Object.assign(document.createElement(tag), { className: cls, textContent: text });
const queue = [];
let showing = false;

export function triumph(key, done, name) {
  queue.push([key, done, name]);
  if (!showing) next();
}

function next() {
  const item = queue.shift();
  showing = !!item;
  if (item) show(...item);
}

function show(key, done, name) {
  const all = done.size === MISSIONS.length;
  const root = el('div', 'triumph');
  root.setAttribute('role', 'status');
  const card = el('div', 'triumph-card');
  const art = el('span', 'triumph-art');
  art.innerHTML = drawings[key];
  const seal = el('span', 'triumph-seal');
  art.append(seal);
  const title = el('p', 'triumph-title', all ? '¡Todos los retos!' : '¡Reto cumplido!');
  const what = el('p', 'triumph-what', missionText(key));
  const dots = el('span', 'triumph-dots');
  dots.append(...MISSIONS.map(([k]) => el('i', done.has(k) ? (k === key ? 'on last' : 'on') : '')));
  const left = MISSIONS.length - done.size;
  const more = el('p', 'triumph-more', all
    ? `${name ? `${name}, eres` : 'Eres'} leyenda de esta boda. Los novios verán que los completaste.`
    : left === 1 ? '¡Solo te falta uno!' : `Llevas ${done.size} de ${MISSIONS.length}. ¿Cuál sigue?`);
  card.append(art, title, what, dots, more);
  root.append(card);
  (document.querySelector('dialog[open]') || document.body).append(root); // dentro del visor, o quedaría tapada

  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    root.classList.add('out');
    setTimeout(() => { root.remove(); next(); }, calm ? 0 : 350);
  };
  root.onclick = close;
  setTimeout(close, all ? 7000 : 4200);
  fanfare(all);
  if (calm) return;

  createTimeline({ defaults: { ease: 'out(3)' } })
    .add(card, { scale: [0.5, 1], rotate: [-8, 0], opacity: [0, 1], duration: 480, ease: 'outBack(1.7)' }, 0)
    .add(seal, { scale: [4, 1], rotate: [50, -10], opacity: [0, 1], duration: 300, ease: 'in(3)' }, 150)
    .add(card, { scale: [1, 0.95, 1.02, 1], duration: 340 }, 440)
    .add(title, { scale: [0.7, 1], opacity: [0, 1], duration: 500, ease: 'outBack(2)' }, 480)
    .add([what, more], { opacity: [0, 1], translateY: [12, 0], duration: 400, delay: stagger(120) }, 620)
    .add(dots.children, { scale: [0, 1], duration: 380, delay: stagger(45), ease: 'outBack(2.5)' }, 700);
  setTimeout(() => shower(root, all), 450);
}
