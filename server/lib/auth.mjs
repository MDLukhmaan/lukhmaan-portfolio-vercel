// Password hashing (scrypt), signed session tokens (HMAC-SHA256) and login rate limiting.
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { getStoreFor } from './store.mjs';

const scrypt = promisify(crypto.scrypt);
const N = 16384, R = 8, P = 1, KEYLEN = 64;
export const SESSION_HOURS = 8;
const COOKIE = 'lk_session';

export async function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(pw, salt, KEYLEN, { N, r: R, p: P });
  return `scrypt$${N}$${R}$${P}$${salt.toString('base64')}$${Buffer.from(key).toString('base64')}`;
}

export async function verifyPassword(pw, stored) {
  if (!stored || typeof pw !== 'string') return false;
  const [alg, n, r, p, saltB64, keyB64] = stored.split('$');
  if (alg !== 'scrypt') return false;
  const expected = Buffer.from(keyB64, 'base64');
  const key = await scrypt(pw, Buffer.from(saltB64, 'base64'), expected.length, { N: +n, r: +r, p: +p });
  return crypto.timingSafeEqual(Buffer.from(key), expected);
}

export function passwordProblem(pw) {
  if (typeof pw !== 'string' || pw.length < 10) return 'Use at least 10 characters.';
  if (pw.length > 200) return 'That password is too long.';
  if (!/[a-z]/.test(pw) || !/[A-Z]/.test(pw) || !/\d/.test(pw) || !/[^A-Za-z0-9]/.test(pw))
    return 'Mix upper and lower case letters, a number and a symbol.';
  return null;
}

/* ---------- stored auth state ---------- */
// The password hash lives in the database once it has been reset or changed; until then ADMIN_PASSWORD_HASH (env) is used.
export async function getAuthState() {
  const st = await getStoreFor('lk-auth');
  const saved = (await st.getJSON('state')) || {};
  return {
    hash: saved.hash || process.env.ADMIN_PASSWORD_HASH || '',
    sessionVersion: saved.sessionVersion || 1,
  };
}
export async function saveAuthState(patch) {
  const st = await getStoreFor('lk-auth');
  const cur = (await st.getJSON('state')) || {};
  await st.setJSON('state', { ...cur, ...patch, updatedAt: new Date().toISOString() });
}

export const adminEmail = () => (process.env.ADMIN_EMAIL || '').trim().toLowerCase();

/* ---------- sessions ---------- */
function secret() {
  const s = process.env.SESSION_SECRET || '';
  if (s.length < 32) throw new Error('SESSION_SECRET is missing or shorter than 32 characters.');
  return s;
}
const b64u = b => Buffer.from(b).toString('base64url');
const sign = data => crypto.createHmac('sha256', secret()).update(data).digest('base64url');

export function makeSession(email, version) {
  const body = b64u(JSON.stringify({ e: email, v: version, exp: Date.now() + SESSION_HOURS * 3600e3 }));
  return `${body}.${sign(body)}`;
}

export async function readSession(req) {
  const raw = (req.headers.get('cookie') || '').split(/;\s*/).find(c => c.startsWith(COOKIE + '='));
  if (!raw) return null;
  const [body, mac] = raw.slice(COOKIE.length + 1).split('.');
  if (!body || !mac) return null;
  const good = sign(body);
  if (mac.length !== good.length || !crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(good))) return null;
  let data; try { data = JSON.parse(Buffer.from(body, 'base64url').toString()); } catch { return null; }
  if (!data || data.exp < Date.now() || data.e !== adminEmail()) return null;
  const { sessionVersion } = await getAuthState();
  return data.v === sessionVersion ? data : null;
}

export function sessionCookie(req, token, maxAge) {
  const secure = new URL(req.url).protocol === 'https:' ? '; Secure' : '';
  return `${COOKIE}=${token}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`;
}

/* ---------- rate limiting (per IP + action) ---------- */
const WINDOW = 15 * 60e3;
export async function tooMany(ip, action, limit) {
  const st = await getStoreFor('lk-ratelimit');
  const rec = await st.getJSON(`${action}:${ip}`);
  return !!(rec && Date.now() - rec.first < WINDOW && rec.count >= limit);
}
export async function hit(ip, action) {
  const st = await getStoreFor('lk-ratelimit');
  const key = `${action}:${ip}`;
  const rec = await st.getJSON(key);
  const fresh = !rec || Date.now() - rec.first >= WINDOW;
  await st.setJSON(key, fresh ? { first: Date.now(), count: 1 } : { ...rec, count: rec.count + 1 });
}
export async function clearHits(ip, action) {
  const st = await getStoreFor('lk-ratelimit');
  await st.delete(`${action}:${ip}`);
}

/* ---------- password reset tokens ---------- */
const sha = t => crypto.createHash('sha256').update(t).digest('hex');
export async function createResetToken() {
  const token = crypto.randomBytes(32).toString('base64url');
  const st = await getStoreFor('lk-auth');
  await st.setJSON('reset', { hash: sha(token), exp: Date.now() + 30 * 60e3 });
  return token;
}
export async function consumeResetToken(token) {
  if (typeof token !== 'string' || token.length < 20) return false;
  const st = await getStoreFor('lk-auth');
  const rec = await st.getJSON('reset');
  if (!rec || rec.exp < Date.now()) return false;
  const a = Buffer.from(sha(token)), b = Buffer.from(rec.hash);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  await st.delete('reset');
  return true;
}
