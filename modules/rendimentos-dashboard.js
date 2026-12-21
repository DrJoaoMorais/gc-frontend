import { emissaoMensalEmAtraso } from './faturacao-mensal.js';
import { ACCOUNTANT } from './agenda-fecho-model.js';
import { emailURL } from './agenda-contactos.js';

const TIPOS_ATO_ANUAL = [
  ['primeira','Primeira Consulta'], ['reavaliacao','Consulta de Reavaliação'],
  ['PRP','Plasma Rico em Plaquetas'], ['Visco','Viscossuplementação'],
  ['teleconsulta','Teleconsulta'], ['revalidacao','Revalidação de tratamentos'],
  ['relatorios','Relatórios'], ['outro','Outro'],
];

function tipoAtoAnual(tipo, categoria) {
  const texto = String(tipo || '').normalize('NFD').replace(/\p{Diacritic}/gu,'').trim().toLowerCase();
  if (texto === 'revalidacao de tratamentos') return 'revalidacao';
  if (/^relatorios?$/.test(texto)) return 'relatorios';
  if (categoria === 'Primeira Consulta') return 'primeira';
  if (categoria === 'Reavaliação') return 'reavaliacao';
  if (categoria === 'Teleconsulta') return 'teleconsulta';
  if (categoria === 'PRP' || categoria === 'Visco') return categoria;
  return 'outro';
}

function eConsulta(tipo, categoria) {
  return ['primeira','reavaliacao','teleconsulta'].includes(tipoAtoAnual(tipo,categoria)) || /^consulta$/i.test(tipo?.trim());
}

function estadoExcecional(status, financeiro) {
  switch (String(status || '').toLowerCase()) {
    case 'cancelled': return 'canceladas';
    case 'no_show': return 'faltas';
    case 'honorarios_dispensados': return 'dispensas';
    default: return financeiro === 'honorarios_dispensados' ? 'dispensas' : '';
  }
}

function contarExcecoesPorMes(registos, consultas) {
  const porConsulta = new Map();
  const prioridade = {'':0,dispensas:1,faltas:2,canceladas:3};
  for (const r of registos) {
    if (r.tipo_acto === 'Avença mensal') continue;
    const chave = r.appointment_id ? `agenda:${r.appointment_id}` : `financas:${r.id}`;
    const estado = estadoExcecional(r.appt_status,r.financial_status);
    // Vários atos podem referir-se à mesma marcação.
    const anterior = porConsulta.get(chave);
    if (!anterior || prioridade[estado] > prioridade[anterior.estado]) porConsulta.set(chave,{data:r.data,estado});
  }
  for (const consulta of consultas) {
    const chave = `agenda:${consulta.id}`;
    const estado = estadoExcecional(consulta.status,consulta.financial_status);
    const dispensaRegistada = porConsulta.get(chave)?.estado === 'dispensas' && consulta.status === 'done';
    porConsulta.set(chave,{data:consulta.data,estado:estado || (dispensaRegistada ? 'dispensas' : '')});
  }
  const meses = new Map();
  for (const {data,estado} of porConsulta.values()) {
    if (!data || !estado) continue;
    const mes = data.slice(0,7);
    if (!meses.has(mes)) meses.set(mes,{faltas:0,canceladas:0,dispensas:0});
    meses.get(mes)[estado]++;
  }
  return meses;
}

function renderAnoClinica({row,ano,mesEscolhido,eur,escape,honorario,valorAtividade,contaParaTotal,classificarAto,administracaoDoMes,consultasAgenda,estadoAgenda,acessoAdministrativo,faturacaoDiaria}) {
  const meses = Array.from({length:12},()=>({avencas:0,consultas:0,atividade:0,dias:new Map(),registos:[],consultasRealizadas:[],porTipo:Object.fromEntries(TIPOS_ATO_ANUAL.map(([key])=>[key,[]]))}));
  const mesDaData = data => data?.startsWith(`${ano}-`) ? meses[Number(data.slice(5,7))-1] : undefined;
  for (const registo of row.regs) {
    const mes = mesDaData(registo.data);
    if (!mes) continue;
    const valor = honorario(registo);
    if (registo.tipo_acto==='Avença mensal') {
      mes.avencas += valor;
    } else {
      mes.consultas += valor;
      if (contaParaTotal(registo.appt_status,registo.financial_status)) {
        const tipo = tipoAtoAnual(registo.tipo_acto,classificarAto(registo.tipo_acto));
        mes.porTipo[tipo].push(registo);
        if (eConsulta(registo.tipo_acto,classificarAto(registo.tipo_acto))) {
          mes.consultasRealizadas.push(registo);
        }
      }
      mes.dias.set(registo.data,(mes.dias.get(registo.data)||0)+valor);
    }
  }
  for (const consulta of consultasAgenda) {
    const mes = mesDaData(consulta.data);
    if (!mes) continue;
    if (consulta.status !== 'done' && !estadoExcecional(consulta.status,consulta.financial_status)) continue;
    if (!mes.dias.has(consulta.data)) mes.dias.set(consulta.data,0);
  }
  for (const item of row.atividade || []) {
    const mes = mesDaData(item.data_inicio);
    if (!mes) continue;
    mes.atividade += valorAtividade(item);
    mes.registos.push(item);
  }
  const nomeMes = new Intl.DateTimeFormat('pt-PT',{month:'long',timeZone:'UTC'});
  const dataFmt = value => value.split('-').reverse().join('/');
  const hoje = new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Lisbon'});
  const totais = meses.map(mes=>mes.avencas+mes.consultas+mes.atividade);
  const ultimoMesAtivo = meses.findLastIndex(mes=>mes.avencas || mes.dias.size || mes.registos.length);
  const ativo = mesEscolhido ?? (hoje.startsWith(`${ano}-`) ? Number(hoje.slice(5,7))-1 : Math.max(0,ultimoMesAtivo));
  const escala = Math.max(1,...totais);
  const mesAtual = hoje.startsWith(`${ano}-`) ? Number(hoje.slice(5,7))-1 : -1;
  const barras = meses.map((_,i)=>{
    const nome = nomeMes.format(new Date(Date.UTC(ano,i,1)));
    return `<button type="button" class="rd-year-bar" data-rd-year-month="${i}" aria-pressed="${i===ativo}"
      ${i===mesAtual?'aria-current="date"':''} aria-label="${escape(nome)} · ${eur(totais[i])}" title="${escape(nome)} · ${eur(totais[i])}">
      <span class="rd-year-bar-track"><span style="--height:${Math.max(0,totais[i])/escala*100}%"></span></span>
      <span>${escape(nome.slice(0,3))}</span></button>`;
  }).join('');
  const botaoTipo = (i,key,label,linhas) => `<button type="button" class="rd-year-type-link" data-rd-ato="${i}-${key}" aria-controls="rd-year-ato" aria-expanded="false">
    <span>${label}</span><strong>${linhas.length}</strong></button>`;
  const listas = meses.map((mes,i)=>{
    const nome = nomeMes.format(new Date(Date.UTC(ano,i,1)));
    const categorias = [['consultas','Consultas',mes.consultasRealizadas],
      ...TIPOS_ATO_ANUAL.map(([key,label])=>[key,label,mes.porTipo[key]])];
    return categorias.map(([key,label,linhas])=>`<template data-rd-ato-lista="${i}-${key}">
      <h2 id="rd-ato-titulo">${label} · ${escape(nome)} ${ano}</h2>
      ${linhas.length ? `<div class="rd-table-wrap"><table><thead><tr><th>Data</th><th>Doente</th><th>Ato</th><th class="rd-num">Honorários</th></tr></thead>
      <tbody>${[...linhas].sort((a,b)=>a.data.localeCompare(b.data)).map(r=>`<tr><td>${dataFmt(r.data)}</td><td>${escape(r.patients?.full_name || 'Nome não disponível')}</td>
        <td>${escape(r.tipo_acto || 'Ato não identificado')}</td><td class="rd-num">${eur(honorario(r))}</td></tr>`).join('')}</tbody></table></div>`
      : '<p>Sem registos realizados deste tipo no mês selecionado.</p>'}
    </template>`).join('');
  }).join('');
  const acao = (chave,mode,label,dia = '') => `<button type="button" class="${dia?'rd-clinic-link':''}" data-rd-unified="${mode}" data-rd-unified-entity="${escape(row.entidade.id)}" data-rd-unified-month="${chave}"
    ${mode==='billing' ? `aria-controls="rd-daily-${chave}" aria-pressed="false"` : 'aria-controls="rd-year-inline" aria-expanded="false"'}
    ${dia?`data-rd-unified-day="${escape(dia)}" aria-label="${label} de ${dataFmt(dia)}"`:''}>${label}</button>`;
  const excecoes = contarExcecoesPorMes(row.regs,consultasAgenda);
  const cards = meses.map((mes,i)=>{
    const nome = nomeMes.format(new Date(Date.UTC(ano,i,1)));
    const contagem = excecoes.get(`${ano}-${String(i+1).padStart(2,'0')}`);
    return `<div class="rd-year-summary" data-rd-year-detail="${i}" ${i===ativo?'':'hidden'}>
      <div class="rd-panel-head"><h2>${escape(nome)} ${ano}${i===mesAtual?' · mês atual':''}</h2>
      </div>
      <div class="rd-year-cards">
        <div class="rd-year-fees"><small>Honorários do mês</small><strong>${eur(totais[i])}</strong></div>
        ${botaoTipo(i,'consultas','Consultas',mes.consultasRealizadas)}
        ${[['faltas','Faltas'],['canceladas','Canceladas'],['dispensas','Dispensas']].map(([key,label])=>`<div${contagem?.[key] && (estadoAgenda==='ok' || estadoAgenda==='sem-agenda') ? ' class="rd-year-exception"' : ''}><small>${label}</small><strong>${estadoAgenda==='ok' || estadoAgenda==='sem-agenda' ? (contagem?.[key] || 0) : '—'}</strong></div>`).join('')}
      </div>
      ${estadoAgenda==='indisponivel' ? '<p class="rd-year-notice">Contagens indisponíveis. Não foi possível consultar a Agenda.</p>' : ''}
    </div>`;
  }).join('');
  const html = meses.map((mes,i)=>{
    const nome = nomeMes.format(new Date(Date.UTC(ano,i,1)));
    const chave = `${ano}-${String(i+1).padStart(2,'0')}`;
    const {fixos,porDia,externas} = administracaoDoMes(chave);
    return `<section class="rd-year-month" data-rd-year-detail="${i}" ${i===ativo?'':'hidden'}>
      <section class="rd-year-admin">
        <header><h3>Faturação · ${escape(nome)} ${ano}</h3>
          <div class="rd-year-documents">
          ${faturacaoDiaria ? '<div data-rd-daily-tools></div>' : acessoAdministrativo ? `${acao(chave,'activity','Conferir mês')}<div data-rd-monthly-actions="${chave}"></div>` : `<button type="button" class="rd-recibo-mensal rd-primary" data-entidade="${escape(row.entidade.id)}" data-mes="${chave}">PDF mensal</button>`}
          </div>
        </header>
        <div class="rd-year-month-bar"><div class="rd-year-month-values">
          <span>Consultas e atos <strong>${eur(mes.consultas)}</strong></span>
          ${mes.avencas || row.entidade.tipo==='avenca' ? `<span>Avença <strong>${eur(mes.avencas)}</strong></span>` : ''}
          ${mes.registos.length ? `<span>Outra atividade <strong>${eur(mes.atividade)}</strong></span>` : ''}
          <span>Total <strong>${eur(totais[i])}</strong></span>
          ${faturacaoDiaria ? '<div data-rd-daily-picker></div>' : ''}
        </div>
        ${faturacaoDiaria ? '<div data-rd-daily-confirmations></div>' : acessoAdministrativo ? '<div data-rd-monthly-confirmations></div>' : ''}
        </div>
        <div data-rd-monthly-feedback></div>
        ${fixos}
        <div class="rd-year-daily-layout${faturacaoDiaria ? ' rd-year-has-daily' : ''}"><div class="rd-year-daily-list">
        ${mes.dias.size ? `<section class="rd-year-days"><h3>Dias e honorários · ${escape(nome)}</h3>
          <ul>${[...mes.dias].sort(([a],[b])=>b.localeCompare(a)).map(([dia,valor])=>`<li>
            <div class="rd-year-day-heading"><strong>${dataFmt(dia)} · ${eur(valor)}</strong>
              ${acessoAdministrativo ? acao(chave,faturacaoDiaria && dia<=hoje?'billing':'activity','Ver dia',dia) : `<button type="button" class="rd-clinic-link" data-rd-entidade="${escape(row.entidade.id)}" data-rd-dia="${escape(dia)}">Ver dia</button>`}
            </div>${porDia.has(dia) ? `<div class="rd-year-day-movements">${porDia.get(dia)}</div>` : ''}
          </li>`).join('')}</ul></section>` : ''}
        ${externas}
        </div><div class="rd-year-side">
        <div data-rd-inline-activity></div>
        ${faturacaoDiaria ? `<section class="rd-year-daily" id="rd-daily-${chave}" aria-labelledby="rd-daily-title-${chave}">
          <h3 id="rd-daily-title-${chave}">Atividade do dia</h3><div data-rd-daily-actions="${chave}"></div>
        </section>` : ''}
        </div></div>
      </section>
      <div class="rd-year-breakdown">
        <section class="rd-year-types"><h3>Tipos de ato · ${escape(nome)}</h3>
          <div class="rd-year-type-grid">${TIPOS_ATO_ANUAL.map(([key,label])=>botaoTipo(i,key,label,mes.porTipo[key])).join('')}</div>
          <div data-rd-inline-type></div>
        </section>

      </div>
    </section>`;
  }).join('');
  return `<section class="rd-panel rd-year-chart">${cards}<div class="rd-panel-head"><h2>Honorários ao longo do ano</h2><strong>${eur(totais.reduce((a,b)=>a+b,0))}</strong></div><div class="rd-year-chart-scroll"><div class="rd-year-bars" role="group" aria-label="Selecionar mês">${barras}</div></div>
    ${html}${listas}
    <section id="rd-year-ato" class="rd-year-inline" aria-labelledby="rd-ato-titulo" hidden>
      <button type="button" class="rd-clinic-link" data-rd-close-ato>Fechar lista</button>
      <div data-rd-ato-conteudo></div>
    </section>
    ${acessoAdministrativo ? '<section id="rd-year-inline" class="rd-year-inline" aria-label="Faturação e conferência" hidden><button type="button" class="rd-clinic-link" data-rd-inline-close>Fechar detalhe</button><div data-rd-close-host></div></section>' : ''}
    </section>`;

}

const ICONE_FATURACAO = {ok:"✓",pending:"◷",late:"×",neutral:"—",todo:"!",requested:"→",review:"?",issued:"●"};

export function renderEstadoFaturacao(label,tom,escape) {
  return `<span class="rd-close-state rd-close-${tom}"><span class="rd-close-state-icon" aria-hidden="true">${ICONE_FATURACAO[tom]}</span><span>${escape(label)}</span></span>`;
}

function renderFechoAnterior({rows, fecho, eur, escape, honorario, valorAtividade, attrs, contaParaTotal, emailURL, accountant}) {
  const periodo = escape(fecho.label);
  const chave = escape(fecho.key);
  const stages = {todo:["Por pedir fatura","todo"],waiting:["Aguarda fatura","requested"],issued:["Fatura emitida","issued"],payment:["Aguarda pagamento","pending"],paid:["Pago","ok"],review:["A conferir","review"]};
  const stageBadge = key => renderEstadoFaturacao(...stages[key],escape);
  const cents = n => Math.round(Number(n||0)*100);
  const registos = fecho.registos || [];
  const presencas = fecho.presencas || [];
  const tarefas = fecho.tarefas || [];
  const historico = fecho.historico || [];
  const estado = (text, tone="pending", done=false, applicable=true) => ({text,tone,done,applicable});
  const sem = () => estado("Sem registos","neutral",true,false);
  const badge = s => renderEstadoFaturacao(s.text,s.tone,escape);
  const floating = (id, label, title, html, kind="state") => `<button type="button" class="rd-close-trigger rd-close-trigger-${kind}" popovertarget="${id}" aria-label="${escape(title)}">${label}<span class="rd-close-chevron" aria-hidden="true"></span></button><div id="${id}" class="rd-close-options" popover="auto" aria-label="${escape(title)}"><div class="rd-close-pophead">${escape(title)}</div><div class="rd-close-popbody">${html}</div></div>`;
  const menu = (s, html, id, title) => html ? floating(id,badge(s),title+" · "+s.text,html) : badge(s);
  const confirmar = label => `data-rd-fecho-confirm="${escape(label)}"`;
  const itemLabel = t => t.granularidade==="mensal" ? `${t.entidade.nome} · Avença · ${t.data.slice(0,7)}` : `${t.entidade.nome} · ${t.data.split("-").reverse().join("-")}`;
  const action = (t, target, label, emit=false) => `<button type="button" class="dash-fat-btn" ${attrs(t)} data-estado="${target}" ${emit?"data-confirmar-recibo":""} ${confirmar(`${label} — ${itemLabel(t)} — ${eur(t.valor)}`)}>${label}</button>`;
  const presenceAction = (p,pay) => `<button type="button" class="${pay?"btnPresEstado2":"btnPresEstado"}" data-pid="${escape(p.id)}" data-fs="${escape(p.financial_status||"normal")}" ${confirmar(`${pay?"Confirmar pagamento":"Confirmar envio do recibo"} — ${p.data_inicio} — ${eur(valorAtividade(p))}`)}>${pay?"Confirmar pagamento":"Confirmar envio do recibo"}</button>`;
  const circuito = (row,d,mode="daily") => `<button type="button" data-rd-fecho-circuito="${escape(mode)}" data-rd-fecho-day="${escape(d)}" data-rd-fecho-clinic="${row.entidade.nome==="Athletix"?"athletix":"joao-morais-web"}">${mode==="daily"?"Abrir faturação do dia":"Abrir movimentos do dia"}</button>`;
  const renderRow = (row,index) => {
    const id = row.entidade.id;
    const nome = row.entidade.nome;
    const special = nome==="João Morais Web" || nome==="Athletix";
    const web = nome==="João Morais Web";
    const grouped = fecho.clinicas?.find(c=>c.id===id);
    const regs = grouped ? grouped.regs : registos.filter(r=>r.entidade_id===id);
    const ids = new Set([id,...regs.map(r=>r.entidade_id)]);
    const ps = presencas.filter(p=>p.entidade_id===id && valorAtividade(p)>0);
    const ts = tarefas.filter(t=>ids.has(t.entidade.id) && t.valor>0);
    const positivos = regs.filter(r=>honorario(r)>0);
    const realizados = regs.filter(r=>contaParaTotal(r.appt_status,r.financial_status));
    const covered = new Set(ts.flatMap(t=>t.linhas.map(r=>r.id)));
    const incompleto = positivos.some(r=>!covered.has(r.id));
    const sent = t=>Boolean(t.enviadoEm || t.estado==="enviado_contabilista");
    const pedidosExternos = ps.map(p=>({enviadoEm:p.faturacao_pedido_enviado_at,reciboEmitido:Boolean(p.faturacao_emitida_at || p.financial_status==="recibo_enviado")}));
    const externalUnknown = ps.some(p=>p.financial_status==="pago" && !p.faturacao_pedido_enviado_at && !p.faturacao_emitida_at);
    const pendingDocs = ts.filter(t=>!sent(t)&&!t.reciboEmitido).length + ps.filter(p=>!p.faturacao_pedido_enviado_at && !p.faturacao_emitida_at && !["recibo_enviado","pago"].includes(p.financial_status)).length;
    const pendingIssue = ts.filter(t=>sent(t)&&!t.reciboEmitido).length + pedidosExternos.filter(t=>t.enviadoEm&&!t.reciboEmitido).length;
    const missingSent = ts.some(t=>t.reciboEmitido&&!sent(t)) || externalUnknown;
    const has = positivos.length>0 || ps.length>0;
    const atrasoEmissao = [...ts,...pedidosExternos].some(t=>emissaoMensalEmAtraso([t]));
    let doc = !has ? sem() : incompleto || missingSent ? estado("Por verificar","review") : atrasoEmissao ? estado("Em atraso","late") : pendingDocs ? estado(pendingDocs===1?"Por enviar":`${pendingDocs} por enviar`,"todo") : pendingIssue ? estado("Enviado · emissão por confirmar","requested") : estado(ps.length?"Envio confirmado":"Emissão confirmada","ok",true);
    let docOptions = ts.map(t=>{
      const envio = sent(t) ? badge(estado("Enviado à contabilista","requested")) : t.reciboEmitido
        ? badge(estado("Envio sem registo","review")) : badge(estado("Por enviar","todo"));
      const emissao = t.reciboEmitido ? badge(estado("Emissão confirmada","ok"))
        : sent(t) ? (emissaoMensalEmAtraso([t]) ? badge(estado("Em atraso","late")) : badge(estado("Por confirmar (emissão)","requested"))) : "";
      return `<div class="rd-close-item"><strong>${escape(itemLabel(t))} · ${eur(t.valor)}</strong>
        <div class="rd-faturacao-estados">${envio}${emissao}</div>
        ${t.estado==="por_enviar"&&!sent(t)&&!t.reciboEmitido?action(t,"enviado_contabilista","Confirmar pedido enviado"):!t.reciboEmitido?action(t,t.estado==="pago"?"pago":"recibo_emitido","Confirmar receção da fatura",true):""}</div>`;
    }).join("");
    docOptions += ps.map(p=>`<div class="rd-close-item"><strong>${escape(p.data_inicio)} · ${eur(valorAtividade(p))}</strong><small>${p.financial_status==="recibo_enviado"?"Recibo enviado":p.faturacao_emitida_at?"Emissão confirmada":p.faturacao_pedido_enviado_at?"Pedido enviado · emissão por confirmar":p.financial_status==="pago"?"Pago · envio sem registo separado":"Envio por confirmar"}</small>${!["recibo_enviado","pago"].includes(p.financial_status)?presenceAction(p,false):""}</div>`).join("");
    if (incompleto) docOptions += '<small>Existem honorários sem movimento documental associado. Conferir antes de fechar.</small>';
    const paidTasks = ts.filter(t=>t.estado==="pago");
    const paidPres = ps.filter(p=>p.financial_status==="pago");
    const nPaid = paidTasks.length+paidPres.length;
    const nAll = ts.length+ps.length;
    let pay = !has ? sem() : incompleto || !nAll ? estado("Por verificar","review") : nPaid===nAll ? estado("Pago","ok",true) : nPaid ? estado("Parcialmente confirmado") : estado("Por confirmar");
    let payOptions = ts.map(t=>`<div class="rd-close-item"><strong>${escape(itemLabel(t))} · ${eur(t.valor)}</strong><small>${t.estado==="pago"?"Pagamento confirmado":"Por confirmar"}</small>${t.estado!=="pago"?action(t,"pago","Confirmar pagamento"):""}</div>`).join("") + ps.map(p=>`<div class="rd-close-item"><strong>${escape(p.data_inicio)} · ${eur(valorAtividade(p))}</strong><small>${p.financial_status==="pago"?"Pagamento confirmado":"Por confirmar"}</small>${p.financial_status!=="pago"?presenceAction(p,true):""}</div>`).join("");
    if (incompleto) payOptions += '<small>Existem honorários sem movimento de pagamento associado. Conferir antes de fechar.</small>';
    const dates = new Map();
    for (const r of regs.filter(r=>r.tipo_acto!=="Avença mensal" && r.data && (contaParaTotal(r.appt_status,r.financial_status)||r.financial_status==="honorarios_dispensados"))) {
      if (!dates.has(r.data)) dates.set(r.data,{regs:[],pres:[]});
      dates.get(r.data).regs.push(r);
    }
    for (const p of presencas.filter(p=>p.entidade_id===id&&p.data_inicio)) {
      if (!dates.has(p.data_inicio)) dates.set(p.data_inicio,{regs:[],pres:[]});
      dates.get(p.data_inicio).pres.push(p);
    }
    const dias = [...dates.entries()].sort(([a],[b])=>b.localeCompare(a));
    if (special) {
      const relevant = realizados.filter(r=>r.tipo_acto!=="Avença mensal");
      const snapshots = new Map(historico.filter(h=>(h.web_pedido || h.envio_snapshot?.circuito==="web_novo_cuidar") && h.registo_financeiro_id).map(h=>[h.registo_financeiro_id,h]));
      const enviados = relevant.filter(r=>{const h=snapshots.get(r.id);return h&&(h.enviado_contabilista_at||h.estado==="enviado_contabilista");});
      const emitidos = relevant.filter(r=>snapshots.get(r.id)?.recibo_emitido_at);
      const pedidos = [...snapshots.values()].filter(h=>relevant.some(r=>r.id===h.registo_financeiro_id));
      const atrasoNovoCuidar = pedidos.some(h=>emissaoMensalEmAtraso([{enviadoEm:h.enviado_contabilista_at,reciboEmitido:Boolean(h.recibo_emitido_at)}]));
      doc = !relevant.length&&!has ? sem() : emitidos.length===relevant.length&&relevant.length ? estado("Emissão confirmada (Novo Cuidar)","ok",true)
        : atrasoNovoCuidar || (!web && atrasoEmissao) ? estado("Em atraso","late")
        : enviados.length===relevant.length&&relevant.length ? estado("Pedido enviado · emissão por confirmar (Novo Cuidar)","requested") : estado("Conferir circuito Novo Cuidar","review");
      docOptions = `<small>Pedido de faturação à Novo Cuidar; não comprova envio à contabilista.</small>`+dias.map(([d])=>`<div class="rd-close-item"><strong>${escape(d.split("-").reverse().join("-"))}</strong>${circuito(row,d)}</div>`).join("");
      if (web) {
        const paid = relevant.filter(r=>r.web_honorarios_recebidos_at).length;
        pay = !relevant.length&&!has ? sem() : paid&&paid===relevant.length ? estado("Honorários recebidos","ok",true) : paid ? estado("Parcialmente confirmado") : estado("Por confirmar");
        payOptions = `<small>Confirmação dos honorários recebidos da Novo Cuidar, não do pagamento do doente.</small>`+dias.map(([d])=>`<div class="rd-close-item"><strong>${escape(d.split("-").reverse().join("-"))}</strong>${circuito(row,d,"movements")}</div>`).join("");
      }
    }
    if (fecho.erro) {
      doc=estado("Indisponível","neutral",false);pay=estado("Indisponível","neutral",false);
      docOptions="";payOptions="";
    }
    const daily = dias.map(([d,items])=>{
      const valor = items.regs.reduce((s,r)=>s+honorario(r),0)+items.pres.reduce((s,p)=>s+valorAtividade(p),0);
      const hasPdf=items.regs.some(r=>honorario(r)>0 && r.patients && !r.web_preco_pendente && !r.web_preco_confirmado_at);
      return `<div class="rd-close-item"><strong>${escape(d.split("-").reverse().join("-"))} · ${eur(valor)}</strong>${special?circuito(row,d):hasPdf?`<button type="button" data-rd-fecho-pdf-dia="${escape(d)}" data-rd-fecho-entity="${escape(id)}">PDF de faturação</button>`:'<small>Sem PDF diário configurado para estes movimentos.</small>'}</div>`;
    }).join("");
    const months = [...new Set([fecho.start?.slice(0,7)||fecho.key,fecho.end?.slice(0,7)||fecho.key])].filter(Boolean);
    const mensal = months.map(m=>'<button type="button" class="rd-recibo-mensal rd-primary" data-entidade="'+escape(id)+'" data-mes="'+escape(m)+'" data-rd-fecho-monthly>PDF mensal · '+escape(m)+'</button>').join("");
    const buckets = Object.fromEntries(Object.keys(stages).map(k=>[k,0]));
    const add = (k,v) => {buckets[k]+=cents(v);};
    if (!fecho.erro) {
      if (special) {
        const byRecord = new Map(historico.filter(h=>(h.web_pedido || h.envio_snapshot?.circuito==="web_novo_cuidar") && h.registo_financeiro_id).map(h=>[h.registo_financeiro_id,h]));
        for (const r of positivos) {
          const h = byRecord.get(r.id);
          // A transferência e os honorários recebidos são movimentos distintos.
          const k = r.web_honorarios_recebidos_at ? "paid" : r.web_transferido_at ? "payment"
            : h?.recibo_emitido_at || h?.estado==="recibo_emitido" ? "issued"
            : h?.enviado_contabilista_at || h?.estado==="enviado_contabilista" ? "waiting"
            : h || r.web_pedido_id || ts.some(t=>t.linhas.some(l=>l.id===r.id)&&(t.estado!=="por_enviar"||t.enviadoEm||t.reciboEmitido)) ? "review" : "todo";
          add(k,honorario(r));
        }
        ps.forEach(p=>add("review",valorAtividade(p)));
      } else {
        for (const t of ts) add(t.estado==="pago"?"paid":t.reciboEmitido?"issued":sent(t)?"waiting":"todo",t.valor);
        for (const r of positivos.filter(r=>!covered.has(r.id))) add("review",honorario(r));
        for (const p of ps) add(p.financial_status==="pago"?"paid":p.financial_status==="recibo_enviado"?"payment":p.faturacao_emitida_at?"issued":p.faturacao_pedido_enviado_at?"waiting":"todo",valorAtividade(p));
      }
    }
    const total = positivos.reduce((s,r)=>s+cents(honorario(r)),0)+ps.reduce((s,p)=>s+cents(valorAtividade(p)),0);
    // Totais do resumo não podem duplicar movimentos nem presumir pagamentos.
    const bucketTotal = Object.values(buckets).reduce((a,b)=>a+b,0);
    if (!fecho.erro && total!==bucketTotal) {
      Object.keys(buckets).forEach(k=>{buckets[k]=0;});
      buckets.review=total;
    }
    const active = Object.keys(buckets).filter(k=>buckets[k]!==0);
    const label = fecho.erro ? badge(estado("Indisponível","neutral")) : !active.length ? badge(sem())
      : active.length===1 ? stageBadge(active[0]) : '<span class="rd-close-mixed"><small>Parcial</small>'+active.map(k=>'<span>'+stageBadge(k)+'<strong>'+eur(buckets[k]/100)+'</strong></span>').join("")+'</span>';
    const next = fecho.erro ? "Indisponível" : !active.length?"Ver período":active.length>1?"Conferir"
      : ({todo:"Pedir fatura",waiting:"Confirmar receção",issued:"Conferir envio / pagamento",payment:"Confirmar pagamento",paid:"Concluído",review:"Conferir"})[active[0]];
    const historyExists = special
      ? historico.some(h=>ids.has(h.entidade_id)&&(h.enviado_contabilista_at||h.recibo_emitido_at||h.pago_at||h.estado!=="por_enviar"))
        || positivos.some(r=>r.web_pedido_id||r.web_transferido_at||r.web_honorarios_recebidos_at)
      : ts.some(t=>t.estado!=="por_enviar"||sent(t)||t.reciboEmitido)||ps.some(p=>p.faturacao_pedido_enviado_at||p.faturacao_emitida_at||["recibo_enviado","pago"].includes(p.financial_status));
    const subject = 'Pedido de faturação · '+nome+' · '+fecho.label;
    const url = emailURL(accountant,subject,'Olá,\r\n\r\nSolicito a fatura referente a '+nome+' — '+fecho.label+'.\r\nHonorários registados: '+eur(total/100)+'.\r\n\r\nObrigado,\r\nJoão Morais');
    const email = special
      ? '<small>Pedido de faturação à Novo Cuidar. Seleciona o dia; o circuito existente prepara o email com os dados da clínica indicada.</small>'+dias.map(([d])=>'<div class="rd-close-item"><strong>'+escape(d.split("-").reverse().join("-"))+'</strong>'+circuito(row,d)+'</div>').join("")
      : '<div class="rd-close-item"><strong>Honorários registados no GC: '+eur(total/100)+'</strong><label>Valor comunicado pela clínica (€)<input type="number" step="0.01" min="0" data-rd-fecho-compare="'+(total/100)+'" placeholder="Opcional"></label><small data-rd-fecho-difference></small></div>'+(url?'<a class="rd-email" data-rd-fecho-email data-rd-fecho-resend="'+(historyExists?"1":"0")+'" href="'+escape(url)+'">Abrir email · Contabilista</a>':'<small>Destinatário indisponível.</small>')+'<small>A abertura do email não confirma o envio.</small>'+(!special && ts.some(t=>t.estado==='por_enviar'&&!sent(t)&&!t.reciboEmitido)?'<h3>Depois de enviar</h3>'+ts.filter(t=>t.estado==='por_enviar'&&!sent(t)&&!t.reciboEmitido).map(t=>'<div class="rd-close-item"><strong>'+escape(itemLabel(t))+' · '+eur(t.valor)+'</strong>'+action(t,'enviado_contabilista','Confirmar pedido enviado')+'</div>').join(''):'');
    const bulkStage = !special && fecho.mode==="mes" && active.length===1 && !incompleto
      ? ({todo:"sent",waiting:"issued",issued:"paid",payment:"paid"})[active[0]] : null;
    const bulk = bulkStage ? '<div class="rd-close-item"><strong>Total do mês · '+eur(total/100)+'</strong><button type="button" class="rd-primary" data-rd-fecho-bulk="'+bulkStage+'" data-rd-fecho-entity="'+escape(id)+'">'+({sent:"Confirmar pedido enviado (mês)",issued:"Confirmar fatura (mês)",paid:"Confirmar pagamento (mês)"})[bulkStage]+'</button></div>' : '';
    const actionBody = bulk+'<h3>Documentação</h3>'+ (docOptions||'<small>Sem movimentos de documentação.</small>')+'<h3>Recebimento</h3>'+(payOptions||'<small>Sem movimentos de pagamento.</small>');
    const info = '<div class="rd-close-info-docs">'+mensal+'</div><h3>Dias de atividade</h3>'+(daily||'<small>Sem atividade diária no período.</small>')+'<h3>Histórico administrativo</h3>'+actionBody;
    const stateId = "rd-close-state-"+index, emailId = "rd-close-email-"+index, infoId = "rd-close-info-"+index;
    const pop = (id,title,html) => '<div id="'+id+'" class="rd-close-options" popover="auto" aria-label="'+escape(title)+'"><div class="rd-close-pophead">'+escape(title)+'</div><div class="rd-close-popbody">'+html+'</div></div>';
    const disabled = fecho.erro ? ' disabled' : '';
    const actionDisabled = fecho.erro || !active.length || (active.length===1&&active[0]==="paid") ? ' disabled' : '';
    return {doc,pay,buckets,total,html:'<tr><td><button class="rd-clinic-link" data-rd-entidade="'+escape(id)+'">'+escape(nome)+' →</button><small class="rd-close-destination">Destinatário: '+(special?'Novo Cuidar':'Contabilista')+'</small></td><td class="rd-num">'+eur(row.hon+(row.honAtividade||0))+'</td><td class="rd-num rd-close-border">'+(fecho.erro?"—":eur(total/100))+'</td><td><button type="button" class="rd-close-trigger rd-close-trigger-state" popovertarget="'+stateId+'" aria-label="Estado · '+escape(nome)+'"'+disabled+'>'+label+'</button>'+pop(stateId,'Estado · '+nome+' · '+fecho.label,actionBody)+'</td><td><div class="rd-close-action-grid"><button type="button" class="rd-close-next" popovertarget="'+(active.length===1&&active[0]==="todo"?emailId:stateId)+'"'+actionDisabled+'>'+next+'</button><button type="button" class="rd-close-email-btn" popovertarget="'+emailId+'" title="Abrir email · '+escape(nome)+'"'+disabled+'>Email</button>'+pop(emailId,'Email · '+nome+' · '+fecho.label,(bulkStage==='sent'?email+bulk:email)) + '<button type="button" class="rd-close-info-btn" popovertarget="'+infoId+'" aria-label="Informação · '+escape(nome)+'">i</button>'+pop(infoId,'Informação · '+nome+' · '+fecho.label,info)+'</div></td></tr>'};

  };
  const rendered = rows.map(renderRow);
  const sum = k => rendered.reduce((s,r)=>s+r.buckets[k],0);
  const all = rendered.reduce((s,r)=>s+r.total,0);
  const pending = Math.max(0,all-sum("paid"));
  const progress = sum("waiting")+sum("issued")+sum("payment");
  const controls = '<div class="rd-close-period-controls"><label>Período de faturação <select data-rd-fecho-mode>'+[["dia","Dia"],["semana","Semana"],["mes","Mês"]].map(([key,label])=>'<option value="'+key+'"'+(key===fecho.mode?' selected':'')+'>'+label+'</option>').join("")+'</select></label><label>Data <input type="date" data-rd-fecho-date value="'+escape(fecho.date||fecho.key+"-01")+'" max="'+escape(fecho.today||"9999-12-31")+'"></label></div>';
  return {
    summary:'<section class="rd-close-summary"><h2>Faturação · '+periodo+'</h2>'+controls+(fecho.erro?'<p>Não foi possível carregar o período de faturação.</p>':'<div class="rd-close-counts"><div><small>Por pedir fatura</small><strong>'+eur(sum("todo")/100)+'</strong></div><div><small>Em curso</small><strong>'+eur(progress/100)+'</strong><small>Aguarda fatura: '+eur(sum("waiting")/100)+'</small><small>Fatura emitida: '+eur(sum("issued")/100)+'</small><small>Aguarda pagamento: '+eur(sum("payment")/100)+'</small></div><div><small>Recebido</small><strong>'+eur(sum("paid")/100)+'</strong></div></div><div class="rd-close-outstanding"><span>Total por receber / confirmar</span><strong>'+eur(pending/100)+'</strong></div>'+(sum("review")?'<small>'+eur(sum("review")/100)+' a conferir (incluídos no valor por confirmar).</small>':''))+'</section>',
    table:'<section class="rd-panel rd-close-panel"><div class="rd-panel-head"><h2>Clínicas e serviços (todas)</h2></div><div class="rd-table-wrap"><table class="rd-close-table"><colgroup><col class="rd-col-entity"><col class="rd-col-income"><col class="rd-col-prev"><col class="rd-col-doc"><col class="rd-col-actions"></colgroup><thead><tr><th rowspan="2">Clínica / entidade</th><th class="rd-close-income-head">Rendimentos</th><th colspan="3" class="rd-close-admin-head">Faturação · '+periodo+'</th></tr><tr><th class="rd-num rd-close-income-head">Honorários</th><th class="rd-num rd-close-admin-head rd-close-border">Honorários</th><th class="rd-close-admin-head">Estado</th><th class="rd-close-admin-head">Ação</th></tr></thead><tbody>'+(rendered.map(r=>r.html).join("")||'<tr><td colspan="5">Sem entidades disponíveis.</td></tr>')+'</tbody></table></div><p class="rd-close-legend">Fatura emitida não confirma envio à clínica nem pagamento. Abrir email ou gerar PDF não altera o estado. Estados calculados a partir dos movimentos registados.</p></section><dialog class="rd-close-dialog"><form method="dialog"><button type="submit">Fechar e atualizar</button></form><div data-rd-close-host></div></dialog>'

  };
}

/* Interface clínica -> dias -> doentes. Só usa os dados já carregados. */
export function renderRendimentosDashboard({ clinicas, entidades, registos, tarefas, consultasAgenda = [], agendaClinica = [], estadoAgenda = 'indisponivel', presencas = [], entidadesAtividade = [], reconciliacao = false, periodoHTML, periodoLabel, eur, escape, contaParaTotal, selecao = {}, mes, ano, anoAnalise = null, classificarAto = () => "Outros", faturacaoWeb = false, todasEntidades = false, fechoAnterior = null }) {
  const rows = clinicas.map(c => ({ entidade: c.entidade, regs: c.regs, hon: c.hon }));
  const abrangidas = new Set(rows.flatMap(c => c.regs.map(r => r.id)));
  entidades.forEach(e => {
    if (rows.some(c => c.entidade.id === e.id)) return;
    const regs = registos.filter(r => r.entidade_id === e.id && !abrangidas.has(r.id));
    const clinicaSelecionada = faturacaoWeb && e.id === selecao.entidadeId
      && ['João Morais Web','Athletix'].includes(e.nome);
    if (!regs.length && !clinicaSelecionada
        && (todasEntidades ? e.tipo === 'avenca' && rows.some(c => e.clinic_id && c.entidade.clinic_id === e.clinic_id) : (e.tipo !== 'avenca' || rows.some(c => e.clinic_id && c.entidade.clinic_id === e.clinic_id)))) return;
    rows.push({ entidade: e, regs, hon: regs.filter(r => contaParaTotal(r.appt_status, r.financial_status)).reduce((s,r) => s + Number(r.valor || 0), 0) });
    regs.forEach(r => abrangidas.add(r.id));
  });
  const valorAtividade = item => item.financial_status === 'honorarios_dispensados' ? 0 : Number(item.valor_calculado || 0);
  for (const entidade of entidadesAtividade) {
    const atividade = presencas.filter(item=>item.entidade_id===entidade.id);
    if (!atividade.length && !todasEntidades) continue;
    let row = rows.find(item=>item.entidade.id===entidade.id);
    if (!row) {
      row = {entidade, regs:[], hon:0};
      rows.push(row);
    }
    row.atividade = atividade;
    row.honAtividade = atividade.reduce((total,item)=>total+valorAtividade(item),0);
  }
  const modelo = row => {
    const principal = row.entidade.tipo==='avenca' ? 'Avença mensal' : 'Consultas e atos';
    if (!row.atividade) return principal;
    const atividade = row.entidade.nome==='FPF' ? 'Diárias de atividade' : row.entidade.tipo==='modulo' ? 'Módulos' : 'Dias de consulta';
    return row.regs.length ? principal+' · '+atividade : atividade;
  };
  const tsDaLinha = c => {
    const ids = new Set([c.entidade.id, ...c.regs.map(r => r.entidade_id)]);
    return tarefas.filter(t => ids.has(t.entidade.id));
  };
  const usaFaturacaoWeb = row => faturacaoWeb && row.entidade.nome === 'João Morais Web';
  const movimentosDaLinha = row => (row.atividade || []).filter(item=>valorAtividade(item)>0);
  const tarefasPendentes = row => tsDaLinha(row).filter(item=>item.estado!=='pago' && !(usaFaturacaoWeb(row) && item.reciboEmitido));
  const atividadesPendentes = row => movimentosDaLinha(row).filter(item=>item.financial_status!=='pago');
  const estadoRecebimento = row => {
    const pendencias = tarefasPendentes(row).length + atividadesPendentes(row).length;
    if (pendencias) return {text:pendencias===1 ? '1 pendência' : `${pendencias} pendências`, pendencias};
    if (tsDaLinha(row).length || movimentosDaLinha(row).length) return {text:usaFaturacaoWeb(row) ? 'Sem pendências de emissão' : 'Recebido', pago:true};
    return {text:row.atividade && !row.regs.length ? '—' : 'Sem confirmação'};
  };
  const recebido = c => tsDaLinha(c).filter(t => t.estado === 'pago').reduce((s,t) => s + t.valor, 0);
  const honorario = r => contaParaTotal(r.appt_status,r.financial_status) ? Number(r.valor || 0) : 0;
  const dataFmt = d => new Date(d + 'T00:00:00').toLocaleDateString('pt-PT');
  const attrs = t => `data-entidade="${escape(t.entidade.id)}" data-granularidade="${escape(t.granularidade)}" data-chave="${escape(t.chave)}" data-data="${escape(t.data)}" data-registo="${escape(t.registoId || '')}"`;
  const acoes = (t, mostrarPDF = true) => `<div class="rd-actions">
    ${!mostrarPDF?'':t.granularidade==='dia'?`<button class="dash-fat-pdf rd-primary" ${attrs(t)}>PDF conjunto para faturação</button>`:t.granularidade==='mensal'&&!/alfra/i.test(t.entidade.nome)?`<button class="dash-fat-pdf" ${attrs(t)}>PDF da avença</button>`:''}
    ${t.estado==='por_enviar'?`<button class="dash-fat-btn" ${attrs(t)} data-estado="enviado_contabilista">Marcar pedido enviado</button>`:''}
    ${!t.reciboEmitido?`<button class="dash-fat-btn" ${attrs(t)} data-estado="${t.estado==='pago'?'pago':'recibo_emitido'}" data-confirmar-recibo>Confirmar emissão</button>`:''}
    ${t.estado!=='pago'?`<button class="dash-fat-btn" ${attrs(t)} data-estado="pago">Marcar como recebido</button>`:''}
  </div>`;
  const estadoRecibo = t => t.reciboEmitido ? 'Emissão confirmada'
    : t.estado==='enviado_contabilista' ? 'Pedido enviado · emissão por confirmar' : 'Emissão por confirmar';
  const painelFaturacao = (registos, webEntity, titulo = 'Faturas e recibos', mesAnual = '') => `<section class="rd-panel">
    <div class="rd-panel-head"><h2>${titulo}</h2></div>
    ${registos.length ? registos.map(t=>{
      const label = t.granularidade==='mensal' ? `${t.entidade.nome} · Avença · ${t.data.slice(0,7)}` : dataFmt(t.data);
      const linhas = mesAnual || t.granularidade==='mensal' ? [] : t.linhas;
      const pessoas = linhas.map(r=>`<li>${escape(r.patients?.full_name || 'Nome não disponível')} · ${escape(r.tipo_acto || 'Ato não identificado')}</li>`).join('');
      return `<div class="rd-task"><div><strong>${escape(label)} · ${eur(t.valor)}</strong>
        ${pessoas?`<ul class="rd-task-people">${pessoas}</ul>`:'<br>'}
        <span class="rd-badge ${t.reciboEmitido?'pago':''}">${estadoRecibo(t)}</span>
        ${webEntity?'':`<span class="rd-badge ${t.estado==='pago'?'pago':''}">${t.estado==='pago'?'Pagamento recebido':'Pagamento por confirmar'}</span>`}</div>
        ${webEntity ? (mesAnual
          ? `<button type="button" class="rd-clinic-link" data-rd-unified="billing" data-rd-unified-entity="${escape(webEntity.id)}" data-rd-unified-month="${mesAnual}" data-rd-unified-day="${escape(t.data)}" aria-controls="rd-year-inline" aria-expanded="false">PDF e email deste dia</button>`
          : `<button class="rd-clinic-link" data-rd-entidade="${escape(webEntity.id)}" data-rd-dia="${escape(t.data)}" data-rd-pendencias data-rd-abrir-faturacao>Abrir faturação do dia →</button>`)
          : acoes(t,!mesAnual)}</div>`;
    }).join(''):'<p class="rd-empty">Sem movimentos de faturação neste período.</p>'}
  </section>`;
  const metric = (label,val,note) => `<div class="rd-metric"><span>${label}</span><strong>${eur(val)}</strong><small>${note}</small></div>`;
  const estado = r => r.financial_status === 'honorarios_dispensados' ? 'Dispensa de honorários' : String(r.appt_status||'').toLowerCase()==='no_show' ? 'Falta' : contaParaTotal(r.appt_status,r.financial_status) ? 'Realizada' : 'Pendente';
  const tabelaDoentes = (regs, web = false) => `<div class="rd-table-wrap"><table><thead><tr><th>Doente</th><th>Ato</th><th>Estado</th><th class="rd-num">Honorários</th></tr></thead><tbody>${regs.map(r=>`<tr><td>${escape(r.patients?.full_name || 'Nome não disponível')}</td><td>${escape(r.tipo_acto || 'Ato não identificado')}</td><td><span class="rd-badge ${contaParaTotal(r.appt_status,r.financial_status)?'pago':''}">${estado(r)}</span></td><td class="rd-num">${web && r.web_preco_pendente ? '<span class="rd-badge">Por confirmar</span>' : eur(honorario(r))}${web && contaParaTotal(r.appt_status,r.financial_status) && r.valor_faturado == null && r.valor_manual == null && !r.web_preco_pendente ? '<br><small>Preço ao doente por confirmar</small>' : ''}</td></tr>`).join('')}</tbody></table></div>`;
  const c = rows.find(c => c.entidade.id === selecao.entidadeId);
  let body;
  let title = 'Resumo de rendimentos';
  let back = '';
  if (reconciliacao) {
    title = 'Reconciliação mensal';
    const monthKey = `${ano}-${String(mes).padStart(2,'0')}`;
    const currentKey = new Intl.DateTimeFormat('sv-SE',{
      timeZone:'Europe/Lisbon',year:'numeric',month:'2-digit',
    }).format(new Date());
    const podeConfirmar = monthKey < currentKey;
    const locais = new Map(rows.map(row=>[row.entidade.id,row]));
    for (const entidade of entidadesAtividade) {
      if (!locais.has(entidade.id)) locais.set(entidade.id,{entidade,regs:[],hon:0});
    }
    for (const entidade of entidades) {
      if (locais.has(entidade.id)) continue;
      if (entidade.tipo==='avenca' && entidade.clinic_id && rows.some(row=>row.entidade.clinic_id===entidade.clinic_id)) continue;
      locais.set(entidade.id,{entidade,regs:[],hon:0});
    }
    const groupHTML = [...locais.values()].sort((a,b)=>a.entidade.nome.localeCompare(b.entidade.nome,'pt-PT')).map(row=>{
      const registos = row.regs.filter(r=>r.data?.startsWith(monthKey) && contaParaTotal(r.appt_status,r.financial_status));
      const atos = registos.filter(r=>r.tipo_acto!=='Avença mensal');
      const avencas = registos.filter(r=>r.tipo_acto==='Avença mensal');
      const atividade = (row.atividade || []).filter(r=>r.data_inicio?.startsWith(monthKey));
      const movimentos = tsDaLinha(row).filter(t=>t.data?.startsWith(monthKey) && t.valor>0);
      const consultas = atos.filter(r=>eConsulta(r.tipo_acto,classificarAto(r.tipo_acto))).length;
      const outros = atos.length-consultas;
      const totalAtos = atos.reduce((sum,r)=>sum+honorario(r),0);
      const totalAvencas = avencas.reduce((sum,r)=>sum+honorario(r),0);
      const totalAtividade = atividade.reduce((sum,r)=>sum+valorAtividade(r),0);
      const porDia = new Map();
      for (const r of atos) {
        if (!porDia.has(r.data)) porDia.set(r.data,[]);
        porDia.get(r.data).push(r);
      }
      const dias = [...porDia].sort(([a],[b])=>b.localeCompare(a)).map(([dia,linhas])=>`<li>
        <button type="button" class="rd-clinic-link" data-rd-entidade="${escape(row.entidade.id)}" data-rd-dia="${escape(dia)}" data-rd-reconciliacao-dia>${dataFmt(dia)} →</button>
        <span>${linhas.length} atos · ${eur(linhas.reduce((sum,r)=>sum+honorario(r),0))}</span></li>`).join('');
      return `<section class="rd-panel"><div class="rd-panel-head"><div><h2>${escape(row.entidade.nome)}</h2>
        <small>${atos.length ? `${consultas} ${consultas===1?'consulta':'consultas'} · ${outros} ${outros===1?'outro ato':'outros atos'} · ${eur(totalAtos)}` : atividade.length ? 'Registos de atividade' : 'Sem consultas ou atos registados'}
        ${avencas.length ? ` · Avenças ${eur(totalAvencas)}` : ''}
        ${atividade.length ? ` · Atividade externa ${eur(totalAtividade)}` : ''}</small></div>
        <strong>${eur(totalAtos+totalAvencas+totalAtividade)}</strong></div>
        ${dias ? `<details class="rd-reconciliation-days"><summary>Dias de consulta</summary><ul>${dias}</ul></details>` : ''}
        ${atividade.map(item=>`<div class="rd-task"><div><strong>${dataFmt(item.data_inicio)} · ${escape(item.descricao || 'Atividade registada')} · ${eur(valorAtividade(item))}</strong>
          <br><small>${item.financial_status==='pago'?'Recebido':item.financial_status==='honorarios_dispensados'?'Dispensa de honorários':'Pagamento por confirmar'}</small></div>
          ${podeConfirmar && valorAtividade(item)>0 && item.financial_status!=='pago' ? `<button type="button" class="btnPresEstado2" data-pid="${escape(item.id)}" data-fs="${escape(item.financial_status || 'normal')}">Marcar como recebido</button>` : ''}</div>`).join('')}
        ${movimentos.map(task=>{
          const item = task.granularidade==='mensal' ? `${task.entidade.nome} · Avença mensal` : dataFmt(task.data);
          const subject = `Conferência de honorários · ${row.entidade.nome} · ${periodoLabel}`;
          const mensagem = `Olá,\r\n\r\nPodes conferir este valor?\r\n\r\nEntidade: ${row.entidade.nome}\r\nMovimento: ${item}\r\nValor registado: ${eur(task.valor)}\r\n\r\nObrigado,\r\nJoão Morais`;
          const url = emailURL(ACCOUNTANT,subject,mensagem);
          return `<div class="rd-task"><div><strong>${escape(item)} · ${eur(task.valor)}</strong><br><span class="rd-muted">${task.estado==='pago'?'Recebido':'Pagamento por confirmar'}</span></div>
            <div class="rd-actions">${podeConfirmar && task.estado!=='pago'?`<button class="dash-fat-btn rd-primary" ${attrs(task)} data-estado="pago">Marcar como recebido</button>`:''}
            <a class="rd-email" href="${escape(url)}">Abrir email à contabilista</a></div></div>`;
        }).join('')}
      </section>`;
    }).join('');
    body = (podeConfirmar ? '' : '<p class="rd-note">Podes confirmar os recebimentos a partir do dia 1 do mês seguinte.</p>')
      + (groupHTML || '<p class="rd-note">Sem entidades disponíveis neste mês.</p>');
  } else if (!c) {
    const total=rows.reduce((s,c)=>s+c.hon,0);
    const fixas=rows.reduce((s,c)=>s+c.regs.filter(r=>r.tipo_acto==='Avença mensal').reduce((n,r)=>n+honorario(r),0),0);
    const presencasTotal = presencas
      .filter(presenca => presenca.financial_status !== 'honorarios_dispensados')
      .reduce((sum,presenca) => sum + Number(presenca.valor_calculado || 0),0);
    const fecho = fechoAnterior ? renderFechoAnterior({rows,fecho:fechoAnterior,eur,escape,honorario,valorAtividade,attrs,contaParaTotal,emailURL,accountant:ACCOUNTANT}) : null;
    const income=`<section class="rd-income-summary" aria-label="Composição dos honorários">${fecho?`<h2 class="rd-close-income-title">Rendimentos · ${escape(periodoLabel)}</h2>`:""}
      <div class="rd-income-total"><span>Honorários registados</span><strong>${eur(total)}</strong></div>
      <dl>
        <div><dt>Atos clínicos</dt><dd>${eur(total-fixas)}</dd></div>
        <div><dt>Avenças</dt><dd>${eur(fixas)}</dd></div>
        <div><dt>Estágios, diárias e módulos</dt><dd>${eur(presencasTotal)}</dd><small>Registados à parte</small></div>
      </dl>
    </section>`;
    body = fecho ? `<div class="rd-overview-split">${income}${fecho.summary}</div>${fecho.table}` : income+`<section class="rd-panel"><div class="rd-panel-head"><h2>Clínicas e entidades</h2></div><div class="rd-table-wrap"><table><thead><tr><th>Clínica / entidade</th><th>Modelo</th><th class="rd-num">Honorários</th><th>Recebimento</th></tr></thead><tbody>${rows.length?rows.map(row=>{const estado=estadoRecebimento(row);return `<tr><td><button class="rd-clinic-link" data-rd-entidade="${escape(row.entidade.id)}">${escape(row.entidade.nome)} →</button></td><td>${modelo(row)}</td><td class="rd-num">${eur(row.hon+(row.honAtividade||0))}</td><td>${estado.pendencias?`<button type="button" class="rd-badge rd-pending-link" data-rd-entidade="${escape(row.entidade.id)}" data-rd-pendencias aria-label="${estado.text} · ${escape(row.entidade.nome)}">${estado.text} →</button>`:`<span class="rd-badge ${estado.pago?'pago':''}">${estado.text}</span>`}</td></tr>`;}).join(''):'<tr><td colspan="4">Sem entidades neste período.</td></tr>'}</tbody></table></div></section>`;
  } else {
    title=c.entidade.nome;
    const dia=selecao.dia;
    const pendencias = selecao.pendencias;
    if (pendencias && !dia) title += ' · Pendências em aberto';
    back=`<button data-rd-entidade="${dia?escape(c.entidade.id):''}" ${dia && pendencias?'data-rd-pendencias':''}>← ${dia?(pendencias?'Pendências em aberto':anoAnalise?'Atividade por mês':'Dias de consulta'):'Voltar ao Dashboard'}</button>`;
    const acts=c.regs.filter(r=>r.tipo_acto!=='Avença mensal');
    const dates = [...c.regs.map(r=>r.data), ...(c.atividade || []).map(r=>r.data_inicio)];
    const months = [...new Set([`${ano}-${String(mes).padStart(2,'0')}`, ...dates.filter(Boolean).map(date=>date.slice(0,7))])].sort().reverse();
    const documentoMensal = `<section class="rd-panel"><div class="rd-panel-head"><h2>Resumo mensal · ${escape(c.entidade.nome)}</h2>
      <div class="rd-actions">${months.map(m=>`<button class="rd-recibo-mensal rd-primary" data-entidade="${escape(c.entidade.id)}" data-mes="${escape(m)}">PDF mensal · ${escape(m)}</button>`).join('')}</div>
    </div></section>`;
    const web = usaFaturacaoWeb(c);
    const clinicaFaturacaoDia = web ? "joao-morais-web" : faturacaoWeb && c.entidade.nome === "Athletix" ? "athletix" : "";
    const atividade = pendencias ? atividadesPendentes(c) : c.atividade || [];
    const renderAtividade = atividade => atividade.length ? `<section class="rd-panel"><div class="rd-panel-head"><h2>Atividade registada</h2></div>
      <div class="rd-table-wrap"><table><thead><tr><th>Data</th><th>Descrição</th><th class="rd-num">Honorários</th><th>Recibo e pagamento</th></tr></thead>
      <tbody>${atividade.map(item=>{
        const state = item.financial_status || 'normal';
        const pago = state === 'pago';
        return `<tr><td>${dataFmt(item.data_inicio)}${item.data_fim && item.data_fim!==item.data_inicio ? ' – '+dataFmt(item.data_fim) : ''}</td>
          <td>${escape(item.descricao || '—')}</td><td class="rd-num">${eur(valorAtividade(item))}</td>
          <td>${state==='honorarios_dispensados' ? 'Dispensa de honorários' : `<span class="rd-badge ${state==='recibo_enviado'?'pago':''}">${state==='recibo_enviado'?'Recibo enviado':pago?'Envio de recibo sem registo separado':'Envio de recibo por confirmar'}</span>
            <span class="rd-badge ${pago?'pago':''}">${pago?'Pagamento recebido':'Pagamento por confirmar'}</span>
            ${item.faturacao_emitida_at ? '<span class="rd-badge pago">Emissão confirmada</span>' : item.faturacao_pedido_enviado_at ? '<span class="rd-badge">Pedido enviado · emissão por confirmar</span>' : ''}
            <div class="rd-actions">${state==='normal'?`<button class="btnPresEstado" data-pid="${escape(item.id)}" data-fs="normal">Confirmar envio do recibo</button>`:''}
            ${pago?'':`<button class="btnPresEstado2" data-pid="${escape(item.id)}" data-fs="${escape(state)}">Marcar como recebido</button>`}</div>`}</td></tr>`;
      }).join('')}</tbody></table></div></section>` : '';
    const atividadeHTML = renderAtividade(atividade);
    if (dia) {
      title += ' · ' + dataFmt(dia);
      const regs=acts.filter(r=>r.data===dia),ts=tsDaLinha(c).filter(t=>t.data===dia&&t.granularidade!=='mensal');
      const tarefaEnvio = clinicaFaturacaoDia === 'athletix'
        ? ts.find(t => t.entidade.id === c.entidade.id && t.granularidade === 'dia')
        : null;
      const envioDia = tarefaEnvio?.enviadoEm || tarefaEnvio?.estado === 'enviado_contabilista'
        ? '<span class="rd-badge pago">✓ Pedido de faturação enviado</span>'
        : tarefaEnvio?.estado === 'por_enviar'
          ? `<button type="button" class="dash-fat-btn" ${attrs(tarefaEnvio)} data-estado="enviado_contabilista">Marcar email como enviado</button>`
          : '';
      body = `<div class="rd-metrics">${metric(clinicaFaturacaoDia ? 'Honorários registados' : 'Honorários do dia',regs.reduce((sum,r)=>sum+honorario(r),0),`${regs.length} registo(s)`)}</div>
        ${clinicaFaturacaoDia ? `<section class="rd-panel"><div class="rd-panel-head"><h2>Faturação deste dia</h2>${envioDia}</div>
          <div class="rd-detail" data-rd-faturacao-dia="${escape(dia)}" data-clinica-faturacao="${escape(clinicaFaturacaoDia)}">A carregar as consultas…</div></section>`
        : `<section class="rd-panel"><div class="rd-panel-head"><h2>Doentes deste dia</h2></div>
          ${regs.length?tabelaDoentes(regs):'<div class="rd-empty">Sem consultas neste dia.</div>'}</section>${painelFaturacao(ts)}${documentoMensal}`}`;

    } else if (anoAnalise && !pendencias) {
      body = renderAnoClinica({row:c,ano:anoAnalise,mesEscolhido:selecao.anoMes?.ano===anoAnalise ? selecao.anoMes?.mes : undefined,eur,escape,honorario,valorAtividade,contaParaTotal,classificarAto,consultasAgenda:agendaClinica,estadoAgenda,acessoAdministrativo:faturacaoWeb,faturacaoDiaria:Boolean(clinicaFaturacaoDia),
        administracaoDoMes:chave=>{
          const doMes = tsDaLinha(c).filter(t=>t.data?.startsWith(chave+'-'));
          const externas = (c.atividade || []).filter(item=>item.data_inicio?.startsWith(chave+'-'));
          const porDia = new Map();
          const fixos = [];
          for (const tarefa of doMes) {
            const fixa = tarefa.granularidade==='mensal';
            const circuitoDiario = clinicaFaturacaoDia && !fixa;
            const labels = [];
            if (tarefa.enviadoEm || tarefa.estado==='enviado_contabilista') labels.push('Pedido enviado');
            if (tarefa.reciboEmitido) labels.push('Emissão confirmada');
            const emAtraso = clinicaFaturacaoDia!=='joao-morais-web' && emissaoMensalEmAtraso([tarefa]);
            if (tarefa.estado==='pago' && (!circuitoDiario || clinicaFaturacaoDia==='athletix')) labels.push('Recebido');
            const recebimentoAthletix = clinicaFaturacaoDia==='athletix' && tarefa.granularidade==='dia' && Boolean(tarefa.enviadoEm || tarefa.reciboEmitido || tarefa.estado==='enviado_contabilista') && tarefa.estado!=='pago'
              ? `<button type="button" class="dash-fat-btn" ${attrs(tarefa)} data-estado="pago">Marcar como recebido</button>` : '';
            if (circuitoDiario && !labels.length && !emAtraso && !recebimentoAthletix) continue;
            const html = `<div class="rd-year-movement">
              ${fixa ? `<strong>${escape(tarefa.entidade.nome)} · ${eur(tarefa.valor)}</strong>` : ''}
              ${emAtraso ? '<span class="rd-badge rd-emissao-atraso">Em atraso</span>' : ''}
              ${labels.length ? `<div>${labels.map(label=>`<span class="rd-badge pago">${label}</span>`).join(' ')}</div>` : ''}
              ${circuitoDiario ? `<div class="rd-actions">${recebimentoAthletix}</div>` : acoes(tarefa,false)}
            </div>`;
            if (fixa) fixos.push(html);
            else porDia.set(tarefa.data,(porDia.get(tarefa.data) || '') + html);
          }
          return {
            fixos:fixos.join(''),porDia,externas:renderAtividade(externas),
          };
        }});
    } else if (pendencias) {
      const tasks = tarefasPendentes(c);
      body = ((tasks.length ? painelFaturacao(tasks,web ? c.entidade : null) : '') + atividadeHTML
        || '<p class="rd-empty">Sem pendências em aberto neste período.</p>') + documentoMensal;
    } else {
      const days=[...new Set([...acts.map(r=>r.data),...consultasAgenda.map(consulta=>consulta.data)].filter(Boolean))].sort().reverse();
      const avencas=c.regs.filter(r=>r.tipo_acto==='Avença mensal');
      body=`<div class="rd-metrics">${metric('Honorários do período',c.hon+(c.honAtividade||0),'Valores registados')}${metric('Recebido confirmado',recebido(c)+(c.atividade||[]).filter(item=>item.financial_status==='pago').reduce((total,item)=>total+valorAtividade(item),0),'Controlo de faturação')}</div>${web || (c.atividade && !c.regs.length) ? '' : painelFaturacao(tsDaLinha(c))}${atividadeHTML}${documentoMensal}${days.length?`<section class="rd-panel"><div class="rd-panel-head"><h2>Dias de consulta</h2><small>${web?'Escolhe um dia para consultar as faturas e os recibos':'Escolhe um dia para abrir a listagem dos doentes'}</small></div><div class="rd-table-wrap"><table><thead><tr><th>Dia</th><th>Realizadas</th><th>Faltas</th><th>Dispensas</th><th class="rd-num">Honorários</th></tr></thead><tbody>${days.map(d=>{const regs=acts.filter(r=>r.data===d);const agenda=consultasAgenda.filter(consulta=>consulta.data===d && !regs.some(r=>r.appointment_id===consulta.id));return `<tr><td><button class="rd-clinic-link" data-rd-entidade="${escape(c.entidade.id)}" data-rd-dia="${escape(d)}">${dataFmt(d)} →</button></td><td>${regs.filter(r=>contaParaTotal(r.appt_status,r.financial_status)).length+agenda.filter(consulta=>!consulta.dispensada).length}</td><td>${regs.filter(r=>estado(r)==='Falta').length}</td><td>${regs.filter(r=>estado(r)==='Dispensa de honorários').length+agenda.filter(consulta=>consulta.dispensada).length}</td><td class="rd-num">${eur(regs.reduce((s,r)=>s+honorario(r),0))}</td></tr>`;}).join('')}</tbody></table></div></section>`:c.entidade.tipo!=='avenca'&&!c.atividade?'<section class="rd-panel"><div class="rd-empty">Sem consultas neste período.</div></section>':''}${avencas.length||c.entidade.tipo==='avenca'?`<section class="rd-panel"><div class="rd-panel-head"><h2>Avenças e componentes fixas</h2></div>${avencas.length?avencas.map(r=>`<div class="rd-task"><div><strong>${escape(String(r.data).slice(0,7))}</strong> · ${eur(honorario(r))}</div></div>`).join(''):'<div class="rd-empty">Sem registo de avença neste período.</div>'}</section>`:''}`;
    }
  }
  return dashboardStyles()+`<div class="rd-dashboard${!c && !reconciliacao && fechoAnterior?" rd-dashboard-close":""}"><div class="rd-actions">${back}</div><div class="rd-header"><div><h1>${escape(title)}</h1><div class="rd-muted">${escape(periodoLabel)}</div></div><div class="rd-period">${periodoHTML}</div></div>${body}<p class="rd-footer">Valores dos registos carregados do GC. O PDF não confirma envio nem pagamento.</p></div>`;
}

/* Documento de apoio ao recibo, não emite um recibo fiscal. Os valores
   são honorários persistidos, sem recalcular preços históricos. */
export function buildReciboMensalHTML({ entidade, registos, mes, eur, escape, contaParaTotal, presencas = [], nomeAvença = r => r.entidades_financeiras?.nome }) {
  const clinicos = registos.filter(r=>r.tipo_acto!=='Avença mensal');
  const realizados = clinicos.filter(r=>contaParaTotal(r.appt_status,r.financial_status));
  const dispensas = clinicos.filter(r=>r.financial_status==='honorarios_dispensados'&&String(r.appt_status||'').toLowerCase()==='done');
  const linhas = [...new Map([...realizados,...dispensas].map(r=>[r.id,r])).values()].sort((a,b)=>a.data.localeCompare(b.data));
  const valor = r => r.financial_status === 'honorarios_dispensados' ? 0 : Number(r.valor || 0);
  const porDia = new Map();
  for (const linha of linhas) {
    if (!porDia.has(linha.data)) porDia.set(linha.data,[]);
    porDia.get(linha.data).push(linha);
  }
  const data = iso => escape(new Date(iso+'T00:00:00').toLocaleDateString('pt-PT'));
  const porDiaHTML = [...porDia].map(([dia,atos])=>`
    <tr class="dia"><th colspan="3" scope="rowgroup">${data(dia)}</th><td class="num">Subtotal do dia: ${eur(atos.reduce((sum,r)=>sum+valor(r),0))}</td></tr>
    ${atos.map(r=>`<tr><td>${escape(r.patients?.full_name||'Nome não disponível')}</td><td>${escape(r.tipo_acto||'Ato não identificado')}</td><td>${r.financial_status==='honorarios_dispensados'?'Dispensa de honorários':'Realizado'}</td><td class="num">${eur(valor(r))}</td></tr>`).join('')}`).join('');
  const avencas = registos.filter(r=>r.tipo_acto==='Avença mensal' && contaParaTotal(r.appt_status,r.financial_status));
  const atividade = presencas.filter(r=>r.financial_status!=='honorarios_dispensados');
  const totalAtos = linhas.reduce((sum,r)=>sum+valor(r),0);
  const totalAvencas = avencas.reduce((sum,r)=>sum+valor(r),0);
  const totalAtividade = atividade.reduce((sum,r)=>sum+Number(r.valor_calculado||0),0);
  const tituloAvencas = avencas.every(r=>/dire[cç][cç]?[aã]o cl[ií]nica/i.test(nomeAvença(r) || '')) ? 'Direção Clínica' : 'Avenças';
  return `<!doctype html><html lang="pt-PT"><head><meta charset="utf-8"><title>Resumo mensal - ${escape(entidade.nome)} - ${escape(mes)}</title><style>body{font:12px/1.5 Arial,sans-serif;color:#132d4b;margin:30px}h1{font-size:21px;margin:0}h2{font-size:15px;margin-top:24px}.sub{color:#617185}table{width:100%;border-collapse:collapse}th,td{padding:9px 7px;border-bottom:1px solid #dce4ed;text-align:left;overflow-wrap:anywhere}th{background:#f3f5f8;font-size:11px}.num{text-align:right;white-space:nowrap}.total{font-size:20px;text-align:right;font-weight:bold;margin-top:20px}.printbar{margin-bottom:25px}button{padding:9px 15px}tr{break-inside:avoid}.dia{break-after:avoid}.dia td{font-weight:bold}thead{display:table-header-group}@media print{.printbar{display:none}body{margin:0}@page{size:A4;margin:16mm}}</style></head><body><div class="printbar"><button onclick="window.print()">Imprimir / Guardar como PDF</button></div><h1>${escape(entidade.nome)} · Resumo mensal</h1><p class="sub">${escape(mes)} · Dr. João Morais</p>
  ${linhas.length ? `<h2>Consultas e atos</h2><table><thead><tr><th>Doente</th><th>Ato registado</th><th>Situação</th><th class="num">Honorários</th></tr></thead><tbody>${porDiaHTML}</tbody></table>
  <p class="num"><strong>Total de consultas e atos: ${eur(totalAtos)}</strong></p>` : ''}
  ${avencas.length ? `<h2>${tituloAvencas}</h2><table><thead><tr><th>Descrição</th><th class="num">Honorários</th></tr></thead><tbody>
  ${avencas.map(r=>`<tr><td>${escape(nomeAvença(r) || 'Avença mensal')}</td><td class="num">${eur(valor(r))}</td></tr>`).join('')}</tbody></table>
  <p class="num"><strong>Total de avenças: ${eur(totalAvencas)}</strong></p>` : ''}
  ${atividade.length ? `<h2>Atividade registada</h2><table><thead><tr><th>Data</th><th>Descrição</th><th class="num">Honorários</th></tr></thead><tbody>
  ${atividade.map(r=>`<tr><td>${data(r.data_inicio)}${r.data_fim && r.data_fim!==r.data_inicio ? ' – '+data(r.data_fim) : ''}</td><td>${escape(r.descricao || 'Dia registado')}</td><td class="num">${eur(Number(r.valor_calculado||0))}</td></tr>`).join('')}</tbody></table>
  <p class="num"><strong>Total da atividade: ${eur(totalAtividade)}</strong></p>` : ''}
  ${linhas.length || avencas.length || atividade.length ? '' : '<p>Sem atividade registada neste mês.</p>'}
  <div class="total">Total do mês: ${eur(totalAtos+totalAvencas+totalAtividade)}</div><p class="sub">Dispensas de honorários discriminadas a 0 €. Faltas e atos pendentes excluídos. Documento de apoio à emissão do recibo.</p></body></html>`;
}

function dashboardStyles(){ return `<style>
.rd-dashboard:has(.rd-year-chart){font-family:Outfit,system-ui,sans-serif}
.rd-year-chart button{font-family:inherit}
.rd-year-summary h2{margin:0;text-transform:capitalize}
.rd-year-types{min-width:0}
.rd-year-type-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,155px),1fr));gap:5px 12px;margin:6px 0}
.rd-year-type-grid .rd-year-type-link{display:flex;justify-content:space-between;gap:8px;padding:5px 8px;background:#f1f5f9;border-radius:6px}
.rd-dashboard .rd-year-type-link{border:1px solid transparent;text-align:left;background:#f1f5f9}
.rd-dashboard .rd-year-type-link:hover{border-color:#83a8ce;background:#e8f2fb}
.rd-year-inline{min-width:0;background:#fff;border:1px solid #dce4ed;border-radius:8px;margin-top:8px;padding:8px;overflow-wrap:anywhere}
.rd-year-inline>button:first-child{display:block;margin-inline-start:auto}
.rd-year-inline h2{margin:0 0 8px;font-size:15px}
.rd-year-inline .rd-table-wrap{overflow:auto}
.rd-year-admin{background:#f1f5f9;border:1px solid #dce4ed;border-radius:8px;padding:10px 12px;margin-bottom:12px}
.rd-year-admin>header{margin-bottom:8px}
.rd-year-admin .rd-year-month-values{justify-content:flex-start;gap:6px 24px}
.rd-year-notice{margin:6px 0 0;color:#526780;font-size:12px}
.rd-year-summary>.rd-year-notice{margin-inline:18px}
.rd-year-documents,.rd-year-month-bar{display:flex;align-items:center;gap:8px 14px;flex-wrap:wrap}
.rd-year-month-bar{justify-content:space-between;margin-bottom:8px}
.rd-year-documents .rd-unified-actions{display:flex;flex-wrap:wrap;gap:8px}
.rd-year-documents{gap:8px}
.rd-year-admin>header{justify-content:flex-start}
@container (min-width: 62rem){
  .rd-year-admin>header{display:grid;grid-template-columns:minmax(16rem,2fr) minmax(0,3fr)}
}
.rd-year-month-bar:has([data-rd-monthly-confirmations]){padding-bottom:10px;border-bottom:1px solid #dcded6}
[data-rd-monthly-confirmations]{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px 16px}
[data-rd-monthly-confirmations] .rd-actions{margin-inline-start:auto;align-items:center}
[data-rd-monthly-feedback]:empty{display:none}
[data-rd-monthly-feedback] p{margin:4px 0}
[data-rd-monthly-confirmations] button:disabled{cursor:default}
.rd-dashboard .rd-year-documents button:is([data-unified-pdf],[data-rd-unified="activity"]){background:transparent;border-color:transparent;color:var(--clinic-blue);text-decoration:underline;text-underline-offset:3px}
.rd-dashboard .rd-year-documents button:is([data-unified-pdf],[data-rd-unified="activity"]):not(:disabled):hover,
.rd-dashboard .rd-year-documents button[aria-expanded=true]{background:#eaf1f8;border-color:#7893ad;text-decoration:none}
[data-rd-monthly-confirmations] .rd-monthly-email{display:inline-flex;align-items:center;padding:7px 10px;border:1px solid var(--clinic-blue);border-radius:7px;background:var(--clinic-blue);color:white;text-decoration:none}
[data-rd-monthly-confirmations] .rd-monthly-email:hover{background:var(--clinic-blue-dark);border-color:var(--clinic-blue-dark)}
[data-rd-monthly-confirmations] .rd-monthly-email:focus-visible{outline:2px solid var(--clinic-blue-dark);outline-offset:2px}
.rd-year-admin [data-unified-message]:empty{display:none}
.rd-year-admin{--navy:var(--clinic-blue)}
.rd-year-month-bar:has([data-rd-daily-confirmations]){padding-bottom:10px;border-bottom:1px solid #dcded6}
[data-rd-daily-confirmations] .gc-fat-day-controls{justify-content:flex-end}
[data-rd-daily-confirmations] .gc-fat-day-state{margin-right:8px}
[data-rd-daily-picker] select{font:inherit;color:inherit;padding:5px 8px;border:1px solid #cbd5e1;border-radius:6px;background:white}
.rd-year-days,.rd-year-daily{margin-top:12px}
.rd-year-movement,.rd-year-day-heading{display:flex;align-items:center;gap:6px 12px;flex-wrap:wrap}
.rd-year-movement .rd-actions{margin-inline-start:auto}
.rd-year-month .rd-year-days li{display:flex;justify-content:space-between;gap:4px 12px;padding-block:6px}
.rd-year-day-movements{min-width:0}
.rd-year-admin>[data-rd-monthly-feedback]+.rd-year-movement{margin-top:8px}

.rd-year-admin:has(.rd-year-daily-layout){container-type:inline-size}
.rd-year-daily-layout{display:grid;gap:14px;align-items:start}
.rd-year-daily-list,.rd-year-daily,.rd-year-side{min-width:0}
.rd-year-side:not(:has(.rd-year-daily[data-review-open],.rd-year-daily [data-status]:not(:empty),.rd-year-inline:not([hidden]))){display:none}
.rd-year-side:has(.rd-year-inline:not([hidden])) .rd-year-daily{display:none}
.rd-year-side .rd-year-inline{margin-top:12px;padding:12px}
.rd-year-daily{padding:12px;background:#fff;border:1px solid #d5dfeb;border-radius:8px}
.rd-year-daily .rd-unified-daypick{margin-block:8px}
.rd-year-daily label{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.rd-year-daily select{font:inherit;color:inherit;padding:5px 8px;border:1px solid #cbd5e1;border-radius:6px;background:#fff}
.rd-year-daily-list li:has([data-rd-unified="billing"][aria-pressed="true"],[data-rd-unified="activity"][aria-expanded="true"]){background:#eaf1f8;border-radius:6px}
.rd-year-daily-list .rd-year-days li{padding-inline:6px}
@container (min-width: 62rem){
  .rd-year-daily-layout:has(.rd-year-inline:not([hidden])){grid-template-columns:minmax(0,1.3fr) minmax(24rem,1fr)}
  .rd-year-daily-layout.rd-year-has-daily:has(.rd-year-daily[data-review-open],.rd-year-daily [data-status]:not(:empty)){grid-template-columns:minmax(18rem,1fr) minmax(0,2fr)}
}
.rd-reconciliation-days{margin:10px 18px}
.rd-reconciliation-days summary{cursor:pointer;color:#123858;font-weight:600}
.rd-reconciliation-days ul{list-style:none;padding:0}
.rd-reconciliation-days li{display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-top:1px solid #eef2f6}
.rd-year-chart{display:flex;flex-direction:column}
.rd-year-chart-scroll{overflow-x:auto;padding:8px 18px 14px}
.rd-year-bars{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:4px;min-width:450px}
.rd-dashboard .rd-year-bar{display:grid;gap:6px;justify-items:center;min-width:0;padding:4px;border:0;background:transparent;text-transform:capitalize}
.rd-dashboard .rd-year-bar[aria-pressed=true]{background:#e8f2fb;color:#123858;font-weight:700}
.rd-year-bar-track{display:flex;align-items:end;justify-content:center;width:100%;height:82px;border-bottom:1px solid #d5dee9;background:repeating-linear-gradient(to top,transparent 0,transparent calc(25% - 1px),#edf1f5 calc(25% - 1px),#edf1f5 25%)}
.rd-year-bar-track span{height:var(--height);width:55%;background:#83a8ce;border-radius:4px 4px 0 0}
.rd-year-bar[aria-pressed=true] .rd-year-bar-track span{background:#1768b1}
.rd-year-bar[aria-current=date]>span:last-child{text-decoration:underline;text-underline-offset:3px}
.rd-year-chart [hidden]{display:none}
.rd-year-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,104px),1fr));gap:8px;margin:12px 18px 4px}
.rd-year-cards>div,.rd-year-cards>.rd-year-type-link{display:grid;align-content:start;gap:3px;background:#f1f5f9;border-radius:8px;padding:7px 10px}
.rd-year-cards small{display:block;color:#526780;text-transform:capitalize}
.rd-year-cards strong{font-size:clamp(15px,2vw,20px)}
.rd-year-month{padding:14px 18px;border-top:1px solid #dce4ed}
.rd-year-month header,.rd-year-month-values,.rd-year-month li{display:flex;justify-content:space-between;align-items:center;gap:8px 18px;flex-wrap:wrap}
.rd-year-month h3{margin:0;text-transform:capitalize}
.rd-year-month-values span{display:grid;gap:3px}
.rd-year-month ul{list-style:none;padding:0;margin:6px 0 0}
.rd-year-month li{padding:7px 0;border-top:1px solid #eef2f6}
/* A página da clínica distingue análise, faturação e exceções sem colorir cada categoria. */
.rd-year-chart{--clinic-neutral:#f7f7f4;--clinic-line:#dddeda;--clinic-ink:#132d4b;--clinic-blue:#123858;--clinic-blue-dark:#0f2d52;color:var(--clinic-ink)}
.rd-dashboard .rd-year-chart .rd-year-type-link,.rd-year-cards>div{background:var(--clinic-neutral);border:1px solid var(--clinic-line);color:var(--clinic-ink)}
.rd-dashboard .rd-year-chart .rd-year-type-link:hover{background:#edf2f6;border-color:#7e96b0}
.rd-year-chart .rd-year-cards small{color:#526780;text-transform:none}
.rd-year-chart .rd-year-cards>.rd-year-fees{background:#edf3f9;border-color:#c6d6e5;color:var(--clinic-blue-dark)}
.rd-year-chart .rd-year-cards>.rd-year-exception{background:#fff5e3;border-color:#e0c89d;color:#6c4a19}
.rd-year-chart .rd-year-exception small{color:inherit}
.rd-year-chart .rd-year-admin{background:#fbfaf7;border:1px solid #dcded6;border-inline-start:3px solid #7893ad;padding:12px 14px}
.rd-year-chart .rd-year-admin>header{margin-bottom:10px}
.rd-year-chart .rd-year-admin>header h3,.rd-year-chart .rd-year-month-values span:last-child strong{color:var(--clinic-blue-dark)}
.rd-year-chart .rd-year-admin .rd-primary,.rd-year-chart .rd-year-admin .gc-btn-primary{background:var(--clinic-blue);border-color:var(--clinic-blue);color:white}
.rd-year-chart .rd-year-admin .rd-primary:hover,.rd-year-chart .rd-year-admin .gc-btn-primary:hover{background:var(--clinic-blue-dark);border-color:var(--clinic-blue-dark)}
.rd-year-chart .rd-year-admin .rd-clinic-link{color:var(--clinic-blue-dark)}
.rd-year-chart .rd-year-admin .dash-fat-btn,.rd-year-chart [data-unified-pdf]{color:var(--clinic-ink);border-color:#cbd5e1}
.rd-year-chart .rd-year-admin .dash-fat-btn:hover,.rd-year-chart [data-unified-pdf]:hover{background:#eef3f8;border-color:#7e96b0}
.rd-year-chart .rd-year-days li{border-color:#e6e5de}
.rd-year-chart .rd-year-month h3{text-transform:none}
.rd-dashboard .rd-year-chart .rd-year-bar[aria-pressed=true]{background:#eaf1f8;color:var(--clinic-blue-dark)}
.rd-year-chart .rd-year-bar-track span{background:#adbaca}
.rd-year-chart .rd-year-bar[aria-pressed=true] .rd-year-bar-track span{background:var(--clinic-blue)}
.rd-dashboard .rd-year-chart button:focus-visible{outline:2px solid var(--clinic-blue-dark);outline-offset:2px}

.rd-dashboard button.rd-pending-link{border:0;cursor:pointer;text-decoration:underline}
.rd-dashboard .rd-task-people{margin:5px 0;padding-left:18px}

.rd-email{display:inline-flex;align-items:center;color:#123858;font-weight:650;padding:7px 10px}
.rd-income-summary{display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,1.7fr);align-items:end;gap:14px 28px;background:#123858;color:#fff;border-radius:16px;padding:20px 24px;margin-bottom:16px}
.rd-income-total span,.rd-income-total strong{display:block}
.rd-income-total strong{font-size:clamp(34px,5vw,58px);line-height:1.04;letter-spacing:-.05em}
.rd-income-summary dl{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:0}
.rd-income-summary dl div{border-inline-start:2px solid #88b8ea;padding-inline-start:10px}
.rd-income-summary dt,.rd-income-summary small{color:#d9e8f7}
.rd-income-summary dd{margin:0;font-size:clamp(16px,2.4vw,25px);font-weight:720}
.rd-payment-metrics.rd-metrics{grid-template-columns:repeat(2,minmax(0,1fr))}
.rd-overview-split{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:14px;margin-bottom:16px;align-items:stretch}
.rd-overview-split .rd-income-summary{margin:0;grid-template-columns:1fr;gap:12px;padding:16px}
.rd-close-summary{border:1px solid #e6d9c4;background:#fffaf0;border-radius:16px;padding:16px;color:#243b53}
.rd-close-summary h2{margin:0 0 12px;font-size:16px}
.rd-close-counts{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-bottom:10px}
.rd-close-counts div{border-inline-start:2px solid #d5b987;padding-inline-start:10px}
.rd-close-counts small,.rd-close-counts strong{display:block}.rd-close-counts strong{font-size:24px}
.rd-close-table th.rd-close-income-head{background:#e8f1fb}.rd-close-table th.rd-close-admin-head{background:#fff4e3}
.rd-close-border{border-inline-start:2px solid #e4d7c3}
.rd-close-table td{vertical-align:top}
.rd-close-state{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:600;white-space:normal}
.rd-faturacao-estados{display:flex;align-items:center;flex-wrap:wrap;gap:6px 12px}
.rd-close-state-icon{display:inline-grid;place-items:center;flex:0 0 18px;width:18px;height:18px;border-radius:50%;font-size:14px;line-height:1}
.rd-close-ok .rd-close-state-icon{background:#e2f5e8;color:#177047}
.rd-close-pending .rd-close-state-icon{background:#fff0d1;color:#9b6208}
.rd-close-neutral .rd-close-state-icon{background:#eaf0f6;color:#657589}

.rd-dashboard .rd-emissao-atraso,.rd-dashboard .rd-close-late{color:#a52a21;font-weight:650}.rd-dashboard .rd-close-late .rd-close-state-icon{background:#fce7e3;color:#a52a21}
.rd-close-ok{color:#087044}.rd-close-pending{color:#9a5d00}.rd-close-neutral{color:#64748b}
.rd-close-menu{min-width:110px}.rd-close-menu summary{cursor:pointer;list-style:none;padding:6px;border:1px solid #dbe5ef;border-radius:7px;background:#fff;font-size:12px}
.rd-close-menu summary::-webkit-details-marker{display:none}
.rd-close-options{background:#f8fafc;border:1px solid #dbe5ef;border-radius:8px;padding:8px;margin-top:5px;max-height:300px;overflow:auto;min-width:175px}
.rd-close-item{display:flex;flex-direction:column;align-items:flex-start;gap:5px;padding:8px 0;border-bottom:1px solid #e2e8f0}.rd-close-item:last-child{border-bottom:0}
.rd-close-item strong,.rd-close-item small{font-size:12px}
.rd-close-docs{display:flex;flex-wrap:wrap;gap:6px;align-items:flex-start}
.rd-close-legend{font-size:12px;color:#64748b;padding:0 14px 12px}
.rd-close-dialog{width:min(1100px,94vw);max-height:88vh;overflow:auto;border:1px solid #dbe5ef;border-radius:12px;padding:16px}
.rd-close-dialog::backdrop{background:#102a4366}.rd-close-dialog>form{display:flex;justify-content:flex-end;margin-bottom:12px}
@media(max-width:900px){.rd-overview-split{grid-template-columns:1fr}}
@media(max-width:720px){.rd-income-summary{grid-template-columns:minmax(0,1fr);padding:16px}}

.rd-dashboard{color:#132d4b;font:14px/1.5 system-ui,sans-serif}.rd-dashboard *{box-sizing:border-box}.rd-dashboard h1{font-size:25px;margin:0;letter-spacing:-.6px}.rd-dashboard h2{font-size:16px;margin:0}.rd-dashboard small,.rd-muted{color:#617185;font-size:12px}.rd-header{display:flex;justify-content:space-between;gap:16px;align-items:center;flex-wrap:wrap;margin:14px 0 22px}.rd-period{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.rd-metrics{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-bottom:22px}.rd-metric{background:#fff;border:1px solid #e0e6ed;border-radius:11px;padding:16px;display:flex;flex-direction:column}.rd-metric:first-child{border-top:3px solid #123858}.rd-metric strong{font-size:26px;letter-spacing:-.7px;font-variant-numeric:tabular-nums;margin:6px 0}.rd-panel{background:#fff;border:1px solid #e0e6ed;border-radius:12px;overflow:hidden;margin-bottom:20px}.rd-panel-head{padding:16px 18px;border-bottom:1px solid #e0e6ed;display:flex;justify-content:space-between;gap:12px;align-items:center;flex-wrap:wrap}.rd-dashboard button{font:inherit;color:#132d4b;border:1px solid #dce4ed;border-radius:7px;padding:7px 10px;background:#fff;cursor:pointer}.rd-dashboard button.rd-primary{background:#123858;color:#fff;border-color:#123858}.rd-dashboard button:disabled{opacity:.6;cursor:wait}.rd-dashboard button:focus-visible,.rd-dashboard summary:focus-visible{outline:2px solid #185fa5;outline-offset:3px}.rd-actions{display:flex;gap:6px;flex-wrap:wrap}.rd-task{display:flex;justify-content:space-between;gap:16px;padding:12px 18px;border-bottom:1px solid #e0e6ed;align-items:center}.rd-task:last-child{border:0}.rd-badge{display:inline-block;font-size:12px;background:#fff4df;color:#865416;padding:3px 7px;border-radius:5px}.rd-badge.pago{color:#25654c;background:#eaf5ef}.rd-entity{border-bottom:1px solid #e0e6ed}.rd-entity:last-child{border:0}.rd-entity summary{display:grid;grid-template-columns:minmax(160px,2fr) 1fr 1fr minmax(130px,1.3fr);gap:14px;align-items:center;padding:16px 18px;cursor:pointer;list-style:none}.rd-entity summary::-webkit-details-marker{display:none}.rd-entity summary strong{display:block}.rd-entity[open] summary{background:#f3f6fa}.rd-entity[open] .rd-open{display:none}.rd-num{text-align:right;font-variant-numeric:tabular-nums}.rd-table-wrap{overflow:auto}.rd-dashboard table{border-collapse:collapse;width:100%;font-size:13px}.rd-dashboard th{font-weight:500;color:#617185;text-align:left;background:#f5f7fa}.rd-dashboard td,.rd-dashboard th{padding:12px 18px;border-bottom:1px solid #e0e6ed}.rd-dashboard tr:last-child td{border:0}.rd-note{background:#f0f5fa;padding:12px 18px;font-size:12px;color:#51647b}.rd-detail{padding:16px 18px}.rd-table-head{display:grid;grid-template-columns:minmax(160px,2fr) 1fr 1fr minmax(130px,1.3fr);gap:14px;padding:10px 18px;background:#f5f7fa;color:#617185;font-size:12px}.rd-empty{padding:18px;color:#617185}.rd-extra summary{cursor:pointer;padding:16px 18px}.rd-footer{color:#617185;font-size:12px}@media(max-width:650px){.rd-metrics{grid-template-columns:1fr 1fr}.rd-entity summary{grid-template-columns:1fr 1fr}.rd-table-head{display:none}.rd-task{align-items:flex-start;flex-direction:column}.rd-metric strong{font-size:22px}.rd-dashboard td,.rd-dashboard th{padding:10px}.rd-num{text-align:left}}@media(pointer:coarse){.rd-dashboard button{min-height:44px}}

.rd-dashboard button.rd-clinic-link{border:0;background:none;padding:4px 0;color:#123858;font-weight:600;text-align:left;text-decoration:underline;text-underline-offset:3px}

/* Dashboard mensal: apresentação isolada; popovers nativos não ocupam espaço na tabela. */
.rd-dashboard-close>.rd-actions:empty{display:none}
.rd-dashboard-close .rd-header{margin:8px 0 12px;gap:8px}
.rd-dashboard-close h1{font-size:23px}
.rd-dashboard-close .rd-overview-split{gap:12px;margin-bottom:12px;grid-template-columns:minmax(0,1.12fr) minmax(0,1fr)}
.rd-dashboard-close .rd-overview-split .rd-income-summary{grid-template-columns:minmax(0,1.1fr) minmax(0,2.25fr);align-content:start;align-items:start;gap:9px 12px;padding:13px 15px;border-radius:12px;background:linear-gradient(112deg,#123858 5%,#0b487d 100%)}
.rd-dashboard-close .rd-close-income-title{grid-column:1/-1;color:#fff;font-size:15px;line-height:1.3;text-transform:capitalize;letter-spacing:-.2px;border-bottom:1px solid #ffffff35;padding-bottom:7px}
.rd-dashboard-close .rd-income-total span,.rd-dashboard-close .rd-income-summary dt{font-size:11px;line-height:1.25;color:#e3effb}
.rd-dashboard-close .rd-income-total strong{font-size:clamp(23px,2.25vw,35px);line-height:1.15;letter-spacing:-.04em;font-variant-numeric:tabular-nums;white-space:nowrap;margin-top:3px}
.rd-dashboard-close .rd-income-summary dl{gap:5px}
.rd-dashboard-close .rd-income-summary dl div{border-inline-start:1px solid #9dbddd;padding-inline-start:8px}
.rd-dashboard-close .rd-income-summary dd{font-size:clamp(15px,1.3vw,20px);line-height:1.2;font-variant-numeric:tabular-nums;white-space:nowrap;margin-top:5px}
.rd-dashboard-close .rd-income-summary small{color:#c3d9ee;font-size:10px;line-height:1.2;display:block;margin-top:2px}
.rd-dashboard-close .rd-close-summary{background:#fffaf0;border-color:#eddec8;border-radius:12px;padding:12px 14px}
.rd-dashboard-close .rd-close-summary h2{font-size:15px;line-height:1.3;color:#4f3518;margin:0 0 8px;letter-spacing:-.15px}
.rd-dashboard-close .rd-close-counts{gap:7px;margin-bottom:3px}
.rd-dashboard-close .rd-close-counts div{border:1px solid #ead8ba;background:#fff3dd;border-radius:8px;padding:6px 9px;min-width:0}
.rd-dashboard-close .rd-close-counts div:last-child{background:#edf7ef;border-color:#cfe6d5}
.rd-dashboard-close .rd-close-counts small{font-size:11px;line-height:1.2;font-weight:600;color:#755014}
.rd-dashboard-close .rd-close-counts div:last-child small,.rd-dashboard-close .rd-close-counts div:last-child strong{color:#246448}
.rd-dashboard-close .rd-close-counts strong{font-size:22px;line-height:1.12;margin-top:3px;color:#133858}
.rd-dashboard-close .rd-close-summary>small{font-size:10px}
.rd-dashboard-close .rd-close-panel{margin-bottom:8px;border-radius:12px}
.rd-dashboard-close .rd-close-panel .rd-panel-head{padding:9px 13px}
.rd-dashboard-close .rd-close-panel .rd-panel-head h2{font-size:15px}
.rd-dashboard-close .rd-close-table{table-layout:fixed;min-width:1000px;font-size:12px;line-height:1.25}
.rd-close-table .rd-col-entity{width:24%}.rd-close-table .rd-col-income{width:11%}.rd-close-table .rd-col-prev{width:11%}.rd-close-table .rd-col-doc{width:19%}.rd-close-table .rd-col-actions{width:22%}.rd-close-table .rd-col-pay{width:13%}
.rd-dashboard-close .rd-close-table th{padding:5px 10px;font-size:11px;font-weight:600;line-height:1.25}
.rd-dashboard-close .rd-close-table td{padding:4px 10px;vertical-align:middle;border-bottom:1px solid #e8eef4}
.rd-dashboard-close .rd-close-table tbody tr:last-child td{border-bottom:0}
.rd-dashboard-close .rd-close-table tbody tr:nth-child(even){background:#fbfdff}
.rd-dashboard-close .rd-close-table tbody tr:hover{background:#f3f8fc}
.rd-dashboard-close .rd-close-table th.rd-close-income-head{background:#e5f0ff;color:#23486c}
.rd-dashboard-close .rd-close-table th.rd-close-admin-head{background:#fff1dc;color:#69491e}
.rd-dashboard-close .rd-close-table .rd-num{text-align:right;font-weight:600;white-space:nowrap}
.rd-dashboard-close .rd-close-table tbody td:nth-child(2){background:#eff6ff}
.rd-dashboard-close .rd-close-table .rd-close-border{border-inline-start:1px solid #dfcfb5}
.rd-dashboard-close .rd-close-table .rd-clinic-link{font-size:12px;line-height:1.2;padding:2px 0}
.rd-dashboard-close .rd-close-docs{display:flex;flex-wrap:nowrap;gap:5px;align-items:center}
.rd-year-inline .rd-unified-amount{display:flex;justify-content:space-between;align-items:center;padding:9px 10px;border-bottom:1px solid #e0e6ed}
.rd-year-inline .rd-unified-activity-day{border:1px solid #e0e6ed;border-radius:8px;margin:6px 0}
.rd-year-inline .rd-unified-activity-day>summary{display:flex;justify-content:space-between;gap:8px;cursor:pointer;padding:9px 12px}
.rd-year-inline .rd-unified-compare{display:grid;gap:6px;background:#edf4fc;padding:10px 12px;margin:10px 0;border-radius:8px}
.rd-year-inline .rd-unified-compare input{border:1px solid #b5c8de;border-radius:5px;padding:5px 8px;max-width:130px}
.rd-year-inline .rd-unified-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:10px 0}
.rd-year-inline .rd-unified-daypick{display:flex;align-items:center;gap:8px;margin:8px 0;flex-wrap:wrap}
.rd-year-inline .rd-unified-daypick select{padding:7px;border:1px solid #cbd5e1;border-radius:7px;background:white}
.rd-dashboard-close .rd-close-table .rd-close-docs>button,.rd-dashboard-close .rd-close-trigger{font-size:11px;font-weight:600;line-height:1.2;min-height:25px;padding:3px 7px;border-radius:7px}
.rd-dashboard-close .rd-close-table .rd-close-docs>button.rd-primary{color:#174a7a;background:#fff;border-color:#a6bfd9;white-space:nowrap}
.rd-dashboard-close .rd-close-table .rd-close-docs>button.rd-primary:hover{background:#e9f2fd;border-color:#5488b9}
.rd-dashboard-close .rd-close-trigger{display:inline-flex;align-items:center;justify-content:space-between;gap:5px;max-width:100%;text-align:left;background:#fff;border-color:#dbe5ef}
.rd-dashboard-close .rd-close-trigger-state{width:100%}
.rd-dashboard-close .rd-close-trigger-daily{white-space:nowrap;color:#174a7a;border-color:#a6bfd9}
.rd-dashboard-close .rd-close-trigger:hover,.rd-dashboard-close .rd-close-trigger:has(+.rd-close-options:popover-open){border-color:#6e9ac4;background:#f0f6ff}
.rd-dashboard-close .rd-close-chevron{display:inline-block;width:6px;height:6px;border-right:1.5px solid currentColor;border-bottom:1.5px solid currentColor;transform:rotate(45deg);margin:0 2px 3px 1px;flex-shrink:0;color:#526b85}
.rd-dashboard-close .rd-close-state{display:inline-flex;align-items:center;gap:5px;font-size:11px;line-height:1.2;font-weight:600}
.rd-dashboard-close .rd-close-state-icon{display:inline-grid;place-items:center;flex:0 0 16px;width:16px;height:16px;border-radius:50%;font-size:13px;line-height:1}
.rd-dashboard-close .rd-close-ok{color:#177047}.rd-dashboard-close .rd-close-ok .rd-close-state-icon{background:#e2f5e8;color:#177047}
.rd-dashboard-close .rd-close-pending{color:#87540a}.rd-dashboard-close .rd-close-pending .rd-close-state-icon{background:#fff0d1;color:#9b6208}
.rd-dashboard-close .rd-close-neutral{color:#657589}.rd-dashboard-close .rd-close-neutral .rd-close-state-icon{background:#eaf0f6;color:#657589}

/* Fecho administrativo: cores por etapa documental, sem alterar os estados de negócio. */
.rd-dashboard-close :is(.rd-close-todo,.rd-close-trigger-state:has(.rd-close-todo)){--rd-status-fg:#9a3412;--rd-status-bg:#fff0df;--rd-status-border:#fdba74;--rd-status-icon:#fed7aa}
.rd-dashboard-close :is(.rd-close-requested,.rd-close-trigger-state:has(.rd-close-requested)){--rd-status-fg:#174a9d;--rd-status-bg:#e8f2ff;--rd-status-border:#9cc5f6;--rd-status-icon:#cfe3ff}
.rd-dashboard-close :is(.rd-close-review,.rd-close-trigger-state:has(.rd-close-review)){--rd-status-fg:#6b21a8;--rd-status-bg:#f3e8ff;--rd-status-border:#d8b4fe;--rd-status-icon:#e9d5ff}
.rd-dashboard-close :is(.rd-close-ok,.rd-close-trigger-state:has(.rd-close-ok)){--rd-status-fg:#166534;--rd-status-bg:#e5f7ea;--rd-status-border:#a7d7b6;--rd-status-icon:#c8eed3}
.rd-dashboard-close :is(.rd-close-late,.rd-close-trigger-state:has(.rd-close-late)){--rd-status-fg:#991b1b;--rd-status-bg:#fee2e2;--rd-status-border:#f4a5a5;--rd-status-icon:#fecaca}
.rd-dashboard-close :is(.rd-close-neutral,.rd-close-trigger-state:has(.rd-close-neutral)){--rd-status-fg:#526171;--rd-status-bg:#eef2f6;--rd-status-border:#d6dfe8;--rd-status-icon:#dde5ed}
.rd-dashboard-close :is(.rd-close-pending,.rd-close-trigger-state:has(.rd-close-pending)){--rd-status-fg:#854d0e;--rd-status-bg:#fff5d6;--rd-status-border:#e8c66c;--rd-status-icon:#fce5a2}
.rd-dashboard-close .rd-close-trigger-state:has(.rd-close-state){background:var(--rd-status-bg,#fff);border-color:var(--rd-status-border,#dbe5ef);color:var(--rd-status-fg,#132d4b)}
.rd-dashboard-close .rd-close-trigger-state:has(.rd-close-state):hover,.rd-dashboard-close .rd-close-trigger-state:has(.rd-close-state):has(+.rd-close-options:popover-open){border-color:var(--rd-status-fg,#6e9ac4);background:var(--rd-status-bg,#fff)}
.rd-dashboard-close .rd-close-state{color:var(--rd-status-fg,#526171);font-weight:650}
.rd-dashboard-close .rd-close-state .rd-close-state-icon{background:var(--rd-status-icon,#dde5ed);color:var(--rd-status-fg,#526171)}
.rd-dashboard-close .rd-close-trigger-state:has(.rd-close-state) .rd-close-chevron{color:var(--rd-status-fg,#526171)}
.rd-dashboard-close .rd-close-table td>.rd-close-state,.rd-dashboard-close .rd-faturacao-estados .rd-close-state{background:var(--rd-status-bg,#fff);border:1px solid var(--rd-status-border,#dbe5ef);border-radius:7px;min-height:25px;padding:3px 7px}
.rd-dashboard-close .rd-close-table td>.rd-close-state{width:100%}

.rd-dashboard-close .rd-close-options[popover]{position:fixed;inset:0;margin:auto;box-sizing:border-box;width:min(330px,calc(100vw - 24px));min-width:0;max-height:min(350px,calc(100vh - 24px));overflow:auto;padding:0;border:1px solid #ccdae8;border-radius:10px;background:#fff;color:#132d4b;box-shadow:0 10px 32px #102e4c30;white-space:normal;text-align:left;overscroll-behavior:contain}
.rd-dashboard-close .rd-close-pophead{position:sticky;top:0;z-index:1;background:#edf4fc;border-bottom:1px solid #dce5ef;padding:9px 11px;font-size:12px;font-weight:700;line-height:1.35}
.rd-dashboard-close .rd-close-popbody{padding:4px 10px 8px}
.rd-dashboard-close .rd-close-item{gap:4px;padding:7px 0}
.rd-dashboard-close .rd-close-popbody button{font-size:12px;line-height:1.25;padding:5px 8px}
.rd-dashboard-close .rd-close-legend{font-size:10px;line-height:1.35;margin:0;padding:8px 12px;color:#617185}
.rd-dashboard-close .rd-footer{font-size:10px;margin:6px 0}
@supports(position-area:bottom span-right){
 .rd-dashboard-close .rd-close-options[popover]{inset:auto;margin:4px 0;position-area:bottom span-right;position-try-fallbacks:flip-block,flip-inline,flip-block flip-inline}
}
@media(max-width:1100px){.rd-dashboard-close .rd-overview-split{grid-template-columns:1fr}}
@media(max-width:650px){.rd-dashboard-close .rd-overview-split .rd-income-summary{grid-template-columns:1fr}.rd-dashboard-close .rd-income-summary dl{grid-template-columns:repeat(3,minmax(0,1fr))}}
/* Compactar em portáteis: não reduzir os estados a ícones sem texto. */
@media(min-width:1101px) and (max-height:850px) and (pointer:fine){
 .rd-dashboard-close .rd-header{margin:4px 0 8px;line-height:1.2}
 .rd-dashboard-close .rd-header>div:first-child>.rd-muted{display:none}
 .rd-dashboard-close .rd-overview-split{margin-bottom:8px;gap:10px}
 .rd-dashboard-close .rd-overview-split .rd-income-summary{padding:9px 13px;gap:6px 10px}
 .rd-dashboard-close .rd-close-income-title{padding-bottom:4px}
 .rd-dashboard-close .rd-income-summary dl{grid-template-columns:.85fr .85fr 1.3fr}
 .rd-dashboard-close .rd-income-summary dd{margin-top:3px}
 .rd-dashboard-close .rd-close-summary{padding:9px 12px}
 .rd-dashboard-close .rd-close-summary h2{margin-bottom:5px}
 .rd-dashboard-close .rd-close-counts div{padding:4px 8px}
 .rd-dashboard-close .rd-close-summary>small{display:block;line-height:1.2}
 .rd-dashboard-close .rd-close-panel .rd-panel-head{padding:5px 12px;line-height:1.3}
 .rd-dashboard-close .rd-close-table th{padding:3px 9px}
 .rd-dashboard-close .rd-close-table td{padding:2px 9px}
 .rd-dashboard-close .rd-close-table .rd-close-docs>button,.rd-dashboard-close .rd-close-trigger{min-height:23px;padding:2px 6px}
 .rd-dashboard-close .rd-close-legend{padding:5px 10px}
 .rd-dashboard-close .rd-footer{margin:3px 0}
}
@supports(position-area:bottom span-right){
 .rd-dashboard-close .rd-close-options[popover]{max-height:min(350px,calc(50dvh - 24px))}
}
@media(pointer:coarse){.rd-dashboard-close .rd-close-table .rd-close-docs>button,.rd-dashboard-close .rd-close-trigger{min-height:40px}}


/* Estado e ação: a largura reservada ao email nunca comprime a ação principal. */
.rd-dashboard-close .rd-close-table{min-width:1000px}
.rd-close-table .rd-col-entity{width:24%}.rd-close-table .rd-col-income{width:13%}.rd-close-table .rd-col-prev{width:13%}.rd-close-table .rd-col-doc{width:23%}.rd-close-table .rd-col-actions{width:27%}
.rd-dashboard-close .rd-close-action-grid{display:grid;grid-template-columns:minmax(0,1fr) 52px 28px;align-items:center;gap:6px;min-width:0}
.rd-dashboard-close .rd-close-action-grid>button{width:100%;min-width:0;min-height:32px;font-size:12px;line-height:1.2;padding:5px 6px;border-radius:7px;box-sizing:border-box}
.rd-dashboard-close .rd-close-next{background:#123858;color:#fff;border:1px solid #123858;white-space:normal;overflow-wrap:normal}
.rd-dashboard-close .rd-close-email-btn{background:#fff;white-space:nowrap;color:#123858;padding:4px 2px}
.rd-dashboard-close .rd-close-action-grid>.rd-close-info-btn{border-radius:50%;font-weight:700;min-height:28px;height:28px;padding:0;color:#123858}
.rd-dashboard-close .rd-close-next:disabled{opacity:.55}
.rd-dashboard-close .rd-close-destination{display:block;color:#64748b;font-size:10px;margin-top:3px}
.rd-dashboard-close .rd-close-mixed{display:grid;gap:3px;width:100%}
.rd-dashboard-close .rd-close-mixed>span{display:flex;align-items:center;justify-content:space-between;gap:5px}
.rd-dashboard-close .rd-close-mixed strong{white-space:nowrap;font-size:11px}
.rd-dashboard-close .rd-close-trigger-state{min-height:32px}
.rd-dashboard-close .rd-close-period-controls{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:7px 0}
.rd-dashboard-close .rd-close-period-controls label{font-size:11px;font-weight:600;display:flex;align-items:center;gap:5px}
.rd-dashboard-close .rd-close-period-controls input,.rd-dashboard-close .rd-close-period-controls select{max-width:100%;padding:5px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;color:#123858;font:inherit}
.rd-dashboard-close .rd-close-counts strong{font-size:clamp(15px,1.7vw,22px);white-space:nowrap}
.rd-dashboard-close .rd-close-counts div:nth-child(2){background:#e8f2ff;border-color:#a6c8ef}
.rd-dashboard-close .rd-close-counts div:nth-child(2) small{display:block;color:#174a9d;font-size:10px;margin-top:3px}
.rd-dashboard-close .rd-close-outstanding{display:flex;justify-content:space-between;gap:8px;align-items:center;margin-top:9px;color:#68471b;font-size:12px;font-weight:600}
.rd-dashboard-close .rd-close-outstanding strong{font-size:20px;white-space:nowrap}
.rd-dashboard-close :is(.rd-close-issued,.rd-close-trigger-state:has(.rd-close-issued)){--rd-status-fg:#6b21a8;--rd-status-bg:#f3e8ff;--rd-status-border:#d8b4fe;--rd-status-icon:#e9d5ff;color:#6b21a8}
.rd-dashboard-close .rd-close-popbody h3{margin:8px 0 3px;font-size:12px}
.rd-dashboard-close .rd-close-popbody input{display:block;width:100%;box-sizing:border-box;margin-top:4px;padding:7px;border:1px solid #cbd5e1;border-radius:6px;font:inherit}
.rd-dashboard-close .rd-close-info-docs{display:flex;flex-wrap:wrap;gap:6px}
</style>`; }
