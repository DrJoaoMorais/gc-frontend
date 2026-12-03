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
        document.querySelector('main').innerHTML=doseNaFaseHtml(ex.id,info)+'<button id="gcwoPatAvancar">Disponibilizar ao doente</button><p id="gcwoPatGuardarErro"></p>';
        document.getElementById('gcwoPatAvancar').onclick=avancarParaPrescricaoPatologia;
        document.querySelector('main').dispatchEvent(new CustomEvent('gc-phase-rendered',{detail:{saved:!!_patologia.coifaPlanoGuardado,included:!!_patologia.coifaInclusaoConfirmada}}));
      }
      const el=id=>document.getElementById(id), ready=()=>true, dirty=false, accessTerminated=false, token='ficticio';
      const accessIncluded=()=>true, careExercise={hasUnsavedChanges:()=>false};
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
    await page.getByRole('button',{name:'WhatsApp · só ligação'}).click();
    assert.equal(new URL(await page.evaluate(() => opened)).searchParams.get('text'), await page.evaluate(() => portalLink()));
    await page.getByRole('button', { name: 'Disponibilizar ao doente' }).click();
    await page.waitForFunction(() => shares === 2);
    assert.equal(await page.evaluate(() => stored.data.sessions.length), 2);
    assert.equal(await page.evaluate(() => reviews), ombro ? 3 : 0);
    console.log('Fase: dose validada, falha recuperável, gravação e nova gravação sem duplicar sessões.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
