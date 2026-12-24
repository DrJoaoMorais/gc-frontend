import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, before, test } from 'node:test';

const { PGlite } = await import(process.env.PGLITE_PATH || '@electric-sql/pglite');
const db = new PGlite();
const clinic = '00000000-0000-4000-8000-000000000101';
const otherClinic = '00000000-0000-4000-8000-000000000102';
const inactiveClinic = '00000000-0000-4000-8000-000000000103';
const patient = '00000000-0000-4000-8000-000000000201';
const otherPatient = '00000000-0000-4000-8000-000000000202';
const inactivePatient = '00000000-0000-4000-8000-000000000203';
const physician = '00000000-0000-4000-8000-000000000301';
const secretary = '00000000-0000-4000-8000-000000000302';
const formerStaff = '00000000-0000-4000-8000-000000000303';
const otherStaff = '00000000-0000-4000-8000-000000000304';
const globalAdmin = '00000000-0000-4000-8000-000000000305';
const therapist = '00000000-0000-4000-8000-000000000306';
const valid = '00000000-0000-4000-8000-000000000401';
const invalid = '00000000-0000-4000-8000-000000000402';
const historical = '00000000-0000-4000-8000-000000000403';
const expired = '00000000-0000-4000-8000-000000000404';

const migration = new URL('../supabase/migrations/20261224132307_require_consultation_mfa_and_validate_consent_scope.sql', import.meta.url);

// Definitions captured from the permission audit, with no row data.
const currentConsentFunctions = String.raw`
CREATE OR REPLACE FUNCTION public.consent_get_context(p_token text)
 RETURNS TABLE(status text, id uuid, document_type text, document_data jsonb, signed_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_row consent_tokens;
begin
  select * into v_row from consent_tokens where token = p_token;

  if not found then
    return query select 'invalid'::text, null::uuid, null::text, null::jsonb, null::timestamptz;
    return;
  end if;

  if v_row.status = 'signed' or v_row.status = 'paper_signed' then
    return query select v_row.status::text, v_row.id, v_row.document_type::text, v_row.document_data, v_row.signed_at;
    return;
  end if;

  if v_row.status = 'expired' or v_row.expires_at <= now() then
    return query select 'expired'::text, null::uuid, null::text, null::jsonb, null::timestamptz;
    return;
  end if;

  return query select 'ok'::text, v_row.id, v_row.document_type::text, v_row.document_data, null::timestamptz;
end;
$function$;

CREATE OR REPLACE FUNCTION public.submit_consent_signature_v2(payload jsonb, p_link_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  DECLARE
    sig_id uuid;
    v_token_id uuid;
    v_status public.consent_token_status;
    v_expires_at timestamptz;
    v_signed_at timestamptz := now();
  BEGIN
    IF payload->>'pdf_upload_mode' IS DISTINCT FROM 'server-v1' THEN
      RAISE EXCEPTION 'Esta página foi atualizada. Recarregue o link antes de assinar.' USING ERRCODE='42501';
    END IF;
    IF nullif(btrim(p_link_token),'') IS NULL THEN
      RAISE EXCEPTION 'Link de consentimento inválido.' USING ERRCODE='42501';
    END IF;
    v_token_id := (payload->>'token_id')::uuid;

    SELECT status, expires_at INTO v_status, v_expires_at
      FROM public.consent_tokens WHERE id = v_token_id AND token = p_link_token FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Link de consentimento inválido.' USING ERRCODE='42501';
    END IF;
    IF v_status <> 'pending' THEN
      RAISE EXCEPTION 'Este consentimento já não está pendente (estado atual: %).', v_status;
    END IF;
    IF v_expires_at IS NULL OR v_expires_at <= now() THEN
      RAISE EXCEPTION 'Este link de consentimento expirou.';
    END IF;

    INSERT INTO public.consent_signatures (
      id, token_id, patient_name_typed,
      rgpd_health_care, rgpd_contact, rgpd_billing,
      rgpd_digital_storage, rgpd_digital_sign, rgpd_reminders,
      rgpd_communications, rgpd_research,
      joint_treated, patient_questions, technique,
      user_agent, signed_at
    ) VALUES (
      gen_random_uuid(),
      v_token_id,
      payload->>'patient_name_typed',
      (payload->>'rgpd_health_care')::boolean,
      (payload->>'rgpd_contact')::boolean,
      (payload->>'rgpd_billing')::boolean,
      (payload->>'rgpd_digital_storage')::boolean,
      (payload->>'rgpd_digital_sign')::boolean,
      (payload->>'rgpd_reminders')::boolean,
      (payload->>'rgpd_communications')::boolean,
      (payload->>'rgpd_research')::boolean,
      payload->>'joint_treated',
      payload->>'patient_questions',
      (payload->>'technique')::public.consent_technique,
      payload->>'user_agent',
      v_signed_at
    ) RETURNING id INTO sig_id;

    UPDATE public.consent_tokens
    SET status = 'signed', signed_at = v_signed_at
    WHERE id = v_token_id;

    RETURN jsonb_build_object('signature_id', sig_id, 'signed_at', v_signed_at);
  END;
  $function$;
`;

const withRole = (role, user, aal, execute) => db.transaction(async tx => {
  await tx.exec('set local role ' + role);
  await tx.query("select set_config('request.jwt.claims', $1, true)",
    [JSON.stringify({ role, sub: user, aal })]);
  return execute(tx);
});
const asStaff = (user, aal, execute) => withRole('authenticated', user, aal, execute);
const asPublic = execute => withRole('anon', undefined, undefined, execute);
const denied = error => error?.code === '42501';

before(async () => {
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    create schema gc_security;
    create schema gc_global_private;
    create function auth.jwt() returns jsonb language sql stable as $$
      select nullif(current_setting('request.jwt.claims', true), '')::jsonb
    $$;
    create function auth.uid() returns uuid language sql stable as $$
      select (auth.jwt()->>'sub')::uuid
    $$;
    grant usage on schema auth to anon, authenticated, service_role;
    create table public.clinics(id uuid primary key, is_active boolean not null);
    create table public.patient_clinic(patient_id uuid, clinic_id uuid, is_active boolean);
    create table public.clinic_members(user_id uuid, clinic_id uuid, role text, is_active boolean);
    create table gc_global_private.administrators(user_id uuid, enabled boolean);
    create function public.has_clinic_role(p_clinic uuid,p_roles text[]) returns boolean
    language sql stable security definer set search_path = '' as $$
      select exists (
        select 1 from public.clinic_members m
        where m.user_id=auth.uid() and m.clinic_id=p_clinic and m.is_active and m.role=any(p_roles)
      ) or (
        'super_admin'=any(p_roles) and auth.jwt()->>'aal'='aal2'
        and exists(select 1 from gc_global_private.administrators a where a.user_id=auth.uid() and a.enabled)
        and exists(select 1 from public.clinics c where c.id=p_clinic and c.is_active)
      )
    $$;
    grant select on public.patient_clinic,public.clinics to authenticated;
    alter table public.patient_clinic enable row level security;
    create policy memberships_read on public.patient_clinic for select to authenticated using (
      public.has_clinic_role(clinic_id,array['super_admin','admin','medico','administrativo','fisioterapeuta'])
    );
    create table public.consultations (id integer primary key, clinic_id uuid, note text);
    alter table public.consultations enable row level security;
    grant select,insert,update,delete on public.consultations to authenticated, service_role;
    create policy consultation_read on public.consultations for select to authenticated
      using (public.has_clinic_role(clinic_id, array['super_admin','admin','medico','fisioterapeuta']));
    create policy consultation_write on public.consultations for all to authenticated
      using (public.has_clinic_role(clinic_id, array['super_admin','admin','medico']));
    create view public.patient_feed with (security_invoker=true) as select * from public.consultations;
    grant select on public.patient_feed to authenticated;
    create type public.consent_token_status as enum ('pending','signed','paper_signed','expired');
    create type public.consent_technique as enum ('synthetic');
    create table public.consent_tokens (
      id uuid primary key default gen_random_uuid(), created_by uuid, clinic_id uuid, patient_id uuid,
      token text unique, document_type text default 'rgpd', document_data jsonb default '{}',
      status public.consent_token_status default 'pending',
      expires_at timestamptz default now() + interval '1 day', signed_at timestamptz
    );
    alter table public.consent_tokens enable row level security;
    grant select,insert,update on public.consent_tokens to authenticated, anon;
    create policy "Medico insere tokens" on public.consent_tokens for insert
      with check (created_by = auth.uid());
    create policy "Medico actualiza os seus tokens" on public.consent_tokens for update
      using (created_by = auth.uid());
    create policy "Medico ve os seus tokens" on public.consent_tokens for select
      using (created_by = auth.uid());
    create table public.consent_signatures (
      id uuid primary key, token_id uuid references public.consent_tokens,
      patient_name_typed text, rgpd_health_care boolean, rgpd_contact boolean,
      rgpd_billing boolean, rgpd_digital_storage boolean, rgpd_digital_sign boolean,
      rgpd_reminders boolean, rgpd_communications boolean, rgpd_research boolean,
      joint_treated text, patient_questions text, technique public.consent_technique,
      user_agent text, signed_at timestamptz
    );
  `);
  await db.exec(currentConsentFunctions);
  await db.query('insert into public.clinics values ($1,true),($2,true),($3,false)', [clinic, otherClinic, inactiveClinic]);
  await db.query('insert into public.patient_clinic values ($1,$2,true),($3,$4,true),($5,$2,false),($1,$6,true)',
    [patient, clinic, otherPatient, otherClinic, inactivePatient, inactiveClinic]);
  await db.query(`insert into public.clinic_members values
    ($1,$2,'medico',true),($3,$2,'administrativo',true),($4,$2,'medico',false),
    ($5,$6,'medico',true),($1,$7,'medico',true),($8,$2,'fisioterapeuta',true)`,
    [physician, clinic, secretary, formerStaff, otherStaff, otherClinic, inactiveClinic, therapist]);
  await db.query('insert into gc_global_private.administrators values ($1,true)', [globalAdmin]);
  await db.query("insert into public.consultations values (1,$1,'fictício'),(2,$2,'fictício')", [clinic, otherClinic]);
  await db.query(`insert into public.consent_tokens (id,created_by,clinic_id,patient_id,token,status,expires_at) values
    ($1,$5,$6,$7,'ficticio-valido','pending',now()+interval '1 day'),
    ($2,$5,$8,$9,'ficticio-invalido','pending',now()+interval '1 day'),
    ($3,$5,$8,$9,'ficticio-historico','signed',now()-interval '1 day'),
    ($4,$5,$6,$7,'ficticio-expirado','pending',now()-interval '1 day')`,
    [valid, invalid, historical, expired, physician, clinic, patient, otherClinic, otherPatient]);

  // Legitimate controls on the baseline, before applying the migration.
  assert.equal((await asStaff(physician,'aal2',tx => tx.query('select id from public.consultations'))).rows.length,1);
  assert.equal((await asPublic(tx => tx.query("select status from public.consent_get_context('ficticio-valido')"))).rows[0].status,'ok');
  await db.exec(await readFile(migration, 'utf8'));
});
after(() => db.close());

for (const aal of [undefined, 'aal1']) {
  test('consultations and their view require the second factor (' + (aal || 'missing claim') + ')', async () => {
    await asStaff(physician,aal,async tx => {
      assert.deepEqual((await tx.query('select id from public.consultations')).rows,[]);
      assert.deepEqual((await tx.query('select id from public.patient_feed')).rows,[]);
      assert.equal((await tx.query("update public.consultations set note='sintético' where id=1")).affectedRows,0);
      assert.equal((await tx.query('delete from public.consultations where id=1')).affectedRows,0);
    });
    await assert.rejects(asStaff(physician,aal,tx => tx.query('insert into public.consultations values (3,$1,null)',[clinic])),denied);
  });
}

test('AAL2 permits matching staff without widening clinic access', async () => {
  await asStaff(physician,'aal2',async tx => {
    assert.deepEqual((await tx.query('select id from public.patient_feed')).rows,[{id:1}]);
    assert.equal((await tx.query("update public.consultations set note='sintético' where id=1")).affectedRows,1);
    assert.equal((await tx.query('delete from public.consultations where id=2')).affectedRows,0);
    await tx.query('insert into public.consultations values (3,$1,null)',[clinic]);
    assert.equal((await tx.query('delete from public.consultations where id=3')).affectedRows,1);
  });
});

test('trusted server reads retain their existing privileges', async () => {
  const { rows } = await withRole('service_role',undefined,undefined,tx => tx.query('select id from public.consultations order by id'));
  assert.deepEqual(rows,[{id:1},{id:2}]);
});

const issue = (tx, actor, targetClinic, targetPatient, tag) => tx.query(
  'insert into public.consent_tokens (created_by,clinic_id,patient_id,token) values ($1,$2,$3,$4) returning id',
  [actor,targetClinic,targetPatient,tag],
);

for (const actor of [physician, secretary, globalAdmin]) {
  test('authorized staff can issue links in scope ' + actor.slice(-3), async () => {
    const { rows } = await asStaff(actor,'aal2',tx => issue(tx,actor,clinic,patient,'ficticio-emissao-'+actor));
    assert.equal(rows.length,1);
  });
}

for (const [label,actor,issuer,targetClinic,targetPatient] of [
  ['unrelated clinic',physician,physician,otherClinic,otherPatient],
  ['unrelated patient',physician,physician,clinic,otherPatient],
  ['inactive patient affiliation',physician,physician,clinic,inactivePatient],
  ['inactive clinic',physician,physician,inactiveClinic,patient],
  ['inactive staff',formerStaff,formerStaff,clinic,patient],
  ['disallowed role',therapist,therapist,clinic,patient],
  ['different issuer',physician,secretary,clinic,patient],
]) {
  test('consent issue rejects ' + label, async () => {
    await assert.rejects(asStaff(actor,'aal2',tx => issue(tx,issuer,targetClinic,targetPatient,'ficticio-recusado')),denied);
  });
}

test('token updates check the old and new clinic and patient scope', async () => {
  await asStaff(physician,'aal2',async tx => {
    assert.equal((await tx.query("update public.consent_tokens set document_data='{}' where id=$1",[valid])).affectedRows,1);
    assert.equal((await tx.query("update public.consent_tokens set document_data='{}' where id=$1",[invalid])).affectedRows,0);
  });
  await assert.rejects(asStaff(physician,'aal2',tx => tx.query('update public.consent_tokens set patient_id=$1 where id=$2',[otherPatient,valid])),denied);
  await assert.rejects(asStaff(physician,'aal2',tx => tx.query('update public.consent_tokens set clinic_id=$1,patient_id=$2 where id=$3',[otherClinic,otherPatient,valid])),denied);
});

test('public context rejects an out-of-scope pending link and preserves signed history and expiry', async () => {
  for (const [token,status] of [['ficticio-invalido','invalid'],['ficticio-historico','signed'],['ficticio-expirado','expired'],['ficticio-valido','ok']]) {
    const { rows } = await asPublic(tx => tx.query('select status from public.consent_get_context($1)',[token]));
    assert.equal(rows[0].status,status);
  }
});

const sign = (tx,id,token) => tx.query('select public.submit_consent_signature_v2($1,$2) as signature',
  [{ token_id:id, pdf_upload_mode:'server-v1', patient_name_typed:'Nome inteiramente fictício' },token],
);

test('public signature refuses an out-of-scope historical pending link', async () => {
  await assert.rejects(asPublic(tx => sign(tx,invalid,'ficticio-invalido')),denied);
  assert.equal((await db.query('select count(*)::int as n from public.consent_signatures')).rows[0].n,0);
});

test('public signature accepts a valid link without requiring clinical authentication', async () => {
  const { rows } = await asPublic(tx => sign(tx,valid,'ficticio-valido'));
  assert.ok(rows[0].signature.signature_id);
  const state = await asPublic(tx => tx.query("select status from public.consent_get_context('ficticio-valido')"));
  assert.equal(state.rows[0].status,'signed');
});
