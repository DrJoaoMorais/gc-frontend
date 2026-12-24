const maxBytes = 8 * 1024 * 1024;
const extensions = new Map([
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
  ['image/heic', 'heic'],
  ['image/heif', 'heif'],
]);
const allowedOrigins = new Set(['https://gc.joaomorais.pt', 'http://127.0.0.1:8766']);

async function readFile(body) {
  const reader = body.getReader();
  const chunks = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return new Blob(chunks);
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
}

export function createHandler({ env, fetchImpl = fetch }) {
  return async request => {
    const origin = request.headers.get('origin') || '';
    const allowed = allowedOrigins.has(origin);
    const headers = {
      'Access-Control-Allow-Origin': allowed ? origin : 'https://gc.joaomorais.pt',
      'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type, x-gc-device-secret, x-gc-diary-token',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Cache-Control': 'no-store',
      Vary: 'Origin',
    };
    const reply = (data, status) => Response.json(data, { status, headers });

    if (origin && !allowed) return reply({ error: 'Origem não permitida.' }, 403);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (request.method !== 'POST') return reply({ error: 'Método não permitido.' }, 405);

    const token = request.headers.get('x-gc-diary-token') || '';
    const device = request.headers.get('x-gc-device-secret');
    const mime = request.headers.get('content-type') || '';
    const extension = extensions.get(mime);
    if (!/^[a-zA-Z0-9_-]{8,512}$/.test(token)) return reply({ error: 'Ligação inválida.' }, 403);
    if (!extension || !request.body) return reply({ error: 'Imagem inválida.' }, 400);
    if (Number(request.headers.get('content-length')) > maxBytes) return reply({ error: 'Imagem demasiado grande.' }, 413);

    const url = env('SUPABASE_URL');
    const anon = env('SUPABASE_ANON_KEY');
    const service = env('SUPABASE_SERVICE_ROLE_KEY');
    if (!url || !anon || !service) return reply({ error: 'Serviço indisponível.' }, 503);

    try {
      const image = await readFile(request.body);
      if (!image) return reply({ error: 'Imagem demasiado grande.' }, 413);
      if (!image.size) return reply({ error: 'Imagem vazia.' }, 400);

      const authHeaders = { apikey: anon, Authorization: 'Bearer ' + anon, 'Content-Type': 'application/json' };
      if (device) authHeaders['x-gc-device-secret'] = device;
      const check = await fetchImpl(url + '/rest/v1/rpc/gc_authorize_diary_photo_upload', {
        method: 'POST', headers: authHeaders, body: JSON.stringify({ p_token: token }),
        signal: AbortSignal.timeout(10000),
      });
      if (check.status === 401 || check.status === 403 || (check.ok && await check.json() !== true)) {
        return reply({ error: 'Acesso ao diário indisponível neste navegador.' }, 403);
      }
      if (!check.ok) return reply({ error: 'Não foi possível verificar o acesso ao diário.' }, 502);

      const path = token + '/' + crypto.randomUUID() + '.' + extension;
      const stored = await fetchImpl(url + '/storage/v1/object/patient-diary/' + path, {
        method: 'POST',
        headers: { apikey: service, Authorization: 'Bearer ' + service, 'Content-Type': mime, 'x-upsert': 'false' },
        body: image,
        signal: AbortSignal.timeout(20000),
      });
      if (!stored.ok) return reply({ error: 'Não foi possível guardar a foto.' }, 502);
      return reply({ path }, 200);
    } catch {
      return reply({ error: 'Não foi possível guardar a foto.' }, 502);
    }
  };
}
