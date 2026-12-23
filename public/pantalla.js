// Pantalla para el proyector: pasa las fotos solas y las nuevas se adelantan a la fila.
import { api, enter, retrying, getPhoto, wait } from './api.js';
import { plaque } from './decor.js';
import { drawings, flowers } from './drawings.js';
import { prettyQR } from './qr.js';
import { missionText } from './missions.js';
import { celebrate } from './motion.js';

const $ = (id) => document.getElementById(id);
const HOLD = 8000, HOLD_BUSY = 5000; // con muchas fotos nuevas en fila va más rápido
const POLL = 15000, WISH_EVERY = 5;

const photos = new Map();
let fresh = [];   // recién llegadas, en orden
let bag = [];     // el resto, barajadas; al vaciarse se vuelve a barajar
let wishes = [], wishAt = 0;
let newest = 0, since = 0, total = 0, showing = null, skip = () => {};

async function start() {
  let me;
  try { me = await retrying(enter, 6); } catch (e) {
    $('gate-text').textContent = e.status === 401
      ? 'Abre la pantalla desde el panel de los novios.'
      : 'No hay conexión con el álbum. Revisa el internet y recarga la página.';
    $('gate').hidden = false;
    return;
  }
  history.replaceState(null, '', location.pathname); // la clave no se proyecta en la barra
  $('couple').append(plaque(me.couple));
  $('couple').firstChild.insertAdjacentHTML('beforeend', flowers);
  $('qr').innerHTML = prettyQR(me.guestUrl);
  $('screen').insertAdjacentHTML('afterbegin', flowers);
  $('screen').hidden = false;
  stayAwake();
  await Promise.all([loadAll(), loadWishes()]);
  setInterval(poll, POLL);
  setInterval(loadWishes, POLL * 4);
  loop();
}

/* ---------- Datos ---------- */
function apply(r) {
  total = r.total;
  since = Math.max(0, r.now - 5000);
  $('count').textContent = total ? `${total.toLocaleString('es')} ${total === 1 ? 'foto' : 'fotos'} en el álbum` : '';
}

async function loadAll() {
  let r, before = null;
  do {
    // Sin conexión al empezar se insiste: nadie estará mirando la computadora.
    try { r = await api('/api/photos' + (before ? `?before=${before}` : '')); } catch { await wait(5000); r = { more: true }; continue; }
    if (before === null) { apply(r); newest = r.photos[0]?.id ?? 0; }
    r.photos.forEach((p) => photos.set(p.id, p));
    before = r.photos.at(-1)?.id ?? before;
  } while (r.more);
}

async function loadWishes() {
  try { wishes = (await api('/api/wishes')).wishes; } catch { /* se queda con los que ya tiene */ }
}

let polling = false;
async function poll() {
  if (polling) return;
  polling = true;
  try {
    let r;
    do {
      r = await api(`/api/photos?after=${newest}&since=${since}`);
      apply(r);
      for (const p of r.photos) if (!photos.has(p.id)) { photos.set(p.id, p); fresh.push(p.id); }
      newest = r.photos.at(-1)?.id ?? newest;
      r.restored.forEach((p) => photos.set(p.id, p));
      for (const id of r.deleted) {
        photos.delete(id);
        if (showing === id) skip(); // lo que borran los novios sale de la pantalla enseguida
      }
    } while (r.more);
    if (fresh.length && showing === 'welcome') skip();
  } catch { /* sin conexión sigue con lo que ya tiene */ }
  polling = false;
}

/* ---------- Diapositivas ---------- */
let turn = 0;
function next() {
  while (fresh.length) {
    const id = fresh.shift();
    if (photos.has(id)) return { photo: photos.get(id), isNew: true };
  }
  if (wishes.length && (++turn % WISH_EVERY === 0 || !photos.size)) return { wish: wishes[wishAt++ % wishes.length] };
  if (!photos.size) return { welcome: true };
  for (;;) {
    if (!bag.length) {
      bag = [...photos.keys()];
      for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; }
      if (bag.length > 1 && bag.at(-1) === showing) bag.reverse();
    }
    const id = bag.pop();
    if (photos.has(id)) return { photo: photos.get(id) };
  }
}

const el = (tag, cls, text = '') => Object.assign(document.createElement(tag), { className: cls, textContent: text });

async function photoSlide(p, isNew) {
  const url = URL.createObjectURL(await getPhoto(p.id));
  const slide = el('figure', 'slide slide-photo');
  const img = el('img', '');
  img.src = url;
  img.alt = '';
  slide.done = () => URL.revokeObjectURL(url);
  try { await img.decode(); } catch (e) { slide.done(); throw e; }
  slide.style.setProperty('--r', (p.w / p.h).toFixed(4));
  slide.style.setProperty('--tilt', `${(Math.random() * 2.4 - 1.2).toFixed(2)}deg`);
  const challenge = missionText(p.mission), by = p.name ? `de ${p.name}` : '';
  const words = [challenge || (isNew ? 'Recién llegada' : ''), by].filter(Boolean).join(', ');
  const caption = words.charAt(0).toUpperCase() + words.slice(1);
  slide.append(img, el('figcaption', isNew ? 'new' : '', caption));
  return slide;
}

function wishSlide(w) {
  const slide = el('div', 'slide slide-wish');
  const box = el('div', 'slide-paper');
  // Menos letra cuanto más largo el mensaje, para que siempre quepa entero
  box.style.setProperty('--size', w.text.length > 260 ? 0.62 : w.text.length > 120 ? 0.8 : 1.15);
  box.innerHTML = drawings.libro;
  box.append(el('p', 'wish-text', w.text));
  if (w.name) box.append(el('p', 'wish-name', w.name));
  slide.append(box);
  return slide;
}

function welcomeSlide() {
  const slide = el('div', 'slide slide-wish');
  const box = el('div', 'slide-paper');
  box.innerHTML = drawings.selfie;
  box.append(el('p', 'wish-name', 'Aquí van a salir tus fotos'), el('p', 'wish-text', 'Escanea el código y sube la primera.'));
  slide.append(box);
  return slide;
}

let live = null;
function swap(slide) {
  const old = live;
  live = slide;
  $('stage').append(slide);
  if (!old) return;
  old.classList.add('out');
  setTimeout(() => { old.remove(); old.done?.(); }, 1000);
}

async function loop() {
  for (;;) {
    const item = next();
    const key = item.photo?.id ?? (item.wish ? 'wish' : 'welcome');
    if (key === 'welcome' && showing === 'welcome') { await hold(HOLD); continue; }
    try {
      const slide = item.photo ? await photoSlide(item.photo, item.isNew) : item.wish ? wishSlide(item.wish) : welcomeSlide();
      if (item.photo && !photos.has(item.photo.id)) { slide.done(); continue; } // la borraron mientras cargaba
      showing = key;
      swap(slide);
      if (item.isNew) celebrate($('qr'));
    } catch (e) {
      if (e.status === 404) photos.delete(item.photo.id);
      else if (item.isNew) fresh.unshift(item.photo.id);
      await wait(3000); // sin conexión se queda la foto actual
      continue;
    }
    await hold(fresh.length > 5 ? HOLD_BUSY : HOLD);
  }
}

const hold = (ms) => new Promise((done) => { const t = setTimeout(done, ms); skip = () => { clearTimeout(t); done(); }; });

/* ---------- Proyector ---------- */
// Evita que la computadora apague la pantalla; el permiso se pierde al cambiar de pestaña.
async function stayAwake() { try { await navigator.wakeLock?.request('screen'); } catch {} }
document.addEventListener('visibilitychange', () => { if (!document.hidden) stayAwake(); });

$('full').hidden = !document.documentElement.requestFullscreen;
$('full').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {});
document.addEventListener('fullscreenchange', () => { $('full').textContent = document.fullscreenElement ? 'Salir de pantalla completa' : 'Pantalla completa'; });
let idle;
function wake() {
  document.body.classList.remove('idle');
  clearTimeout(idle);
  idle = setTimeout(() => document.body.classList.add('idle'), 4000);
}
['pointermove', 'pointerdown', 'keydown'].forEach((t) => addEventListener(t, wake));
wake();

start();
