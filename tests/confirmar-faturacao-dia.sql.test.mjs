import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';

const {PGlite} = await import(process.env.PGLITE_PATH || '@electric-sql/pglite');
const db = new PGlite();
const clinic = '00000000-0000-0000-0000-000000000001';
const row = '00000000-0000-0000-0000-000000000002';
const other = '00000000-0000-0000-0000-000000000003';
const date = '2026-11-03';
const version = '2026-11-03T11:00:00Z';
try {
  await db.exec(`
    create role anon; create role authenticated; create schema auth;
    create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('test.uid',true),'')::uuid $$;
    create table clinics(id uuid, slug text, is_active boolean);
    create table clinic_members(clinic_id uuid,user_id uuid,is_active boolean,role text);
    create table entidades_financeiras(id uuid,clinic_id uuid,tipo text);
    create table appointments(id uuid,clinic_id uuid,start_at timestamptz,status text,mode text,financial_status text,patient_id uuid);
    create table registos_financeiros(id uuid,entidade_id uuid,appointment_id uuid,data date,appt_status text,
      financial_status text,patient_id uuid,tipo_acto text,updated_at timestamptz,created_at timestamptz,web_pedido_id uuid);
    create table controlo_faturacao(entidade_id uuid,granularidade text,chave text,data_referencia date,registo_financeiro_id uuid,
      estado text,enviado_contabilista_at timestamptz,recibo_emitido_at timestamptz,pago_at timestamptz,envio_id uuid,
      unique(entidade_id,granularidade,chave));
    insert into clinics values ('${clinic}','athletix',true),('${other}','joao-morais-web',true);
    insert into clinic_members values ('${clinic}','${clinic}',true,'super_admin');
    insert into entidades_financeiras values ('${clinic}','${clinic}','acto');
    insert into appointments values ('${row}','${clinic}','${date}T12:00:00Z','done','consulta','normal','${row}');
    insert into registos_financeiros values ('${row}','${clinic}','${row}','${date}','done','normal','${row}',
      'Consulta','${version}','${version}',null);
    grant usage on schema auth to authenticated;
    grant select on all tables in schema public to authenticated;
    grant update on appointments,registos_financeiros to authenticated;
    grant insert,update on controlo_faturacao to authenticated;
    select set_config('test.uid','${clinic}',false);
  `);
  await db.exec(await readFile(new URL('../supabase/migrations/20261209142000_confirmar_faturacao_dia_novo_cuidar.sql',import.meta.url),'utf8'));
  await db.exec('set role authenticated');
  const rpc = (stage, snapshot = {[row]:version}, slug = 'athletix') =>
    db.query('select public.confirmar_faturacao_dia_novo_cuidar($1,$2,$3,$4)',[slug,date,stage,snapshot]);
  await assert.rejects(rpc('sent',{},'joao-morais-web'),/Sem permissão/);
  await assert.rejects(rpc('sent',{}),/registos do dia mudaram/);
  await assert.rejects(rpc('issued'),/Confere o estado/);
  await rpc('sent');
  const first = (await db.query('select enviado_contabilista_at from controlo_faturacao')).rows[0];
  await assert.rejects(rpc('paid'),/Confere o estado/);
  for (const stage of ['issued','paid','sent']) await rpc(stage);
  const paid = (await db.query('select * from controlo_faturacao')).rows[0];
  assert.equal(paid.estado,'pago');
  assert.deepEqual(paid.enviado_contabilista_at,first.enviado_contabilista_at);
  assert.ok(paid.recibo_emitido_at && paid.pago_at);
  console.log('PASS: permissões, versão dos registos, sequência e repetição segura.');
} finally {
  await db.close();
}
