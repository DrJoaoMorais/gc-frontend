// WHODAS 2.0 integration. Licensed form text is NEVER bundled here.
export const WHODAS_TYPES = Object.freeze(['whodas12_self_ptbr_v1','whodas36_self_ptbr_v1']);
export const isWhodas = type => WHODAS_TYPES.includes(type);
export const whodasLabel = type => isWhodas(type) ? 'WHODAS 2.0 — '+(type===WHODAS_TYPES[0]?'12':'36')+' itens (autoaplicado)' : null;
export const WORK_IDS = Object.freeze(['D5.5','D5.6','D5.7','D5.8']);
export const DAYS = Object.freeze(['H1','H2','H3']);
const range = (n, prefix) => Array.from({length:n},(_,i)=>prefix+(i+1));
export const DOMAINS = Object.freeze([6,5,4,5,8,8].map((n,i)=>Object.freeze(range(n,`D${i+1}.`))));
export const itemIds = type => type===WHODAS_TYPES[0]?range(12,'S'):type===WHODAS_TYPES[1]?DOMAINS.flat():[];
const intIn = (v,max) => Number.isInteger(v)&&v>=0&&v<=max;
export const validItem = v=>intIn(v,4);
export const validDay = v=>intIn(v,30);
export function validateForm(form,type) {
  if(!isWhodas(type)||!form||form.type!==type||form.locale!=='pt-BR'||!Array.isArray(form.sections)||!Array.isArray(form.days)||form.choices?.length!==5) throw Error('Formulário indisponível');
  const pairs=[...form.sections.flatMap(sec=>sec.items),...form.days];
  const expected=[...itemIds(type),...DAYS];
  if(pairs.length!==expected.length||pairs.some((p,i)=>!Array.isArray(p)||p[0]!==expected[i]||typeof p[1]!=='string'||!p[1].trim()))throw Error('Formulário inválido');
  return form;
}
export function activeItems(type,answers) {
  return itemIds(type).filter(id=>!(type===WHODAS_TYPES[1]&&answers.work_applicable===false&&WORK_IDS.includes(id)));
}
export function cleanAnswers(type,answers) {
  const result={};
  if(type===WHODAS_TYPES[1]&&typeof answers.work_applicable==='boolean')result.work_applicable=answers.work_applicable;
  for(const id of activeItems(type,answers))if(validItem(answers[id]))result[id]=answers[id];
  for(const id of DAYS)if(validDay(answers[id]))result[id]=answers[id];
  return result;
}
export function missingAnswers(type,a) {
  if(!isWhodas(type))throw Error('Tipo inválido');
  const missing=[];
  if(type===WHODAS_TYPES[1]&&typeof a.work_applicable!=='boolean')missing.push('work_applicable');
  for(const id of activeItems(type,a))if(!validItem(a[id]))missing.push(id);
  for(const id of DAYS)if(!validDay(a[id]))missing.push(id);
  if(validDay(a.H2)&&validDay(a.H3)&&a.H2+a.H3>30)missing.push('H2+H3');
  return missing;
}
const score = (ids,a) => ({raw:ids.reduce((sum,id)=>sum+a[id],0),max:ids.length*4,items:ids.length});
// Simple additive scoring, 0-4 per item, as in WHO's current scoring page.
// A linear percentage is a descriptive re-expression of the raw sum, NOT IRT.
export function scoreWhodas(type,a) {
  if(!isWhodas(type)||missingAnswers(type,a).length)return null;
  const ids=activeItems(type,a),global=score(ids,a);
  return {method:'simple_0_4',global,domains:type===WHODAS_TYPES[1]?DOMAINS.map(d=>score(d.filter(id=>ids.includes(id)),a)):[],days:Object.fromEntries(DAYS.map(id=>[id,a[id]]))};
}
const format = x=>`${x.raw}/${x.max}`;
export function buildWhodasReport(form,a) {
  const result=scoreWhodas(form.type,a),name=whodasLabel(form.type);
  const notes=[form.ack,'Versão em português do Brasil disponibilizada pela OMS; texto não adaptado pelo GC.',form.disclaimer,'Pontuação simples (0–4 por item), sem ponderação IRT. Não é uma percentagem médico-legal de incapacidade nem uma decisão de junta médica. Resultados autorreportados, sujeitos a avaliação clínica.'];
  if(!result)return {entries:[{name,score:'Não calculável',detail:'Respostas incompletas ou inválidas.'}],notes,text:[name,'Pontuação não calculável — respostas incompletas ou inválidas.',...notes].join('\n')};
  const entries=[{name,score:format(result.global),detail:`Pontuação global simples; ${result.global.items} itens aplicáveis.`}];
  result.domains.forEach((s,i)=>entries.push({name:form.sections[i].title,score:format(s),detail:`${s.items} itens aplicáveis.`}));
  entries.push({name:'Dias nos últimos 30 dias',score:`${result.days.H1} / ${result.days.H2} / ${result.days.H3}`,detail:'Dias com dificuldades / incapacidade completa / redução de atividades (H1/H2/H3). Não incluídos na pontuação global.'});
  if(result.global.items===32)notes.push('Itens de trabalho/escola D5.5–D5.8 não aplicáveis; pontuação simples de 32 itens. Não comparar diretamente somas brutas de 32 e 36 itens.');
  return {entries,notes,text:[...entries.map(e=>`${e.name}: ${e.score} — ${e.detail}`),...notes].join('\n')};
}
export async function fetchWhodasForm(sb,{type,token=null,requestId=null}) {
  const {data,error}=await sb.rpc('gc_whodas_form',{p_token:token,p_request_id:requestId});
  if(error)throw Error('Formulário indisponível');
  return validateForm(data,type);
}
export async function saveWhodas(sb,{token,type,answers,complete=false}) {
  if(complete&&missingAnswers(type,answers).length)throw Error('Respostas incompletas');
  const {data,error}=await sb.rpc('gc_whodas_save',{p_token:token,p_answers:cleanAnswers(type,answers),p_complete:complete});
  if(error||data!==true)throw Error('Não foi possível confirmar a gravação');
  return true;
}
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function whodasPatientHtml(form,a) {
  const item=([id,label])=>`<fieldset class="gc-whodas-item" ${WORK_IDS.includes(id)?'data-whodas-work-item '+(a.work_applicable===false?'hidden':''):''}><legend>${esc(id)} — ${esc(label)}</legend><div class="gc-whodas-choices">${form.choices.map((choice,v)=>`<label><input type="radio" name="${esc(id)}" value="${v}" ${a[id]===v?'checked':''}><span>${esc(choice)}</span></label>`).join('')}</div></fieldset>`;
  const work=`<div class="gc-whodas-instruction"><p>${esc(form.workInstruction)}</p><fieldset><legend>Trabalho / escola — preencher D5.5–D5.8?</legend><label><input type="radio" name="work_applicable" value="yes" ${a.work_applicable===true?'checked':''}> Sim</label> <label><input type="radio" name="work_applicable" value="no" ${a.work_applicable===false?'checked':''}> Não</label></fieldset><p data-whodas-work-item ${a.work_applicable===false?'hidden':''}>${esc(form.workPrompt)}</p></div>`;
  return `<div class="app gc-whodas" lang="pt-BR"><h1>${esc(form.title)}</h1><p>${esc(form.intro)}</p><p>${esc(form.instruction)}</p><form novalidate><p><strong>${esc(form.prompt)}</strong></p>${form.sections.map((s,i)=>`<section>${i===5?`<h2>${esc(s.title)}</h2><p>${esc(form.participationPrompt)}</p>`:(s.title?`<h2>${esc(s.title)}</h2>`:'')}${s.items.map(p=>(p[0]==='D5.5'?work:'')+item(p)).join('')}</section>`).join('')}<section>${form.days.map(([id,label])=>`<label class="gc-whodas-days">${esc(id)} — ${esc(label)}<input name="${id}" type="number" min="0" max="30" step="1" inputmode="numeric" value="${validDay(a[id])?a[id]:''}" aria-label="${esc(label)}"><small>Anote o número de dias</small></label>`).join('')}</section><p>${esc(form.end)}</p><p class="gc-whodas-attribution">${esc(form.ack)}<br>${esc(form.disclaimer)}</p><div class="navbar"><button type="button" class="nav-btn ghost" data-whodas-save>Guardar</button><button type="submit" class="nav-btn primary">Concluir questionário</button></div><p role="status" aria-live="polite" data-whodas-status></p></form></div>`;
}
export function mountWhodasPatient({root,form,answers,sb,token,onComplete,saveAnswers=null}) {
  const a=cleanAnswers(form.type,answers||{});
  root.innerHTML=whodasPatientHtml(form,a);
  const el=root.querySelector('form'),status=el.querySelector('[data-whodas-status]');
  let busy=false;
  if(saveAnswers){el.querySelector('[data-whodas-save]').hidden=true;el.querySelector('[type=submit]').textContent='Guardar na ficha';}
  el.addEventListener('change',e=>{
    const {name,value}=e.target;
    if(name==='work_applicable'){
      a[name]=value==='yes';
      if(!a[name])for(const id of WORK_IDS){delete a[id];for(const input of el.querySelectorAll(`input[name="${id}"]`))input.checked=false;}
      el.querySelectorAll('[data-whodas-work-item]').forEach(x=>x.hidden=!a[name]);
    }else if(DAYS.includes(name)){if(value===''||!validDay(Number(value)))delete a[name];else a[name]=Number(value);}
    else if(itemIds(form.type).includes(name)&&validItem(Number(value)))a[name]=Number(value);
    status.textContent='';
  });
  async function submit(complete){
    if(busy)return;
    if(complete){const missing=missingAnswers(form.type,a);if(missing.length){status.textContent=missing.includes('H2+H3')?'H2 e H3 não podem somar mais de 30 dias.':'Complete as respostas em falta: '+missing.join(', ')+'.';return;}}
    busy=true;status.textContent='A guardar…';const controls=[...el.querySelectorAll('input,button')];controls.forEach(x=>x.disabled=true);
    try{if(saveAnswers){if(!complete)return;await saveAnswers(cleanAnswers(form.type,a));}else await saveWhodas(sb,{token,type:form.type,answers:a,complete});if(complete)onComplete();else status.textContent='Respostas guardadas.';}
    catch{status.textContent='Não foi possível confirmar a gravação. As respostas mantêm-se neste ecrã; tente novamente.';}
    finally{busy=false;controls.forEach(x=>x.disabled=false);}
  }
  el.querySelector('[data-whodas-save]').addEventListener('click',()=>submit(false));
  el.addEventListener('submit',e=>{e.preventDefault();submit(true);});
}
