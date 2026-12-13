BEGIN;
DO $$
DECLARE
 fase constant uuid := '6c12c0ad-da89-5a06-8763-364e4e12d1ff';
 nova constant uuid := '879af018-c88d-4c0a-a06c-767ebf39a94f';
 curta constant uuid := 'cecf7fb3-a0d4-5de3-8a3a-9c2afece5021';
 longa constant uuid := '45d798b5-10c7-5dca-b19b-4c20d0f0e3ef';
 inicio constant text := 'Deite-se de lado com o cotovelo sob o ombro. Apoie a face interna do tornozelo da perna de cima num banco firme e acolchoado. Mantenha os dois joelhos estendidos.';
 execucao constant text := 'Pressione o banco e eleve a bacia. Mantenha o ombro, a bacia e o tornozelo alinhados e a perna de baixo suspensa. Mantenha a posição pelo tempo indicado e desça devagar. Repita do outro lado.';
 cuidados constant text := 'Só após tolerar a alavanca curta e com autorização clínica. Pare se sentir dor na virilha ou no ombro.';
 erros constant text := 'Rodar o tronco, deixar a bacia cair ou apoiar o pé inferior no chão.';
 dicas constant text := 'Respire normalmente. Termine a série se perder o alinhamento.';
 movimento constant text := 'Eleve a bacia e aproxime a perna inferior da superior. Baixe lentamente a bacia, mantendo o tornozelo superior apoiado e os joelhos estendidos. Volte a subir com controlo e repita dos dois lados.';
 i integer;
BEGIN
 IF NOT EXISTS (SELECT 1 FROM protocol_phases WHERE id=fase AND protocol_id='0760f904-ad3e-578f-9f4c-1b86a50ec90d' AND phase_order=3) THEN RAISE EXCEPTION 'Verificar fase'; END IF;
 INSERT INTO public.wo_exercises(id,name,locais,categoria,equipamento,is_active,created_by,photo_url,tecnica_info,tecnica_notas,ajustes_maquina,contextos_exercicio,objetivos_exercicio)
 SELECT nova,'Copenhagen — adução isométrica de alavanca longa',locais,categoria,equipamento,true,created_by,
 'https://gc.joaomorais.pt/assets/exercicios/pubalgia/2026-12-13/longa-isometrica.webp',
 jsonb_build_object('posicao_inicial',array[inicio],'execucao',array[execucao],'pontos_chave',array[cuidados],'erros_comuns',array[erros],'dicas',array[dicas]),
 concat('Posição inicial',E'\n• ',inicio,E'\n\nExecução\n• ',execucao,E'\n\nPontos-chave\n• ',cuidados,E'\n\nErros comuns\n• ',erros,E'\n\nDicas\n• ',dicas),
 ajustes_maquina,contextos_exercicio,objetivos_exercicio FROM public.wo_exercises WHERE id=curta ON CONFLICT(id) DO NOTHING;
 IF NOT EXISTS (SELECT 1 FROM protocol_phase_exercises WHERE phase_id=fase AND exercise_id=nova) THEN
 FOR i IN REVERSE 16..12 LOOP
 UPDATE protocol_phase_exercises SET sort_order=i+1 WHERE phase_id=fase AND sort_order=i;
 END LOOP;
 INSERT INTO protocol_phase_exercises(id,phase_id,exercise_id,sort_order,context,is_optional,prescription_defaults,clinical_note)
 SELECT '0de407ad-b082-4508-a70f-6aef01271c09',fase,nova,12,context,true,prescription_defaults,'Alternativa manual · 3 × 15 s por lado · Confirmar a dose individual. Não acumular variantes.'
 FROM protocol_phase_exercises WHERE phase_id=fase AND exercise_id=curta;
 END IF;
 UPDATE wo_exercises SET name='Copenhagen — adução dinâmica de alavanca longa com ênfase excêntrica',
 tecnica_notas=replace(tecnica_notas,tecnica_info->'execucao'->>0,movimento),
 tecnica_info=jsonb_set(tecnica_info,'{execucao}',jsonb_build_array(movimento))
 WHERE id=longa AND name='Copenhagen — adução dinâmica de alavanca longa';
 IF (SELECT count(*) FROM protocol_phase_exercises x JOIN wo_exercises e ON e.id=x.exercise_id WHERE x.phase_id=fase AND x.exercise_id IN(curta,nova,longa) AND x.is_optional AND e.is_active AND e.tecnica_info IS NOT NULL)<>3 THEN RAISE EXCEPTION 'Verificar variantes'; END IF;
END $$;
COMMIT;
