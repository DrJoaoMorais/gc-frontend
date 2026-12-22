/* Navigation only: reuses existing professional assessment and delegated-link flows.
 * Does not create records, permissions, tokens or new questionnaire definitions. */
const esc = v => String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const PROFESSIONAL_CORE = Object.freeze([
  { name:'Barthel', purpose:'Autonomia nas atividades da vida diária' },
  { name:'TUG', purpose:'Mobilidade funcional' },
  { name:'SPPB', purpose:'Desempenho físico dos membros inferiores' },
  { name:'Berg', purpose:'Equilíbrio funcional' }
]);
const MEDICAL_ROLES=new Set(['super_admin','admin','medico']);
const TYPES=new Set(['teleconsulta','pfp']);
export function canOpenMedicalAssessment(role){return MEDICAL_ROLES.has(role);}
export function professionalExamUrl({ patientId,clinicId,consultation,assessment=null,region,origin }) {
  if(!patientId||!clinicId||!consultation?.id||consultation.patient_id!==patientId||consultation.clinic_id!==clinicId||!TYPES.has(region))throw new Error('Consulta, clínica ou tipo de avaliação inválido.');
  if(assessment&&(!assessment.id||assessment.patient_id!==patientId||assessment.clinic_id!==clinicId||assessment.consultation_id!==consultation.id||assessment.assessment_type!==region))throw new Error('A avaliação não pertence à consulta selecionada.');
  const url=new URL('/modules/obj/regiao.html',origin);
  for(const [k,v] of Object.entries({r:region,p:patientId,c:clinicId,s:consultation.id,tab:region==='teleconsulta'?'pedidos':'exame'}))url.searchParams.set(k,v);
  if(assessment)url.searchParams.set('a',assessment.id);
  return url.href;
}
function displayDate(value){if(!value)return 'Data não disponível';const date=new Date(value.length===10?value+'T12:00:00':value);return Number.isFinite(date.getTime())?date.toLocaleDateString('pt-PT'):'Data não disponível';}
function consultationLabel(row){const date=displayDate(row.report_date);const created=new Date(row.created_at);return date+(Number.isFinite(created.getTime())?' · '+created.toLocaleTimeString('pt-PT',{hour:'2-digit',minute:'2-digit'}):'');}
export function mountProfessionalPanel({root,sb,patientId,clinicId,role,openUrl=url=>window.open(url,'_blank','noopener,noreferrer')}){
  const canEdit=canOpenMedicalAssessment(role);let consultations=[],assessments=[],loaded=false,loading=false,destroyed=false;
  root.innerHTML=`<div class="gcq-catalog-layout"><article class="gcq-panel"><h2>Avaliações por profissionais</h2><p class="gcq-muted">Médico, fisioterapeuta ou enfermeiro, consoante a avaliação e as competências aplicáveis.</p><div class="gcq-pro-list">${PROFESSIONAL_CORE.map(s=>`<div><strong>${esc(s.name)}</strong><small>${esc(s.purpose)}</small></div>`).join('')}</div><details class="gcq-pro-details"><summary>Outros testes disponíveis</summary><p>Tinetti, força MRC, Ashworth modificada e registo da dor.</p></details><div class="gcq-pro-specific"><h3>Avaliação específica</h3><div><strong>House-Brackmann / Sunnybrook</strong><small>Paresia facial — exame profissional.</small></div><div><strong>Constant-Murley</strong><small>Ombro — transcrição das componentes já avaliadas. Apenas copiar/imprimir; não guarda automaticamente.</small></div></div></article><article class="gcq-panel"><h2>Preencher ou pedir avaliação</h2>${canEdit?`<p class="gcq-muted">Escolha uma consulta desta clínica. Abre o formulário existente, sem criar um novo registo até guardar.</p><label for="gcq-pro-consult" class="gcq-field">Consulta</label><select id="gcq-pro-consult" disabled><option value="">Selecione uma consulta</option></select><label for="gcq-pro-region" class="gcq-field">Tipo de avaliação</label><select id="gcq-pro-region"><option value="teleconsulta">Autonomia, marcha e equilíbrio</option><option value="pfp">Paresia facial</option></select><label for="gcq-pro-assessment" class="gcq-field">Registo</label><select id="gcq-pro-assessment" disabled><option value="">Selecione uma consulta</option></select><button type="button" class="gcq-btn gcq-primary gcq-block" id="gcq-pro-open" disabled>Abrir avaliação</button><button type="button" class="gcq-link" id="gcq-pro-refresh">Atualizar consultas</button><p class="gcq-note" id="gcq-pro-status" role="status">A carregar…</p>`:`<p class="gcq-muted">O preenchimento pelo fisioterapeuta ou enfermeiro é feito através do link de avaliação profissional recebido. A criação do pedido e do exame médico mantém as permissões atuais.</p>`}${canEdit?'<button type="button" class="gcq-btn gcq-block" id="gcq-pro-constant">Abrir Constant-Murley (transcrição)</button>':''}</article></div>`;
  if(!canEdit)return {show(){},destroy(){destroyed=true;}};
  const $=id=>root.querySelector('#'+id);const select=$('gcq-pro-consult'),region=$('gcq-pro-region'),record=$('gcq-pro-assessment'),btn=$('gcq-pro-open'),status=$('gcq-pro-status');
  const selectedConsult=()=>consultations.find(c=>c.id===select.value);
  function records(){
    const c=selectedConsult();const available=c?assessments.filter(a=>a.consultation_id===c.id&&a.assessment_type===region.value):[];
    record.replaceChildren();
    if(!c)record.append(new Option('Selecione uma consulta',''));
    else{
      record.append(new Option(available.length?'Selecione um registo existente ou novo':'Nova avaliação',''));
      for(const row of available)record.append(new Option('Avaliação de '+displayDate(row.assessment_date)+(row.assessment_side?' · '+row.assessment_side:''),row.id));
      if(available.length)record.append(new Option('Nova avaliação (não substitui a anterior)','__new__'));
      else record.firstElementChild.value='__new__';
    }
    record.disabled=!c||loading;record.value=c&&!available.length?'__new__':'';sync();
  }
  function sync(){btn.disabled=!loaded||loading||!selectedConsult()||!record.value;}
  async function load(){
    if(loading||destroyed)return;loading=true;loaded=false;btn.disabled=true;select.disabled=true;record.disabled=true;status.textContent='A carregar consultas…';
    try{
      const [c,a]=await Promise.all([
        sb.from('consultations').select('id,patient_id,clinic_id,report_date,created_at').eq('patient_id',patientId).eq('clinic_id',clinicId).order('report_date',{ascending:false}).order('created_at',{ascending:false}).limit(40),
        sb.from('consultation_assessments').select('id,patient_id,clinic_id,consultation_id,assessment_type,assessment_side,assessment_date').eq('patient_id',patientId).eq('clinic_id',clinicId).in('assessment_type',['teleconsulta','pfp']).order('assessment_date',{ascending:false})
      ]);
      if(destroyed)return;if(c.error||a.error)throw new Error('Não foi possível consultar os registos.');
      // Scope again on the client; never open a record from another clinic or patient.
      consultations=(c.data||[]).filter(r=>r.patient_id===patientId&&r.clinic_id===clinicId);
      assessments=(a.data||[]).filter(r=>r.patient_id===patientId&&r.clinic_id===clinicId&&TYPES.has(r.assessment_type));
      select.replaceChildren(new Option('Selecione uma consulta',''),...consultations.map(row=>new Option(consultationLabel(row),row.id)));
      loaded=true;select.disabled=!consultations.length;status.textContent=consultations.length?'Selecione a consulta e a avaliação.':'Não há consultas nesta clínica. Inicie uma consulta na ficha do doente.';
    }catch{if(!destroyed){consultations=[];assessments=[];select.replaceChildren(new Option('Consultas indisponíveis',''));status.textContent='Não foi possível carregar as consultas e avaliações. Atualize para tentar novamente.';}}
    finally{loading=false;if(!destroyed)records();}
  }
  select.onchange=records;region.onchange=records;record.onchange=sync;$('gcq-pro-refresh').onclick=load;
  btn.onclick=()=>{try{const consultation=selectedConsult();const assessment=record.value==='__new__'?null:assessments.find(a=>a.id===record.value);if(!record.value||(record.value!=='__new__'&&!assessment))throw new Error('Selecione um registo.');const url=professionalExamUrl({patientId,clinicId,consultation,assessment,region:region.value,origin:location.origin});openUrl(url);}catch(e){status.textContent=e.message;}};
  $('gcq-pro-constant').onclick=()=>openUrl(new URL('/modules/escalas-mfr.html?scale=constant',location.origin).href);
  return {show(){if(!loaded&&!loading)load();},destroy(){destroyed=true;},refresh:load};
}
