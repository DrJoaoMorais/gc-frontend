import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildReumaConfig,scoreSummary,isValidScaleAnswer} from '../modules/intake/configs/reumatologia-v2.js';
import {buildReumaReport} from '../modules/relatorios/v2/intake-viewer/reuma-report.js';
function report(type='reumatologia_v2_15',answer=p=>p.min,completedAt='2026-07-01T23:30:00Z'){
 const cfg=buildReumaConfig(type);
 const answers=new Map(cfg.seccoes.flatMap(s=>s.perguntas.map(p=>[p.id,answer(p,s)])));
 const scores=scoreSummary(cfg,Object.fromEntries(answers));
 return buildReumaReport({cfg,scores,answers,completedAt,isValidScaleAnswer});
}
test('síntese: quatro escalas, zeros preservados, data de Lisboa, sem identificadores',()=>{
 const r=report();assert.match(r.title,/02-07-2026/);
 assert.deepEqual(r.entries.map(e=>e.score),['0,00/10','0,00/10','0,000/3','0/100']);
 assert.match(r.text,/intensidade da rigidez matinal 0\/10; duração 0 min/);
 assert.match(r.text,/0 de 8 domínios/);
 assert.doesNotMatch(r.text,/Maior dificuldade referida|Muita dificuldade ou impossibilidade/);
 assert.match(r.text,/não formalmente validados/);assert.match(r.text,/não representam uma percentagem médico-legal/);
});
test('síntese descritiva baseada nas respostas individuais — exemplo sintético',()=>{
 const r=report(undefined,(p,s)=>p.binary?Number(p.id.endsWith('_1')):s.id==='basfi'?(p.id==='basfi_7'?9:3):s.id==='haq_di'?2:s.id==='basdai'?(p.id==='basdai_6_min'?120:4):4);
 assert.deepEqual(r.entries.map(e=>e.score),['3,60/10','4,60/10','2,000/3','75/100']);
 assert.match(r.text,/Maior dificuldade referida \(9\/10\): subir escadas/);
 assert.match(r.text,/fadiga 4\/10; dor axial 4\/10; sintomas articulares periféricos 4\/10; sensibilidade à pressão 4\/10; intensidade da rigidez matinal 4\/10; duração ≥ 120 min/);
 assert.match(r.text,/1 de 8 domínios com resposta: vestir e arranjar-se/);
 assert.match(r.text,/20 das 20 tarefas respondidas/);
 assert.match(r.text,/Dificuldade acentuada ou impossibilidade referida em: abrir um frasco/);
 assert.match(r.text,/dor 4\/5; parestesias 4\/5; dificuldade no sono 4\/5/);
});
test('incompletos e subconjuntos: sem pontuação inventada e sem escalas não selecionadas',()=>{
 const r=report('reumatologia_v2_1',p=>p.id==='basfi_7'?null:2);
 assert.equal(r.entries.length,1);assert.match(r.text,/Incompleto — não calculável/);assert.match(r.text,/9\/10/);
 assert.doesNotMatch(r.text,/HAQ-DI|BASDAI|QuickDASH|subir escadas/);
 const h=report('reumatologia_v2_2',p=>p.binary?null:2);
 assert.match(h.text,/Incompleto — não calculável/);assert.doesNotMatch(h.text,/0 de 8 domínios/);
});
test('QuickDASH: 10 válidas permite pontuar, mas 9 não; versão histórica preservada',()=>{
 const r=report('reumatologia_v1_8',p=>p.id==='quickdash_11'?null:2);
 assert.equal(r.entries[0].score,'25/100');assert.match(r.text,/10\/11/);assert.doesNotMatch(r.text,/dificuldade no sono|Formulários digitais adaptados/);
 const u=report('reumatologia_v2_8',p=>['quickdash_10','quickdash_11'].includes(p.id)?null:2);
 assert.equal(u.entries[0].score,'Incompleto — não calculável');
});
// Executar o leitor real com dependências de UI/storage simuladas, sem servidor nem dados reais.
const raw=readFileSync(new URL('../modules/relatorios/v2/intake-viewer/intake-viewer.js',import.meta.url),'utf8');
const reuma=await import('../modules/intake/configs/reumatologia-v2.js');
const source=raw.replace(/^import .*;$/gm,'').replace(/import\.meta\.url/g,'"https://example.test/modules/viewer.js"').replace(/await import\('\.\.\/\.\.\/\.\.\/intake\/configs\/reumatologia-v2\.js[^']*'\)/,'mockReuma').replace(/export async function /,'async function ');
async function modal({blocked=false,failUpload=false,wrongPatient=false}={}){
 const elements=new Map(),writes=[],reads=[],clipboard=[];let markup='',warning='';
 const make=()=>({dataset:{},hidden:true,textContent:'',disabled:false,innerHTML:'',handlers:{},focus(){this.focused=true},select(){this.selected=true},addEventListener(k,fn){this.handlers[k]=fn},remove(){}});
 const overlay=make();Object.defineProperty(overlay,'innerHTML',{set(v){markup=v},get(){return markup}});overlay.querySelector=id=>{if(!elements.has(id))elements.set(id,make());return elements.get(id)};
 const document={querySelector:()=>null,querySelectorAll:()=>[],head:{appendChild(){}},body:{appendChild(){}},createElement:t=>t==='div'?overlay:make()};
 const cfg=buildReumaConfig('reumatologia_v2_15');const values=cfg.seccoes.flatMap(s=>s.perguntas.map(p=>({question_id:p.id,answer:p.min})));
 const token={id:'synthetic-token',patient_id:'synthetic-patient',clinic_id:'synthetic-clinic',questionnaire_type:cfg.id,status:'completed',completed_at:'2026-07-01T23:30:00Z'};
 const window={sb:{from(name){reads.push(name);const q={select(){return q},eq(){return q},single:async()=>name==='intake_tokens'?{data:wrongPatient?null:token}:{data:{full_name:'Fictício'}},then(resolve){resolve({data:values})},insert:async row=>{writes.push(['insert',row]);return {error:null}}};return q},storage:{from(){return {upload:async(path,blob)=>{writes.push(['upload',path,blob]);return {error:failUpload?{message:'falha simulada'}:null}}}}}}};
 const navigator={clipboard:{writeText:async text=>{if(blocked)throw Error('bloqueado');clipboard.push(text)}}};
 const fn=new Function('document','window','navigator','alert','buildReumaReport','mockReuma','buildShellV2','loadClinicById','loadCurrentDoctor','getVinhetaDataUrl','buildFriendlyFileName','openAndDownloadPdf','buildPatientCard','fetchPrivatePdf','console',source+'\nreturn openIntakeResponseModal;');
 const open=fn(document,window,navigator,msg=>warning=msg,buildReumaReport,reuma,({contentHtml})=>contentHtml,async id=>({id}),async()=>({}),async()=>null,()=>'',()=>{},()=>'',async()=>new Response('synthetic-pdf'),{error(){},warn(){}});
 await open({patientId:'synthetic-patient',clinicId:'synthetic-clinic',tokenRow:token});
 const click=async selector=>{const el=elements.get(selector);await el.handlers.click({currentTarget:el});};
 return {elements,writes,reads,clipboard,click,markup,get warning(){return warning}};
}
test('leitor real com UI simulada: síntese visível, cópia sem gravação, PDF independente',async()=>{
 const m=await modal();assert.match(m.markup,/Guardar PDF no GC/);assert.match(m.markup,/Copiar resultados/);
 const html=m.elements.get('#gcv2-iv-preview-host').innerHTML;assert.match(html,/Síntese clínica automática/);assert.match(html,/BASFI: 0,00\/10/);
 await m.click('#gcv2-iv-copy');assert.equal(m.writes.length,0);assert.match(m.clipboard[0],/BASFI: 0,00\/10/);assert.doesNotMatch(m.clipboard[0],/Fictício|synthetic-patient/);
 await m.click('#gcv2-iv-pdf');assert.deepEqual(m.writes.map(w=>w[0]),['upload','insert']);assert.match(m.writes[1][1].html,/Síntese clínica automática/);assert.doesNotMatch(m.writes[1][1].html,/Copiar resultados/);
 assert.equal(m.elements.get('#gcv2-iv-pdf').textContent,'PDF guardado');assert.equal(m.elements.get('#gcv2-iv-pdf').disabled,true);
});
test('leitor: clipboard bloqueado, falha storage, pedido não autorizado',async()=>{
 const m=await modal({blocked:true,failUpload:true});await m.click('#gcv2-iv-copy');
 assert.equal(m.elements.get('#gcv2-iv-copy-fallback').hidden,false);assert.equal(m.elements.get('#gcv2-iv-copy-text').selected,true);assert.match(m.elements.get('#gcv2-iv-copy-text').value,/BASDAI: 0,00\/10/);assert.equal(m.writes.length,0);
 await m.click('#gcv2-iv-pdf');assert.equal(m.writes.length,1);assert.equal(m.elements.get('#gcv2-iv-pdf').disabled,false);assert.match(m.warning,/Falha no upload/);
 const denied=await modal({wrongPatient:true});assert.match(denied.warning,/não disponível/);assert.ok(!denied.reads.includes('intake_responses'));
});
