import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, before, beforeEach, test } from 'node:test';
import { runInNewContext } from 'node:vm';

const { PGlite } = await import(process.env.PGLITE_PATH || '@electric-sql/pglite');
const { default: ts } = await import(process.env.TYPESCRIPT_PATH || 'typescript');
const db = new PGlite();
const sql = name => readFile(new URL('../supabase/migrations/' + name, import.meta.url), 'utf8');
const patient = '10000000-0000-4000-8000-000000000001';
const link = '20000000-0000-4000-8000-000000000001';
const plan = '30000000-0000-4000-8000-000000000001';
const standalonePlan = '30000000-0000-4000-8000-000000000002';
const activity = '40000000-0000-4000-8000-000000000001';
const pathology = '40000000-0000-4000-8000-000000000002';
const secret = 'a'.repeat(64);

let handler;
let uploads;
let reservations;
let storageFailure;

function createClient(_url, _key, options = {}) {
  const headers = { ...options.global?.headers };
  return {
    rpc: async (name, args) => {
      try {
        const data = await db.transaction(async tx => {
          await tx.exec('set local role service_role');
          await tx.query(`select set_config('request.headers', $1, true)`, [JSON.stringify(headers)]);
          await tx.query(`select set_config('request.jwt.claim.role', 'service_role', true)`);
          if (name === 'wo_reserve_session_image') {
            reservations.push(headers);
            const { rows } = await tx.query(
              'select * from public.wo_reserve_session_image($1, $2, $3, $4)',
              [args.p_token, args.p_session_id, args.p_byte_size, args.p_mime_type],
            );
            return rows;
          }

          assert.ok(['wo_mark_session_image_ready', 'wo_cancel_session_image'].includes(name));
          await tx.query(`select public.${name}($1)`, [args.p_image_id]);
          return null;
        });
        return { data, error: null };
      } catch (error) {
        return { data: null, error };
      }
    },
    storage: {
      from: bucket => ({
        upload: async (path, file) => {
          uploads.push({ bucket, path, size: file.size, headers });
          return { error: storageFailure ? new Error('simulated storage error') : null };
        },
      }),
    },
  };
}

before(async () => {
  // Minimal local schema. The production migrations provide the guard and reservation logic.
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role;
    create schema auth;
    create schema extensions;
    create function auth.uid() returns uuid language sql as $$ select null::uuid $$;
    create function auth.role() returns text language sql as $$
      select nullif(current_setting('request.jwt.claim.role', true), '')
    $$;
    create function extensions.digest(text, text) returns bytea language sql immutable as $$
      select sha256(convert_to($1, 'UTF8'))
    $$;
    create function public.has_clinic_role(uuid, text[]) returns boolean language sql as $$ select false $$;
    create table public.patients(id uuid primary key);
    create table public.patient_portal_links(
      id uuid primary key, created_clinic_id uuid, revoked_at timestamptz,
      access_expires_at timestamptz, access_modules jsonb, device_key_hash text
    );
    create table public.wo_prescriptions(
      id uuid primary key, patient_id uuid references public.patients,
      token text unique, portal_link_id uuid references public.patient_portal_links,
      status text, expires_at timestamptz, data jsonb
    );
    create table public.wo_session_prescription_snapshots(
      prescription_id uuid, session_id text, snapshot jsonb, frozen_at timestamptz
    );
  `);
  const previousGuard = await sql('20261113111810_patient_access_unified_guard.sql');
  await db.exec(previousGuard.slice(0, previousGuard.indexOf('create or replace function public.gc_filter_exercise_plan')));
  await db.exec(await sql('20260812100620_add_private_session_images.sql'));
  await db.exec(await sql('20261224100527_require_patient_access_for_session_images.sql'));

  const source = await readFile(new URL('../supabase/functions/wo-session-image/index.ts', import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  runInNewContext(outputText, {
    exports: {},
    require: name => {
      if (name.includes('/http/server.ts')) return { serve: callback => { handler = callback; } };
      if (name.includes('@supabase/supabase-js')) return { createClient };
      throw new Error('Unexpected import: ' + name);
    },
    Deno: { env: { get: key => key } },
    FormData, File, Response,
    console: { error() {} },
  });
  assert.equal(typeof handler, 'function');
});

beforeEach(async () => {
  uploads = [];
  reservations = [];
  storageFailure = false;
  await db.exec('truncate public.wo_session_images, public.wo_prescriptions, public.patient_portal_links, public.patients');
  await db.query('insert into public.patients values ($1)', [patient]);
  await db.query(`insert into public.patient_portal_links
    (id, access_expires_at, access_modules, device_key_hash)
    values ($1, now() + interval '1 day', '{}', encode(extensions.digest($2, 'sha256'), 'hex'))`, [link, secret]);
  const data = { sessions: [{ session_id: activity }, { session_id: pathology, notes: 'Origem: teste sintético' }] };
  await db.query(`insert into public.wo_prescriptions values
    ($1, $3, $1::uuid::text, $4, 'active', now() + interval '1 day', $5),
    ($2, $3, $2::uuid::text, null, 'active', now() + interval '1 day', $5)`,
    [plan, standalonePlan, patient, link, data]);
});

after(() => db.close());

async function send({ device = secret, prescription = plan, session = activity } = {}) {
  const body = new FormData();
  body.set('token', prescription);
  body.set('session_id', session);
  body.set('file', new File([new Uint8Array([0])], 'synthetic.webp', { type: 'image/webp' }));
  const headers = { origin: 'https://treino.joaomorais.pt' };
  if (device !== null) headers['x-gc-device-secret'] = device;
  return handler(new Request('https://local.invalid/wo-session-image', { method: 'POST', headers, body }));
}

async function images() {
  return (await db.query('select status from public.wo_session_images')).rows;
}

test('preflight permits the existing device credential header', async () => {
  const response = await handler(new Request('https://local.invalid/wo-session-image', {
    method: 'OPTIONS', headers: { origin: 'https://treino.joaomorais.pt' },
  }));
  assert.equal(response.status, 200);
  assert.match(response.headers.get('access-control-allow-headers'), /x-gc-device-secret/);
  assert.deepEqual(reservations, []);
});

test('authorized device saves an image and only the reservation receives its credential', async () => {
  const response = await send();
  assert.equal(response.status, 200);
  assert.equal((await response.json()).ok, true);
  assert.deepEqual(reservations, [{ 'x-gc-device-secret': secret }]);
  assert.equal(uploads.length, 1);
  assert.deepEqual(uploads[0].headers, {});
  assert.deepEqual(await images(), [{ status: 'ready' }]);
});

for (const [label, change, request] of [
  ['missing device', '', { device: null }],
  ['different device', '', { device: 'b'.repeat(64) }],
  ['device reset', 'device_key_hash = null'],
  ['revoked access', 'revoked_at = now()'],
  ['expired access', "access_expires_at = now() - interval '1 day'"],
  ['disabled activity', `access_modules = '{"activity":false}'`],
  ['disabled pathology', `access_modules = '{"pathology":false}'`, { session: pathology }],
]) {
  test(`rejects ${label} before storage or reservation`, async () => {
    if (change) await db.exec('update public.patient_portal_links set ' + change);
    assert.equal((await send(request)).status, 403);
    assert.deepEqual(uploads, []);
    assert.deepEqual(await images(), []);
  });
}

test('an active standalone plan keeps its token-based upload flow', async () => {
  assert.equal((await send({ device: null, prescription: standalonePlan })).status, 200);
  assert.deepEqual(await images(), [{ status: 'ready' }]);
});

test('expired standalone plans and invalid sessions cannot upload', async () => {
  await db.query('update public.wo_prescriptions set expires_at = now() where id = $1', [standalonePlan]);
  assert.equal((await send({ device: null, prescription: standalonePlan })).status, 400);
  assert.equal((await send({ session: '40000000-0000-4000-8000-000000000099' })).status, 403);
  assert.deepEqual(uploads, []);
  assert.deepEqual(await images(), []);
});

test('three-image session quota is enforced', async () => {
  for (let attempt = 0; attempt < 3; attempt++) assert.equal((await send()).status, 200);
  assert.equal((await send()).status, 400);
  assert.equal(uploads.length, 3);
  assert.equal((await images()).length, 3);
});

test('50 MB plan quota is enforced across sessions', async () => {
  await db.query(`insert into public.wo_session_images
    (prescription_id, patient_id, session_id, storage_path, byte_size, mime_type)
    select $1, $2, gen_random_uuid(), 'synthetic/' || n, 2097152, 'image/webp'
    from generate_series(1, 25) n`, [plan, patient]);
  assert.equal((await send()).status, 400);
  assert.deepEqual(uploads, []);
  assert.equal((await images()).length, 25);
});

test('failed storage upload cancels the reservation', async () => {
  storageFailure = true;
  assert.equal((await send()).status, 500);
  assert.deepEqual(await images(), []);
  storageFailure = false;
  assert.equal((await send()).status, 200);
});

test('existing server callers retain the original privileged guard', async () => {
  await db.exec('update public.patient_portal_links set revoked_at = now()');
  await db.transaction(async tx => {
    await tx.query(`select set_config('request.jwt.claim.role', 'service_role', true)`);
    await tx.query("select public.gc_assert_content_access('exercise', $1, null, $2)", [plan, activity]);
  });
  assert.equal((await send()).status, 403);
  assert.deepEqual(await images(), []);
});

test('reservation and internal check keep their restricted permissions', async () => {
  const { rows } = await db.query(`
    select
      has_function_privilege('anon', 'public.wo_reserve_session_image(uuid,uuid,bigint,text)', 'EXECUTE') as anon_reserve,
      has_function_privilege('authenticated', 'public.wo_reserve_session_image(uuid,uuid,bigint,text)', 'EXECUTE') as user_reserve,
      has_function_privilege('service_role', 'public.wo_reserve_session_image(uuid,uuid,bigint,text)', 'EXECUTE') as server_reserve,
      has_function_privilege('service_role', 'public.gc_assert_content_access_internal(text,text,text,text,boolean)', 'EXECUTE') as server_internal
  `);
  assert.deepEqual(rows[0], { anon_reserve: false, user_reserve: false, server_reserve: true, server_internal: false });
});
