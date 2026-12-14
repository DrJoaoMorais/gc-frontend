-- Active staff in the selected clinic only.
create or replace function agenda_private.message_members(p_clinic_id uuid)
returns table(user_id uuid, display_name text)
language sql stable security definer set search_path = '' as $$
  select distinct dest.user_id,
    concat_ws(' · ',coalesce(nullif(btrim(dest.display_name),''),nullif(btrim(p.nome_completo),'')),
      case dest.role when 'administrativo' then 'Secretariado' when 'fisioterapeuta' then 'Fisioterapeuta'
      when 'medico' then 'Médico' when 'super_admin' then 'Superadministrador' else 'Administração' end)
  from public.clinic_members me
  join public.clinic_members dest on dest.clinic_id=me.clinic_id and dest.is_active
  left join public.profiles p on p.id=dest.user_id
  where me.user_id=auth.uid() and me.clinic_id=p_clinic_id and me.is_active
    and me.user_id<>dest.user_id
    and me.role in ('administrativo','admin','medico','super_admin','fisioterapeuta')
    and dest.role in ('administrativo','admin','medico','super_admin','fisioterapeuta')
    and not (me.role in ('administrativo','admin') and dest.role in ('administrativo','admin'))
  order by 2,1
$$;
-- Keep existing membership, patient and author checks. Apply also to older clients.
create policy message_allowed_pair on public.agenda_messages as restrictive
for insert to authenticated with check (
  exists (select 1 from agenda_private.message_members(agenda_messages.clinic_id) d
          where d.user_id=agenda_messages.recipient_id)
);
create policy message_participants on public.agenda_messages as restrictive
for select to authenticated using ((select auth.uid()) in (author_id,recipient_id));
create policy message_participants_update on public.agenda_messages as restrictive
for update to authenticated using ((select auth.uid()) in (author_id,recipient_id))
with check ((select auth.uid()) in (author_id,recipient_id));
