create function gc_finance_private.create_personal_external_activity(p_nome text, p_tipo text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_nome text := btrim(p_nome);
  v_id uuid;
begin
  if v_user is null or not exists (
    select 1 from public.clinic_members
    where user_id = v_user and is_active is true and role::text = 'super_admin'
  ) then
    raise exception 'Sem autorização para criar entidades externas.' using errcode = '42501';
  end if;
  if v_nome is null or char_length(v_nome) not between 1 and 120
     or p_tipo is null or p_tipo not in ('diaria','modulo') then
    raise exception 'Nome ou tipo inválido.' using errcode = '22023';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_user::text || ':' || lower(v_nome), 0));
  if exists (
    select 1 from public.entidades_financeiras e
    join gc_finance_private.personal_entity_owners o on o.entidade_id = e.id
    where o.owner_user_id = v_user and lower(btrim(e.nome)) = lower(v_nome)
  ) then
    raise exception 'Já existe uma entidade externa com esse nome.' using errcode = '23505';
  end if;

  insert into public.entidades_financeiras (nome, tipo, clinic_id, ativa, usa_subsistemas)
  values (v_nome, p_tipo, null, true, p_tipo = 'diaria')
  returning id into v_id;

  insert into gc_finance_private.personal_entity_owners (entidade_id, owner_user_id)
  values (v_id, v_user);
  return v_id;
end;
$$;

revoke all on function gc_finance_private.create_personal_external_activity(text,text) from public, anon, authenticated;
grant execute on function gc_finance_private.create_personal_external_activity(text,text) to authenticated;

create function public.gc_create_personal_external_activity(p_nome text, p_tipo text)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select gc_finance_private.create_personal_external_activity(p_nome,p_tipo);
$$;

revoke all on function public.gc_create_personal_external_activity(text,text) from public, anon, authenticated;
grant execute on function public.gc_create_personal_external_activity(text,text) to authenticated;
