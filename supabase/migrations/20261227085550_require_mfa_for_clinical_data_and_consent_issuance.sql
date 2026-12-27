-- Staff sessions must have passed MFA before direct access to clinical records,
-- bookings, documents or consent administration. Existing clinic policies
-- still determine which rows an authenticated member may use.
create policy gc_patients_require_mfa
on public.patients as restrictive for all to authenticated
using ((select auth.jwt() ->> 'aal') = 'aal2')
with check ((select auth.jwt() ->> 'aal') = 'aal2');

create policy gc_patient_clinic_require_mfa
on public.patient_clinic as restrictive for all to authenticated
using ((select auth.jwt() ->> 'aal') = 'aal2')
with check ((select auth.jwt() ->> 'aal') = 'aal2');

create policy gc_appointments_require_mfa
on public.appointments as restrictive for all to authenticated
using ((select auth.jwt() ->> 'aal') = 'aal2')
with check ((select auth.jwt() ->> 'aal') = 'aal2');

create policy gc_documents_require_mfa
on public.documents as restrictive for all to authenticated
using ((select auth.jwt() ->> 'aal') = 'aal2')
with check ((select auth.jwt() ->> 'aal') = 'aal2');

-- This also covers signing new download URLs and writes via the Storage API.
create policy gc_document_objects_require_mfa
on storage.objects as restrictive for all to authenticated
using (bucket_id <> 'documents' or (select auth.jwt() ->> 'aal') = 'aal2')
with check (bucket_id <> 'documents' or (select auth.jwt() ->> 'aal') = 'aal2');

-- Paper and digital consent administration is privileged. Public signing
-- functions use a scoped token and do not inherit the staff MFA policy.
create policy gc_paper_consents_require_mfa
on public.consents as restrictive for all to authenticated
using ((select auth.jwt() ->> 'aal') = 'aal2')
with check ((select auth.jwt() ->> 'aal') = 'aal2');

create policy gc_consent_tokens_require_mfa
on public.consent_tokens as restrictive for all to authenticated
using ((select auth.jwt() ->> 'aal') = 'aal2')
with check ((select auth.jwt() ->> 'aal') = 'aal2');

create policy gc_consent_signatures_require_mfa
on public.consent_signatures as restrictive for select to authenticated
using ((select auth.jwt() ->> 'aal') = 'aal2');

-- Keep the existing overloads, ownership, grants, defaults and implementations
-- when adding MFA to staff entry points whose SECURITY DEFINER bypasses RLS.
do $migration$
declare
  target text;
  routine_oid regprocedure;
  definition text;
  entry_pattern constant text := '^[[:blank:]]*begin[[:blank:]]*$';
  guard constant text := $guard$\&
  if ((select auth.jwt() ->> 'role') = 'authenticated'
      or current_setting('role', true) = 'authenticated')
      and (select auth.jwt() ->> 'aal') is distinct from 'aal2' then
    raise exception 'Dupla autenticação necessária.' using errcode = '42501';
  end if;
$guard$;
begin
  foreach target in array array[
    'public.create_patient_for_clinic(uuid,text,date,text,text,text,text,text,text,text,text,text,text,text,text,text,text)',
    'public.create_patient_for_clinic_v2(uuid,text,date,text,text,text,text,text,text,text,text,text,text,text,text,text,text,text)',
    'public.create_patient_for_clinic_v3(uuid,text,date,text,text,text,text,text,text,text,text,text,text,text,text,text,text,text)',
    'public.update_patient_for_clinic(uuid,uuid,text,text,text,text,text,text,text,text,text,text,text,text,text)',
    'public.update_patient_for_clinic(uuid,uuid,text,text,text,text,text,text,text,text,text,text)',
    'public.gc_transfer_patient_with_followup(uuid,uuid)',
    'public.expire_consent_tokens()',
    'gc_finance_private.agenda_set_status(uuid,text)'
  ] loop
    routine_oid := to_regprocedure(target);
    if routine_oid is null then
      continue;
    end if;

    select pg_get_functiondef(p.oid) into definition
    from pg_proc p join pg_language l on l.oid = p.prolang
    where p.oid = routine_oid and p.prosecdef and l.lanname = 'plpgsql';

    if definition is null or regexp_count(definition, entry_pattern, 1, 'in') <> 1 then
      raise exception 'Não foi possível aplicar a regra de dupla autenticação a %.', target;
    end if;

    execute regexp_replace(definition, entry_pattern, guard, 'in');
  end loop;
end
$migration$;

-- Pending bookings in the finance panel use a separate SECURITY DEFINER
-- routine and can include patient names. Apply MFA before listing any rows.
create or replace function gc_finance_private.agenda_pending(p_clinic_ids uuid[], p_before date, p_limit integer)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  with allowed as materialized (
    select r.id, r.data, r.patient_id, r.appointment_id, r.tipo_acto, r.appt_status, r.financial_status,
      jsonb_build_object('nome', e.nome, 'clinic_id', e.clinic_id) as entidades_financeiras,
      case when p.id is not null and exists (
        select 1
        from public.patient_clinic pc
        left join public.clinic_members m on m.clinic_id = pc.clinic_id
        where pc.patient_id = p.id and (
          (m.user_id = auth.uid() and m.is_active)
          or (case when auth.role() = 'authenticated' then public.gc_my_global_admin()
            and public.has_clinic_role(pc.clinic_id, array['super_admin']::text[]) else false end)
        )
      ) then jsonb_build_object('full_name', p.full_name) end as patients
    from public.registos_financeiros r
    join public.entidades_financeiras e on e.id = r.entidade_id
    left join public.patients p on p.id = r.patient_id
    where auth.uid() is not null and e.clinic_id is not null
      and (select auth.jwt() ->> 'aal') = 'aal2'
      and (p_clinic_ids is null or e.clinic_id = any(p_clinic_ids))
      and public.is_clinic_member(e.clinic_id)
      and (r.appointment_id is null or exists (
        select 1 from public.appointments a
        where a.id = r.appointment_id and public.is_clinic_member(a.clinic_id)
      ))
      and r.appt_status in ('scheduled', 'arrived')
      and r.data < coalesce(p_before, current_date)
  ), limited as (
    select * from allowed order by data desc, id limit greatest(0, least(coalesce(p_limit, 20), 100))
  )
  select jsonb_build_object(
    'count', (select count(*) from allowed),
    'rows', coalesce((select jsonb_agg(to_jsonb(l) order by l.data desc, l.id) from limited l), '[]'::jsonb)
  );
$$;

-- This restricted consultation listing uses its own staff checks instead of
-- the consultations RLS. Require the same MFA as direct consultation reads.
create or replace function public.get_consultation_headers_for_patient(p_patient_id uuid)
returns table(id uuid, clinic_id uuid, patient_id uuid, report_date date, created_at timestamptz,
              author_user_id uuid, author_display_name text)
language sql security definer
set search_path = ''
as $$
  select c.id, c.clinic_id, c.patient_id, c.report_date, c.created_at, c.author_user_id, c.author_display_name
  from public.consultations c
  where c.patient_id = p_patient_id
    and ((select auth.jwt() ->> 'aal') = 'aal2'
      or (select auth.jwt() ->> 'role') = 'service_role')
    and (
      (case when auth.role() = 'authenticated' then public.gc_my_global_admin()
        and public.has_clinic_role(c.clinic_id, array['super_admin']::text[]) else false end)
      or exists (
        select 1 from public.clinic_members cm
        where cm.user_id = auth.uid() and cm.role = 'secretary' and cm.clinic_id = c.clinic_id
      )
    )
  order by c.report_date desc, c.created_at desc;
$$;

-- Keep the function staff-only if the legacy function is absent in a new installation.
revoke execute on function public.get_consultation_headers_for_patient(uuid) from public, anon;
grant execute on function public.get_consultation_headers_for_patient(uuid) to authenticated;
