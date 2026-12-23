// "Administrar fotos" del panel: ver, buscar, elegir, descargar, ocultar y eliminar.
import { api, retrying, getPhoto } from './api.js';
import { heartIcon, flowers } from './drawings.js';
import { love } from './love.js';
import { missionText } from './missions.js';

const $ = (id) => document.getElementById(id);
const HELP = {
  live: 'Toca una foto para verla en grande.',
  hidden: 'Solo las ven ustedes. No salen en el álbum ni en la pantalla, pero sí se incluyen en la descarga.',
  trash: 'Puedes restaurarlas hasta que las elimines para siempre. Mientras tanto siguen ocupando espacio.',
};
const EMPTY = { live: 'Todavía no hay fotos en el álbum.', hidden: 'No hay fotos ocultas.', trash: 'La papelera está vacía.' };
// Acciones de cada pestaña: a qué estado pasa la foto, texto del botón y del aviso
const ACTIONS = {
  live: [['hidden', 'Ocultar'], ['trash', 'Eliminar']],
  hidden: [['live', 'Mostrar en el álbum'], ['trash', 'Eliminar']],
  trash: [['live', 'Restaurar'], ['gone', 'Eliminar para siempre']],
};
const DONE = { // una foto, varias
  live: ['de vuelta en el álbum', 'de vuelta en el álbum'], hidden: ['oculta', 'ocultas'],
  trash: ['en la papelera', 'en la papelera'], gone: ['eliminada para siempre', 'eliminadas para siempre'],
};

export function startGallery({ onTotals, onChange, download, count }) {
  let state = 'live', more = false, busy = false, loading = false, run = 0, counts = null;
  const photos = new Map(); // id → { ...foto, li }, en el orden en que se muestran
  const chosen = new Set();
  let filter = null; // { guest | mission, label }: lo que se tocó en Retos o Invitados
  let choosing = false, undo = null, noteTimer;

  /* ---------- Páginas ---------- */
  // Columnas y filas por página según el tamaño elegido: [teléfono, pantalla ancha]
  const SIZES = [[[4, 5], [6, 5]], [[3, 4], [4, 4]], [[2, 3], [3, 3]], [[1, 1], [2, 2]]];
  const view = $('g-view');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let zoom = 0, spread = 1, per = 20;
  let auto = true; // mientras nadie toque + o −, pocas fotos se muestran más grandes
  try {
    const saved = localStorage.getItem('album-zoom');
    if (saved !== null) { auto = false; zoom = Math.min(SIZES.length - 1, Math.max(0, Number(saved) || 0)); }
  } catch {}

  const pageWidth = () => view.clientWidth / spread;
  const pageNow = () => Math.round(view.scrollLeft / (pageWidth() || 1));

  function newPage() {
    const page = document.createElement('div');
    page.className = 'page';
    page.append(document.createElement('ul'), document.createElement('p'));
    return page;
  }

  // Reparte las fotos en páginas. Reutiliza las que hay para no perder el lugar al quitar o agregar.
  function layout() {
    const wide = view.clientWidth >= 640;
    const fits = (z) => { const [c, r] = SIZES[z][wide ? 1 : 0]; return !more && photos.size <= c * r; };
    if (auto) zoom = fits(2) ? 2 : fits(1) ? 1 : 0;
    $('g-less').disabled = zoom === 0;
    $('g-plus').disabled = zoom === SIZES.length - 1;
    const [cols, rows] = SIZES[zoom][wide ? 1 : 0];
    spread = wide ? 2 : 1;
    per = cols * rows;
    view.style.setProperty('--cols', cols);
    view.style.setProperty('--rows', rows);
    view.classList.toggle('named', zoom >= 2);
    let n = Math.ceil(photos.size / per);
    if (n % spread) n++; // la última hoja siempre tiene pareja
    while (view.children.length > n) view.lastElementChild.remove();
    while (view.children.length < n) view.append(newPage());
    let i = 0;
    for (const { li } of photos.values()) {
      const ul = view.children[Math.floor(i / per)].firstElementChild, spot = ul.children[i % per] ?? null;
      if (spot !== li) ul.insertBefore(li, spot);
      i++;
    }
    [...view.children].forEach((page, k) => {
      const blank = !page.firstElementChild.children.length;
      page.classList.toggle('blank', blank);
      if (blank !== !!page.querySelector('.blank-art')) blank ? page.insertAdjacentHTML('beforeend', `<div class="blank-art">${flowers}<p></p></div>`) : page.querySelector('.blank-art').remove();
      if (blank) page.querySelector('.blank-art p').textContent = state === 'live' && !filter ? 'Aquí van las próximas fotos' : '';
      page.children[1].textContent = blank ? '' : k + 1;
    });
    paintNav();
  }

  function paintNav() {
    const at = pageNow(), last = view.children.length - spread;
    // Con búsqueda no se sabe el total hasta llegar al final
    const known = !more ? photos.size : filter || $('g-search').value.trim() ? 0 : counts?.[state] ?? 0;
    const pages = Math.ceil(known / per);
    const from = at + 1, to = Math.min(at + spread, pages || at + spread);
    $('g-nav').hidden = !more && view.children.length <= spread;
    $('g-help').textContent = HELP[state] + (state === 'live' && !$('g-nav').hidden ? ' Desliza para pasar la página.' : '');
    $('g-page').textContent = `${to > from ? `Páginas ${from} y ${to}` : `Página ${from}`}${pages ? ` de ${pages}` : ''}`;
    $('g-prev').disabled = at <= 0;
    $('g-next').disabled = at >= last && !more;
    if (more && at >= last - spread * 2) load(false);
  }

  const goTo = (page, smooth = true) => view.scrollTo({ left: page * pageWidth(), behavior: smooth && !calm ? 'smooth' : 'instant' });
  $('g-prev').onclick = () => goTo(pageNow() - spread);
  $('g-next').onclick = () => goTo(pageNow() + spread);
  view.addEventListener('scroll', paintNav, { passive: true });

  // Al cambiar de tamaño o girar el teléfono se queda en la misma foto
  function relayout() {
    const first = pageNow() * per;
    layout();
    const page = Math.floor(first / per);
    goTo(page - (page % spread), false);
    paintNav();
  }
  let width = 0;
  new ResizeObserver(() => { if (view.clientWidth !== width) { width = view.clientWidth; relayout(); } }).observe(view);

  function setZoom(z) {
    zoom = z; auto = false;
    try { localStorage.setItem('album-zoom', z); } catch {}
    relayout();
  }
  $('g-less').onclick = () => setZoom(zoom - 1);
  $('g-plus').onclick = () => setZoom(zoom + 1);

  /* ---------- Lista ---------- */
  function tile(p) {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.setAttribute('aria-label', p.name ? `Foto de ${p.name}` : 'Foto');
    btn.append(Object.assign(document.createElement('img'), { src: p.thumb, loading: 'lazy', alt: '' }));
    btn.onclick = () => (choosing ? toggle(p.id) : openViewer(p.id));
    li.append(btn, Object.assign(document.createElement('p'), { textContent: p.name || 'Sin nombre' }));
    const t = { ...p, li };
    paintHearts(t);
    return t;
  }

  /* ---------- Corazones ---------- */
  function paintHearts(p) {
    p.li.querySelector('.hearts')?.remove();
    if (p.likes) {
      const n = Object.assign(document.createElement('span'), { className: 'hearts', innerHTML: heartIcon });
      n.append(p.likes.toLocaleString('es'));
      p.li.firstChild.append(n);
    }
  }

  function likeButton(p) {
    const b = button('', 'chip like', async () => {
      if (p.liking) return;
      const before = { likes: p.likes, liked: p.liked };
      p.liking = true;
      Object.assign(p, { liked: !p.liked, likes: Math.max(0, p.likes + (p.liked ? -1 : 1)) });
      paint();
      if (p.liked) love(b);
      try { Object.assign(p, await retrying(() => api(`/api/photos/${p.id}/like`, { method: p.liked ? 'PUT' : 'DELETE' }), 3)); } catch { Object.assign(p, before); }
      p.liking = false;
      paint();
    });
    b.innerHTML = `${heartIcon}<span></span>`;
    const paint = () => {
      b.classList.toggle('on', p.liked);
      b.setAttribute('aria-pressed', p.liked);
      b.setAttribute('aria-label', `Me encanta, ${p.likes} ${p.likes === 1 ? 'corazón' : 'corazones'}`);
      b.lastChild.textContent = p.likes || '';
      paintHearts(p);
    };
    paint();
    return b;
  }

  function wipe() { photos.clear(); view.replaceChildren(); view.scrollLeft = 0; }

  async function load(reset) {
    if (loading && !reset) return;
    const mine = ++run; // si se cambia de pestaña a mitad, la respuesta vieja se descarta
    loading = true;
    if (reset && !photos.size) { $('g-status').textContent = 'Abriendo el álbum…'; $('g-nav').hidden = true; }
    const q = new URLSearchParams({ state, sort: $('g-sort').value, q: $('g-search').value.trim(), offset: reset ? 0 : photos.size });
    if (filter?.guest) q.set('guest', filter.guest);
    if (filter?.mission) q.set('mission', filter.mission);
    try {
      const r = await retrying(() => api(`/api/admin/gallery?${q}`), 3);
      if (mine !== run) return;
      if (reset) wipe();
      for (const p of r.photos) if (!photos.has(p.id)) photos.set(p.id, tile(p));
      more = r.more;
      totals(r);
      loading = false;
      layout(); paintEmpty(); paintBar();
    } catch {
      if (mine !== run) return;
      loading = false; more = false;
      if (reset) wipe();
      $('g-nav').hidden = !photos.size;
      if (!photos.size) $('g-status').textContent = 'No se pudieron cargar las fotos. Revisa tu conexión y vuelve a tocar la pestaña.';
      else note('No se pudieron cargar más fotos. Vuelve a tocar la pestaña para reintentar.');
    }
  }

  function paintEmpty() {
    $('g-status').textContent = photos.size ? '' : filter ? `No hay fotos de “${filter.label}” aquí.` : $('g-search').value.trim() ? 'Ninguna foto con ese nombre.' : EMPTY[state];
    $('g-choose').disabled = !photos.size;
    if (!photos.size) $('g-nav').hidden = true;
  }

  function totals(r) {
    counts = r.counts;
    for (const b of document.querySelectorAll('.tabs button')) b.querySelector('span').textContent = r.counts[b.dataset.state].toLocaleString('es');
    onTotals(r);
  }

  for (const b of document.querySelectorAll('.tabs button')) {
    b.onclick = () => {
      state = b.dataset.state;
      document.querySelectorAll('.tabs button').forEach((x) => x.setAttribute('aria-pressed', x === b));
      $('g-help').textContent = HELP[state];
      wipe(); stopChoosing(); hideNote(); load(true);
    };
  }
  $('g-sort').onchange = () => { stopChoosing(); load(true); };
  let typing;
  $('g-search').oninput = () => { clearTimeout(typing); typing = setTimeout(() => { stopChoosing(); load(true); }, 350); };

  function setFilter(f) {
    filter = f;
    $('g-filter').hidden = !f;
    $('g-filter').textContent = f?.label ?? '';
    $('g-filter').setAttribute('aria-label', f ? `Quitar el filtro ${f.label}` : '');
    $('g-search').value = '';
    wipe(); stopChoosing(); hideNote(); load(true);
  }
  $('g-filter').onclick = () => setFilter(null);

  /* ---------- Elegir ---------- */
  function toggle(id) {
    chosen.has(id) ? chosen.delete(id) : chosen.add(id);
    paintBar();
  }
  function stopChoosing() { choosing = false; chosen.clear(); paintBar(); }
  $('g-choose').onclick = () => {
    if (choosing) return stopChoosing();
    hideNote(); choosing = true; paintBar();
  };

  function button(text, cls, onclick) {
    return Object.assign(document.createElement('button'), { textContent: text, className: cls, onclick });
  }

  // Eliminar para siempre pide un segundo toque; lo demás se puede deshacer.
  function actionButtons(ids, after) {
    return ACTIONS[state].map(([to, text]) => {
      const b = button(text, 'chip', () => {
        if (to === 'gone' && !b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Toca otra vez para confirmar'; return; }
        move(ids(), to, after);
      });
      return b;
    });
  }

  function paintBar() {
    view.classList.toggle('choosing', choosing);
    photos.forEach((p, id) => {
      p.li.classList.toggle('chosen', chosen.has(id));
      choosing ? p.li.firstChild.setAttribute('aria-pressed', chosen.has(id)) : p.li.firstChild.removeAttribute('aria-pressed');
    });
    $('g-choose').textContent = choosing ? 'Cancelar' : 'Elegir varias';
    if (!choosing) { if (!undo) $('g-bar').hidden = true; return; }
    const n = chosen.size, all = n === photos.size;
    $('g-bar').hidden = false;
    $('g-bar-text').textContent = n ? `${count(n)} ${n === 1 ? 'elegida' : 'elegidas'}` : 'Toca las fotos que quieras';
    const pickAll = button(all ? 'Ninguna' : 'Todas', 'chip plain', () => {
      chosen.clear();
      if (!all) photos.forEach((_, id) => chosen.add(id));
      paintBar();
    });
    const save = button('Descargar', 'chip', async () => {
      lock(true);
      const list = [...chosen].map((id) => photos.get(id));
      try {
        await download(list, (k) => { $('g-bar-text').textContent = `Descargando ${k} de ${list.length}`; });
        note(`${count(list.length)} en tus descargas.`);
      } catch (e) { note(`${e.message && !(e instanceof TypeError) ? e.message.replace(/\.$/, '') : 'Falló la conexión'}.`); }
      lock(false);
    });
    $('g-actions').replaceChildren(pickAll, ...(n ? [save, ...actionButtons(() => [...chosen])] : []));
  }
  const lock = (on) => { busy = on; $('g-bar').querySelectorAll('button').forEach((b) => { b.disabled = on; }); };

  /* ---------- Acciones ---------- */
  async function send(ids, to) {
    let r;
    for (let i = 0; i < ids.length; i += 200) {
      r = await retrying(() => api('/api/admin/photos', { method: 'PUT', data: { ids: ids.slice(i, i + 200), state: to } }), 3);
    }
    return r;
  }

  async function move(ids, to, after) {
    if (busy || !ids.length) return;
    const from = state;
    lock(true);
    $('v-actions').querySelectorAll('button').forEach((b) => { b.disabled = true; });
    try {
      const r = await send(ids, to);
      const next = after?.(); // el visor calcula la siguiente antes de quitar esta
      ids.forEach((id) => { photos.get(id)?.li.remove(); photos.delete(id); chosen.delete(id); });
      totals(r); layout(); paintEmpty(); onChange();
      note(`${count(ids.length)} ${DONE[to][ids.length === 1 ? 0 : 1]}.`, to === 'gone' ? null : async () => {
        lock(true);
        try { await send(ids, from); onChange(); note('Listo, como estaba.'); await load(true); } catch { note('No se pudo deshacer. Revisa tu conexión.'); }
        lock(false);
      });
      if (after) next ? show(next) : $('viewer').close();
    } catch (e) {
      // Un grupo puede haberse aplicado a medias: se vuelve a leer lo que hay de verdad.
      if (after) $('viewer').close();
      await load(true);
      note(`No se pudo completar: ${e.status ? e.message.replace(/\.$/, '') : 'falló la conexión'}. Inténtalo de nuevo.`);
    }
    lock(false);
  }

  function note(text, onUndo) {
    clearTimeout(noteTimer);
    undo = true; stopChoosing();
    $('g-bar').hidden = false;
    $('g-bar-text').textContent = text;
    $('g-actions').replaceChildren(...(onUndo ? [button('Deshacer', 'chip', onUndo)] : []));
    noteTimer = setTimeout(hideNote, 10000);
  }
  function hideNote() { clearTimeout(noteTimer); undo = null; if (!choosing) $('g-bar').hidden = true; }

  /* ---------- Visor ---------- */
  let current = null, blobUrl = null;
  const ids = () => [...photos.keys()];
  function drop() { if (blobUrl) URL.revokeObjectURL(blobUrl); blobUrl = null; }

  async function show(id) {
    const p = photos.get(id);
    current = id; drop();
    $('full').src = p.thumb;
    $('full').alt = p.name ? `Foto de ${p.name}` : 'Foto';
    const when = new Date(p.at).toLocaleString('es', { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });
    $('caption').textContent = [p.name || 'Sin nombre', when, missionText(p.mission)].filter(Boolean).join(', ');
    const list = ids(), i = list.indexOf(id);
    $('prev').hidden = i === 0; $('next').hidden = i === list.length - 1;
    if (more && i > list.length - 8) load(false).then(() => { if (current === id) $('next').hidden = ids().at(-1) === id; });
    const save = button('Descargar', 'chip solid', async () => {
      save.disabled = true;
      try { await download([p], () => {}); save.textContent = 'Descargada'; } catch { save.textContent = 'Sin conexión'; save.disabled = false; }
    });
    $('v-actions').replaceChildren(...(state === 'live' ? [likeButton(p)] : []), save, ...actionButtons(() => [id], () => {
      const l = ids(), k = l.indexOf(id);
      return l[k + 1] ?? l[k - 1];
    }));
    try {
      const b = await retrying(() => getPhoto(id), 3);
      if (current !== id) return;
      drop(); blobUrl = URL.createObjectURL(b); $('full').src = blobUrl;
    } catch { /* se queda la miniatura */ }
  }
  function openViewer(id) { hideNote(); $('viewer').showModal(); show(id); }
  function step(d) {
    const l = ids(), id = l[l.indexOf(current) + d];
    if (!id) return;
    show(id);
    if (!calm) $('full').animate([{ translate: `${d * 60}px 0`, opacity: 0.2 }, { translate: '0 0', opacity: 1 }], { duration: 260, easing: 'ease-out' });
  }
  let x0 = null;
  $('viewer').addEventListener('touchstart', (e) => { x0 = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true });
  $('viewer').addEventListener('touchend', (e) => {
    if (x0 === null || (window.visualViewport?.scale ?? 1) > 1.05) return;
    const dx = e.changedTouches[0].clientX - x0;
    if (Math.abs(dx) > 60) step(dx < 0 ? 1 : -1);
    x0 = null;
  });
  $('prev').onclick = () => step(-1);
  $('next').onclick = () => step(1);
  $('close').onclick = () => $('viewer').close();
  $('viewer').onclose = () => {
    // El álbum queda abierto en la página de la última foto vista
    const i = ids().indexOf(current);
    if (i >= 0) { const page = Math.floor(i / per); goTo(page - (page % spread), false); }
    current = null; drop(); $('full').removeAttribute('src');
  };
  $('viewer').onkeydown = (e) => { if (e.key === 'ArrowLeft') step(-1); if (e.key === 'ArrowRight') step(1); };

  // Al volver a la pestaña del navegador trae lo nuevo, sin interrumpir si hay algo a medias
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !busy && !choosing && !undo && current === null && pageNow() === 0) load(true);
  });

  $('g-help').textContent = HELP.live;
  load(true);

  return {
    filter(f) {
      if (state !== 'live') document.querySelector('[data-state=live]').click();
      setFilter(f);
      document.querySelector('.manage').scrollIntoView({ behavior: calm ? 'instant' : 'smooth' });
    },
  };
}
