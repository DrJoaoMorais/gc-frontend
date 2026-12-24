import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

globalThis.crypto ??= webcrypto;
const handler = await readFile(new URL('../supabase/functions/diary-photo-upload/handler.js', import.meta.url), 'utf8');
const { createHandler } = await import('data:text/javascript;base64,' + Buffer.from(handler).toString('base64'));
const diary = await readFile(new URL('../diario.html', import.meta.url), 'utf8');
const paperConsent = await readFile(new URL('../modules/consentimentos.js', import.meta.url), 'utf8');
const token = 'diary_fixture_001';
const device = 'a'.repeat(64);
const origin = 'https://gc.joaomorais.pt';

function request({ headers, body = new Uint8Array([0x89, 0x50, 0x4e, 0x47]), method = 'POST' } = {}) {
  return new Request('https://edge.invalid/diary-photo-upload', {
    method, body, duplex: 'half',
    headers: {
      origin, 'content-type': 'image/png', 'x-gc-diary-token': token, 'x-gc-device-secret': device,
      authorization: 'Bearer fixture-user', ...headers,
    },
  });
}

function setup(check = Response.json(true), storage = Response.json({})) {
  const calls = [];
  const env = {
    SUPABASE_URL: 'https://supabase.invalid',
    SUPABASE_ANON_KEY: 'fixture-anonymous',
    SUPABASE_SERVICE_ROLE_KEY: 'fixture-server',
  };
  const upload = createHandler({
    env: name => env[name],
    fetchImpl: async (url, init) => {
      calls.push({ url, ...init });
      return calls.length === 1 ? check : storage;
    },
  });
  return { calls, upload };
}

test('photo upload authorizes in the database, then writes a generated private path as the server', async () => {
  const { calls, upload } = setup();
  const response = await upload(request({ headers: { 'x-supplied-path': 'ignored' } }));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const { path } = await response.json();
  assert.match(path, /^diary_fixture_001\/[a-f0-9-]{36}\.png$/);
  assert.equal(calls[0].url, 'https://supabase.invalid/rest/v1/rpc/gc_authorize_diary_photo_upload');
  assert.equal(calls[0].headers.Authorization, 'Bearer fixture-anonymous');
  assert.equal(calls[0].headers['x-gc-device-secret'], device);
  assert.deepEqual(JSON.parse(calls[0].body), { p_token: token });
  assert.equal(calls[1].url, 'https://supabase.invalid/storage/v1/object/patient-diary/' + path);
  assert.equal(calls[1].headers.Authorization, 'Bearer fixture-server');
  assert.equal(calls[1].headers['x-gc-device-secret'], undefined);
  assert.equal(calls[1].headers['x-upsert'], 'false');
  assert.deepEqual([...new Uint8Array(await calls[1].body.arrayBuffer())], [0x89, 0x50, 0x4e, 0x47]);
});

test('authorization refusal or unavailability never reaches photo storage', async () => {
  for (const [result, status] of [
    [Response.json(false), 403],
    [new Response(null, { status: 403 }), 403],
    [new Response(null, { status: 503 }), 502],
  ]) {
    const { upload, calls } = setup(result);
    const response = await upload(request());
    assert.equal(response.status, status);
    assert.equal(calls.length, 1);
    assert.equal((await response.json()).path, undefined);
  }
});

test('invalid request origin, token, image type and empty body do not enter the upload flow', async () => {
  const { calls, upload } = setup();
  assert.equal((await upload(request({ headers: { origin: 'https://other.invalid' } }))).status, 403);
  assert.equal((await upload(request({ headers: { 'x-gc-diary-token': '' } }))).status, 403);
  assert.equal((await upload(request({ headers: { 'content-type': 'text/html' } }))).status, 400);
  assert.equal((await upload(request({ body: new Uint8Array() }))).status, 400);
  assert.deepEqual(calls, []);
});

test('the 8 MiB limit is enforced with and without a declared length', async () => {
  const { calls, upload } = setup();
  const maxBytes = 8 * 1024 * 1024;
  assert.equal((await upload(request({ headers: { 'content-length': String(maxBytes + 1) } }))).status, 413);
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(maxBytes));
      controller.enqueue(new Uint8Array(1));
      controller.close();
    },
  });
  assert.equal((await upload(request({ body: stream }))).status, 413);
  assert.deepEqual(calls, []);
});

test('browser preflight allows the device header and storage failure returns no path', async () => {
  const { upload, calls } = setup(Response.json(true), new Response(null, { status: 503 }));
  const preflight = await upload(request({ method: 'OPTIONS', body: null }));
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), origin);
  assert.match(preflight.headers.get('access-control-allow-headers'), /x-gc-device-secret/);
  const response = await upload(request());
  assert.equal(response.status, 502);
  assert.equal((await response.json()).path, undefined);
  assert.equal(calls.length, 2);
});

test('the diary client uses the protected route and retries only photos without a stored path', async () => {
  const photos = [{ type: 'image/png' }, { type: 'image/webp' }];
  const uploads = [];
  const invoke = async (route, options) => {
    uploads.push({ route, options });
    if (uploads.length === 2) return { error: new Error('test response') };
    return { data: { path: token + '/' + uploads.length } };
  };
  const start = diary.indexOf('  const uploadedDiaryPhotos');
  const end = diary.indexOf('  // grelha semanal', start);
  const uploadFotos = runInNewContext(diary.slice(start, end) + '\nuploadFotos', {
    token, window: { sb: { functions: { invoke } } },
  });
  await assert.rejects(uploadFotos(photos), /Falha ao carregar foto/);
  assert.deepEqual(Array.from(await uploadFotos(photos)), [token + '/1', token + '/3']);
  assert.deepEqual(uploads.map(call => call.options.body), [photos[0], photos[1], photos[1]]);
  for (const { route, options } of uploads) {
    assert.equal(route, 'diary-photo-upload');
    assert.equal(options.headers['x-gc-diary-token'], token);
    assert.equal(options.headers['Content-Type'], options.body.type);
  }
  assert.doesNotMatch(diary, /\.from\('patient-diary'\)\.upload\(/);
});

test('paper consent invokes document storage with the clinic in the object path', () => {
  const start = paperConsent.indexOf('const storagePath =');
  const end = paperConsent.indexOf(';', start);
  const path = runInNewContext(paperConsent.slice(start, end) + '; storagePath', {
    clinicId: 'fixture-clinic', p: { id: 'fixture-patient' }, type: 'paper', ts: 0,
  });
  assert.equal(path, 'clinic_fixture-clinic/patient_fixture-patient/consents/paper_0.pdf');
  assert.match(paperConsent.slice(end), /\.from\(DOC_BUCKET\)\s*\.upload\(storagePath,/);
});
