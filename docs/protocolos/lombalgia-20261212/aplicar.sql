BEGIN;

-- Uma ficha e uma ilustração por exercício. Os tempos de movimento são valores iniciais editáveis.

INSERT INTO public.wo_exercises (id, name, locais, categoria, equipamento, is_active, created_by, photo_url, tecnica_info, tecnica_notas, ajustes_maquina, contextos_exercicio, objetivos_exercicio, tempo_concentrico_s, tempo_excentrico_s) VALUES
  ('05f8a99f-d524-5a4f-b9e9-ba2f585b0bfc', 'Dead bug — braço e perna opostos', ARRAY['Casa', 'Clínica']::text[], ARRAY['Core']::text[], ARRAY['Peso Corporal']::text[], TRUE, '32a24abe-cd69-42d9-bf3a-3355f4f6e28c', 'https://gc.joaomorais.pt/assets/exercicios/lombalgia/2026-12-12/dead-bug.webp', '{"posicao_inicial": ["Deite-se de costas. Eleve os braços e dobre as ancas e os joelhos."], "execucao": ["Afaste um braço para trás e estenda a perna oposta. Regresse devagar e alterne."], "pontos_chave": ["Encurte o movimento se as costas arquearem ou a dor aumentar. Respire normalmente. Faça a dose indicada para cada lado."], "erros_comuns": ["Arquear a lombar à medida que a perna desce."], "dicas": ["Reduza a extensão da perna se perder o controlo da bacia."]}'::jsonb, 'Posição inicial
• Deite-se de costas. Eleve os braços e dobre as ancas e os joelhos.

Execução
• Afaste um braço para trás e estenda a perna oposta. Regresse devagar e alterne.

Pontos-chave
• Encurte o movimento se as costas arquearem ou a dor aumentar. Respire normalmente. Faça a dose indicada para cada lado.

Erros comuns
• Arquear a lombar à medida que a perna desce.

Dicas
• Reduza a extensão da perna se perder o controlo da bacia.', '[]'::jsonb, ARRAY['Reabilitação']::text[], ARRAY['Fortalecimento']::text[], 2, 2),
  ('b4f9b584-033b-58f9-b3b7-c789d06a0c18', 'Bird dog — extensão contralateral em quatro apoios', ARRAY['Casa', 'Clínica']::text[], ARRAY['Core']::text[], ARRAY['Peso Corporal']::text[], TRUE, '32a24abe-cd69-42d9-bf3a-3355f4f6e28c', 'https://gc.joaomorais.pt/assets/exercicios/lombalgia/2026-12-12/bird-dog.webp', '{"posicao_inicial": ["Coloque as mãos sob os ombros e os joelhos sob as ancas."], "execucao": ["Estenda um braço para a frente e a perna oposta para trás. Regresse devagar e alterne."], "pontos_chave": ["Mantenha a bacia nivelada. Comece apenas com o braço ou a perna se precisar. Faça a dose indicada para cada lado."], "erros_comuns": ["Rodar a bacia ou levantar a perna à custa de arquear a lombar."], "dicas": ["Imagine que tem de manter um copo de água pousado sobre a bacia."]}'::jsonb, 'Posição inicial
• Coloque as mãos sob os ombros e os joelhos sob as ancas.

Execução
• Estenda um braço para a frente e a perna oposta para trás. Regresse devagar e alterne.

Pontos-chave
• Mantenha a bacia nivelada. Comece apenas com o braço ou a perna se precisar. Faça a dose indicada para cada lado.

Erros comuns
• Rodar a bacia ou levantar a perna à custa de arquear a lombar.

Dicas
• Imagine que tem de manter um copo de água pousado sobre a bacia.', '[]'::jsonb, ARRAY['Reabilitação']::text[], ARRAY['Fortalecimento']::text[], 2, 2),
  ('d6cbe7bd-3477-5943-bd4f-eab68a429e63', 'Prancha frontal nos antebraços', ARRAY['Casa', 'Clínica']::text[], ARRAY['Core']::text[], ARRAY['Peso Corporal']::text[], TRUE, '32a24abe-cd69-42d9-bf3a-3355f4f6e28c', 'https://gc.joaomorais.pt/assets/exercicios/lombalgia/2026-12-12/prancha-frontal.webp', '{"posicao_inicial": ["Apoie os antebraços e as pontas dos pés num tapete, com os cotovelos sob os ombros."], "execucao": ["Eleve a bacia até alinhar o tronco e as pernas. Mantenha pelo tempo prescrito e descanse."], "pontos_chave": ["Respire normalmente. Encurte o tempo se perder o alinhamento ou sentir agravamento."], "erros_comuns": ["Deixar a bacia cair ou prender a respiração."], "dicas": ["Mantenha o olhar no tapete e continue a respirar durante a série."]}'::jsonb, 'Posição inicial
• Apoie os antebraços e as pontas dos pés num tapete, com os cotovelos sob os ombros.

Execução
• Eleve a bacia até alinhar o tronco e as pernas. Mantenha pelo tempo prescrito e descanse.

Pontos-chave
• Respire normalmente. Encurte o tempo se perder o alinhamento ou sentir agravamento.

Erros comuns
• Deixar a bacia cair ou prender a respiração.

Dicas
• Mantenha o olhar no tapete e continue a respirar durante a série.', '[]'::jsonb, ARRAY['Reabilitação']::text[], ARRAY['Fortalecimento']::text[], NULL, NULL),
  ('3159ee76-e1b5-5e8d-a42f-f048afd98a70', 'Prancha lateral no antebraço', ARRAY['Casa', 'Clínica']::text[], ARRAY['Core']::text[], ARRAY['Peso Corporal']::text[], TRUE, '32a24abe-cd69-42d9-bf3a-3355f4f6e28c', 'https://gc.joaomorais.pt/assets/exercicios/lombalgia/2026-12-12/prancha-lateral.webp', '{"posicao_inicial": ["Deite-se de lado com o cotovelo por baixo do ombro e os pés juntos."], "execucao": ["Apoie o antebraço e a borda do pé inferior. Eleve a bacia e mantenha pelo tempo prescrito. Repita do outro lado."], "pontos_chave": ["Mantenha o peito orientado para a frente. Pode começar com os joelhos dobrados e apoiados, se indicado. Faça a dose indicada para cada lado."], "erros_comuns": ["Rodar o peito para o chão ou deixar a bacia cair."], "dicas": ["Alinhe o ombro com o cotovelo e mantenha o olhar em frente."]}'::jsonb, 'Posição inicial
• Deite-se de lado com o cotovelo por baixo do ombro e os pés juntos.

Execução
• Apoie o antebraço e a borda do pé inferior. Eleve a bacia e mantenha pelo tempo prescrito. Repita do outro lado.

Pontos-chave
• Mantenha o peito orientado para a frente. Pode começar com os joelhos dobrados e apoiados, se indicado. Faça a dose indicada para cada lado.

Erros comuns
• Rodar o peito para o chão ou deixar a bacia cair.

Dicas
• Alinhe o ombro com o cotovelo e mantenha o olhar em frente.', '[]'::jsonb, ARRAY['Reabilitação']::text[], ARRAY['Fortalecimento']::text[], NULL, NULL),
  ('41810121-eb00-539f-8112-2dfdf230fd80', 'Pallof press com elástico', ARRAY['Casa', 'Clínica']::text[], ARRAY['Core']::text[], ARRAY['Elásticos']::text[], TRUE, '32a24abe-cd69-42d9-bf3a-3355f4f6e28c', 'https://gc.joaomorais.pt/assets/exercicios/lombalgia/2026-12-12/pallof.webp', '{"posicao_inicial": ["Fixe o elástico a um ponto estável à altura do peito. Fique de lado para o ponto de fixação e segure-o com as duas mãos."], "execucao": ["Empurre as mãos para a frente e volte ao peito. Repita virado para o outro lado."], "pontos_chave": ["Mantenha o tronco e a bacia voltados para a frente. Use um elástico leve e verifique a fixação. Faça a dose indicada para cada lado."], "erros_comuns": ["Deixar o elástico rodar o tronco em direção ao ponto de fixação."], "dicas": ["Verifique a fixação do elástico antes de começar e expire ao estender os braços."]}'::jsonb, 'Posição inicial
• Fixe o elástico a um ponto estável à altura do peito. Fique de lado para o ponto de fixação e segure-o com as duas mãos.

Execução
• Empurre as mãos para a frente e volte ao peito. Repita virado para o outro lado.

Pontos-chave
• Mantenha o tronco e a bacia voltados para a frente. Use um elástico leve e verifique a fixação. Faça a dose indicada para cada lado.

Erros comuns
• Deixar o elástico rodar o tronco em direção ao ponto de fixação.

Dicas
• Verifique a fixação do elástico antes de começar e expire ao estender os braços.', '[]'::jsonb, ARRAY['Reabilitação']::text[], ARRAY['Fortalecimento']::text[], 2, 2),
  ('a776aee3-e732-50e3-ae51-015c15108f38', 'Passos laterais com elástico — monster walk', ARRAY['Casa', 'Clínica']::text[], ARRAY['Membro Inferior']::text[], ARRAY['Elásticos']::text[], TRUE, '32a24abe-cd69-42d9-bf3a-3355f4f6e28c', 'https://gc.joaomorais.pt/assets/exercicios/lombalgia/2026-12-12/passos-elastico.webp', '{"posicao_inicial": ["Coloque um elástico em anel acima dos joelhos. Fique com os pés ligeiramente afastados e dobre um pouco os joelhos."], "execucao": ["Dê passos curtos para um lado, mantendo tensão no elástico, e volte no sentido contrário."], "pontos_chave": ["Mantenha os pés e os joelhos orientados para a frente. Evite inclinar o tronco de um lado para o outro. Faça a dose indicada para cada lado."], "erros_comuns": ["Juntar completamente os pés entre passos ou deixar os joelhos cair para dentro."], "dicas": ["Prefira passos curtos para manter a tensão no elástico e o controlo."]}'::jsonb, 'Posição inicial
• Coloque um elástico em anel acima dos joelhos. Fique com os pés ligeiramente afastados e dobre um pouco os joelhos.

Execução
• Dê passos curtos para um lado, mantendo tensão no elástico, e volte no sentido contrário.

Pontos-chave
• Mantenha os pés e os joelhos orientados para a frente. Evite inclinar o tronco de um lado para o outro. Faça a dose indicada para cada lado.

Erros comuns
• Juntar completamente os pés entre passos ou deixar os joelhos cair para dentro.

Dicas
• Prefira passos curtos para manter a tensão no elástico e o controlo.', '[]'::jsonb, ARRAY['Reabilitação']::text[], ARRAY['Fortalecimento']::text[], 2, 2),
  ('d70151e0-c27e-51c9-85b5-a30b3f29e92a', 'Peso morto romeno unilateral', ARRAY['Casa', 'Clínica']::text[], ARRAY['Membro Inferior']::text[], ARRAY['Halteres']::text[], TRUE, '32a24abe-cd69-42d9-bf3a-3355f4f6e28c', 'https://gc.joaomorais.pt/assets/exercicios/lombalgia/2026-12-12/peso-morto-unilateral.webp', '{"posicao_inicial": ["Fique de pé sobre uma perna, com o joelho ligeiramente dobrado. Se foi prescrita carga, segure o halter na mão indicada."], "execucao": ["Incline o tronco a partir da anca enquanto a outra perna recua. Regresse devagar à posição inicial."], "pontos_chave": ["Comece sem carga e com apoio firme se precisar. Mantenha a bacia voltada para baixo durante a inclinação. Faça a dose indicada para cada lado."], "erros_comuns": ["Abrir a bacia para o lado da perna que recua."], "dicas": ["Olhe para um ponto fixo e use apoio para a mão se precisar de equilíbrio."]}'::jsonb, 'Posição inicial
• Fique de pé sobre uma perna, com o joelho ligeiramente dobrado. Se foi prescrita carga, segure o halter na mão indicada.

Execução
• Incline o tronco a partir da anca enquanto a outra perna recua. Regresse devagar à posição inicial.

Pontos-chave
• Comece sem carga e com apoio firme se precisar. Mantenha a bacia voltada para baixo durante a inclinação. Faça a dose indicada para cada lado.

Erros comuns
• Abrir a bacia para o lado da perna que recua.

Dicas
• Olhe para um ponto fixo e use apoio para a mão se precisar de equilíbrio.', '[]'::jsonb, ARRAY['Reabilitação']::text[], ARRAY['Fortalecimento']::text[], 2, 2),
  ('57738d2a-fe3b-59a3-b5fb-70ccdd8ddf3d', 'Agachamento búlgaro', ARRAY['Casa', 'Clínica']::text[], ARRAY['Membro Inferior']::text[], ARRAY['Peso Corporal']::text[], TRUE, '32a24abe-cd69-42d9-bf3a-3355f4f6e28c', 'https://gc.joaomorais.pt/assets/exercicios/lombalgia/2026-12-12/agachamento-bulgaro.webp', '{"posicao_inicial": ["Com um pé à frente, apoie o peito do outro pé num banco baixo e firme atrás de si."], "execucao": ["Dobre os joelhos e baixe a bacia até onde se sentir estável. Suba empurrando o chão com o pé da frente."], "pontos_chave": ["Comece sem carga. Use apoio para a mão ou uma passada estática com os dois pés no chão, se indicado. Faça a dose indicada para cada lado."], "erros_comuns": ["Empurrar sobretudo com o pé que está no banco."], "dicas": ["Use um banco baixo e estável e mantenha o pé da frente todo apoiado."]}'::jsonb, 'Posição inicial
• Com um pé à frente, apoie o peito do outro pé num banco baixo e firme atrás de si.

Execução
• Dobre os joelhos e baixe a bacia até onde se sentir estável. Suba empurrando o chão com o pé da frente.

Pontos-chave
• Comece sem carga. Use apoio para a mão ou uma passada estática com os dois pés no chão, se indicado. Faça a dose indicada para cada lado.

Erros comuns
• Empurrar sobretudo com o pé que está no banco.

Dicas
• Use um banco baixo e estável e mantenha o pé da frente todo apoiado.', '[]'::jsonb, ARRAY['Reabilitação']::text[], ARRAY['Fortalecimento']::text[], 2, 2),
  ('ce06a17a-2279-5b23-b83d-4c06dc5df322', 'Caminhada com halter unilateral — suitcase carry', ARRAY['Casa', 'Clínica']::text[], ARRAY['Corpo Inteiro']::text[], ARRAY['Halteres']::text[], TRUE, '32a24abe-cd69-42d9-bf3a-3355f4f6e28c', 'https://gc.joaomorais.pt/assets/exercicios/lombalgia/2026-12-12/marcha-halter.webp', '{"posicao_inicial": ["Segure um halter leve numa mão e escolha um percurso curto e livre de obstáculos."], "execucao": ["Caminhe com passos naturais, mantendo os ombros nivelados. Troque o peso de mão para repetir."], "pontos_chave": ["Escolha uma carga que não o faça inclinar para um lado. Pare se perder estabilidade. Faça a dose indicada para cada lado."], "erros_comuns": ["Inclinar-se para o lado do halter ou elevar um ombro."], "dicas": ["Escolha um trajeto livre de obstáculos e mantenha um ritmo confortável."]}'::jsonb, 'Posição inicial
• Segure um halter leve numa mão e escolha um percurso curto e livre de obstáculos.

Execução
• Caminhe com passos naturais, mantendo os ombros nivelados. Troque o peso de mão para repetir.

Pontos-chave
• Escolha uma carga que não o faça inclinar para um lado. Pare se perder estabilidade. Faça a dose indicada para cada lado.

Erros comuns
• Inclinar-se para o lado do halter ou elevar um ombro.

Dicas
• Escolha um trajeto livre de obstáculos e mantenha um ritmo confortável.', '[]'::jsonb, ARRAY['Reabilitação']::text[], ARRAY['Fortalecimento']::text[], NULL, NULL),
  ('52750a97-2fb5-50a0-ac07-b6101e28b23c', 'Mobilidade pélvica — anteversão e retroversão', ARRAY['Casa', 'Clínica']::text[], ARRAY['Core']::text[], ARRAY['Peso Corporal']::text[], TRUE, '32a24abe-cd69-42d9-bf3a-3355f4f6e28c', 'https://gc.joaomorais.pt/assets/exercicios/lombalgia/2026-12-12/mobilidade-pelvica.webp', '{"posicao_inicial": ["Deite-se de costas com os joelhos dobrados e os pés apoiados."], "execucao": ["Mobilize lentamente a bacia, alternando entre anteversão e retroversão, sem provocar dor."], "pontos_chave": ["Mantenha a bacia apoiada e movimente-se sem forçar."], "erros_comuns": ["Levantar a bacia do chão para aumentar o movimento."], "dicas": ["Faça um movimento pequeno e lento, dentro de uma amplitude confortável."]}'::jsonb, 'Posição inicial
• Deite-se de costas com os joelhos dobrados e os pés apoiados.

Execução
• Mobilize lentamente a bacia, alternando entre anteversão e retroversão, sem provocar dor.

Pontos-chave
• Mantenha a bacia apoiada e movimente-se sem forçar.

Erros comuns
• Levantar a bacia do chão para aumentar o movimento.

Dicas
• Faça um movimento pequeno e lento, dentro de uma amplitude confortável.', '[]'::jsonb, ARRAY['Reabilitação']::text[], ARRAY['Mobilidade / Alongamento']::text[], 2, 2),
  ('a45427c9-96e3-5158-972d-9c38c103a253', 'Alongamento dos flexores da anca', ARRAY['Casa', 'Clínica']::text[], ARRAY['Membro Inferior']::text[], ARRAY['Peso Corporal']::text[], TRUE, '32a24abe-cd69-42d9-bf3a-3355f4f6e28c', 'https://gc.joaomorais.pt/assets/exercicios/lombalgia/2026-12-12/flexores-anca.webp', '{"posicao_inicial": ["Apoie um joelho num tapete e coloque o outro pé à frente no chão."], "execucao": ["Contraia o glúteo da perna de trás e avance ligeiramente a bacia até sentir tensão suave à frente da anca, sem aumentar o arco lombar."], "pontos_chave": ["Mantenha a posição pelo tempo indicado em cada lado."], "erros_comuns": ["Arquear a lombar para tentar aprofundar o alongamento."], "dicas": ["Use um tapete sob o joelho e respire normalmente durante a posição."]}'::jsonb, 'Posição inicial
• Apoie um joelho num tapete e coloque o outro pé à frente no chão.

Execução
• Contraia o glúteo da perna de trás e avance ligeiramente a bacia até sentir tensão suave à frente da anca, sem aumentar o arco lombar.

Pontos-chave
• Mantenha a posição pelo tempo indicado em cada lado.

Erros comuns
• Arquear a lombar para tentar aprofundar o alongamento.

Dicas
• Use um tapete sob o joelho e respire normalmente durante a posição.', '[]'::jsonb, ARRAY['Reabilitação']::text[], ARRAY['Mobilidade / Alongamento']::text[], NULL, NULL),
  ('f3b3d699-0880-58c9-bcbc-7d1b7b271ed7', 'Open Book — rotação torácica deitado', ARRAY['Casa', 'Clínica']::text[], ARRAY['Core']::text[], ARRAY['Peso Corporal']::text[], TRUE, '32a24abe-cd69-42d9-bf3a-3355f4f6e28c', 'https://gc.joaomorais.pt/assets/exercicios/lombalgia/2026-12-12/open-book.webp', '{"posicao_inicial": ["Deite-se de lado com os joelhos dobrados e juntos. Estenda os dois braços à frente."], "execucao": ["Abra lentamente o braço de cima para o lado oposto, acompanhando com o tronco. Regresse e alterne."], "pontos_chave": ["Mantenha os joelhos juntos e repita em ambos os lados."], "erros_comuns": ["Forçar a mão a tocar no chão ou separar os joelhos."], "dicas": ["Abra só até onde consegue manter os joelhos juntos."]}'::jsonb, 'Posição inicial
• Deite-se de lado com os joelhos dobrados e juntos. Estenda os dois braços à frente.

Execução
• Abra lentamente o braço de cima para o lado oposto, acompanhando com o tronco. Regresse e alterne.

Pontos-chave
• Mantenha os joelhos juntos e repita em ambos os lados.

Erros comuns
• Forçar a mão a tocar no chão ou separar os joelhos.

Dicas
• Abra só até onde consegue manter os joelhos juntos.', '[]'::jsonb, ARRAY['Reabilitação']::text[], ARRAY['Mobilidade / Alongamento']::text[], 2, 2),
  ('22931f54-d11f-5ccd-a6b6-41089fbb216f', 'Ponte glútea unilateral — controlo da bacia', ARRAY['Casa', 'Clínica']::text[], ARRAY['Membro Inferior']::text[], ARRAY['Peso Corporal']::text[], TRUE, '32a24abe-cd69-42d9-bf3a-3355f4f6e28c', 'https://gc.joaomorais.pt/assets/exercicios/lombalgia/2026-12-12/ponte-unilateral.webp', '{"posicao_inicial": ["Deite-se de costas com os joelhos dobrados e os pés apoiados. Eleve um pé."], "execucao": ["Empurre o chão com o outro pé e levante a bacia. Baixe devagar e mude de lado."], "pontos_chave": ["Mantenha a bacia nivelada. Faça as repetições indicadas para cada lado."], "erros_comuns": ["Deixar cair o lado da bacia correspondente à perna levantada."], "dicas": ["Pense em manter os dois lados da bacia à mesma altura."]}'::jsonb, 'Posição inicial
• Deite-se de costas com os joelhos dobrados e os pés apoiados. Eleve um pé.

Execução
• Empurre o chão com o outro pé e levante a bacia. Baixe devagar e mude de lado.

Pontos-chave
• Mantenha a bacia nivelada. Faça as repetições indicadas para cada lado.

Erros comuns
• Deixar cair o lado da bacia correspondente à perna levantada.

Dicas
• Pense em manter os dois lados da bacia à mesma altura.', '[]'::jsonb, ARRAY['Reabilitação']::text[], ARRAY['Fortalecimento']::text[], 2, 2),
  ('7dc80114-d7fd-5030-b514-45a8b1f33a3d', 'Goblet Squat — agachamento com halter ao peito', ARRAY['Casa', 'Clínica']::text[], ARRAY['Membro Inferior']::text[], ARRAY['Halteres']::text[], TRUE, '32a24abe-cd69-42d9-bf3a-3355f4f6e28c', 'https://gc.joaomorais.pt/assets/exercicios/lombalgia/2026-12-12/goblet.webp', '{"posicao_inicial": ["Segure o halter com ambas as mãos junto ao peito. Coloque os pés a uma largura confortável."], "execucao": ["Dobre as ancas e os joelhos até à amplitude prescrita. Volte a subir com controlo."], "pontos_chave": ["Mantenha os pés totalmente apoiados e use a carga indicada."], "erros_comuns": ["Levantar os calcanhares ou afastar o halter do peito."], "dicas": ["Mantenha o halter junto ao peito e desça só até à amplitude prescrita."]}'::jsonb, 'Posição inicial
• Segure o halter com ambas as mãos junto ao peito. Coloque os pés a uma largura confortável.

Execução
• Dobre as ancas e os joelhos até à amplitude prescrita. Volte a subir com controlo.

Pontos-chave
• Mantenha os pés totalmente apoiados e use a carga indicada.

Erros comuns
• Levantar os calcanhares ou afastar o halter do peito.

Dicas
• Mantenha o halter junto ao peito e desça só até à amplitude prescrita.', '[]'::jsonb, ARRAY['Reabilitação']::text[], ARRAY['Fortalecimento']::text[], 2, 2)
ON CONFLICT (id) DO NOTHING;

COMMIT;
