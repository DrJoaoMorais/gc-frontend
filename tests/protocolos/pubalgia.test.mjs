import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {doseProtocoloCompleta} from '../../modules/exercicio/prescricao/dose-protocolo.js';
import {orientacaoParaSessao} from '../../modules/exercicio/prescricao/recomendacoes.js';
const root=new URL('../../',import.meta.url);
const sql=readFileSync(new URL('docs/protocolos/pubalgia-20261213/aplicar.sql',root),'utf8');
const [novos,[protocolo],fases,ligacoes]=sql.split('$gc$').filter((s,i)=>i%2).map(s=>JSON.parse(s));
test('Pubalgia — imagens e cinco secções de técnica',()=>{
 assert.equal(novos.length,14);
 for(const ex of novos){
  assert(ex.is_active && existsSync(new URL('.'+new URL(ex.photo_url).pathname,root)));
  for(const key of ['posicao_inicial','execucao','pontos_chave','erros_comuns','dicas'])assert(ex.tecnica_info[key][0].trim());
 }
});
test('Pubalgia — dose individual, circuitos separados e progressões opcionais',()=>{
 assert.equal(new Set(ligacoes.map(l=>l.exercise_id)).size,21);
 assert.equal(fases.length,3);
 for(const fase of fases){
  assert.equal(fase.protocol_id,protocolo.id);
  const rows=ligacoes.filter(l=>l.phase_id===fase.id);
  assert(rows.every(l=>doseProtocoloCompleta(l.prescription_defaults)));
  const {A,B}=fase.data.circuitos_pubalgia;
  assert.notDeepEqual(A,B);
  for(const ids of [A,B]){
   assert(ids.length>=5&&ids.length<=6);
   assert(ids.every(id=>rows.some(l=>l.exercise_id===id&&!l.is_optional)));
  }
  for(const row of rows.filter(r=>r.is_optional))assert(![...A,...B].includes(row.exercise_id));
  assert.doesNotMatch(JSON.stringify(orientacaoParaSessao(fase)),/epifisiólise/);
 }
});
