-- Development migration candidate. Apply only after registry schema, on isolated DB.
-- The existing auth mechanism, user accounts and clinic_members policies are unchanged.
begin;
create table gc_staff_private.staff_access (
  user_id uuid primary key references auth.users(id) on delete cascade,
  staff_id uuid not null unique references public.gc_clinic_staff(id) on delete restrict,
  profile text not null check(profile in ('clinic_director','clinic_secretary','physiotherapist')),
  enabled boolean not null default false,
  created_at timestamptz not null default now()
);
alter table gc_staff_private.staff_access enable row level security;
revoke all on gc_staff_private.staff_access from public,anon,authenticated;

-- Server-side authorization: no client-supplied user/clinic/role. An account with
-- ANY legacy membership is excluded, even if inactive. MFA must be AAL2.
create function gc_staff_private.my_access()
returns table(staff_id uuid, clinic_id uuid, clinic_name text, profile text)
language sql stable security definer set search_path = '' as $$
 select s.id,s.clinic_id,c.name,a.profile
 from gc_staff_private.staff_access a
 join public.gc_clinic_staff s on s.id=a.staff_id
 join public.clinics c on c.id=s.clinic_id
 where a.user_id=auth.uid() and auth.uid() is not null
 and auth.jwt()->>'aal'='aal2'
 and a.enabled and s.is_active and c.is_active and c.slug='lahs'
 and not exists(select 1 from public.clinic_members m where m.user_id=auth.uid())
 and ((a.profile='clinic_director' and s.management_role='clinic_director')
 or (a.profile='clinic_secretary' and s.profession='administrativo')
 or (a.profile='physiotherapist' and s.profession='fisioterapeuta'));
$$;
revoke all on function gc_staff_private.my_access() from public,anon,authenticated;
grant usage on schema gc_staff_private to authenticated;
grant execute on function gc_staff_private.my_access() to authenticated;
create function public.gc_staff_my_access()
returns table(staff_id uuid,clinic_id uuid,clinic_name text,profile text)
language sql stable security invoker set search_path='' as $$
 select * from gc_staff_private.my_access();
$$;
revoke all on function public.gc_staff_my_access() from public,anon,authenticated;
grant execute on function public.gc_staff_my_access() to authenticated;

-- Director may edit only personnel in the authorized pilot clinic, never access links.
create policy gc_staff_director_select on public.gc_clinic_staff for select to authenticated
using (exists(select 1 from gc_staff_private.my_access() a where a.clinic_id=gc_clinic_staff.clinic_id and a.profile='clinic_director'));
create policy gc_staff_director_insert on public.gc_clinic_staff for insert to authenticated
with check (exists(select 1 from gc_staff_private.my_access() a where a.clinic_id=gc_clinic_staff.clinic_id and a.profile='clinic_director'));
create policy gc_staff_director_update on public.gc_clinic_staff for update to authenticated
using (exists(select 1 from gc_staff_private.my_access() a where a.clinic_id=gc_clinic_staff.clinic_id and a.profile='clinic_director'))
with check (exists(select 1 from gc_staff_private.my_access() a where a.clinic_id=gc_clinic_staff.clinic_id and a.profile='clinic_director'));

-- Directory projection: secretariat sees names/functions only. No contacts or
-- institutional identifiers, no clinical data, no editable access privileges.
create function gc_staff_private.directory()
returns table(id uuid,full_name text,profession text,other_profession text,management_role text,is_active boolean)
language sql stable security definer set search_path='' as $$
 select s.id,s.full_name,s.profession,s.other_profession,s.management_role,s.is_active
 from public.gc_clinic_staff s join gc_staff_private.my_access() a on a.clinic_id=s.clinic_id
 where a.profile in ('clinic_director','clinic_secretary') and s.is_active order by s.full_name;
$$;
revoke all on function gc_staff_private.directory() from public,anon,authenticated;
grant execute on function gc_staff_private.directory() to authenticated;
create function public.gc_staff_directory()
returns table(id uuid,full_name text,profession text,other_profession text,management_role text,is_active boolean)
language sql stable security invoker set search_path='' as $$select * from gc_staff_private.directory();$$;
revoke all on function public.gc_staff_directory() from public,anon,authenticated;
grant execute on function public.gc_staff_directory() to authenticated;
commit;
