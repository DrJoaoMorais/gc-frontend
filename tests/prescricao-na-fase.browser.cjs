const { chromium } = require('/Users/joaomorais/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '../modules/exercicio/prescricao/prescricao.js'), 'utf8');
const sharing = fs.readFileSync(path.join(__dirname, '../modules/care-access-sharing.js'), 'utf8');
const doses = fs.readFileSync(path.join(__dirname, '../modules/exercicio/prescricao/dose-protocolo.js'), 'utf8');
function slice(start, end, source = src) {
  return source.slice(source.indexOf(start), source.indexOf(end, source.indexOf(start)));
}

(async () => {
  const ombro = process.env.PROTOCOLO_TESTE !== 'conservador';
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const page = await browser.newPage();
    page.on('pageerror', console.error);
    page.setDefaultTimeout(5000);
    await page.setContent('<main id="gcwoPrescricaoRoot"></main><span id="carePlanState"></span><input id="asPhone">');
    await page.addScriptTag({ content: `
      ${slice('export function doseProtocoloCompleta', '// Apenas a nova seleção', doses).replaceAll('export ', '')}
      const positive = n => Number.isFinite(n) && n > 0;
      const escAttr = value => String(value ?? ''), escHtml = escAttr;
      const _embeddedCare = { portalLinkId:'portal', savedFingerprint:'', async onSaved({incluirPatologia}){ if(incluirPatologia) shares++; return incluirPatologia; } };
      let shares=0, reviews=0, fail=true, _savingPrescription=false, _renewingAccess=false, _patologiaPendente=null;
      const ex = {id:'ex',name:'Mobilidade de mão e punho'};
      const info = {prescription_defaults:{}};
      const ombroFixture=${ombro};
      const _patologia = {faseId:'fase',coifaLado:${ombro ? "'Esquerdo'" : 'null'},dataCirurgia:${ombro ? "'2026-11-20'" : 'null'},
        protocoloId:'protocolo',fases:[{id:'fase',name:'Proteção'}],protocolos:[{id:'protocolo',name:'Sutura da coifa'}],surgicalModifiers:ombroFixture ? {subscapular:true} : {},surgicalModifiersText:{}};
      const _state={sessions:[{date:'2026-12-03',session_id:'outro',local:'Casa',notes:'Outro plano'}],startDate:'2026-12-03',endDate:'2026-12-01',clinicId:'clinica',patient:{id:'doente'},linkExpiryDate:'2026-12-01'};
      const agruparSelecaoPatologiaPorLocal=()=>new Map([['Casa',[{ex,info}]]]);
      const ombroEmSeguimento=()=>${ombro}, bankartAbertoNoEditor=()=>false, isoHoje=()=> '2026-12-03';
      const regrasExercicioPatologia=()=>[], guardarRevisaoCoifa=async()=>{reviews++;return true};
      const criarItemPatologia=()=>({exercise_id:ex.id,dose:info.prescription_defaults});
      const faseParaDoenteOmbro=f=>f, listaCuidadosEspecificosPatologia=()=>[], modeloOmbroAtual=()=> ${ombro ? "'coifa'" : 'null'}, orientacaoParaSessao=()=>({}),
        raizRevisaoCoifa=()=>({id:'revisao'}), recomendacoesParaSessao=()=>'', conteudoParaDoente=x=>x;
      let nextId=0;
      const novaSessaoSkeleton=(a,b,date)=>({date,session_id:'sessao-'+ ++nextId});
      const addDiasIso=()=> '2026-12-17';
      const validarPrescricao=()=>null, uuid=()=> 'token-ficticio', scopeCarePrescription=x=>x;
      const buildFinalData=()=>({sessions:_state.sessions}), ultimoDiaPrescrito=()=>_state.startDate;
      const expiresAtDeIso=s=>new Date(s), normalizarDisponibilidade=x=>x, TREINO_BASE_URL='https://invalid.example/';
      const G={sessionUser:{id:'clinico'}};
      let stored=null;
      window.sb={from:()=>({select(){return this},eq(){return this},order(){return this},limit(){return this},
        maybeSingle:async()=>({data:stored}),insert(row){this.row=row;return this},update(row){this.row={...stored,...row};return this},
        async single(){if(fail)return {error:{message:'Falha simulada'}};stored={id:'prescricao',...this.row};return {data:stored}}})};
      ${slice('async function handleGerar(', '/* ================================================================\n   PASSO 3')}
      ${slice('async function avancarParaPrescricaoPatologia(', 'function renderPatologia()')}
      function renderPatologiaBody(){
        const host=document.querySelector('main');
        host.innerHTML=doseNaFaseHtml(ex.id,info)+'<div id="gcwoPatPublicacao"><button id="gcwoPatAvancar">Disponibilizar ao doente</button><p id="gcwoPatGuardarErro"></p></div>';
        document.getElementById('gcwoPatAvancar').onclick=avancarParaPrescricaoPatologia;
        ${slice('  if (_embeddedCare && !_patologia.biblioteca) {\n    const invalidarPartilha', "  host.querySelectorAll('[data-fase-dose]')")}
        document.querySelector('main').dispatchEvent(new CustomEvent('gc-phase-rendered',{detail:{saved:!!_patologia.coifaPlanoGuardado,included:!!_patologia.coifaInclusaoConfirmada}}));
      }
      const el=id=>document.getElementById(id), dirty=false, accessTerminated=false, token='ficticio';
      let portal={last_opened_at:null,access_expires_at:null}, medication=true;
      const ready=()=>!portal.access_expires_at||new Date(portal.access_expires_at)>new Date();
      const accessIncluded=key=>key==='pathology'||key==='med'&&medication;
      const careExercise={hasUnsavedChanges:()=>false};
      const isoDay=()=>new Date().toISOString().slice(0,10);
      const shortDate=value=>value?.slice(0,10)||'', calendarDatePart=shortDate;
      const dateEnd=value=>value ? value+'T23:59:59Z' : null;
      const persistAccess=async (_,expires)=>{portal.access_expires_at=expires;return true};
      Object.defineProperty(navigator,'clipboard',{value:{writeText:async()=>{throw Error('bloqueado')}}});
      const portalLink=()=> 'https://gc.example/acompanhamento?t=ficticio';
      let exerciseActive=true, opened;
      window.open=url=>{opened=url};
      const phoneNumber=()=>null;
      let refreshPlanHeader=()=>{};
      ${slice(' const quick=document.createElement', ' const originalRefresh=', sharing)}
      renderPatologiaBody();
    ` });
    assert.equal(await page.locator('[data-dose-key=sets]').isVisible(), false);
    await page.getByRole('button', { name: 'Disponibilizar ao doente' }).click();
    await page.waitForFunction(() => document.getElementById('gcwoPatGuardarErro').textContent.includes('Falha simulada'));
    assert.equal(await page.evaluate(() => _state.sessions.length), 1);
    assert.equal(await page.evaluate(() => _state.linkExpiryDate), '2026-12-01');
    assert.equal(await page.evaluate(() => shares), 0);
    assert.equal(await page.locator('#asQuickShare').isVisible(), false);
    await page.evaluate(() => { fail = false; });
    await page.getByRole('button', { name: 'Disponibilizar ao doente' }).click();
    await page.waitForFunction(() => shares === 1);
    assert.equal(await page.evaluate(() => _state.linkExpiryDate), '2026-12-17');
    assert.equal(await page.evaluate(() => stored.data.sessions[1].items[0].dose.sets), 3);
    assert.equal(await page.evaluate(() => stored.data.sessions[1].items[0].dose.reps_fixed), 10);
    assert.equal(await page.locator('[data-fase-dose]').count(), 1);
    assert.equal(await page.locator('#gcwoPatPublicacao #asQuickTitle').textContent(), 'Plano atualizado na ligação existente.');
    assert.equal(await page.locator('#gcwoPatAvancar').isVisible(), false);
    await page.locator('#asQuickEditExpiry').click();
    const digits=(await page.evaluate(() => isoDay())).split('-').reverse().join('');
    await page.locator('#asQuickExpiryText').pressSequentially(digits);
    assert.equal(await page.locator('#asQuickExpiryText').inputValue(), digits);
    assert.equal(await page.locator('#gcwoPatAvancar').isVisible(), false);
    await page.locator('#asQuickRenewSave').click();
    assert.match(await page.locator('#asQuickFeedback').textContent(), /Validade guardada/);

    await page.getByRole('button',{name:'Copiar ligação'}).click();
    assert.equal(await page.locator('#asQuickLink').inputValue(), await page.evaluate(() => portalLink()));
    await page.getByRole('button',{name:'WhatsApp',exact:true}).click();
    assert.equal(new URL(await page.evaluate(() => opened)).searchParams.get('text'), await page.evaluate(() => portalLink()));
    await page.evaluate(() => {
      medication=false;
      portal.access_expires_at=null;
      _patologia.coifaPlanoGuardado=false;
      renderPatologiaBody();
    });
    await page.getByRole('button', { name: 'Disponibilizar ao doente' }).click();
    await page.waitForFunction(() => shares === 2);
    assert.equal(await page.getByRole('button',{name:'WhatsApp',exact:true}).isVisible(), false);
    const date=await page.evaluate(() => isoDay());
    await page.locator('#asQuickExpiry').fill(date);
    await page.getByRole('button',{name:'Ativar ligação'}).click();
    assert.match(await page.locator('#asQuickValidity').textContent(), new RegExp(date));
    assert.equal(await page.getByRole('button',{name:'WhatsApp',exact:true}).isVisible(), true);
    await page.evaluate(() => { portal.access_expires_at='2000-01-01'; refreshQuickShare(); });
    await page.locator('#asQuickExpiry').fill(date);
    await page.locator('#asQuickRenewSave').click();
    assert.equal(await page.getByRole('button',{name:'WhatsApp',exact:true}).isVisible(), true);
    assert.equal(await page.evaluate(() => stored.data.sessions.length), 2);
    assert.equal(await page.evaluate(() => reviews), ombro ? 3 : 0);
    console.log('Fase: dose validada, falha recuperável, gravação e nova gravação sem duplicar sessões.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
