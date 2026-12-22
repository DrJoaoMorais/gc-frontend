import {createDirectWorkspace,directAllowed} from './questionarios-direto.js?v=20261222-urinario-face';
import { mountProfessionalPanel } from './questionarios-profissionais.js?v=20261222-urinario-face';
import { PRE, CATALOG, normalized, intakeLabel, intakeState, toggleIntakeSelection, selectedQuestionnaireType, defaultExpiry, activeIntakes } from './questionarios-model.js?v=20261222-urinario-face';
import { openIntakeResponseModal } from '../../../relatorios/v2/intake-viewer/intake-viewer.js?v=20261222-whodas';

import { isWhodas } from '../../../intake/whodas.js?v=20261222-whodas';

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function fmtDate(iso) {
  const date = new Date(iso || NaN);
  return Number.isFinite(date.getTime()) ? date.toLocaleDateString('pt-PT',{day:'2-digit',month:'2-digit',year:'numeric'}) : '—';
}
function tokenHex() { const bytes = new Uint8Array(18); crypto.getRandomValues(bytes); return Array.from(bytes, b=>b.toString(16).padStart(2,'0')).join(''); }
function statusBadge(row) { const state = intakeState(row); return `<span class="gcq-badge gcq-${state.key}">${state.label}</span>`; }
function card(item) { return `<article class="gcq-instrument" data-q-id="${esc(item.id)}"><label class="gcq-send-select" title="Selecionar para envio"><input aria-label="Selecionar ${esc(item.title)} para envio" type="checkbox" ${item.category==='reuma'?'data-reuma-scale':''} value="${esc(item.id)}"></label><span class="gcq-instrument-info"><strong>${esc(item.title)}</strong><small>${esc(item.purpose)}</small></span><button type="button" class="gcq-btn gcq-open-instrument" data-direct-q="${esc(item.id)}">Abrir</button></article>`; }

/* Existing link workflow and the distinct authenticated clinical capture share this view. */
export function mountQuestionariosWorkspace({ host, patientId, clinicId, sb=window.sb, initialTab='catalog', userRole=null, onClose, openResponse=openIntakeResponseModal } = {}) {
  if (!host || !patientId || !clinicId) throw new Error('Doente ou clínica não identificados.');
  let selection = new Set(), rows = [], filter='all', activeId=null, tab=['history','professional'].includes(initialTab)?initialTab:'catalog';
  let whodasReady=false;
  let historyFailure=false, historyReady=false, busy=false, destroyed=false, activeChoice='', reviewEpoch=0, historyEpoch=0;
  const alive=()=>!destroyed && host.isConnected;
  const $=s=>host.querySelector(s), $$=s=>Array.from(host.querySelectorAll(s));
  host.innerHTML=`
    <div class="gcq-sticky"><header class="gcq-header"><div><button type="button" class="gcq-back" id="gcq-back">← Voltar à ficha do doente</button><h1>Questionários e escalas</h1></div></header>
    <nav class="gcq-tabs gcq-group-tabs" aria-label="Questionários e escalas"><button type="button" data-q-tab="catalog">Questionários do doente</button><button type="button" data-q-tab="professional">Escalas profissionais</button><button type="button" data-q-tab="history">Histórico e resultados <span id="gcq-total" class="gcq-count">—</span></button></nav></div>
    <section id="gcq-professional" hidden></section>
    <div id="gcq-history-error" class="gcq-error" role="alert" hidden></div>
    <section class="gcq-catalog-layout" id="gcq-catalog">
      <article class="gcq-panel"><h2>Questionários e escalas</h2><p class="gcq-muted">Abra para preencher no GC. Marque a caixa apenas se pretender enviar por link.</p>
        <div class="gcq-tools"><label class="gcq-search"><span aria-hidden="true">⌕</span><input id="gcq-search" type="search" placeholder="Pesquisar questionários e escalas" aria-label="Pesquisar instrumentos"></label><select id="gcq-category" aria-label="Categoria"><option value="all">Todas as categorias</option><option value="pre">Pré-consulta</option><option value="reuma">Reumatologia / axial</option><option value="upper">Membro superior</option><option value="function">Funcionalidade e incapacidade</option><option value="pelvic">Pavimento pélvico / urinário</option></select></div>
        <div class="gcq-instruments gcq-unified" id="gcq-instruments">${CATALOG.map(card).join('')}</div>
        <p class="gcq-note">BASFI, BASDAI, HAQ-DI e QuickDASH: registos digitais adaptados, não versões validadas. WHODAS: versão OMS em português do Brasil, quando disponível.</p>
        <p id="gcq-no-results" class="gcq-muted" hidden>Não foram encontrados instrumentos.</p>
      </article>
      <div class="gcq-side"><article class="gcq-panel"><div class="gcq-section-title"><h2>Enviar por link</h2><span class="gcq-count" id="gcq-selected-count">0</span></div><div class="gcq-selected" id="gcq-selected"></div>
        <p id="intakeHaqConfirmWrap" class="gcq-note gcq-warning" hidden>HAQ-DI: referência ao original em inglês, não uma tradução validada.</p>
        <label class="gcq-field" for="intakeExpira">Data limite para responder</label><input id="intakeExpira" type="date" min="${defaultExpiry(new Date(),0)}" value="${defaultExpiry()}">
        <label class="gcq-field" for="intakeConsulta">Associar a consulta (opcional)</label><select id="intakeConsulta"><option value="">Nenhuma</option></select><p id="gcq-appointment-error" class="gcq-note" hidden>Não foi possível carregar as consultas. Pode gerar o link sem associação.</p>
        <div id="gcq-active" hidden></div><div id="intakeGerarErro" class="gcq-error" role="alert" hidden></div>
        <button type="button" id="intakeGerar" class="gcq-btn gcq-primary gcq-block" disabled>Gerar link</button><p class="gcq-note gcq-centered">Um único link por pedido. As escalas podem ir juntas.</p><div id="intakeResultado" role="status"></div>
      </article><article class="gcq-panel"><div class="gcq-section-title"><h2>Últimos pedidos</h2><button type="button" id="gcq-view-history" class="gcq-link">Ver histórico →</button></div><div id="gcq-latest" class="gcq-muted">A carregar…</div></article></div>
    </section>
    <section id="gcq-history" hidden><article class="gcq-panel gcq-direct-history"><div class="gcq-section-title"><h2>Preenchidos no GC</h2><button class="gcq-link" type="button" id="gcq-direct-refresh">Atualizar</button></div><div id="gcq-direct-list" class="gcq-muted">A carregar…</div><div id="gcq-direct-result" hidden></div></article><div class="gcq-stats"><div><small>Concluídos</small><strong class="gcq-stat-complete" id="gcq-complete">—</strong></div><div><small>Por concluir</small><strong class="gcq-stat-pending" id="gcq-pending">—</strong></div><div><small>Expirados</small><strong class="gcq-stat-expired" id="gcq-expired">—</strong></div></div><div class="gcq-history-layout"><article class="gcq-panel gcq-history-panel"><div class="gcq-history-head"><div class="gcq-section-title"><h2>Questionários enviados</h2><button type="button" class="gcq-link" id="gcq-refresh">Atualizar</button></div><div class="gcq-filters" aria-label="Filtrar pedidos"><button type="button" data-q-filter="all">Todos</button><button type="button" data-q-filter="complete">Concluídos</button><button type="button" data-q-filter="pending">Pendentes</button><button type="button" data-q-filter="expired">Expirados</button></div></div><div id="gcq-history-list" class="gcq-list">A carregar…</div></article><div id="gcq-result" class="gcq-panel gcq-result" aria-live="polite"><p class="gcq-muted">Selecione um pedido.</p></div></div></section>`;
  let directRows=[];
  const direct=createDirectWorkspace({host,sb,patientId,clinicId,role:userRole,onSaved:()=>refreshDirect(),onStatus:message=>showError(message)});
  const professionalPanel=mountProfessionalPanel({root:$('#gcq-professional'),sb,patientId,clinicId,role:userRole,openDirect:(type,title)=>direct.open(type,title)});
  function directTitle(r){return r.instrument.startsWith('professional:')?(r.definition?.title||r.instrument.slice(13)):intakeLabel(r.instrument).replace(/^Reumatologia — /,'');}
  async function refreshDirect(){
    const el=$('#gcq-direct-list');if(!el)return;
    try{const values=await direct.list();if(!alive())return;directRows=values;
      el.innerHTML=values.length?values.map(r=>`<button class="gcq-latest-row" data-direct-history="${esc(r.id)}" type="button"><span><strong>${esc(directTitle(r))}</strong><small>${fmtDate(r.created_at)} · Preenchimento clínico</small></span><span class="gcq-badge gcq-complete">Concluído</span></button>`).join(''):'Sem preenchimentos diretos registados.';
      $$('[data-direct-history]').forEach(btn=>btn.onclick=async()=>{const r=directRows.find(x=>x.id===btn.dataset.directHistory);if(!r)return;const result=$('#gcq-direct-result');result.hidden=false;result.textContent='A carregar…';try{const text=await direct.resultText(r);if(!alive())return;result.replaceChildren();const pre=document.createElement('pre');pre.textContent=text;const copy=document.createElement('button');copy.className='gcq-btn';copy.textContent='Copiar resultados';copy.onclick=async()=>{try{await navigator.clipboard.writeText(text);copy.textContent='Copiado';}catch{copy.textContent='Selecione e copie o texto abaixo';}};result.append(copy,pre);}catch(e){result.textContent=e.message;}});
    }catch(e){if(alive())el.textContent=e.message;}
  }
  function showError(text='') {const el=$('#intakeGerarErro');el.hidden=!text;el.textContent=text;}
  function syncActiveChoice() {
    const active = selection.has(PRE) ? activeIntakes(rows,clinicId).find(row=>!isWhodas(row.questionnaire_type)&&row.questionnaire_type!=='urinary_symptoms_v1') : null;
    const el=$('#gcq-active'); el.hidden=!active;
    if (!active) {el.innerHTML='';activeChoice='';return;}
    el.innerHTML=`<div class="gcq-warning"><strong>Já existe um pedido ativo nesta clínica</strong><p>${esc(intakeLabel(active.questionnaire_type))} · válido até ${fmtDate(active.expires_at)}</p><label><input type="radio" name="gcq-existing" value="keep" ${activeChoice==='keep'?'checked':''}> Manter ambos</label><label><input type="radio" name="gcq-existing" value="replace" ${activeChoice==='replace'?'checked':''}> Substituir este pedido (o link anterior deixa de funcionar)</label></div>`;
    el.querySelectorAll('input').forEach(input=>{input.disabled=busy;input.onchange=()=>{activeChoice=input.value;syncSend();}});
  }
  function syncSend(){const active=selection.has(PRE)&&activeIntakes(rows,clinicId).some(row=>!isWhodas(row.questionnaire_type)&&row.questionnaire_type!=='urinary_symptoms_v1');$('#intakeGerar').disabled=busy||!historyReady||!selection.size||(active&&!activeChoice);}
  function syncSelection(){
    $$('.gcq-instrument').forEach(el=>{const on=selection.has(el.dataset.qId);el.classList.toggle('is-selected',on);el.querySelector('input').checked=on;el.querySelector('input').disabled=busy;});
    $('#gcq-selected-count').textContent=selection.size;
    $('#gcq-selected').innerHTML=selection.size?CATALOG.filter(s=>selection.has(s.id)).map(s=>`<div><strong>${esc(s.title)}</strong><button type="button" class="gcq-remove" data-remove-q="${esc(s.id)}" aria-label="Remover ${esc(s.title)}" ${busy?'disabled':''}>×</button></div>`).join(''):'<p class="gcq-muted">Selecione um instrumento para começar.</p>';
    $$('[data-remove-q]').forEach(btn=>btn.onclick=()=>{selection=toggleIntakeSelection(selection,btn.dataset.removeQ,false);activeChoice='';showError();syncSelection();});
    $('#intakeHaqConfirmWrap').hidden=!selection.has('haq_di');syncActiveChoice();syncSend();
  }
  function setBusy(on){busy=on;$('#intakeExpira').disabled=on;$('#intakeConsulta').disabled=on;$('#intakeGerar').textContent=on?'A gerar…':'Gerar link';syncSelection();}
  function catalogFilter(){const q=normalized($('#gcq-search').value), cat=$('#gcq-category').value;let n=0;$$('[data-q-id]').forEach(el=>{const item=CATALOG.find(s=>s.id===el.dataset.qId);const category=item.id==='quickdash'?'upper':item.category==='whodas'||item.id==='haq_di'?'function':item.category;const search=normalized(item.title+' '+item.purpose+' '+(item.category==='reuma'?'Reumatologia':'')+' '+(category==='function'?'Funcionalidade incapacidade':category==='upper'?'Membro superior':''));const match=(item.category!=='whodas'||whodasReady)&&(cat==='all'||category===cat)&&search.includes(q);el.hidden=!match;if(match)n++;});$('#gcq-no-results').hidden=n!==0;}
  function filteredRows(){return rows.filter(r=>{const key=intakeState(r).key;return filter==='all'||key===filter||(filter==='pending'&&['wait','progress'].includes(key));});}
  function renderCounts() {const count=k=>rows.filter(r=>intakeState(r).key===k).length;$('#gcq-total').textContent=rows.length;$('#gcq-complete').textContent=count('complete');$('#gcq-pending').textContent=count('wait')+count('progress');$('#gcq-expired').textContent=count('expired');$('#gcq-latest').innerHTML=rows.length?rows.slice(0,2).map(r=>`<button type="button" class="gcq-latest-row" data-open-q="${esc(r.id)}"><span><strong>${esc(intakeLabel(r.questionnaire_type).replace(/^Reumatologia — /,''))}</strong><small>${fmtDate(r.created_at)}</small></span>${statusBadge(r)}</button>`).join(''):'Sem pedidos anteriores.';$$('[data-open-q]').forEach(b=>b.onclick=()=>{activeId=b.dataset.openQ;filter='all';switchTab('history');});}
  function renderList(){
    $$('.gcq-filters button').forEach(b=>{b.classList.toggle('is-active',b.dataset.qFilter===filter);b.setAttribute('aria-pressed',String(b.dataset.qFilter===filter));});
    const list=filteredRows(); if (!list.some(r=>String(r.id)===String(activeId))) activeId=list.find(r=>r.status==='completed')?.id||list[0]?.id||null;
    $('#gcq-history-list').innerHTML=list.length?list.map(r=>`<button type="button" class="gcq-history-row ${String(r.id)===String(activeId)?'is-active':''}" data-history-q="${esc(r.id)}"><strong>${esc(intakeLabel(r.questionnaire_type).replace(/^Reumatologia — /,''))}</strong><div><small>Pedido ${fmtDate(r.created_at)}<br>${r.completed_at?'Concluído '+fmtDate(r.completed_at):'Limite '+fmtDate(r.expires_at)}</small>${statusBadge(r)}</div></button>`).join(''):'<p class="gcq-muted gcq-empty">Sem pedidos para este estado.</p>';
    $$('[data-history-q]').forEach(b=>b.onclick=()=>{activeId=b.dataset.historyQ;renderList();renderResult();});
  }
  async function renderResult(){
    const epoch=++reviewEpoch, result=$('#gcq-result'), row=rows.find(r=>String(r.id)===String(activeId));
    if (!row){result.innerHTML='<p class="gcq-muted">Selecione um pedido.</p>';return;}
    if (row.status!=='completed') {result.innerHTML=`<div class="gcq-section-title"><h2>${esc(intakeLabel(row.questionnaire_type))}</h2>${statusBadge(row)}</div><p class="gcq-muted">Pedido em ${fmtDate(row.created_at)} · Data limite ${fmtDate(row.expires_at)}</p><p>${intakeState(row).key==='expired'?'O prazo terminou.':'A aguardar preenchimento pelo doente.'} Ainda não existem resultados concluídos.</p>`;return;}
    result.innerHTML='<div class="gcq-response-mount"><p class="gcq-muted">A carregar respostas…</p></div>';
    const mount=result.firstElementChild;
    try {const response=await openResponse({patientId,clinicId:row.clinic_id||clinicId,tokenRow:row,mount});if(alive()&&epoch===reviewEpoch&&mount.isConnected&&!response)mount.innerHTML='<p class="gcq-error">Não foi possível carregar as respostas deste pedido. Tente novamente.</p>';}
    catch(e){if(alive()&&epoch===reviewEpoch&&mount.isConnected)mount.innerHTML='<p class="gcq-error">Não foi possível carregar as respostas deste pedido. Tente novamente.</p>';}
  }
  function switchTab(name){if(!['catalog','history','professional'].includes(name))name='catalog';tab=name;const isProfessional=name==='professional';$$('[data-q-tab]').forEach(b=>{b.classList.toggle('is-active',b.dataset.qTab===name);b.setAttribute('aria-pressed',String(b.dataset.qTab===name));});$('#gcq-professional').hidden=!isProfessional;$('#gcq-history-error').hidden=isProfessional||!historyFailure;$('#gcq-catalog').hidden=name!=='catalog';$('#gcq-history').hidden=name!=='history';if(isProfessional)professionalPanel.show();if(name==='history'){refreshDirect();if(historyReady){renderList();renderResult();}}else{++reviewEpoch;$('#gcq-result').innerHTML='<p class="gcq-muted">Selecione um pedido.</p>';}}
  async function refreshHistory(){
    const epoch=++historyEpoch;
    try {const {data,error}=await sb.from('intake_tokens').select('id, clinic_id, questionnaire_type, status, expires_at, created_at, completed_at, rgpd_accepted_at').eq('patient_id',patientId).order('created_at',{ascending:false});if(!alive()||epoch!==historyEpoch)return false;if(error)throw error;rows=data||[];historyReady=true;historyFailure=false;$('#gcq-history-error').hidden=true;renderCounts();syncSelection();if(tab==='history'){renderList();renderResult();}return true;}
    catch(e){if(!alive()||epoch!==historyEpoch)return false;historyReady=false;historyFailure=true;const el=$('#gcq-history-error');el.hidden=tab==='professional';el.innerHTML='Não foi possível consultar os questionários. <button type="button" class="gcq-link">Tentar novamente</button>';el.querySelector('button').onclick=refreshHistory;$('#gcq-latest').textContent='Histórico indisponível.';$('#gcq-history-list').textContent='Histórico indisponível.';syncSend();return false;}
  }
  async function loadAppointments(){try{const {data,error}=await sb.from('appointments').select('id, start_at').eq('patient_id',patientId).eq('clinic_id',clinicId).gte('start_at',new Date().toISOString()).order('start_at',{ascending:true}).limit(10);if(!alive())return;if(error)throw error;$('#intakeConsulta').innerHTML='<option value="">Nenhuma</option>'+(data||[]).map(a=>`<option value="${esc(a.id)}">${fmtDate(a.start_at)} ${esc(new Date(a.start_at).toLocaleTimeString('pt-PT',{hour:'2-digit',minute:'2-digit'}))}</option>`).join('');}catch(e){if(alive())$('#gcq-appointment-error').hidden=false;}}
  async function generate(){
    if(busy||!historyReady)return;showError();let type;try{type=selectedQuestionnaireType(selection);}catch(e){showError('Seleção inválida.');return;}if(!type){showError('Selecione pelo menos um instrumento.');return;}if(isWhodas(type)&&!whodasReady){showError('WHODAS indisponível.');return;}
    const expiry=$('#intakeExpira').value, appointmentId=$('#intakeConsulta').value||null;
    const expires=new Date(expiry+'T23:59:59');if(!expiry||!Number.isFinite(expires.getTime())||expires<=new Date()){showError('Indique uma data limite válida.');return;}
    const active=selection.has(PRE)?activeIntakes(rows,clinicId).find(row=>!isWhodas(row.questionnaire_type)&&row.questionnaire_type!=='urinary_symptoms_v1'):null;if(active&&!activeChoice){showError('Escolha se pretende manter ou substituir o pedido ativo.');return;}
    const replace=active&&activeChoice==='replace'?active:null;
    setBusy(true);$('#intakeResultado').innerHTML='';let link=null, warning='';
    try {
      const token=tokenHex();const {data:userRes,error:authError}=await sb.auth.getUser();if(authError||!userRes?.user?.id)throw new Error('Sessão não disponível. Volte a autenticar-se.');
      const {error}=await sb.from('intake_tokens').insert({token,patient_id:patientId,clinic_id:clinicId,appointment_id:appointmentId,questionnaire_type:type,expires_at:expires.toISOString(),created_by:userRes.user.id});if(error)throw error;
      link=`https://gc.joaomorais.pt/intake.html?t=${token}`;
      if(replace){try{const {data,error}=await sb.from('intake_tokens').update({status:'expired'}).eq('id',replace.id).eq('patient_id',patientId).eq('clinic_id',clinicId).in('status',['pending_rgpd','in_progress']).select('id');if(error||!data?.length)throw new Error('not confirmed');}catch(e){warning='O novo link foi criado, mas não foi possível confirmar a expiração do anterior. Verifique o histórico.';}}
    } catch(e) {if(alive())showError('Não foi possível gerar o link: '+(e?.message||'erro desconhecido'));}
    if(!alive())return;
    if(link){selection.clear();activeChoice='';$('#intakeResultado').innerHTML=`<div class="gcq-generated"><strong>Link gerado</strong><p>Válido até ${fmtDate(expires)}</p><input id="gcq-generated-link" readonly aria-label="Link do questionário" value="${esc(link)}"><button type="button" id="intakeCopiar" class="gcq-btn gcq-block">Copiar link</button><p id="gcq-copy-status" role="status" class="gcq-note"></p>${warning?`<p class="gcq-warning">${esc(warning)}</p>`:''}</div>`;$('#intakeCopiar').onclick=async()=>{try{await navigator.clipboard.writeText(link);$('#gcq-copy-status').textContent='Link copiado.';}catch(e){const input=$('#gcq-generated-link');input.focus();input.select();$('#gcq-copy-status').textContent='Copie o endereço selecionado (Ctrl+C ou Cmd+C).';}};await refreshHistory();}
    if(alive())setBusy(false);
  }
  $$('.gcq-instrument input').forEach(input=>input.onchange=()=>{selection=toggleIntakeSelection(selection,input.value,input.checked);activeChoice='';showError();syncSelection();});
  $$('[data-direct-q]').forEach(btn=>{const item=CATALOG.find(s=>s.id===btn.dataset.directQ);const type=selectedQuestionnaireType(new Set([item.id]));btn.disabled=!directAllowed(userRole,type);btn.title=btn.disabled?'Preenchimento clínico reservado a perfis autorizados':'Abrir sem criar nem enviar link';btn.onclick=()=>direct.open(type,item.title);});
  $('#gcq-direct-refresh').onclick=refreshDirect;
  $('#gcq-search').oninput=catalogFilter;$('#gcq-category').onchange=catalogFilter;
  $$('[data-q-tab]').forEach(b=>b.onclick=()=>switchTab(b.dataset.qTab));$$('[data-q-filter]').forEach(b=>b.onclick=()=>{filter=b.dataset.qFilter;renderList();renderResult();});
  $('#gcq-back').onclick=()=>onClose?.();$('#gcq-view-history').onclick=()=>switchTab('history');$('#gcq-refresh').onclick=refreshHistory;$('#intakeGerar').onclick=generate;
  async function loadWhodasAvailability(){try{const {data,error}=await sb.rpc('gc_whodas_available',{p_clinic_id:clinicId});if(!alive()||error||data!==true)return;whodasReady=true;catalogFilter();}catch{/* Fail closed: no WHODAS link when backend is unavailable. */}}
  syncSelection();catalogFilter();switchTab(tab);const ready=Promise.all([refreshHistory(),loadAppointments(),loadWhodasAvailability()]);
  return {ready,showTab:switchTab,destroy(){destroyed=true;reviewEpoch++;historyEpoch++;professionalPanel.destroy();direct.destroy();host.replaceChildren();}};
}
