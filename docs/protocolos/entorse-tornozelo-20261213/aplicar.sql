BEGIN;
DO $$ BEGIN
 UPDATE public.protocols_catalog SET is_active=false WHERE id='ce429697-6bfc-594e-b2f3-61b3b79b3f23' AND is_active AND data->>'version'='1';
 IF NOT FOUND THEN RAISE EXCEPTION 'Versão anterior não ativa'; END IF;
END $$;
INSERT INTO public.wo_exercises (id,name,locais,categoria,equipamento,is_active,created_by,photo_url,video_url,tecnica_info,tecnica_notas,ajustes_maquina,contextos_exercicio,objetivos_exercicio) SELECT id,name,locais,categoria,equipamento,is_active,created_by,photo_url,video_url,tecnica_info,tecnica_notas,ajustes_maquina,contextos_exercicio,objetivos_exercicio FROM jsonb_populate_recordset(NULL::public.wo_exercises, $gc$[
  {
    "id": "5662953b-e934-4e3d-a34d-84464a7433f6",
    "name": "Elevação dos calcanhares sentado — tornozelo",
    "locais": [
      "Casa",
      "Clínica"
    ],
    "categoria": [
      "Membro Inferior"
    ],
    "equipamento": [
      "Sem equipamento"
    ],
    "is_active": true,
    "created_by": "32a24abe-cd69-42d9-bf3a-3355f4f6e28c",
    "photo_url": "https://gc.joaomorais.pt/assets/exercicios/entorse-tornozelo/2026-10-30/sentado.png",
    "video_url": null,
    "tecnica_info": {
      "posicao_inicial": [
        "Sente-se numa cadeira firme, com ambos os pés no chão."
      ],
      "execucao": [
        "Eleve os calcanhares mantendo a parte da frente dos pés no chão. Desça lentamente."
      ],
      "pontos_chave": [
        "Faça apenas o movimento indicado da imagem."
      ],
      "erros_comuns": [
        "Continuar com dor, sensação de falha ou perda de controlo."
      ],
      "dicas": [
        "Respeite a carga autorizada."
      ]
    },
    "tecnica_notas": "posicao inicial\n• Sente-se numa cadeira firme, com ambos os pés no chão.\n\nexecucao\n• Eleve os calcanhares mantendo a parte da frente dos pés no chão. Desça lentamente.\n\npontos chave\n• Faça apenas o movimento indicado da imagem.\n\nerros comuns\n• Continuar com dor, sensação de falha ou perda de controlo.\n\ndicas\n• Respeite a carga autorizada.",
    "ajustes_maquina": [],
    "contextos_exercicio": [
      "Reabilitação"
    ],
    "objetivos_exercicio": [
      "Fortalecimento"
    ]
  },
  {
    "id": "49f8b934-853b-42c0-9dc9-c9212bd415c3",
    "name": "Elevação das pontas dos pés sentado — tornozelo",
    "locais": [
      "Casa",
      "Clínica"
    ],
    "categoria": [
      "Membro Inferior"
    ],
    "equipamento": [
      "Sem equipamento"
    ],
    "is_active": true,
    "created_by": "32a24abe-cd69-42d9-bf3a-3355f4f6e28c",
    "photo_url": "https://gc.joaomorais.pt/assets/exercicios/entorse-tornozelo/2026-10-30/sentado.png",
    "video_url": null,
    "tecnica_info": {
      "posicao_inicial": [
        "Sente-se numa cadeira firme, com ambos os pés no chão."
      ],
      "execucao": [
        "Levante as pontas dos pés mantendo os calcanhares apoiados. Desça lentamente."
      ],
      "pontos_chave": [
        "Faça apenas o movimento indicado da imagem."
      ],
      "erros_comuns": [
        "Continuar com dor, sensação de falha ou perda de controlo."
      ],
      "dicas": [
        "Respeite a carga autorizada."
      ]
    },
    "tecnica_notas": "posicao inicial\n• Sente-se numa cadeira firme, com ambos os pés no chão.\n\nexecucao\n• Levante as pontas dos pés mantendo os calcanhares apoiados. Desça lentamente.\n\npontos chave\n• Faça apenas o movimento indicado da imagem.\n\nerros comuns\n• Continuar com dor, sensação de falha ou perda de controlo.\n\ndicas\n• Respeite a carga autorizada.",
    "ajustes_maquina": [],
    "contextos_exercicio": [
      "Reabilitação"
    ],
    "objetivos_exercicio": [
      "Fortalecimento"
    ]
  },
  {
    "id": "35edb7d7-148e-4df3-9e39-57b70f753431",
    "name": "Fortalecimento do solear sentado — tornozelo",
    "locais": [
      "Casa",
      "Clínica"
    ],
    "categoria": [
      "Membro Inferior"
    ],
    "equipamento": [
      "Sem equipamento"
    ],
    "is_active": true,
    "created_by": "32a24abe-cd69-42d9-bf3a-3355f4f6e28c",
    "photo_url": null,
    "video_url": null,
    "tecnica_info": {
      "posicao_inicial": [
        "Sente-se com os pés apoiados e os joelhos fletidos a 90 graus."
      ],
      "execucao": [
        "Eleve os calcanhares mantendo a parte da frente dos pés apoiada. Desça devagar. Use resistência sobre as coxas apenas se indicada."
      ],
      "pontos_chave": [
        "Mantenha os joelhos alinhados com os pés."
      ],
      "erros_comuns": [
        "Continuar com dor, sensação de falha ou perda de controlo."
      ],
      "dicas": [
        "Respeite a carga autorizada."
      ]
    },
    "tecnica_notas": "posicao inicial\n• Sente-se com os pés apoiados e os joelhos fletidos a 90 graus.\n\nexecucao\n• Eleve os calcanhares mantendo a parte da frente dos pés apoiada. Desça devagar. Use resistência sobre as coxas apenas se indicada.\n\npontos chave\n• Mantenha os joelhos alinhados com os pés.\n\nerros comuns\n• Continuar com dor, sensação de falha ou perda de controlo.\n\ndicas\n• Respeite a carga autorizada.",
    "ajustes_maquina": [],
    "contextos_exercicio": [
      "Reabilitação"
    ],
    "objetivos_exercicio": [
      "Fortalecimento"
    ]
  },
  {
    "id": "a7c7c4f9-d8d7-4998-9805-919ce7eb27c0",
    "name": "Saltos bipodais verticais — tornozelo",
    "locais": [
      "Casa",
      "Clínica"
    ],
    "categoria": [
      "Membro Inferior"
    ],
    "equipamento": ["Peso Corporal"],
    "is_active": true,
    "created_by": "32a24abe-cd69-42d9-bf3a-3355f4f6e28c",
    "photo_url": null,
    "video_url": null,
    "tecnica_info": {
      "posicao_inicial": [
        "Em piso plano, pés à largura das ancas."
      ],
      "execucao": [
        "Faça pequenos saltos verticais com os dois pés. Aterre suavemente, fletindo os joelhos."
      ],
      "pontos_chave": [
        "Mantenha o peso distribuído pelos dois pés."
      ],
      "erros_comuns": [
        "Continuar com dor, sensação de falha ou perda de controlo."
      ],
      "dicas": [
        "Primeira tentativa supervisionada, em piso plano e antiderrapante. Faça apenas o nível autorizado."
      ]
    },
    "tecnica_notas": "posicao inicial\n• Em piso plano, pés à largura das ancas.\n\nexecucao\n• Faça pequenos saltos verticais com os dois pés. Aterre suavemente, fletindo os joelhos.\n\npontos chave\n• Mantenha o peso distribuído pelos dois pés.\n\nerros comuns\n• Continuar com dor, sensação de falha ou perda de controlo.\n\ndicas\n• Primeira tentativa supervisionada, em piso plano e antiderrapante. Faça apenas o nível autorizado.",
    "ajustes_maquina": [],
    "contextos_exercicio": [
      "Reabilitação"
    ],
    "objetivos_exercicio": [
      "Propriocepção / Equilíbrio"
    ]
  },
  {
    "id": "f6347f72-0ba9-4173-9db1-2238ae61c30a",
    "name": "Saltos bipodais laterais — tornozelo",
    "locais": [
      "Casa",
      "Clínica"
    ],
    "categoria": [
      "Membro Inferior"
    ],
    "equipamento": ["Peso Corporal"],
    "is_active": true,
    "created_by": "32a24abe-cd69-42d9-bf3a-3355f4f6e28c",
    "photo_url": null,
    "video_url": null,
    "tecnica_info": {
      "posicao_inicial": [
        "Marque uma linha no chão. Pés paralelos."
      ],
      "execucao": [
        "Salte lateralmente com os dois pés juntos, alternando o sentido. Cada salto conta uma vez."
      ],
      "pontos_chave": [
        "Comece com deslocações curtas."
      ],
      "erros_comuns": [
        "Continuar com dor, sensação de falha ou perda de controlo."
      ],
      "dicas": [
        "Primeira tentativa supervisionada, em piso plano e antiderrapante. Faça apenas o nível autorizado."
      ]
    },
    "tecnica_notas": "posicao inicial\n• Marque uma linha no chão. Pés paralelos.\n\nexecucao\n• Salte lateralmente com os dois pés juntos, alternando o sentido. Cada salto conta uma vez.\n\npontos chave\n• Comece com deslocações curtas.\n\nerros comuns\n• Continuar com dor, sensação de falha ou perda de controlo.\n\ndicas\n• Primeira tentativa supervisionada, em piso plano e antiderrapante. Faça apenas o nível autorizado.",
    "ajustes_maquina": [],
    "contextos_exercicio": [
      "Reabilitação"
    ],
    "objetivos_exercicio": [
      "Propriocepção / Equilíbrio"
    ]
  },
  {
    "id": "dc9ac1a0-d720-4378-8b48-8dcbbfbc940a",
    "name": "Salto lateral unipodal e paragem — tornozelo",
    "locais": [
      "Casa",
      "Clínica"
    ],
    "categoria": [
      "Membro Inferior"
    ],
    "equipamento": ["Peso Corporal"],
    "is_active": true,
    "created_by": "32a24abe-cd69-42d9-bf3a-3355f4f6e28c",
    "photo_url": "https://gc.joaomorais.pt/assets/exercicios/entorse-tornozelo/2026-12-13/lateral.webp",
    "video_url": null,
    "tecnica_info": {
      "posicao_inicial": [
        "Em apoio no pé indicado, ao lado de uma linha."
      ],
      "execucao": [
        "Salte de lado sobre a linha, aterre no mesmo pé e estabilize durante 3 segundos. Volte da mesma forma. Cada ida e volta conta como uma repetição."
      ],
      "pontos_chave": [
        "Consegue parar sem dar outro salto nem pousar o outro pé?"
      ],
      "erros_comuns": [
        "Continuar com dor, sensação de falha ou perda de controlo."
      ],
      "dicas": [
        "Primeira tentativa supervisionada, em piso plano e antiderrapante. Faça apenas o nível autorizado."
      ]
    },
    "tecnica_notas": "posicao inicial\n• Em apoio no pé indicado, ao lado de uma linha.\n\nexecucao\n• Salte de lado sobre a linha, aterre no mesmo pé e estabilize durante 3 segundos. Volte da mesma forma. Cada ida e volta conta como uma repetição.\n\npontos chave\n• Consegue parar sem dar outro salto nem pousar o outro pé?\n\nerros comuns\n• Continuar com dor, sensação de falha ou perda de controlo.\n\ndicas\n• Primeira tentativa supervisionada, em piso plano e antiderrapante. Faça apenas o nível autorizado.",
    "ajustes_maquina": [],
    "contextos_exercicio": [
      "Reabilitação"
    ],
    "objetivos_exercicio": [
      "Propriocepção / Equilíbrio"
    ]
  },
  {
    "id": "b256f67b-10d7-4abd-b5e1-e979e677b882",
    "name": "Saltos em três direções num pé — tornozelo",
    "locais": [
      "Casa",
      "Clínica"
    ],
    "categoria": [
      "Membro Inferior"
    ],
    "equipamento": ["Peso Corporal"],
    "is_active": true,
    "created_by": "32a24abe-cd69-42d9-bf3a-3355f4f6e28c",
    "photo_url": "https://gc.joaomorais.pt/assets/exercicios/entorse-tornozelo/2026-12-13/tres-direcoes.webp",
    "video_url": null,
    "tecnica_info": {
      "posicao_inicial": [
        "Coloque três marcas próximas, à frente e nas duas diagonais. Assinale o centro."
      ],
      "execucao": [
        "Salte num pé do centro para cada alvo e regresse ao centro antes do próximo. Estabilize 2 segundos em cada receção. Os três trajetos de ida e volta formam um circuito."
      ],
      "pontos_chave": [
        "Consegue acertar nos alvos sem apoiar o outro pé?"
      ],
      "erros_comuns": [
        "Continuar com dor, sensação de falha ou perda de controlo."
      ],
      "dicas": [
        "Primeira tentativa supervisionada, em piso plano e antiderrapante. Faça apenas o nível autorizado."
      ]
    },
    "tecnica_notas": "posicao inicial\n• Coloque três marcas próximas, à frente e nas duas diagonais. Assinale o centro.\n\nexecucao\n• Salte num pé do centro para cada alvo e regresse ao centro antes do próximo. Estabilize 2 segundos em cada receção. Os três trajetos de ida e volta formam um circuito.\n\npontos chave\n• Consegue acertar nos alvos sem apoiar o outro pé?\n\nerros comuns\n• Continuar com dor, sensação de falha ou perda de controlo.\n\ndicas\n• Primeira tentativa supervisionada, em piso plano e antiderrapante. Faça apenas o nível autorizado.",
    "ajustes_maquina": [],
    "contextos_exercicio": [
      "Reabilitação"
    ],
    "objetivos_exercicio": [
      "Propriocepção / Equilíbrio"
    ]
  },
  {
    "id": "be8e678c-e5ff-4bf7-9252-bfd037b2668a",
    "name": "Oito em pequenos saltos num pé — tornozelo",
    "locais": [
      "Casa",
      "Clínica"
    ],
    "categoria": [
      "Membro Inferior"
    ],
    "equipamento": ["Peso Corporal"],
    "is_active": true,
    "created_by": "32a24abe-cd69-42d9-bf3a-3355f4f6e28c",
    "photo_url": "https://gc.joaomorais.pt/assets/exercicios/entorse-tornozelo/2026-12-13/oito.webp",
    "video_url": null,
    "tecnica_info": {
      "posicao_inicial": [
        "Coloque duas marcas a 3 metros de distância, com espaço livre em redor."
      ],
      "execucao": [
        "Com pequenos saltos no mesmo pé, descreva um oito à volta das marcas. Cruze o centro entre as curvas. Um oito completo conta como uma volta."
      ],
      "pontos_chave": [
        "Consegue fazer as duas curvas mantendo o ritmo e a trajetória?"
      ],
      "erros_comuns": [
        "Continuar com dor, sensação de falha ou perda de controlo."
      ],
      "dicas": [
        "Primeira tentativa supervisionada, em piso plano e antiderrapante. Faça apenas o nível autorizado."
      ]
    },
    "tecnica_notas": "posicao inicial\n• Coloque duas marcas a 3 metros de distância, com espaço livre em redor.\n\nexecucao\n• Com pequenos saltos no mesmo pé, descreva um oito à volta das marcas. Cruze o centro entre as curvas. Um oito completo conta como uma volta.\n\npontos chave\n• Consegue fazer as duas curvas mantendo o ritmo e a trajetória?\n\nerros comuns\n• Continuar com dor, sensação de falha ou perda de controlo.\n\ndicas\n• Primeira tentativa supervisionada, em piso plano e antiderrapante. Faça apenas o nível autorizado.",
    "ajustes_maquina": [],
    "contextos_exercicio": [
      "Reabilitação"
    ],
    "objetivos_exercicio": [
      "Propriocepção / Equilíbrio"
    ]
  },
  {
    "id": "780c2b96-9f7a-4058-8e0f-2581914c6fc5",
    "name": "Corrida 1 min + marcha 2 min — tornozelo",
    "locais": [
      "Casa",
      "Clínica"
    ],
    "categoria": [
      "Membro Inferior"
    ],
    "equipamento": ["Peso Corporal"],
    "is_active": true,
    "created_by": "32a24abe-cd69-42d9-bf3a-3355f4f6e28c",
    "photo_url": null,
    "video_url": null,
    "tecnica_info": {
      "posicao_inicial": [
        "Em plano, após aquecimento e autorização para correr."
      ],
      "execucao": [
        "Alterne 1 minuto de corrida leve e 2 minutos de marcha. Cada série corresponde aos 3 minutos completos."
      ],
      "pontos_chave": [
        "Mantenha um ritmo confortável e regular."
      ],
      "erros_comuns": [
        "Continuar com dor, sensação de falha ou perda de controlo."
      ],
      "dicas": [
        "Primeira tentativa supervisionada, em piso plano e antiderrapante. Faça apenas o nível autorizado."
      ]
    },
    "tecnica_notas": "posicao inicial\n• Em plano, após aquecimento e autorização para correr.\n\nexecucao\n• Alterne 1 minuto de corrida leve e 2 minutos de marcha. Cada série corresponde aos 3 minutos completos.\n\npontos chave\n• Mantenha um ritmo confortável e regular.\n\nerros comuns\n• Continuar com dor, sensação de falha ou perda de controlo.\n\ndicas\n• Primeira tentativa supervisionada, em piso plano e antiderrapante. Faça apenas o nível autorizado.",
    "ajustes_maquina": [],
    "contextos_exercicio": [
      "Reabilitação"
    ],
    "objetivos_exercicio": [
      "Propriocepção / Equilíbrio"
    ]
  },
  {
    "id": "af7b71a4-d52f-45b0-bf5f-12f54de37f1e",
    "name": "Corrida contínua — tornozelo",
    "locais": [
      "Casa",
      "Clínica"
    ],
    "categoria": [
      "Membro Inferior"
    ],
    "equipamento": ["Peso Corporal"],
    "is_active": true,
    "created_by": "32a24abe-cd69-42d9-bf3a-3355f4f6e28c",
    "photo_url": null,
    "video_url": null,
    "tecnica_info": {
      "posicao_inicial": [
        "Em plano, após tolerar a corrida intervalada."
      ],
      "execucao": [
        "Corra a ritmo confortável durante o tempo indicado. Progrida de 10 até 20 minutos apenas conforme orientação."
      ],
      "pontos_chave": [
        "Não aumente a velocidade e a duração ao mesmo tempo."
      ],
      "erros_comuns": [
        "Continuar com dor, sensação de falha ou perda de controlo."
      ],
      "dicas": [
        "Primeira tentativa supervisionada, em piso plano e antiderrapante. Faça apenas o nível autorizado."
      ]
    },
    "tecnica_notas": "posicao inicial\n• Em plano, após tolerar a corrida intervalada.\n\nexecucao\n• Corra a ritmo confortável durante o tempo indicado. Progrida de 10 até 20 minutos apenas conforme orientação.\n\npontos chave\n• Não aumente a velocidade e a duração ao mesmo tempo.\n\nerros comuns\n• Continuar com dor, sensação de falha ou perda de controlo.\n\ndicas\n• Primeira tentativa supervisionada, em piso plano e antiderrapante. Faça apenas o nível autorizado.",
    "ajustes_maquina": [],
    "contextos_exercicio": [
      "Reabilitação"
    ],
    "objetivos_exercicio": [
      "Propriocepção / Equilíbrio"
    ]
  },
  {
    "id": "58358bf7-6a27-4510-9aaf-312ec85a216f",
    "name": "Acelerações e desacelerações — tornozelo",
    "locais": [
      "Casa",
      "Clínica"
    ],
    "categoria": [
      "Membro Inferior"
    ],
    "equipamento": ["Peso Corporal"],
    "is_active": true,
    "created_by": "32a24abe-cd69-42d9-bf3a-3355f4f6e28c",
    "photo_url": null,
    "video_url": null,
    "tecnica_info": {
      "posicao_inicial": [
        "Marque 20 metros em linha reta e deixe espaço para parar."
      ],
      "execucao": [
        "Acelere progressivamente e abrande de forma controlada. Cada percurso de 20 metros conta uma vez. Regresse a andar."
      ],
      "pontos_chave": [
        "Evite travar bruscamente."
      ],
      "erros_comuns": [
        "Continuar com dor, sensação de falha ou perda de controlo."
      ],
      "dicas": [
        "Primeira tentativa supervisionada, em piso plano e antiderrapante. Faça apenas o nível autorizado."
      ]
    },
    "tecnica_notas": "posicao inicial\n• Marque 20 metros em linha reta e deixe espaço para parar.\n\nexecucao\n• Acelere progressivamente e abrande de forma controlada. Cada percurso de 20 metros conta uma vez. Regresse a andar.\n\npontos chave\n• Evite travar bruscamente.\n\nerros comuns\n• Continuar com dor, sensação de falha ou perda de controlo.\n\ndicas\n• Primeira tentativa supervisionada, em piso plano e antiderrapante. Faça apenas o nível autorizado.",
    "ajustes_maquina": [],
    "contextos_exercicio": [
      "Reabilitação"
    ],
    "objetivos_exercicio": [
      "Propriocepção / Equilíbrio"
    ]
  },
  {
    "id": "a35dca5e-f09c-4a80-9529-f91d96eeeeeb",
    "name": "Corrida em oito — tornozelo",
    "locais": [
      "Casa",
      "Clínica"
    ],
    "categoria": [
      "Membro Inferior"
    ],
    "equipamento": ["Peso Corporal"],
    "is_active": true,
    "created_by": "32a24abe-cd69-42d9-bf3a-3355f4f6e28c",
    "photo_url": null,
    "video_url": null,
    "tecnica_info": {
      "posicao_inicial": [
        "Coloque duas marcas afastadas num espaço amplo."
      ],
      "execucao": [
        "Corra em oito, descrevendo curvas largas e cruzando o centro entre as marcas."
      ],
      "pontos_chave": [
        "Mantenha o ritmo sem escorregar ou perder o equilíbrio."
      ],
      "erros_comuns": [
        "Continuar com dor, sensação de falha ou perda de controlo."
      ],
      "dicas": [
        "Primeira tentativa supervisionada, em piso plano e antiderrapante. Faça apenas o nível autorizado."
      ]
    },
    "tecnica_notas": "posicao inicial\n• Coloque duas marcas afastadas num espaço amplo.\n\nexecucao\n• Corra em oito, descrevendo curvas largas e cruzando o centro entre as marcas.\n\npontos chave\n• Mantenha o ritmo sem escorregar ou perder o equilíbrio.\n\nerros comuns\n• Continuar com dor, sensação de falha ou perda de controlo.\n\ndicas\n• Primeira tentativa supervisionada, em piso plano e antiderrapante. Faça apenas o nível autorizado.",
    "ajustes_maquina": [],
    "contextos_exercicio": [
      "Reabilitação"
    ],
    "objetivos_exercicio": [
      "Propriocepção / Equilíbrio"
    ]
  },
  {
    "id": "b9fa1c20-c8fb-4b32-9fe4-dd4087d83b71",
    "name": "Mudanças de direção — tornozelo",
    "locais": [
      "Casa",
      "Clínica"
    ],
    "categoria": [
      "Membro Inferior"
    ],
    "equipamento": ["Peso Corporal"],
    "is_active": true,
    "created_by": "32a24abe-cd69-42d9-bf3a-3355f4f6e28c",
    "photo_url": null,
    "video_url": null,
    "tecnica_info": {
      "posicao_inicial": [
        "Marque um trajeto com uma curva prevista a 45 graus."
      ],
      "execucao": [
        "Corra devagar e mude de direção com passos curtos. Alterne o sentido. Cada mudança conta uma vez."
      ],
      "pontos_chave": [
        "Só passe para ângulos maiores após indicação clínica."
      ],
      "erros_comuns": [
        "Continuar com dor, sensação de falha ou perda de controlo."
      ],
      "dicas": [
        "Primeira tentativa supervisionada, em piso plano e antiderrapante. Faça apenas o nível autorizado."
      ]
    },
    "tecnica_notas": "posicao inicial\n• Marque um trajeto com uma curva prevista a 45 graus.\n\nexecucao\n• Corra devagar e mude de direção com passos curtos. Alterne o sentido. Cada mudança conta uma vez.\n\npontos chave\n• Só passe para ângulos maiores após indicação clínica.\n\nerros comuns\n• Continuar com dor, sensação de falha ou perda de controlo.\n\ndicas\n• Primeira tentativa supervisionada, em piso plano e antiderrapante. Faça apenas o nível autorizado.",
    "ajustes_maquina": [],
    "contextos_exercicio": [
      "Reabilitação"
    ],
    "objetivos_exercicio": [
      "Propriocepção / Equilíbrio"
    ]
  }
]$gc$::jsonb);
INSERT INTO public.protocols_catalog (id,region,name,kind,is_active,sort_order,data) SELECT id,region,name,kind,is_active,sort_order,data FROM jsonb_populate_recordset(NULL::public.protocols_catalog, $gc$[
  {
    "id": "585b1ecd-f96c-407b-a6a8-594494e9ed0f",
    "region": "tornozelo_pe",
    "name": "Entorse do Tornozelo — entorse lateral",
    "kind": "conservador",
    "is_active": true,
    "sort_order": 13,
    "data": {
      "version": 2,
      "versao_clinica": "2026-12-13",
      "contextos": [
        "Casa",
        "Clínica"
      ],
      "fontes": [
        {
          "title": "JOSPT/APTA 2021 — entorse lateral e instabilidade",
          "url": "https://www.orthopt.org/uploads/content_files/files/jospt.2021.0302.pdf",
          "doi": "10.2519/jospt.2021.0302"
        },
        {
          "title": "PAASS 2021 — domínios para regresso ao desporto",
          "url": "https://pubmed.ncbi.nlm.nih.gov/34158354/",
          "doi": "10.1136/bjsports-2021-104087"
        },
        {
          "title": "NHS — cuidados iniciais e sinais de alarme",
          "url": "https://www.nhs.uk/conditions/sprains-and-strains/"
        },
        {
          "title": "NHS Chelsea and Westminster — compressão elástica",
          "url": "https://www.chelwest.nhs.uk/your-visit/patient-leaflets/surgery-services/ankle-sprain-discharge-advice"
        }
      ],
      "status_revisao": "proposta_clinica_2026-12-13",
      "nota_clinica": "Adultos com entorse lateral avaliada. Excluir fratura, lesão sindesmótica e outras lesões associadas. Três fases por função. Retorno desportivo sujeito a decisão clínica.",
      "dose": "Sugestões iniciais práticas ajustáveis; não constituem dose ótima validada nem limiares universais de segurança.",
      "anterior": "ce429697-6bfc-594e-b2f3-61b3b79b3f23",
      "entorse_lateral": true
    }
  }
]$gc$::jsonb);
INSERT INTO public.protocol_phases (id,protocol_id,phase_order,name,anchor_kind,anchor_from,anchor_to,data) SELECT id,protocol_id,phase_order,name,anchor_kind,anchor_from,anchor_to,data FROM jsonb_populate_recordset(NULL::public.protocol_phases, $gc$[
  {
    "id": "38c23903-5233-42c6-a25a-f5633d14434d",
    "protocol_id": "585b1ecd-f96c-407b-a6a8-594494e9ed0f",
    "phase_order": 1,
    "name": "Fase aguda",
    "anchor_kind": "evolucao_clinica",
    "anchor_from": null,
    "anchor_to": null,
    "data": {
      "nota_ancora": "Dor e edema · Com ou sem canadianas",
      "objetivos": [
        {
          "id": "o1",
          "label": "Recuperar a mobilidade e o apoio protegido."
        }
      ],
      "permitido": [
        "Use as canadianas e a proteção conforme indicado. Eleve o pé em repouso. Não force o movimento."
      ],
      "contraindicacoes": [
        "Respeitar a carga e a proteção prescritas.",
        "Evitar inversão forçada e marcha com dor crescente.",
        "Não ultrapassar as restrições de carga ou imobilização prescritas.",
        "Interromper perante dor aguda, instabilidade ou sinais de alarme."
      ],
      "hep": [
        "Realizar apenas a seleção prescrita."
      ],
      "recomendacoes": [
        {
          "title": "O seu plano",
          "text": "Use as canadianas e a proteção conforme indicado. Eleve o pé em repouso. Não force o movimento. Respeite as restrições de carga e o suporte indicados pela equipa."
        },
        {
          "title": "Apoio e canadianas",
          "text": "Caminhe em percursos curtos, com o apoio autorizado. Use as canadianas se prescritas, para caminhar com controlo. Reduza-as conforme orientação; não force o apoio se lhe tiver sido indicado não apoiar."
        },
        {
          "title": "Pé elástico ou tornozeleira",
          "text": "Use o suporte indicado, sobretudo ao caminhar. O pé elástico pode ajudar no conforto e no inchaço, mas não protege como uma tornozeleira estabilizadora. Retire a compressão elástica simples para dormir, salvo indicação diferente. Bota e ortótese têm instruções próprias."
        },
        {
          "title": "Verificar a compressão",
          "text": "O suporte não deve provocar formigueiro, dormência, dedos frios ou mudança de cor. Se acontecer, retire a compressão e procure orientação. Se o pé continuar frio, pálido ou azulado, procure avaliação urgente."
        },
        {
          "title": "Gelo, se aliviar",
          "text": "Se aliviar, aplique gelo durante 10–15 minutos, com uma toalha entre o gelo e a pele. Pode repetir ao longo do dia, deixando a pele recuperar. Não aplique diretamente nem adormeça com o gelo. Pare perante ardor, dor ou mudança marcada da cor. Se tiver alterações da sensibilidade, circulação ou intolerância ao frio, confirme primeiro com a equipa."
        },
        {
          "title": "Elevação e movimento",
          "text": "Ao descansar, eleve confortavelmente a perna com almofadas. Alterne com movimentos suaves e deslocações curtas autorizadas. Evite longos períodos imóvel ou com o pé pendente. Evite calor intenso na zona inicialmente."
        },
        {
          "title": "Massagem",
          "text": "Nos primeiros dois a três dias, evite massajar a zona lesionada, sobretudo se muito inchada ou com nódoa negra. Mais tarde, apenas se aconselhada, faça massagem superficial e confortável, sem pressionar a zona dolorosa. Não faça massagem profunda para desfazer edema ou nódoas negras. Não massaje a barriga da perna se surgir dor ou inchaço novo nessa região."
        },
        {
          "title": "Frequência e resposta",
          "text": "Faça a mobilidade em períodos curtos ao longo do dia. A equipa ajusta a frequência dos restantes exercícios. Pode sentir desconforto ligeiro. Pare perante dor aguda, sensação de falha ou perda de controlo. Se começar a coxear mais, reduza ou interrompa. Se a dor, o inchaço ou a marcha estiverem claramente piores na manhã seguinte, reduza a sessão seguinte e peça ajuste."
        },
        {
          "title": "Quando procurar ajuda",
          "text": "Procure avaliação urgente perante deformidade, pé frio/pálido/azulado, dormência persistente, dor intensa ou crescente, incapacidade de apoio não avaliada, febre com vermelhidão/calor importante ou dor e inchaço novos na barriga da perna. Se tiver falta de ar ou dor no peito, ligue 112."
        },
        {
          "title": "Reavaliação",
          "text": "Peça reavaliação se deixar de melhorar, houver bloqueio, dor acima do tornozelo ou episódios repetidos de instabilidade. Correr, saltar e mudar rapidamente de direção exigem progressão e autorização próprias; terminar este plano não autoriza o regresso ao desporto."
        }
      ],
      "recomendacoes_clinicas": [
        {
          "title": "Âmbito e avaliação",
          "text": "Confirmar lado, gravidade, mecanismo, capacidade de carga, estado neurovascular, lesão associada, historial de entorse/instabilidade e comorbilidades. Ottawa orienta radiografia; não exclui lesão sindesmótica. Testes isolados negativos também não a excluem. Suspeita de fratura, lesão sindesmótica, osteocondral ou tendinosa exige plano próprio. Em crianças, adaptar após avaliação específica."
        },
        {
          "title": "Proteção e carga",
          "text": "Suporte externo e dispositivo de marcha conforme gravidade, dor e proteção necessária. Entorse grave pode justificar imobilização curta, geralmente até dez dias, seguida de reabilitação. A prescrição individual de apoio prevalece sobre o catálogo. Não aplicar exercícios de carga a quem não está autorizado a apoiar."
        },
        {
          "title": "Gelo e massagem",
          "text": "Crioterapia é opcional para sintomas, com benefício clínico limitado/incerto; não prometer acelerar cicatrização. Considerar integridade cutânea, sensibilidade, circulação e intolerância ao frio. Evitar massagem profunda e pressão sobre lesão/hematoma; não extrapolar evidência de terapia manual profissional para automassagem. Suspeita de trombose contraindica massagem e exige avaliação."
        },
        {
          "title": "Alta desportiva separada",
          "text": "PAASS: dor, défices de amplitude/força/resistência/potência, confiança/prontidão, controlo sensoriomotor e desempenho específico incluindo treino completo. LSI 90%, 25 elevações de gémeos, Y-balance 4 cm e FAAM-Sport 90% não são autorizações universais. Este protocolo domiciliário não inclui progressão reativa ou alta desportiva. Considerar prevenção neuromuscular e suporte externo conforme risco e modalidade."
        },
        {
          "title": "Progressão funcional",
          "text": "Doses e metas ajustáveis à função prévia e à avaliação clínica. Não constituem limiares universais de alta."
        }
      ],
      "criterios_progressao": [
        {
          "id": "p1",
          "texto": "Marcha autónoma sem canadianas."
        },
        {
          "id": "p2",
          "texto": "Claudicação mínima ou ausente."
        },
        {
          "id": "p3",
          "texto": "Edema estável ou em regressão."
        },
        {
          "id": "p4",
          "texto": "Carga tolerada sem agravamento nas 24 horas seguintes."
        }
      ],
      "objetivos_serie": [],
      "recommendations_scope": "entorse:38c23903-5233-42c6-a25a-f5633d14434d",
      "revisao_cientifica": "2026-12-13",
      "entorse_lateral": true
    }
  },
  {
    "id": "8dfbabf3-ee51-4468-9273-9483936a0df7",
    "protocol_id": "585b1ecd-f96c-407b-a6a8-594494e9ed0f",
    "phase_order": 2,
    "name": "Recuperação funcional",
    "anchor_kind": "evolucao_clinica",
    "anchor_from": null,
    "anchor_to": null,
    "data": {
      "nota_ancora": "Marcha autónoma · Ainda sem corrida",
      "objetivos": [
        {
          "id": "o1",
          "label": "Recuperar a força, a mobilidade e o equilíbrio nas tarefas habituais."
        }
      ],
      "permitido": [
        "Caminhe sem correr. Use um apoio estável para treinar o equilíbrio. Faça apenas os exercícios selecionados."
      ],
      "contraindicacoes": [
        "Sem corrida, saltos ou mudanças bruscas de direção.",
        "Introduzir carga unilateral conforme o controlo do apoio.",
        "Não ultrapassar as restrições de carga ou imobilização prescritas.",
        "Interromper perante dor aguda, instabilidade ou sinais de alarme.",
        "Se recuperou a função habitual sem necessidade de impacto, pode concluir aqui com manutenção de força e equilíbrio."
      ],
      "hep": [
        "Realizar apenas a seleção prescrita."
      ],
      "recomendacoes": [
        {
          "title": "O seu plano",
          "text": "Caminhe sem correr. Use um apoio estável para treinar o equilíbrio. Faça apenas os exercícios selecionados. Respeite as restrições de carga e o suporte indicados pela equipa."
        },
        {
          "title": "Frequência",
          "text": "Reforço habitualmente em dias alternados. Mobilidade e equilíbrio podem ter frequência diferente, conforme prescrição. Use apoio estável e não feche os olhos para aumentar a dificuldade."
        },
        {
          "title": "Suporte e sintomas",
          "text": "Use o suporte indicado, sobretudo ao caminhar. O pé elástico pode ajudar no conforto e no inchaço, mas não protege como uma tornozeleira estabilizadora. Retire a compressão elástica simples para dormir, salvo indicação diferente. Bota e ortótese têm instruções próprias. O suporte não deve provocar formigueiro, dormência, dedos frios ou mudança de cor. Se acontecer, retire a compressão e procure orientação. Se o pé continuar frio, pálido ou azulado, procure avaliação urgente."
        },
        {
          "title": "Conforto",
          "text": "Pode elevar a perna ao descansar. Gelo apenas se ajudar: 10–15 minutos, protegido por toalha, sem adormecer. Confirme antes se tiver alterações de sensibilidade/circulação ou intolerância ao frio. Massagem só se aconselhada, superficial e sem pressionar a lesão; nunca perante dor/inchaço novo na barriga da perna."
        },
        {
          "title": "Resposta ao exercício",
          "text": "Pode sentir desconforto ligeiro. Pare perante dor aguda, sensação de falha ou perda de controlo. Se começar a coxear mais, reduza ou interrompa. Se a dor, o inchaço ou a marcha estiverem claramente piores na manhã seguinte, reduza a sessão seguinte e peça ajuste."
        },
        {
          "title": "Quando procurar ajuda",
          "text": "Procure avaliação urgente perante deformidade, pé frio/pálido/azulado, dormência persistente, dor intensa ou crescente, incapacidade de apoio não avaliada, febre com vermelhidão/calor importante ou dor e inchaço novos na barriga da perna. Se tiver falta de ar ou dor no peito, ligue 112."
        },
        {
          "title": "Reavaliação",
          "text": "Peça reavaliação se deixar de melhorar, houver bloqueio, dor acima do tornozelo ou episódios repetidos de instabilidade. Correr, saltar e mudar rapidamente de direção exigem progressão e autorização próprias; terminar este plano não autoriza o regresso ao desporto."
        }
      ],
      "recomendacoes_clinicas": [
        {
          "title": "Progressão funcional",
          "text": "Doses e metas ajustáveis à função prévia e à avaliação clínica. Não constituem limiares universais de alta."
        }
      ],
      "criterios_progressao": [
        {
          "id": "p1",
          "texto": "Marcha rápida durante 30 minutos sem dor."
        },
        {
          "id": "p2",
          "texto": "Dorsiflexão em carga próxima da contralateral."
        },
        {
          "id": "p3",
          "texto": "20 elevações unipodais do calcanhar controladas."
        },
        {
          "id": "p4",
          "texto": "Equilíbrio unipodal durante 30 segundos."
        },
        {
          "id": "p5",
          "texto": "Descida de degrau controlada."
        },
        {
          "id": "p6",
          "texto": "Sem instabilidade ou agravamento nas 24 horas seguintes."
        }
      ],
      "objetivos_serie": [],
      "recommendations_scope": "entorse:8dfbabf3-ee51-4468-9273-9483936a0df7",
      "revisao_cientifica": "2026-12-13",
      "entorse_lateral": true
    }
  },
  {
    "id": "7f94aa42-c172-4e71-a0d4-741802dd6162",
    "protocol_id": "585b1ecd-f96c-407b-a6a8-594494e9ed0f",
    "phase_order": 3,
    "name": "Retorno ao desporto",
    "anchor_kind": "evolucao_clinica",
    "anchor_from": null,
    "anchor_to": null,
    "data": {
      "nota_ancora": "Impacto · Corrida · Agilidade",
      "objetivos": [
        {
          "id": "o1",
          "label": "Recuperar a capacidade de treinar e competir."
        }
      ],
      "permitido": [
        "Só faça o desafio depois de o treinar com a equipa. Use piso plano e antiderrapante. Se perder o controlo, pare e volte ao exercício mais simples indicado. Não passe dos saltos à corrida ou às mudanças de direção por iniciativa própria."
      ],
      "contraindicacoes": [
        "Desafios opcionais após tolerar saltos unipodais simples. Primeira tentativa supervisionada, em piso plano e antiderrapante. Escolher um de cada vez.",
        "Introduzir corrida após tolerar o impacto. Progredir para agilidade após tolerar a corrida.",
        "Não ultrapassar as restrições de carga ou imobilização prescritas.",
        "Interromper perante dor aguda, instabilidade ou sinais de alarme.",
        "Só introduzir desafios após saltos unipodais simples tolerados. Reduzir a dificuldade perante correções repetidas, apoio contralateral ou perda da trajetória."
      ],
      "hep": [
        "Realizar apenas a seleção prescrita."
      ],
      "recomendacoes": [
        {
          "title": "O seu plano",
          "text": "Só faça o desafio depois de o treinar com a equipa. Use piso plano e antiderrapante. Se perder o controlo, pare e volte ao exercício mais simples indicado. Não passe dos saltos à corrida ou às mudanças de direção por iniciativa própria. Respeite as restrições de carga e o suporte indicados pela equipa."
        },
        {
          "title": "Controlo e progressão",
          "text": "Faça apenas as tarefas autorizadas. Não faça todas as opções na mesma sessão. Só inicie os desafios depois de tolerar saltos simples no mesmo pé. Se precisar de um salto extra, de apoiar o outro pé ou de corrigir a trajetória, pare e volte ao nível anterior. Não avance sozinho para corrida, mudanças de direção ou competição."
        },
        {
          "title": "Suporte",
          "text": "Use o suporte indicado, sobretudo ao caminhar. O pé elástico pode ajudar no conforto e no inchaço, mas não protege como uma tornozeleira estabilizadora. Retire a compressão elástica simples para dormir, salvo indicação diferente. Bota e ortótese têm instruções próprias. O suporte não deve provocar formigueiro, dormência, dedos frios ou mudança de cor. Se acontecer, retire a compressão e procure orientação. Se o pé continuar frio, pálido ou azulado, procure avaliação urgente."
        },
        {
          "title": "Conforto",
          "text": "Eleve se ajudar. Gelo é opcional, 10–15 minutos com toalha, sem adormecer; confirme antes se alterações de sensibilidade/circulação ou intolerância ao frio. Evite massagem profunda; só superficial se aconselhada, nunca se houver dor/inchaço novo na barriga da perna."
        },
        {
          "title": "Resposta ao exercício",
          "text": "Pode sentir desconforto ligeiro. Pare perante dor aguda, sensação de falha ou perda de controlo. Se começar a coxear mais, reduza ou interrompa. Se a dor, o inchaço ou a marcha estiverem claramente piores na manhã seguinte, reduza a sessão seguinte e peça ajuste."
        },
        {
          "title": "Quando procurar ajuda",
          "text": "Procure avaliação urgente perante deformidade, pé frio/pálido/azulado, dormência persistente, dor intensa ou crescente, incapacidade de apoio não avaliada, febre com vermelhidão/calor importante ou dor e inchaço novos na barriga da perna. Se tiver falta de ar ou dor no peito, ligue 112."
        }
      ],
      "recomendacoes_clinicas": [
        {
          "title": "Progressão funcional",
          "text": "Doses e metas ajustáveis à função prévia e à avaliação clínica. Não constituem limiares universais de alta."
        }
      ],
      "criterios_progressao": [
        {
          "id": "p1",
          "texto": "Dor durante o esforço e nas últimas 24 horas avaliada."
        },
        {
          "id": "p2",
          "texto": "Mobilidade, força, resistência e potência recuperadas para a modalidade."
        },
        {
          "id": "p3",
          "texto": "Confiança e prontidão psicológica."
        },
        {
          "id": "p4",
          "texto": "Controlo dinâmico adequado."
        },
        {
          "id": "p5",
          "texto": "Saltos, agilidade e gestos específicos tolerados."
        },
        {
          "id": "p6",
          "texto": "Treino completo sem agravamento no dia seguinte. Decisão médica individual."
        }
      ],
      "objetivos_serie": [],
      "recommendations_scope": "entorse:7f94aa42-c172-4e71-a0d4-741802dd6162",
      "revisao_cientifica": "2026-12-13",
      "entorse_lateral": true
    }
  }
]$gc$::jsonb);
INSERT INTO public.protocol_phase_exercises (id,phase_id,exercise_id,sort_order,context,is_optional,prescription_defaults,clinical_note) SELECT id,phase_id,exercise_id,sort_order,context,is_optional,prescription_defaults,clinical_note FROM jsonb_populate_recordset(NULL::public.protocol_phase_exercises, $gc$[
  {
    "id": "719c5e06-1a4d-42f3-b896-a622b0733e5b",
    "phase_id": "38c23903-5233-42c6-a25a-f5633d14434d",
    "exercise_id": "2dcdbf1a-7310-5675-ad95-78c91601f4be",
    "sort_order": 1,
    "context": "indiferente",
    "is_optional": true,
    "prescription_defaults": {
      "sets": 2,
      "load": null,
      "reps_min": 10,
      "reps_max": 10,
      "reps_fixed": 10,
      "series": [
        {
          "reps": 10,
          "load": null
        },
        {
          "reps": 10,
          "load": null
        }
      ],
      "duration_sec": null,
      "duration_series": null,
      "rest_set": 30,
      "rest_next": 60,
      "tempo_concentrico_s": null,
      "tempo_excentrico_s": null,
      "pausa_superior_s": 0,
      "pausa_inferior_s": 0
    },
    "clinical_note": null
  },
  {
    "id": "505cafa0-5aa0-4c62-aebc-bc322d57ffc5",
    "phase_id": "38c23903-5233-42c6-a25a-f5633d14434d",
    "exercise_id": "0137e01f-ecdd-5df6-b645-98cc49f3e8f3",
    "sort_order": 2,
    "context": "indiferente",
    "is_optional": true,
    "prescription_defaults": {
      "sets": 5,
      "load": null,
      "reps_min": null,
      "reps_max": null,
      "reps_fixed": null,
      "series": null,
      "duration_sec": null,
      "duration_series": [
        {
          "duration_sec": 10
        },
        {
          "duration_sec": 10
        },
        {
          "duration_sec": 10
        },
        {
          "duration_sec": 10
        },
        {
          "duration_sec": 10
        }
      ],
      "rest_set": 30,
      "rest_next": 60,
      "tempo_concentrico_s": null,
      "tempo_excentrico_s": null,
      "pausa_superior_s": 0,
      "pausa_inferior_s": 0
    },
    "clinical_note": null
  },
  {
    "id": "3e4739ea-eb8c-4c3f-a767-05f82a59493a",
    "phase_id": "38c23903-5233-42c6-a25a-f5633d14434d",
    "exercise_id": "5662953b-e934-4e3d-a34d-84464a7433f6",
    "sort_order": 3,
    "context": "indiferente",
    "is_optional": true,
    "prescription_defaults": {
      "sets": 2,
      "load": null,
      "reps_min": 10,
      "reps_max": 10,
      "reps_fixed": 10,
      "series": [
        {
          "reps": 10,
          "load": null
        },
        {
          "reps": 10,
          "load": null
        }
      ],
      "duration_sec": null,
      "duration_series": null,
      "rest_set": 30,
      "rest_next": 60,
      "tempo_concentrico_s": null,
      "tempo_excentrico_s": null,
      "pausa_superior_s": 0,
      "pausa_inferior_s": 0
    },
    "clinical_note": null
  },
  {
    "id": "dc3702df-0d54-4db0-b8c7-b414d8a72729",
    "phase_id": "38c23903-5233-42c6-a25a-f5633d14434d",
    "exercise_id": "49f8b934-853b-42c0-9dc9-c9212bd415c3",
    "sort_order": 4,
    "context": "indiferente",
    "is_optional": true,
    "prescription_defaults": {
      "sets": 2,
      "load": null,
      "reps_min": 10,
      "reps_max": 10,
      "reps_fixed": 10,
      "series": [
        {
          "reps": 10,
          "load": null
        },
        {
          "reps": 10,
          "load": null
        }
      ],
      "duration_sec": null,
      "duration_series": null,
      "rest_set": 30,
      "rest_next": 60,
      "tempo_concentrico_s": null,
      "tempo_excentrico_s": null,
      "pausa_superior_s": 0,
      "pausa_inferior_s": 0
    },
    "clinical_note": null
  },
  {
    "id": "70fbabd4-78ce-4a20-bc1b-1c018ef0fd1e",
    "phase_id": "38c23903-5233-42c6-a25a-f5633d14434d",
    "exercise_id": "1da52705-c100-506a-817a-6812ae9a670e",
    "sort_order": 5,
    "context": "indiferente",
    "is_optional": true,
    "prescription_defaults": {
      "sets": 2,
      "load": null,
      "reps_min": 10,
      "reps_max": 10,
      "reps_fixed": 10,
      "series": [
        {
          "reps": 10,
          "load": null
        },
        {
          "reps": 10,
          "load": null
        }
      ],
      "duration_sec": null,
      "duration_series": null,
      "rest_set": 30,
      "rest_next": 60,
      "tempo_concentrico_s": null,
      "tempo_excentrico_s": null,
      "pausa_superior_s": 0,
      "pausa_inferior_s": 0
    },
    "clinical_note": null
  },
  {
    "id": "a1780c03-143c-43e5-8dc0-36747055c5e4",
    "phase_id": "38c23903-5233-42c6-a25a-f5633d14434d",
    "exercise_id": "c41588d5-3490-5ed1-a29a-8629873dec71",
    "sort_order": 6,
    "context": "indiferente",
    "is_optional": true,
    "prescription_defaults": {
      "sets": 1,
      "load": null,
      "reps_min": null,
      "reps_max": null,
      "reps_fixed": null,
      "series": null,
      "duration_sec": null,
      "duration_series": [
        {
          "duration_sec": 120
        }
      ],
      "rest_set": 30,
      "rest_next": 60,
      "tempo_concentrico_s": null,
      "tempo_excentrico_s": null,
      "pausa_superior_s": 0,
      "pausa_inferior_s": 0
    },
    "clinical_note": "Começar com 2 min. Progredir até 5 min se indicado. Usar os auxiliares prescritos."
  },
  {
    "id": "f7ae9465-5a7b-478f-b15e-b19ea9b1df62",
    "phase_id": "8dfbabf3-ee51-4468-9273-9483936a0df7",
    "exercise_id": "f1dfde4b-79f7-5cd0-8153-f415e3fcbeef",
    "sort_order": 1,
    "context": "indiferente",
    "is_optional": true,
    "prescription_defaults": {
      "sets": 2,
      "load": null,
      "reps_min": 10,
      "reps_max": 10,
      "reps_fixed": 10,
      "series": [
        {
          "reps": 10,
          "load": null
        },
        {
          "reps": 10,
          "load": null
        }
      ],
      "duration_sec": null,
      "duration_series": null,
      "rest_set": 60,
      "rest_next": 60,
      "tempo_concentrico_s": null,
      "tempo_excentrico_s": null,
      "pausa_superior_s": 0,
      "pausa_inferior_s": 0
    },
    "clinical_note": null
  },
  {
    "id": "bf903415-44ca-4cd4-bc4f-a5c96c68ac5a",
    "phase_id": "8dfbabf3-ee51-4468-9273-9483936a0df7",
    "exercise_id": "8ee1fffd-45c5-543c-8532-d9dc287d0365",
    "sort_order": 2,
    "context": "indiferente",
    "is_optional": true,
    "prescription_defaults": {
      "sets": 3,
      "load": null,
      "reps_min": 12,
      "reps_max": 12,
      "reps_fixed": 12,
      "series": [
        {
          "reps": 12,
          "load": null
        },
        {
          "reps": 12,
          "load": null
        },
        {
          "reps": 12,
          "load": null
        }
      ],
      "duration_sec": null,
      "duration_series": null,
      "rest_set": 60,
      "rest_next": 60,
      "tempo_concentrico_s": null,
      "tempo_excentrico_s": null,
      "pausa_superior_s": 0,
      "pausa_inferior_s": 0
    },
    "clinical_note": null
  },
  {
    "id": "98a7e97e-bcb8-4eea-b20d-ae50aa5f61d7",
    "phase_id": "8dfbabf3-ee51-4468-9273-9483936a0df7",
    "exercise_id": "06ecd5c5-8e5d-5363-8d27-cf1b8ee81f30",
    "sort_order": 3,
    "context": "indiferente",
    "is_optional": true,
    "prescription_defaults": {
      "sets": 3,
      "load": null,
      "reps_min": 12,
      "reps_max": 12,
      "reps_fixed": 12,
      "series": [
        {
          "reps": 12,
          "load": null
        },
        {
          "reps": 12,
          "load": null
        },
        {
          "reps": 12,
          "load": null
        }
      ],
      "duration_sec": null,
      "duration_series": null,
      "rest_set": 60,
      "rest_next": 60,
      "tempo_concentrico_s": null,
      "tempo_excentrico_s": null,
      "pausa_superior_s": 0,
      "pausa_inferior_s": 0
    },
    "clinical_note": null
  },
  {
    "id": "9ca310a4-11e1-46ee-9e3b-2e114ad033dd",
    "phase_id": "8dfbabf3-ee51-4468-9273-9483936a0df7",
    "exercise_id": "cd8e917c-de32-56e7-9bfd-7c6ba3c1b6ba",
    "sort_order": 4,
    "context": "indiferente",
    "is_optional": true,
    "prescription_defaults": {
      "sets": 3,
      "load": null,
      "reps_min": 12,
      "reps_max": 12,
      "reps_fixed": 12,
      "series": [
        {
          "reps": 12,
          "load": null
        },
        {
          "reps": 12,
          "load": null
        },
        {
          "reps": 12,
          "load": null
        }
      ],
      "duration_sec": null,
      "duration_series": null,
      "rest_set": 60,
      "rest_next": 60,
      "tempo_concentrico_s": null,
      "tempo_excentrico_s": null,
      "pausa_superior_s": 0,
      "pausa_inferior_s": 0
    },
    "clinical_note": null
  },
  {
    "id": "25bc2e77-a805-4558-8840-1b719876803b",
    "phase_id": "8dfbabf3-ee51-4468-9273-9483936a0df7",
    "exercise_id": "9ccd29f5-18be-594a-9089-58be8f9e76cb",
    "sort_order": 5,
    "context": "indiferente",
    "is_optional": true,
    "prescription_defaults": {
      "sets": 3,
      "load": null,
      "reps_min": 10,
      "reps_max": 10,
      "reps_fixed": 10,
      "series": [
        {
          "reps": 10,
          "load": null
        },
        {
          "reps": 10,
          "load": null
        },
        {
          "reps": 10,
          "load": null
        }
      ],
      "duration_sec": null,
      "duration_series": null,
      "rest_set": 60,
      "rest_next": 60,
      "tempo_concentrico_s": null,
      "tempo_excentrico_s": null,
      "pausa_superior_s": 0,
      "pausa_inferior_s": 0
    },
    "clinical_note": null
  },
  {
    "id": "242893f8-c739-4a4c-804b-d69ad2c525d5",
    "phase_id": "8dfbabf3-ee51-4468-9273-9483936a0df7",
    "exercise_id": "35edb7d7-148e-4df3-9e39-57b70f753431",
    "sort_order": 6,
    "context": "indiferente",
    "is_optional": true,
    "prescription_defaults": {
      "sets": 3,
      "load": null,
      "reps_min": 12,
      "reps_max": 12,
      "reps_fixed": 12,
      "series": [
        {
          "reps": 12,
          "load": null
        },
        {
          "reps": 12,
          "load": null
        },
        {
          "reps": 12,
          "load": null
        }
      ],
      "duration_sec": null,
      "duration_series": null,
      "rest_set": 60,
      "rest_next": 60,
      "tempo_concentrico_s": null,
      "tempo_excentrico_s": null,
      "pausa_superior_s": 0,
      "pausa_inferior_s": 0
    },
    "clinical_note": null
  },
  {
    "id": "370f7bc7-85c1-4897-8aa9-6103e8cafe61",
    "phase_id": "8dfbabf3-ee51-4468-9273-9483936a0df7",
    "exercise_id": "66ea09b0-ae9b-5e69-b34d-bae341f1bbfb",
    "sort_order": 7,
    "context": "indiferente",
    "is_optional": true,
    "prescription_defaults": {
      "sets": 3,
      "load": null,
      "reps_min": null,
      "reps_max": null,
      "reps_fixed": null,
      "series": null,
      "duration_sec": null,
      "duration_series": [
        {
          "duration_sec": 30
        },
        {
          "duration_sec": 30
        },
        {
          "duration_sec": 30
        }
      ],
      "rest_set": 60,
      "rest_next": 60,
      "tempo_concentrico_s": null,
      "tempo_excentrico_s": null,
      "pausa_superior_s": 0,
      "pausa_inferior_s": 0
    },
    "clinical_note": null
  },
  {
    "id": "387ef83b-6e00-446c-85ec-158327c44e28",
    "phase_id": "8dfbabf3-ee51-4468-9273-9483936a0df7",
    "exercise_id": "1e61202e-380d-54a9-b35c-101562acf0a0",
    "sort_order": 8,
    "context": "indiferente",
    "is_optional": true,
    "prescription_defaults": {
      "sets": 3,
      "load": null,
      "reps_min": 5,
      "reps_max": 5,
      "reps_fixed": 5,
      "series": [
        {
          "reps": 5,
          "load": null
        },
        {
          "reps": 5,
          "load": null
        },
        {
          "reps": 5,
          "load": null
        }
      ],
      "duration_sec": null,
      "duration_series": null,
      "rest_set": 60,
      "rest_next": 60,
      "tempo_concentrico_s": null,
      "tempo_excentrico_s": null,
      "pausa_superior_s": 0,
      "pausa_inferior_s": 0
    },
    "clinical_note": null
  },
  {
    "id": "1f49da14-4c1d-4e36-a4d9-df506ab56ea3",
    "phase_id": "8dfbabf3-ee51-4468-9273-9483936a0df7",
    "exercise_id": "ef3b2232-96dc-5c82-a799-58c4d74ff137",
    "sort_order": 9,
    "context": "indiferente",
    "is_optional": true,
    "prescription_defaults": {
      "sets": 3,
      "load": null,
      "reps_min": 10,
      "reps_max": 10,
      "reps_fixed": 10,
      "series": [
        {
          "reps": 10,
          "load": null
        },
        {
          "reps": 10,
          "load": null
        },
        {
          "reps": 10,
          "load": null
        }
      ],
      "duration_sec": null,
      "duration_series": null,
      "rest_set": 60,
      "rest_next": 60,
      "tempo_concentrico_s": null,
      "tempo_excentrico_s": null,
      "pausa_superior_s": 0,
      "pausa_inferior_s": 0
    },
    "clinical_note": null
  },
  {
    "id": "581f157c-449b-4026-8e0e-59292e7e41b5",
    "phase_id": "8dfbabf3-ee51-4468-9273-9483936a0df7",
    "exercise_id": "0021c09b-c515-5586-8068-e0a119977125",
    "sort_order": 10,
    "context": "indiferente",
    "is_optional": true,
    "prescription_defaults": {
      "sets": 3,
      "load": null,
      "reps_min": 8,
      "reps_max": 8,
      "reps_fixed": 8,
      "series": [
        {
          "reps": 8,
          "load": null
        },
        {
          "reps": 8,
          "load": null
        },
        {
          "reps": 8,
          "load": null
        }
      ],
      "duration_sec": null,
      "duration_series": null,
      "rest_set": 60,
      "rest_next": 60,
      "tempo_concentrico_s": null,
      "tempo_excentrico_s": null,
      "pausa_superior_s": 0,
      "pausa_inferior_s": 0
    },
    "clinical_note": null
  },
  {
    "id": "0ce05063-e6a6-4a93-a93e-9c916d1b4e2f",
    "phase_id": "7f94aa42-c172-4e71-a0d4-741802dd6162",
    "exercise_id": "a7c7c4f9-d8d7-4998-9805-919ce7eb27c0",
    "sort_order": 1,
    "context": "indiferente",
    "is_optional": true,
    "prescription_defaults": {
      "sets": 3,
      "load": null,
      "reps_min": 10,
      "reps_max": 10,
      "reps_fixed": 10,
      "series": [
        {
          "reps": 10,
          "load": null
        },
        {
          "reps": 10,
          "load": null
        },
        {
          "reps": 10,
          "load": null
        }
      ],
      "duration_sec": null,
      "duration_series": null,
      "rest_set": 90,
      "rest_next": 90,
      "tempo_concentrico_s": null,
      "tempo_excentrico_s": null,
      "pausa_superior_s": 0,
      "pausa_inferior_s": 0
    },
    "clinical_note": null
  },
  {
    "id": "5ff7a003-5d2b-4fdf-b55e-82c7e50dd0a7",
    "phase_id": "7f94aa42-c172-4e71-a0d4-741802dd6162",
    "exercise_id": "f6347f72-0ba9-4173-9db1-2238ae61c30a",
    "sort_order": 2,
    "context": "indiferente",
    "is_optional": true,
    "prescription_defaults": {
      "sets": 3,
      "load": null,
      "reps_min": 10,
      "reps_max": 10,
      "reps_fixed": 10,
      "series": [
        {
          "reps": 10,
          "load": null
        },
        {
          "reps": 10,
          "load": null
        },
        {
          "reps": 10,
          "load": null
        }
      ],
      "duration_sec": null,
      "duration_series": null,
      "rest_set": 90,
      "rest_next": 90,
      "tempo_concentrico_s": null,
      "tempo_excentrico_s": null,
      "pausa_superior_s": 0,
      "pausa_inferior_s": 0
    },
    "clinical_note": "Cada salto conta uma vez."
  },
  {
    "id": "2924c387-aa47-42a9-b9ef-e96f7c096d68",
    "phase_id": "7f94aa42-c172-4e71-a0d4-741802dd6162",
    "exercise_id": "dc9ac1a0-d720-4378-8b48-8dcbbfbc940a",
    "sort_order": 3,
    "context": "indiferente",
    "is_optional": true,
    "prescription_defaults": {
      "sets": 2,
      "load": null,
      "reps_min": 3,
      "reps_max": 3,
      "reps_fixed": 3,
      "series": [
        {
          "reps": 3,
          "load": null
        },
        {
          "reps": 3,
          "load": null
        }
      ],
      "duration_sec": null,
      "duration_series": null,
      "rest_set": 90,
      "rest_next": 90,
      "tempo_concentrico_s": null,
      "tempo_excentrico_s": null,
      "pausa_superior_s": 0,
      "pausa_inferior_s": 0
    },
    "clinical_note": "Uma repetição inclui ida e volta, com 3 s de estabilização em cada receção."
  },
  {
    "id": "db63568c-f224-4b6e-aa01-be4f22992a2f",
    "phase_id": "7f94aa42-c172-4e71-a0d4-741802dd6162",
    "exercise_id": "b256f67b-10d7-4abd-b5e1-e979e677b882",
    "sort_order": 4,
    "context": "indiferente",
    "is_optional": true,
    "prescription_defaults": {
      "sets": 1,
      "load": null,
      "reps_min": 2,
      "reps_max": 2,
      "reps_fixed": 2,
      "series": [
        {
          "reps": 2,
          "load": null
        }
      ],
      "duration_sec": null,
      "duration_series": null,
      "rest_set": 90,
      "rest_next": 90,
      "tempo_concentrico_s": null,
      "tempo_excentrico_s": null,
      "pausa_superior_s": 0,
      "pausa_inferior_s": 0
    },
    "clinical_note": "Uma repetição corresponde aos três trajetos com regresso ao centro. Estabilize 2 s em cada receção."
  },
  {
    "id": "25f39d51-8e4b-4fac-a11f-d8ea47cc2463",
    "phase_id": "7f94aa42-c172-4e71-a0d4-741802dd6162",
    "exercise_id": "be8e678c-e5ff-4bf7-9252-bfd037b2668a",
    "sort_order": 5,
    "context": "indiferente",
    "is_optional": true,
    "prescription_defaults": {
      "sets": 1,
      "load": null,
      "reps_min": 2,
      "reps_max": 2,
      "reps_fixed": 2,
      "series": [
        {
          "reps": 2,
          "load": null
        }
      ],
      "duration_sec": null,
      "duration_series": null,
      "rest_set": 90,
      "rest_next": 90,
      "tempo_concentrico_s": null,
      "tempo_excentrico_s": null,
      "pausa_superior_s": 0,
      "pausa_inferior_s": 0
    },
    "clinical_note": "Uma repetição corresponde a um oito completo, com as marcas a 3 m."
  },
  {
    "id": "295e8577-c1ca-4028-9577-edd5bdf79511",
    "phase_id": "7f94aa42-c172-4e71-a0d4-741802dd6162",
    "exercise_id": "780c2b96-9f7a-4058-8e0f-2581914c6fc5",
    "sort_order": 6,
    "context": "indiferente",
    "is_optional": true,
    "prescription_defaults": {
      "sets": 6,
      "load": null,
      "reps_min": null,
      "reps_max": null,
      "reps_fixed": null,
      "series": null,
      "duration_sec": null,
      "duration_series": [
        {
          "duration_sec": 180
        },
        {
          "duration_sec": 180
        },
        {
          "duration_sec": 180
        },
        {
          "duration_sec": 180
        },
        {
          "duration_sec": 180
        },
        {
          "duration_sec": 180
        }
      ],
      "rest_set": 0,
      "rest_next": 90,
      "tempo_concentrico_s": null,
      "tempo_excentrico_s": null,
      "pausa_superior_s": 0,
      "pausa_inferior_s": 0
    },
    "clinical_note": "Cada série inclui 60 s de corrida e 120 s de marcha."
  },
  {
    "id": "1798425d-bcd3-4b0b-952f-bfbf30a9f5bb",
    "phase_id": "7f94aa42-c172-4e71-a0d4-741802dd6162",
    "exercise_id": "af7b71a4-d52f-45b0-bf5f-12f54de37f1e",
    "sort_order": 7,
    "context": "indiferente",
    "is_optional": true,
    "prescription_defaults": {
      "sets": 1,
      "load": null,
      "reps_min": null,
      "reps_max": null,
      "reps_fixed": null,
      "series": null,
      "duration_sec": null,
      "duration_series": [
        {
          "duration_sec": 600
        }
      ],
      "rest_set": 90,
      "rest_next": 90,
      "tempo_concentrico_s": null,
      "tempo_excentrico_s": null,
      "pausa_superior_s": 0,
      "pausa_inferior_s": 0
    },
    "clinical_note": "Ritmo confortável. Progredir até 20 min apenas se indicado."
  },
  {
    "id": "ac603524-6e14-43c2-81f4-313a2b914ff8",
    "phase_id": "7f94aa42-c172-4e71-a0d4-741802dd6162",
    "exercise_id": "58358bf7-6a27-4510-9aaf-312ec85a216f",
    "sort_order": 8,
    "context": "indiferente",
    "is_optional": true,
    "prescription_defaults": {
      "sets": 1,
      "load": null,
      "reps_min": 5,
      "reps_max": 5,
      "reps_fixed": 5,
      "series": [
        {
          "reps": 5,
          "load": null
        }
      ],
      "duration_sec": null,
      "duration_series": null,
      "rest_set": 90,
      "rest_next": 90,
      "tempo_concentrico_s": null,
      "tempo_excentrico_s": null,
      "pausa_superior_s": 0,
      "pausa_inferior_s": 0
    },
    "clinical_note": "Cada percurso tem 20 m. Voltar a andar."
  },
  {
    "id": "b6e0f8b0-a5d3-455b-b80f-4c6e2dc5ce93",
    "phase_id": "7f94aa42-c172-4e71-a0d4-741802dd6162",
    "exercise_id": "a35dca5e-f09c-4a80-9529-f91d96eeeeeb",
    "sort_order": 9,
    "context": "indiferente",
    "is_optional": true,
    "prescription_defaults": {
      "sets": 3,
      "load": null,
      "reps_min": null,
      "reps_max": null,
      "reps_fixed": null,
      "series": null,
      "duration_sec": null,
      "duration_series": [
        {
          "duration_sec": 30
        },
        {
          "duration_sec": 30
        },
        {
          "duration_sec": 30
        }
      ],
      "rest_set": 90,
      "rest_next": 90,
      "tempo_concentrico_s": null,
      "tempo_excentrico_s": null,
      "pausa_superior_s": 0,
      "pausa_inferior_s": 0
    },
    "clinical_note": "Curvas largas e controladas."
  },
  {
    "id": "57bbe24a-465b-47b6-95e7-4f050e6e44ca",
    "phase_id": "7f94aa42-c172-4e71-a0d4-741802dd6162",
    "exercise_id": "b9fa1c20-c8fb-4b32-9fe4-dd4087d83b71",
    "sort_order": 10,
    "context": "indiferente",
    "is_optional": true,
    "prescription_defaults": {
      "sets": 3,
      "load": null,
      "reps_min": 5,
      "reps_max": 5,
      "reps_fixed": 5,
      "series": [
        {
          "reps": 5,
          "load": null
        },
        {
          "reps": 5,
          "load": null
        },
        {
          "reps": 5,
          "load": null
        }
      ],
      "duration_sec": null,
      "duration_series": null,
      "rest_set": 90,
      "rest_next": 90,
      "tempo_concentrico_s": null,
      "tempo_excentrico_s": null,
      "pausa_superior_s": 0,
      "pausa_inferior_s": 0
    },
    "clinical_note": "Alternar o sentido. Cada mudança conta uma vez."
  }
]$gc$::jsonb);
DO $$ BEGIN
 IF (SELECT count(*) FROM public.protocol_phases p JOIN public.protocol_phase_exercises a ON a.phase_id=p.id JOIN public.wo_exercises e ON e.id=a.exercise_id WHERE p.protocol_id='585b1ecd-f96c-407b-a6a8-594494e9ed0f' AND e.is_active AND e.tecnica_info IS NOT NULL) <> 26 THEN RAISE EXCEPTION 'Catálogo incompleto'; END IF;
END $$;
COMMIT;
