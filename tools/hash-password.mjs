// Prints the hash to paste into the ADMIN_PASSWORD_HASH setting on Vercel.
// Usage:  node tools/hash-password.mjs
// It asks for the password without echoing it, so the password never appears in your shell history.
import { hashPassword, passwordProblem } from '../server/lib/auth.mjs';

function ask(prompt) {
  return new Promise(resolve => {
    process.stdout.write(prompt);
    const stdin = process.stdin;
    let value = '';
    if (stdin.isTTY) stdin.setRawMode(true);
    stdin.resume(); stdin.setEncoding('utf8');
    const onData = ch => {
      for (const c of ch) {
        if (c === '\r' || c === '\n') { stdin.off('data', onData); if (stdin.isTTY) stdin.setRawMode(false); stdin.pause(); process.stdout.write('\n'); return resolve(value); }
        if (c === '\u0003') process.exit(1);
        if (c === '\u007f' || c === '\b') value = value.slice(0, -1); else value += c;
      }
    };
    stdin.on('data', onData);
  });
}

const pw = await ask('Password: ');
const problem = passwordProblem(pw);
if (problem) { console.error(problem); process.exit(1); }
if ((await ask('Repeat it: ')) !== pw) { console.error('The two passwords do not match.'); process.exit(1); }
console.log('\nADMIN_PASSWORD_HASH=' + await hashPassword(pw));
