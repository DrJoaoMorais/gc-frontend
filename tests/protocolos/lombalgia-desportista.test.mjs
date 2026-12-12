import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AQUECIMENTO, CIRCUITOS_LOMBALGIA, blocosLombalgia, circuitoLombalgiaNoDia,
  exerciciosLombalgiaEmFalta,
} from '../../modules/exercicio/prescricao/lombalgia-desportista.mjs';
import { compilarForca, erroForca, sessaoForcaGuardada, tempoForca } from '../../modules/exercicio/prescricao/forca-blocos.js';
import { renderBlocosForca } from '../../modules/exercicio/prescricao/forca-editor.js';
import { sessoesLombalgiaDaSemana } from '../../modules/exercicio/acompanhamento/lombalgia-pt.mjs';

test('calendário conserva as duas distribuições e o domingo livre', () => {
  const dias = Array.from({ length: 7 }, (_, i) => '2026-12-' + (14 + i));
  assert.deepEqual(dias.map(dia => circuitoLombalgiaNoDia(dia, false)), ['A', 'B', 'A', 'B', 'A', 'B', null]);
  assert.deepEqual(dias.map(dia => circuitoLombalgiaNoDia(dia, true)), ['A', 'B', 'C', 'A', 'C', 'B', null]);
});

test('circuitos preservam ordem, dose, aquecimento e três voltas', () => {
  const todas = [...AQUECIMENTO, ...CIRCUITOS_LOMBALGIA.A, ...CIRCUITOS_LOMBALGIA.B];
  const catalogo = todas.map(ex => ({ id: ex.id, photo_url: '/' + ex.id }));
  assert.deepEqual(exerciciosLombalgiaEmFalta(catalogo), []);
  assert.deepEqual(exerciciosLombalgiaEmFalta(catalogo.slice(1)), ['Mobilidade pélvica']);
  for (const [letra, exercicios] of Object.entries(CIRCUITOS_LOMBALGIA)) {
    const blocks = blocosLombalgia(letra, catalogo, () => 'id');
    assert.equal(erroForca(blocks), '');
    const [aquecimento, circuito] = compilarForca(blocks);
    assert.deepEqual(blocks[0].items.map(item => item.strength_series.length), [2, 2, 2]);
    assert.deepEqual(aquecimento.intervals.filter(i => i.exercise_id === AQUECIMENTO[1].id).map(i => i.duration_sec), [30, 30, 30, 30]);
    for (const volta of [1, 2, 3]) {
      const passos = circuito.intervals.filter(i => i.round_index === volta && i.type === 'trabalho');
      assert.deepEqual([...new Set(passos.map(i => i.exercise_id))], exercicios.map(ex => ex.id));
      assert.ok(passos.every(i => i.photo_url));
    }
    assert.equal(circuito.intervals.filter(i => i.type === 'descanso' && i.duration_sec === 60 && i.duration_max_s === 90).length, 2);
    assert.equal(circuito.intervals.filter(i => i.type === 'descanso' && i.duration_sec === 30).length, 3 * (exercicios.length - 1));
    const estimate = tempoForca(blocks);
    assert.ok(estimate.maxSeconds > estimate.seconds);
    assert.equal(estimate.incomplete, false);
  }
  assert.equal(CIRCUITOS_LOMBALGIA.A[2].dose, '10–12 repetições por lado');
  assert.equal(CIRCUITOS_LOMBALGIA.B[0].dose, '8 repetições por lado, com pausa de 5 s');
});

test('edição da série e da unidade é refletida no instantâneo usado pelo link', () => {
  const todas = [...AQUECIMENTO, ...CIRCUITOS_LOMBALGIA.A, ...CIRCUITOS_LOMBALGIA.B];
  const catalogo = todas.map(ex => ({ id: ex.id, photo_url: '/' + ex.id, tecnica_info: { execucao: ['Devagar.'], dicas: ['Movimento pequeno.'] } }));
  let id = 0;
  const strength_blocks = blocosLombalgia('A', catalogo, () => String(++id));
  const [bacia, flexores] = strength_blocks[0].items;
  bacia.strength_series[0] = { value: 12, tempo_concentrico_s: 2, tempo_excentrico_s: 3, pausa_superior_s: 1 };
  flexores.strength_series[0].value = 40;
  const interfaceClinica = renderBlocosForca(strength_blocks, bacia.item_id);
  assert.match(interfaceClinica, /Definir ritmo desta série/);
  assert.match(interfaceClinica, /Execução correta/);
  assert.match(interfaceClinica, /Dicas.*Movimento pequeno/);
  assert.match(interfaceClinica, /Ajustes da máquina/);
  const enviado = sessaoForcaGuardada({ strength_blocks, modality: 'Circuito', training_block: { category: 'lombalgia-desportista' } });
  assert.equal(enviado.modality, 'Circuito');
  const [first, second, ...timed] = enviado.blocks[0].intervals;
  assert.equal(first.duration_sec, 72);
  assert.equal(first.prescribed_value, 12);
  assert.equal(second.duration_sec, 60);
  assert.deepEqual(timed.slice(0, 4).map(i => i.duration_sec), [40, 40, 30, 30]);
  assert.match(timed[0].label, /lado direito/);
  assert.match(timed[1].label, /lado esquerdo/);
  assert.equal(first.photo_url, '/' + bacia.exercise_id);
  assert.deepEqual(first.tecnica_info.dicas, ['Movimento pequeno.']);
  assert.deepEqual(compilarForca(JSON.parse(JSON.stringify(enviado.strength_blocks))), enviado.blocks);
});

test('portal oferece apenas sessões e destinos válidos da semana selecionada', () => {
  const session = (date, id, fields) => ({ date, training_block: { id, category: 'lombalgia-desportista', ...fields } });
  const a = session('2026-12-14', 'A', { pt_template: [{ name: 'C' }] });
  const b = session('2026-12-19', 'B');
  const c = session('2026-12-18', 'C');
  const seguinte = session('2026-12-21', 'A');
  const outro = session('2026-12-17', 'B', { category: 'outro' });
  assert.deepEqual(sessoesLombalgiaDaSemana({ sessions: [b, a, outro, seguinte, c] }, '2026-12-18', '2026-12-17'), {
    sessoes: [a, c, b], pt: [c], destinos: [b], porMarcar: true,
  });
});
