-- Compatibilidade entre o caminho canónico dos consentimentos e o vínculo do PDF.
-- Mantém as verificações de identidade, associação à clínica e RLS existentes.
-- A alteração é deliberadamente limitada à verificação do prefixo.
DO $migration$
DECLARE
  original_definition text;
  old_condition constant text := $old$IF NEW.storage_path NOT LIKE 'consents/'||NEW.patient_id::text||'/%' OR NEW.patient_id IS NULL THEN$old$;
  new_condition constant text := $new$IF NEW.patient_id IS NULL OR NOT (
    starts_with(NEW.storage_path, 'consents/' || NEW.patient_id::text || '/')
    OR starts_with(NEW.storage_path, 'clinic_' || NEW.clinic_id::text || '/patient_' || NEW.patient_id::text || '/consents/')
  ) THEN$new$;
BEGIN
  SELECT pg_get_functiondef('gc_security.bind_consent_object()'::regprocedure)
    INTO original_definition;
  IF original_definition IS NULL OR strpos(original_definition, old_condition) = 0 THEN
    RAISE EXCEPTION 'A versão da validação de consentimentos difere da versão revista; migração cancelada.';
  END IF;
  EXECUTE replace(original_definition, old_condition, new_condition);
END;
$migration$;
