// Síntese determinística de respostas autorreportadas. Não é um diagnóstico,
// uma classificação validada de gravidade nem uma percentagem de incapacidade.
const N=(n,d=0)=>new Intl.NumberFormat('pt-PT',{minimumFractionDigits:d,maximumFractionDigits:d,useGrouping:false}).format(n);
const decimal=n=>N(n,Number.isInteger(n)?0:1);
const basfiTasks=['calçar meias','inclinar o tronco','alcançar uma prateleira elevada','levantar-se da cadeira','levantar-se do chão','permanecer de pé','subir escadas','olhar para trás sobre o ombro','realizar esforço físico','cumprir as atividades habituais'];
const quickTasks=['abrir um frasco','tarefas domésticas pesadas','transportar compras','lavar as costas','cortar alimentos','atividades de lazer com esforço do membro superior'];
const haqGroups=['vestir e arranjar-se','levantar-se','alimentação','marcha','higiene','alcance','preensão','atividades habituais'];
const joinPt=items=>items.length>1?items.slice(0,-1).join(', ')+' e '+items.at(-1):items[0]||'';
const describeItems=(items,max=3)=>joinPt(items.slice(0,max))+(items.length>max?' (e mais '+(items.length-max)+')':'');

export function buildReumaReport({cfg,scores,answers,completedAt,isValidScaleAnswer}) {
  const date=new Date(completedAt||NaN);
  const datePt=Number.isFinite(date.getTime())?new Intl.DateTimeFormat('pt-PT',{timeZone:'Europe/Lisbon',day:'2-digit',month:'2-digit',year:'numeric'}).format(date).replace(/\//g,'-'):'';
  const title='AVALIAÇÃO FUNCIONAL'+(datePt?' — '+datePt:'');
  const entries=[];
  for(const id of ['basfi','basdai','haq_di','quickdash']) {
    const r=scores.find(s=>s.id===id);
    if(!r)continue;
    const sec=cfg.seccoes.find(s=>s.id===id);
    const get=key=>{const p=sec?.perguntas.find(p=>p.id===key);const value=answers.get(key);return p&&isValidScaleAnswer(p,value)?value:null;};
    const digits=id==='haq_di'?3:id==='quickdash'&&Number.isInteger(r.value)?0:2;
    const score=r.value===null?'Incompleto — não calculável':N(r.value,digits)+'/'+r.max;
    const parts=[];
    if(r.value!==null) {
      if(id==='basfi')parts.push('Dificuldade funcional axial autorreportada; o resultado representa a dificuldade média nas tarefas avaliadas.');
      if(id==='basdai')parts.push('Carga sintomática autorreportada na última semana.');
      if(id==='haq_di')parts.push('Repercussão funcional nas atividades de vida diária, incluindo a necessidade de apoio quando reportada.');
      if(id==='quickdash')parts.push('Repercussão funcional e sintomática autorreportada dos membros superiores (0: menor; 100: maior repercussão).');
    }
    if(r.answered<r.total)parts.push('Respostas válidas: '+r.answered+'/'+r.total+'.');
    if(id==='basfi') {
      const items=basfiTasks.map((task,i)=>({task,v:get('basfi_'+(i+1))})).filter(x=>x.v!==null);
      if(items.length&&Math.max(...items.map(x=>x.v))>0){const v=Math.max(...items.map(x=>x.v));parts.push('Maior dificuldade referida ('+decimal(v)+'/10): '+describeItems(items.filter(x=>x.v===v).map(x=>x.task))+'.');}
    }
    if(id==='basdai') {
      const symptoms=['fadiga','dor axial','sintomas articulares periféricos','sensibilidade à pressão','intensidade da rigidez matinal'];
      const detail=symptoms.map((s,i)=>[s,get('basdai_'+(i+1))]).filter(([,v])=>v!==null).map(([s,v])=>s+' '+decimal(v)+'/10');
      const duration=get('basdai_6_min');
      if(duration!==null)detail.push('duração '+(duration===120?'≥ 120':duration)+' min');
      if(detail.length)parts.push('Componentes: '+detail.join('; ')+'.');
    }
    if(id==='haq_di') {
      const aid=haqGroups.map((label,i)=>({label,v:get('haq_apoio_'+(i+1))}));
      const answered=aid.filter(x=>x.v!==null),needed=aid.filter(x=>x.v===1);
      if(answered.length)parts.push('Necessidade de equipamento auxiliar ou ajuda de outra pessoa em '+needed.length+' de '+answered.length+' domínios com resposta'+(needed.length?': '+describeItems(needed.map(x=>x.label),8):'')+'.');
      const difficult=sec.perguntas.filter(p=>!p.binary&&get(p.id)!==null&&get(p.id)>=2);
      if(difficult.length)parts.push('Muita dificuldade ou impossibilidade em '+difficult.length+' das '+sec.perguntas.filter(p=>!p.binary&&get(p.id)!==null).length+' tarefas respondidas.');
    }
    if(id==='quickdash') {
      const difficult=quickTasks.filter((_,i)=>{const v=get('quickdash_'+(i+1));return v!==null&&v>=4;});
      if(difficult.length)parts.push('Dificuldade acentuada ou impossibilidade referida em: '+describeItems(difficult,6)+'.');
      const symptoms=[['interferência social',7],['limitação do trabalho e dia a dia',8],['dor',9],['parestesias',10],['dificuldade no sono',11]].map(([label,i])=>[label,get('quickdash_'+i)]).filter(([,v])=>v!==null).map(([label,v])=>label+' '+v+'/5');
      if(symptoms.length)parts.push('Outros itens: '+symptoms.join('; ')+'.');
    }
    entries.push({name:r.title,score,detail:parts.join(' ')});
  }
  const notes=['Resultados autorreportados, a correlacionar com a avaliação clínica; não representam uma percentagem médico-legal de incapacidade.'];
  if(cfg.reumaVersion===2)notes.push('Formulários digitais adaptados, não formalmente validados.');
  if(scores.some(r=>r.id==='haq_di'))notes.push('HAQ-DI: registo com referência ao original em inglês, não uma versão portuguesa validada.');
  const text=[title,...entries.map(r=>`${r.name}: ${r.score}. ${r.detail}`),...notes].join('\n\n');
  return {title,entries,notes,text};
}
