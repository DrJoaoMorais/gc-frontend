-- Keep the existing clinic and role policies and require a verified second factor.
create policy gc_consultations_require_mfa
on public.consultations
as restrictive
for all to authenticated
using ((select auth.jwt() ->> 'aal') = 'aal2')
with check ((select auth.jwt() ->> 'aal') = 'aal2');

-- Digital consent follows the same staff roles as the existing paper workflow.
alter policy "Medico insere tokens" on public.consent_tokens
to authenticated
with check (
  created_by = (select auth.uid())
  and public.has_clinic_role(clinic_id, array['super_admin','admin','medico','administrativo'])
  and exists (
    select 1
    from public.patient_clinic pc
    join public.clinics c on c.id = pc.clinic_id and c.is_active
    where pc.patient_id = consent_tokens.patient_id
      and pc.clinic_id = consent_tokens.clinic_id
      and pc.is_active
  )
);

alter policy "Medico actualiza os seus tokens" on public.consent_tokens
to authenticated
using (
  created_by = (select auth.uid())
  and public.has_clinic_role(clinic_id, array['super_admin','admin','medico','administrativo'])
  and exists (
    select 1
    from public.patient_clinic pc
    join public.clinics c on c.id = pc.clinic_id and c.is_active
    where pc.patient_id = consent_tokens.patient_id
      and pc.clinic_id = consent_tokens.clinic_id
      and pc.is_active
  )
)
with check (
  created_by = (select auth.uid())
  and public.has_clinic_role(clinic_id, array['super_admin','admin','medico','administrativo'])
  and exists (
    select 1
    from public.patient_clinic pc
    join public.clinics c on c.id = pc.clinic_id and c.is_active
    where pc.patient_id = consent_tokens.patient_id
      and pc.clinic_id = consent_tokens.clinic_id
      and pc.is_active
  )
);

-- Public signing sessions are anonymous. Verify the recorded issuer, not the signer,
-- so a pending link created before the policy change cannot bypass the scope checks.
create function gc_security.consent_issuer_scope_active(
  p_issuer uuid, p_clinic uuid, p_patient uuid
) returns boolean
language sql stable security definer
set search_path = ''
as $$
  select
    exists (
      select 1
      from public.patient_clinic pc
      join public.clinics c on c.id = pc.clinic_id and c.is_active
      where pc.patient_id = p_patient and pc.clinic_id = p_clinic and pc.is_active
    )
    and (
      exists (
        select 1 from public.clinic_members cm
        where cm.user_id = p_issuer and cm.clinic_id = p_clinic and cm.is_active
          and cm.role in ('super_admin','admin','medico','administrativo')
      )
      or exists (
        select 1 from gc_global_private.administrators a
        where a.user_id = p_issuer and a.enabled
      )
    );
$$;
revoke all on function gc_security.consent_issuer_scope_active(uuid,uuid,uuid)
from public, anon, authenticated, service_role;

create function gc_security.check_consent_signature_scope()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  request public.consent_tokens;
begin
  select t.* into request
  from public.consent_tokens t
  where t.id = new.token_id
  for share of t;

  if not found or not gc_security.consent_issuer_scope_active(
    request.created_by, request.clinic_id, request.patient_id
  ) then
    raise exception 'Link de consentimento inválido.' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function gc_security.check_consent_signature_scope()
from public, anon, authenticated, service_role;

create trigger gc_consent_signature_scope
before insert on public.consent_signatures
for each row execute function gc_security.check_consent_signature_scope();

-- Preserve the existing status responses and historical signed acknowledgements.
create or replace function public.consent_get_context(p_token text)
returns table(status text, id uuid, document_type text, document_data jsonb, signed_at timestamptz)
language plpgsql security definer
set search_path = ''
as $$
declare
  request public.consent_tokens;
begin
  select t.* into request from public.consent_tokens t where t.token = p_token;

  if not found then
    return query select 'invalid'::text, null::uuid, null::text, null::jsonb, null::timestamptz;
    return;
  end if;

  if request.status in ('signed', 'paper_signed') then
    return query select request.status::text, request.id, request.document_type::text,
                        request.document_data, request.signed_at;
    return;
  end if;

  if request.status = 'expired' or request.expires_at is null or request.expires_at <= now() then
    return query select 'expired'::text, null::uuid, null::text, null::jsonb, null::timestamptz;
    return;
  end if;

  if request.status is distinct from 'pending' or not gc_security.consent_issuer_scope_active(
    request.created_by, request.clinic_id, request.patient_id
  ) then
    return query select 'invalid'::text, null::uuid, null::text, null::jsonb, null::timestamptz;
    return;
  end if;

  return query select 'ok'::text, request.id, request.document_type::text,
                      request.document_data, null::timestamptz;
end;
$$;
