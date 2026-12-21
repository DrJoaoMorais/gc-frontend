/* Acesso e partilha: usa os editores e as funções autorizadas existentes. */
(()=>{
 const el=id=>document.getElementById(id),safe=escapeHtml;
 let contacts={phone:'',email:''},contactLoaded=false,contactError=false,messageEdited=false,lastMessage='';
 const shortDate=value=>value?new Date(value).toLocaleDateString('pt-PT',{timeZone:'Europe/Lisbon'}):'Sem data definida';
 function dateEnd(value){if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return null;const [y,m,d]=value.split('-').map(Number),noon=new Date(Date.UTC(y,m-1,d,12));const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Lisbon',timeZoneName:'longOffset'}).formatToParts(noon),offset=parts.find(p=>p.type==='timeZoneName').value;const match=offset.match(/GMT([+-])(\d{2}):(\d{2})/),minutes=match?(Number(match[2])*60+Number(match[3]))*(match[1]==='+'?1:-1):0;return new Date(Date.UTC(y,m-1,d+1)-minutes*60000-1).toISOString()}
 function phoneNumber(raw){let n=String(raw||'').trim().replace(/[\s().-]/g,'');if(n.startsWith('00'))n='+'+n.slice(2);if(/^9\d{8}$/.test(n))n='+351'+n;if(!/^\+[1-9]\d{7,14}$/.test(n))return null;return n.slice(1)}
 const ready=()=>!!token&&!accessTerminated&&(!portal?.access_expires_at||new Date(portal.access_expires_at)>new Date());
 const available=()=>Object.keys(accessLabels).filter(k=>accessIncluded(k));
 const panel=el('patientLinkPanel');if(!panel)return;
 const old=document.createElement('div');old.hidden=true;old.id='legacyAccessControls';while(panel.firstChild)old.append(panel.firstChild);panel.append(old);
 panel.insertAdjacentHTML('beforeend',`<header class="as-heading"><div><h2>Acesso e partilha</h2><p>Período, conteúdos e envio da ligação do doente.</p></div><span id="asOverall" class="as-pill"></span></header><div class="as-top"><section class="as-box"><h3>Validade da ligação</h3><div class="as-date"><small>Fim do acompanhamento</small><strong id="asEnd"></strong><small>Hora de Lisboa · no final da data indicada</small></div><p>O acesso do doente termina nesta data. Os tratamentos e os prazos clínicos mantêm-se próprios.</p><div id="asExpiryHost"></div><p class="as-note">Alterar o acesso não acrescenta sessões nem prolonga medicação ou questionários.</p></section><section class="as-box"><h3>Dispositivo autorizado</h3><strong id="asDevice"></strong><p id="asDeviceInfo"></p><p>A autorização é do navegador. Safari e o navegador do WhatsApp podem ser reconhecidos como dispositivos diferentes.</p><div id="asDeviceActions" class="as-actions"></div></section></div><details class="as-box"><summary>Conteúdos disponíveis ao doente</summary><div id="asModules"></div><p id="asConflicts" class="as-warning" hidden></p></details><details class="as-box"><summary>Enviar ao doente</summary><div class="as-send"><div><label for="asPhone">Telefone da ficha · confirme o destinatário</label><input id="asPhone" type="tel" autocomplete="off"><label for="asEmail">Email da ficha</label><input id="asEmail" type="email" autocomplete="off"><p id="asContactsStatus" class="as-note">A consultar os contactos…</p><label for="asMessage">Mensagem editável</label><textarea id="asMessage" rows="7"></textarea><button class="btn" id="asResetMessage" type="button">Repor mensagem sugerida</button></div><aside><h4>Antes de enviar</h4><div id="asSendSummary"></div><div id="asEmptyContent" hidden><p><strong>Ainda não existe conteúdo gravado e incluído na ligação.</strong> Guarde e disponibilize primeiro a prescrição ou outro conteúdo clínico.</p><button class="btn primary" id="asReturnToPrescription" type="button">Voltar à prescrição</button></div><button class="btn" id="asPreview" type="button">Ver como o doente</button><div id="asLocalPreview" hidden></div><button class="btn primary" id="asWhatsApp" type="button">Abrir WhatsApp do doente ↗</button><p>A conversa abre com a mensagem preenchida. Confirme o envio no WhatsApp.</p><div class="as-actions"><button class="btn" id="asMail" type="button">Preparar email</button><button class="btn" id="asCopy" type="button">Copiar mensagem e ligação</button></div><p id="asSendStatus" role="status" aria-live="polite"></p></aside></div></details><details class="as-box as-security"><summary>Opções avançadas de acesso</summary><p>Use estas opções se precisar de retirar o acesso ou se o endereço foi enviado à pessoa errada. Para trocar de equipamento, use «Trocar dispositivo».</p><div class="as-actions" id="asSecurityActions"></div></details><div id="asRestartAccess"></div>`);
 const expiry=el('accessExpiry'),saveExpiry=el('saveAccessExpiry');el('asExpiryHost').append(expiry,saveExpiry);expiry.setAttribute('aria-label','Fim do acesso ao acompanhamento');saveExpiry.textContent='Guardar data de fim';
 el('asDeviceActions').append(el('resetDevice'));el('asSecurityActions').append(el('rotateLink'),el('terminateAccess'));el('asRestartAccess').append(el('startAccess'));
 const reset=el('resetDevice'),prepare=document.createElement('button');
 prepare.type='button';
 prepare.className='btn primary';
 prepare.textContent='Preparar envio ao doente';
 prepare.onclick=()=>sharePatientAccess();
 el('asDeviceActions').append(prepare);
 const deviceHint=el('asDeviceInfo').nextElementSibling;
 const browserNote=deviceHint.textContent;
 el('asDevice').setAttribute('aria-live','polite');
 function renderDevice(active){
   const bound=!!portal?.device_bound_at;
   const waiting=active&&portal?.device_bound_at===null;
   reset.style.display=waiting?'none':'';
   prepare.style.display=waiting?'':'none';
   if(bound&&active)reset.disabled=false;
   el('asDevice').textContent=bound?'Um navegador autorizado':waiting?'Nenhum dispositivo autorizado':'A aguardar ativação';
   const last=portal?.last_opened_at;
   el('asDeviceInfo').textContent=last?(waiting?'Histórico · Última abertura: ':'Última abertura: ')+new Date(last).toLocaleString('pt-PT',{timeZone:'Europe/Lisbon'}):'';
   deviceHint.textContent=waiting?'A ligação está livre para ativação. Envie-a ao doente sem a abrir no seu telemóvel. O primeiro navegador a ativá-la ficará autorizado.':browserNote;
 }
 const back=document.createElement('button');back.id='asBackToShare';back.className='btn';back.type='button';back.textContent='← Voltar a Acesso e partilha';back.hidden=true;el('careAreaTitle').before(back);
 const originalSelect=selectCareArea;selectCareArea=async function(key,exerciseMode){if(careArea!==key&&(dirty||careExercise?.hasUnsavedChanges()||el('questionForm')?.classList.contains('open'))){alert('Existem alterações por guardar. Guarde ou cancele a edição antes de mudar de área.');return}await originalSelect(key,exerciseMode);};
 async function openArea(key){await selectCareArea(key);if(careArea===key){panel.hidden=true;el('careShareToggle').setAttribute('aria-expanded','false');back.hidden=false;el('careAreaContent').scrollIntoView({block:'start'})}}
 back.onclick=async()=>{await selectCareArea('summary');if(careArea!=='summary')return;panel.hidden=false;el('careShareToggle').setAttribute('aria-expanded','true');back.hidden=true;refresh();panel.scrollIntoView({block:'start'})};
 function clinical(key){if(['pathology','activity'].includes(key)){const ss=(exercisePlan?.data?.sessions||[]).filter(s=>String(s.notes||'').startsWith('Origem:')===(key==='pathology'));return{label:'Sessões prescritas',end:ss.map(s=>s.date).filter(Boolean).sort().at(-1)||exercisePlan?.data?.endDate,detail:el('accessDomains').querySelector(`[data-access-detail="${key}"]`)?.textContent||'Sem plano'}}if(key==='diary')return{label:'Período de registo',end:diaryCalendarPeriod?.end,detail:diaryCalendarPeriod?.start?shortDate(diaryCalendarPeriod.start)+' – '+shortDate(diaryCalendarPeriod.end):'Sem diário activo'};if(key==='question'){const q=questionHistory.find(q=>(!q.portal_link_id||q.portal_link_id===portal?.id)&&['pending_rgpd','in_progress'].includes(q.status)&&new Date(q.expires_at)>new Date());return{label:'Prazo de resposta',end:q?.expires_at,detail:q?'Até '+shortDate(q.expires_at):'Sem questionário por responder'}}const meds=medications.filter(m=>m.enabled!==false);return{label:'Tratamento prescrito',end:meds.some(m=>!m.data_fim)?null:meds.map(m=>m.data_fim).sort().at(-1),detail:meds.length?meds.map(m=>m.nome+' · '+(m.data_fim?'até '+shortDate(m.data_fim):'sem data de fim')).join('; '):'Sem medicação activa',openEnded:meds.some(m=>!m.data_fim)}}
 function defaultMessage(){const first=patientName.trim().split(/\s+/)[0]||'';return `Olá${first?', '+first:''}.\n\nO seu acompanhamento está disponível: ${available().map(k=>accessLabels[k].toLowerCase()).join(', ')||'consulte as indicações disponíveis'}.\n\n${portalLink()}\n\n${portal?.access_expires_at?'Acesso até '+shortDate(portal.access_expires_at)+'. ':''}Guarde esta mensagem para voltar às suas indicações.\n\nDr. João Morais`}
 function updateMessage(force=false){const suggested=defaultMessage();if(force||!messageEdited){el('asMessage').value=suggested;lastMessage=suggested;messageEdited=false}else if(suggested!==lastMessage){el('asSendStatus').textContent='O acesso foi alterado. Reveja a mensagem ou reponha o texto sugerido.'}}
 function refresh(){const active=ready(),keys=available();el('asOverall').textContent=accessTerminated?'Acesso retirado':active?'✓ Acesso activo':'Ligação expirada';el('asOverall').className='as-pill '+(active?'on':'pending');el('asEnd').textContent=portal?.access_expires_at?shortDate(portal.access_expires_at):'Defina uma data de fim';renderDevice(active);
 const icons={pathology:'🦵',activity:'🏃',diary:'📓',med:'💊',question:'📋'};const order=['pathology','activity','diary','med','question'];
 const configurar={pathology:'Preparar plano',activity:'Preparar atividade',diary:'Configurar diário',med:'Registar medicação',question:'Preparar questionário'};
 el('asModules').innerHTML=order.map(key=>{const c=clinical(key),configured=!!accessClinicalState[key]?.on,included=accessIncluded(key);return `<article class="as-module"><button class="as-module-open" type="button" data-as-open="${key}"><span>${icons[key]}</span><div><strong>${safe(accessLabels[key])} ›</strong><small>${safe(c.detail||'Sem dados')}</small></div></button><div class="as-period"><small>${c.label}</small><strong>${c.end?shortDate(c.end):c.openEnded?'Sem data de fim':'Não definido'}</strong></div><div class="as-module-right"><span class="as-pill ${!active||!included?'':key==='question'?'pending':'on'}">${!configured?'Por preparar':!active?'Sem acesso':included?(key==='question'?'◷ Por responder':'✓ Activo'):configured?'Não incluído':'Não configurado'}</span>${configured
   ? `<label><input type="checkbox" data-as-include="${key}" ${included?'checked':''} ${accessTerminated?'disabled':''}>Incluir no acesso</label>`
   : accessTerminated ? '' : `<button type="button" class="btn" data-as-open="${key}" data-as-setup>${configurar[key]}</button>`}</div></article>`}).join('');
 el('asModules').querySelectorAll('[data-as-open]').forEach(b=>b.onclick=()=>openArea(b.dataset.asOpen));el('asModules').querySelectorAll('[data-as-include]').forEach(input=>input.onchange=async()=>{input.disabled=true;await persistAccess({[input.dataset.asInclude]:input.checked});refresh()});
 const end=portal?.access_expires_at,conflicts=keys.filter(k=>{const c=clinical(k);return end&&(c.openEnded||c.end&&new Date(c.end)>new Date(end))});el('asConflicts').hidden=!conflicts.length;el('asConflicts').textContent=conflicts.length?'Existem indicações clínicas depois do fim do acesso: '+conflicts.map(k=>accessLabels[k]).join(', ')+'. Reveja o acesso ou a prescrição. O tratamento não é suspenso automaticamente.':'';
 el('asSendSummary').textContent=patientName+'\n'+keys.map(k=>icons[k]+' '+accessLabels[k]).join('\n')+'\n'+(end?'Até '+shortDate(end):'Sem data de fim definida.');
 el('asEmptyContent').hidden=!active||keys.length>0;
 for(const id of ['asWhatsApp','asMail','asCopy'])el(id).disabled=!active||!keys.length||!!expiry.dataset.dirty;saveExpiry.disabled=accessTerminated||!expiry.dataset.dirty;expiry.disabled=accessTerminated;el('asPreview').disabled=!keys.length;el('asPreview').title='Pré-visualização local; não activa o navegador da clínica';updateMessage();
 }
 const quick=document.createElement('section');
 quick.id='asQuickShare';
 quick.hidden=true;
 quick.innerHTML=`<strong id="asQuickTitle" role="status"></strong>
   <span id="asQuickValidity"></span>
   <button type="button" class="btn" id="asQuickCopy">Copiar ligação</button>
   <button type="button" class="btn primary" id="asQuickWhatsApp">WhatsApp</button>
   <button type="button" class="btn" id="asQuickEditExpiry" aria-expanded="false">Renovar ligação</button>
   <form id="asQuickRenew" hidden>
     <label for="asQuickExpiryText">Até quando fica ativa?</label>
     <div class="as-expiry-field">
       <input id="asQuickExpiryText" type="text" inputmode="numeric" placeholder="DD/MM/AAAA" maxlength="10" autocomplete="off" required>
       <label class="as-expiry-picker" title="Abrir calendário">
         <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/></svg>
         <input type="date" id="asQuickExpiry" aria-label="Escolher data no calendário">
       </label>
     </div>
     <button type="submit" class="btn primary" id="asQuickRenewSave">Guardar validade</button>
   </form>
   <input type="text" id="asQuickLink" aria-label="Ligação do doente" readonly hidden>
   <p id="asQuickFeedback" role="status"></p>`;
 const prescriptionRoot=el('gcwoPrescricaoRoot');
 prescriptionRoot.after(quick);
 let phaseSaved=false, phaseIncluded=false, editingValidity=false, activatedHere=false, savingValidity=false;
 const naFase=()=>!!el('gcwoPatAvancar');
 el('asReturnToPrescription').onclick=async()=>{
   if(naFase()){
     panel.hidden=true;el('careShareToggle').setAttribute('aria-expanded','false');
     el('gcwoPatAvancar').scrollIntoView({block:'center'});el('gcwoPatAvancar').focus({preventScroll:true});
     return;
   }
   await openArea('pathology');
 };
 const expirada=()=>!!token&&!accessTerminated&&!ready();
 const primeiraValidade=()=>naFase()&&!!token&&!accessTerminated&&!portal?.access_expires_at&&
   !portal?.last_opened_at&&!portal?.device_bound_at&&
   !['med','diary','question','activity'].some(key=>accessIncluded(key));
 const dateInput=el('asQuickExpiry');
 const dateText=el('asQuickExpiryText');
 const saveValidity=el('asQuickRenewSave');
 function formatExpiryDate(iso){
   return iso ? iso.split('-').reverse().join('/') : '';
 }
 function typedExpiryDate(value){
   const text=value.trim();
   const parts=text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/) ||
     text.match(/^(\d{2})(\d{2})(\d{4})$/);
   if(!parts)return '';
   const [,day,month,year]=parts;
   const iso=[year,month.padStart(2,'0'),day.padStart(2,'0')].join('-');
   const parsed=new Date(iso+'T00:00:00Z');
   return Number.isFinite(parsed.getTime())&&parsed.toISOString().slice(0,10)===iso?iso:'';
 }
 dateText.oninput=()=>{
   dateInput.value=typedExpiryDate(dateText.value);
   el('asQuickFeedback').textContent='';
 };
 dateInput.oninput=dateInput.onchange=()=>{
   dateText.value=formatExpiryDate(dateInput.value);
   el('asQuickFeedback').textContent='';
 };
 el('asQuickEditExpiry').onclick=()=>{
   editingValidity=!editingValidity;
   if(editingValidity){
     dateInput.value=calendarDatePart(portal?.access_expires_at)||'';
     dateText.value=formatExpiryDate(dateInput.value);
     el('asQuickFeedback').textContent='';
   }
   refreshQuickShare();
   if(editingValidity){dateText.focus();dateText.select()}
 };
 el('asQuickRenew').onsubmit=async event=>{
   event.preventDefault();
   if(savingValidity)return;
   const value=typedExpiryDate(dateText.value), expires=dateEnd(value);
   if(!expires||value<isoDay(new Date())){
     el('asQuickFeedback').textContent='Introduza uma data válida, igual ou posterior a hoje (DD/MM/AAAA).';
     dateText.focus();
     return;
   }
   savingValidity=true;
   const first=primeiraValidade();
   refreshQuickShare();
   try{
     if(await persistAccess({},expires)){
       activatedHere=first;
       editingValidity=false;
       el('asQuickFeedback').textContent='Validade guardada. Ligação ativa até '+formatExpiryDate(value)+'.';
     }else{
       el('asQuickFeedback').textContent='Não foi possível guardar a validade. Tente novamente.';
     }
   }catch{
     el('asQuickFeedback').textContent='Não foi possível guardar a validade. Tente novamente.';
   }finally{
     savingValidity=false;
     refreshQuickShare();
   }
 };
 function resetQuickFeedback(){
   el('asQuickCopy').textContent='Copiar ligação';
   el('asQuickLink').hidden=true;
   el('asQuickLink').value='';
   el('asQuickFeedback').textContent='';
 }
 prescriptionRoot.addEventListener('gc-phase-rendered', event=>{
   phaseSaved=event.detail.saved;
   phaseIncluded=event.detail.included===true;
   if(!phaseSaved){editingValidity=false;activatedHere=false}
   const action=el('gcwoPatPublicacao');
   if(action)action.append(quick);
   else prescriptionRoot.after(quick);
   if(!phaseSaved)resetQuickFeedback();
   refreshQuickShare();
 });
 function quickCanShare(){
   return ready() && !primeiraValidade() && !dirty && !careExercise?.hasUnsavedChanges() &&
     (naFase() ? phaseSaved && phaseIncluded && accessIncluded('pathology') : accessIncluded('pathology') || accessIncluded('activity'));
 }
 function refreshQuickShare(){
   const pending=!!careExercise?.hasUnsavedChanges() || el('carePlanState').classList.contains('pending');
   if(!quick.isConnected)prescriptionRoot.after(quick);
   const phase=naFase(), expired=expirada(), first=primeiraValidade();
   const enabled=quickCanShare()&&!pending;
   quick.hidden=phase ? !phaseSaved||pending : !exerciseActive||pending||!el('gcwoGerar');
   if(phase)el('gcwoPatAvancar').hidden=!quick.hidden&&(enabled||((expired||first)&&phaseIncluded));
   el('asQuickRenew').hidden=quick.hidden||!(expired||first||editingValidity);
   if(dateInput.min!==isoDay(new Date()))dateInput.min=isoDay(new Date());
   dateInput.disabled=dateText.disabled=saveValidity.disabled=savingValidity;
   el('asQuickEditExpiry').hidden=!enabled||expired||first;
   el('asQuickEditExpiry').setAttribute('aria-expanded',String(editingValidity));
   el('asQuickEditExpiry').textContent=portal?.access_expires_at?'Renovar ligação':'Definir validade';
   saveValidity.textContent=savingValidity?'A guardar…':first?'Ativar ligação':'Guardar validade';
   el('asQuickCopy').hidden=el('asQuickWhatsApp').hidden=!enabled;
   el('asQuickValidity').textContent=enabled?(portal?.access_expires_at?'Ativa até '+shortDate(portal.access_expires_at):'Sem data de fim'):'';
   el('asQuickTitle').textContent=enabled?(phase&&!activatedHere?'Plano atualizado na ligação existente.':'Plano disponível.'):
     accessTerminated?'Acesso retirado.':expired?'Plano guardado. A ligação expirou.':
     first?'Plano guardado. Escolha a validade da ligação.':
     phase&&!phaseIncluded?'Plano guardado. Confirme o acesso antes de partilhar.':
     dirty?'Guarde as alterações clínicas antes de partilhar.':'Verifique se os exercícios estão incluídos no acesso.';
 }
 el('asQuickCopy').onclick=async()=>{
   if(!quickCanShare())return;
   resetQuickFeedback();
   const link=portalLink();
   try{
     await navigator.clipboard.writeText(link);
     el('asQuickCopy').textContent='Copiado ✓';
   }catch{
     const field=el('asQuickLink');
     field.value=link;
     field.hidden=false;
     field.focus();
     field.select();
     el('asQuickFeedback').textContent='Copie a ligação selecionada.';
   }
 };
 el('asQuickWhatsApp').onclick=()=>{
   if(!quickCanShare())return;
   const number=phoneNumber(el('asPhone').value);
   if(number&&!confirm('Abrir o WhatsApp para '+patientName+' ('+el('asPhone').value+')?'))return;
   window.open('https://wa.me/'+(number||'')+'?text='+encodeURIComponent(portalLink()),'_blank','noopener,noreferrer');
   el('asQuickFeedback').textContent='Confirme o destinatário no WhatsApp.';
 };
 const oldPlanHeader=refreshPlanHeader;
 refreshPlanHeader=function(){oldPlanHeader();refreshQuickShare()};
 new MutationObserver(refreshQuickShare).observe(el('gcwoPrescricaoRoot'),{childList:true});
 const originalRefresh=refreshAccessCards;refreshAccessCards=function(){originalRefresh();refresh();refreshQuickShare()};
 const originalLoad=load;load=async function(){await originalLoad();try{const{data,error}=await sb.from('patients').select('phone,email').eq('id',patientId).single();if(error)throw error;contacts={phone:data?.phone||'',email:data?.email||''};contactLoaded=true;contactError=false;el('asPhone').value=contacts.phone;el('asEmail').value=contacts.email}catch(_){contactError=true}el('asContactsStatus').textContent=contactError?'Não foi possível consultar os contactos. Introduza e confirme o contacto para este envio.':'Contactos da ficha. Alterações aqui aplicam-se apenas a este envio.';refresh()};
 expiry.oninput=()=>{expiry.dataset.dirty='true';refresh()};saveExpiry.onclick=async()=>{const value=expiry.value;if(!value||value<isoDay(new Date())){alert('Indique uma data de fim igual ou posterior a hoje.');return}saveExpiry.disabled=true;try{await persistAccess({},dateEnd(value))}finally{refresh()}};
 el('asMessage').oninput=()=>{messageEdited=true};el('asResetMessage').onclick=()=>updateMessage(true);
 el('asPreview').onclick=()=>{const host=el('asLocalPreview');host.hidden=!host.hidden;host.textContent='Olá, '+patientName.split(/\s+/)[0]+'\n'+available().map(k=>accessLabels[k]+' ›').join('\n')};
 function checkSend(){if(!ready()||expiry.dataset.dirty){alert('Confirme que a ligação está ativa e que a validade foi guardada.');return false}if(dirty||careExercise?.hasUnsavedChanges()){alert('Guarde as alterações clínicas antes de preparar o envio.');return false}if(!el('asMessage').value.includes(portalLink())){alert('A mensagem deve incluir a ligação pessoal do acompanhamento.');return false}return true}
 el('asWhatsApp').onclick=()=>{if(!checkSend())return;const number=phoneNumber(el('asPhone').value);if(!number){alert('Confirme um número com indicativo do país. Exemplo de formato: +351 seguido do número.');return}if(!confirm('Abrir a conversa de '+patientName+' no número '+el('asPhone').value+'?'))return;window.open('https://wa.me/'+number+'?text='+encodeURIComponent(el('asMessage').value),'_blank','noopener,noreferrer');el('asSendStatus').textContent='Mensagem preparada. Confirme o envio no WhatsApp. O GC não confirma a entrega.'};
 el('asMail').onclick=()=>{if(!checkSend())return;const email=el('asEmail').value.trim();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){alert('Confirme o email do doente.');return}location.href='mailto:'+encodeURIComponent(email)+'?subject='+encodeURIComponent('O seu acompanhamento')+'&body='+encodeURIComponent(el('asMessage').value);el('asSendStatus').textContent='Email preparado. Confirme o envio na sua aplicação.'};
 el('asCopy').onclick=async()=>{if(!checkSend())return;try{await navigator.clipboard.writeText(el('asMessage').value);el('asSendStatus').textContent='Mensagem e ligação copiadas.'}catch(_){el('asMessage').select();el('asSendStatus').textContent='Seleccione e copie a mensagem.'}};
 // As vias antigas deixam de contornar a janela de confirmação de contacto.
 sharePatientAccess=()=>{panel.hidden=false;el('careShareToggle').setAttribute('aria-expanded','true');el('asPhone').closest('details').open=true;el('asPhone').focus()};shareExerciseAccess=sharePatientAccess;
 const exerciseShare=el('exerciseShare');if(exerciseShare)exerciseShare.hidden=true;
 const oldShareRefresh=refreshExerciseShare;refreshExerciseShare=function(){oldShareRefresh();if(el('exerciseShare'))el('exerciseShare').hidden=true};
 const oldQuestionLink=questionnaireDirectLink;questionnaireDirectLink=()=>portalLink();
 const oldRenderQuestions=renderQuestionnaires;renderQuestionnaires=function(){oldRenderQuestions();document.querySelectorAll('[data-copy-questionnaire]').forEach(b=>b.textContent='Copiar ligação do acompanhamento')};
 // O acesso tem um único atalho na navegação clínica.
 const shareToggle=el('careShareToggle'),tabs=document.querySelector('.care-area-tabs');
 const navRow=document.createElement('div');navRow.className='as-navigation-row';tabs.before(navRow);navRow.append(tabs,shareToggle);
 refresh();
 // Contactos são metadados da ficha, nunca inferidos da mensagem.
 if(!isLocalPreview&&patientId&&clinicId)sb.from('patients').select('phone,email').eq('id',patientId).single().then(({data,error})=>{if(!error&&data){contacts=data;el('asPhone').value=data.phone||'';el('asEmail').value=data.email||'';el('asContactsStatus').textContent='Confirme o destinatário. Alterações aqui aplicam-se apenas a este envio.'}else el('asContactsStatus').textContent='Introduza e confirme o contacto para este envio.'});
 window.__gc_accessSharingTest={dateEnd,phoneNumber,refresh};
})();
