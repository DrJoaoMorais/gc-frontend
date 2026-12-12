// Modelo único de força. Os intervalos compilados são a sequência do leitor do doente.
import { editarBlocosCircuito } from './circuito-tempo.js';

const copy = value => structuredClone(value);
const finite = (value, minimum = 0) => typeof value === 'number' && Number.isFinite(value) && value >= minimum;
const cadenceKeys = ['tempo_concentrico_s', 'pausa_superior_s', 'tempo_excentrico_s', 'pausa_inferior_s'];

function cadenciaPorFase(item, set = {}) {
  return Object.fromEntries(cadenceKeys.map(key => [key, set[key] ?? item[key] ?? 0]));
}

export function cadenciaForca(item, set) {
  const values = Object.values(cadenciaPorFase(item, set));
  return values.some(value => finite(value, 0) && value > 0)
    ? values.reduce((sum, value) => sum + (finite(value) ? value : 0), 0) : finite(item.tempo_exercicio_s, Number.MIN_VALUE) ? item.tempo_exercicio_s : null;
}

export function novoBlocoForca(id, type = 'series') {
  return { block_id: id(), type, name: type === 'circuit' ? 'Circuito' : 'Exercícios por séries', rounds: 1, rest_between_rounds_s: 0, items: [] };
}

export function itemForca(source, id) {
  const item = { ...copy(source), item_id: source.item_id || id() };
  const timed = source.measure === 'time' || source.duration_sec > 0 || source.duration_series?.length > 0;
  item.dose_unit = timed ? 'time' : 'reps';
  if (timed) {
    item.strength_series = source.strength_series ? copy(source.strength_series)
      : (source.duration_series?.length ? source.duration_series : Array.from({ length: source.sets || 1 }, () => ({ duration_sec: source.duration_sec ?? source.value ?? null })))
        .map(set => ({ ...set, value: set.duration_sec, load: set.load ?? source.load ?? null }));
  } else {
    item.strength_series = source.strength_series ? copy(source.strength_series)
      : (source.series?.length ? source.series : Array.from({ length: source.sets || 1 }, () => ({ reps: source.reps_fixed ?? source.value ?? null, reps_min: source.reps_min, reps_max: source.reps_max, load: source.load ?? null })))
        .map(set => ({ ...set, value: set.reps ?? null, load: set.load ?? source.load ?? null }));
  }
  item.strength_series.forEach(set=>{ delete set.reps; delete set.duration_sec; });
  ['series','duration_series','duration_sec','sets','reps_fixed','reps_min','reps_max','load','value','measure','rest_after_s'].forEach(key=>delete item[key]);
  item.rest_set = source.rest_set ?? (item.strength_series.length === 1 ? 0 : null);
  item.rest_next = source.rest_next ?? source.rest_after_s ?? null;
  return item;
}

export function prepararForca(session, catalog, id) {
  if (Array.isArray(session.strength_blocks)) return session.strength_blocks;
  const blocks = [];
  if (session.kind === 'list') {
    const block = novoBlocoForca(id);
    block.items = (session.items || []).map(item => itemForca(item, id));
    blocks.push(block);
  } else {
    const converted = editarBlocosCircuito(session.blocks || [], id);
    converted.forEach(block => {
      if (Array.isArray(block.intervals) || block.tipo === 'fixed') {
        blocks.push({ block_id: block.block_id || id(), type: 'legacy', name: block.name || 'Bloco guardado', original: copy(block._originalBlock || (block.tipo === 'fixed'
          ? { block_id: block.block_id, name: block.name, intervals: [{ type: 'mobilizacao', label: block.name, duration_sec: block.duration_sec }] } : block)) });
        return;
      }
      const convertedBlock = {
        block_id: block.block_id || id(), type: 'circuit', name: block.name || 'Circuito',
        rounds: block.rounds, rest_between_rounds_s: block.rest_between_rounds_s ?? 0,
        items: (block.exercicios || []).map(ex => {
          const cat = catalog.find(item => item.id === ex.exercise_id) || {};
          return itemForca({ ...cat, ...ex, exercise_id: ex.exercise_id, name: ex.name,
            tempo_concentrico_s: cat.tempo_concentrico_s ?? null, tempo_excentrico_s: cat.tempo_excentrico_s ?? null,
            rest_next: ex.rest_after_s, sets: 1 }, id);
        }),
      };
      if (block._originalBlock) {
        convertedBlock.original = copy(block._originalBlock);
        convertedBlock.original_signature = signature(convertedBlock);
      }
      blocks.push(convertedBlock);
    });
  }
  if (!blocks.length) blocks.push(novoBlocoForca(id));
  session.strength_blocks = blocks;
  return blocks;
}

function signature(block) {
  const { original, original_signature, ...editable } = block;
  return JSON.stringify(editable);
}

export function erroForca(blocks) {
  if (!blocks?.length) return 'Adicione pelo menos um bloco.';
  for (const [blockIndex, block] of blocks.entries()) {
    if (block.type === 'legacy') continue;
    if (!block.items.length) return 'Adicione exercícios ao bloco ' + block.name + '.';
    if (block.type === 'circuit' && (!Number.isInteger(block.rounds) || block.rounds < 1 || block.rounds > 1000 || !finite(block.rest_between_rounds_s))) return 'Defina as voltas e o descanso entre voltas.';
    if (block.type === 'circuit' && block.rest_between_rounds_max_s != null && !finite(block.rest_between_rounds_max_s, block.rest_between_rounds_s)) return 'Confirme o limite do descanso entre voltas.';
    for (const [itemIndex, item] of block.items.entries()) {
      const label = item.name || 'Exercício';
      if (!item.exercise_id || !item.strength_series.length) return 'Escolha o exercício e pelo menos uma série.';
      for (const set of item.strength_series) {
        const range = item.dose_unit === 'reps' && Number.isInteger(set.reps_min) && Number.isInteger(set.reps_max) && set.reps_min > 0 && set.reps_max >= set.reps_min;
        if (!finite(set.value, Number.MIN_VALUE) && !range) return label + ' — preencha a dose em todas as séries.';
        if (item.dose_unit === 'reps' && !range && !Number.isInteger(set.value)) return label + ' — use repetições inteiras.';
        if (set.load != null && !finite(set.load)) return label + ' — confirme a carga.';
        if (cadenceKeys.some(key => set[key] != null && !finite(set[key]))) return label + ' — confirme a cadência da série.';
        if (item.dose_unit === 'time' && set.duration_max_s != null && !finite(set.duration_max_s, set.value)) return label + ' — confirme o limite de segundos.';
        if (item.dose_unit === 'reps' && set.pausa_superior_max_s != null &&
            !finite(set.pausa_superior_max_s, set.pausa_superior_s ?? item.pausa_superior_s ?? 0)) return label + ' — confirme o limite da pausa.';

      }
      if (item.strength_series.slice(0,-1).some(set => !finite(Object.hasOwn(set, 'rest_after_s') ? set.rest_after_s : item.rest_set))) return label + ' — defina o descanso entre séries (0 para sem descanso).';
      if ((itemIndex < block.items.length - 1 || blockIndex < blocks.length - 1) && !finite(item.rest_next)) return label + ' — defina o descanso entre exercícios (0 para sem descanso).';
      if (cadenceKeys.some(key => item[key] != null && !finite(item[key]))) return label + ' — confirme a cadência.';
    }
  }
  return '';
}

export function compilarForca(blocks) {
  const result = [];
  blocks.forEach((block, blockIndex) => {
    if (block.type === 'legacy' || (block.original && block.original_signature === signature(block))) {
      result.push(copy(block.original));
      return;
    }
    const intervals = [];
    const rounds = block.type === 'circuit' ? block.rounds : 1;
    const addRest = (seconds, label, context, restKind, maxSeconds = seconds) => {
      if (seconds > 0 || maxSeconds > 0) intervals.push({ ...context, type: 'descanso', label, duration_sec: seconds, rest_kind: restKind, ...(maxSeconds > seconds ? { duration_max_s: maxSeconds } : {}) });
    };
    for (let round = 1; round <= rounds; round++) {
      block.items.forEach((item, exerciseIndex) => {
        const common = {
          exercise_id: item.exercise_id, exercise_name: item.name,
          photo_url: item.photo_url || null, video_url: item.video_url || null,
          tecnica_info: copy(item.tecnica_info || null), tecnica_notas: item.tecnica_notas || null,
          prescription_note: item.prescription_note || null,
          machine_position: item.machine_position || null,
          machine_seat_height: item.machine_seat_height || null,
          machine_other: item.machine_other || null,
          exercise_index: exerciseIndex + 1, exercise_total: block.items.length,
          round_index: round, round_total: rounds,
        };
        item.strength_series.forEach((set, setIndex) => {
          const timed = item.dose_unit === 'time';
          const cadence = cadenciaPorFase(item, set);
          const repSeconds = cadenciaForca(item, set);
          const alternados = !timed && item.movimentos_alternados;
          const combined = alternados ? 2 : 1;
          const reps = set.value ?? set.reps_max;
          const previewMin = item.dose_flexivel ? set.value ?? set.reps_min : reps;
          const seconds = timed ? set.value : repSeconds == null ? 0 : previewMin * repSeconds * combined;
          const maxHold = Math.max(cadence.pausa_superior_s, set.pausa_superior_max_s ?? 0);
          const secondsMax = timed ? set.duration_max_s ?? seconds
            : repSeconds == null ? 0 : reps * (repSeconds + maxHold - cadence.pausa_superior_s) * combined;
          const context = { ...common, set_index: setIndex + 1, set_total: item.strength_series.length };
          const lados = item.dose_por_lado && !alternados
            ? item.direcoes ? ['primeira direção', 'direção oposta'] : ['lado direito', 'lado esquerdo']
            : [null];
          for (const lado of lados) {
            const ritmo = maxHold > cadence.pausa_superior_s ? 'Pausa de ' + cadence.pausa_superior_s + '–' + maxHold + ' s por repetição.' : '';
            const dose = set.value ?? (set.reps_min != null ? set.reps_min + '–' + set.reps_max : '');
            const alternar = alternados ? dose + (timed ? ' s' : ' repetições') + ' por lado. Alterne os lados.' : '';
            const label = [item.name, lado, timed && secondsMax > seconds ? seconds + '–' + secondsMax + ' s' : null].filter(Boolean).join(' · ');
            intervals.push({
              ...context, type: 'trabalho', label, duration_sec: seconds,
              ...(secondsMax > seconds ? { duration_max_s: secondsMax } : {}),
              prescribed_measure: item.dose_unit, prescribed_value: set.value == null ? null : set.value * combined,
              prescribed_reps_min: timed || set.reps_min == null ? null : set.reps_min * combined,
              prescribed_reps_max: timed || set.reps_max == null ? null : set.reps_max * combined,
              load: set.load ?? null, cadence,
              prescription_note: [context.prescription_note, alternar, ritmo].filter(Boolean).join(' ') || null,
              manual_reps: !timed && (repSeconds == null || set.value == null || maxHold > cadence.pausa_superior_s),
            });
          }
          if (setIndex < item.strength_series.length - 1) addRest(set.rest_after_s ?? item.rest_set, 'Descanso entre séries', context, 'set');
        });
        if (exerciseIndex < block.items.length - 1) addRest(item.rest_next, 'Descanso entre exercícios', common, 'exercise');
      });
      if (round < rounds) {
        const { rest_between_rounds_s: min, rest_between_rounds_max_s: max } = block;
        const label = max > min ? 'Descanso entre voltas · ' + min + '–' + max + ' s' : 'Descanso entre voltas';
        addRest(min, label, { round_index: round, round_total: rounds }, 'round', max);
      }
    }
    const last = block.items.at(-1);
    if (last && blockIndex < blocks.length - 1) addRest(last.rest_next, 'Descanso entre blocos', {}, 'block');
    result.push({ block_id: block.block_id, name: block.name, intervals });
  });
  return result;
}

export function tempoForca(blocks) {
  const intervals = compilarForca(blocks).flatMap(block => block.intervals || []);
  const pending = [];
  const addPending = (name, reason) => {
    if (!pending.some(entry => entry.name === name && entry.reason === reason)) pending.push({ name, reason });
  };
  blocks.forEach((block, blockIndex) => {
    if (block.type === 'legacy') {
      (block.original?.intervals || []).forEach(interval => {
        if (interval.manual_reps) addPending(interval.exercise_name || interval.label || block.name, 'repetições sem tempo definido');
      });
      return;
    }
    if (block.type === 'circuit') {
      if (!Number.isInteger(block.rounds) || block.rounds < 1) addPending(block.name, 'número de voltas');
      if (block.rounds > 1 && !finite(block.rest_between_rounds_s)) addPending(block.name, 'descanso entre voltas');
    }
    block.items.forEach((item, itemIndex) => {
      const name = item.name || 'Exercício';
      item.strength_series.forEach((set, setIndex) => {
        if (item.dose_unit === 'time') {
          if (!finite(set.value, Number.MIN_VALUE)) addPending(name, 'segundos por série');
        } else {
          const range = Number.isInteger(set.reps_min) && set.reps_min > 0 && Number.isInteger(set.reps_max) && set.reps_max >= set.reps_min;
          if (!finite(set.value, Number.MIN_VALUE) && !range) addPending(name, 'repetições por série');
          if (cadenciaForca(item, set) == null) addPending(name, 'cadência por repetição');
          if (!item.dose_flexivel && set.value == null && range && set.reps_min !== set.reps_max) addPending(name, 'intervalo de repetições');
        }
        if (setIndex < item.strength_series.length - 1 && !finite(Object.hasOwn(set, 'rest_after_s') ? set.rest_after_s : item.rest_set)) addPending(name, 'descanso entre séries');
      });
      if ((itemIndex < block.items.length - 1 || blockIndex < blocks.length - 1) && !finite(item.rest_next)) addPending(name, 'descanso entre exercícios');
    });
  });
  return {
    seconds: intervals.reduce((sum, interval) => sum + (finite(interval.duration_sec) ? interval.duration_sec : 0), 0),
    maxSeconds: intervals.reduce((sum, interval) => sum + (interval.duration_max_s ?? (finite(interval.duration_sec) ? interval.duration_sec : 0)), 0),
    incomplete: pending.length > 0,
    pending,
  };
}

// Por exercício e por volta: inclui as séries e os seus descansos, sem a transição seguinte.
export function tempoExercicioForca(item) {
  return tempoForca([{ type: 'series', name: item.name, items: [item] }]);
}

export function sessaoForcaGuardada(session) {
  return {
    ...session, kind: 'circuit', modality: session.training_block?.category === 'lombalgia-desportista' ? session.modality : 'Ginásio', execution_mode: 'guided',
    strength_version: 1, strength_blocks: copy(session.strength_blocks),
    blocks: compilarForca(session.strength_blocks),
  };
}

