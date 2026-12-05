
/* Rendimentos por profissional — Fase 3. Sem alterações ao motor financeiro. */
import { G } from "./state.js";
const eur = n => Number(n||0).toLocaleString("pt-PT",{style:"currency",currency:"EUR"});
const dateLabel = d => String(d||"").split("-").reverse().join("-");
const el = (tag,text,css) => {
  const x=document.createElement(tag);
  if(text!=null)x.textContent=String(text);
  if(css)x.style.cssText=css;
  return x;
};
function monthBounds(value){
  if(!/^\d{4}-\d{2}$/.test(value))throw new Error("Seleciona um mês válido.");
  const [y,m]=value.split("-").map(Number);
  if(m<1||m>12||y<1900||y>2200)throw new Error("Seleciona um mês válido.");
  return [value+"-01",value+"-"+String(new Date(y,m,0).getDate()).padStart(2,"0")];
}
async function loadHonoraria(clinicId,from,to){
  const rows=[];
  for(let offset=0;;offset+=500){
    const {data,error}=await window.sb.rpc("gc_finance_scoped_honoraria",{p_clinic_id:clinicId||null,p_from:from,p_to:to}).order("data").order("registo_id").range(offset,offset+499);
    if(error)throw error;
    rows.push(...(data||[]));
    if((data||[]).length<500)return rows;
  }
}
function table(headers){
  const wrap=el("div",null,"overflow:auto;");
  const t=el("table",null,"border-collapse:collapse;width:100%;font-size:12px;");
  const head=el("thead"),tr=el("tr");
  for(const h of headers)tr.append(el("th",h,"text-align:left;padding:9px;border-bottom:1px solid #e2e8f0;white-space:nowrap;"));
  head.append(tr);t.append(head);
  const body=el("tbody");t.append(body);wrap.append(t);
  return {wrap,body};
}
function cell(tr,value){tr.append(el("td",value,"padding:9px;border-bottom:1px solid #f1f5f9;white-space:nowrap;"));}
const statusLabels={done:"Realizada",scheduled:"Marcada",arrived:"Chegou",no_show:"Falta",cancelled:"Cancelada",rescheduled:"Remarcada",honorarios_dispensados:"Dispensa de honorários"};
const fieldDefs=[["preco_doente","edit_prices","Preço ao doente (€)"],["honorario","edit_honoraria","Honorário médico (€)"],["percentagem","edit_percentages","Remuneração (%)"]];
async function renderTariffs(host,clinicId,userId,alive){
  host.replaceChildren(el("h3","Tarifários da clínica","font-size:14px;"),el("p","A carregar…","font-size:12px;"));
  if(!clinicId){host.replaceChildren(el("p","Seleciona uma clínica para consultar os seus tarifários.","font-size:12px;color:#64748b;"));return;}
  const [{data:perms,error:perr},{data:tariffs,error:terr}]=await Promise.all([
    window.sb.rpc("gc_finance_get_permissions",{p_clinic_id:clinicId}),
    window.sb.from("clinic_prices").select("id,procedure_type,price,preco_doente,percentagem_medico").eq("clinic_id",clinicId).is("provider_user_id",null).order("procedure_type")
  ]);
  if(!alive())return;
  if(perr||terr)throw perr||terr;
  const perm=(perms||[]).find(p=>p.user_id===userId);
  const actions=fieldDefs.filter(([,flag])=>perm?.[flag]);
  host.replaceChildren(el("h3","Tarifários da clínica","font-size:14px;"));
  if(actions.length)host.append(el("p","As alterações dependem da autorização por campo. Os valores históricos são protegidos: o servidor bloqueia mudanças que possam afetar movimentos existentes.","font-size:12px;color:#64748b;"));
  const grid=table(["Procedimento","Preço ao doente",...(actions.length?["Honorário atual","% atual","Alteração autorizada"]:[])]);
  for(const row of tariffs||[]){
    const tr=el("tr");cell(tr,row.procedure_type);cell(tr,row.preco_doente==null?"—":eur(row.preco_doente));
    if(actions.length){
      cell(tr,row.price==null?"—":eur(row.price));cell(tr,row.percentagem_medico==null?"—":String(row.percentagem_medico)+"%");
      const td=el("td",null,"padding:8px;min-width:260px;"),box=el("div",null,"display:flex;gap:6px;flex-wrap:wrap;");
      const select=el("select");for(const [field,,label] of actions){const o=el("option",label);o.value=field;select.append(o);}
      const input=el("input");input.type="number";input.min="0";input.step="0.01";input.style.width="90px";
      const save=el("button","Guardar","cursor:pointer;");save.type="button";
      const feedback=el("div",null,"font-size:11px;white-space:normal;max-width:320px;");feedback.setAttribute("role","status");
      const prefill=()=>{const v=select.value==="honorario"?row.price:select.value==="percentagem"?row.percentagem_medico:row.preco_doente;input.value=v==null?"":String(v);input.max=select.value==="percentagem"?"100":"1000000";};
      select.addEventListener("change",prefill);prefill();
      save.addEventListener("click",async()=>{
        if(!alive())return;
        if(input.value===""||!input.checkValidity()){feedback.textContent="Valor inválido.";return;}
        save.disabled=true;select.disabled=true;input.disabled=true;feedback.textContent="A guardar…";
        try{
          const {data,error}=await window.sb.rpc("gc_finance_update_tariff",{p_tariff_id:row.id,p_field:select.value,p_value:Number(input.value),p_expected_price:row.price,p_expected_gross:row.preco_doente,p_expected_percentage:row.percentagem_medico});
          if(error)throw error;
          if(!data||data.id!==row.id)throw new Error("Não foi possível confirmar a gravação.");
          if(alive())await renderTariffs(host,clinicId,userId,alive);
        }catch(e){if(alive())feedback.textContent=e.message||"Não foi possível confirmar a alteração.";}
        finally{save.disabled=false;select.disabled=false;input.disabled=false;}
      });
      box.append(select,input,save);td.append(box,feedback);tr.append(td);
    }
    grid.body.append(tr);
  }
  host.append(grid.wrap);
  if(!(tariffs||[]).length)host.append(el("p","Sem tarifários definidos.","font-size:12px;"));
}
export async function renderScopedFinancas(){
  const content=document.querySelector(".gc-content");
  if(!content)return;
  const panel=el("section",null,"padding:16px;max-width:1100px;");
  content.replaceChildren(panel);
  panel.append(el("h2","Rendimentos","font-size:19px;color:#0f2d52;"));
  panel.append(el("p","Consulta dos honorários próprios e das permissões adicionais atribuídas em cada clínica.","font-size:12px;color:#64748b;"));
  const filters=el("div",null,"display:flex;gap:12px;flex-wrap:wrap;margin:12px 0;");
  const cl=el("select");const all=el("option","Todas as clínicas e atividade pessoal");all.value="";cl.append(all);
  const clinics=G.clinics||[];for(const c of clinics){const o=el("option",c.name||c.slug||"Clínica");o.value=c.id;cl.append(o);}
  const month=el("input");month.type="month";const now=new Date();month.value=now.getFullYear()+"-"+String(now.getMonth()+1).padStart(2,"0");
  const clLabel=el("label","Clínica ");clLabel.append(cl);const monthLabel=el("label","Mês ");monthLabel.append(month);filters.append(clLabel,monthLabel);panel.append(filters);
  const out=el("div"),tariffs=el("div",null,"margin-top:24px;");panel.append(out,tariffs);
  let revision=0;
  let userId=null;
  try{const {data,error}=await window.sb.auth.getUser();if(error||!data?.user)throw error||new Error("Sessão indisponível.");userId=data.user.id;}catch(e){out.textContent="Não foi possível validar a sessão.";return;}
  const refresh=async()=>{
    const req=++revision,alive=()=>panel.isConnected&&req===revision;
    const clinicId=cl.value;
    out.textContent="A carregar…";tariffs.replaceChildren();
    try{
      const [from,to]=monthBounds(month.value);
      const rows=await loadHonoraria(clinicId,from,to);
      if(!alive())return;
      const isReal=r=>r.appt_status==="done"&&r.financial_status!=="honorarios_dispensados";
      const own=rows.filter(r=>r.beneficiary_user_id===userId);
      const other=rows.filter(r=>r.beneficiary_user_id!==userId);
      const total=rs=>rs.filter(isReal).reduce((s,r)=>s+Number(r.valor||0),0);
      const summary=el("div",null,"background:#f8fafc;padding:12px;border-radius:8px;margin:12px 0;font-size:13px;");
      summary.append(el("div","Honorários próprios realizados: "+eur(total(own)),"font-weight:700;"));
      if(other.length)summary.append(el("div","Outros honorários autorizados realizados: "+eur(total(other)),"margin-top:6px;"));
      out.replaceChildren(summary);
      const grid=table(["Data","Clínica","Ato","Beneficiário","Estado","Honorário registado"]);
      for(const row of rows){
        const tr=el("tr");cell(tr,dateLabel(row.data));cell(tr,row.clinic_id?(G.clinicsById?.[row.clinic_id]?.name||"Clínica"):"Atividade pessoal");
        cell(tr,row.tipo_acto||"—");cell(tr,row.beneficiary_user_id===userId?"Próprio":row.beneficiary_user_id?"Outro autorizado":"Não atribuído");
        cell(tr,row.financial_status==="honorarios_dispensados"?"Dispensa de honorários":(statusLabels[row.appt_status]||row.appt_status||"—"));cell(tr,eur(row.valor));grid.body.append(tr);
      }
      out.append(grid.wrap);if(!rows.length)out.append(el("p","Sem movimentos financeiros visíveis neste período.","font-size:12px;color:#64748b;"));
    }catch(e){if(alive())out.textContent="Não foi possível consultar os rendimentos: "+(e.message||"Erro.");}
    try{if(alive())await renderTariffs(tariffs,clinicId,userId,alive);}catch(e){if(alive())tariffs.textContent="Não foi possível consultar os tarifários: "+(e.message||"Erro.");}
  };
  cl.addEventListener("change",refresh);month.addEventListener("change",refresh);await refresh();
}
