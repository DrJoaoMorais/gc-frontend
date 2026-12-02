create table public.wo_tsa_reviews (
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
    references public.wo_tsa_reviews(patient_id, clinic_id, surgery_date, operated_side, id)
);
create index wo_tsa_reviews_recency
  on public.wo_tsa_reviews(patient_id, clinic_id, created_at desc, id desc);

alter table public.wo_tsa_reviews enable row level security;
revoke all on public.wo_tsa_reviews from public, anon, authenticated;
grant select on public.wo_tsa_reviews to authenticated;
grant insert (patient_id, clinic_id, surgery_date, operated_side, phase_id, previous_id, settings)
  on public.wo_tsa_reviews to authenticated;
create policy tsa_review_read on public.wo_tsa_reviews for select to authenticated
using ((select auth.uid()) = '32a24abe-cd69-42d9-bf3a-3355f4f6e28c'::uuid
  and exists (select 1 from public.patient_clinic pc
    where pc.patient_id = wo_tsa_reviews.patient_id and pc.clinic_id = wo_tsa_reviews.clinic_id));
create policy tsa_review_insert on public.wo_tsa_reviews for insert to authenticated
with check ((select auth.uid()) = '32a24abe-cd69-42d9-bf3a-3355f4f6e28c'::uuid
  and exists (select 1 from public.patient_clinic pc
    where pc.patient_id = wo_tsa_reviews.patient_id and pc.clinic_id = wo_tsa_reviews.clinic_id)
  and exists (select 1 from public.protocol_phases f join public.protocols_catalog p on p.id = f.protocol_id
    where f.id = wo_tsa_reviews.phase_id and p.name = 'Artroplastia Anatómica do Ombro (TSA)' and p.kind = 'cirurgico' and p.region = 'ombro'));

create table public.wo_tsa_plan_history (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null references public.wo_tsa_reviews(id),
  prescription_id uuid not null,
  sessions jsonb not null,
  saved_at timestamptz not null default clock_timestamp()
);
create index wo_tsa_plan_history_recency
  on public.wo_tsa_plan_history(review_id, saved_at desc);
alter table public.wo_tsa_plan_history enable row level security;
revoke all on public.wo_tsa_plan_history from public, anon, authenticated;
grant select on public.wo_tsa_plan_history to authenticated;
create policy tsa_plan_history_read on public.wo_tsa_plan_history for select to authenticated
using (exists (select 1 from public.wo_tsa_reviews r where r.id = review_id));

create schema if not exists private;
create function private.wo_capture_tsa_plan() returns trigger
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
    select r.id from public.wo_tsa_reviews r
    where r.patient_id = new.patient_id and r.clinic_id = new.clinic_id and r.previous_id is null
  loop
    scope := 'tsa:' || episode.id::text;
    select coalesce(jsonb_agg(s.value order by s.ordinality), '[]'::jsonb) into previous_plan
      from jsonb_array_elements(previous_sessions) with ordinality as s(value, ordinality)
      where s.value->>'recommendations_scope' = scope;
    select coalesce(jsonb_agg(s.value order by s.ordinality), '[]'::jsonb) into next_plan
      from jsonb_array_elements(next_sessions) with ordinality as s(value, ordinality)
      where s.value->>'recommendations_scope' = scope;
    if previous_plan is distinct from next_plan then
      insert into public.wo_tsa_plan_history(review_id, prescription_id, sessions)
        values (episode.id, new.id, next_plan);
    end if;
  end loop;
  return new;
end;
$$;
revoke all on function private.wo_capture_tsa_plan() from public, anon, authenticated;
create trigger wo_capture_tsa_plan
after insert or update of data, status on public.wo_prescriptions
for each row execute function private.wo_capture_tsa_plan();

create table public.wo_rsa_reviews (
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
    references public.wo_rsa_reviews(patient_id, clinic_id, surgery_date, operated_side, id)
);
create index wo_rsa_reviews_recency
  on public.wo_rsa_reviews(patient_id, clinic_id, created_at desc, id desc);

alter table public.wo_rsa_reviews enable row level security;
revoke all on public.wo_rsa_reviews from public, anon, authenticated;
grant select on public.wo_rsa_reviews to authenticated;
grant insert (patient_id, clinic_id, surgery_date, operated_side, phase_id, previous_id, settings)
  on public.wo_rsa_reviews to authenticated;
create policy rsa_review_read on public.wo_rsa_reviews for select to authenticated
using ((select auth.uid()) = '32a24abe-cd69-42d9-bf3a-3355f4f6e28c'::uuid
  and exists (select 1 from public.patient_clinic pc
    where pc.patient_id = wo_rsa_reviews.patient_id and pc.clinic_id = wo_rsa_reviews.clinic_id));
create policy rsa_review_insert on public.wo_rsa_reviews for insert to authenticated
with check ((select auth.uid()) = '32a24abe-cd69-42d9-bf3a-3355f4f6e28c'::uuid
  and exists (select 1 from public.patient_clinic pc
    where pc.patient_id = wo_rsa_reviews.patient_id and pc.clinic_id = wo_rsa_reviews.clinic_id)
  and exists (select 1 from public.protocol_phases f join public.protocols_catalog p on p.id = f.protocol_id
    where f.id = wo_rsa_reviews.phase_id and p.name = 'Artroplastia Invertida do Ombro (RSA)' and p.kind = 'cirurgico' and p.region = 'ombro'));

create table public.wo_rsa_plan_history (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null references public.wo_rsa_reviews(id),
  prescription_id uuid not null,
  sessions jsonb not null,
  saved_at timestamptz not null default clock_timestamp()
);
create index wo_rsa_plan_history_recency
  on public.wo_rsa_plan_history(review_id, saved_at desc);
alter table public.wo_rsa_plan_history enable row level security;
revoke all on public.wo_rsa_plan_history from public, anon, authenticated;
grant select on public.wo_rsa_plan_history to authenticated;
create policy rsa_plan_history_read on public.wo_rsa_plan_history for select to authenticated
using (exists (select 1 from public.wo_rsa_reviews r where r.id = review_id));

create schema if not exists private;
create function private.wo_capture_rsa_plan() returns trigger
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
    select r.id from public.wo_rsa_reviews r
    where r.patient_id = new.patient_id and r.clinic_id = new.clinic_id and r.previous_id is null
  loop
    scope := 'rsa:' || episode.id::text;
    select coalesce(jsonb_agg(s.value order by s.ordinality), '[]'::jsonb) into previous_plan
      from jsonb_array_elements(previous_sessions) with ordinality as s(value, ordinality)
      where s.value->>'recommendations_scope' = scope;
    select coalesce(jsonb_agg(s.value order by s.ordinality), '[]'::jsonb) into next_plan
      from jsonb_array_elements(next_sessions) with ordinality as s(value, ordinality)
      where s.value->>'recommendations_scope' = scope;
    if previous_plan is distinct from next_plan then
      insert into public.wo_rsa_plan_history(review_id, prescription_id, sessions)
        values (episode.id, new.id, next_plan);
    end if;
  end loop;
  return new;
end;
$$;
revoke all on function private.wo_capture_rsa_plan() from public, anon, authenticated;
create trigger wo_capture_rsa_plan
after insert or update of data, status on public.wo_prescriptions
for each row execute function private.wo_capture_rsa_plan();

-- Preserve phase IDs and the existing sport branch, and update the main progression.
update public.protocol_phases f
set name = case f.phase_order
     when 2 then 'Mobilidade ativa'
     when 3 then 'Fortalecimento inicial'
     when 4 then 'Função e regresso à atividade'
   end,
   anchor_from = case when f.phase_order = 4 then 16 else f.anchor_from end,
   anchor_to = case when f.phase_order = 3 then 16 else f.anchor_to end,
   data = case when f.phase_order = 4 then
     jsonb_set(f.data, '{nota_ancora}', to_jsonb('A partir da semana 16, conforme os critérios clínicos e a autorização cirúrgica.'::text))
     else f.data end
from public.protocols_catalog p
where p.id = f.protocol_id and p.is_active and p.region = 'ombro'
  and p.name in ('Artroplastia Anatómica do Ombro (TSA)', 'Artroplastia Invertida do Ombro (RSA)')
  and f.phase_order between 2 and 4;

update public.protocol_phases f
set data = jsonb_set(
  jsonb_set(f.data, '{contraindicacoes}', '["Evitar rotação interna ativa e forças sobre o subescapular até autorização.","Respeitar o limite operatório de rotação externa. Evitar extensão atrás do tronco, mão atrás das costas e apoio de peso." ]'::jsonb),
  '{recomendacoes}',
  (select jsonb_agg(case when r.value->>'title' = 'Cuidados nesta fase' then
      r.value || jsonb_build_object('text','Respeite os limites indicados pelo cirurgião. Evite rodar ativamente o braço para dentro, levar a mão atrás das costas e apoiar o peso no braço operado.')
      else r.value end order by r.ordinality)
   from jsonb_array_elements(f.data->'recomendacoes') with ordinality r))
from public.protocols_catalog p
where p.id = f.protocol_id and p.is_active and p.name = 'Artroplastia Anatómica do Ombro (TSA)'
  and p.region = 'ombro' and f.phase_order = 1;

update public.protocol_phases f
set data = jsonb_set(f.data, '{recomendacoes}', f.data->'recomendacoes' ||
  jsonb_build_array(jsonb_build_object('title','Dor nova no topo ou atrás do ombro',
    'text','Se surgir dor localizada no topo ou atrás do ombro, suspenda os exercícios de força e contacte a equipa.')))
from public.protocols_catalog p
where p.id = f.protocol_id and p.is_active and p.name = 'Artroplastia Invertida do Ombro (RSA)'
  and p.region = 'ombro' and f.phase_order between 2 and 4;

-- Reuse catalogued exercise sheets. Every addition is optional and individually dosed.
with fichas(tipo, fase, exercise_id, contexto, nota) as (
  values
    ('TSA',1,'09e5c080-7b46-4174-b355-ded65d0b0dca','Casa','Manter o membro apoiado.'),
    ('TSA',1,'3eb1a9fa-e078-4a56-9c32-84c90837900a','Casa','Cotovelo apoiado e sem carga, conforme indicação operatória.'),
    ('TSA',1,'88ee59b8-d780-4ab3-8e22-942f755a1299','Casa','Manter o membro apoiado.'),
    ('TSA',1,'d62e86a6-f614-4a2a-8ef3-4213a38b9224','Clínica','Iniciar apenas após autorização e ensinar a amplitude individual.'),
    ('RSA',1,'d62e86a6-f614-4a2a-8ef3-4213a38b9224','Clínica','Iniciar apenas após autorização e dentro da amplitude individual.'),
    ('TSA',2,'4792ce62-8eae-45c3-bcbb-518439ac6a34','Clínica','Treinar a progressão da elevação ativa e verificar compensações.'),
    ('RSA',2,'d62e86a6-f614-4a2a-8ef3-4213a38b9224','Clínica','Rever os limites da mobilidade assistida antes da transição para elevação ativa.'),
    ('TSA',3,'b8baad08-8b05-46b5-8e8e-55473ed0358d','Clínica','Ensinar controlo escapular e ajustar a resistência à avaliação.'),
    ('RSA',3,'4792ce62-8eae-45c3-bcbb-518439ac6a34','Clínica','Rever a qualidade da elevação antes de aumentar a carga no deltóide.'),
    ('TSA',4,'4792ce62-8eae-45c3-bcbb-518439ac6a34','Clínica','Treinar o alcance funcional sem compensações, na amplitude autorizada.'),
    ('RSA',4,'e6b7bf62-26bf-4fa3-9ed0-d23d667968d3','Clínica','Avaliar controlo e tolerância à rotação externa antes de definir a resistência.')
)
insert into public.protocol_phase_exercises
  (phase_id, exercise_id, sort_order, context, is_optional, prescription_defaults, clinical_note)
select f.id, e.id, 100 + row_number() over (partition by f.id order by e.name, e.id), i.contexto, true, '{}'::jsonb, i.nota
from fichas i
join public.wo_exercises e on e.id = i.exercise_id::uuid
join public.protocols_catalog p on p.is_active and p.region = 'ombro' and p.kind = 'cirurgico'
  and p.name = case i.tipo when 'TSA' then 'Artroplastia Anatómica do Ombro (TSA)' else 'Artroplastia Invertida do Ombro (RSA)' end
join public.protocol_phases f on f.protocol_id = p.id and f.phase_order = i.fase
on conflict (phase_id, exercise_id) do nothing;
