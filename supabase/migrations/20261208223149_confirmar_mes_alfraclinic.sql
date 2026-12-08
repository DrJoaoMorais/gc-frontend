create function public.confirmar_mes_alfraclinic(
  p_entidade uuid, p_mes date, p_etapa text, p_registos jsonb
) returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_clinica uuid;
  v_fim date;
  v_chaves jsonb;
  v_registos jsonb;
  v_entidades uuid[];
  v_total integer;
  v_gravados integer;
  v_estado text;
  v_agora timestamptz := statement_timestamp();
begin
  if not exists (
    select 1 from public.clinic_members cm
    where cm.user_id = (select auth.uid()) and cm.is_active and cm.role = 'super_admin'
  ) then
    raise exception 'Confirmação mensal reservada a superadministradores.' using errcode = '42501';
  end if;
  select e.clinic_id into v_clinica
  from public.entidades_financeiras e
  where e.id = p_entidade and e.ativa and e.tipo = 'acto' and lower(trim(e.nome)) = 'alfraclinic';
  if v_clinica is null or p_mes is null or extract(day from p_mes) <> 1
     or p_mes > date_trunc('month', v_agora at time zone 'Europe/Lisbon')::date then
    raise exception 'Clínica ou mês inválido.';
  end if;
  v_estado := case p_etapa when 'sent' then 'enviado_contabilista'
    when 'issued' then 'recibo_emitido' when 'paid' then 'pago' end;
  if v_estado is null then raise exception 'Etapa de faturação inválida.'; end if;
  v_fim := (p_mes + interval '1 month')::date;
  select array_agg(e.id) into v_entidades
  from public.entidades_financeiras e
  where e.id = p_entidade or (e.ativa and e.clinic_id = v_clinica and e.tipo = 'avenca');

  with registos as materialized (
    select r.id, r.entidade_id, r.data, r.valor,
      coalesce(e.faturacao_granularidade, case e.tipo when 'avenca' then 'mensal' else 'dia' end) as granularidade,
      r.tipo_acto, r.web_preco_pendente, r.web_preco_confirmado_at
    from public.registos_financeiros r
    join public.entidades_financeiras e on e.id = r.entidade_id
    where r.entidade_id = any(v_entidades) and r.data >= p_mes and r.data < v_fim
      and lower(r.appt_status) = 'done' and r.financial_status is distinct from 'honorarios_dispensados'
  ), movimentos as (
    select distinct r.entidade_id, r.granularidade,
      case r.granularidade when 'mensal' then to_char(p_mes,'YYYY-MM')
           when 'dia' then to_char(r.data,'YYYY-MM-DD') else r.id::text end as chave,
      case when r.granularidade='mensal' then p_mes else r.data end as data_referencia,
      case when r.granularidade='registo' then r.id end as registo_financeiro_id
    from registos r
    where r.valor > 0 and (
      (r.granularidade='mensal' and r.tipo_acto='Avença mensal') or
      (r.granularidade in ('dia','registo') and r.tipo_acto is distinct from 'Avença mensal'
        and not coalesce(r.web_preco_pendente,false) and r.web_preco_confirmado_at is null)
    )
  )
  select
    (select jsonb_agg(to_jsonb(m) order by m.entidade_id,m.granularidade,m.chave) from movimentos m),
    (select jsonb_object_agg(r.id,round(r.valor::numeric*100)) from registos r where r.valor <> 0),
    (select count(*) from registos r where r.valor is null or r.valor < 0 or (
      r.valor > 0 and not exists (select 1 from movimentos m where m.entidade_id=r.entidade_id
        and (m.granularidade='mensal' and r.tipo_acto='Avença mensal'
          or m.granularidade='dia' and m.data_referencia=r.data and r.tipo_acto is distinct from 'Avença mensal'
            and not coalesce(r.web_preco_pendente,false) and r.web_preco_confirmado_at is null
          or m.granularidade='registo' and m.registo_financeiro_id=r.id))
    ))
  into v_chaves,v_registos,v_total;

  if v_chaves is null or v_total <> 0 or v_registos is distinct from p_registos then
    raise exception 'Os movimentos ou os valores do mês mudaram. Atualiza a página e confere o total.';
  end if;
  if exists (
    select 1 from public.controlo_faturacao h
    where h.entidade_id = any(v_entidades) and h.data_referencia >= p_mes and h.data_referencia < v_fim
      and (h.envio_id is not null or not exists (
        select 1 from jsonb_to_recordset(v_chaves) as m(entidade_id uuid,granularidade text,chave text)
        where (m.entidade_id,m.granularidade,m.chave) = (h.entidade_id,h.granularidade,h.chave)
      ))
  ) then
    raise exception 'Há movimentos deste mês associados a outro circuito. Confere o histórico.';
  end if;

  insert into public.controlo_faturacao as atual
    (entidade_id,granularidade,chave,data_referencia,registo_financeiro_id,estado,enviado_contabilista_at,recibo_emitido_at,pago_at)
  select m.entidade_id,m.granularidade,m.chave,m.data_referencia,m.registo_financeiro_id,v_estado,
    case when p_etapa='sent' then v_agora end,
    case when p_etapa='issued' then v_agora end,
    case when p_etapa='paid' then v_agora end
  from jsonb_to_recordset(v_chaves) as m(entidade_id uuid,granularidade text,chave text,data_referencia date,registo_financeiro_id uuid)
  order by m.entidade_id,m.granularidade,m.chave
  on conflict (entidade_id,granularidade,chave) do update set
    estado = case
      when atual.estado='pago' or (atual.estado='recibo_emitido' and p_etapa='sent') then atual.estado
      else excluded.estado end,
    enviado_contabilista_at = coalesce(atual.enviado_contabilista_at,excluded.enviado_contabilista_at),
    recibo_emitido_at = coalesce(atual.recibo_emitido_at,excluded.recibo_emitido_at),
    pago_at = coalesce(atual.pago_at,excluded.pago_at)
  where atual.envio_id is null and atual.data_referencia=excluded.data_referencia
    and atual.registo_financeiro_id is not distinct from excluded.registo_financeiro_id;
  get diagnostics v_gravados = row_count;
  if v_gravados <> jsonb_array_length(v_chaves) then
    raise exception 'O histórico do mês mudou. Atualiza a página e tenta novamente.';
  end if;
  return v_gravados;
end;
$$;
revoke all on function public.confirmar_mes_alfraclinic(uuid,date,text,jsonb) from public, anon;
grant execute on function public.confirmar_mes_alfraclinic(uuid,date,text,jsonb) to authenticated;
