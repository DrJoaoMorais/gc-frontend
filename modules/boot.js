import { refreshGlobalAdmin, resetGlobalAdmin, hasVerifiedGlobalAdmin, hasManagementUI } from "./global-admin-session.mjs?v=20261220-global-admin";
import { loadMessages } from './agenda-messages.js?v=20261220-global-admin';
import { renderReception } from './home-reception.js?v=20261220-global-admin';
import { mountMinhasMarcacoes } from './minhas-marcacoes.js?v=20261119-minhas-marcacoes';
import { canAccessExercise } from './exercicio/permissoes.js';
import { loadExerciseHome } from './exercicio/followup-home.js?v=20261219-percurso-clinico';
import { normalizeClinicIds } from './clinic-picker.js';
import { wireAgendaWorkspace } from './agenda-workspace.js?v=20261220-global-admin';
/**
 * boot.js — Passo 7
 * BLOCO 11B: Boot principal da aplicação
 *   — boot()           — entry point chamado pelo DOMContentLoaded
 *   — renderCurrentView — wiring de botões + refresh agenda
 *
 * Extraído de app.js bloco 11B
 */

import { G }                              from "./state.js";
import { fetchMyRole, fetchVisibleClinics } from "./auth.js?v=20261220-global-admin";
import { fetchProcedureTypes, loadAppointmentsForRange } from "./db.js?v=20261220-global-admin";
import {
  renderAppShell,
  hydrateShellHeader
}                                          from "./shell.js?v=20261220-global-admin";
import {
  clinicalHome,
  setHomeDashboardPedidosOnline,
  setHomeDashboardAlertStats,
  renderHomeDashboardAlerts,
  renderHomeClinicSelect,
  wireHomeAlertFilterBar,
  wirePedidosOnlineToggle,
  renderHomePedidosOnlineList,
  setHomeAcompanhamentoUnificadoStats,
  wireHomeAcompanhamentoUnificado,
  renderHomeAcompanhamentoUnificado,
}                                          from "./home-dashboard.js?v=20261220-global-admin";
import {
  setAgendaSubtitleForSelectedDay,
  refreshAgenda,
  renderClinicsSelect
}                                          from "./agenda.js?v=20261220-global-admin";
import { openApptModal }                   from "./agenda.js?v=20261220-global-admin";
import { openNewPatientMainModal }         from "./novo-doente.js?v=20261220-global-admin";
import { openClinicalDiary }               from "./diario-clinico.js";
import { wireQuickPatientSearch }                      from "./pesquisa.js?v=20261220-global-admin";
import { openCalendarOverlay, openWeekView }           from "./agenda.js?v=20261220-global-admin";
import { wireLogout, ensureAAL2, __gcForceSessionLock, __gcIsAuthError, __gcSessionLockActive } from "./session.js";
import { beginNeurologicalDraftSession, endNeurologicalDraftSession } from "./neurological-drafts.js";
import { fmtDateISO, isoLocalDayRangeFromISODate } from "./helpers.js";
import { renderDoentePanorama } from "./doente-admin.js";
import { renderFinancas }                  from "./financas.js?v=20261220-global-admin";
import { renderScopedFinancas }            from "./financas-profissional.js?v=20261205-f3";
import { renderGestao }                    from "./gestao.js?v=20261205-f3";
import { initGestaoAgenda }               from "./gestaoagenda.js?v=20261220-global-admin";

// Import dinâmico e versionado (não estático): evita que o browser/CDN sirva
// uma cópia antiga de prescricao.js depois de um deploy — mesmo problema que
// já resolvemos para o CSS, aqui aplicado ao próprio módulo JS.
const PRESCRICAO_JS_VERSION = '20261213-entorse';

/* Estado próprio do Home (scope de clínica) — independente de G.activeClinicId.
   Só é seedado a partir de G.activeClinicId uma vez, na primeira vez que a
   vista Home é aberta na sessão; depois disso é controlado só pelo seletor
   do Home. Nunca escrito automaticamente de volta em G.activeClinicId — só
   é copiado para lá no momento explícito de abrir a Agenda. */
let homeClinicIds = null;
let homeClinicRevision = 0;
const homeSelectedClinicIds = () => normalizeClinicIds(G.clinics, homeClinicIds);
let homeClinicIdInitialized = false;

/* Filtro da barra de alertas do Home — filtra só em memória as listas já
   carregadas por loadHomeAlerts(); nunca dispara uma query nova. */
let homeAlertFilter = "all";
let homePendingAlertsSorted = [];
let homeResolvedTodayAlerts = [];
let homeStoredPendingAlerts = [];
let homeResolvedTodayCount = 0;

/* Uma linha por doente, agregando questionários e planos ativos. */
let homeAcompItems = [];

/* ====================================================================
   BLOCO 11B — Boot principal
   ==================================================================== */

/**
 * boot
 * Ponto de entrada da aplicação.
 * Chamado via document.addEventListener("DOMContentLoaded", boot).
 */
export async function boot() {
  try {
    if (!window.sb?.auth?.getSession) {
      console.error("Supabase client não encontrado (window.sb). Confirma app.html.");
      document.body.textContent = "Erro: Supabase client não encontrado (window.sb).";
      return;
    }

    const { data, error } = await window.sb.auth.getSession();
    if (error) throw error;

    const session = data?.session;
    if (!session?.user) {
      window.location.replace("/index.html");
      return;
    }

    G.sessionUser = session.user;
    resetGlobalAdmin(G);
    let capabilityReady = false, capabilityInFlight = false, capabilityQueued = false;
    let lastConfirmedGlobal = false, capabilityUncertain = false;
    const syncGlobalCapability = async () => {
      if (!capabilityReady || __gcSessionLockActive || !G.sessionUser?.id) return;
      if (capabilityInFlight) { capabilityQueued = true; return; }
      capabilityInFlight = true;
      const uid = G.sessionUser.id;
      const previous = lastConfirmedGlobal;
      try {
        const current = await refreshGlobalAdmin(G, window.sb);
        if (__gcSessionLockActive || G.sessionUser?.id !== uid) return;
        // Transport failure is not proof of revocation. New privileged controls fail
        // closed; do not destroy unsaved clinical work because of a network hiccup.
        if (G.globalAdminCapability?.verified !== true) {
          capabilityUncertain ||= previous;
          const toggle = document.getElementById("awAllProviders");
          if (toggle) { toggle.setAttribute("aria-pressed","false"); toggle.textContent="As minhas consultas"; toggle.disabled=true; }
          return;
        }
        const recovered = capabilityUncertain;
        capabilityUncertain = false;
        lastConfirmedGlobal = current;
        if (previous === current && !recovered) return;
        const toggle = document.getElementById("awAllProviders");
        if (toggle) toggle.disabled = !current;
        try {
          G.clinics = await fetchVisibleClinics();
        } catch (_) {
          // A revoked capability cannot leave virtual clinic entries or cached records on screen.
          const physical = new Set(window.__GC_MY_CLINIC_IDS__ || []);
          G.clinics = (G.clinics || []).filter(c => physical.has(c.id));
        }
        if (__gcSessionLockActive || G.sessionUser?.id !== uid) return;
        G.clinicsById = Object.fromEntries(G.clinics.map(c => [c.id,c]));
        if (!G.clinicsById[G.activeClinicId]) G.activeClinicId = null;
        if (!current) {
          G.globalAgendaViewAll = false;
          G.patientsById = {};
          G.patientQuick = {lastResults: [], selected: null};
          G.agenda = {rows: [], timeColUsed: "start_at"};
          G.agendaClinicIds = (G.agendaClinicIds || []).filter(id => G.clinicsById[id]);
          G.currentView = G.role === "administrativo" ? "gestaoagenda" : "agenda";
          await renderCurrentView();
        } else {
          // Do not discard unfinished clinical work on a newly granted capability.
          // The next normal navigation renders the additional options.
          hydrateShellHeader();
        }
      } catch (error) {
        console.warn("[GC] Falha ao atualizar capacidade global:", error?.message || error);
      } finally {
        capabilityInFlight = false;
        if (capabilityQueued) { capabilityQueued = false; setTimeout(syncGlobalCapability, 0); }
      }
    };
    const scheduleGlobalCapabilityCheck = () => {
      if (capabilityReady) setTimeout(syncGlobalCapability, 0);
    };

    /* Limpar subscrição anterior */
    try { G.authStateSubscription?.unsubscribe?.(); } catch {}

    /* Ouvir mudanças de auth state */
    const { data: authStateData } = window.sb.auth.onAuthStateChange(async (event, nextSession) => {
      if (__gcSessionLockActive) return;

      const ev      = String(event || "").toUpperCase();
      const hasUser = !!(nextSession?.user);

      if (!hasUser || ev === "SIGNED_OUT" || ev === "USER_DELETED" || ev === "TOKEN_EXPIRED") {
        resetGlobalAdmin(G);
        await __gcForceSessionLock("Sessão terminada. Volte a iniciar sessão para continuar.");
        return;
      }

      if (["TOKEN_REFRESHED","SIGNED_IN","INITIAL_SESSION","USER_UPDATED"].includes(ev)) {
        if (G.sessionUser?.id !== nextSession.user.id) {
          endNeurologicalDraftSession();
          resetGlobalAdmin(G);
          setTimeout(() => __gcForceSessionLock("A conta mudou. Volte a iniciar sessão."), 0);
          return;
        }
        G.sessionUser = nextSession.user;
        if (ev === "TOKEN_REFRESHED" || ev === "USER_UPDATED") scheduleGlobalCapabilityCheck();
      }
    });

    G.authStateSubscription = authStateData?.subscription || null;

    /* Check periódico de sessão — a cada 5 min verifica se o token ainda é válido */
    const SESSION_CHECK_INTERVAL = 5 * 60 * 1000;
    const sessionCheckTimer = setInterval(async () => {
      if (__gcSessionLockActive) { clearInterval(sessionCheckTimer); return; }
      try {
        const { data, error } = await window.sb.auth.getSession();
        if (error || !data?.session) {
          clearInterval(sessionCheckTimer);
          resetGlobalAdmin(G);
          await __gcForceSessionLock("Sessão expirada. Volte a iniciar sessão para continuar.");
          return;
        }
        if (data.session.user?.id !== G.sessionUser?.id) {
          resetGlobalAdmin(G);
          await __gcForceSessionLock("A conta mudou. Volte a iniciar sessão.");
          return;
        }
        scheduleGlobalCapabilityCheck();
      } catch (_) {
        clearInterval(sessionCheckTimer);
        await __gcForceSessionLock("Sessão expirada. Volte a iniciar sessão para continuar.");
      }
    }, SESSION_CHECK_INTERVAL);

    /* MFA gate */
    await ensureAAL2();
    if (__gcSessionLockActive) return;
    beginNeurologicalDraftSession(G.sessionUser.id);
    window.addEventListener("pageshow", (event) => {
      if (event.persisted) window.location.reload();
    });

    /* Role */
    try {
      G.role = await fetchMyRole(G.sessionUser.id);
      lastConfirmedGlobal = await refreshGlobalAdmin(G, window.sb);
    } catch (e) {
      if (__gcIsAuthError(e)) {
        await __gcForceSessionLock("Sessão expirada durante a validação do utilizador.");
        return;
      }
      G.role = null;
    }

    /* Clínicas */
    try {
      G.clinics = await fetchVisibleClinics();
    } catch (e) {
      if (__gcIsAuthError(e)) {
        await __gcForceSessionLock("Sessão expirada durante o carregamento das clínicas.");
        return;
      }
      G.clinics = [];
    }

    G.clinicsById = {};
    for (const c of G.clinics) G.clinicsById[c.id] = c;

    /* Tipos de procedimento */
    try {
      G.procedureTypes = await fetchProcedureTypes();
    } catch (e) {
      G.procedureTypes = [];
    }

    if (G.role === "administrativo" && G.currentView === "agenda") {
      G.currentView = "gestaoagenda";
    }
    await renderCurrentView();
    capabilityReady = true;

  // Verificar pendentes em background — sem bloquear o arranque
  (async () => {
    try {
      const hoje = new Date().toISOString().slice(0, 10);
      const { data, error } = await window.sb.rpc("gc_agenda_pending_finance_status",{p_clinic_ids:null,p_before:hoje,p_limit:0});
      if(error)throw error;
      const c = data?.count ?? 0;
      if (c > 0) {
        // Badge no ícone de Rendimentos
        const btnFin = document.querySelector('[data-nav="financas"]');
        if (btnFin) {
          const badge = document.createElement("span");
          badge.id = "gcPendentesBadge";
          Object.assign(badge.style, {
            position: "absolute", top: "6px", right: "6px",
            background: "#e02424", color: "#fff",
            fontSize: "10px", fontWeight: "700",
            width: "16px", height: "16px",
            borderRadius: "50%", display: "flex",
            alignItems: "center", justifyContent: "center",
            lineHeight: "1", pointerEvents: "none"
          });
          badge.textContent = c > 9 ? "9+" : String(c);
          btnFin.style.position = "relative";
          btnFin.appendChild(badge);
        }
      }
    } catch (e) {
      console.warn("checkPendentes badge:", e);
    }
  })();

  } catch (e) {
    if (__gcIsAuthError(e)) {
      await __gcForceSessionLock("Sessão expirada ou inválida. Volte a iniciar sessão.");
      return;
    }
    console.error("Boot falhou:", e);
    document.body.textContent = "Erro ao iniciar a app. Abre a consola para detalhe.";
  }
}

/* ====================================================================
   renderCurrentView — wiring completo da view atual
   ==================================================================== */

async function renderCurrentView() {
  renderAppShell();
  hydrateShellHeader();

  /* Sempre re-wirar logout após qualquer render */
  await wireLogout();

  const view = String(G.currentView || "agenda").toLowerCase();

  /* Vista Início */
  if (view === "home") {
    if (document.getElementById("rxContent") && G.agendaClinicIds?.length) {
      homeClinicIds = normalizeClinicIds(G.clinics,G.agendaClinicIds);
      homeClinicIdInitialized = true;
    }
    if (!homeClinicIdInitialized) {
      homeClinicIdInitialized = true;
      homeClinicIds = (G.activeClinicId && (G.clinics || []).some((c) => c.id === G.activeClinicId))
        ? [G.activeClinicId]
        : null;
    }

    const refreshHome = () => {
      homeClinicRevision++;
      followupOwnedAlertIds = new Set();
      const ids = homeSelectedClinicIds();
      const reception = !!document.getElementById("rxContent");
      const go = () => {
        if (!reception) G.selectedDayISO = fmtDateISO(new Date());
        openHomeAgendaForClinic(ids.length === 1 ? ids[0] : null);
      };
      document.getElementById("dayAgenda").onclick = go;
      const clinical = document.getElementById("dayClinical");
      if (clinical) clinical.onclick = openClinicalWorkspace;
      const jobs = [reception ? renderReception(ids,openHomeAgendaForClinic,{book:openApptModal,create:openNewPatientMainModal}) : loadHomeConsultasHoje(), loadMessages(ids), loadHomePedidosOnlinePendentes()];
      if (clinicalHome()) jobs.push(loadHomeAlerts(), loadHomeAcompanhamentoAtivo());
      return Promise.all(jobs);
    };
    renderHomeClinicSelect(G.clinics, homeSelectedClinicIds(), (ids) => {
      homeClinicIds = ids;
      document.getElementById("gcHomeQuestionarioDrawer")?.remove();
      document.getElementById("gcHomePedidosExpand").hidden = true;
      document.getElementById("gcHomePedidosCard").setAttribute("aria-expanded","false");
      document.getElementById("gcHomeStatPedidosOnline").textContent = "—";
      if (clinicalHome()) {
        document.getElementById("dayAlerts").open = false;
        document.getElementById("gcHomeAlertsList").textContent = "";
        document.getElementById("gcHomeAcompUnificadoTotal").textContent = "—";
        homeAcompItems = [];
        setHomeDashboardAlertStats(null);
      }
      refreshHome();
    });

    wireHomeAlertFilterBar(homeAlertFilter, (newFilter) => {
      homeAlertFilter = newFilter || "all";
      applyHomeAlertFilter();
    });

    wirePedidosOnlineToggle(() => {
      loadHomePedidosOnlineList();
    });
    wireHomeAcompanhamentoUnificado(() => renderHomeAcompanhamentoUnificado(homeAcompItems, { onOpenFollowup: openHomeFollowup, onStopFollowup: stopHomeFollowup }));

    await refreshHome();
    return;
  }

  if (view === "exercicio-clinico") {
    const initialContext=G._careReturnContext||null; G._careReturnContext=null;
    await loadExerciseHome({clinics:G.clinics,clinicIds:(G.clinics||[]).map(c=>c.id),onOpen:openHomeFollowup,initialContext});
    return;
  }

  /* Vista Doentes — wirar pesquisa */
  if (view === "doentes") {
    renderClinicsSelect(G.clinics);
    const patientClinic = document.getElementById('selClinic');
    if (!G.activeClinicId && G.clinics?.length === 1) patientClinic.value = G.clinics[0].id;
    patientClinic?.addEventListener('change', () => {
      G.activeClinicId = patientClinic.value || null;
      const input = document.getElementById('pQuickQuery');
      input.value = '';
      input.dispatchEvent(new Event('input'));
      const results = document.getElementById('pQuickResults');
      results.innerHTML = '';
      results.style.display = 'none';
    });
    await wireQuickPatientSearch();
    const btnNewPatDt = document.getElementById("btnNewPatientMain");
    if (btnNewPatDt) {
      btnNewPatDt.addEventListener("click", () => {
        const s = document.getElementById("selClinic");
        openNewPatientMainModal({ clinicId: s?.value || null });
      });
    }
    return;
  }

  /* Vista Panorama do Doente */
  if (view === "doente-panorama") {
    if (G._panoramaPatientId) {
      await window.__gc_renderDoentePanorama(G._panoramaPatientId);
    }
    return;
  }

  /* Vista Financas */
  if (view === "financas") {
    if (hasManagementUI(G)) await renderFinancas();
    else await renderScopedFinancas();
    return;
  }

  /* Vista Gestão */
  if (view === "management") {
    if (!hasManagementUI(G)) { G.currentView = "agenda"; return renderCurrentView(); }
    await renderGestao();
    return;
  }

  /* Vista Gestão de Agenda */
  if (view === "gestaoagenda") {
    initGestaoAgenda();
    return;
  }

  /* Vista Prescrição de Exercício */
  if (view === "exercicio") {
    const { initPrescricao } = await import(`./exercicio/prescricao/prescricao.js?v=${PRESCRICAO_JS_VERSION}`);
    const launch = G._exerciseLaunch || null;
    G._exerciseLaunch = null;
    await initPrescricao(launch || {});
    return;
  }

  /* Vista Acompanhamento individual de Exercício */
  if (view === "exercicio-acompanhamento") {
    const { initAcompanhamentoExercicio } = await import("./exercicio/acompanhamento/acompanhamento.js");
    await initAcompanhamentoExercicio({
      patientId: G._exerciseFollowupPatientId || null,
      prescriptionId: G._exerciseFollowupPrescriptionId || null,
      onBack: () => {
        G.currentView = "home";
        renderCurrentView();
      },
    });
    return;
  }

  /* Se não é a view de agenda, termina aqui */
  if (view !== "agenda") return;

  /* ---- View de Agenda ---- */
  wireAgendaWorkspace(refreshAgenda, setAgendaSubtitleForSelectedDay);
  mountMinhasMarcacoes(document.querySelector("#gcAgendaWorkspace .aw-central"), G);
  renderClinicsSelect(G.clinics);
  setAgendaSubtitleForSelectedDay();
  await wireQuickPatientSearch();

  /* Selector de clínica → refresh */
  const sel = document.getElementById("selClinic");
  if (sel) sel.addEventListener("change", refreshAgenda);

  /* Botão refresh */
  const btnRefresh = document.getElementById("btnRefreshAgenda");
  if (btnRefresh) btnRefresh.addEventListener("click", refreshAgenda);

  /* Nova marcação */
  const btnNew = document.getElementById("btnNewAppt");
  if (btnNew) {
    btnNew.addEventListener("click", () => openApptModal({ mode: "new", row: null }));
  }

  /* Novo doente */
  const btnNewPatientMain = document.getElementById("btnNewPatientMain");
  if (btnNewPatientMain) {
    btnNewPatientMain.addEventListener("click", () => {
      const s        = document.getElementById("selClinic");
      const clinicId = s?.value || null;
      openNewPatientMainModal({ clinicId });
    });
  }

  /* Calendário overlay */
  const btnCal = document.getElementById("btnCal");
  if (btnCal) btnCal.addEventListener("click", openCalendarOverlay);

  /* Vista semanal */
  const btnWeek = document.getElementById("btnWeek");
  if (btnWeek) {
    btnWeek.addEventListener("click", () => {
      G.weekStartISO = null; /* recalcula a partir do dia seleccionado */
      openWeekView();
    });
  }

  /* Hoje */
  const btnToday = document.getElementById("btnToday");
  if (btnToday) {
    btnToday.addEventListener("click", async () => {
      G.selectedDayISO = fmtDateISO(new Date());
      setAgendaSubtitleForSelectedDay();
      await refreshAgenda();
    });
  }

  /* Dia anterior */
  const btnPrevDay = document.getElementById("btnPrevDay");
  if (btnPrevDay) {
    btnPrevDay.addEventListener("click", async () => {
      const d = new Date((G.selectedDayISO || fmtDateISO(new Date())) + "T00:00:00");
      d.setDate(d.getDate() - 1);
      G.selectedDayISO = fmtDateISO(d);
      setAgendaSubtitleForSelectedDay();
      await refreshAgenda();
    });
  }

  /* Próximo dia */
  const btnNextDay = document.getElementById("btnNextDay");
  if (btnNextDay) {
    btnNextDay.addEventListener("click", async () => {
      const d = new Date((G.selectedDayISO || fmtDateISO(new Date())) + "T00:00:00");
      d.setDate(d.getDate() + 1);
      G.selectedDayISO = fmtDateISO(d);
      setAgendaSubtitleForSelectedDay();
      await refreshAgenda();
    });
  }

  /* Permissões */
  const podeAgendar = ["super_admin","admin","medico","administrativo","fisioterapeuta"];
  if (btnNew && G.role && !hasVerifiedGlobalAdmin(G) && !podeAgendar.includes(String(G.role).toLowerCase())) {
    btnNew.disabled = true;
    btnNew.title    = "Sem permissão para criar marcações.";
  }
  const podeCriarDoente = ["super_admin","admin","medico","administrativo","fisioterapeuta"];
  if (btnNewPatientMain && G.role && !hasVerifiedGlobalAdmin(G) && !podeCriarDoente.includes(String(G.role).toLowerCase())) {
    btnNewPatientMain.disabled = true;
    btnNewPatientMain.title    = "Sem permissão para criar doentes.";
  }

  await refreshAgenda();
}

/* ====================================================================
   loadHomeConsultasHoje — mesma fonte/scope de clínica da Agenda,
   restrito ao dia de hoje e excluindo bloqueios.
   ==================================================================== */
async function loadHomeConsultasHoje() {
  const revision = homeClinicRevision;
  const next = document.getElementById("dayNext");
  const admin = document.getElementById("dayAdmin");
  const ids = homeSelectedClinicIds();
  const counts = Array.from({length:4},(_,i)=>document.getElementById("dayCount"+i));
  counts.forEach(el=>el.textContent="—");
  next.textContent = "A carregar…";
  if (admin) admin.textContent = "A verificar dados administrativos…";
  try {
    const range = isoLocalDayRangeFromISODate(fmtDateISO(new Date()));
    if (!range || !ids.length) throw new Error();
    const {data,timeColUsed} = await loadAppointmentsForRange({
      clinicId:ids.length===1 ? ids[0] : null, startISO:range.startISO,endISO:range.endISO
    });
    if (revision !== homeClinicRevision) return;
    const rows = data.filter(r=>ids.includes(String(r.clinic_id)) && r.mode!=="bloqueio" && r.status!=="no_show");
    const waiting = rows.filter(r=>r.status==="arrived");
    const scheduled = rows.filter(r=>!r.status || r.status==="scheduled");
    const done = rows.filter(r=>["done","confirmed","honorarios_dispensados"].includes(r.status));
    [rows,done,waiting,scheduled].forEach((list,i)=>counts[i].textContent=list.length);
    const target = (!admin && waiting[0]) || scheduled.find(r=>new Date(r[timeColUsed])>=new Date()) || scheduled[0];
    const patients = [...new Set((admin ? rows : [target]).map(r=>r?.patient_id).filter(Boolean))];
    const {data:people,error} = patients.length ? await window.sb.from("patients")
      .select(admin ? "id,full_name,nif,email,phone" : "id,full_name").in("id",patients) : {data:[]};
    if (revision !== homeClinicRevision) return;
    if (error) throw error;
    next.textContent = admin ? "Sem chegadas previstas" : "Sem consultas por iniciar";
    if (target) {
      const time = new Date(target[timeColUsed]);
      const name = people.find(p=>p.id===target.patient_id)?.full_name || "Marcação";
      const label = document.createElement("small");
      label.textContent = target.status==="arrived" ? "Na sala de espera" : time<new Date() ? "Marcação por verificar" : admin ? "Próxima chegada prevista" : "Próxima consulta";
      const heading = document.createElement("b");
      heading.textContent = time.toLocaleTimeString("pt-PT",{hour:"2-digit",minute:"2-digit"})+" · "+name;
      next.replaceChildren(label,heading);
      if (ids.length>1) next.append(document.createElement("br"),G.clinicsById?.[target.clinic_id]?.name || "");
    }
    if (admin) {
      admin.textContent = "";
      const missing = people.filter(p=>!p.nif || !p.phone || !p.email);
      const details = document.createElement("details");
      const summary = document.createElement("summary");
      summary.textContent = "Dados incompletos · "+missing.length;
      details.append(summary);
      for (const p of missing) {
        const line = document.createElement("small");
        line.textContent = p.full_name+" · "+[!p.nif&&"NIF",!p.phone&&"Telefone",!p.email&&"Email"].filter(Boolean).join(", ");
        details.append(line);
      }
      admin.append(details);
      if (patients.length!==people.length) admin.append("Algumas fichas não puderam ser verificadas.");
    }
  } catch {
    if (revision !== homeClinicRevision) return;
    next.textContent = "Não foi possível consultar a próxima marcação.";
    if (admin) admin.textContent = "Dados administrativos indisponíveis";
  }
}

/* openHomeAgendaForClinic — copia o scope escolhido no Home para
   G.activeClinicId só no momento explícito de navegar, e abre a Agenda
   pelo mecanismo já existente (renderClinicsSelect/refreshAgenda lêem
   G.activeClinicId). Nunca sincronizado fora deste clique. */
function openHomeAgendaForClinic(clinicId) {
  G.activeClinicId = clinicId || null;
  G.agendaClinicIds = clinicId ? [String(clinicId)] : homeSelectedClinicIds();
  G.currentView = "agenda";
  if (typeof window.__gc_renderCurrentView === "function") {
    window.__gc_renderCurrentView();
  }
}

/* ====================================================================
   loadHomePedidosOnlinePendentes — mesma tabela/filtro/scope de clínica
   que a Agenda usa em loadAndRenderPendentes (agenda.js), mas sem a
   parte de UI (não depende de #pendentesSection).
   ==================================================================== */
async function loadHomePedidosOnlinePendentes() {
  const revision = homeClinicRevision;
  try {
    let q = window.sb
      .from("patient_uploads")
      .select("id", { count: "exact", head: true })
      .eq("status", "pendente");
    q = q.in("clinic_id", homeSelectedClinicIds());

    const { count, error } = await q;
    if (revision !== homeClinicRevision) return;
    if (error) throw error;
    setHomeDashboardPedidosOnline(count ?? 0);
  } catch (e) {
    if (revision !== homeClinicRevision) return;
    console.warn("Home: falha ao carregar pedidos online pendentes:", e);
    setHomeDashboardPedidosOnline(null);
  }
}

/* ====================================================================
   loadHomePedidosOnlineList — lista real dos pedidos pendentes, só
   carregada quando o cartão "Pedidos online" é expandido (não corre no
   Promise.all inicial). Mesma tabela/filtro/scope de clínica que
   loadHomePedidosOnlinePendentes() e que loadAndRenderPendentes()
   (agenda.js) — mesmas colunas relevantes, sem a parte de UI/estado
   dessa função (que é privada e depende de #pendentesSection).
   ==================================================================== */
async function loadHomePedidosOnlineList() {
  const revision = homeClinicRevision;
  try {
    let q = window.sb
      .from("patient_uploads")
      .select("id, created_at, tipo, clinic_id, atleta_nome")
      .eq("status", "pendente")
      .order("created_at", { ascending: true });
    q = q.in("clinic_id", homeSelectedClinicIds());

    const { data, error } = await q;
    if (revision !== homeClinicRevision) return;
    if (error) throw error;
    renderHomePedidosOnlineList(data || [], { onOpenAgenda: openHomeAgendaForClinic });
  } catch (e) {
    if (revision !== homeClinicRevision) return;
    console.warn("Home: falha ao carregar lista de pedidos online:", e);
    renderHomePedidosOnlineList(null, { onOpenAgenda: openHomeAgendaForClinic });
  }
}

function homeQuestionarioQuery(status, { countOnly = false } = {}) {
  let q = window.sb.from("intake_tokens")
    .select(countOnly ? "id" : "id, patient_id, clinic_id, questionnaire_type, status, created_at, expires_at, rgpd_accepted_at, completed_at, patients(id, full_name)", countOnly ? { count: "exact", head: true } : undefined)
    .eq("status", status);
  q = q.in("clinic_id", homeSelectedClinicIds());
  if (status !== "completed") q = q.gt("expires_at", new Date().toISOString());
  return q;
}

function openHomeQuestionario(row) {
  if (!row?.patient_id) return;
  if (row.kind === "review" && row.target_url) {
    window.open(row.target_url, "_blank", "noopener");
    return;
  }
  const params = new URLSearchParams({ patientId: row.patient_id, sessionClinicId: row.clinic_id || "" });
  window.open(`/modules/consulta/v2/consulta-completa/feed-doente.html?${params.toString()}`, "_blank", "noopener");
}

async function resolveHomeQuestionario(row) {
  if (!row?.id) return;
  try {
    const userRes = await window.sb.auth.getUser();
    const userId = userRes?.data?.user?.id || null;
    const { error } = await window.sb.from("alerts")
      .update({ resolved_at: new Date().toISOString(), resolved_by: userId })
      .eq("id", row.id)
      .eq("source", "questionnaire");
    if (error) throw error;
    await Promise.all([loadHomeAcompanhamentoAtivo(), loadHomeAlerts()]);
    renderHomeAcompanhamentoUnificado(homeAcompItems, { onOpenFollowup: openHomeFollowup, onStopFollowup: stopHomeFollowup });
  } catch (e) {
    console.warn("Home: falha ao marcar questionário como analisado:", e);
  }
}

/* Uma linha por doente. A inclusão é uma união: questionário relevante OU
   plano ativo. Assim, um doente não desaparece por ter apenas uma vertente. */
async function loadHomeAcompanhamentoAtivo() {
  const revision = homeClinicRevision;
  const agora = new Date();
  const TRES_DIAS_MS = 3 * 24 * 60 * 60 * 1000;
  const clinicIds = homeSelectedClinicIds();

  if (!clinicIds.length) {
    setHomeAcompanhamentoUnificadoStats({ total: 0, diarios: 0, questionarios: 0, planos: 0 });
    homeAcompItems = [];
    return;
  }

  try {
    const reviewQuery = window.sb.from("alerts")
      .select("id, patient_id, clinic_id, created_at, target_url, metadata, patients(id, full_name)")
      .eq("source", "questionnaire")
      .eq("event_type", "questionnaire_completed")
      .is("resolved_at", null)
      .in("clinic_id", clinicIds)
      .order("created_at", { ascending: true })
      .limit(500);
    const [prescriptionsResult, sentResult, progressResult, reviewResult, diaryResult] = await Promise.all([
      window.sb
      .from("wo_prescriptions")
      .select("id, patient_id, clinic_id, expires_at")
      .eq("status", "active")
      .gt("expires_at", agora.toISOString())
      .in("clinic_id", clinicIds)
      .limit(500),
      homeQuestionarioQuery("pending_rgpd").in("clinic_id", clinicIds).order("created_at", { ascending: true }).limit(500),
      homeQuestionarioQuery("in_progress").in("clinic_id", clinicIds).order("created_at", { ascending: true }).limit(500),
      reviewQuery,
      window.sb.from("patient_diary_tokens")
        .select("id, token, patient_id, clinic_id, created_at, expires_at, duration_days, med_nome")
        .eq("status", "active")
        .gt("expires_at", agora.toISOString())
        .in("clinic_id", clinicIds)
        .order("created_at", { ascending: false })
        .limit(500),
    ]);
    if (revision !== homeClinicRevision) return;
    [prescriptionsResult, sentResult, progressResult, reviewResult, diaryResult].forEach((result) => { if (result.error) throw result.error; });

    const rows = prescriptionsResult.data || [];
    const prescriptionIds = rows.map((row) => row.id);
    const patientByPrescription = new Map(rows.map((row) => [row.id, row.patient_id]));
    const endingRows = rows.filter((row) => {
      const remaining = new Date(row.expires_at).getTime() - agora.getTime();
      return remaining > 0 && remaining < TRES_DIAS_MS;
    });

    let readinessResult = { data: [], error: null };
    let logsResult = { data: [], error: null };
    if (prescriptionIds.length) {
      [readinessResult, logsResult] = await Promise.all([
        window.sb
        .from("wo_session_readiness")
        .select("prescription_id, patient_id, answered_at")
        .in("prescription_id", prescriptionIds)
        .eq("has_symptoms", true)
        .limit(1000),
        window.sb
        .from("wo_session_logs")
        .select("prescription_id, session_id, logged_at, rpe, sets, note")
        .in("prescription_id", prescriptionIds)
        .order("logged_at", { ascending: false })
        .limit(2000),
      ]);
    }
    if (readinessResult.error) throw readinessResult.error;
    if (logsResult.error) throw logsResult.error;

    const latestLogByPrescription = new Map();
    (logsResult.data || []).forEach((log) => {
      if (!latestLogByPrescription.has(log.prescription_id)) {
        latestLogByPrescription.set(log.prescription_id, log);
      }
    });

    /* Motivos reais de "Precisa de ação", por prescription_id (nunca por
       patient_id — um sinal de uma prescrição nunca deve aparecer
       associado a outra prescrição do mesmo doente). Mesmos 4 critérios
       já usados para os contadores acima, sem alterar nenhum. */
    const HOME_ACOMP_REASON_ORDER = ["Sintomas/dor", "Nota após treino", "Treino alterado/não realizado", "RPE elevado"];
    const reasonsByPrescription = new Map();
    const addReason = (prescriptionId, reason) => {
      if (!prescriptionId) return;
      if (!reasonsByPrescription.has(prescriptionId)) reasonsByPrescription.set(prescriptionId, new Set());
      reasonsByPrescription.get(prescriptionId).add(reason);
    };

    (readinessResult.data || []).forEach((row) => {
      addReason(row.prescription_id, "Sintomas/dor");
    });

    latestLogByPrescription.forEach((log, prescriptionId) => {
      const sets = Array.isArray(log.sets) ? log.sets : [];
      const altered = sets.some((entry) => entry?.status && entry.status !== "as_prescribed");
      const hasNote = Boolean(String(log.note || "").trim());
      const highRpe = Number(log.rpe || 0) >= 8;
      if (hasNote) addReason(prescriptionId, "Nota após treino");
      if (altered) addReason(prescriptionId, "Treino alterado/não realizado");
      if (highRpe) addReason(prescriptionId, "RPE elevado");
    });

    const byPatient = new Map();
    const ensure = (patientId, clinicId, name = null) => {
      if (!patientId || !clinicId) return null;
      const itemKey = `${patientId}:${clinicId}`;
      if (!byPatient.has(itemKey)) byPatient.set(itemKey, { itemKey, patientId, clinicId, patientName: name, diary: null, questionnaire: null, exercise: null });
      const item = byPatient.get(itemKey);
      if (!item.patientName && name) item.patientName = name;
      return item;
    };

    rows.forEach((row) => {
      const item = ensure(row.patient_id, row.clinic_id);
      if (!item) return;
      const reasons = reasonsByPrescription.get(row.id);
      const ending = endingRows.some((candidate) => candidate.id === row.id);
      const previous = item.exercise;
      const combinedReasons = new Set([...(previous?.reasons || []), ...HOME_ACOMP_REASON_ORDER.filter((reason) => reasons?.has(reason))]);
      item.exercise = {
        active: true,
        prescriptionId: reasons?.size ? row.id : (previous?.prescriptionId || row.id),
        needsAction: Boolean(previous?.needsAction || reasons?.size),
        reasons: HOME_ACOMP_REASON_ORDER.filter((reason) => combinedReasons.has(reason)),
        hasActivity: Boolean(previous?.hasActivity || latestLogByPrescription.has(row.id)),
        ending: Boolean(previous?.ending || ending),
        expiresAt: previous?.expiresAt && new Date(previous.expiresAt) < new Date(row.expires_at) ? previous.expiresAt : row.expires_at,
        signalAt: latestLogByPrescription.get(row.id)?.logged_at || (readinessResult.data || []).find((value) => value.prescription_id === row.id)?.answered_at || previous?.signalAt || row.expires_at,
      };
    });

    const applyQuestionnaire = (row, priority) => {
      const item = ensure(row.patient_id, row.clinic_id, row.patients?.full_name || null);
      if (!item || (item.questionnaire?.priority || 0) >= priority) return;
      item.questionnaire = { ...row, priority };
    };
    (sentResult.data || []).forEach((row) => applyQuestionnaire(row, 1));
    (progressResult.data || []).forEach((row) => applyQuestionnaire(row, 2));
    (reviewResult.data || []).forEach((row) => applyQuestionnaire({ ...row, kind: "review" }, 3));
    (diaryResult.data || []).forEach((row) => {
      const item = ensure(row.patient_id, row.clinic_id);
      if (!item || item.diary) return;
      const durationDays = Math.max(1, Number(row.duration_days) || 15);
      const day = Math.min(durationDays, Math.max(1, Math.floor((agora - new Date(row.created_at)) / 86400000) + 1));
      item.diary = { ...row, durationDays, day };
    });

    const patientIds = Array.from(new Set(Array.from(byPatient.values()).map((item) => item.patientId)));
    if (patientIds.length) {
      const { data: patientsData, error: patientsError } = await window.sb.from("patients").select("id, full_name").in("id", patientIds);
      if (patientsError) throw patientsError;
      const names = new Map((patientsData || []).map((patient) => [patient.id, patient.full_name]));
      byPatient.forEach((item) => { if (!item.patientName) item.patientName = names.get(item.patientId) || null; });
    }

    if (revision !== homeClinicRevision) return;
    homeAcompItems = Array.from(byPatient.values()).map((item) => ({
      ...item,
      canStopFollowup: true,
    })).sort((a, b) => {
      const priority = (item) => item.questionnaire?.kind === "review" ? 0 : item.exercise?.needsAction ? 1 : item.questionnaire ? 2 : item.exercise?.ending ? 3 : item.diary ? 4 : 5;
      return priority(a) - priority(b) || String(a.patientName || "").localeCompare(String(b.patientName || ""), "pt");
    });
    if (canAccessExercise()) homeAcompItems = homeAcompItems.filter(item => item.diary).map(item => ({...item, questionnaire:null, exercise:null}));
    setHomeAcompanhamentoUnificadoStats({
      total: homeAcompItems.length,
      diarios: homeAcompItems.filter((item) => item.diary).length,
      questionarios: homeAcompItems.filter((item) => item.questionnaire).length,
      planos: homeAcompItems.filter((item) => item.exercise?.active).length,
    });
    rebuildHomeAlerts();
  } catch (error) {
    if (revision !== homeClinicRevision) return;
    console.warn("Home: falha ao carregar acompanhamento ativo:", error);
    setHomeAcompanhamentoUnificadoStats(null);
    homeAcompItems = null;
  }
}

async function stopHomeFollowup(item) {
  if (!item?.patientId || !item?.clinicId) return;
  const name = item.patientName || "este doente";
  const confirmed = window.confirm(
    canAccessExercise()?`Terminar o diário de ${name}?\n\nA recolha de novas entradas termina. O histórico e as mensagens por rever ficam guardados.`:`Retirar ${name} do acompanhamento ativo?\n\nO Diário, o questionário e o plano deixam de funcionar. O doente e todo o histórico ficam guardados.`
  );
  if (!confirmed) return;

  const clinicIds = [item.clinicId];
  try {
    const operations = [];
    if (item.diary) {
      operations.push(window.sb.rpc("end_diary_episode", { p_patient_id: item.patientId, p_clinic_id: item.diary.clinic_id }));
    }
    if (item.questionnaire?.kind === "review") {
      const userRes = await window.sb.auth.getUser();
      operations.push(window.sb.from("alerts")
        .update({ resolved_at: new Date().toISOString(), resolved_by: userRes?.data?.user?.id || null })
        .eq("id", item.questionnaire.id));
    } else if (item.questionnaire && clinicIds.length) {
      operations.push(window.sb.from("intake_tokens")
        .update({ status: "expired" })
        .eq("patient_id", item.patientId)
        .in("clinic_id", clinicIds)
        .in("status", ["pending_rgpd", "in_progress"])
        .gt("expires_at", new Date().toISOString()));
    }
    if (item.exercise?.active && clinicIds.length) {
      operations.push(window.sb.from("wo_prescriptions")
        .update({ status: "revoked" })
        .eq("patient_id", item.patientId)
        .in("clinic_id", clinicIds)
        .eq("status", "active")
        .gt("expires_at", new Date().toISOString()));
    }
    const results = await Promise.all(operations);
    const failed = results.find((result) => result.error);
    if (failed) throw failed.error;
    await Promise.all([loadHomeAcompanhamentoAtivo(), loadHomeAlerts()]);
    renderHomeAcompanhamentoUnificado(homeAcompItems, { onOpenFollowup: openHomeFollowup, onStopFollowup: stopHomeFollowup });
  } catch (error) {
    console.warn("Home: falha ao retirar doente do acompanhamento:", error);
    window.alert("Não foi possível retirar o doente do acompanhamento. Atualize a página e tente novamente.");
  }
}

function openClinicalWorkspace() {
  G.currentView="exercicio-clinico";
  return renderCurrentView();
}

function openHomeFollowup(item) {
  if (!item?.patientId || !item?.clinicId) return;
  document.getElementById("gcHomeQuestionarioDrawer")?.remove();
  window.__gc_openAcompanhamentoPanel?.(item.patientId, item.clinicId,{mode:item.mode,returnTo:item.returnTo});
}

/* openHomeExerciseFollowup — clique numa linha da lista de acompanhamento
   ativo do Home. Nunca "primeiro doente": vem sempre do par exato
   {patientId, prescriptionId} da linha clicada. Mesmo mecanismo genérico
   já usado pelo router de renderCurrentView (view "exercicio-acompanhamento"). */
function openHomeExerciseFollowup(patientId, prescriptionId) {
  if (!patientId || !prescriptionId) return;
  G._exerciseFollowupPatientId = patientId;
  G._exerciseFollowupPrescriptionId = prescriptionId;
  G.currentView = "exercicio-acompanhamento";
  renderCurrentView();
}

/* ====================================================================
   loadHomeAlerts — tabela alerts (fonte central de alertas do GC; o
   Push é só um canal externo). "Lido" (seen_at) é distinto de
   "Resolvido" (resolved_at) — só resolved_at conta como tratado.
   severity/source usam exclusivamente os valores validados em
   create_alert() no Supabase: severity ∈ {urgent,attention,info},
   source ∈ {website,exercise,diary,questionnaire,consent,system}.
   ==================================================================== */
let followupOwnedAlertIds = new Set();
function setFollowupAlertOwnership(ids){followupOwnedAlertIds=new Set(ids);rebuildHomeAlerts();}
const HOME_ALERT_SEVERITY_ORDER = { urgent: 0, attention: 1, info: 2 };
const HOME_ALERT_SELECT_COLUMNS = "id, clinic_id, patient_id, source, event_type, severity, title, message, target_url, created_at, resolved_at";

function rebuildHomeAlerts() {
  const exerciseAlerts = (homeAcompItems || []).filter((item) => item.exercise?.needsAction).map((item) => ({
    id: `exercise-followup:${item.itemKey}`,
    clinic_id: item.clinicId,
    patient_id: item.patientId,
    source: "exercise",
    event_type: "exercise_followup_attention",
    severity: "attention",
    title: item.patientName || "Doente em acompanhamento",
    message: (item.exercise.reasons || []).join(" · ") || "O treino necessita de revisão.",
    target_url: null,
    created_at: item.exercise.signalAt || null,
    resolved_at: null,
    synthetic: true,
  }));
  const storedKeys = new Set(homeStoredPendingAlerts.map((alert) => `${alert.clinic_id}:${alert.patient_id}:${alert.source}`));
  const derived = exerciseAlerts.filter((alert) => !storedKeys.has(`${alert.clinic_id}:${alert.patient_id}:${alert.source}`));
  const rows = [...homeStoredPendingAlerts, ...derived].filter(a=>!followupOwnedAlertIds.has(a.id));
  setHomeDashboardAlertStats({
    urgent: rows.filter((alert) => alert.severity === "urgent").length,
    attention: rows.filter((alert) => alert.severity === "attention").length,
    info: rows.filter((alert) => alert.severity === "info").length,
    resolvedToday: homeResolvedTodayCount,
  });
  homePendingAlertsSorted = rows.slice().sort((a, b) => {
    const severityA = HOME_ALERT_SEVERITY_ORDER[a.severity] ?? 3;
    const severityB = HOME_ALERT_SEVERITY_ORDER[b.severity] ?? 3;
    if (severityA !== severityB) return severityA - severityB;
    return new Date(b.created_at || 0) - new Date(a.created_at || 0);
  });
  applyHomeAlertFilter();
}

async function loadHomeAlerts() {
  const revision = homeClinicRevision;
  try {
    let q = window.sb
      .from("alerts")
      .select(HOME_ALERT_SELECT_COLUMNS)
      .is("resolved_at", null)
      .order("created_at", { ascending: false });
    q = q.in("clinic_id", homeSelectedClinicIds());

    const { data: pending, error } = await q;
    if (revision !== homeClinicRevision) return;
    if (error) throw error;

    const rows = pending || [];

    /* Mesma leitura que antes só contava (head:true) — transformada em
       leitura das linhas para poder alimentar o filtro "Resolvidos" sem
       criar uma segunda query. */
    let resolvedRows = [];
    const r = isoLocalDayRangeFromISODate(fmtDateISO(new Date()));
    if (r) {
      let rq = window.sb
        .from("alerts")
        .select(HOME_ALERT_SELECT_COLUMNS)
        .gte("resolved_at", r.startISO)
        .lt("resolved_at", r.endISO)
        .order("resolved_at", { ascending: false });
      rq = rq.in("clinic_id", homeSelectedClinicIds());
      const { data: resolved, error: rErr } = await rq;
      if (rErr) throw rErr;
      resolvedRows = resolved || [];
    }

    if (revision !== homeClinicRevision) return;
    homeStoredPendingAlerts = rows;
    homeResolvedTodayCount = resolvedRows.length;
    homeResolvedTodayAlerts = resolvedRows;
    rebuildHomeAlerts();
  } catch (e) {
    if (revision !== homeClinicRevision) return;
    console.warn("Home: falha ao carregar alertas:", e);
    setHomeDashboardAlertStats(null);
    homeStoredPendingAlerts = [];
    homePendingAlertsSorted = [];
    homeResolvedTodayAlerts = [];
    renderHomeDashboardAlerts(null);
  }
}

/* applyHomeAlertFilter — filtra em memória (pendentes ou resolvidosHoje,
   já carregados por loadHomeAlerts) segundo homeAlertFilter; nunca faz
   query. No filtro "resolved", os itens já têm resolved_at preenchido —
   renderHomeDashboardAlerts omite o botão "Resolvido" nesses casos. */
function applyHomeAlertFilter() {
  const filtered = homeAlertFilter === "resolved"
    ? homeResolvedTodayAlerts
    : homeAlertFilter === "all"
      ? homePendingAlertsSorted
      : homePendingAlertsSorted.filter((a) => a.severity === homeAlertFilter);

  renderHomeDashboardAlerts(filtered, {
    onOpen: (url, _alertId, alert) => {
      if (alert?.synthetic && alert?.patient_id && alert?.clinic_id) {
        openHomeFollowup({ patientId: alert.patient_id, clinicId: alert.clinic_id });
      } else if (url) {
        window.open(url, "_blank", "noopener");
      }
    },
    onResolve: (alertId) => { resolveHomeAlert(alertId); },
  });
}

/* resolveHomeAlert — marca explicitamente como resolvido (resolved_at/
   resolved_by); nunca apaga o registo. Abrir (onOpen) nunca chama isto. */
async function resolveHomeAlert(alertId) {
  try {
    const userRes = await window.sb.auth.getUser();
    const userId  = userRes?.data?.user?.id || null;

    const { error } = await window.sb
      .from("alerts")
      .update({ resolved_at: new Date().toISOString(), resolved_by: userId })
      .eq("id", alertId);
    if (error) throw error;

    await loadHomeAlerts();
  } catch (e) {
    console.warn("Home: falha ao marcar alerta como resolvido:", e);
  }
}

/* Expor renderCurrentView globalmente para shell.js */
window.__gc_renderCurrentView = renderCurrentView;

window.addEventListener("message", (event) => {
  if (event.origin !== window.location.origin) return;
  if (event.data?.type === "gc_open_clinical_diary") {
    openClinicalDiary({
      patientId: event.data.patientId || null,
      clinicId: event.data.clinicId || null,
      patientName: event.data.patientName || "Doente",
    });
    return;
  }
  if (event.data?.type !== "gc_open_exercise_prescription") return;
  const patientId = event.data.patientId || null;
  if (!patientId) return;
  G._exerciseLaunch = {
    patientId,
    clinicId: event.data.clinicId || null,
    mode: event.data.mode || null,
    // Único emissor desta mensagem é acompanhamento-clinico.html — "voltar" no
    // fluxo de prescrição deve reabrir essa área, não a landing do módulo Exercício.
    returnToAcompanhamento: { patientId, clinicId: event.data.clinicId || null },
  };
  G.currentView = "exercicio";
  renderCurrentView();
});

