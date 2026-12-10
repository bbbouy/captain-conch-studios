// Supabase Edge Function "didit-webhook": Didit calls this when a check finishes.
// Deploy with JWT verification OFF. It only reads the session id, then asks Didit directly for the real result.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { applyDecision, fetchDecision } from '../_shared/didit.ts';

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('ok');
  const body = await req.json().catch(() => null);
  const sessionId = body?.session_id;
  if (!sessionId || typeof sessionId !== 'string') return new Response('ignored');
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: p } = await admin.from('profiles').select('id').eq('didit_session_id', sessionId).maybeSingle();
  if (!p) return new Response('unknown session');
  const d = await fetchDecision(sessionId);
  if (d) await applyDecision(admin, p.id, d);
  return new Response('ok');
});
