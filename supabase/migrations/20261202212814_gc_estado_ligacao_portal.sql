-- A personal link proves possession of an opaque token. Return only its state.
create function public.patient_portal_link_status(p_token text) returns text
language sql stable security definer set search_path = '' as $$
  select case when p_token is null or length(p_token) not between 20 and 512 then 'ligacao_invalida'
    else coalesce((
      select case
        when pl.revoked_at is not null then 'acompanhamento_terminado'
        when pl.access_expires_at <= now() then 'ligacao_expirada'
        else 'ativa'
      end
      from public.patient_portal_links pl
      where pl.token = p_token or exists (
        select 1 from public.patient_portal_link_aliases a
        where a.link_id = pl.id and a.old_token = p_token
      )
      order by (pl.revoked_at is null) desc, (pl.token = p_token) desc
      limit 1
    ), 'ligacao_invalida') end;
$$;
revoke all on function public.patient_portal_link_status(text) from public, anon, authenticated;
grant execute on function public.patient_portal_link_status(text) to anon, authenticated;
