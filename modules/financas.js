import { hasSuperAdminUI } from "./global-admin-session.mjs?v=20261220-global-admin";
/* ========================================================
   FINANCAS.JS — Gestão Financeira
   --------------------------------------------------------
   FA — Queries Supabase
      FA.1  loadEntidades()
      FA.2  loadRegistos({ mes, ano })
      FA.3  loadClinicPrices(clinicId)
      FA.4  insertRegisto(payload)
      FA.5  updateRegisto(id, payload)
      FA.6  deleteRegisto(id)

   FB — Helpers
      FB.1  mesLabel(ano, mes)
      FB.2  periodoFromDate(date)
      FB.3  valorParaStatus(apptStatus, financialStatus)
      FB.4  badgeTipo(tipo)
      FB.5  badgeStatus(apptStatus, financialStatus)

   FC — Render principal
      FC.1  renderFinancas()
      FC.2  renderMetrics(registos, entidades)
      FC.3  renderTabelaRegistos(registos, entidades)
      FC.4  renderTabelaEntidades(entidades)

   FD — Modais
      FD.1  openModalNovoRegisto({ entidades, clinicPrices })
      FD.2  openModalEditarRegisto(registo, entidades)
      FD.3  openModalPdfAthletix(mes, ano)

   FE — Boot
      FE.1  initFinancas()
   ======================================================== */

import { G } from "./state.js";
import { bindExternalClinic, openExternalAgendaImages } from "./rendimentos-externas.js";
import { emailURL } from "./agenda-contactos.js";
import { lisbonDay, monthBounds, ACCOUNTANT } from "./agenda-fecho-model.js";
import { buildMonthlyInvoice, monthlyInvoiceText, monthlyInvoiceHTML, internalActivityBody, emissaoMensalEmAtraso } from "./faturacao-mensal.js";
import { renderRendimentosDashboard, buildReciboMensalHTML, renderEstadoFaturacao } from "./rendimentos-dashboard.js?v=20261221-close-layout";
import { escapeHtml } from "./helpers.js";
import { canViewAgendaFinance } from "./agenda-permissoes.js?v=20261220-global-admin";

/* ==== FA — Queries Supabase ==== */

/* ---- FA.1 — loadEntidades ---- */
async function loadEntidades() {
  const { data, error } = await window.sb
    .from("entidades_financeiras")
    .select("*")
    .eq("ativa", true)
    .order("nome", { ascending: true });
  if (error) throw error;
  return data || [];
}

async function loadFinancasPages(query) {
  const rows = [];
  for (let offset=0;;offset+=500) {
    const {data,error} = await query().range(offset,offset+499);
    if (error) throw error;
    rows.push(...(data||[]));
    if ((data||[]).length<500) return rows;
  }
}

/* ---- FA.2 — loadRegistos ---- */
async function loadRegistos({ mes, ano, dataIni, dataFim, allPages = false } = {}) {
  let inicio, fim;
  if (dataIni && dataFim) {
    inicio = dataIni;
    // fim é inclusivo — adicionar 1 dia
    const d = new Date(dataFim + "T00:00:00");
    d.setDate(d.getDate() + 1);
    fim = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  } else {
    inicio = `${ano}-${String(mes).padStart(2, "0")}-01`;
    const mesFim = mes === 12 ? 1 : mes + 1;
    const anoFim = mes === 12 ? ano + 1 : ano;
    fim = `${anoFim}-${String(mesFim).padStart(2, "0")}-01`;
  }

  const query = () => window.sb
    .from("registos_financeiros")
    .select(`
      *,
      entidades_financeiras ( nome, tipo, gera_pdf_consulta, valor_faturado ),
      patients ( full_name, nif, sns, address_line1, postal_code, city, insurance_provider, insurance_policy_number )
    `)
    .gte("data", inicio)
    .lt("data", fim)
    .order("data", { ascending: false }).order("id");
  if (allPages) return loadFinancasPages(query);
  const { data, error } = await query();
  if (error) throw error;
  return data || [];
}

/* ---- FA.3 — loadClinicPrices ---- */
async function loadClinicPrices(clinicId) {
  if (!clinicId) return [];
  const { data, error } = await window.sb
    .from("clinic_prices")
    /* preco_doente acrescentado para o cálculo de "Valor faturado" do Panorama
       Geral / Detalhe da Clínica — ver FB.3c resolveFaturado(). Só leitura,
       nenhum consumidor ainda usa este campo (Fase 0). */
    .select("procedure_type, price, preco_doente")
    .eq("clinic_id", clinicId)
    .order("procedure_type", { ascending: true });
  if (error) throw error;
  return data || [];
}

/* ---- FA.4 — insertRegisto ---- */
async function insertRegisto(payload) {
  const { data, error } = await window.sb
    .from("registos_financeiros")
    .insert(payload)
    .select("*")
    .limit(1);
  if (error) throw error;
  return data?.[0] || null;
}

/* ---- FA.5 — updateRegisto ---- */
async function updateRegisto(id, payload) {
  const { error } = await window.sb
    .from("registos_financeiros")
    .update(payload)
    .eq("id", id);
  if (error) throw error;
}

/* ---- FA.6 — deleteRegisto ---- */
async function deleteRegisto(id) {
  const { error } = await window.sb
    .from("registos_financeiros")
    .delete()
    .eq("id", id);
  if (error) throw error;
}

/* ---- FA.7 — loadPresencas ---- */
async function loadPresencas({ mes, ano, dataIni, dataFim, allPages = false } = {}) {
  let inicio, fim;
  if (dataIni && dataFim) {
    inicio = dataIni;
    const d = new Date(dataFim + "T00:00:00");
    d.setDate(d.getDate() + 1);
    fim = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  } else {
    inicio = `${ano}-${String(mes).padStart(2,"0")}-01`;
    const mesFim = mes === 12 ? 1 : mes + 1;
    const anoFim = mes === 12 ? ano + 1 : ano;
    fim = `${anoFim}-${String(mesFim).padStart(2,"0")}-01`;
  }
  const query = () => window.sb
    .from("presencas")
    .select("*")
    .gte("data_inicio", inicio)
    .lt("data_inicio", fim)
    .order("data_inicio", { ascending: false }).order("id");
  if (allPages) return loadFinancasPages(query);
  const { data, error } = await query();
  if (error) throw error;
  return data || [];
}

/* ============================================================
   PASSO 3.1 — Função-fonte do novo fecho mensal (Caminho B)
   ------------------------------------------------------------
   ONDE COLAR:  modules/financas.js
   POSIÇÃO:     dentro da secção "FA — Queries Supabase",
                LOGO A SEGUIR à função FA.7 loadPresencas()
                (por volta da linha 157, depois do bloco de presenças).

   O QUE FAZ:   chama a RPC fecho_mensal(ano, mes) no Supabase e
                devolve as 3 zonas já calculadas (acto / avença /
                diária-módulo). NÃO substitui nada — é função nova.

   NÃO APAGAR:  nenhuma função existente. Esta é puramente aditiva.
   ============================================================ */

/* ---- FA.8 — loadFechoAgenda ----
   Lê o fecho do mês direto da agenda (appointments), via RPC.
   Devolve array de linhas: { fonte, tipo, clinic_id, entidade_id,
   efectivadas, faltou, por_fechar, dispensadas, eur, eur_perdido } */
async function loadFechoAgenda({ ano, mes }) {
  const { data, error } = await window.sb.rpc("fecho_mensal", {
    p_ano: Number(ano),
    p_mes: Number(mes),
  });
  if (error) throw error;
  return data || [];
}

/* ---- FA.9 — insertPresenca ---- */
async function insertPresenca(payload) {
  const { data, error } = await window.sb
    .from("presencas").insert(payload).select("*").limit(1);
  if (error) throw error;
  return data?.[0] || null;
}

/* ---- FA.9 — updatePresenca ---- */
async function updatePresenca(id, payload) {
  const { error } = await window.sb
    .from("presencas").update(payload).eq("id", id);
  if (error) throw error;
}

/* ---- FA.10 — deletePresenca ---- */
async function deletePresenca(id) {
  const { error } = await window.sb
    .from("presencas").delete().eq("id", id);
  if (error) throw error;
}

/* ---- FA.11 — controlo administrativo de faturação (separado dos honorários) ---- */
async function loadControloFaturacao({ mes, ano, dataIni, dataFim, allPages = false } = {}) {
  let inicio, fim;
  if (dataIni && dataFim) {
    inicio = dataIni;
    const d = new Date(dataFim + "T00:00:00");
    d.setDate(d.getDate() + 1);
    fim = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  } else {
    inicio = `${ano}-${String(mes).padStart(2, "0")}-01`;
    const mesFim = mes === 12 ? 1 : mes + 1;
    const anoFim = mes === 12 ? ano + 1 : ano;
    fim = `${anoFim}-${String(mesFim).padStart(2, "0")}-01`;
  }
  const query = () => window.sb
    .from("controlo_faturacao")
    .select("*")
    .gte("data_referencia", inicio)
    .lt("data_referencia", fim).order("data_referencia").order("entidade_id").order("granularidade").order("chave");
  if (allPages) return loadFinancasPages(query);
  const { data, error } = await query();
  if (error) throw error;
  return data || [];
}

async function gravarEstadoFaturacao(payload, confirmarRecibo = false) {
  const agora = new Date().toISOString();
  const linha = { ...payload };
  if (linha.estado === "enviado_contabilista") linha.enviado_contabilista_at = agora;
  if (linha.estado === "recibo_emitido" || confirmarRecibo) linha.recibo_emitido_at = agora;
  if (linha.estado === "pago" && !confirmarRecibo) linha.pago_at = agora;
  const { error } = await window.sb
    .from("controlo_faturacao")
    .upsert(linha, { onConflict: "entidade_id,granularidade,chave" });
  if (error) throw error;
}

/* ==== FB — Helpers ==== */

/* ---- FB.1 — mesLabel ---- */
function mesLabel(ano, mes) {
  const meses = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho",
                 "Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];
  return `${meses[mes - 1]} ${ano}`;
}

/* ---- FB.2 — periodoFromDate ---- */
function periodoFromDate(date) {
  const d = date instanceof Date ? date : new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/* ---- FB.3 — valorParaStatus ---- */
/* Só conta (valor > 0) se apptStatus = done e financial_status = normal */
function contaParaTotal(apptStatus, financialStatus) {
  if (financialStatus === "honorarios_dispensados") return false;
  return String(apptStatus || "").toLowerCase() === "done";
}

/* ============================================================
   PANORAMA GERAL / DETALHE DA CLÍNICA — Fase 0 (funções puras,
   aditivas, sem nenhum consumidor ainda). Não alteram o cálculo
   de registos_financeiros.valor (honorário médico), que continua
   a vir sempre da BD tal como hoje.
   ============================================================ */

/* ---- FB.3b — normalizarActo ----
   Replica exactamente a normalização feita pelo trigger Postgres
   sync_appointment_to_financeiro() (confirmado em produção em 2026-08-23):
     TRIM(REGEXP_REPLACE(texto, '[^\w\sÀ-ɏ/áéíóú...]', '', 'g'))
   Remove emojis/símbolos, mantém letras/dígitos/acentos/espaços/"/", depois
   apara espaços nas pontas. Preserva capitalização — a comparação entre
   valores normalizados é sempre feita em minúsculas por quem consome esta
   função (tal como o trigger faz com LOWER() na query de clinic_prices).
   Necessário porque nem todo o tipo_acto em produção já vem limpo (ex.:
   existe pelo menos 1 registo legado "📌 Outro", gravado pelo trigger antigo
   fn_auto_registo_financeiro, que não normaliza). */
function normalizarActo(texto) {
  return String(texto || "")
    .replace(/[^\w\sÀ-ɏ/]/g, "")
    .trim();
}

/* ---- FB.3c — resolveFaturado ----
   Determina o "Valor faturado" de um registo para apresentação (Panorama
   Geral / Detalhe da Clínica). NUNCA toca em registos_financeiros.valor
   (o honorário médico, que continua a ser a fonte única do cálculo
   financeiro existente) — isto é só uma leitura adicional, não persistida.

   Ordem de resolução:
     1) registo.valor_faturado — snapshot do preço ao doente no momento
        em que o registo financeiro foi criado.
     2) Entidade sem clinic_id, tipo 'avenca', ou tipo_acto = 'Avença
        mensal' → é um valor fixo passe-through: faturado = honorário,
        resultado = 0. Não há clinic_prices para avenças.
     3) Cruzamento normalizado (normalizarActo + comparação
        case-insensitive, tal como o trigger faz com LOWER()) contra
        clinicPricesByProc — mapa já preparado por quem chama esta função,
        chave = normalizarActo(procedure_type).toLowerCase().
     4) Sem linha correspondente OU preco_doente null (caso real em
        produção: ex. "Revalidação de tratamentos" tem price=0 mas
        preco_doente=null; os actos da Liga têm price=0/preco_doente=null
        de propósito, porque são cobertos pela avença) → indisponível.
        NUNCA devolve 0€ neste caso — quem apresenta mostra "—"/"por
        confirmar", nunca um valor que pareça um facto.

   registo   — linha de registos_financeiros (com .valor e .tipo_acto)
   entidade  — a entidades_financeiras correspondente (.clinic_id, .tipo)
   clinicPricesByProc — objecto { chaveNormalizada: { preco_doente, price } } */
function resolveFaturado(registo, entidade, clinicPricesByProc) {
  const honorario = Number(registo?.valor || 0);

  if (registo?.web_preco_pendente) return { valor: null, honorario, origem: "indisponivel" };

  if (registo?.valor_faturado != null) {
    return { valor: Number(registo.valor_faturado), honorario, origem: "historico" };
  }

  const isAvenca = !entidade?.clinic_id
    || entidade?.tipo === "avenca"
    || registo?.tipo_acto === "Avença mensal";
  if (isAvenca) {
    return { valor: honorario, honorario, origem: "avenca" };
  }

  const chave = normalizarActo(registo?.tipo_acto).toLowerCase();
  const preco = clinicPricesByProc ? clinicPricesByProc[chave] : null;
  if (!preco || preco.preco_doente == null) {
    return { valor: null, honorario, origem: "indisponivel" };
  }
  return { valor: Number(preco.preco_doente), honorario, origem: "atual" };
}

/* ---- FB.3d — buildClinicPricesByProc ----
   Constrói o mapa de lookup usado por resolveFaturado a partir do array
   devolvido por loadClinicPrices(clinicId). Chave normalizada da mesma
   forma que o tipo_acto, para o cruzamento bater certo em ambos os lados. */
function buildClinicPricesByProc(clinicPrices) {
  const out = {};
  (clinicPrices || []).forEach(cp => {
    const chave = normalizarActo(cp.procedure_type).toLowerCase();
    out[chave] = cp;
  });
  return out;
}

/* ---- FB.3e — classificarAto ----
   Classifica um tipo_acto numa das 6 categorias fixas usadas na secção
   "Produção" do Detalhe da Clínica (Primeira Consulta / Reavaliação /
   Teleconsulta / PRP / Visco / Outros). Mapa calibrado com os valores
   reais hoje em registos_financeiros.tipo_acto (confirmado em produção
   em 2026-08-23): "Primeira Consulta", "Consulta de Reavaliação",
   "Teleconsulta", "Plasma Rico em Plaquetas", "Viscossuplementação",
   "Outro", "Avença mensal", "Revalidação de tratamentos", "Relatórios".
   Tipos não reconhecidos (incluindo entradas manuais de texto livre,
   ex. "Relatórios") caem em "Outros" — nunca falha. */
const CLASSIFICACAO_ATO = {
  "primeira consulta": "Primeira Consulta",
  "consulta de reavaliação": "Reavaliação",
  "reavaliação": "Reavaliação",
  "teleconsulta": "Teleconsulta",
  "plasma rico em plaquetas": "PRP",
  "prp": "PRP",
  "viscossuplementação": "Visco",
};
function classificarAto(tipoActo) {
  const chave = normalizarActo(tipoActo).toLowerCase();
  return CLASSIFICACAO_ATO[chave] || "Outros";
}

/* ---- FB.7 — agrupamento por semana ISO (Contabilidade) ---- */
function semanaLabel(inicio, fim) {
  const a = new Date(inicio + "T00:00:00"), b = new Date(fim + "T00:00:00");
  const ms = d => d.toLocaleString("pt-PT", { month: "short" }).replace(".", "");
  if (a.getMonth() === b.getMonth()) return `${a.getDate()}–${b.getDate()} ${ms(b)}`;
  return `${a.getDate()} ${ms(a)}–${b.getDate()} ${ms(b)}`;
}
function semanaInfo(dateStr) {
  const d = new Date(dateStr + "T00:00:00");
  const dow = (d.getDay() + 6) % 7;
  const monday = new Date(d); monday.setDate(d.getDate() - dow);
  const sunday = new Date(monday); sunday.setDate(monday.getDate() + 6);
  const fmt = x => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
  const th = new Date(monday); th.setDate(monday.getDate() + 3);
  const ys = new Date(th.getFullYear(), 0, 1);
  const semana = Math.ceil((((th - ys) / 86400000) + 1) / 7);
  const inicio = fmt(monday), fim = fmt(sunday);
  return { chave: `${th.getFullYear()}-W${String(semana).padStart(2, "0")}`, inicio, fim, ano: th.getFullYear(), semana, label: semanaLabel(inicio, fim) };
}
function agruparPorSemana(registos) {
  const mapa = {};
  (registos || []).forEach(r => {
    if (!r.data) return;
    if (r.tipo_acto === "Avença mensal") return;
    if ((r.entidades_financeiras?.tipo || "") === "avenca") return;
    if (!contaParaTotal(r.appt_status, r.financial_status)) return;
    const s = semanaInfo(r.data);
    if (!mapa[s.chave]) mapa[s.chave] = { ...s, total: 0, n: 0, porTipo: {}, registos: [] };
    const g = mapa[s.chave]; const v = Number(r.valor || 0);
    g.total += v; g.n += 1; g.registos.push(r);
    const ta = r.tipo_acto || "—";
    if (!g.porTipo[ta]) g.porTipo[ta] = { n: 0, valor: 0 };
    g.porTipo[ta].n += 1; g.porTipo[ta].valor += v;
  });
  return Object.values(mapa).sort((a, b) => a.inicio < b.inicio ? -1 : 1);
}
function agruparPorDia(regs) {
  const m = {};
  (regs || []).forEach(r => {
    if (r.tipo_acto === "Avença mensal") return;
    if (!contaParaTotal(r.appt_status, r.financial_status)) return;
    if (!r.patients) return;
    const d = r.data; if (!d) return;
    if (!m[d]) m[d] = { data: d, label: new Date(d + "T00:00:00").toLocaleDateString("pt-PT"), n: 0, total: 0 };
    m[d].n++; m[d].total += Number(r.valor || 0);
  });
  return Object.values(m).sort((a, b) => a.data < b.data ? 1 : -1);
}

/* ---- FB.8 — cartões da Contabilidade ---- */
function gcContabTog(id, el) {
  const d = document.getElementById(id); if (!d) return;
  const aberto = d.style.display !== "none";
  d.style.display = aberto ? "none" : "block";
  const c = el.querySelector(".contab-chev");
  if (c) c.style.transform = aberto ? "rotate(0deg)" : "rotate(180deg)";
}
window.gcContabTog = gcContabTog;
function _resumoContab(entidades, regs, presencas) {
  const _pVal = p => Number(p.valor_manual != null ? p.valor_manual : (p.valor_calculado || 0));
  const clinicas = {}, externas = [];
  (entidades || []).forEach(e => {
    if (e.clinic_id) {
      const c = clinicas[e.clinic_id] || (clinicas[e.clinic_id] = { clinic_id: e.clinic_id, nome: "", acto: [], avenca: [], geraPdf: false });
      (e.tipo === "avenca" ? c.avenca : c.acto).push(e);
      if (e.gera_pdf_consulta) c.geraPdf = true;
      c.nome = (G.clinicsById && G.clinicsById[e.clinic_id]?.name) || e.nome.split("—")[0].trim();
    } else externas.push(e);
  });
  const out = { porSemana: [], porDoente: [], externas: [] };
  Object.values(clinicas).forEach(c => {
    const ids = new Set([...c.acto, ...c.avenca].map(e => e.id));
    const regsC = regs.filter(r => ids.has(r.entidade_id));
    const semanas = agruparPorSemana(regsC);
    const avenca = regsC.filter(r => r.tipo_acto === "Avença mensal" && contaParaTotal(r.appt_status, r.financial_status)).reduce((s, r) => s + Number(r.valor || 0), 0);
    const totalMes = semanas.reduce((s, w) => s + w.total, 0) + avenca;
    const soAvenca = (c.acto.length === 0) || (semanas.length === 0 && avenca > 0);
    const linha = { nome: c.nome, clinic_id: c.clinic_id, semanas, dias: agruparPorDia(regsC), avenca, totalMes, geraPdf: c.geraPdf };
    if (soAvenca) out.externas.push(linha);
    else if (c.geraPdf) out.porDoente.push(linha);
    else out.porSemana.push(linha);
  });
  externas.forEach(e => {
    const regsE = regs.filter(r => r.entidade_id === e.id && contaParaTotal(r.appt_status, r.financial_status));
    const totalRegs = regsE.reduce((s, r) => s + Number(r.valor || 0), 0);
    const avSum = regsE.filter(r => r.tipo_acto === "Avença mensal").reduce((s, r) => s + Number(r.valor || 0), 0);
    const presE = (presencas || []).filter(p => p.entidade_id === e.id && p.financial_status !== "honorarios_dispensados");
    const totalPres = presE.reduce((s, p) => s + _pVal(p), 0);
    out.externas.push({ nome: e.nome, entId: e.id, avenca: avSum, totalMes: totalRegs + totalPres, semanas: [] });
  });
  out.externas.sort((a, b) => { const av = a.avenca > 0 ? 1 : 0, bv = b.avenca > 0 ? 1 : 0; if (av !== bv) return bv - av; return (b.avenca || 0) - (a.avenca || 0); });
  return out;
}
function cartoesContabHTML(entidades, regs, presencas) {
  const eur = v => Number(v || 0).toLocaleString("pt-PT", { style: "currency", currency: "EUR" });
  const r = _resumoContab(entidades, regs, presencas);
  const slug = s => "dc_" + String(s).replace(/\W+/g, "");
  const cartaoSemana = (c) => {
    const id = slug(c.nome);
    const alfra = /alfra/i.test(c.nome);
    const linhas = c.semanas.map(w => {
      const tipos = Object.entries(w.porTipo || {}).map(([k, v]) => `${v.n}× ${k}`).join(" · ");
      return `<div style="display:flex;justify-content:space-between;align-items:center;padding:7px 0;border-top:0.5px solid #eef2f7;">
        <div><div style="font-size:13px;color:#334155;">${w.label}</div><div style="font-size:11px;color:#94a3b8;">${escapeHtml(tipos)}</div></div>
        <div style="display:flex;align-items:center;gap:10px;"><span style="font-size:13px;font-weight:700;color:#0f2d52;">${eur(w.total)}</span><button class="gc-btn-sm" onclick="gcContabPdf('semana','${c.clinic_id}','${w.chave}')">PDF semana</button></div>
      </div>`;
    }).join("");
    const av = c.avenca > 0 ? `<div style="display:flex;justify-content:space-between;align-items:center;padding:8px 10px;margin-top:7px;background:#fef9ec;border-radius:8px;">
        <span style="display:flex;align-items:center;gap:6px;font-size:12px;font-weight:600;color:#854F0B;"><i class="ti ti-lock" style="font-size:14px;"></i> ${alfra?'Direção Clínica':'Direção / avença · só no PDF mês'}</span>
        <span style="font-size:13px;font-weight:700;color:#854F0B;">${eur(c.avenca)}</span></div>` : "";
    return `<div style="border:0.5px solid #e2e8f0;border-radius:12px;overflow:hidden;background:#fff;">
      <div onclick="gcContabTog('${id}',this)" style="cursor:pointer;display:flex;align-items:center;gap:7px;padding:10px 12px 0;">
        <i class="ti ti-chevron-down contab-chev" style="font-size:15px;color:#94a3b8;transition:transform .15s;flex-shrink:0;"></i>
        <div style="min-width:0;"><div style="font-size:13px;font-weight:700;color:#0f2d52;">${escapeHtml(c.nome)}</div><div style="font-size:10px;color:#94a3b8;">${c.semanas.length} sem${c.avenca > 0 ? " + avença" : ""}</div></div>
      </div>
      <div style="display:flex;align-items:center;justify-content:space-between;padding:4px 12px 10px;">
        <span style="font-size:15px;font-weight:800;color:#1a56db;">${eur(c.totalMes)}</span>
        <button class="gc-btn-sm" onclick="event.stopPropagation();gcContabPdf('mes','${c.clinic_id}')">PDF mês</button>
      </div>
      <div id="${id}" style="display:none;padding:0 12px 11px;">${linhas}${av}</div>
    </div>`;
  };
  const linhaDoente = (c) => {
    if (!(c.totalMes > 0)) return `<div style="border:0.5px solid #e2e8f0;border-radius:12px;background:#fff;padding:10px 12px;"><div style="font-size:13px;font-weight:700;color:#0f2d52;">${escapeHtml(c.nome)}</div><div style="font-size:11px;color:#cbd5e1;margin-top:6px;">Sem consultas este mês</div></div>`;
    const id = "dd_" + String(c.clinic_id).replace(/\W+/g, "");
    const dias = (c.dias || []).map(d => `<div style="display:flex;justify-content:space-between;align-items:center;padding:7px 0;border-top:0.5px solid #eef2f7;"><div style="font-size:13px;color:#334155;">${d.label} · ${d.n} consulta(s)</div><div style="display:flex;align-items:center;gap:10px;"><span style="font-size:13px;font-weight:700;color:#0f2d52;">${eur(d.total)}</span><button class="gc-btn-sm" onclick="gcContabPdf('doente-dia','${c.clinic_id}','${d.data}')">PDF doentes</button></div></div>`).join("");
    return `<div style="border:0.5px solid #e2e8f0;border-radius:12px;background:#fff;overflow:hidden;">
      <div onclick="gcContabTog('${id}',this)" style="cursor:pointer;display:flex;align-items:center;gap:7px;padding:10px 12px 0;">
        <i class="ti ti-chevron-down contab-chev" style="font-size:15px;color:#94a3b8;transition:transform .15s;flex-shrink:0;"></i>
        <div style="min-width:0;"><div style="font-size:13px;font-weight:700;color:#0f2d52;">${escapeHtml(c.nome)}</div><div style="font-size:10px;color:#94a3b8;">${(c.dias || []).length} dia(s)</div></div>
      </div>
      <div style="display:flex;align-items:center;justify-content:space-between;padding:4px 12px 10px;">
        <span style="font-size:15px;font-weight:800;color:#1a56db;">${eur(c.totalMes)}</span>
        <button class="gc-btn-sm" onclick="event.stopPropagation();gcContabPdf('doente','${c.clinic_id}')">PDF doentes</button>
      </div>
      <div id="${id}" style="display:none;padding:0 12px 11px;">${dias}</div>
    </div>`;
  };
  const linhaExterna = (c) => `<div style="border:0.5px solid #e2e8f0;border-radius:12px;background:#fff;padding:10px 12px;">
      <div style="font-size:13px;font-weight:600;color:#334155;line-height:1.25;min-height:32px;">${escapeHtml(c.nome)}</div>
      <div style="display:flex;align-items:center;justify-content:space-between;margin-top:6px;">
        <span style="font-size:15px;font-weight:800;color:#0f2d52;">${eur(c.totalMes)}</span>
        <button class="gc-btn-sm" onclick="gcContabPdf('externa','${c.entId}')">PDF</button>
      </div>
    </div>`;
  const sec = (titulo, icon, inner) => inner ? `<div style="font-size:11px;font-weight:700;color:#94a3b8;text-transform:uppercase;letter-spacing:.05em;margin:14px 0 8px;display:flex;align-items:center;gap:6px;"><i class="ti ${icon}" style="font-size:14px;"></i>${titulo}</div>${inner}` : "";
  const sPorSemana = r.porSemana.length ? `<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;align-items:start;">${r.porSemana.map(cartaoSemana).join("")}</div>` : "";
  const sPorDoente = r.porDoente.length ? `<div style="display:grid;grid-template-columns:repeat(2,1fr);gap:8px;align-items:start;">${r.porDoente.map(linhaDoente).join("")}</div>` : "";
  const sExternas = r.externas.length ? `<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;align-items:start;">${r.externas.map(linhaExterna).join("")}</div>` : "";
  return `<div style="margin-bottom:18px;">
    ${sec("Por semana — sem doentes", "ti-building-hospital", sPorSemana)}
    ${sec("Por doente — com NIF", "ti-user", sPorDoente)}
    ${sec("Avença fixa & externas", "ti-repeat", sExternas)}
  </div>`;
}

/* ---- FB.9 — PDF agregado por tipo (Contabilidade 3c) ---- */
let _contabCache = null;
function porTipoDe(regs) {
  const t = {};
  (regs || []).forEach(r => {
    if (r.tipo_acto === "Avença mensal") return;
    if (!contaParaTotal(r.appt_status, r.financial_status)) return;
    const k = r.tipo_acto || "—";
    if (!t[k]) t[k] = { n: 0, valor: 0 };
    t[k].n++; t[k].valor += Number(r.valor || 0);
  });
  return t;
}
function openPdfAgregado({ titulo, subtitulo, porTipo }) {
  const eur = v => Number(v || 0).toLocaleString("pt-PT", { style: "currency", currency: "EUR" });
  const entries = Object.entries(porTipo || {});
  if (entries.length === 0) { alert("Sem actos realizados no período seleccionado."); return; }
  const linhas = entries.map(([k, v]) => `<tr><td>${escapeHtml(k)}</td><td style="text-align:center;">${v.n}</td><td style="text-align:right;font-weight:700;">${eur(v.valor)}</td></tr>`).join("");
  const total = entries.reduce((s, [, v]) => s + v.valor, 0);
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(titulo)} — ${escapeHtml(subtitulo)}</title>
    <style>body{font-family:Arial,sans-serif;font-size:12px;color:#0f172a;margin:40px;margin-top:90px}h1{font-size:18px;font-weight:900;color:#0f2d52;margin-bottom:4px}.sub{font-size:13px;color:#64748b;margin-bottom:24px}table{width:100%;border-collapse:collapse}th{font-size:10px;font-weight:700;color:#94a3b8;text-transform:uppercase;letter-spacing:.05em;padding:8px 10px;border-bottom:2px solid #0f2d52;text-align:left}td{padding:8px 10px;border-bottom:0.5px solid #e2e8f0}.total{text-align:right;font-weight:900;font-size:15px;color:#0f2d52;padding:12px;border-top:2px solid #0f2d52}.print-bar{position:fixed;top:0;left:0;right:0;background:#0f2d52;color:#fff;padding:12px 24px;display:flex;align-items:center;gap:16px;font-size:13px;z-index:999}.print-bar button{background:#fff;color:#0f2d52;border:none;border-radius:7px;padding:8px 20px;font-size:14px;font-weight:700;cursor:pointer}.print-bar .hint{font-size:12px;opacity:.8}@media print{.print-bar{display:none}body{margin:20px}}</style>
    </head><body>
    <div class="print-bar"><button onclick="window.print()">🖨️ Imprimir / Guardar como PDF</button><span class="hint">No diálogo, escolha Destino → Guardar como PDF</span></div>
    <h1>${escapeHtml(titulo)}</h1><div class="sub">${escapeHtml(subtitulo)} · Dr. João Morais · Para contabilista</div>
    <table><thead><tr><th>Tipo de acto</th><th style="text-align:center;">Nº</th><th style="text-align:right;">Valor</th></tr></thead><tbody>${linhas}</tbody></table>
    <div class="total">Total: ${eur(total)}</div></body></html>`;
  const w = window.open("", "_blank"); if (w) w.document.write(html);
}
function openPdfMesPorSemana({ titulo, subtitulo, semanas, avenca }) {
  const eur = v => Number(v || 0).toLocaleString("pt-PT", { style: "currency", currency: "EUR" });
  if (!semanas || semanas.length === 0) { if (!(avenca > 0)) { alert("Sem actos realizados no período."); return; } }
  const blocos = (semanas || []).map(w => {
    const linhas = Object.entries(w.porTipo || {}).map(([k, v]) =>
      `<tr><td>${escapeHtml(k)}</td><td style="text-align:center;width:60px;">${v.n}</td><td style="text-align:right;width:110px;font-weight:700;">${eur(v.valor)}</td></tr>`).join("");
    return `<div class="wk"><div class="wk-h"><span>${escapeHtml(w.label)}</span><span>${eur(w.total)}</span></div><table><tbody>${linhas}</tbody></table></div>`;
  }).join("");
  const totalSemanas = (semanas || []).reduce((s, w) => s + w.total, 0);
  const avLinha = avenca > 0 ? `<div class="av"><span><b>Direção clínica / Avença mensal</b> · só mensal</span><span>${eur(avenca)}</span></div>` : "";
  const total = totalSemanas + (avenca > 0 ? avenca : 0);
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(titulo)} — ${escapeHtml(subtitulo)}</title>
    <style>body{font-family:Arial,sans-serif;font-size:12px;color:#0f172a;margin:40px;margin-top:90px}h1{font-size:18px;font-weight:900;color:#0f2d52;margin-bottom:4px}.sub{font-size:13px;color:#64748b;margin-bottom:24px}.wk{margin-bottom:14px}.wk-h{display:flex;justify-content:space-between;font-size:13px;font-weight:800;color:#0f2d52;padding:6px 0;border-bottom:1.5px solid #0f2d52}table{width:100%;border-collapse:collapse}td{padding:6px 4px;border-bottom:0.5px solid #e2e8f0}.av{display:flex;justify-content:space-between;font-size:13px;color:#854F0B;background:#fef9ec;padding:10px;border-radius:6px;margin-top:8px}.total{text-align:right;font-weight:900;font-size:16px;color:#0f2d52;padding:14px 4px;border-top:2px solid #0f2d52;margin-top:8px}.print-bar{position:fixed;top:0;left:0;right:0;background:#0f2d52;color:#fff;padding:12px 24px;display:flex;align-items:center;gap:16px;font-size:13px;z-index:999}.print-bar button{background:#fff;color:#0f2d52;border:none;border-radius:7px;padding:8px 20px;font-size:14px;font-weight:700;cursor:pointer}.print-bar .hint{font-size:12px;opacity:.8}@media print{.print-bar{display:none}body{margin:20px}}</style>
    </head><body>
    <div class="print-bar"><button onclick="window.print()">🖨️ Imprimir / Guardar como PDF</button><span class="hint">No diálogo, escolha Destino → Guardar como PDF</span></div>
    <h1>${escapeHtml(titulo)}</h1><div class="sub">${escapeHtml(subtitulo)} · Dr. João Morais · Para contabilista</div>
    ${blocos}${avLinha}
    <div class="total">Total do mês: ${eur(total)}</div></body></html>`;
  const w = window.open("", "_blank"); if (w) w.document.write(html);
}
function isDirecaoClinica(entidade) {
  return entidade.tipo === "avenca" && /dire[cç][cç]?[aã]o cl[ií]nica/i.test(entidade.nome);
}

window.gcContabPdf = function (mode, key, wk) {
  const cache = _contabCache; if (!cache) return;
  const { entidades, registos, periodoLabel, presencas } = cache;
  if (mode === "externa") {
    const e = entidades.find(x => x.id === key); if (!e) return;
    const pt = porTipoDe(registos.filter(r => r.entidade_id === key));
    const avRegs = registos.filter(r => r.entidade_id === key && r.tipo_acto === "Avença mensal" && contaParaTotal(r.appt_status, r.financial_status));
    if (avRegs.length) pt["Avença mensal"] = { n: avRegs.length, valor: avRegs.reduce((s, r) => s + Number(r.valor || 0), 0) };
    (presencas || []).filter(p => p.entidade_id === key && p.financial_status !== "honorarios_dispensados").forEach(p => {
      const v = Number(p.valor_manual != null ? p.valor_manual : (p.valor_calculado || 0));
      const k = (p.descricao && p.descricao.trim()) ? p.descricao.trim() : (p.tipo === "dia" ? "Dia de consultas" : "Diárias");
      if (!pt[k]) pt[k] = { n: 0, valor: 0 };
      pt[k].n += (p.num_dias || 1); pt[k].valor += v;
    });
    return openPdfAgregado({ titulo: e.nome, subtitulo: periodoLabel, porTipo: pt });
  }
  const ents = entidades.filter(x => x.clinic_id === key);
  const ids = new Set(ents.map(x => x.id));
  const nome = (G.clinicsById && G.clinicsById[key]?.name) || (ents[0]?.nome.split("—")[0].trim()) || "Clínica";
  const alfra = /alfra/i.test(nome);
  const direcaoIds = new Set(ents.filter(isDirecaoClinica).map(ent=>ent.id));
  const avencas = registos.filter(r => ids.has(r.entidade_id) && r.tipo_acto === "Avença mensal" && contaParaTotal(r.appt_status, r.financial_status));
  if (alfra && mode === "mes") {
    const w = window.open("", "_blank");
    if (!w) { alert("Permite a abertura do documento neste navegador."); return; }
    const linhas = registos.filter(r=>ids.has(r.entidade_id) &&
      (r.tipo_acto==="Avença mensal" ? direcaoIds.has(r.entidade_id) : !direcaoIds.has(r.entidade_id)));
    w.document.write(buildReciboMensalHTML({entidade:{nome},registos:linhas,mes:periodoLabel,
      eur:pgEur,escape:escapeHtml,contaParaTotal,nomeAvença:r=>ents.find(e=>e.id===r.entidade_id)?.nome}));
    w.document.close();
    return;
  }
  const avenca = alfra ? 0 : avencas.reduce((sum,row)=>sum+Number(row.valor||0),0);
  let regsSel = registos.filter(r=>ids.has(r.entidade_id) && (!alfra || (r.tipo_acto!=="Avença mensal" && !direcaoIds.has(r.entidade_id))));
  if (mode === "doente" || mode === "doente-dia") {
    let rs = regsSel, lbl = periodoLabel;
    if (mode === "doente-dia") { rs = rs.filter(r => r.data === wk); lbl = "Dia " + (rs[0] ? new Date(rs[0].data + "T00:00:00").toLocaleDateString("pt-PT") : wk); }
    return openPdfContabilista(rs, nome, lbl);
  }
  if (mode === "semana") {
    regsSel = regsSel.filter(r => semanaInfo(r.data).chave === wk);
    const lbl = regsSel[0] ? semanaInfo(regsSel[0].data).label : wk;
    return openPdfAgregado({ titulo: nome, subtitulo: `Semana ${lbl} · ${periodoLabel}`, porTipo: porTipoDe(regsSel) });
  }
  const semanas = agruparPorSemana(regsSel);
  return openPdfMesPorSemana({ titulo: nome, subtitulo: `${periodoLabel} · por semana`, semanas, avenca });
};

/* ---- FB.6 — estadoAvenca ---- */
function badgeEstadoAvenca(status) {
  if (status === "pago")           return { label: "✓ Pago",           cls: "pago" };
  if (status === "recibo_enviado") return { label: "✓ Recibo enviado", cls: "enviado" };
  return { label: "Pendente", cls: "" };
}

async function toggleEstadoAvenca(registoId, campoActual, onRefresh) {
  const next = campoActual === "normal"          ? "recibo_enviado"
             : campoActual === "recibo_enviado"  ? "pago"
             : "pago";
  const { error } = await window.sb
    .from("registos_financeiros")
    .update({ financial_status: next })
    .eq("id", registoId);
  if (error) { alert("Erro: " + error.message); return; }
  if (typeof onRefresh === "function") onRefresh();
}

async function toggleEstadoPresenca(presencaId, estadoActual, onRefresh) {
  const next = estadoActual === "normal"          ? "recibo_enviado"
             : estadoActual === "recibo_enviado"  ? "pago"
             : "pago";
  const { error } = await window.sb
    .from("presencas")
    .update({ financial_status: next })
    .eq("id", presencaId);
  if (error) { alert("Erro: " + error.message); return; }
  if (typeof onRefresh === "function") onRefresh();
}

/* ---- FB.4 — badgeTipo ---- */
function badgeTipo(tipo) {
  const map = {
    avenca:  { bg: "#E6F1FB", fg: "#0C447C", label: "Avença" },
    acto:    { bg: "#EEEDFE", fg: "#3C3489", label: "Acto" },
    diaria:  { bg: "#FAEEDA", fg: "#633806", label: "Diária" },
    modulo:  { bg: "#EAF3DE", fg: "#27500A", label: "Módulo" },
  };
  const s = map[tipo] || { bg: "#f1f5f9", fg: "#475569", label: tipo || "—" };
  return `<span style="font-size:11px;background:${s.bg};color:${s.fg};padding:2px 7px;border-radius:4px;font-weight:500;">${escapeHtml(s.label)}</span>`;
}

/* ---- FB.5 — badgeStatus ---- */
function badgeStatus(apptStatus, financialStatus) {
  if (financialStatus === "honorarios_dispensados") {
    return `<span style="font-size:11px;background:#fef3c7;color:#92400e;padding:2px 7px;border-radius:4px;font-weight:500;">Dispensado</span>`;
  }
  const map = {
    done:      { bg: "#d1fae5", fg: "#065f46", label: "Realizada" },
    scheduled: { bg: "#dbeafe", fg: "#1e40af", label: "Marcada" },
    arrived:   { bg: "#e0f2fe", fg: "#0369a1", label: "Chegou" },
    no_show:   { bg: "#fee2e2", fg: "#991b1b", label: "Faltou" },
  };
  const s = map[String(apptStatus || "").toLowerCase()] ||
            { bg: "#f1f5f9", fg: "#475569", label: apptStatus || "—" };
  return `<span style="font-size:11px;background:${s.bg};color:${s.fg};padding:2px 7px;border-radius:4px;font-weight:500;">${escapeHtml(s.label)}</span>`;
}

/* ============================================================
   FASE 1 — refactor seguro de renderFinancas()
   ------------------------------------------------------------
   Extracção mecânica (cut/paste/wrap) de dois blocos que viviam
   dentro do closure render(), para uso futuro do Panorama Geral
   e do Detalhe da Clínica. Corpo idêntico ao original — mesmas
   variáveis, mesma ordem, mesmo resultado. render() passa a
   chamar estas funções em vez de calcular inline; os nomes das
   variáveis usadas no resto do template mantêm-se todos iguais
   (destructuring com os mesmos nomes / wrapper de 1 linha).
   ============================================================ */

/* ---- FB.10 — computeGlobalTotals ----
   Corpo idêntico ao antigo bloco "Métricas globais" / "Avenças" /
   "Avenças realizadas" / "Presenças" / "Totais" de renderFinancas(). */
function computeGlobalTotals(registosFiltrados, entidades, presencas, clinicaFiltro) {
  const realizadas  = registosFiltrados.filter(r => {
    if (!contaParaTotal(r.appt_status, r.financial_status)) return false;
    const ent = entidades.find(e => e.id === r.entidade_id);
    return ent?.tipo !== "avenca";
  });
  const dispensadas = registosFiltrados.filter(r => r.financial_status === "honorarios_dispensados");
  const faltas      = registosFiltrados.filter(r => String(r.appt_status || "").toLowerCase() === "no_show");
  /* Pendentes = marcadas/chegou com data até HOJE (não futuras) */
  const _hoje = new Date(); _hoje.setHours(0,0,0,0);
  const pendentes   = registosFiltrados.filter(r => {
    const s = String(r.appt_status || "").toLowerCase();
    if (!((s === "scheduled" || s === "arrived") && r.financial_status !== "honorarios_dispensados")) return false;
    if (!r.data) return false;
    return new Date(r.data + "T00:00:00") <= _hoje;
  });
  const totalReal    = realizadas.reduce((s, r) => s + Number(r.valor || 0), 0);
  const totalPend    = pendentes.reduce((s, r) => s + Number(r.valor || 0), 0);
  const valorPerdido = [...faltas, ...dispensadas].reduce((s, r) => s + Number(r.valor || 0), 0);
  const mediaConsulta = realizadas.length > 0 ? Math.round(totalReal / realizadas.length) : 0;

  /* ── Avenças ── */
  const avencas = entidades.filter(e => {
    if (e.tipo !== "avenca") return false;
    if (e.clinic_id) return false;
    if (!clinicaFiltro) return true;
    // Se há filtro: mostrar só avenças da entidade seleccionada ou da mesma clínica
    const entSel = entidades.find(x => x.id === clinicaFiltro);
    return e.clinic_id === entSel?.clinic_id;
  });
  const totalAvencas = avencas.reduce((s, e) => s + Number(e.avenca_valor || 0), 0);

  /* Avenças realizadas — registos em registos_financeiros com tipo avenca */
  const avencasRealizadas = registosFiltrados.filter(r => {
    const ent = entidades.find(e => e.id === r.entidade_id);
    return ent?.tipo === "avenca" && r.appt_status === "done";
  });
  const totalAvencasRealizadas = avencasRealizadas.reduce((s, r) => s + Number(r.valor || 0), 0);

  /* Presenças (FPF, Católica, clínicas externas por dia) */
  const totalPresencas = presencas.reduce((s, p) => s + Number(p.valor_calculado || 0), 0);
  /* Avença externa = sem clínica (HBA). Internas (Alfra, Liga) ficam nos cartões. */
  const totalAvExternas = avencasRealizadas
    .filter(r => { const e = entidades.find(x => x.id === r.entidade_id); return e && !e.clinic_id; })
    .reduce((s, r) => s + Number(r.valor || 0), 0);
  /* Actividade externa = HBA + clínicas-dia + FPF/Católica (tudo presencas + HBA) */
  const totalActividadeExterna = totalAvExternas + totalPresencas;
  const totalGeral = totalReal + totalAvencasRealizadas + totalPresencas;

  return {
    realizadas, dispensadas, faltas, _hoje, pendentes,
    totalReal, totalPend, valorPerdido, mediaConsulta,
    avencas, totalAvencas, avencasRealizadas, totalAvencasRealizadas,
    totalPresencas, totalAvExternas, totalActividadeExterna, totalGeral,
  };
}

/* ---- FB.11 — computeClinicMetrics ----
   Corpo idêntico ao antigo dadosPorEntidade(entId) de renderFinancas(). */
function computeClinicMetrics(entId, entidades, registosFiltrados) {
  const entThis = entidades.find(x => x.id === entId);
  const idsAgregar = new Set([entId]);
  if (entThis?.clinic_id) {
    entidades
      .filter(x => x.tipo === "avenca" && x.clinic_id === entThis.clinic_id)
      .forEach(x => idsAgregar.add(x.id));
  }
  const regs = registosFiltrados.filter(r => idsAgregar.has(r.entidade_id));
  const porTipo = {};
  regs.forEach(r => {
    const t = r.tipo_acto || "—";
    const s = String(r.appt_status || "").toLowerCase();
    if (!porTipo[t]) porTipo[t] = { done: 0, pend: 0, falta: 0, disp: 0, valor: 0 };
    if (contaParaTotal(r.appt_status, r.financial_status)) {
      porTipo[t].done++;
      porTipo[t].valor += Number(r.valor || 0);
    } else if (s === "scheduled" || s === "arrived") {
      porTipo[t].pend++;
    } else if (s === "no_show") {
      porTipo[t].falta++;
    } else if (r.financial_status === "honorarios_dispensados") {
      porTipo[t].disp++;
    }
  });
  const totalEnt = Object.values(porTipo).reduce((s, v) => s + v.valor, 0);
  return { porTipo, totalEnt, regs };
}

/* ============================================================
   FASE 2A — Panorama Geral (novo, coexiste com a vista clássica)
   ------------------------------------------------------------
   Não substitui renderFinancas()/render() — é chamado a partir de lá
   quando vistaGeral==="novo". Reutiliza computeClinicMetrics (FB.11),
   resolveFaturado/classificarAto/buildClinicPricesByProc (Fase 0) e o
   entidadesExternasHTML já calculado por render() (Avenças/Presenças
   externas, sem alteração nenhuma). Não toca em PDFs, na BD nem na
   agenda — só lê dados já carregados e devolve HTML.
   ============================================================ */

const PG_CLINIC_CORES = ["#185FA5","#0F6E56","#854F0B","#534AB7","#993C1D","#27500A"];
const PG_ATOS_CONSULTA = new Set(["Primeira Consulta", "Reavaliação", "Teleconsulta"]);

function pgEur(v) {
  return Number(v || 0).toLocaleString("pt-PT", { style: "currency", currency: "EUR" });
}

/* ---- calcula Faturado/Honorário/Resultado de uma clínica a partir dos
   registos já agregados por computeClinicMetrics — sem tocar em
   registos_financeiros.valor (honorário, sempre o valor persistido) ---- */
function pgFinancaClinica(entidade, regs, entidades, clinicPricesByProc) {
  let fat = 0, hon = 0, semPreco = 0;
  regs.forEach(r => {
    if (!contaParaTotal(r.appt_status, r.financial_status)) return;
    const entR = entidades.find(x => x.id === r.entidade_id) || entidade;
    const rf = resolveFaturado(r, entR, clinicPricesByProc);
    hon += rf.honorario;
    if (rf.valor == null) semPreco += 1;
    else fat += rf.valor;
  });
  return { fat, hon, resultado: fat - hon, semPreco };
}

/* ---- separa Consultas vs Procedimentos (PRP/Visco/Outros) para a faixa
   "Produção" do cartão — usa classificarAto (Fase 0) ---- */
function pgProducaoMini(entidade, regs, entidades, clinicPricesByProc) {
  const cons = { n: 0, fat: 0 };
  const proc = { n: 0, fat: 0, items: [] };
  const porAto = {};
  regs.forEach(r => {
    if (!contaParaTotal(r.appt_status, r.financial_status)) return;
    if (r.tipo_acto === "Avença mensal") return;
    const entR = entidades.find(x => x.id === r.entidade_id) || entidade;
    const rf = resolveFaturado(r, entR, clinicPricesByProc);
    const val = rf.valor ?? 0;
    const cat = classificarAto(r.tipo_acto);
    if (PG_ATOS_CONSULTA.has(cat)) { cons.n += 1; cons.fat += val; }
    else {
      proc.n += 1; proc.fat += val;
      porAto[cat] = (porAto[cat] || 0) + 1;
    }
  });
  proc.items = Object.entries(porAto).map(([k, n]) => `${k} ×${n}`);
  return { cons, proc };
}

function pgCardHTML(e, idx, ctx) {
  const { entidades, registosFiltrados, clinicPricesByClinicId } = ctx;
  const { regs, porTipo } = computeClinicMetrics(e.id, entidades, registosFiltrados);
  const cp = e.clinic_id ? clinicPricesByClinicId[e.clinic_id] : null;
  const { fat, hon, resultado, semPreco } = pgFinancaClinica(e, regs, entidades, cp);
  const done  = Object.values(porTipo).reduce((s, v) => s + v.done, 0);
  const falta = Object.values(porTipo).reduce((s, v) => s + v.falta, 0);
  const disp  = Object.values(porTipo).reduce((s, v) => s + v.disp, 0);
  const isEmpty = done === 0 && falta === 0 && disp === 0;
  const cor = PG_CLINIC_CORES[idx % PG_CLINIC_CORES.length];
  const ABREV_CARTAO = { "Liga dos Amigos do Hospital de Santarém": "Liga AH Santarém" };
  const nomeCli = ABREV_CARTAO[e.nome] || e.nome;

  let corpo;
  if (isEmpty) {
    corpo = `<div class="pg-empty">Sem registos neste período.</div>`;
  } else {
    const { cons, proc } = pgProducaoMini(e, regs, entidades, cp);
    corpo = `
        <div class="pg-metric-row">
          <div class="pg-metric"><div class="l">Faturado</div><div class="v fat">${pgEur(fat)}${semPreco > 0 ? " *" : ""}</div></div>
          <div class="pg-metric"><div class="l">Honorário</div><div class="v hon">${pgEur(hon)}</div></div>
          <div class="pg-metric"><div class="l">Resultado</div><div class="v res">${pgEur(resultado)}</div></div>
        </div>
        <div class="pg-count-row">
          <span class="pg-pill pg-pill-d">${done} realizadas</span>
          ${falta > 0 ? `<span class="pg-pill pg-pill-f">${falta} falta${falta !== 1 ? "s" : ""}</span>` : ""}
          ${disp > 0 ? `<span class="pg-pill pg-pill-disp">${disp} dispensa${disp !== 1 ? "s" : ""}</span>` : ""}
        </div>
        <div class="pg-prod-mini">
          <div><div class="l">Consultas</div><div class="v">${cons.n} · ${pgEur(cons.fat)}</div></div>
          <div><div class="l">Procedimentos</div><div class="v">${proc.n} · ${pgEur(proc.fat)}</div>${proc.items.length ? `<div style="font-size:9.5px;color:#94a3b8;margin-top:2px;">${escapeHtml(proc.items.join(", "))}</div>` : ""}</div>
        </div>
        ${semPreco > 0 ? `<div style="padding:0 14px 8px;font-size:10px;color:#94a3b8;">* ${semPreco} acto(s) sem preço actual definido</div>` : ""}`;
  }

  return `
      <div class="pg-card" data-entid="${e.id}" style="--pg-c:${cor};">
        <div class="pg-card-head">
          <div><div class="pg-card-name">${escapeHtml(nomeCli)}</div><div class="pg-card-meta">${done} consulta(s) realizada(s)</div></div>
        </div>
        ${corpo}
        <div class="pg-actions">
          <button class="pg-btn-detail" data-entid="${e.id}">Ver detalhe</button>
          ${e.gera_pdf_consulta ? `<button class="pg-btn-pdf pgBtnPdfCli" data-entid="${e.id}">PDF contabilista</button>` : ""}
        </div>
      </div>`;
}

/* ---- FASE 2B.2 — Detalhe da Clínica: cabeçalho + resumo de 6 cartões ----
   Reutiliza computeClinicMetrics (FB.11), resolveFaturado/pgFinancaClinica
   (Fase 0/2A) — nenhum cálculo novo. Honorário vem sempre de r.valor (via
   pgFinancaClinica), Faturado de resolveFaturado(), Resultado = diferença
   entre os dois. Bloco <style> próprio e independente do Panorama Geral —
   não toca nos estilos/HTML dessa vista. */
function buildDetalheClinicaHTML(entId, ctx) {
  const { entidades, registosFiltrados, clinicPricesByClinicId, navLabel } = ctx;
  const e = entidades.find(x => x.id === entId);
  if (!e) {
    return `
<div>
  <button id="btnVoltarPanorama" class="dc-back">← Voltar aos rendimentos</button>
  <p style="margin-top:16px;color:#94a3b8;font-size:13px;">Clínica não encontrada.</p>
</div>`;
  }

  const { regs, porTipo } = computeClinicMetrics(entId, entidades, registosFiltrados);
  const cp = e.clinic_id ? clinicPricesByClinicId[e.clinic_id] : null;
  const { fat, hon, resultado, semPreco } = pgFinancaClinica(e, regs, entidades, cp);
  const done  = Object.values(porTipo).reduce((s, v) => s + v.done, 0);
  const falta = Object.values(porTipo).reduce((s, v) => s + v.falta, 0);
  const disp  = Object.values(porTipo).reduce((s, v) => s + v.disp, 0);

  const resumo = [
    { l: "Valor faturado",   v: pgEur(fat),        cls: "fat", note: "preçário actual" },
    { l: "Honorário médico", v: pgEur(hon),         cls: "hon" },
    { l: "Resultado",        v: pgEur(resultado),   cls: "res", note: "preçário actual" },
    { l: "Consultas",        v: done,               cls: "" },
    { l: "Faltas",           v: falta,              cls: "bad" },
    { l: "Dispensas",        v: disp,               cls: "warn" },
  ];

  /* FASE 2B.3 — Produção (4 cartões fixos) + Discriminação por tipo de acto
     (6 linhas fixas). Usa classificarAto() (FB.3e) e resolveFaturado()
     (FB.3c) sobre os mesmos regs já devolvidos por computeClinicMetrics —
     nenhum cálculo novo, só uma classificação/agregação de apresentação.
     Actos sem preço NUNCA entram como 0€ — ficam de fora da soma e contam
     à parte em semPreco, tal como a regra já em vigor no resumo acima. */
  const DC_DISC_ORDEM = ["Primeira Consulta", "Reavaliação", "Teleconsulta", "PRP", "Visco", "Outros"];
  const producao4 = {
    consultas: { n: 0, fat: 0, semPreco: 0 },
    prp:       { n: 0, fat: 0, semPreco: 0 },
    visco:     { n: 0, fat: 0, semPreco: 0 },
    outros:    { n: 0, fat: 0, semPreco: 0 },
  };
  const discriminacao = {};
  DC_DISC_ORDEM.forEach(k => { discriminacao[k] = { n: 0, fat: 0, semPreco: 0 }; });

  regs.forEach(r => {
    if (!contaParaTotal(r.appt_status, r.financial_status)) return;
    if (r.tipo_acto === "Avença mensal") return;
    const entR = entidades.find(x => x.id === r.entidade_id) || e;
    const rf = resolveFaturado(r, entR, cp);
    const cat = classificarAto(r.tipo_acto);
    const chave = discriminacao[cat] ? cat : "Outros";

    discriminacao[chave].n += 1;
    if (rf.valor == null) discriminacao[chave].semPreco += 1;
    else discriminacao[chave].fat += rf.valor;

    const bucket = PG_ATOS_CONSULTA.has(cat) ? producao4.consultas
      : cat === "PRP" ? producao4.prp
      : cat === "Visco" ? producao4.visco
      : producao4.outros;
    bucket.n += 1;
    if (rf.valor == null) bucket.semPreco += 1;
    else bucket.fat += rf.valor;
  });

  /* Nunca 0€ quando não há correspondência — "—" quando não há nenhum
     valor resolvido, valor + "*" quando há mistura de resolvido/indisponível. */
  const dcValorOuIndisponivel = (d) => {
    if (d.n === 0 || d.semPreco === d.n) return "—";
    return pgEur(d.fat) + (d.semPreco > 0 ? " *" : "");
  };

  const producaoDefs = [
    { l: "Consultas",            d: producao4.consultas },
    { l: "PRP",                  d: producao4.prp },
    { l: "Visco",                d: producao4.visco },
    { l: "Outros procedimentos", d: producao4.outros },
  ];

  const maxDiscFat = Math.max(1, ...DC_DISC_ORDEM.map(k => discriminacao[k].fat));

  /* FASE 2B — ajuste ao Passo 3: "Avença mensal" fica de fora da Produção
     (não é um acto clínico), mas continua no Resumo (via pgFinancaClinica,
     inalterado). Esta secção só existe para explicar visualmente essa
     diferença — não é um cálculo novo, é a mesma entidades_financeiras
     tipo='avenca' já usada em computeGlobalTotals/Panorama Geral. */
  const componentesFixos = e.clinic_id
    ? entidades.filter(x => x.tipo === "avenca" && x.clinic_id === e.clinic_id)
    : [];

  /* ---- FASE 2B.4A — Lista cronológica (apenas leitura) ----
     Mesmas linhas que alimentam Consultas/Faltas/Dispensas do Resumo
     (done/no_show/honorarios_dispensados — exclui marcadas/chegou, que
     não entram nesses totais). Honorário = registos_financeiros.valor
     directo; Faturado = resolveFaturado() (nunca 0€ quando indisponível).
     registos_financeiros.data não tem componente de hora — "Hora" fica
     "—" (não inventar um valor que a BD não tem). */
  const linhasCronologicas = regs
    .filter(r => {
      const s = String(r.appt_status || "").toLowerCase();
      return contaParaTotal(r.appt_status, r.financial_status)
        || s === "no_show"
        || r.financial_status === "honorarios_dispensados";
    })
    .slice()
    .sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : 0));

  return `
<style>
.dc-back{font-family:inherit;font-size:12px;font-weight:600;padding:6px 14px;border-radius:8px;border:0.5px solid #e2e8f0;background:#fff;color:#0f2d52;cursor:pointer;}
.dc-back:hover{background:#f8fafc;}
.dc-header{display:flex;justify-content:space-between;align-items:flex-start;margin:16px 0 18px;flex-wrap:wrap;gap:10px;}
.dc-title{font-size:20px;font-weight:800;color:#0f2d52;}
.dc-period{font-size:12px;color:#94a3b8;margin-top:3px;}
.dc-pdf-btn{font-family:inherit;font-size:12px;font-weight:700;padding:8px 16px;border-radius:8px;border:1px solid #e2e8f0;background:#fff;color:#0f2d52;cursor:pointer;}
.dc-pdf-btn:hover{background:#f8fafc;}
.dc-section-label{font-size:11px;color:#94a3b8;text-transform:uppercase;letter-spacing:.06em;font-weight:500;margin:22px 0 10px;}
.dc-resumo-grid{display:grid;grid-template-columns:repeat(6,minmax(130px,1fr));gap:10px;overflow-x:auto;padding-bottom:2px;}
@media(max-width:900px){.dc-resumo-grid{grid-template-columns:repeat(3,minmax(0,1fr));}}
@media(max-width:520px){.dc-resumo-grid{grid-template-columns:repeat(2,minmax(0,1fr));}}
.dc-tile{background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:14px 15px;min-width:0;box-shadow:0 1px 2px rgba(15,45,82,.04), 0 8px 24px -12px rgba(15,45,82,.18);}
.dc-tile .l{font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:#94a3b8;margin-bottom:8px;}
.dc-tile .v{font-size:20px;font-weight:800;letter-spacing:-.01em;color:#0f172a;}
.dc-tile .v.fat{color:#0f2d52;} .dc-tile .v.hon{color:#0f6e56;} .dc-tile .v.res{color:#534ab7;} .dc-tile .v.bad{color:#DC2626;} .dc-tile .v.warn{color:#D97706;}
.dc-tile-note{font-size:9.5px;color:#cbd5e1;margin-top:5px;}
.dc-fixos-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px;}
.dc-fixo-tile{background:#fef9ec;border:0.5px solid #f6c94e;border-radius:12px;padding:14px 15px;}
.dc-fixo-label{font-size:12.5px;font-weight:700;color:#854F0B;}
.dc-fixo-valor{font-size:18px;font-weight:800;color:#854F0B;margin-top:6px;}
.dc-fixo-valor .dc-fixo-mes{font-size:11px;font-weight:600;color:#a16207;margin-left:3px;}
.dc-fixo-note{font-size:11px;color:#94a3b8;margin-top:8px;}
.dc-prod-grid{display:grid;grid-template-columns:repeat(4,minmax(140px,1fr));gap:10px;}
@media(max-width:760px){.dc-prod-grid{grid-template-columns:repeat(2,minmax(0,1fr));}}
.dc-prod-tile{background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:14px 15px;box-shadow:0 1px 2px rgba(15,45,82,.04), 0 8px 24px -12px rgba(15,45,82,.18);}
.dc-prod-tile.zero{opacity:.55;}
.dc-prod-tile .l{font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:#94a3b8;margin-bottom:8px;}
.dc-prod-tile .n{font-size:20px;font-weight:800;color:#0f172a;}
.dc-prod-tile .n small{font-family:inherit;font-size:11px;font-weight:700;color:#94a3b8;margin-left:4px;}
.dc-prod-tile .amt{font-size:12.5px;font-weight:700;color:#0f2d52;margin-top:3px;}
.dc-disc-wrap{background:#fff;border:1px solid #e2e8f0;border-radius:12px;box-shadow:0 1px 2px rgba(15,45,82,.04), 0 8px 24px -12px rgba(15,45,82,.18);padding:4px 18px;}
.dc-disc-row{display:flex;align-items:center;gap:14px;padding:10px 0;border-top:0.5px solid #f1f5f9;}
.dc-disc-row:first-child{border-top:none;}
.dc-disc-row.zero{opacity:.45;}
.dc-disc-row .label{font-size:12.5px;font-weight:700;color:#334155;width:150px;flex-shrink:0;}
.dc-disc-bar-track{flex:1;height:7px;background:#f1f5f9;border-radius:5px;overflow:hidden;}
.dc-disc-bar-fill{height:100%;border-radius:5px;background:#0f2d52;}
.dc-disc-row .n{font-size:11px;font-weight:700;color:#94a3b8;width:56px;text-align:right;flex-shrink:0;}
.dc-disc-row .amt{font-size:12.5px;font-weight:800;color:#0f172a;width:92px;text-align:right;flex-shrink:0;}
.dc-tbl-wrap{overflow-x:auto;border:1px solid #e2e8f0;border-radius:12px;background:#fff;box-shadow:0 1px 2px rgba(15,45,82,.04), 0 8px 24px -12px rgba(15,45,82,.18);}
table.dc-tbl{width:100%;border-collapse:collapse;font-size:12.5px;min-width:680px;}
table.dc-tbl thead th{position:sticky;top:0;background:#f8fafc;text-align:left;font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:.05em;color:#94a3b8;padding:9px 14px;border-bottom:1px solid #e2e8f0;}
table.dc-tbl td{padding:8px 14px;border-bottom:0.5px solid #f1f5f9;color:#334155;white-space:nowrap;}
table.dc-tbl tr:last-child td{border-bottom:none;}
table.dc-tbl td.num{text-align:right;font-weight:700;color:#0f172a;}
table.dc-tbl tr.det-registo-row{cursor:pointer;}
table.dc-tbl tr:hover td{background:#f8faff;}
.dc-tbl-empty{padding:24px;text-align:center;font-size:12.5px;color:#94a3b8;}
</style>
<div>
  <button id="btnVoltarPanorama" class="dc-back">← Voltar aos rendimentos</button>
  <div class="dc-header">
    <div>
      <div class="dc-title">${escapeHtml(e.nome)}</div>
      <div class="dc-period">${escapeHtml(navLabel || "")}</div>
    </div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;">
      <button id="btnDetNovoRegisto" class="dc-pdf-btn">+ Novo registo</button>
      ${e.gera_pdf_consulta ? `<button class="dc-pdf-btn pgBtnPdfCli" data-entid="${e.id}">PDF contabilista</button>` : ""}
    </div>
  </div>
  <div class="dc-section-label" style="margin-top:0;">Resumo</div>
  <div class="dc-resumo-grid">
    ${resumo.map(r => `<div class="dc-tile"><div class="l">${r.l}</div><div class="v ${r.cls}">${r.v}</div>${r.note ? `<div class="dc-tile-note">${r.note}</div>` : ""}</div>`).join("")}
  </div>
  ${semPreco > 0 ? `<div style="font-size:11px;color:#94a3b8;margin-top:12px;">* ${semPreco} acto(s) sem preço actual definido em clinic_prices — não entram no Faturado/Resultado.</div>` : ""}

  ${componentesFixos.length > 0 ? `
  <div class="dc-section-label">Componentes fixos</div>
  <div class="dc-fixos-grid">
    ${componentesFixos.map(av => {
      const label = av.nome.includes("—") ? av.nome.split("—")[1].trim() : av.nome;
      return `<div class="dc-fixo-tile">
        <div class="dc-fixo-label">🔒 ${escapeHtml(label)}</div>
        <div class="dc-fixo-valor">${pgEur(av.avenca_valor)}<span class="dc-fixo-mes">/mês</span></div>
      </div>`;
    }).join("")}
  </div>
  <div class="dc-fixo-note">Valor incluído no resumo financeiro, mas não associado a actos clínicos.</div>
  ` : ""}

  <div class="dc-section-label">Produção</div>
  <div class="dc-prod-grid">
    ${producaoDefs.map(p => `<div class="dc-prod-tile${p.d.n === 0 ? " zero" : ""}"><div class="l">${p.l}</div><div class="n">${p.d.n}<small>${p.d.n === 1 ? "acto" : "actos"}</small></div><div class="amt">${dcValorOuIndisponivel(p.d)}</div></div>`).join("")}
  </div>

  <div class="dc-section-label">Discriminação por tipo de acto</div>
  <div class="dc-disc-wrap">
    ${DC_DISC_ORDEM.map(k => {
      const d = discriminacao[k];
      const pct = d.n === 0 ? 0 : Math.max(4, Math.round((d.fat / maxDiscFat) * 100));
      return `<div class="dc-disc-row${d.n === 0 ? " zero" : ""}">
        <div class="label">${k}</div>
        <div class="dc-disc-bar-track"><div class="dc-disc-bar-fill" style="width:${pct}%;"></div></div>
        <div class="n">${d.n}×</div>
        <div class="amt">${dcValorOuIndisponivel(d)}</div>
      </div>`;
    }).join("")}
  </div>

  <div class="dc-section-label">Lista cronológica</div>
  ${linhasCronologicas.length === 0 ? `<div class="dc-tbl-empty">Sem registos neste período.</div>` : `
  <div class="dc-tbl-wrap">
    <table class="dc-tbl">
      <thead><tr><th>Data</th><th>Hora</th><th>Doente</th><th>Acto</th><th style="text-align:right;">Valor faturado</th><th style="text-align:right;">Honorário</th><th>Estado</th></tr></thead>
      <tbody>
        ${linhasCronologicas.map(r => {
          const dataFmt = r.data ? new Date(r.data + "T00:00:00").toLocaleDateString("pt-PT") : "—";
          const doente  = r.patients?.full_name ? escapeHtml(r.patients.full_name) : "—";
          const entR    = entidades.find(x => x.id === r.entidade_id) || e;
          const rf      = resolveFaturado(r, entR, cp);
          const faturadoTxt = rf.valor == null ? "—" : pgEur(rf.valor);
          const honorarioTxt = pgEur(Number(r.valor || 0));
          return `<tr class="det-registo-row" data-id="${r.id}" title="Clique para editar este registo">
            <td>${dataFmt}</td>
            <td>—</td>
            <td>${doente}</td>
            <td>${badgeTipo(r.tipo_acto)}</td>
            <td class="num">${faturadoTxt}</td>
            <td class="num">${honorarioTxt}</td>
            <td>${badgeStatus(r.appt_status, r.financial_status)}</td>
          </tr>`;
        }).join("")}
      </tbody>
    </table>
  </div>`}
</div>`;
}

function buildPanoramaGeralHTML(ctx) {
  const {
    entidades, registosFiltrados, entClinicasTodas, clinicPricesByClinicId,
    mes, ano, modoAtivo, navLabel, periodoIni, periodoFim, entidadesExternasHTML,
  } = ctx;

  /* Totais do ribbon = soma dos cartões visíveis (números sempre batem certo) */
  let fatTotal = 0, honTotal = 0, consultasTotal = 0, faltasTotal = 0, dispensasTotal = 0, semPrecoTotal = 0;
  entClinicasTodas.forEach(e => {
    const { regs, porTipo } = computeClinicMetrics(e.id, entidades, registosFiltrados);
    const cp = e.clinic_id ? clinicPricesByClinicId[e.clinic_id] : null;
    const f = pgFinancaClinica(e, regs, entidades, cp);
    fatTotal += f.fat; honTotal += f.hon; semPrecoTotal += f.semPreco;
    consultasTotal += Object.values(porTipo).reduce((s, v) => s + v.done, 0);
    faltasTotal    += Object.values(porTipo).reduce((s, v) => s + v.falta, 0);
    dispensasTotal += Object.values(porTipo).reduce((s, v) => s + v.disp, 0);
  });
  const resultadoTotal = fatTotal - honTotal;

  const periodBarHTML = `
    ${modoAtivo !== "intervalo" ? `<div style="display:flex;align-items:center;border:0.5px solid #cbd5e1;border-radius:8px;background:#fff;">
      <button id="finNavPrev" aria-label="Anterior" style="border:none;background:none;padding:6px 11px;cursor:pointer;color:#0f2d52;font-size:18px;line-height:1;">‹</button>
      ${modoAtivo === "dia"
        ? `<input type="date" id="finDiaPick" value="${periodoIni}" style="border:none;outline:none;background:none;font-size:13px;font-weight:600;color:#0f2d52;font-family:inherit;text-align:center;width:150px;cursor:pointer;">`
        : `<span style="font-size:13px;font-weight:600;color:#0f2d52;min-width:118px;text-align:center;text-transform:capitalize;">${navLabel}</span>`}
      <button id="finNavNext" aria-label="Seguinte" style="border:none;background:none;padding:6px 11px;cursor:pointer;color:#0f2d52;font-size:18px;line-height:1;">›</button>
    </div>` : ""}
    <button id="finHoje" style="border:0.5px solid #e2e8f0;background:#fff;font-size:12px;padding:6px 13px;border-radius:8px;color:#0f2d52;cursor:pointer;font-family:inherit;font-weight:600;">Hoje</button>
    <div style="display:flex;background:#f1f5f9;border-radius:8px;padding:3px;gap:2px;">
      <button data-modo="dia" class="finPreset" style="border:none;font-size:12px;padding:5px 11px;border-radius:6px;cursor:pointer;font-family:inherit;${modoAtivo === "dia" ? "background:#0f2d52;color:#fff;" : "background:none;color:#64748b;"}">Dia</button>
      <button data-modo="semana" class="finPreset" style="border:none;font-size:12px;padding:5px 11px;border-radius:6px;cursor:pointer;font-family:inherit;${modoAtivo === "semana" ? "background:#0f2d52;color:#fff;" : "background:none;color:#64748b;"}">Semana</button>
      <button data-modo="mes" class="finPreset" style="border:none;font-size:12px;padding:5px 11px;border-radius:6px;cursor:pointer;font-family:inherit;${modoAtivo === "mes" ? "background:#0f2d52;color:#fff;" : "background:none;color:#64748b;"}">Mês</button>
      <button data-modo="intervalo" class="finPreset" style="border:none;font-size:12px;padding:5px 11px;border-radius:6px;cursor:pointer;font-family:inherit;${modoAtivo === "intervalo" ? "background:#0f2d52;color:#fff;" : "background:none;color:#64748b;"}">Intervalo</button>
    </div>
    ${modoAtivo === "intervalo" ? `<div style="display:flex;align-items:center;gap:4px;background:#fff;border:0.5px solid #e2e8f0;border-radius:8px;padding:4px 10px;">
      <span style="font-size:11px;color:#94a3b8;white-space:nowrap;">De</span>
      <input id="finPeriodoIni" type="date" value="${periodoIni}" style="border:none;outline:none;font-size:12px;color:#0f172a;font-family:inherit;width:120px;" />
      <span style="font-size:11px;color:#94a3b8;white-space:nowrap;">Até</span>
      <input id="finPeriodoFim" type="date" value="${periodoFim}" style="border:none;outline:none;font-size:12px;color:#0f172a;font-family:inherit;width:120px;" />
    </div>` : ""}`;

  return `
<style>
.pg-shadow{box-shadow:0 1px 2px rgba(15,45,82,.04), 0 8px 24px -12px rgba(15,45,82,.18);}
.pg-kpi-ribbon{display:grid;grid-template-columns:repeat(7,minmax(148px,1fr));gap:10px;margin-bottom:20px;overflow-x:auto;padding-bottom:2px;}
.pg-kpi{background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:14px 15px;min-width:0;box-shadow:0 1px 2px rgba(15,45,82,.04), 0 8px 24px -12px rgba(15,45,82,.18);}
.pg-kpi .l{font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:#94a3b8;margin-bottom:8px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.pg-kpi .v{font-size:21px;font-weight:800;letter-spacing:-.01em;}
.pg-kpi .v.fat{color:#0f2d52;} .pg-kpi .v.hon{color:#0f6e56;} .pg-kpi .v.res{color:#534ab7;} .pg-kpi .v.bad{color:#DC2626;} .pg-kpi .v.warn{color:#D97706;}
.pg-kpi.placeholder{opacity:.6;border-style:dashed;box-shadow:none;}
.pg-kpi.placeholder .v{font-size:13px;color:#94a3b8;font-weight:700;}
.pg-kpi-note{font-size:9.5px;color:#cbd5e1;margin-top:5px;}
.pg-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;}
@media(max-width:1100px){.pg-grid{grid-template-columns:repeat(2,minmax(0,1fr));}}
@media(max-width:720px){.pg-grid{grid-template-columns:1fr;}}
.pg-card{background:#fff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;border-left:4px solid var(--pg-c,#0f2d52);box-shadow:0 1px 2px rgba(15,45,82,.04), 0 8px 24px -12px rgba(15,45,82,.18);transition:transform .12s ease;}
.pg-card:hover{transform:translateY(-1px);}
.pg-card-head{padding:14px 16px 10px;}
.pg-card-name{font-size:14px;font-weight:800;color:#0f172a;letter-spacing:-.005em;}
.pg-card-meta{font-size:11px;color:#94a3b8;margin-top:2px;font-weight:600;}
.pg-metric-row{display:grid;grid-template-columns:repeat(3,1fr);gap:2px;padding:2px 16px 12px;}
.pg-metric .l{font-size:9.5px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;color:#94a3b8;margin-bottom:3px;}
.pg-metric .v{font-size:16px;font-weight:800;}
.pg-metric .v.fat{color:#0f2d52;} .pg-metric .v.hon{color:#0f6e56;} .pg-metric .v.res{color:#534ab7;}
.pg-count-row{display:flex;gap:6px;padding:0 16px 12px;flex-wrap:wrap;}
.pg-pill{display:inline-flex;align-items:center;font-size:11px;font-weight:600;padding:3px 9px;border-radius:20px;}
.pg-pill-d{background:#d1fae5;color:#065f46;}
.pg-pill-f{background:#fee2e2;color:#991b1b;}
.pg-pill-disp{background:#fef3c7;color:#92400e;}
.pg-prod-mini{display:grid;grid-template-columns:1fr 1fr;margin:0 16px 12px;background:#f8fafc;border:0.5px solid #eef2f7;border-radius:9px;overflow:hidden;}
.pg-prod-mini > div{padding:8px 12px;}
.pg-prod-mini > div + div{border-left:0.5px solid #e2e8f0;}
.pg-prod-mini .l{font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:.03em;color:#94a3b8;margin-bottom:2px;}
.pg-prod-mini .v{font-size:12.5px;font-weight:800;color:#0f172a;}
.pg-actions{display:flex;gap:8px;padding:12px 16px;border-top:0.5px solid #f1f5f9;background:#f8fafc;}
.pg-actions button{flex:1;font-family:inherit;font-size:12px;font-weight:700;border-radius:8px;padding:8px 10px;cursor:pointer;}
.pg-btn-detail{background:#0f2d52;color:#fff;border:1px solid #0f2d52;}
.pg-btn-detail:hover{opacity:.92;}
.pg-btn-pdf{background:#fff;color:#0f2d52;border:1px solid #e2e8f0;}
.pg-btn-pdf:hover{background:#f8fafc;}
.pg-empty{padding:18px 16px;font-size:12px;color:#94a3b8;}
.pg-layout{display:block;}
.pg-side-wrap{margin-top:20px;}
@media(min-width:1101px){
  .pg-layout{display:flex;gap:18px;align-items:flex-start;}
  .pg-main{flex:0 0 62%;min-width:0;}
  .pg-side{flex:1 1 38%;min-width:0;}
  .pg-side .pg-side-wrap{margin-top:0;}
  .pg-main .pg-grid{grid-template-columns:repeat(2,minmax(0,1fr));}
}
</style>

<div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:18px;flex-wrap:wrap;gap:10px;">
  <div>
    <div style="font-size:20px;font-weight:800;color:#0f2d52;">Panorama Geral</div>
    <div style="font-size:12px;color:#94a3b8;margin-top:3px;">${mesLabel(ano, mes)} · Dr. João Morais</div>
  </div>
  <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">${periodBarHTML}</div>
</div>

<div class="pg-kpi-ribbon">
  <div class="pg-kpi"><div class="l">Valor faturado</div><div class="v fat">${pgEur(fatTotal)}</div><div class="pg-kpi-note">preçário actual</div></div>
  <div class="pg-kpi"><div class="l">Honorário médico</div><div class="v hon">${pgEur(honTotal)}</div></div>
  <div class="pg-kpi"><div class="l">Resultado</div><div class="v res">${pgEur(resultadoTotal)}</div><div class="pg-kpi-note">preçário actual</div></div>
  <div class="pg-kpi"><div class="l">Consultas</div><div class="v">${consultasTotal}</div></div>
  <div class="pg-kpi"><div class="l">Faltas</div><div class="v bad">${faltasTotal}</div></div>
  <div class="pg-kpi"><div class="l">Dispensas</div><div class="v warn">${dispensasTotal}</div></div>
  <div class="pg-kpi placeholder"><div class="l">Pedidos online</div><div class="v">— em breve</div></div>
</div>
${semPrecoTotal > 0 ? `<div style="font-size:11px;color:#94a3b8;margin:-12px 0 16px;">* ${semPrecoTotal} acto(s) no total sem preço actual definido em clinic_prices — não entram no Faturado/Resultado.</div>` : ""}

<div class="pg-layout">
  <div class="pg-main">
    <div style="font-size:11px;color:#94a3b8;text-transform:uppercase;letter-spacing:.06em;font-weight:500;margin-bottom:10px;">Clínicas</div>
    <div class="pg-grid">
      ${entClinicasTodas.map((e, idx) => pgCardHTML(e, idx, { entidades, registosFiltrados, clinicPricesByClinicId })).join("")}
    </div>
  </div>
  <div class="pg-side">
    <div class="pg-side-wrap">
      ${entidadesExternasHTML || `<div style="font-size:11px;color:#94a3b8;text-transform:uppercase;letter-spacing:.06em;font-weight:500;margin-bottom:10px;">Entidades externas</div><div class="pg-empty">Sem entidades externas.</div>`}
    </div>
  </div>
</div>
`;
}

/* ============================================================
   FASE 3 — Dashboard Rendimentos
   ------------------------------------------------------------
   Coexiste com o Panorama Geral e o Detalhe da Clínica. Reutiliza
   computeClinicMetrics (FB.11), pgFinancaClinica/resolveFaturado/
   classificarAto (Fase 0/2A) — sem nenhum cálculo novo. Sem gráficos,
   sem comparação com meses anteriores, sem queries novas — só
   HTML/CSS próprio e independente (tal como o Panorama Geral e o
   Detalhe têm o seu <style> autónomo).

   FASE 3 Passo 4 — revisão conceptual (2026-08-24): o Dashboard é do
   Dr. João Morais enquanto PRESTADOR DE SERVIÇOS às clínicas, não da
   clínica em si. Por isso deixa de existir "Valor faturado ao doente"
   ou "Resultado" (fat - hon) neste ecrã — essa diferença pertence à
   clínica, não ao médico. O único KPI monetário é o Rendimento =
   honorários dos actos + componentes fixas mensais, que é exactamente
   o `hon` que pgFinancaClinica já calculava (computeClinicMetrics já
   agrega, por clinic_id, os registos das entidades tipo "avença" como
   a Direção Clínica — nenhum cálculo novo foi necessário). O valor
   faturado ao doente continua a existir nos dados (resolveFaturado
   inalterado) só para os PDFs contabilísticos, fora deste ecrã.
   ============================================================ */

const DASH_TIPO_ORDEM = ["Primeira Consulta", "Reavaliação", "Teleconsulta", "PRP", "Visco", "Outros"];

/* Rendimento do médico por tipo de acto = registos_financeiros.valor
   (honorário, sempre persistido pelo trigger — nunca "indisponível"
   como o valor faturado ao doente). "—" só quando não há nenhuma
   ocorrência do tipo no período, nunca escondido. */
function dashHonorarioOuIndisponivel(d) {
  return d.n === 0 ? "—" : pgEur(d.hon);
}

/* Componente fixa (Direção Clínica, avenças) — "—" quando a clínica não
   tem nenhuma componente fixa associada no período, nunca "0,00 €". */
function dashComponenteFixaOuTraco(v) {
  return v === 0 ? "—" : pgEur(v);
}

/* Fonte única das tarefas administrativas, utilizada também para o fecho do mês anterior. */
function buildTarefasFaturacao({entidades,registosFiltrados,controloFaturacao,clinicPricesByClinicId}) {
  const controloPorChave = new Map((controloFaturacao || []).map(x => [`${x.entidade_id}|${x.granularidade}|${x.chave}`, x]));
  const tarefasFaturacao = [];
  entidades.forEach(e => {
    const granularidade = e.faturacao_granularidade || ({acto:"dia",avenca:"mensal"})[e.tipo];
    if (!granularidade) return;
    const regs = registosFiltrados.filter(r => {
      if (r.entidade_id !== e.id) return false;
      if (granularidade === "mensal") {
        return r.tipo_acto === "Avença mensal" && contaParaTotal(r.appt_status,r.financial_status);
      }
      return r.tipo_acto !== "Avença mensal" && !r.web_preco_pendente && !r.web_preco_confirmado_at &&
        contaParaTotal(r.appt_status, r.financial_status) && Number(r.valor || 0) > 0;
    });
    const adicionar = ({ chave, data, linhas }) => {
      const lookup = `${e.id}|${granularidade}|${chave}`;
      const guardado = controloPorChave.get(lookup);
      tarefasFaturacao.push({
        entidade: e, granularidade: granularidade, chave, data,
        linhas, estado: guardado?.estado || "por_enviar",
        enviadoEm: guardado?.enviado_contabilista_at || null,
        reciboEmitido: Boolean(guardado?.recibo_emitido_at || guardado?.estado === "recibo_emitido"),
        registoId: granularidade === "registo" ? linhas[0]?.id || null : null,
        valor: linhas.reduce((s, r) => s + Number(r.valor || 0), 0),
        valorFaturado: linhas.reduce((s, r) => {
          const cp = e.clinic_id ? clinicPricesByClinicId[e.clinic_id] : null;
          const resolvido = resolveFaturado(r, e, cp);
          const v = resolvido.valor != null
            ? resolvido.valor
            : (e.valor_faturado != null ? e.valor_faturado : r.valor);
          return s + Number(v || 0);
        }, 0),
      });
    };
    if (granularidade === "mensal") {
      const porMes = new Map();
      regs.filter(r => r.tipo_acto === "Avença mensal").forEach(r => {
        const k = String(r.data || "").slice(0, 7);
        if (k) porMes.set(k, [...(porMes.get(k) || []), r]);
      });
      porMes.forEach((linhas, chave) => adicionar({ chave, data: `${chave}-01`, linhas }));
    } else if (granularidade === "dia") {
      const porDia = new Map();
      regs.forEach(r => porDia.set(r.data, [...(porDia.get(r.data) || []), r]));
      porDia.forEach((linhas, chave) => adicionar({ chave, data: chave, linhas }));
    } else {
      regs.forEach(r => adicionar({ chave: r.id, data: r.data, linhas: [r] }));
    }
  });
  tarefasFaturacao.sort((a, b) => a.data < b.data ? 1 : a.data > b.data ? -1 : 0);
  return tarefasFaturacao;
}

function buildDashboardRendimentosHTML(ctx) {
  const {
    entidades, registosFiltrados, entClinicasTodas, clinicPricesByClinicId,
    controloFaturacao, presencas, mes, ano, modoAtivo, navLabel, periodoIni, periodoFim, selecaoDashboard,
  } = ctx;

  /* ---- Produção por clínica — mesma base do Panorama Geral. Fase 3
     Passo 5 — decompõe `hon` (inalterado) em Honorários clínicos vs.
     Componentes fixas, para tornar essa composição visualmente explícita.
     "Avença mensal" é a mesma marca já usada em toda a parte do módulo
     (Detalhe da Clínica, Discriminação por tipo) para distinguir uma
     componente fixa (Direção Clínica, avenças) de um acto clínico — por
     construção, honorariosClinicos + componentesFixas === c.hon sempre,
     porque particiona exactamente o mesmo conjunto de registos que
     pgFinancaClinica já soma em `hon`. ---- */
  const porClinica = entClinicasTodas.map(e => {
    const { regs, porTipo } = computeClinicMetrics(e.id, entidades, registosFiltrados);
    const cp = e.clinic_id ? clinicPricesByClinicId[e.clinic_id] : null;
    const fin = pgFinancaClinica(e, regs, entidades, cp);
    const done  = Object.values(porTipo).reduce((s, v) => s + v.done, 0);
    const falta = Object.values(porTipo).reduce((s, v) => s + v.falta, 0);
    const disp  = Object.values(porTipo).reduce((s, v) => s + v.disp, 0);
    let honorariosClinicos = 0;
    regs.forEach(r => {
      if (!contaParaTotal(r.appt_status, r.financial_status)) return;
      if (r.tipo_acto === "Avença mensal") return;
      honorariosClinicos += Number(r.valor || 0);
    });
    const componentesFixas = fin.hon - honorariosClinicos;
    /* Fase 3 Passo 6 — nome real da(s) componente(s) fixa(s), tal como
       entidades_financeiras já as configura (mesma entidade tipo "avença"
       do mesmo clinic_id que o Detalhe da Clínica lista em "Componentes
       fixos" — mesma convenção de rótulo aí usada: nome depois do "—"
       quando existir, senão o nome completo). Não inventa nomes nem
       recalcula o valor — só identifica a origem do `componentesFixas`
       já calculado acima. */
    const componentesFixosEnt = e.clinic_id
      ? entidades.filter(x => x.tipo === "avenca" && x.clinic_id === e.clinic_id)
      : [];
    const componentesFixasLabel = componentesFixosEnt.length > 0
      ? componentesFixosEnt.map(av => av.nome.includes("—") ? av.nome.split("—")[1].trim() : av.nome).join(", ")
      : null;
    return { entidade: e, regs, cp, done, falta, disp, honorariosClinicos, componentesFixas, componentesFixasLabel, ...fin };
  });

  /* ---- Fase 3 Passo 6 — Lista cronológica: mesmo critério de inclusão já
     usado na Lista cronológica do Detalhe da Clínica (contaParaTotal ||
     no_show || honorarios_dispensados) — exactamente os registos que já
     alimentam Consultas/Faltas/Dispensas no Dashboard, agora agregados
     por todas as clínicas em vez de uma só. Sem dados do doente, sem
     hora, sem Faturado/Resultado — só o que o médico recebe. ---- */
  const listaCronologica = porClinica
    .flatMap(c => c.regs
      .filter(r => {
        const s = String(r.appt_status || "").toLowerCase();
        return contaParaTotal(r.appt_status, r.financial_status)
          || s === "no_show"
          || r.financial_status === "honorarios_dispensados";
      })
      .map(r => ({ ...r, _clinica: c.entidade.nome })))
    .sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : 0));

  /* ---- Rendimento do médico = soma dos honorários por clínica (`c.hon`,
     de pgFinancaClinica) — já inclui as componentes fixas mensais, porque
     computeClinicMetrics agrega os registos das entidades tipo "avença"
     do mesmo clinic_id (ex.: Direção Clínica da AlfraClinic). Não existe
     "Valor faturado ao doente" nem "Resultado" (fat - hon) neste ecrã —
     essa é uma grandeza da clínica, não do médico. ---- */
  let rendimentoTotal = 0, honorariosClinicosTotal = 0, componentesFixasTotal = 0;
  let faltasTotal = 0, dispensasTotal = 0, semPrecoTotal = 0, consultasTotal = 0;
  porClinica.forEach(c => {
    rendimentoTotal += c.hon;
    honorariosClinicosTotal += c.honorariosClinicos;
    componentesFixasTotal += c.componentesFixas;
    faltasTotal += c.falta; dispensasTotal += c.disp; semPrecoTotal += c.semPreco;
    consultasTotal += c.done;
  });

  /* ---- Produção por tipo — honorário do médico por tipo de acto
     (registos_financeiros.valor directo, igual ao que resolveFaturado()
     devolveria em .honorario — não precisa de clinic_prices porque o
     honorário nunca depende do preçário ao doente). ---- */
  const porTipoGlobal = {};
  DASH_TIPO_ORDEM.forEach(k => { porTipoGlobal[k] = { n: 0, hon: 0 }; });
  porClinica.forEach(c => {
    c.regs.forEach(r => {
      if (!contaParaTotal(r.appt_status, r.financial_status)) return;
      if (r.tipo_acto === "Avença mensal") return;
      const cat = classificarAto(r.tipo_acto);
      const chave = porTipoGlobal[cat] ? cat : "Outros";
      porTipoGlobal[chave].n += 1;
      porTipoGlobal[chave].hon += Number(r.valor || 0);
    });
  });

  /* ---- agrupamento visual "Consultas" / "Procedimentos" e magnitude
     relativa da barra de ranking, calculada sobre o Rendimento (honorário)
     do próprio período — nunca inventa percentagens, só a largura visual. ---- */
  const grupoConsultasTipos     = DASH_TIPO_ORDEM.slice(0, 3); // Primeira Consulta, Reavaliação, Teleconsulta
  const grupoProcedimentosTipos = DASH_TIPO_ORDEM.slice(3);    // PRP, Visco, Outros
  const maxHonClinica = Math.max(1, ...porClinica.map(c => c.hon || 0));
  /* Mesma ordenação (por Rendimento) usada no ranking "Produção por
     clínica" — extraída para reutilizar também nos chips de filtro da
     Atividade recente, sem duplicar o critério. */
  const porClinicaOrdenada = porClinica.slice().sort((a, b) => b.hon - a.hon);

  /* Tarefas administrativas reais. A granularidade vem da configuração da
     entidade na BD: avenças/mensal, Athletix/dia, Web/registo. A ausência
     de uma linha em controlo_faturacao significa "por enviar"; não altera
     financial_status nem qualquer cálculo de rendimentos. */
  const tarefasFaturacao = buildTarefasFaturacao({entidades,registosFiltrados,controloFaturacao,clinicPricesByClinicId});
  const fatContagens = { por_enviar: 0, enviado_contabilista: 0, recibo_emitido: 0, pago: 0 };
  tarefasFaturacao.forEach(t => { if (fatContagens[t.estado] != null) fatContagens[t.estado]++; });
  const fatEstadoLabel = {
    por_enviar: "Por enviar", enviado_contabilista: "Enviado à contabilista",
    recibo_emitido: "Recibo emitido", pago: "Pago",
  };
  const fatNext = { por_enviar: "enviado_contabilista", enviado_contabilista: "recibo_emitido", recibo_emitido: "pago" };
  const fatNextLabel = { por_enviar: "Marcar enviado", enviado_contabilista: "Marcar recibo emitido", recibo_emitido: "Marcar pago" };
  const tipoRowHTML = (k) => {
    const d = porTipoGlobal[k];
    const vazio = d.n === 0;
    return `
        <div class="dash-tipo-row${vazio ? " empty" : ""}">
          <span class="dash-tipo-nome">${k}</span>
          <span class="dash-tipo-nums"><span class="dash-tipo-n">${vazio ? "—" : d.n}</span><span class="dash-tipo-val">${dashHonorarioOuIndisponivel(d)}</span></span>
        </div>`;
  };

  const periodBarHTML = `
    ${modoAtivo !== "intervalo" ? `<div style="display:flex;align-items:center;border:0.5px solid #cbd5e1;border-radius:8px;background:#fff;">
      <button id="finNavPrev" aria-label="Anterior" style="border:none;background:none;padding:6px 11px;cursor:pointer;color:#0f2d52;font-size:18px;line-height:1;">‹</button>
      ${modoAtivo === "dia"
        ? `<input type="date" id="finDiaPick" value="${periodoIni}" style="border:none;outline:none;background:none;font-size:13px;font-weight:600;color:#0f2d52;font-family:inherit;text-align:center;width:150px;cursor:pointer;">`
        : `<span style="font-size:13px;font-weight:600;color:#0f2d52;min-width:118px;text-align:center;text-transform:capitalize;">${navLabel}</span>`}
      <button id="finNavNext" aria-label="Seguinte" style="border:none;background:none;padding:6px 11px;cursor:pointer;color:#0f2d52;font-size:18px;line-height:1;">›</button>
    </div>` : ""}
    <button id="finHoje" style="border:0.5px solid #e2e8f0;background:#fff;font-size:12px;padding:6px 13px;border-radius:8px;color:#0f2d52;cursor:pointer;font-family:inherit;font-weight:600;">Hoje</button>
    ${ctx.reconciliacao ? "" : `<div style="display:flex;background:#f1f5f9;border-radius:8px;padding:3px;gap:2px;">
      <button data-modo="dia" class="finPreset" style="border:none;font-size:12px;padding:5px 11px;border-radius:6px;cursor:pointer;font-family:inherit;${modoAtivo === "dia" ? "background:#0f2d52;color:#fff;" : "background:none;color:#64748b;"}">Dia</button>
      <button data-modo="semana" class="finPreset" style="border:none;font-size:12px;padding:5px 11px;border-radius:6px;cursor:pointer;font-family:inherit;${modoAtivo === "semana" ? "background:#0f2d52;color:#fff;" : "background:none;color:#64748b;"}">Semana</button>
      <button data-modo="mes" class="finPreset" style="border:none;font-size:12px;padding:5px 11px;border-radius:6px;cursor:pointer;font-family:inherit;${modoAtivo === "mes" ? "background:#0f2d52;color:#fff;" : "background:none;color:#64748b;"}">Mês</button>
      <button data-modo="intervalo" class="finPreset" style="border:none;font-size:12px;padding:5px 11px;border-radius:6px;cursor:pointer;font-family:inherit;${modoAtivo === "intervalo" ? "background:#0f2d52;color:#fff;" : "background:none;color:#64748b;"}">Intervalo</button>
      ${!ctx.conferencia && !ctx.reconciliacao ? `<button data-modo="ano" class="finPreset" style="border:none;font-size:12px;padding:5px 11px;border-radius:6px;cursor:pointer;font-family:inherit;${modoAtivo === "ano" ? "background:#0f2d52;color:#fff;" : "background:none;color:#64748b;"}">Ano</button>` : ""}
    </div>` }
    ${modoAtivo === "intervalo" ? `<div style="display:flex;align-items:center;gap:4px;background:#fff;border:0.5px solid #e2e8f0;border-radius:8px;padding:4px 10px;">
      <span style="font-size:11px;color:#94a3b8;white-space:nowrap;">De</span>
      <input id="finPeriodoIni" type="date" value="${periodoIni}" style="border:none;outline:none;font-size:12px;color:#0f172a;font-family:inherit;width:120px;" />
      <span style="font-size:11px;color:#94a3b8;white-space:nowrap;">Até</span>
      <input id="finPeriodoFim" type="date" value="${periodoFim}" style="border:none;outline:none;font-size:12px;color:#0f172a;font-family:inherit;width:120px;" />
    </div>` : ""}`;

  if (ctx.conferencia) {
    const external = ctx.externalBilling;
    const externalCards = external.map(entidade=>{
      const rows = presencas.filter(row=>row.entidade_id===entidade.id);
      const total = rows.reduce((sum,row)=>sum+(row.financial_status==="honorarios_dispensados"?0:Number(row.valor_calculado||0)),0);
      const count = entidade.tipo==="modulo" || entidade.nome==="FPF"
        ? rows.length : new Set(rows.map(row=>row.data_inicio)).size;
      const label = entidade.nome==="FPF" ? (count===1?"estágio":"estágios")
        : entidade.tipo==="modulo" ? (count===1?"módulo":"módulos") : (count===1?"dia registado":"dias registados");
      return renderBillingCard(entidade,total,`${count} ${label}`,true,ctx.externalBillingId===entidade.id);
    }).join("");
    const selectedExternal = external.find(entidade=>entidade.id===ctx.externalBillingId);
    const cards = porClinica.map(({entidade, hon, done, falta, disp}) => {
      const counts = [done + (done === 1 ? " realizada" : " realizadas")];
      if (falta) counts.push(falta + (falta === 1 ? " falta" : " faltas"));
      if (disp) counts.push(disp + (disp === 1 ? " dispensa" : " dispensas"));
      return renderBillingCard(entidade,hon,counts.join(" · "));
    }).join("");
    return `<section class="gc-conf" aria-label="Conferência de faturação">
      <link rel="stylesheet" href="/modules/faturacao-visual.css">
      <div class="gc-conf-head"><h2>Faturação</h2><div class="gc-conf-head">${periodBarHTML}</div></div>
      <article class="gc-nc"><div class="gc-nc-head"><div><h3>Pedir faturas à Novo Cuidar</h3>
      <p>Um email por dia para as consultas João Morais Web e Athletix.</p></div>
      <button class="gc-btn" data-rd-faturacao="${modoAtivo === "dia" ? escapeHtml(periodoIni) : ""}" aria-expanded="false">Preparar pedido do dia</button></div>
      <div data-rd-faturacao-host hidden></div></article><h3 style="margin-top:20px">Atividade por clínica</h3><div class="gc-conf-grid">${cards}${externalCards}</div>
      ${selectedExternal ? renderExternalBillingDetail(selectedExternal,presencas.filter(row=>row.entidade_id===selectedExternal.id),navLabel) : ""}
      ${ctx.entidadesExternasHTML}</section>`;
  }
  return renderRendimentosDashboard({
    clinicas: porClinica, entidades, registos: registosFiltrados,
    tarefas: tarefasFaturacao, consultasAgenda: ctx.consultasAgenda, agendaClinica: ctx.agendaClinica, estadoAgenda: ctx.estadoAgenda, presencas, entidadesAtividade: ctx.externalBilling, reconciliacao: ctx.reconciliacao, periodoHTML: periodBarHTML, periodoLabel: navLabel,
    eur: pgEur, escape: escapeHtml, contaParaTotal, selecao: selecaoDashboard, mes, ano, anoAnalise: modoAtivo==="ano" ? Number(periodoIni.slice(0,4)) : null, classificarAto, faturacaoWeb: canViewAgendaFinance(G.role, G),
    todasEntidades: ctx.dashboard && canViewAgendaFinance(G.role, G), fechoAnterior: ctx.fechoAnterior || null,
  });
}

function renderBillingCard(entity,total,counts,external=false,expanded=false) {
  const name = escapeHtml(entity.nome);
  return `<button type="button" class="gc-clinic" ${external
    ? `data-conf-externa="${escapeHtml(entity.id)}" aria-expanded="${expanded}"`
    : `data-conf-entidade="${escapeHtml(entity.id)}"`} aria-label="Ver atividade de ${name}">
    <span class="gc-clinic-name">${name} <span aria-hidden="true">→</span></span>
    <span class="gc-clinic-fee"><b>${pgEur(total)}</b> honorários</span>
    <span class="gc-clinic-counts">${counts}</span></button>`;
}

function renderExternalBillingDetail(entity,rows,period) {
  const date = value=>value.split("-").reverse().join("/");
  const isActivity = entity.nome==="FPF" || entity.tipo==="modulo";
  const id = escapeHtml(entity.id);
  return `<article class="gc-nc gc-billing-external" id="gc-billing-external-detail" tabindex="-1">
    <div class="gc-nc-head"><div><h3>${escapeHtml(entity.nome)}</h3><p>${escapeHtml(period)}</p></div>
      <button type="button" class="gc-btn" data-conf-registar="${id}">${isActivity?"Registar atividade":"Abrir registo da clínica"}</button></div>
    ${rows.length ? rows.map(row=>{
      const pid=escapeHtml(row.id);
      const state=row.financial_status || "normal";
      const paid=state==="pago";
      const sent=paid || state==="recibo_enviado";
      const waived=state==="honorarios_dispensados";
      return `<div class="rd-external-day">
        <div><strong>${escapeHtml(date(row.data_inicio))}${row.data_fim && row.data_inicio!==row.data_fim?` a ${escapeHtml(date(row.data_fim))}`:""}</strong>
          ${row.descricao?` · ${escapeHtml(row.descricao)}`:""}</div><strong>${waived?"Dispensa":pgEur(Number(row.valor_calculado||0))}</strong>
        <div class="gc-hba-actions">
          ${isActivity&&!waived?`<button type="button" class="gc-btn btnPresEstado" data-pid="${pid}" data-fs="${escapeHtml(state)}">${sent?"✓ Recibo enviado":"Recibo enviado"}</button>
          <button type="button" class="gc-btn btnPresEstado2" data-pid="${pid}" data-fs="${escapeHtml(state)}">${paid?"✓ Pago":"Pagamento recebido"}</button>`:""}
          <button type="button" class="gc-btn btnFinEditPresenca" data-pid="${pid}">Editar registo</button>
          ${row.imagens_agenda?.length ? `<button type="button" class="gc-btn" data-external-images="${pid}">Imagens (${row.imagens_agenda.length})</button><span data-image-links></span>` : ""}</div>
        ${Array.isArray(row.subsistemas)&&row.subsistemas.length ? `<details><summary>Serviços registados</summary><ul>${row.subsistemas.map(item=>
          `<li>${escapeHtml(item.nome_servico || item.subsistema || "")} · ${escapeHtml(String(item.n ?? 0))} · ${pgEur(Number(item.subtotal||0))}</li>`).join("")}</ul></details>`:""}
      </div>`;
    }).join("") : "<p>Sem atividade registada neste período.</p>"}
  </article>`;
}

const DEFAULT_FPF_TYPES = ["Estágio","Jogo","Treino"].map((name,index)=>({
  id:String(index), name, rates:[{from:"", value:200}],
}));

function fpfRateAt(type,date) {
  return type?.rates.findLast(rate=>rate.from <= date)?.value;
}

function renderFpfSettings(today) {
  return `<details class="rd-external-card" data-fpf-settings>
    <summary>Tipos de ação e valores</summary>
    <form>
      <label>Tipo a configurar <select name="existing"></select></label>
      <label>Nome do tipo de ação <input name="name" maxlength="80" required></label>
      <ul data-fpf-history></ul>
      <div class="rd-external-activity-dates">
        <label>Diária (€) <input name="value" type="number" min="0" max="9999999.99" step="0.01"></label>
        <label>Em vigor a partir de <input name="from" type="date" value="${today}"></label>
      </div>
      <button class="gc-btn" type="submit">Guardar tipo e valor</button>
    </form>
    <p role="status"></p>
  </details>`;
}

async function bindFpfSettings(panel,select,eur,onSelectionChange) {
  const table = () => window.sb.from("fpf_activity_settings");
  const editor = panel.querySelector("form");
  const {existing,name,value,from} = editor.elements;
  const status = panel.querySelector("[role=status]");
  const history = panel.querySelector("[data-fpf-history]");
  const submit = editor.querySelector("[type=submit]");
  submit.disabled = true;
  const {data,error} = await table().select("activity_types,revision").maybeSingle();
  if (!panel.isConnected) return;
  if (error) {
    status.textContent = "Não foi possível carregar os tipos de ação. Continua disponível o registo com valor manual.";
    return;
  }
  let revision = data?.revision;
  let types = data?.activity_types ?? DEFAULT_FPF_TYPES;
  const options = () => types.map(type=>`<option value="${escapeHtml(type.id)}">${escapeHtml(type.name)}</option>`).join("");
  const refresh = (editId,selectedId) => {
    existing.innerHTML = '<option value="">Novo tipo de ação</option>' + options();
    select.innerHTML = options() + '<option value="">Outro (valor manual)</option>';
    existing.value = editId;
    select.value = selectedId;
    existing.onchange();
    onSelectionChange(types);
  };
  existing.onchange = () => {
    const type = types.find(item=>item.id === existing.value);
    name.value = type?.name ?? "";
    value.value = "";
    history.innerHTML = (type?.rates ?? []).map(rate=>`<li>${rate.from ? escapeHtml(rate.from.split("-").reverse().join("/")) : "Valor inicial"} · ${eur(rate.value)}</li>`).join("");
  };
  refresh("",types[0]?.id ?? "");
  submit.disabled = false;
  editor.onsubmit = async event => {
    event.preventDefault();
    if (submit.disabled) return;
    const type = types.find(item=>item.id === existing.value);
    const label = name.value.trim();
    const hasRate = value.value !== "";
    if (!label || (!type && !hasRate) || (hasRate && !from.value)) {
      status.textContent = "Indica o nome e, para uma nova diária, o valor e a data de entrada em vigor.";
      return;
    }
    if (types.some(item=>item.id !== type?.id && item.name.toLocaleLowerCase("pt-PT") === label.toLocaleLowerCase("pt-PT"))) {
      status.textContent = "Já existe um tipo de ação com esse nome.";
      return;
    }
    const rates = type?.rates ?? [];
    const updated = {
      id:type?.id ?? crypto.randomUUID(), name:label,
      rates:hasRate ? [...rates.filter(rate=>rate.from !== from.value), {from:from.value,value:value.valueAsNumber}]
        .sort((a,b)=>a.from.localeCompare(b.from)) : rates,
    };
    const next = type ? types.map(item=>item.id === type.id ? updated : item) : [...types,updated];
    const nextRevision = crypto.randomUUID();
    const payload = {activity_types:next, revision:nextRevision};
    submit.disabled = true;
    try {
      const request = revision ? table().update(payload).eq("revision",revision) : table().insert(payload);
      const result = await request.select("revision").maybeSingle();
      if (result.error || !result.data) {
        status.textContent = result.error && result.error.code !== "23505"
          ? "Não foi possível guardar a configuração." : "A configuração mudou noutra janela. Reabre a FPF e volta a tentar.";
        return;
      }
      revision = nextRevision;
      types = next;
      refresh(updated.id,select.value);
      status.textContent = "Configuração guardada.";
    } catch (error) {
      console.error(error);
      status.textContent = "Não foi possível guardar a configuração.";
    } finally {
      submit.disabled = false;
    }
  };
}

function renderExternalActivityForm(entity) {
  const today = new Date().toLocaleDateString("sv-SE", {timeZone:"Europe/Lisbon"});
  const isFpf = entity.nome === "FPF";
  return `<div class="rd-activity-layout"><form class="rd-external-card rd-external-activity-form" data-day-form data-external-activity-form>
    <h4>Registar atividade</h4>
    <div class="rd-external-activity-dates">
      <label>Data de início <input type="date" name="start" value="${today}" required></label>
      <label>Data de fim <input type="date" name="end" min="${today}"></label>
    </div>
    ${isFpf ? '<label>Tipo de ação <select name="activityType"><option value="">Outro (valor manual)</option></select></label><p data-fpf-rate-info></p>' : ''}
    <label>Descrição <input name="description" placeholder="${isFpf ? "Jogo, estágio ou treino" : "Descrição da atividade"}"></label>
    <label>Valor por dia (€) <input type="number" name="rate" min="0" step="0.01" value="${isFpf ? 200 : 0}" required></label>
    <label>Notas <input name="notes"></label>
    <p><output name="total"></output></p>
    <button class="gc-btn" type="submit">Guardar atividade</button>
    <p role="status" data-activity-status></p>
  </form>${isFpf ? renderFpfSettings(today) : ""}</div>`;
}

function bindExternalActivityForm(form, entity, eur, onSaved) {
  const {start, end, rate, description, notes, total, activityType} = form.elements;
  let fpfTypes = [];
  let manualRate = false;
  const selectedType = () => fpfTypes.find(type=>type.id === activityType?.value);
  const rateInfo = form.querySelector("[data-fpf-rate-info]");
  const submit = form.querySelector("[type=submit]");
  const status = form.querySelector("[data-activity-status]");
  const days = () => (Date.parse(end.value || start.value) - Date.parse(start.value)) / 86400000 + 1;
  const amount = () => Math.round(days() * rate.valueAsNumber * 100) / 100;
  const update = () => {
    end.min = start.value;
    const count = days();
    total.value = count >= 1 && rate.validity.valid ? `${count} ${count === 1 ? "dia" : "dias"} · ${eur(amount())}` : "—";
  };
  function suggestRate() {
    const type = selectedType();
    const suggested = fpfRateAt(type,start.value);
    if (!manualRate) rate.value = suggested ?? (type ? "" : rate.value);
    const changesDuringActivity = type?.rates.some(entry=>entry.from > start.value && entry.from <= end.value && entry.value !== suggested);
    rate.setCustomValidity(!manualRate && changesDuringActivity ? "Divide a atividade na data da alteração ou indica uma diária manual." : "");
    rateInfo.textContent = !manualRate && changesDuringActivity
      ? "A diária muda neste intervalo. Divide a atividade na data da alteração ou indica uma diária manual."
      : type && suggested === undefined && !manualRate ? "Sem diária em vigor nesta data. Indica o valor manualmente." : "";
    update();
  }
  form.addEventListener("input", event=>{
    if (!activityType) return update();
    if (event.target === rate) manualRate = rate.value !== "";
    if (event.target === activityType) {
      manualRate = false;
      rate.value = "";
    }
    suggestRate();
  });
  if (activityType) {
    const settings = form.parentElement.querySelector("[data-fpf-settings]");
    bindFpfSettings(settings,activityType,eur,types=>{
      fpfTypes = types;
      suggestRate();
    }).catch(error=>{
      console.error(error);
      settings.querySelector("[role=status]").textContent = "Não foi possível carregar os tipos de ação.";
    });
  }
  update();
  form.onsubmit = async event => {
    event.preventDefault();
    if (submit.disabled || !form.reportValidity()) return;
    const date = start.value;
    const finish = end.value || date;
    submit.disabled = true;
    status.textContent = "";
    try {
      await insertPresenca({
        entidade_id:entity.id, data_inicio:date, data_fim:finish,
        tipo:date === finish ? "dia" : "intervalo",
        descricao:[selectedType()?.name,description.value.trim()].filter(Boolean).join(" · ") || null, valor_dia:rate.valueAsNumber,
        valor_calculado:amount(), notas:notes.value.trim() || null,
      });
    } catch (error) {
      console.error(error);
      status.textContent = "Não foi possível guardar a atividade.";
      submit.disabled = false;
      return;
    }
    await onSaved(date);
  };
}

function renderClinicasExternas(entities,selected,presencas,periodoLabel,eur,atividadeManual,canCreate) {
  const active = selected?.id;
  const items = presencas.filter(p=>p.entidade_id===active);
  const standardClinicNames = ["Cintramédica","Dr. José Capitão","Fisicontrol","Hospital Luz Oeiras"];
  const clinicButton = entity=>`<button type="button" class="gc-btn rd-external-choice" data-clinica-externa="${escapeHtml(entity.id)}" aria-pressed="${entity.id===active}">${escapeHtml(entity.nome)}</button>`;
  const activityButton = entity=>{
    const label = entity.nome==="FPF" ? "Estágio FPF" : entity.nome==="Universidade Católica"
      ? "Módulo · Universidade Católica" : entity.nome;
    return `<button type="button" class="gc-btn rd-external-choice" data-clinica-externa="${escapeHtml(entity.id)}" aria-pressed="${entity.id===active}">${escapeHtml(label)}</button>`;
  };
  const existing = standardClinicNames.map(name=>entities.find(entity=>entity.nome===name)).filter(Boolean);
  const fixedActivities = ["FPF","Universidade Católica"].map(name=>atividadeManual.find(entity=>entity.nome===name)).filter(Boolean);
  const buttons = [
    ...existing.map(clinicButton),
    ...fixedActivities.map(activityButton),
    ...entities.filter(entity=>!existing.includes(entity)).map(clinicButton),
    ...atividadeManual.filter(entity=>!fixedActivities.includes(entity)).map(activityButton),
  ].join("");
  return `<section class="gc-conf" aria-label="Outras Clínicas/Atividades">
    <link rel="stylesheet" href="/modules/faturacao-visual.css">
    <div class="gc-conf-head">
      <h2>Outras Clínicas/Atividades</h2>
      <div class="rd-external-month" role="group" aria-label="Navegação mensal">
        <button type="button" class="gc-btn" id="finNavPrev" aria-label="Mês anterior">‹</button>
        <span aria-live="polite">${escapeHtml(periodoLabel)}</span>
        <button type="button" class="gc-btn" id="finNavNext" aria-label="Mês seguinte">›</button>
      </div>
    </div>
    <div class="rd-external-toolbar" role="group" aria-label="Clínicas externas e atividades">
      ${buttons}
      ${canCreate ? '<button type="button" class="gc-btn rd-add-external" data-add-external aria-controls="rd-new-external" aria-expanded="false" aria-label="Adicionar clínica externa ou atividade">+</button>' : ''}
    </div>
    ${canCreate ? `<form id="rd-new-external" class="rd-new-external" hidden>
      <fieldset><legend>Adicionar à barra</legend>
        <label><input type="radio" name="kind" value="diaria" checked> Clínica externa</label>
        <label><input type="radio" name="kind" value="modulo"> Atividade</label>
      </fieldset>
      <label>Nome <input name="name" required maxlength="120"></label>
      <button type="submit" class="gc-btn">Adicionar</button>
      <button type="button" class="gc-btn" data-cancel-external>Cancelar</button>
      <span role="status" data-new-external-status></span>
    </form>` : ''}
    ${selected ? `<article class="gc-nc">
      <div class="gc-nc-head"><h3>${escapeHtml(selected.nome)}</h3></div>
      ${atividadeManual.includes(selected) ? renderExternalActivityForm(selected) : '<div data-external-workspace>A carregar os serviços…</div>'}
      <h4>Dias registados</h4>
      ${items.map(row=>`<div class="rd-external-day"><span>${escapeHtml(row.data_inicio.split("-").reverse().join("/"))}${row.data_fim && row.data_fim !== row.data_inicio ? ` – ${escapeHtml(row.data_fim.split("-").reverse().join("/"))}` : ""}${row.descricao?` · ${escapeHtml(row.descricao)}`:''}</span><strong>${eur(Number(row.valor_calculado || 0))}</strong>
        ${row.imagens_agenda?.length ? `<button type="button" class="gc-btn" data-external-images="${escapeHtml(row.id)}">Imagens (${row.imagens_agenda.length})</button><span data-image-links></span>` : ''}</div>`).join("") || '<p>Sem dias registados no período.</p>'}
    </article>` : '<p>Sem clínicas externas disponíveis.</p>'}
  </section>`;
}

/* ==== FC — Render principal ==== */

/* ---- FC.1 — renderFinancas ---- */
export async function renderFinancas() {
  const content = document.querySelector(".gc-content");
  if (!content) return;

  content.innerHTML = `<div style="display:flex;align-items:center;justify-content:center;height:200px;color:#94a3b8;font-size:13px;">A carregar...</div>`;

  const now = new Date();
  let ano   = now.getFullYear();
  let mes   = now.getMonth() + 1;
  let vistaActual   = "clinica"; // clinica | registos | analise
  let clinicaFiltro = ""; // "" = todas
  let periodoIni    = ""; // data livre de/até
  let periodoFim    = "";
  let modoFecho = "mes";
  const hojeFechoInicial = lisbonDay(now);
  let dataFecho = new Date(Date.UTC(Number(hojeFechoInicial.slice(0,4)),Number(hojeFechoInicial.slice(5,7))-2,1)).toISOString().slice(0,10);
  /* FASE 2A — Panorama Geral, coexiste com a vista clássica (não a substitui). */
  /* FASE 2A.1 — toggle temporariamente escondido durante o alinhamento
     visual do Panorama Geral (pedido explícito); a vista clássica continua
     100% intacta no código, só não está acessível pela UI neste momento.
     Reverter para "classico" (e voltar a mostrar o toggle) faz parte da
     Fase 2B. */
  let vistaGeral    = "novo"; // classico | novo

  /* FASE 2B.1 — navegação Panorama Geral → Detalhe da Clínica */
  let vistaRendimentos = "panorama"; // panorama | detalhe
  let clinicaDetalheId = null;

  /* FASE 3.2 — vista principal do módulo Rendimentos (dentro da vista
     "novo"): dashboard | panorama. Reutiliza a variável já criada no
     Passo 1 (vistaDashboard) em vez de introduzir vistaPrincipalRendimentos
     — não havia nenhum uso prévio a preservar, por isso é seguro dar-lhe
     agora o significado real de "vista principal activa". vistaGeral
     continua a decidir Clássico vs. família nova (inalterado); vistaRendimentos
     continua a ter prioridade sempre que === "detalhe" (Detalhe da Clínica).
     "dashboard" é a vista inicial, como pedido. */
  let vistaDashboard = "dashboard"; // dashboard | panorama
  let selecaoDashboard = { entidadeId: null, dia: null };
  let clinicaExternaAtiva = "";
  let externalBillingId = "";

  async function render() {
    let entidades = [], registos = [], presencas = [], controloFaturacao = [];
    try {
      const loadParams = periodoIni && periodoFim
        ? { dataIni: periodoIni, dataFim: periodoFim }
        : { mes, ano };
      const allPages = Boolean(periodoIni && periodoFim && periodoIni.slice(5)==="01-01" && periodoFim.slice(5)==="12-31");
      [entidades, registos, presencas, controloFaturacao] = await Promise.all([
        loadEntidades(),
        loadRegistos({...loadParams,allPages:true}),
        loadPresencas({...loadParams,allPages}),
        loadControloFaturacao({...loadParams,allPages})
      ]);
    } catch (e) {
      console.error("renderFinancas load falhou:", e);
      content.innerHTML = `<div style="color:#b00020;padding:20px;">Erro ao carregar. Vê a consola.</div>`;
      return;
    }

    /* FASE 2A — clinic_prices só é preciso para o Panorama Geral (Faturado/
       Resultado). Só carrega quando essa vista está activa, para não pesar
       a vista clássica. Um pedido por clínica com entidade tipo 'acto'. */
    let clinicPricesByClinicId = {};
    if (vistaGeral === "novo") {
      const clinicIdsAto = [...new Set(
        entidades.filter(e => e.clinic_id && e.tipo === "acto").map(e => e.clinic_id)
      )];
      try {
        const pares = await Promise.all(
          clinicIdsAto.map(async id => [id, buildClinicPricesByProc(await loadClinicPrices(id))])
        );
        clinicPricesByClinicId = Object.fromEntries(pares);
      } catch (e) {
        console.error("Panorama Geral: falha a carregar clinic_prices:", e);
      }
    }

    /* ── Filtro por clínica ── */
    const registosFiltrados = clinicaFiltro
      ? registos.filter(r => r.entidade_id === clinicaFiltro)
      : registos;
    _contabCache = { entidades, registos: registosFiltrados, presencas, periodoLabel: (periodoIni && periodoFim) ? `${periodoIni} a ${periodoFim}` : mesLabel(ano, mes) };

    /* ── Métricas globais / Avenças / Totais ── */
    /* FASE 1: extraído para computeGlobalTotals() (FB.10) — corpo idêntico,
       mesmos nomes de variável, só mudou de sítio. */
    const {
      realizadas, dispensadas, faltas, _hoje, pendentes,
      totalReal, totalPend, valorPerdido, mediaConsulta,
      avencas, totalAvencas, avencasRealizadas, totalAvencasRealizadas,
      totalPresencas, totalAvExternas, totalActividadeExterna, totalGeral,
    } = computeGlobalTotals(registosFiltrados, entidades, presencas, clinicaFiltro);

    /* ── Pendentes vencidos ── */
    const hoje = new Date(); hoje.setHours(0,0,0,0);
    const pendVencidos = pendentes.filter(r => {
      if (!r.data) return false;
      return new Date(r.data + "T00:00:00") < hoje && new Date(r.data + "T00:00:00") < _hoje;
    });
    const pvPorEnt = {};
    pendVencidos.forEach(r => {
      const nome = (r.entidades_financeiras || {}).nome || "—";
      if (!pvPorEnt[nome]) pvPorEnt[nome] = [];
      pvPorEnt[nome].push(r);
    });

    /* ── Tabs de mês — 3 meses ── */
    const meses = [];
    for (let i = 2; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      meses.push({ ano: d.getFullYear(), mes: d.getMonth() + 1 });
    }

    /* ── Entidades externas (FPF, UC — sem clinic_id) ── */
    const entExternas  = entidades.filter(e => !e.clinic_id && e.tipo !== "avenca");
    /* Sub-grupos: "por dia de consultas" (sempre visíveis) vs "quando requisitado" (FPF/Católica) */
    const clinicasExternas = entidades.filter(e=>e.tipo==="diaria" && e.nome!=="FPF" &&
      (!e.clinic_id || ["Cintramédica","Fisicontrol","Dr. José Capitão","Hospital Luz Oeiras"].includes(e.nome)));
    const atividadeManual = entidades.filter(e=>e.nome==="FPF" || (e.tipo==="modulo" && (!e.clinic_id || e.nome==="Universidade Católica")));
    const externalBilling = [...clinicasExternas,...atividadeManual];
    const entidadeExterna = externalBilling.find(e=>e.id===clinicaExternaAtiva) || externalBilling[0];
    const externalBillingIds = new Set(externalBilling.map(entity=>entity.id));
    const legacyExternal = vistaDashboard==="faturacao"
      ? entExternas.filter(entity=>!externalBillingIds.has(entity.id)) : entExternas;
    const entFixasDia = legacyExternal.filter(e => e.sempre_visivel);
    const entManuais  = legacyExternal.filter(e => !e.sempre_visivel);
    // Clínicas reais: entidades-acto + avenças cujo clinic_id NÃO tenha já uma entidade-acto
    // (ex.: Liga só tem avença → ganha cartão; AlfraClinic-Direcção tem clinic_id com acto → fica agregada, sem cartão próprio)
    const clinicIdsComActo = new Set(
      entidades.filter(e => e.clinic_id && e.tipo === "acto").map(e => e.clinic_id)
    );
    const entClinicasTodas = entidades.filter(e =>
      e.clinic_id && (
        e.tipo === "acto" ||
        (e.tipo === "avenca" && !clinicIdsComActo.has(e.clinic_id))
      )
    );
    const entClinicas  = clinicaFiltro
      ? entClinicasTodas.filter(e => e.id === clinicaFiltro)
      : entClinicasTodas;

    /* ── Dados por clínica para vista "Por clínica" ── */
    /* FASE 1: extraído para computeClinicMetrics() (FB.11) — mesmo corpo,
       wrapper de 1 linha para não obrigar a renomear as ~dezenas de
       chamadas a dadosPorEntidade(...) espalhadas pelo template abaixo. */
    function dadosPorEntidade(entId) {
      return computeClinicMetrics(entId, entidades, registosFiltrados);
    }

    /* ── Dados analíticos ── */
    const porTipoGlobal = {};
    realizadas.forEach(r => {
      const t = r.tipo_acto || "Outro";
      porTipoGlobal[t] = (porTipoGlobal[t] || 0) + 1;
    });
    const tiposOrdenados = Object.entries(porTipoGlobal).sort((a, b) => b[1] - a[1]);
    const totalTipos = realizadas.length || 1;
    const tipoCores  = ["#185FA5","#378ADD","#85B7EB","#B5D4F4","#0C447C","#042C53"];
    const porSemana  = [0,0,0,0];
    realizadas.forEach(r => {
      if (!r.data) return;
      const dia = parseInt(r.data.slice(8,10), 10);
      porSemana[dia <= 7 ? 0 : dia <= 14 ? 1 : dia <= 21 ? 2 : 3]++;
    });

    /* ── Presencas por entidade ── */
    function presencasPorEntidade(entId) {
      return presencas.filter(p => p.entidade_id === entId);
    }

    /* FASE 2A — extraído para reutilizar tal-qual na vista clássica E no
       Panorama Geral (mesma expressão, computada uma vez por render()). */
    const entidadesExternasHTML = (avencas.length > 0 || legacyExternal.length > 0) ? `
  <div class="fin-ext-wrap">
    <div style="font-size:11px;color:#94a3b8;text-transform:uppercase;letter-spacing:.06em;font-weight:500;margin-bottom:10px;">Entidades externas</div>

    <!-- ── G1: Fixo mensal (HBA) ── -->
    ${avencas.length > 0 ? `
    <div style="font-size:10px;color:#26215C;font-weight:700;text-transform:uppercase;letter-spacing:.04em;margin:0 0 5px 2px;">Fixo mensal</div>
    <div style="background:#fff;border:0.5px solid #e2e8f0;border-radius:12px;overflow:hidden;margin-bottom:14px;">
      ${avencas.map(e => {
        const reg = registosFiltrados.find(r => r.entidade_id === e.id && r.tipo_acto === "Avença mensal" && r.appt_status === "done");
        const fs  = reg?.financial_status || "normal";
        const btnRecibo = fs === "normal"
          ? `<button class="btnAvencaEstado gc-btn-sm" data-id="${reg?.id||""}" data-fs="${fs}" data-campo="recibo" style="flex:1;font-size:11px;">Recibo enviado</button>`
          : `<button class="btnAvencaEstado gc-btn-sm" data-id="${reg?.id||""}" data-fs="${fs}" data-campo="recibo" style="flex:1;font-size:11px;border-color:#9FE1CB;background:#E1F5EE;color:#085041;">✓ Recibo enviado</button>`;
        const btnPago = fs === "pago"
          ? `<button class="btnAvencaEstado gc-btn-sm" data-id="${reg?.id||""}" data-fs="${fs}" data-campo="pago" style="flex:1;font-size:11px;border-color:#9FE1CB;background:#E1F5EE;color:#085041;">✓ Pago</button>`
          : `<button class="btnAvencaEstado gc-btn-sm" data-id="${reg?.id||""}" data-fs="${fs}" data-campo="pago" style="flex:1;font-size:11px;">Pagamento recebido</button>`;
        if (vistaDashboard === "faturacao") return `<div class="gc-hba">
          <div class="gc-hba-info"><strong>${escapeHtml(e.nome)}</strong><small>Avença mensal</small></div>
          <strong>${pgEur(e.avenca_valor || 0)}</strong><div class="gc-hba-actions">${btnRecibo}${btnPago}</div></div>`;
        return `<div style="padding:10px 14px;border-bottom:0.5px solid #f1f5f9;">
          <div style="display:flex;justify-content:space-between;align-items:baseline;">
            <span style="font-size:13px;font-weight:500;color:#0f172a;">${escapeHtml(e.nome)} <span style="font-size:10px;background:#CECBF6;color:#26215C;padding:2px 7px;border-radius:8px;">mensal fixo</span></span>
            <span style="font-size:13px;font-weight:700;color:#0f2d52;">${Number(e.avenca_valor||0).toLocaleString("pt-PT",{style:"currency",currency:"EUR"})}</span>
          </div>
          <div style="font-size:10px;color:#94a3b8;margin-top:1px;">${Number(e.avenca_valor||0).toLocaleString("pt-PT",{style:"currency",currency:"EUR"})}/mês</div>
          <div style="display:flex;gap:6px;margin-top:8px;">${btnRecibo}${btnPago}</div>
        </div>`;
      }).join("")}
    </div>
    ` : ""}

    <!-- ── G2: Por dia de consultas (sempre visíveis) ── -->
    ${entFixasDia.length > 0 ? `
    <div style="font-size:10px;color:#854F0B;font-weight:700;text-transform:uppercase;letter-spacing:.04em;margin:0 0 5px 2px;">Por dia de consultas</div>
    <div style="background:#fff;border:0.5px solid #e2e8f0;border-radius:12px;overflow:hidden;margin-bottom:14px;">
      ${entFixasDia.map(e => {
        const ps  = presencasPorEntidade(e.id).slice().sort((a,b) => (a.data_inicio < b.data_inicio ? -1 : 1));
        const tot = ps.reduce((s,p) => s + Number(p.valor_calculado||0), 0);
        return `<div style="padding:9px 14px;border-bottom:0.5px solid #f1f5f9;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span style="font-size:13px;font-weight:600;color:#0f172a;">${escapeHtml(e.nome)}</span>
            <div style="display:flex;align-items:center;gap:8px;">
              ${tot > 0
                ? `<span style="font-size:13px;font-weight:700;color:#0f2d52;">${tot.toLocaleString("pt-PT",{style:"currency",currency:"EUR"})}</span>`
                : `<span style="font-size:11px;color:#cbd5e1;">sem dias este mês</span>`}
              <button class="gc-btn-sm btnFinNovaPresenca" data-entid="${e.id}" data-nome="${escapeHtml(e.nome)}" data-tipo="${e.tipo}" style="font-size:11px;padding:3px 10px;border-color:#1a56db;background:#1a56db;color:#fff;">+ dia</button>
            </div>
          </div>
          ${ps.map(p => {
            const dI = new Date(p.data_inicio+"T00:00:00").toLocaleDateString("pt-PT");
            return `<div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px;padding:4px 10px;background:#f8fafc;border-radius:6px;">
              <span style="font-size:11px;color:#64748b;">${dI}${p.descricao ? " · "+escapeHtml(p.descricao) : ""}</span>
              <span style="font-size:11px;color:#64748b;display:flex;gap:8px;align-items:center;"><b style="color:#0f2d52;">${Number(p.valor_calculado||0).toLocaleString("pt-PT",{style:"currency",currency:"EUR"})}</b><button class="btnFinEditPresenca" data-pid="${p.id}" style="border:none;background:none;color:#1a56db;cursor:pointer;font-size:11px;padding:0;">editar</button></span>
            </div>`;
          }).join("")}
          ${e.usa_subsistemas ? `<div style="border-top:0.5px solid #f1f5f9;padding:7px 10px;display:flex;align-items:center;justify-content:space-between;margin-top:4px;"><span style="font-size:11px;color:#94a3b8;display:flex;align-items:center;gap:4px;"><i class="ti ti-layout-list" style="font-size:13px;" aria-hidden="true"></i> Preços por subsistema</span><button class="gc-btn-sm btnFinConfigSubsistemas" data-entid="${e.id}" data-nome="${escapeHtml(e.nome)}" style="font-size:11px;padding:3px 8px;">⚙ Configurar</button></div>` : ""}
        </div>`;
      }).join("")}
    </div>
    ` : ""}

    <!-- ── G3: Quando requisitado (FPF, Católica) ── -->
    ${entManuais.length > 0 ? `
    <div style="font-size:10px;color:#64748b;font-weight:700;text-transform:uppercase;letter-spacing:.04em;margin:0 0 5px 2px;">Quando requisitado</div>
    <div style="background:#fff;border:0.5px solid #e2e8f0;border-radius:12px;overflow:hidden;">
      <div style="display:flex;gap:6px;padding:9px 14px;border-bottom:0.5px solid #f1f5f9;flex-wrap:wrap;">
        ${entManuais.map(e => `<button class="gc-btn-sm btnFinNovaPresenca" data-entid="${e.id}" data-nome="${escapeHtml(e.nome)}" data-tipo="${e.tipo}" style="font-size:11px;">+ ${escapeHtml(e.nome.split(" ")[0])}</button>`).join("")}
      </div>
      ${(() => {
        const todas = entManuais.flatMap(e => presencasPorEntidade(e.id).map(p => ({ e, p })));
        if (todas.length === 0) return `<div style="padding:16px;text-align:center;color:#cbd5e1;font-size:12px;">Sem registos este mês.</div>`;
        return todas.map(({ e, p }) => {
          const dI = new Date(p.data_inicio+"T00:00:00").toLocaleDateString("pt-PT");
          const dF = p.data_inicio !== p.data_fim ? new Date(p.data_fim+"T00:00:00").toLocaleDateString("pt-PT") : null;
          const fs = p.financial_status || "normal";
          return `<div style="padding:9px 14px;border-bottom:0.5px solid #f1f5f9;">
            <div style="display:flex;justify-content:space-between;align-items:baseline;">
              <span style="font-size:13px;font-weight:600;color:#0f172a;">${escapeHtml(e.nome)}${p.descricao ? " — "+escapeHtml(p.descricao) : ""}</span>
              <span style="font-size:13px;font-weight:700;color:#0f2d52;">${Number(p.valor_calculado||0).toLocaleString("pt-PT",{style:"currency",currency:"EUR"})}</span>
            </div>
            <div style="font-size:11px;color:#94a3b8;margin-top:1px;">${dI}${dF ? " → "+dF : ""}${p.num_dias > 1 ? " · "+p.num_dias+" dias" : ""}</div>
            <div style="display:flex;gap:6px;margin-top:8px;">
              <button class="gc-btn-sm btnPresEstado" data-pid="${p.id}" data-fs="${fs}" style="flex:1;font-size:11px;${fs !== "normal" ? "border-color:#9FE1CB;background:#E1F5EE;color:#085041;" : ""}">${fs !== "normal" ? "✓ Recibo enviado" : "Recibo enviado"}</button>
              <button class="gc-btn-sm btnPresEstado2" data-pid="${p.id}" data-fs="${fs}" style="flex:1;font-size:11px;${fs === "pago" ? "border-color:#9FE1CB;background:#E1F5EE;color:#085041;" : ""}">${fs === "pago" ? "✓ Pago" : "Pagamento recebido"}</button>
              <button class="gc-btn-sm btnFinEditPresenca" data-pid="${p.id}" style="font-size:11px;">Editar</button>
            </div>
          </div>`;
        }).join("");
      })()}
    </div>
    ` : ""}
  </div>
  ` : "";

    /* ============================================================
       HTML
    ============================================================ */
    let modoAtivo = "mes";
    if (periodoIni && periodoFim) {
      const _s = semanaInfo(periodoIni);
      if (periodoIni === periodoFim) modoAtivo = "dia";
      else if (_s.inicio === periodoIni && _s.fim === periodoFim) modoAtivo = "semana";
      else if (periodoIni.slice(5) === "01-01" && periodoFim.slice(5) === "12-31" && periodoIni.slice(0, 4) === periodoFim.slice(0, 4)) modoAtivo = "ano";
      else modoAtivo = "intervalo";
    }
    let navLabel = "";
    if (modoAtivo === "mes") navLabel = `${new Date(ano, mes - 1, 1).toLocaleString("pt-PT", { month: "long" })} ${ano}`;
    else if (modoAtivo === "dia") navLabel = new Date(periodoIni + "T00:00:00").toLocaleDateString("pt-PT", { weekday: "short", day: "2-digit", month: "short", year: "numeric" });
    else if (modoAtivo === "semana") navLabel = semanaInfo(periodoIni).label;
    else if (modoAtivo === "ano") navLabel = periodoIni.slice(0, 4);
    /* FASE 2A: o template gigante abaixo (idêntico ao de sempre) passa a
       ficar guardado numa variável em vez de ir directo para content.innerHTML,
       para poder coexistir com o Panorama Geral — ver despacho no fim. */
    const classicoHTML = `
<style>
.fin-mc{background:#f8fafc;border-radius:10px;padding:14px 16px}
.fin-mc-l{font-size:10px;color:#94a3b8;text-transform:uppercase;letter-spacing:.06em;margin-bottom:6px;font-weight:500}
.fin-mc-v{font-size:22px;font-weight:700}
.fin-mc-s{font-size:11px;color:#94a3b8;margin-top:3px}
.fin-mtab{padding:5px 12px;border-radius:6px;font-size:12px;font-weight:500;cursor:pointer;color:#64748b;border:0.5px solid #e2e8f0;background:#fff;font-family:inherit}
.fin-mtab.on{background:#0f2d52;color:#fff;border-color:#0f2d52}
.fin-vtabs{display:flex;gap:8px;background:#f1f5f9;padding:5px;border-radius:12px;margin-bottom:18px}
.fin-vtab{flex:1;padding:11px 18px;font-size:14px;font-weight:500;cursor:pointer;color:#334155;border:none;background:#e8edf2;border-radius:8px;font-family:inherit;display:flex;align-items:center;justify-content:center;gap:7px;transition:all .12s}
.fin-vtab:hover{color:#0f172a;background:#d1dae4}
.fin-vtab.on{color:#fff;background:#0f2d52}
.fin-vtab.on:hover{background:#0f2d52}
.fin-card{background:#fff;border:0.5px solid #e2e8f0;border-radius:12px;overflow:hidden}
.fin-card-head{padding:12px 16px;border-bottom:0.5px solid #e2e8f0;display:flex;justify-content:space-between;align-items:center}
.fin-card-title{font-size:13px;font-weight:700;color:#0f172a}
.fin-tbl{width:100%;border-collapse:collapse;font-size:12px}
.fin-tbl th{padding:7px 14px;background:#f8fafc;border-bottom:0.5px solid #e2e8f0;text-align:left;font-size:10px;font-weight:600;color:#94a3b8;text-transform:uppercase;letter-spacing:.05em}
.fin-tbl td{padding:9px 14px;border-bottom:0.5px solid #f1f5f9;vertical-align:middle}
.fin-tbl tr:last-child td{border-bottom:none}
.fin-tbl tr:hover td{background:#f8faff}
.pill-d{font-size:10px;background:#d1fae5;color:#065f46;padding:2px 6px;border-radius:4px;font-weight:500}
.pill-p{font-size:10px;background:#dbeafe;color:#1e40af;padding:2px 6px;border-radius:4px;font-weight:500}
.pill-f{font-size:10px;background:#fee2e2;color:#991b1b;padding:2px 6px;border-radius:4px;font-weight:500}
.pill-disp{font-size:10px;background:#fef3c7;color:#92400e;padding:2px 6px;border-radius:4px;font-weight:500}
.fin-cc-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-bottom:14px}
@media(max-width:1100px){.fin-cc-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:820px){.fin-cc-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:560px){.fin-cc-grid{grid-template-columns:1fr}}
.fin-cli-layout{display:block}
.fin-ext-wrap{margin-top:18px}
@media(min-width:1101px){
  .fin-cli-layout{display:flex;gap:16px;align-items:flex-start}
  .fin-cli-main{flex:0 0 60%;min-width:0}
  .fin-cli-side{flex:1 1 40%;min-width:0}
  .fin-cli-main .fin-cc-grid{grid-template-columns:repeat(3,minmax(0,1fr))}
  .fin-cli-side .fin-ext-wrap{margin-top:0}
}
.fin-avenca-strip{background:#E6F1FB;border:0.5px solid #B5D4F4;border-radius:10px;padding:12px 16px;display:flex;justify-content:space-between;align-items:center;margin-bottom:12px}
.gc-btn-sm{padding:5px 12px;border-radius:7px;border:0.5px solid #e2e8f0;background:#fff;font-size:12px;cursor:pointer;color:#0f172a;font-family:inherit}
.gc-btn-sm:hover{background:#f8fafc}
.fin-mais-btn{border:none;background:none;padding:0;font-size:11px;color:#185FA5;cursor:pointer;font-family:inherit;display:flex;align-items:center;gap:4px}
.fin-mais-box{display:none}
</style>

<!-- TOPO -->
<div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:16px;flex-wrap:wrap;gap:10px;">
  <div>
    <div style="font-size:19px;font-weight:800;color:#0f2d52;">Rendimentos</div>
    <div style="font-size:12px;color:#94a3b8;margin-top:2px;">${mesLabel(ano, mes)} · Dr. João Morais</div>
  </div>
  <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
    <select id="finSelClinica" style="padding:6px 10px;border:0.5px solid #e2e8f0;border-radius:8px;background:#fff;font-size:12px;color:#0f172a;font-family:inherit;">
      <option value="">Todas as clínicas</option>
      ${entClinicas.map(e => {
        const clinicaNome = (G.clinicsById && e.clinic_id && G.clinicsById[e.clinic_id]?.name)
          ? G.clinicsById[e.clinic_id].name
          : e.nome.split("—")[0].trim();
        return `<option value="${e.id}" ${clinicaFiltro === e.id ? "selected" : ""}>${escapeHtml(clinicaNome)}</option>`;
      }).join("")}
    </select>
    ${modoAtivo !== "intervalo" ? `<div style="display:flex;align-items:center;border:0.5px solid #cbd5e1;border-radius:8px;background:#fff;">
      <button id="finNavPrev" aria-label="Anterior" style="border:none;background:none;padding:6px 11px;cursor:pointer;color:#0f2d52;font-size:18px;line-height:1;">‹</button>
      ${modoAtivo === "dia"
        ? `<input type="date" id="finDiaPick" value="${periodoIni}" style="border:none;outline:none;background:none;font-size:13px;font-weight:600;color:#0f2d52;font-family:inherit;text-align:center;width:150px;cursor:pointer;">`
        : `<span style="font-size:13px;font-weight:600;color:#0f2d52;min-width:118px;text-align:center;text-transform:capitalize;">${navLabel}</span>`}
      <button id="finNavNext" aria-label="Seguinte" style="border:none;background:none;padding:6px 11px;cursor:pointer;color:#0f2d52;font-size:18px;line-height:1;">›</button>
    </div>` : ""}
    <button id="finHoje" style="border:0.5px solid #e2e8f0;background:#fff;font-size:12px;padding:6px 13px;border-radius:8px;color:#0f2d52;cursor:pointer;font-family:inherit;font-weight:600;">Hoje</button>
    <div style="display:flex;background:#f1f5f9;border-radius:8px;padding:3px;gap:2px;">
      <button data-modo="dia" class="finPreset" style="border:none;font-size:12px;padding:5px 11px;border-radius:6px;cursor:pointer;font-family:inherit;${modoAtivo === "dia" ? "background:#0f2d52;color:#fff;" : "background:none;color:#64748b;"}">Dia</button>
      <button data-modo="semana" class="finPreset" style="border:none;font-size:12px;padding:5px 11px;border-radius:6px;cursor:pointer;font-family:inherit;${modoAtivo === "semana" ? "background:#0f2d52;color:#fff;" : "background:none;color:#64748b;"}">Semana</button>
      <button data-modo="mes" class="finPreset" style="border:none;font-size:12px;padding:5px 11px;border-radius:6px;cursor:pointer;font-family:inherit;${modoAtivo === "mes" ? "background:#0f2d52;color:#fff;" : "background:none;color:#64748b;"}">Mês</button>
      <button data-modo="ano" class="finPreset" style="border:none;font-size:12px;padding:5px 11px;border-radius:6px;cursor:pointer;font-family:inherit;${modoAtivo === "ano" ? "background:#0f2d52;color:#fff;" : "background:none;color:#64748b;"}">Ano</button>
      <button data-modo="intervalo" class="finPreset" style="border:none;font-size:12px;padding:5px 11px;border-radius:6px;cursor:pointer;font-family:inherit;${modoAtivo === "intervalo" ? "background:#0f2d52;color:#fff;" : "background:none;color:#64748b;"}">Intervalo</button>
    </div>
    ${modoAtivo === "intervalo" ? `<div style="display:flex;align-items:center;gap:4px;background:#fff;border:0.5px solid #e2e8f0;border-radius:8px;padding:4px 10px;">
      <span style="font-size:11px;color:#94a3b8;white-space:nowrap;">De</span>
      <input id="finPeriodoIni" type="date" value="${periodoIni}" style="border:none;outline:none;font-size:12px;color:#0f172a;font-family:inherit;width:120px;" />
      <span style="font-size:11px;color:#94a3b8;white-space:nowrap;">Até</span>
      <input id="finPeriodoFim" type="date" value="${periodoFim}" style="border:none;outline:none;font-size:12px;color:#0f172a;font-family:inherit;width:120px;" />
    </div>` : ""}
    <button id="btnFinFechoMes" style="font-size:12px;padding:7px 14px;border-radius:8px;border:0.5px solid #6ee7b7;background:#d1fae5;color:#065f46;cursor:pointer;font-weight:600;">Fecho do mês</button>
  </div>
</div>

<!-- AVISO PENDENTES VENCIDOS -->
${pendVencidos.length > 0 ? `
<div style="background:#fef9ec;border:1px solid #f6c94e;border-radius:10px;padding:11px 16px;margin-bottom:14px;display:flex;gap:10px;align-items:flex-start;">
  <div style="font-size:16px;flex-shrink:0;">⚠️</div>
  <div style="flex:1;">
    <div style="font-size:13px;font-weight:700;color:#92400e;margin-bottom:4px;">${pendVencidos.length} consulta(s) com data passada ainda em estado pendente</div>
    ${Object.entries(pvPorEnt).map(([nome, rows]) => `
      <div style="font-size:12px;color:#78350f;margin-top:2px;">
        <b>${escapeHtml(nome)}</b> — ${rows.map(r => `${new Date(r.data+"T00:00:00").toLocaleDateString("pt-PT")} · ${escapeHtml(r.patients?.full_name||"—")}`).join(" | ")}
      </div>
    `).join("")}
    <div style="font-size:11px;color:#92400e;margin-top:6px;opacity:.8;">Actualize o estado na agenda antes de fechar o dia.</div>
  </div>
</div>
` : ""}

<!-- MÉTRICAS -->
<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-bottom:16px;">
  <div class="fin-mc">
    <div class="fin-mc-l">Consultas realizadas no GC</div>
    <div class="fin-mc-v" style="color:#059669;">${totalReal.toLocaleString("pt-PT",{style:"currency",currency:"EUR"})}</div>
    <div class="fin-mc-s">${realizadas.length} consulta(s) · média ${mediaConsulta.toLocaleString("pt-PT",{style:"currency",currency:"EUR"})}</div>
  </div>
  <div class="fin-mc">
    <div class="fin-mc-l">Actividade externa</div>
    <div class="fin-mc-v" style="color:#854F0B;">${totalActividadeExterna.toLocaleString("pt-PT",{style:"currency",currency:"EUR"})}</div>
    <div class="fin-mc-s">Beatriz Ângelo · Fisicontrol · Capitão · Cintramédica · Luz Oeiras</div>
  </div>
  <div class="fin-mc">
    <div class="fin-mc-l">Total do mês</div>
    <div class="fin-mc-v" style="color:#0f2d52;">${totalGeral.toLocaleString("pt-PT",{style:"currency",currency:"EUR"})}</div>
    <div class="fin-mc-s">soma de todas as entidades</div>
  </div>
</div>

<!-- TABS DE VISTA -->
<div class="fin-vtabs">
  <button class="fin-vtab${vistaActual==="clinica"?" on":""}" data-vista="clinica"><i class="ti ti-building-hospital" style="font-size:17px;"></i> Por clínica</button>
  <button class="fin-vtab${vistaActual==="registos"?" on":""}" data-vista="registos"><i class="ti ti-calculator" style="font-size:17px;"></i> Contabilidade</button>
  <button class="fin-vtab${vistaActual==="analise"?" on":""}" data-vista="analise"><i class="ti ti-chart-bar" style="font-size:17px;"></i> Análise</button>
</div>

<!-- ════ VISTA: POR CLÍNICA ════ -->
<div id="finVistaCli" style="display:${vistaActual==="clinica"?"block":"none"};">

  <div class="fin-cli-layout">
  <div class="fin-cli-main">
  <div style="font-size:11px;color:#94a3b8;text-transform:uppercase;letter-spacing:.06em;font-weight:500;margin-bottom:10px;">Clínicas</div>

  <!-- Grid de clínicas -->
  <div class="fin-cc-grid">
    ${entClinicas.map((e, idx) => {
      const d = dadosPorEntidade(e.id);
      const tipos = Object.entries(d.porTipo).sort((a,b) => b[1].valor - a[1].valor);
      const cliCores = ["#185FA5","#0F6E56","#854F0B","#534AB7","#993C1D","#27500A"];
      const cor = cliCores[idx % cliCores.length];
      const temFaltasOuDisp = Object.values(d.porTipo).some(v => v.falta > 0 || v.disp > 0);
      const ABREV_CARTAO = { "Liga dos Amigos do Hospital de Santarém": "Liga AH Santarém" };
      const nomeCli = ABREV_CARTAO[e.nome] || e.nome;
      return `
      <div class="fin-card fin-card-cli" data-entid="${e.id}"
           style="border-left:3px solid ${cor};border-radius:0 12px 12px 0;cursor:pointer;"
           title="Clique para ver registos desta clínica">
        <div class="fin-card-head" style="border-left:none;">
          <div>
            <div style="font-size:13px;font-weight:700;color:#0f172a;">${escapeHtml(nomeCli)}</div>
            <div style="font-size:11px;color:#94a3b8;margin-top:2px;">${e.gera_pdf_consulta ? `PDF contabilista a ${Number(e.valor_faturado||0).toFixed(0)}€/cons.` : "Consultas e procedimentos"}</div>
          </div>
          <div style="text-align:right;">
            <div style="font-size:15px;font-weight:700;color:${cor};">${d.totalEnt.toLocaleString("pt-PT",{style:"currency",currency:"EUR"})}</div>
            <div style="font-size:11px;color:#94a3b8;">realizadas</div>
          </div>
        </div>
        <div style="padding:0;">
          ${(() => {
            const ehAvenca = ([tipo]) => tipo === "Avença mensal";
            const avencaLinhas = tipos.filter(ehAvenca);
            const restoTipos = tipos.filter(t => !ehAvenca(t)).sort((a,b) => b[1].done - a[1].done);
            const ord = [...avencaLinhas, ...restoTipos];
            const topo = ord.slice(0, 3);
            const resto = ord.slice(3);
            const linha = ([tipo, v]) => `
                  <tr>
                    <td style="color:#475569;">${escapeHtml(tipo)}</td>
                    <td style="text-align:right;">
                      <div style="display:flex;gap:4px;justify-content:flex-end;align-items:center;flex-wrap:wrap;">
                        ${v.done > 0 ? `<span class="pill-d">${v.done}✓</span>` : ""}
                        ${v.pend > 0 ? `<span class="pill-p">${v.pend}⏳</span>` : ""}
                        ${v.falta > 0 ? `<span class="pill-f">${v.falta}✗</span>` : ""}
                        ${v.disp > 0 ? `<span class="pill-disp">${v.disp}D</span>` : ""}
                        <span style="font-size:12px;font-weight:700;color:#0f2d52;min-width:52px;text-align:right;">${v.valor > 0 ? v.valor.toLocaleString("pt-PT",{style:"currency",currency:"EUR"}) : "—"}</span>
                      </div>
                    </td>
                  </tr>`;
            if (ord.length === 0) return `<div style="padding:16px;text-align:center;color:#94a3b8;font-size:12px;">Sem registos — clique para ver detalhes</div>`;
            return `<table class="fin-tbl"><tbody>${topo.map(linha).join("")}</tbody></table>
              ${resto.length > 0 ? `
                <div class="fin-mais-box" data-mais="${e.id}">
                  <table class="fin-tbl" style="background:#f8fafc;"><tbody>${resto.map(linha).join("")}</tbody></table>
                </div>` : ""}`;
          })()}
          <div style="padding:8px 14px;border-top:0.5px solid #f1f5f9;display:flex;justify-content:space-between;align-items:center;">
            ${(() => {
              const nResto = Math.max(0, tipos.length - 3);
              return nResto > 0
                ? `<button class="fin-mais-btn" data-toggle="${e.id}" onclick="event.stopPropagation()"><span class="fin-mais-chev" data-chev="${e.id}">▾</span> <span class="fin-mais-lbl" data-lbl="${e.id}">+ ${nResto} acto${nResto>1?"s":""}</span></button>`
                : `<span style="font-size:11px;color:#94a3b8;">ver registos →</span>`;
            })()}
            ${e.gera_pdf_consulta ? `<button class="gc-btn-sm btnFinPdfCli" data-entid="${e.id}" onclick="event.stopPropagation()">PDF contabilista</button>` : ""}
          </div>
        </div>
      </div>`;
    }).join("")}
  </div>

  </div><!-- /fin-cli-main -->
  <div class="fin-cli-side">

  ${entidadesExternasHTML}
  </div><!-- /fin-cli-side -->
  </div><!-- /fin-cli-layout -->
</div>

<!-- ════ VISTA: REGISTOS ════ -->
<div id="finVistaReg" style="display:${vistaActual==="registos"?"block":"none"};">
  ${cartoesContabHTML(entidades, registosFiltrados, presencas)}
  <div class="fin-card">
    <div class="fin-card-head" style="flex-wrap:wrap;gap:8px;">
      <span class="fin-card-title">Registos individuais</span>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-left:auto;">
        <button id="btnFinPdfSeleccionado" class="gc-btn-primary" style="font-size:12px;padding:6px 14px;">PDF</button>
        <button id="btnFinPdfContab" style="font-size:12px;padding:6px 14px;border-radius:8px;border:0.5px solid #93c5fd;background:#dbeafe;color:#1e40af;cursor:pointer;font-weight:600;">PDF contabilista</button>
      </div>
    </div>
    ${registosFiltrados.length === 0
      ? `<div style="padding:32px;text-align:center;color:#94a3b8;font-size:13px;">Sem registos para o período seleccionado.</div>`
      : `<table class="fin-tbl">
          <thead><tr><th>Data</th><th>Entidade</th><th>Acto</th><th>Doente</th><th>Estado</th><th style="text-align:right;">Valor</th><th></th></tr></thead>
          <tbody>
            ${registosFiltrados.map(r => {
              const ent   = r.entidades_financeiras || {};
              const pat   = r.patients || {};
              const conta = contaParaTotal(r.appt_status, r.financial_status);
              const rData = r.data ? new Date(r.data+"T00:00:00") : null;
              const isFut = rData && rData > hoje;
              const isFal = String(r.appt_status||"").toLowerCase() === "no_show";
              const isDis = r.financial_status === "honorarios_dispensados";
              // Cor da linha: futuro=cinzento, falta=vermelho claro, dispensa=amarelo claro, normal=branco
              const rowBg = isFut ? "#f8fafc" : isFal ? "#fff5f5" : isDis ? "#fffbeb" : "#fff";
              const dateCor = isFut ? "#b0bec5" : "#64748b";
              return `<tr style="background:${rowBg};">
                <td style="color:${dateCor};white-space:nowrap;">${rData ? rData.toLocaleDateString("pt-PT") : "—"}${isFut ? ' <span style="font-size:10px;color:#b0bec5;">(futuro)</span>' : ""}</td>
                <td style="font-weight:600;color:${isFut?"#94a3b8":"#0f172a"};">${escapeHtml(ent.nome||"—")}</td>
                <td style="color:${isFut?"#b0bec5":"#64748b"};">${escapeHtml(r.tipo_acto||r.periodo||"—")}</td>
                <td>${pat.full_name
                  ? `<button class="btnFinDoente" data-patient-id="${r.patient_id||""}"
                      style="background:none;border:none;cursor:pointer;color:${isFut?"#b0bec5":"#1a56db"};font-size:12px;padding:0;text-align:left;text-decoration:underline;font-family:inherit;"
                      title="Abrir feed do doente">${escapeHtml(pat.full_name)}</button>`
                  : `<span style="color:#94a3b8;">—</span>`
                }</td>
                <td>${badgeStatus(r.appt_status, r.financial_status)}</td>
                <td style="text-align:right;font-weight:700;color:${conta?"#0f2d52":"#94a3b8"};">${conta ? Number(r.valor||0).toLocaleString("pt-PT",{style:"currency",currency:"EUR"}) : "—"}</td>
                <td style="text-align:right;"><button class="gc-btn-sm btnFinEditar" data-id="${r.id}" style="${isFut?"opacity:.5":""}">Editar</button></td>
              </tr>`;
            }).join("")}
          </tbody>
        </table>`
    }
  </div>
</div>

<!-- ════ VISTA: ANÁLISE ════ -->
<div id="finVistaAna" style="display:${vistaActual==="analise"?"block":"none"};">

  <!-- Comparativo por clínica — gráfico agrupado -->
  <div class="fin-card" style="margin-bottom:12px;">
    <div class="fin-card-head">
      <span class="fin-card-title">Comparativo por clínica</span>
      <div style="display:flex;gap:12px;">
        <span style="font-size:11px;display:flex;align-items:center;gap:4px;"><span style="width:9px;height:9px;border-radius:2px;background:#0f2d52;display:inline-block;"></span>Realizadas</span>
        <span style="font-size:11px;display:flex;align-items:center;gap:4px;"><span style="width:9px;height:9px;border-radius:2px;background:#DC2626;display:inline-block;"></span>Faltas</span>
        <span style="font-size:11px;display:flex;align-items:center;gap:4px;"><span style="width:9px;height:9px;border-radius:2px;background:#D97706;display:inline-block;"></span>Dispensas</span>
      </div>
    </div>
    <div style="padding:16px;">
      <div style="display:grid;grid-template-columns:repeat(${Math.max(1,entClinicas.length)},minmax(0,1fr));gap:12px;margin-bottom:12px;">
        ${entClinicas.map(e => {
          const d    = dadosPorEntidade(e.id);
          const done = Object.values(d.porTipo).reduce((s,v)=>s+v.done, 0);
          const falt = Object.values(d.porTipo).reduce((s,v)=>s+v.falta, 0);
          const disp = Object.values(d.porTipo).reduce((s,v)=>s+v.disp, 0);
          const nomeAbrev = e.nome.split("—")[0].trim().split(" ")[0];
          return `<div style="text-align:center;">
            <div style="font-size:11px;font-weight:500;color:#64748b;margin-bottom:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" title="${escapeHtml(e.nome)}">${escapeHtml(nomeAbrev)}</div>
            <div style="font-size:20px;font-weight:700;color:#0f2d52;">${done}</div>
            <div style="font-size:10px;color:#94a3b8;">realizadas</div>
            <div style="font-size:13px;font-weight:600;color:#0f2d52;margin-top:4px;">${d.totalEnt.toLocaleString("pt-PT",{style:"currency",currency:"EUR"})}</div>
            ${falt > 0 ? `<div style="font-size:11px;color:#DC2626;margin-top:2px;">${falt} falta(s)</div>` : ""}
            ${disp > 0 ? `<div style="font-size:11px;color:#D97706;">${disp} dispensa(s)</div>` : ""}
          </div>`;
        }).join("")}
      </div>
      <div style="position:relative;width:100%;height:${Math.max(180, entClinicas.length * 40)}px;">
        <canvas id="finChartClinics"></canvas>
      </div>
    </div>
  </div>

  <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:12px;">

    <!-- Tipos de acto -->
    <div class="fin-card">
      <div class="fin-card-head"><span class="fin-card-title">Tipos de acto realizados</span></div>
      <div style="padding:14px 16px;">
        ${tiposOrdenados.length === 0
          ? `<div style="text-align:center;color:#94a3b8;font-size:12px;padding:16px 0;">Sem actos realizados.</div>`
          : tiposOrdenados.map(([t,n]) => `
            <div style="display:flex;align-items:center;gap:10px;margin-bottom:10px;">
              <div style="font-size:12px;min-width:130px;color:#0f172a;">${escapeHtml(t)}</div>
              <div style="flex:1;background:#f1f5f9;border-radius:4px;height:8px;overflow:hidden;">
                <div style="height:8px;border-radius:4px;background:#0f2d52;width:${Math.round((n/totalTipos)*100)}%;"></div>
              </div>
              <div style="font-size:12px;font-weight:600;color:#0f2d52;min-width:28px;text-align:right;">${n}</div>
              <div style="font-size:11px;color:#94a3b8;min-width:30px;text-align:right;">${Math.round((n/totalTipos)*100)}%</div>
            </div>
          `).join("")
        }
      </div>
    </div>

    <!-- Faltas e dispensas em destaque -->
    <div class="fin-card">
      <div class="fin-card-head"><span class="fin-card-title">Faltas e dispensas</span></div>
      <div style="padding:14px 16px;">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:14px;">
          <div style="background:#fff5f5;border:1px solid #fecaca;border-radius:8px;padding:12px;text-align:center;">
            <div style="font-size:28px;font-weight:700;color:#DC2626;">${faltas.length}</div>
            <div style="font-size:11px;color:#991b1b;margin-top:2px;">Faltas</div>
            <div style="font-size:11px;color:#ef4444;margin-top:4px;">${faltas.reduce((s,r)=>s+Number(r.valor||0),0).toLocaleString("pt-PT",{style:"currency",currency:"EUR"})} perdido</div>
          </div>
          <div style="background:#fffbeb;border:1px solid #fde68a;border-radius:8px;padding:12px;text-align:center;">
            <div style="font-size:28px;font-weight:700;color:#D97706;">${dispensadas.length}</div>
            <div style="font-size:11px;color:#92400e;margin-top:2px;">Dispensas de honorários</div>
            <div style="font-size:11px;color:#d97706;margin-top:4px;">${dispensadas.reduce((s,r)=>s+Number(r.valor||0),0).toLocaleString("pt-PT",{style:"currency",currency:"EUR"})} dispensado</div>
          </div>
        </div>
        ${[...faltas, ...dispensadas].length > 0 ? `
        <div style="font-size:11px;font-weight:600;color:#94a3b8;text-transform:uppercase;letter-spacing:.05em;margin-bottom:6px;">Por clínica</div>
        ${entClinicas.map(e => {
          const d = dadosPorEntidade(e.id);
          const falt = Object.values(d.porTipo).reduce((s,v)=>s+v.falta,0);
          const disp = Object.values(d.porTipo).reduce((s,v)=>s+v.disp,0);
          if (falt === 0 && disp === 0) return "";
          return `<div style="display:flex;justify-content:space-between;font-size:12px;padding:5px 0;border-bottom:0.5px solid #f1f5f9;">
            <span style="color:#0f172a;">${escapeHtml(e.nome)}</span>
            <div style="display:flex;gap:8px;">
              ${falt > 0 ? `<span style="color:#DC2626;font-weight:600;">${falt} falta(s)</span>` : ""}
              ${disp > 0 ? `<span style="color:#D97706;font-weight:600;">${disp} dispensa(s)</span>` : ""}
            </div>
          </div>`;
        }).join("")}
        ` : `<div style="text-align:center;color:#94a3b8;font-size:12px;">Sem faltas nem dispensas.</div>`}
      </div>
    </div>
  </div>

  <!-- Consultas por semana -->
  <div class="fin-card">
    <div class="fin-card-head"><span class="fin-card-title">Consultas por semana</span></div>
    <div style="padding:14px;">
      <div style="position:relative;width:100%;height:160px;"><canvas id="finChartSemanas"></canvas></div>
    </div>
  </div>
</div>
    `;

    /* FASE 2A — despacho: Panorama Geral (novo) só é construído quando
       activo, para não gastar trabalho à toa na vista clássica (default). */
    const panoramaGeralHTML = vistaGeral === "novo"
      ? buildPanoramaGeralHTML({
          entidades, registosFiltrados: registos, entClinicasTodas, clinicPricesByClinicId,
          mes, ano, modoAtivo, navLabel, periodoIni, periodoFim, entidadesExternasHTML,
        })
      : "";

    /* FASE 3.2 — Dashboard Rendimentos: mesmo padrão de despacho do
       Panorama Geral (FASE 2A) — só é construído quando a vista "novo"
       está activa. Mesmo ctx (mesmo período, mesmas entidades/registos). */
    const canCreateExternal = hasSuperAdminUI(G);
    const monthParts = new Intl.DateTimeFormat("en-US",{
      timeZone:"Europe/Lisbon",year:"numeric",month:"2-digit",
    }).formatToParts(new Date());
    const monthNow = Number(monthParts.find(part=>part.type==="month").value);
    const yearNow = Number(monthParts.find(part=>part.type==="year").value);
    const anterior = new Date(Date.UTC(yearNow,monthNow-2,1));
    const mesAnterior = anterior.getUTCMonth()+1;
    const anoAnterior = anterior.getUTCFullYear();
    // O período administrativo é independente do período de rendimentos.
    let fechoAnterior = null;
    if (vistaGeral === "novo" && vistaDashboard === "dashboard" && !selecaoDashboard.entidadeId
        && canViewAgendaFinance(G.role, G)) {
      const today = lisbonDay(new Date());
      const key = dataFecho.slice(0,7);
      const month = monthBounds(dataFecho);
      const week = semanaInfo(dataFecho);
      const start = modoFecho==="dia"?dataFecho:modoFecho==="semana"?week.inicio:month.start;
      const end = modoFecho==="dia"?dataFecho:modoFecho==="semana"?week.fim:month.end;
      const label = start.split("-").reverse().join("-")+(start===end?"":" a "+end.split("-").reverse().join("-"));
      const context = {label,key,start,end,mode:modoFecho,date:dataFecho,today};
      try {
        const p = {dataIni:start,dataFim:end,allPages:true};
        const [anteriores,presencasAnteriores,historico] = await Promise.all([
          loadRegistos(p),loadPresencas(p),loadControloFaturacao(p)
        ]);
        fechoAnterior = {
          ...context,registos:anteriores,presencas:presencasAnteriores,historico,
          clinicas:entClinicasTodas.map(e=>({id:e.id,regs:computeClinicMetrics(e.id,entidades,anteriores).regs})),
          tarefas:buildTarefasFaturacao({entidades,registosFiltrados:anteriores,controloFaturacao:historico,clinicPricesByClinicId})
        };
      } catch (error) {
        console.error("Falha ao carregar o período de faturação:",error);
        fechoAnterior = {...context,erro:true,registos:[],presencas:[],historico:[],clinicas:[],tarefas:[]};
      }
    }
    const avisoFecho = vistaDashboard === "dashboard" && !selecaoDashboard.entidadeId && (!fechoAnterior || fechoAnterior.erro)
      ? `<div class="rd-note" style="border-radius:8px;margin-bottom:12px">
        <button type="button" class="gc-btn" id="btnFechoAnterior">Conferir recebimentos de ${escapeHtml(mesLabel(anoAnterior,mesAnterior))}</button>
      </div>` : "";
    const externasHTML = vistaDashboard === "externas"
      ? renderClinicasExternas(clinicasExternas,entidadeExterna,presencas,navLabel,pgEur,atividadeManual,canCreateExternal)
      : "";

    let consultasAgenda = [], agendaClinica = [];
    const entidadeDia = entidades.find(entidade => entidade.id === selecaoDashboard.entidadeId);
    const resumoAnualClinica = vistaGeral === "novo" && modoAtivo === "ano"
      && entidadeDia && !selecaoDashboard.dia && !selecaoDashboard.pendencias;
    let estadoAgenda = entidadeDia?.clinic_id ? "indisponivel" : "sem-agenda";
    if (vistaGeral === "novo" && vistaDashboard === "dashboard" && !selecaoDashboard.dia
        && !selecaoDashboard.pendencias && canViewAgendaFinance(G.role, G) && entidadeDia?.clinic_id
        && (resumoAnualClinica || ["João Morais Web", "Athletix"].includes(entidadeDia.nome))) {
      try {
        const { appointmentsFor } = await import("./agenda-financeiro.js?v=20261220-global-admin");
        const bounds = monthBounds(`${ano}-${String(mes).padStart(2, "0")}-01`);
        const marcacoes = await appointmentsFor(periodoIni || bounds.start, periodoFim || bounds.end, [entidadeDia.clinic_id],
          {includePatientName:Boolean(resumoAnualClinica)});
        const consultas = marcacoes.map(consulta=>({...consulta,data:lisbonDay(consulta.start_at)}));
        consultasAgenda = consultas
          .filter(consulta => consulta.status === "done" || consulta.financial_status === "honorarios_dispensados")
          .map(consulta => ({id:consulta.id, data:consulta.data, dispensada:consulta.financial_status === "honorarios_dispensados"}));
        // As marcações abertas também permitem distinguir um estado financeiro desatualizado.
        if (resumoAnualClinica) agendaClinica = consultas;
        estadoAgenda = "ok";
      } catch (error) {
        console.error("Falha ao carregar os dias de consulta da Agenda:", error);
      }
    }

    const dashboardHTML = vistaGeral === "novo"
      ? buildDashboardRendimentosHTML({
          entidades, registosFiltrados: registos, entClinicasTodas, clinicPricesByClinicId,
          controloFaturacao, presencas, mes, ano, modoAtivo, navLabel, periodoIni, periodoFim, selecaoDashboard,
          consultasAgenda, agendaClinica, estadoAgenda, conferencia: vistaDashboard === "faturacao", externalBilling, externalBillingId, reconciliacao: vistaDashboard === "reconciliacao", entidadesExternasHTML,
          dashboard: vistaDashboard === "dashboard", fechoAnterior,
        })
      : "";

    /* FASE 3.2 — navegação interna Dashboard ⇄ Panorama Geral. Só aparece
       quando não se está no Detalhe da Clínica (que tem o seu próprio
       "← Voltar"). O período seleccionado (mes/ano/periodoIni/periodoFim)
       vive fora deste toggle, por isso mantém-se ao trocar de vista. */
    const vistaPrincipalToggleHTML = `
<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:14px;">
  <button id="btnVistaDashboard" style="font-family:inherit;font-size:12px;font-weight:600;padding:6px 14px;border-radius:8px;border:0.5px solid #e2e8f0;cursor:pointer;${vistaDashboard === "dashboard" ? "background:#0f2d52;color:#fff;border-color:#0f2d52;" : "background:#fff;color:#0f2d52;"}">Dashboard</button>
  <button id="btnVistaPanoramaGeral" style="font-family:inherit;font-size:12px;font-weight:600;padding:6px 14px;border-radius:8px;border:0.5px solid #e2e8f0;cursor:pointer;${vistaDashboard === "panorama" ? "background:#0f2d52;color:#fff;border-color:#0f2d52;" : "background:#fff;color:#0f2d52;"}">Panorama Geral</button>
  <button id="btnVistaExternas" class="gc-btn" aria-pressed="${vistaDashboard === "externas"}" style="${vistaDashboard === "externas" ? "background:#0f2d52;color:#fff" : ""}">Outras Clínicas/Atividades</button>
  <button id="btnVistaReconciliacao" class="gc-btn" aria-pressed="${vistaDashboard === "reconciliacao"}" style="${vistaDashboard === "reconciliacao" ? "background:#0f2d52;color:#fff" : ""}">Reconciliação mensal</button>
  ${canViewAgendaFinance(G.role, G) ? `<button id="btnVistaFaturacao" class="gc-btn" aria-pressed="${vistaDashboard === "faturacao"}" style="${vistaDashboard === "faturacao" ? "background:#0f2d52;color:#fff" : ""}">Faturação</button>` : ""}
</div>`;

    /* FASE 2A.1 — barra de alternância construída mas NÃO incluída no
       content.innerHTML por agora (pedido explícito, "remover
       temporariamente o toggle"). Fica pronta para a Fase 2B. */
    const vistaToggleHTML = `
<div style="display:flex;gap:6px;margin-bottom:14px;">
  <button id="btnVistaClassico" style="font-family:inherit;font-size:12px;font-weight:600;padding:6px 14px;border-radius:8px;border:0.5px solid #e2e8f0;cursor:pointer;${vistaGeral === "classico" ? "background:#0f2d52;color:#fff;border-color:#0f2d52;" : "background:#fff;color:#0f2d52;"}">Clássico</button>
  <button id="btnVistaNovo" style="font-family:inherit;font-size:12px;font-weight:600;padding:6px 14px;border-radius:8px;border:0.5px solid #e2e8f0;cursor:pointer;${vistaGeral === "novo" ? "background:#0f2d52;color:#fff;border-color:#0f2d52;" : "background:#fff;color:#0f2d52;"}">Panorama Geral (novo)</button>
</div>`;
    void vistaToggleHTML; // silencia "unused" — propositadamente não usado nesta fase

    content.innerHTML =
      vistaRendimentos === "detalhe"
        ? buildDetalheClinicaHTML(clinicaDetalheId, {
            entidades, registosFiltrados: registos, clinicPricesByClinicId, navLabel,
          })
        : (vistaGeral === "novo"
            ? vistaPrincipalToggleHTML + (vistaDashboard === "panorama" ? panoramaGeralHTML : vistaDashboard === "externas" ? externasHTML : avisoFecho + dashboardHTML)
            : classicoHTML);

    const modeClose = content.querySelector("[data-rd-fecho-mode]");
    const dateClose = content.querySelector("[data-rd-fecho-date]");
    modeClose?.addEventListener("change",()=>{
      if (!["dia","semana","mes"].includes(modeClose.value)) return;
      modoFecho=modeClose.value; render();
    });
    dateClose?.addEventListener("change",()=>{
      if (!dateClose.value || !dateClose.validity.valid || dateClose.value>lisbonDay(new Date())) return;
      dataFecho=dateClose.value; render();
    });
    content.querySelectorAll("[data-rd-fecho-compare]").forEach(input=>{
      input.addEventListener("input",()=>{
        const output=input.closest(".rd-close-item")?.querySelector("[data-rd-fecho-difference]");
        if (!output) return;
        const value=Number(input.value);
        if (!input.value) {output.textContent="";return;}
        if (!input.validity.valid || !Number.isFinite(value)) {output.textContent="Indica um valor válido.";return;}
        const diff=Math.round((Number(input.dataset.rdFechoCompare)-value)*100)/100;
        output.textContent=diff===0?"Valores coincidentes.":"Diferença GC − clínica: "+pgEur(diff);
      });
    });
    content.querySelectorAll("[data-rd-fecho-bulk]").forEach(button=>{
      button.addEventListener("click",async()=>{
        if (button.disabled || !canViewAgendaFinance(G.role,G) || !fechoAnterior || fechoAnterior.erro || fechoAnterior.mode!=="mes") return;
        const ent=entidades.find(e=>e.id===button.dataset.rdFechoEntity);
        const etapa=button.dataset.rdFechoBulk;
        if (!ent || ["João Morais Web","Athletix"].includes(ent.nome) || !["sent","issued","paid"].includes(etapa)) return;
        const source = {
          registos:fechoAnterior.clinicas.find(c=>c.id===ent.id)?.regs || fechoAnterior.registos.filter(r=>r.entidade_id===ent.id),
          presencas:fechoAnterior.presencas.filter(p=>p.entidade_id===ent.id)
        };
        const model=buildMonthlyInvoice({entidade:ent,...source,entidades,mes:fechoAnterior.key,contaParaTotal,classificarAto});
        const registos = Object.fromEntries(source.registos.filter(r=>contaParaTotal(r.appt_status,r.financial_status)&&Number(r.valor)!==0).map(r=>[r.id,Math.round(Number(r.valor)*100)]));
        const presencasDoMes = Object.fromEntries(source.presencas.filter(p=>p.financial_status!=="honorarios_dispensados"&&Number(p.valor_calculado)!==0).map(p=>[p.id,Math.round(Number(p.valor_calculado)*100)]));
        const soma = [...Object.values(registos),...Object.values(presencasDoMes)].reduce((acc,v)=>acc+v,0);
        if (!soma || model.total!==soma || fechoAnterior.key>lisbonDay(new Date()).slice(0,7)) {
          alert("O valor do mês não coincide com o resumo. Confere os movimentos individualmente.");return;
        }
        if (!window.confirm(button.textContent+" · "+ent.nome+" · "+fechoAnterior.label+" · "+pgEur(soma/100)+"?")) return;
        const controls = [...content.querySelectorAll("[data-rd-fecho-bulk],.dash-fat-btn,.btnPresEstado,.btnPresEstado2")].filter(b=>!b.disabled);
        controls.forEach(b=>b.disabled=true);
        try {
          const {error}=await window.sb.rpc("confirmar_faturacao_mes",{
            p_entidade:ent.id,p_mes:fechoAnterior.key+"-01",p_etapa:etapa,p_registos:registos,p_presencas:presencasDoMes
          });
          if(error)throw error;
          await render();
        } catch(error) {
          console.error(error);
          alert("Não foi possível confirmar o mês. "+(error.message||""));
          controls.forEach(b=>b.disabled=false);
        }
      });
    });
    content.querySelectorAll("[data-rd-fecho-email]").forEach(link=>{
      link.addEventListener("click",event=>{
        if (!canViewAgendaFinance(G.role,G) || (link.dataset.rdFechoResend==="1" && !window.confirm("Já existem movimentos de envio, emissão ou pagamento neste período. Queres abrir o email novamente?"))) event.preventDefault();
      });
    });

    const faturacaoDia = content.querySelector("[data-rd-faturacao-dia]");
    if (faturacaoDia) {
      import("./faturacao-web.js?v=20261221-close-layout").then(({renderFaturacao})=>{
        if (faturacaoDia.isConnected) renderFaturacao(faturacaoDia,null,{
          day:faturacaoDia.dataset.rdFaturacaoDia, dailyClinic:faturacaoDia.dataset.clinicaFaturacao,
        });
      }).catch(error=>{
        console.error(error);
        if (faturacaoDia.isConnected) faturacaoDia.textContent = "Não foi possível abrir a faturação do dia.";
      });
    }
    const faturacao = content.querySelector("[data-rd-faturacao]");
    if (faturacao) {
      const openLabel = faturacao.textContent;
      faturacao.onclick = async () => {
        const host = content.querySelector("[data-rd-faturacao-host]");
        if (!host.hidden) {
          host.hidden = true;
          faturacao.setAttribute("aria-expanded","false");
          faturacao.textContent = openLabel;
          return;
        }
        const {renderFaturacao} = await import("./faturacao-web.js?v=20261221-close-layout");
        if (!faturacao.isConnected) return;
        host.hidden = false;
        faturacao.setAttribute("aria-expanded","true");
        faturacao.textContent = "Fechar painel";
        if (!host.firstElementChild) renderFaturacao(host,null,{day:faturacao.dataset.rdFaturacao});
      };
    }

    /* ══════ WIRING ══════ */

    /* FASE 2A — alternância Clássico / Panorama Geral (novo) */
    document.getElementById("btnVistaClassico")?.addEventListener("click", () => {
      vistaGeral = "classico";
      render();
    });
    document.getElementById("btnVistaNovo")?.addEventListener("click", () => {
      vistaGeral = "novo";
      clinicaFiltro = "";
      if (modoAtivo === "ano") { periodoIni = ""; periodoFim = ""; }
      render();
    });

    /* FASE 3.2 — alternância Dashboard / Panorama Geral. Não mexe em
       mes/ano/periodoIni/periodoFim — o período mantém-se ao trocar. */
    const voltarDashboard = async () => {
      const origem = selecaoDashboard.periodoOrigem;
      if (origem) {
        periodoIni = origem.inicio;
        periodoFim = origem.fim;
        ano = origem.ano;
        mes = origem.mes;
      }
      selecaoDashboard = {entidadeId:null,dia:null};
      vistaDashboard = "dashboard";
      await render();
      content.querySelector(".rd-header h1")?.scrollIntoView({block:"start"});
    };
    document.getElementById("btnVistaDashboard")?.addEventListener("click",voltarDashboard);
    document.getElementById("btnVistaPanoramaGeral")?.addEventListener("click", () => {
      vistaDashboard = "panorama";
      render();
    });

    document.getElementById("btnFechoAnterior")?.addEventListener("click",()=>{
      ano = anoAnterior; mes = mesAnterior;
      vistaDashboard = "reconciliacao";
      periodoIni = ""; periodoFim = "";
      render();
    });
    document.getElementById("btnVistaExternas")?.addEventListener("click", () => {
      vistaDashboard = "externas";
      periodoIni = ""; periodoFim = "";
      render();
    });
    content.querySelectorAll("[data-clinica-externa]").forEach(button=>{
      button.onclick = () => {
        clinicaExternaAtiva = button.dataset.clinicaExterna;
        render();
      };
    });
    const addExternal = content.querySelector("[data-add-external]");
    const externalForm = content.querySelector("#rd-new-external");
    if (addExternal && externalForm && canCreateExternal) {
      const setExpanded = expanded => {
        externalForm.hidden = !expanded;
        addExternal.setAttribute("aria-expanded",String(expanded));
        (expanded ? externalForm.elements.name : addExternal).focus();
      };
      addExternal.onclick = () => setExpanded(externalForm.hidden);
      externalForm.querySelector("[data-cancel-external]").onclick = () => setExpanded(false);
      externalForm.onsubmit = async event => {
        event.preventDefault();
        const fields = new FormData(externalForm);
        const nome = fields.get("name").trim();
        const tipo = fields.get("kind");
        const message = externalForm.querySelector("[data-new-external-status]");
        if (!nome || !["diaria","modulo"].includes(tipo)) return;
        const normalize = name=>name.normalize("NFD").replace(/\p{Diacritic}/gu,"").trim().toLowerCase();
        if (entidades.some(entity=>normalize(entity.nome)===normalize(nome))) {
          message.textContent = "Já existe uma entidade ativa com esse nome.";
          return;
        }
        const submit = externalForm.querySelector("[type=submit]");
        submit.disabled = true;
        try {
          const {data,error} = await window.sb.rpc("gc_create_personal_external_activity", {p_nome:nome,p_tipo:tipo});
          if (error) throw error;
          clinicaExternaAtiva = data;
        } catch (error) {
          console.error(error);
          message.textContent = error.code==="23505" ? "Já existe uma entidade externa com esse nome." : "Não foi possível adicionar a entidade.";
          submit.disabled = false;
          return;
        }
        await render();
      };
    }
    const refreshExternalActivity = async (element,date) => {
      if (!element.isConnected) return;
      const [year,month] = date.split("-").map(Number);
      ano=year; mes=month; periodoIni=""; periodoFim="";
      await render();
    };
    const externalActivityForm = content.querySelector("[data-external-activity-form]");
    if (externalActivityForm && entidadeExterna) {
      bindExternalActivityForm(externalActivityForm,entidadeExterna,pgEur,date=>refreshExternalActivity(externalActivityForm,date));
    }
    const externalWorkspace = content.querySelector("[data-external-workspace]");
    if (externalWorkspace && entidadeExterna) {
      bindExternalClinic(externalWorkspace,{
        sb:window.sb,entity:entidadeExterna,save:insertPresenca,escape:escapeHtml,
        onSaved:date=>refreshExternalActivity(externalWorkspace,date),
      }).catch(error=>{
        console.error(error);
        if (externalWorkspace.isConnected) externalWorkspace.textContent="Não foi possível abrir o registo da clínica.";
      });
    }
    content.querySelectorAll("[data-external-images]").forEach(button=>{
      button.onclick=()=>{
        const row=presencas.find(item=>item.id===button.dataset.externalImages);
        if (row?.imagens_agenda?.length) openExternalAgendaImages(button.nextElementSibling,window.sb,row.imagens_agenda);
      };
    });
    document.getElementById("btnVistaReconciliacao")?.addEventListener("click", () => {
      vistaDashboard = "reconciliacao";
      periodoIni = ""; periodoFim = "";
      render();
    });
    document.getElementById("btnVistaFaturacao")?.addEventListener("click", () => {
      vistaDashboard = "faturacao";
      render();
    });
    content.querySelectorAll("[data-conf-externa]").forEach(button=>{
      button.onclick = async () => {
        const id=button.dataset.confExterna;
        externalBillingId = externalBillingId===id ? "" : id;
        await render();
        if (externalBillingId===id) content.querySelector("#gc-billing-external-detail")?.focus();
        else content.querySelector(`[data-conf-externa="${CSS.escape(id)}"]`)?.focus();
      };
    });
    content.querySelector("[data-conf-registar]")?.addEventListener("click",event=>{
      clinicaExternaAtiva=event.currentTarget.dataset.confRegistar;
      vistaDashboard="externas";
      periodoIni=""; periodoFim="";
      render();
    });
    const abrirResumoClinica = entidadeId => {
      const anoResumo = Number(periodoIni?.slice(0,4)) || ano;
      selecaoDashboard = {
        entidadeId, dia:null,
        periodoOrigem:{inicio:periodoIni,fim:periodoFim,ano,mes},
      };
      periodoIni = `${anoResumo}-01-01`;
      periodoFim = `${anoResumo}-12-31`;
      vistaDashboard = "dashboard";
    };
    content.querySelectorAll("[data-conf-entidade]").forEach(button => {
      button.onclick = () => {
        abrirResumoClinica(button.dataset.confEntidade);
        render();
      };
    });
    const yearChart = content.querySelector(".rd-year-chart");
    if (yearChart && !document.querySelector('link[href*="family=Outfit"]')) {
      const font = document.createElement("link");
      font.rel = "stylesheet";
      font.href = "https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;700&display=swap";
      document.head.append(font);
    }
    const typePanel = yearChart?.querySelector("#rd-year-ato");
    const inlinePanel = yearChart?.querySelector("#rd-year-inline");
    const closeInline = () => {
      if (!inlinePanel || inlinePanel.hidden) return;
      inlinePanel.hidden = true;
      inlinePanel.querySelector("[data-rd-close-host]").replaceChildren();
      const trigger = yearChart.querySelector('[data-rd-unified][aria-expanded="true"]');
      trigger?.setAttribute("aria-expanded","false");
      return trigger;
    };
    const closeType = () => {
      if (!typePanel || typePanel.hidden) return;
      typePanel.hidden = true;
      const trigger = yearChart.querySelector('[data-rd-ato][aria-expanded="true"]');
      trigger?.setAttribute("aria-expanded","false");
      return trigger;
    };
    inlinePanel?.querySelector("[data-rd-inline-close]").addEventListener("click",()=>closeInline()?.focus());
    typePanel?.querySelector("[data-rd-close-ato]").addEventListener("click",()=>closeType()?.focus());
    let mostrarAcoesMensais;
    yearChart?.addEventListener("click",event=>{
      const ato = event.target.closest("[data-rd-ato]");
      if (ato) {
        const previous = closeType();
        if (previous === ato) return;
        const template = yearChart.querySelector(`[data-rd-ato-lista="${CSS.escape(ato.dataset.rdAto)}"]`);
        const month = yearChart.querySelector(".rd-year-month:not([hidden])");
        if (!typePanel || !template || !month) return;
        month.querySelector("[data-rd-inline-type]").append(typePanel);
        typePanel.querySelector("[data-rd-ato-conteudo]").replaceChildren(template.content.cloneNode(true));
        typePanel.hidden = false;
        ato.setAttribute("aria-expanded","true");
        typePanel.scrollIntoView({block:"nearest"});
        return;
      }
      const button = event.target.closest("[data-rd-year-month]");
      if (!button) return;
      closeInline();
      closeType();
      const month = button.dataset.rdYearMonth;
      selecaoDashboard.anoMes = {ano:Number(periodoIni.slice(0,4)),mes:Number(month)};
      yearChart.querySelectorAll("[data-rd-year-month]").forEach(item=>item.setAttribute("aria-pressed",String(item===button)));
      yearChart.querySelectorAll("[data-rd-year-detail]").forEach(item=>{item.hidden=item.dataset.rdYearDetail!==month;});
      mostrarAcoesMensais?.();
    });
    // A navegação reproduz clínica -> dias -> doentes.
    content.querySelectorAll("[data-rd-entidade]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const entidadeId = btn.dataset.rdEntidade || null;
        const pendencias = btn.hasAttribute("data-rd-pendencias");
        if (btn.hasAttribute("data-rd-reconciliacao-dia")) {
          vistaDashboard = "dashboard";
          selecaoDashboard = {entidadeId,dia:btn.dataset.rdDia};
          await render();
          content.querySelector(".rd-header h1")?.scrollIntoView({block:"start"});
          return;
        }
        if (!entidadeId) {
          await voltarDashboard();
          return;
        }
        if (!selecaoDashboard.entidadeId && !pendencias) {
          abrirResumoClinica(entidadeId);
        } else {
          const origem = selecaoDashboard.periodoOrigem;
          selecaoDashboard = {
            entidadeId, dia:btn.dataset.rdDia || null, pendencias,
            periodoOrigem:origem,
            anoMes:modoAtivo==="ano" && entidadeId===selecaoDashboard.entidadeId ? selecaoDashboard.anoMes : undefined,
          };
        }
        await render();
        content.querySelector(".rd-header h1")?.scrollIntoView({block:"start"});
      });
    });
    content.querySelectorAll(".rd-recibo-mensal").forEach(btn => {
      btn.addEventListener("click", async () => {
        const ent = entidades.find(e => e.id === btn.dataset.entidade);
        if (!ent) return;
        const [anoDoc, mesDoc] = btn.dataset.mes.split("-").map(Number);
        // O documento mensal usa sempre o mês completo, mesmo na vista diária.
        const w = window.open("", "_blank");
        if (!w) { alert("Permite a abertura do documento neste navegador."); return; }
        w.document.body.textContent = "A preparar o resumo mensal...";
        try {
          const periodo = {mes:mesDoc, ano:anoDoc};
          const opts = btn.hasAttribute("data-rd-fecho-monthly") ? {...periodo,allPages:true} : periodo;
           const [todos,dias] = await Promise.all([loadRegistos(opts),loadPresencas(opts)]);
          const nomes = new Map(entidades.map(e=>[e.id,e.nome]));
          const {regs:linhas} = ent.tipo==="avenca"
            ? {regs:todos.filter(r=>r.entidade_id===ent.id)}
            : computeClinicMetrics(ent.id,entidades,todos);
          const html = buildReciboMensalHTML({
            entidade:ent, registos:linhas, presencas:dias.filter(r=>r.entidade_id===ent.id),
            nomeAvença:r=>nomes.get(r.entidade_id),
            mes:mesLabel(anoDoc, mesDoc), eur:pgEur, escape:escapeHtml, contaParaTotal,
          });
          w.document.open(); w.document.write(html); w.document.close();
        } catch (e) {
          console.error("Falha no resumo mensal:", e);
          w.document.body.textContent = "Não foi possível carregar o mês completo. Fecha este documento e tenta novamente.";
        }
      });
    });

    // Ações do mês anterior: nunca utilizar o array de registos do mês atual.
    content.querySelectorAll("[data-rd-fecho-pdf-dia]").forEach(btn=>{
      btn.addEventListener("click",()=>{
        if (!fechoAnterior || fechoAnterior.erro || !canViewAgendaFinance(G.role, G)) return;
        const id=btn.dataset.rdFechoEntity, day=btn.dataset.rdFechoPdfDia;
        const ent=entidades.find(e=>e.id===id);
        if (!ent || (day<fechoAnterior.start || day>fechoAnterior.end) || ["João Morais Web","Athletix"].includes(ent.nome)) return;
        const group=fechoAnterior.clinicas.find(c=>c.id===id);
        const source=group ? group.regs : fechoAnterior.registos.filter(r=>r.entidade_id===id);
        const linhas=source.filter(r=>r.data===day && r.tipo_acto!=="Avença mensal" && contaParaTotal(r.appt_status,r.financial_status) && Number(r.valor||0)>0);
        openPdfContabilista(linhas,ent.nome,new Date(day+"T00:00:00").toLocaleDateString("pt-PT"),{usarValorFaturado:true});
      });
    });
    if (inlinePanel && resumoAnualClinica) {
      function sourceFor(ent,f) {
        return {
          registos:computeClinicMetrics(ent.id,entidades,registos).regs.filter(r=>r.data?.startsWith(f.key+"-")),
          presencas:presencas.filter(p=>p.entidade_id===ent.id&&p.data_inicio?.startsWith(f.key+"-")),
        };
      }
      async function openUnified(ent,mode,f,day = "",monthlyHost = null) {
        if (!canViewAgendaFinance(G.role, G) || !inlinePanel.isConnected) return;
        const e=escapeHtml, source=sourceFor(ent,f);
        const special=["João Morais Web","Athletix"].includes(ent.nome);
        const host = monthlyHost || inlinePanel.querySelector("[data-rd-close-host]");
        host.innerHTML = '<div data-unified-body></div>';
        const body = host.firstElementChild;
        const alive = () => body.isConnected && !body.closest("[hidden]") && canViewAgendaFinance(G.role, G);
        try{
          if(mode==="activity"){
            const model=day ? null : buildMonthlyInvoice({entidade:ent,...source,entidades,mes:f.key,contaParaTotal,classificarAto});
            const agenda = agendaClinica.filter(consulta=>consulta.data.startsWith(f.key+"-"));
            body.innerHTML=internalActivityBody({entidade:ent,...source,agenda,day,label:f.label,eur:pgEur,e,contaParaTotal,model});
            if (day) return;
            const input=body.querySelector("[data-rd-compare]"),output=body.querySelector("[data-rd-compare-result]");
            input.oninput=()=>{
              if(input.value===""){output.textContent="";return;}
              const value=Number(input.value);
              if(!Number.isFinite(value)||value<0){output.textContent="Indica um valor válido.";return;}
              const diff=model.total/100-value;
              output.textContent=Math.abs(diff)<0.005?"Valores coincidentes.":"Diferença GC − entidade: "+pgEur(diff);
            };
            return;
          }
          if(mode==="billing" && special){
            body.textContent="A carregar os dias de faturação…";
            let bookings = agendaClinica;
            if (estadoAgenda !== "ok") {
              const {appointmentsFor}=await import("./agenda-financeiro.js?v=20261220-global-admin");
              const bounds=monthBounds(f.key+"-01");
              bookings=ent.clinic_id?await appointmentsFor(bounds.start,bounds.end,[ent.clinic_id]):[];
            }
            if(!alive())return;
            const days=new Set(source.registos.filter(r=>r.data&&r.tipo_acto!=="Avença mensal").map(r=>r.data));
            const estadosFechados = ["done","no_show","cancelled","honorarios_dispensados"];
            bookings.filter(b=>estadosFechados.includes(b.status)||b.financial_status==="honorarios_dispensados")
              .forEach(b=>days.add(lisbonDay(b.start_at)));
            const dates=[...days].filter(d=>d.startsWith(f.key+"-")&&d<=lisbonDay(new Date())).sort().reverse();
            if(!dates.length){body.innerHTML='<p class="rd-muted">Sem dias de faturação registados neste mês.</p>';return;}
            body.innerHTML=`<div class="rd-unified-daypick"><label>Faturação do dia <select data-unified-day>${dates.map(d=>`<option value="${e(d)}">${e(d.split("-").reverse().join("-"))}</option>`).join("")}</select></label></div><div data-unified-daily></div>`;
            const select=body.querySelector("[data-unified-day]"),daily=body.querySelector("[data-unified-daily]");
            const toolbar = body.closest(".rd-year-admin");
            toolbar.querySelector("[data-rd-daily-picker]").replaceChildren(select.closest(".rd-unified-daypick"));
            const dayTools = toolbar.querySelector("[data-rd-daily-tools]");
            const dayActions = toolbar.querySelector("[data-rd-daily-confirmations]");
            if(dates.includes(day)) select.value=day;
            let dayVersion=0;
            const openDay=async()=>{
              const run=++dayVersion,selected=select.value;
              if(!alive()||!dates.includes(selected))return;
              body.closest(".rd-year-month").querySelectorAll('[data-rd-unified="billing"]').forEach(button=>{
                button.setAttribute("aria-pressed",String(button.dataset.rdUnifiedDay===selected));
              });
              dayTools.replaceChildren();
              dayActions.replaceChildren();
              daily.textContent="A carregar…";
              try{
                const {renderFaturacao}=await import("./faturacao-web.js?v=20261221-close-layout");
                if(alive()&&run===dayVersion)renderFaturacao(daily,null,{day:selected,dailyClinic:ent.nome==="Athletix"?"athletix":"joao-morais-web",acoesNaClinica:true,dayTools,dayActions});
              }catch(error){if(alive()&&run===dayVersion)daily.textContent="Não foi possível abrir o circuito de faturação.";}
            };
            select.onchange=openDay;
            await openDay();
            return;
          }
          const model=buildMonthlyInvoice({entidade:ent,...source,entidades,mes:f.key,contaParaTotal,classificarAto});
          const ids=new Set([ent.id,...source.registos.map(r=>r.entidade_id),...entidades.filter(x=>ent.clinic_id&&x.clinic_id===ent.clinic_id&&x.tipo==="avenca").map(x=>x.id)]);
          const history=f.historico.filter(h=>ids.has(h.entidade_id)&&h.data_referencia?.startsWith(f.key+"-"));
          const hasHistory=history.some(h=>h.estado!=="por_enviar"||h.envio_id||h.enviado_contabilista_at||h.recibo_emitido_at||h.pago_at)
            ||source.presencas.some(p=>p.faturacao_pedido_enviado_at || p.faturacao_emitida_at || ["recibo_enviado","pago"].includes(p.financial_status));
          const request=monthlyInvoiceText(model,f.label,pgEur),subject="Pedido de faturação · "+ent.nome+" · "+f.label;
          const mailto = !special && model.total>0 ? emailURL(ACCOUNTANT,subject,request) : "";
          body.innerHTML = `<div class="rd-unified-actions">
            <button type="button" data-unified-pdf ${model.total<=0?"disabled":""}>${special?"PDF mensal de honorários":"Descarregar PDF"}</button>
          </div><p role="status" data-unified-message></p>
          ${!special&&hasHistory?'<p class="rd-year-notice">Há registos de envio, emissão ou pagamento. O PDF está disponível para conferência.</p>':""}`;
          const message=body.querySelector("[data-unified-message]");
          const admin = body.closest(".rd-year-admin");
          admin?.querySelector("[data-rd-monthly-feedback]").replaceChildren(...body.querySelectorAll("p"));
          const confirmations = admin?.querySelector("[data-rd-monthly-confirmations]");
          if (confirmations) {
            const presencasFaturaveis = source.presencas.filter(p=>p.financial_status!=="honorarios_dispensados" && Number(p.valor_calculado)!==0);
            const movimentos = [
              ...buildTarefasFaturacao({
                entidades,registosFiltrados:source.registos,controloFaturacao:f.historico,clinicPricesByClinicId,
              }).filter(t=>t.valor>0),
              ...presencasFaturaveis.map(p=>({
                enviadoEm:p.faturacao_pedido_enviado_at,reciboEmitido:Boolean(p.faturacao_emitida_at || p.financial_status==="recibo_enviado"),
                estado:p.financial_status,
              })),
            ];
            const etapas = [
              ["sent","Marcar pedido enviado",t=>t.enviadoEm || t.estado==="enviado_contabilista"],
              ["issued","Confirmar emissão",t=>t.reciboEmitido],
              ["paid","Marcar como recebido",t=>t.estado==="pago"],
            ];
            const registos = Object.fromEntries(source.registos
              .filter(r=>contaParaTotal(r.appt_status,r.financial_status)&&Number(r.valor)!==0)
              .map(r=>[r.id,Math.round(Number(r.valor)*100)]));
            const presencasDoMes = Object.fromEntries(presencasFaturaveis.map(p=>[p.id,Math.round(Number(p.valor_calculado)*100)]));
            const totalRegistos = [...Object.values(registos),...Object.values(presencasDoMes)].reduce((sum,value)=>sum+value,0);
            const disponivel = movimentos.length>0 && model.total===totalRegistos
              && f.key<=lisbonDay(new Date()).slice(0,7);
            const [enviado,emitido,recebido] = etapas.map(([,,confirmado])=>movimentos.length>0 && movimentos.every(confirmado));
            const emAtraso = enviado && !emitido && emissaoMensalEmAtraso(movimentos);
            const estadosMes = recebido ? [["Recebido","ok"]] : emitido ? [["Emissão confirmada","ok"]]
              : enviado ? [["Enviado à contabilista","ok"],emAtraso ? ["Em atraso","late"] : ["Por confirmar (emissão)","pending"]]
              : hasHistory ? [["Conferir histórico","pending"]] : [["Por enviar","pending"]];
            const estadosVisiveis = disponivel ? estadosMes : model.total>0 ? [["Por verificar","pending"]] : [["Não aplicável","neutral"]];
            confirmations.innerHTML = `
              <div class="rd-faturacao-estados" data-rd-monthly-state>${estadosVisiveis.map(([label,tom])=>renderEstadoFaturacao(label,tom,e)).join("")}</div>
              <div class="rd-actions" role="group" aria-label="Faturação do mês">
                ${mailto && disponivel ? `<a class="rd-monthly-email" data-unified-email href="${e(mailto)}">Pedir fatura à contabilista</a>` : '<button type="button" disabled>Pedir fatura à contabilista</button>'}
                ${etapas.map(([etapa,label,confirmado]) =>
                  `<button type="button" data-rd-confirm-month="${etapa}" ${!disponivel || movimentos.every(confirmado)
                    || (etapa!=="sent" && !enviado && !hasHistory) ? "disabled" : ""}>${label}</button>`
                ).join("")}
              </div>`;
            let saving = false;
            const confirmMonth = async etapa => {
              if (saving || !alive()) return;
              saving = true;
              const ativos = [...confirmations.querySelectorAll("button:not(:disabled)")];
              ativos.forEach(action=>action.disabled=true);
              try {
                const {error} = await window.sb.rpc("confirmar_faturacao_mes",{
                  p_entidade:ent.id,p_mes:f.key+"-01",p_etapa:etapa,p_registos:registos,p_presencas:presencasDoMes,
                });
                if (error) throw error;
                if (body.isConnected) await render();
              } catch (error) {
                if (alive()) message.textContent = error.message || "Não foi possível confirmar o mês.";
                ativos.forEach(action=>action.disabled=false);
              } finally {
                saving = false;
              }
            };
            confirmations.querySelector("[data-unified-email]")?.addEventListener("click", event => {
              if (saving || !alive()) {
                event.preventDefault();
                return;
              }
              if (hasHistory && !window.confirm("Já existem movimentos de envio, emissão ou pagamento neste mês. Queres abrir o email novamente?")) event.preventDefault();
            });
            confirmations.querySelectorAll("[data-rd-confirm-month]").forEach(button=>{
              button.onclick = () => {
                if (saving || !alive() || button.disabled || !window.confirm(`${button.textContent} · ${ent.nome} · ${f.label} · ${pgEur(model.total/100)}?`)) return;
                void confirmMonth(button.dataset.rdConfirmMonth);
              };
            });
          }
          const pdf = body.querySelector("[data-unified-pdf]");
          pdf.onclick = async () => {
            if (!alive() || pdf.disabled || model.total<=0) return;
            pdf.disabled = true;
            message.textContent="A preparar documento…";
            try{
              const [{fetchPrivatePdf},{downloadFile}]=await Promise.all([import("./relatorios/_shared/doctor-signature.js"),import("./agenda-documentos-envio.js")]);
              if(!alive())return;
              const response=await fetchPrivatePdf("https://gc-pdf-proxy.dr-joao-morais.workers.dev/pdf",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({html:monthlyInvoiceHTML(model,f.label,pgEur,e,{resumo:special}),media:"print"})});
              if(!response.ok)throw Error("Não foi possível gerar o PDF.");
              const bytes=new Uint8Array(await response.arrayBuffer());
              if(new TextDecoder().decode(bytes.subarray(0,5))!=="%PDF-")throw Error("O serviço não devolveu um PDF válido.");
              if(!alive())return;
              const name="faturacao-"+ent.nome.normalize("NFD").replace(/[\\u0300-\\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-")+"-"+f.key;
              downloadFile(new Blob([bytes],{type:"application/pdf"}),name+".pdf");
              message.textContent="PDF preparado. Podes anexá-lo ao email.";
            }catch(error){if(alive())message.textContent=error.message||"Não foi possível preparar o documento.";}
            finally{if(alive())pdf.disabled=false;}
          };
        }catch(error){console.error(error);if(alive())body.textContent="Não foi possível carregar os dados. Confere os registos do mês.";}
      }
      const mesDaClinica = key => {
        const [year,month] = key.split("-").map(Number);
        return {key,label:mesLabel(year,month),historico:controloFaturacao};
      };
      mostrarAcoesMensais = () => {
        yearChart.querySelectorAll("[data-rd-monthly-actions]").forEach(slot => {
          if (slot.closest("[hidden]")) {
            slot.replaceChildren();
            const admin = slot.closest(".rd-year-admin");
            admin.querySelector("[data-rd-monthly-feedback]")?.replaceChildren();
            admin.querySelector("[data-rd-monthly-confirmations]")?.replaceChildren();
          } else if (!slot.firstChild) openUnified(entidadeDia,"monthly",mesDaClinica(slot.dataset.rdMonthlyActions),"",slot);
        });
        yearChart.querySelectorAll("[data-rd-daily-actions]").forEach(slot => {
          if (slot.closest("[hidden]")) {
            slot.replaceChildren();
            slot.closest(".rd-year-admin").querySelectorAll("[data-rd-daily-picker],[data-rd-daily-tools],[data-rd-daily-confirmations]").forEach(host=>host.replaceChildren());
          }
          else if (!slot.firstChild) openUnified(entidadeDia,"billing",mesDaClinica(slot.dataset.rdDailyActions),"",slot);
        });
      };
      mostrarAcoesMensais();
      yearChart.querySelectorAll("[data-rd-unified]").forEach(btn=>{
        btn.addEventListener("click",()=>{
          const {rdUnified:mode,rdUnifiedMonth:key,rdUnifiedDay:day=""} = btn.dataset;
          if (!canViewAgendaFinance(G.role, G) || !resumoAnualClinica || btn.closest("[hidden]")
              || !["billing","activity"].includes(mode) || !/^\d{4}-(0[1-9]|1[0-2])$/.test(key)
              || key.slice(0,4)!==periodoIni.slice(0,4) || (day && !day.startsWith(key+"-"))) return;
          const month = btn.closest(".rd-year-month");
          if (mode==="billing") {
            closeInline();
            const select = month?.querySelector("[data-unified-day]");
            if (select && [...select.options].some(option=>option.value===day)) {
              const card = month.querySelector(".rd-year-daily");
              if (select.value!==day) {
                card.dataset.reviewOpen = "";
                select.value = day;
                select.dispatchEvent(new Event("change"));
              } else {
                month.querySelector("[data-review-day]")?.click();
              }
            }
            return;
          }
          if (closeInline() === btn) return;
          const slot = month?.querySelector("[data-rd-inline-activity]");
          if (!slot) return;
          slot.append(inlinePanel);
          inlinePanel.hidden = false;
          btn.setAttribute("aria-expanded","true");
          openUnified(entidadeDia,mode,mesDaClinica(key),day);
          const list = month.querySelector(".rd-year-daily-list");
          if (inlinePanel.getBoundingClientRect().left <= list.getBoundingClientRect().left + 1) {
            inlinePanel.scrollIntoView({block:"nearest"});
          }
        });
      });
    }

    const closeoutDialog=content.querySelector(".rd-close-dialog");
    if (closeoutDialog) {
      closeoutDialog.addEventListener("close",()=>{if(closeoutDialog.isConnected) render();});
      content.querySelectorAll("[data-rd-fecho-circuito]").forEach(btn=>{
        btn.addEventListener("click",async()=>{
          if (!fechoAnterior || fechoAnterior.erro || !canViewAgendaFinance(G.role, G)) return;
          const day=btn.dataset.rdFechoDay, clinic=btn.dataset.rdFechoClinic;
          if (day<fechoAnterior.start || day>fechoAnterior.end || day>lisbonDay(new Date()) || !["athletix","joao-morais-web"].includes(clinic)) return;
          const host=closeoutDialog.querySelector("[data-rd-close-host]");
          host.textContent="A carregar a faturação do dia…";
          closeoutDialog.showModal();
          try {
            const {renderFaturacao}=await import("./faturacao-web.js?v=20261221-close-layout");
            if (closeoutDialog.isConnected && closeoutDialog.open) renderFaturacao(host,null,{
              day,dailyClinic:clinic,acoesNaClinica:true
            });
          } catch(error) {
            console.error(error);
            if(closeoutDialog.isConnected) host.textContent="Não foi possível abrir o circuito de faturação.";
          }
        });
      });
    }

    /* PDF da linha: diário para Athletix, individual para Web e mensal
       para avenças. A linha determina exactamente os registos incluídos. */
    content.querySelectorAll(".dash-fat-pdf").forEach(btn => {
      btn.addEventListener("click", () => {
        const ent = entidades.find(e => e.id === btn.dataset.entidade);
        if (!ent) return;
        const granularidade = btn.dataset.granularidade;
        if (granularidade === "mensal") {
          const linhas = registos.filter(r =>
            r.entidade_id === ent.id && String(r.data || "").slice(0, 7) === String(btn.dataset.data || "").slice(0, 7)
            && r.tipo_acto === "Avença mensal" && String(r.appt_status || "").toLowerCase() === "done"
          );
          const total = linhas.reduce((s, r) => s + Number(r.valor || 0), 0);
          openPdfAgregado({
            titulo: ent.nome,
            subtitulo: mesLabel(Number(btn.dataset.data.slice(0, 4)), Number(btn.dataset.data.slice(5, 7))),
            porTipo: total > 0 ? { "Avença mensal": { n: linhas.length, valor: total } } : {},
          });
          return;
        }
        const linhas = granularidade === "dia"
          ? registos.filter(r => r.entidade_id === ent.id && r.data === btn.dataset.data && contaParaTotal(r.appt_status, r.financial_status) && Number(r.valor || 0) > 0)
          : registos.filter(r => r.id === btn.dataset.registo);
        const dataLabel = new Date(btn.dataset.data + "T00:00:00").toLocaleDateString("pt-PT");
        openPdfContabilista(linhas, ent.nome, dataLabel, { usarValorFaturado: true });
      });
    });

    /* Faturação/Recibos — avança uma etapa administrativa sem tocar em
       registos_financeiros.financial_status nem nos valores do Dashboard. */
    content.querySelectorAll(".dash-fat-btn").forEach(btn => {
      btn.addEventListener("click", async () => {
        if (btn.dataset.rdFechoConfirm && (!canViewAgendaFinance(G.role, G) || !window.confirm(btn.dataset.rdFechoConfirm+"?"))) return;
        btn.disabled = true;
        try {
          await gravarEstadoFaturacao({
            entidade_id: btn.dataset.entidade,
            granularidade: btn.dataset.granularidade,
            chave: btn.dataset.chave,
            data_referencia: btn.dataset.data,
            registo_financeiro_id: btn.dataset.registo || null,
            estado: btn.dataset.estado,
          }, btn.hasAttribute("data-confirmar-recibo"));
          await render();
        } catch (e) {
          console.error("Falha ao atualizar faturação:", e);
          alert("Não foi possível atualizar o estado de faturação.");
          btn.disabled = false;
        }
      });
    });

    /* FASE 3 Passo 7 — "Atividade recente" do Dashboard: filtro por clique
       (clínica + período) só no lado do cliente, sobre a lista cronológica
       já carregada — nunca recarrega dados nem chama render(). Máximo
       12 linhas visíveis (mostrar/esconder <tr>, sem paginação nem
       scroll interno). "Hoje" é sempre a data actual do browser, não o
       período seleccionado na barra principal do Dashboard. */
    const dashAtividadeMaxLinhas = 12;
    function dashAtividadeAplicarFiltro() {
      const corpo = document.getElementById("dashAtividadeBody");
      if (!corpo) return;
      const clinicaActiva = content.querySelector(".dash-chip-clinica.active")?.dataset.clinica || "Todas";
      const periodoActivo = content.querySelector(".dash-chip-periodo.active")?.dataset.periodo || "7d";
      const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
      const limite7dias = new Date(hoje); limite7dias.setDate(limite7dias.getDate() - 6);
      let visiveis = 0;
      corpo.querySelectorAll(".dash-cron-row").forEach(tr => {
        const matchClinica = clinicaActiva === "Todas" || tr.dataset.clinica === clinicaActiva;
        const dataRow = new Date(tr.dataset.data + "T00:00:00");
        const matchPeriodo = periodoActivo === "mes" || dataRow >= limite7dias;
        const visivel = matchClinica && matchPeriodo && visiveis < dashAtividadeMaxLinhas;
        tr.style.display = visivel ? "" : "none";
        if (visivel) visiveis++;
      });
      const msgVazia = document.getElementById("dashAtividadeVazia");
      if (msgVazia) msgVazia.style.display = visiveis === 0 ? "" : "none";
    }
    content.querySelectorAll(".dash-chip-clinica").forEach(btn => {
      btn.addEventListener("click", () => {
        content.querySelectorAll(".dash-chip-clinica").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        dashAtividadeAplicarFiltro();
      });
    });
    content.querySelectorAll(".dash-chip-periodo").forEach(btn => {
      btn.addEventListener("click", () => {
        content.querySelectorAll(".dash-chip-periodo").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        dashAtividadeAplicarFiltro();
      });
    });
    document.getElementById("btnDashVerMes")?.addEventListener("click", () => {
      content.querySelectorAll(".dash-chip-periodo").forEach(b => b.classList.remove("active"));
      content.querySelector('.dash-chip-periodo[data-periodo="mes"]')?.classList.add("active");
      dashAtividadeAplicarFiltro();
    });
    dashAtividadeAplicarFiltro();

    /* FASE 2B.1 — cartões do Panorama Geral: "Ver detalhe" navega para o
       estado "detalhe" (Detalhe da Clínica, implementado nos Passos 2-4C) —
       e "PDF contabilista", que reutiliza a mesma função de sempre, sem
       alterações. */
    content.querySelectorAll(".pg-btn-detail").forEach(btn => {
      btn.addEventListener("click", () => {
        const entId = btn.dataset.entid;
        clinicaDetalheId = entId;
        vistaRendimentos = "detalhe";
        render();
      });
    });
    document.getElementById("btnVoltarPanorama")?.addEventListener("click", () => {
      vistaRendimentos = "panorama";
      // Regressa à vista que abriu o detalhe, preservando o período.
      clinicaDetalheId = null;
      render();
    });

    /* FASE 2B.4B — Lista cronológica do Detalhe: clicar numa linha abre o
       modal de edição já existente (mesmo modal usado em ".btnFinEditar"
       na vista clássica) — sem modal novo, sem alterar a gravação. */
    content.querySelectorAll(".det-registo-row").forEach(row => {
      row.addEventListener("click", () => {
        const regId = row.dataset.id;
        const r = registos.find(x => x.id === regId);
        if (r) openModalEditarRegisto(r, entidades, render);
      });
    });

    /* FASE 2B.4C — "+ Novo registo" só existe dentro do Detalhe da Clínica.
       Mesmo padrão de carregamento de clinicPrices e mesma função de
       sempre (openModalNovoRegisto) que já é usada pelo botão da vista
       clássica (btnFinNovoRegisto) — só muda a entidade pré-seleccionada.
       onSave: render mantém-se no Detalhe (vistaRendimentos/clinicaDetalheId
       não são tocados aqui), actualizando Resumo/Produção/Lista sozinho. */
    document.getElementById("btnDetNovoRegisto")?.addEventListener("click", async () => {
      try {
        const clinicPrices = {};
        for (const ent of entidades.filter(x => x.clinic_id)) {
          if (!clinicPrices[ent.clinic_id]) {
            clinicPrices[ent.clinic_id] = await loadClinicPrices(ent.clinic_id);
          }
        }
        openModalNovoRegisto({ entidades, clinicPrices, onSave: render, ano, mes, defaultEntidadeId: clinicaDetalheId });
      } catch (err) { console.error(err); }
    });
    content.querySelectorAll(".pgBtnPdfCli").forEach(btn => {
      btn.addEventListener("click", () => {
        const entId   = btn.dataset.entid;
        const regsEnt = registos.filter(r => r.entidade_id === entId);
        openModalPdfAthletix(regsEnt, mes, ano);
      });
    });

    /* Tabs de mês */
    /* Navegador de mês (setas) */
    document.getElementById("finMesPrev")?.addEventListener("click", () => {
      mes--; if (mes < 1) { mes = 12; ano--; }
      periodoIni = ""; periodoFim = "";
      render();
    });
    document.getElementById("finMesNext")?.addEventListener("click", () => {
      mes++; if (mes > 12) { mes = 1; ano++; }
      periodoIni = ""; periodoFim = "";
      render();
    });

    /* Atalhos de período (segmentado com estado ativo) */
    content.querySelectorAll(".finPreset").forEach(btn => btn.addEventListener("click", () => {
      const modo = btn.dataset.modo;
      const d = new Date(), h = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      if (modo === "dia") { periodoIni = h; periodoFim = h; }
      else if (modo === "semana") { const s = semanaInfo(h); periodoIni = s.inicio; periodoFim = s.fim; }
      else if (modo === "ano") { periodoIni = `${ano}-01-01`; periodoFim = `${ano}-12-31`; }
      else if (modo === "intervalo") { const u = new Date(ano, mes, 0).getDate(); periodoIni = `${ano}-${String(mes).padStart(2, "0")}-01`; periodoFim = `${ano}-${String(mes).padStart(2, "0")}-${String(u).padStart(2, "0")}`; }
      else { periodoIni = ""; periodoFim = ""; }
      render();
    }));
    /* Setas universais: saltam pela unidade activa */
    const _shiftIso = (iso, n) => { const x = new Date(iso + "T00:00:00"); x.setDate(x.getDate() + n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; };
    const _nav = async dir => {
      const externalMonth = content.querySelector(".rd-external-month");
      if (externalMonth) externalMonth.querySelectorAll("button").forEach(button=>button.disabled=true);
      if (modoAtivo === "mes") { mes += dir; if (mes < 1) { mes = 12; ano--; } if (mes > 12) { mes = 1; ano++; } periodoIni = ""; periodoFim = ""; }
      else if (modoAtivo === "dia") { const x = _shiftIso(periodoIni, dir); periodoIni = x; periodoFim = x; }
      else if (modoAtivo === "semana") { const s = semanaInfo(_shiftIso(periodoIni, dir * 7)); periodoIni = s.inicio; periodoFim = s.fim; }
      else if (modoAtivo === "ano") { const y = Number(periodoIni.slice(0, 4)) + dir; periodoIni = `${y}-01-01`; periodoFim = `${y}-12-31`; }
      await render();
      if (externalMonth) content.querySelector(dir < 0 ? ".rd-external-month #finNavPrev" : ".rd-external-month #finNavNext")?.focus({preventScroll:true});
    };
    document.getElementById("finNavPrev")?.addEventListener("click", () => _nav(-1));
    document.getElementById("finNavNext")?.addEventListener("click", () => _nav(1));
    document.getElementById("finDiaPick")?.addEventListener("change", e => { const v = e.target.value; if (v) { periodoIni = v; periodoFim = v; render(); } });
    document.getElementById("finHoje")?.addEventListener("click", () => {
      const d = new Date(), h = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      if (modoAtivo === "mes") { ano = d.getFullYear(); mes = d.getMonth() + 1; periodoIni = ""; periodoFim = ""; }
      else if (modoAtivo === "semana") { const s = semanaInfo(h); periodoIni = s.inicio; periodoFim = s.fim; }
      else if (modoAtivo === "ano") { periodoIni = `${d.getFullYear()}-01-01`; periodoFim = `${d.getFullYear()}-12-31`; }
      else { periodoIni = h; periodoFim = h; }
      render();
    });

    /* Selector de clínica */
    document.getElementById("finSelClinica")?.addEventListener("change", e => {
      clinicaFiltro = e.target.value;
      render();
    });

    /* Período livre de/até */
    document.getElementById("finPeriodoIni")?.addEventListener("change", e => {
      periodoIni = e.target.value;
      const fimEl = document.getElementById("finPeriodoFim");
      periodoFim = fimEl?.value || "";
      if (periodoIni && periodoFim) render();
    });
    document.getElementById("finPeriodoFim")?.addEventListener("change", e => {
      periodoFim = e.target.value;
      const iniEl = document.getElementById("finPeriodoIni");
      periodoIni = iniEl?.value || "";
      if (periodoIni && periodoFim) render();
    });
    document.getElementById("finLimparPeriodo")?.addEventListener("click", () => {
      periodoIni = ""; periodoFim = "";
      render();
    });

    /* Tabs de vista */
    content.querySelectorAll(".fin-vtab").forEach(btn => {
      btn.addEventListener("click", () => {
        vistaActual = btn.dataset.vista;
        content.querySelectorAll(".fin-vtab").forEach(b => b.classList.remove("on"));
        btn.classList.add("on");
        document.getElementById("finVistaCli").style.display = vistaActual === "clinica"  ? "block" : "none";
        document.getElementById("finVistaReg").style.display = vistaActual === "registos" ? "block" : "none";
        document.getElementById("finVistaAna").style.display = vistaActual === "analise"  ? "block" : "none";
        if (vistaActual === "analise") renderCharts();
      });
    });

    /* Fecho do mês */
    document.getElementById("btnFinFechoMes")?.addEventListener("click", () => {
      _openFechoMesModal(mes, ano, null);
    });

    /* PDF contabilista — clínica seleccionada + período activo */
    document.getElementById("btnFinPdfContab")?.addEventListener("click", () => {
      if (!clinicaFiltro) { alert("Seleccione primeiro uma clínica no filtro do topo."); return; }
      const regs = registosFiltrados.filter(r => r.entidade_id === clinicaFiltro);
      const ent = entidades.find(e => e.id === clinicaFiltro);
      const nomeClinica = ent ? (ent.nome.split("—")[0].trim()) : "Clínica";
      const labelPeriodo = (periodoIni && periodoFim)
        ? (periodoIni === periodoFim
            ? new Date(periodoIni+"T00:00:00").toLocaleDateString("pt-PT")
            : `${new Date(periodoIni+"T00:00:00").toLocaleDateString("pt-PT")} a ${new Date(periodoFim+"T00:00:00").toLocaleDateString("pt-PT")}`)
        : mesLabel(ano, mes);
      openPdfContabilista(regs, nomeClinica, labelPeriodo);
    });

    /* PDF — usa filtro de clínica do topo; presenças só se sem filtro de clínica */
    document.getElementById("btnFinPdfSeleccionado")?.addEventListener("click", () => {
      const selCli = clinicaFiltro;
      const regsFiltrados2 = selCli
        ? registosFiltrados.filter(r => r.entidade_id === selCli)
        : registosFiltrados;
      const avencasFiltradas = selCli
        ? entidades.filter(e => e.tipo === "avenca" && e.clinic_id === (entidades.find(x=>x.id===selCli)?.clinic_id))
        : entidades.filter(e => e.tipo === "avenca");
      const presencasFiltradas = selCli ? [] : presencas;
      openPdfMensal(regsFiltrados2, presencasFiltradas, avencasFiltradas, entidades, mes, ano);
    });

    /* PDF por clínica (botão no card) */
    content.querySelectorAll(".btnFinPdfCli").forEach(btn => {
      btn.addEventListener("click", () => {
        const entId   = btn.dataset.entid;
        const regsEnt = registosFiltrados.filter(r => r.entidade_id === entId);
        openModalPdfAthletix(regsEnt, mes, ano);
      });
    });

    /* Clique no card de clínica → abrir vista registos filtrada */
    content.querySelectorAll(".fin-card-cli").forEach(card => {
      card.addEventListener("click", (ev) => {
        if (ev.target.closest("button")) return; // ignorar cliques em botões
        const entId = card.dataset.entid;
        clinicaFiltro = entId;
        vistaActual   = "registos";
        render();
      });
    });

    /* Seta "+ N actos" → expandir/colapsar resto dos tipos no card */
    content.querySelectorAll(".fin-mais-btn").forEach(btn => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const id  = btn.dataset.toggle;
        const box = content.querySelector(`.fin-mais-box[data-mais="${id}"]`);
        const chev= content.querySelector(`.fin-mais-chev[data-chev="${id}"]`);
        const lbl = content.querySelector(`.fin-mais-lbl[data-lbl="${id}"]`);
        if (!box) return;
        const aberto = box.style.display === "block";
        box.style.display = aberto ? "none" : "block";
        if (chev) chev.textContent = aberto ? "▾" : "▴";
        if (lbl && !lbl.dataset.orig) lbl.dataset.orig = lbl.textContent;
        if (lbl)  lbl.textContent  = aberto ? lbl.dataset.orig : "menos";
      });
    });

    /* Selector de clínica na vista Registos */
    document.getElementById("finRegSelClinica")?.addEventListener("change", e => {
      clinicaFiltro = e.target.value;
      render();
    });

    /* Selector de mês na vista Registos */
    document.getElementById("finRegSelMes")?.addEventListener("change", e => {
      const [a, m] = e.target.value.split("-").map(Number);
      ano = a; mes = m;
      render();
    });

    /* Nova presença (FPF/UC) */
    content.querySelectorAll(".btnFinNovaPresenca").forEach(btn => {
      btn.addEventListener("click", () => {
        const entId = btn.dataset.entid;
        const nome  = btn.dataset.nome;
        const tipo  = btn.dataset.tipo;
        const ent   = entidades.find(e => e.id === entId);
        openModalPresenca({ ent, onSave: render });
      });
    });

    content.querySelectorAll(".btnFinConfigSubsistemas").forEach(btn => {
      btn.addEventListener("click", () => {
        const ent = entidades.find(e => e.id === btn.dataset.entid);
        openModalSubsistemas(ent);
      });
    });

    /* Estado avenças */
    content.querySelectorAll(".btnAvencaEstado").forEach(btn => {
      btn.addEventListener("click", async () => {
        const id = btn.dataset.id;
        const fs = btn.dataset.fs;
        if (!id) { alert("Sem registo de avença para este mês. Cria primeiro o registo."); return; }
        const next = fs === "normal" ? "recibo_enviado" : fs === "recibo_enviado" ? "pago" : "pago";
        const { error } = await window.sb.from("registos_financeiros").update({ financial_status: next }).eq("id", id);
        if (error) { alert("Erro: " + error.message); return; }
        render();
      });
    });

    /* Estado presenças — recibo */
    content.querySelectorAll(".btnPresEstado").forEach(btn => {
      btn.addEventListener("click", async () => {
        if (btn.dataset.rdFechoConfirm && (!canViewAgendaFinance(G.role, G) || !window.confirm(btn.dataset.rdFechoConfirm+"?"))) return;
        const pid = btn.dataset.pid;
        const fs  = btn.dataset.fs;
        const next = fs === "normal" ? "recibo_enviado" : "recibo_enviado";
        const { error } = await window.sb.from("presencas").update({ financial_status: next }).eq("id", pid);
        if (error) { alert("Erro: " + error.message); return; }
        render();
      });
    });

    /* Estado presenças — pago */
    content.querySelectorAll(".btnPresEstado2").forEach(btn => {
      btn.addEventListener("click", async () => {
        if (btn.dataset.rdFechoConfirm && (!canViewAgendaFinance(G.role, G) || !window.confirm(btn.dataset.rdFechoConfirm+"?"))) return;
        const pid = btn.dataset.pid;
        const fs  = btn.dataset.fs;
        const next = fs === "pago" ? "pago" : "pago";
        const { error } = await window.sb.from("presencas").update({ financial_status: next }).eq("id", pid);
        if (error) { alert("Erro: " + error.message); return; }
        render();
      });
    });

    /* Editar presença */
    content.querySelectorAll(".btnFinEditPresenca").forEach(btn => {
      btn.addEventListener("click", async () => {
        const pid = btn.dataset.pid;
        const p   = presencas.find(x => x.id === pid);
        if (p) {
          const ent = entidades.find(e => e.id === p.entidade_id);
          openModalPresenca({ ent, presenca: p, onSave: render });
        }
      });
    });

    /* Editar registo */
    content.querySelectorAll(".btnFinEditar").forEach(btn => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.id;
        const r  = registosFiltrados.find(x => x.id === id);
        if (r) openModalEditarRegisto(r, entidades, render);
      });
    });

    /* Clique no nome do doente → feed do doente */
    content.querySelectorAll(".btnFinDoente").forEach(btn => {
      btn.addEventListener("click", () => {
        const patientId = btn.dataset.patientId;
        if (!patientId) return;
        if (typeof window.__gc_openPatientViewModal === "function") {
          // Buscar dados do doente e abrir feed
          window.sb.from("patients").select("*").eq("id", patientId).limit(1)
            .then(({ data }) => {
              if (data?.[0]) window.__gc_openPatientViewModal(data[0]);
            })
            .catch(e => console.error("Abrir doente falhou:", e));
        }
      });
    });

    /* Novo registo */
    document.getElementById("btnFinNovoRegisto")?.addEventListener("click", async () => {
      try {
        const clinicPrices = {};
        for (const e of entidades.filter(e => e.clinic_id)) {
          if (!clinicPrices[e.clinic_id]) {
            clinicPrices[e.clinic_id] = await loadClinicPrices(e.clinic_id);
          }
        }
        openModalNovoRegisto({ entidades, clinicPrices, onSave: render, ano, mes });
      } catch (err) { console.error(err); }
    });

    /* Gráficos */
    function renderCharts() {
      /* Destruir instâncias anteriores */
      ["finChartSemanas","finChartClinics"].forEach(id => {
        const el = document.getElementById(id);
        if (el?._chartInstance) { el._chartInstance.destroy(); el._chartInstance = null; }
      });

      /* Gráfico agrupado por clínica: realizadas vs faltas vs dispensas */
      const cCli = document.getElementById("finChartClinics");
      if (cCli && entClinicas.length > 0) {
        const labels = entClinicas.map(e => e.nome.split("—")[0].trim().split(" ")[0]);
        const dDone  = entClinicas.map(e => Object.values(dadosPorEntidade(e.id).porTipo).reduce((s,v)=>s+v.done, 0));
        const dFalt  = entClinicas.map(e => Object.values(dadosPorEntidade(e.id).porTipo).reduce((s,v)=>s+v.falta, 0));
        const dDisp  = entClinicas.map(e => Object.values(dadosPorEntidade(e.id).porTipo).reduce((s,v)=>s+v.disp, 0));
        cCli._chartInstance = new Chart(cCli, {
          type: "bar",
          data: {
            labels,
            datasets: [
              { label: "Realizadas", data: dDone, backgroundColor: "#0f2d52", borderRadius: 4, borderSkipped: false },
              { label: "Faltas",     data: dFalt, backgroundColor: "#DC2626", borderRadius: 4, borderSkipped: false },
              { label: "Dispensas",  data: dDisp, backgroundColor: "#D97706", borderRadius: 4, borderSkipped: false },
            ]
          },
          options: {
            responsive: true, maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
              x: { grid: { display: false }, ticks: { font: { size: 11 }, color: "#64748b" } },
              y: { beginAtZero: true, grid: { color: "#f1f5f9" }, ticks: { font: { size: 11 }, color: "#94a3b8", stepSize: 1, precision: 0 } }
            }
          }
        });
      }

      /* Gráfico por semana */
      const cS = document.getElementById("finChartSemanas");
      if (cS) {
        cS._chartInstance = new Chart(cS, {
          type: "bar",
          data: {
            labels: ["S1 (1–7)","S2 (8–14)","S3 (15–21)","S4 (22–31)"],
            datasets: [{ data: porSemana, backgroundColor: "#0f2d52", borderRadius: 5, borderSkipped: false }]
          },
          options: {
            responsive: true, maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
              x: { grid: { display: false }, ticks: { font: { size: 11 }, color: "#94a3b8", autoSkip: false } },
              y: { beginAtZero: true, grid: { color: "#f1f5f9" }, ticks: { font: { size: 11 }, color: "#94a3b8", stepSize: 1, precision: 0 } }
            }
          }
        });
      }
    }
    if (!window.Chart) {
      const s = document.createElement("script");
      s.src = "https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.js";
      s.integrity = "sha384-dug+JxfBvklEQdJ4AYuBBAIScUz0bVN73xpy273gcAwHjb3qI0fXmuYNaNfdyYJG";
      s.crossOrigin = "anonymous";
      s.onload = () => { if (vistaActual === "analise") renderCharts(); };
      document.head.appendChild(s);
    }
    if (vistaActual === "analise") renderCharts();
  }

  await render();
}

/* ============================================================
   PASSO 3.2 — Render V2 do Fecho Mensal (Caminho B: agenda)
   ------------------------------------------------------------
   ONDE COLAR:  modules/financas.js
   POSIÇÃO:     a seguir à função renderFinancas() inteira
                (ou em qualquer ponto entre funções — é independente).

   DEPENDE DE:  - loadFechoAgenda()            (FA.8, já colado no 3.1)
                - RPC fecho_mensal             (já criada no Supabase)
                - RPC fecho_mensal_procedimentos (já criada no Supabase)
                - escapeHtml()                 (já importado no topo)

   NÃO TOCA:    renderFinancas, loadPresencas, PDF Athletix, modais,
                estados de pagamento. Tudo intacto.

   COMO LIGA:   pela peça 3.3 (botão de alternância Clássico/V2).
                Sozinho, este código não corre — espera ser chamado.
   ============================================================ */

/* ---- helper local: chama a RPC de procedimentos ---- */
async function loadFechoProcedimentos({ ano, mes }) {
  const { data, error } = await window.sb.rpc("fecho_mensal_procedimentos", {
    p_ano: Number(ano),
    p_mes: Number(mes),
  });
  if (error) throw error;
  return data || [];
}

/* ---- helper local: formata euros à portuguesa ---- */
function _eur(v) {
  return Number(v || 0).toLocaleString("pt-PT", {
    style: "currency", currency: "EUR", minimumFractionDigits: 0, maximumFractionDigits: 0,
  });
}

/* ============================================================
   FC.5 — renderFechoV2
   Render do painel de fecho mensal lido da agenda.
   ============================================================ */
export async function renderFechoV2() {
  const content = document.querySelector(".gc-content");
  if (!content) return;

  const now = new Date();
  let ano = now.getFullYear();
  let mes = now.getMonth() + 1;

  const MESES = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho",
                 "Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];

  async function render() {
    content.innerHTML = `<div style="display:flex;align-items:center;justify-content:center;height:200px;color:#94a3b8;font-size:13px;">A carregar fecho…</div>`;

    let linhas = [], procs = [];
    try {
      [linhas, procs] = await Promise.all([
        loadFechoAgenda({ ano, mes }),
        loadFechoProcedimentos({ ano, mes }),
      ]);
    } catch (e) {
      console.error("renderFechoV2 load falhou:", e);
      content.innerHTML = `<div style="color:#b00020;padding:20px;">Erro ao carregar o fecho. Vê a consola.</div>`;
      return;
    }

    /* ── separar por zona ── */
    const acto    = linhas.filter(l => l.tipo === "acto");
    const avencas = linhas.filter(l => l.tipo === "avença");
    const presen  = linhas.filter(l => l.tipo === "diaria" || l.tipo === "modulo");

    /* ── agrupar avenças por clínica (p/ juntar à AlfraClinic) ── */
    const avencaPorClinica = {};
    const avencaSemClinica = [];
    avencas.forEach(a => {
      if (a.clinic_id) {
        (avencaPorClinica[a.clinic_id] = avencaPorClinica[a.clinic_id] || []).push(a);
      } else {
        avencaSemClinica.push(a);
      }
    });

    /* ── métricas globais ── */
    const totEfect   = acto.reduce((s,l) => s + Number(l.efectivadas||0), 0);
    const totFaltas  = acto.reduce((s,l) => s + Number(l.faltou||0), 0);
    const totFechar  = acto.reduce((s,l) => s + Number(l.por_fechar||0), 0);
    const totPerdido = acto.reduce((s,l) => s + Number(l.eur_perdido||0), 0);
    const totActoEur = acto.reduce((s,l) => s + Number(l.eur||0), 0);
    const totAvenca  = avencas.reduce((s,l) => s + Number(l.eur||0), 0);
    const totPresen  = presen.reduce((s,l) => s + Number(l.eur||0), 0);
    const totalGeral = totActoEur + totAvenca + totPresen;
    const taxaFaltas = (totEfect + totFaltas) > 0
      ? Math.round(totFaltas / (totEfect + totFaltas) * 100) : 0;

    /* ── mix de procedimentos por clínica (mapa clinic_id -> linhas) ── */
    const procPorClinica = {};
    procs.forEach(p => {
      (procPorClinica[p.clinic_id] = procPorClinica[p.clinic_id] || []).push(p);
    });

    /* ===== cabeçalho + seletor de mês ===== */
    const header = `
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:18px;flex-wrap:wrap;gap:12px;">
        <div style="display:flex;align-items:center;gap:10px;">
          <button class="gc-btn-sm" id="fv2Prev">‹</button>
          <span style="font-size:18px;font-weight:800;color:#0f2d52;min-width:150px;text-align:center;">${MESES[mes-1]} ${ano}</span>
          <button class="gc-btn-sm" id="fv2Next">›</button>
        </div>
      </div>`;

    /* ===== cartões de métrica ===== */
    const cards = `
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:12px;margin-bottom:22px;">
        <div style="background:#f8fafc;border-radius:8px;padding:14px;">
          <div style="font-size:12px;color:#64748b;margin-bottom:4px;">Total a receber</div>
          <div style="font-size:24px;font-weight:800;color:#0f2d52;">${_eur(totalGeral)}</div>
        </div>
        <div style="background:#f8fafc;border-radius:8px;padding:14px;">
          <div style="font-size:12px;color:#64748b;margin-bottom:4px;">Efectivadas</div>
          <div style="font-size:24px;font-weight:800;color:#0f2d52;">${totEfect}</div>
        </div>
        <div style="background:#f8fafc;border-radius:8px;padding:14px;">
          <div style="font-size:12px;color:#64748b;margin-bottom:4px;">Faltas (${taxaFaltas}%)</div>
          <div style="font-size:24px;font-weight:800;color:#0f2d52;">${totFaltas}</div>
          <div style="font-size:11px;color:#b45309;margin-top:2px;">${_eur(totPerdido)} perdidos</div>
        </div>
        <div style="background:${totFechar>0?'#FEF3C7':'#f8fafc'};border-radius:8px;padding:14px;">
          <div style="font-size:12px;color:${totFechar>0?'#92400e':'#64748b'};margin-bottom:4px;">Por fechar</div>
          <div style="font-size:24px;font-weight:800;color:${totFechar>0?'#92400e':'#0f2d52'};">${totFechar}</div>
        </div>
      </div>`;

    /* ===== zona 1: por acto (com Alfra agrupada + mix) ===== */
    const linhasActo = acto.map(l => {
      const ticket = Number(l.efectivadas||0) > 0
        ? Math.round(Number(l.eur||0) / Number(l.efectivadas||0)) : 0;
      const avExtra = (avencaPorClinica[l.clinic_id] || []);
      const subtotalClinica = Number(l.eur||0) + avExtra.reduce((s,a)=>s+Number(a.eur||0),0);

      const mix = (procPorClinica[l.clinic_id] || [])
        .filter(p => Number(p.eur||0) > 0)
        .map(p => `<span style="display:inline-block;background:#f1f5f9;border-radius:6px;padding:2px 8px;margin:2px 4px 2px 0;font-size:11px;color:#475569;">${escapeHtml(p.procedimento)} ×${p.efectivadas} · ${_eur(p.eur)}</span>`)
        .join("");

      const linhaAvenca = avExtra.map(a => `
        <div style="display:flex;justify-content:space-between;font-size:13px;color:#64748b;padding:3px 0 3px 14px;">
          <span>${escapeHtml(a.fonte)} — avença</span>
          <span>${_eur(a.eur)}</span>
        </div>`).join("");

      return `
        <div style="padding:14px 16px;border-bottom:0.5px solid #e2e8f0;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:${avExtra.length?'8px':'4px'};">
            <span style="font-weight:700;font-size:15px;color:#0f2d52;">${escapeHtml(l.fonte)}</span>
            <span style="font-weight:800;font-size:15px;color:#0f2d52;">${_eur(subtotalClinica)}</span>
          </div>
          ${avExtra.length ? `<div style="display:flex;justify-content:space-between;font-size:13px;color:#64748b;padding:3px 0 3px 14px;">
            <span>Consultas — ${l.efectivadas} efect. · ${l.faltou} faltas${ticket?` · ${_eur(ticket)}/cons.`:''}</span><span>${_eur(l.eur)}</span></div>${linhaAvenca}` : `
          <div style="font-size:13px;color:#64748b;">${l.efectivadas} efect. · ${l.faltou} faltas${Number(l.por_fechar)>0?` · <span style="color:#92400e;font-weight:600;">${l.por_fechar} por fechar</span>`:''}${ticket?` · ${_eur(ticket)}/cons.`:''}</div>`}
          ${mix ? `<div style="margin-top:8px;">${mix}</div>` : ""}
        </div>`;
    }).join("");

    const zonaActo = `
      <div style="font-size:12px;color:#64748b;margin:0 0 8px 2px;text-transform:uppercase;letter-spacing:.04em;">Por acto clínico</div>
      <div style="background:#fff;border:0.5px solid #e2e8f0;border-radius:12px;overflow:hidden;margin-bottom:22px;">
        ${linhasActo || `<div style="padding:18px;color:#94a3b8;font-size:13px;">Sem consultas neste mês.</div>`}
      </div>`;

    /* ===== zona 2: avenças sem clínica (Beatriz Ângelo, Liga) ===== */
    const linhasAvenca = avencaSemClinica.map(a => `
      <div style="padding:14px 16px;border-bottom:0.5px solid #e2e8f0;display:flex;justify-content:space-between;align-items:center;">
        <span style="font-weight:700;font-size:15px;color:#0f2d52;">${escapeHtml(a.fonte)}</span>
        <span style="font-weight:800;font-size:15px;color:#0f2d52;">${_eur(a.eur)}</span>
      </div>`).join("");

    const zonaAvenca = avencaSemClinica.length ? `
      <div style="font-size:12px;color:#64748b;margin:0 0 8px 2px;text-transform:uppercase;letter-spacing:.04em;">Avenças fixas</div>
      <div style="background:#fff;border:0.5px solid #e2e8f0;border-radius:12px;overflow:hidden;margin-bottom:22px;">
        ${linhasAvenca}
      </div>` : "";

    /* ===== zona 3: diária / módulo (FPF, Católica) ===== */
    const linhasPresen = presen.map(p => `
      <div style="padding:14px 16px;border-bottom:0.5px solid #e2e8f0;display:flex;justify-content:space-between;align-items:center;">
        <div>
          <span style="font-weight:700;font-size:15px;color:#0f2d52;">${escapeHtml(p.fonte)}</span>
          <div style="font-size:12px;color:#94a3b8;margin-top:2px;">${Number(p.eur)>0?_eur(p.eur):"sem lançamentos este mês"}</div>
        </div>
        <span style="font-weight:800;font-size:15px;color:#0f2d52;">${_eur(p.eur)}</span>
      </div>`).join("");

    const zonaPresen = presen.length ? `
      <div style="font-size:12px;color:#64748b;margin:0 0 8px 2px;text-transform:uppercase;letter-spacing:.04em;">Diária / módulo</div>
      <div style="background:#fff;border:0.5px solid #e2e8f0;border-radius:12px;overflow:hidden;">
        ${linhasPresen}
        <div style="padding:10px 16px;font-size:11px;color:#94a3b8;">Lançamento de dias/módulos: usar o painel clássico (botão em cima).</div>
      </div>` : "";

    content.innerHTML = `<div style="max-width:760px;">${header}${cards}${zonaActo}${zonaAvenca}${zonaPresen}</div>`;

    /* ── navegação de mês ── */
    content.querySelector("#fv2Prev")?.addEventListener("click", () => {
      mes--; if (mes < 1) { mes = 12; ano--; } render();
    });
    content.querySelector("#fv2Next")?.addEventListener("click", () => {
      mes++; if (mes > 12) { mes = 1; ano++; } render();
    });
  }

  await render();
}

/* expor para o shell / botão de alternância */
window.__gc_renderFechoV2 = renderFechoV2;


/* ==== FD — Modais ==== */

/* ---- FD.1 — openModalNovoRegisto ---- */
function openModalNovoRegisto({ entidades, clinicPrices, onSave, ano, mes, defaultEntidadeId = "" }) {
  document.getElementById("gcFinModal")?.remove();

  const overlay = document.createElement("div");
  overlay.id = "gcFinModal";
  Object.assign(overlay.style, {
    position: "fixed", inset: "0", background: "rgba(0,0,0,0.35)",
    display: "flex", alignItems: "center", justifyContent: "center",
    padding: "16px", zIndex: "2000",
    fontFamily: "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif"
  });

  const hoje = new Date().toISOString().slice(0, 10);

  overlay.innerHTML = `
    <div style="background:#fff;width:min(560px,100%);border-radius:14px;border:1px solid #e2e8f0;padding:22px;max-height:90vh;overflow-y:auto;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:18px;">
        <div style="font-size:15px;font-weight:800;color:#0f2d52;">Novo Registo Financeiro</div>
        <button id="gcFinModalClose" class="gc-btn" style="font-size:12px;">Fechar</button>
      </div>

      <div style="display:flex;flex-direction:column;gap:12px;">

        <div>
          <label style="font-size:12px;color:#64748b;display:block;margin-bottom:4px;">Entidade *</label>
          <select id="finEntidade" style="width:100%;padding:9px 12px;border:1px solid #e2e8f0;border-radius:8px;font-size:13px;font-family:inherit;">
            <option value="">— seleccionar —</option>
            ${entidades.map(e => `<option value="${e.id}" data-tipo="${e.tipo}" data-clinic="${e.clinic_id || ""}" data-avenca="${e.avenca_valor || 0}" data-diaria="${e.tipo === "diaria" ? 200 : 0}">${escapeHtml(e.nome)}</option>`).join("")}
          </select>
        </div>

        <div id="finActoRow" style="display:none;">
          <label style="font-size:12px;color:#64748b;display:block;margin-bottom:4px;">Tipo de acto</label>
          <select id="finActo" style="width:100%;padding:9px 12px;border:1px solid #e2e8f0;border-radius:8px;font-size:13px;font-family:inherit;">
            <option value="">— seleccionar —</option>
          </select>
        </div>

        <div>
          <label style="font-size:12px;color:#64748b;display:block;margin-bottom:4px;">Data *</label>
          <input id="finData" type="date" value="${hoje}"
            style="width:100%;padding:9px 12px;border:1px solid #e2e8f0;border-radius:8px;font-size:13px;font-family:inherit;" />
        </div>

        <div>
          <label style="font-size:12px;color:#64748b;display:block;margin-bottom:4px;">Valor (€) *</label>
          <input id="finValor" type="number" min="0" step="0.01" placeholder="0.00"
            style="width:100%;padding:9px 12px;border:1px solid #e2e8f0;border-radius:8px;font-size:13px;font-family:inherit;" />
        </div>

        <div>
          <label style="font-size:12px;color:#64748b;display:block;margin-bottom:4px;">Estado da consulta</label>
          <select id="finApptStatus" style="width:100%;padding:9px 12px;border:1px solid #e2e8f0;border-radius:8px;font-size:13px;font-family:inherit;">
            <option value="done">Realizada</option>
            <option value="scheduled">Marcada</option>
            <option value="arrived">Chegou</option>
            <option value="no_show">Faltou</option>
          </select>
        </div>

        <div>
          <label style="font-size:12px;color:#64748b;display:block;margin-bottom:4px;">Estado financeiro</label>
          <select id="finFinStatus" style="width:100%;padding:9px 12px;border:1px solid #e2e8f0;border-radius:8px;font-size:13px;font-family:inherit;">
            <option value="normal">Normal</option>
            <option value="honorarios_dispensados">Dispensa de honorários</option>
          </select>
        </div>

        <div>
          <label style="font-size:12px;color:#64748b;display:block;margin-bottom:4px;">Notas</label>
          <input id="finNotas" type="text" placeholder="opcional"
            style="width:100%;padding:9px 12px;border:1px solid #e2e8f0;border-radius:8px;font-size:13px;font-family:inherit;" />
        </div>

        <div id="finMsg" style="font-size:12px;color:#b00020;min-height:16px;"></div>

        <button id="finBtnGuardar" class="gc-btn-primary" style="width:100%;padding:10px;">Guardar</button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);

  const selEnt    = overlay.querySelector("#finEntidade");
  const actoRow   = overlay.querySelector("#finActoRow");
  const selActo   = overlay.querySelector("#finActo");
  const inpValor  = overlay.querySelector("#finValor");
  const msg       = overlay.querySelector("#finMsg");

  /* Ao mudar entidade — actualizar actos e valor */
  selEnt.addEventListener("change", () => {
    const opt    = selEnt.selectedOptions[0];
    const tipo   = opt?.dataset.tipo || "";
    const clinic = opt?.dataset.clinic || "";

    if (tipo === "acto" && clinic && clinicPrices[clinic]) {
      actoRow.style.display = "block";
      const prices = clinicPrices[clinic];
      selActo.innerHTML = `<option value="">— seleccionar —</option>` +
        prices.map(p => `<option value="${escapeHtml(p.procedure_type)}" data-valor="${p.price}">${escapeHtml(p.procedure_type)} — ${Number(p.price).toFixed(2)}€</option>`).join("") +
        `<option value="__outro__">Outro (valor manual)</option>`;
    } else {
      actoRow.style.display = "none";
    }

    /* Pré-preencher valor */
    if (tipo === "avenca") {
      inpValor.value = opt?.dataset.avenca || "";
    } else if (tipo === "diaria") {
      inpValor.value = "200";
    } else {
      inpValor.value = "";
    }
  });

  /* FASE 2B.4C — contexto da clínica ao abrir a partir do Detalhe da
     Clínica: pré-selecciona a entidade (o utilizador continua a poder
     mudá-la, comportamento igual ao da vista clássica em tudo o resto). */
  if (defaultEntidadeId) {
    selEnt.value = defaultEntidadeId;
    selEnt.dispatchEvent(new Event("change"));
  }

  /* Ao mudar acto — preencher valor */
  selActo.addEventListener("change", () => {
    const opt = selActo.selectedOptions[0];
    if (opt?.dataset.valor !== undefined) {
      inpValor.value = opt.dataset.valor;
    }
  });

  /* Fechar */
  const close = () => overlay.remove();
  overlay.querySelector("#gcFinModalClose").addEventListener("click", close);
  overlay.addEventListener("click", ev => { if (ev.target === overlay) close(); });

  /* Guardar */
  overlay.querySelector("#finBtnGuardar").addEventListener("click", async () => {
    msg.textContent = "";
    const entId      = selEnt.value;
    const data       = overlay.querySelector("#finData").value;
    const valor      = parseFloat(overlay.querySelector("#finValor").value || "0");
    const apptStatus = overlay.querySelector("#finApptStatus").value;
    const finStatus  = overlay.querySelector("#finFinStatus").value;
    const notas      = overlay.querySelector("#finNotas").value.trim();
    const tipoActo   = selActo.value && selActo.value !== "__outro__" ? selActo.value : null;

    if (!entId)  { msg.textContent = "Seleccione a entidade."; return; }
    if (!data)   { msg.textContent = "Indique a data."; return; }
    if (isNaN(valor)) { msg.textContent = "Valor inválido."; return; }

    const ent     = entidades.find(e => e.id === entId);
    const periodo = periodoFromDate(data);

    const payload = {
      entidade_id:      entId,
      data,
      periodo,
      tipo_acto:        tipoActo || ent?.tipo || null,
      valor:            finStatus === "honorarios_dispensados" ? 0 : valor,
      financial_status: finStatus,
      appt_status:      apptStatus,
      notas:            notas || null,
    };

    try {
      overlay.querySelector("#finBtnGuardar").disabled = true;
      await insertRegisto(payload);
      close();
      await onSave();
    } catch (e) {
      console.error("insertRegisto falhou:", e);
      msg.textContent = "Erro ao guardar. Vê a consola.";
      overlay.querySelector("#finBtnGuardar").disabled = false;
    }
  });
}

/* ---- FD.2 — openModalEditarRegisto ---- */
function openModalEditarRegisto(registo, entidades, onSave) {
  document.getElementById("gcFinEditModal")?.remove();

  const overlay = document.createElement("div");
  overlay.id = "gcFinEditModal";
  Object.assign(overlay.style, {
    position: "fixed", inset: "0", background: "rgba(0,0,0,0.35)",
    display: "flex", alignItems: "center", justifyContent: "center",
    padding: "16px", zIndex: "2000",
    fontFamily: "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif"
  });

  const ent = entidades.find(e => e.id === registo.entidade_id) || {};

  overlay.innerHTML = `
    <div style="background:#fff;width:min(520px,100%);border-radius:14px;border:1px solid #e2e8f0;padding:22px;max-height:90vh;overflow-y:auto;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:18px;">
        <div style="font-size:15px;font-weight:800;color:#0f2d52;">Editar Registo</div>
        <button id="gcFinEditClose" class="gc-btn" style="font-size:12px;">Fechar</button>
      </div>
      <div style="font-size:13px;color:#64748b;margin-bottom:14px;">${escapeHtml(ent.nome || "—")} · ${escapeHtml(registo.tipo_acto || registo.periodo || "—")}</div>

      <div style="display:flex;flex-direction:column;gap:12px;">

        <div>
          <label style="font-size:12px;color:#64748b;display:block;margin-bottom:4px;">Data</label>
          <input id="finEditData" type="date" value="${registo.data || ""}"
            style="width:100%;padding:9px 12px;border:1px solid #e2e8f0;border-radius:8px;font-size:13px;font-family:inherit;" />
        </div>

        <div>
          <label style="font-size:12px;color:#64748b;display:block;margin-bottom:4px;">Valor (€)</label>
          <input id="finEditValor" type="number" min="0" step="0.01" value="${registo.valor || 0}"
            style="width:100%;padding:9px 12px;border:1px solid #e2e8f0;border-radius:8px;font-size:13px;font-family:inherit;" />
        </div>

        <div>
          <label style="font-size:12px;color:#64748b;display:block;margin-bottom:4px;">Estado da consulta</label>
          <select id="finEditApptStatus" style="width:100%;padding:9px 12px;border:1px solid #e2e8f0;border-radius:8px;font-size:13px;font-family:inherit;">
            <option value="done"      ${registo.appt_status === "done"      ? "selected" : ""}>Realizada</option>
            <option value="scheduled" ${registo.appt_status === "scheduled" ? "selected" : ""}>Marcada</option>
            <option value="arrived"   ${registo.appt_status === "arrived"   ? "selected" : ""}>Chegou</option>
            <option value="no_show"   ${registo.appt_status === "no_show"   ? "selected" : ""}>Faltou</option>
          </select>
        </div>

        <div>
          <label style="font-size:12px;color:#64748b;display:block;margin-bottom:4px;">Estado financeiro</label>
          <select id="finEditFinStatus" style="width:100%;padding:9px 12px;border:1px solid #e2e8f0;border-radius:8px;font-size:13px;font-family:inherit;">
            <option value="normal"                  ${registo.financial_status === "normal"                  ? "selected" : ""}>Normal</option>
            <option value="honorarios_dispensados"  ${registo.financial_status === "honorarios_dispensados"  ? "selected" : ""}>Dispensa de honorários</option>
          </select>
        </div>

        <div>
          <label style="font-size:12px;color:#64748b;display:block;margin-bottom:4px;">Notas</label>
          <input id="finEditNotas" type="text" value="${escapeHtml(registo.notas || "")}"
            style="width:100%;padding:9px 12px;border:1px solid #e2e8f0;border-radius:8px;font-size:13px;font-family:inherit;" />
        </div>

        <div id="finEditMsg" style="font-size:12px;color:#b00020;min-height:16px;"></div>

        <div style="display:flex;gap:8px;">
          <button id="finEditBtnGuardar" class="gc-btn-primary" style="flex:1;padding:10px;">Guardar</button>
          <button id="finEditBtnEliminar" class="gc-btn" style="padding:10px;color:#b00020;border-color:#fecaca;">Eliminar</button>
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);

  const close = () => overlay.remove();
  overlay.querySelector("#gcFinEditClose").addEventListener("click", close);
  overlay.addEventListener("click", ev => { if (ev.target === overlay) close(); });

  if (registo.web_preco_pendente || registo.web_preco_confirmado_at) {
    overlay.querySelector("#finEditValor").disabled = true;
    overlay.querySelector("#finEditMsg").textContent = "O preço é gerido em Financeiro > Faturação.";
  }

  overlay.querySelector("#finEditBtnGuardar").addEventListener("click", async () => {
    const msg        = overlay.querySelector("#finEditMsg");
    const data       = overlay.querySelector("#finEditData").value;
    const valor      = parseFloat(overlay.querySelector("#finEditValor").value || "0");
    const apptStatus = overlay.querySelector("#finEditApptStatus").value;
    const finStatus  = overlay.querySelector("#finEditFinStatus").value;
    const notas      = overlay.querySelector("#finEditNotas").value.trim();

    if (!data) { msg.textContent = "Indique a data."; return; }

    try {
      overlay.querySelector("#finEditBtnGuardar").disabled = true;

      await updateRegisto(registo.id, {
        data,
        periodo:          periodoFromDate(data),
        ...(registo.web_preco_pendente || registo.web_preco_confirmado_at ? {} : {
          valor:        finStatus === "honorarios_dispensados" ? 0 : valor,
          valor_manual: finStatus === "honorarios_dispensados" ? null : valor,
        }),
        financial_status: finStatus,
        appt_status:      apptStatus,
        notas:            notas || null,
      });

      // Sincronizar estado de volta ao appointment correspondente
      if (registo.appointment_id) {
        try {
          await window.sb
            .from("appointments")
            .update({
              status:           apptStatus,
              financial_status: finStatus
            })
            .eq("id", registo.appointment_id);
        } catch (syncErr) {
          console.warn("Sync appointment falhou (não crítico):", syncErr);
        }
      }

      close();
      await onSave();
    } catch (e) {
      console.error("updateRegisto falhou:", e);
      msg.textContent = e.message || "Não foi possível guardar.";
      overlay.querySelector("#finEditBtnGuardar").disabled = false;
    }
  });

  overlay.querySelector("#finEditBtnEliminar").addEventListener("click", async () => {
    if (!confirm("Eliminar este registo? Esta acção não pode ser desfeita.")) return;
    try {
      await deleteRegisto(registo.id);
      close();
      await onSave();
    } catch (e) {
      console.error("deleteRegisto falhou:", e);
      overlay.querySelector("#finEditMsg").textContent = "Erro ao eliminar.";
    }
  });
}

/* ---- FD.3 — openModalPdfAthletix ---- */
function openModalPdfAthletix(registos, mes, ano) {
  /* Filtrar só Athletix com consultas realizadas */
  const athletix = registos.filter(r => {
    const ent = r.entidades_financeiras || {};
    return ent.gera_pdf_consulta &&
           contaParaTotal(r.appt_status, r.financial_status) &&
           r.patients;
  });

  if (athletix.length === 0) {
    alert(`Sem consultas realizadas na Athletix em ${mesLabel(ano, mes)}.`);
    return;
  }

  const linhas = athletix.map(r => {
    const p   = r.patients || {};
    const ent = r.entidades_financeiras || {};
    const valorFaturado = Number(ent.valor_faturado != null ? ent.valor_faturado : (r.valor || 0));
    return `
      <tr>
        <td style="padding:8px 12px;border-bottom:0.5px solid #e2e8f0;">${new Date(r.data + "T00:00:00").toLocaleDateString("pt-PT")}</td>
        <td style="padding:8px 12px;border-bottom:0.5px solid #e2e8f0;">${escapeHtml(p.full_name || "—")}</td>
        <td style="padding:8px 12px;border-bottom:0.5px solid #e2e8f0;">${escapeHtml(p.nif || "—")}</td>
        <td style="padding:8px 12px;border-bottom:0.5px solid #e2e8f0;">${escapeHtml(p.address_line1 || "—")}</td>
        <td style="padding:8px 12px;border-bottom:0.5px solid #e2e8f0;text-align:right;font-weight:700;">${valorFaturado.toLocaleString("pt-PT", { style: "currency", currency: "EUR" })}</td>
      </tr>
    `;
  }).join("");

  const totalFaturado = athletix.reduce((s, r) => {
    const ent = r.entidades_financeiras || {};
    return s + Number(ent.valor_faturado != null ? ent.valor_faturado : (r.valor || 0));
  }, 0);

  const html = `<!doctype html><html><head><meta charset="utf-8">
    <title>Athletix — ${mesLabel(ano, mes)}</title>
    <style>
      body { font-family: Arial, sans-serif; font-size: 13px; color: #0f172a; margin: 40px; }
      h1 { font-size: 18px; font-weight: 900; color: #0f2d52; margin-bottom: 4px; }
      .sub { font-size: 13px; color: #64748b; margin-bottom: 24px; }
      table { width: 100%; border-collapse: collapse; }
      th { font-size: 11px; font-weight: 700; color: #94a3b8; text-transform: uppercase;
           letter-spacing: .05em; padding: 8px 12px; border-bottom: 2px solid #0f2d52; text-align: left; }
      .total { text-align: right; font-weight: 900; font-size: 15px; color: #0f2d52;
               padding: 12px; border-top: 2px solid #0f2d52; margin-top: 4px; }
      .print-bar {
        position: fixed; top: 0; left: 0; right: 0;
        background: #0f2d52; color: #fff;
        padding: 12px 24px;
        display: flex; align-items: center; gap: 16px;
        font-family: Arial, sans-serif; font-size: 13px;
        box-shadow: 0 2px 8px rgba(0,0,0,0.18);
        z-index: 999;
      }
      .print-bar button {
        background: #fff; color: #0f2d52;
        border: none; border-radius: 7px;
        padding: 8px 20px; font-size: 14px; font-weight: 700;
        cursor: pointer; font-family: Arial, sans-serif;
      }
      .print-bar button:hover { background: #e0eaf5; }
      .print-bar .hint { font-size: 12px; opacity: 0.8; }
      body { margin-top: 80px; }
      @media print {
        .print-bar { display: none; }
        body { margin: 20px; }
      }
    </style>
    </head><body>
    <div class="print-bar">
      <button onclick="window.print()">🖨️ Imprimir / Guardar como PDF</button>
      <span class="hint">No diálogo de impressão, escolha <b>Destino → Guardar como PDF</b></span>
    </div>
    <h1>Athletix — Consultas Realizadas</h1>
    <div class="sub">${mesLabel(ano, mes)} · Dr. João Morais · Para contabilista</div>
    <table>
      <thead>
        <tr>
          <th>Data</th><th>Nome</th><th>NIF</th><th>Morada</th><th style="text-align:right;">Valor</th>
        </tr>
      </thead>
      <tbody>${linhas}</tbody>
    </table>
    <div class="total">Total: ${totalFaturado.toLocaleString("pt-PT", { style: "currency", currency: "EUR" })}</div>
    </body></html>`;

  const w = window.open("", "_blank");
  if (w) w.document.write(html);
}

/* ---- FD.5 — openModalSubsistemas ---- */
async function openModalSubsistemas(ent) {
  const overlay = document.createElement("div");
  overlay.style.cssText = "position:fixed;inset:0;background:rgba(15,45,82,0.35);z-index:2000;display:flex;align-items:center;justify-content:center;padding:16px;";

  const renderModal = async () => {
    const { data: subs, error } = await window.sb
      .from("entidade_subsistemas")
      .select("*")
      .eq("entidade_id", ent.id)
      .eq("ativo", true)
      .order("subsistema");
    if (error) { alert("Erro ao carregar subsistemas: " + error.message); return; }
    const lista = subs || [];

    overlay.innerHTML = `
<div style="background:#fff;border-radius:16px;width:100%;max-width:400px;max-height:90vh;overflow-y:auto;display:flex;flex-direction:column;">
  <div style="padding:14px 18px;border-bottom:0.5px solid #e2e8f0;display:flex;justify-content:space-between;align-items:center;flex-shrink:0;">
    <div>
      <div style="font-size:14px;font-weight:700;color:#0f172a;">Preços por subsistema</div>
      <div style="font-size:11px;color:#94a3b8;margin-top:1px;">${escapeHtml(ent.nome)}</div>
    </div>
    <button id="gSubClose" style="border:none;background:none;font-size:18px;cursor:pointer;color:#94a3b8;padding:0;">✕</button>
  </div>
  <div id="gSubLista">
    ${lista.length === 0
      ? `<div style="padding:24px;text-align:center;color:#cbd5e1;font-size:12px;">Sem subsistemas configurados. Adiciona abaixo.</div>`
      : lista.map(s => `
        <div class="gSubRow" data-sid="${s.id}" style="padding:9px 18px;display:flex;align-items:center;gap:8px;border-bottom:0.5px solid #f1f5f9;">
          <span style="flex:1;font-size:13px;color:#0f172a;">${escapeHtml(s.subsistema)}</span>
          <span style="font-size:13px;font-weight:600;color:#0f2d52;min-width:62px;text-align:right;">${Number(s.preco).toLocaleString("pt-PT",{style:"currency",currency:"EUR"})}</span>
          <button class="gc-btn-sm gSubBtnEditar" data-sid="${s.id}" data-nome="${escapeHtml(s.subsistema)}" data-preco="${s.preco}" style="font-size:11px;padding:3px 8px;">editar</button>
          <button class="gSubBtnRemover" data-sid="${s.id}" data-nome="${escapeHtml(s.subsistema)}" style="border:none;background:none;cursor:pointer;padding:3px;color:#94a3b8;" aria-label="remover"><i class="ti ti-trash" style="font-size:14px;"></i></button>
        </div>`).join("")}
  </div>
  <div style="padding:10px 18px;display:flex;align-items:center;gap:8px;background:#f8fafc;border-top:0.5px solid #e2e8f0;">
    <input id="gSubNome" type="text" placeholder="Subsistema (ADSE, Médis…)" list="gSubSugestoes" style="flex:1;border:1px solid #D1D5DB;border-radius:8px;padding:6px 10px;font-size:12px;font-family:inherit;box-sizing:border-box;min-width:0;">
    <datalist id="gSubSugestoes">
      <option value="ADSE"><option value="ADM"><option value="Médis"><option value="Multicare"><option value="AdvanceCare"><option value="SAMS"><option value="Particular">
    </datalist>
    <input id="gSubPreco" type="number" min="0" step="0.01" placeholder="€" style="width:68px;border:1px solid #D1D5DB;border-radius:8px;padding:6px 8px;font-size:12px;font-family:inherit;box-sizing:border-box;">
    <button id="gSubBtnAdd" style="padding:6px 12px;border-radius:8px;background:#1a56db;color:#fff;border:none;font-size:12px;font-weight:700;cursor:pointer;font-family:inherit;white-space:nowrap;">＋ Adicionar</button>
  </div>
  <div id="gSubMsg" style="font-size:12px;color:#b00020;min-height:14px;padding:2px 18px 4px;"></div>
  <div style="padding:12px 18px 16px;border-top:0.5px solid #e2e8f0;display:flex;justify-content:flex-end;flex-shrink:0;">
    <button id="gSubFechar" style="padding:8px 18px;border:0.5px solid #e2e8f0;border-radius:10px;background:#fff;font-size:13px;cursor:pointer;font-family:inherit;">Fechar</button>
  </div>
</div>`;

    const close = () => overlay.remove();
    overlay.querySelector("#gSubClose").addEventListener("click", close);
    overlay.querySelector("#gSubFechar").addEventListener("click", close);
    overlay.addEventListener("click", e => { if (e.target === overlay) close(); });

    overlay.querySelector("#gSubBtnAdd").addEventListener("click", async () => {
      const nome  = overlay.querySelector("#gSubNome").value.trim();
      const preco = parseFloat(overlay.querySelector("#gSubPreco").value);
      const msg   = overlay.querySelector("#gSubMsg");
      msg.textContent = "";
      if (!nome)  { msg.textContent = "Nome do subsistema obrigatório."; return; }
      if (isNaN(preco) || preco < 0) { msg.textContent = "Preço inválido."; return; }
      const { error } = await window.sb.from("entidade_subsistemas").upsert(
        { entidade_id: ent.id, subsistema: nome, preco, ativo: true },
        { onConflict: "entidade_id,subsistema" }
      );
      if (error) { msg.textContent = error.message; return; }
      overlay.querySelector("#gSubNome").value = "";
      overlay.querySelector("#gSubPreco").value = "";
      await renderModal();
    });

    overlay.querySelectorAll(".gSubBtnRemover").forEach(btn => {
      btn.addEventListener("click", async () => {
        if (!confirm(`Remover "${btn.dataset.nome}"?`)) return;
        const { error } = await window.sb.from("entidade_subsistemas").delete().eq("id", btn.dataset.sid);
        if (error) { alert("Erro: " + error.message); return; }
        await renderModal();
      });
    });

    overlay.querySelectorAll(".gSubBtnEditar").forEach(btn => {
      btn.addEventListener("click", async () => {
        const novoPreco = prompt(`Novo preço para ${btn.dataset.nome} (€):`, Number(btn.dataset.preco).toFixed(2));
        if (novoPreco === null) return;
        const val = parseFloat(novoPreco.replace(",", "."));
        if (isNaN(val) || val < 0) { alert("Preço inválido."); return; }
        const { error } = await window.sb.from("entidade_subsistemas").update({ preco: val }).eq("id", btn.dataset.sid);
        if (error) { alert("Erro: " + error.message); return; }
        await renderModal();
      });
    });
  };

  document.body.appendChild(overlay);
  await renderModal();
}

/* ---- FD.4 — openModalPresenca ---- */
async function openModalPresenca({ ent, presenca, onSave }) {
  document.getElementById("gcPresModal")?.remove();
  const isEdit             = !!presenca;
  const hoje               = new Date().toISOString().slice(0, 10);
  const isConsultasExterna = !!ent?.usa_subsistemas;
  const isFpf              = !isConsultasExterna && (ent?.tipo || "") === "diaria";

  let catalogSubs = [];
  if (isConsultasExterna) {
    const { data } = await window.sb
      .from("entidade_subsistemas")
      .select("*")
      .eq("entidade_id", ent.id)
      .eq("ativo", true)
      .order("subsistema");
    catalogSubs = data || [];
  }
  const snapshotSubs = presenca?.subsistemas || [];
  const countMap = {};
  snapshotSubs.forEach(s => { countMap[s.subsistema] = s.n; });

  const overlay = document.createElement("div");
  overlay.id = "gcPresModal";
  Object.assign(overlay.style, {
    position: "fixed", inset: "0", background: "rgba(0,0,0,0.35)",
    display: "flex", alignItems: "center", justifyContent: "center",
    padding: "16px", zIndex: "2000",
    fontFamily: "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif"
  });

  const subsRowsHtml = isConsultasExterna
    ? (catalogSubs.length === 0
        ? `<div style="padding:12px;text-align:center;font-size:12px;color:#cbd5e1;">Sem subsistemas — usa ⚙ Configurar no cartão da entidade.</div>`
        : `<div style="background:#f8fafc;border-radius:8px;overflow:hidden;border:1px solid #e2e8f0;"><div style="display:grid;grid-template-columns:1fr 72px 72px 80px;padding:6px 10px;border-bottom:1px solid #e2e8f0;font-size:11px;color:#94a3b8;font-weight:600;"><span>Subsistema</span><span style="text-align:center;">Nº</span><span style="text-align:right;">Preço</span><span style="text-align:right;">Subtotal</span></div>${catalogSubs.map(s => `<div class="presSubRow" data-sub="${escapeHtml(s.subsistema)}" data-preco="${s.preco}" style="display:grid;grid-template-columns:1fr 72px 72px 80px;align-items:center;padding:7px 10px;border-bottom:0.5px solid #f1f5f9;background:#fff;"><span style="font-size:13px;color:#0f172a;">${escapeHtml(s.subsistema)}</span><input type="number" min="0" step="1" class="presSubN" value="${countMap[s.subsistema] || ""}" placeholder="0" style="width:56px;padding:4px 6px;border:1px solid #e2e8f0;border-radius:6px;font-size:13px;font-family:inherit;text-align:center;box-sizing:border-box;"><span style="font-size:12px;color:#94a3b8;text-align:right;">${Number(s.preco).toLocaleString("pt-PT",{style:"currency",currency:"EUR"})}</span><span class="presSubTotal" style="font-size:13px;font-weight:600;color:#0f2d52;text-align:right;">—</span></div>`).join("")}</div>`)
    : "";

  overlay.innerHTML = `
    <div style="background:#fff;width:min(500px,100%);border-radius:14px;border:1px solid #e2e8f0;padding:22px;max-height:90vh;overflow-y:auto;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:18px;">
        <div style="font-size:15px;font-weight:800;color:#0f2d52;">${isEdit ? "Editar" : "Novo"} — ${escapeHtml(ent?.nome||"")}</div>
        <button id="gcPresClose" class="gc-btn" style="font-size:12px;">Fechar</button>
      </div>
      <div style="display:flex;flex-direction:column;gap:12px;">
        <div style="display:grid;grid-template-columns:${isConsultasExterna ? "1fr" : "1fr 1fr"};gap:10px;">
          <div>
            <label style="font-size:12px;color:#64748b;display:block;margin-bottom:4px;">${isFpf ? "Data início *" : "Data *"}</label>
            <input id="presDataIni" type="date" value="${presenca?.data_inicio || hoje}" style="width:100%;padding:9px 12px;border:1px solid #e2e8f0;border-radius:8px;font-size:13px;font-family:inherit;" />
          </div>
          ${!isConsultasExterna ? `<div><label style="font-size:12px;color:#64748b;display:block;margin-bottom:4px;">Data fim</label><input id="presDataFim" type="date" value="${presenca?.data_fim || hoje}" style="width:100%;padding:9px 12px;border:1px solid #e2e8f0;border-radius:8px;font-size:13px;font-family:inherit;" /></div>` : `<input id="presDataFim" type="hidden" value="${presenca?.data_inicio || hoje}">`}
        </div>
        ${!isConsultasExterna ? `<div id="presDiasWrap" style="background:#f8fafc;border-radius:8px;padding:10px 12px;font-size:13px;color:#0f2d52;font-weight:600;text-align:center;">1 dia</div>` : ""}
        <div>
          <label style="font-size:12px;color:#64748b;display:block;margin-bottom:4px;">Descrição</label>
          <input id="presDescricao" type="text" value="${escapeHtml(presenca?.descricao||"")}"
            placeholder="${isFpf ? "ex: Jogo Sub-21 · Estágio · Treino" : isConsultasExterna ? "ex: turno habitual" : "ex: Aula de Medicina Desportiva"}"
            style="width:100%;padding:9px 12px;border:1px solid #e2e8f0;border-radius:8px;font-size:13px;font-family:inherit;" />
        </div>
        ${isConsultasExterna ? `
        <div>
          <label style="font-size:12px;color:#64748b;display:block;margin-bottom:6px;">Consultas por subsistema</label>
          ${subsRowsHtml}
          <div id="presSubSoma" style="text-align:right;font-size:13px;color:#64748b;margin-top:6px;font-weight:600;">Calculado: —</div>
        </div>
        <div>
          <label style="font-size:12px;color:#64748b;display:block;margin-bottom:4px;">Total manual (€) <span style="font-weight:400;">— deixa vazio para usar o calculado</span></label>
          <input id="presValorManual" type="number" min="0" step="0.01" value="${presenca?.valor_manual != null ? Number(presenca.valor_manual).toFixed(2) : ""}" placeholder="0.00" style="width:100%;padding:9px 12px;border:1px solid #e2e8f0;border-radius:8px;font-size:13px;font-family:inherit;" />
        </div>
        <div id="presConferidor" style="display:none;border-radius:8px;padding:10px 12px;font-size:13px;font-weight:600;text-align:center;"></div>
        <div id="presValorTotalWrap" style="background:#E6F1FB;border-radius:8px;padding:10px 12px;font-size:14px;color:#0C447C;font-weight:700;text-align:right;">Total: —</div>
        ` : `
        <div>
          <label style="font-size:12px;color:#64748b;display:block;margin-bottom:4px;">Valor por dia (€)</label>
          <input id="presValorDia" type="number" min="0" step="0.01" value="${presenca?.valor_dia || (isFpf ? 200 : 0)}" style="width:100%;padding:9px 12px;border:1px solid #e2e8f0;border-radius:8px;font-size:13px;font-family:inherit;" />
        </div>
        <div id="presValorTotalWrap" style="background:#E6F1FB;border-radius:8px;padding:10px 12px;font-size:14px;color:#0C447C;font-weight:700;text-align:right;">Total: 200,00 €</div>
        `}
        <div>
          <label style="font-size:12px;color:#64748b;display:block;margin-bottom:4px;">Notas</label>
          <input id="presNotas" type="text" value="${escapeHtml(presenca?.notas||"")}" style="width:100%;padding:9px 12px;border:1px solid #e2e8f0;border-radius:8px;font-size:13px;font-family:inherit;" />
        </div>
        <div id="presMsg" style="font-size:12px;color:#b00020;min-height:16px;"></div>
        <div style="display:flex;gap:8px;">
          <button id="presBtnGuardar" class="gc-btn-primary" style="flex:1;padding:10px;">Guardar</button>
          ${isEdit ? `<button id="presBtnEliminar" class="gc-btn" style="padding:10px;color:#b00020;border-color:#fecaca;">Eliminar</button>` : ""}
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);
  const msg   = overlay.querySelector("#presMsg");
  const close = () => overlay.remove();
  overlay.querySelector("#gcPresClose").addEventListener("click", close);
  overlay.addEventListener("click", ev => { if (ev.target === overlay) close(); });

  if (isConsultasExterna) {
    const inpManual  = overlay.querySelector("#presValorManual");
    const wrapTotal  = overlay.querySelector("#presValorTotalWrap");
    const wrapConf   = overlay.querySelector("#presConferidor");
    const somaEl     = overlay.querySelector("#presSubSoma");
    const dataIniInp = overlay.querySelector("#presDataIni");
    const dataFimInp = overlay.querySelector("#presDataFim");

    dataIniInp.addEventListener("change", () => { dataFimInp.value = dataIniInp.value; });

    function calcSub() {
      let soma = 0;
      overlay.querySelectorAll(".presSubRow").forEach(row => {
        const n   = parseFloat(row.querySelector(".presSubN").value) || 0;
        const p   = parseFloat(row.dataset.preco) || 0;
        const sub = n * p;
        row.querySelector(".presSubTotal").textContent = n > 0
          ? sub.toLocaleString("pt-PT", { style: "currency", currency: "EUR" }) : "—";
        soma += sub;
      });
      somaEl.textContent = soma > 0
        ? `Calculado: ${soma.toLocaleString("pt-PT",{style:"currency",currency:"EUR"})}` : "Calculado: —";
      const manual    = parseFloat(inpManual.value);
      const temManual = !isNaN(manual) && inpManual.value.trim() !== "";
      const temSoma   = soma > 0;
      const oficial   = temManual ? manual : (temSoma ? soma : 0);
      if (temManual && temSoma) {
        const diff = Math.abs(manual - soma);
        wrapConf.style.display = "block";
        if (diff < 0.01) {
          wrapConf.style.background = "#EAF3DE"; wrapConf.style.color = "#27500A";
          wrapConf.textContent = "✓ Manual e calculado coincidem";
        } else {
          wrapConf.style.background = "#FAEEDA"; wrapConf.style.color = "#633806";
          wrapConf.textContent = `⚠ Não bate certo — manual: ${manual.toLocaleString("pt-PT",{style:"currency",currency:"EUR"})} · calculado: ${soma.toLocaleString("pt-PT",{style:"currency",currency:"EUR"})}`;
        }
      } else {
        wrapConf.style.display = "none";
      }
      wrapTotal.textContent = oficial > 0
        ? `Total${temManual ? " (manual)" : temSoma ? " (calculado)" : ""}: ${oficial.toLocaleString("pt-PT",{style:"currency",currency:"EUR"})}` : "Total: —";
    }

    overlay.querySelectorAll(".presSubN").forEach(inp => inp.addEventListener("input", calcSub));
    inpManual.addEventListener("input", calcSub);
    calcSub();

    overlay.querySelector("#presBtnGuardar").addEventListener("click", async () => {
      const ini       = dataIniInp.value;
      const desc      = overlay.querySelector("#presDescricao").value.trim();
      const notas     = overlay.querySelector("#presNotas").value.trim();
      const manual    = parseFloat(inpManual.value);
      const temManual = !isNaN(manual) && inpManual.value.trim() !== "";
      if (!ini) { msg.textContent = "Indique a data."; return; }
      let somaCalc = 0;
      const subsSnapshot = [];
      overlay.querySelectorAll(".presSubRow").forEach(row => {
        const n  = parseFloat(row.querySelector(".presSubN").value) || 0;
        const pr = parseFloat(row.dataset.preco) || 0;
        if (n > 0) { subsSnapshot.push({ subsistema: row.dataset.sub, n, preco: pr, subtotal: n * pr }); somaCalc += n * pr; }
      });
      const valorOficial = temManual ? manual : somaCalc;
      if (valorOficial <= 0) { msg.textContent = "Introduz o total manual ou pelo menos uma contagem de subsistema."; return; }
      const payload = {
        entidade_id: ent.id, data_inicio: ini, data_fim: ini, tipo: "dia",
        descricao: desc || null, valor_dia: 0,
        valor_manual: temManual ? manual : null,
        subsistemas: subsSnapshot.length > 0 ? subsSnapshot : null,
        valor_calculado: valorOficial, notas: notas || null,
      };
      try {
        overlay.querySelector("#presBtnGuardar").disabled = true;
        if (isEdit) await updatePresenca(presenca.id, payload);
        else        await insertPresenca(payload);
        close(); await onSave();
      } catch (e) {
        console.error("presenca guardar falhou:", e);
        msg.textContent = "Erro ao guardar. Vê a consola.";
        overlay.querySelector("#presBtnGuardar").disabled = false;
      }
    });

  } else {
    const inpIni   = overlay.querySelector("#presDataIni");
    const inpFim   = overlay.querySelector("#presDataFim");
    const inpVal   = overlay.querySelector("#presValorDia");
    const wrapDias = overlay.querySelector("#presDiasWrap");
    const wrapTot  = overlay.querySelector("#presValorTotalWrap");

    function updateCalc() {
      const d1 = inpIni.value, d2 = inpFim.value;
      if (!d1 || !d2) return;
      const dias  = Math.max(1, Math.round((new Date(d2) - new Date(d1)) / 86400000) + 1);
      const valor = parseFloat(inpVal.value || 0);
      wrapDias.textContent = `${dias} dia(s)`;
      wrapTot.textContent  = `Total: ${(dias * valor).toLocaleString("pt-PT",{style:"currency",currency:"EUR"})}`;
    }

    inpIni.addEventListener("change", updateCalc);
    inpFim.addEventListener("change", updateCalc);
    inpVal.addEventListener("input",  updateCalc);
    updateCalc();

    overlay.querySelector("#presBtnGuardar").addEventListener("click", async () => {
      const ini   = inpIni.value;
      const fim   = inpFim.value;
      const vdia  = parseFloat(inpVal.value || 0);
      const desc  = overlay.querySelector("#presDescricao").value.trim();
      const notas = overlay.querySelector("#presNotas").value.trim();
      if (!ini) { msg.textContent = "Indique a data de início."; return; }
      if (!fim || fim < ini) { msg.textContent = "Data fim tem de ser igual ou posterior ao início."; return; }
      const dias = Math.max(1, Math.round((new Date(fim) - new Date(ini)) / 86400000) + 1);
      const payload = {
        entidade_id: ent.id, data_inicio: ini, data_fim: fim,
        tipo: ini === fim ? "dia" : "intervalo",
        descricao: desc || null, valor_dia: vdia,
        valor_calculado: dias * vdia, notas: notas || null,
      };
      try {
        overlay.querySelector("#presBtnGuardar").disabled = true;
        if (isEdit) await updatePresenca(presenca.id, payload);
        else        await insertPresenca(payload);
        close(); await onSave();
      } catch (e) {
        console.error("presenca guardar falhou:", e);
        msg.textContent = "Erro ao guardar. Vê a consola.";
        overlay.querySelector("#presBtnGuardar").disabled = false;
      }
    });
  }

  overlay.querySelector("#presBtnEliminar")?.addEventListener("click", async () => {
    if (!confirm("Eliminar este registo?")) return;
    try {
      await deletePresenca(presenca.id);
      close(); await onSave();
    } catch (e) { msg.textContent = "Erro ao eliminar."; }
  });
}


/* ---- FD.4b — openPdfContabilista ---- */
function openPdfContabilista(registos, nomeClinica, labelPeriodo, { usarValorFaturado = false } = {}) {
  const linhas = registos.filter(r =>
    !r.web_preco_pendente && !r.web_preco_confirmado_at &&
    contaParaTotal(r.appt_status, r.financial_status) && r.patients
  );

  if (linhas.length === 0) {
    alert("Sem consultas realizadas no periodo/clinica seleccionados.");
    return;
  }

  const fmtMorada = (p) => {
    const a = (p.address_line1 || "").trim();
    const pc = (p.postal_code || "").trim();
    const c = (p.city || "").trim();
    const tail = `${pc}${pc && c ? " " : ""}${c}`.trim();
    return `${a}${a && tail ? ", " : ""}${tail}`.trim() || "—";
  };
  const fmtSeguro = (p) => {
    const s = (p.insurance_provider || "").trim();
    const n = (p.insurance_policy_number || "").trim();
    if (!s && !n) return "—";
    return `${s}${s && n ? " · " : ""}${n}`.trim();
  };

  const linhasHtml = linhas.map(r => {
    const p = r.patients || {};
    const ent = r.entidades_financeiras || {};
    const valor = usarValorFaturado && r.valor_faturado != null
      ? Number(r.valor_faturado)
      : usarValorFaturado && ent.valor_faturado != null
        ? Number(ent.valor_faturado)
        : Number(r.valor || 0);
    return `<tr>
      <td>${r.data ? new Date(r.data+"T00:00:00").toLocaleDateString("pt-PT") : "—"}</td>
      <td>${escapeHtml(p.full_name || "—")}</td>
      <td>${escapeHtml(p.nif || "—")}</td>
      <td>${escapeHtml(p.sns || "—")}</td>
      <td>${escapeHtml(fmtMorada(p))}</td>
      <td>${escapeHtml(fmtSeguro(p))}</td>
      <td style="text-align:right;font-weight:700;">${valor.toLocaleString("pt-PT",{style:"currency",currency:"EUR"})}</td>
    </tr>`;
  }).join("");

  const total = linhas.reduce((s, r) => {
    const ent = r.entidades_financeiras || {};
    const valor = usarValorFaturado && r.valor_faturado != null
      ? Number(r.valor_faturado)
      : usarValorFaturado && ent.valor_faturado != null
        ? Number(ent.valor_faturado)
        : Number(r.valor || 0);
    return s + valor;
  }, 0);

  const html = `<!doctype html><html><head><meta charset="utf-8">
    <title>Consultas — ${escapeHtml(nomeClinica)} — ${escapeHtml(labelPeriodo)}</title>
    <style>
      body{font-family:Arial,sans-serif;font-size:12px;color:#0f172a;margin:40px;margin-top:90px}
      h1{font-size:18px;font-weight:900;color:#0f2d52;margin-bottom:4px}
      .sub{font-size:13px;color:#64748b;margin-bottom:24px}
      table{width:100%;border-collapse:collapse}
      th{font-size:10px;font-weight:700;color:#94a3b8;text-transform:uppercase;letter-spacing:.05em;padding:8px 10px;border-bottom:2px solid #0f2d52;text-align:left}
      td{padding:8px 10px;border-bottom:0.5px solid #e2e8f0;font-size:12px}
      .total{text-align:right;font-weight:900;font-size:15px;color:#0f2d52;padding:12px;border-top:2px solid #0f2d52;margin-top:4px}
      .print-bar{position:fixed;top:0;left:0;right:0;background:#0f2d52;color:#fff;padding:12px 24px;display:flex;align-items:center;gap:16px;font-family:Arial,sans-serif;font-size:13px;box-shadow:0 2px 8px rgba(0,0,0,0.18);z-index:999}
      .print-bar button{background:#fff;color:#0f2d52;border:none;border-radius:7px;padding:8px 20px;font-size:14px;font-weight:700;cursor:pointer;font-family:Arial,sans-serif}
      .print-bar button:hover{background:#e0eaf5}
      .print-bar .hint{font-size:12px;opacity:.8}
      @media print{.print-bar{display:none}body{margin:20px}}
    </style>
    </head><body>
    <div class="print-bar">
      <button onclick="window.print()">🖨️ Imprimir / Guardar como PDF</button>
      <span class="hint">No diálogo, escolha <b>Destino → Guardar como PDF</b></span>
    </div>
    <h1>Consultas Realizadas — ${escapeHtml(nomeClinica)}</h1>
    <div class="sub">${escapeHtml(labelPeriodo)} · Dr. João Morais · Para contabilista</div>
    <table>
      <thead><tr>
        <th>Data</th><th>Nome</th><th>NIF</th><th>SNS</th><th>Morada</th><th>Seguro / Apólice</th><th style="text-align:right;">Valor</th>
      </tr></thead>
      <tbody>${linhasHtml}</tbody>
    </table>
    <div class="total">Total: ${total.toLocaleString("pt-PT",{style:"currency",currency:"EUR"})}</div>
    </body></html>`;

  const w = window.open("", "_blank");
  if (w) w.document.write(html);
}

/* ---- FD.5 — openPdfMensal ---- */
function openPdfMensal(registos, presencas, avencasOuEntidades, entidades, mes, ano) {
  const realizadas = registos.filter(r =>
    contaParaTotal(r.appt_status, r.financial_status) &&
    (r.entidades_financeiras?.tipo || "") !== "avenca"
  );
  const faltas     = registos.filter(r => String(r.appt_status||"").toLowerCase() === "no_show");
  const dispensas  = registos.filter(r => r.financial_status === "honorarios_dispensados");
  const avencas    = Array.isArray(avencasOuEntidades) && avencasOuEntidades.length > 0 && avencasOuEntidades[0]?.tipo
    ? avencasOuEntidades.filter(e => e.tipo === "avenca")
    : avencasOuEntidades;
  const totalReal  = realizadas.reduce((s,r) => s + Number(r.valor||0), 0);
  const totalAv    = avencas.reduce((s,e) => s + Number(e.avenca_valor||0), 0);
  const totalPres  = presencas.reduce((s,p) => s + Number(p.valor_calculado||0), 0);

  const linhasReal = realizadas.map(r => {
    const pat = r.patients||{};
    const ent = r.entidades_financeiras||{};
    return `<tr>
      <td>${r.data ? new Date(r.data+"T00:00:00").toLocaleDateString("pt-PT") : "—"}</td>
      <td>${escapeHtml(ent.nome||"—")}</td>
      <td>${escapeHtml(r.tipo_acto||"—")}</td>
      <td>${escapeHtml(pat.full_name||"—")}</td>
      <td style="text-align:right;">${Number(r.valor||0).toLocaleString("pt-PT",{style:"currency",currency:"EUR"})}</td>
    </tr>`;
  }).join("");

  const linhasPres = presencas.map(p => {
    const ent = (entidades||[]).find(e => e.id === p.entidade_id)||{};
    const dI  = new Date(p.data_inicio+"T00:00:00").toLocaleDateString("pt-PT");
    const dF  = p.data_inicio !== p.data_fim ? " → "+new Date(p.data_fim+"T00:00:00").toLocaleDateString("pt-PT") : "";
    return `<tr>
      <td>${dI}${dF}</td>
      <td>${escapeHtml(ent.nome||"—")}</td>
      <td>${escapeHtml(p.descricao||"—")}</td>
      <td>${p.num_dias} dia(s)</td>
      <td style="text-align:right;">${Number(p.valor_calculado||0).toLocaleString("pt-PT",{style:"currency",currency:"EUR"})}</td>
    </tr>`;
  }).join("");

  const html = `<!doctype html><html><head><meta charset="utf-8">
    <title>Rendimentos — ${mesLabel(ano, mes)}</title>
    <style>
      body{font-family:Arial,sans-serif;font-size:13px;color:#0f172a;margin:40px;margin-top:90px}
      h1{font-size:18px;font-weight:900;color:#0f2d52;margin-bottom:4px}
      .sub{font-size:12px;color:#64748b;margin-bottom:24px}
      h2{font-size:14px;font-weight:700;color:#0f2d52;margin:20px 0 8px}
      table{width:100%;border-collapse:collapse;margin-bottom:16px}
      th{font-size:11px;font-weight:700;color:#94a3b8;text-transform:uppercase;letter-spacing:.05em;padding:7px 10px;border-bottom:2px solid #0f2d52;text-align:left}
      td{padding:7px 10px;border-bottom:0.5px solid #e2e8f0;font-size:12px}
      .total{text-align:right;font-weight:900;font-size:14px;color:#0f2d52;padding:10px;border-top:2px solid #0f2d52;margin-top:4px}
      .avenca-row{display:flex;justify-content:space-between;padding:6px 0;border-bottom:0.5px solid #e2e8f0;font-size:12px}
      .sumario{background:#f8fafc;border-radius:8px;padding:14px;margin-top:16px}
      .sum-row{display:flex;justify-content:space-between;padding:5px 0;font-size:13px}
      .sum-total{font-weight:900;font-size:15px;color:#0f2d52;border-top:1px solid #e2e8f0;margin-top:4px;padding-top:8px}
      .print-bar{position:fixed;top:0;left:0;right:0;background:#0f2d52;color:#fff;padding:12px 24px;display:flex;align-items:center;gap:16px;font-family:Arial,sans-serif;font-size:13px;box-shadow:0 2px 8px rgba(0,0,0,0.18);z-index:999;}
      .print-bar button{background:#fff;color:#0f2d52;border:none;border-radius:7px;padding:8px 20px;font-size:14px;font-weight:700;cursor:pointer;font-family:Arial,sans-serif;}
      .print-bar button:hover{background:#e0eaf5}
      .print-bar .hint{font-size:12px;opacity:.8}
      @media print{.print-bar{display:none}body{margin:20px}}
    </style>
    </head><body>
    <div class="print-bar">
      <button onclick="window.print()">🖨️ Imprimir / Guardar como PDF</button>
      <span class="hint">No diálogo de impressão, escolha <b>Destino → Guardar como PDF</b></span>
    </div>
    <h1>Rendimentos — Dr. João Morais</h1>
    <div class="sub">${mesLabel(ano, mes)}</div>

    ${avencas.length > 0 ? `
    <h2>Avenças mensais</h2>
    ${avencas.map(e => `<div class="avenca-row"><span>${escapeHtml(e.nome)}</span><span style="font-weight:700;">${Number(e.avenca_valor||0).toLocaleString("pt-PT",{style:"currency",currency:"EUR"})}</span></div>`).join("")}
    <div class="total">Total avenças: ${totalAv.toLocaleString("pt-PT",{style:"currency",currency:"EUR"})}</div>
    ` : ""}

    ${realizadas.length > 0 ? `
    <h2>Consultas e procedimentos realizados</h2>
    <table>
      <thead><tr><th>Data</th><th>Clínica</th><th>Tipo</th><th>Doente</th><th style="text-align:right;">Valor</th></tr></thead>
      <tbody>${linhasReal}</tbody>
    </table>
    <div class="total">Subtotal consultas: ${totalReal.toLocaleString("pt-PT",{style:"currency",currency:"EUR"})}</div>
    ` : ""}

    ${presencas.length > 0 ? `
    <h2>Presenças (FPF / UC)</h2>
    <table>
      <thead><tr><th>Data</th><th>Entidade</th><th>Descrição</th><th>Dias</th><th style="text-align:right;">Valor</th></tr></thead>
      <tbody>${linhasPres}</tbody>
    </table>
    <div class="total">Subtotal presenças: ${totalPres.toLocaleString("pt-PT",{style:"currency",currency:"EUR"})}</div>
    ` : ""}

    ${faltas.length > 0 ? `
    <h2>Faltas (sem valor)</h2>
    <table>
      <thead><tr><th>Data</th><th>Clínica</th><th>Tipo</th><th>Doente</th><th>Estado</th></tr></thead>
      <tbody>${faltas.map(r => `<tr>
        <td>${r.data ? new Date(r.data+"T00:00:00").toLocaleDateString("pt-PT") : "—"}</td>
        <td>${escapeHtml((r.entidades_financeiras||{}).nome||"—")}</td>
        <td>${escapeHtml(r.tipo_acto||"—")}</td>
        <td>${escapeHtml((r.patients||{}).full_name||"—")}</td>
        <td>Faltou</td>
      </tr>`).join("")}</tbody>
    </table>
    ` : ""}

    <div class="sumario">
      <div class="sum-row"><span>Avenças</span><span>${totalAv.toLocaleString("pt-PT",{style:"currency",currency:"EUR"})}</span></div>
      <div class="sum-row"><span>Consultas realizadas (${realizadas.length})</span><span>${totalReal.toLocaleString("pt-PT",{style:"currency",currency:"EUR"})}</span></div>
      <div class="sum-row"><span>Presenças</span><span>${totalPres.toLocaleString("pt-PT",{style:"currency",currency:"EUR"})}</span></div>
      <div class="sum-row sum-total"><span>TOTAL ESPERADO</span><span>${(totalAv+totalReal+totalPres).toLocaleString("pt-PT",{style:"currency",currency:"EUR"})}</span></div>
    </div>
    </body></html>`;

  const w = window.open("", "_blank");
  if (w) w.document.write(html);
}


/* ==== Fecho do mês ==== */
function _pad2(n) { return String(n).padStart(2,"0"); }

function _openFechoMesModal(defMes, defAno, defClinicId) {
  const MESES = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];
  const clinicas = G.clinics || [];
  const clinicOpts = `<option value="">Todas as clínicas</option>` + clinicas.map(c =>
    `<option value="${escapeHtml(c.id)}"${c.id===defClinicId?" selected":""}>${escapeHtml(c.name||c.slug||c.id)}</option>`
  ).join("");
  const mesOpts = MESES.map((m,i)=>`<option value="${i+1}"${i+1===defMes?" selected":""}>${m}</option>`).join("");
  const now = new Date();
  const anoOpts = [now.getFullYear()-1,now.getFullYear(),now.getFullYear()+1].map(y=>`<option value="${y}"${y===defAno?" selected":""}>${y}</option>`).join("");

  // Criar overlay próprio
  let ov = document.getElementById("finFechoOverlay");
  if (!ov) {
    ov = document.createElement("div");
    ov.id = "finFechoOverlay";
    ov.style.cssText = "position:fixed;inset:0;background:rgba(15,45,82,0.35);display:flex;align-items:center;justify-content:center;z-index:2000;padding:16px;";
    document.body.appendChild(ov);
  }
  ov.innerHTML = `
    <div style="background:#fff;border-radius:14px;border:1px solid #e2e8f0;box-shadow:0 4px 24px rgba(15,45,82,0.12);width:min(860px,96vw);max-height:92vh;overflow-y:auto;padding:1.25rem;">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px;">
        <div style="font-size:17px;font-weight:700;color:#0f2d52;">Fecho do mês</div>
        <button id="finFechoClose" style="border:none;background:none;font-size:20px;color:#94a3b8;cursor:pointer;line-height:1;">×</button>
      </div>
      <div style="display:flex;gap:8px;margin-bottom:16px;flex-wrap:wrap;align-items:center;">
        <select id="finFMes" style="padding:6px 10px;border:0.5px solid #e2e8f0;border-radius:8px;font-size:12px;font-family:inherit;">${mesOpts}</select>
        <select id="finFAno" style="padding:6px 10px;border:0.5px solid #e2e8f0;border-radius:8px;font-size:12px;font-family:inherit;">${anoOpts}</select>
        <select id="finFClinica" style="padding:6px 10px;border:0.5px solid #e2e8f0;border-radius:8px;font-size:12px;font-family:inherit;min-width:150px;">${clinicOpts}</select>
      </div>
      <div id="finFechoBody" style="font-size:12px;color:#94a3b8;text-align:center;padding:2rem 0;">A carregar…</div>
    </div>`;

  ov.style.display = "flex";
  document.getElementById("finFechoClose")?.addEventListener("click", () => { ov.style.display = "none"; });
  ov.addEventListener("click", e => { if (e.target === ov) ov.style.display = "none"; });

  const _load = () => _gaFechoLoadFin(
    parseInt(document.getElementById("finFMes")?.value),
    parseInt(document.getElementById("finFAno")?.value),
    document.getElementById("finFClinica")?.value || null
  );
  document.getElementById("finFMes")?.addEventListener("change", _load);
  document.getElementById("finFAno")?.addEventListener("change", _load);
  document.getElementById("finFClinica")?.addEventListener("change", _load);
  _load();
}

async function _gaFechoLoadFin(mes, ano, clinicId) {
  const body = document.getElementById("finFechoBody");
  if (!body) return;
  body.innerHTML = `<div style="text-align:center;padding:1.5rem;color:#94a3b8;">A carregar…</div>`;
  const ESTADOS = { scheduled:"Marcado", arrived:"Chegou", done:"Realizada", no_show:"Falta", honorarios_dispensados:"Dispensado", cancelled:"Cancelado" };
  const ESTADO_COLORS = {
    scheduled:              { bg:"#dbeafe", color:"#1e40af" },
    arrived:                { bg:"#fef3c7", color:"#92400e" },
    done:                   { bg:"#d1fae5", color:"#065f46" },
    no_show:                { bg:"#fee2e2", color:"#991b1b" },
    honorarios_dispensados: { bg:"#ede9fe", color:"#4c1d95" },
    cancelled:              { bg:"#f1f5f9", color:"#64748b" },
  };
  try {
    const lastDay = new Date(ano, mes, 0).getDate();
    const tzOff = (() => {
      const off = new Intl.DateTimeFormat("pt-PT",{timeZone:"Europe/Lisbon",timeZoneName:"shortOffset"})
        .formatToParts(new Date(`${ano}-${_pad2(mes)}-01T12:00:00Z`)).find(p=>p.type==="timeZoneName").value;
      return off.replace("GMT","") || "+00:00";
    })();
    let q = window.sb.from("appointments")
      .select("id, start_at, status, mode, procedure_type, patient_id, clinic_id")
      .gte("start_at", `${ano}-${_pad2(mes)}-01T00:00:00${tzOff}`)
      .lte("start_at", `${ano}-${_pad2(mes)}-${_pad2(lastDay)}T23:59:59${tzOff}`)
      .not("mode","in",'("slot","bloqueio")')
      .order("start_at", { ascending: true });
    if (clinicId) q = q.eq("clinic_id", clinicId);
    const { data, error } = await q;
    if (error) throw error;
    const appts = data || [];

    const patientIds = [...new Set(appts.map(a=>a.patient_id).filter(Boolean))];
    let patientsById = {};
    if (patientIds.length) {
      const { data: pts } = await window.sb.from("patients").select("id, full_name").in("id", patientIds);
      (pts||[]).forEach(p => { patientsById[p.id] = p; });
    }

    const realizadas  = appts.filter(a=>a.status==="done").length;
    const faltas      = appts.filter(a=>a.status==="no_show").length;
    const dispensadas = appts.filter(a=>a.status==="honorarios_dispensados").length;
    const pendentes   = appts.filter(a=>["scheduled","arrived"].includes(a.status)).length;
    const MESES = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];

    const rowsHtml = appts.map(a => {
      const dt   = new Date(a.start_at);
      const data = dt.toLocaleDateString("pt-PT",{timeZone:"Europe/Lisbon",day:"2-digit",month:"2-digit"});
      const hora = dt.toLocaleString("pt-PT",{timeZone:"Europe/Lisbon",hour:"2-digit",minute:"2-digit"});
      const nome = escapeHtml(patientsById[a.patient_id]?.full_name || "—");
      const cName = escapeHtml((G.clinics||[]).find(c=>c.id===a.clinic_id)?.name || "—");
      const ec   = ESTADO_COLORS[a.status] || ESTADO_COLORS.scheduled;
      const selOpts = Object.entries(ESTADOS).map(([v,l])=>`<option value="${v}"${a.status===v?" selected":""}>${l}</option>`).join("");
      return `<tr style="border-bottom:0.5px solid #f1f5f9;">
        <td style="padding:5px 8px;font-size:11px;color:#64748b;white-space:nowrap;">${data}</td>
        <td style="padding:5px 8px;font-size:11px;color:#475569;">${hora}</td>
        <td style="padding:5px 8px;font-size:12px;font-weight:500;color:#0f172a;">${nome}</td>
        <td style="padding:5px 8px;font-size:11px;color:#64748b;max-width:130px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(a.procedure_type||"—")}</td>
        <td style="padding:5px 8px;font-size:11px;color:#64748b;">${cName}</td>
        <td style="padding:5px 8px;">
          <select class="finFSel" data-id="${a.id}" style="font-size:11px;padding:2px 6px;border-radius:6px;border:0.5px solid #e2e8f0;background:${ec.bg};color:${ec.color};cursor:pointer;font-family:inherit;">${selOpts}</select>
        </td>
      </tr>`;
    }).join("");

    body.innerHTML = `
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:14px;">
        <div style="background:#d1fae5;border-radius:10px;padding:10px;text-align:center;">
          <div style="font-size:26px;font-weight:700;color:#065f46;">${realizadas}</div>
          <div style="font-size:10px;color:#065f46;font-weight:600;text-transform:uppercase;letter-spacing:.05em;">Realizadas</div>
        </div>
        <div style="background:#fee2e2;border-radius:10px;padding:10px;text-align:center;">
          <div style="font-size:26px;font-weight:700;color:#991b1b;">${faltas}</div>
          <div style="font-size:10px;color:#991b1b;font-weight:600;text-transform:uppercase;letter-spacing:.05em;">Faltas</div>
        </div>
        <div style="background:#ede9fe;border-radius:10px;padding:10px;text-align:center;">
          <div style="font-size:26px;font-weight:700;color:#4c1d95;">${dispensadas}</div>
          <div style="font-size:10px;color:#4c1d95;font-weight:600;text-transform:uppercase;letter-spacing:.05em;">Dispensados</div>
        </div>
        <div style="background:#fef3c7;border-radius:10px;padding:10px;text-align:center;">
          <div style="font-size:26px;font-weight:700;color:#92400e;">${pendentes}</div>
          <div style="font-size:10px;color:#92400e;font-weight:600;text-transform:uppercase;letter-spacing:.05em;">Por Confirmar</div>
        </div>
      </div>
      ${pendentes > 0
        ? `<div style="padding:8px 12px;background:#fef3c7;border:0.5px solid #fcd34d;border-radius:8px;font-size:12px;color:#92400e;margin-bottom:12px;">⚠ ${pendentes} consulta(s) ainda sem estado final em ${MESES[mes-1]} ${ano}.</div>`
        : `<div style="padding:8px 12px;background:#d1fae5;border:0.5px solid #6ee7b7;border-radius:8px;font-size:12px;color:#065f46;margin-bottom:12px;">✓ Todas as consultas de ${MESES[mes-1]} ${ano} têm estado confirmado.</div>`}
      <div style="max-height:380px;overflow-y:auto;border:0.5px solid #e2e8f0;border-radius:8px;">
        <table style="width:100%;border-collapse:collapse;">
          <thead style="background:#f8fafc;position:sticky;top:0;z-index:2;">
            <tr>${["Data","Hora","Doente","Tipo","Clínica","Estado"].map(h=>`<th style="padding:6px 8px;font-size:10px;font-weight:600;color:#94a3b8;text-align:left;text-transform:uppercase;white-space:nowrap;">${h}</th>`).join("")}</tr>
          </thead>
          <tbody>${rowsHtml||`<tr><td colspan="6" style="padding:24px;text-align:center;color:#94a3b8;">Sem consultas neste período.</td></tr>`}</tbody>
        </table>
      </div>`;

    body.querySelectorAll(".finFSel").forEach(sel => {
      sel.addEventListener("change", async () => {
        const id  = sel.getAttribute("data-id");
        const val = sel.value;
        const ec  = ESTADO_COLORS[val] || ESTADO_COLORS.scheduled;
        sel.style.background = ec.bg; sel.style.color = ec.color;
        try {
          const { error } = await window.sb.from("appointments").update({ status: val }).eq("id", id);
          if (error) throw error;
          if (typeof window.__gc_onApptSaved === "function") window.__gc_onApptSaved();
          _gaFechoLoadFin(mes, ano, clinicId);
        } catch(e) { alert("Erro: " + (e.message||e)); }
      });
    });
  } catch(e) {
    if (body) body.innerHTML = `<div style="color:#b00020;padding:12px;">Erro: ${e.message||e}</div>`;
  }
}

/* ---- FC.6 — renderRendimentos (porteiro Clássico/V2) ---- */
let __gcVistaFecho = "classico"; // "classico" | "v2"

export async function renderRendimentos() {
  const content = document.querySelector(".gc-content");
  if (!content) return;

  const barId = "gcFechoToggleBar";
  let bar = document.getElementById(barId);
  if (!bar) {
    bar = document.createElement("div");
    bar.id = barId;
  }
  const btn = (v, txt) => {
    const activo = __gcVistaFecho === v;
    return `<button class="gc-btn-sm gcFechoTab" data-vista="${v}"
      style="${activo
        ? 'background:#0f2d52;color:#fff;border-color:#0f2d52;'
        : 'background:#fff;color:#0f2d52;border-color:#cbd5e1;'}">${txt}</button>`;
  };
  bar.innerHTML = `
    <div style="display:flex;gap:8px;align-items:center;margin-bottom:16px;">
      <span style="font-size:11px;color:#94a3b8;text-transform:uppercase;letter-spacing:.05em;margin-right:4px;">Vista</span>
      ${btn("classico", "Clássico")}
      ${btn("v2", "Fecho v2 (agenda)")}
    </div>`;

  if (__gcVistaFecho === "v2") {
    await renderFechoV2();
  } else {
    await renderFinancas();
  }

  const c2 = document.querySelector(".gc-content");
  if (c2 && bar) c2.insertBefore(bar, c2.firstChild);

  bar.querySelectorAll(".gcFechoTab").forEach(b => {
    b.addEventListener("click", () => {
      __gcVistaFecho = b.dataset.vista;
      renderRendimentos();
    });
  });
}


/* ==== FE — Boot ==== */

/* ---- FE.1 — initFinancas ---- */
export function initFinancas() {
  // o shell passa a abrir o porteiro (Clássico/V2);
  // mantemos o alias antigo a apontar p/ ele por compatibilidade
  window.__gc_renderFinancas = renderFinancas;
}

initFinancas();

// Leitura reutilizada pela Agenda. Não altera o funcionamento dos ecrãs de Finanças.
export async function loadFinanceForAgenda({ day, clinicId, monthly = false, start = day, end = day }) {
  const year=Number(day.slice(0,4)),month=Number(day.slice(5,7));
  const [entities,records]=await Promise.all([loadEntidades(),loadRegistos(monthly?{ano:year,mes:month,allPages:true}:{dataIni:start,dataFim:end,allPages:true})]);
  const selected=entities.filter(x=>!clinicId||x.clinic_id===clinicId);
  const prices=Object.fromEntries(await Promise.all([...new Set(selected.map(x=>x.clinic_id).filter(Boolean))].map(async id=>[id,buildClinicPricesByProc(await loadClinicPrices(id))])));
  const allowed=new Map(selected.map(x=>[x.id,x]));
  return {entities:selected,records:records.filter(r=>allowed.has(r.entidade_id)).map(r=>{
    const ent=allowed.get(r.entidade_id),counts=contaParaTotal(r.appt_status,r.financial_status),value=resolveFaturado(r,ent,prices[ent.clinic_id]);
    const expected = r.web_preco_pendente
      ? resolveFaturado({...r,web_preco_pendente:false},ent,prices[ent.clinic_id]).valor : value.valor;
    return {...r,agendaClinicId:ent.clinic_id,agendaEntityName:ent.nome,agendaCounts:counts,agendaBilled:counts?value.valor:0,agendaExpectedBilled:counts?expected:0,agendaFee:counts?(r.valor==null?null:Number(r.valor)):0,agendaSource:value.origem};
  })};
}
export function printFinanceForAgenda(records,clinicName,period) {
  if (records.some(r => r.agendaCounts && (!r.patients || r.agendaBilled == null))) {
    alert('Existem dados de faturação por confirmar. O PDF não foi gerado.');
    return;
  }
  // Mesmo PDF administrativo, com os valores resolvidos pela mesma origem.
  openPdfContabilista(records.map(r=>({...r,valor_faturado:r.agendaBilled})),clinicName,period,{usarValorFaturado:true});
}
