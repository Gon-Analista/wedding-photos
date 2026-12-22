export class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export async function api(path, { method = 'GET', data } = {}) {
  const res = await fetch(path, {
    method,
    headers: data ? { 'content-type': 'application/json' } : undefined,
    body: data ? JSON.stringify(data) : undefined,
  });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, out.error || 'Algo falló. Inténtalo de nuevo.');
  return out;
}

export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Reintenta fallos de red y del servidor; un rechazo (4xx) no mejora insistiendo.
export async function retrying(fn, tries = 4) {
  for (let i = 1; ; i++) {
    try { return await fn(); } catch (e) {
      if (i >= tries || (e.status >= 400 && e.status < 500) || e.status === 507) throw e;
      await wait(800 * 2 ** (i - 1));
    }
  }
}

// La clave viaja tras el # para que no quede en registros del servidor.
export async function enter() {
  let key = location.hash.slice(1);
  try { key = decodeURIComponent(key); } catch {}
  return key ? api('/api/enter', { method: 'POST', data: { key } }) : api('/api/me');
}

export function longDate(iso) {
  const d = new Date(`${iso}T12:00:00`);
  return isNaN(d) ? '' : d.toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' });
}

export async function getPhoto(id) {
  let res = await fetch(`/api/photos/${id}/photo`);
  // Con R2 directo la respuesta es la dirección firmada del archivo.
  if (res.ok && res.headers.get('content-type')?.includes('json')) res = await fetch((await res.json()).url);
  if (!res.ok) throw new ApiError(res.status, 'No se pudo cargar la foto');
  return res.blob();
}
