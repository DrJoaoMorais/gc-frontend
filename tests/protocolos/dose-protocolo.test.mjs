import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const moduleSource=readFileSync(new URL('../../modules/exercicio/prescricao/dose-protocolo.js',import.meta.url),'utf8');
const {doseProtocoloCompleta,construirDoseIndividual}=await import('data:text/javascript;base64,'+Buffer.from(moduleSource).toString('base64'));
for (const dose of [{},{load:1},{sets:2},{sets:2,reps_fixed:8},{sets:2,rest_set:30,duration_series:[{duration_sec:10}]},{sets:2,rest_set:30,series:[{reps:8}]},{sets:2,rest_set:30,reps_min:12,reps_max:8}]) assert.equal(doseProtocoloCompleta(dose),false);
const reps=construirDoseIndividual({sets:'2',mode:'reps',amount:'8',rest:'60',instruction:'Sem peso, até à amplitude autorizada.'});
const timed=construirDoseIndividual({sets:'3',mode:'seconds',amount:'10',rest:'30',instruction:'Contração suave, sem movimento.'});
assert.equal(doseProtocoloCompleta(reps),true);assert.equal(doseProtocoloCompleta(timed),true);
assert.equal(reps.duration_series,null);assert.equal(timed.series,null);
for (const patch of [{sets:''},{amount:0},{rest:''},{rest:-1},{amount:1.5},{mode:'anything'},{instruction:' '}]) assert.throws(()=>construirDoseIndividual({sets:'2',mode:'reps',amount:'8',rest:'60',instruction:'Individual',...patch}));
const source=readFileSync(new URL('../../modules/exercicio/prescricao/prescricao.js',import.meta.url),'utf8');
const extract=(start,end)=>source.slice(source.indexOf('function '+start),source.indexOf('function '+end,source.indexOf('function '+start)));
const make=source.slice(source.indexOf('const PATOLOGIA_CHAVES_DOSE'),source.indexOf('// "Avançar para prescrição"'));
const ctx=vm.createContext({doseProtocoloCompleta,exercicioUsaTempoPorDefeito:()=>true,textoParaDoente:x=>x,conteudoParaDoente:x=>x});
vm.runInContext(make,ctx);
assert.throws(()=>ctx.criarItemPatologia({name:'Exercício sem dose'},{prescription_defaults:{}}));
const original=JSON.stringify(reps);
const item=ctx.criarItemPatologia({name:'Exercício contado'},{prescription_defaults:reps});
assert.equal(item.duration_series,null);assert.equal(item.series.length,2);assert.equal(item.series[0].reps,8);assert.equal(JSON.stringify(reps),original);
const timeItem=ctx.criarItemPatologia({name:'Isométrico'},{prescription_defaults:timed});
assert.equal(timeItem.series,null);assert.equal(timeItem.duration_series.length,3);
// A seleção sem dose não cria sessão; cancelar não altera seleção, plano ou histórico.
let asked=0,created=0,answer;
const info={prescription_defaults:{},clinical_note:'Nota original'};
const state={biblioteca:false,protocolos:[{id:'p',name:'P'}],protocoloId:'p',fases:[{id:'f',name:'F',data:{}}],faseId:'f'};
const transfer=vm.createContext({doseProtocoloCompleta,pedirDosesIndividuais:async()=>{asked++;return answer;},_patologia:state,_state:{patient:{}},agruparSelecaoPatologiaPorLocal:()=>new Map([['Casa',[{ex:{name:'A'},info}]]]),criarItemPatologia:()=>{created++;return {};},orientacaoParaSessao:()=>({}),listaCuidadosEspecificosPatologia:()=>[],recomendacoesParaSessao:()=>'',aplicarPatologiaPendenteAoEstado:()=>{},renderStep2:()=>{},renderStep1:()=>{},console});
transfer._patologia.surgicalModifiers = {};
Object.assign(transfer, {
  _embeddedCare:null, ombroEmSeguimento:()=>false, bankartAbertoNoEditor:()=>false,
  modeloOmbroAtual:()=>null, faseParaDoenteOmbro:f=>f, botoesPubalgia:()=>'',
});
vm.runInContext('async '+extract('avancarParaPrescricaoPatologia()','aplicarPatologiaPendenteAoEstado()'),transfer);
answer=null;await transfer.avancarParaPrescricaoPatologia();await new Promise(r=>setTimeout(r,0));
assert.equal(asked,1);assert.equal(created,0);assert.deepEqual(info.prescription_defaults,{});
answer=[{dose:reps,instruction:'Carga individual autorizada'}];await transfer.avancarParaPrescricaoPatologia();await new Promise(r=>setTimeout(r,0));
assert.equal(asked,2);assert.equal(created,1);assert.equal(info.prescription_defaults.series.length,2);
console.log('Dose: ausência/partes inválidas bloqueadas; dose expressa, cancelamento, transferência e modo coerente: OK');

const maintained=construirDoseIndividual({sets:2,mode:'reps',amount:10,rest:30,instruction:'Manter posição ensinada',previous:{sets:2,reps_fixed:10,pausa_superior_s:5}});
assert.equal(maintained.pausa_superior_s,5);
const changedMode=construirDoseIndividual({sets:2,mode:'seconds',amount:10,rest:30,instruction:'Exposição temporizada',previous:{sets:2,reps_fixed:10,pausa_superior_s:5}});
assert.equal(changedMode.pausa_superior_s,0);
console.log('Dose parcial: preserva manutenção no mesmo modo e limpa parâmetros incompatíveis ao mudar: OK');
