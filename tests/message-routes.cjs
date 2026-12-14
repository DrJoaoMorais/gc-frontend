const { PGlite } = require('@electric-sql/pglite');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const id = n => `00000000-0000-0000-0000-${String(n).padStart(12,'0')}`;
(async () => {
 const db = new PGlite(); let checks=0;
 await db.exec(`
 create role authenticated; create role anon;
 create schema auth; create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 grant usage on schema auth to authenticated,anon;
 create table public.clinics(id uuid primary key);
 create table public.patients(id uuid primary key);
 create table public.profiles(id uuid primary key,nome_completo text);
 alter table public.profiles enable row level security;
 grant select on public.profiles to authenticated;
 create policy own_profile on public.profiles for select to authenticated using(id=auth.uid());
 create table public.clinic_members(clinic_id uuid,user_id uuid,is_active boolean default true,role text,display_name text);
 create table public.patient_clinic(clinic_id uuid,patient_id uuid,is_active boolean default true);
 grant select on public.clinic_members,public.patient_clinic to authenticated;
 create function public.get_my_clinic_ids() returns table(clinic_id uuid) language sql stable security definer as $$select clinic_id from public.clinic_members where user_id=auth.uid() and is_active$$;
 alter table public.clinic_members enable row level security;
 create policy cm_select on public.clinic_members for select to authenticated using(user_id=auth.uid() or clinic_id in(select clinic_id from public.get_my_clinic_ids()));
 alter table public.patient_clinic enable row level security;
 create policy pc_select on public.patient_clinic for select to authenticated using(exists(select 1 from public.clinic_members cm where cm.clinic_id=patient_clinic.clinic_id and cm.user_id=auth.uid() and cm.is_active));
 insert into auth.users values('${id(1)}'),('${id(2)}'),('${id(3)}'),('${id(4)}'),('${id(5)}');
 insert into profiles values('${id(1)}','Ana Teste'),('${id(2)}','Bruno Teste'),('${id(3)}','João Teste'),('${id(4)}','Inativo');
 insert into clinics values('${id(11)}'),('${id(12)}');
 insert into patients values('${id(21)}'),('${id(22)}'),('${id(23)}');
 insert into clinic_members(clinic_id,user_id,is_active,role) values('${id(11)}','${id(1)}',true,'medico'),('${id(12)}','${id(2)}',true,'medico'),('${id(11)}','${id(3)}',true,'super_admin'),('${id(12)}','${id(3)}',true,'super_admin'),('${id(11)}','${id(4)}',false,'medico');
 insert into patient_clinic values('${id(11)}','${id(21)}',true),('${id(12)}','${id(22)}',true),('${id(11)}','${id(23)}',false);
 `);
 const migration = fs.readdirSync(path.join(__dirname,'../supabase/migrations')).find(n=>n.endsWith('_agenda_clinic_messages.sql'));
 await db.exec(fs.readFileSync(path.join(__dirname,'../supabase/migrations',migration),'utf8'));
 async function asUser(n,role='authenticated') { await db.exec(`reset role; set request.jwt.claim.sub='${n?id(n):''}'; set role ${role}`); }
 async function denied(sql) { let rejected=false; try{await db.exec(sql)}catch{rejected=true} assert(rejected,`Expected rejection: ${sql}`);checks++; }
 async function count(n) {const r=await db.query('select count(*)::int as n from agenda_messages');assert.equal(r.rows[0].n,n);checks++;}
 const insert=(clinic,recipient,patient,body='Teste')=>`insert into agenda_messages(clinic_id,recipient_id,patient_id,body,is_task) values(${clinic?`'${id(clinic)}'`:'null'},'${id(recipient)}',${patient?`'${id(patient)}'`:'null'},'${body}',true)`;
 await db.exec(`update clinic_members set role='administrativo' where user_id in ('${id(1)}','${id(2)}');
 insert into clinic_members(clinic_id,user_id,role) values('${id(11)}','${id(2)}','administrativo'),('${id(11)}','${id(5)}','fisioterapeuta');`);
 for(const suffix of ['_agenda_message_replies.sql','_agenda_message_routes.sql']){
   const dir=path.join(__dirname,'../supabase/migrations');
   await db.exec(fs.readFileSync(path.join(dir,fs.readdirSync(dir).find(f=>f.endsWith(suffix))),'utf8'));
 }
 const destinations=async n=>(await db.query(`select user_id from agenda_message_members('${id(n)}')`)).rows.map(x=>x.user_id).sort();
 await asUser(1);
 assert.deepEqual(await destinations(11),[id(3),id(5)]);
 await denied(insert(11,2,21));await denied(insert(11,1,null));await denied(insert(11,4,null));await denied(insert(12,3,22));await denied(insert(11,5,22));
 await db.exec(insert(11,3,21));await count(1);
 await asUser(2);await count(0);
 await db.exec("update agenda_messages set status='resolved'");
 await asUser(5);await count(0);assert.deepEqual(await destinations(11),[id(1),id(2),id(3)]);
 await asUser(3);assert.deepEqual(await destinations(11),[id(1),id(2),id(5)]);
 await denied(insert(12,5,null));await denied(insert(12,1,null));
 const reply=`insert into agenda_messages(clinic_id,recipient_id,patient_id,body,reply_to) select clinic_id,author_id,patient_id,'Resposta',id from agenda_messages where status='pending'`;
 await db.exec(reply);await count(2);
 await asUser(1);await db.exec(reply);await count(3);
 await asUser(2);await count(0);await db.exec(insert(12,3,null));
 await asUser(1);await db.exec(insert(11,5,21));
 await asUser(5);await count(1);await db.exec(reply);await db.exec(insert(11,3,null));
 await asUser(3);await db.exec(insert(11,5,null));
 await db.exec(`reset role;update clinic_members set is_active=false where user_id='${id(5)}'`);
 await asUser(1);await denied(insert(11,5,null));
 await asUser(5);await count(0);await denied(insert(11,1,null));
 console.log('Rotas, respostas e isolamento OK');await db.close();
})().catch(err=>{console.error(err.message);process.exit(1)});
