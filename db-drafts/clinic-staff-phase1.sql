-- DRAFT ONLY. Not a Supabase migration. Do not execute in production.
-- Additive pilot registry: does not modify auth.users, profiles, clinic_members,
-- appointments, clinical/financial tables, or any of their RLS policies.
begin;

create table public.gc_clinic_staff (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete restrict,
  full_name text not null check (char_length(btrim(full_name)) between 1 and 160),
  profession text check (profession in (
    'medico','fisioterapeuta','fisiologista','nutricionista','podologista','psicologo',
    'administrativo','assistente_social','tecnico_fisioterapia','massagista',
    'enfermeiro','terapeuta_ocupacional','terapeuta_fala','outro'
  )),
  other_profession text check (char_length(other_profession) <= 100),
  management_role text check (management_role = 'clinic_director'),
  institutional_id text check (
    char_length(institutional_id) <= 254
    and institutional_id=lower(btrim(institutional_id))
    and institutional_id ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
  ),
  contact_email text check (
    char_length(contact_email) <= 254
    and contact_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
  ),
  phone text check (char_length(phone) <= 50),
  professional_number text check (char_length(professional_number) <= 80),
  is_active boolean not null default true,
  revision bigint not null default 1 check (revision > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_by uuid default auth.uid(),
  check (profession is not null or management_role is not null),
  check (case when profession='outro' then other_profession is not null and length(btrim(other_profession))>0 else other_profession is null end)
);
create unique index gc_clinic_staff_identifier_unique
  on public.gc_clinic_staff(clinic_id,institutional_id) where institutional_id is not null;
create index gc_clinic_staff_clinic_active on public.gc_clinic_staff(clinic_id,is_active);

-- Separate non-exposed schema. No privilege elevation.
create schema gc_staff_private;
revoke all on schema gc_staff_private from public,anon,authenticated;
create function gc_staff_private.stamp_staff_update() returns trigger
  language plpgsql security invoker set search_path = '' as $$
begin
  new.revision := old.revision + 1;
  new.updated_at := pg_catalog.now();
  new.updated_by := auth.uid();
  return new;
end;
$$;
revoke all on function gc_staff_private.stamp_staff_update() from public,anon,authenticated;
create trigger gc_clinic_staff_stamp_update before update on public.gc_clinic_staff
  for each row execute function gc_staff_private.stamp_staff_update();

alter table public.gc_clinic_staff enable row level security;
alter table public.gc_clinic_staff force row level security;

-- A pilot roster is only available to existing superadmins with an active
-- association to this pilot clinic. A registered director is a job function,
-- NOT a grant of access. No legacy role or account is changed.
create policy gc_clinic_staff_select on public.gc_clinic_staff
  for select to authenticated using (
    (select auth.uid()) is not null
    and exists(select 1 from public.clinics c where c.id=gc_clinic_staff.clinic_id and c.slug='lahs' and c.is_active)
    and exists(select 1 from public.clinic_members m where m.user_id=(select auth.uid()) and m.is_active and m.clinic_id=gc_clinic_staff.clinic_id)
    and exists(select 1 from public.clinic_members m where m.user_id=(select auth.uid()) and m.is_active and m.role='super_admin')
  );
create policy gc_clinic_staff_insert on public.gc_clinic_staff
  for insert to authenticated with check (
    (select auth.uid()) is not null
    and exists(select 1 from public.clinics c where c.id=gc_clinic_staff.clinic_id and c.slug='lahs' and c.is_active)
    and exists(select 1 from public.clinic_members m where m.user_id=(select auth.uid()) and m.is_active and m.clinic_id=gc_clinic_staff.clinic_id)
    and exists(select 1 from public.clinic_members m where m.user_id=(select auth.uid()) and m.is_active and m.role='super_admin')
  );
create policy gc_clinic_staff_update on public.gc_clinic_staff
  for update to authenticated using (
    (select auth.uid()) is not null
    and exists(select 1 from public.clinics c where c.id=gc_clinic_staff.clinic_id and c.slug='lahs' and c.is_active)
    and exists(select 1 from public.clinic_members m where m.user_id=(select auth.uid()) and m.is_active and m.clinic_id=gc_clinic_staff.clinic_id)
    and exists(select 1 from public.clinic_members m where m.user_id=(select auth.uid()) and m.is_active and m.role='super_admin')
  ) with check (
    (select auth.uid()) is not null
    and exists(select 1 from public.clinics c where c.id=gc_clinic_staff.clinic_id and c.slug='lahs' and c.is_active)
    and exists(select 1 from public.clinic_members m where m.user_id=(select auth.uid()) and m.is_active and m.clinic_id=gc_clinic_staff.clinic_id)
    and exists(select 1 from public.clinic_members m where m.user_id=(select auth.uid()) and m.is_active and m.role='super_admin')
  );
revoke all on public.gc_clinic_staff from public,anon,authenticated;
grant select on public.gc_clinic_staff to authenticated;
grant insert(clinic_id,full_name,profession,other_profession,management_role,institutional_id,contact_email,phone,professional_number,is_active)
  on public.gc_clinic_staff to authenticated;
grant update(full_name,profession,other_profession,management_role,institutional_id,contact_email,phone,professional_number,is_active)
  on public.gc_clinic_staff to authenticated;
-- No DELETE; deactivate to preserve history. No client updates of scope,
-- revision or actors; no changes to privileges of existing tables.
commit;
