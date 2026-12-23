import { MISSIONS } from '../public/missions.js';
import { presign } from './presign.js';

const PAGE = 40;
const MAX_PHOTO = 15 * 1024 * 1024;
const MAX_THUMB = 400 * 1024;
const MAX_WISH = 400;
const WISHES_PER_DEVICE = 20;
const GALLERY = 48;
const HALF_DAY = 12 * 3600 * 1000;
const UID = /^[0-9a-f-]{36}$/;

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const json = (data, headers = {}) =>
  Response.json(data, { headers: { 'cache-control': 'no-store', ...headers } });

function cookies(req) {
  const out = {};
  for (const part of (req.headers.get('cookie') || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return out;
}

async function same(a, b) {
  if (!a || !b) return false;
  const e = new TextEncoder();
  const [x, y] = await Promise.all([a, b].map((s) => crypto.subtle.digest('SHA-256', e.encode(s))));
  return crypto.subtle.timingSafeEqual(x, y);
}

const s3 = (env) =>
  env.R2_ACCESS_KEY_ID && env.R2_SECRET_ACCESS_KEY && (env.R2_ENDPOINT || env.R2_ACCOUNT_ID)
    ? {
        endpoint: env.R2_ENDPOINT || `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
        bucket: env.R2_BUCKET,
        accessKeyId: env.R2_ACCESS_KEY_ID,
        secretAccessKey: env.R2_SECRET_ACCESS_KEY,
      }
    : null;

const objectKey = (kind, uid) => `${kind === 'thumb' ? 'thumbs' : 'photos'}/${uid}.jpg`;

// La firma se fecha en bloques de 12 h para que la URL no cambie y el navegador use su caché.
const readUrl = (cfg, kind, uid) =>
  presign(cfg, 'GET', objectKey(kind, uid), {
    expires: 86400,
    now: Math.floor(Date.now() / HALF_DAY) * HALF_DAY,
    query: { 'response-cache-control': 'private, max-age=43200, immutable' },
  });

async function body(req) {
  try {
    const b = await req.json();
    if (b && typeof b === 'object') return b;
  } catch {}
  throw new HttpError(400, 'Petición no válida');
}

const intParam = (url, name) => {
  const v = url.searchParams.get(name);
  if (v === null) return null;
  const n = Number(v);
  if (!Number.isSafeInteger(n) || n < 0) throw new HttpError(400, 'Petición no válida');
  return n;
};

const inRange = (n, max) => Number.isInteger(n) && n > 0 && n <= max;

const clean = (s, max) => String(s ?? '').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim().slice(0, max);

const guestUrl = (env, url) => `${url.origin}/#${encodeURIComponent(env.GUEST_KEY)}`;

const oneLine = (s) => clean(s, 40).replace(/\n/g, ' ');

// `name` es null si este dispositivo todavía no ha dicho cómo se llama (o prefirió no decirlo: '')
const about = async (env, url, admin, device) => ({
  admin,
  name: device ? (await env.DB.prepare('SELECT name FROM guests WHERE device = ?').bind(device).first())?.name ?? null : null,
  couple: env.COUPLE, playlist: env.PLAYLIST_URL || null, guestUrl: guestUrl(env, url),
});

const eventRow = (env) => env.DB.prepare('SELECT photos, bytes, uploads_open FROM event WHERE id = 1').first();

async function enter(req, env, url) {
  const { key } = await body(req);
  const k = typeof key === 'string' ? key : '';
  const admin = await same(k, env.ADMIN_KEY);
  if (!admin && !(await same(k, env.GUEST_KEY))) throw new HttpError(401, 'Este enlace no es válido');
  const known = cookies(req).device || '';
  const res = json(await about(env, url, admin, UID.test(known) ? known : null));
  const attrs = `Path=/; Max-Age=15552000; HttpOnly; SameSite=Lax${url.protocol === 'https:' ? '; Secure' : ''}`;
  res.headers.append('set-cookie', `${admin ? 'admin' : 'guest'}=${encodeURIComponent(k)}; ${attrs}`);
  if (!UID.test(cookies(req).device || '')) {
    res.headers.append('set-cookie', `device=${crypto.randomUUID()}; ${attrs}`);
  }
  return res;
}

async function identify(req, env) {
  const c = cookies(req);
  const dec = (s) => { try { return decodeURIComponent(s || ''); } catch { return ''; } };
  const admin = await same(dec(c.admin), env.ADMIN_KEY);
  if (!admin && !(await same(dec(c.guest), env.GUEST_KEY))) throw new HttpError(401, 'Escanea el código QR para entrar');
  return { admin, device: UID.test(c.device || '') ? c.device : null };
}

async function view(env, who, cfg, p) {
  return {
    id: p.id, name: p.name, w: p.width, h: p.height, at: p.created_at,
    mine: p.owner === who.device,
    likes: p.likes, liked: !!p.liked, mission: p.mission,
    thumb: cfg ? await readUrl(cfg, 'thumb', p.uid) : `/api/photos/${p.id}/thumb`,
  };
}

const SELECT = 'SELECT *, EXISTS (SELECT 1 FROM likes WHERE photo_id = photos.id AND device = ?) AS liked FROM photos';

async function list(env, who, url) {
  const before = intParam(url, 'before');
  const after = intParam(url, 'after');
  const since = intParam(url, 'since');
  const now = Date.now();
  const q = after !== null
    ? env.DB.prepare(`${SELECT} WHERE id > ? AND deleted_at IS NULL ORDER BY id LIMIT ?`).bind(who.device, after, PAGE)
    : env.DB.prepare(`${SELECT} WHERE id < ? AND deleted_at IS NULL ORDER BY id DESC LIMIT ?`)
        .bind(who.device, before ?? Number.MAX_SAFE_INTEGER, PAGE);
  const [rows, ev, gone, hearts, back] = await env.DB.batch([
    q,
    env.DB.prepare('SELECT photos, uploads_open FROM event WHERE id = 1'),
    env.DB.prepare('SELECT id FROM photos WHERE deleted_at IS NOT NULL AND deleted_at >= ?').bind(since ?? now),
    env.DB.prepare('SELECT id, likes FROM photos WHERE liked_at IS NOT NULL AND liked_at >= ?').bind(since ?? now),
    // Las que los novios volvieron a mostrar: su id es antiguo y no llegarían con `after`.
    env.DB.prepare(`${SELECT} WHERE restored_at IS NOT NULL AND restored_at >= ? AND deleted_at IS NULL ORDER BY id DESC LIMIT 200`).bind(who.device, since ?? now),
  ]);
  const cfg = s3(env);
  return json({
    photos: await Promise.all(rows.results.map((p) => view(env, who, cfg, p))),
    more: rows.results.length === PAGE,
    deleted: gone.results.map((r) => r.id),
    likes: hearts.results,
    restored: await Promise.all(back.results.map((p) => view(env, who, cfg, p))),
    total: ev.results[0].photos,
    open: !!ev.results[0].uploads_open,
    now,
  });
}

async function assertOpen(env) {
  const ev = await eventRow(env);
  if (!ev.uploads_open) throw new HttpError(403, 'Los novios ya cerraron la subida de fotos');
  if (ev.bytes >= Number(env.MAX_TOTAL_GB) * 1e9) throw new HttpError(507, 'El álbum está lleno');
}

async function startUpload(env) {
  await assertOpen(env);
  const uid = crypto.randomUUID();
  const cfg = s3(env);
  const put = (kind) => cfg
    ? presign(cfg, 'PUT', objectKey(kind, uid), { expires: 3600, headers: { 'content-type': 'image/jpeg' } })
    : `/api/uploads/${uid}/${kind}`;
  return json({ uid, photo: await put('photo'), thumb: await put('thumb') });
}

// Solo se usa sin credenciales S3 (desarrollo local o instalación mínima).
async function proxyUpload(req, env, uid, kind) {
  if (s3(env)) throw new HttpError(404, 'No existe');
  const size = Number(req.headers.get('content-length'));
  if (!inRange(size, kind === 'thumb' ? MAX_THUMB : MAX_PHOTO)) throw new HttpError(413, 'La foto pesa demasiado');
  await assertOpen(env);
  // Si ya existe no se sobrescribe: así un reintento es inofensivo.
  await env.BUCKET.put(objectKey(kind, uid), req.body, {
    httpMetadata: { contentType: 'image/jpeg' },
    onlyIf: { etagDoesNotMatch: '*' },
  });
  return json({ ok: true });
}

async function finishUpload(req, env, who) {
  const { uid, name, w, h, mission } = await body(req);
  if (!who.device) throw new HttpError(401, 'Escanea el código QR para entrar');
  if (typeof uid !== 'string' || !UID.test(uid) || !inRange(w, 20000) || !inRange(h, 20000)) {
    throw new HttpError(400, 'Petición no válida');
  }
  const cfg = s3(env);
  const find = () => env.DB.prepare('SELECT * FROM photos WHERE uid = ? AND owner = ? AND deleted_at IS NULL').bind(uid, who.device).first();
  const known = await find();
  if (known) return json(await view(env, who, cfg, known));

  await assertOpen(env);
  const keys = [objectKey('photo', uid), objectKey('thumb', uid)];
  const [photo, thumb] = await Promise.all(keys.map((k) => env.BUCKET.head(k)));
  if (!photo || !thumb) throw new HttpError(409, 'La foto no terminó de subir');
  if (photo.size > MAX_PHOTO || thumb.size > MAX_THUMB) {
    await env.BUCKET.delete(keys);
    throw new HttpError(413, 'La foto pesa demasiado');
  }
  const now = Date.now(), author = oneLine(name);
  const challenge = MISSIONS.some(([key]) => key === mission) ? mission : null;
  const [inserted] = await env.DB.batch([
    env.DB.prepare('INSERT INTO photos (uid, owner, name, width, height, bytes, created_at, mission) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (uid) DO NOTHING RETURNING *')
      .bind(uid, who.device, author, w, h, photo.size + thumb.size, now, challenge),
    env.DB.prepare('INSERT INTO guests (device, name, created_at) VALUES (?, ?, ?) ON CONFLICT (device) DO NOTHING').bind(who.device, author, now),
  ]);
  const row = inserted.results[0] || (await find());
  if (!row) throw new HttpError(409, 'Esa foto ya existe');
  return json(await view(env, who, cfg, row));
}

// El nombre es del dispositivo: si lo corrige, cambia también en las fotos que ya subió.
async function rename(req, env, who) {
  if (!who.device) throw new HttpError(401, 'Escanea el código QR para entrar');
  const name = oneLine((await body(req)).name);
  if (!/\p{L}/u.test(name)) throw new HttpError(400, 'Escribe tu nombre');
  await env.DB.batch([
    env.DB.prepare('INSERT INTO guests (device, name, created_at) VALUES (?, ?, ?) ON CONFLICT (device) DO UPDATE SET name = excluded.name').bind(who.device, name, Date.now()),
    env.DB.prepare('UPDATE photos SET name = ? WHERE owner = ? AND name <> ?').bind(name, who.device, name),
  ]);
  return json({ name });
}

async function readPhoto(env, who, id, kind) {
  // Los novios también abren las ocultas y las de la papelera
  const p = await env.DB.prepare(`SELECT uid FROM photos WHERE id = ? AND ${who.admin ? "state <> 'gone'" : 'deleted_at IS NULL'}`).bind(id).first();
  if (!p) throw new HttpError(404, 'Esta foto ya no está');
  const cfg = s3(env);
  if (cfg) return json({ url: await readUrl(cfg, kind, p.uid) });
  const obj = await env.BUCKET.get(objectKey(kind, p.uid));
  if (!obj) throw new HttpError(404, 'Esta foto ya no está');
  return new Response(obj.body, {
    headers: {
      'content-type': 'image/jpeg',
      'content-length': String(obj.size),
      'cache-control': 'private, max-age=43200, immutable',
      'x-content-type-options': 'nosniff',
    },
  });
}

async function removePhoto(env, who, id) {
  const p = await env.DB.prepare('SELECT uid, owner FROM photos WHERE id = ? AND deleted_at IS NULL').bind(id).first();
  if (!p) return json({ ok: true });
  if (!who.admin && p.owner !== who.device) throw new HttpError(403, 'Solo puedes borrar tus fotos');
  if (who.admin) { await setState(env, [id], 'trash'); return json({ ok: true }); }
  // Lo que borra un invitado se elimina de verdad. Primero los archivos: si fallan, se puede reintentar.
  await env.BUCKET.delete([objectKey('photo', p.uid), objectKey('thumb', p.uid)]);
  await env.DB.prepare("UPDATE photos SET state = 'gone', deleted_at = ? WHERE id = ? AND deleted_at IS NULL").bind(Date.now(), id).run();
  return json({ ok: true });
}

const IDS = 'id IN (SELECT value FROM json_each(?))';

async function setState(env, ids, state) {
  const list = JSON.stringify(ids), now = Date.now();
  if (state === 'gone') {
    // Solo desde la papelera, y primero los archivos
    const { results } = await env.DB.prepare(`SELECT id, uid FROM photos WHERE ${IDS} AND state = 'trash'`).bind(list).all();
    if (results.length) await env.BUCKET.delete(results.flatMap((p) => [objectKey('photo', p.uid), objectKey('thumb', p.uid)]));
    await env.DB.prepare(`UPDATE photos SET state = 'gone' WHERE ${IDS} AND state = 'trash'`).bind(JSON.stringify(results.map((p) => p.id))).run();
  } else if (state === 'live') {
    await env.DB.prepare(`UPDATE photos SET state = 'live', deleted_at = NULL, restored_at = ? WHERE ${IDS} AND state IN ('hidden', 'trash')`).bind(now, list).run();
  } else {
    await env.DB.prepare(`UPDATE photos SET state = ?, deleted_at = COALESCE(deleted_at, ?) WHERE ${IDS} AND state <> 'gone'`).bind(state, now, list).run();
  }
}

async function totals(env) {
  const [ev, states] = await env.DB.batch([
    env.DB.prepare('SELECT bytes FROM event WHERE id = 1'),
    env.DB.prepare("SELECT state, COUNT(*) AS n FROM photos WHERE state IN ('live', 'hidden', 'trash') GROUP BY state"),
  ]);
  return { bytes: ev.results[0].bytes, counts: { live: 0, hidden: 0, trash: 0, ...Object.fromEntries(states.results.map((x) => [x.state, x.n])) } };
}

// Invitados con sus totales. No se entrega `device`: con él se podría actuar en su nombre.
async function guestList(env) {
  const [guests, sums, challenges] = await env.DB.batch([
    env.DB.prepare('SELECT id, device, name FROM guests'),
    env.DB.prepare("SELECT owner, SUM(state = 'live') AS photos, SUM(CASE WHEN state = 'live' THEN likes ELSE 0 END) AS likes, GROUP_CONCAT(DISTINCT mission) AS missions FROM photos GROUP BY owner"),
    // Con MAX(id), SQLite toma uid de esa misma fila: la foto más reciente hace de portada
    env.DB.prepare("SELECT mission, uid, MAX(id) AS id, COUNT(*) AS photos FROM photos WHERE state = 'live' AND mission IS NOT NULL GROUP BY mission"),
  ]);
  const cfg = s3(env);
  const by = new Map(sums.results.map((x) => [x.owner, x]));
  return json({
    missions: await Promise.all(challenges.results.map(async ({ mission, uid, id, photos }) => ({ key: mission, photos, thumb: cfg ? await readUrl(cfg, 'thumb', uid) : `/api/photos/${id}/thumb` }))),
    guests: guests.results.map(({ id, device, name }) => {
    const x = by.get(device);
    return { id, name, photos: x?.photos ?? 0, likes: x?.likes ?? 0, missions: x?.missions ? x.missions.split(',') : [] };
    }),
  });
}

// Fotos del panel: por estado, nombre, invitado o reto, y orden por fecha o corazones
async function gallery(env, who, url) {
  const state = url.searchParams.get('state') || 'live';
  if (!['live', 'hidden', 'trash'].includes(state)) throw new HttpError(400, 'Petición no válida');
  const order = url.searchParams.get('sort') === 'likes' ? 'likes DESC, id DESC' : 'id DESC';
  const like = `%${clean(url.searchParams.get('q'), 40).replace(/[\\%_]/g, '\\$&')}%`;
  const guest = intParam(url, 'guest'), mission = url.searchParams.get('mission') || null;
  const { results } = await env.DB.prepare(
    `SELECT id, uid, name, mission, width AS w, height AS h, bytes, likes, created_at AS at,
       EXISTS (SELECT 1 FROM likes WHERE photo_id = photos.id AND device = ?1) AS liked FROM photos
     WHERE state = ?2 AND name LIKE ?3 ESCAPE '\\'
       AND (?4 IS NULL OR owner = (SELECT device FROM guests WHERE id = ?4)) AND (?5 IS NULL OR mission = ?5)
     ORDER BY ${order} LIMIT ?6 OFFSET ?7`,
  ).bind(who.device, state, like, guest, mission, GALLERY, intParam(url, 'offset') ?? 0).all();
  const cfg = s3(env);
  return json({
    photos: await Promise.all(results.map(async ({ uid, ...p }) => ({ ...p, liked: !!p.liked, thumb: cfg ? await readUrl(cfg, 'thumb', uid) : `/api/photos/${p.id}/thumb` }))),
    more: results.length === GALLERY,
    ...await totals(env),
  });
}

async function likePhoto(env, who, id, on) {
  if (!who.device) throw new HttpError(401, 'Escanea el código QR para entrar');
  const p = await env.DB.prepare('SELECT 1 FROM photos WHERE id = ? AND deleted_at IS NULL').bind(id).first();
  if (!p) throw new HttpError(404, 'Esta foto ya no está');
  const change = on
    ? env.DB.prepare('INSERT OR IGNORE INTO likes (photo_id, device, at) VALUES (?, ?, ?)').bind(id, who.device, Date.now())
    : env.DB.prepare('DELETE FROM likes WHERE photo_id = ? AND device = ?').bind(id, who.device);
  const [, row] = await env.DB.batch([change, env.DB.prepare('SELECT likes FROM photos WHERE id = ?').bind(id)]);
  return json({ likes: row.results[0].likes, liked: on });
}

const wishView = (who, w) => ({ id: w.id, name: w.name, text: w.text, at: w.created_at, mine: w.owner === who.device });

async function listWishes(env, who, url) {
  const [rows, count] = await env.DB.batch([
    env.DB.prepare('SELECT * FROM wishes WHERE id < ? ORDER BY id DESC LIMIT 50').bind(intParam(url, 'before') ?? Number.MAX_SAFE_INTEGER),
    env.DB.prepare('SELECT COUNT(*) AS n FROM wishes'),
  ]);
  return json({ wishes: rows.results.map((w) => wishView(who, w)), more: rows.results.length === 50, total: count.results[0].n });
}

async function addWish(req, env, who) {
  if (!who.device) throw new HttpError(401, 'Escanea el código QR para entrar');
  const b = await body(req);
  const text = clean(b.text, MAX_WISH);
  if (!text) throw new HttpError(400, 'Escribe tu mensaje');
  const [ev, mine] = await Promise.all([
    eventRow(env),
    env.DB.prepare('SELECT COUNT(*) AS n FROM wishes WHERE owner = ?').bind(who.device).first(),
  ]);
  if (!ev.uploads_open) throw new HttpError(403, 'Los novios ya cerraron el libro de deseos');
  if (mine.n >= WISHES_PER_DEVICE) throw new HttpError(429, 'Ya dejaste muchos mensajes');
  const row = await env.DB.prepare('INSERT INTO wishes (owner, name, text, created_at) VALUES (?, ?, ?, ?) RETURNING *')
    .bind(who.device, oneLine(b.name), text, Date.now()).first();
  return json(wishView(who, row));
}

async function removeWish(env, who, id) {
  const w = await env.DB.prepare('SELECT owner FROM wishes WHERE id = ?').bind(id).first();
  if (w && !who.admin && w.owner !== who.device) throw new HttpError(403, 'Solo puedes borrar tus mensajes');
  if (w) await env.DB.prepare('DELETE FROM wishes WHERE id = ?').bind(id).run();
  return json({ ok: true });
}

async function adminRoute(req, env, who, path, url) {
  if (path === '/api/admin' && req.method === 'GET') {
    const [ev, sums] = await Promise.all([eventRow(env), totals(env)]);
    return json({
      ...sums,
      couple: env.COUPLE, open: !!ev.uploads_open,
      maxBytes: Number(env.MAX_TOTAL_GB) * 1e9,
      guestUrl: guestUrl(env, url),
    });
  }
  if (path === '/api/admin/open' && req.method === 'PUT') {
    const { open } = await body(req);
    await env.DB.prepare('UPDATE event SET uploads_open = ? WHERE id = 1').bind(open ? 1 : 0).run();
    return json({ open: !!open });
  }
  if (path === '/api/admin/photos' && req.method === 'GET') {
    const { results } = await env.DB.prepare(
      "SELECT id, name, bytes, created_at AS at, state = 'hidden' AS hidden FROM photos WHERE id > ? AND state IN ('live', 'hidden') ORDER BY id LIMIT 1000",
    ).bind(intParam(url, 'after') ?? 0).all();
    return json({ photos: results, more: results.length === 1000 });
  }
  if (path === '/api/admin/guests' && req.method === 'GET') return guestList(env);
  if (path === '/api/admin/gallery' && req.method === 'GET') return gallery(env, who, url);
  if (path === '/api/admin/photos' && req.method === 'PUT') {
    const { ids, state } = await body(req);
    if (!Array.isArray(ids) || !ids.length || ids.length > 200 || !ids.every((n) => inRange(n, Number.MAX_SAFE_INTEGER))
      || !['live', 'hidden', 'trash', 'gone'].includes(state)) throw new HttpError(400, 'Petición no válida');
    await setState(env, ids, state);
    return json(await totals(env));
  }
  throw new HttpError(404, 'No existe');
}

async function route(req, env) {
  const url = new URL(req.url);
  const path = url.pathname;
  const m = req.method;
  if (!env.GUEST_KEY || !env.ADMIN_KEY) throw new HttpError(500, 'Faltan los secretos GUEST_KEY y ADMIN_KEY');
  if (path === '/api/enter' && m === 'POST') return enter(req, env, url);

  const who = await identify(req, env);
  if (path === '/api/me' && m === 'GET') return json(await about(env, url, who.admin, who.device));
  if (path === '/api/me' && m === 'PUT') return rename(req, env, who);
  if (path === '/api/photos' && m === 'GET') return list(env, who, url);
  if (path === '/api/photos' && m === 'POST') return finishUpload(req, env, who);
  if (path === '/api/uploads' && m === 'POST') return startUpload(env);

  let match = path.match(/^\/api\/uploads\/([0-9a-f-]{36})\/(photo|thumb)$/);
  if (match && m === 'PUT') return proxyUpload(req, env, match[1], match[2]);
  match = path.match(/^\/api\/photos\/(\d{1,15})(?:\/(photo|thumb))?$/);
  if (match && match[2] && m === 'GET') return readPhoto(env, who, Number(match[1]), match[2]);
  if (match && !match[2] && m === 'DELETE') return removePhoto(env, who, Number(match[1]));

  match = path.match(/^\/api\/photos\/(\d{1,15})\/like$/);
  if (match && (m === 'PUT' || m === 'DELETE')) return likePhoto(env, who, Number(match[1]), m === 'PUT');
  if (path === '/api/wishes' && m === 'GET') return listWishes(env, who, url);
  if (path === '/api/wishes' && m === 'POST') return addWish(req, env, who);
  match = path.match(/^\/api\/wishes\/(\d{1,15})$/);
  if (match && m === 'DELETE') return removeWish(env, who, Number(match[1]));

  if (path === '/api/admin' || path.startsWith('/api/admin/')) {
    if (!who.admin) throw new HttpError(403, 'Solo para los novios');
    return adminRoute(req, env, who, path, url);
  }
  throw new HttpError(404, 'No existe');
}

export default {
  async fetch(req, env) {
    try {
      return await route(req, env);
    } catch (e) {
      const known = e instanceof HttpError;
      if (!known) console.error(e);
      return Response.json(
        { error: known ? e.message : 'Algo falló. Inténtalo de nuevo.' },
        { status: known ? e.status : 500, headers: { 'cache-control': 'no-store' } },
      );
    }
  },
};
