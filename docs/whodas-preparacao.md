# WHODAS 2.0 — preparação da integração no GC

Estado: **bloqueado para utilização clínica**. Solicitação de licença submetida à OMS pelo titular do GC (19-12-2026; número de referência não disponibilizado). Não representa autorização concedida.

## Entregue nesta fase
- Metadados do catálogo, sem reprodução das perguntas nem dos algoritmos licenciados.
- Categoria Incapacidade funcional global: versões de 12 e 36 itens.
- Selos Por ativar e motivo explícito; filtragem por categoria/pesquisa.
- Bloqueio de seleção e de serialização do tipo de pedido: não é possível gerar tokens WHODAS através do fluxo preparado.
- Sem nova configuração no motor do doente, sem alterações na base de dados, sem novos RPCs e sem resultados clínicos simulados.
- Os quatro instrumentos de reumatologia continuam a usar exatamente os 15 tipos existentes; pré-consulta e histórico não são alterados.

## Fase seguinte (após autorização e confirmação clínica)
1. Obter textos de autopreenchimento PT-PT integrais para ambas as versões, confirmar direitos de utilização eletrónica, modalidade de aplicação e eventuais limitações de validação.
2. Comparar conteúdo e ordem com a fonte licenciada, conservar referência, idioma, versão e janela temporal; não modificar perguntas para otimização visual. Versionar o conteúdo e os algoritmos de pontuação separadamente.
3. Definir tipos distintos e estáveis para os dois questionários. Confirmar constraints e permissões RLS/RPC do esquema antes de qualquer migração. Não reutilizar as máscaras reumatológicas. As duas variantes são mutuamente exclusivas num pedido. Combinação de instrumentos dependerá de validação de todo o fluxo.
4. Integrar no motor do doente existente (link individual, RGPD, progresso, retoma, gravação e conclusão). Tratar as quatro perguntas profissionais/escolares não aplicáveis e os itens adicionais de dias; distinguir ausência de resposta de zero.
5. Validar o cálculo de cada variante contra os ficheiros oficiais da OMS: método simples (12 itens: 0–48; longa: 0–144 quando todos aplicáveis), regras de omissão/eligibilidade, método ponderado e domínios. Não criar categorias arbitrárias de incapacidade nem converter pontuação para percentagem médico-legal. Testar extremos, respostas parciais, elegibilidade e casos oficiais.
6. Reutilizar o histórico e leitor de respostas existentes: guardar instrumento, versão, data, método e resultados; copiar síntese e integrar no relatório depois de confirmação do médico. Não comparar métodos diferentes como série homogénea.
7. Testar com dados sintéticos e percursos existentes (incluindo RGPD e isolamento por clínica); obter aprovação clínica e depois ativar.

Fontes: https://www.who.int/classifications/international-classification-of-functioning-disability-and-health/who-disability-assessment-schedule ; https://www.who.int/about/policies/publishing/permissions ; https://doi.org/10.1016/j.rpsp.2015.06.003 ; https://pubmed.ncbi.nlm.nih.gov/24346666/
