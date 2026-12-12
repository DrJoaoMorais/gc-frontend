export const PROGRAMA_LOMBALGIA = 'lombalgia-desportista';
export const TITULO_LOMBALGIA = 'Lombalgia — Doente desportista';

const exercicio = (id, name, dose, measure, min, max = min, lados = 1) => ({
  id, name, dose, measure, min, max, lados,
});

export const AQUECIMENTO = [
  exercicio('52750a97-2fb5-50a0-ac07-b6101e28b23c', 'Mobilidade pélvica', '15 repetições', 'reps', 15),
  exercicio('a45427c9-96e3-5158-972d-9c38c103a253', 'Flexores da anca', '30 s por lado', 'time', 30, 30, 2),
  exercicio('f3b3d699-0880-58c9-bcbc-7d1b7b271ed7', 'Open Book', '10 repetições por lado', 'reps', 10, 10, 2),
];

export const CIRCUITOS_LOMBALGIA = {
  A: [
    exercicio('05f8a99f-d524-5a4f-b9e9-ba2f585b0bfc', 'Dead Bug', '10 repetições por lado', 'reps', 10, 10, 2),
    exercicio('d6cbe7bd-3477-5943-bd4f-eab68a429e63', 'Prancha frontal', '30–45 s', 'time', 30, 45),
    exercicio('22931f54-d11f-5ccd-a6b6-41089fbb216f', 'Ponte glútea unilateral', '10–12 repetições por lado', 'reps', 10, 12, 2),
    exercicio('41810121-eb00-539f-8112-2dfdf230fd80', 'Pallof Press', '12 repetições por lado, com pausa de 2–3 s', 'reps', 12, 12, 2),
    exercicio('7dc80114-d7fd-5030-b514-45a8b1f33a3d', 'Goblet Squat', '12 repetições', 'reps', 12),
    exercicio('ce06a17a-2279-5b23-b83d-4c06dc5df322', 'Suitcase Carry', '30–45 s por lado', 'time', 30, 45, 2),
  ],
  B: [
    exercicio('b4f9b584-033b-58f9-b3b7-c789d06a0c18', 'Bird Dog', '8 repetições por lado, com pausa de 5 s', 'reps', 8, 8, 2),
    exercicio('3159ee76-e1b5-5e8d-a42f-f048afd98a70', 'Prancha lateral', '20–40 s por lado', 'time', 20, 40, 2),
    exercicio('a776aee3-e732-50e3-ae51-015c15108f38', 'Monster Walk', '12 passos por direção', 'reps', 12, 12, 2),
    exercicio('d70151e0-c27e-51c9-85b5-a30b3f29e92a', 'Peso morto romeno unilateral', '10 repetições por lado', 'reps', 10, 10, 2),
    exercicio('57738d2a-fe3b-59a3-b5fb-70ccdd8ddf3d', 'Agachamento búlgaro', '10 repetições por lado', 'reps', 10, 10, 2),
  ],
};

const PLANO_CASA = ['A', 'B', 'A', 'B', 'A', 'B', null];
const PLANO_GINASIO = ['A', 'B', 'C', 'A', 'C', 'B', null];
export function circuitoLombalgiaNoDia(date, comGinasio) {
  const dia = new Date(date + 'T12:00:00Z').getUTCDay();
  return (comGinasio ? PLANO_GINASIO : PLANO_CASA)[(dia + 6) % 7] ?? null;
}

export function exerciciosLombalgiaEmFalta(catalogo) {
  const disponiveis = new Set(catalogo.filter(ex => ex.photo_url).map(ex => ex.id));
  return [...AQUECIMENTO, ...CIRCUITOS_LOMBALGIA.A, ...CIRCUITOS_LOMBALGIA.B]
    .filter(ex => !disponiveis.has(ex.id)).map(ex => ex.name);
}

const ALTERNADOS = new Set(['Mobilidade pélvica', 'Open Book', 'Dead Bug', 'Bird Dog']);

export function blocosLombalgia(letra, catalogo, uuid) {
  const disponiveis = new Map(catalogo.map(ex => [ex.id, ex]));
  function item(ex, series, descanso) {
    const ficha = disponiveis.get(ex.id);
    const pausa = ex.name === 'Bird Dog' ? 5 : ex.name === 'Pallof Press' ? 2 : 0;
    const repeticoes = ex.measure === 'reps';
    const valor = repeticoes && ex.min !== ex.max ? null : ex.min;
    return {
      item_id: uuid(), exercise_id: ex.id, name: ex.name,
      photo_url: ficha.photo_url, video_url: ficha.video_url || null,
      tecnica_info: ficha.tecnica_info || null, tecnica_notas: ficha.tecnica_notas || null,
      dose_unit: ex.measure, dose_por_lado: ex.lados === 2,
      movimentos_alternados: ex.lados === 2 && ALTERNADOS.has(ex.name),
      direcoes: ex.name === 'Monster Walk',
      dose_flexivel: true,
      tempo_concentrico_s: ficha.tempo_concentrico_s ?? (repeticoes ? 2 : null),
      tempo_excentrico_s: ficha.tempo_excentrico_s ?? (repeticoes ? 2 : null),
      pausa_superior_s: pausa || null,
      rest_set: 0, rest_next: descanso,
      strength_series: Array.from({ length: series }, () => ({
        value: valor, load: null,
        ...(repeticoes && valor == null ? { reps_min: ex.min, reps_max: ex.max } : {}),
        ...(!repeticoes && ex.max > ex.min ? { duration_max_s: ex.max } : {}),
        ...(ex.name === 'Pallof Press' ? { pausa_superior_max_s: 3 } : {}),
      })),
    };
  }
  return [
    { block_id: uuid(), type: 'series', name: 'Aquecimento · apenas no início',
      items: AQUECIMENTO.map(ex => item(ex, 2, 0)) },
    { block_id: uuid(), type: 'circuit', name: 'Circuito ' + letra, rounds: 3,
      rest_between_rounds_s: 60, rest_between_rounds_max_s: 90,
      items: CIRCUITOS_LOMBALGIA[letra].map(ex => item(ex, 1, 30)) },
  ];
}
