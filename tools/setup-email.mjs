// Connects your Gmail so the contact form (and "Forgot password") can email you.
// Usage:  npm run setup-email
// The app password is typed hidden, checked with Gmail, then saved only in .env.local (never uploaded).
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import readline from 'node:readline';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const envFile = path.join(root, '.env.local');
const env = existsSync(envFile) ? readFileSync(envFile, 'utf8') : '';
const current = k => (env.match(new RegExp(`^${k}=(.*)$`, 'm')) || [])[1]?.trim() || '';

const c = { b: s => `\x1b[1m${s}\x1b[0m`, g: s => `\x1b[32m${s}\x1b[0m`, r: s => `\x1b[31m${s}\x1b[0m`, d: s => `\x1b[2m${s}\x1b[0m`, p: s => `\x1b[35m${s}\x1b[0m` };

// one reader for every question; while "muted", typed characters show as * instead of the text
const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: !!process.stdin.isTTY });
let muted = false;
rl._writeToOutput = s => {
  if (!muted || s.includes('\n') || s.includes('\r')) process.stdout.write(muted ? '\n' : s);
  else process.stdout.write('*'.repeat(s.length));
};
rl.on('SIGINT', () => { process.stdout.write('\n'); process.exit(1); });
const lines = [];
let waiting = null;
rl.on('line', l => { if (waiting) { const w = waiting; waiting = null; w(l); } else lines.push(l); });
rl.on('close', () => { if (waiting) { const w = waiting; waiting = null; w(''); } });
const nextLine = () => lines.length ? Promise.resolve(lines.shift()) : new Promise(r => { waiting = r; });

async function askVisible(q, def) {
  process.stdout.write(`${q}${def ? c.d(` [${def}]`) : ''}: `);
  const a = (await nextLine()).trim();
  if (!process.stdin.isTTY) process.stdout.write('\n');
  return a || def || '';
}
async function askHidden(q) {
  process.stdout.write(q);
  muted = true;
  const a = await nextLine();
  muted = false;
  if (!process.stdin.isTTY) process.stdout.write('\n');
  return a;
}

console.log(`\n${c.p('●')} ${c.b('Connect your Gmail to the portfolio')}\n`);
console.log(c.d('  You need a Gmail "app password" (16 letters). Make one here:'));
console.log(c.d('  https://myaccount.google.com/apppasswords'));
console.log(c.d('  (2-Step Verification must be ON for that page to work.)\n'));

const gmail = (await askVisible('Gmail address that sends the emails', current('SMTP_USER') || current('ADMIN_EMAIL'))).toLowerCase();
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(gmail)) { console.log(c.r('\n  That is not a valid email address.')); process.exit(1); }
const pass = (await askHidden('Paste the 16-letter app password (hidden, press Enter): ')).replace(/\s+/g, '');
if (!/^[a-zA-Z]{16}$/.test(pass)) {
  console.log(c.r(`\n  That was ${pass.length} characters. A Gmail app password is exactly 16 letters (spaces don't matter).`));
  console.log('  Copy it again from the Google page and re-run:  npm run setup-email\n');
  process.exit(1);
}
const inbox = (await askVisible('Send contact-form messages to', current('CONTACT_TO') || current('ADMIN_EMAIL') || gmail)).toLowerCase();

console.log(c.d('\n  Checking with Gmail…'));
const { default: nodemailer } = await import('nodemailer');
const port = +(current('SMTP_PORT') || 465);
const t = nodemailer.createTransport({ host: 'smtp.gmail.com', port, secure: port === 465, auth: { user: gmail, pass }, connectionTimeout: 15000 });
try {
  await t.verify();
  await t.sendMail({
    from: `Portfolio contact form <${gmail}>`, to: inbox,
    subject: 'Your portfolio can now email you ✓',
    text: 'This is a test from your portfolio setup. From now on, contact-form messages arrive here, and you can press Reply to answer the visitor directly.',
    html: '<div style="font-family:Arial,sans-serif;padding:20px"><h2 style="margin:0 0 10px">It works ✓</h2><p>Contact-form messages from your portfolio will arrive here. Press <b>Reply</b> to answer the visitor directly.</p></div>',
  });
} catch (e) {
  console.log(c.r(`\n  ✗ Gmail did not accept it: ${e.response || e.message}\n`));
  if (e.code === 'EAUTH' || /535|534|Username and Password/i.test(String(e.response || e.message))) {
    console.log('  Most common fixes:');
    console.log('   1. Turn ON 2-Step Verification for this Google account (app passwords need it).');
    console.log(`   2. Make the app password while signed in as ${c.b(gmail)}, not another account.`);
    console.log('   3. Create a NEW app password and paste it right away (old or deleted ones stop working).');
    console.log('   4. Use the app password, not your normal Gmail password.');
  } else if (/ETIMEDOUT|ECONNECTION|ESOCKET|ENOTFOUND/.test(e.code || '')) {
    console.log('  Could not reach Gmail. Check your internet connection, or your network may block port 465.');
  }
  console.log('\n  Nothing was saved. Fix it and run again:  npm run setup-email\n');
  process.exit(1);
}

// save to .env.local (replacing old or commented-out lines)
const set = { SMTP_USER: gmail, SMTP_PASS: pass };
if (inbox !== (current('ADMIN_EMAIL') || gmail)) set.CONTACT_TO = inbox;
let out = env.split(/\r?\n/).filter(l => !/^\s*#?\s*(SMTP_USER|SMTP_PASS|CONTACT_TO)\s*=/.test(l));
while (out.length && !out[out.length - 1].trim()) out.pop();
out.push('# Gmail used to send contact-form messages and reset links (set by npm run setup-email)');
for (const [k, v] of Object.entries(set)) out.push(`${k}=${v}`);
writeFileSync(envFile, out.join('\n') + '\n');

console.log(c.g(`\n  ✓ Connected! A test email was sent to ${inbox}. Check your inbox (and Spam, the first time).`));
console.log(c.g('  ✓ Saved in .env.local (this file is never uploaded).\n'));
console.log(c.b('  For the live site, add these in Vercel → Project Settings → Environment Variables:'));
console.log(`     SMTP_USER   = ${gmail}`);
console.log('     SMTP_PASS   = (paste the same 16-letter app password)');
if (set.CONTACT_TO) console.log(`     CONTACT_TO  = ${inbox}`);
console.log('  then redeploy.\n');
console.log(c.d('  Restart "npm run dev" if it is running, so it picks up the new settings.\n'));
