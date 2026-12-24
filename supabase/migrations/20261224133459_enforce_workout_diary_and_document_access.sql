-- Keep the legacy history API and enforce the same portal scope as the plan.
create or replace function public.get_workout_logs(p_token text)
returns table(id uuid, session_id text, logged_at timestamptz, rpe smallint, feel smallint, sets jsonb, note text)
language plpgsql stable security definer
set search_path = ''
as $$
declare
  prescription public.wo_prescriptions;
  sessions jsonb;
begin
  select pr.* into prescription
  from public.wo_prescriptions pr
  where pr.token = p_token and pr.status = 'active' and pr.expires_at > now();

  if not found then return; end if;
  perform public.gc_assert_content_access('exercise', p_token, null, null);

  -- Historical standalone plans have no portal modules to filter.
  if prescription.portal_link_id is not null then
    sessions := case when jsonb_typeof(prescription.data->'sessions') = 'array'
      then prescription.data->'sessions' else '[]'::jsonb end;
    -- Like the central guard, use a frozen session if it is absent from the current plan.
    sessions := sessions || coalesce((
      select jsonb_agg(snap.snapshot || jsonb_build_object('session_id', snap.session_id))
      from public.wo_session_prescription_snapshots snap
      where snap.prescription_id = prescription.id and snap.frozen_at is not null
        and jsonb_typeof(snap.snapshot) = 'object'
        and not exists (
          select 1 from jsonb_array_elements(sessions) current_session
          where current_session->>'session_id' = snap.session_id
        )
    ), '[]'::jsonb);
    sessions := public.gc_filter_exercise_plan(p_token, jsonb_build_object('sessions', sessions))->'sessions';
  end if;

  return query
    select l.id, l.session_id, l.logged_at, l.rpe, l.feel, l.sets, l.note
    from public.wo_session_logs l
    where l.prescription_id = prescription.id
      and (prescription.portal_link_id is null or exists (
        select 1 from jsonb_array_elements(sessions) visible_session
        where visible_session->>'session_id' = l.session_id
      ))
    order by l.logged_at desc;
end;
$$;

-- The Edge Function checks this RPC under the patient identity, then writes
-- only the verified request to the private bucket with its server credentials.
create function public.gc_authorize_diary_photo_upload(p_token text)
returns boolean
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.patient_diary_tokens t
    where t.token = p_token and t.status = 'active'
      and t.starts_at <= now() and t.expires_at > now()
  ) then return false; end if;

  perform public.gc_assert_content_access_internal('diary', p_token, 'diary', null, false);
  return true;
end;
$$;
revoke all on function public.gc_authorize_diary_photo_upload(text)
from public, anon, authenticated, service_role;
grant execute on function public.gc_authorize_diary_photo_upload(text) to anon;
