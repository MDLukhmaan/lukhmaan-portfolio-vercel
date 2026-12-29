// Portfolio API (every route under /api/*)
//
//   GET    /api/content            public: the published content (204 until something is published)
//   PUT    /api/content            admin:  publish new content
//   GET    /api/history            admin:  earlier published versions
//   GET    /api/history/:key       admin:  one earlier version
//   POST   /api/login              { email, password }
//   POST   /api/logout
//   GET    /api/session            admin:  who is signed in
//   POST   /api/forgot             { email }  -> emails a one-time reset link
//   POST   /api/reset              { token, password }
//   POST   /api/password           admin:  { current, next }
//   POST   /api/media              admin:  raw file body (images or PDF), returns { url }
//   GET    /api/media/:key         public: an uploaded file
//   POST   /api/contact            public: contact-form message (saved to the inbox, then emailed)
//   GET    /api/messages           admin:  inbox
//   PATCH  /api/messages/:id       admin:  { read }
//   DELETE /api/messages/:id       admin
import crypto from 'node:crypto';
import { getStoreFor } from './lib/store.mjs';
import {
  adminEmail, getAuthState, saveAuthState, verifyPassword, hashPassword, passwordProblem,
  makeSession, readSession, sessionCookie, SESSION_HOURS,
  tooMany, hit, clearHits, createResetToken, consumeResetToken,
} from './lib/auth.mjs';
import { sendResetEmail, sendContactEmail, mailConfigured } from './lib/mail.mjs';

const EMAIL_RX = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;
const MSG_ID = /^\d{13}-[a-f0-9]{8}$/;
const clean = (s, max) => String(s ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max);

const MAX_CONTENT = 1.5 * 1024 * 1024;
const MAX_UPLOAD = 4 * 1024 * 1024;   // Vercel refuses request bodies over 4.5 MB
const UPLOAD_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'application/pdf': 'pdf' };
// check the file's first bytes, so a renamed file can't pass as an image or PDF
const starts = (b, bytes, at = 0) => bytes.every((x, i) => b[at + i] === x);
const ascii = s => [...s].map(c => c.charCodeAt(0));
function looksLike(type, b) {
  switch (type) {
    case 'image/jpeg': return starts(b, [0xff, 0xd8, 0xff]);
    case 'image/png': return starts(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    case 'image/gif': return starts(b, ascii('GIF8'));
    case 'image/webp': return starts(b, ascii('RIFF')) && starts(b, ascii('WEBP'), 8);
    case 'application/pdf': return starts(b, ascii('%PDF-'));
    default: return false;
  }
}
const SECTIONS = ['site', 'home', 'about', 'work', 'experience', 'contact'];

const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), {
  status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex', ...headers },
});
const fail = (status, error) => json({ error }, status);
const sleep = ms => new Promise(r => setTimeout(r, ms));
// public address used in emailed links
const siteUrl = url => (process.env.SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : url.origin)).replace(/\/+$/, '');

export default async (req, context) => {
  const url = new URL(req.url);
  const route = url.pathname.replace(/^\/api\/?/, '').replace(/\/+$/, '');
  const method = req.method;
  const ip = context?.ip || req.headers.get('x-real-ip') || req.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'local';

  try {
    // Mutating requests must come from our dashboard script (custom header: blocks cross-site form posts).
    if (method !== 'GET' && method !== 'HEAD' && req.headers.get('x-lk-dashboard') !== '1') return fail(403, 'Blocked.');

    /* ---------- public ---------- */
    if (route === 'content' && method === 'GET') {
      // no database connected yet: the pages simply show their built-in content
      const c = await getStoreFor('lk-content').then(st => st.getJSON('published')).catch(e => { console.error(e.message); return null; });
      return c ? json(c) : new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
    }
    if (route.startsWith('media/') && method === 'GET') {
      const key = route.slice(6);
      if (!/^[a-z0-9-]+\.(jpg|png|webp|gif|pdf)$/.test(key)) return fail(404, 'Not found.');
      const f = await (await getStoreFor('lk-media')).getBytes(key);
      if (!f) return fail(404, 'Not found.');
      return new Response(f.data, { headers: {
        'Content-Type': f.metadata.type || 'application/octet-stream',
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
        'Content-Disposition': `inline; filename="${(f.metadata.name || key).replace(/[^\w.-]/g, '_')}"`,
      } });
    }

    /* ---------- contact form (public) ---------- */
    if (route === 'contact' && method === 'POST') {
      const b = await req.json().catch(() => ({}));
      const ok = json({ ok: true });
      // bots: filled the hidden field, or submitted faster than a person can type
      if (b['bot-field'] || (b.t && Date.now() - Number(b.t) < 2500)) { await sleep(600); return ok; }
      if (await tooMany(ip, 'contact', 5)) return fail(429, 'You have sent several messages already. Please try again in a little while, or email me directly.');
      const m = {
        name: clean(b.name, 100), email: clean(b.email, 200).toLowerCase(),
        topic: clean(b.topic, 60) || 'General', message: clean(b.message, 5000),
      };
      if (!m.name || !m.message) return fail(400, 'Please fill in your name and message.');
      if (!EMAIL_RX.test(m.email)) return fail(400, 'Please enter a valid email address.');
      if (m.message.length < 2) return fail(400, 'Your message is a little short.');
      await hit(ip, 'contact');
      const id = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
      const msg = { id, ...m, at: new Date().toISOString(), read: false, emailed: false };
      const st = await getStoreFor('lk-messages');
      await st.setJSON(`msg/${id}`, msg);          // saved first, so a message is never lost
      try {
        const content = await (await getStoreFor('lk-content')).getJSON('published');
        const to = process.env.CONTACT_TO || content?.site?.email || adminEmail();
        const base = siteUrl(url);
        if (to && (await sendContactEmail(to, msg, `${base}/dashboard`)) === 'sent') { msg.emailed = true; await st.setJSON(`msg/${id}`, msg); }
      } catch (e) { console.error('contact email failed (message is saved in the dashboard inbox):', e.message); }
      return ok;
    }

    /* ---------- auth ---------- */
    if (route === 'login' && method === 'POST') {
      if (await tooMany(ip, 'login', 5)) return fail(429, 'Too many attempts. Try again in 15 minutes.');
      const { email, password } = await req.json().catch(() => ({}));
      const { hash, sessionVersion } = await getAuthState();
      if (!adminEmail() || !hash) return fail(503, 'The dashboard is not set up yet (ADMIN_EMAIL / ADMIN_PASSWORD_HASH).');
      const okEmail = String(email || '').trim().toLowerCase() === adminEmail();
      const okPass = await verifyPassword(String(password || ''), hash);
      if (!okEmail || !okPass) {
        await hit(ip, 'login'); await sleep(400);
        return fail(401, 'Email or password is incorrect.');
      }
      await clearHits(ip, 'login');
      return json({ email: adminEmail() }, 200, { 'Set-Cookie': sessionCookie(req, makeSession(adminEmail(), sessionVersion), SESSION_HOURS * 3600) });
    }
    if (route === 'logout' && method === 'POST') {
      return json({ ok: true }, 200, { 'Set-Cookie': sessionCookie(req, '', 0) });
    }
    if (route === 'forgot' && method === 'POST') {
      if (await tooMany(ip, 'forgot', 3)) return fail(429, 'Too many requests. Try again in 15 minutes.');
      await hit(ip, 'forgot');
      const { email } = await req.json().catch(() => ({}));
      const generic = { ok: true, message: 'If that email belongs to the dashboard, a reset link is on its way. It expires in 30 minutes.' };
      if (String(email || '').trim().toLowerCase() !== adminEmail()) { await sleep(500); return json(generic); }
      if (!mailConfigured() && !process.env.LK_LOCAL_DATA) return fail(503, 'Email is not set up on the server yet, so no reset link can be sent.');
      const token = await createResetToken();
      const base = siteUrl(url);
      try { await sendResetEmail(adminEmail(), `${base}/dashboard?reset=${token}`); }
      catch (e) { console.error('reset email failed:', e.message); return fail(502, 'The reset email could not be sent. Check the email settings on the server.'); }
      return json(generic);
    }
    if (route === 'reset' && method === 'POST') {
      if (await tooMany(ip, 'reset', 5)) return fail(429, 'Too many attempts. Try again in 15 minutes.');
      const { token, password } = await req.json().catch(() => ({}));
      const problem = passwordProblem(password);
      if (problem) return fail(400, problem);
      if (!(await consumeResetToken(token))) { await hit(ip, 'reset'); return fail(400, 'This reset link is invalid or has expired. Ask for a new one.'); }
      const { sessionVersion } = await getAuthState();
      await saveAuthState({ hash: await hashPassword(password), sessionVersion: sessionVersion + 1 }); // signs out every old session
      return json({ ok: true });
    }

    /* ---------- everything below needs a valid session ---------- */
    const session = await readSession(req);
    if (!session) return fail(401, 'Please sign in.');

    if (route === 'session' && method === 'GET') return json({ email: session.e, expires: session.exp });

    if (route === 'password' && method === 'POST') {
      const { current, next } = await req.json().catch(() => ({}));
      const { hash, sessionVersion } = await getAuthState();
      if (!(await verifyPassword(String(current || ''), hash))) return fail(400, 'Your current password is incorrect.');
      const problem = passwordProblem(next);
      if (problem) return fail(400, problem);
      const v = sessionVersion + 1;
      await saveAuthState({ hash: await hashPassword(next), sessionVersion: v });
      return json({ ok: true }, 200, { 'Set-Cookie': sessionCookie(req, makeSession(adminEmail(), v), SESSION_HOURS * 3600) });
    }

    if (route === 'content' && method === 'PUT') {
      const text = await req.text();
      if (text.length > MAX_CONTENT) return fail(413, 'Content is too large.');
      let data; try { data = JSON.parse(text); } catch { return fail(400, 'Content is not valid JSON.'); }
      if (!data || typeof data !== 'object' || SECTIONS.some(k => typeof data[k] !== 'object' || !data[k])) return fail(400, 'Content is missing a section.');
      const st = await getStoreFor('lk-content');
      const prev = await st.getJSON('published');
      const now = new Date().toISOString();
      if (prev) {
        await st.setJSON(`history/${now}`, prev);
        const keys = (await st.list('history/')).sort();
        for (const k of keys.slice(0, Math.max(0, keys.length - 15))) await st.delete(k);
      }
      data._meta = { publishedAt: now, by: session.e };
      await st.setJSON('published', data);
      return json({ ok: true, publishedAt: now });
    }
    if (route === 'history' && method === 'GET') {
      const keys = (await (await getStoreFor('lk-content')).list('history/')).sort().reverse();
      return json(keys.map(k => ({ key: k.slice(8), at: k.slice(8) })));
    }
    if (route.startsWith('history/') && method === 'GET') {
      const c = await (await getStoreFor('lk-content')).getJSON('history/' + decodeURIComponent(route.slice(8)));
      return c ? json(c) : fail(404, 'Version not found.');
    }

    /* ---------- inbox ---------- */
    if (route === 'messages' && method === 'GET') {
      const st = await getStoreFor('lk-messages');
      const keys = (await st.list('msg/')).sort().reverse().slice(0, 300);
      const list = (await Promise.all(keys.map(k => st.getJSON(k)))).filter(Boolean);
      return json({ messages: list, mail: mailConfigured() });
    }
    if (route.startsWith('messages/') && (method === 'PATCH' || method === 'DELETE')) {
      const id = route.slice(9);
      if (!MSG_ID.test(id)) return fail(404, 'Message not found.');
      const st = await getStoreFor('lk-messages');
      const msg = await st.getJSON(`msg/${id}`);
      if (!msg) return fail(404, 'Message not found.');
      if (method === 'DELETE') { await st.delete(`msg/${id}`); return json({ ok: true }); }
      const { read } = await req.json().catch(() => ({}));
      msg.read = !!read; await st.setJSON(`msg/${id}`, msg);
      return json(msg);
    }

    if (route === 'media' && method === 'POST') {
      const type = (req.headers.get('content-type') || '').split(';')[0].trim();
      if (!UPLOAD_TYPES[type]) return fail(415, 'Only JPG, PNG, WebP, GIF images or PDF files can be uploaded.');
      const buf = new Uint8Array(await req.arrayBuffer());
      if (!buf.length) return fail(400, 'The file is empty.');
      if (buf.length > MAX_UPLOAD) return fail(413, 'Files must be under 4 MB.');
      if (!looksLike(type, buf)) return fail(415, 'That file does not look like a real ' + UPLOAD_TYPES[type].toUpperCase() + ' file.');
      let name = 'file';
      try { name = decodeURIComponent(req.headers.get('x-file-name') || 'file').slice(0, 120); } catch {}
      const key = `${Date.now().toString(36)}-${crypto.randomBytes(5).toString('hex')}.${UPLOAD_TYPES[type]}`;
      await (await getStoreFor('lk-media')).setBytes(key, buf, { type, name, size: buf.length });
      return json({ url: `/api/media/${key}`, name });
    }

    return fail(404, 'Unknown route.');
  } catch (e) {
    console.error(e);
    return fail(500, 'Something went wrong on the server.');
  }
};
