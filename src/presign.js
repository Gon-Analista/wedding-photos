// URLs firmadas (AWS SigV4 en la query) para que el navegador hable directo con R2.
const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const uri = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());

async function hmac(key, msg) {
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return crypto.subtle.sign('HMAC', k, enc.encode(msg));
}

let cached = { id: '', key: null };
async function signingKey(secret, day) {
  const id = secret + day;
  if (cached.id !== id) {
    let k = enc.encode('AWS4' + secret);
    for (const part of [day, 'auto', 's3', 'aws4_request']) k = await hmac(k, part);
    cached = { id, key: await crypto.subtle.importKey('raw', k, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']) };
  }
  return cached.key;
}

/**
 * cfg: { endpoint, bucket, accessKeyId, secretAccessKey }
 * headers: cabeceras que el navegador deberá mandar idénticas.
 */
export async function presign(cfg, method, key, { expires, headers = {}, query = {}, now = Date.now() }) {
  const url = new URL(cfg.endpoint);
  const date = new Date(now).toISOString().replace(/[-:]|\.\d{3}/g, '');
  const day = date.slice(0, 8);
  const scope = `${day}/auto/s3/aws4_request`;
  const all = { ...headers, host: url.host };
  const names = Object.keys(all).sort();
  const params = {
    ...query,
    'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
    'X-Amz-Credential': `${cfg.accessKeyId}/${scope}`,
    'X-Amz-Date': date,
    'X-Amz-Expires': String(expires),
    'X-Amz-SignedHeaders': names.join(';'),
  };
  const qs = Object.keys(params).sort().map((k) => `${uri(k)}=${uri(params[k])}`).join('&');
  const path = '/' + [cfg.bucket, ...key.split('/')].map(uri).join('/');
  const canonical = [method, path, qs, ...names.map((n) => `${n}:${all[n]}`), '', names.join(';'), 'UNSIGNED-PAYLOAD'].join('\n');
  const digest = hex(await crypto.subtle.digest('SHA-256', enc.encode(canonical)));
  const toSign = ['AWS4-HMAC-SHA256', date, scope, digest].join('\n');
  const sig = hex(await crypto.subtle.sign('HMAC', await signingKey(cfg.secretAccessKey, day), enc.encode(toSign)));
  return `${url.origin}${path}?${qs}&X-Amz-Signature=${sig}`;
}
