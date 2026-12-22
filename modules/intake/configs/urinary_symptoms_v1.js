// GC original clinical history. Not ICIQ-UI SF or a validated scale.
export const TYPE='urinary_symptoms_v1';
export const TITLE='Incontinência urinária — questionário de sintomas (GC)';
export const QUESTIONS=[
 {id:'ui_days_leak',label:'Em quantos dos últimos sete dias teve perdas involuntárias de urina?',opcoes:['0','1','2','3','4','5','6','7','Não sei']},
 {id:'ui_onset',label:'Há quanto tempo começaram as dificuldades urinárias?',opcoes:['Não tenho dificuldades atualmente','Menos de 1 mês','1 a 6 meses','Mais de 6 meses','Não sei precisar']},
 {id:'ui_change',label:'Como evoluíram as dificuldades no último mês?',opcoes:['Sem dificuldades','Melhoraram','Mantiveram-se','Pioraram','Não sei']},
 {id:'ui_night',label:'Numa noite habitual, quantas vezes se levanta para urinar?',opcoes:['Nenhuma','1','2','3','4 ou mais','Não sei']},
 {id:'ui_urgency',label:'Quando sente necessidade de urinar, consegue adiar a ida à casa de banho?',opcoes:['Habitualmente sim','Por vezes não','Habitualmente não','Não aplicável']},
 {id:'ui_protection',label:'Utiliza proteção absorvente devido a perdas urinárias?',opcoes:['Não','Apenas em certas atividades','Diariamente','Prefiro não responder']},
 {id:'ui_activity',label:'Que área da rotina gostaria prioritariamente de melhorar?',opcoes:['Sono','Desporto ou esforço físico','Deslocações ou trabalho','Convívio e lazer','Outra área','Nenhuma em particular']},
 {id:'ui_emptying',label:'Depois de urinar, fica com sensação de esvaziamento incompleto?',opcoes:['Não','Por vezes','Frequentemente','Não sei']},
];
export function validUrinaryAnswers(a){return !!a&&Object.keys(a).length===QUESTIONS.length&&QUESTIONS.every(p=>p.opcoes.includes(a[p.id]));}
export function urinaryResult(a){return [TITLE,'Registo clínico próprio, não validado; não corresponde ao ICIQ-UI SF e não gera pontuação.',...QUESTIONS.map(p=>p.label+' — '+(p.opcoes.includes(a?.[p.id])?a[p.id]:'Sem resposta'))].join('\n');}
export default {titulo:TITLE,intro:'Questionário clínico GC para preparar a consulta. Não constitui uma escala validada nem gera uma pontuação diagnóstica.',seccoes:[{id:'sintomas_urinarios',titulo:'Sintomas urinários',perguntas:QUESTIONS.map(p=>({...p,tipo:'escolha_unica',obrigatorio:true}))}]};
