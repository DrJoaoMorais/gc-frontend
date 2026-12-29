-- Refuse concurrent changes to the previously reviewed production function definitions.
DO $$ BEGIN
 IF md5(pg_get_functiondef('public.submit_consent_signature_v2(jsonb,text)'::regprocedure)) <> 'fd7b9f9307c0efb2c1a8023fda2a87ff'
 OR md5(pg_get_functiondef('public.consent_get_context(text)'::regprocedure)) <> 'f8eaf13f5fdb890364bcbb0d97f3f484' THEN
  RAISE EXCEPTION 'As funções de consentimento mudaram; migração cancelada.';
 END IF;
END $$;
-- Durable two-phase archive. No historical consent data is modified.
CREATE TABLE gc_security.consent_archive_drafts (
 signature_id uuid PRIMARY KEY REFERENCES public.consent_signatures(id) ON DELETE CASCADE,
 signature_png text NOT NULL CHECK (length(signature_png)<=300000 AND starts_with(signature_png,'data:image/png;base64,')),
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE gc_security.consent_archive_drafts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE gc_security.consent_archive_drafts FROM PUBLIC,anon,authenticated;
GRANT SELECT,DELETE ON TABLE gc_security.consent_archive_drafts TO service_role;

CREATE OR REPLACE FUNCTION public.submit_consent_signature_v2(payload jsonb, p_link_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  DECLARE
    sig_id uuid;
    v_token_id uuid;
    v_status public.consent_token_status;
    v_expires_at timestamptz;
    v_request public.consent_tokens;
    v_mode text := payload->>'pdf_upload_mode';
    v_png text := payload->>'signature_png';
    v_signed_at timestamptz := now();
  BEGIN
    IF v_mode IS NULL OR v_mode NOT IN ('server-v1','server-v2') THEN
      RAISE EXCEPTION 'Esta página foi atualizada. Recarregue o link antes de assinar.' USING ERRCODE='42501';
    END IF;
    IF nullif(btrim(p_link_token),'') IS NULL THEN
      RAISE EXCEPTION 'Link de consentimento inválido.' USING ERRCODE='42501';
    END IF;
    v_token_id := (payload->>'token_id')::uuid;

    SELECT * INTO v_request
      FROM public.consent_tokens WHERE id = v_token_id AND token = p_link_token FOR UPDATE;
    v_status := v_request.status;
    v_expires_at := v_request.expires_at;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Link de consentimento inválido.' USING ERRCODE='42501';
    END IF;
    IF v_status <> 'pending' THEN
      RAISE EXCEPTION 'Este consentimento já não está pendente (estado atual: %).', v_status;
    END IF;
    IF v_expires_at IS NULL OR v_expires_at <= now() THEN
      RAISE EXCEPTION 'Este link de consentimento expirou.';
    END IF;

    IF gc_security.consent_issuer_scope_active(v_request.created_by, v_request.clinic_id, v_request.patient_id) IS DISTINCT FROM true THEN
      RAISE EXCEPTION 'Link de consentimento inválido.' USING ERRCODE='42501';
    END IF;
    -- The token row is locked: an interrupted archive is resumed, never inserted again.
    SELECT s.id, s.signed_at INTO sig_id, v_signed_at FROM public.consent_signatures s
      JOIN gc_security.consent_archive_drafts d ON d.signature_id=s.id WHERE s.token_id=v_token_id;
    IF FOUND THEN
      IF v_mode <> 'server-v2' THEN RAISE EXCEPTION 'Recarregue o link para concluir o arquivo.'; END IF;
      RETURN jsonb_build_object('signature_id',sig_id,'signed_at',v_signed_at);
    END IF;
    IF EXISTS (SELECT 1 FROM public.consent_signatures s WHERE s.token_id=v_token_id) THEN
      RAISE EXCEPTION 'Já existe uma assinatura. Contacte a clínica.';
    END IF;
    v_signed_at := now();
    IF v_mode = 'server-v2' THEN
      IF nullif(btrim(payload->>'patient_name_typed'),'') IS NULL OR length(payload->>'patient_name_typed')>300 
        OR v_png IS NULL OR length(v_png)>300000 OR v_png !~ '^data:image/png;base64,iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$' THEN
        RAISE EXCEPTION 'Nome ou assinatura inválidos.';
      END IF;
      IF v_request.document_type::text='rgpd' AND EXISTS (
        SELECT 1 FROM unnest(ARRAY['rgpd_health_care','rgpd_contact','rgpd_billing','rgpd_digital_storage','rgpd_digital_sign','rgpd_reminders','rgpd_communications','rgpd_research']) AS k
        WHERE jsonb_typeof(payload->k) IS DISTINCT FROM 'boolean'
      ) THEN RAISE EXCEPTION 'Responda a todas as opções de consentimento.'; END IF;
      IF v_request.document_type::text <> 'rgpd' AND (nullif(btrim(payload->>'joint_treated'),'') IS NULL OR length(payload->>'joint_treated')>300 OR length(coalesce(payload->>'patient_questions',''))>4000) THEN
        RAISE EXCEPTION 'Preencha os dados do procedimento.';
      END IF;
    END IF;

    INSERT INTO public.consent_signatures (
      id, token_id, patient_name_typed,
      rgpd_health_care, rgpd_contact, rgpd_billing,
      rgpd_digital_storage, rgpd_digital_sign, rgpd_reminders,
      rgpd_communications, rgpd_research,
      joint_treated, patient_questions, technique,
      user_agent, signed_at
    ) VALUES (
      gen_random_uuid(),
      v_token_id,
      payload->>'patient_name_typed',
      (payload->>'rgpd_health_care')::boolean,
      (payload->>'rgpd_contact')::boolean,
      (payload->>'rgpd_billing')::boolean,
      (payload->>'rgpd_digital_storage')::boolean,
      (payload->>'rgpd_digital_sign')::boolean,
      (payload->>'rgpd_reminders')::boolean,
      (payload->>'rgpd_communications')::boolean,
      (payload->>'rgpd_research')::boolean,
      payload->>'joint_treated',
      payload->>'patient_questions',
      (payload->>'technique')::public.consent_technique,
      payload->>'user_agent',
      v_signed_at
    ) RETURNING id INTO sig_id;

    UPDATE public.consent_tokens
    SET status = 'signed', signed_at = v_signed_at
    WHERE id = v_token_id;

    RETURN jsonb_build_object('signature_id', sig_id, 'signed_at', v_signed_at);
  END;
  $function$;

CREATE OR REPLACE FUNCTION public.consent_get_context(p_token text)
RETURNS TABLE(status text,id uuid,document_type text,document_data jsonb,signed_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE request public.consent_tokens; v_signature uuid; v_archived boolean;
BEGIN
  SELECT t.* INTO request FROM public.consent_tokens t WHERE t.token=p_token;
  IF NOT FOUND THEN RETURN QUERY SELECT 'invalid'::text,null::uuid,null::text,null::jsonb,null::timestamptz; RETURN; END IF;
  IF request.status='paper_signed' THEN
    RETURN QUERY SELECT 'paper_signed'::text,request.id,request.document_type::text,request.document_data,request.signed_at; RETURN;
  END IF;
  IF request.status='signed' THEN
    SELECT EXISTS(SELECT 1 FROM public.consent_signatures s JOIN storage.objects o ON o.bucket_id='documents' AND o.name=coalesce(nullif(s.pdf_path,''),CASE WHEN s.pdf_url LIKE 'https://nxfnzzcuqzxmzsihbrtp.supabase.co/storage/v1/object/public/documents/%' THEN split_part(s.pdf_url,'/storage/v1/object/public/documents/',2) END) WHERE s.token_id=request.id) INTO v_archived;
    RETURN QUERY SELECT 'signed'::text,request.id,request.document_type::text,
      request.document_data || jsonb_build_object('archive_state',CASE WHEN v_archived THEN 'complete' ELSE 'review' END),request.signed_at; RETURN;
  END IF;
  IF request.status='expired' OR request.expires_at IS NULL OR request.expires_at<=now() THEN
    RETURN QUERY SELECT 'expired'::text,null::uuid,null::text,null::jsonb,null::timestamptz; RETURN;
  END IF;
  IF request.status IS DISTINCT FROM 'pending' OR gc_security.consent_issuer_scope_active(request.created_by,request.clinic_id,request.patient_id) IS DISTINCT FROM true THEN
    RETURN QUERY SELECT 'invalid'::text,null::uuid,null::text,null::jsonb,null::timestamptz; RETURN;
  END IF;
  SELECT s.id INTO v_signature FROM public.consent_signatures s JOIN gc_security.consent_archive_drafts d ON d.signature_id=s.id WHERE s.token_id=request.id;
  IF FOUND THEN
    -- Compatibility with the PDF renderer: virtual signature state, NOT the persisted completion state.
    -- No signature image or other evidence is sent to the public browser.
    RETURN QUERY SELECT 'signed'::text,request.id,request.document_type::text,
      jsonb_build_object('archive_state','pending','signature_id',v_signature),request.signed_at; RETURN;
  END IF;
  RETURN QUERY SELECT 'ok'::text,request.id,request.document_type::text,request.document_data,null::timestamptz;
END; $$;

-- The archive renderer is a service-only invoker. No public client may read drafts.
CREATE FUNCTION public.gc_consent_archive_context(p_sig_id uuid,p_link_token text) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path TO '' AS $$
DECLARE v_status text; v_doc jsonb; v_token uuid; v_result jsonb;
BEGIN
  SELECT c.status,c.document_data,c.id INTO v_status,v_doc,v_token FROM public.consent_get_context(p_link_token) c;
  IF v_status IS DISTINCT FROM 'signed' OR v_token IS NULL THEN RETURN NULL; END IF;
  SELECT jsonb_build_object('archived',true) INTO v_result
  FROM public.consent_signatures s JOIN public.consent_tokens t ON t.id=s.token_id
  JOIN storage.objects o ON o.bucket_id='documents' AND o.name=s.pdf_path
  WHERE s.id=p_sig_id AND t.id=v_token AND t.status='signed' AND t.token=p_link_token;
  IF FOUND THEN RETURN v_result; END IF;
  IF v_doc->>'archive_state' IS DISTINCT FROM 'pending' OR v_doc->>'signature_id' IS DISTINCT FROM p_sig_id::text THEN RETURN NULL; END IF;
  SELECT jsonb_build_object('archived',false,'token_id',t.id,'document_type',t.document_type::text,
    'clinic_name',t.document_data->>'clinic_name','signature_id',s.id,'signature_png',d.signature_png,
    'signed_at',s.signed_at,'patient_name_typed',s.patient_name_typed,
    'joint_treated',s.joint_treated,'technique',s.technique::text,'patient_questions',s.patient_questions,
    'rgpd_health_care',s.rgpd_health_care,'rgpd_contact',s.rgpd_contact,'rgpd_billing',s.rgpd_billing,
    'rgpd_digital_storage',s.rgpd_digital_storage,'rgpd_digital_sign',s.rgpd_digital_sign,
    'rgpd_reminders',s.rgpd_reminders,'rgpd_communications',s.rgpd_communications,'rgpd_research',s.rgpd_research)
    INTO v_result
  FROM public.consent_signatures s JOIN public.consent_tokens t ON t.id=s.token_id
  JOIN gc_security.consent_archive_drafts d ON d.signature_id=s.id
  WHERE s.id=p_sig_id AND t.id=v_token AND t.token=p_link_token AND t.status='pending' AND t.expires_at>now();
  RETURN v_result;
END; $$;
REVOKE ALL ON FUNCTION public.gc_consent_archive_context(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.gc_consent_archive_context(uuid,text) TO service_role;

CREATE FUNCTION public.gc_finalize_consent_archive(p_sig_id uuid,p_link_token text,p_pdf_path text) RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path TO '' AS $$
DECLARE v_token uuid; v_status public.consent_token_status; v_signed_at timestamptz; v_context jsonb; v_path text;
BEGIN
  SELECT t.id,t.status,s.signed_at INTO v_token,v_status,v_signed_at
  FROM public.consent_tokens t JOIN public.consent_signatures s ON s.token_id=t.id
  WHERE t.token=p_link_token AND s.id=p_sig_id FOR UPDATE OF t,s;
  IF NOT FOUND THEN RAISE EXCEPTION 'Consentimento inválido.' USING ERRCODE='42501'; END IF;
  v_path := 'consents/'||v_token::text||'/signed_'||p_sig_id::text||'.pdf';
  IF p_pdf_path IS DISTINCT FROM v_path THEN RAISE EXCEPTION 'Documento inválido.' USING ERRCODE='42501'; END IF;
  v_context:=public.gc_consent_archive_context(p_sig_id,p_link_token);
  IF v_context IS NULL THEN RAISE EXCEPTION 'Consentimento inválido ou expirado.' USING ERRCODE='42501'; END IF;
  IF (v_context->>'archived')::boolean THEN RETURN; END IF;
  IF NOT EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='documents' AND o.name=v_path) THEN
    RAISE EXCEPTION 'PDF ainda não guardado.';
  END IF;
  -- Same transaction: the existing association function preserves its object checks and binding trigger.
  UPDATE public.consent_tokens SET status='signed',signed_at=v_signed_at WHERE id=v_token;
  PERFORM public.update_consent_pdf_v2(p_sig_id,p_link_token,v_path);
  DELETE FROM gc_security.consent_archive_drafts WHERE signature_id=p_sig_id;
END; $$;
REVOKE ALL ON FUNCTION public.gc_finalize_consent_archive(uuid,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.gc_finalize_consent_archive(uuid,text,text) TO service_role;

-- Fail the migration if new archive internals were made callable by browser roles.
DO $$ BEGIN
 IF has_table_privilege('anon','gc_security.consent_archive_drafts','SELECT')
 OR has_table_privilege('authenticated','gc_security.consent_archive_drafts','SELECT')
 OR has_function_privilege('anon','public.gc_consent_archive_context(uuid,text)','EXECUTE')
 OR has_function_privilege('authenticated','public.gc_consent_archive_context(uuid,text)','EXECUTE')
 OR has_function_privilege('anon','public.gc_finalize_consent_archive(uuid,text,text)','EXECUTE')
 OR has_function_privilege('authenticated','public.gc_finalize_consent_archive(uuid,text,text)','EXECUTE')
 THEN RAISE EXCEPTION 'Permissões de arquivo inesperadas.'; END IF;
END $$;
