/* Fase 1: cadastro operacional, separado de login, clinic_members e perfis existentes. */
export const PILOT_SLUG = "lahs";
export const STAFF_TABLE = "gc_clinic_staff";
export const PROFESSIONS = Object.freeze([
  ["medico","Médico"], ["fisioterapeuta","Fisioterapeuta"],
  ["fisiologista","Fisiologista do exercício"], ["nutricionista","Nutricionista"],
  ["podologista","Podologista"], ["psicologo","Psicólogo"],
  ["administrativo","Administrativo"], ["assistente_social","Assistente social"],
  ["tecnico_fisioterapia","Técnico de fisioterapia"], ["massagista","Massagista"],
  ["enfermeiro","Enfermeiro"], ["terapeuta_ocupacional","Terapeuta ocupacional"],
  ["terapeuta_fala","Terapeuta da fala"], ["outro","Outro técnico / colaborador"]
]);
const LABELS = new Map(PROFESSIONS);
const CREDENTIALS = new Set(["medico","fisioterapeuta","nutricionista","podologista","psicologo","enfermeiro","terapeuta_ocupacional","terapeuta_fala","assistente_social"]);
export const isStaffPilotAvailable = (role, clinic) => role === "super_admin" && clinic?.slug === PILOT_SLUG && !!clinic.id;
const trim = v => String(v ?? "").trim();
const optional = v => trim(v) || null;
const mail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export function validateStaff(input) {
  const full_name=trim(input.full_name), profession=optional(input.profession);
  const management_role=input.management_role === "clinic_director" ? "clinic_director" : null;
  const institutional_id=optional(input.institutional_id)?.toLowerCase() || null;
  const contact_email=optional(input.contact_email)?.toLowerCase() || null;
  const other_profession=profession==="outro"?optional(input.other_profession):null;
  if (!full_name || full_name.length>160) throw Error("Introduz um nome completo (até 160 caracteres).");
  if (profession && !LABELS.has(profession)) throw Error("Função profissional inválida.");
  if (!profession && !management_role) throw Error("Seleciona uma profissão ou a função de direção.");
  if (profession==="outro" && !other_profession) throw Error("Especifica a função do colaborador.");
  if (institutional_id && (!mail.test(institutional_id)||institutional_id.length>254)) throw Error("Identificador institucional inválido.");
  if (contact_email && (!mail.test(contact_email)||contact_email.length>254)) throw Error("Email pessoal inválido.");
  const phone=optional(input.phone), professional_number=CREDENTIALS.has(profession)?optional(input.professional_number):null;
  if (phone?.length>50 || professional_number?.length>80 || other_profession?.length>100) throw Error("Um dos campos excede o limite.");
  return {full_name,profession,other_profession,management_role,institutional_id,contact_email,phone,professional_number,is_active:input.is_active!==false};
}
export function staffLabel(row) {
  const label = row.profession === "outro" ? row.other_profession : LABELS.get(row.profession);
  return [row.management_role==="clinic_director"?"Direção da clínica":null,label].filter(Boolean).join(" · ") || "—";
}
export function staffSummary(rows) {
  const active=rows.filter(r=>r.is_active);
  return {total:rows.length, active:active.length, directors:active.filter(r=>r.management_role==="clinic_director").length};
}
const COLS="id,clinic_id,full_name,profession,other_profession,management_role,institutional_id,contact_email,phone,professional_number,is_active,revision";
export function staffRepository(sb,clinicId) {
  return {
    async list() {
      const {data,error}=await sb.from(STAFF_TABLE).select(COLS).eq("clinic_id",clinicId).order("full_name",{ascending:true});
      if(error) throw Error("Não foi possível carregar as fichas. A estrutura piloto pode ainda não estar instalada.");
      return data || [];
    },
    async save(input,previous=null) {
      const payload=validateStaff(input);
      const q=previous?sb.from(STAFF_TABLE).update(payload).eq("id",previous.id).eq("clinic_id",clinicId).eq("revision",previous.revision)
        :sb.from(STAFF_TABLE).insert({...payload,clinic_id:clinicId});
      const {data,error}=await q.select(COLS).single();
      if(error?.code==="23505") throw Error("O identificador institucional já existe nesta clínica.");
      if(error || !data || data.clinic_id !== clinicId || (previous && data.id!==previous.id)) throw Error("Não foi possível confirmar a gravação. Atualiza a lista e tenta novamente.");
      return data;
    }
  };
}
const el=(tag,cls,txt)=>{const n=document.createElement(tag); if(cls)n.className=cls;if(txt!=null)n.textContent=txt;return n;};
const btn=(label,cls)=>{const b=el("button",cls,label);b.type="button";return b;};
const css=`
.gc-staff{--ink:#152b45;--muted:#64748b;--line:#dce4ef;font:inherit;color:var(--ink);max-width:1180px;margin:0 auto}
.gc-staff *{box-sizing:border-box}.gc-staff button,.gc-staff input,.gc-staff select{font:inherit}
.gc-staff-head{display:flex;justify-content:space-between;align-items:flex-start;gap:14px;margin:4px 0 16px}
.gc-staff h2{margin:0;font-size:20px;line-height:1.3}.gc-staff h3{margin:0;font-size:16px}
.gc-staff-sub{color:var(--muted);font-size:12px;line-height:1.5;margin:5px 0}
.gc-staff-primary,.gc-staff-secondary{border:1px solid #d5deeb;background:white;color:#163453;border-radius:8px;padding:9px 13px;font-weight:600;white-space:nowrap;cursor:pointer;font-size:12px!important}
.gc-staff-primary{background:#1b57c3;color:white;border-color:#1b57c3}.gc-staff button:disabled{opacity:.55;cursor:not-allowed}
.gc-staff-counters{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-bottom:16px}
.gc-staff-kpi{padding:14px 16px;border:1px solid var(--line);border-radius:11px;background:#fff}.gc-staff-kpi span{display:block;color:var(--muted);font-size:11px}.gc-staff-kpi strong{display:block;font-size:27px;margin-top:3px}
.gc-staff-toolbar{display:flex;gap:8px;align-items:center;margin-bottom:10px}.gc-staff-toolbar input{flex:1}
.gc-staff input:not([type=checkbox]),.gc-staff select{padding:8px 10px;min-height:37px;border:1px solid #d3deeb;border-radius:7px;background:white;color:var(--ink);width:100%;font-size:13px}
.gc-staff-list{border:1px solid var(--line);border-radius:11px;overflow:auto;background:white}
.gc-staff-table{width:100%;border-collapse:collapse;min-width:630px;font-size:13px;text-align:left}.gc-staff-table th{background:#f4f7fb;text-align:left;padding:10px 12px;font-size:11px;color:#51647c}.gc-staff-table td{padding:11px 12px;border-top:1px solid #edf1f7;vertical-align:middle}
.gc-staff-name{display:flex;gap:10px;align-items:center;font-weight:650}.gc-staff-avatar{display:grid;place-items:center;min-width:32px;height:32px;background:#e8effb;color:#2459a8;border-radius:50%;font-size:11px;font-weight:700}
.gc-staff-pill{display:inline-block;padding:3px 8px;border-radius:999px;color:#14532d;background:#dcfce7;font-size:11px;white-space:nowrap}.gc-staff-pill.inactive{background:#eef1f5;color:#59687d}
.gc-staff-empty{padding:24px;color:var(--muted);text-align:center}.gc-staff-note{margin-top:12px;background:#f2f6fc;padding:11px 13px;border-radius:8px;color:#334963;font-size:12px;line-height:1.5}
.gc-staff-dialog{border:1px solid var(--line);border-radius:14px;padding:0;width:min(560px,calc(100vw - 24px));max-height:90vh;overflow:auto;color:var(--ink);box-shadow:0 12px 50px #12284933}.gc-staff-dialog::backdrop{background:#14263f6b}
.gc-staff-dialog form{padding:20px}.gc-staff-formgrid{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:16px 0}.gc-staff-field{display:flex;flex-direction:column;gap:5px;font-size:12px;font-weight:600}.gc-staff-field.wide{grid-column:1/-1}.gc-staff-check{display:flex;gap:8px;align-items:center;min-height:32px;font-size:13px}
.gc-staff-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:18px}.gc-staff-error{font-size:12px;color:#b91c1c;min-height:18px;margin:7px 0}
@media(max-width:600px){.gc-staff-head{align-items:flex-start;flex-direction:column}.gc-staff-formgrid{grid-template-columns:1fr}.gc-staff-toolbar{flex-wrap:wrap}.gc-staff-kpi{padding:10px}.gc-staff-table{min-width:580px}}
`;
function field(form,label,name,type,value,wide=false){
  const wrap=el("label","gc-staff-field"+(wide?" wide":""));
  wrap.append(el("span","",label));
  const input=el("input");input.name=name;input.type=type;input.value=value??"";wrap.append(input);form.append(wrap);return input;
}
function selectField(grid,label,name,options,value,wide=false){
  const wrap=el("label","gc-staff-field"+(wide?" wide":""));wrap.append(el("span","",label));
  const select=el("select");select.name=name;
  for(const [v,title] of options){const o=el("option","",title);o.value=v;select.append(o);}
  select.value=value??"";wrap.append(select);grid.append(wrap);return select;
}
function checkField(grid,label,name,checked) {
  const wrap=el("label","gc-staff-check");const input=el("input");input.type="checkbox";input.name=name;input.checked=checked;wrap.append(input,document.createTextNode(label));grid.append(wrap);return input;
}
function openEditor(root,repo,row,onSaved) {
  const dialog=el("dialog","gc-staff-dialog gc-staff");dialog.setAttribute("aria-label",row?"Editar colaborador":"Novo colaborador");
  const form=el("form");form.noValidate=true;
  form.append(el("h3","",row?"Editar colaborador":"Novo colaborador"),el("p","gc-staff-sub","Ficha interna · Liga dos Amigos"));
  const grid=el("div","gc-staff-formgrid");
  const name=field(grid,"Nome completo *","full_name","text",row?.full_name,true);name.maxLength=160;name.required=true;
  const profession=selectField(grid,"Profissão","profession",[["","Selecionar profissão"],...PROFESSIONS],row?.profession,true);
  const other=field(grid,"Especificar função *","other_profession","text",row?.other_profession,true);
  const number=field(grid,"Cédula / número profissional","professional_number","text",row?.professional_number,true);
  const director=checkField(grid,"Diretor(a) da clínica","director",row?.management_role==="clinic_director");
  const active=checkField(grid,"Colaborador ativo","active",row?.is_active!==false);
  const identifier=field(grid,"Identificador institucional","institutional_id","text",row?.institutional_id,true);identifier.placeholder="nome@lahs.pt";identifier.autocomplete="off";
  const email=field(grid,"Email pessoal","contact_email","email",row?.contact_email);
  const phone=field(grid,"Telemóvel","phone","tel",row?.phone);
  const sync=()=>{other.parentElement.hidden=profession.value!=="outro";other.parentElement.style.display=other.parentElement.hidden?"none":"";number.parentElement.hidden=!CREDENTIALS.has(profession.value);number.parentElement.style.display=number.parentElement.hidden?"none":"";};
  profession.addEventListener("change",sync);sync();
  form.append(grid,el("div","gc-staff-note","A direção é independente da profissão. Nesta fase a ficha não cria conta, não atribui permissões de acesso e não envia emails."));
  const error=el("div","gc-staff-error");error.setAttribute("role","alert");form.append(error);
  const actions=el("div","gc-staff-actions");const cancel=btn("Cancelar","gc-staff-secondary"),save=btn("Guardar ficha","gc-staff-primary");save.type="submit";actions.append(cancel,save);form.append(actions);
  dialog.append(form);root.append(dialog);
  cancel.addEventListener("click",()=>dialog.close());
  dialog.addEventListener("close",()=>dialog.remove(),{once:true});
  form.addEventListener("submit",async e=>{
    e.preventDefault();error.textContent="";save.disabled=true;cancel.disabled=true;
    try{
      const data={full_name:name.value,profession:profession.value,other_profession:other.value,professional_number:number.value,management_role:director.checked?"clinic_director":null,is_active:active.checked,institutional_id:identifier.value,contact_email:email.value,phone:phone.value};
      await repo.save(data,row);dialog.close();await onSaved();
    }catch(err){error.textContent=err.message || "Erro ao guardar.";}
    finally{save.disabled=false;cancel.disabled=false;}
  });
  dialog.addEventListener("cancel",e=>{if(save.disabled)e.preventDefault();});
  dialog.showModal();name.focus();
}
export async function renderStaffPilot(container,{clinic,role,sb,repository=null}={}){
  if(!isStaffPilotAvailable(role,clinic)){container.replaceChildren();return;}
  return renderStaffDirectoryEditor(container, repository || staffRepository(sb,clinic.id));
}
// Only called for the server-derived director access; database RLS is authoritative.
export async function renderDirectorStaff(container,{access,sb,repository=null}={}){
  if(access?.profile!=="clinic_director" || !access.clinic_id){container.replaceChildren();return;}
  return renderStaffDirectoryEditor(container, repository || staffRepository(sb,access.clinic_id));
}
async function renderStaffDirectoryEditor(container,repo){
  const root=el("section","gc-staff");const style=el("style");style.textContent=css;root.append(style);container.replaceChildren(root);
  const header=el("div","gc-staff-head");const title=el("div");title.append(el("h2","","Colaboradores"),el("p","gc-staff-sub","Liga dos Amigos · Cadastro operacional"));const add=btn("+ Novo colaborador","gc-staff-primary");header.append(title,add);root.append(header);
  const stats=el("div","gc-staff-counters"),toolbar=el("div","gc-staff-toolbar"),list=el("div","gc-staff-list"),note=el("p","gc-staff-note","As fichas são independentes das contas existentes. O identificador institucional é apenas informativo e não funciona como login nesta fase.");
  const search=el("input");search.type="search";search.placeholder="Pesquisar nome, profissão ou identificador";search.setAttribute("aria-label","Pesquisar colaboradores");
  const filter=el("select");filter.setAttribute("aria-label","Filtrar estado");
  for(const [value,title] of [["all","Todos"],["active","Ativos"],["inactive","Inativos"]]){const opt=el("option","",title);opt.value=value;filter.append(opt);}
  toolbar.append(search,filter);root.append(stats,toolbar,list,note);let rows=[];
  const normalized=s=>String(s??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
  function draw(){
    const s=staffSummary(rows);stats.replaceChildren();for(const [label,val] of [["Colaboradores",s.total],["Ativos",s.active],["Direção",s.directors]]){const card=el("div","gc-staff-kpi");card.append(el("span","",label),el("strong","",String(val)));stats.append(card);}
    const term=normalized(search.value);
    const matches=rows.filter(r=>(filter.value==="all"||(filter.value==="active")===r.is_active)&&normalized([r.full_name,staffLabel(r),r.institutional_id].join(" ")).includes(term));
    list.replaceChildren();if(!matches.length){list.append(el("div","gc-staff-empty","Nenhum colaborador encontrado."));return;}
    const table=el("table","gc-staff-table");const head=el("thead"),tr=el("tr");for(const label of ["Colaborador","Função","Identificador institucional","Estado",""])tr.append(el("th","",label));head.append(tr);const body=el("tbody");
    for(const row of matches){const tr=el("tr"),name=el("td"),nameWrap=el("div","gc-staff-name");nameWrap.append(el("span","gc-staff-avatar",row.full_name.split(/\s+/).filter(Boolean).slice(0,2).map(x=>x[0]).join("").toUpperCase()),el("span","",row.full_name));name.append(nameWrap);
      const roleCell=el("td","",staffLabel(row)),id=el("td","",row.institutional_id || "—"),state=el("td");state.append(el("span","gc-staff-pill"+(row.is_active?"":" inactive"),row.is_active?"Ativo":"Inativo"));
      const action=el("td");const edit=btn("Editar","gc-staff-secondary");edit.setAttribute("aria-label","Editar "+row.full_name);edit.addEventListener("click",()=>openEditor(root,repo,row,refresh));action.append(edit);tr.append(name,roleCell,id,state,action);body.append(tr);
    }
    table.append(head,body);list.append(table);
  }
  async function refresh(){
    add.disabled=true;
    list.replaceChildren(el("div","gc-staff-empty","A carregar fichas…"));
    try{const data=await repo.list();if(!root.isConnected)return;rows=data;draw();add.disabled=false;}
    catch(err){if(!root.isConnected)return;const retry=btn("Tentar novamente","gc-staff-secondary");retry.addEventListener("click",refresh);const msg=el("div","gc-staff-empty",err.message);msg.append(document.createElement("br"),retry);list.replaceChildren(msg);}
  }
  search.addEventListener("input",draw);filter.addEventListener("change",draw);add.addEventListener("click",()=>openEditor(root,repo,null,refresh));
  await refresh();
}
