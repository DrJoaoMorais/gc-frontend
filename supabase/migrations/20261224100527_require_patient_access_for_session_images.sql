-- Image reservations are requested on behalf of the patient, even when the
-- Edge Function calls the database with its server credentials.

create or replace function public.gc_assert_content_access_internal(
  p_kind text, p_token text, p_module text, p_session text, p_allow_privileged boolean
)
returns void
language plpgsql stable security definer set search_path = '' as $$
declare
  link_id uuid := public.gc_content_parent(p_kind, p_token);
  portal public.patient_portal_links;
  headers jsonb;
  device_secret text;
  module_key text := p_module;
  session_data jsonb;
begin
  -- Standalone historical requests with no portal retain their independent expiry.
  if link_id is null then return; end if;
  select * into portal from public.patient_portal_links where id = link_id;

  if p_allow_privileged and (
    coalesce(auth.role(), '') = 'service_role'
    or (auth.uid() is not null and public.has_clinic_role(
      portal.created_clinic_id, array['super_admin', 'admin', 'medico', 'administrativo']::text[]
    ))
  ) then return; end if;

  if portal.revoked_at is not null or portal.access_expires_at <= now() then
    raise exception 'Acesso ao acompanhamento indisponível' using errcode = '42501';
  end if;
  if p_kind = 'exercise' then
    if p_session is not null then
      select session into session_data
      from public.wo_prescriptions pr
      cross join lateral jsonb_array_elements(coalesce(pr.data->'sessions', '[]'::jsonb)) session
      where pr.token = p_token and session->>'session_id' = p_session
      limit 1;
      if session_data is null then
        select snap.snapshot into session_data
        from public.wo_session_prescription_snapshots snap
        join public.wo_prescriptions pr on pr.id = snap.prescription_id
        where pr.token = p_token and snap.session_id = p_session and snap.frozen_at is not null
        limit 1;
      end if;
      if session_data is null then
        raise exception 'Sessão indisponível' using errcode = '42501';
      end if;
      module_key := case when coalesce(session_data->>'notes', '') like 'Origem:%'
        then 'pathology' else 'activity' end;
    elsif not coalesce((portal.access_modules->>'activity')::boolean, true)
      and not coalesce((portal.access_modules->>'pathology')::boolean, true) then
      raise exception 'Exercício não incluído' using errcode = '42501';
    end if;
  end if;
  if module_key is not null and not coalesce((portal.access_modules->>module_key)::boolean, true) then
    raise exception 'Área não incluída no acesso' using errcode = '42501';
  end if;

  headers := coalesce(nullif(current_setting('request.headers', true), '')::jsonb, '{}'::jsonb);
  device_secret := headers->>'x-gc-device-secret';
  if device_secret is null or length(device_secret) < 32 or portal.device_key_hash is null
    or encode(extensions.digest(device_secret, 'sha256'), 'hex') <> portal.device_key_hash then
    raise exception 'Activação do navegador necessária' using errcode = '42501';
  end if;
end $$;
revoke all on function public.gc_assert_content_access_internal(text,text,text,text,boolean)
  from public, anon, authenticated, service_role;

-- Existing clinic and server callers keep their original authorization rules.
create or replace function public.gc_assert_content_access(
  p_kind text, p_token text, p_module text default null, p_session text default null
)
returns void
language sql stable security definer set search_path = '' as $$
  select public.gc_assert_content_access_internal(p_kind, p_token, p_module, p_session, true);
$$;

create or replace function public.wo_reserve_session_image(
  p_token uuid,
  p_session_id uuid,
  p_byte_size bigint,
  p_mime_type text
) returns table(image_id uuid, storage_path text, prescription_id uuid, patient_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rx public.wo_prescriptions%rowtype;
  v_token public.wo_prescriptions.token%type := p_token::text;
  v_image_id uuid := gen_random_uuid();
  v_path text;
begin
  if p_byte_size <= 0 or p_byte_size > 2097152 then
    raise exception 'invalid_image_size';
  end if;
  if p_mime_type not in ('image/jpeg', 'image/png', 'image/webp') then
    raise exception 'invalid_image_type';
  end if;

  select * into v_rx
  from public.wo_prescriptions
  where token = v_token and status = 'active' and expires_at > now()
  for update;
  if not found then raise exception 'invalid_plan'; end if;

  perform public.gc_assert_content_access_internal(
    'exercise', p_token::text, null, p_session_id::text, false
  );

  if not exists (
    select 1 from jsonb_array_elements(coalesce(v_rx.data->'sessions', '[]'::jsonb)) s
    where s->>'session_id' = p_session_id::text
  ) then raise exception 'invalid_session'; end if;

  -- Uma interrupção entre a reserva e o upload não pode consumir espaço para sempre.
  delete from public.wo_session_images as image
  where image.prescription_id = v_rx.id and image.status = 'pending' and image.created_at < now() - interval '15 minutes';

  if (select count(*) from public.wo_session_images as image
      where image.prescription_id = v_rx.id and image.session_id = p_session_id) >= 3 then
    raise exception 'session_image_limit';
  end if;
  if coalesce((select sum(image.byte_size) from public.wo_session_images as image
      where image.prescription_id = v_rx.id), 0) + p_byte_size > 52428800 then
    raise exception 'plan_storage_limit';
  end if;

  v_path := v_rx.id::text || '/' || v_rx.patient_id::text || '/' || p_session_id::text || '/' || v_image_id::text || '.webp';
  insert into public.wo_session_images(id, prescription_id, patient_id, session_id, storage_path, byte_size, mime_type)
  values (v_image_id, v_rx.id, v_rx.patient_id, p_session_id, v_path, p_byte_size, p_mime_type);
  return query select v_image_id, v_path, v_rx.id, v_rx.patient_id;
end;
$$;
