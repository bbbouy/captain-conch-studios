// Supabase Edge Function "notify": emails a speaker when they are approved or rejected.
// The database calls this by itself (see update-auto-approve-email.sql). Deploy with JWT verification OFF.
// Needs the secret RESEND_API_KEY. Optional: EMAIL_FROM, SITE_URL. If RESEND_API_KEY is missing it does nothing.
import { createClient } from 'npm:@supabase/supabase-js@2';

const SITE = (Deno.env.get('SITE_URL') || 'https://bbbouy.github.io/captain-conch-studios/island-voices').replace(/\/$/, '');
const FROM = Deno.env.get('EMAIL_FROM') || 'Island Voices <islandvoices@captainconchbahamas.com>';
const REPLY = 'islandvoices@captainconchbahamas.com';

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

function wrap(title: string, body: string) {
  return `<!doctype html><html><body style="margin:0;background:#FBF6EA;font-family:Arial,Helvetica,sans-serif;color:#13262B">
  <table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:28px 12px">
  <table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-radius:14px;overflow:hidden">
  <tr><td style="background:#003B45;padding:20px 26px;color:#FFCD5A;font-size:22px;font-weight:bold">Island Voices</td></tr>
  <tr><td style="padding:26px;font-size:16px;line-height:1.55"><h2 style="margin:0 0 14px;color:#003B45;font-size:21px">${title}</h2>${body}</td></tr>
  <tr><td style="padding:16px 26px;background:#f3efe2;font-size:12px;color:#5B6E73">Island Voices · Captain Conch Studios, The Bahamas. Questions? Just reply to this email.</td></tr>
  </table></td></tr></table></body></html>`;
}
const button = (href: string, text: string) =>
  `<p style="margin:22px 0"><a href="${href}" style="background:#FFCD5A;color:#003B45;padding:13px 22px;border-radius:10px;text-decoration:none;font-weight:bold">${text}</a></p>`;

function message(name: string, status: string, was: string) {
  const hi = `<p>Hi ${esc(name)},</p>`;
  if (status === 'approved' && was === 'rejected') return {
    subject: 'Your Island Voices account is active again',
    html: wrap('Welcome back', `${hi}<p>Your account has been reopened, and you can record again.</p>${button(SITE + '/record.html', 'Start recording')}`)
  };
  if (status === 'approved') return {
    subject: "You're approved to record with Island Voices",
    html: wrap("You're approved!", `${hi}<p>Your age check is done and your account is approved. You can start recording now from your phone or computer.</p>
      ${button(SITE + '/record.html', 'Start recording')}
      <p><b>Tips for clips that get accepted:</b></p>
      <ul style="padding-left:20px;margin:0"><li>Find a quiet room: no fan, TV or traffic.</li><li>Hold the phone about a hand's width from your mouth.</li><li>Speak naturally, the way you normally talk.</li><li>Record in short sessions of 15 to 20 minutes.</li></ul>
      <p>You can see your progress and payments any time in <a href="${SITE}/join.html" style="color:#0B5563">your account</a>.</p>`)
  };
  if (was === 'approved') return {
    subject: 'Your Island Voices account has been closed',
    html: wrap('Account closed', `${hi}<p>Your Island Voices account has been closed, so you can no longer record. Anything already owed to you for recordings that were sold will still be paid.</p><p>If you think this is a mistake, reply to this email.</p>`)
  };
  return {
    subject: 'About your Island Voices sign-up',
    html: wrap('We couldn’t approve your account', `${hi}<p>Thank you for signing up. We weren’t able to approve your account this time, so you won’t be able to record.</p><p>If you think this is a mistake, reply to this email and we’ll take another look.</p>`)
  };
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('ok');
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: s } = await admin.from('settings').select('value').eq('key', 'notify_secret').maybeSingle();
  const sent = req.headers.get('x-notify-secret') || '';
  if (!s?.value || sent !== s.value) return new Response('forbidden', { status: 403 });

  const body = await req.json().catch(() => null);
  const userId = body?.user_id, status = body?.status, was = body?.was || '';
  if (!userId || !['approved', 'rejected'].includes(status)) return new Response('ignored');

  const { data: p } = await admin.from('profiles').select('email,full_name,status').eq('id', userId).maybeSingle();
  if (!p?.email || p.status !== status) return new Response('skip');

  const key = Deno.env.get('RESEND_API_KEY');
  const log = (ok: boolean, detail: string) => admin.from('email_log').insert({ user_id: userId, kind: status, ok, detail: detail.slice(0, 300) });
  if (!key) { await log(false, 'Email not set up yet (no RESEND_API_KEY)'); return new Response('email off'); }

  const m = message((p.full_name || '').split(' ')[0] || 'there', status, was);
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: FROM, to: [p.email], reply_to: REPLY, subject: m.subject, html: m.html })
  });
  await log(r.ok, r.ok ? 'sent' : await r.text());
  return new Response(r.ok ? 'sent' : 'failed', { status: r.ok ? 200 : 502 });
});
