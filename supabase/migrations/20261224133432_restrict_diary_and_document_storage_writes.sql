drop policy if exists diary_photos_anon_insert on storage.objects;

create policy gc_diary_photo_insert_through_server
on storage.objects as restrictive for insert to anon, authenticated
with check (bucket_id <> 'patient-diary');

create policy gc_diary_photo_update_through_server
on storage.objects as restrictive for update to anon, authenticated
using (bucket_id <> 'patient-diary')
with check (bucket_id <> 'patient-diary');

-- New clinical document writes use a clinic-prefixed path. Keep historical
-- objects readable under the existing Storage policies and clinic bindings.
create function gc_security.can_write_clinic_document_object(p_name text)
returns boolean
language sql stable security invoker
set search_path = ''
as $$
  select case
    when p_name ~ '^clinic_[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/[^/]+'
      and p_name !~ '(^|/)\.{1,2}(/|$)'
      and p_name !~ '//|/$'
      and position(chr(92) in p_name) = 0
    then exists (
      select 1 from public.get_my_clinic_ids() allowed
      where allowed.clinic_id = substring(split_part(p_name, '/', 1) from 8)::uuid
    )
    else false
  end;
$$;
revoke all on function gc_security.can_write_clinic_document_object(text)
from public, anon, authenticated, service_role;
grant execute on function gc_security.can_write_clinic_document_object(text) to authenticated;

create policy gc_documents_insert_clinic_scope
on storage.objects as restrictive for insert to authenticated
with check (bucket_id <> 'documents' or gc_security.can_write_clinic_document_object(name));

create policy gc_documents_update_clinic_scope
on storage.objects as restrictive for update to authenticated
using (bucket_id <> 'documents' or gc_security.can_write_clinic_document_object(name))
with check (bucket_id <> 'documents' or gc_security.can_write_clinic_document_object(name));

-- Anonymous writes belong to the server-mediated flows, including digital consents.
create policy gc_documents_deny_anonymous_insert
on storage.objects as restrictive for insert to anon
with check (bucket_id <> 'documents');

create policy gc_documents_deny_anonymous_update
on storage.objects as restrictive for update to anon
using (bucket_id <> 'documents')
with check (bucket_id <> 'documents');
