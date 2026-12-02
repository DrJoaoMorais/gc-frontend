const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../modules/exercicio/prescricao/prescricao.js'), 'utf8');
const start = source.indexOf('function modeloProtocoloOmbro(');
const end = source.indexOf('function regrasExercicioPatologia(', start);
const script = new vm.Script(source.slice(start, end));
const normalize = text => String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function setup(name, phase, week, modifiers) {
  const context = vm.createContext({
    _state: { exercisesCatalog: [{ id: 'ex', name }] },
    _patologia: { faseId: 'fase', fases: [{ id: 'fase', phase_order: phase }], surgicalModifiers: modifiers },
    normalizarPesquisaPatologia: normalize,
    semanasPosCirurgiaPatologia: () => week,
    eProtocoloCoifa: () => false,
    eProtocoloBankart: () => false,
  });
  script.runInContext(context);
  return context;
}

test('routes anatomical and reverse arthroplasty to different protocol modes', () => {
  const { modeloProtocoloOmbro } = setup('', 1, 0, {});
  const cirurgia = { kind: 'cirurgico', region: 'ombro' };
  assert.equal(modeloProtocoloOmbro({ ...cirurgia, name: 'Artroplastia Anatómica do Ombro (TSA)' }), 'tsa');
  assert.equal(modeloProtocoloOmbro({ ...cirurgia, name: 'Artroplastia Invertida do Ombro (RSA)' }), 'rsa');
});

test('withholds the wand in protection and before week 8', () => {
  for (const [phase, week, blocked] of [[1, 8, true], [2, 7, true], [2, 8, false]]) {
    const { regrasExercicioArtroplastia } = setup('Elevação com bastão', phase, week, {});
    assert.equal(regrasExercicioArtroplastia('ex', 'tsa').some(r => r.bloqueado), blocked);
  }
});

test('osteotomy conditions internal rotation and instability extends the RSA restriction', () => {
  const tsa = setup('Rotação interna de ombro com elástico', 3, 12, { osteotomia: true });
  assert.match(tsa.regrasExercicioArtroplastia('ex', 'tsa')[0].detalhe, /consolidação/);
  const rsa = setup('Rotação interna com toalha atrás das costas', 3, 14, { instabilidade: true });
  assert.equal(rsa.regrasExercicioArtroplastia('ex', 'rsa').some(r => r.bloqueado), true);
});

test('protected mobility and distal movement remain selectable in phase 1', () => {
  const passive = setup('Flexão do ombro com deslizamento na mesa', 1, 1, { tuberosidades: true });
  assert.equal(passive.regrasExercicioArtroplastia('ex', 'rsa').some(r => r.bloqueado), false);
  const distal = setup('Mobilidade de mão e punho com membro superior apoiado', 1, 1, {});
  assert.equal(distal.regrasExercicioArtroplastia('ex', 'rsa').length, 0);
});
