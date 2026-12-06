alter table public.entidade_subsistemas
  add column if not exists valor_cobrado numeric(12,2) check (valor_cobrado >= 0),
  add column if not exists valor_clinica numeric(12,2) check (valor_clinica >= 0);

alter table public.presencas
  add column if not exists imagens_agenda text[] not null default array[]::text[];

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('gc-agendas-externas', 'gc-agendas-externas', false, 10485760,
        array['image/png','image/jpeg','image/webp','image/heic','image/heif'])
on conflict (id) do nothing;

create policy gc_agendas_externas_read on storage.objects for select to authenticated
using (bucket_id = 'gc-agendas-externas' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy gc_agendas_externas_insert on storage.objects for insert to authenticated
with check (bucket_id = 'gc-agendas-externas' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy gc_agendas_externas_delete on storage.objects for delete to authenticated
using (bucket_id = 'gc-agendas-externas' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy gc_agendas_externas_owner_guard on storage.objects as restrictive for all to public
using (
  bucket_id <> 'gc-agendas-externas'
  or (storage.foldername(name))[1] = (select auth.uid())::text
)
with check (
  bucket_id <> 'gc-agendas-externas'
  or (storage.foldername(name))[1] = (select auth.uid())::text
);
