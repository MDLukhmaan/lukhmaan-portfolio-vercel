// Email: password-reset links and contact-form messages.
// Uses Resend when RESEND_API_KEY is set, otherwise SMTP (e.g. a Gmail app password) through nodemailer.
// Running locally with no mail settings, the email is printed to the dev-server console instead.

export function mailConfigured() {
  return !!(process.env.RESEND_API_KEY || (process.env.SMTP_USER && process.env.SMTP_PASS));
}

const escHtml = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const oneLine = s => String(s ?? '').replace(/[\r\n]+/g, ' ').trim();   // no header injection

async function send({ to, subject, text, html, replyTo, fromName = 'Portfolio' }) {
  subject = oneLine(subject);
  replyTo = replyTo ? oneLine(replyTo) : undefined;
  if (process.env.RESEND_API_KEY) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: process.env.MAIL_FROM || `${fromName} <onboarding@resend.dev>`, to: [to], subject, text, html, ...(replyTo ? { reply_to: replyTo } : {}) }),
    });
    if (!res.ok) throw new Error(`Resend refused the email (${res.status})`);
    return 'sent';
  }
  if (process.env.SMTP_USER && process.env.SMTP_PASS) {
    const { default: nodemailer } = await import('nodemailer');
    const port = +(process.env.SMTP_PORT || 465);
    const t = nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'smtp.gmail.com', port, secure: port === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS.replace(/\s+/g, '') },
    });
    await t.sendMail({ from: process.env.MAIL_FROM || `${fromName} <${process.env.SMTP_USER}>`, to, subject, text, html, replyTo });
    return 'sent';
  }
  if (process.env.LK_LOCAL_DATA) { console.log(`\n[dev] Email to ${to}\nSubject: ${subject}${replyTo ? `\nReply-To: ${replyTo}` : ''}\n\n${text}\n`); return 'logged'; }
  throw new Error('No email service is set up (RESEND_API_KEY or SMTP_USER/SMTP_PASS).');
}

export function sendResetEmail(to, link) {
  return send({
    to, fromName: 'Portfolio Dashboard',
    subject: 'Reset your portfolio dashboard password',
    text: `Someone (hopefully you) asked to reset the password for your portfolio dashboard.\n\n` +
      `Open this link within 30 minutes to choose a new password:\n${link}\n\n` +
      `If you didn't ask for this, ignore this email. Your password stays the same.`,
    html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px;color:#1b1b2b">
      <h2 style="margin:0 0 12px">Reset your dashboard password</h2>
      <p>Someone (hopefully you) asked to reset the password for your portfolio dashboard.</p>
      <p style="margin:24px 0"><a href="${escHtml(link)}" style="background:#8b7cff;color:#fff;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:bold">Choose a new password</a></p>
      <p style="color:#666;font-size:13px">The link works once and expires in 30 minutes. If you didn't ask for this, ignore this email; your password stays the same.</p>
    </div>`,
  });
}

export function sendContactEmail(to, m, dashboardUrl) {
  const when = new Date(m.at).toUTCString();
  return send({
    to, replyTo: `${oneLine(m.name).replace(/[<>"]/g, '')} <${m.email}>`, fromName: 'Portfolio contact form',
    subject: `New message: ${m.topic} — from ${m.name}`,
    text: `${m.message}\n\n— ${m.name} <${m.email}>\nTopic: ${m.topic}\nSent: ${when}\n\nPress Reply to answer ${m.name} directly.\nAll messages: ${dashboardUrl}`,
    html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:24px;color:#1b1b2b">
      <p style="margin:0 0 4px;color:#8b7cff;font-size:12px;letter-spacing:.08em;text-transform:uppercase">${escHtml(m.topic)}</p>
      <h2 style="margin:0 0 16px">New message from ${escHtml(m.name)}</h2>
      <div style="white-space:pre-wrap;line-height:1.55;background:#f5f4fb;border-radius:12px;padding:16px">${escHtml(m.message)}</div>
      <p style="margin:16px 0 0"><b>${escHtml(m.name)}</b> &lt;<a href="mailto:${escHtml(m.email)}">${escHtml(m.email)}</a>&gt;<br><span style="color:#666;font-size:13px">${escHtml(when)}</span></p>
      <p style="margin:20px 0 0;color:#666;font-size:13px">Press <b>Reply</b> to answer directly. All messages are also in your <a href="${escHtml(dashboardUrl)}">dashboard inbox</a>.</p>
    </div>`,
  });
}
