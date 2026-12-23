// Tarjeta para escribir el nombre: se despliega bajo la flor, reacciona a cada letra y al final saluda.
// La usan la entrada (obligatoria) y el cambio de nombre desde el álbum.
import { animate, stagger } from './vendor/anime.js';
import { wait } from './api.js';
import { bigGerbera } from './drawings.js';
import { write } from './motion.js';
import { chime } from './sound.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const el = (tag, cls, text = '') => Object.assign(document.createElement(tag), { className: cls, textContent: text });
const tidy = (v) => v.replace(/\s+/g, ' ').trim();
const valid = (v) => /\p{L}/u.test(v);

// Con el teclado abierto, la tarjeta se centra en lo que queda a la vista.
function followKeyboard(view) {
  const vv = window.visualViewport;
  if (!vv) return () => {};
  const fit = () => { view.style.height = `${vv.height}px`; view.style.top = `${vv.offsetTop}px`; };
  fit();
  vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit);
  return () => { vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit); };
}

// Devuelve una promesa con el nombre, o null si se canceló.
export function nameCard(view, flower, { title, hint, action, value = '', hello, cancel }) {
  const before = flower.getBoundingClientRect();
  view.classList.add('name-view');
  const release = followKeyboard(view);

  const form = el('form', 'name-card');
  form.noValidate = true;
  const heading = el('h2', 'name-title'), words = el('span', '', title);
  heading.append(words);
  const line = el('span', 'name-line');
  const input = Object.assign(el('input', ''), { value, maxLength: 40, autocomplete: 'name', autocapitalize: 'words', spellcheck: false, enterKeyHint: 'go', placeholder: 'Nombre y apellido' });
  input.setAttribute('aria-label', 'Tu nombre');
  line.append(input);
  const help = el('p', 'name-hint', hint);
  help.setAttribute('role', 'status');
  const go = el('button', 'btn', action);
  form.append(heading, line, help, go);
  const back = cancel && Object.assign(el('button', 'link', 'Cancelar'), { type: 'button' });
  if (back) form.append(back);
  view.append(form);

  const ready = () => go.classList.toggle('quiet', !valid(input.value));
  ready();

  if (!calm) {
    // La flor viaja desde donde estaba hasta quedar prendida en la tarjeta
    const after = flower.getBoundingClientRect();
    if (before.width) animate(flower, {
      translateX: [before.left + before.width / 2 - after.left - after.width / 2, 0],
      translateY: [before.top + before.height / 2 - after.top - after.height / 2, 0],
      scale: [before.width / after.width, 1], duration: 750, ease: 'inOut(3)',
    });
    const start = before.width ? 380 : 120;
    animate(form, { rotateX: [-95, 0], opacity: [0, 1], duration: 700, delay: start, ease: 'outBack(1.4)' });
    animate([...form.children], { opacity: [0, 1], translateY: [18, 0], duration: 480, delay: stagger(80, { start: start + 260 }), ease: 'out(3)' });
  }
  // En el teléfono el teclado taparía la animación: se abre al tocar
  if (matchMedia('(pointer: fine)').matches) input.focus({ preventScroll: true });

  // Cada letra hace latir la flor y suelta un pétalo
  let size = value.length;
  input.oninput = () => {
    ready();
    if (help.classList.contains('error')) { help.classList.remove('error'); help.textContent = hint; }
    const grew = input.value.length > size;
    size = input.value.length;
    if (calm || !grew) return;
    animate(flower, { scale: [1, 1.09, 1], duration: 320, ease: 'out(2)' });
    if (view.querySelectorAll('.name-petal').length > 12) return;
    const petal = el('i', 'name-petal');
    const from = flower.getBoundingClientRect(), box = view.getBoundingClientRect();
    petal.style.left = `${from.left - box.left + from.width * (0.2 + Math.random() * 0.6)}px`;
    petal.style.top = `${from.top - box.top + from.height * 0.6}px`;
    view.append(petal);
    const side = (Math.random() < 0.5 ? -1 : 1) * (90 + Math.random() * 90);
    animate(petal, {
      translateX: [0, side * 0.8, side], translateY: [0, 60, 300 + Math.random() * 120], rotate: [0, side * 3],
      opacity: [1, 1, 0], duration: 1500 + Math.random() * 600, ease: 'inOut(1.5)', onComplete: () => petal.remove(),
    });
  };

  return new Promise((done) => {
    let closed = false;
    const end = (name) => { if (!closed) { closed = true; release(); done(name); } };
    if (back) { back.onclick = () => end(null); cancel(() => end(null)); }
    form.onsubmit = async (e) => {
      e.preventDefault();
      const name = tidy(input.value);
      if (!valid(name)) {
        help.textContent = 'Escribe tu nombre para seguir.';
        help.classList.add('error');
        if (!calm) animate(form, { translateX: [0, -9, 8, -5, 3, 0], duration: 420, ease: 'linear' });
        input.focus();
        return;
      }
      if (closed || form.inert) return;
      form.inert = true;
      input.blur();
      chime();
      form.classList.add('signed');
      heading.classList.toggle('long', name.length > 16);
      write(words, hello(name));
      if (!calm) animate(flower, { rotate: [0, 360], scale: [1, 1.25, 1], duration: 1100, ease: 'inOut(2)' });
      await wait(1500);
      end(name);
    };
  });
}

// Ventana para cambiar el nombre desde el álbum
export async function rename(value) {
  const dialog = el('dialog', 'rename');
  dialog.setAttribute('aria-label', 'Cambiar tu nombre');
  const view = el('div', ''), flower = el('div', 'name-flower');
  flower.innerHTML = bigGerbera;
  view.append(flower);
  dialog.append(view);
  document.body.append(dialog);
  flower.style.display = 'none'; // sin posición previa: florece en su lugar
  dialog.showModal();
  const asked = nameCard(view, flower, {
    title: 'Tu nombre', hint: 'También cambia en las fotos que ya subiste.', action: 'Guardar', value,
    hello: (name) => `¡Listo, ${name}!`,
    cancel: (close) => {
      dialog.oncancel = (e) => { e.preventDefault(); close(); };
      dialog.onclick = (e) => { if (e.target === dialog || e.target === view) close(); };
    },
  });
  flower.style.display = '';
  if (!calm) animate(flower.querySelectorAll('.petal'), { scale: [0, 1], duration: 500, delay: stagger(14), ease: 'outBack(1.8)' });
  const name = await asked;
  if (!calm) { animate(dialog, { opacity: 0, duration: 220, ease: 'linear' }); await wait(220); }
  dialog.close(); dialog.remove();
  return name;
}
