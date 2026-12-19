import {test} from 'node:test';
import assert from 'node:assert/strict';
import {intakeLabel,intakeState,toggleIntakeSelection,selectedQuestionnaireType,defaultExpiry,activeIntakes} from '../modules/consulta/v2/consulta-completa/questionarios-model.js';
const ids=['basfi','haq_di','basdai','quickdash'];
const now=new Date('2026-12-18T12:00:00Z');
test('catálogo: todas as 15 combinações reutilizam identificadores v2 existentes',()=>{for(let mask=1;mask<=15;mask++){let selected=new Set();for(let i=0;i<ids.length;i++)if(mask&(1<<i))selected=toggleIntakeSelection(selected,ids[i],true);assert.equal(selectedQuestionnaireType(selected),'reumatologia_v2_'+mask);}});
test('pré-consulta e escalas são mutuamente exclusivas; remoção não altera seleção original',()=>{let selected=toggleIntakeSelection(new Set(),'basfi',true);let pre=toggleIntakeSelection(selected,'pre_consulta_v2',true);assert.deepEqual([...selected],['basfi']);assert.equal(selectedQuestionnaireType(pre),'pre_consulta_v2');let escala=toggleIntakeSelection(pre,'quickdash',true);assert.equal(selectedQuestionnaireType(escala),'reumatologia_v2_8');assert.equal(selectedQuestionnaireType(toggleIntakeSelection(escala,'quickdash',false)),null);assert.equal(selectedQuestionnaireType(new Set(['pre_consulta_v2','quickdash'])),null);assert.equal(selectedQuestionnaireType(toggleIntakeSelection(new Set(),'inventado',true)),null);});
test('histórico conserva designações e versões anteriores',()=>{assert.match(intakeLabel('reumatologia_v1_15'),/versão anterior/);assert.match(intakeLabel('reumatologia_v2_15'),/BASFI.*HAQ-DI.*BASDAI.*QuickDASH/);assert.equal(intakeLabel('pre_consulta'),'Pré-consulta');assert.equal(intakeLabel('pre_consulta_v2'),'Pré-consulta (V2)');});
test('estado concluído prevalece sobre prazo decorrido, demais estados distinguíveis',()=>{const expires_at='2026-12-17T23:59:59Z';assert.equal(intakeState({status:'completed',expires_at},now).key,'complete');assert.equal(intakeState({status:'pending_rgpd',expires_at},now).key,'expired');assert.equal(intakeState({status:'expired',expires_at:'2099-01-01'},now).key,'expired');assert.equal(intakeState({status:'in_progress',expires_at:'2099-01-01'},now).key,'progress');assert.equal(intakeState({status:'pending_rgpd',expires_at:'2099-01-01'},now).key,'wait');});
test('substituição aplica-se apenas aos pedidos ativos da clínica atual',()=>{const rows=[{id:1,clinic_id:'a',status:'pending_rgpd',expires_at:'2099-01-01'},{id:2,clinic_id:'b',status:'in_progress',expires_at:'2099-01-01'},{id:3,clinic_id:'a',status:'completed',expires_at:'2099-01-01'},{id:4,clinic_id:'a',status:'in_progress',expires_at:'2026-12-17'},{id:5,clinic_id:'a',status:'in_progress',expires_at:'2099-01-01'}];assert.deepEqual(activeIntakes(rows,'a',now).map(r=>r.id),[1,5]);});
test('data limite inicial é 15 dias de calendário, incluindo mudança de ano',()=>{const date=new Date(2026,11,18,12);assert.equal(defaultExpiry(date),'2027-01-02');assert.equal(defaultExpiry(date,0),'2026-12-18');});

test('WHODAS: não pode ser selecionada, nem combinada por injeção de IDs',()=>{
  const existing=new Set(['quickdash']);
  for(const id of ['whodas_12','whodas_36']){
    assert.deepEqual([...toggleIntakeSelection(new Set(),id,true)],[]);
    assert.deepEqual([...toggleIntakeSelection(existing,id,true)],['quickdash']);
    assert.equal(selectedQuestionnaireType(new Set([id])),null);
    assert.equal(selectedQuestionnaireType(new Set(['quickdash',id])),null);
    assert.equal(selectedQuestionnaireType(new Set(['pre_consulta_v2',id])),null);
    assert.deepEqual([...toggleIntakeSelection(new Set([id]),id,false)],[]);
  }
  assert.equal(selectedQuestionnaireType(new Set(['whodas_12','whodas_36'])),null);
  assert.equal(selectedQuestionnaireType(new Set(['quickdash','id-inexistente'])),null);
  assert.equal(selectedQuestionnaireType(existing),'reumatologia_v2_8');
});
test('WHODAS: catálogo separado, pesquisável e explicitamente indisponível',async()=>{
  const {CATALOG,matchesInstrument,isSelectableInstrument}=await import('../modules/consulta/v2/consulta-completa/questionarios-model.js');
  const included=CATALOG.filter(x=>x.category==='functional');
  assert.deepEqual(included.map(x=>x.itemCount),[12,36]);
  for(const item of included){
    assert.equal(isSelectableInstrument(item.id),false);
    assert.equal(matchesInstrument(item,'whodas','functional'),true);
    assert.equal(matchesInstrument(item,'incapacidade','all'),true);
    assert.equal(matchesInstrument(item,'WHODAS','reuma'),false);
    assert.equal(matchesInstrument(item,'não existe','all'),false);
  }
  assert.equal(CATALOG.filter(x=>x.category==='reuma').length,4);
});
