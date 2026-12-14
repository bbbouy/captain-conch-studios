-- Island Voices update (Dec 14, 2026): fixed rate per accepted hour instead of a % of each sale.
-- Speakers can no longer see what the buyer paid. Each recording is paid once, on its first paid sale.
alter table public.batches add column if not exists speaker_rate numeric;
alter table public.batches add column if not exists speaker_total numeric;
alter table public.payouts add column if not exists rate numeric;
alter table public.payouts add column if not exists batch_label text;
alter table public.payouts add column if not exists created_at timestamptz not null default now();
alter table public.recordings add column if not exists paid_batch uuid references public.batches on delete set null;
drop policy if exists "speakers see their batches" on public.batches;
drop function if exists public.record_payment(uuid, numeric);

create or replace function public.record_payment(p_batch uuid, p_amount numeric, p_rate numeric)
returns void language plpgsql security definer set search_path = public as $$
declare lbl text; total numeric;
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  if p_rate is null or p_rate < 0 then raise exception 'Enter a rate'; end if;
  select name into lbl from public.batches where id = p_batch;
  -- recordings in this batch not already paid in an earlier sale
  update public.recordings set paid_batch = p_batch
   where id in (select recording_id from public.batch_items where batch_id = p_batch) and paid_batch is null;
  delete from public.payouts where batch_id = p_batch and paid_at is null;
  insert into public.payouts (batch_id, user_id, accepted_minutes, amount, rate, batch_label)
    select p_batch, rc.user_id, round(sum(rc.duration_sec) / 60, 2), round(p_rate * sum(rc.duration_sec) / 3600, 2), p_rate, lbl
      from public.recordings rc where rc.paid_batch = p_batch group by rc.user_id
    on conflict (batch_id, user_id) do nothing;
  select coalesce(sum(amount), 0) into total from public.payouts where batch_id = p_batch;
  update public.batches set amount_received = p_amount, speaker_rate = p_rate, speaker_total = total, buyer_paid_at = now() where id = p_batch;
end $$;
