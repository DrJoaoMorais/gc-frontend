const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { after, before, test } = require('node:test');
const { chromium } = require('playwright');

const assets = process.env.GC_PUBLIC_ASSET_FIXTURES;
const files = execFileSync('git', ['ls-files', '*.html', 'modules/relatorios/prp-visco.js'], { encoding: 'utf8' }).trim().split('\n');
const scripts = ['app.html', 'avaliacao-terapeuta.html'].flatMap(file =>
  [...readFileSync(file, 'utf8').matchAll(/<script\b[^>]*\bsrc="https:[^"]+"[^>]*>/g)].map(match => match[0]));
const html = scripts.map(tag => tag + '</script>').join('');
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
  assert.ok(total >= 30);
});

function assetName(url) {
  if (url.includes('supabase-js@2.49.8')) return 'supabase-terapeuta.js';
  if (url.includes('supabase-js@2.121.0')) return 'supabase-pin.js';
  if (url.includes('quill.js')) return 'quill.js';
  if (url.includes('html2pdf.bundle')) return 'html2pdf.js';
  if (url.endsWith('pdf.worker.mjs')) return 'pdf.worker.mjs';
  if (url.endsWith('pdf.mjs')) return 'pdf.mjs';
  throw new Error('Unexpected public asset: ' + url);
}

async function fixture(t, { markup = '', tamper } = {}) {
  const page = await browser.newPage();
  t.after(() => page.close());
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === 'http://gc-integridade.test') {
      return url.pathname === pdfModule
        ? route.fulfill({ contentType: 'text/javascript', body: pdfSource })
        : route.fulfill({ contentType: 'text/html', body: '<!doctype html>' + markup });
    }

    const file = assetName(url.href);
    const bytes = readFileSync(join(assets, file));
    return route.fulfill({
      contentType: 'text/javascript',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: file === tamper ? Buffer.concat([bytes, Buffer.from('\n// synthetic change')]) : bytes,
    });
  });
  await page.goto('http://gc-integridade.test/');
  return page;
}

test('the real pinned SDK, editor and PDF-export bundles load under SRI', async t => {
  // The main page and therapist page each load only one SDK.
  for (const therapist of [false, true]) {
    const markup = therapist ? scripts.at(-1) + '</script>' : html.replace(scripts.at(-1) + '</script>', '');
    const page = await fixture(t, { markup });
    assert.equal(await page.evaluate(() => typeof supabase.createClient), 'function');
    if (!therapist) {
      assert.equal(await page.evaluate(() => typeof Quill), 'function');
      assert.equal(await page.evaluate(() => typeof html2pdf), 'function');
    }
  }
});

test('the browser rejects a changed external script before executing it', async t => {
  const markup = scripts[0] + '</script>';
  const page = await fixture(t, { markup, tamper: 'supabase-pin.js' });
  assert.equal(await page.evaluate(() => typeof window.supabase), 'undefined');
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
