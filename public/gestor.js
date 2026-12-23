// "Administrar fotos" del panel: ver, buscar, elegir, descargar, ocultar y eliminar.
import { api, retrying, getPhoto } from './api.js';
import { heartIcon } from './drawings.js';

const $ = (id) => document.getElementById(id);
const HELP = {
  live: 'Toca una foto para verla en grande, o marca varias con el círculo.',
  hidden: 'Solo las ven ustedes. No salen en el álbum ni en la pantalla, pero sí se incluyen en la descarga.',
  trash: 'Nadie más las ve. Se pueden restaurar hasta que las elimines para siempre. Mientras tanto siguen ocupando espacio.',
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

export function startGallery({ onTotals, download, count }) {
  let state = 'live', more = false, busy = false, run = 0;
  const photos = new Map(); // id → { ...foto, li, box }, en el orden en que se muestran
  const chosen = new Set();
  let undo = null, noteTimer;

  /* ---------- Lista ---------- */
  function tile(p) {
    const li = document.createElement('li');
    const open = document.createElement('button');
    const img = Object.assign(document.createElement('img'), { src: p.thumb, loading: 'lazy', alt: p.name ? `Ver foto de ${p.name}` : 'Ver foto' });
    open.append(img);
    open.onclick = () => (chosen.size ? toggle(p.id) : openViewer(p.id)); // con fotos elegidas, tocar sigue eligiendo
    const label = document.createElement('label');
    const box = Object.assign(document.createElement('input'), { type: 'checkbox', ariaLabel: p.name ? `Elegir foto de ${p.name}` : 'Elegir foto' });
    box.onchange = () => toggle(p.id, box.checked);
    label.append(box);
    const foot = document.createElement('p');
    foot.append(Object.assign(document.createElement('span'), { textContent: p.name || 'Sin nombre' }));
    if (p.likes) {
      const n = Object.assign(document.createElement('span'), { className: 'on', innerHTML: heartIcon });
      n.append(p.likes.toLocaleString('es'));
      foot.append(n);
    }
    li.append(open, label, foot);
    return { ...p, li, box };
  }

  async function load(reset) {
    const mine = ++run; // si se cambia de pestaña a mitad, la respuesta vieja se descarta
    if (reset) { chosen.clear(); paintBar(); }
    $('g-more').disabled = true;
    $('g-status').textContent = reset && !photos.size ? 'Cargando fotos…' : '';
    const q = new URLSearchParams({ state, sort: $('g-sort').value, q: $('g-search').value.trim(), offset: reset ? 0 : photos.size });
    try {
      const r = await retrying(() => api(`/api/admin/gallery?${q}`), 3);
      if (mine !== run) return;
      if (reset) { photos.clear(); $('g-grid').replaceChildren(); }
      for (const p of r.photos) {
        if (photos.has(p.id)) continue;
        const t = tile(p);
        photos.set(p.id, t);
        $('g-grid').append(t.li);
      }
      more = r.more;
      totals(r);
      paintEmpty();
    } catch {
      if (mine !== run) return;
      if (reset) { photos.clear(); $('g-grid').replaceChildren(); }
      $('g-status').textContent = 'No se pudieron cargar las fotos. Revisa tu conexión y vuelve a tocar la pestaña.';
    }
    $('g-more').disabled = false;
    $('g-more').hidden = !more;
  }

  function paintEmpty() {
    $('g-status').textContent = photos.size ? '' : $('g-search').value.trim() ? 'Ninguna foto con ese nombre.' : EMPTY[state];
    $('g-all').hidden = !photos.size;
    $('g-more').hidden = !more;
  }

  function totals(r) {
    for (const b of document.querySelectorAll('.tabs button')) b.querySelector('span').textContent = r.counts[b.dataset.state].toLocaleString('es');
    onTotals(r);
  }

  for (const b of document.querySelectorAll('.tabs button')) {
    b.onclick = () => {
      state = b.dataset.state;
      document.querySelectorAll('.tabs button').forEach((x) => x.setAttribute('aria-pressed', x === b));
      $('g-help').textContent = HELP[state];
      photos.clear(); $('g-grid').replaceChildren();
      hideNote(); load(true);
    };
  }
  $('g-more').onclick = () => load(false);
  $('g-sort').onchange = () => load(true);
  let typing;
  $('g-search').oninput = () => { clearTimeout(typing); typing = setTimeout(() => load(true), 350); };

  /* ---------- Elegir ---------- */
  function toggle(id, on = !chosen.has(id)) {
    on ? chosen.add(id) : chosen.delete(id);
    hideNote(); paintBar();
  }
  $('g-all').onclick = () => {
    const all = chosen.size < photos.size;
    chosen.clear();
    if (all) photos.forEach((_, id) => chosen.add(id));
    hideNote(); paintBar();
  };

  function button(text, cls, onclick) {
    return Object.assign(document.createElement('button'), { textContent: text, className: cls, onclick });
  }

  // Eliminar para siempre pide un segundo toque; lo demás se puede deshacer.
  function actionButtons(cls, ids, after) {
    return ACTIONS[state].map(([to, text]) => {
      const b = button(text, cls, () => {
        if (to === 'gone' && !b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Toca otra vez para confirmar'; return; }
        move(ids(), to, after);
      });
      return b;
    });
  }

  function paintBar() {
    photos.forEach((p, id) => { p.box.checked = chosen.has(id); p.li.classList.toggle('chosen', chosen.has(id)); });
    $('g-all').textContent = photos.size && chosen.size === photos.size ? 'Quitar selección' : 'Elegir todas';
    if (!chosen.size) { if (!undo) $('g-bar').hidden = true; return; }
    $('g-bar').hidden = false;
    $('g-bar-text').textContent = `${count(chosen.size)} ${chosen.size === 1 ? 'elegida' : 'elegidas'}`;
    const save = button('Descargar', 'chip', async () => {
      lock(true);
      const list = [...chosen].map((id) => photos.get(id));
      try {
        await download(list, (k) => { $('g-bar-text').textContent = `Descargando ${k} de ${list.length}`; });
        chosen.clear(); note(`${count(list.length)} en tus descargas.`);
      } catch (e) { note(`${e.message && !(e instanceof TypeError) ? e.message.replace(/\.$/, '') : 'Falló la conexión'}.`); }
      lock(false);
    });
    $('g-actions').replaceChildren(save, ...actionButtons('chip', () => [...chosen]), button('Cancelar', 'chip plain', () => { chosen.clear(); paintBar(); }));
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
      totals(r); paintEmpty();
      note(`${count(ids.length)} ${DONE[to][ids.length === 1 ? 0 : 1]}.`, to === 'gone' ? null : async () => {
        lock(true);
        try { await send(ids, from); note('Listo, como estaba.'); await load(true); } catch { note('No se pudo deshacer. Revisa tu conexión.'); }
        lock(false);
      });
      if (after) next ? show(next) : $('viewer').close();
      if (!photos.size && more) load(true);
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
    chosen.clear(); undo = true; paintBar();
    $('g-bar').hidden = false;
    $('g-bar-text').textContent = text;
    $('g-actions').replaceChildren(...(onUndo ? [button('Deshacer', 'chip', onUndo)] : []));
    noteTimer = setTimeout(hideNote, 10000);
  }
  function hideNote() { clearTimeout(noteTimer); undo = null; if (!chosen.size) $('g-bar').hidden = true; }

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
    $('caption').textContent = [p.name || 'Sin nombre', when, p.likes ? `${p.likes} ${p.likes === 1 ? 'corazón' : 'corazones'}` : ''].filter(Boolean).join(', ');
    const list = ids(), i = list.indexOf(id);
    $('prev').hidden = i === 0; $('next').hidden = i === list.length - 1;
    const save = button('Descargar', 'chip solid', async () => {
      save.disabled = true;
      try { await download([p], () => {}); save.textContent = 'Descargada'; } catch { save.textContent = 'Sin conexión'; save.disabled = false; }
    });
    $('v-actions').replaceChildren(save, ...actionButtons('chip', () => [id], () => {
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
  function step(d) { const l = ids(), id = l[l.indexOf(current) + d]; if (id) show(id); }
  $('prev').onclick = () => step(-1);
  $('next').onclick = () => step(1);
  $('close').onclick = () => $('viewer').close();
  $('viewer').onclose = () => { current = null; drop(); $('full').removeAttribute('src'); };
  $('viewer').onkeydown = (e) => { if (e.key === 'ArrowLeft') step(-1); if (e.key === 'ArrowRight') step(1); };

  // Al volver a la pestaña del navegador trae lo nuevo, sin interrumpir si hay algo a medias
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !busy && !chosen.size && !undo && current === null && photos.size <= 48) load(true);
  });

  $('g-help').textContent = HELP.live;
  load(true);
}
