import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {doseProtocoloCompleta} from '../../modules/exercicio/prescricao/dose-protocolo.js';
const read = file => readFileSync(new URL('../../'+file,import.meta.url),'utf8');
const [novos,[protocolo],fases,ligacoes]=read('docs/protocolos/entorse-tornozelo-20261213/aplicar.sql').split('$gc$').filter((_,i)=>i%2).map(s=>JSON.parse(s));
const rows = fase => ligacoes.filter(x=>x.phase_id===fase.id);
test('Entorse lateral — fases, doses e imagens dos três desafios',()=>{
  assert(protocolo.data.entorse_lateral);
  assert.deepEqual(fases.map(f=>rows(f).length),[6,10,10]);
  assert(ligacoes.every(x=>x.is_optional && doseProtocoloCompleta(x.prescription_defaults)));
  for(const row of rows(fases[2]).slice(2,5)){
    const ex=novos.find(e=>e.id===row.exercise_id);
    assert.equal(read(new URL(ex.photo_url).pathname.slice(1)).slice(0,4),'RIFF');
    assert(ex.tecnica_info.execucao.length && row.clinical_note);
  }
  assert.equal(rows(fases[2])[5].prescription_defaults.duration_series.length,6);
});
test('Fase desportiva inicia vazia, permite selecionar e não herda a fase anterior',async()=>{
  const src=read('modules/exercicio/prescricao/prescricao.js');
  const pat={fases};
  const sb={from:()=>({select:()=>({eq:(_,id)=>({order:()=>({data:rows(fases.find(f=>f.id===id))})})})})};
  const api=Function('_patologia','window','_state',`
    const renderPatologiaBody=()=>{}, regrasExercicioPatologia=()=>[], circuitosPubalgia=()=>null;
    ${src.slice(src.indexOf('function faseEntorseAtual'),src.indexOf('function circuitosPubalgia'))}
    ${src.slice(src.indexOf('function definirSelecaoExercicioPatologia'),src.indexOf('function alternarSelecaoExercicioPatologia'))}
    return [carregarExerciciosFasePatologia,definirSelecaoExercicioPatologia];
  `)(pat,{sb},{exercisesCatalog:ligacoes.map(l=>({id:l.exercise_id}))});
  await api[0](fases[1].id);
  assert.equal(pat.selecionados.size,10);
  await api[0](fases[2].id);
  assert.equal(pat.selecionados.size,0);
  api[1](pat.exercicios[2].exercise_id);
  assert.equal(pat.selecionados.size,1);
  assert.match([...pat.selecionados.values()][0].doseInstruction,/ida e volta/);
});
