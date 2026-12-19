import {renderWeek,weeklyCSS,usageWeekBounds,renderUsageWeek} from './clinical-week.js?v=20261217-semanal';
import {indicatorCells} from './clinical-indicators.js';
import { canLeaveFollowup } from './followup-drafts.js?v=20261110-clinico';
import { clinicalItems, currentPlanForContext } from './clinical-context.js?v=20261219-percurso-clinico';
import { currentSignals, historicalSignals, withinEpisode } from './followup-episodes.js?v=20261009-listas';
import { buildTimelineSessions, classifySession, resolveSessionDate } from './acompanhamento/acompanhamento.js?v=20261110-clinico';
import { lisbonDate } from './followup-model.js?v=20261112-compacto';

export const escapeClinical = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const esc = escapeClinical;
const date = v => v ? (/^\d{4}-\d{2}-\d{2}$/.test(v)?v:lisbonDate(v)).split('-').reverse().join('/') : 'Por confirmar';
const states = {active:'Em curso',completed:'Concluído',interrupted:'Interrompido',archived:'Arquivado'};
export function interventionSignals(c) {
  if (c.episode.is_test) return [];
  const current = currentSignals(c), keys = new Set(current.map(s => s.key+'|'+s.version));
  return [...current, ...historicalSignals(c).filter(s => s.pendingDecision && !keys.has(s.key+'|'+s.version)).map(s => ({...s,historical:true}))];
}
export function reviewDate(note) { return String(note || '').match(/^Rever em: (\d{4}-\d{2}-\d{2})$/m)?.[1] || null; }
export function observationSummary(c, {logs=[],readiness=[],snapshots=[]}, days=14, now=new Date()) {
  const today=lisbonDate(now), start=new Date(today+'T12:00:00Z');start.setUTCDate(start.getUTCDate()-days+1);
  const since=start.toISOString().slice(0,10), counts={recorded:0,unreported:0,started:0,removed:0}, observations=[];
  for(const rx of c.rx) {
    const same=r=>r.prescription_id===rx.id && (!r.clinic_id||r.clinic_id===c.clinicId);
    const entries=buildTimelineSessions(rx,snapshots.filter(same),readiness.filter(same),logs.filter(same));
    for(const entry of entries) {
      const day=resolveSessionDate(entry);if(!day||day<since||day>today)continue;
      const state=classifySession(entry,today);
      if(state==='REALIZADA')counts.recorded++;
      else if(state==='NAO_REALIZADA')counts.unreported++;
      else if(state==='INICIADA_SEM_REGISTO')counts.started++;
      else if(state.startsWith('REMOVIDA'))counts.removed++;
      if(entry.log||entry.readiness)observations.push({date:day,at:entry.log?.logged_at||entry.readiness?.answered_at,well:entry.log?.feel??null,pre:entry.readiness?.feeling??null,rpe:entry.log?.rpe??null,symptoms:entry.readiness?.symptom_note||'',note:entry.log?.note||'',state});
    }
  }
  observations.sort((a,b)=>a.date.localeCompare(b.date)||String(a.at).localeCompare(String(b.at)));
  return {...counts,observations,latest:observations.at(-1),since,today};
}

export function matchesArea(c,area){
  if(area==='rehab')return Boolean(c.clinical?.origins?.length);
  if(area==='exercise')return Boolean(c.clinical?.exerciseLabels?.length);
  return true;
}

export function createClinicalWorkspace({root,rows,clinics,clinicIds,logs,readiness,snapshots,diary,editor,summary=false,onNavigate,state={}}) {
  let area=summary?'all':state.area||'all';
  let view=state.view||'attention', search=state.search||'', clinic=clinicIds.includes(state.clinic)?state.clinic:'', episode=state.episode||'active', need=state.need||'all', days=state.days||14, page=0, historyPage=0;
  const clinicName=id=>clinics.find(c=>c.id===id)?.name||'Clínica';
  const visibleContexts=(p,group=area)=>p.contexts.filter(c=>matchesArea(c,group)&&clinicIds.includes(c.clinicId)&&(!clinic||c.clinicId===clinic));
  const body=root.querySelector('[data-list]'),pages=root.querySelector('[data-pages]');
  const clearEditor=()=>{if(editor.open)editor.close();editor.innerHTML='';root.querySelectorAll('[data-context-row]').forEach(r=>r.classList.remove('is-selected'));};
  const mountEditor=()=>{if(!editor.open&&editor.showModal)editor.showModal();};
  editor.addEventListener('cancel',event=>{event.preventDefault();if(canLeaveFollowup(root))clearEditor();});
  const remember=()=>Object.assign(state,{area,view,search,clinic,episode,need,days});
  const tasks=c=>clinicalItems(c,interventionSignals(c)).filter(i=>i.signal).map(i=>i.signal);
  const itemsFor=c=>clinicalItems(c,tasks(c));
  const hasAttention=c=>itemsFor(c).length>0;
  const rank=c=>itemsFor(c)[0]?.priority??99;
  const data={logs,readiness,snapshots};
  const observations=new Map();
  const observation=c=>{const key=c.key+':'+days;if(!observations.has(key))observations.set(key,observationSummary(c,data,days));return observations.get(key);};
  const plan=c=>{const end=c.clinical?.dates.find(d=>d.key.startsWith('end:'));return end?'Plano até '+date(end.date):c.endDate?'Sessões até '+date(c.endDate):c.rx.length?'Plano sem data de fim confirmada':'Sem plano prescrito';};
  const status=c=>c.episode.is_test?'Teste':states[c.episodeState];
  const normalize=value=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
  const labels=(c,group)=>[
    ...(group==='exercise'?[]:c.clinical?.origins||[]),
    ...(group==='rehab'?[]:c.clinical?.exerciseLabels||[])
  ];
  const matchesSearch=(p,c,group)=>[p.name,...labels(c,group)].some(value=>normalize(value).includes(normalize(search)));
  function sessionSummary(c){
    const o=observation(c);
    if(!o.recorded&&!o.started&&!o.unreported)return '<small>Sem sessões a contabilizar</small>';
    return [
      o.recorded&&`<strong>${o.recorded} com registo final</strong>`,
      o.started&&`<small>${o.started} com avaliação prévia, sem registo final</small>`,
      o.unreported&&`<small>${o.unreported} sem registo</small>`
    ].filter(Boolean).join('');
  }
  function matching(mode=view,group=area) {
    return rows.map(p=>({...p,contexts:visibleContexts(p,group).filter(c=>matchesSearch(p,c,group)&&(episode==='test'?c.episode.is_test:!c.episode.is_test&&(episode==='all'||c.episodeState===episode))&&(need==='all'||(need==='pending'?tasks(c).length>0:tasks(c).length===0))&&(mode==='alerts'?itemsFor(c).some(i=>i.clinicalAlert):mode==='attention'?hasAttention(c):mode==='deadlines'?c.clinical?.dates.some(d=>d.urgent&&!d.reviewed):true))})).filter(p=>p.contexts.length).sort((a,b)=>Math.min(...a.contexts.map(rank))-Math.min(...b.contexts.map(rank))||a.name.localeCompare(b.name,'pt'));
  }
  function render() {
    remember();clearEditor();const patients=matching(),contexts=patients.flatMap(p=>p.contexts),pending=contexts.flatMap(c=>tasks(c).map(s=>({c,s}))),items=view==='tasks'?pending:patients;
    if(summary){
      const all=rows.flatMap(p=>visibleContexts(p)).filter(c=>!c.episode.is_test),active=new Set(all.filter(c=>c.episodeState==='active').map(c=>c.patientId));
      body.innerHTML=`<div class="gc-clinical-summary"><div><b>${active.size} doente(s) em curso</b><small>${all.filter(hasAttention).length} contexto(s) a rever · alertas e prazos</small></div><button type="button" data-clinical-navigate class="gc-fh-open">Abrir Acompanhamento Clínico →</button></div>`;pages.innerHTML='';return;
    }
    root.querySelectorAll('[data-area]').forEach(button=>{
      const group=button.dataset.area;
      button.setAttribute('aria-pressed',String(group===area));
      const groupPatients=matching('patients',group);
      button.querySelector('span').textContent=groupPatients.length;
      const count=groupPatients.filter(p=>p.contexts.some(hasAttention)).length;
      button.querySelector('small').textContent=count?count+' a rever':'Sem pendências';
    });
    const heading=area==='exercise'?'Programa / modalidade':area==='rehab'?'Protocolo / fase':'Plano / fase';
    const max=Math.max(1,Math.ceil(items.length/10));page=Math.min(page,max-1);
    root.querySelector('[data-clinical-count]').textContent=`${patients.length} doente(s) · ${contexts.length} contexto(s) · ${pending.length} intervenção(ões)`;
    root.querySelectorAll('[data-clinical-view]').forEach(b=>{const mode=b.dataset.clinicalView;b.setAttribute('aria-pressed',String(mode===view));const count=b.querySelector('[data-view-count]');if(count)count.textContent=matching(mode).length;});
    if(view==='tasks')body.innerHTML=items.slice(page*10,page*10+10).map(({c,s})=>`<article class="gc-fh-row gc-clinical-task"><div><strong>${esc(c.name)}</strong><small>${esc(clinicName(c.clinicId))} · ${esc(status(c))}</small></div><div><b>${esc(s.label)}</b><small>${date(s.at)}${reviewDate(s.decisionNote)?' · Rever em '+date(reviewDate(s.decisionNote)):''}${s.historical?' · Origem histórica':''}</small><button type="button" data-review="${esc(c.key)}" data-index="${s.reviewIndex}">Rever fonte e decidir</button></div></article>`).join('');
    else if(view==='evolution')body.innerHTML=items.slice(page*10,page*10+10).map(p=>`<article class="gc-fh-row"><strong>${esc(p.name)}</strong><div>${p.contexts.map(c=>{const o=observation(c);return `<div class="gc-clinical-context"><b>${esc(clinicName(c.clinicId))} · ${esc(status(c))}</b><p>${o.recorded} sessões com registo final · ${o.unreported} sem registo · ${o.started} iniciadas sem conclusão</p><div class="gc-clinical-table"><table><thead><tr><th>Últimas sessões</th><th>Bem-estar pré /5</th><th>Bem-estar pós /5</th><th>RPE /10</th></tr></thead><tbody>${o.observations.slice(-5).map(r=>`<tr><td>${date(r.date)}</td><td>${esc(r.pre??'—')}</td><td>${esc(r.well??'—')}</td><td>${esc(r.rpe??'—')}</td></tr>`).join('')||'<tr><td colspan="4">Sem medidas neste período.</td></tr>'}</tbody></table></div><button type="button" data-clinical-profile="${esc(c.key)}" data-profile-tab="evolution">Consultar evolução e notas originais</button></div>`;}).join('')}</div></article>`).join('');
    else body.innerHTML=`${area==='all'?'':`<div class="gc-window">Plano atual · sessões dos últimos ${days} dias · a sessão de hoje só entra na contagem se concluída. <span>— Sem medição disponível</span></div>`}<table class="gc-cc-table" aria-label="Lista de acompanhamento clínico"><thead><tr><th>Doente</th><th>${heading}</th>${area==='all'?`<th>Sessões do episódio · ${days} dias</th><th>Última atividade</th>`:area==='rehab'?'<th>Dor e função · últimas avaliações</th><th>Progressão e revisão</th>':'<th>Carga e esforço</th><th>Adesão e tolerância</th>'}<th>Próxima ação / alertas</th></tr></thead><tbody>${items.slice(page*10,page*10+10).flatMap(p=>p.contexts.map(c=>{
      const detail=c.clinical||{},last=detail.latest,all=itemsFor(c),first=(view==='alerts'?all.find(i=>i.clinicalAlert):all[0]),clinical=Boolean(first?.clinicalAlert),origin=detail.origins||[];
      const label=first?(reviewDate(first.signal?.decisionNote)?'Revisão marcada':clinical?'Alerta clínico':first.priority===3?(first.date<detail.today?'Prazo ultrapassado':first.date===detail.today?'Prazo hoje':'Prazo próximo'):'A rever'):'';
      return `<tr class="gc-cc-row" data-priority="${all.some(i=>i.clinicalAlert)?'alert':first?'review':'clear'}" data-context-row="${esc(c.key)}"><td><button class="gc-cc-name" type="button" data-clinical-profile="${esc(c.key)}">${esc(p.name)}</button><small>${esc(clinicName(c.clinicId))}</small><button type="button" data-analysis="${esc(c.key)}" style="margin-top:10px;color:#215bbb">Analisar evolução →</button>${c.episodeState!=='active'?`<small>${esc(status(c))}</small>`:''}</td><td data-label="${heading}">${labels(c,area).map(x=>esc(x)).join('<br>')||'Sem protocolo prescrito'}${area!=='exercise'&&origin.length&&!origin.some(x=>/fase por confirmar/i.test(x))?'<small>Transição de fase por confirmar</small>':''}<div class="gc-cc-badges">${(detail.components||[]).map(x=>`<span class="gc-cc-badge">${esc(x)}</span>`).join('')}</div></td>${area==='all'?`<td data-label="Sessões do episódio · ${days} dias">${sessionSummary(c)}</td><td data-label="Última atividade">${last?esc(last.type):'Sem registo'}<small>${last?date(last.at):'Neste episódio'}</small></td>`:indicatorCells(c,data,area,days,esc,date)}<td data-label="Próxima ação / alertas"><button type="button" class="gc-cc-priority" data-clinical-profile="${esc(c.key)}">${first?`<span class="gc-cc-tag ${clinical?'is-alert':first.priority>3?'is-record':''}">${label}</span><strong>${esc(first.label)}</strong><small>${first.date?(first.date===detail.today?'Hoje · ':'')+date(first.date):''}</small>`:'<strong>Sem pendências</strong><small>Histórico disponível</small>'}<span class="gc-cc-link">${all.length===2?'+1 situação · ':all.length>2?'+'+(all.length-1)+' situações · ':''}Ver detalhes →</span></button></td></tr>`;
    })).join('')}</tbody></table>`;
    if(!items.length)body.innerHTML='<div class="gc-home-empty">Sem resultados para os filtros selecionados.</div>';
    pages.innerHTML=`<button type="button" data-clinical-prev ${page===0?'disabled':''}>Anterior</button><span>${view==='tasks'?items.length+' intervenções':patients.length+' doentes'} · ${page+1} / ${max}</span><button type="button" data-clinical-next ${page===max-1?'disabled':''}>Seguinte</button>`;
    const history=rows.map(p=>({...p,contexts:visibleContexts(p).filter(c=>matchesSearch(p,c,area)&&!c.episode.is_test&&historicalSignals(c).length)})).filter(p=>p.contexts.length);
    root.querySelector('[data-pending-history]').hidden=!history.length;
    root.querySelector('[data-history-count]').textContent=`Histórico por rever · ${history.length} doente(s)`;
    const historyMax=Math.max(1,Math.ceil(history.length/10));historyPage=Math.min(historyPage,historyMax-1);
    root.querySelector('[data-history-list]').innerHTML=history.slice(historyPage*10,historyPage*10+10).map(p=>`<p><button type="button" data-history="${esc(p.patientId)}">${esc(p.name)} · consultar registos anteriores</button></p>`).join('');
    root.querySelector('[data-history-pages]').innerHTML=history.length>10?`<div class="gc-fh-pages"><button type="button" data-clinical-history-prev ${historyPage===0?'disabled':''}>Anterior</button><span>${historyPage+1} / ${historyMax}</span><button type="button" data-clinical-history-next ${historyPage===historyMax-1?'disabled':''}>Seguinte</button></div>`:'';
  }
  async function loadUsage(c,offset=0){
    const panel=[...root.querySelectorAll('[data-gc-usage]')].find(el=>el.dataset.gcUsage===c.key);
    if(!panel)return;
    const token=String(offset)+':'+Date.now();panel.dataset.usageRequest=token;
    panel.innerHTML='<small>A carregar utilização da semana…</small>';
    const bounds=usageWeekBounds(offset);
    try{
      const records=[];
      for(let page=0;;page+=500){
        const {data:batch,error}=await window.sb.from('gc_portal_usage_visits').select('id,patient_id,clinic_id,surface,opened_at,last_seen_at,last_hidden_at,visible_seconds').eq('clinic_id',c.clinicId).eq('patient_id',c.patientId).gte('opened_at',bounds.queryFrom+'T00:00:00Z').lt('opened_at',bounds.queryTo+'T00:00:00Z').order('opened_at').order('id').range(page,page+499);
        if(error)throw error;
        records.push(...(batch||[]));
        if(!panel.isConnected||panel.dataset.usageRequest!==token)return;
        if(!batch||batch.length<500)break;
      }
      if(panel.isConnected&&panel.dataset.usageRequest===token)panel.innerHTML=renderUsageWeek(records.filter(v=>v.patient_id===c.patientId&&v.clinic_id===c.clinicId&&withinEpisode(v.opened_at,c.episode)),offset,esc);
    }catch(_){if(panel.isConnected&&panel.dataset.usageRequest===token)panel.innerHTML='<small>Histórico de acessos indisponível. Não interpretar como ausência de acessos.</small>';}
  }
  async function loadWeekSnapshots(c,offset=0){
    const panel=[...root.querySelectorAll('[data-gc-week-panel]')].find(el=>el.dataset.gcWeekPanel===c.key);
    if(!panel||!c.rx.length)return;
    const token=String(offset)+':'+Date.now();panel.dataset.snapshotRequest=token;
    const bounds=usageWeekBounds(offset),ids=c.rx.map(rx=>rx.id);
    try{
      const payload=[];
      for(let page=0;;page+=500){
       const {data:batch,error}=await window.sb.from('wo_session_prescription_snapshots').select('id,prescription_id,patient_id,clinic_id,session_id,session_date,snapshot,frozen_at,removed_at').eq('clinic_id',c.clinicId).eq('patient_id',c.patientId).in('prescription_id',ids).gte('session_date',bounds.start).lte('session_date',bounds.end).order('id').range(page,page+499);
       if(error)throw error;
       payload.push(...(batch||[]));
       if(!panel.isConnected||panel.dataset.snapshotRequest!==token)return;
       if(!batch||batch.length<500)break;
      }
      const merged=new Map(snapshots.map(v=>[v.id,v]));
      for(const row of payload)if(row.patient_id===c.patientId&&row.clinic_id===c.clinicId&&ids.includes(row.prescription_id))merged.set(row.id,row);
      if(panel.isConnected&&panel.dataset.snapshotRequest===token)panel.innerHTML=renderWeek(c,{...data,snapshots:[...merged.values()]},offset,esc);
    }catch(_){/* Keep the reliable metadata-only view; unknown frozen durations remain unknown. */}
  }
  function patientSummary(c){
    queueMicrotask(()=>{void loadUsage(c);void loadWeekSnapshots(c);});
    const detail=c.clinical,pending=tasks(c),o=observation(c),total=o.recorded+o.started+o.unreported;
    const signalRow=s=>`<div class="ca-review"><div><strong>${esc(s.label)}</strong><small>${date(s.at)}${reviewDate(s.decisionNote)?' · Rever em '+date(reviewDate(s.decisionNote)):''}${s.historical?' · Histórico':''}</small></div><button type="button" data-review="${esc(c.key)}" data-index="${s.reviewIndex}">Rever e decidir</button></div>`;
    const dates=detail.dates.filter(d=>!d.reviewed).sort((a,b)=>a.date.localeCompare(b.date));
    const deadline=d=>`<div class="ca-deadline"><span>${esc(d.label)}${d.key.startsWith('med:')?' · '+esc(d.detail):''}</span><b>${date(d.date)}</b></div>`;
    const active=c.episodeState==='active';
    const currentPlan=currentPlanForContext(c);
    const savedSessions=currentPlan?.data?.sessions||[];
    const names=[...new Set(savedSessions.map(s=>String(s.notes||'').split('\n')[0].match(/^Origem:\s*(.+)/)?.[1]||s.title||s.name||s.modality).filter(Boolean))];
    const planTitle=names.map(esc).join('<br>')||(currentPlan?'Plano de exercício guardado':labels(c,'all').map(esc).join('<br>')||'Sem protocolo prescrito');
    const controls=active?`<div class="ca-workspace-actions">${currentPlan?'<button class="ca-action-primary" type="button" data-ca-tab="exercise">Consultar plano ativo</button>':''}<button type="button" data-open="${esc(c.key)}" data-open-mode="${currentPlan?'calendar':'pathology'}">${currentPlan?'Editar plano':'+ Nova prescrição'}</button><button type="button" data-ca-tab="history">Histórico</button></div>`:'';
    return `<div class="ca-unified">
      <div class="ca-unified-grid">
        <section class="ca-card ca-plan-primary">
          <div class="ca-workspace-cardhead"><h3>Plano do episódio</h3>${currentPlan?'<span class="ca-plan-chip">Prescrição guardada</span>':''}</div>
          <div class="ca-plan-title">${planTitle}</div><p class="ca-muted">${currentPlan?(currentPlan.data?.endDate?'Fim do plano: '+date(currentPlan.data.endDate):'Fim do plano por confirmar'):'Sem plano ativo editável · histórico disponível'}</p>
          ${currentPlan?`<div class="ca-plan-meta"><div><small>Início</small><b>${currentPlan.data?.startDate?date(currentPlan.data.startDate):'Por confirmar'}</b></div><div><small>Fim do plano</small><b>${currentPlan.data?.endDate?date(currentPlan.data.endDate):'Por confirmar'}</b></div><div><small>Sessões guardadas</small><b>${savedSessions.length}</b></div></div>`:''}
          ${detail.origins.length?'<small>Transição de fase por confirmar</small>':''}
          ${detail.medications.map(m=>`<p>${esc(m.nome)} · ${esc(m.dose)}</p>`).join('')}
          ${controls}</section>
        <section class="ca-card"><div class="ca-workspace-cardhead"><h3>Sessões do episódio · ${days} dias</h3><button type="button" data-ca-tab="overview">Ver evolução</button></div>
          <div class="ca-volume">${[[o.recorded,'Com registo final','done'],[o.started,'Iniciadas sem conclusão','started'],[o.unreported,'Sem registo','missing']].map(([n,label,cls])=>`<div class="gc-week-kpi ${cls}"><b>${n}</b><small>${label}</small></div>`).join('')}</div>
          <div class="gc-week-adherence"><b>${total?Math.round(o.recorded/total*100)+'%':'—'}</b>${total?`<progress max="${total}" value="${o.recorded}" aria-label="Sessões com registo final"></progress><small>${o.recorded} de ${total} sessões contabilizadas com registo final</small>`:'<small>Sem sessões contabilizáveis</small>'}</div>
          <small>Indicador de conclusão do registo, não de execução efetiva.</small>
        </section>
      </div>
      <section class="ca-card ca-unified-calendar"><div class="ca-workspace-cardhead"><h3>Calendário de sessões</h3>${active?`<button type="button" data-open="${esc(c.key)}" data-open-mode="calendar">Gerir calendário</button>`:''}</div><div data-gc-week-panel="${esc(c.key)}" data-week-offset="0">${renderWeek(c,data,0,esc)}</div></section>
      <div class="ca-unified-grid ca-unified-bottom">
        <section class="ca-card"><h3>A rever · ${pending.length}</h3><div data-compact data-short>${pending.map(signalRow).join('')||'<p>Sem intervenções pendentes.</p>'}</div></section>
        <section class="ca-card"><h3>Prazos</h3><div data-compact data-short>${dates.map(deadline).join('')||'<p>Sem prazos pendentes.</p>'}</div></section>
      </div>
      <section class="ca-card"><div class="ca-workspace-cardhead"><h3>Atividade no link</h3><small>${detail.lastPortalOpen?'Última abertura registada: '+esc(new Date(detail.lastPortalOpen).toLocaleString('pt-PT',{timeZone:'Europe/Lisbon',dateStyle:'short',timeStyle:'short'})):'Última abertura: sem informação disponível'}</small></div><div data-gc-usage="${esc(c.key)}"></div></section>
      <div class="ca-workspace-actions ca-episode-actions"><button type="button" data-manage="${esc(c.key)}">Gerir episódio</button></div>
    </div>`;
  }
  function handle(button) {
    if(button.hasAttribute('data-gc-week-shift')){
      const panel=button.closest('[data-gc-week-panel]');
      const c=panel&&rows.flatMap(p=>visibleContexts(p)).find(c=>c.key===panel.dataset.gcWeekPanel);
      if(!c)return true;
      const shift=Number(button.dataset.gcWeekShift),offset=shift===0?0:Number(panel.dataset.weekOffset||0)+shift;
      panel.dataset.weekOffset=String(offset);panel.innerHTML=renderWeek(c,data,offset,esc);void loadUsage(c,offset);void loadWeekSnapshots(c,offset);return true;
    }
    if(button.hasAttribute('data-close-editor')){clearEditor();root.querySelectorAll('[data-context-row]').forEach(r=>r.classList.remove('is-selected'));return true;}
    if(button.hasAttribute('data-clinical-navigate')){onNavigate?.();return true;}
    if(button.dataset.area){area=button.dataset.area;view='patients';page=historyPage=0;render();return true;}
    if(button.dataset.clinicalView){view=button.dataset.clinicalView;if(view==='tasks'&&episode==='active'){episode='all';root.querySelector('[data-clinical-episode]').value='all';}page=0;render();return true;}
    if(button.hasAttribute('data-clinical-history-prev')||button.hasAttribute('data-clinical-history-next')){historyPage+=button.hasAttribute('data-clinical-history-next')?1:-1;render();return true;}
    if(button.hasAttribute('data-clinical-prev')||button.hasAttribute('data-clinical-next')){page+=button.hasAttribute('data-clinical-next')?1:-1;render();return true;}
    return false;
  }
  for(const [key,apply] of [['search',v=>search=v],['clinic',v=>clinic=v],['episode',v=>episode=v],['need',v=>need=v],['days',v=>days=Number(v)]]) {
    const control=root.querySelector('[data-clinical-'+key+']');if(!control)continue;control.value=String({search,clinic,episode,need,days}[key]);
    control.addEventListener(key==='search'?'input':'change',()=>{apply(control.value);page=0;historyPage=0;render();});
  }
  return {render,handle,patientSummary,visibleContexts,mountEditor,closeEditor:clearEditor};
}

export function clinicalWorkspaceHTML({clinics,clinicIds,summary=false,inconsistentCount=0}) {
  if(summary)return '<div data-list></div><div data-pages></div><div data-editor></div>';
  return `<div class="gc-cc"><div class="gc-fh-heading"><div><h2>Acompanhamento clínico</h2></div><button type="button" data-refresh>Atualizar</button></div><nav class="gc-fh-tabs gc-areas" aria-label="Área de acompanhamento"><button type="button" data-area="all">Visão geral <span></span><small></small></button><button type="button" data-area="rehab">Reabilitação <span></span><small></small></button><button type="button" data-area="exercise">Exercício <span></span><small></small></button></nav><div class="gc-fh-controls gc-clinical-filters"><label>Pesquisa<input type="search" data-clinical-search placeholder="Doente, protocolo ou modalidade…"></label><label>Clínica<select data-clinical-clinic><option value="">Todas as clínicas</option>${clinics.filter(c=>clinicIds.includes(c.id)).map(c=>`<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}</select></label><label>Episódio<select data-clinical-episode><option value="active">Em curso</option><option value="all">Todos, exceto testes</option><option value="completed">Concluídos</option><option value="interrupted">Interrompidos</option><option value="archived">Arquivo</option><option value="test">Registos de teste</option></select></label></div><nav class="gc-fh-tabs gc-cc-primary" aria-label="Prioridade da lista"><button type="button" data-clinical-view="alerts">Alertas clínicos <span data-view-count></span></button><button type="button" data-clinical-view="attention">A rever <span data-view-count></span></button><button type="button" data-clinical-view="deadlines">Prazos <span data-view-count></span></button><button type="button" data-clinical-view="patients">Todos <span data-view-count></span></button></nav><details class="gc-cc-more"><summary>Evolução, intervenções e filtros adicionais</summary><nav class="gc-fh-tabs" aria-label="Consultas detalhadas"><button type="button" data-clinical-view="evolution">Evolução</button><button type="button" data-clinical-view="tasks">Intervenções</button></nav><div class="gc-fh-controls"><label>Observações<select data-clinical-days><option value="14">Últimos 14 dias</option><option value="30">Últimos 30 dias</option><option value="90">Últimos 90 dias</option></select></label><label>Intervenção<select data-clinical-need><option value="all">Com ou sem intervenção</option><option value="pending">Com intervenção pendente</option><option value="clear">Sem intervenção pendente</option></select></label></div></details>${inconsistentCount?`<details class="gc-cc-warning"><summary>${inconsistentCount} registo(s) excluídos · verificar associação</summary><p>A clínica ou o doente não coincide com a prescrição. Os originais mantêm-se.</p></details>`:''}<div class="gc-cc-layout" data-clinical-layout><div class="gc-cc-list"><div data-list></div><div class="gc-fh-pages" data-pages></div></div><dialog class="gc-cc-drawer" data-editor aria-label="Detalhes do acompanhamento"></dialog></div><div class="gc-cc-footer"><p data-clinical-count role="status" aria-live="polite"></p><p>Prioridade clínica → prazo</p></div><details data-pending-history hidden><summary data-history-count></summary><div data-history-list></div><div data-history-pages></div></details></div>`;
}

export const clinicalWorkspaceCSS=weeklyCSS+`
.gc-window{display:flex;flex-wrap:wrap;justify-content:space-between;color:#435e79;font-size:12px;padding:12px 0}
.gc-measure b{font-size:15px;color:#143857;font-variant-numeric:tabular-nums}
.gc-measure+.gc-measure,.gc-cc-table progress+.gc-measure{margin-top:9px}
.gc-cc-table .gc-measure small{margin:0;line-height:1.35}
.gc-cc-table progress{width:85%;height:8px;display:block;margin-top:5px;accent-color:#147d79}
.gc-cc .gc-areas{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0 20px}
.gc-cc .gc-areas button[data-area]{flex:1 1 155px;font-size:15px;font-weight:600;min-height:48px}
.gc-cc .gc-areas button[data-area][aria-pressed=true]{background:#16375b;color:white}

.gc-fh .gc-cc .gc-areas button[data-area]{display:grid;grid-template-columns:1fr auto;align-items:center;text-align:left;padding:12px 16px;gap:3px 8px}
.gc-areas button[data-area] span{grid-row:1/3;grid-column:2;font-size:23px;margin:0;color:inherit}
.gc-areas button[data-area] small{font-weight:400;font-size:12px;color:inherit;opacity:.9}
.gc-cc-table tr[data-priority=alert]{box-shadow:inset 4px 0 #c43838;background:#fff8f8}
.gc-cc-table tr[data-priority=review]{box-shadow:inset 4px 0 #d89225}
.gc-cc-table tr[data-priority=clear] .gc-cc-priority strong{color:#546981;font-weight:400}
.gc-cc-table td .gc-cc-badges{margin-top:7px}
.gc-cc-table tbody tr:hover{background:#edf5ff}
@media(max-width:600px){.gc-fh .gc-cc .gc-areas button[data-area]{padding:8px 12px}}


.gc-cc-drawer .gc-fh-heading>div{flex:1;min-width:0}.gc-cc-drawer .gc-fh-heading>div h3{max-width:none}.gc-history-context{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:12px}.gc-history-context>span{font-size:12px;color:#586b83}.gc-history-episode{border-top:1px solid #dce4ee;padding:18px 0}.gc-history-group{border-bottom:1px solid #dce4ee;padding:12px 0}.gc-history-group>summary{display:flex;align-items:center;gap:10px;cursor:pointer;font-weight:600}.gc-history-group>summary:before{content:'›';color:#215bbb}.gc-history-group[open]>summary:before{content:'⌄'}.gc-history-count{display:inline-block;min-width:24px;text-align:center;padding:2px 7px;border-radius:5px;background:#edf3ff;color:#215bbb;font-size:12px;font-weight:500}.gc-history-group .gc-clinical-table{margin-top:10px}.gc-history-source{padding:8px 0;font-size:12px}.gc-history-source>summary{cursor:pointer;color:#215bbb}.gc-history-back{margin-bottom:14px}.gc-history-episode>.gc-fh-actions{margin-top:18px}.gc-summary-meta{display:flex;flex-wrap:wrap;gap:12px 28px;padding:12px 0 18px;color:#586b83;font-size:13px}.gc-summary-meta small{font-size:12px}.gc-summary-actions{padding-top:16px;border-top:1px solid #dce4ee}.gc-deadline-date{white-space:nowrap;text-align:right!important}.gc-cc-warning>summary{cursor:pointer;font-size:12px}.gc-cc-warning p{margin:6px 0 0!important}.gc-cc-drawer .gc-clinical-table th{font-weight:500}.gc-cc-drawer .gc-clinical-table td{font-size:13px}

.gc-clinical-summary{display:flex;justify-content:space-between;align-items:center;gap:14px;background:#fff;padding:18px;border:1px solid #dbe3ed;border-radius:10px;margin:12px 0}.gc-clinical-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}.gc-clinical-table{overflow:auto}.gc-clinical-table table{width:100%;border-collapse:collapse;font-size:12px}.gc-clinical-table th,.gc-clinical-table td{padding:9px;text-align:left;border-bottom:1px solid #e2e8f0;overflow-wrap:anywhere}.gc-fh-source{padding:12px;background:#f1f5f9;margin:10px 0;overflow-wrap:anywhere}.gc-fh [data-pending-history]{margin-top:18px}.gc-fh [data-pending-history]>summary{cursor:pointer;color:#456892;font-size:13px}.gc-fh{overflow-wrap:anywhere}.gc-fh-heading>button{flex-shrink:0;white-space:nowrap}
.gc-fh .gc-cc,.gc-fh .gc-cc-drawer{--cc-text:#172c49;--cc-sub:#586b83;--cc-line:#dce4ee;--cc-blue:#215bbb;--cc-soft:#edf3ff;--cc-panel:#fff;}
.gc-fh .gc-cc{background:#f5f7fb;border:1px solid var(--cc-line);border-radius:14px;padding:20px;color:var(--cc-text);font:14px/1.45 system-ui,sans-serif}.gc-cc *{box-sizing:border-box}.gc-fh .gc-cc h2{font-size:22px;font-weight:650;margin:0}.gc-fh .gc-cc h3{font-size:16px;margin:0;font-weight:650}.gc-fh .gc-cc p{font-size:12px;color:var(--cc-sub);margin:5px 0}.gc-fh .gc-cc small{font-size:12px;color:var(--cc-sub);margin-top:4px}.gc-fh .gc-cc button{font:inherit;font-size:12px;color:var(--cc-text);background:var(--cc-panel);border:1px solid var(--cc-line);border-radius:7px;padding:8px 11px;cursor:pointer}.gc-fh .gc-cc input,.gc-fh .gc-cc select,.gc-fh .gc-cc textarea{background:var(--cc-panel);color:var(--cc-text);border:1px solid var(--cc-line);border-radius:7px;font:inherit;font-size:14px;padding:9px 10px;min-width:0;max-width:100%}.gc-cc .gc-fh-heading{margin-bottom:18px}.gc-cc .gc-clinical-filters{align-items:end;margin:0 0 15px;gap:10px}.gc-cc .gc-clinical-filters>label{flex:0 1 190px;font-size:12px;color:var(--cc-sub)}.gc-cc .gc-clinical-filters>label:first-child{flex:1 1 170px}.gc-cc .gc-fh-tabs{margin:0 0 15px;gap:7px}.gc-cc .gc-fh-tabs button{min-height:0;flex:initial}.gc-cc .gc-fh-tabs button[aria-pressed=true]{background:var(--cc-text);color:var(--cc-panel);border-color:var(--cc-text)}.gc-cc .gc-cc-more{margin:0 0 15px}.gc-cc .gc-cc-more>summary{color:var(--cc-sub);font-size:12px;cursor:pointer}.gc-cc .gc-cc-more[open]>.gc-fh-tabs{margin-top:12px}.gc-cc-layout{display:grid;gap:15px;align-items:start}.gc-cc-list{min-width:0}.gc-cc-table{width:100%;border-collapse:collapse;background:var(--cc-panel);table-layout:fixed}.gc-cc-table th{font-size:11px;color:var(--cc-sub);font-weight:600;text-align:left;padding:11px 10px;border-bottom:1px solid var(--cc-line)}.gc-cc-table th:nth-child(1){width:18%}.gc-cc-table th:nth-child(2){width:19%}.gc-cc-table th:nth-child(3){width:20%}.gc-cc-table th:nth-child(4){width:17%}.gc-cc-table th:nth-child(5){width:26%}.gc-cc-table td{padding:14px 10px;vertical-align:top;border-bottom:1px solid var(--cc-line);overflow-wrap:anywhere}.gc-cc-table .is-selected{background:var(--cc-soft)}.gc-fh .gc-cc button.gc-cc-name{font-weight:650;text-align:left;padding:0;border:0;border-radius:0;background:none;font-size:14px}.gc-cc-badges{display:flex;gap:4px;flex-wrap:wrap}.gc-cc-badge{display:inline-block;font-size:11px;padding:3px 6px;background:var(--cc-soft);color:var(--cc-blue);border-radius:5px}.gc-fh .gc-cc button.gc-cc-priority{display:block;width:100%;text-align:left;border:0;background:none;padding:0;font-size:14px}.gc-cc-priority strong{display:block;font-weight:600}.gc-cc-link{display:block;color:var(--cc-blue);font-size:12px;margin-top:6px}.gc-cc-tag{display:inline-block;font-size:11px;padding:3px 6px;border-radius:5px;margin-bottom:5px;background:#fff5df;color:#87580e}.gc-cc-tag.is-record{background:var(--cc-soft);color:var(--cc-blue)}.gc-cc-tag.is-alert{background:#fff0f1;color:#a33138}.gc-fh .gc-cc-drawer{box-sizing:border-box;position:fixed;inset:0;margin:auto;width:min(980px,calc(100% - 48px));max-width:none;max-height:calc(100dvh - 64px);overflow-y:auto;overscroll-behavior:contain;color:var(--cc-text);background:var(--cc-panel);border:1px solid var(--cc-line);border-radius:14px;padding:26px;box-shadow:0 24px 80px #10243a40}.gc-cc-drawer::backdrop{background:#10243a88}.gc-fh .gc-cc-drawer:not([open]){display:none}.gc-cc-drawer [data-clinical-profile-body]{max-width:100%}.gc-fh .gc-cc-drawer p{font-size:14px}.gc-fh .gc-cc-drawer h3{font-size:18px}.gc-cc-drawer .gc-fh-heading h3{overflow-wrap:anywhere;max-width:calc(100% - 120px)}.gc-cc-drawer .gc-fh-editor{margin:0;padding:0;border:0;background:none;max-width:none}.gc-cc-drawer .gc-fh-heading{align-items:start;margin-bottom:15px}.gc-cc-drawer .gc-fh-heading h3{font-size:20px}.gc-cc-drawer .gc-fh-heading>button{white-space:normal}.gc-cc-drawer .gc-fh-tabs{gap:5px}.gc-cc-drawer .gc-fh-tabs button{padding:10px 15px;font-size:14px}.gc-cc-drawer .gc-fh-signal{flex-wrap:wrap;gap:12px;padding:12px 0}.gc-cc-drawer .gc-fh-signal strong{font-size:13px}.gc-cc .gc-cc-detail{padding:12px 0;border-top:1px solid var(--cc-line)}.gc-cc .gc-cc-detail p{font-size:14px;color:var(--cc-text)}.gc-cc .gc-cc-detail small{font-size:12px;color:var(--cc-sub)}.gc-cc-other>summary{cursor:pointer;color:var(--cc-blue);font-size:12px;padding:9px 0}.gc-cc-deadline{padding:7px 0}.gc-cc-deadline strong{font-size:13px;font-weight:600}.gc-cc .gc-cc-focus{background:#fff0f1;color:#a33138;padding:10px;border-radius:7px;margin-bottom:12px}.gc-cc .gc-cc-focus p{color:#a33138}.gc-cc-footer{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-top:12px}.gc-cc .gc-fh-pages{justify-content:flex-start;flex-wrap:wrap;gap:10px}.gc-cc .gc-cc-warning{padding:10px;background:#fff5df;color:#87580e;margin-bottom:12px}.gc-cc-drawer .gc-clinical-grid{grid-template-columns:1fr}.gc-cc .gc-fh-foot{font-size:11px}.gc-cc-drawer .gc-fh-actions{margin-top:10px}.gc-cc .gc-clinical-context+.gc-clinical-context{border-top:1px solid var(--cc-line);padding-top:14px;margin-top:14px}

@media(max-width:700px){.gc-fh .gc-cc{padding:13px}.gc-cc .gc-clinical-filters{flex-direction:row;align-items:end}.gc-cc .gc-clinical-filters>label,.gc-cc .gc-clinical-filters>label:first-child{flex:1 1 130px}.gc-cc-table thead{display:none}.gc-cc-table,.gc-cc-table tbody,.gc-cc-table tr,.gc-cc-table td{display:block;width:100%}.gc-cc-table tr{padding:12px;border-bottom:1px solid var(--cc-line)}.gc-cc-table td{border:0;padding:5px 0}.gc-cc-table td[data-label]:before{content:attr(data-label);display:block;font-size:11px;color:var(--cc-sub);margin-bottom:3px}.gc-fh .gc-cc h2{font-size:21px}.gc-fh .gc-cc input,.gc-fh .gc-cc select,.gc-fh .gc-cc textarea{font-size:16px}.gc-fh .gc-cc-drawer{width:calc(100% - 20px);max-height:calc(100dvh - 24px);padding:16px;border-radius:12px}.gc-cc-drawer .gc-fh-heading{flex-wrap:wrap}.gc-cc-drawer .gc-fh-heading h3{max-width:100%;font-size:18px}.gc-fh .gc-cc .gc-fh-heading>button{padding:8px}.gc-clinical-grid{grid-template-columns:1fr}}
@media(pointer:coarse){.gc-fh .gc-cc button{min-height:44px}.gc-cc .gc-fh-tabs button{min-height:44px}}
`;
