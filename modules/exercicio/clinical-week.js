import {buildTimelineSessions,classifySession,resolveSessionDate} from './acompanhamento/acompanhamento.js?v=20261110-clinico';
import {lisbonDate} from './followup-model.js?v=20261112-compacto';

const dayNames=['2.ª feira','3.ª feira','4.ª feira','5.ª feira','6.ª feira','Sábado','Domingo'];
const iso=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v);
const number=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:null;
const sum=values=>values.length&&values.every(v=>v!==null)?values.reduce((a,b)=>a+b,0):null;
const dayShift=(day,n)=>{const d=new Date(day+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
export function mondayOf(day){const d=new Date(day+'T12:00:00Z');return dayShift(day,-((d.getUTCDay()+6)%7));}
const shortDate=day=>day.split('-').reverse().slice(0,2).join('/');
const fullDate=day=>day.split('-').reverse().join('/');
const fmt=n=>n===null?'—':Math.round(n/60)+' min';
const sumKnown=values=>{const known=values.filter(v=>v!==null);return {seconds:sum(known),known:known.length,total:values.length}};

// Only compute a total if ALL prescribed work is time-resolvable. No default
// cadence, estimated pace or unrecorded actual duration is substituted.
export function plannedSeconds(s){
  if(!s)return null;
  if(s.kind==='list')return sum((s.items||[]).map(i=>{
    let work=null,sets=null;
    if(Array.isArray(i.duration_series)&&i.duration_series.length){sets=i.duration_series.length;work=sum(i.duration_series.map(v=>number(v.duration_sec)));}
    else if(number(i.duration_sec)!==null){sets=1;work=i.duration_sec;}
    else {
      const t=sum([number(i.tempo_concentrico_s),number(i.tempo_excentrico_s)]);
      if(t===null||t===0)return null;
      if(Array.isArray(i.series)&&i.series.length){sets=i.series.length;const reps=sum(i.series.map(v=>number(v.reps)));if(reps!==null)work=reps*t;}
      else {sets=number(i.sets);const reps=number(i.reps_fixed)??(number(i.reps_min)!==null&&number(i.reps_max)!==null?(i.reps_min+i.reps_max)/2:null);if(sets!==null&&reps!==null)work=sets*reps*t;}
    }
    if(work===null||sets===null||sets<1)return null;
    const rest=number(i.rest_set)??0,next=number(i.rest_next)??0;
    return work+Math.max(sets-1,0)*rest+next;
  }));
  if(s.kind==='card')return sum((s.blocks||[]).map(b=>{
    if(b.type==='continuous'||b.type==='closing')return number(b.duration_sec);
    if(b.type==='series'&&b.work?.measure==='time'){
      const work=number(b.work.value),count=number(b.count),rest=b.recovery?number(b.recovery.duration_sec):0;
      return work===null||count===null||rest===null?null:count*(work+rest);
    }return null;
  }));
  if(s.kind==='walk')return sum((s.walks||[]).map(w=>number(w.duration_sec)));
  if(s.kind==='circuit')return sum((s.blocks||[]).map(b=>sum((b.intervals||[]).map(i=>i.manual_reps?null:number(i.duration_sec)))));
  return null;
}
export function loggedSeconds(log){return number(Array.isArray(log?.sets)?log.sets.find(v=>v?.tipo==='resumo')?.duracao_real_sec:null);}
const statusMeta={
 REALIZADA:['Concluída','done'], INICIADA_SEM_REGISTO:['Iniciada','started'], NAO_REALIZADA:['Sem registo','missing'],
 HOJE:['Hoje · por iniciar','planned'], PREVISTA:['Agendada','planned'],
 REMOVIDA_ANTES:['Removida','neutral'], REMOVIDA_DEPOIS:['Removida após início','neutral'], INDETERMINADO:['Por confirmar','neutral']
};
function label(s){return s?.label||s?.name||s?.title||s?.modality||(s?.kind==='circuit'?'Circuito':s?.kind==='list'?'Exercícios':'Sessão');}
export function weeklySessions(c,{logs=[],readiness=[],snapshots=[]},offset=0,now=new Date()){
  const today=lisbonDate(now),start=dayShift(mondayOf(today),offset*7),end=dayShift(start,6);
  const days=dayNames.map((name,i)=>({name,date:dayShift(start,i),sessions:[]}));
  for(const rx of c.rx){
    const same=r=>r.prescription_id===rx.id&&(!r.clinic_id||r.clinic_id===c.clinicId)&&(!r.patient_id||r.patient_id===c.patientId);
    const plan=new Map((rx.data?.sessions||[]).map(s=>[s.session_id,s]));
    for(const entry of buildTimelineSessions(rx,snapshots.filter(same),readiness.filter(same),logs.filter(same))){
      const date=resolveSessionDate(entry);if(!iso(date)||date<start||date>end)continue;
      if(!entry.log&&!entry.readiness&&!entry.snapshot&&(['draft','revoked'].includes(rx.status)||(rx.data?.startDate&&date<rx.data.startDate)||(rx.data?.endDate&&date>rx.data.endDate)))continue;
      const source=entry.snapshot?.snapshot||(!entry.snapshot?.frozen_at?plan.get(entry.sessionId):null),state=classifySession(entry,today);
      const item={id:entry.sessionId,rx:rx.id,label:label(source||plan.get(entry.sessionId)),state,planned:plannedSeconds(source),logged:loggedSeconds(entry.log),pre:entry.readiness?.feeling,well:entry.log?.feel,rpe:entry.log?.rpe,notes:[entry.readiness?.symptom_note,entry.log?.note].filter(Boolean).join(' · ')};
      days.find(d=>d.date===date).sessions.push(item);
    }
  }
  const all=days.flatMap(d=>d.sessions),scheduled=all.filter(s=>!s.state.startsWith('REMOVIDA')&&s.state!=='INDETERMINADO'),due=scheduled.filter(s=>['REALIZADA','NAO_REALIZADA','INICIADA_SEM_REGISTO'].includes(s.state));
  const counts={done:due.filter(s=>s.state==='REALIZADA').length,started:due.filter(s=>s.state==='INICIADA_SEM_REGISTO').length,missing:due.filter(s=>s.state==='NAO_REALIZADA').length};
  const estimated=sumKnown(scheduled.map(s=>s.planned)),recorded=sumKnown(scheduled.filter(s=>s.state==='REALIZADA').map(s=>s.logged));
  return {start,end,today,days,counts,estimated,recorded,scheduled:scheduled.length,due:due.length};
}
export function renderWeek(c,data,offset,esc,now=new Date()){
  const w=weeklySessions(c,data,offset,now);
  const badge=state=>{const [label,cls]=statusMeta[state]||statusMeta.INDETERMINADO;return '<span class="gc-week-badge '+cls+'">'+label+'</span>';};
  const durationStat=(label,x)=>'<div><b>'+fmt(x.seconds)+'</b><small>'+label+' · '+x.known+'/'+x.total+' com duração</small></div>';
  const notes=s=>'<p class="gc-week-note">Bem-estar antes / depois: '+esc(s.pre??'—')+' / '+esc(s.well??'—')+' · RPE: '+esc(s.rpe??'—')+(s.notes?'<br>'+esc(s.notes):'')+'</p>';
  const rows=w.days.map(d=>{
    const ss=d.sessions,day='<strong>'+d.name+'</strong><small>'+shortDate(d.date)+'</small>';
    if(!ss.length)return '<tr><td>'+day+'</td><td>—</td><td>—</td><td>—</td><td><span class="gc-week-badge neutral">Sem sessão</span></td></tr>';
    const active=ss.filter(s=>!s.state.startsWith('REMOVIDA'));
    if(ss.length===1){const s=ss[0];return '<tr><td>'+day+'</td><td><details><summary>'+esc(s.label)+'</summary>'+notes(s)+'</details></td><td>'+fmt(s.planned)+'</td><td>'+fmt(s.logged)+'</td><td>'+badge(s.state)+'</td></tr>';}
    const summary=Object.entries(ss.reduce((a,s)=>(a[s.state]=(a[s.state]||0)+1,a),{})).map(([state,n])=>n+' '+badge(state)).join(' ');
    return '<tr><td>'+day+'</td><td><details><summary>'+ss.length+' sessões</summary>'+ss.map(s=>'<div class="gc-week-multi"><b>'+esc(s.label)+'</b> '+badge(s.state)+'<small>Previsto: '+fmt(s.planned)+' · Registado: '+fmt(s.logged)+'</small>'+notes(s)+'</div>').join('')+'</details></td><td>'+fmt(sum(active.map(s=>s.planned)))+'</td><td>'+fmt(sum(active.map(s=>s.logged)))+'</td><td>'+summary+'</td></tr>';
  }).join('');
  return '<div class="gc-week-header"><button type="button" data-gc-week-shift="-1" aria-label="Semana anterior">‹</button><div><b>'+fullDate(w.start)+' – '+fullDate(w.end)+'</b><small>'+(offset===0?'Semana atual':'<button type="button" data-gc-week-shift="0">Voltar à semana atual</button>')+'</small></div><button type="button" data-gc-week-shift="1" aria-label="Semana seguinte">›</button></div><div class="gc-week-scroll" tabindex="0" aria-label="Tabela de segunda-feira a domingo"><table class="gc-week-table"><thead><tr><th>Dia</th><th>Plano</th><th>Previsto</th><th>Registado</th><th>Estado</th></tr></thead><tbody>'+rows+'</tbody></table></div><div class="gc-week-totals"><div><b>'+w.counts.done+'/'+w.due+'</b><small>Concluídas · já contabilizáveis</small></div>'+durationStat('Tempo previsto (estimado)',w.estimated)+durationStat('Tempo decorrido registado',w.recorded)+'</div><small class="gc-week-hint">— Sem duração conhecida. Dias sem marcação não são classificados como descanso. Os tempos registados não comprovam execução efetiva.</small>';
}
export const weeklyCSS=`
.gc-week-shell{margin-top:14px;min-width:0}.gc-week-header{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:9px 0 12px;text-align:center}.gc-week-header>button{flex:0 0 36px;font-size:23px;padding:3px!important}.gc-week-header small{display:block;color:#546981}.gc-week-header small button{font-size:11px;padding:2px!important}.gc-week-scroll{overflow:auto;max-width:100%;border:1px solid #e3e8ee;border-radius:8px}.gc-week-table{width:100%;border-collapse:collapse;min-width:470px;font-size:12px;color:#18344d}.gc-week-table td,.gc-week-table th{padding:9px 7px;text-align:left;border-bottom:1px solid #edf0f3;vertical-align:top}.gc-week-table th{background:#f5f7fb;color:#50657b;font-size:11px}.gc-week-table td:first-child{white-space:nowrap}.gc-week-table small{display:block;font-size:11px;color:#607185}.gc-week-table summary{cursor:pointer;font-weight:600}.gc-week-badge{display:inline-block;font-size:11px;font-weight:600;border-radius:5px;padding:3px 6px;max-width:100%;line-height:1.3}.gc-week-badge.done,.gc-week-kpi.done{background:#e5f4e9;color:#166534}.gc-week-badge.started,.gc-week-kpi.started{background:#fff1cf;color:#92400e}.gc-week-badge.missing,.gc-week-kpi.missing{background:#fee9e9;color:#a51d27}.gc-week-badge.planned{background:#e4effb;color:#1d4e89}.gc-week-badge.neutral{background:#eff1f4;color:#516173}.gc-week-kpi{padding:10px;border-radius:8px}.gc-week-totals,.gc-week-access{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px;margin:12px 0}.gc-week-totals>div,.gc-week-access>div{background:#f4f7fa;padding:9px;border-radius:7px;min-width:0}.gc-week-totals b,.gc-week-access b{font-size:16px;display:block}.gc-week-totals small,.gc-week-access small,.gc-week-hint{font-size:11px;color:#52677b;display:block}.gc-week-visit-list{max-height:180px;overflow:auto;min-width:100px}.gc-week-multi{padding:6px 0;border-bottom:1px solid #e4e9ef}.gc-week-note{font-size:11px;word-break:normal;overflow-wrap:anywhere;white-space:pre-wrap;margin:6px 0}.gc-week-activity{margin-top:12px;border-top:1px solid #e4e9ef;padding-top:12px}.gc-week-activity h4{margin:0 0 8px;font-size:14px}.gc-week-adherence b{display:block;color:#166534;font-size:25px}.gc-week-adherence progress{display:block;width:100%;height:8px;accent-color:#15803d;margin:8px 0}
`;

export function usageWeekBounds(offset=0,now=new Date()){
 const start=dayShift(mondayOf(lisbonDate(now)),offset*7);
 return {start,end:dayShift(start,6),queryFrom:dayShift(start,-1),queryTo:dayShift(start,8)};
}
const timeStamp=v=>v?new Date(v).toLocaleTimeString('pt-PT',{timeZone:'Europe/Lisbon',hour:'2-digit',minute:'2-digit'}):'—';
export function renderUsageWeek(visits,offset,esc,now=new Date()){
 const {start,end}=usageWeekBounds(offset,now);
 const rows=visits.filter(v=>v.opened_at&&lisbonDate(v.opened_at)>=start&&lisbonDate(v.opened_at)<=end);
 const portal=rows.filter(v=>v.surface==='portal').length,reader=rows.filter(v=>v.surface==='exercise').length;
 const active=rows.reduce((a,v)=>a+(number(v.visible_seconds)??0),0);
 const days=Array.from({length:7},(_,i)=>dayShift(start,i));
 return '<small>Semana '+shortDate(start)+' – '+shortDate(end)+' · novos acessos registados a partir de 17/12/2026</small><div class="gc-week-access"><div><b>'+portal+'</b><small>Aberturas do portal</small></div><div><b>'+reader+'</b><small>Aberturas do leitor</small></div><div><b>'+fmt(active)+'</b><small>Tempo visível estimado · '+new Set(rows.map(v=>lisbonDate(v.opened_at))).size+' dias com acesso</small></div></div><details><summary>Histórico de acessos da semana</summary><div class="gc-week-scroll" tabindex="0"><table class="gc-week-table"><thead><tr><th>Dia</th><th>Acessos</th><th>Tempo visível estimado</th></tr></thead><tbody>'+days.map((day,i)=>{
 const daily=rows.filter(v=>lisbonDate(v.opened_at)===day).sort((a,b)=>a.opened_at.localeCompare(b.opened_at));
 return '<tr><td>'+dayNames[i]+'<small>'+shortDate(day)+'</small></td><td>'+(daily.length?'<details><summary>'+daily.length+'</summary><div class="gc-week-visit-list">'+daily.map(v=>'<div class="gc-week-multi"><b>'+esc(v.surface==='portal'?'Portal':'Leitor de exercício')+'</b><small>Abertura: '+timeStamp(v.opened_at)+' · '+(v.last_hidden_at?'Saída estimada: ':'Última atividade: ')+timeStamp(v.last_hidden_at||v.last_seen_at)+' · '+fmt(number(v.visible_seconds))+'</small></div>').join('')+'</div></details>':'—')+'</td><td>'+(daily.length?fmt(daily.reduce((a,v)=>a+(number(v.visible_seconds)??0),0)):'—')+'</td></tr>';
 }).join('')+'</tbody></table></div><small>O tempo de utilização não confirma exercício realizado; mudança de aplicação ou falhas de rede podem limitar a medição.</small></details>';
}
