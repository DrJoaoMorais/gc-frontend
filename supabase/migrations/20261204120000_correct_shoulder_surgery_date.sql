create function public.correct_shoulder_surgery_date(
  p_protocol text, p_patient_id uuid, p_clinic_id uuid, p_review_id uuid,
  p_previous_date date, p_new_date date
) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  review_table text;
  operated_side text;
  review_date date;
  collision boolean;
begin
  if auth.uid() is distinct from '32a24abe-cd69-42d9-bf3a-3355f4f6e28c'::uuid
    or not exists (
      select 1 from public.patient_clinic
      where patient_id = p_patient_id and clinic_id = p_clinic_id
    ) then
    raise exception 'Acesso não autorizado' using errcode = '42501';
  end if;
  if p_previous_date is null or p_new_date is null
    or p_new_date > (now() at time zone 'Europe/Lisbon')::date then
    raise exception 'Data da cirurgia inválida' using errcode = '22023';
  end if;

  review_table := case p_protocol
    when 'coifa' then 'wo_coifa_reviews'
    when 'bankart' then 'wo_bankart_reviews'
    when 'tsa' then 'wo_tsa_reviews'
    when 'rsa' then 'wo_rsa_reviews'
  end;
  if review_table is null then
    raise exception 'Protocolo inválido' using errcode = '22023';
  end if;

  -- Serialize against inserts while moving all revisions of the existing episode.
  execute format('lock table public.%I in share row exclusive mode', review_table);
  execute format(
    'select surgery_date, operated_side from public.%I where id = $1 and patient_id = $2 and clinic_id = $3', review_table
  ) into review_date, operated_side using p_review_id, p_patient_id, p_clinic_id;
  if review_date = p_new_date then return true; end if;
  if review_date is distinct from p_previous_date then return false; end if;

  execute format(
    'select exists (select 1 from public.%I where patient_id = $1 and clinic_id = $2 and surgery_date = $3 and operated_side = $4)', review_table
  ) into collision using p_patient_id, p_clinic_id, p_new_date, operated_side;
  if collision then
    raise exception 'Já existe uma cirurgia desse lado na data escolhida' using errcode = '23505';
  end if;

  execute format(
    'update public.%I set surgery_date = $1 where patient_id = $2 and clinic_id = $3 and surgery_date = $4 and operated_side = $5', review_table
  ) using p_new_date, p_patient_id, p_clinic_id, p_previous_date, operated_side;
  return true;
end;
$$;

revoke all on function public.correct_shoulder_surgery_date(text, uuid, uuid, uuid, date, date)
  from public, anon, authenticated;
grant execute on function public.correct_shoulder_surgery_date(text, uuid, uuid, uuid, date, date)
  to authenticated;
