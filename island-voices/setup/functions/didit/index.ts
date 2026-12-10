// Supabase Edge Function "didit": starts a Didit ID + selfie check for the signed-in speaker, and refreshes the result.
// Secrets needed (Supabase > Edge Functions > Secrets): DIDIT_API_KEY, DIDIT_WORKFLOW_ID, SITE_URL
import { createClient } from 'npm:@supabase/supabase-js@2';
import { applyDecision, fetchDecision } from '../_shared/didit.ts';

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const url = Deno.env.get('SUPABASE_URL')!;
  const userClient = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } });
  const { data: { user } } = await userClient.auth.getUser();
  if (!user) return json({ error: 'Sign in first' }, 401);
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: p } = await admin.from('profiles').select('id,status,didit_session_id').eq('id', user.id).single();
  if (!p) return json({ error: 'No profile' }, 400);
  const { action, return_url } = await req.json().catch(() => ({}));

  if (action === 'create') {
    if (!['consented', 'age_check', 'ai_flagged'].includes(p.status)) return json({ error: 'Sign the agreement first' }, 400);
    const site = Deno.env.get('SITE_URL')!;
    const callback = typeof return_url === 'string' && return_url.startsWith(site) ? return_url : site + '/join.html?didit=1';
    const r = await fetch('https://verification.didit.me/v3/session/', {
      method: 'POST',
      headers: { 'x-api-key': Deno.env.get('DIDIT_API_KEY')!, 'Content-Type': 'application/json' },
      body: JSON.stringify({ workflow_id: Deno.env.get('DIDIT_WORKFLOW_ID'), vendor_data: user.id, callback, language: 'en' })
    });
    const s = await r.json();
    if (!r.ok || !s.url) return json({ error: 'Could not start the check' }, 502);
    await admin.from('profiles').update({ didit_session_id: s.session_id, didit_status: s.status, status: 'age_check' }).eq('id', user.id);
    return json({ url: s.url });
  }

  if (action === 'refresh') {
    if (!p.didit_session_id) return json({ status: p.status });
    const d = await fetchDecision(p.didit_session_id);
    if (d) await applyDecision(admin, user.id, d);
    return json({ ok: true });
  }
  return json({ error: 'Unknown action' }, 400);
});
