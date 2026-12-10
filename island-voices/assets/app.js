/* Shared code: header, footer, Supabase connection, helpers */
const C = window.IV_CONFIG;
export const LIVE = !!(C.SUPABASE_URL && C.SUPABASE_ANON_KEY);
export let sb = null;
if (LIVE) {
  const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
  sb = createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY);
}

const here = location.pathname.split('/').pop() || 'index.html';
const root = location.pathname.includes('/legal/') ? '../' : '';

export function chrome() {
  const links = [
    ['index.html', 'Home'], ['index.html#how', 'How it works'], ['companies.html', 'For companies'],
    ['join.html', 'My account'], ['join.html', 'Record your voice', 'cta']
  ];
  const nav = document.createElement('header');
  nav.className = 'nav';
  nav.innerHTML = `<div class="wrap">
    <a class="brand" href="${root}index.html" aria-label="Island Voices home"><span class="mark" aria-hidden="true"><i style="height:10px"></i><i style="height:18px"></i><i style="height:13px"></i><i style="height:8px"></i></span>Island Voices</a>
    <button class="menu-btn" aria-label="Menu">☰</button>
    <nav class="links">${links.map(([h, t, c]) => `<a href="${root}${h}" class="${c || ''} ${h === here && !c && t !== 'How it works' ? 'on' : ''}">${t}</a>`).join('')}</nav></div>`;
  document.body.prepend(nav);
  nav.querySelector('.menu-btn').onclick = () => nav.querySelector('.links').classList.toggle('open');
  if (!LIVE || C.TESTING) {
    const b = document.createElement('div');
    b.className = 'preview-banner';
    b.textContent = LIVE ? 'Testing: Island Voices is not open to the public yet. Please don\'t sign up unless we invited you.' : 'Preview mode: sign-up opens soon. Nothing you enter or record here is sent or saved.';
    nav.after(b);
  }
  const f = document.createElement('footer');
  f.innerHTML = `<div class="wrap"><div class="cols">
    <div><h4>Island Voices</h4><p>Real Caribbean voices, recorded with consent, for the companies building speech technology. A project of Captain Conch Studios, The Bahamas.</p></div>
    <div><h4>Speakers</h4><ul><li><a href="${root}join.html">Join and record</a></li><li><a href="${root}index.html#pay">How you get paid</a></li><li><a href="${root}index.html#faq">Questions</a></li></ul></div>
    <div><h4>Legal</h4><ul><li><a href="${root}legal/agreement.html">Contributor Agreement</a></li><li><a href="${root}legal/privacy.html">Privacy Notice</a></li><li><a href="${root}legal/terms.html">Website Terms</a></li><li><a href="${root}legal/data-licence.html">Data Licence (buyers)</a></li></ul></div>
    </div><p style="margin-top:28px">© ${new Date().getFullYear()} Captain Conch Studios · Contact: <a href="mailto:${C.CONTACT_EMAIL}">${C.CONTACT_EMAIL}</a></p></div>`;
  document.body.append(f);
}

export function toast(msg, ms = 3200) {
  const t = document.createElement('div');
  t.className = 'toast'; t.textContent = msg; document.body.append(t);
  setTimeout(() => t.remove(), ms);
}
export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function ageFrom(dob) {
  const d = new Date(dob); if (isNaN(d)) return 0;
  const n = new Date(); let a = n.getFullYear() - d.getFullYear();
  if (n.getMonth() < d.getMonth() || (n.getMonth() === d.getMonth() && n.getDate() < d.getDate())) a--;
  return a;
}
export const STATUS = {
  new: ['Profile not finished', 'st-new'],
  profile: ['Agreement not signed', 'st-new'],
  consented: ['Age check needed', 'st-wait'],
  age_check: ['Age check in progress', 'st-wait'],
  ai_passed: ['AI check passed, waiting for final review', 'st-wait'],
  ai_flagged: ['Waiting for review', 'st-wait'],
  approved: ['Approved to record', 'st-ok'],
  rejected: ['Not approved', 'st-bad']
};
export const pill = s => { const [t, c] = STATUS[s] || [s, 'st-new']; return `<span class="status-pill ${c}">${esc(t)}</span>`; };
export const CONFIG = C;
