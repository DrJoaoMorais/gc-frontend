import {pilotNavigation} from "./gestao-navegacao-piloto.js";
import {renderDirectorStaff,staffLabel} from "./gestao-colaboradores-piloto.js";
export async function resolveNewStaffAccess(sb,legacyRole,roleLookupSucceeded=true){
  // No RPC, no changed path, and no new permissions for any existing role.
  if(!roleLookupSucceeded || legacyRole!==null)return null;
  try{
    const {data,error}=await sb.rpc("gc_staff_my_access");
    const a=Array.isArray(data)&&data.length===1?data[0]:null;
    if(error || !a?.staff_id || !a.clinic_id || !a.clinic_name || !["clinic_director","clinic_secretary","physiotherapist"].includes(a.profile))return null;
    return a;
  }catch{return null;}
}
const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;};
export async function renderNewStaffWorkspace({access,sb,wireLogout}){
  const nav=pilotNavigation(access.profile);
  const style=node("style");
  style.textContent=".gc-new-staff-shell{font:14px system-ui;color:#172d47;min-height:100vh;background:#f1f5f9}.gc-new-staff-header{padding:16px 24px;background:#fff;border-bottom:1px solid #dce5ef;display:flex;justify-content:space-between;align-items:center;gap:12px}.gc-new-staff-main{max-width:1180px;margin:auto;padding:20px}.gc-new-staff-tabs{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 16px}.gc-new-staff-tabs button,.gc-new-staff-header button{background:#fff;border:1px solid #d2deed;padding:9px 13px;border-radius:8px;color:#23486c;cursor:pointer;font:inherit}.gc-new-staff-tabs button[aria-pressed=true]{background:#e5efff;color:#1555b7;font-weight:600}.gc-new-staff-panel{background:white;border:1px solid #dce5ef;border-radius:12px;padding:20px}.gc-new-staff-table{width:100%;border-collapse:collapse}.gc-new-staff-table td,.gc-new-staff-table th{border-bottom:1px solid #e6edf5;padding:12px;text-align:left}";
  const shell=node("div",null,"gc-new-staff-shell");shell.append(style);
  const header=node("header",null,"gc-new-staff-header");const identity=node("div");identity.append(node("strong",access.clinic_name),node("p",nav.label));const logout=node("button","Terminar sessão");logout.id="btnLogout";logout.type="button";header.append(identity,logout);shell.append(header);
  const main=node("main",null,"gc-new-staff-main");main.append(node("h1",nav.showManagement?"Gestão":"Área de fisioterapia"));
  const tabs=node("div",null,"gc-new-staff-tabs"),panel=node("section",null,"gc-new-staff-panel");main.append(tabs,panel);shell.append(main);
  document.body.replaceChildren(shell);await wireLogout();
  let active=nav.tabs[0]?.key;
  async function draw(){
    for(const b of tabs.children)b.setAttribute("aria-pressed",String(b.dataset.key===active));
    panel.replaceChildren();
    if(!nav.showManagement){panel.append(node("p","Acesso individual ao piloto. Agenda e registos clínicos ainda não estão ativados."));return;}
    if(active!=="colaboradores"){panel.append(node("p","Este separador está reservado à fase seguinte. A funcionalidade ainda não se encontra disponível."));return;}
    // New profiles are resolved only via the server; no legacy tables are loaded.
    if(access.profile==="clinic_director"){await renderDirectorStaff(panel,{access,sb});return;}
    panel.append(node("p","A carregar colaboradores…"));
    try{
      const {data,error}=await sb.rpc("gc_staff_directory");if(error)throw error;
      if(active!=="colaboradores"||!panel.isConnected)return;
      const table=node("table",null,"gc-new-staff-table"),head=node("tr");for(const label of ["Colaborador","Função","Estado"])head.append(node("th",label));table.append(head);
      for(const row of data||[]){const tr=node("tr");for(const v of [row.full_name,staffLabel(row),row.is_active?"Ativo":"Inativo"])tr.append(node("td",v));table.append(tr);}
      panel.replaceChildren(table);
    }catch{if(active==="colaboradores")panel.replaceChildren(node("p","Sem autorização ou serviço indisponível."));}
  }
  for(const t of nav.tabs){const b=node("button",t.label);b.type="button";b.dataset.key=t.key;b.onclick=()=>{active=t.key;void draw();};tabs.append(b);}
  await draw();
}
