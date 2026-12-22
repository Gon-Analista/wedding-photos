// Entrada: una gerbera florece pétalo a pétalo mientras "se prepara la fiesta" y después se abre hacia el álbum.
// Los datos se piden mientras tanto, así que solo se espera de verdad si la conexión es lenta.
import { animate, stagger } from './vendor/anime.js';
import { bigGerbera } from './drawings.js';
import { wait } from './api.js';

const PHRASES = ['Enfriando las copas…', 'Puliendo la pista de baile…', 'Reservándote un lugar…'];
const FULL = 3300, SHORT = 1100, REMEMBER = 6 * 3600e3;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// Completa la primera vez; breve si ya entró hace poco, para no hacer esperar a quien vuelve durante la fiesta.
function duration() {
  try {
    const last = Number(localStorage.getItem('intro')) || 0;
    localStorage.setItem('intro', Date.now());
    return Date.now() - last < REMEMBER ? SHORT : FULL;
  } catch { return FULL; }
}

export function startLoader(root) {
  if (calm) { root.remove(); return { ready: Promise.resolve(), open() {}, cancel() {} }; }
  const ms = duration();
  const flower = root.querySelector('.loader-flower');
  const text = root.querySelector('.loader-text');
  flower.innerHTML = bigGerbera;
  const spin = animate(flower.firstElementChild, { rotate: [-50, 40], duration: ms * 2.2, ease: 'out(2)' });
  // Los pétalos son la barra de progreso
  animate(flower.querySelectorAll('.petal'), { scale: [0, 1], duration: 620, delay: stagger((ms - 500) / 38), ease: 'outBack(1.8)' });

  let over = false;
  const say = (t) => {
    text.textContent = t;
    animate(text, { opacity: [0, 1], translateY: [14, 0], duration: 380, ease: 'out(3)' });
  };
  const list = ms === FULL ? PHRASES : ['Qué bueno verte otra vez'];
  say(list[0]);
  list.slice(1).forEach((t, i) => setTimeout(() => { if (!over) say(t); }, (ms / list.length) * (i + 1)));

  // Un toque o una tecla la saltan
  const skipped = new Promise((done) => {
    root.addEventListener('click', done, { once: true });
    addEventListener('keydown', done, { once: true });
  });
  return {
    ready: Promise.race([wait(ms), skipped]),
    cancel() { over = true; spin.pause(); root.remove(); },
    // Los pétalos salen volando y dos capas se abren en círculo
    open() {
      over = true;
      const reach = Math.hypot(innerWidth, innerHeight) / 2 + 60;
      animate(text, { opacity: 0, duration: 250 });
      animate(root.querySelector('.loader-skip'), { opacity: 0, duration: 200 });
      animate(flower.querySelectorAll('.petal-fly'), { translateY: -reach / 1.6, opacity: [1, 1, 0], duration: 950, delay: stagger(6, { from: 'center' }), ease: 'in(2)' });
      animate(flower.querySelector('.core'), { scale: [1, 1.3, 0], duration: 600, ease: 'inOut(2)' });
      root.style.pointerEvents = 'none';
      root.querySelectorAll('.loader-layer').forEach((layer, i, all) => {
        const hole = { r: 0 };
        const front = i === all.length - 1;
        animate(hole, {
          r: reach, duration: 900, delay: front ? 260 : 420, ease: 'inOut(3)',
          onUpdate: () => layer.style.setProperty('--hole', `${hole.r}px`),
          onComplete: () => { layer.remove(); if (!front) root.remove(); },
        });
      });
    },
  };
}
