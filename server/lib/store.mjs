// Key-value storage.
// On Vercel: Upstash Redis (add it from the project's Storage tab). Locally (dev-server.mjs sets LK_LOCAL_DATA): plain files in .data/
import { promises as fs } from 'node:fs';
import path from 'node:path';

export async function getStoreFor(name) {
  return process.env.LK_LOCAL_DATA ? fileStore(name) : redisStore(name);
}

// Upstash's REST API: one POST per command, so no client library is needed.
function redisStore(name) {

  console.log('REDIS ENV CHECK:', {
  hasKvUrl: !!process.env.KV_REST_API_URL,
  hasKvToken: !!process.env.KV_REST_API_TOKEN,
  hasUpstashUrl: !!process.env.UPSTASH_REDIS_REST_URL,
  hasUpstashToken: !!process.env.UPSTASH_REDIS_REST_TOKEN,
});
  
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) throw new Error('No database connected: add Upstash Redis to the Vercel project (KV_REST_API_URL / KV_REST_API_TOKEN).');
  const run = async (...command) => {
    const res = await fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(command) });
    const out = await res.json().catch(() => ({}));
    if (!res.ok || out.error) throw new Error(`Database ${command[0]} failed: ${out.error || res.status}`);
    return out.result;
  };
  const ns = `lk:${name}:`;
  const expiry = name === 'lk-ratelimit' ? ['EX', 900] : [];   // old attempt counters clean themselves up
  const getJSON = async key => { const t = await run('GET', ns + key); return t == null ? null : JSON.parse(t); };
  const setJSON = (key, val) => run('SET', ns + key, JSON.stringify(val), ...expiry);
  return {
    getJSON,
    setJSON,
    async getBytes(key) {
      const r = await getJSON(key);
      return r ? { data: new Uint8Array(Buffer.from(r.data, 'base64')), metadata: r.metadata || {} } : null;
    },
    setBytes: (key, data, metadata) => setJSON(key, { data: Buffer.from(data).toString('base64'), metadata }),
    delete: key => run('DEL', ns + key),
    async list(prefix = '') {
      const keys = new Set();
      let cursor = '0';
      do {
        const [next, batch] = await run('SCAN', cursor, 'MATCH', `${ns}${prefix}*`, 'COUNT', 500);
        cursor = String(next);
        batch.forEach(k => keys.add(k.slice(ns.length)));
      } while (cursor !== '0');
      return [...keys];
    },
  };
}

function fileStore(name) {
  const dir = path.join(process.env.LK_LOCAL_DATA, name);
  const file = key => path.join(dir, encodeURIComponent(key));
  const read = async (p, enc) => { try { return await fs.readFile(p, enc); } catch { return null; } };
  return {
    async getJSON(key) { const t = await read(file(key), 'utf8'); return t == null ? null : JSON.parse(t); },
    async setJSON(key, val) { await fs.mkdir(dir, { recursive: true }); await fs.writeFile(file(key), JSON.stringify(val)); },
    async getBytes(key) {
      const data = await read(file(key)); if (!data) return null;
      const meta = await read(file(key) + '.meta', 'utf8');
      return { data: new Uint8Array(data), metadata: meta ? JSON.parse(meta) : {} };
    },
    async setBytes(key, data, metadata) {
      await fs.mkdir(dir, { recursive: true });
      await fs.writeFile(file(key), Buffer.from(data));
      await fs.writeFile(file(key) + '.meta', JSON.stringify(metadata || {}));
    },
    async delete(key) { await fs.rm(file(key), { force: true }); await fs.rm(file(key) + '.meta', { force: true }); },
    async list(prefix = '') {
      try { return (await fs.readdir(dir)).filter(f => !f.endsWith('.meta')).map(decodeURIComponent).filter(k => k.startsWith(prefix)); }
      catch { return []; }
    },
  };
}
