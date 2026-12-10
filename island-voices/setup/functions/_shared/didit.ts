// Shared Didit helpers. We never trust a webhook body: we always fetch the decision straight from Didit with our API key.
// Only a short summary is stored, never ID images or full ID data.

export async function fetchDecision(sessionId: string) {
  const r = await fetch(`https://verification.didit.me/v3/session/${encodeURIComponent(sessionId)}/decision/`, {
    headers: { 'x-api-key': Deno.env.get('DIDIT_API_KEY')! }
  });
  return r.ok ? await r.json() : null;
}

function ageFromDob(dob?: string) {
  if (!dob) return null;
  const d = new Date(dob); if (isNaN(+d)) return null;
  const n = new Date(); let a = n.getUTCFullYear() - d.getUTCFullYear();
  if (n.getUTCMonth() < d.getUTCMonth() || (n.getUTCMonth() === d.getUTCMonth() && n.getUTCDate() < d.getUTCDate())) a--;
  return a;
}

// deno-lint-ignore no-explicit-any
export async function applyDecision(admin: any, userId: string, d: any) {
  const idv = (d.id_verifications ?? [d.id_verification]).filter(Boolean)[0] ?? {};
  const live = (d.liveness_checks ?? [d.liveness]).filter(Boolean)[0] ?? {};
  const face = (d.face_matches ?? [d.face_match]).filter(Boolean)[0] ?? {};
  const idAge = typeof idv.age === 'number' ? idv.age : ageFromDob(idv.date_of_birth);
  const estAge = live.age_estimation ?? null;
  const summary = {
    didit_status: d.status, id_status: idv.status ?? null, id_age: idAge, document_type: idv.document_type ?? null,
    issuing_country: idv.issuing_state ?? idv.issuing_country ?? null, liveness_status: live.status ?? null,
    estimated_age: typeof estAge === 'object' ? estAge : estAge, face_match_status: face.status ?? null, checked_at: new Date().toISOString()
  };
  let status: string | null = null;
  if (d.status === 'Approved') status = idAge !== null && idAge < 18 ? 'ai_flagged' : 'ai_passed';
  else if (['Declined', 'In Review', 'Abandoned', 'Expired'].includes(d.status)) status = 'ai_flagged';
  const upd: Record<string, unknown> = { didit_status: d.status, ai_age: idAge, ai_decision: summary };
  if (status) upd.status = status;
  // never overwrite a final human decision
  await admin.from('profiles').update(upd).eq('id', userId).in('status', ['consented', 'age_check', 'ai_passed', 'ai_flagged']);
}
