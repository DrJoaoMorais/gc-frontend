import { lisbonDay } from './agenda-fecho-model.js';

export function emissaoMensalEmAtraso(movimentos, agora = new Date()) {
  const porEmitir = movimentos.filter(movimento=>!movimento.reciboEmitido);
  if (!porEmitir.length || porEmitir.some(movimento=>!movimento.enviadoEm || !Number.isFinite(Date.parse(movimento.enviadoEm)))) return false;
  const ultimoEnvio = Math.max(...porEmitir.map(movimento=>Date.parse(movimento.enviadoEm)));
  const limite = new Date(lisbonDay(ultimoEnvio)+'T00:00:00Z');
  limite.setUTCDate(limite.getUTCDate()+5);
  return lisbonDay(agora) >= limite.toISOString().slice(0,10);
}

export function buildMonthlyInvoice({entidade,registos,presencas,entidades,mes,contaParaTotal,classificarAto}) {
  const unique = rows => [...new Map(rows.map(r=>[r.id,r])).values()];
  const rows = unique(registos).filter(r=>r.data?.startsWith(mes+"-")&&contaParaTotal(r.appt_status,r.financial_status));
  const pres = unique(presencas).filter(r=>r.data_inicio?.startsWith(mes+"-")&&r.financial_status!=="honorarios_dispensados");
  const cents = v => {const n=Number(v); if(v===null||v===undefined||!Number.isFinite(n))throw Error("Existem honorários sem valor válido.");return Math.round(n*100);};
  const days = new Map(), fixed=new Map(), types=new Map();
  const add = (map,k,amount)=>{const a=map.get(k)||{label:k,count:0,cents:0};a.count++;a.cents+=amount;map.set(k,a);};
  const day = (date,k,amount)=>{if(!days.has(date))days.set(date,new Map());add(days.get(date),k,amount);add(types,k,amount);};
  for(const r of rows){
    const value=cents(r.valor);
    if(r.tipo_acto==="Avença mensal"){
      const name=entidades.find(e=>e.id===r.entidade_id)?.nome||"";
      add(fixed,/dire[cç][cç]?[aã]o cl[ií]nica/i.test(name)?"Direção clínica — avença mensal":"Avença mensal",value);
    }else if(value!==0){
      const label=classificarAto(r.tipo_acto)||"Outros";
      day(r.data,label,value);
    }
  }
  for(const p of pres){
    const value=cents(p.valor_calculado);
    if(value!==0)day(p.data_inicio,entidade.nome==="FPF"?"Estágios e diárias":entidade.tipo==="modulo"?"Módulos":"Atividade externa",value);
  }
  const subtotals=[...types.values(),...fixed.values()];
  const total=subtotals.reduce((sum,r)=>sum+r.cents,0);
  return {entity:entidade.nome,mes,days:[...days].sort(([a],[b])=>a.localeCompare(b)).map(([date,items])=>({date,items:[...items.values()],total:[...items.values()].reduce((s,r)=>s+r.cents,0)})),fixed:[...fixed.values()],subtotals,total};
}

export function monthlyInvoiceText(model,label,eur) {
  return ["Olá Maria,","","Solicito a emissão de uma única fatura referente aos honorários de "+model.entity+" — "+label+".","",...model.subtotals.map(r=>`${r.label}: ${eur(r.cents/100)}`),"",`Total a faturar: ${eur(model.total/100)}.`,"Discriminação da atividade no documento anexo.","","Obrigado,","João Morais"].join("\r\n");
}

export function monthlyInvoiceBody(model,label,eur,e,{resumo = false} = {}) {
  const date=d=>e(d.split("-").reverse().join("-"));
  const value=c=>e(eur(c/100));
  const summary=model.subtotals.map(r=>`<tr><td>${e(r.label)}</td><td class="rd-num">${value(r.cents)}</td></tr>`).join("");
  const detail=model.days.map(d=>`<tr><td>${date(d.date)}</td><td>${d.items.map(r=>`${e(r.label)} (${r.count})`).join(" · ")}</td><td class="rd-num">${value(d.total)}</td></tr>`).join("");
  return `<h2>${resumo?"Resumo de honorários":"Faturação"} — ${e(model.entity)}</h2><p class="rd-muted">${e(label)} · ${resumo?"Conferência mensal":"Uma única fatura mensal"}</p><table><thead><tr><th>Descrição</th><th class="rd-num">Honorários</th></tr></thead><tbody>${summary||'<tr><td colspan="2">Sem honorários registados no período.</td></tr>'}<tr><th>${resumo?"Total de honorários":"Total a faturar"}</th><th class="rd-num">${value(model.total)}</th></tr></tbody></table>${detail?`<h3>Atividade por dia</h3><table><thead><tr><th>Data</th><th>Atos</th><th class="rd-num">Honorários</th></tr></thead><tbody>${detail}</tbody></table>`:""}<p class="rd-muted">${resumo?"Documento de conferência de honorários.":"Documento de apoio à emissão de fatura."} Sem identificação de doentes.</p>`;
}

export function monthlyInvoiceHTML(model,label,eur,e,options) {
  return `<!doctype html><html lang="pt-PT"><head><meta charset="utf-8"><title>${options?.resumo?"Resumo de honorários":"Faturação"} — ${e(model.entity)} — ${e(label)}</title><style>body{font:13px/1.5 Arial,sans-serif;color:#132d4b;margin:24px}h2{font-size:20px;margin:0}h3{margin-top:24px;font-size:15px}.rd-muted{color:#617185}table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:7px 9px;border-bottom:1px solid #dce4ed}th{background:#edf4fc}.rd-num{text-align:right;white-space:nowrap}tr{break-inside:avoid}thead{display:table-header-group}@page{size:A4;margin:16mm}</style></head><body>${monthlyInvoiceBody(model,label,eur,e,options)}</body></html>`;
}

export function internalActivityBody({entidade,registos,presencas,label,eur,e,contaParaTotal,model,agenda = null,day = ""}) {
  const dates=new Map();
  const get=d=>{if(!dates.has(d))dates.set(d,{registos:[],presencas:[]});return dates.get(d);};
  const unique=rows=>[...new Map(rows.map(r=>[r.id,r])).values()];
  const byAppointment = new Map((agenda || []).map(consulta=>[consulta.id,consulta]));
  const covered = new Set();
  for (const r of unique(registos)) {
    if (!r.data || (r.tipo_acto==="Avença mensal" && r.financial_status!=="honorarios_dispensados")) continue;
    const consulta = byAppointment.get(r.appointment_id);
    covered.add(r.appointment_id);
    get(r.data).registos.push(consulta ? {...r,agendaStatus:consulta.status,
      dispensaAgenda:consulta.financial_status==="honorarios_dispensados"} : r);
  }
  for (const consulta of byAppointment.values()) {
    if (covered.has(consulta.id)) continue;
    if (!["done","cancelled","no_show","honorarios_dispensados"].includes(consulta.status)
        && consulta.financial_status !== "honorarios_dispensados") continue;
    get(consulta.data).registos.push({patients:consulta.patients,tipo_acto:consulta.procedure_type,
      agendaStatus:consulta.status,dispensaAgenda:consulta.financial_status==="honorarios_dispensados",semRegistoFinanceiro:true});
  }
  for(const p of unique(presencas))if(p.data_inicio)get(p.data_inicio).presencas.push(p);
  const hv=r=>!r.dispensaAgenda && r.agendaStatus!=="honorarios_dispensados" && contaParaTotal(r.appt_status,r.financial_status)?Number(r.valor||0):0;
  const pv=r=>r.financial_status==="honorarios_dispensados"?0:Number(r.valor_calculado||0);
  const estado=r=>{
    if (!agenda) return r.financial_status==="honorarios_dispensados"?"Dispensa":String(r.appt_status||"").toLowerCase()==="no_show"?"Falta":contaParaTotal(r.appt_status,r.financial_status)?"Realizado":"Por realizar";
    const status=String(r.agendaStatus||r.appt_status||"").toLowerCase();
    if (r.dispensaAgenda || status==="honorarios_dispensados" || r.financial_status==="honorarios_dispensados") return "Dispensa";
    if (status==="cancelled") return "Cancelada";
    if (status==="no_show") return "Falta";
    return status==="done" || contaParaTotal(r.appt_status,r.financial_status) ? "Realizado" : "Por realizar";
  };
  const days=[...dates].filter(([date])=>!day||date===day).sort(([a],[b])=>b.localeCompare(a)).map(([date,items])=>{
    const total=items.registos.reduce((s,r)=>s+hv(r),0)+items.presencas.reduce((s,r)=>s+pv(r),0);
    return `<details class="rd-unified-activity-day"${day?" open":""}><summary><span>${e(date.split("-").reverse().join("-"))} · ${items.registos.length+items.presencas.length} registo(s)</span><strong>${e(eur(total))} ⌄</strong></summary><div class="rd-table-wrap"><table><thead><tr><th>Doente / atividade</th><th>Ato / descrição</th><th>Estado</th><th class="rd-num">Honorários</th></tr></thead><tbody>${items.registos.map(r=>`<tr><td>${e(r.patients?.full_name||(r.tipo_acto==="Avença mensal"?entidade.nome:"Nome não disponível"))}</td><td>${e(r.tipo_acto||"Ato não identificado")}</td><td>${e(estado(r))}</td><td class="rd-num">${r.semRegistoFinanceiro && estado(r)!=="Dispensa"?"—":e(eur(hv(r)))}</td></tr>`).join("")}${items.presencas.map(p=>`<tr><td>Atividade externa</td><td>${e(p.descricao||"Atividade registada")}</td><td>${p.financial_status==="honorarios_dispensados"?"Dispensa":"Registada"}</td><td class="rd-num">${e(eur(pv(p)))}</td></tr>`).join("")}</tbody></table></div></details>`;
  }).join("");
  if (day) return `<h2>Ver atividade — ${e(entidade.nome)}</h2><p class="rd-muted">Conferência interna · ${e(day.split("-").reverse().join("-"))}</p>${days||'<p class="rd-muted">Sem atividade registada neste dia.</p>'}`;
  return `<h2>Ver atividade — ${e(entidade.nome)}</h2><p class="rd-muted">${e(label)} · Conferência interna; não gera pedido de faturação.</p>${days||'<p class="rd-muted">Sem atividade diária registada neste mês.</p>'}${model.fixed.map(r=>`<div class="rd-unified-amount"><span>${e(r.label)}</span><strong>${e(eur(r.cents/100))}</strong></div>`).join("")}<div class="rd-unified-amount"><strong>Total de honorários</strong><strong>${e(eur(model.total/100))}</strong></div><div class="rd-unified-compare"><label>Valor comunicado pela entidade (€) <input type="number" step="0.01" min="0" data-rd-compare placeholder="0,00"></label><output data-rd-compare-result aria-live="polite"></output><small>Comparação local, não altera os registos nem confirma pagamentos.</small></div>`;
}
