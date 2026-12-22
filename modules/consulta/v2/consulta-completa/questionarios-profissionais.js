/* Direct clinical forms plus existing examination and delegated-link navigation. */
const esc = v => String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const PROFESSIONAL_CORE = Object.freeze([
  { id:'barthel',name:'Índice de Barthel',purpose:'Autonomia nas atividades da vida diária' },
  { id:'tug',name:'TUG',purpose:'Mobilidade funcional' },
  { id:'sppb',name:'SPPB',purpose:'Desempenho físico dos membros inferiores' },
  { id:'berg',name:'Equilíbrio de Berg',purpose:'Equilíbrio funcional' },
  { id:'tinetti',name:'Tinetti / POMA',purpose:'Equilíbrio e marcha' },
  { id:'mrc',name:'Força muscular — MRC',purpose:'Força por movimento e lado' },
  { id:'ashworth',name:'Ashworth modificada',purpose:'Tónus muscular' },
  { id:'dor',name:'Escala numérica da dor',purpose:'Repouso, atividade e pico' },
]);
const MEDICAL_ROLES=new Set(['super_admin','admin','medico']);
const TYPES=new Set(['teleconsulta','pfp','rpp']);
export const SPECIFIC_INSTRUMENTS=Object.freeze([
 {id:'hb',region:'pfp',focus:'pfp_hb',name:'House-Brackmann',purpose:'Graduação global da função facial · I–VI'},
 {id:'sunnybrook',region:'pfp',focus:'pfp_repouso',name:'Sunnybrook',purpose:'Simetria, movimento e sincinesias'},
 {id:'pelvic',region:'rpp',focus:null,name:'Incontinência urinária — avaliação clínica',purpose:'Exame do pavimento pélvico e testes funcionais'},
]);
export function canOpenMedicalAssessment(role){return MEDICAL_ROLES.has(role);}
export function professionalExamUrl({ patientId,clinicId,consultation,assessment=null,region,focus=null,origin }) {
  if(!patientId||!clinicId||!consultation?.id||consultation.patient_id!==patientId||consultation.clinic_id!==clinicId||!TYPES.has(region))throw new Error('Consulta, clínica ou tipo de avaliação inválido.');
  if(assessment&&(!assessment.id||assessment.patient_id!==patientId||assessment.clinic_id!==clinicId||assessment.consultation_id!==consultation.id||assessment.assessment_type!==region))throw new Error('A avaliação não pertence à consulta selecionada.');
  const url=new URL('/modules/obj/regiao.html',origin);
  for(const [k,v] of Object.entries({r:region,p:patientId,c:clinicId,s:consultation.id,tab:region==='teleconsulta'?'pedidos':'exame'}))url.searchParams.set(k,v);
  if(focus){if(!SPECIFIC_INSTRUMENTS.some(s=>s.region===region&&s.focus===focus))throw new Error('Secção inválida.');url.searchParams.set('focus',focus);}
  if(assessment)url.searchParams.set('a',assessment.id);
  return url.href;
}
function displayDate(value){if(!value)return 'Data não disponível';const date=new Date(value.length===10?value+'T12:00:00':value);return Number.isFinite(date.getTime())?date.toLocaleDateString('pt-PT'):'Data não disponível';}
function consultationLabel(row){const date=displayDate(row.report_date);const created=new Date(row.created_at);return date+(Number.isFinite(created.getTime())?' · '+created.toLocaleTimeString('pt-PT',{hour:'2-digit',minute:'2-digit'}):'');}
export function mountProfessionalPanel({root,sb,patientId,clinicId,role,openDirect,openUrl=url=>window.open(url,'_blank','noopener,noreferrer')}){
  const canEdit=canOpenMedicalAssessment(role),canDirect=['medico','super_admin','fisioterapeuta','enfermeiro'].includes(role);let consultations=[],assessments=[],loaded=false,loading=false,destroyed=false,focus=null;
  root.innerHTML=`<div class="gcq-catalog-layout"><article class="gcq-panel"><h2>Avaliações por profissionais</h2><p class="gcq-muted">Abra cada instrumento para registar a avaliação. O resultado fica associado ao profissional autenticado.</p><div class="gcq-pro-list">${PROFESSIONAL_CORE.map(s=>`<div class="gcq-pro-card"><span><strong>${esc(s.name)}</strong><small>${esc(s.purpose)}</small></span><button class="gcq-btn" type="button" data-pro-direct="${esc(s.id)}">${canDirect?'Abrir':'Consultar'}</button></div>`).join('')}</div><div class="gcq-pro-specific"><h3>Avaliação específica</h3><div class="gcq-pro-list">${SPECIFIC_INSTRUMENTS.map(s=>`<div class="gcq-pro-card"><span><strong>${esc(s.name)}</strong><small>${esc(s.purpose)}</small></span><button type="button" class="gcq-btn" data-pro-specific="${esc(s.id)}" ${canEdit?'':'disabled title="Reservado a perfis médicos autorizados"'}>Abrir</button></div>`).join('')}</div><div><strong>Constant-Murley</strong><small>Ombro — transcrição das componentes já avaliadas. Apenas copiar/imprimir; não guarda automaticamente.</small></div></div></article><article class="gcq-panel" id="gcq-pro-exams"><h2 id="gcq-pro-heading">Exames específicos e pedidos</h2>${canEdit?`<p class="gcq-muted">Escolha uma consulta desta clínica. Abre o formulário existente, sem criar um novo registo até guardar.</p><label for="gcq-pro-consult" class="gcq-field">Consulta</label><select id="gcq-pro-consult" disabled><option value="">Selecione uma consulta</option></select><label for="gcq-pro-region" class="gcq-field">Tipo de avaliação</label><select id="gcq-pro-region"><option value="teleconsulta">Autonomia, marcha e equilíbrio</option><option value="pfp">Paresia facial</option><option value="rpp">Pavimento pélvico</option></select><label for="gcq-pro-assessment" class="gcq-field">Registo</label><select id="gcq-pro-assessment" disabled><option value="">Selecione uma consulta</option></select><button type="button" class="gcq-btn gcq-primary gcq-block" id="gcq-pro-open" disabled>Abrir avaliação</button><button type="button" class="gcq-link" id="gcq-pro-refresh">Atualizar consultas</button><p class="gcq-note" id="gcq-pro-status" role="status">A carregar…</p>`:`<p class="gcq-muted">As escalas acima podem ser preenchidas pelos perfis clínicos autorizados. Os exames médicos específicos e os pedidos delegados mantêm as permissões atuais.</p>`}${canEdit?'<button type="button" class="gcq-btn gcq-block" id="gcq-pro-constant">Abrir Constant-Murley (transcrição)</button>':''}</article></div>`;
  root.querySelectorAll('[data-pro-direct]').forEach(button=>button.onclick=()=>{const item=PROFESSIONAL_CORE.find(s=>s.id===button.dataset.proDirect);if(canDirect)openDirect?.('professional:'+item.id,item.name);else openUrl(new URL('/avaliacao-terapeuta.html?preview='+encodeURIComponent(item.id),location.origin).href);});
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
        sb.from('consultation_assessments').select('id,patient_id,clinic_id,consultation_id,assessment_type,assessment_side,assessment_date').eq('patient_id',patientId).eq('clinic_id',clinicId).in('assessment_type',['teleconsulta','pfp','rpp']).order('assessment_date',{ascending:false})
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
  select.onchange=records;region.onchange=()=>{focus=null;$('gcq-pro-heading').textContent='Exames específicos e pedidos';records();};record.onchange=sync;$('gcq-pro-refresh').onclick=load;
  btn.onclick=()=>{try{const consultation=selectedConsult();const assessment=record.value==='__new__'?null:assessments.find(a=>a.id===record.value);if(!record.value||(record.value!=='__new__'&&!assessment))throw new Error('Selecione um registo.');const url=professionalExamUrl({patientId,clinicId,consultation,assessment,region:region.value,focus,origin:location.origin});openUrl(url);}catch(e){status.textContent=e.message;}};
  root.querySelectorAll('[data-pro-specific]').forEach(button=>button.onclick=()=>{
    const s=SPECIFIC_INSTRUMENTS.find(i=>i.id===button.dataset.proSpecific);if(!s)return;
    focus=s.focus;region.value=s.region;$('gcq-pro-heading').textContent=s.name;records();
    $('gcq-pro-exams').scrollIntoView({block:'nearest',behavior:'smooth'});
    if(select.disabled){if(!loading&&!loaded)load();}else select.focus();
  });
  $('gcq-pro-constant').onclick=()=>openUrl(new URL('/modules/escalas-mfr.html?scale=constant',location.origin).href);
  return {show(){if(!loaded&&!loading)load();},destroy(){destroyed=true;},refresh:load};
}
