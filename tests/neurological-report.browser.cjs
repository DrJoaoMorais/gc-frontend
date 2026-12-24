const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { after, before, test } = require('node:test');
const { chromium } = require('playwright');

const source = readFileSync('modules/doente.js', 'utf8');
const start = source.indexOf('  function openRelatorioNeurologicoModal(');
const end = source.indexOf('\n  /* ====================================================================', start);
assert.ok(start >= 0 && end > start);
const modal = source.slice(start, end);
const report = '#gcNeuroModal iframe';
const draftModule = readFileSync('modules/neurological-drafts.js', 'utf8');
const sessionModule = readFileSync('modules/session.js', 'utf8');
let browser;

before(async () => { browser = await chromium.launch({ channel: 'chrome', headless: true }); });
after(async () => { await browser?.close(); });

async function fixture(t) {
  const page = await browser.newPage();
  t.after(() => page.close());
  await page.route('**/*', route => {
    const asset = {
      '/modules/neurological-drafts.js': draftModule,
      '/modules/session.js': sessionModule,
      '/modules/state.js': 'export const G = {};',
    }[new URL(route.request().url()).pathname];
    return asset ? route.fulfill({ contentType: 'text/javascript', body: asset }) : route.fulfill({
      contentType: 'text/html', body: '<!doctype html><title>Teste local</title><button id="btnLogout">Sair</button><button id="gc-save-btn">Teste</button>',
    });
  });
  await page.goto('http://gc-neuro.test/');
  await page.evaluate(async () => {
    localStorage.setItem('gc_neuro_ficha-antiga', 'rascunho sintético antigo');
    localStorage.setItem('preferencia-local', 'manter');
    window.draftStore = await import('/modules/neurological-drafts.js');
    draftStore.beginNeurologicalDraftSession('conta-sintetica');
  });
  await page.addScriptTag({ content: `
    let closeNeurologicalReport;
    const { neurologicalDraft } = window.draftStore;
    window.writes = [];
    window.sb = { from(table) { return {
      select() { return this; }, in() { return this; }, lt() { return this; },
      order() { return this; }, async limit() { return { data: [] }; },
      async upsert(value, options) {
        writes.push({ table, ...value, options });
        return { error: window.writeError || null };
      }
    }; } };
    window.openReport = id => {
      const p = { id };
      ${modal}
      openRelatorioNeurologicoModal({});
    };
  ` });
  return page;
}

async function open(page, id = 'ficha-sintetica') {
  await page.evaluate(id => openReport(id), id);
  const form = page.frameLocator(report);
  await form.locator('#gc-save-btn').waitFor();
  return form;
}

test('saves the original form with the active report ID and restores typed values', async t => {
  const page = await fixture(t);
  const form = await open(page);
  await form.locator('textarea').first().fill('Observação sintética');
  const checkbox = form.locator('input[type=checkbox]').first();
  await checkbox.check();
  await form.locator('#gc-save-btn').click();
  await page.waitForFunction(() => writes.length === 1);
  const result = await page.evaluate(() => ({
    row: writes[0],
    draft: draftStore.neurologicalDraft('ficha-sintetica').read(),
    persisted: Object.keys(localStorage).some(key => key.startsWith('gc_neuro_')),
  }));
  assert.equal(result.row.table, 'patient_documents');
  assert.equal(result.row.patient_id, 'ficha-sintetica');
  assert.equal(result.row.doc_type, 'relatorio_neurologico');
  assert.equal(result.row.content, result.draft);
  assert.equal(result.persisted, false);
  assert.ok(Object.values(JSON.parse(result.draft)).includes('Observação sintética'));
  assert.ok(Math.abs(Date.now() - Date.parse(result.row.updated_at)) < 10000);

  await page.locator('#gcNeuroClose').click();
  await page.locator(report).waitFor({ state: 'detached' });
  assert.equal(await (await open(page)).locator('textarea').first().inputValue(), 'Observação sintética');
  assert.equal(await checkbox.isChecked(), true);
  assert.equal(await (await open(page, 'outra-ficha-sintetica')).locator('textarea').first().inputValue(), '');
});

test('legacy messages from the document or unrelated windows do not save or change the report', async t => {
  const page = await fixture(t);
  const form = await open(page);
  const otherFrame = page.waitForEvent('framenavigated', {
    predicate: frame => frame.url() === 'http://outro-neuro.test/',
  });
  await page.evaluate(() => {
    window.seen = 0;
    window.addEventListener('message', event => { if (event.data?.type === 'gc_neuro_save') seen++; });
    window.postMessage({ type: 'gc_neuro_save', data: { note: 'mensagem de teste' } }, location.origin);
    const frame = document.querySelector('#gcNeuroModal iframe');
    frame.contentWindow.postMessage({ type: 'gc_set_patient', patientId: 'outra-ficha-sintetica' }, location.origin);
    const other = document.createElement('iframe');
    other.src = 'http://outro-neuro.test/';
    document.body.append(other);
  });
  const unrelated = await otherFrame;
  const trusted = page.frames().find(frame => frame.url() === 'about:srcdoc');
  await unrelated.evaluate(() => parent.postMessage({ type: 'gc_neuro_save', data: {} }, 'http://gc-neuro.test'));
  await trusted.evaluate(() => parent.postMessage({ type: 'gc_neuro_save', data: {} }, parent.location.origin));
  await page.waitForFunction(() => seen === 3);
  assert.equal(await page.evaluate(() => writes.length), 0);
  await form.locator('#gc-save-btn').click();
  await page.waitForFunction(() => writes.length === 1);
  assert.equal(await page.evaluate(() => writes[0].patient_id), 'ficha-sintetica');
});

test('closing or replacing the modal detaches the old save control', async t => {
  const page = await fixture(t);
  await open(page);
  await page.evaluate(() => {
    window.oldSave = document.querySelector('#gcNeuroModal iframe').contentDocument.getElementById('gc-save-btn');
    document.getElementById('gcNeuroModal').click();
    oldSave.click();
  });
  await page.locator(report).waitFor({ state: 'detached' });
  assert.equal(await page.evaluate(() => writes.length), 0);

  await open(page);
  await page.evaluate(() => {
    window.oldSave = document.querySelector('#gcNeuroModal iframe').contentDocument.getElementById('gc-save-btn');
  });
  const current = await open(page, 'outra-ficha-sintetica');
  await page.evaluate(() => oldSave.click());
  assert.equal(await page.evaluate(() => writes.length), 0);
  await current.locator('#gc-save-btn').click();
  assert.equal(await page.evaluate(() => writes[0].patient_id), 'outra-ficha-sintetica');
});

test('navigating the iframe does not transfer authorization to the replacement document', async t => {
  const page = await fixture(t);
  await open(page);
  const replacement = page.waitForEvent('framenavigated', {
    predicate: frame => frame.url() === 'http://gc-neuro.test/substituto',
  });
  await page.evaluate(() => {
    const frame = document.querySelector('#gcNeuroModal iframe');
    window.oldSave = frame.contentDocument.getElementById('gc-save-btn');
    frame.src = '/substituto';
    frame.removeAttribute('srcdoc');
  });
  await (await replacement).locator('#gc-save-btn').click();
  await page.evaluate(() => oldSave.click());
  assert.equal(await page.evaluate(() => writes.length), 0);
  assert.equal(await page.evaluate(() => draftStore.neurologicalDraft('ficha-sintetica').read()), undefined);
});

test('the draft remains available when server storage fails, and PDF calls the current frame print', async t => {
  const page = await fixture(t);
  const form = await open(page);
  await page.evaluate(() => {
    window.writeError = { code: 'PGRST205' };
    const frame = document.querySelector('#gcNeuroModal iframe');
    frame.contentWindow.print = () => { window.printed = true; };
  });
  await form.locator('#gc-save-btn').click();
  await page.waitForFunction(() => writes.length === 1);
  assert.match(await form.locator('#gc-toast').textContent(), /até terminar a sessão/);
  assert.ok(await page.evaluate(() => draftStore.neurologicalDraft('ficha-sintetica').read()));
  await form.locator('#gc-pdf-btn').click();
  assert.equal(await page.evaluate(() => printed), true);
});

test('regular logout clears the draft and closes the report before the server sign-out', async t => {
  const page = await fixture(t);
  const form = await open(page);
  await form.locator('#gc-save-btn').click();
  await page.evaluate(async () => {
    localStorage.setItem('gc_neuro_segundo-rascunho-antigo', 'conteúdo sintético');
    window.sb.auth = { async signOut() {
      const state = {
        closed: !document.getElementById('gcNeuroModal'),
        cleared: !draftStore.neurologicalDraft('ficha-sintetica'),
        legacyRemoved: !Object.keys(localStorage).some(key => key.startsWith('gc_neuro_')),
        preference: localStorage.getItem('preferencia-local'),
      };
      sessionStorage.setItem('test-result', JSON.stringify(state));
    } };
    const { wireLogout } = await import('/modules/session.js');
    await wireLogout();
  });
  await page.locator('#btnLogout').dispatchEvent('click');
  await page.waitForURL('**/index.html');
  assert.deepEqual(await page.evaluate(() => JSON.parse(sessionStorage.getItem('test-result'))), {
    closed: true, cleared: true, legacyRemoved: true, preference: 'manter',
  });
});

test('switching accounts discards the old draft, including a reference to its form', async t => {
  const page = await fixture(t);
  const form = await open(page);
  await form.locator('#gc-save-btn').click();
  const result = await page.evaluate(() => {
    const old = draftStore.neurologicalDraft('ficha-sintetica');
    draftStore.beginNeurologicalDraftSession('segunda-conta-sintetica');
    return { stopped: old.signal.aborted, canSave: old.save('outro'), draft: draftStore.neurologicalDraft('ficha-sintetica').read() };
  });
  assert.equal(result.stopped, true);
  assert.equal(result.canSave, false);
  assert.equal(result.draft, undefined);
  assert.equal(await (await open(page)).locator('textarea').first().inputValue(), '');
});

test('a session lock clears the draft even if signing out on the server fails', async t => {
  const page = await fixture(t);
  const form = await open(page);
  await form.locator('#gc-save-btn').click();
  await page.evaluate(async () => {
    window.sb.auth = { async signOut() { throw new Error('servidor simulado indisponível'); } };
    const { __gcForceSessionLock } = await import('/modules/session.js');
    await __gcForceSessionLock('Bloqueio de teste');
  });
  assert.equal(await page.locator(report).count(), 0);
  assert.equal(await page.evaluate(() => draftStore.neurologicalDraft('ficha-sintetica')), null);
});
