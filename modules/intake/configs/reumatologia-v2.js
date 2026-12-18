/*
 * Registo clínico assistido por perguntas em português de Portugal.
 * Reformulação explicativa, não uma reprodução ou versão linguística validada.
 * A versão 1 permanece disponível para consulta dos pedidos históricos.
 */
import * as v1 from './reumatologia-v1.js';

export const SCALE_CATALOG=v1.SCALE_CATALOG;
export const REUMA_PREFIX='reumatologia_v2_';
export const isReumaType=type=>typeof type==='string' && /^reumatologia_v[12]_(?:[1-9]|1[0-5])$/.test(type);
const toV1=type=>isReumaType(type)?type.replace('reumatologia_v2_','reumatologia_v1_'):null;
export const parseScaleType=type=>v1.parseScaleType(toV1(type));
export const questionnaireType=ids=>v1.questionnaireType(ids).replace('reumatologia_v1_',REUMA_PREFIX);
export const reumaTitle=type=>{const title=v1.reumaTitle(toV1(type));return title && type.startsWith('reumatologia_v1_')?title+' (versão anterior)':title;};
export const {isValidScaleAnswer,getScore,scoreSummary}=v1;

const HAQ_CHOICES=['Sem dificuldade','Com alguma dificuldade','Com muita dificuldade','Não consigo fazer'];
const YES_NO=['Não','Sim'];
const HAQ_TASKS=[
 'Vestir-se, incluindo apertar os botões e atar os atacadores?',
 'Lavar o cabelo com champô?',
 'Erguer-se de uma cadeira de encosto direito?',
 'Deitar-se e levantar-se da cama?',
 'Cortar a carne no seu próprio prato?',
 'Levar à boca um copo cheio?',
 'Abrir uma embalagem de leite ainda fechada?',
 'Andar na rua, num piso plano?',
 'Subir cinco degraus?',
 'Lavar e enxugar o corpo?',
 'Tomar banho numa banheira?',
 'Sentar-se na sanita e levantar-se dela?',
 'Retirar de uma prateleira acima da cabeça um objeto com cerca de 2,3 kg?',
 'Dobrar-se para apanhar roupa que está no chão?',
 'Abrir a porta de um automóvel?',
 'Voltar a abrir um frasco que já tinha sido aberto?',
 'Rodar uma torneira para a abrir e fechar?',
 'Sair para tratar de recados e fazer compras?',
 'Entrar num automóvel e sair dele?',
 'Realizar tarefas como aspirar a casa ou tratar do jardim?',
];
const BASFI_TASKS=[
 'Calçar meias ou collants sem apoio de outra pessoa nem qualquer dispositivo?',
 'Inclinar-se pela cintura para apanhar uma caneta do chão, sem recorrer a um auxiliar?',
 'Alcançar uma prateleira alta, sem precisar de ajuda ou de um instrumento auxiliar?',
 'Erguer-se de uma cadeira sem braços, sem se apoiar nas mãos nem receber ajuda?',
 'Levantar-se do chão a partir da posição deitada de costas, sem auxílio?',
 'Ficar dez minutos de pé, sem apoio e sem desconforto?',
 'Subir doze a quinze degraus, usando um pé por degrau e sem corrimão nem auxiliar de marcha?',
 'Olhar para trás por cima do ombro, sem rodar o tronco?',
 'Realizar atividades de esforço físico, como exercício terapêutico, jardinagem ou desporto?',
 'Cumprir um dia inteiro de atividades habituais no trabalho ou em casa?',
];
const BASDAI_TASKS=[
 'Que intensidade teve o seu cansaço ou falta de energia?',
 'Qual foi a intensidade da dor no pescoço, nas costas ou nas ancas?',
 'Quão intensas foram a dor ou o inchaço nas restantes articulações, para além do pescoço, costas e ancas?',
 'Quanto desconforto sentiu nas zonas do corpo sensíveis ao toque ou à pressão?',
 'Quão intensa foi a rigidez que sentiu ao acordar de manhã?',
];
const QUICK_TASKS=[
 'Que dificuldade teve em abrir um frasco novo ou uma tampa muito apertada?',
 'Que dificuldade sentiu nas tarefas domésticas que exigem mais força, como esfregar o chão?',
 'Que dificuldade teve em transportar uma pasta ou um saco com compras?',
 'Que dificuldade sentiu ao lavar a região das costas?',
 'Que dificuldade teve em cortar a comida com uma faca?',
 'Que dificuldade sentiu em atividades de lazer que exigem força ou impacto no membro superior, como jogar ténis ou golfe?',
 'Em que grau o problema do ombro, braço ou mão interferiu nos seus convívios e relações sociais?',
 'Até que ponto esse problema restringiu o trabalho ou as tarefas do dia a dia?',
 'Com que intensidade sentiu dor no ombro, braço ou mão?',
 'Com que intensidade sentiu formigueiros ou adormecimento no ombro, braço ou mão?',
 'Quanto dificultou o sono a dor no ombro, braço ou mão?',
];
const Q_FUNCTION=['Sem dificuldade','Dificuldade ligeira','Dificuldade moderada','Dificuldade acentuada','Não consigo fazer'];
const Q_SOCIAL=['Não interferiu','Interferiu pouco','Interferência moderada','Interferiu muito','Impediu a atividade'];
const Q_WORK=['Não limitou','Limitou pouco','Limitação moderada','Limitou muito','Impediu a atividade'];
const Q_SYMPTOM=['Ausente','Ligeira','Moderada','Forte','Extrema'];
const Q_SLEEP=['Sem dificuldade','Dificuldade ligeira','Dificuldade moderada','Dificuldade acentuada','Não consegui dormir'];
const numbered=(p,question,labels)=>({...p,label:question,choices:labels.map((label,i)=>({value:p.min+i,label}))});
const numeric=(p,question,anchors)=>({...p,label:question,step:1,anchors,choices:Array.from({length:11},(_,i)=>({value:i,label:String(i)}))});
const intros={
 basfi:'Últimos 7 dias: escolha a sua dificuldade em cada tarefa. Toque na barra colorida ou escreva um valor de 0 a 10.',
 haq_di:'Últimos 7 dias: toque na barra ou escreva a dificuldade. Indique a ajuda de outra pessoa ou de um equipamento auxiliar. Registo com referência ao original; não constitui uma tradução validada em português.',
 basdai:'Últimos 7 dias: toque na barra ou escreva a intensidade (0–10). No fim, indique a duração da rigidez matinal.',
 quickdash:'Últimos 7 dias: toque na barra ou escreva o valor. Considere a sua capacidade, independentemente do lado ou modo de realização. Se não realizou a tarefa, estime a dificuldade mais provável.',
};
export function buildReumaConfig(type){
 const legacy=v1.buildReumaConfig(toV1(type));
 if(!legacy)return null;
 if(!type.startsWith(REUMA_PREFIX))return legacy;
 return {...legacy,id:type,subtitle:'Questionários em português',reumaVersion:2,
  intro:'Responda pensando na última semana. Selecione uma resposta por pergunta. Pode guardar e continuar mais tarde.',
  seccoes:legacy.seccoes.map(s=>{
   let idx=0,lastGroup='';
   const perguntas=s.perguntas.map(p=>{
    if(s.id==='basfi'){const task=BASFI_TASKS[idx++];return numeric(p,'Que dificuldade teve em '+task[0].toLowerCase()+task.slice(1),['Fácil','Impossível']);}
    if(s.id==='basdai')return p.id.endsWith('_min')
      ? {...p,label:'Depois de acordar, durante quanto tempo sentiu rigidez matinal até atingir a sua melhor mobilidade?',apoio:'Indique minutos. Se não houve rigidez, escolha 0; se durou duas horas ou mais, escolha 120.',duration:true}
      :numeric(p,BASDAI_TASKS[idx++],['Nenhum sintoma','Muito intenso']);
    if(s.id==='haq_di'){
     if(p.binary)return numbered(p,'Para realizar as atividades deste grupo ('+lastGroup.toLowerCase()+'), costuma precisar de equipamento auxiliar ou da ajuda de outra pessoa?',YES_NO);
     const heading=p.group!==lastGroup?p.group:undefined;lastGroup=p.group;
     const task=HAQ_TASKS[idx++];
     return {...numbered(p,'Que dificuldade teve em '+task[0].toLowerCase()+task.slice(1),HAQ_CHOICES),grupo:heading};
    }
    const i=idx++;
    return numbered(p,QUICK_TASKS[i],i<6?Q_FUNCTION:i===6?Q_SOCIAL:i===7?Q_WORK:i<10?Q_SYMPTOM:Q_SLEEP);
   });
   return {...s,perguntas,intro:intros[s.id],sourceLabel:'Formulário de referência (PDF)',nota:'Perguntas reformuladas para registo clínico assistido; não constituem uma versão digital validada do instrumento. Não é necessário abrir o PDF para responder.'};
  }),
 };
}
