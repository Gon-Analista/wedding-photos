import { api, enter, retrying, getPhoto } from './api.js';
import { plaque, envelope } from './decor.js';
import { flowers, drawings } from './drawings.js';
import { wishCard } from './wishes.js';
import { prettyQR } from './qr.js';
import { startGallery } from './gestor.js';
import { startGuests } from './invitados.js';
import { downloadZip } from './vendor/client-zip.js';

const $ = (id) => document.getElementById(id);
const PART = 400e6; // un ZIP por cada 400 MB, para no agotar la memoria del navegador
const size = (b) => b >= 1e9 ? `${(b / 1e9).toFixed(1).replace('.', ',')} GB` : `${Math.max(1, Math.round(b / 1e6))} MB`;
const count = (n) => `${n.toLocaleString('es')} ${n === 1 ? 'foto' : 'fotos'}`;
let info;

async function start() {
  try {
    await enter();
    info = await api('/api/admin');
  } catch (e) {
    $('gate-text').textContent = e.status === 401 || e.status === 403
      ? 'Abre el enlace privado de los novios para entrar.'
      : e.status ? e.message : 'No hay conexión. Recarga la página para reintentar.';
    $('gate').hidden = false;
    return;
  }
  history.replaceState(null, '', location.pathname); // la clave no se queda en la barra
  $('panel-root').hidden = false;
  $('couple').append(plaque(info.couple));
  $('couple').firstChild.insertAdjacentHTML('beforeend', flowers);
  document.querySelector('.hero').insertAdjacentHTML('beforeend', flowers + flowers);
  for (const el of document.querySelectorAll('[data-art]')) el.innerHTML = drawings[el.dataset.art];
  renderTotals(info);
  renderOpen(); renderSheet(); loadWishes();
  const refreshGuests = startGuests({ count, onPick: (f) => gallery.filter(f) });
  const gallery = startGallery({ onTotals: renderTotals, onChange: refreshGuests, download: downloadChosen, count });
  refreshGuests();
}

function renderTotals({ counts, bytes }) {
  const n = counts.live + counts.hidden;
  $('stats').textContent = `${count(counts.live)} en el álbum, ${size(bytes)} de ${size(info.maxBytes)}`;
  $('space').value = bytes / info.maxBytes;
  $('prepare').disabled = !n;
  $('dl-text').textContent = n
    ? 'Mejor desde una computadora. Incluye el libro de deseos y las fotos ocultas, pero no la papelera. Si hay muchas, se reparten en varios ZIP.'
    : 'Cuando haya fotos podrás descargarlas aquí en ZIP.';
}

function renderOpen() {
  $('open-text').textContent = info.open ? 'Los invitados pueden subir fotos y dejar mensajes.' : 'Cerrada. Los invitados solo pueden ver el álbum y leer los mensajes.';
  $('toggle').textContent = info.open ? 'Cerrar la subida' : 'Abrir la subida';
}
$('toggle').onclick = async () => {
  $('toggle').disabled = true;
  try {
    info.open = (await api('/api/admin/open', { method: 'PUT', data: { open: !info.open } })).open;
    renderOpen();
  } catch { $('open-text').textContent = 'No se pudo cambiar. Inténtalo de nuevo.'; }
  $('toggle').disabled = false;
};

/* ---------- Cartel ---------- */
function renderSheet() {
  const layout = document.querySelector('[name=layout]:checked').value;
  const n = layout === 'cards' ? 4 : 1;
  $('sheet').className = `sheet ${layout}`;
  $('sheet').replaceChildren(...Array.from({ length: n }, () => {
    const card = document.createElement('div'); card.className = 'card';
    const qr = document.createElement('div'); qr.className = 'qr';
    qr.innerHTML = prettyQR(info.guestUrl);
    const env = envelope('Pásanos tus fotos', info.couple);
    env.slot.append(qr);
    const how = document.createElement('p'); how.className = 'card-how';
    how.textContent = 'Escanea el código con la cámara, sube tus fotos y mira las de todos.';
    card.append(plaque(info.couple), env.root, how);
    card.insertAdjacentHTML('beforeend', flowers + flowers);
    return card;
  }));
}
document.querySelectorAll('[name=layout]').forEach((r) => { r.onchange = renderSheet; });
$('print').onclick = () => print();
async function copyLink(btn, link) {
  try { await navigator.clipboard.writeText(link); btn.textContent = 'Enlace copiado'; }
  catch { prompt('Copia este enlace:', link); }
}
$('copy').onclick = () => copyLink($('copy'), info.guestUrl);
// Entra con la clave de invitados: esa computadora no puede borrar ni abrir el panel.
$('copy-screen').onclick = () => copyLink($('copy-screen'), info.guestUrl.replace('/#', '/pantalla#'));

/* ---------- Libro de deseos ---------- */
let wishes = [];
async function allWishes() {
  const all = [];
  let r;
  do {
    r = await retrying(() => api('/api/wishes' + (all.length ? `?before=${all.at(-1).id}` : '')), 3);
    all.push(...r.wishes);
  } while (r.more);
  return all;
}

function wishesText() {
  const n = wishes.length;
  $('wishes-text').textContent = n ? `${n.toLocaleString('es')} ${n === 1 ? 'mensaje' : 'mensajes'}.` : 'Los mensajes de los invitados aparecerán aquí.';
  $('wishes-save').hidden = !n;
}

async function loadWishes() {
  try { wishes = await allWishes(); } catch {
    $('wishes-text').textContent = 'No se pudieron cargar los mensajes. Recarga la página para reintentar.';
    return;
  }
  wishesText();
  $('wishes').replaceChildren(...wishes.map((w) => wishCard(w, async () => {
    await api(`/api/wishes/${w.id}`, { method: 'DELETE' });
    wishes = wishes.filter((x) => x !== w);
    wishesText();
  })));
}

// Texto simple, del primero al último. La marca inicial hace que Windows respete los acentos.
const wishesFile = (list) => new Blob(['\ufeff', `Libro de deseos de ${info.couple}\r\n\r\n`, ...[...list].reverse().map((w) => {
  const when = new Date(w.at).toLocaleString('es', { dateStyle: 'long', timeStyle: 'short' });
  return `${w.text.replace(/\n/g, '\r\n')}\r\n— ${w.name || 'Sin nombre'}, ${when}\r\n\r\n\r\n`;
})], { type: 'text/plain;charset=utf-8' });

function saveFile(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

$('wishes-save').onclick = async () => {
  $('wishes-save').disabled = true;
  try { saveFile(wishesFile(await allWishes()), 'libro-de-deseos.txt'); }
  catch { $('wishes-text').textContent = 'No se pudieron descargar los mensajes. Inténtalo de nuevo.'; }
  $('wishes-save').disabled = false;
};

/* ---------- Descarga ---------- */
$('prepare').onclick = async () => {
  $('prepare').disabled = true; $('dl-error').hidden = true;
  try {
    const all = [];
    let r;
    do {
      r = await retrying(() => api(`/api/admin/photos?after=${all.at(-1)?.id ?? 0}`));
      all.push(...r.photos);
    } while (r.more);
    const parts = [];
    let bytes = Infinity;
    for (const p of all) {
      if (bytes + p.bytes > PART) { parts.push([]); bytes = 0; }
      parts.at(-1).push(p); bytes += p.bytes;
    }
    $('parts').replaceChildren(...parts.map((p, i) => partRow(p, i, parts.length)));
    $('prepare').textContent = 'Actualizar lista';
  } catch (e) { fail(e); }
  $('prepare').disabled = false;
};

function fail(e) {
  $('dl-error').textContent = `La descarga se detuvo: ${e.status ? e.message : 'falló la conexión'}. Vuelve a intentarlo.`;
  $('dl-error').hidden = false;
}

const safe = (s) => s.normalize('NFC').replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'invitado';

const photoName = (p) => `${String(p.id).padStart(5, '0')} ${safe(p.name)}.jpg`;

// Descarga de las elegidas en "Administrar fotos": una suelta va en JPG, varias en ZIP
async function downloadChosen(list, onStep) {
  if (list.reduce((s, p) => s + p.bytes, 0) > PART) throw new Error('Son demasiadas para una sola descarga. Elige menos o usa "Descargar todo"');
  if (list.length === 1) return saveFile(await retrying(() => getPhoto(list[0].id)), photoName(list[0]));
  async function* files() {
    let k = 0;
    for (const p of list) {
      onStep(++k);
      yield { name: photoName(p), input: await retrying(() => getPhoto(p.id)), lastModified: new Date(p.at) };
    }
  }
  saveFile(await downloadZip(files()).blob(), 'fotos-elegidas.zip');
}

function partRow(list, i, n) {
  const li = document.createElement('li');
  const label = document.createElement('span');
  const base = `${n > 1 ? `Parte ${i + 1} de ${n}: ` : ''}${count(list.length)}, ${size(list.reduce((s, p) => s + p.bytes, 0))}`;
  label.textContent = base;
  const btn = document.createElement('button');
  btn.className = 'btn'; btn.textContent = 'Descargar ZIP';
  btn.onclick = async () => {
    const all = document.querySelectorAll('.parts button');
    all.forEach((b) => { b.disabled = true; });
    $('dl-error').hidden = true;
    let gone = 0;
    async function* files() {
      let k = 0;
      if (i === 0) {
        const book = await allWishes();
        if (book.length) yield { name: 'Libro de deseos.txt', input: wishesFile(book), lastModified: new Date() };
      }
      for (const p of list) {
        label.textContent = `Descargando ${++k} de ${list.length}`;
        let input;
        try { input = await retrying(() => getPhoto(p.id)); } catch (e) {
          if (e.status === 404) { gone++; continue; } // borrada mientras tanto
          throw e;
        }
        yield { name: (p.hidden ? 'Ocultas/' : '') + photoName(p), input, lastModified: new Date(p.at) };
      }
    }
    try {
      const zip = await downloadZip(files()).blob();
      saveFile(zip, n > 1 ? `fotos-boda-${i + 1}-de-${n}.zip` : 'fotos-boda.zip');
      label.textContent = `${base}. Descargado${gone ? `, ${count(gone)} ya no existían` : ''}`;
    } catch (e) { label.textContent = base; fail(e); }
    all.forEach((b) => { b.disabled = false; });
  };
  li.append(label, btn);
  return li;
}

start();
