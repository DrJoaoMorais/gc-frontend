import {isPathologySession} from './clinical-context.js?v=20261213';
import {buildTimelineSessions,classifySession,resolveSessionDate} from './acompanhamento/acompanhamento.js?v=20261110-clinico';
import {newest} from './followup-episodes.js?v=20261009-listas';

export function indicators(c,data,area,days){
  const today=c.clinical.today,start=new Date(today+'T12:00:00Z');
  start.setUTCDate(start.getUTCDate()-days+1);
  const since=start.toISOString().slice(0,10);
  const rx=c.rx.filter(r=>!['draft','revoked'].includes(r.status)).sort(newest)[0];
  const result={total:0,done:0,effort:[],well:[],symptoms:[],minutes:0,timed:0,load:0,paired:0};
  if(!rx)return result;
  const sessions=new Map((rx.data?.sessions||[]).map(s=>[s.session_id,s]));
  const scoped=rows=>rows.filter(r=>r.prescription_id===rx.id&&r.clinic_id===c.clinicId&&(!r.patient_id||r.patient_id===c.patientId));
  const entries=buildTimelineSessions(rx,scoped(data.snapshots),scoped(data.readiness),scoped(data.logs));
  for(const entry of entries.sort((a,b)=>String(resolveSessionDate(a)).localeCompare(String(resolveSessionDate(b))))){
    const session=sessions.get(entry.sessionId),day=resolveSessionDate(entry);
    if(!session||!day||day<since||day>today||isPathologySession(session)!==(area==='rehab'))continue;
    const state=classifySession(entry,today);
    if(state.startsWith('REMOVIDA'))continue;
    if(typeof entry.readiness?.has_symptoms==='boolean')result.symptoms.push(entry.readiness.has_symptoms);
    if(day===today&&!entry.log)continue;
    result.total++;
    const log=entry.log;
    if(!log)continue;
    result.done++;
    const validRpe=Number.isFinite(log.rpe)&&log.rpe>=0&&log.rpe<=10;
    if(validRpe)result.effort.push(log.rpe);
    if(Number.isFinite(log.feel)&&log.feel>=1&&log.feel<=5)result.well.push(log.feel);
    if(Number.isFinite(log.actual_minutes)&&log.actual_minutes>0){
      result.minutes+=log.actual_minutes;result.timed++;
      if(validRpe){result.load+=log.actual_minutes*log.rpe;result.paired++;}
    }
  }
  return result;
}

export function indicatorCells(c,data,area,days,esc,date){
  const m=indicators(c,data,area,days),rehab=area==='rehab';
  const review=c.clinical.dates.find(d=>d.key.startsWith('review:')&&!d.reviewed);
  const metric=(label,value,note='')=>`<div class="gc-measure"><small>${esc(label)}</small><b>${esc(value??'—')}</b>${note?`<small>${esc(note)}</small>`:''}</div>`;
  const completion=metric('Sessões com registo final',m.total?m.done+' de '+m.total:'—',m.total?'':'Sem sessões a contabilizar');
  const bar=m.total?`<progress aria-label="Sessões com registo final" max="${m.total}" value="${m.done}"></progress>`:'';
  const symptoms=metric('Sintomas ou dor antes da sessão',m.symptoms.length?m.symptoms.filter(Boolean).length+' em '+m.symptoms.length+' respostas':null);
  const cells=(a,b)=>`<td data-label="${rehab?'Evolução clínica':'Carga e esforço'}">${a}</td><td data-label="${rehab?'Progressão':'Adesão e tolerância'}">${b}</td>`;
  if(rehab){
    const assessments=(c.clinical.assessments||[]).filter(a=>a.date<=c.clinical.today).sort((a,b)=>a.date.localeCompare(b.date));
    const last=assessments.at(-1),prev=assessments.at(-2);
    const trend=(key,unit)=>last?.[key]==null?null:(prev?.[key]!=null?prev[key]+' → ':'')+last[key]+unit;
    const dates=assessments.slice(-2).map(a=>date(a.date).slice(0,5)).join(' → ');
    return cells(metric('Dor · escala numérica',trend('pain','/10'))+metric(last?.spadi!=null?'Dor e função · SPADI':'Avaliação funcional',trend('spadi','/100'),dates),
      completion+bar+metric('Critérios de progressão',last?.criteria||'Sem registo')+metric('Revisão do plano',review?date(review.date):'Sem data registada'));
  }
  const avg=values=>values.length?(values.reduce((a,b)=>a+b,0)/values.length).toLocaleString('pt-PT',{maximumFractionDigits:1}):null;
  return cells(metric('Carga · minutos × RPE',m.paired?m.load+' UA':null,m.paired?m.paired+' de '+m.done+' sessões':'Sem dados completos')+
    metric('RPE médio',m.effort.length?avg(m.effort)+'/10':null)+metric('Tempo registado',m.timed?m.minutes+' min':null),
    completion+bar+metric('Bem-estar médio após treino',m.well.length?avg(m.well)+'/5':null)+symptoms);
}
