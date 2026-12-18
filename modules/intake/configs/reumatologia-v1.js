/* Formulários de REGISTO de respostas dos instrumentos originais.
   Os textos integrais ficam nos formulários de referência, não são traduzidos
   nem reformulados neste módulo. Identificadores e ordem v1 são imutáveis. */
export const SCALE_CATALOG = Object.freeze([
  { id: 'basfi', bit: 1, title: 'BASFI', purpose: 'Função axial', max: 10,
    source: 'https://www.reuma.pt/docs/BASFI_VAS_PT.pdf',
    note: 'Versão portuguesa — Reuma.pt. Registe a posição marcada em cada linha em centímetros (0–10).' },
  { id: 'haq_di', bit: 2, title: 'HAQ-DI', purpose: 'Incapacidade funcional global', max: 3,
    source: 'https://integrationacademy.ahrq.gov/sites/default/files/2020-07/HAQ-DI.pdf',
    note: 'Registo de respostas com referência ao HAQ-DI original (em inglês); não constitui uma tradução validada em português. Responda com base na semana anterior. Indique a pontuação de cada item e a necessidade de apoio ou ajuda em cada domínio.',
    originalReferenceOnly: true },
  { id: 'basdai', bit: 4, title: 'BASDAI', purpose: 'Atividade sintomática', max: 10,
    source: 'https://www.reuma.pt/docs/BASDAI_VAS_PT.pdf',
    note: 'Versão portuguesa — Reuma.pt. Registe os valores das cinco primeiras linhas (0–10 cm) e a duração da rigidez em minutos.' },
  { id: 'quickdash', bit: 8, title: 'QuickDASH', purpose: 'Incapacidade dos membros superiores', max: 100,
    source: 'https://dash.iwh.on.ca/sites/dash/public/translations/QuickDASH_Portuguese.pdf',
    note: 'Instrumento original do Institute for Work & Health, versão portuguesa. Use as 11 linhas do questionário principal, por ordem. O módulo opcional de trabalho/desporto não faz parte deste resultado.' },
].map(Object.freeze));

export const REUMA_PREFIX = 'reumatologia_v1_';
export function getScaleMask(ids) {
  if (!Array.isArray(ids) || !ids.length || ids.some(id => !SCALE_CATALOG.some(s => s.id === id))) return 0;
  return SCALE_CATALOG.reduce((mask, s) => mask | (ids.includes(s.id) ? s.bit : 0), 0);
}
export function parseScaleType(type) {
  if (typeof type !== 'string' || !/^reumatologia_v1_(?:[1-9]|1[0-5])$/.test(type)) return null;
  const mask = Number(type.slice(REUMA_PREFIX.length));
  return SCALE_CATALOG.filter(s => (mask & s.bit) !== 0);
}
export function questionnaireType(ids) {
  const mask = getScaleMask(ids);
  if (!mask) throw new Error('Selecione pelo menos uma escala.');
  return REUMA_PREFIX + mask;
}
export function reumaTitle(type) {
  const scales = parseScaleType(type);
  return scales ? 'Reumatologia — ' + scales.map(s => s.title).join(', ') : null;
}

const HAQ_DOMAINS = [
  ['Vestir e arranjar-se', ['Roupa e calçado', 'Cabelo']], ['Levantar-se', ['Cadeira', 'Cama']],
  ['Alimentação', ['Carne', 'Copo cheio', 'Embalagem de leite']], ['Marcha', ['Terreno plano', 'Degraus']],
  ['Higiene', ['Corpo', 'Banheira', 'Sanita']], ['Alcance', ['Objeto em altura', 'Roupa no chão']],
  ['Preensão', ['Portas do carro', 'Frascos já abertos', 'Torneiras']], ['Atividades habituais', ['Compras', 'Entrar/sair do carro', 'Tarefas domésticas']],
];
const numberField = (id, label, min, max, step = 1, help = '') =>
  ({ id, tipo: 'reuma_resposta', label, min, max, step, apoio: help });
const items = (prefix, labels, min, max, step = 1) =>
  labels.map((label, i) => numberField(prefix + '_' + (i + 1), 'Item ' + (i + 1) + ' · ' + label, min, max, step));
const BASFI_ITEMS = ['Meias', 'Flexão do tronco', 'Alcance em altura', 'Cadeira', 'Chão', 'Permanência de pé', 'Escadas', 'Rotação cervical', 'Esforço físico', 'Dia habitual'];
const BASDAI_ITEMS = ['Fadiga', 'Dor axial', 'Sintomas articulares periféricos', 'Sensibilidade à pressão', 'Intensidade da rigidez'];
const QUICKDASH_ITEMS = ['Frasco', 'Tarefas domésticas', 'Transporte de compras', 'Higiene das costas', 'Corte de alimentos', 'Lazer com esforço', 'Participação social', 'Atividades habituais', 'Dor', 'Parestesias', 'Sono'];

function section(s) {
  let perguntas;
  if (s.id === 'basfi') perguntas = items('basfi', BASFI_ITEMS, 0, 10, 0.1);
  if (s.id === 'basdai') perguntas = [
    ...items('basdai', BASDAI_ITEMS, 0, 10, 0.1),
    numberField('basdai_6_min', 'Item 6 · Duração da rigidez', 0, 120, 1, 'Minutos; introduza 120 para duas horas ou mais.'),
  ];
  if (s.id === 'quickdash') perguntas = items('quickdash', QUICKDASH_ITEMS, 1, 5);
  if (s.id === 'haq_di') {
    let n=0;
    perguntas = HAQ_DOMAINS.flatMap(([label, topics], i) => [
      ...topics.map(topic => ({...numberField('haq_' + (++n), 'Item ' + n + ' · ' + topic, 0, 3), group:label, haqChoice:true})),
      { ...numberField('haq_apoio_' + (i+1), 'Apoio / ajuda · ' + label, 0, 1), binary: true },
    ]);
  }
  return { id:s.id, titulo:s.title + ' — ' + s.purpose, source:s.source,
    sourceLabel:s.originalReferenceOnly ? 'Consultar HAQ-DI original em inglês (PDF)' : 'Consultar formulário original (PDF)',
    intro:s.note,
    nota:s.originalReferenceOnly ? 'Se não compreender um item do original, contacte a clínica. Não utilize este registo como tradução validada.' : '',
    perguntas };
}

export function buildReumaConfig(type) {
  const selected = parseScaleType(type);
  if (!selected) return null;
  return {
    id:type, titulo:'Escalas de Reumatologia', subtitle:'Registo de respostas',
    intro:'Leia cada formulário original antes de registar as respostas, respeitando a ordem dos itens e as instruções. Não introduza valores por aproximação se não compreendeu uma pergunta.',
    reuma:true, selected, seccoes:selected.map(section),
  };
}
const valid = (v, p) => typeof v === 'number' && Number.isFinite(v) && v >= p.min && v <= p.max &&
  Math.abs(v / p.step - Math.round(v / p.step)) < 1e-8;
export function isValidScaleAnswer(p, value) { return valid(value,p); }
export function getScore(sec, answers) {
  const values = sec.perguntas.map(p => valid(answers[p.id], p) ? answers[p.id] : null);
  const mean = values => values.reduce((a,b)=>a+b,0)/values.length;
  const round = number=>Math.round((number + Number.EPSILON)*1000)/1000;
  if (sec.id === 'quickdash') {
    const filled=values.filter(v=>v!==null);
    if(filled.length<10) return null;
    return round((mean(filled)-1)*25);
  }
  if (sec.id === 'haq_di') {
    let pos=0;
    const scores=HAQ_DOMAINS.map(([,topics])=>{
      const count=topics.length;
      const answered=values.slice(pos,pos+count).filter(v=>v!==null);
      pos+=count;
      const aid=values[pos++];
      // No silent assumption that the respondent does not need help.
      if(!answered.length || aid===null) return null;
      const max=Math.max(...answered);
      return aid===1?Math.max(2,max):max;
    }).filter(v=>v!==null);
    return scores.length>=6?round(mean(scores)):null;
  }
  if (values.some(v=>v===null)) return null;
  if (sec.id === 'basfi') return round(mean(values));
  if (sec.id === 'basdai') return round((values.slice(0,4).reduce((a,b)=>a+b,0)+(values[4]+values[5]/12)/2)/5);
  return null;
}
export function scoreSummary(config, answers) {
  return config.seccoes.map(sec=>({
    id:sec.id, title:config.selected.find(s=>s.id===sec.id).title,
    max:config.selected.find(s=>s.id===sec.id).max, value:getScore(sec,answers),
    answered:sec.perguntas.filter(p=>isValidScaleAnswer(p,answers[p.id])).length,
    total:sec.perguntas.length,
  }));
}
