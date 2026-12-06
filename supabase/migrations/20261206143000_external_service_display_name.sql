alter table public.entidade_subsistemas
  add column if not exists nome_visivel text check (char_length(btrim(nome_visivel)) between 1 and 120),
  add column if not exists honorarios_por_definir boolean not null default false;
