# GC — Fase 1 / Liga dos Amigos (desenvolvimento)
Base de referência do GitHub: 8cbdbe91866e2344c173fb530084809fde7daf40.
Este pacote é uma proposta técnica LOCAL, não publicada, com uma cópia parcial
dos módulos relevantes. O ficheiro SQL é um rascunho, não uma migração pronta.
Não executar em produção. Nenhuma conta real é criada, alterada ou associada.

## Conteúdo
- modules/gestao-colaboradores-piloto.js: cadastro, lista, pesquisa, filtro, formulário,
  profissão, atribuição da função de direção e desativação da ficha (não da conta).
- patch de modules/gestao.js: separador adicional somente para super_admin numa
  clínica selecionada com slug lahs. Mantém o separador Profissionais antigo.
- db-drafts/clinic-staff-phase1.sql: proposta de tabela isolada, RLS, privilégios
  por coluna e registo de revisão/atores. Sem alterações a tabelas ou RLS atuais.
- tests: testes automatizados de lógica e de integração em browser (mock).

A função de diretor é um atributo independente da profissão, sem acesso efetivo
nesta fase. O identificador institucional não é login. A ficha não envia emails
nem acede às credenciais. A futura atribuição de acessos e a edição de preços
precisam de decisão e validação próprias. Nenhum dado pessoal deve ir para
o repositório público; a equipa-piloto fica em ficheiro privado separado.

## Verificações
Executar: node --test tests/gestao-colaboradores-piloto.test.mjs
Lógica: 14/14 aprovados; módulos com sintaxe válida. Ficheiros de login, auth,
boot, shell, state e helpers sem alterações face à cópia de referência.
Teste navegador: criado, não executado com sucesso porque o binário Chromium não
está presente no ambiente. Executar num ambiente com Chromium funcional.
SQL: apenas inspeção estática; não aplicada. Antes de aprovar: usar Supabase de
desenvolvimento, gerar migração com CLI, validar RLS por identidade, permissões
negativas, revisão concorrente, cadastro e ausência de efeitos em auth/accounts,
advisors, e teste de regressão integral. Não usar a produção como ambiente de teste.

## Revisão 2 — navegação aprovada
O módulo Gestão apresenta um único separador Colaboradores ao superadministrador.
Quando a Liga é selecionada, surgem duas vistas internas: Equipa da Liga (fichas
operacionais) e Contas existentes (funcionalidades antigas, sem alterar dados ou
permissões). Nas outras clínicas a lista antiga continua a ser apresentada.
Para outros perfis existentes mantém-se a interface e comportamento anteriores.
O módulo gestao-navegacao-piloto.js define a navegação futura da direção,
secretariado e fisioterapeuta; os novos perfis são simulados na pré-visualização
offline. Nenhuma sessão de um utilizador real recebe este perfil ou privilégios.
Testes de lógica: 20/20 aprovados. Browser e execução SQL continuam pendentes;
não publicar até testar em ambiente isolado.

## Revisão 3 — acesso isolado, desenvolvimento
- A rota após MFA consulta o perfil piloto apenas quando não existe um papel legado.
  login.js, auth.js, shell.js, state.js, contas e políticas antigas não são alterados.
- A autorização nova é verificada no servidor, ligada a auth.uid(), AAL2, clínica,
  ficha ativa e concessão explícita. Qualquer associação legada impede a nova rota.
- Diretora: gestão de fichas; administrativa: diretório sem emails pessoais/identificadores;
  fisioterapeuta: área individual sem gestão. Os demais separadores estão assinalados
  como pendentes, sem acesso financeiro ou clínico prematuro.
- Os ficheiros SQL em db-drafts são candidatos a migração, NÃO executar em produção.
  A branch Supabase de desenvolvimento teve falha nas migrações antigas, pelo que
  foram criadas tabelas base sintéticas só nessa branch. O SQL do piloto e as
  verificações de RLS em tests/clinic-staff-access-phase1.sql passaram nesse ambiente.
  A sessão SQL foi simulada por claims; não é um teste de login real.
- 24 testes Node aprovados. A validação integral com navegador, autenticação real,
  e esquema completo da produção continua obrigatória antes de promover para main.
  Nenhum dado pessoal ou conta real é incluído nesta alteração.
