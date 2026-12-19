import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
import fs from 'node:fs/promises';
import path from 'node:path';
import http from 'node:http';
import {fileURLToPath} from 'node:url';
import {buildReumaConfig} from '../modules/intake/configs/reumatologia-v2.js';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const intakeHtml=await fs.readFile(path.join(root,'intake.html'),'utf8');
const intakeStyles=(intakeHtml.match(/<style>[\s\S]*?<\/style>/g)||[]).join('');
const base='<!doctype html><html lang="pt-PT"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'+intakeStyles+'</head><body><div class="phone"><div id="intake-root"></div></div><script>window.answers={};window.calls=[];window.reject=false;window.sb={rpc:async(name,args)=>{calls.push({name,args});if(name==="intake_get_context")return {data:[{status:"ok",questionnaire_type:new URLSearchParams(location.search).get("type"),rgpd_accepted_at:"2026-12-18T00:00:00Z",respostas:JSON.parse(sessionStorage.getItem("test-answers")||"{}")}],error:null};if(name==="intake_gravar_resposta"){if(window.reject)return {data:false};answers[args.p_question_id]=args.p_answer;sessionStorage.setItem("test-answers",JSON.stringify({...JSON.parse(sessionStorage.getItem("test-answers")||"{}"),...answers}));return {data:true}}if(name==="intake_concluir")return {data:true};throw new Error(name)}};</script><script type="module" src="/modules/intake/intake-motor.js"></script></body></html>';
const staffPath='/modules/consulta/v2/consulta-completa/questionarios-workspace.js';
const staffHtml=`<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/modules/consulta/v2/consulta-completa/questionarios-workspace.css"><section id="fd-questionarios"></section><script type="module">import {mountQuestionariosWorkspace} from '${staffPath}';
window.creates=[];window.opens=[];window.rows=[{id:'completed',clinic_id:'synthetic-clinic',questionnaire_type:'reumatologia_v2_15',status:'completed',created_at:'2026-12-18T00:00:00Z',completed_at:'2026-12-18T12:00:00Z'},{id:'expired',clinic_id:'synthetic-clinic',questionnaire_type:'reumatologia_v1_1',status:'expired',created_at:'2026-12-17T00:00:00Z',expires_at:'2026-12-18T00:00:00Z'}];
window.sb={auth:{getUser:async()=>({data:{user:{id:"synthetic-doctor"}}})},from(name){if(name==='appointments')return {select(){return this},eq(){return this},gte(){return this},order(){return this},limit:async()=>({data:[]})};if(name==='intake_tokens')return {select(){return this},eq(){return this},order:async()=>({data:window.rows}),insert:async row=>{window.creates.push(row);window.rows.unshift({...row,id:'created-'+window.creates.length,created_at:new Date().toISOString(),status:'pending_rgpd'});return {error:null}}};throw Error(name)}};
window.workspace=mountQuestionariosWorkspace({host:document.getElementById('fd-questionarios'),patientId:'synthetic-patient',clinicId:'synthetic-clinic',openResponse:async({mount,tokenRow})=>{window.opens.push(tokenRow.id);const el=document.createElement('div');el.textContent='Resultado de teste';mount.replaceChildren(el);return el;}});await window.workspace.ready;
</script>`;
const viewerPath='/modules/relatorios/v2/intake-viewer/intake-viewer.js';
const viewerHtml=`<!doctype html><meta charset="utf-8"><div id="inline-host"></div><style>body{margin:0;background:#e2e8f0;font:14px system-ui}.gcv2-btn{font:600 14px system-ui;padding:10px 15px;border-radius:8px;cursor:pointer;border:1px solid #cbd5e1}.gcv2-btn-primary{background:#0f5261;color:white}.gcv2-btn-secondary{background:white;color:#0f2d52}.gcv2-btn:disabled{opacity:.6;cursor:default}.synthetic-paper{box-sizing:border-box;width:100%;max-width:760px;background:white;padding:28px;border-radius:4px}</style><script type="module">import {openIntakeResponseModal} from '${viewerPath}';
import {buildReumaConfig} from '/modules/intake/configs/reumatologia-v2.js';
const params=new URLSearchParams(location.search),wrong=params.get('wrong')==='1';window.queries=[];window.writes=[];window.copied=null;
const type=params.get('type')||'reumatologia_v2_15';
const config=buildReumaConfig(type);
const values=(config?.seccoes||[]).flatMap(sec=>sec.perguntas.map(p=>({question_id:p.id,answer:params.has('sample')?(p.binary?0:p.id==='basdai_6_min'?120:sec.id==='basfi'?2:sec.id==='basdai'?4:sec.id==='haq_di'?1:3):p.min}))).filter(p=>!params.has('incomplete')||p.question_id!=='basfi_1');
Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{if(params.has('blocked'))throw Error('denied');window.copied=text;}}});
window.sb={storage:{from(name){return {upload:async(path,blob)=>{writes.push({name,path,size:blob.size});return {error:params.has('uploadFail')?{message:'test failure'}:null};}}}},from(name){const filters=[];const q={select(){return q},eq(k,v){filters.push([k,v]);return q},insert:async row=>{writes.push({name,row});return {error:null}},single:async()=>{queries.push({name,filters});if(name==='intake_tokens'){if(wrong||!filters.some(([k,v])=>k==='patient_id'&&v==='synthetic-patient'))return {data:null,error:{message:'not found'}};return {data:{id:'synthetic-token',patient_id:'synthetic-patient',clinic_id:'synthetic-clinic',questionnaire_type:type,status:'completed',created_at:'2026-12-18T00:00:00Z',completed_at:'2026-12-18T01:00:00Z'}}}if(name==='patients')return {data:{id:'synthetic-patient',full_name:'Fictício'}};throw Error(name)},then(resolve){queries.push({name,filters});resolve({data:values})}};return q}};
window.alert=message=>{document.body.dataset.warning=message;};
await openIntakeResponseModal({patientId:'synthetic-patient',clinicId:'synthetic-clinic',tokenRow:{id:'synthetic-token',questionnaire_type:type},mount:params.has('inline')?document.getElementById('inline-host'):undefined});
</script><body></body>`;
let browser,server,url;
before(async()=>{
 server=http.createServer(async(req,res)=>{
  const p=new URL(req.url,'http://localhost').pathname;
  if(p==='/test'){res.setHeader('content-type','text/html');return res.end(base)}
  if(p==='/staff'){res.setHeader('content-type','text/html');return res.end(staffHtml)}
  if(p==='/viewer'){res.setHeader('content-type','text/html');return res.end(viewerHtml)}
  if(p.endsWith('/doctor-signature.js')){res.setHeader('content-type','text/javascript');return res.end('export async function fetchPrivatePdf(){return new Response("synthetic-pdf",{status:200})}')}
  if(p.endsWith('/shell-v2.js')){res.setHeader('content-type','text/javascript');return res.end('export const buildShellV2=({contentHtml})=>`<article class="synthetic-paper">${contentHtml}</article>`,loadClinicById=async id=>({id}),loadCurrentDoctor=async()=>({}),getVinhetaDataUrl=async()=>null,buildFriendlyFileName=()=>"",openAndDownloadPdf=()=>{};')}
  if(p.endsWith('/patient-card.js')){res.setHeader('content-type','text/javascript');return res.end('export const buildPatientCard=()=>"";')}
  if(!p.startsWith('/modules/intake/') && p!==viewerPath && p!==staffPath && !p.endsWith('/questionarios-model.js') && !p.endsWith('/questionarios-workspace.css') && !p.endsWith('/reuma-report.js') && !p.endsWith('/intake-viewer.css')){res.statusCode=404;return res.end()}
  try{const c=await fs.readFile(path.join(root,p));res.setHeader('content-type',p.endsWith('.css')?'text/css':'text/javascript');res.end(c)}catch{res.statusCode=404;res.end()}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 url='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage']});
});
after(async()=>{await browser?.close();await new Promise(r=>server?.close(r))});
async function pageFor(pathname){
 const page=await browser.newPage({viewport:{width:390,height:844}});
 await page.route('**/*',route=>route.request().url().startsWith(url)?route.continue():route.abort());
 await page.goto(url+pathname);
 return page;
}
const fill=async(page,section,fn)=>{
 for(const p of section.perguntas){
   const el=page.locator('#q_'+p.id);const v=fn(p);
   if(v===null)continue;
   if(p.choices&&p.binary)await page.locator('#q_'+p.id+'_'+v).check();
   else if(p.choices||p.duration)await el.fill(String(v));
   else if(p.binary||(p.step===1&&p.max<=5))await el.selectOption(String(v));
   else await el.fill(String(v));
 }
};
test('médico seleciona as quatro escalas e gera apenas um pedido/link',async()=>{
 const p=await pageFor('/staff');
 await p.locator('#intakeReuma').waitFor({state:'visible'});
 assert.equal(await p.locator('#intakeGerar').isDisabled(),true);
 for(const box of await p.locator('[data-reuma-scale]').all())await box.check();
 assert.equal(await p.locator('#intakeHaqConfirmWrap').isVisible(),true);
 await p.locator('#intakeGerar').click();
 await p.locator('#intakeCopiar').waitFor();
 const creates=await p.evaluate(()=>window.creates);
 assert.equal(creates.length,1);assert.equal(creates[0].questionnaire_type,'reumatologia_v2_15');
 assert.equal(creates[0].patient_id,'synthetic-patient');
 assert.match(await p.locator('#intakeResultado').innerText(),/intake\.html\?t=[a-f0-9]{36}/);
 await p.close();
});
test('doente: quatro escalas, validação, retoma, falha de rede e conclusão após gravação',async()=>{
 const config=buildReumaConfig('reumatologia_v2_15');
 const p=await pageFor('/test?t=synthetic&type=reumatologia_v2_15');
 p.on('dialog',d=>d.dismiss());
 await p.locator('h2').waitFor();
 assert.match(await p.locator('h2').innerText(),/BASFI/);
 await p.locator('#btnSeguinte').click();
 assert.match(await p.locator('h2').innerText(),/BASFI/);
 assert.equal(await p.evaluate(()=>calls.filter(c=>c.name==='intake_gravar_resposta').length),0);
 assert.equal(await p.locator('.reuma-range.unanswered').count(),10);
 assert.match(await p.locator('#reumaProgressLabel').innerText(),/0\/10/);
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth <= window.innerWidth),true);
 assert.match(await p.locator('[data-id=basfi_1] legend').innerText(),/Que dificuldade teve em calçar meias/);
 assert.match(await p.locator('[data-id=basfi_1] .reuma-anchors').innerText(),/Fácil.*Impossível/s);
 const line=p.locator('#range_basfi_1');
 const width=(await line.boundingBox()).width;
 await line.click({position:{x:width-3,y:22}});
 assert.equal(await p.locator('#q_basfi_1').inputValue(),'10');
 assert.match(await p.locator('#reumaProgressLabel').innerText(),/1\/10/);
 await p.locator('#q_basfi_1').fill('11');
 assert.equal(await line.getAttribute('aria-valuetext'),'Introduza um valor válido de 0 a 10');
 assert.equal(await p.locator('[data-id=basfi_1] .reuma-input-error').isVisible(),true);
 assert.match(await p.locator('#reumaProgressLabel').innerText(),/0\/10/);
 await p.locator('#q_basfi_1').fill('');
 assert.equal(await line.getAttribute('aria-valuetext'),'Por responder');
 assert.equal(await p.locator('[data-id=basfi_1] .reuma-input-error').isVisible(),false);
 await p.locator('[data-id=basfi_1] [data-scale-value="3"]').click();
 assert.equal(await p.locator('#q_basfi_1').inputValue(),'3');
 if(process.env.PREVIEW_DIR){await p.waitForTimeout(300);await p.screenshot({path:process.env.PREVIEW_DIR+'/BASFI.png'});}
 await p.locator('#btnGuardarReuma').click();
 await p.waitForFunction(()=>JSON.parse(sessionStorage.getItem('test-answers')||'{}').basfi_1===3);
 await p.reload();await p.locator('#q_basfi_1').waitFor();
 assert.equal(await p.locator('#q_basfi_1').inputValue(),'3');
 assert.equal(await p.locator('#range_basfi_1').inputValue(),'3');
 await fill(p,config.seccoes[0],()=>2);
 await p.evaluate(()=>window.reject=true);await p.locator('#btnSeguinte').click();
 await p.locator('#intake-erro-gravacao').waitFor();
 assert.match(await p.locator('h2').innerText(),/BASFI/);
 await p.evaluate(()=>window.reject=false);await p.locator('#btnSeguinte').click();
 await p.locator('#q_haq_1').waitFor();
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth <= window.innerWidth),true);
 assert.equal(await p.locator('#intake-erro-gravacao').count(),0);

 assert.match(await p.locator('.secao-intro').innerText(),/não constitui uma tradução validada/);
 assert.match(await p.locator('[data-id=haq_1]').innerText(),/Sem dificuldade.*Com alguma dificuldade.*Com muita dificuldade.*Não consigo fazer/s);
 assert.match(await p.locator('[data-id=haq_apoio_1] legend').innerText(),/equipamento auxiliar ou da ajuda de outra pessoa/);
 await p.locator('[data-id=haq_1] [data-scale-value="2"]').click();
 assert.equal(await p.locator('[data-id=haq_1] .reuma-value-text').innerText(),'Com muita dificuldade');
 if(process.env.PREVIEW_DIR){await p.waitForTimeout(300);await p.screenshot({path:process.env.PREVIEW_DIR+'/HAQ_DI.png'});}
 await fill(p,config.seccoes[1],q=>q.binary?0:1);await p.locator('#btnSeguinte').click();
 await p.locator('#q_basdai_1').waitFor();
 if(process.env.PREVIEW_DIR){await p.waitForTimeout(300);await p.screenshot({path:process.env.PREVIEW_DIR+'/BASDAI.png'});}
 await fill(p,config.seccoes[2],q=>q.id.endsWith('_min')?null:4);
 await p.locator('[data-id=basdai_6_min] [data-scale-value="60"]').click();assert.equal(await p.locator('#q_basdai_6_min').inputValue(),'60');
 await p.locator('#btnSeguinte').click();await p.locator('#q_quickdash_1').waitFor();
 if(process.env.PREVIEW_DIR){await p.waitForTimeout(300);await p.screenshot({path:process.env.PREVIEW_DIR+'/QuickDASH.png'});}
 assert.match(await p.locator('[data-id=quickdash_7]').innerText(),/Interferiu/);assert.match(await p.locator('[data-id=quickdash_9]').innerText(),/Ausente/);assert.match(await p.locator('[data-id=quickdash_11]').innerText(),/Não consegui dormir/);
 await fill(p,config.seccoes[3],q=>q.id==='quickdash_11'?null:3);
 await p.locator('#btnSeguinte').click();
 await p.locator('.gate').waitFor();
 assert.match(await p.locator('.gate').innerText(),/concluído/);
 const calls=await p.evaluate(()=>window.calls);
 assert.equal(calls.at(-1).name,'intake_concluir');
 assert.equal(calls.filter(c=>c.name==='intake_concluir').length,1);
 assert.equal(Object.keys(await p.evaluate(()=>JSON.parse(sessionStorage.getItem('test-answers')))).length,55);
 await p.close();
});
test('layout compacto: 320px e 390px sem overflow e controlos completos',async()=>{
 for(const size of [320,390]){
  const p=await pageFor('/test?t=synthetic&type=reumatologia_v2_2');
  await p.setViewportSize({width:size,height:780});
  await p.locator('#range_haq_1').waitFor();
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
  const number=await p.locator('#q_haq_1').boundingBox();
  const range=await p.locator('#range_haq_1').boundingBox();
  assert.ok(number.x>=0&&number.x+number.width<=size);
  assert.ok(range.width>200);
  await p.locator('#q_haq_1').fill('3');
  assert.match(await p.locator('#reumaProgressLabel').innerText(),/1\/28/);
  await p.close();
 }
});
test('v1 histórico mantém a formulação e a precisão decimal',async()=>{
 const p=await pageFor('/test?t=synthetic&type=reumatologia_v1_1');
 await p.locator('#q_basfi_1').waitFor();
 assert.equal(await p.locator('#q_basfi_1').getAttribute('step'),'0.1');
 assert.equal(await p.locator('#q_basfi_1_0').count(),0);
 await p.close();
});
test('Pré-consulta V2 continua a abrir e navegar sem elementos de reumatologia',async()=>{
 const p=await pageFor('/test?t=synthetic&type=pre_consulta_v2');
 await p.locator('h2').waitFor();assert.match(await p.locator('h2').innerText(),/Objetivos/);
 assert.equal(await p.locator('#btnGuardarReuma').count(),0);
 await p.locator('#btnSeguinte').click();assert.match(await p.locator('h2').innerText(),/História do Peso/);
 await p.close();
});

test('leitor apresenta as quatro pontuações e exige associação ao doente',async()=>{
 const p=await pageFor('/viewer');
 await p.locator('#gcv2-iv-preview-host').waitFor();
 const text=await p.locator('#gcv2-iv-preview-host').innerText();
 for(const pattern of [/BASFI: 0,00\/10/,/HAQ-DI: 0,000\/3/,/BASDAI: 0,00\/10/,/QuickDASH: 0\/100/])assert.match(text,pattern);
 assert.match(text,/por rever/);
 assert.match(text,/não uma versão portuguesa validada/);
 assert.equal(await p.evaluate(()=>queries.some(q=>q.name==='intake_responses'&&q.filters.some(([k,v])=>k==='token_id'&&v==='synthetic-token'))),true);
 await p.close();
 const other=await pageFor('/viewer?wrong=1');
 await other.waitForFunction(()=>document.body.dataset.warning);
 assert.match(await other.locator('body').getAttribute('data-warning'),/não disponível/);
 assert.equal(await other.evaluate(()=>queries.some(q=>q.name==='intake_responses')),false);
 await other.close();
});

test('copiar resumo: seleção, zeros, ausência de identificadores e de gravações',async()=>{
 const p=await pageFor('/viewer');await p.locator('#gcv2-iv-copy').click();
 const value=await p.evaluate(()=>copied);
 for(const pattern of [/18-12-2026/,/BASFI: 0,00\/10/,/BASDAI: 0,00\/10/,/HAQ-DI: 0,000\/3/,/QuickDASH: 0\/100/,/intensidade da rigidez matinal 0\/10; duração 0 min/,/não formalmente validados/])assert.match(value,pattern);
 assert.doesNotMatch(value,/Fictício|synthetic-patient|synthetic-token/);
 assert.equal(await p.evaluate(()=>writes.length),0);
 assert.match(await p.locator('#gcv2-iv-export-status').innerText(),/Resultados copiados/);
 await p.close();
 const subset=await pageFor('/viewer?type=reumatologia_v2_1&incomplete=1');
 await subset.locator('#gcv2-iv-copy').click();
 const partial=await subset.evaluate(()=>copied);
 assert.match(partial,/BASFI: Incompleto/);assert.match(partial,/9\/10/);assert.doesNotMatch(partial,/HAQ-DI|BASDAI|QuickDASH/);
 await subset.close();
});
test('copiar resumo: falha clipboard oferece texto selecionado, com resultados sintéticos',async()=>{
 const p=await pageFor('/viewer?sample=1&blocked=1');await p.locator('#gcv2-iv-copy').click();
 const field=p.locator('#gcv2-iv-copy-text');await field.waitFor();
 const value=await field.inputValue();assert.match(value,/BASFI: 2,00\/10/);assert.match(value,/BASDAI: 4,60\/10/);assert.match(value,/duração ≥ 120 min/);assert.match(value,/HAQ-DI: 1,000\/3/);assert.match(value,/QuickDASH: 50\/100/);
 assert.equal(await field.evaluate(e=>e.readOnly&&e.selectionStart===0&&e.selectionEnd===e.value.length),true);
 assert.match(await p.locator('#gcv2-iv-export-status').innerText(),/Não foi possível copiar automaticamente/);
 assert.equal(await p.evaluate(()=>writes.length),0);assert.equal(await p.evaluate(()=>copied),null);
 await p.close();
});
test('guardar PDF separado da cópia: confirmação só após Storage e documents',async()=>{
 const p=await pageFor('/viewer?sample=1');await p.locator('#gcv2-iv-pdf').click();
 await p.waitForFunction(()=>document.querySelector('#gcv2-iv-pdf')?.textContent==='PDF guardado');
 assert.equal(await p.locator('#gcv2-iv-pdf').isDisabled(),true);
 const writes=await p.evaluate(()=>window.writes);assert.equal(writes.length,2);
 assert.equal(writes[0].name,'documents');assert.match(writes[0].path,/patient_synthetic-patient/);
 assert.equal(writes[1].row.category,'questionario');assert.equal(writes[1].row.patient_id,'synthetic-patient');
 assert.doesNotMatch(writes[1].row.html,/Copiar resultados|gcv2-iv-export-status/);
 await p.locator('#gcv2-iv-copy').click();assert.equal(await p.evaluate(()=>window.writes.length),2);
 await p.close();
 const failure=await pageFor('/viewer?uploadFail=1');await failure.locator('#gcv2-iv-pdf').click();
 await failure.waitForFunction(()=>document.body.dataset.warning);
 assert.match(await failure.locator('#gcv2-iv-export-status').innerText(),/Não foi possível confirmar/);
 assert.equal(await failure.locator('#gcv2-iv-pdf').isDisabled(),false);assert.equal(await failure.evaluate(()=>writes.length),1);
 await failure.close();
});
test('outros questionários mantêm o botão Gerar PDF e não apresentam a cópia de reumatologia',async()=>{
 const p=await pageFor('/viewer?type=pre_consulta_v2');await p.locator('#gcv2-iv-pdf').waitFor();
 assert.equal(await p.locator('#gcv2-iv-pdf').innerText(),'Gerar PDF');assert.equal(await p.locator('#gcv2-iv-copy').count(),0);await p.close();
});
test('pré-visualização do leitor, desktop e mobile',async()=>{
 const p=await pageFor('/viewer?sample=1');await p.setViewportSize({width:1100,height:850});await p.locator('#gcv2-iv-copy').waitFor();
 if(process.env.COPY_PREVIEW_DIR){await p.screenshot({path:process.env.COPY_PREVIEW_DIR+'/GC_resultados_copiar.png'});}
 await p.setViewportSize({width:390,height:844});
 const copy=await p.locator('#gcv2-iv-copy').boundingBox();assert.ok(copy.x>=0&&copy.x+copy.width<=390);
 await p.close();
});

test('área dedicada: histórico, filtros, versões anteriores e resposta sem modal',async()=>{
 const p=await pageFor('/staff');
 await p.locator('[data-q-tab="history"]').click();
 await p.getByText('Resultado de teste').waitFor();
 assert.equal(await p.locator('.gcv2-iv-overlay').count(),0);
 assert.equal(await p.locator('[data-history-q="completed"]').count(),1);
 await p.locator('[data-q-filter="expired"]').click();
 assert.match(await p.locator('#gcq-history-list').innerText(),/versão anterior/);
 assert.equal(await p.locator('[data-history-q="completed"]').count(),0);
 assert.match(await p.locator('#gcq-result').innerText(),/prazo terminou/);
 await p.locator('[data-q-tab="catalog"]').click();
 await p.locator('#gcq-select-all').click();
 assert.equal(await p.locator('[data-reuma-scale]:checked').count(),4);
 await p.locator('[data-q-id="pre_consulta_v2"] input').check();
 assert.equal(await p.locator('[data-reuma-scale]:checked').count(),0);
 await p.close();
});
test('leitor incorporado: síntese por defeito, PDF alternável e exportação intacta',async()=>{
 const p=await pageFor('/viewer?inline=1&sample=1');
 await p.locator('.gcv2-iv-score-grid').waitFor();
 assert.equal(await p.locator('.gcv2-iv-overlay').count(),0);
 assert.equal(await p.locator('.gcv2-iv-score').count(),4);
 assert.equal(await p.locator('.gcv2-iv-preview').isVisible(),false);
 await p.locator('[data-iv-view="pdf"]').click();
 assert.equal(await p.locator('.gcv2-iv-preview').isVisible(),true);
 assert.match(await p.locator('#gcv2-iv-preview-host').innerText(),/Síntese clínica automática/);
 await p.locator('[data-iv-view="summary"]').click();
 await p.locator('#gcv2-iv-copy').click();
 assert.match(await p.evaluate(()=>window.copied),/BASFI/);
 await p.locator('#gcv2-iv-pdf').click();
 await p.waitForFunction(()=>document.querySelector('#gcv2-iv-pdf')?.textContent==='PDF guardado');
 const writes=await p.evaluate(()=>window.writes);
 assert.equal(writes.length,2);
 assert.doesNotMatch(writes[1].row.html,/gcv2-iv-screen-summary|Ver relatório \/ PDF/);
 await p.close();
});

test('WHODAS: catálogo filtrável, bloqueado após sincronização, sem envio e sem afetar reumatologia',async()=>{
 const p=await pageFor('/staff');
 const cards=p.locator('[data-q-category="functional"] [data-q-id]');
 await cards.first().waitFor();
 assert.equal(await cards.count(),2);
 const inputs=cards.locator('input');
 for(const input of await inputs.all()) assert.equal(await input.isDisabled(),true);
 assert.equal(await p.locator('#intakeGerar').isDisabled(),true);
 // A manipulação do DOM não habilita a escala no modelo.
 await inputs.first().evaluate(input=>{input.disabled=false;input.checked=true;input.dispatchEvent(new Event('change',{bubbles:true}));});
 assert.equal(await inputs.first().isDisabled(),true);
 assert.equal(await inputs.first().isChecked(),false);
 assert.equal(await p.locator('#gcq-selected-count').innerText(),'0');
 assert.equal(await p.evaluate(()=>window.creates.length),0);
 await p.locator('#gcq-category').selectOption('functional');
 assert.equal(await cards.first().isVisible(),true);
 assert.equal(await p.locator('#intakeReuma').isVisible(),false);
 await p.locator('#gcq-search').fill('36');
 assert.equal(await cards.first().isVisible(),false);
 assert.equal(await cards.last().isVisible(),true);
 await p.locator('#gcq-search').fill('');
 await p.locator('#gcq-category').selectOption('all');
 await p.locator('#gcq-select-all').click();
 assert.equal(await p.locator('[data-reuma-scale]:checked').count(),4);
 for(const input of await inputs.all()) assert.equal(await input.isDisabled(),true);
 await p.locator('#intakeGerar').click();
 await p.locator('#intakeCopiar').waitFor();
 const creates=await p.evaluate(()=>window.creates);
 assert.equal(creates.length,1);
 assert.equal(creates[0].questionnaire_type,'reumatologia_v2_15');
 for(const input of await inputs.all()) assert.equal(await input.isDisabled(),true);
 await p.setViewportSize({width:320,height:780});
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
 await p.close();
});
