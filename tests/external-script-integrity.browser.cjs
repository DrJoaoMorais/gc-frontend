const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const { createHash } = require('node:crypto');
const { join } = require('node:path');
const { after, before, test } = require('node:test');
const { chromium } = require('playwright');

const assets = process.env.GC_PUBLIC_ASSET_FIXTURES;
const editorPath = '/assets/vendor/quill/quill-2.0.3-gc.1.js';
const editorBytes = readFileSync(editorPath.slice(1));
const editorIntegrity = 'sha384-' + createHash('sha384').update(editorBytes).digest('base64');
const files = execFileSync('git', ['ls-files', '*.html', 'modules/relatorios/prp-visco.js'], { encoding: 'utf8' }).trim().split('\n');
const app = readFileSync('app.html', 'utf8');
const therapistPage = readFileSync('avaliacao-terapeuta.html', 'utf8');
const pinnedScripts = markup => [...markup.matchAll(/<script\b[^>]*\bintegrity="[^"]+"[^>]*>/g)]
  .map(([tag]) => tag + '</script>').join('');
const pdfModule = '/modules/relatorios/v2/relatorio-consulta/pdf-pages.js';
const pdfSource = readFileSync(pdfModule.slice(1), 'utf8');
let browser;

before(async () => { browser = await chromium.launch({ channel: 'chrome', headless: true }); });
after(async () => { await browser?.close(); });

test('all tracked external browser script tags pin a version and enforce integrity', () => {
  let total = 0;
  for (const file of files) {
    for (const [tag, url] of readFileSync(file, 'utf8').matchAll(/<script\b[^>]*\bsrc="(https:[^"]+)"[^>]*>/g)) {
      total++;
      assert.match(url, /(?:@|\/)\d+\.\d+\.\d+(?:\/|$)/, file);
      assert.match(tag, /\bintegrity="sha384-[A-Za-z0-9+/]{64}"/, file);
      assert.match(tag, /\bcrossorigin="anonymous"/, file);
    }
  }
  assert.ok(total > 0);
  for (const file of files) {
    const markup = readFileSync(file, 'utf8');
    assert.doesNotMatch(markup, /html2pdf|quill@1\.3\.7|dist\/quill\.js|supabase-js@2\.49\.8/, file);
    if (markup.includes(editorPath)) assert.ok(markup.includes(editorIntegrity), file);
  }
});

function assetName(url) {
  if (url.includes('supabase-js@2.121.0')) return 'supabase-pin.js';
  if (url.endsWith('pdf.worker.mjs')) return 'pdf.worker.mjs';
  if (url.endsWith('pdf.mjs')) return 'pdf.mjs';
  throw new Error('Unexpected public asset: ' + url);
}

async function fixture(t, { markup = '', tamper, location = '/', respond } = {}) {
  const page = await browser.newPage();
  t.after(() => page.close());
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === 'http://gc-integridade.test') {
      if (url.pathname === editorPath) {
        const body = tamper === 'clinical-quill' ? Buffer.concat([editorBytes, Buffer.from('\n// synthetic change')]) : editorBytes;
        return route.fulfill({ contentType: 'text/javascript', body });
      }
      if (url.pathname === pdfModule) return route.fulfill({ contentType: 'text/javascript', body: pdfSource });
      if (url.pathname.startsWith('/modules/')) {
        const contentType = url.pathname.endsWith('.js') ? 'text/javascript' : 'text/css';
        return route.fulfill({ contentType, path: url.pathname.slice(1) });
      }
      return route.fulfill({ contentType: 'text/html', body: '<!doctype html>' + markup });
    }
    if (respond && url.pathname.startsWith('/rest/v1/rpc/')) return respond(route, url);
    if (url.pathname.endsWith('quill.snow.css')) return route.fulfill({ contentType: 'text/css', path: join(assets, 'quill.snow.css') });
    if (url.protocol === 'blob:') return route.continue();

    const file = assetName(url.href);
    const bytes = readFileSync(join(assets, file));
    return route.fulfill({
      contentType: 'text/javascript',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: file === tamper ? Buffer.concat([bytes, Buffer.from('\n// synthetic change')]) : bytes,
    });
  });
  await page.goto('http://gc-integridade.test' + location);
  return page;
}

test('the actual pinned SDK and patched editor load under SRI without the unused PDF exporter', async t => {
  const page = await fixture(t, { markup: pinnedScripts(app) });
  assert.equal(await page.evaluate(() => typeof supabase.createClient), 'function');
  assert.equal(await page.evaluate(() => typeof Quill), 'function');
  assert.equal(await page.evaluate(() => typeof window.html2pdf), 'undefined');
});

test('the browser rejects a changed external script before executing it', async t => {
  const page = await fixture(t, { markup: pinnedScripts(app), tamper: 'supabase-pin.js' });
  assert.equal(await page.evaluate(() => typeof window.supabase), 'undefined');
});

test('the browser also checks the integrity of the patched editor', async t => {
  const page = await fixture(t, { markup: pinnedScripts(app), tamper: 'clinical-quill' });
  assert.equal(await page.evaluate(() => typeof window.Quill), 'undefined');
});

test('Quill exports a normal video link and formula as DOM-escaped HTML', async t => {
  const page = await fixture(t, { markup: pinnedScripts(app) + '<div id="editor"></div>' });
  const result = await page.evaluate(() => {
    const quill = new Quill('#editor');
    quill.setContents([{ insert: 'Nota clínica de teste\n', attributes: { list: 'bullet' } }]);
    const format = (name, value) => {
      const { prototype } = Quill.import('formats/' + name);
      const html = prototype.html.call({ domNode: quill.root, value: () => ({ [name]: value }) });
      return new DOMParser().parseFromString(html, 'text/html').body.firstElementChild;
    };
    const video = format('video', 'https://video.invalid/watch?part=1&title="Teste"');
    const formula = format('formula', 'a < b & c > d');
    const file = format('video', 'file:///tmp/teste');
    return {
      list: quill.getSemanticHTML(),
      video: [video.getAttribute('href'), video.textContent, video.attributes.length],
      formula: [formula.textContent, formula.children.length],
      file: [file.getAttribute('href'), file.textContent],
    };
  });
  assert.match(result.list, /<ul><li>Nota(?:&nbsp;| )clínica/);
  assert.deepEqual(result.video, [
    'https://video.invalid/watch?part=1&title=%22Teste%22', 'https://video.invalid/watch?part=1&title="Teste"', 1,
  ]);
  assert.deepEqual(result.formula, ['a < b & c > d', 0]);
  assert.deepEqual(result.file, [null, 'file:///tmp/teste']);
});

test('the PRP report edits formatted text and saves via the existing PDF service', async t => {
  const page = await fixture(t);
  const renderer = await browser.newPage();
  t.after(() => renderer.close());
  await renderer.route('**/*', route => route.abort());
  await page.exposeFunction('renderFixturePdf', async html => {
    await renderer.setContent(html);
    const pdf = await renderer.pdf({ format: 'A4' });
    assert.ok(pdf.length > 5000 && pdf.subarray(0, 5).toString() === '%PDF-');
    return [...pdf];
  });
  page.on('dialog', dialog => dialog.accept());
  await page.evaluate(async () => {
    const { openPrpViscoPanel } = await import('/modules/relatorios/prp-visco.js');
    window.__gc_escAttr = value => String(value);
    window.pdfFixture = {};
    window.__gc_renderPdfViaProxy = async html => {
      window.pdfFixture.html = html;
      return new Blob([new Uint8Array(await window.renderFixturePdf(html))], { type: 'application/pdf' });
    };
    window.__gc_uploadPdfToStorage = async ({ blob, path }) => {
      window.pdfFixture.upload = { type: blob.type, path };
      return { ok: true };
    };
    window.__gc_insertDocumentRow = async row => {
      window.pdfFixture.row = row;
      return { ok: true };
    };
    await openPrpViscoPanel({
      patient: { id: 'patient-fixture', full_name: 'Pessoa fictícia' },
      clinic: { id: 'clinic-fixture' },
    });
    await window.__gc_prpViscoPreview({
      procedimento: 'prp', infiltracoes: 1, hda: 'Linha A\nLinha B', observacoes: 'Nota com `aspas` e < 5',
    }, 'Justificação fictícia');
  });
  const editor = page.frameLocator('#gcPrpViscoModal iframe');
  await editor.locator('.ql-editor h2').waitFor();
  assert.match(await editor.locator('.ql-editor').innerText(), /Nota com `aspas` e < 5/);
  const field = editor.locator('.ql-editor');
  await field.evaluate(element => {
    const quill = Quill.find(element.parentElement);
    quill.setSelection(quill.getLength() - 1, 0);
  });
  await field.press('Enter');
  await editor.locator('.ql-bold').click();
  await page.keyboard.type('Texto editado');
  await editor.locator('#btnGuardar').click();
  await page.waitForFunction(() => window.pdfFixture.row);
  const result = await page.evaluate(() => window.pdfFixture);
  assert.ok(result.html.includes('<strong>Texto editado</strong>'), 'the edited text keeps its formatting in the PDF request');
  assert.doesNotMatch(result.html, /html2pdf/);
  assert.equal(result.upload.type, 'application/pdf');
  assert.match(result.upload.path, /^clinic_clinic-fixture\/patient_patient-fixture\/prp_visco_.*\.pdf$/);
  assert.equal(result.row.storage_path, result.upload.path);
});

test('the public therapist page opens a fictitious link and saves using the updated SDK', async t => {
  const token = 'a'.repeat(64);
  const markup = therapistPage
    .replace(/window\.SUPABASE_URL\s*=\s*"[^"]+"/, 'window.SUPABASE_URL = "https://supabase-fixture.invalid"')
    .replace(/window\.SUPABASE_ANON_KEY\s*=\s*"[^"]+"/, 'window.SUPABASE_ANON_KEY = "fixture-anon-key"');
  const calls = [];
  const page = await fixture(t, {
    markup, location: '/avaliacao-terapeuta#t=' + token,
    respond(route, url) {
      assert.equal(url.origin, 'https://supabase-fixture.invalid');
      const headers = {
        'Access-Control-Allow-Origin': 'http://gc-integridade.test',
        'Access-Control-Allow-Headers': 'apikey, authorization, x-client-info, content-type',
      };
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
      const action = url.pathname.split('/').at(-1);
      const request = route.request();
      assert.equal(request.headers().authorization, 'Bearer fixture-anon-key');
      calls.push({ action, payload: request.postDataJSON() });
      const json = action === 'therapist_scale_context' ? {
        status: 'pending', revision: 3, reference: 'Referência fictícia',
        definitions: [{ id: 'scale-fixture', title: 'Escala fictícia', fields: [] }],
      } : { revision: 3 + calls.length - 1 };
      return route.fulfill({ headers, json });
    },
  });
  await page.locator('#meta_name').fill('Terapeuta fictício');
  await page.getByRole('radio', { name: 'Fisioterapeuta' }).check();
  await page.locator('#attested').check();
  await page.getByRole('button', { name: 'Guardar e seguir' }).click();
  await page.getByRole('radio', { name: 'Não realizado' }).check();
  await page.locator('#reason').fill('Ensaio local');
  await page.getByRole('button', { name: 'Enviar avaliações' }).click();
  await page.getByRole('heading', { name: 'Avaliações enviadas ao médico. Obrigado.' }).waitFor();
  assert.deepEqual(calls.map(call => call.action), ['therapist_scale_context', 'therapist_scale_save', 'therapist_scale_save']);
  assert.ok(calls.every(call => call.payload.p_token === token));
  assert.equal(calls[1].payload.p_revision, 3);
  assert.equal(calls[2].payload.p_revision, 4);
  assert.equal(calls[2].payload.p_complete, true);
  assert.equal((await page.evaluate(() => Object.keys(localStorage))).length, 0);
});

function syntheticPdf() {
  let text = '%PDF-1.4\n';
  const offsets = [0];
  const objects = [
    '<</Type /Catalog /Pages 2 0 R>>',
    '<</Type /Pages /Count 1 /Kids [3 0 R]>>',
    '<</Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Contents 4 0 R>>',
    '<</Length 0>>\nstream\n\nendstream',
  ];
  objects.forEach((value, i) => {
    offsets.push(text.length);
    text += `${i + 1} 0 obj\n${value}\nendobj\n`;
  });
  const xref = text.length;
  text += 'xref\n0 5\n0000000000 65535 f \n';
  offsets.slice(1).forEach(n => { text += String(n).padStart(10, '0') + ' 00000 n \n'; });
  return text + 'trailer\n<</Size 5 /Root 1 0 R>>\nstartxref\n' + xref + '\n%%EOF';
}

test('PDF.js verifies both bundles and opens a synthetic PDF in the browser', async t => {
  const page = await fixture(t, { markup: '<main id="viewer"></main>' });
  const result = await page.evaluate(async ({ path, pdf }) => {
    const { countPdfPages, createPdfPages } = await import(path);
    const file = new Blob([pdf], { type: 'application/pdf' });
    const host = document.getElementById('viewer');
    return [await countPdfPages(file), await createPdfPages(host).show(file), !!host.querySelector('canvas')];
  }, { path: pdfModule, pdf: syntheticPdf() });
  assert.deepEqual(result, [1, 1, true]);
});

for (const asset of ['pdf.mjs', 'pdf.worker.mjs']) {
  test('PDF viewer rejects altered ' + asset, async t => {
    const page = await fixture(t, { tamper: asset });
    await assert.rejects(page.evaluate(async ({ path, pdf }) => {
      const { countPdfPages } = await import(path);
      return countPdfPages(new Blob([pdf]));
    }, { path: pdfModule, pdf: syntheticPdf() }), /fetch/i);
  });
}
