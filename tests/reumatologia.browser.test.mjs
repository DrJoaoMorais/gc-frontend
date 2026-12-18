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
const html=await fs.readFile(path.join(root,'modules/consulta/v2/consulta-completa/feed-doente.html'),'utf8');
const staffStart=html.indexOf('    const FD_INTAKE_TIPOS =');
const staffEnd=html.indexOf('    async function abrirModalIntake',staffStart);
const staff=html.slice(staffStart,staffEnd);
const staffHtml=`<!doctype html><meta charset="utf-8"><div id="body"></div><script type="module">import {SCALE_CATALOG,questionnaireType,reumaTitle} from '/modules/intake/configs/reumatologia-v2.js';
window.creates=[];const PATIENT_ID='synthetic-patient';const esc=s=>String(s??'').replace(/[<>&"']/g,'');
window.sb={auth:{getUser:async()=>({data:{user:{id:"synthetic-doctor"}}})},from(name){if(name==='appointments')return {select(){return this},eq(){return this},gte(){return this},order(){return this},limit:async()=>({data:[]})};if(name==='intake_tokens')return {insert:async row=>{window.creates.push(row);return {error:null}}};throw Error(name)}};
${staff}
await fdRenderIntakeForm(document.getElementById('body'),'synthetic-clinic',[],()=>{},'reumatologia');
</script>`;
const viewerPath='/modules/relatorios/v2/intake-viewer/intake-viewer.js';
const viewerHtml=`<!doctype html><meta charset="utf-8"><script type="module">import {openIntakeResponseModal} from '${viewerPath}';
import {buildReumaConfig} from '/modules/intake/configs/reumatologia-v2.js';
const wrong=new URLSearchParams(location.search).get('wrong')==='1';window.queries=[];
const values=buildReumaConfig('reumatologia_v2_15').seccoes.flatMap(sec=>sec.perguntas.map(p=>({question_id:p.id,answer:p.binary?0:p.min})));
window.sb={from(name){const filters=[];const q={select(){return q},eq(k,v){filters.push([k,v]);return q},single:async()=>{queries.push({name,filters});if(name==='intake_tokens'){if(wrong||!filters.some(([k,v])=>k==='patient_id'&&v==='synthetic-patient'))return {data:null,error:{message:'not found'}};return {data:{id:'synthetic-token',patient_id:'synthetic-patient',clinic_id:'synthetic-clinic',questionnaire_type:'reumatologia_v2_15',status:'completed',created_at:'2026-12-18T00:00:00Z',completed_at:'2026-12-18T01:00:00Z'}}}if(name==='patients')return {data:{id:'synthetic-patient',full_name:'Fictício'}};throw Error(name)},then(resolve){queries.push({name,filters});resolve({data:values})}};return q}};
window.alert=message=>{document.body.dataset.warning=message;};
await openIntakeResponseModal({patientId:'synthetic-patient',clinicId:'synthetic-clinic',tokenRow:{id:'synthetic-token',questionnaire_type:'reumatologia_v2_15'}});
</script><body></body>`;
let browser,server,url;
before(async()=>{
 server=http.createServer(async(req,res)=>{
  const p=new URL(req.url,'http://localhost').pathname;
  if(p==='/test'){res.setHeader('content-type','text/html');return res.end(base)}
  if(p==='/staff'){res.setHeader('content-type','text/html');return res.end(staffHtml)}
  if(p==='/viewer'){res.setHeader('content-type','text/html');return res.end(viewerHtml)}
  if(p.endsWith('/doctor-signature.js')){res.setHeader('content-type','text/javascript');return res.end('export function fetchPrivatePdf(){throw Error("PDF not part of this test")}')}
  if(p.endsWith('/shell-v2.js')){res.setHeader('content-type','text/javascript');return res.end('export const buildShellV2=({contentHtml})=>contentHtml,loadClinicById=async id=>({id}),loadCurrentDoctor=async()=>({}),getVinhetaDataUrl=async()=>null,buildFriendlyFileName=()=>"",openAndDownloadPdf=()=>{};')}
  if(p.endsWith('/patient-card.js')){res.setHeader('content-type','text/javascript');return res.end('export const buildPatientCard=()=>"";')}
  if(!p.startsWith('/modules/intake/') && p!==viewerPath){res.statusCode=404;return res.end()}
  try{const c=await fs.readFile(path.join(root,p));res.setHeader('content-type','text/javascript');res.end(c)}catch{res.statusCode=404;res.end()}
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
 await p.locator('#intakeExpira').fill('2026-12-31');
 await p.locator('#intakeGerar').click();
 assert.match(await p.locator('#intakeGerarErro').innerText(),/Selecione/);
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
 for(const pattern of [/BASFI: 0 \/ 10/,/HAQ-DI: 0 \/ 3/,/BASDAI: 0 \/ 10/,/QuickDASH: 0 \/ 100/])assert.match(text,pattern);
 assert.match(text,/por rever/);
 assert.match(text,/não constitui uma versão portuguesa validada/);
 assert.equal(await p.evaluate(()=>queries.some(q=>q.name==='intake_responses'&&q.filters.some(([k,v])=>k==='token_id'&&v==='synthetic-token'))),true);
 await p.close();
 const other=await pageFor('/viewer?wrong=1');
 await other.waitForFunction(()=>document.body.dataset.warning);
 assert.match(await other.locator('body').getAttribute('data-warning'),/não disponível/);
 assert.equal(await other.evaluate(()=>queries.some(q=>q.name==='intake_responses')),false);
 await other.close();
});
