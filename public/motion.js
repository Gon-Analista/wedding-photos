// Animaciones. Todo el contenido es visible sin ellas: si el teléfono pide menos movimiento, no hacen nada.
import { animate, createTimeline, stagger, svg } from './vendor/anime.js';
import cannon from './vendor/confetti.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

async function backdrop(hero) {
  const petals = document.createElement('div');
  petals.className = 'petals';
  for (let i = 0; i < 9; i++) {
    const p = document.createElement('i');
    p.style.setProperty('--x', `${4 + i * 11 + Math.random() * 5}%`);
    p.style.setProperty('--sway', `${Math.random() * 140 - 70}px`);
    p.style.setProperty('--turn', `${Math.random() * 500 - 250}deg`);
    p.style.setProperty('--delay', `${2 + Math.random() * 13}s`);
    petals.append(p);
  }
  hero.prepend(petals);
  try {
    hero.insertAdjacentHTML('afterbegin', await (await fetch('/lines.svg')).text());
  } catch { return; }
  const lines = hero.querySelector('svg');
  lines.classList.add('lines');
  lines.setAttribute('preserveAspectRatio', 'xMidYMid slice');
  if (!calm) animate(svg.createDrawable($$('path', lines)), { draw: ['0 0', '0 1'], duration: 2200, delay: stagger(45), ease: 'inOut(2)' });
}

// La placa aparece, se ata el lazo, se escriben los nombres, florecen las gerberas y se abre el sobre.
export function intro() {
  const hero = document.querySelector('.hero');
  backdrop(hero);
  if (calm) return;

  const [face, trim] = $$('.plaque > svg:first-child > path', hero);
  const flap = hero.querySelector('.env-flap');
  const origin = { transformBox: 'fill-box', transformOrigin: 'center' };
  const blooms = $$('.flowers .bloom', hero);
  blooms.forEach((b) => Object.assign(b.style, { transformOrigin: '0 0' }));
  Object.assign(face.style, origin);
  flap.style.zIndex = 5; // cerrada, tapa el frente

  createTimeline({ defaults: { ease: 'out(3)' } })
    .add(face, { scale: [0.6, 1], opacity: [0, 1], duration: 700, ease: 'outBack(1.6)' }, 0)
    .add(svg.createDrawable(trim), { draw: ['0 0', '0 1'], duration: 1100, ease: 'inOut(2)' }, 250)
    .add(svg.createDrawable($$('.bow path', hero)), { draw: ['0 0', '0 1'], duration: 800, delay: stagger(130), ease: 'inOut(2)' }, 450)
    .add($$('.plaque .letter', hero), { opacity: [0, 1], translateY: ['.5em', 0], rotate: [-14, 0], duration: 550, delay: stagger(45), ease: 'outBack(2)' }, 600)
    .add(blooms, { scale: [0, 1], rotate: [-70, 0], duration: 900, delay: stagger(70), ease: 'outBack(1.5)' }, 900)
    .add('.hello', { opacity: [0, 1], scale: [0.7, 1], duration: 600, ease: 'outBack(1.8)' }, 1000)
    .add('.hero-text', { opacity: [0, 1], translateY: [10, 0], duration: 500 }, 1100)
    .add('.envelope-btn', { opacity: [0, 1], translateY: [40, 0], duration: 700 }, 300)
    .add('.env-wax, .env-seal', { scale: [1, 1.14, 1], duration: 420, ease: 'inOut(2)' }, 1100)
    .add(flap, { scaleY: [-1, 0], duration: 260, ease: 'in(2)', onComplete: () => { flap.style.zIndex = ''; } }, 1450)
    .add(flap, { scaleY: [0, 1], duration: 380, ease: 'outBack(1.4)' }, 1710)
    .add('.env-slot', { translateY: ['55%', '0%'], opacity: [0, 1], duration: 900, ease: 'outBack(1.2)' }, 1800);

  // Vaivén suave y continuo
  animate($$('.flowers', hero), { rotate: [-2.5, 2.5], duration: 3600, alternate: true, loop: true, ease: 'inOut(2)', delay: 2200 });
  animate($$('.plaque', hero), { rotate: [-0.7, 0.7], duration: 4200, alternate: true, loop: true, ease: 'inOut(2)', delay: 2200 });
}

// Lo que entra en pantalla sube con un pequeño resorte; los dibujos se trazan solos.
const seen = calm ? null : new IntersectionObserver((entries) => {
  entries.filter((e) => e.isIntersecting).forEach(({ target }, i) => {
    seen.unobserve(target);
    target.style.opacity = '';
    animate(target, { opacity: [0, 1], translateY: [36, 0], scale: [0.94, 1], duration: 650, delay: i * 70, ease: 'outBack(1.3)' });
    const strokes = $$('.line path, .line circle, .line ellipse', target);
    if (strokes.length) animate(svg.createDrawable(strokes), { draw: ['0 0', '0 1'], duration: 900, delay: stagger(50, { start: 200 + i * 90 }), ease: 'inOut(2)' });
  });
}, { rootMargin: '0px 0px -4% 0px' });

export function reveal(el) {
  if (!seen) return;
  el.style.opacity = 0;
  seen.observe(el);
}

// Pétalos y corazones que salen del botón cuando las fotos ya están en el álbum
const confetti = calm ? null : cannon.create(null, { useWorker: false, resize: true });
const petal = calm ? null : cannon.shapeFromPath({ path: 'M0 10C0 3 6 0 10 0c1 6-3 11-10 10z' });
const heart = calm ? null : cannon.shapeFromPath({ path: 'M10 18C-4 8 1 0 6 1q3 1 4 4 1-3 4-4c5-1 10 7-4 17z' });
export function celebrate(from) {
  if (calm) return;
  const box = from.getBoundingClientRect();
  const y = box.top / innerHeight;
  const common = { shapes: [petal, petal, heart], colors: ['#d93349', '#e08e79', '#d93672', '#73785b', '#e2c078'], gravity: 0.75, ticks: 260, scalar: 1.3, zIndex: 5 };
  confetti({ ...common, particleCount: 45, angle: 65, spread: 60, startVelocity: 48, origin: { x: 0.1, y } });
  confetti({ ...common, particleCount: 45, angle: 115, spread: 60, startVelocity: 48, origin: { x: 0.9, y } });
}

// Lluvia de pétalos y corazones para un reto cumplido, dibujada dentro de `root`
export function shower(root, all) {
  if (calm) return;
  const canvas = document.createElement('canvas');
  root.append(canvas);
  const fire = cannon.create(canvas, { useWorker: false, resize: true });
  const common = { shapes: [petal, heart, 'circle'], colors: ['#d93349', '#e08e79', '#d93672', '#e2c078', '#b9bf98', '#fffdf6'], ticks: 300, scalar: 1.4 };
  fire({ ...common, particleCount: 90, spread: 360, startVelocity: 34, gravity: 0.6, origin: { x: 0.5, y: 0.42 } });
  for (let i = 1; i <= (all ? 7 : 1); i++) {
    setTimeout(() => {
      if (!root.isConnected) return;
      fire({ ...common, particleCount: 36, angle: 60, spread: 65, startVelocity: 52, gravity: 0.8, origin: { x: 0, y: 0.8 } });
      fire({ ...common, particleCount: 36, angle: 120, spread: 65, startVelocity: 52, gravity: 0.8, origin: { x: 1, y: 0.8 } });
    }, i * 550);
  }
}

// Escribe un texto letra por letra, sin partir palabras
export function write(el, text) {
  if (calm) { el.textContent = text; return; }
  el.setAttribute('aria-label', text);
  el.replaceChildren(...text.split(' ').flatMap((w, i) => {
    const word = Object.assign(document.createElement('span'), { className: 'word', ariaHidden: 'true' });
    word.append(...[...w].map((c) => Object.assign(document.createElement('i'), { textContent: c })));
    return i ? [' ', word] : [word];
  }));
  animate($$('.word i', el), { opacity: [0, 1], translateY: ['.45em', 0], rotate: [-16, 0], duration: 460, delay: stagger(38), ease: 'outBack(2)' });
}

// La foto crece desde su lugar en la cuadrícula
export function zoomIn(img, tile) {
  if (calm) return;
  const r = tile.getBoundingClientRect();
  animate(img, {
    translateX: [r.left + r.width / 2 - innerWidth / 2, 0],
    translateY: [r.top + r.height / 2 - innerHeight / 2, 0],
    scale: [Math.max(0.2, r.width / innerWidth), 1],
    opacity: [0.3, 1],
    duration: 420,
    ease: 'out(4)',
  });
}

// Latido corto al dar un corazón o publicar un mensaje
export function beat(el) {
  if (calm) return;
  animate(el, { scale: [1, 1.12, 1], duration: 420, ease: 'inOut(2)' });
}

// La primera vez que se ve una tira deslizable, se asoma lo que sigue y vuelve
export function nudge(strip) {
  if (calm) return;
  const io = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting || strip.scrollWidth - strip.clientWidth < 40) return;
    io.disconnect();
    if (strip.scrollLeft > 0) return;
    strip.style.scrollSnapType = 'none';
    const back = () => { strip.style.scrollSnapType = ''; };
    const move = animate(strip, { scrollLeft: [0, 90, 0], duration: 1500, delay: 900, ease: 'inOut(3)', onComplete: back });
    // Si la persona la toca, manda ella
    for (const t of ['pointerdown', 'wheel', 'touchstart']) strip.parentElement.addEventListener(t, () => { move.pause(); back(); }, { once: true, passive: true });
  }, { threshold: 0.7 });
  io.observe(strip);
}
