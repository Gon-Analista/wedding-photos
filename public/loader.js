// Entrada: una gerbera florece pétalo a pétalo mientras "se prepara la fiesta" y después se abre hacia el álbum.
// Los datos se piden mientras tanto, así que solo se espera de verdad si la conexión es lenta.
import { animate, stagger } from './vendor/anime.js';
import { bigGerbera } from './drawings.js';
import { wait } from './api.js';

const PHRASES = ['Enfriando las copas…', 'Puliendo la pista de baile…', 'Reservándote un lugar…'];
const TIME = 3300;
// Si el equipo pide menos movimiento, los pétalos y las frases solo aparecen y se desvanecen, sin moverse.
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

export function startLoader(root) {
  const flower = root.querySelector('.loader-flower');
  const text = root.querySelector('.loader-text');
  flower.innerHTML = bigGerbera;
  const petals = flower.querySelectorAll('.petal');
  const delay = stagger((TIME - 500) / petals.length);
  // Los pétalos son la barra de progreso
  animate(petals, calm ? { opacity: [0, 1], duration: 400, delay, ease: 'linear' } : { scale: [0, 1], duration: 620, delay, ease: 'outBack(1.8)' });
  const spin = calm ? null : animate(flower.firstElementChild, { rotate: [-50, 40], duration: TIME * 2.2, ease: 'out(2)' });

  let over = false;
  const say = (t) => {
    text.textContent = t;
    animate(text, { opacity: [0, 1], ...(calm ? {} : { translateY: [14, 0] }), duration: 380, ease: 'out(3)' });
  };
  say(PHRASES[0]);
  PHRASES.slice(1).forEach((t, i) => setTimeout(() => { if (!over) say(t); }, (TIME / PHRASES.length) * (i + 1)));

  // Un toque o una tecla la saltan
  const skipped = new Promise((done) => {
    root.addEventListener('click', done, { once: true });
    addEventListener('keydown', done, { once: true });
  });
  // Con la flor ya abierta, pregunta el nombre. Devuelve lo que escriba, o '' si prefiere no decirlo.
  function ask() {
    over = true;
    const form = root.querySelector('.loader-form'), input = form.querySelector('input');
    root.classList.add('asking');
    say('¿Cómo te llamas?');
    form.hidden = false;
    if (!calm) animate(form, { opacity: [0, 1], translateY: [24, 0], duration: 500, ease: 'out(3)' });
    if (matchMedia('(pointer: fine)').matches) input.focus({ preventScroll: true }); // en el teléfono taparía todo con el teclado
    return new Promise((done) => {
      const finish = async (name) => {
        input.blur();
        form.inert = true;
        if (name) {
          say(`¡Hola, ${name}!`);
          animate(form, { opacity: 0, duration: 200 });
          await wait(1100);
        }
        done(name);
      };
      form.onsubmit = (e) => {
        e.preventDefault();
        const name = input.value.trim();
        if (name) finish(name); else input.focus();
      };
      form.querySelector('.link').onclick = () => finish('');
    });
  }

  return {
    ask,
    ready: Promise.race([wait(TIME), skipped]),
    cancel() { over = true; spin?.pause(); root.remove(); },
    // Los pétalos salen volando y dos capas se abren en círculo
    open() {
      over = true;
      const form = root.querySelector('.loader-form');
      if (!form.hidden) animate(form, { opacity: 0, duration: 200 });
      root.style.pointerEvents = 'none';
      if (calm) { animate(root, { opacity: 0, duration: 500, ease: 'linear', onComplete: () => root.remove() }); return; }
      const reach = Math.hypot(innerWidth, innerHeight) / 2 + 60;
      animate(text, { opacity: 0, duration: 250 });
      animate(root.querySelector('.loader-skip'), { opacity: 0, duration: 200 });
      animate(flower.querySelectorAll('.petal-fly'), { translateY: -reach / 1.6, opacity: [1, 1, 0], duration: 950, delay: stagger(6, { from: 'center' }), ease: 'in(2)' });
      animate(flower.querySelector('.core'), { scale: [1, 1.3, 0], duration: 600, ease: 'inOut(2)' });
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
