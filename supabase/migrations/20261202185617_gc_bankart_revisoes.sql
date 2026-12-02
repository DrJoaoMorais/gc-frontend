create table public.wo_bankart_reviews (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id),
  clinic_id uuid not null references public.clinics(id),
  surgery_date date not null,
  operated_side text not null check (operated_side in ('Direito', 'Esquerdo')),
  phase_id uuid not null references public.protocol_phases(id),
  previous_id uuid,
  settings jsonb not null check (jsonb_typeof(settings) = 'object'),
  created_at timestamptz not null default clock_timestamp(),
  unique (patient_id, clinic_id, surgery_date, operated_side, id),
  unique nulls not distinct (patient_id, clinic_id, surgery_date, operated_side, previous_id),
  foreign key (patient_id, clinic_id, surgery_date, operated_side, previous_id)
    references public.wo_bankart_reviews(patient_id, clinic_id, surgery_date, operated_side, id)
);
create index wo_bankart_reviews_recency
  on public.wo_bankart_reviews(patient_id, clinic_id, created_at desc, id desc);

alter table public.wo_bankart_reviews enable row level security;
revoke all on public.wo_bankart_reviews from public, anon, authenticated;
grant select on public.wo_bankart_reviews to authenticated;
grant insert (patient_id, clinic_id, surgery_date, operated_side, phase_id, previous_id, settings)
  on public.wo_bankart_reviews to authenticated;
create policy bankart_review_read on public.wo_bankart_reviews for select to authenticated
using ((select auth.uid()) = '32a24abe-cd69-42d9-bf3a-3355f4f6e28c'::uuid
  and exists (select 1 from public.patient_clinic pc
    where pc.patient_id = wo_bankart_reviews.patient_id and pc.clinic_id = wo_bankart_reviews.clinic_id));
create policy bankart_review_insert on public.wo_bankart_reviews for insert to authenticated
with check ((select auth.uid()) = '32a24abe-cd69-42d9-bf3a-3355f4f6e28c'::uuid
  and exists (select 1 from public.patient_clinic pc
    where pc.patient_id = wo_bankart_reviews.patient_id and pc.clinic_id = wo_bankart_reviews.clinic_id)
  and exists (select 1 from public.protocol_phases f join public.protocols_catalog p on p.id = f.protocol_id
    where f.id = wo_bankart_reviews.phase_id and p.name = 'Reparação de Bankart com remplissage' and p.kind = 'cirurgico' and p.region = 'ombro'));

create table public.wo_bankart_plan_history (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null references public.wo_bankart_reviews(id),
  prescription_id uuid not null,
  sessions jsonb not null,
  saved_at timestamptz not null default clock_timestamp()
);
create index wo_bankart_plan_history_recency
  on public.wo_bankart_plan_history(review_id, saved_at desc);
alter table public.wo_bankart_plan_history enable row level security;
revoke all on public.wo_bankart_plan_history from public, anon, authenticated;
grant select on public.wo_bankart_plan_history to authenticated;
create policy bankart_plan_history_read on public.wo_bankart_plan_history for select to authenticated
using (exists (select 1 from public.wo_bankart_reviews r where r.id = review_id));

create schema if not exists private;
create function private.wo_capture_bankart_plan() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  previous_sessions jsonb := '[]'::jsonb;
  next_sessions jsonb := '[]'::jsonb;
  episode record;
  scope text;
  previous_plan jsonb;
  next_plan jsonb;
begin
  if tg_op = 'UPDATE' and old.status = 'active' and jsonb_typeof(old.data->'sessions') = 'array' then
    previous_sessions := old.data->'sessions';
  end if;
  if new.status = 'active' and jsonb_typeof(new.data->'sessions') = 'array' then
    next_sessions := new.data->'sessions';
  end if;
  if previous_sessions = next_sessions then return new; end if;
  for episode in
    select r.id from public.wo_bankart_reviews r
    where r.patient_id = new.patient_id and r.clinic_id = new.clinic_id and r.previous_id is null
  loop
    scope := 'bankart:' || episode.id::text;
    select coalesce(jsonb_agg(s.value order by s.ordinality), '[]'::jsonb) into previous_plan
      from jsonb_array_elements(previous_sessions) with ordinality as s(value, ordinality)
      where s.value->>'recommendations_scope' = scope;
    select coalesce(jsonb_agg(s.value order by s.ordinality), '[]'::jsonb) into next_plan
      from jsonb_array_elements(next_sessions) with ordinality as s(value, ordinality)
      where s.value->>'recommendations_scope' = scope;
    if previous_plan is distinct from next_plan then
      insert into public.wo_bankart_plan_history(review_id, prescription_id, sessions)
        values (episode.id, new.id, next_plan);
    end if;
  end loop;
  return new;
end;
$$;
revoke all on function private.wo_capture_bankart_plan() from public, anon, authenticated;
create trigger wo_capture_bankart_plan
after insert or update of data, status on public.wo_prescriptions
for each row execute function private.wo_capture_bankart_plan();
