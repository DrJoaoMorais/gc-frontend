create function public.confirmar_faturacao_dia_novo_cuidar(
  p_clinica text, p_dia date, p_etapa text, p_registos jsonb
) returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_clinica uuid;
  v_agora timestamptz := statement_timestamp();
  v_estado text;
  v_ids uuid[];
  v_registos jsonb;
  v_gravados integer;
begin
  if p_clinica is null or p_clinica not in ('athletix','joao-morais-web')
     or p_dia is null or p_dia > (v_agora at time zone 'Europe/Lisbon')::date then
    raise exception 'Clínica ou dia inválido.';
  end if;
  select c.id into v_clinica from public.clinics c
  where c.slug = p_clinica and c.is_active;
  if not exists (
    select 1 from public.clinic_members m
    where m.clinic_id = v_clinica and m.user_id = (select auth.uid())
      and m.is_active and m.role in ('medico','super_admin')
  ) then
    raise exception 'Sem permissão para faturar nesta clínica.' using errcode = '42501';
  end if;
  v_estado := case p_etapa when 'sent' then 'enviado_contabilista'
    when 'issued' then 'recibo_emitido' when 'paid' then 'pago' end;
  if v_estado is null then raise exception 'Etapa de faturação inválida.'; end if;

  with atos as materialized (
    select r.id,r.updated_at from public.registos_financeiros r
    join public.entidades_financeiras e on e.id = r.entidade_id
    join public.appointments a on a.id = r.appointment_id
    where e.clinic_id = v_clinica and a.clinic_id = v_clinica and e.tipo = 'acto'
      and r.data = p_dia and (a.start_at at time zone 'Europe/Lisbon')::date = p_dia
      and a.status = 'done' and a.mode::text <> 'bloqueio' and r.appt_status = 'done'
      and a.financial_status is distinct from 'honorarios_dispensados'
      and r.financial_status is distinct from 'honorarios_dispensados'
      and a.patient_id = r.patient_id and r.tipo_acto is distinct from 'Avença mensal'
    order by r.id
    for share of a for update of r
  )
  select array_agg(id),jsonb_object_agg(id,updated_at)
  into v_ids,v_registos from atos;
  if v_ids is null or jsonb_typeof(p_registos) is distinct from 'object' then
    raise exception 'Os registos do dia mudaram. Atualiza a página e confere o pedido.';
  end if;
  if (select count(*) from jsonb_each(p_registos)) <> cardinality(v_ids)
     or exists (select 1 from jsonb_each_text(v_registos) as r(id,versao)
       where not p_registos ? r.id or r.versao::timestamptz is distinct from (p_registos->>r.id)::timestamptz) then
    raise exception 'Os registos do dia mudaram. Atualiza a página e confere o pedido.';
  end if;
  if exists (
    select 1 from public.registos_financeiros r
    join public.controlo_faturacao h on h.entidade_id = r.entidade_id
    where r.id = any(v_ids) and h.granularidade in ('dia','mensal')
      and h.chave = case h.granularidade when 'dia' then p_dia::text else to_char(p_dia,'YYYY-MM') end
      and (h.enviado_contabilista_at is not null or h.estado <> 'por_enviar' or h.envio_id is not null)
      and (h.enviado_contabilista_at is null or r.created_at is null or r.created_at <= h.enviado_contabilista_at)
  ) then
    raise exception 'O dia tem um fecho anterior. Confere o histórico de faturação.';
  end if;

  insert into public.controlo_faturacao as atual
    (entidade_id,granularidade,chave,data_referencia,registo_financeiro_id,estado,enviado_contabilista_at,recibo_emitido_at,pago_at)
  select r.entidade_id,'registo',r.id::text,p_dia,r.id,v_estado,
    case when p_etapa = 'sent' then v_agora end,
    case when p_etapa = 'issued' then v_agora end,
    case when p_etapa = 'paid' then v_agora end
  from public.registos_financeiros r where r.id = any(v_ids)
    and (p_etapa = 'sent' and r.web_pedido_id is null or exists (
      select 1 from public.controlo_faturacao h where h.entidade_id = r.entidade_id
        and h.granularidade = 'registo' and h.chave = r.id::text and h.enviado_contabilista_at is not null
        and (p_etapa <> 'paid' or h.recibo_emitido_at is not null)
    ))
  order by r.id
  on conflict (entidade_id,granularidade,chave) do update set
    estado = case
      when atual.estado = 'pago' or (atual.recibo_emitido_at is not null and p_etapa = 'sent') then atual.estado
      else excluded.estado end,
    enviado_contabilista_at = coalesce(atual.enviado_contabilista_at,excluded.enviado_contabilista_at),
    recibo_emitido_at = coalesce(atual.recibo_emitido_at,excluded.recibo_emitido_at),
    pago_at = coalesce(atual.pago_at,excluded.pago_at)
  where atual.data_referencia = excluded.data_referencia
    and atual.registo_financeiro_id = excluded.registo_financeiro_id;
  get diagnostics v_gravados = row_count;
  if v_gravados <> cardinality(v_ids) then
    raise exception 'Confere o estado dos pedidos e das faturas antes de continuar.';
  end if;
  return v_gravados;
end;
$$;
revoke all on function public.confirmar_faturacao_dia_novo_cuidar(text,date,text,jsonb) from public, anon;
grant execute on function public.confirmar_faturacao_dia_novo_cuidar(text,date,text,jsonb) to authenticated;
