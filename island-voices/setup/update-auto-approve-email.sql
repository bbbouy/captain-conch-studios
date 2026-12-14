-- Island Voices update: auto-approve clean Didit passes + automatic emails.
-- Run once in Supabase → SQL Editor. Safe to run again.

-- ========== Settings (admin only) ==========
create table if not exists public.settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.settings enable row level security;
drop policy if exists "admin settings" on public.settings;
create policy "admin settings" on public.settings for all using (public.is_admin()) with check (public.is_admin());

insert into public.settings (key, value) values ('auto_approve', 'false'::jsonb) on conflict (key) do nothing;
-- Private value the database sends to the "notify" email function so nobody else can trigger emails.
insert into public.settings (key, value) values ('notify_secret', to_jsonb(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')))
  on conflict (key) do nothing;

-- ========== Auto-approve ==========
-- Runs after guard_profile (triggers fire in name order). Only acts when the switch is on and
-- Didit fully approved the person, the ID shows 18+, the face matched, and the ID age matches
-- the date of birth they typed (within 1 year). Everything else still waits for you.
create or replace function public.auto_approve() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  on_ boolean;
  id_age int;
  typed_age int;
begin
  if new.status <> 'ai_passed' or old.status = 'ai_passed' then return new; end if;
  select coalesce((value)::text = 'true', false) into on_ from public.settings where key = 'auto_approve';
  if not coalesce(on_, false) then return new; end if;
  if coalesce(new.ai_decision->>'didit_status', '') <> 'Approved' then return new; end if;
  if coalesce(new.ai_decision->>'face_match_status', '') <> 'Approved' then return new; end if;
  if (new.ai_decision->>'id_age') is null or new.dob is null then return new; end if;
  id_age := floor((new.ai_decision->>'id_age')::numeric);
  typed_age := extract(year from age(current_date, new.dob));
  if id_age < 18 or typed_age < 18 or abs(id_age - typed_age) > 1 then return new; end if;
  new.status := 'approved';
  new.reviewed_by := 'auto (Didit)';
  new.reviewed_at := now();
  new.review_note := 'Auto-approved: Didit approved, face matched, ID age ' || id_age || ' matches date of birth';
  return new;
end $$;
drop trigger if exists zz_auto_approve on public.profiles;
create trigger zz_auto_approve before update on public.profiles for each row execute function public.auto_approve();

-- ========== Emails when someone is approved or rejected ==========
create extension if not exists pg_net with schema extensions;

create table if not exists public.email_log (
  id bigint generated always as identity primary key,
  user_id uuid references public.profiles on delete cascade,
  kind text not null,
  ok boolean not null,
  detail text,
  created_at timestamptz not null default now()
);
alter table public.email_log enable row level security;
drop policy if exists "admin email log" on public.email_log;
create policy "admin email log" on public.email_log for select using (public.is_admin());

create or replace function public.notify_status() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare
  secret text;
begin
  if new.status is not distinct from old.status or new.status not in ('approved', 'rejected') then return new; end if;
  select value #>> '{}' into secret from public.settings where key = 'notify_secret';
  perform net.http_post(
    url := 'https://votaihgcbbgybkfzooia.supabase.co/functions/v1/notify',
    body := jsonb_build_object('user_id', new.id, 'status', new.status, 'was', old.status),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-notify-secret', coalesce(secret, ''))
  );
  return new;
exception when others then
  return new; -- an email problem must never block an approval
end $$;
drop trigger if exists notify_status on public.profiles;
create trigger notify_status after update on public.profiles for each row execute function public.notify_status();
