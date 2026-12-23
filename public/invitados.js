// Secciones "Retos" e "Invitados" del panel. Tocar un reto o un invitado filtra el álbum.
import { api, retrying } from './api.js';
import { drawings, heartIcon } from './drawings.js';
import { MISSIONS } from './missions.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text = '') => Object.assign(document.createElement(tag), { className: cls, textContent: text });
const FEW = 12;

export function startGuests({ onPick, count }) {
  let guests = [], all = false;
  const nameOf = (g) => g.name || 'Sin nombre';

  function paintMissions(list) {
    const by = new Map(list.map((x) => [x.key, x]));
    $('m-list').replaceChildren(...MISSIONS.map(([key, text]) => {
      const x = by.get(key), li = el('li', ''), b = el('button', 'm-card');
      const art = el('span', 'm-art');
      if (x) art.append(Object.assign(el('img', ''), { src: x.thumb, alt: '', loading: 'lazy' }));
      else art.innerHTML = drawings[key];
      b.append(art, el('span', 'm-text', text), el('span', 'm-count', x ? count(x.photos) : 'Sin fotos aún'));
      b.disabled = !x;
      b.onclick = () => onPick({ mission: key, label: text });
      li.append(b);
      return li;
    }));
  }

  function row(g) {
    const li = el('li', ''), b = el('button', 'guest');
    const text = el('span', 'guest-text');
    text.append(el('strong', '', nameOf(g)));
    const sub = el('span', 'guest-sub', `${count(g.photos)}, ${g.missions.length} de ${MISSIONS.length} retos`);
    if (g.likes) { sub.append(', '); sub.insertAdjacentHTML('beforeend', heartIcon); sub.append(` ${g.likes.toLocaleString('es')}`); }
    const icons = el('span', 'guest-missions');
    icons.append(...MISSIONS.map(([key, t]) => {
      const done = g.missions.includes(key), i = el('i', done ? 'done' : '');
      i.innerHTML = drawings[key];
      i.title = `${t}: ${done ? 'cumplido' : 'pendiente'}`;
      return i;
    }));
    text.append(sub, icons);
    b.append(el('span', 'guest-initial', [...nameOf(g)][0].toUpperCase()), text);
    b.disabled = !g.photos;
    b.onclick = () => onPick({ guest: g.id, label: nameOf(g) });
    li.append(b);
    return li;
  }

  const ORDER = {
    photos: (a, b) => b.photos - a.photos,
    missions: (a, b) => b.missions.length - a.missions.length || b.photos - a.photos,
    name: (a, b) => nameOf(a).localeCompare(nameOf(b), 'es'),
  };
  function paintGuests() {
    const list = guests.filter((g) => g.name || g.photos).sort(ORDER[$('p-sort').value]);
    $('p-list').replaceChildren(...list.slice(0, all ? undefined : FEW).map(row));
    $('p-text').textContent = list.length ? `${list.length.toLocaleString('es')} ${list.length === 1 ? 'invitado ha entrado' : 'invitados han entrado'}. Toca uno para ver sus fotos.` : 'Los invitados aparecerán aquí cuando entren al álbum.';
    $('p-sort').hidden = list.length < 2;
    $('p-more').hidden = all || list.length <= FEW;
    $('p-more').textContent = `Ver los ${list.length.toLocaleString('es')}`;

    const stars = list.filter((g) => g.missions.length === MISSIONS.length);
    $('stars-text').textContent = stars.length
      ? stars.length === 1 ? 'Completó los ocho retos:' : `${stars.length} invitados completaron los ocho retos:`
      : 'Nadie ha completado los ocho retos todavía.';
    $('stars').replaceChildren(...stars.map((g) => {
      const li = el('li', ''), b = el('button', 'star', nameOf(g));
      b.disabled = !g.photos;
      b.onclick = () => onPick({ guest: g.id, label: nameOf(g) });
      li.append(b);
      return li;
    }));
  }
  $('p-sort').onchange = paintGuests;
  $('p-more').onclick = () => { all = true; paintGuests(); };

  return async function refresh() {
    try {
      const r = await retrying(() => api('/api/admin/guests'), 3);
      guests = r.guests;
      paintMissions(r.missions); paintGuests();
    } catch { if (!guests.length) $('p-text').textContent = 'No se pudo cargar la lista. Recarga la página para reintentar.'; }
  };
}
