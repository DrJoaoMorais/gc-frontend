import { renderArchiveHtml } from './archive-document.js';
const MAX_PDF = 10 * 1024 * 1024;
const MAX_REQUEST = MAX_PDF + 32 * 1024;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function limitedBody(req) {
  if (Number(req.headers.get('content-length') || 0) > MAX_REQUEST) throw new Error('too-large');
  if (!req.body) throw new Error('invalid-body');
  const reader = req.body.getReader(); const chunks = []; let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read(); if (done) break;
      size += value.byteLength;
      if (size > MAX_REQUEST) { await reader.cancel(); throw new Error('too-large'); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const body = new Uint8Array(size); let offset = 0;
  for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.byteLength; }
  return body;
}

export function createHandler({ env, fetchImpl = fetch }) {
  return async req => {
    const origin = req.headers.get('origin') || '';
    const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': 'https://gc.joaomorais.pt', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS', Vary: 'Origin' };
    const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers });
    if (origin && origin !== 'https://gc.joaomorais.pt') return reply({ error: 'Origem não permitida.' }, 403);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (req.method !== 'POST') return reply({ error: 'Método não permitido.' }, 405);
    const url = env('SUPABASE_URL'), key = env('SUPABASE_SERVICE_ROLE_KEY');
    if (!url || !key) return reply({ error: 'Serviço indisponível.' }, 503);
    if (!(req.headers.get('content-type') || '').startsWith('multipart/form-data;')) return reply({ error: 'Pedido inválido.' }, 400);
    try {
      const bytes = await limitedBody(req);
      const form = await new Response(bytes, { headers: { 'content-type': req.headers.get('content-type') } }).formData();
      const token = form.get('token'), signatureId = form.get('signature_id'), file = form.get('file');
      if (typeof token !== 'string' || !token.trim() || token.length > 512 || typeof signatureId !== 'string' || !UUID.test(signatureId)) return reply({ error: 'Link de consentimento inválido.' }, 403);
      if (form.get('archive_mode') === 'server-v2') {
        // The browser provides only the original link and signature reference. The server
        // reads the captured evidence, renders it, and archives it without returning the image.
        const auth = { apikey:key, Authorization:`Bearer ${key}` };
        const rpc = (name, body) => fetchImpl(`${url}/rest/v1/rpc/${name}`, {
          method:'POST', headers:{...auth,'Content-Type':'application/json'},
          body:JSON.stringify(body), signal:AbortSignal.timeout(10000)
        });
        const context=await rpc('gc_consent_archive_context',{p_sig_id:signatureId,p_link_token:token});
        if(!context.ok) return reply({error:'Não foi possível confirmar o consentimento.'},403);
        const evidence=await context.json();
        if(evidence?.archived===true) return reply({ok:true});
        if(!evidence || evidence.signature_id!==signatureId || !UUID.test(evidence.token_id)) return reply({error:'Consentimento inválido ou expirado.'},403);
        const path=`consents/${evidence.token_id}/signed_${signatureId}.pdf`;
        const html=renderArchiveHtml(evidence);
        const pdfResponse=await fetchImpl('https://gc-pdf-proxy.dr-joao-morais.workers.dev/pdf',{
          method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({html,consentToken:token,consentId:evidence.token_id}),signal:AbortSignal.timeout(45000)
        });
        if(!pdfResponse.ok || !pdfResponse.headers.get('content-type')?.includes('application/pdf')) return reply({error:'Não foi possível gerar o PDF. Tente novamente.'},502);
        const pdf=await pdfResponse.blob();
        if(pdf.size<5 || pdf.size>MAX_PDF || new TextDecoder().decode(await pdf.slice(0,5).arrayBuffer())!=='%PDF-') return reply({error:'PDF inválido.'},502);
        const uploaded=await fetchImpl(`${url}/storage/v1/object/documents/${path}`,{
          method:'POST',headers:{...auth,'Content-Type':'application/pdf','x-upsert':'false','Cache-Control':'no-store'},
          body:pdf,signal:AbortSignal.timeout(30000)
        });
        if(!uploaded.ok){
          const detail=await uploaded.json().catch(()=>({}));
          if(uploaded.status!==409 && String(detail.statusCode)!=='409' && detail.error!=='Duplicate') return reply({error:'Não foi possível guardar o PDF. Tente novamente.'},502);
        }
        const linked=await rpc('gc_finalize_consent_archive',{p_sig_id:signatureId,p_link_token:token,p_pdf_path:path});
        if(!linked.ok) return reply({error:'O PDF ainda não foi associado. Tente novamente.'},409);
        return reply({ok:true});
      }
      if (!file || typeof file.arrayBuffer !== 'function' || file.type !== 'application/pdf' || file.size < 5 || file.size > MAX_PDF) return reply({ error: 'PDF inválido ou superior a 10 MB.' }, 400);
      const signature = new TextDecoder().decode(await file.slice(0, 5).arrayBuffer());
      if (signature !== '%PDF-') return reply({ error: 'PDF inválido.' }, 400);
      const auth = { apikey: key, Authorization: `Bearer ${key}` };
      const context = await fetchImpl(`${url}/rest/v1/rpc/consent_pdf_upload_context`, { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_sig_id: signatureId, p_link_token: token }), signal: AbortSignal.timeout(10000) });
      if (!context.ok) return reply({ error: 'Link de consentimento inválido ou expirado.' }, 403);
      const path = await context.json();
      if (typeof path !== 'string' || !new RegExp(`^consents/[0-9a-f-]{36}/signed_${signatureId}\\.pdf$`, 'i').test(path)) return reply({ error: 'Link de consentimento inválido ou expirado.' }, 403);
      const upload = await fetchImpl(`${url}/storage/v1/object/documents/${path}`, { method: 'POST', headers: { ...auth, 'Content-Type': 'application/pdf', 'x-upsert': 'false', 'Cache-Control': 'no-store' }, body: file, signal: AbortSignal.timeout(30000) });
      // A retry may encounter the immutable object created by the first attempt.
      if (!upload.ok) {
        const detail = await upload.json().catch(() => ({}));
        if (upload.status !== 409 && String(detail.statusCode) !== '409' && detail.error !== 'Duplicate') return reply({ error: 'Não foi possível guardar o PDF.' }, 502);
      }
      const linked = await fetchImpl(`${url}/rest/v1/rpc/update_consent_pdf_v2`, { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_sig_id: signatureId, p_link_token: token, p_pdf_path: path }), signal: AbortSignal.timeout(10000) });
      if (!linked.ok) return reply({ error: 'Não foi possível associar o PDF. Contacte a clínica.' }, 409);
      return reply({ ok: true });
    } catch (error) {
      if (error?.message === 'too-large') return reply({ error: 'PDF superior a 10 MB.' }, 413);
      // Never log the request, consent link, document bytes or upstream responses.
      return reply({ error: 'Não foi possível guardar o PDF.' }, 502);
    }
  };
}
