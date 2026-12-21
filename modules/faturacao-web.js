import { renderEstadoFaturacao } from './rendimentos-dashboard.js?v=20261221-close-layout';
import { emissaoMensalEmAtraso } from './faturacao-mensal.js';
import { escapeHtml as e } from './helpers.js';
import { emailURL } from './agenda-contactos.js';
import { loadFinanceForAgenda } from './financas.js?v=20261221-close-layout';
import { appointmentsFor, historyFor } from './agenda-financeiro.js?v=20261220-global-admin';
import { buildRequest, euro, isSent, lisbonDay, monthBounds, sentForRecord } from './agenda-fecho-model.js';

import {attachmentEmail, downloadFile} from './agenda-documentos-envio.js';
import {fetchPrivatePdf} from './relatorios/_shared/doctor-signature.js';

const PDF_PROXY_URL = 'https://gc-pdf-proxy.dr-joao-morais.workers.dev/pdf';

// Cada destinatário é validado individualmente antes de construir o mailto.
export function billingEmailURL(addresses, subject = '', body = '') {
  const recipients = String(addresses ?? '').split(',').map(address => address.trim());
  const links = recipients.map(address => emailURL(address, subject, body));
  if (links.some(link => !link)) return null;
  return 'mailto:' + recipients.map(encodeURIComponent).join(',') + links[0].slice(links[0].indexOf('?'));
}

export function parseWebPrice(value) {
  const text = String(value ?? '').trim().replace(',', '.');
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(text)) return null;
  const amount = Number(text);
  return amount > 0 ? amount : null;
}

export function eligibleWebRecord(row, booking, start, today) {
  return Boolean(start && booking && row.patient_id && row.patient_id === booking.patient_id &&
    row.agendaClinicId === booking.clinic_id && row.tipo_acto && booking.status === 'done' &&
    row.appt_status === 'done' && row.financial_status === (booking.financial_status ?? 'normal') &&
    row.financial_status !== 'honorarios_dispensados' && row.data === lisbonDay(booking.start_at) &&
    row.data >= start && row.data <= today);
}

function temDispensa(booking) {
  return booking?.financial_status === 'honorarios_dispensados' || booking?.status === 'honorarios_dispensados';
}

function estadoAto(row, booking) {
  if ([row.appt_status,booking?.status].includes('no_show')) return 'falta';
  if (row.financial_status === 'honorarios_dispensados' || temDispensa(booking)) return 'dispensa';
  if (!booking || row.appt_status !== booking.status || row.patient_id !== booking.patient_id
      || row.agendaClinicId !== booking.clinic_id || row.data !== lisbonDay(booking.start_at)) return 'rever';
  return row.appt_status === 'done' ? 'realizada' : 'pendente';
}

const movements = [
  ['doente', 'web_recebido_doente_at', 'Recebido do doente'],
  ['transferencia', 'web_transferido_at', 'Transferido para a Novo Cuidar'],
  ['honorarios', 'web_honorarios_recebidos_at', 'Honorários recebidos'],
];

function mostrarErroPdf(popup, mensagens) {
  if (!popup || popup.closed) return;
  popup.document.open();
  popup.document.write(`<!doctype html><html lang="pt-PT"><head><meta charset="utf-8"><title>Faturação deste dia</title>
    <style>body{font:16px/1.5 system-ui,sans-serif;color:#142d4b;max-width:680px;margin:48px auto;padding:0 20px}li{margin:8px 0}button{padding:9px 14px}</style></head>
    <body><h1>PDF por preparar</h1><ul>${mensagens.map(m => `<li>${e(m)}</li>`).join('')}</ul>
    <p>Volta ao registo do dia para verificar os dados e tenta abrir o PDF novamente.</p>
    <button type="button" onclick="window.close()">Voltar à faturação</button></body></html>`);
  popup.document.close();
}

const estiloPedido = 'body{font:15px/1.5 system-ui,sans-serif;color:#142d4b;max-width:760px;margin:32px auto;padding:0 18px}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit}a{display:inline-block;margin:0 12px 8px 0;color:#145ea8}@page{size:A4;margin:16mm}';

async function gerarPdfPedido({body,subject,day,clinicSlug = 'joao-morais-web'}) {
  const name = `faturacao-${clinicSlug}-${day || 'pedido'}.pdf`;
  const documento = `<!doctype html><html lang="pt-PT"><head><meta charset="utf-8"><title>${e(subject)}</title><style>${estiloPedido}</style></head>
  <body><h1>${e(subject)}</h1><pre>${e(body)}</pre></body></html>`;
  const response = await fetchPrivatePdf(PDF_PROXY_URL,{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({html:documento,media:'print'}),
  });
  if (!response.ok) throw new Error('Falha ao gerar o PDF.');
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (new TextDecoder().decode(bytes.subarray(0,5)) !== '%PDF-') throw new Error('O documento recebido é inválido.');
  return {name,bytes};
}

async function abrirPdfPedido(popup, pedido) {
  if (!popup || popup.closed) return;
  const {body,subject,recipient} = pedido;
  try {
    const ficheiro = await gerarPdfPedido(pedido);
    if (popup.closed) return;
    const pdf = URL.createObjectURL(new Blob([ficheiro.bytes],{type:'application/pdf'}));
    const email = billingEmailURL(recipient,subject,body);
    const eml = email ? URL.createObjectURL(attachmentEmail(recipient,body,[ficheiro],{subject})) : '';
    popup.document.open();
    popup.document.write(`<!doctype html><html lang="pt-PT"><head><meta charset="utf-8"><title>${e(subject)}</title><style>${estiloPedido}</style></head>
      <body><h1>${e(subject)}</h1><p>Destinatários: ${e(recipient || 'Por configurar')}</p>
      ${eml ? `<a href="${eml}" download="${e(ficheiro.name.replace(/\.pdf$/,'.eml'))}">Rascunho de email com PDF</a>` : ''}
      <a href="${pdf}" download="${e(ficheiro.name)}">Descarregar PDF</a>
      ${email ? `<a href="${e(email)}">Abrir na aplicação de email</a>
        <p>O rascunho descarregado inclui o PDF. Se usares «Abrir na aplicação de email», anexa o PDF descarregado.</p>` : ''}
      <pre>${e(body)}</pre></body></html>`);
    popup.document.close();
    popup.addEventListener?.('pagehide',()=>{
      URL.revokeObjectURL(pdf);
      if (eml) URL.revokeObjectURL(eml);
    },{once:true});
  } catch (error) {
    console.error(error);
    mostrarErroPdf(popup,['Não foi possível gerar o PDF. Tenta novamente a partir da faturação do dia.']);
  }
}

export function renderFaturacao(content, back, {day, dailyClinic = '', acoesNaClinica = false, dayTools, dayActions} = {}) {
  const dailyBilling = Boolean(dailyClinic);
  const mostrarMovimentos = !dailyBilling || acoesNaClinica && dailyClinic === "joao-morais-web";
  const isAthletixDay = dailyClinic === 'athletix';
  const clinicName = isAthletixDay ? 'Athletix' : 'João Morais Web';
  const today = lisbonDay(new Date());
  const initialDay = dailyBilling && day ? day : day && day <= today ? day : today;
  content.innerHTML = `<section class="gc-faturacao" aria-label="Faturação">
    ${content.closest('.gc-conf') ? '' : '<link rel="stylesheet" href="/modules/faturacao-visual.css">'}
    ${back ? '<button type="button" class="gc-btn" data-back>Voltar a Finanças</button><h1>Faturação</h1>' : ''}
    ${back ? '<p>Consultas João Morais Web e Athletix · Faturação pela Novo Cuidar</p>' : ''}
    <form data-period class="gc-fat-period" ${dailyBilling ? 'hidden style="display:none"' : ''}>
      <label>De <input type="date" name="inicio" value="${initialDay}" max="${today}" required></label>
      <label>Até <input type="date" name="fim" value="${initialDay}" max="${today}" required></label>
      <button class="gc-btn-primary">Consultar</button>
      <button type="button" class="gc-btn" data-shortcut="day">Hoje</button>
      <button type="button" class="gc-btn" data-shortcut="month">Este mês</button>
    </form>
    <p role="status" data-status></p><div data-results></div>
  </section>`;
  const page = content.firstElementChild;
  const form = page.querySelector('form');
  const result = page.querySelector('[data-results]');
  const status = page.querySelector('[data-status]');
  let revision = 0;
  let busy = false;
  const precosDocumento = new Map();

  if (back) page.querySelector('[data-back]').onclick = back;
  form.onsubmit = event => { event.preventDefault(); if (!busy) load(); };
  page.querySelectorAll('[data-shortcut]').forEach(button => {
    button.onclick = () => {
      if (busy) return;
      form.elements.inicio.value = button.dataset.shortcut === 'month' ? monthBounds(today).start : today;
      form.elements.fim.value = today;
      load();
    };
  });

  async function load() {
    const run = ++revision;
    const start = form.elements.inicio.value;
    const end = form.elements.fim.value;
    result.replaceChildren();
    status.textContent = 'A consultar Finanças…';
    try {
      if (!start || !end || start > end || end > today) throw new Error('Escolha um período válido até hoje.');
      const config = await window.sb.from('clinics').select('id,slug,extra_fields,billing_email')
        .in('slug', ['joao-morais-web', 'novo-cuidar','athletix']).eq('is_active', true);
      if (config.error) throw config.error;
      const web = config.data.find(clinic => clinic.slug === 'joao-morais-web');
      const destination = config.data.find(clinic => clinic.slug === 'novo-cuidar');
      const email = String(dailyBilling ? destination?.extra_fields?.faturacao_pdf_destinatarios ?? ''
        : destination?.extra_fields?.faturacao_destinatarios ?? destination?.billing_email ?? '').trim();
      const athletix = config.data.find(clinic => clinic.slug === 'athletix');
      const clinic = isAthletixDay ? athletix : web;
      if (!clinic) throw new Error(`A clínica ${clinicName} está indisponível para esta sessão.`);
      const activation = web?.extra_fields?.faturacao_web_desde;
      const sources = (dailyBilling ? [clinic] : [web, athletix]).filter(Boolean);
      const [finances, bookings] = await Promise.all([
        Promise.all(sources.map(clinic => loadFinanceForAgenda({day: today, start, end, clinicId: clinic.id}))),
        appointmentsFor(start, end, sources.map(clinic => clinic.id), {includePatientName:true}),
      ]);
      const history = await historyFor(finances.flatMap(finance => finance.entities));
      if (run !== revision || !page.isConnected) return;
      show(finances.flatMap(finance => finance.records), bookings, history, {start, end, activation, email, webId:web?.id});
    } catch (error) {
      if (run === revision && page.isConnected) status.textContent = error.message || 'Não foi possível carregar a faturação.';
    }
  }

  function show(records, bookings, history, {start, end, activation, email, webId}) {
    const appts = new Map(bookings.map(booking => [booking.id, booking]));
    const byAppointment = new Map(records.map(row => [row.appointment_id, row]));
    const ownHistory = new Map(history.filter(item => item.envio_snapshot?.circuito === 'web_novo_cuidar')
      .map(item => [item.registo_financeiro_id, item]));
    const historical = row => sentForRecord(row, history) || history.find(item =>
      item.entidade_id === row.entidade_id && item.granularidade === 'registo' && item.chave === row.id &&
      (item.envio_id || item.estado !== 'por_enviar'));
    const eligible = row => eligibleWebRecord(row, appts.get(row.appointment_id), activation, today);
    const available = row => eligible(row) && !row.web_pedido_id && !historical(row);
    const estado = row => {
      const booking = appts.get(row.appointment_id);
      if (acoesNaClinica && (booking?.status ?? row.appt_status) === 'cancelled') return 'cancelada';
      return estadoAto(row,booking);
    };
    const visible = records.filter(row => row.appointment_id && estado(row)!=='pendente');
    const consultasSemRegisto = bookings.filter(booking => !byAppointment.has(booking.id) &&
      (temDispensa(booking) || dailyBilling && (booking.status === 'done' ||
        acoesNaClinica && ['cancelled','no_show'].includes(booking.status))));
    const atosSemMarcacao = records.filter(row=>!row.appointment_id && row.tipo_acto!=='Avença mensal' &&
      (acoesNaClinica || row.financial_status==='honorarios_dispensados'));
    const missing = bookings.filter(booking => booking.status === 'done'
      && !temDispensa(booking) && !byAppointment.has(booking.id)).length;
    const price = row => {
      if (['dispensa','falta'].includes(estado(row))) return 0;
      if (estado(row)!=='realizada') return null;
      return row.agendaClinicId !== webId || row.web_preco_confirmado_at ? row.valor_faturado : null;
    };
    const confirmed = visible.filter(row => price(row) != null);
    const sum = rows => euro(rows.reduce((total, row) => total + Math.round(Number(price(row)) * 100), 0) / 100);
    status.textContent = !dailyBilling && !activation ? 'Circuito por ativar. O histórico está em consulta.' :
      !billingEmailURL(email) ? 'Configure o email de faturação da Novo Cuidar para preparar pedidos.' : '';
    const preparedCount = visible.filter(row => ownHistory.has(row.id) && !isSent(ownHistory.get(row.id))).length;
    const linhasPdf = visible.filter(row=>estado(row)==='realizada');
    const podePrepararDia = !acoesNaClinica || linhasPdf.length || missing || visible.some(row=>estado(row)==='rever');
    const consultaNova = row => row.agendaClinicId === webId && activation && row.data>=activation;
    const precoDocumento = row => {
      if (estado(row)!=='realizada') return price(row);
      const registado = row.valor_manual ?? (Number(row.valor)>0 ? Number(row.valor) : null);
      const porDefeito = consultaNova(row) ? row.agendaExpectedBilled ?? registado : registado ?? row.agendaExpectedBilled;
      return precosDocumento.get(row.id) ?? row.valor_faturado ?? porDefeito;
    };
    const pedidoDia = () => {
      const records = linhasPdf.map(row=>({...row,
        tipo_acto:appts.get(row.appointment_id)?.procedure_type || row.tipo_acto,
        agendaBilled:precoDocumento(row)}));
      const request = buildRequest({name:clinicName,start,end,policy:'individual',records});
      const issues = [...request.issues];
      for (const row of records) {
        const name = row.patients?.full_name || 'Doente sem nome registado';
        if (row.agendaBilled == null || Number(row.agendaBilled)<=0) {
          issues.push(`${name} — sem preço registado ou configurado. Indica o valor na linha da consulta.`);
        }
        const dados = [['NIF',row.patients?.nif],['morada',row.patients?.address_line1],
          ['código postal',row.patients?.postal_code],['localidade',row.patients?.city]];
        const emFalta = dados.filter(([,valor])=>!String(valor ?? '').trim()).map(([label])=>label);
        if (emFalta.length) issues.push(`${name} — falta preencher ${emFalta.join(', ')}.`);
      }
      if (!records.length) issues.push('Sem consultas a faturar neste dia.');
      for (const row of visible.filter(r=>estado(r)==='rever' && (r.appt_status==='done' || appts.get(r.appointment_id)?.status==='done'))) {
        issues.push(`${row.patients?.full_name || 'Doente sem nome registado'} — confirma o estado na Agenda e em Finanças.`);
      }
      if (missing) issues.push('Há consultas realizadas sem registo financeiro.');
      if (records.some(row=>row.agendaBilled!=null && Number(row.agendaBilled)<=0)) issues.push('Confirme os preços das consultas antes de gerar o PDF.');
      if (issues.length) {
        const mensagens = [...new Set(issues)];
        status.textContent = mensagens.join(' ');
        return;
      }
      return {
        body:request.body.replace(/^Olá Maria,/, 'Olá Beatriz e Eduardo,'),
        subject:`Pedido de faturação · ${clinicName} · ${start.split('-').reverse().join('/')}`,
        recipient:email,day:start,clinicSlug:dailyClinic,
      };
    };
    const cartaoDia = dailyBilling && acoesNaClinica && start === end;
    const historicoDia = linhasPdf.map(row => ownHistory.get(row.id) || historical(row));
    const todos = predicate => historicoDia.length > 0 && historicoDia.every(predicate);
    const enviado = todos(item => isSent(item) || item?.recibo_emitido_at || item?.pago_at || item?.estado === 'pago');
    const emitido = todos(item => item?.recibo_emitido_at || item?.estado === 'recibo_emitido' || item?.estado === 'pago');
    const recebido = todos(item => item?.pago_at || item?.estado === 'pago');
    const historicoAgregado = historicoDia.some(item => item && item.granularidade !== 'registo');
    const podePedir = linhasPdf.length > 0 && podePrepararDia && !historicoDia.some(Boolean) && !linhasPdf.some(row => row.web_pedido_id);
    const emAtraso = enviado && !emitido && emissaoMensalEmAtraso(historicoDia.map(item=>({
      enviadoEm:item?.enviado_contabilista_at,reciboEmitido:Boolean(item?.recibo_emitido_at),
    })));
    const estadosDia = recebido ? [['Recebido','ok']] : emitido ? [['Emissão confirmada','ok']]
      : enviado ? [['Enviado à Novo Cuidar','ok'],emAtraso ? ['Em atraso','late'] : ['Por confirmar (emissão)','pending']]
      : historicoDia.some(Boolean) ? [['Conferir histórico','pending']]
      : linhasPdf.length ? [['Por enviar','pending']] : [['Não aplicável','neutral']];
    result.innerHTML = `
      ${cartaoDia ? `<div class="gc-fat-day-tools" role="group" aria-label="Consulta do dia">
        <button type="button" data-review-day aria-expanded="true">Conferir dia</button>
        <button type="button" data-download-day ${podePrepararDia ? '' : 'disabled'}>Descarregar PDF</button>
      </div>
      <div class="gc-fat-day-controls" role="group" aria-label="Faturação do dia">
        <div class="gc-fat-day-state">${estadosDia.map(([label,tom])=>renderEstadoFaturacao(label,tom,e)).join('')}</div>
        ${podePrepararDia && linhasPdf.length ? '<a href="#" class="gc-btn-primary" data-open-day-email>Pedir fatura à Novo Cuidar</a>'
          : '<button type="button" class="gc-btn" disabled>Pedir fatura à Novo Cuidar</button>'}
        <button type="button" class="gc-btn" data-confirm-day="sent" ${podePedir ? "" : "disabled"}>Marcar pedido enviado</button>
        <button type="button" class="gc-btn" data-confirm-day="issued" ${!enviado || emitido || historicoAgregado ? 'disabled' : ''}>Confirmar emissão</button>
        <button type="button" class="gc-btn" data-confirm-day="paid" ${!emitido || recebido || historicoAgregado ? 'disabled' : ''}>Marcar como recebido</button>
      </div>` : dailyBilling && start===end && podePrepararDia ? `<div class="gc-fat-footer gc-fat-day-actions">
        <button type="button" class="gc-btn-primary" data-download-day>Descarregar PDF</button>
        <a href="#" class="gc-btn-primary" data-open-day-email>Abrir na aplicação de email</a>
      </div>` : ''}

${dailyBilling ? '' : `      <div class="gc-fat-counts" aria-label="Consultas neste período">
        <div><b>${visible.filter(available).length}</b><span>Sem pedido</span></div>
        ${preparedCount ? `<div><b>${preparedCount}</b><span>Por confirmar envio</span></div>` : ''}
        <div class="gc-fat-waiting"><b>${visible.filter(row => isSent(ownHistory.get(row.id)) && !ownHistory.get(row.id)?.recibo_emitido_at).length}</b><span>A aguardar fatura</span></div>
        <div><b>${visible.filter(row => ownHistory.get(row.id)?.recibo_emitido_at).length}</b><span>✓ Emitidas</span></div>
      </div>
      ${missing ? `<p>${missing} consulta(s) realizada(s) sem registo financeiro neste período.</p>` : ''}
      <div class="gc-fat-filter" role="group" aria-label="Mostrar consultas">
        ${[['all','Todas'],['pending','Pendentes'],['history','Histórico']].map(([value,label]) =>
          `<button class="gc-btn" data-filter="${value}" aria-pressed="${value === 'all'}">${label}</button>`).join('')}
      </div>
`}
      <div class="gc-fat-scroll"><table class="gc-table" style="min-width:690px">
        <thead><tr>${dailyBilling ? '' : '<th scope="col">Selecionar</th>'}<th scope="col">Consulta</th><th scope="col">Estado do ato</th><th scope="col">Preço</th>
        <th scope="col">Pedido</th>${mostrarMovimentos ? '<th scope="col">Recebimentos e transferências</th>' : ''}</tr></thead>
        <tbody>${visible.map(row => {
          const sent = ownHistory.get(row.id);
          const dailyStatus = cartaoDia ? sent || historical(row) : sent;
          const label = row.patients?.full_name || 'Doente por confirmar';
          const editable = row.agendaClinicId === webId && /(?:^|[^\p{L}])(?:primeira consulta|consulta de reavaliação|teleconsulta|consulta referenciada por ft|consulta|reavaliação)$/iu.test(appts.get(row.appointment_id)?.procedure_type || row.tipo_acto) && available(row) && !row.web_recebido_doente_at;
          const pendingMovement = movements.findIndex(([,field]) => !row[field]);
          const beforeStart = activation && row.data < activation;
          const ato = estado(row);
          const estadoLabel = {realizada:'Realizada',falta:'Falta',dispensa:'Dispensa de honorários',rever:'Por verificar',cancelada:'Cancelada'};
          const pdfManual = dailyBilling && ato==='realizada' && (isAthletixDay || (!consultaNova(row) && row.valor_faturado==null));
          const foraPedido = ['dispensa','falta','cancelada'].includes(ato);
          const emAtraso = acoesNaClinica && emissaoMensalEmAtraso([{
            enviadoEm:dailyStatus?.enviado_contabilista_at,reciboEmitido:Boolean(dailyStatus?.recibo_emitido_at),
          }]);
          const rowStatus = foraPedido ? 'Fora do pedido' :
            dailyStatus ? (dailyStatus.estado === 'pago' ? 'Recebido' : dailyStatus.recibo_emitido_at ? '✓ EMITIDA' : isSent(dailyStatus) ? (emAtraso ? 'Em atraso · Emissão por confirmar' : acoesNaClinica ? 'Envio confirmado · Emissão por confirmar' : 'Envio confirmado') : 'Pedido preparado') :
              historical(row) ? 'Pedido anterior' : isAthletixDay ? (precoDocumento(row) > 0 ? 'Por preparar' : 'Preço por indicar') : beforeStart ? 'Anterior ao início do circuito' : !eligible(row) ? 'Rever registo' :
                (dailyBilling ? precoDocumento(row) : price(row)) == null ? 'Preço por indicar' : 'Por preparar';
          return `<tr data-row="${e(row.id)}" data-history="${Boolean(sent || historical(row) || beforeStart)}"
            data-pending="${Boolean(eligible(row) && (!sent?.recibo_emitido_at || (row.agendaClinicId === webId && pendingMovement !== -1)) && (available(row) || sent))}">
            ${dailyBilling ? '' : `<td>${available(row) && price(row) > 0 ? `<input type="checkbox" data-select aria-label="Selecionar ${e(label)}">` : '—'}</td>`}
            <td><strong>${e(label)}</strong><small>${e(row.agendaEntityName || '')} · ${e(row.data.split('-').reverse().join('/'))}</small><small>${e(appts.get(row.appointment_id)?.procedure_type || row.tipo_acto || '')}</small></td>
            <td><span class="gc-fat-tag">${estadoLabel[ato]}</span></td>
            <td>${dailyBilling ? `<small>Honorários registados · ${e(euro(foraPedido ? 0 : row.valor))}</small>` : ''}
              ${pdfManual ? `<details><summary data-pdf-price-label>${e(euro(precoDocumento(row)))} · Alterar preço</summary>
                <form data-pdf-price><label>Valor para este PDF <input name="amount" inputmode="decimal" size="8" value="${e(precoDocumento(row) ?? '')}"></label>
                <button class="gc-btn">Aplicar alteração</button><small>Valor aplicado a este PDF.</small></form></details>`
              : !editable ? `${e(euro(dailyBilling ? precoDocumento(row) : price(row)))}
              ${dailyBilling && !foraPedido ? `<small>${beforeStart ? 'Registo anterior ao circuito atual' : historical(row) || sent ? 'Preço bloqueado pelo histórico de faturação' : row.web_recebido_doente_at ? 'Preço bloqueado após confirmação do pagamento' : 'Edição indisponível para este registo'}</small>` : ''}` : `${dailyBilling ? `<details><summary>${e(euro(precoDocumento(row)))} · Alterar preço</summary>` : ''}<form data-price style="display:flex;gap:6px;flex-wrap:wrap">
              <span role="group" aria-label="Preço de ${e(label)}">${[45,50,60,65,'outro'].map(value =>
                `<label><input type="radio" name="preset" value="${value}">${value === 'outro' ? 'Outro' : value+' €'}</label>`).join(' ')}</span>
              <input data-custom hidden inputmode="decimal" aria-label="Outro preço em euros" placeholder="€" size="7">
              <button class="gc-btn">${dailyBilling ? 'Guardar alteração' : 'Confirmar preço'}</button>
              <small>${e(euro(price(row)))}</small></form>${dailyBilling ? '</details>' : ''}`}</td>
            <td>${sent?.recibo_emitido_at ? '<strong style="background:#135e41;color:white;padding:4px 8px;border-radius:5px">✓ EMITIDA</strong>' : `<span class="gc-fat-tag">${e(rowStatus)}</span>`}${beforeStart && !sent && !historical(row) ? `<small>Início em ${e(activation.split('-').reverse().join('/'))}</small>` : ''}
              ${!foraPedido && isSent(sent) ? `<button class="gc-btn" data-issue="${sent.recibo_emitido_at ? 'corrigir_emissao' : 'emitida'}">${sent.recibo_emitido_at ? 'Corrigir emissão' : 'Confirmar emissão'}</button>` : ''}
              ${sent ? '<br><button class="gc-btn" data-open>Ver pedido</button>' : ''}</td>
${!mostrarMovimentos ? '' : `            <td>${row.agendaClinicId !== webId || (!eligible(row) && !sent && !movements.some(([,field]) => row[field])) ? '—' : `<details class="gc-fat-moves"${acoesNaClinica ? " open" : ""}><summary>Movimentos · ${movements.filter(([,field]) => row[field]).length}/3</summary>${movements.map(([action,field,label], index) => row[field]
              ? `<div>${e(label)} · ${e(lisbonDay(row[field]))}</div>`
              : row.agendaClinicId === webId && eligible(row) && (available(row) || sent) && price(row) > 0 && index === pendingMovement
                ? `<button class="gc-btn" data-action="${action}">Confirmar: ${e(label.toLowerCase())}</button>`
                : `<div>${e(label)} · Por confirmar</div>`).join('')}</details>`}</td>`}</tr>`;
        }).join('')}${consultasSemRegisto.map(booking => {
          const dispensa = temDispensa(booking);
          const estadoAgenda = booking.status === 'cancelled' ? 'Cancelada' : booking.status === 'no_show' ? 'Falta' : dispensa ? 'Dispensa de honorários' : 'Realizada';
          const excluida = estadoAgenda !== 'Realizada';
          return `<tr data-row>
          ${dailyBilling ? '' : '<td>—</td>'}
          <td><strong>${e(booking.patients?.full_name || 'Doente por confirmar')}</strong>
            <small>${e(booking.clinic_id === webId ? 'João Morais Web' : 'Athletix')} · ${e(lisbonDay(booking.start_at).split('-').reverse().join('/'))}</small>
            <small>${e(booking.procedure_type || '')}</small></td>
          <td><span class="gc-fat-tag">${e(estadoAgenda)}</span></td>
          <td>${excluida ? e(euro(0)) : "—"}</td><td><span class="gc-fat-tag">${excluida ? "Fora do pedido" : "Sem registo financeiro"}</span></td>${mostrarMovimentos ? "<td>—</td>" : ""}
        </tr>`; }).join('')}${atosSemMarcacao.map(row=>{
          const dispensado = row.financial_status==='honorarios_dispensados';
          return `<tr data-row>
          ${dailyBilling ? '' : '<td>—</td>'}
          <td><strong>${e(row.patients?.full_name || 'Doente não identificado')}</strong><small>${e(row.tipo_acto || 'Ato não identificado')}</small></td>
          <td>${dispensado?'Dispensa de honorários':row.appt_status==='no_show'?'Falta':row.appt_status==='cancelled'?'Cancelada':row.agendaCounts?'Realizada':'Por verificar'}</td>
          <td><small>Honorários registados · ${e(euro(dispensado ? 0 : row.agendaFee))}</small></td><td>${dispensado?'Fora do pedido':'Sem marcação associada'}</td>${mostrarMovimentos?"<td>—</td>":""}
        </tr>`; }).join('')}</tbody>
      </table></div>
      ${visible.length || consultasSemRegisto.length || atosSemMarcacao.length ? '' : '<p>Sem consultas neste período.</p>'}
${dailyBilling ? '' : `      ${start === end && visible.some(row => available(row) && price(row) > 0) ? '<button type="button" class="gc-btn" data-select-day>Selecionar consultas do dia</button>' : ''}
      <div class="gc-fat-footer"><span data-selection>0 consultas selecionadas</span>
      <button class="gc-btn-primary" data-preview disabled>Pré-visualizar pedido</button></div><details class="gc-fat-ledger"><summary>Ver totais financeiros do período</summary><p>Preço confirmado ${e(sum(confirmed))} · Recebido do doente ${e(sum(confirmed.filter(r => r.web_recebido_doente_at)))}
        · Transferido ${e(sum(confirmed.filter(r => r.web_transferido_at)))}
        · Honorários recebidos ${e(sum(confirmed.filter(r => r.web_honorarios_recebidos_at)))}</p></details>`}<div data-draft></div>`;
    async function confirmarDia(etapa) {
      if (busy) return;
      busy = true;
      const controls = [...(dayActions || result).querySelectorAll('[data-confirm-day]:not(:disabled)')];
      controls.forEach(button => { button.disabled = true; });
      try {
        const {error} = await window.sb.rpc('confirmar_faturacao_dia_novo_cuidar',{
          p_clinica:dailyClinic,p_dia:start,p_etapa:etapa,
          p_registos:Object.fromEntries(linhasPdf.map(row=>[row.id,row.updated_at])),
        });
        if (error) throw error;
        if (page.isConnected) await load();
      } catch (error) {
        if (page.isConnected) status.textContent = error.message || 'Não foi possível registar a ação do dia.';
        controls.forEach(button => { button.disabled = false; });
      } finally {
        busy = false;
      }
    }

    result.querySelectorAll('[data-confirm-day]').forEach(button => {
      button.onclick = () => {
        if (button.dataset.confirmDay === "sent" && !pedidoDia()) return;
        if (!busy && window.confirm(`${button.textContent} · ${start.split('-').reverse().join('/')}?`)) {
          void confirmarDia(button.dataset.confirmDay);
        }
      };
    });
    const review = result.querySelector('[data-review-day]');
    const dayPanel = dayTools && content.closest('.rd-year-daily');
    if (review) {
      const table = result.querySelector('table').parentElement;
      const showReview = open => {
        table.hidden = !open;
        review.setAttribute('aria-expanded',String(open));
        dayPanel?.toggleAttribute('data-review-open',open);
      };
      showReview(!dayPanel || dayPanel.hasAttribute('data-review-open'));
      review.onclick = () => showReview(table.hidden);
    }
    const mailLink = result.querySelector('[data-open-day-email]');
    if (mailLink) mailLink.onclick = event => {
      if (busy) {
        event.preventDefault();
        return;
      }
      if ((historicoDia.some(Boolean) || linhasPdf.some(row=>row.web_pedido_id)) && !window.confirm("Já existem movimentos de faturação deste dia. Queres abrir o email novamente?")) { event.preventDefault(); return; }
      const pedido = pedidoDia();
      const href = pedido && billingEmailURL(pedido.recipient,pedido.subject,pedido.body);
      if (href) {
        mailLink.href = href;
        status.textContent = 'Anexa ao email o ficheiro obtido em «Descarregar PDF».';
        if (cartaoDia) status.textContent += ' Depois do envio, confirma manualmente em «Marcar pedido enviado».';
      } else {
        event.preventDefault();
        if (pedido) status.textContent = 'Configura os destinatários da Novo Cuidar para abrir o email.';
      }
    };
    const pdfButton = result.querySelector('[data-download-day]');
    if (pdfButton) pdfButton.onclick = async () => {
      const pedido = pedidoDia();
      if (!pedido) return;
      pdfButton.disabled = true;
      status.textContent = 'A gerar PDF…';
      try {
        const ficheiro = await gerarPdfPedido(pedido);
        if (!pdfButton.isConnected) return;
        downloadFile(new Blob([ficheiro.bytes],{type:'application/pdf'}),ficheiro.name);
        status.textContent = 'PDF pronto. Podes anexá-lo ao email.';
      } catch (error) {
        console.error(error);
        status.textContent = 'Não foi possível gerar o PDF. Tenta novamente.';
      } finally {
        pdfButton.disabled = false;
      }
    };
    if (cartaoDia && dayTools && dayActions) {
      dayTools.replaceChildren(result.querySelector('.gc-fat-day-tools'));
      dayActions.replaceChildren(result.querySelector('.gc-fat-day-controls'));
    }
    const selection = new Set();
    const draft = result.querySelector('[data-draft]');
    const preview = result.querySelector('[data-preview]');
    const selectedRows = () => visible.filter(row => selection.has(row.id));
    const clearDraft = () => draft.replaceChildren();
    const refreshSelection = () => {
      result.querySelector('[data-selection]').textContent = `${selection.size} consultas selecionadas · ${sum(selectedRows())}`;
      preview.disabled = !selection.size || selection.size > 100;
      clearDraft();
    };

    result.querySelectorAll('[data-filter]').forEach(button => button.onclick = () => {
      const filter = button.dataset.filter;
      result.querySelectorAll('[data-filter]').forEach(item => item.setAttribute('aria-pressed',String(item === button)));
      for (const tr of result.querySelectorAll('[data-row]')) {
        tr.hidden = filter !== 'all' && tr.dataset[filter] !== 'true';
        if (tr.hidden && tr.querySelector('[data-select]')) {
          tr.querySelector('[data-select]').checked = false;
          selection.delete(tr.dataset.row);
        }
      }
      refreshSelection();
    });

    const selectDay = result.querySelector('[data-select-day]');
    if (selectDay) selectDay.onclick = () => {
      for (const checkbox of result.querySelectorAll('tr:not([hidden]) [data-select]')) {
        checkbox.checked = true;
        selection.add(checkbox.closest('tr').dataset.row);
      }
      refreshSelection();
    };

    async function submit(action, rows, amount, reviewed) {
      if (busy) return;
      busy = true;
      status.textContent = 'A guardar…';
      const buttons = [...result.querySelectorAll('button:not(:disabled), input[type=checkbox]:not(:disabled), select:not(:disabled)')];
      buttons.forEach(button => { button.disabled = true; });
      try {
        const {data, error} = await window.sb.rpc('faturacao_web_registar', {
          p_acao: action,
          p_itens: rows.map(row => ({id: row.id, versao: row.updated_at, preco: amount})),
          p_destinatario: email || null,
          p_previa: reviewed || null,
        });
        if (error) throw error;
        if (!page.isConnected) return;
        if (action === 'prever') {
          displayDraft(data, () => submit('pedido', rows, null, data.body));
          status.textContent = '';
          return;
        }
        await load();
        if (action === 'pedido' && data?.id) {
          result.querySelector(`[data-row="${CSS.escape(rows[0].id)}"] [data-open]`)?.click();
        }
      } catch (error) {
        status.textContent = error.message || 'Não foi possível guardar.';
      } finally {
        busy = false;
        buttons.filter(button => button.isConnected).forEach(button => { button.disabled = false; });
      }
    }

    function displayDraft({body, subject, recipient, prepared}, onConfirm, onOpen) {
      draft.innerHTML = `<section><h2>${prepared ? 'Pedido preparado' : 'Pré-visualização'}</h2>
        <p>Destinatário ${e(recipient || 'Por configurar')}</p>
        <p>${e(subject)}</p><pre style="white-space:pre-wrap;overflow-wrap:anywhere"></pre>
        <div data-draft-actions></div></section>`;
      draft.querySelector('pre').textContent = body;
      const actions = draft.querySelector('[data-draft-actions]');
      const pdf = document.createElement('button');
      pdf.type = 'button';
      pdf.textContent = 'PDF para a Novo Cuidar';
      pdf.onclick = () => abrirPdfPedido(window.open('', '_blank'),{body,subject,recipient});
      if (!dailyBilling) actions.append(pdf, ' ');
      if (onOpen) {
        const link = document.createElement('a');
        link.href = onOpen;
        link.textContent = 'Abrir no email';
        actions.append(link, ' ');
      }
      if (onConfirm) {
        const button = document.createElement('button');
        button.className = 'gc-btn-primary';
        button.type = 'button';
        button.textContent = prepared ? 'Confirmar que enviei o email' : 'Registar pedido para envio';
        button.onclick = onConfirm;
        actions.append(button);
      }
      draft.scrollIntoView({block:'nearest'});
    }

    for (const row of visible) {
      const tr = result.querySelector(`[data-row="${CSS.escape(row.id)}"]`);
      const checkbox = tr.querySelector('[data-select]');
      if (checkbox) checkbox.onchange = () => {
        if (checkbox.checked) selection.add(row.id);
        else selection.delete(row.id);
        refreshSelection();
      };
      const pdfPriceForm = tr.querySelector('[data-pdf-price]');
      if (pdfPriceForm) pdfPriceForm.onsubmit = event => {
        event.preventDefault();
        const amount = parseWebPrice(pdfPriceForm.elements.amount.value);
        if (amount == null) {
          status.textContent = 'Indica um preço positivo com até duas casas decimais.';
          return;
        }
        precosDocumento.set(row.id,amount);
        tr.querySelector('[data-pdf-price-label]').textContent = `${euro(amount)} · Alterar preço`;
        pdfPriceForm.closest('details').open = false;
        status.textContent = '';
      };
      const priceForm = tr.querySelector('[data-price]');
      if (priceForm) {
        const preset = priceForm.elements.preset;
        const custom = priceForm.querySelector('[data-custom]');
        priceForm.onchange = () => {
          custom.hidden = preset.value !== 'outro';
          if (!custom.hidden) custom.focus();
        };
        priceForm.onsubmit = event => {
          event.preventDefault();
          const amount = parseWebPrice(preset.value === 'outro' ? custom.value : preset.value);
          if (amount == null) status.textContent = 'Indique um preço positivo com até duas casas decimais.';
          else submit('preco', [row], amount);
        };
      }
      tr.querySelector('[data-action]')?.addEventListener('click', event => {
        if (window.confirm(`Confirma este movimento de ${euro(price(row))}?`)) submit(event.target.dataset.action, [row]);
      });
      tr.querySelector('[data-issue]')?.addEventListener('click', event => {
        const action = event.currentTarget.dataset.issue;
        if (window.confirm(action === 'emitida' ? 'Recebeu a fatura deste doente?' : 'Voltar a aguardar a fatura deste doente?')) submit(action,[row]);
      });
      tr.querySelector('[data-open]')?.addEventListener('click', () => {
        const entry = ownHistory.get(row.id);
        const snapshot = entry.envio_snapshot;
        const outstanding = visible.filter(item => item.web_pedido_id === row.web_pedido_id && !isSent(ownHistory.get(item.id)));
        const covered = snapshot.items.length === visible.filter(item => item.web_pedido_id === row.web_pedido_id).length;
        displayDraft({...snapshot, prepared:true},
          covered && outstanding.length ? () => submit('envio', outstanding) : null,
          covered && outstanding.length ? billingEmailURL(snapshot.recipient,snapshot.subject,snapshot.body) : null);
        if (covered && !outstanding.length) {
          const batch = visible.filter(item => item.web_pedido_id === row.web_pedido_id);
          if (batch.every(item => !ownHistory.get(item.id)?.recibo_emitido_at)) {
            const correct = document.createElement('button');
            correct.textContent = 'Corrigir envio do pedido';
            correct.onclick = () => {
              if (window.confirm('Voltar a pedido preparado para todos os doentes deste email?')) submit('corrigir_envio',batch);
            };
            draft.querySelector('[data-draft-actions]').append(correct);
          }
        }
        if (!covered) status.textContent = 'Escolha um período que inclua todos os atos deste pedido para registar o envio.';
      });
    }

    if (preview) preview.onclick = () => {
      status.scrollIntoView({block:'nearest'});
      const rows = selectedRows();
      if (new Set(rows.map(row => row.data)).size !== 1) { status.textContent = 'Selecione consultas do mesmo dia.'; return; }
      const request = buildRequest({name:'João Morais Web',start,end,policy:'individual',
        records:rows.map(row => ({...row,agendaBilled:price(row)}))});
      if (request.issues.length) {
        status.textContent = request.issues.join(' ');
        clearDraft();
        return;
      }
      if (billingEmailURL(email)) submit('prever', rows);
      else {
        const blocks = new Map();
        for (const row of rows) {
          const patient = row.patients;
          if (!blocks.has(row.patient_id)) blocks.set(row.patient_id, [
            'Doente: ' + patient.full_name, 'NIF: ' + patient.nif,
            'Morada: ' + patient.address_line1 + ', ' + patient.postal_code + ' ' + patient.city,
          ]);
          blocks.get(row.patient_id).push('Valor da consulta: ' + euro(price(row)));
        }
        const body = ['Bom dia,', 'Peço a emissão de uma fatura por doente.',
          ...Array.from(blocks.values(), lines => lines.join('\n')), 'Obrigado,\nJoão Morais'].join('\n\n');
        displayDraft({body,recipient:null,subject:'Pedido de faturação'});
      }
    };
  }

  load();
}
