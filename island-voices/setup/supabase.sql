-- Island Voices database setup for Supabase.
-- Paste this whole file into Supabase > SQL Editor > New query, and press Run. Safe to run once on a new project.

-- ========== Admins ==========
create table if not exists public.admins (email text primary key);
insert into public.admins (email) values ('sssupagogeta@gmail.com'), ('sssupavegeta@gmail.com') on conflict do nothing;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;

-- ========== Speakers ==========
create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  email text,
  full_name text, phone text, dob date,
  country text, island text, lives_in text, languages text,
  gender text, gender_share boolean not null default false,
  payout_method text, payout_details text,
  status text not null default 'new' check (status in ('new','profile','consented','age_check','ai_passed','ai_flagged','approved','rejected')),
  speaker_code text unique default ('IV-' || upper(substr(md5(gen_random_uuid()::text), 1, 8))),
  didit_session_id text, didit_status text, ai_age numeric, ai_decision jsonb,
  id_file_path text, selfie_file_path text,
  reviewed_by text, reviewed_at timestamptz, review_note text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

-- Speakers may only edit their own basic details. Status, age-check and review fields
-- change only through the functions below, the Didit function, or an admin.
create or replace function public.guard_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  if public.is_admin() or coalesce(current_setting('iv.trusted', true), '') = '1' or auth.role() = 'service_role' then
    return new;
  end if;
  if new.dob is not null and new.dob > (current_date - interval '18 years') then
    raise exception 'Island Voices is for adults 18 and older.';
  end if;
  if tg_op = 'INSERT' then
    if new.id <> auth.uid() then raise exception 'Not allowed'; end if;
    if new.status not in ('new','profile') then raise exception 'Not allowed'; end if;
    new.didit_session_id := null; new.didit_status := null; new.ai_age := null; new.ai_decision := null;
    new.id_file_path := null; new.selfie_file_path := null; new.reviewed_by := null; new.reviewed_at := null; new.review_note := null;
    new.speaker_code := ('IV-' || upper(substr(md5(gen_random_uuid()::text), 1, 8)));
    return new;
  end if;
  -- UPDATE by the speaker
  if new.status is distinct from old.status and not (old.status in ('new','profile') and new.status = 'profile') then
    raise exception 'Not allowed to change status';
  end if;
  if old.status not in ('new','profile') and (new.full_name is distinct from old.full_name or new.dob is distinct from old.dob) then
    raise exception 'Name and date of birth are locked after signing. Contact us to change them.';
  end if;
  new.id := old.id; new.speaker_code := old.speaker_code; new.gender_share := old.gender_share;
  new.didit_session_id := old.didit_session_id; new.didit_status := old.didit_status; new.ai_age := old.ai_age; new.ai_decision := old.ai_decision;
  new.id_file_path := old.id_file_path; new.selfie_file_path := old.selfie_file_path;
  new.reviewed_by := old.reviewed_by; new.reviewed_at := old.reviewed_at; new.review_note := old.review_note; new.created_at := old.created_at;
  return new;
end $$;
drop trigger if exists guard_profile on public.profiles;
create trigger guard_profile before insert or update on public.profiles for each row execute function public.guard_profile();

-- ========== Consent log ==========
create table if not exists public.consents (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles on delete cascade,
  agreement_version text not null,
  ticks jsonb not null,
  signature_name text not null,
  user_agent text,
  signed_at timestamptz not null default now()
);

create or replace function public.sign_agreement(p_version text, p_ticks jsonb, p_signature text, p_user_agent text)
returns void language plpgsql security definer set search_path = public as $$
declare p public.profiles;
begin
  select * into p from public.profiles where id = auth.uid();
  if p.id is null or p.status <> 'profile' then raise exception 'Finish your profile first'; end if;
  if not (coalesce((p_ticks->>'adult')::boolean,false) and coalesce((p_ticks->>'age_check')::boolean,false) and coalesce((p_ticks->>'record')::boolean,false)
     and coalesce((p_ticks->>'license_ai')::boolean,false) and coalesce((p_ticks->>'transfer')::boolean,false) and coalesce((p_ticks->>'pay_after_sale')::boolean,false)) then
    raise exception 'All required boxes must be ticked';
  end if;
  if lower(regexp_replace(trim(p_signature), '\s+', ' ', 'g')) <> lower(regexp_replace(trim(p.full_name), '\s+', ' ', 'g')) then
    raise exception 'Signature must match your full name';
  end if;
  insert into public.consents (user_id, agreement_version, ticks, signature_name, user_agent) values (p.id, p_version, p_ticks, trim(p_signature), p_user_agent);
  perform set_config('iv.trusted', '1', true);
  update public.profiles set status = 'consented', gender_share = coalesce((p_ticks->>'share_gender')::boolean, false) where id = p.id;
end $$;

create or replace function public.submit_id_upload(p_id_path text, p_selfie_path text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if split_part(p_id_path, '/', 1) <> auth.uid()::text or split_part(p_selfie_path, '/', 1) <> auth.uid()::text then raise exception 'Not allowed'; end if;
  perform set_config('iv.trusted', '1', true);
  update public.profiles set id_file_path = p_id_path, selfie_file_path = p_selfie_path, status = 'age_check'
   where id = auth.uid() and status in ('consented','age_check','ai_flagged');
  if not found then raise exception 'Sign the agreement first'; end if;
end $$;

-- ========== Recordings ==========
create table if not exists public.recordings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  prompt_id text, prompt_text text, kind text,
  duration_sec numeric, sample_rate int, device text,
  file_path text not null unique,
  qc jsonb,
  status text not null default 'pending' check (status in ('pending','accepted','redo')),
  transcript text,
  sold boolean not null default false,       -- true once included in any delivered batch (then it can't be deleted by the speaker)
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists recordings_user on public.recordings (user_id);
create index if not exists recordings_status on public.recordings (status);

-- ========== Batches, sales and payouts ==========
create table if not exists public.batches (
  id uuid primary key default gen_random_uuid(),
  name text not null, buyer text, country_filter text,
  speaker_share_pct numeric not null default 50,
  total_minutes numeric, amount_received numeric, speaker_pool numeric,
  buyer_paid_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists public.batch_items (
  batch_id uuid references public.batches on delete cascade,
  recording_id uuid references public.recordings on delete restrict,
  primary key (batch_id, recording_id)
);
create table if not exists public.payouts (
  id bigint generated always as identity primary key,
  batch_id uuid not null references public.batches on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  accepted_minutes numeric not null, amount numeric not null, paid_at timestamptz,
  unique (batch_id, user_id)
);

-- Make a batch from accepted recordings of approved speakers. p_country null = all countries.
-- p_include_sold true = also include recordings already sold before (licensing them again).
create or replace function public.create_batch(p_name text, p_buyer text, p_country text, p_include_sold boolean, p_max_minutes numeric)
returns uuid language plpgsql security definer set search_path = public as $$
declare b uuid; mins numeric := 0; r record;
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  insert into public.batches (name, buyer, country_filter) values (p_name, p_buyer, p_country) returning id into b;
  for r in select rc.id, rc.duration_sec from public.recordings rc join public.profiles p on p.id = rc.user_id
           where rc.status = 'accepted' and p.status = 'approved' and (p_country is null or p.country = p_country)
             and (p_include_sold or not rc.sold) order by rc.created_at loop
    exit when p_max_minutes is not null and mins >= p_max_minutes;
    insert into public.batch_items values (b, r.id);
    mins := mins + coalesce(r.duration_sec, 0) / 60;
  end loop;
  update public.recordings set sold = true where id in (select recording_id from public.batch_items where batch_id = b);
  update public.batches set total_minutes = round(mins, 2) where id = b;
  return b;
end $$;

-- When the buyer pays: enter what Island Voices actually received after fees. Works out every speaker's share.
create or replace function public.record_payment(p_batch uuid, p_amount numeric)
returns void language plpgsql security definer set search_path = public as $$
declare pct numeric; pool numeric; total numeric;
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  select speaker_share_pct into pct from public.batches where id = p_batch;
  pool := round(p_amount * pct / 100, 2);
  select sum(rc.duration_sec) / 60 into total from public.batch_items bi join public.recordings rc on rc.id = bi.recording_id where bi.batch_id = p_batch;
  update public.batches set amount_received = p_amount, speaker_pool = pool, buyer_paid_at = now() where id = p_batch;
  delete from public.payouts where batch_id = p_batch and paid_at is null;
  insert into public.payouts (batch_id, user_id, accepted_minutes, amount)
    select p_batch, rc.user_id, round(sum(rc.duration_sec) / 60, 2), round(pool * sum(rc.duration_sec) / 60 / nullif(total, 0), 2)
      from public.batch_items bi join public.recordings rc on rc.id = bi.recording_id where bi.batch_id = p_batch group by rc.user_id
    on conflict (batch_id, user_id) do nothing;
end $$;

-- ========== Company requests ==========
create table if not exists public.buyer_requests (
  id bigint generated always as identity primary key,
  company text not null, name text, email text not null, interest text, accents text, hours numeric, use_case text,
  handled boolean not null default false,
  created_at timestamptz not null default now()
);

-- ========== Row-level security ==========
alter table public.admins enable row level security;
alter table public.profiles enable row level security;
alter table public.consents enable row level security;
alter table public.recordings enable row level security;
alter table public.batches enable row level security;
alter table public.batch_items enable row level security;
alter table public.payouts enable row level security;
alter table public.buyer_requests enable row level security;

create policy "admins read admins" on public.admins for select using (public.is_admin());
create policy "own profile read" on public.profiles for select using (id = auth.uid() or public.is_admin());
create policy "own profile insert" on public.profiles for insert with check (id = auth.uid());
create policy "own profile update" on public.profiles for update using (id = auth.uid() or public.is_admin());
create policy "admin profile delete" on public.profiles for delete using (public.is_admin());
create policy "own consents read" on public.consents for select using (user_id = auth.uid() or public.is_admin());
create policy "own recordings read" on public.recordings for select using (user_id = auth.uid() or public.is_admin());
create policy "approved speakers add recordings" on public.recordings for insert with check (
  user_id = auth.uid() and status = 'pending' and sold = false and transcript is null
  and split_part(file_path, '/', 1) = auth.uid()::text
  and exists (select 1 from public.profiles p where p.id = auth.uid() and p.status = 'approved'));
create policy "admin recordings update" on public.recordings for update using (public.is_admin());
create policy "delete own unsold recordings" on public.recordings for delete using ((user_id = auth.uid() and sold = false) or public.is_admin());
create policy "admin batches" on public.batches for all using (public.is_admin()) with check (public.is_admin());
create policy "speakers see their batches" on public.batches for select using (exists (select 1 from public.payouts po where po.batch_id = batches.id and po.user_id = auth.uid()));
create policy "admin batch items" on public.batch_items for all using (public.is_admin()) with check (public.is_admin());
create policy "own payouts read" on public.payouts for select using (user_id = auth.uid() or public.is_admin());
create policy "admin payouts write" on public.payouts for update using (public.is_admin());
create policy "anyone can send a request" on public.buyer_requests for insert with check (handled = false);
create policy "admin reads requests" on public.buyer_requests for select using (public.is_admin());
create policy "admin updates requests" on public.buyer_requests for update using (public.is_admin());

-- ========== Private file storage ==========
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('recordings', 'recordings', false, 52428800, array['audio/wav','audio/x-wav']),
  ('id-uploads', 'id-uploads', false, 12582912, array['image/jpeg','image/png','image/webp','image/heic','image/heif'])
on conflict (id) do nothing;

create policy "approved speakers upload audio" on storage.objects for insert to authenticated with check (
  bucket_id = 'recordings' and (storage.foldername(name))[1] = auth.uid()::text
  and exists (select 1 from public.profiles p where p.id = auth.uid() and p.status = 'approved'));
create policy "own audio or admin read" on storage.objects for select to authenticated using (
  bucket_id = 'recordings' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
create policy "own unsold audio delete" on storage.objects for delete to authenticated using (
  bucket_id = 'recordings' and (public.is_admin() or ((storage.foldername(name))[1] = auth.uid()::text
  and not exists (select 1 from public.recordings r where r.file_path = name and r.sold))));
create policy "speakers upload own ID" on storage.objects for insert to authenticated with check (
  bucket_id = 'id-uploads' and (storage.foldername(name))[1] = auth.uid()::text
  and exists (select 1 from public.profiles p where p.id = auth.uid() and p.status in ('consented','age_check','ai_flagged')));
create policy "only admin sees IDs" on storage.objects for select to authenticated using (bucket_id = 'id-uploads' and public.is_admin());
create policy "only admin deletes IDs" on storage.objects for delete to authenticated using (bucket_id = 'id-uploads' and public.is_admin());
