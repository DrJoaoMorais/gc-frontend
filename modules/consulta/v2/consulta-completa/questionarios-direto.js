import {buildReumaConfig,scoreSummary} from '../../../intake/configs/reumatologia-v2.js?v=20261222-direct';
import {isWhodas,validateForm,buildWhodasReport,whodasLabel} from '../../../intake/whodas.js?v=20261222-direct';
import {catalog,renderFields,readFields,validateFields,total,interpretation,escapeHtml as e} from '../../../terapeuta/forms.js';
import {TYPE as URINARY,urinaryResult} from '../../../intake/configs/urinary_symptoms_v1.js';
export const DIRECT_PATIENT_ROLES=['medico','super_admin'];
export const DIRECT_PRO_ROLES=[...DIRECT_PATIENT_ROLES,'fisioterapeuta','enfermeiro'];
export const isProfessional=type=>type.startsWith('professional:');
export const directAllowed=(role,type)=>(isProfessional(type)?DIRECT_PRO_ROLES:DIRECT_PATIENT_ROLES).includes(role);
export function createDirectWorkspace({host,sb,patientId,clinicId,role,onSaved,onStatus}){
  let active=null,destroyed=false,busy=false;
  async function whodas(type,record=null){
    const {data,error}=await sb.rpc('gc_direct_whodas_form',{p_patient:patientId,p_clinic:clinicId,p_type:type,p_record:record});
    if(error)throw Error('WHODAS indisponível para este perfil/clínica.');
    return validateForm(data,type);
  }
  async function list(){
    if(!DIRECT_PRO_ROLES.includes(role))return [];
    const {data,error}=await sb.from('gc_direct_questionnaires').select('id,patient_id,clinic_id,instrument,answers,definition,created_at,recorded_by').eq('patient_id',patientId).eq('clinic_id',clinicId).order('created_at',{ascending:false}).limit(150);
    if(error)throw Error('Histórico de preenchimentos no GC indisponível.');
    return (data||[]).filter(r=>r.patient_id===patientId&&r.clinic_id===clinicId&&directAllowed(role,r.instrument));
  }
  async function open(type,title){
    if(destroyed||active)return;
    if(!directAllowed(role,type)){onStatus?.('Este perfil não tem autorização para guardar este instrumento.');return;}
    const dlg=document.createElement('dialog');dlg.className='gcq-direct-dialog';active=dlg;
    dlg.innerHTML='<header><div><h2>'+e(title)+'</h2><p>'+ (isProfessional(type)?'Avaliação clínica · o profissional autenticado fica associado ao registo.':'Registo em consulta · transcreva as respostas do doente. Não é uma avaliação por substituição.')+'</p></div><button type="button" class="gcq-btn" data-close>Fechar</button></header><div class="gcq-direct-body"><p>A abrir…</p></div><p class="gcq-direct-status" role="status"></p>';
    host.append(dlg);dlg.showModal();
    const body=dlg.querySelector('.gcq-direct-body'),status=dlg.querySelector('.gcq-direct-status'),close=dlg.querySelector('[data-close]');
    const id=crypto.randomUUID();let saved=false,started=false;
    const finishClose=()=>{if(busy)return;if(started&&!saved&&!confirm('Fechar sem guardar as respostas?'))return;dlg.close();};
    close.onclick=finishClose;dlg.oncancel=ev=>{ev.preventDefault();finishClose();};dlg.onclose=()=>{active=null;dlg.remove();};
    async function save(answers){
      if(destroyed||active!==dlg||busy||saved)throw Error('Registo indisponível');
      busy=true;close.disabled=true;status.textContent='A guardar na ficha…';
      try{
        const record={id,patient_id:patientId,clinic_id:clinicId,instrument:type,answers};
        const {data,error}=await sb.from('gc_direct_questionnaires').insert(record).select('id').single();
        if(error||data?.id!==id){
          // A lost network response may have committed; never create a second ID.
          const check=await sb.from('gc_direct_questionnaires').select('id,patient_id,clinic_id,instrument,answers').eq('id',id).eq('patient_id',patientId).eq('clinic_id',clinicId).maybeSingle();
          const canonical=o=>Array.isArray(o)?o.map(canonical):o&&typeof o==='object'?Object.fromEntries(Object.keys(o).sort().map(k=>[k,canonical(o[k])])):o;
          if(check.error||check.data?.instrument!==type||JSON.stringify(canonical(check.data?.answers))!==JSON.stringify(canonical(answers)))throw Error('Não foi possível confirmar a gravação. Mantenha o formulário aberto e tente novamente.');
        }
        saved=true;status.textContent='Guardado no histórico da ficha.';onSaved?.();
      }catch(err){status.textContent=err.message||'Não foi possível guardar. Tente novamente.';throw err;}
      finally{busy=false;close.disabled=false;}
    }
    try{
      if(isProfessional(type)){
        const scale=(await catalog()).find(s=>s.id===type.slice('professional:'.length));
        if(!scale)throw Error('Escala não disponível.');
        if(destroyed||!dlg.open)return;
        body.innerHTML='<div class="gcq-prof-form"><p>'+e(scale.description)+'</p><p><a target="_blank" rel="noopener noreferrer" href="'+e(scale.source)+'">Consultar protocolo e critérios</a></p><div data-fields></div><p data-score role="status"></p><label>Observações<textarea maxlength="1000" data-notes></textarea></label><div><button type="button" class="gcq-btn gcq-primary" data-save>Guardar na ficha</button></div></div>';
        // Scope CSS to the dialog; field style is defined in workspace stylesheet.
        const fields=body.querySelector('[data-fields]');renderFields(fields,scale.fields,{},'gc-direct-');started=true;
        const update=()=>{const a={status:'done',values:readFields(fields,scale.fields)};body.querySelector('[data-score]').textContent=validateFields(scale.fields,a.values,true)?'':interpretation(scale,a);};
        body.addEventListener('input',update);body.addEventListener('change',update);
        const btn=body.querySelector('[data-save]');btn.onclick=async()=>{const a={status:'done',values:readFields(fields,scale.fields),notes:body.querySelector('[data-notes]').value};const err=validateFields(scale.fields,a.values,true);if(err){status.textContent=err;return;}btn.disabled=true;try{await save(a);body.innerHTML='<p class="gcq-direct-success">Avaliação guardada na ficha.</p>';}catch{btn.disabled=false;}};
      }else{
        const form=isWhodas(type)?await whodas(type):null;
        if(destroyed||!dlg.open)return;
        const frame=document.createElement('iframe');frame.title=title;frame.gcStaffQuestionnaire={type,form,save,onComplete(){close.textContent='Fechar';}};frame.src='/modules/intake/staff-form.html?v=20261222-urinario-face';body.replaceChildren(frame);started=true;
      }
    }catch(err){body.textContent=err.message||'Formulário indisponível.';}
  }
  async function resultText(r){
    const source=isProfessional(r.instrument)?'Avaliação clínica por profissional autenticado':'Respostas do doente registadas em consulta por profissional autenticado';
    const date=new Date(r.created_at).toLocaleString('pt-PT');
    if(isProfessional(r.instrument)){
      const a=r.answers,scale=r.definition;
      if(!scale)throw Error('Definição histórica indisponível.');
      const values=scale.fields.map(f=>{let v=a.values?.[f.id];if(f.type==='repeat'&&Array.isArray(v))v=v.map(row=>f.fields.map(sf=>sf.label+': '+(row[sf.id]??'—')).join(' · ')).join('; ');return f.label+': '+(v??'—');});
      return [scale.title,source,date,interpretation(scale,a),...values,a.notes].filter(Boolean).join('\n');
    }
    if(isWhodas(r.instrument)){const form=await whodas(r.instrument,r.id);return [source,date,buildWhodasReport(form,r.answers).text].join('\n');}
    if(r.instrument===URINARY)return [source,date,urinaryResult(r.answers)].join('\n');
    if(r.instrument==='pre_consulta_v2'){
      const cfg=(await import('../../../intake/configs/pre_consulta_v2.js')).default;
      return [cfg.titulo,source,date,...cfg.seccoes.flatMap(s=>[s.titulo,...s.perguntas.filter(p=>r.answers[p.id]!=null).map(p=>p.label+': '+(typeof r.answers[p.id]==='object'?JSON.stringify(r.answers[p.id]):r.answers[p.id]))])].join('\n');
    }
    const cfg=buildReumaConfig(r.instrument);
    if(!cfg)throw Error('Instrumento histórico indisponível.');
    const scores=scoreSummary(cfg,r.answers);
    return [source,date,...scores.map(s=>s.title+': '+(s.value==null?'Não calculável':String(s.value).replace('.',',')+'/'+s.max)), 'Registos adaptados; não constituem versões digitais validadas.',...cfg.seccoes.flatMap(s=>[s.titulo,...s.perguntas.map(p=>p.label+' — '+(r.answers[p.id]??'Sem resposta'))])].join('\n');
  }
  return {open,list,resultText,destroy(){destroyed=true;if(active?.open)active.close();active?.remove();active=null;}};
}
