import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, before, test } from 'node:test';

const { PGlite } = await import(process.env.PGLITE_PATH || '@electric-sql/pglite');
const db = new PGlite();
const clinic = '00000000-0000-4000-8000-000000000101';
const otherClinic = '00000000-0000-4000-8000-000000000102';
const linked = '00000000-0000-4000-8000-000000000201';
const inactive = '00000000-0000-4000-8000-000000000202';
const blocked = '00000000-0000-4000-8000-000000000203';
const old = '00000000-0000-4000-8000-000000000204';
const rx = '00000000-0000-4000-8000-000000000301';
const standalone = '00000000-0000-4000-8000-000000000302';
const key = 'f'.repeat(64);
const denied = error => error?.code === '42501';
const migration = name => readFile(new URL('../supabase/migrations/' + name, import.meta.url), 'utf8');

function as(role, run, options = {}) {
  return db.transaction(async tx => {
    await tx.exec('set local role ' + role);
    await tx.query(`select set_config('request.jwt.claims', $1, true),
      set_config('request.headers', $2, true)`, [
      JSON.stringify({ role, clinic: options.clinic }),
      JSON.stringify({ 'x-gc-device-secret': options.device }),
    ]);
    return run(tx);
  });
}

const history = (tx, token) => tx.query('select * from public.get_workout_logs($1)', [token]);
const authPhoto = async (tx, token) => (await tx.query(
  'select public.gc_authorize_diary_photo_upload($1) as allowed', [token],
)).rows[0].allowed;
const upload = (tx, bucket, path) => tx.query(
  'insert into storage.objects (bucket_id, name) values ($1, $2)', [bucket, path],
);
const pathIn = (id, name) => 'clinic_' + id + '/patient_fixture/' + name;

before(async () => {
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    create schema extensions;
    create schema gc_security;
    create schema storage;
    grant usage on schema auth, storage to anon, authenticated, service_role;
    grant usage on schema gc_security to authenticated;
    create function extensions.digest(text, text) returns bytea language sql immutable as $$
      select sha256(convert_to($1, 'UTF8'))
    $$;
    create function auth.role() returns text language sql stable as $$
      select nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'role'
    $$;
    create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
    create function public.has_clinic_role(uuid, text[]) returns boolean language sql stable as $$ select false $$;
    create function public.get_my_clinic_ids() returns table(clinic_id uuid) language sql stable as $$
      select (nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'clinic')::uuid
    $$;
    create table public.patient_portal_links (
      id uuid, patient_id uuid, created_clinic_id uuid, token text, created_at timestamptz,
      revoked_at timestamptz, access_expires_at timestamptz, access_modules jsonb, device_key_hash text
    );
    create table public.wo_prescriptions (
      id uuid, token text, status text, expires_at timestamptz, portal_link_id uuid, data jsonb
    );
    create table public.wo_session_prescription_snapshots (
      prescription_id uuid, session_id text, snapshot jsonb, frozen_at timestamptz
    );
    create table public.wo_session_logs (
      id uuid default gen_random_uuid(), prescription_id uuid, session_id text, logged_at timestamptz,
      rpe smallint, feel smallint, sets jsonb, note text
    );
    create table public.patient_diary_tokens (
      token text, patient_id uuid, clinic_id uuid, link_id uuid, status text, starts_at timestamptz, expires_at timestamptz
    );
    create table storage.objects (bucket_id text not null, name text not null, unique(bucket_id, name));
    alter table storage.objects enable row level security;
    grant select, insert, update on storage.objects to anon, authenticated, service_role;
    create policy fixture_staff_read on storage.objects for select to authenticated using (true);
    create policy fixture_staff_insert on storage.objects for insert to authenticated with check (true);
    create policy fixture_staff_update on storage.objects for update to authenticated using (true) with check (true);
    create policy fixture_unrelated_public_insert on storage.objects for insert to anon with check (true);
    create policy diary_photos_anon_insert on storage.objects for insert to anon with check (bucket_id = 'patient-diary');
    insert into public.patient_portal_links (id, created_clinic_id, revoked_at, access_expires_at, access_modules, device_key_hash)
    values
      ('${linked}', '${clinic}', null, now() + interval '1 day', '{"activity": true,"pathology": false,"diary": true}', encode(extensions.digest('${key}', 'sha256'),'hex')),
      ('${inactive}', '${clinic}', now(), now() + interval '1 day', '{}', encode(extensions.digest('${key}', 'sha256'),'hex')),
      ('${blocked}', '${clinic}', null, now() + interval '1 day', '{"activity": false,"pathology": false,"diary": false}', encode(extensions.digest('${key}', 'sha256'),'hex')),
      ('${old}', '${clinic}', null, now() - interval '1 day', '{}', encode(extensions.digest('${key}', 'sha256'),'hex'));
    insert into public.wo_prescriptions values
      ('${rx}', 'workout-linked', 'active', now() + interval '1 day', '${linked}', '{"sessions":[{"session_id":"activity"},{"session_id":"pathology","notes":"Origem: teste"}]}'),
      ('${standalone}', 'workout-standalone', 'active', now() + interval '1 day', null, '{}'),
      (gen_random_uuid(), 'workout-revoked', 'active', now() + interval '1 day', '${inactive}', '{}'),
      (gen_random_uuid(), 'workout-blocked', 'active', now() + interval '1 day', '${blocked}', '{}'),
      (gen_random_uuid(), 'workout-expired', 'active', now() - interval '1 day', null, '{}');
    insert into public.wo_session_logs (prescription_id, session_id, logged_at, rpe, sets, note)
    values
      ('${rx}', 'activity', now() - interval '1 hour', 5, '[]', 'synthetic'),
      ('${rx}', 'pathology', now(), 5, '[]', 'synthetic'),
      ('${rx}', 'frozen-activity', now(), 5, '[]', 'synthetic'),
      ('${rx}', 'frozen-pathology', now(), 5, '[]', 'synthetic'),
      ('${rx}', 'missing-session', now(), 5, '[]', 'synthetic'),
      ('${standalone}', 'retained-legacy-session', now(), 5, '[]', 'synthetic');
    insert into public.wo_session_prescription_snapshots values
      ('${rx}', 'frozen-activity', '{}', now()),
      ('${rx}', 'frozen-pathology', '{"notes":"Origem: teste"}', now()),
      ('${rx}', 'pathology', '{}', now());
    insert into public.patient_diary_tokens (token, link_id, status, starts_at, expires_at)
    values
      ('diary-linked', '${linked}', 'active', now(), now() + interval '1 day'),
      ('diary-revoked', '${inactive}', 'active', now(), now() + interval '1 day'),
      ('diary-blocked', '${blocked}', 'active', now(), now() + interval '1 day'),
      ('diary-portal-expired', '${old}', 'active', now(), now() + interval '1 day'),
      ('diary-inactive', null, 'closed', now(), now() + interval '1 day'),
      ('diary-future', null, 'active', now() + interval '1 day', now() + interval '2 days'),
      ('diary-expired', null, 'active', now() - interval '2 days', now() - interval '1 day'),
      ('diary-standalone', null, 'active', now(), now() + interval '1 day');
    insert into storage.objects values ('documents', 'consents/fixture/legacy.pdf');
  `);
  const shared = await migration('20261113111810_patient_access_unified_guard.sql');
  const current = await migration('20261224100527_require_patient_access_for_session_images.sql');
  await db.exec(shared.slice(0, shared.indexOf('create or replace function public.gc_patient_entry')));
  await db.exec(current.slice(0, current.indexOf('create or replace function public.wo_reserve_session_image')));
  await db.exec(await migration('20261224133459_enforce_workout_diary_and_document_access.sql'));
  await db.exec(await migration('20261224133432_restrict_diary_and_document_storage_writes.sql'));
});

after(() => db.close());

test('workout history accepts the bound browser, retaining only allowed current and frozen sessions', async () => {
  const { rows } = await as('anon', tx => history(tx, 'workout-linked'), { device: key });
  assert.deepEqual(rows.map(row => row.session_id), ['frozen-activity', 'activity']);
  assert.deepEqual(Object.keys(rows[0]), ['id', 'session_id', 'logged_at', 'rpe', 'feel', 'sets', 'note']);
});

test('workout history denies missing or mismatched browser credentials and unavailable portal scopes', async () => {
  await assert.rejects(as('anon', tx => history(tx, 'workout-linked')), denied);
  await assert.rejects(as('anon', tx => history(tx, 'workout-linked'), { device: 'e'.repeat(64) }), denied);
  for (const token of ['workout-revoked', 'workout-blocked']) {
    await assert.rejects(as('anon', tx => history(tx, token), { device: key }), denied);
  }
});

test('standalone workout history remains accessible while an expired plan is empty', async () => {
  const { rows } = await as('anon', tx => history(tx, 'workout-standalone'));
  assert.deepEqual(rows.map(row => row.session_id), ['retained-legacy-session']);
  assert.deepEqual((await as('anon', tx => history(tx, 'workout-expired'))).rows, []);
});

test('diary photo authorization accepts the active bound browser and active standalone links', async () => {
  assert.equal(await as('anon', tx => authPhoto(tx, 'diary-linked'), { device: key }), true);
  assert.equal(await as('anon', tx => authPhoto(tx, 'diary-standalone')), true);
});

test('diary photo authorization denies the wrong browser, blocked module, revoked and expired access', async () => {
  await assert.rejects(as('anon', tx => authPhoto(tx, 'diary-linked')), denied);
  await assert.rejects(as('anon', tx => authPhoto(tx, 'diary-linked'), { device: 'a'.repeat(64) }), denied);
  for (const token of ['diary-revoked', 'diary-blocked', 'diary-portal-expired']) {
    await assert.rejects(as('anon', tx => authPhoto(tx, token), { device: key }), denied);
  }
  for (const token of ['diary-future', 'diary-expired', 'diary-inactive', 'diary-unknown']) {
    assert.equal(await as('anon', tx => authPhoto(tx, token), { device: key }), false);
  }
  await assert.rejects(as('authenticated', tx => authPhoto(tx, 'diary-linked'), { clinic, device: key }), denied);
});

test('only the server can write to the diary bucket even with unrelated permissive policies', async () => {
  for (const role of ['anon', 'authenticated']) {
    await assert.rejects(as(role, tx => upload(tx, 'patient-diary', 'diary-linked/fixture.jpg'), { clinic }), denied);
  }
  await as('service_role', tx => upload(tx, 'patient-diary', 'diary-linked/fixture.jpg'));
  const { affectedRows } = await as('authenticated', tx => tx.query(
    "update storage.objects set name = 'renamed.jpg' where bucket_id = 'patient-diary'",
  ), { clinic });
  assert.equal(affectedRows, 0);
});

test('documents accept a clinic member’s uploads and reject unauthorized, anonymous, invalid or legacy write paths', async () => {
  await as('authenticated', tx => upload(tx, 'documents', pathIn(clinic, 'consents/paper.pdf')), { clinic });
  for (const name of [pathIn(otherClinic, 'other.pdf'), pathIn(clinic, '../unsafe.pdf'), 'consents/fixture/legacy.pdf', 'clinic_invalid/doc.pdf']) {
    await assert.rejects(as('authenticated', tx => upload(tx, 'documents', name), { clinic }), denied);
  }
  await assert.rejects(as('authenticated', tx => upload(tx, 'documents', pathIn(clinic, 'no-membership.pdf'))), denied);
  await assert.rejects(as('anon', tx => upload(tx, 'documents', pathIn(clinic, 'anon.pdf'))), denied);
});

test('document updates require an authorized source and destination, while legacy reads and server uploads still work', async () => {
  await as('service_role', tx => upload(tx, 'documents', 'consents/digital/service.pdf'));
  await as('authenticated', tx => upload(tx, 'documents', pathIn(clinic, 'original.pdf')), { clinic });
  await assert.rejects(as('authenticated', tx => tx.query(
    'update storage.objects set name = $1 where name = $2', [pathIn(otherClinic, 'moved.pdf'), pathIn(clinic, 'original.pdf')],
  ), { clinic }), denied);
  const own = await as('authenticated', tx => tx.query(
    'update storage.objects set name = $1 where name = $2', [pathIn(clinic, 'updated.pdf'), pathIn(clinic, 'original.pdf')],
  ), { clinic });
  assert.equal(own.affectedRows, 1);
  const read = await as('authenticated', tx => tx.query("select name from storage.objects where name = 'consents/fixture/legacy.pdf'"), { clinic });
  assert.deepEqual(read.rows, [{ name: 'consents/fixture/legacy.pdf' }]);
  await as('anon', tx => upload(tx, 'other-fixture', 'unrelated.txt'));
});
