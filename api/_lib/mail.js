// Welcome email through Gmail SMTP (App Password). Env: MAIL_USER (your gmail), MAIL_APP_PASSWORD (16-char app password)
import nodemailer from 'nodemailer';
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export async function sendWelcome({ to, name, origin }) {
  const user = process.env.SVSP_MAIL_USER, pass = process.env.SVSP_MAIL_APP_PASSWORD;
  if (!user || !pass) return false;
  let tg = '';
  try { const u = new URL(process.env.SVSP_TELEGRAM_JOIN_URL || ''); if (u.protocol === 'https:' && u.hostname === 't.me') tg = u.href; } catch {}
  const n = esc(name);
  const html = `<!doctype html><html><body style="margin:0;padding:0;background:#0B0E15">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0B0E15;padding:28px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#151A28;border-radius:18px;overflow:hidden;font-family:Arial,Helvetica,sans-serif;color:#EDEFF7">
<tr><td style="background:linear-gradient(135deg,#4f6df5,#7c5cff);padding:34px 24px;text-align:center">
<div style="font-size:15px;letter-spacing:3px;color:#ffffffcc;font-weight:700">Swami Vivekananda Study Point</div>
<div style="font-size:27px;font-weight:800;color:#fff;margin-top:10px">Welcome to Swami Vivekananda Study Point 🎉</div>
<div style="font-size:13px;letter-spacing:2px;color:#ffffffd9;margin-top:8px;font-weight:700">YOUR STUDY + SUPPORT PLATFORM</div></td></tr>
<tr><td style="padding:28px 26px 8px;font-size:15px;line-height:1.7">
<p style="margin:0 0 12px">Hi <b>${n}</b>,</p>
<p style="margin:0 0 12px">Your account is ready. Thank you for registering!</p>
<p style="margin:0 0 12px">To login, use this Gmail <b>${esc(to)}</b> and the password you created.</p></td></tr>
<tr><td align="center" style="padding:10px 26px 26px">
<a href="${esc(origin)}" style="display:inline-block;background:#4f6df5;color:#fff;text-decoration:none;font-weight:700;padding:13px 28px;border-radius:12px">Open Swami Vivekananda Study Point</a>
${tg ? `<div style="margin-top:14px"><a href="${esc(tg)}" style="color:#8FB8FF;font-size:13px;text-decoration:none">Join us on Telegram</a></div>` : ''}</td></tr>
<tr><td style="padding:16px 24px;text-align:center;font-size:12px;color:#9a9ab5;border-top:1px solid #26264a">Swami Vivekananda Study Point</td></tr>
</table></td></tr></table></body></html>`;
  const text = `Welcome to Swami Vivekananda Study Point\n\nHi ${name},\n\nYour account is ready. Login with this Gmail (${to}) and the password you created.\n\nOpen Swami Vivekananda Study Point: ${origin}${tg ? '\nTelegram: ' + tg : ''}`;
  const tr = nodemailer.createTransport({ service: 'gmail', auth: { user, pass } });
  await tr.sendMail({ from: `"Swami Vivekananda Study Point" <${user}>`, to, subject: 'Welcome to Swami Vivekananda Study Point 🎉', text, html });
  return true;
}
