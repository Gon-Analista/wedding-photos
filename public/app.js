import { api, enter, retrying, getPhoto, ApiError } from './api.js';
import { plaque, envelope } from './decor.js';
import { drawings, flowers } from './drawings.js';
import { intro, reveal, celebrate, zoomIn } from './motion.js';

const $ = (id) => document.getElementById(id);
const MAX_SIDE = 4096, THUMB_SIDE = 480, POLL = 30000;
const plural = (n, one, many) => `${n.toLocaleString('es')} ${n === 1 ? one : many}`;

let admin = false, newest = 0, oldest = null, since = 0, more = true, loading = false, total = 0;
const photos = new Map(); // id → { ...foto, li }
let pending = [];         // fotos nuevas que esperan a que el invitado vuelva arriba

/* ---------- Entrada ---------- */
async function start() {
  try {
    const me = await enter();
    admin = me.admin;
    $('couple').append(plaque(me.couple));
    $('couple').firstChild.insertAdjacentHTML('beforeend', flowers);
    document.querySelector('.hero').insertAdjacentHTML('beforeend', flowers + flowers);
    env = envelope('', me.couple);
    $('envelope').append(env.root);
    document.title = `Fotos de ${me.couple}`;
    $('admin-link').hidden = !admin;
    if (/^https:\/\/open\.spotify\.com\//.test(me.playlist || '')) {
      $('playlist-art').innerHTML = drawings.disco;
      $('playlist').href = me.playlist;
      $('playlist').hidden = false;
      reveal($('playlist'));
    }
    $('gate').hidden = true;
    $('album').hidden = false;
    peek();
    intro();
    loadMore();
  } catch (e) {
    const denied = e.status === 401;
    $('gate-text').textContent = denied
      ? 'Para entrar, escanea el código QR que está en tu mesa.'
      : 'No hay conexión con el álbum. Revisa tu internet y vuelve a intentarlo.';
    $('gate-retry').hidden = denied;
    $('gate').hidden = false;
  }
}
$('gate-retry').onclick = () => location.reload();
addEventListener('hashchange', () => location.reload());

/* ---------- Galería ---------- */
function addPhoto(p, first) {
  if (photos.has(p.id)) return;
  const li = document.createElement('li');
  // Cada fila respeta la proporción de sus fotos; las panorámicas extremas se recortan.
  li.style.setProperty('--r', Math.min(3, Math.max(0.45, p.w / p.h)).toFixed(3));
  const btn = document.createElement('button');
  const img = document.createElement('img');
  img.loading = 'lazy'; img.decoding = 'async';
  img.alt = p.name ? `Foto de ${p.name}` : 'Foto';
  img.onload = () => btn.classList.add('ready');
  img.src = p.thumb;
  btn.append(img); btn.onclick = () => openViewer(p.id);
  li.append(btn);
  photos.set(p.id, { ...p, li });
  first ? $('grid').prepend(li) : $('grid').append(li);
  reveal(li);
}

function dropPhoto(id) {
  pending = pending.filter((p) => p.id !== id);
  const p = photos.get(id);
  if (!p) return;
  if (current === id) $('viewer').close();
  p.li.remove(); photos.delete(id);
}

let env;
const pick = () => $('files').click();
$('envelope').onclick = pick;
$('see').onclick = () => {
  if (pending.length) showPending();
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  $('photos').scrollIntoView({ behavior: calm ? 'auto' : 'smooth' });
};

/* ---------- Retos ---------- */
const MISSIONS = [
  ['brindis', 'Un brindis con tu mesa'], ['pista', 'El mejor paso de baile'],
  ['selfie', 'Una selfie con los novios'], ['beso', 'Un beso robado'],
  ['gala', 'El más elegante'], ['torta', 'El corte de la torta'],
  ['ramo', 'Quién atrapa el ramo'], ['anillos', 'Los anillos de cerca'],
];
const missionCards = new Map();
const missionOf = new WeakMap(); // archivo → reto con el que se eligió
let mission = null;
const doneMissions = new Set((() => { try { return JSON.parse(localStorage.getItem('missions')) || []; } catch { return []; } })());

function paintMissions() {
  for (const [key, { li, state }] of missionCards) {
    li.classList.toggle('done', doneMissions.has(key));
    state.textContent = doneMissions.has(key) ? ' (cumplido)' : '';
  }
  const n = doneMissions.size;
  $('missions-text').textContent = n === 0 ? 'Toca uno y sube tu foto.'
    : n < MISSIONS.length ? `Llevas ${n} de ${MISSIONS.length}.` : '¡Los cumpliste todos! Gracias por tantas fotos.';
}

function completeMission(key) {
  if (!key || doneMissions.has(key)) return;
  doneMissions.add(key);
  try { localStorage.setItem('missions', JSON.stringify([...doneMissions])); } catch {}
  paintMissions();
}

$('missions-list').append(...MISSIONS.map(([key, text]) => {
  const li = document.createElement('li');
  const btn = document.createElement('button');
  btn.innerHTML = drawings[key];
  const state = Object.assign(document.createElement('span'), { className: 'sr-only' });
  btn.append(Object.assign(document.createElement('span'), { className: 'mission-text', textContent: text }), state);
  // El clic en el selector borra el reto anterior, así que se anota después.
  btn.onclick = () => { pick(); mission = key; };
  li.append(btn);
  missionCards.set(key, { li, state });
  return li;
}));
$('files').addEventListener('click', () => { mission = null; });
paintMissions();
[...$('missions-list').children].forEach(reveal);

// Las tres fotos más recientes se asoman del sobre; si faltan, las reemplaza un dibujo.
let peeking = null;
function peek() {
  const top = order().slice(0, 3);
  if (peeking && top.join() === peeking.join()) return;
  env.slot.replaceChildren(...['selfie', 'brindis', 'ramo'].map((key, i) => {
    const card = document.createElement('span');
    card.className = 'peek';
    if (peeking && top[i] && !peeking.includes(top[i])) card.classList.add('rise');
    if (top[i]) {
      const img = document.createElement('img');
      const p = photos.get(top[i]);
      card.style.setProperty('--r', (p.w / p.h).toFixed(3));
      img.src = p.thumb; img.alt = '';
      card.append(img);
    } else card.innerHTML = drawings[key];
    return card;
  }));
  peeking = top;
}

function refresh() {
  peek();
  $('see').textContent = total ? `Ver ${plural(total, 'foto', 'fotos')}` : 'Ver fotos';
  $('toast').hidden = more || photos.size === 0;
  $('count').textContent = plural(total, 'foto', 'fotos');
  $('empty').hidden = total > 0 || photos.size > 0;
  $('missions').classList.toggle('strip', total > 0);
  $('fresh').hidden = pending.length === 0;
  $('fresh').textContent = plural(pending.length, 'foto nueva', 'fotos nuevas');
}

function apply(r) {
  total = r.total;
  since = Math.max(0, r.now - 5000);
  $('upload').hidden = !r.open; $('closed').hidden = r.open;
  $('intro').hidden = !r.open;
  $('envelope').disabled = !r.open;
  $('missions').hidden = !r.open;
  env.label.textContent = r.open ? 'Toca para subir tus fotos' : 'Gracias por compartir';
}

async function loadMore() {
  if (loading || !more) return;
  loading = true; $('load-error').hidden = true;
  try {
    const firstLoad = oldest === null;
    const r = await retrying(() => api('/api/photos' + (firstLoad ? '' : `?before=${oldest}`)), 3);
    if (firstLoad) { apply(r); newest = r.photos[0]?.id ?? 0; oldest = 0; }
    r.photos.forEach((p) => addPhoto(p));
    if (r.photos.length) oldest = r.photos.at(-1).id;
    more = r.more;
    refresh();
  } catch {
    $('load-error').hidden = false;
    loading = false;
    return;
  }
  loading = false;
  if (more && $('sentinel').getBoundingClientRect().top < innerHeight + 800) loadMore();
}
$('load-retry').onclick = loadMore;
new IntersectionObserver((e) => e[0].isIntersecting && oldest !== null && $('load-error').hidden && loadMore(), { rootMargin: '800px' }).observe($('sentinel'));

const showPending = () => { pending.forEach((p) => addPhoto(p, true)); pending = []; refresh(); };
$('fresh').onclick = () => { showPending(); scrollTo({ top: 0 }); };

let polling = false;
async function poll() {
  if (document.hidden || oldest === null || polling) return;
  polling = true;
  try {
    let r;
    do {
      r = await api(`/api/photos?after=${newest}&since=${since}`);
      apply(r);
      r.deleted.forEach(dropPhoto);
      pending.push(...r.photos.filter((p) => !photos.has(p.id)));
      newest = r.photos.at(-1)?.id ?? newest;
    } while (r.more);
    // Si está mirando más abajo no movemos la cuadrícula: avisamos.
    if ($('grid').getBoundingClientRect().top > -80) showPending(); else refresh();
  } catch { /* sin conexión: se reintenta en el siguiente ciclo */ }
  polling = false;
}
setInterval(poll, POLL);
document.addEventListener('visibilitychange', poll);

/* ---------- Subida ---------- */
const store = { get: () => { try { return localStorage.getItem('name') || ''; } catch { return ''; } }, set: (v) => { try { localStorage.setItem('name', v); } catch {} } };
$('name').value = store.get();
$('name').onchange = () => store.set($('name').value.trim());

async function decode(file) {
  try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch {}
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally { URL.revokeObjectURL(url); }
}

function shrink(src, side, quality) {
  const sw = src.naturalWidth || src.width, sh = src.naturalHeight || src.height;
  const k = Math.min(1, side / Math.max(sw, sh));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(sw * k)); c.height = Math.max(1, Math.round(sh * k));
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob((blob) => {
    const out = { blob, w: c.width, h: c.height };
    c.width = c.height = 0; // libera memoria en iPhone
    blob ? ok(out) : no(new Error('canvas'));
  }, 'image/jpeg', quality));
}

// Todo se convierte a JPEG: resuelve HEIC de iPhone y quita la ubicación GPS.
async function prepare(file) {
  let src;
  try {
    src = await decode(file);
    const photo = await shrink(src, MAX_SIDE, 0.88);
    const thumb = await shrink(src, THUMB_SIDE, 0.75);
    return { photo, thumb };
  } catch {
    throw new ApiError(415, 'Este teléfono no puede leer esa imagen');
  } finally { src?.close?.(); }
}

async function put(url, blob) {
  const res = await fetch(url, { method: 'PUT', body: blob, headers: { 'content-type': 'image/jpeg' } });
  if (!res.ok) throw new ApiError(res.status, (await res.json().catch(() => ({}))).error || 'No se pudo subir');
}

async function send(file) {
  const { photo, thumb } = await prepare(file);
  const up = await retrying(() => api('/api/uploads', { method: 'POST' }));
  await Promise.all([retrying(() => put(up.photo, photo.blob)), retrying(() => put(up.thumb, thumb.blob))]);
  return retrying(() => api('/api/photos', {
    method: 'POST', data: { uid: up.uid, name: $('name').value, w: photo.w, h: photo.h },
  }));
}

let queue = [], failed = [], done = 0, batch = 0, active = 0, lastError = null, hideTimer;

function showProgress() {
  const busy = active > 0 || queue.length > 0;
  clearTimeout(hideTimer);
  $('progress').hidden = false;
  $('progress-bar').hidden = !busy;
  $('progress-bar').value = batch ? done / batch : 0;
  $('retry').hidden = busy || !failed.some((f) => f.retry);
  if (busy) $('progress-text').textContent = `Subiendo ${Math.min(done + 1, batch)} de ${batch}. No cierres esta página.`;
  else if (failed.length) $('progress-text').textContent = `${plural(failed.length, 'foto no se subió', 'fotos no se subieron')}. ${lastError}.`;
  else {
    $('progress-text').textContent = done === 1 ? 'Tu foto ya está en el álbum.' : `Tus ${done} fotos ya están en el álbum.`;
    celebrate($('upload'));
    hideTimer = setTimeout(() => { $('progress').hidden = true; }, 5000);
  }
}

async function worker() {
  active++;
  while (queue.length) {
    const file = queue.shift();
    showProgress();
    try {
      const p = await send(file);
      if (!photos.has(p.id)) { addPhoto(p, true); total++; }
      done++;
      completeMission(missionOf.get(file));
      refresh();
    } catch (e) {
      const network = !(e instanceof ApiError);
      lastError = network ? 'Falló la conexión' : e.message.replace(/\.$/, '');
      failed.push({ file, retry: e.status !== 415 });
      batch--;
    }
  }
  active--;
  if (!active) showProgress();
}

function enqueue(files) {
  if (!files.length) return;
  if (!active) { done = 0; batch = 0; failed = []; }
  batch += files.length;
  queue.push(...files);
  // Dos a la vez: más rápido con mala señal sin agotar la memoria del teléfono.
  while (active < Math.min(2, active + queue.length)) worker();
  showProgress();
}
$('files').onchange = (e) => { const f = [...e.target.files]; e.target.value = ''; if (mission) f.forEach((x) => missionOf.set(x, mission)); enqueue(f); };
$('retry').onclick = () => enqueue(failed.filter((f) => f.retry).map((f) => f.file));
addEventListener('beforeunload', (e) => { if (active) e.preventDefault(); });

/* ---------- Visor ---------- */
let current = null, blob = null, blobUrl = null;
const order = () => [...photos.values()].sort((a, b) => b.id - a.id).map((p) => p.id);

async function show(id) {
  const p = photos.get(id);
  current = id; blob = null;
  if (blobUrl) { URL.revokeObjectURL(blobUrl); blobUrl = null; }
  $('full').src = p.thumb;
  $('full').alt = p.name ? `Foto de ${p.name}` : 'Foto';
  const time = new Date(p.at).toLocaleTimeString('es', { hour: 'numeric', minute: '2-digit' });
  $('caption').textContent = p.name ? `${p.name}, ${time}` : time;
  $('delete').hidden = !(admin || p.mine);
  $('delete').textContent = 'Borrar'; $('delete').dataset.sure = '';
  $('save').disabled = true; $('save').textContent = 'Cargando';
  const ids = order(), i = ids.indexOf(id);
  $('prev').hidden = i === 0;
  $('next').hidden = i === ids.length - 1 && !more;
  if (i > ids.length - 8) loadMore();
  try {
    const b = await retrying(() => getPhoto(id), 3);
    if (current !== id) return;
    blob = b; blobUrl = URL.createObjectURL(b);
    $('full').src = blobUrl;
    $('save').disabled = false; $('save').textContent = 'Descargar';
  } catch {
    if (current === id) $('save').textContent = 'Sin conexión';
  }
}

function openViewer(id) { $('viewer').showModal(); show(id); zoomIn($('full'), photos.get(id).li); }
function step(d) {
  const ids = order(), id = ids[ids.indexOf(current) + d];
  if (id) show(id);
}
$('prev').onclick = () => step(-1);
$('next').onclick = () => step(1);
$('close').onclick = () => $('viewer').close();
$('viewer').onclose = () => { current = null; blob = null; $('full').removeAttribute('src'); };
$('viewer').onkeydown = (e) => { if (e.key === 'ArrowLeft') step(-1); if (e.key === 'ArrowRight') step(1); };
let x0 = null;
$('viewer').addEventListener('touchstart', (e) => { x0 = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true });
$('viewer').addEventListener('touchend', (e) => {
  if (x0 === null || (window.visualViewport?.scale ?? 1) > 1.05) return;
  const dx = e.changedTouches[0].clientX - x0;
  if (Math.abs(dx) > 60) step(dx < 0 ? 1 : -1);
  x0 = null;
});

$('save').onclick = async () => {
  if (!blob) return;
  const file = new File([blob], `boda-${current}.jpg`, { type: 'image/jpeg' });
  // En el teléfono, el menú de compartir permite guardar en la galería.
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = blobUrl; a.download = file.name; a.click();
};

$('delete').onclick = async () => {
  const b = $('delete'), id = current;
  if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Toca otra vez para borrar'; return; }
  b.disabled = true;
  try {
    await api(`/api/photos/${id}`, { method: 'DELETE' });
    dropPhoto(id); total = Math.max(0, total - 1); refresh();
  } catch (e) {
    b.textContent = 'No se pudo borrar'; b.dataset.sure = '';
  }
  b.disabled = false;
};

start();
