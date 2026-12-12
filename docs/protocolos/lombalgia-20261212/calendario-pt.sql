BEGIN;

-- A entrada pertence ao link ativo, e o acesso exige o dispositivo associado.
CREATE OR REPLACE FUNCTION public.gc_agendar_pt_lombalgia(
  p_portal_token text,
  p_plan_token text,
  p_circuit_id text,
  p_destination_id text,
  p_destination_date date,
  p_circuit_date date DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_link uuid;
  v_plan public.wo_prescriptions%rowtype;
  v_source jsonb;
  v_target jsonb;
  v_template jsonb;
  v_strength_template jsonb;
  v_sessions jsonb;
  v_week date;
  v_today date := (now() AT TIME ZONE 'Europe/Lisbon')::date;
  v_ids text[];
BEGIN
  PERFORM public.gc_assert_content_access('portal', p_portal_token, 'pathology', NULL);
  v_link := public.gc_content_parent('portal', p_portal_token);
  IF v_link IS NULL OR NOT coalesce(public.patient_portal_allows(p_portal_token, 'pathology'), false) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'ligacao_indisponivel');
  END IF;

  SELECT pr.* INTO v_plan FROM public.wo_prescriptions pr
  WHERE pr.portal_link_id = v_link AND pr.token = p_plan_token
    AND pr.status = 'active' AND pr.expires_at > now()
  FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'plano_indisponivel');
  END IF;

  IF p_destination_date IS NULL OR p_destination_date < v_today OR
     p_destination_date < (v_plan.data->>'startDate')::date OR
     p_destination_date > (v_plan.data->>'endDate')::date OR
     p_destination_id IS NULL OR p_circuit_id = p_destination_id THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'data_indisponivel');
  END IF;

  v_sessions := v_plan.data->'sessions';
  v_week := date_trunc('week', p_destination_date::timestamp)::date;
  SELECT s INTO v_target FROM jsonb_array_elements(v_sessions) s
  WHERE s->>'session_id' = p_destination_id AND s->>'date' = p_destination_date::text
    AND s->'training_block'->>'category' = 'lombalgia-desportista'
    AND s->'training_block'->>'id' IN ('A', 'B');

  IF v_target IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'calendario_alterado');
  END IF;
  PERFORM public.gc_assert_content_access('exercise', p_plan_token, 'pathology', p_destination_id);

  IF p_circuit_id IS NOT NULL THEN
    SELECT s INTO v_source FROM jsonb_array_elements(v_sessions) s
    WHERE s->>'session_id' = p_circuit_id AND s->>'date' = p_circuit_date::text
      AND s->'training_block'->>'category' = 'lombalgia-desportista'
      AND s->'training_block'->>'id' = 'C';
    IF v_source IS NULL OR p_circuit_date < greatest(v_today, v_week) OR p_circuit_date >= v_week + 7
       OR p_circuit_date = p_destination_date THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'calendario_alterado');
    END IF;
    PERFORM public.gc_assert_content_access('exercise', p_plan_token, 'pathology', p_circuit_id);
  ELSE
    SELECT s->'training_block'->'pt_template', s->'training_block'->'pt_strength_blocks'
      INTO v_template, v_strength_template FROM jsonb_array_elements(v_sessions) s
    WHERE s->'training_block'->>'category' = 'lombalgia-desportista'
      AND s->>'date' >= v_week::text AND s->>'date' < (v_week + 7)::text
      AND jsonb_typeof(s->'training_block'->'pt_template') = 'array'
    LIMIT 1;
    IF EXISTS (SELECT 1 FROM jsonb_array_elements(v_sessions) s
        WHERE s->'training_block'->>'category' = 'lombalgia-desportista'
          AND s->'training_block'->>'id' = 'C'
          AND s->'training_block'->>'home_letter' = v_target->'training_block'->>'id'
          AND s->>'date' >= v_week::text AND s->>'date' < (v_week + 7)::text) THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'pt_indisponivel');
    END IF;
    IF v_template IS NULL OR jsonb_array_length(v_template) = 0 OR
       (SELECT count(*) FROM jsonb_array_elements(v_sessions) s
        WHERE s->'training_block'->>'category' = 'lombalgia-desportista'
          AND s->'training_block'->>'id' = 'C'
          AND s->>'date' >= v_week::text AND s->>'date' < (v_week + 7)::text) >= 2 THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'pt_indisponivel');
    END IF;
  END IF;

  v_ids := array_remove(ARRAY[p_destination_id,p_circuit_id], NULL);
  IF EXISTS (SELECT 1 FROM public.wo_session_logs l WHERE l.prescription_id = v_plan.id AND l.session_id = ANY(v_ids))
    OR EXISTS (SELECT 1 FROM public.wo_session_readiness r WHERE r.prescription_id = v_plan.id AND r.session_id = ANY(v_ids))
    OR EXISTS (SELECT 1 FROM public.wo_session_prescription_snapshots sn WHERE sn.prescription_id = v_plan.id
      AND sn.session_id = ANY(v_ids) AND sn.frozen_at IS NOT NULL) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'sessao_iniciada');
  END IF;

  IF p_circuit_id IS NULL THEN
    v_target := (v_target - 'strength_blocks') ||
      jsonb_build_object('blocks',v_template,'local','Ginásio','strength_version',1,
        'training_block',(v_target->'training_block') || jsonb_build_object('id','C','name','Circuito C','home_letter',v_target->'training_block'->>'id'));
    IF jsonb_typeof(v_strength_template) = 'array' THEN
      v_target := v_target || jsonb_build_object('strength_blocks',v_strength_template);
    END IF;
  ELSE
    v_source := v_source || jsonb_build_object('date', p_destination_date, 'order', v_target->'order');
    v_target := v_target || jsonb_build_object('date', p_circuit_date, 'order', (SELECT s->'order'
      FROM jsonb_array_elements(v_sessions) s WHERE s->>'session_id' = p_circuit_id));
  END IF;

  SELECT jsonb_agg(CASE s->>'session_id'
    WHEN p_destination_id THEN v_target WHEN p_circuit_id THEN v_source ELSE s END ORDER BY pos)
  INTO v_sessions FROM jsonb_array_elements(v_sessions) WITH ORDINALITY AS rows(s,pos);

  UPDATE public.wo_prescriptions SET data = jsonb_set(v_plan.data,'{sessions}',v_sessions)
  WHERE id = v_plan.id;
  RETURN jsonb_build_object('ok', true);
END;
$function$;

REVOKE ALL ON FUNCTION public.gc_agendar_pt_lombalgia(text,text,text,text,date,date) FROM public, authenticated;
GRANT EXECUTE ON FUNCTION public.gc_agendar_pt_lombalgia(text,text,text,text,date,date) TO anon;

COMMIT;
