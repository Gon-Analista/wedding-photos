// Alternativa a `npm run deploy` para redes donde no se pueden subir los assets de Workers
// (por ejemplo, un proxy que reescribe Authorization): mete public/ dentro del propio Worker.
// Genera dist/ con el Worker y su configuración. Uso: npm run deploy:inline
import { execSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { extname, join } from 'node:path';

execSync('npm run css', { stdio: 'inherit' });
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };

const rules = [];
for (const line of readFileSync('public/_headers', 'utf8').split('\n')) {
  if (/^\//.test(line)) rules.push([line.trim().replace(/\*$/, ''), {}]);
  else if (line.trim()) { const i = line.indexOf(':'); rules.at(-1)[1][line.slice(0, i).trim().toLowerCase()] = line.slice(i + 1).trim(); }
}

const files = {};
for (const f of readdirSync('public', { recursive: true, withFileTypes: true })) {
  if (!f.isFile() || f.name === '_headers') continue;
  const path = '/' + join(f.parentPath, f.name).split(/[\\/]/).slice(1).join('/');
  const type = TYPES[extname(f.name)];
  if (!type) throw new Error(`Tipo de archivo sin definir: ${path}`);
  const data = readFileSync(join('public', path));
  const headers = Object.assign({ 'cache-control': 'public, max-age=0, must-revalidate' }, ...rules.filter(([p]) => path.startsWith(p)).map(([, h]) => h));
  files[path.replace(/(?:index)?\.html$/, '')] = [`"${createHash('sha256').update(data).digest('hex').slice(0, 20)}"`, { ...headers, 'content-type': type }, data.toString('base64')];
}

mkdirSync('dist', { recursive: true });
writeFileSync('dist/files.js', `export default ${JSON.stringify(files)};\n`);
writeFileSync('dist/worker.js', `import app from '../src/worker.js';
import files from './files.js';
export default {
  async fetch(req, env) {
    const { pathname } = new URL(req.url);
    if (pathname.startsWith('/api/')) return app.fetch(req, env);
    const file = Object.hasOwn(files, pathname) ? files[pathname] : null;
    if (!file) return new Response('No existe', { status: 404 });
    if (req.method !== 'GET' && req.method !== 'HEAD') return new Response(null, { status: 405 });
    const headers = { ...file[1], etag: file[0] };
    if ((req.headers.get('if-none-match') || '').replace('W/', '') === file[0]) return new Response(null, { status: 304, headers });
    return new Response(req.method === 'HEAD' ? null : Uint8Array.fromBase64(file[2]), { headers });
  },
};
`);
const config = JSON.parse(readFileSync('wrangler.jsonc', 'utf8').replace(/^\s*\/\/.*$/gm, '').replace(/,(\s*[}\]])/g, '$1'));
delete config.assets; delete config.build; delete config.$schema;
config.main = 'worker.js';
config.d1_databases[0].migrations_dir = '../migrations';
writeFileSync('dist/wrangler.json', JSON.stringify(config, null, 2));
console.log(`${Object.keys(files).length} archivos empaquetados en dist/`);
