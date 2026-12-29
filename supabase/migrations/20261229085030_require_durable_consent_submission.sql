-- Once the new signing client is published, reject stale clients before inserting any signature.
-- Existing legacy PDF uploads remain valid, and no existing consent is changed.
DO $guard$
DECLARE d text; old_guard constant text := $old$IF v_mode IS NULL OR v_mode NOT IN ('server-v1','server-v2') THEN$old$;
 new_guard constant text := $new$IF v_mode IS DISTINCT FROM 'server-v2' THEN$new$;
BEGIN
 SELECT pg_get_functiondef('public.submit_consent_signature_v2(jsonb,text)'::regprocedure) INTO d;
 IF strpos(d,old_guard)=0 THEN RAISE EXCEPTION 'A versão da função de submissão diverge da revista.'; END IF;
 EXECUTE replace(d,old_guard,new_guard);
END;
$guard$;
