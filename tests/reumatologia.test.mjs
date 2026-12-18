import {test} from 'node:test';
import assert from 'node:assert/strict';
import {SCALE_CATALOG, questionnaireType,parseScaleType,buildReumaConfig,getScore,scoreSummary,isValidScaleAnswer} from '../modules/intake/configs/reumatologia-v1.js';

test('15 combinações distintas, round-trip e seleção apenas das escalas pedidas',()=>{
  for(let mask=1;mask<=15;mask++){
    const ids=SCALE_CATALOG.filter(s=>mask&s.bit).map(s=>s.id);
    const type=questionnaireType(ids);
    assert.equal(type,'reumatologia_v1_'+mask);
    assert.deepEqual(parseScaleType(type).map(s=>s.id),ids);
    assert.deepEqual(buildReumaConfig(type).seccoes.map(s=>s.id),ids);
  }
  for(const invalid of ['reumatologia_v1_0','reumatologia_v1_16','reumatologia_v1_01','../x',null])assert.equal(parseScaleType(invalid),null);
  assert.throws(()=>questionnaireType([]));
  assert.throws(()=>questionnaireType(['basfi','outro']));
});
const c=buildReumaConfig('reumatologia_v1_15');
const sec=id=>c.seccoes.find(s=>s.id===id);
const all=(s,f)=>Object.fromEntries(s.perguntas.map((p,i)=>[p.id,f(p,i)]));
test('BASFI — média, mínimos, máximos, respostas obrigatórias',()=>{
 const s=sec('basfi'); const a=all(s,(_,i)=>i);
 assert.equal(getScore(s,a),4.5);
 assert.equal(getScore(s,all(s,()=>10)),10);
 assert.equal(getScore(s,all(s,()=>0)),0);
 delete a.basfi_1;assert.equal(getScore(s,a),null);
});
test('BASDAI — minutos convertidos; média das duas dimensões de rigidez',()=>{
 const s=sec('basdai');
 const a={basdai_1:2,basdai_2:3,basdai_3:4,basdai_4:5,basdai_5:8,basdai_6_min:60};
 assert.equal(getScore(s,a),4.1);
 assert.equal(getScore(s,all(s,p=>p.max)),10);
 assert.equal(getScore(s,all(s,()=>0)),0);
 a.basdai_6_min=121;assert.equal(getScore(s,a),null);
});
test('HAQ-DI — máximo de cada domínio, ajuste por ajuda e resultado global',()=>{
 const s=sec('haq_di');
 const a=all(s,()=>0);a.haq_2=1;a.haq_apoio_1=1;a.haq_4=3;a.haq_apoio_2=1;
 assert.equal(getScore(s,a),0.625);
 assert.equal(getScore(s,all(s,p=>p.binary?1:3)),3);
 assert.equal(getScore(s,all(s,()=>0)),0);
 delete a.haq_20;assert.equal(getScore(s,a),0.625);
 delete a.haq_apoio_6;delete a.haq_apoio_7;assert.equal(getScore(s,a),0.833);
 delete a.haq_apoio_8;assert.equal(getScore(s,a),null);
 assert.match(s.intro,/não constitui uma tradução validada/);
});
test('QuickDASH — item de transporte, 10 respostas válidas, 1 em falta',()=>{
 const s=sec('quickdash');assert.match(s.perguntas[2].label,/Transporte/);
 const a=all(s,()=>3);assert.equal(getScore(s,a),50);
 delete a.quickdash_11;assert.equal(getScore(s,a),50);
 delete a.quickdash_10;assert.equal(getScore(s,a),null);
 assert.equal(getScore(s,all(s,()=>1)),0);assert.equal(getScore(s,all(s,()=>5)),100);
});
test('Validação de tipos e intervalos, não interpreta valores ausentes como zero',()=>{
 const p=sec('basfi').perguntas[0];
 for(const invalid of [null,undefined,'0',-1,11,NaN,Infinity,0.12])assert.equal(isValidScaleAnswer(p,invalid),false);
 assert.equal(isValidScaleAnswer(p,0.3),true);
 assert.equal(scoreSummary(c,{}).filter(x=>x.value===null).length,4);
});
test('IDs sem colisões e referências HTTPS',()=>{
 const keys=c.seccoes.flatMap(s=>s.perguntas.map(p=>p.id));
 assert.equal(keys.length,new Set(keys).size);
 assert.equal(keys.length,55);
 assert.ok(c.seccoes.every(s=>s.source.startsWith('https://')));
});
