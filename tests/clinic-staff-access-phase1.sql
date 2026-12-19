-- Isolated development only, synthetic identities, rollback at end.
-- Assumes mock clinics and clinic_members exist on DEV branch.
begin;
insert into auth.users(id,aud,role,email)
select ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa'||i)::uuid,'authenticated','authenticated','pilot-fixture-'||i||'@example.test' from generate_series(1,6)i;
insert into public.gc_clinic_staff(id,clinic_id,full_name,profession,management_role,contact_email)
values
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1','11111111-1111-4111-8111-111111111111','Director Teste',null,'clinic_director','director@example.test'),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2','11111111-1111-4111-8111-111111111111','Administrativa Teste','administrativo',null,'sec@example.test'),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb3','11111111-1111-4111-8111-111111111111','Fisio Teste','fisioterapeuta',null,'fisio@example.test'),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb4','11111111-1111-4111-8111-111111111111','Legado Teste','administrativo',null,null),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb5','22222222-2222-4222-8222-222222222222','Outra Teste','administrativo',null,null),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb6','11111111-1111-4111-8111-111111111111','Desativado Teste','administrativo',null,null);
insert into gc_staff_private.staff_access(user_id,staff_id,profile,enabled)
values
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1','clinic_director',true),
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2','clinic_secretary',true),
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb3','physiotherapist',true),
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb4','clinic_secretary',true),
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa5','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb5','clinic_secretary',true),
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa6','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb6','clinic_secretary',false);
insert into public.clinic_members(clinic_id,user_id,role) values
 ('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4','administrativo');

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1","role":"authenticated","aal":"aal2"}',true);
do $$begin
 if (select count(*) from public.gc_staff_my_access() where profile='clinic_director')<>1 then raise exception 'director access'; end if;
 if (select count(*) from public.gc_clinic_staff)<>5 then raise exception 'director scope';end if;
 update public.gc_clinic_staff set full_name='Director Atualizado' where id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1';
 if not found then raise exception 'director update';end if;
 if (select revision from public.gc_clinic_staff where id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1')<>2 then raise exception 'revision';end if;
 update public.gc_clinic_staff set full_name='Forbidden' where clinic_id='22222222-2222-4222-8222-222222222222';
 if found then raise exception 'cross clinic write';end if;
 begin
  insert into public.gc_clinic_staff(clinic_id,full_name,profession) values('22222222-2222-4222-8222-222222222222','Forbidden','medico');
  raise exception 'cross clinic insert allowed';
 exception when insufficient_privilege then null;end;
 begin
  update gc_staff_private.staff_access set enabled=false;
  raise exception 'grant modification allowed';
 exception when insufficient_privilege then null;end;
end$$;
select set_config('request.jwt.claims','{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2","role":"authenticated","aal":"aal2"}',true);
do $$begin
 if (select count(*) from public.gc_staff_my_access() where profile='clinic_secretary')<>1 then raise exception 'secretary access';end if;
 if (select count(*) from public.gc_staff_directory())<>5 then raise exception 'directory scope';end if;
 if (select count(*) from public.gc_clinic_staff)<>0 then raise exception 'secretary sees contacts';end if;
 update public.gc_clinic_staff set full_name='Forbidden';
 if found then raise exception 'secretary write';end if;
 begin
  insert into public.gc_clinic_staff(clinic_id,full_name,profession) values('11111111-1111-4111-8111-111111111111','Forbidden','medico');
  raise exception 'secretary insert allowed';
 exception when insufficient_privilege then null;end;
end$$;
select set_config('request.jwt.claims','{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3","role":"authenticated","aal":"aal2"}',true);
do $$begin
 if (select count(*) from public.gc_staff_my_access() where profile='physiotherapist')<>1 then raise exception 'physio access';end if;
 if (select count(*) from public.gc_staff_directory())<>0 then raise exception 'physio directory';end if;
 if (select count(*) from public.gc_clinic_staff)<>0 then raise exception 'physio table';end if;
end$$;
select set_config('request.jwt.claims','{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4","role":"authenticated","aal":"aal2"}',true);
do $$begin if (select count(*) from public.gc_staff_my_access())<>0 then raise exception 'legacy user redirected';end if;end$$;
select set_config('request.jwt.claims','{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa5","role":"authenticated","aal":"aal2"}',true);
do $$begin if (select count(*) from public.gc_staff_my_access())<>0 then raise exception 'other clinic access';end if;end$$;
select set_config('request.jwt.claims','{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa6","role":"authenticated","aal":"aal2"}',true);
do $$begin if (select count(*) from public.gc_staff_my_access())<>0 then raise exception 'disabled access';end if;end$$;
select set_config('request.jwt.claims','{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1","role":"authenticated","aal":"aal1"}',true);
do $$begin if (select count(*) from public.gc_staff_my_access())<>0 then raise exception 'MFA bypass';end if;end$$;
reset role;
rollback;
