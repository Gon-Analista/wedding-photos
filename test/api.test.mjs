import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PORT = 8799, BASE = `http://localhost:${PORT}`;
const dir = mkdtempSync(join(tmpdir(), 'fotos-'));
const bin = 'node_modules/wrangler/bin/wrangler.js';
let server;

class Client {
  jar = {};
  async req(path, { method = 'GET', data, raw } = {}) {
    const res = await fetch(BASE + path, {
      method, redirect: 'manual',
      headers: { cookie: Object.entries(this.jar).map(([k, v]) => `${k}=${v}`).join('; '), ...(data ? { 'content-type': 'application/json' } : {}) },
      body: raw ?? (data ? JSON.stringify(data) : undefined),
    });
    for (const c of res.headers.getSetCookie()) { const [kv] = c.split(';'); const i = kv.indexOf('='); this.jar[kv.slice(0, i)] = kv.slice(i + 1); }
    return res;
  }
  async enter(key) { const r = await this.req('/api/enter', { method: 'POST', data: { key } }); assert.equal(r.status, 200); return this; }
  async upload(name = 'Eva') {
    const up = await (await this.req('/api/uploads', { method: 'POST' })).json();
    for (const k of ['photo', 'thumb']) assert.equal((await this.req(up[k], { method: 'PUT', raw: Buffer.alloc(1000, 7) })).status, 200);
    const data = { uid: up.uid, name, w: 40, h: 30 };
    const res = await this.req('/api/photos', { method: 'POST', data });
    assert.equal(res.status, 200);
    return { ...(await res.json()), data };
  }
  list = async (q = '') => (await this.req('/api/photos' + q)).json();
}

before(async () => {
  const vars = join(dir, 'vars');
  writeFileSync(vars, 'GUEST_KEY=g-key\nADMIN_KEY=a-key\n');
  execFileSync('node', [bin, 'd1', 'migrations', 'apply', 'DB', '--local', '--persist-to', dir], { stdio: 'pipe', env: { ...process.env, CI: '1' } });
  server = spawn('node', [bin, 'dev', '--port', String(PORT), '--persist-to', dir, '--env-file', vars, '--inspector-port', '0'], { stdio: 'ignore' });
  for (let i = 0; i < 100; i++) {
    try { await fetch(BASE + '/api/me'); return; } catch { await new Promise((r) => setTimeout(r, 200)); }
  }
  throw new Error('El servidor no arrancó');
});
after(() => { server?.kill(); rmSync(dir, { recursive: true, force: true }); });

test('sin clave no se entra', async () => {
  const c = new Client();
  for (const p of ['/api/me', '/api/photos', '/api/admin', '/api/photos/1/photo']) assert.equal((await c.req(p)).status, 401);
  assert.equal((await c.req('/api/enter', { method: 'POST', data: { key: 'mala' } })).status, 401);
  assert.equal((await c.req('/api/uploads', { method: 'POST' })).status, 401);
});

test('un invitado sube, todos ven, y solo el dueño o los novios borran', async () => {
  const eva = await new Client().enter('g-key'), leo = await new Client().enter('g-key'), novios = await new Client().enter('a-key');
  const before = await leo.list();
  const p = await eva.upload('  Eva\u0000  ');
  assert.equal(p.name, 'Eva');

  const seen = await leo.list(`?after=${before.photos[0]?.id ?? 0}`);
  assert.deepEqual(seen.photos.map((x) => [x.id, x.mine]), [[p.id, false]]);
  assert.equal(seen.total, before.total + 1);
  assert.equal((await (await leo.req(`/api/photos/${p.id}/photo`)).arrayBuffer()).byteLength, 1000);

  // Confirmar dos veces (reintento con mala señal) no duplica
  assert.equal((await (await eva.req('/api/photos', { method: 'POST', data: p.data })).json()).id, p.id);
  assert.equal((await leo.list()).total, before.total + 1);

  assert.equal((await leo.req(`/api/photos/${p.id}`, { method: 'DELETE' })).status, 403);
  assert.equal((await eva.req(`/api/photos/${p.id}`, { method: 'DELETE' })).status, 200);
  const later = await leo.list(`?after=${p.id}&since=${seen.now}`);
  assert.deepEqual(later.deleted, [p.id]);
  assert.equal(later.total, before.total);
  assert.equal((await leo.req(`/api/photos/${p.id}/photo`)).status, 404);

  const q = await eva.upload();
  assert.equal((await novios.req(`/api/photos/${q.id}`, { method: 'DELETE' })).status, 200);
});

test('no se confirma una foto que no llegó, ni una demasiado grande', async () => {
  const c = await new Client().enter('g-key');
  const up = await (await c.req('/api/uploads', { method: 'POST' })).json();
  assert.equal((await c.req('/api/photos', { method: 'POST', data: { uid: up.uid, w: 1, h: 1 } })).status, 409);
  assert.equal((await c.req(up.thumb, { method: 'PUT', raw: Buffer.alloc(500 * 1024) })).status, 413);
});

test('panel: solo novios, cerrar subida y paginación', async () => {
  const c = await new Client().enter('g-key'), novios = await new Client().enter('a-key');
  assert.equal((await c.req('/api/admin')).status, 403);
  for (let i = 0; i < 43; i++) await c.upload(`n${i}`);
  const one = await c.list(), two = await c.list(`?before=${one.photos.at(-1).id}`);
  assert.equal(one.photos.length, 40); assert.equal(one.more, true);
  assert.equal(two.photos.length, 3); assert.equal(two.more, false);
  const info = await (await novios.req('/api/admin')).json();
  assert.equal(info.photos, 43); assert.equal(info.bytes, 43 * 2000);
  assert.equal(info.guestUrl, `${BASE}/#g-key`);
  assert.equal((await (await novios.req('/api/admin/photos')).json()).photos.length, 43);

  await novios.req('/api/admin/open', { method: 'PUT', data: { open: false } });
  assert.equal((await c.req('/api/uploads', { method: 'POST' })).status, 403);
  assert.equal((await c.list()).open, false);
  await novios.req('/api/admin/open', { method: 'PUT', data: { open: true } });
});

test('corazones: uno por persona, se quitan y llegan a los demás', async () => {
  const eva = await new Client().enter('g-key'), leo = await new Client().enter('g-key'), novios = await new Client().enter('a-key');
  const p = await eva.upload();
  const { now } = await eva.list();
  const like = async (c, method) => (await c.req(`/api/photos/${p.id}/like`, { method })).json();
  assert.deepEqual(await like(leo, 'PUT'), { likes: 1, liked: true });
  assert.deepEqual(await like(leo, 'PUT'), { likes: 1, liked: true });
  assert.deepEqual(await like(eva, 'PUT'), { likes: 2, liked: true });
  const seen = await eva.list(`?after=${p.id}&since=${now}`);
  assert.deepEqual(seen.likes, [{ id: p.id, likes: 2 }]);
  assert.equal((await (await novios.req('/api/admin/top')).json()).photos[0].id, p.id);
  assert.deepEqual(await like(leo, 'DELETE'), { likes: 1, liked: false });
  assert.deepEqual(await like(leo, 'DELETE'), { likes: 1, liked: false });
  const mine = (await eva.list()).photos.find((x) => x.id === p.id), his = (await leo.list()).photos.find((x) => x.id === p.id);
  assert.deepEqual([mine.liked, his.liked, his.likes], [true, false, 1]);
  await eva.req(`/api/photos/${p.id}`, { method: 'DELETE' });
  assert.equal((await leo.req(`/api/photos/${p.id}/like`, { method: 'PUT' })).status, 404);
  assert.equal((await leo.req('/api/admin/top')).status, 403);
});

test('libro de deseos: escribir, leer y borrar', async () => {
  const eva = await new Client().enter('g-key'), leo = await new Client().enter('g-key'), novios = await new Client().enter('a-key');
  const post = (c, data) => c.req('/api/wishes', { method: 'POST', data });
  assert.equal((await post(eva, { text: '  \u0000 ' })).status, 400);
  const w = await (await post(eva, { name: 'Eva', text: ' ¡Que sean\nmuy felices! ' + 'x'.repeat(500) })).json();
  assert.equal(w.text.length, 400);
  assert.ok(w.text.startsWith('¡Que sean\nmuy felices!'));
  const seen = await (await leo.req('/api/wishes')).json();
  assert.deepEqual([seen.total, seen.wishes[0].id, seen.wishes[0].mine], [1, w.id, false]);
  assert.equal((await leo.req(`/api/wishes/${w.id}`, { method: 'DELETE' })).status, 403);
  assert.equal((await novios.req(`/api/wishes/${w.id}`, { method: 'DELETE' })).status, 200);
  await novios.req('/api/admin/open', { method: 'PUT', data: { open: false } });
  assert.equal((await post(eva, { text: 'hola' })).status, 403);
  await novios.req('/api/admin/open', { method: 'PUT', data: { open: true } });
  for (let i = 0; i < 20; i++) assert.equal((await post(leo, { text: `m${i}` })).status, 200);
  assert.equal((await post(leo, { text: 'otro' })).status, 429);
  assert.equal((await new Client().req('/api/wishes')).status, 401);
});
