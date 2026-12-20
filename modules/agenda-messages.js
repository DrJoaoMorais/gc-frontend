import { G } from './state.js';
import { escapeHtml as e } from './helpers.js';
import { icon } from './agenda-icons.js';
export function activeMessageClinic() {
  // Multi-clinic appointment views never become message channels.
  const ids = G.agendaClinicIds;
  if (Array.isArray(ids) && (ids.length !== 1 || String(ids[0]) !== String(G.activeClinicId))) return null;
  return G.activeClinicId || null;
}
function messageScope() {
  return activeMessageClinic() || G.agendaClinicIds?.map(String).sort().join(',') || '';
}
const queryOK = async query => { const { data, error } = await query; if (error) throw error; return data || []; };
export async function messageMembers(clinicId) {
  return queryOK(window.sb.rpc('agenda_message_members', {p_clinic_id: clinicId}));
}
export async function messagePatients(clinicId, term) {
  if (term.trim().length < 2) return [];
  const text = term.trim().replace(/[\\%_]/g, '\\$&');
  return queryOK(window.sb.from('patient_clinic').select('patient_id,patients!inner(id,full_name)').eq('clinic_id', clinicId).ilike('patients.full_name', `%${text}%`).order('patient_id').limit(20));
}
function clinicName(id) { const c = G.clinicsById?.[id] || G.clinics?.find(c => c.id === id); return c?.display_name || c?.name || 'Clínica'; }

const styles = `<style>
.gcm{background:white;border:1px solid #dbe5f0;border-radius:15px;overflow:hidden;color:#132f50;font-size:14px;margin:15px 0;overflow-wrap:anywhere;min-width:0}
.gcm .gm-row{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.gcm .gm-head{background:linear-gradient(110deg,#eaf3ff,#f6faff);padding:14px 16px;font-size:16px}
.gcm svg,.gm-badge svg{width:17px;height:17px;vertical-align:middle}
.gcm .gm-chip,.gm-badge,#gcAgendaWorkspace .aw-person .gm-badge{display:inline-flex;align-items:center;gap:4px;background:#e6f1ff;color:#1158ac;font-size:12px;padding:3px 7px;border-radius:9px;margin-left:4px}
.gcm .gm-general{color:#6942a9;background:#f0ebff;margin:0}
.gcm .gm-item{padding:13px 17px;border-top:1px solid #e6ecf3}
.gcm small{font-size:12px;color:#59718b}
.gcm .gm-text{margin:6px 0;white-space:pre-wrap;line-height:1.45}
.gcm .gm-actions{display:flex;gap:10px;flex-wrap:wrap;align-items:center;justify-content:flex-end}
.gcm button,.gcm input,.gcm select,.gcm textarea,#gcAgendaWorkspace .gcm button{padding:8px 10px;background:white;color:#1759a8;border:1px solid #d5e0ec;border-radius:8px;font:600 13px -apple-system,BlinkMacSystemFont,Arial;cursor:pointer}
.gcm button.gm-blue,#gcAgendaWorkspace .gcm button.gm-blue{background:#0962da;color:white;border-color:#0962da}
.gcm button.gm-link,#gcAgendaWorkspace .gcm button.gm-link{border:none;background:none;padding:4px 0;color:#125db4}
.gcm button.gm-ok,#gcAgendaWorkspace .gcm button.gm-ok{color:#08705b}
.gcm button:hover{filter:brightness(.91)}
.gcm button:disabled{opacity:.55}
.gcm .gm-bubble{background:#edf5ff;margin:12px 16px;width:fit-content;max-width:88%;padding:12px 15px;border-radius:4px 14px 14px}
.gcm .gm-mine{background:#e2f6ef;margin-left:auto;border-radius:14px 4px 14px 14px}
dialog.gcm{margin:auto;padding:0;width:min(540px,95vw);max-height:86dvh;overflow:auto;box-shadow:0 12px 65px #102e5144}
dialog.gcm::backdrop{background:#102e5166}
.gcm form{padding:16px}.gcm label{display:block;color:#56708b;margin:10px 0}
.gcm input,.gcm select,.gcm textarea{display:block;width:100%;margin-top:5px;font:inherit;box-sizing:border-box;cursor:auto;color:#102e51}
.gcm [role=alert]{color:#a63626}
.gcm .gm-list{max-height:430px;overflow:auto}
.gcm [hidden]{display:none!important}
.gcm .gm-tabs{justify-content:flex-start;padding:8px 12px;gap:4px;border-bottom:1px solid #e6ecf3}
.gcm .gm-tabs button[aria-pressed=true],#gcAgendaWorkspace .gcm .gm-tabs button[aria-pressed=true]{color:#0957ba;background:#e6f1ff;border-radius:8px;padding:7px}
.gcm .gm-tabs button,#gcAgendaWorkspace .gcm .gm-tabs button{font-size:12px;padding:6px}
.gcm .gm-bubble .gm-open,#gcAgendaWorkspace .gcm .gm-bubble .gm-open{display:block;width:100%;text-align:left;background:none;border:0;padding:0;white-space:normal;font:inherit;color:inherit;overflow-wrap:anywhere}
.gcm .gm-open:hover .gm-text{text-decoration:underline}
.gcm .gm-bubble small{display:block;font-size:12px;color:#49627a}
.gcm .gm-bubble .gm-text{display:block;margin:6px 0}
.gcm .gm-bubble .gm-actions{justify-content:flex-start}
.gcm .gm-mine .gm-actions{justify-content:flex-end}
.gcm .gm-list .gm-bubble{min-width:min(240px,85%);box-sizing:border-box}
.gcm .gm-list{padding-block:1px}
.gcm.gm-agenda .gm-list{max-height:300px}
.gcm .gm-thread{max-height:42vh;overflow:auto}
.gcm .gm-inbox-layout{display:flex;flex-wrap:wrap;min-width:0;align-items:stretch}
.gcm .gm-conversations{flex:1 1 190px;min-width:0;max-height:300px;overflow:auto;padding:6px;box-sizing:border-box;background:#f8fbff}
.gcm .gm-chat{flex:2 1 310px;min-width:0;display:flex;flex-direction:column;border-left:1px solid #e6ecf3;box-sizing:border-box}
.gcm button.gm-preview,#gcAgendaWorkspace .gcm button.gm-preview{display:block;width:100%;text-align:left;color:#132f50;font:inherit;background:white;border:1px solid #e6ecf3;border-radius:9px;padding:8px 10px;margin-bottom:5px;min-width:0;box-sizing:border-box}
.gcm button.gm-preview[aria-pressed=true],#gcAgendaWorkspace .gcm button.gm-preview[aria-pressed=true]{background:#e8f2ff;border-color:#96baf0}
.gcm .gm-preview-top{display:flex;align-items:baseline;gap:6px;justify-content:space-between}
.gcm .gm-preview-top b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
.gcm .gm-preview-top small{font-size:10px;white-space:nowrap;flex-shrink:0}
.gcm .gm-preview small.gm-preview-meta{display:block;font-size:11px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin:3px 0}
.gcm .gm-preview-text{display:block;font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gcm .gm-direction{font-size:10px;font-weight:650;color:#1158ac}
.gcm .gm-direction.gm-out{color:#08705b}
.gcm .gm-chat-head{padding:10px 12px;border-bottom:1px solid #e6ecf3}
.gcm .gm-chat-head small{display:block;margin-top:3px}
.gcm .gm-chat-body{flex:1;min-height:80px;max-height:250px;overflow:auto;padding:2px 0}
.gcm .gm-chat-body .gm-bubble{min-width:0;max-width:90%;margin:8px 12px;padding:9px 11px;box-sizing:border-box}
.gcm .gm-chat-body .gm-mine{margin-left:auto}
.gcm .gm-chat-footer{padding:8px 12px;border-top:1px solid #e6ecf3}
.gcm:not(.gm-agenda) .gm-conversations{max-height:150px}
.gcm:not(.gm-agenda) .gm-chat-body{max-height:210px}
.gcm .gm-inbox-layout:has(.gm-conversations){container-type:inline-size}
@container(max-width:540px){
  .gcm .gm-conversations{flex:1 1 100%;max-height:145px;border-bottom:1px solid #e6ecf3}
  .gcm .gm-chat{flex:1 1 100%;border-left:0}
  .gcm .gm-chat-body{max-height:210px}
}


.gcm.gm-agenda .gm-panel-switch{display:flex;align-items:center;gap:4px;flex-wrap:wrap;min-width:0}
.gcm.gm-agenda .gm-panel-switch button,#gcAgendaWorkspace .gcm.gm-agenda .gm-panel-switch button{font-size:14px;min-height:32px;padding:7px 10px;border:1px solid transparent;background:transparent;color:#132f50;white-space:nowrap;gap:5px}
.gcm.gm-agenda .gm-panel-switch button[aria-expanded=true],#gcAgendaWorkspace .gcm.gm-agenda .gm-panel-switch button[aria-expanded=true]{background:white;border-color:#cfe0f5;font-weight:700}
.gcm.gm-agenda .gm-panel-switch .gm-chip{margin-left:2px}
.gcm.gm-agenda .gm-week-panel{padding:10px 12px 0;min-width:0;border-top:1px solid #e6ecf3}
.gcm.gm-agenda .gm-week-meta{padding:0 2px 8px;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.gcm.gm-agenda .gm-week-host [data-aw-week-day]:focus-visible,.gcm.gm-agenda .gm-week-host [data-aw-week-appt]:focus-visible{outline:2px solid #1761b8;outline-offset:-2px}
</style>`;
export function messagesHTML(agenda=true){
  return styles+'<section id="gmInbox" class="gcm '+(agenda?'gm-agenda':'')+'">A carregar mensagens…</section>';
}
let current,agendaTab='messages';
const valid=s=>current===s && s.host.isConnected && G.sessionUser?.id===s.uid;
const stamp=v=>new Date(v).toLocaleString('pt-PT',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});
const name=m=>m.patients?.full_name||'Doente associado';
const topic=m=>m.patient_id?'<b>'+e(name(m))+'</b>':'<b class="gm-chip gm-general">Geral</b>';
const btn=(a,t,id='',cls='gm-link')=>`<button type="button" class="${cls}" data-gm="${a}" data-id="${e(id)}">${t}</button>`;
const sender=(s,m)=>m.author_id===s.uid?'Enviado por esta conta':e(s.names.get(m.clinic_id+':'+m.author_id)||'Utilizador da clínica');
const pending=(s,m)=>m.status==='pending'&&m.recipient_id===s.uid;
const archive=m=>`<button type="button" class="gm-link gm-ok" data-gm="resolve" data-id="${e(m.id)}" title="Marcar como tratada e arquivar para ambos">✓ Arquivar para ambos</button>`;
const actions=m=>`<div class="gm-actions">${btn('reply','↩ Responder',m.id)}${archive(m)}</div>`;
const newButton=()=>current?.members&&[...current.members.values()].some(list=>list.length)?btn('new','+ Nova mensagem','','gm-blue'):'';
const text=m=>'<p class="gm-text">'+e(m.body)+'</p>';
const context=m=>({pid:m.patient_id,cid:m.clinic_id,label:name(m)});
function bubble(s,m,active){
  const mine=m.author_id===s.uid;
  const recipient=e(s.names.get(m.clinic_id+':'+m.recipient_id)||'Utilizador da clínica');
  const direction=mine?'Para '+recipient:'De '+sender(s,m);
  const label=active?(pending(s,m)?'Por tratar':'A aguardar resposta'):'';
  const content=`<span class="gm-row">${topic(m)}<small>${stamp(m.created_at)}</small></span><small>${direction} · ${e(clinicName(m.clinic_id))}</small><span class="gm-text">${e(m.body)}</span>`;
  return `<div class="gm-bubble ${mine?'gm-mine':''}">${active?btn('view',content,m.id,'gm-open'):content}
    ${active?`<div class="gm-row"><small>${label}</small>${pending(s,m)?actions(m):archive(m)}</div>`:''}</div>`;
}
function conversation(s,m){
  const parts=[];
  for(let item=m;item;item=s.byId.get(item.reply_to))parts.unshift(item);
  return parts.map(item=>bubble(s,item,false)).join('');
}
function patientPanel(s,ctx){
  const rows=s.tips.filter(m=>m.patient_id===ctx.pid&&m.clinic_id===ctx.cid&&m.status==='pending');
  return `<div class="gm-row gm-head"><strong>${icon('mail')} Mensagens sobre ${e(ctx.label)}</strong>${newButton()}</div>
    <div class="gm-list">${rows.map(m=>bubble(s,m,true)).join('')||'<div class="gm-item">Sem mensagens pendentes.</div>'}</div>
    <div class="gm-item gm-row"><small>${e(clinicName(ctx.cid))}</small>${btn('history','Arquivo')}</div>`;
}
function preview(s,m,selected){
  const mine=m.author_id===s.uid;
  const peerId=mine?m.recipient_id:m.author_id;
  const peer=s.names.get(m.clinic_id+':'+peerId)||'Utilizador da clínica';
  const heading=m.patient_id?name(m):peer;
  const label=mine?'Enviada · A aguardar resposta':'Recebida · Por tratar';
  return `<button type="button" class="gm-preview" data-gm="select" data-id="${e(m.id)}" aria-pressed="${selected}">
    <span class="gm-preview-top"><b>${e(heading)}</b><small>${stamp(m.created_at)}</small></span>
    <small class="gm-preview-meta">${e(clinicName(m.clinic_id))}${m.patient_id?' · '+e(peer):' · Geral'}</small>
    <span class="gm-direction ${mine?'gm-out':''}">${label}</span>
    <span class="gm-preview-text">${e(m.body)}</span></button>`;
}
function inbox(s,rows){
  if(!rows.length)return '<div class="gm-item">Sem mensagens nesta lista.</div>';
  const selected=rows.find(m=>m.id===s.selected)||rows[0];
  s.selected=selected.id;
  const mine=selected.author_id===s.uid;
  const peer=s.names.get(selected.clinic_id+':'+(mine?selected.recipient_id:selected.author_id))||'Utilizador da clínica';
  return `<div class="gm-inbox-layout"><div class="gm-conversations" aria-label="Conversas em aberto">${rows.map(m=>preview(s,m,m.id===selected.id)).join('')}</div>
    <section class="gm-chat" aria-label="Conversa selecionada">
      <div class="gm-chat-head"><b>${e(selected.patient_id?name(selected):peer)}</b><small>${e(clinicName(selected.clinic_id))} · ${e(selected.patient_id?peer:'Geral')}</small></div>
      <div class="gm-chat-body">${conversation(s,selected)}</div>
      <div class="gm-chat-footer gm-row"><small>${pending(s,selected)?'Por tratar':'A aguardar resposta'}</small>${pending(s,selected)?actions(selected):archive(selected)}</div>
    </section></div>`;
}

function agendaPanel(s,count,body){
  if(!valid(s))return;
  const previousWeek=agendaTab==='calendar'&&s.host.querySelector('.gm-week-panel');
  const panel=(id,label)=>`<button type="button" class="gm-panel-tab" data-gm="panel" data-id="${id}" aria-expanded="${agendaTab===id}" aria-controls="gmAgendaPanelBody">${label}</button>`;
  s.host.innerHTML=`<div class="gm-row gm-head"><div class="gm-panel-switch" aria-label="Painéis da Agenda">${panel('messages',icon('mail')+' Mensagens <span class="gm-chip">'+count+'</span>')}${panel('calendar',icon('calendar')+' Calendário semanal')}</div>
    <div class="gm-actions">${agendaTab!=='closed'?btn('panel','Recolher ⌃','closed'):''}${agendaTab==='messages'?newButton():''}</div></div>
    <div id="gmAgendaPanelBody" ${agendaTab==='closed'?'hidden':''}>${agendaTab==='messages'?body:agendaTab==='calendar'?'<div class="gm-week-panel"><div class="gm-week-meta"><small>Semana do dia selecionado · Selecione um dia ou uma marcação para consultar a Agenda.</small><div class="gm-actions">'+btn('week-shift','‹ Semana anterior','-7')+btn('week-shift','Semana seguinte ›','7')+'</div></div><div class="gm-week-host" aria-live="polite">A carregar semana…</div></div>':''}</div>`;
  s.host.onclick=ev=>handle(s,ev);
  if(agendaTab==='calendar'){
    const nextWeek=s.host.querySelector('.gm-week-panel');
    if(previousWeek&&nextWeek)nextWeek.replaceWith(previousWeek);
    else loadWeeklyPanel(s);
  }
}
function chooseAgendaDay(s,day){
  if(!valid(s)||!/^\d{4}-\d{2}-\d{2}$/.test(day))return;
  const input=document.querySelector('#gcAgendaWorkspace #awDate');
  if(!input)return;
  input.value=day;
  input.dispatchEvent(new Event('change'));
}
async function loadWeeklyPanel(s){
  const host=s.host.querySelector('.gm-week-host'),day=G.selectedDayISO;
  if(!host)return;
  const scope=messageScope();
  const isCurrent=()=>valid(s)&&agendaTab==='calendar'&&host.isConnected&&s.host.contains(host)&&G.selectedDayISO===day&&messageScope()===scope;
  try{
    const {renderAgendaWeeklyCalendar}=await import('./gestaoagenda.js?v=20261220-global-admin');
    if(!isCurrent())return;
    if(!/^\d{4}-\d{2}-\d{2}$/.test(day)){host.textContent='Dia inválido.';return;}
    await renderAgendaWeeklyCalendar({host,day,ids:s.ids,isCurrent,onSelectDay:iso=>{if(isCurrent())chooseAgendaDay(s,iso)}});
  }catch(err){
    if(isCurrent())host.textContent='Não foi possível carregar o calendário. Reabra a aba para tentar novamente.';
  }
}
function repaintAgendaPanel(s){
  if(s.tips)paint(s);
  else agendaPanel(s,'—',s.failed?'<div class="gm-item">Mensagens indisponíveis. '+btn('retry','Tentar novamente')+'</div>':'<div class="gm-item">A carregar mensagens…</div>');
}

function paint(s){
  if(!valid(s))return;
  const rows=s.tips.filter(m=>m.status==='pending');
  const received=rows.filter(m=>pending(s,m));
  const sent=rows.filter(m=>!pending(s,m));
  const groups={all:rows,received,sent};
  const filter=s.filter||'all';
  const tab=(id,label)=>`<button type="button" class="gm-link" data-gm="filter" data-id="${id}" aria-pressed="${filter===id}">${label} (${groups[id].length})</button>`;
  const body=`${!rows.length?'':`<div class="gm-row gm-tabs">${tab('all','Em aberto')}${tab('received','Recebidas')}${tab('sent','Enviadas')}</div>${inbox(s,groups[filter])}`}
    <div class="gm-item gm-row"><small>${rows.length?received.length+' por tratar · '+sent.length+' a aguardar resposta':'Sem conversas em aberto'}</small>${btn('history',icon('clock')+' Arquivo')}</div>`;
  if(s.agenda)agendaPanel(s,rows.length,body);
  else{
    s.host.innerHTML=`<div class="gm-row gm-head"><strong>${icon('mail')} Mensagens <span class="gm-chip">${rows.length}</span></strong><div class="gm-actions">${newButton()}</div></div>${body}`;
    s.host.onclick=ev=>handle(s,ev);
  }
  const thread=s.host.querySelector('.gm-chat-body');
  if(thread)thread.scrollTop=thread.scrollHeight;
  paintPatientMessages();
}
export function paintPatientMessages(){
  const s=current;
  if(!s||!valid(s))return;
  if(!s.tips){
    const detail=document.querySelector('.gm-detail');
    if(detail)detail.textContent=s.failed?'Mensagens indisponíveis.':'A carregar mensagens…';
    return;
  }
  for(const node of document.querySelectorAll('[data-gm-patient]')){
    const {gmPatient:pid,gmClinic:cid,gmName:label}=node.dataset;
    if(!s.ids.includes(cid))continue;
    const ctx={pid,cid,label};
    if(node.classList.contains('gm-detail')){
      node.innerHTML=patientPanel(s,ctx);
      node.onclick=ev=>handle(s,ev,ctx);
    }else{
      const n=s.tips.filter(m=>m.status==='pending'&&m.patient_id===pid&&m.clinic_id===cid).length;
      node.innerHTML=n||s.agenda?icon('mail')+(n?' '+n:''):'';
      node.classList.toggle('gm-badge',!!node.innerHTML);
      if(s.agenda)node.onclick=ev=>{ev.stopPropagation();popup(s,'Mensagens',patientPanel(s,ctx),ctx)};
    }
  }
}
export async function refreshAgendaMessages(){
  const host=document.querySelector('#gcAgendaWorkspace #gmInbox');
  if(!host)return;
  const ids=messageScope().split(',').filter(Boolean);
  if(current?.host===host&&valid(current)&&current.dialog?.open&&current.ids.join(',')===ids.join(','))return;
  return loadMessages(ids,true);
}
export async function loadMessages(ids,agenda=false){
  const host=document.getElementById('gmInbox');
  if(!host)return;
  const uid=G.sessionUser?.id;
  current?.dialog?.remove();
  const s=current={ids,agenda,host,uid,names:new Map()};
  host.textContent='A carregar mensagens…';
  if(!uid||!ids.length){host.textContent='Selecione uma clínica.';return}
  if(agenda)agendaPanel(s,'—','<div class="gm-item">A carregar mensagens…</div>');
  try{
    const rows=[];
    const members=await Promise.all(ids.map(async cid=>[cid,await messageMembers(cid).catch(()=>[])]));
    for(const [cid,list] of members)for(const m of list)s.names.set(cid+':'+m.user_id,m.display_name);
    s.members=new Map(members);
    for(let offset=0;valid(s);offset+=200){
      const batch=await queryOK(window.sb.from('agenda_messages')
        .select('id,clinic_id,author_id,recipient_id,patient_id,body,status,created_at,reply_to,patients(full_name)')
        .in('clinic_id',ids).or('author_id.eq.'+uid+',recipient_id.eq.'+uid)
        .order('created_at',{ascending:false}).order('id').range(offset,offset+199));
      rows.push(...batch);
      if(batch.length<200)break;
    }
    s.byId=new Map(rows.map(m=>[m.id,m]));
    const parents=new Set(rows.map(m=>m.reply_to));
    s.tips=rows.filter(m=>!parents.has(m.id));
    paint(s);
  }catch{
    if(valid(s)){
      s.failed=true;
      if(agenda)repaintAgendaPanel(s);
      else{
        host.innerHTML='<div class="gm-item">Mensagens indisponíveis. '+btn('retry','Tentar novamente')+'</div>';
        host.onclick=()=>loadMessages(ids,agenda);
      }
      const detail=document.querySelector('.gm-detail');
      if(detail)detail.textContent='Mensagens indisponíveis.';
    }
  }
}
function popup(s,title,html,ctx){
  s.dialog?.remove();
  const d=s.dialog=document.createElement('dialog');
  d.className='gcm';
  d.innerHTML=`<div class="gm-head gm-row"><strong>${e(title)}</strong>${btn('close','Fechar')}</div>${html}`;
  d.onclick=ev=>handle(s,ev,ctx);
  d.onclose=()=>d.remove();
  s.host.append(d);
  d.showModal();
  return d;
}
function handle(s,ev,ctx){
  const b=ev.target.closest('[data-gm]');
  if(!b||!valid(s))return;
  ev.stopPropagation();
  const m=s.byId?.get(b.dataset.id);
  switch(b.dataset.gm){
    case 'close':s.dialog.close();break;
    case 'filter':s.filter=b.dataset.id;paint(s);break;
    case 'select':if(m&&m.status==='pending'){s.selected=m.id;paint(s);[...s.host.querySelectorAll('.gm-preview')].find(x=>x.dataset.id===String(m.id))?.focus({preventScroll:true});}break;
    case 'panel':{
      if(!s.agenda||!['messages','calendar','closed'].includes(b.dataset.id))break;
      agendaTab=agendaTab===b.dataset.id?'closed':b.dataset.id;
      repaintAgendaPanel(s);
      break;
    }
    case 'week-shift':{
      if(!s.agenda||agendaTab!=='calendar'||!['-7','7'].includes(b.dataset.id))break;
      const d=new Date(G.selectedDayISO+'T12:00:00');
      if(!Number.isFinite(d.getTime()))break;
      d.setDate(d.getDate()+Number(b.dataset.id));
      const iso=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
      chooseAgendaDay(s,iso);
      break;
    }
    case 'retry':loadMessages(s.ids,s.agenda);break;
    case 'new':compose(s,ctx);break;
    case 'reply':compose(s,context(m),m);break;
    case 'history':{
      const list=s.tips.filter(x=>x.status==='resolved'&&(!ctx||(x.patient_id===ctx.pid&&x.clinic_id===ctx.cid)));
      popup(s,'Arquivo · Conversas tratadas',list.map(x=>`<div class="gm-item">${bubble(s,x,false)}<div class="gm-row">${btn('view','Ver conversa →',x.id)}${btn('reopen','Reabrir',x.id)}</div></div>`).join('')||'<div class="gm-item">Sem conversas arquivadas.</div>',ctx);
      break;
    }
    case 'view':if(pending(s,m)){compose(s,context(m),m);break}popup(s,m.patient_id?name(m):'Geral',conversation(s,m)+(m.status==='resolved'?btn('reopen','Reabrir',m.id):archive(m)),ctx);break;
    case 'resolve':case 'reopen':changeStatus(s,m,b);break;
  }
}
async function changeStatus(s,m,b){
  b.disabled=true;
  const status=m.status==='pending'?'resolved':'pending';
  try{
    const rows=await queryOK(window.sb.from('agenda_messages').update({status,hidden_from_home:false}).eq('id',m.id).eq('clinic_id',m.clinic_id).eq('status',m.status).select('id'));
    if(!rows.length)throw new Error();
    if(valid(s))await loadMessages(s.ids,s.agenda);
  }catch{b.disabled=false;if(valid(s))alert('Não foi possível atualizar. Volte a abrir as mensagens.')}
}
function compose(s,ctx,m){
  const clinics=ctx?[ctx.cid]:s.ids;
  const d=popup(s,m?'Responder':'Nova mensagem',`${m?'<div class="gm-thread">'+conversation(s,m)+'</div>':''}
    <form>
    <div ${m?'hidden':''}><label>Clínica<select name="clinic" required ${ctx?'disabled':''}>${clinics.length>1?'<option value="">Escolher clínica</option>':''}${clinics.map(c=>`<option value="${e(c)}">${e(clinicName(c))}</option>`).join('')}</select></label>
    <label>Para<select required name="recipient" ${m?'disabled':''}></select></label>
    ${ctx?'<b>'+e(ctx.pid?ctx.label:'Geral')+'</b>':'<label>Doente (opcional)<input autocomplete="off" name="patient" placeholder="Deixar vazio para mensagem geral"></label><div data-found></div>'}
    </div><label>${m?'Resposta':'Mensagem'}<textarea name="body" required maxlength="5000" rows="4"></textarea></label>
    <small>Mensagem interna · O doente associado não recebe esta mensagem.</small><p role="alert"></p>
    <div class="gm-actions">${m?archive(m):''}${btn('close','Cancelar')}<button class="gm-blue" type="submit">Enviar mensagem</button></div></form>`,ctx);
  const f=d.querySelector('form'),{clinic,recipient,patient,body}=f.elements;
  const results=f.querySelector('[data-found]'),error=f.querySelector('[role=alert]');
  let pid=ctx?.pid||null,ticket=0,timer;
  clinic.onchange=()=>{
    ticket++;
    clearTimeout(timer);
    if(patient){patient.value='';pid=null;results.replaceChildren();patient.disabled=!clinic.value}
    const members=(s.members.get(clinic.value)||[]).filter(u=>u.user_id!==s.uid);
    const choices=m?members.filter(u=>u.user_id===m.author_id):members;
    recipient.replaceChildren();
    if(choices.length!==1)recipient.add(new Option(!clinic.value?'Escolher primeiro a clínica':choices.length?'Selecionar destinatário':'Sem destinatário disponível',''));
    for(const u of choices)recipient.add(new Option(u.display_name||'Membro da clínica',u.user_id));
    recipient.disabled=choices.length<=1;
    clinic.disabled=!!ctx||clinics.length===1;
    error.textContent=clinic.value&&!choices.length?'Destinatário indisponível nesta clínica.':'';
  };
  clinic.onchange();
  if(m){const thread=d.querySelector('.gm-thread');thread.scrollTop=thread.scrollHeight;body.focus()}
  if(patient)patient.oninput=()=>{
    const version=++ticket;
    pid=null;results.replaceChildren();clearTimeout(timer);
    timer=setTimeout(async()=>{
      try{
        const matches=await messagePatients(clinic.value,patient.value);
        if(version!==ticket||!d.isConnected)return;
        if(!matches.length&&patient.value.trim().length>=2)results.textContent='Sem resultados nesta clínica.';
        for(const row of matches){
          const pick=document.createElement('button');
          pick.type='button';pick.textContent=row.patients.full_name;
          pick.onclick=()=>{ticket++;pid=row.patient_id;patient.value=pick.textContent;results.textContent='Doente selecionado';body.focus()};
          results.append(pick);
        }
      }catch{if(version===ticket)results.textContent='Pesquisa indisponível.'}
    },250);
  };
  f.onsubmit=async ev=>{
    ev.preventDefault();
    if(!valid(s)||!d.isConnected||!s.ids.includes(clinic.value))return;
    if(!recipient.value||!body.value.trim()||!s.members.get(clinic.value)?.some(u=>u.user_id===recipient.value&&u.user_id!==s.uid)|| (m&&recipient.value!==m.author_id)){error.textContent='Escolha o destinatário e escreva a mensagem.';return}
    if(patient?.value.trim()&&!pid){error.textContent='Selecione o doente da lista ou deixe a pesquisa vazia.';return}
    const send=f.querySelector('[type=submit]');
    if(send.disabled)return;
    send.disabled=true;
    try{
      await queryOK(window.sb.from('agenda_messages').insert({clinic_id:clinic.value,recipient_id:recipient.value,patient_id:pid,body:body.value.trim(),reply_to:m?.id||null}).select('id'));
      if(valid(s))await loadMessages(s.ids,s.agenda);
    }catch{send.disabled=false;error.textContent='Não foi possível enviar. Verifique se a mensagem já foi tratada.'}
  };
}
