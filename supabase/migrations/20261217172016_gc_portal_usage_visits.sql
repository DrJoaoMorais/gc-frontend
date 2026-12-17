-- Additive, isolated link-usage records. No existing clinical tables or policies changed.
create table public.gc_portal_usage_visits (
 id uuid primary key,
 link_id uuid not null references public.patient_portal_links(id) on delete cascade,
 patient_id uuid not null,
 clinic_id uuid not null,
 prescription_id uuid references public.wo_prescriptions(id) on delete set null,
 surface text not null check (surface in ('portal','exercise')),
 opened_at timestamptz not null default now(),
 last_seen_at timestamptz not null default now(),
 last_hidden_at timestamptz,
 visible_seconds integer not null default 0 check (visible_seconds >= 0),
 is_visible boolean not null default true
);
create index gc_portal_usage_patient_week_idx on public.gc_portal_usage_visits(clinic_id,patient_id,opened_at desc);
create index gc_portal_usage_link_idx on public.gc_portal_usage_visits(link_id,opened_at desc);
create index gc_portal_usage_rx_idx on public.gc_portal_usage_visits(prescription_id) where prescription_id is not null;
alter table public.gc_portal_usage_visits enable row level security;
revoke all on public.gc_portal_usage_visits from public,anon,authenticated;
grant select on public.gc_portal_usage_visits to authenticated;
create policy gc_usage_clinical_select on public.gc_portal_usage_visits for select to authenticated using (
 public.has_clinic_role(clinic_id,array['super_admin','admin','medico']::text[])
 and exists(select 1 from public.patient_clinic pc where pc.clinic_id=gc_portal_usage_visits.clinic_id and pc.patient_id=gc_portal_usage_visits.patient_id and pc.is_active)
);

-- Definer implementation is not exposed by the REST API, and access is
-- independently checked against the existing patient-device credential.
create schema gc_usage_private;
revoke all on schema gc_usage_private from public,authenticated;
grant usage on schema gc_usage_private to anon;
create function gc_usage_private.record_visit(p_kind text,p_token text,p_visit uuid,p_action text)
returns boolean language plpgsql security definer set search_path='' as $$
declare
 lid uuid; pl public.patient_portal_links; rx public.wo_prescriptions; tracked public.gc_portal_usage_visits;
 at_time timestamptz:=clock_timestamp(); secret text; elapsed int; rx_id uuid;
begin
 -- Do not count clinician previews, and do not accept raw patient/clinic IDs.
 if auth.uid() is not null or coalesce(auth.role(),'')<>'anon' or p_visit is null
    or p_kind not in ('portal','exercise') or p_action not in ('open','beat','pause','resume') then return false; end if;
 if p_token is null or length(p_token)>512 then return false; end if;
 lid:=public.gc_content_parent(p_kind,p_token);
 if lid is null then return false; end if;
 select * into pl from public.patient_portal_links where id=lid;
 if not found or pl.revoked_at is not null or (pl.access_expires_at is not null and pl.access_expires_at<=at_time) then return false;end if;
 secret:=coalesce(nullif(current_setting('request.headers',true),'')::jsonb,'{}'::jsonb)->>'x-gc-device-secret';
 if secret is null or length(secret)<>64 or pl.device_key_hash is null
    or encode(extensions.digest(secret,'sha256'),'hex')<>pl.device_key_hash then return false;end if;
 perform public.gc_assert_content_access(p_kind,p_token,null,null);
 if p_kind='exercise' then
   select * into rx from public.wo_prescriptions where token=p_token and portal_link_id=lid and patient_id=pl.patient_id and clinic_id=pl.created_clinic_id and status='active' and (expires_at is null or expires_at>at_time);
   if not found then return false;end if;
   rx_id:=rx.id;
 end if;
 if p_action='open' then
   -- Limit repeated openings without relying on client timestamps.
   if (select count(*) from public.gc_portal_usage_visits where link_id=lid and opened_at>at_time-interval '1 hour')>=120 then return false;end if;
   insert into public.gc_portal_usage_visits(id,link_id,patient_id,clinic_id,prescription_id,surface,opened_at,last_seen_at)
      values(p_visit,lid,pl.patient_id,pl.created_clinic_id,rx_id,p_kind,at_time,at_time)
      on conflict (id) do nothing;
   return exists(select 1 from public.gc_portal_usage_visits where id=p_visit and link_id=lid and surface=p_kind and prescription_id is not distinct from rx_id);
 end if;
 select * into tracked from public.gc_portal_usage_visits where id=p_visit and link_id=lid and patient_id=pl.patient_id and clinic_id=pl.created_clinic_id and surface=p_kind and prescription_id is not distinct from rx_id for update;
 if not found then return false;end if;
 elapsed:=greatest(0,floor(extract(epoch from at_time-tracked.last_seen_at))::int);
 -- Long gaps (offline, suspended browser, machine sleep) are not considered active.
 if p_action='resume' then
   update public.gc_portal_usage_visits set is_visible=true,last_seen_at=at_time,last_hidden_at=null where id=p_visit;
 elsif p_action in ('beat','pause') and tracked.is_visible then
   update public.gc_portal_usage_visits set visible_seconds=visible_seconds+case when elapsed<=45 then elapsed else 0 end,
      last_seen_at=at_time,is_visible=(p_action='beat'),last_hidden_at=case when p_action='pause' then at_time else null end where id=p_visit;
 end if;
 return true;
end $$;
revoke all on function gc_usage_private.record_visit(text,text,uuid,text) from public,authenticated;
grant execute on function gc_usage_private.record_visit(text,text,uuid,text) to anon;

create function public.gc_record_usage_visit(p_kind text,p_token text,p_visit uuid,p_action text)
returns boolean language sql security invoker set search_path='' as $$
 select gc_usage_private.record_visit(p_kind,p_token,p_visit,p_action)
$$;
revoke all on function public.gc_record_usage_visit(text,text,uuid,text) from public,authenticated;
grant execute on function public.gc_record_usage_visit(text,text,uuid,text) to anon;
