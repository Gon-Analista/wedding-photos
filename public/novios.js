import { api, enter, retrying, getPhoto } from './api.js';
import { plaque, envelope } from './decor.js';
import { flowers } from './drawings.js';
import { prettyQR } from './qr.js';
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
  $('couple').textContent = info.couple;
  $('stats').textContent = `${count(info.photos)}, ${size(info.bytes)} de ${size(info.maxBytes)}`;
  $('prepare').disabled = !info.photos;
  $('dl-text').textContent = info.photos
    ? 'Hazlo desde una computadora. Si hay muchas fotos, se reparten en varios archivos ZIP.'
    : 'Cuando haya fotos podrás descargarlas aquí en ZIP.';
  renderOpen(); renderSheet();
}

function renderOpen() {
  $('open-text').textContent = info.open ? 'Los invitados pueden subir fotos.' : 'Cerrada. Los invitados solo pueden ver el álbum.';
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
$('copy').onclick = async () => {
  try { await navigator.clipboard.writeText(info.guestUrl); $('copy').textContent = 'Enlace copiado'; }
  catch { prompt('Copia este enlace:', info.guestUrl); }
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
      for (const p of list) {
        label.textContent = `Descargando ${++k} de ${list.length}`;
        let input;
        try { input = await retrying(() => getPhoto(p.id)); } catch (e) {
          if (e.status === 404) { gone++; continue; } // borrada mientras tanto
          throw e;
        }
        yield { name: `${String(p.id).padStart(5, '0')} ${safe(p.name)}.jpg`, input, lastModified: new Date(p.at) };
      }
    }
    try {
      const zip = await downloadZip(files()).blob();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(zip);
      a.download = n > 1 ? `fotos-boda-${i + 1}-de-${n}.zip` : 'fotos-boda.zip';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      label.textContent = `${base}. Descargado${gone ? `, ${count(gone)} ya no existían` : ''}`;
    } catch (e) { label.textContent = base; fail(e); }
    all.forEach((b) => { b.disabled = false; });
  };
  li.append(label, btn);
  return li;
}

start();
