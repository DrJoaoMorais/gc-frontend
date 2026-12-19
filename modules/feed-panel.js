import { canLeaveClinicalPanel } from './mobile.js?v=20261110-clinico';
import { G } from './state.js';
import { canAccessExercise } from './exercicio/permissoes.js';

/* ========================================================
   FEED-PANEL.JS — Painel iframe isolado do feed do doente
   --------------------------------------------------------
   Passo 2/6 — painel isolado, sem ligação à agenda.
   Chamada apenas manual (consola / botão temporário) por agora.
   ======================================================== */


function allowCareNavigation() {
  return canLeaveClinicalPanel();
}

function selectPanelNavigation(view) {
  G.currentView = view;
  document.querySelectorAll('[data-nav]').forEach(button => {
    const active = button.dataset.nav === view;
    button.classList.toggle('active', active);
    if (active) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
}

export async function openAcompanhamentoList({restoreAnalysis=false}={}) {
  if (!allowCareNavigation()) return false;
  if (typeof window.__gc_renderCurrentView !== 'function') return false;
  const view = canAccessExercise() ? 'exercicio-clinico' : 'doentes';
  G._exerciseLaunch = null;
  G._careReturnContext = restoreAnalysis ? G._careEditorReturn || null : null;
  G._careEditorReturn = null;
  selectPanelNavigation(view);
  await window.__gc_renderCurrentView();
  document.getElementById('gcExerciseHome')?.scrollIntoView({block:'start'});
  return true;
}

const FEED_DOENTE_URL = "/modules/consulta/v2/consulta-completa/feed-doente.html";

/* ---- openFeedPanel ----
   Cria (ou reaproveita) um iframe no espaço de conteúdo do shell
   e carrega feed-doente.html para o doente/clínica indicados.
   Sem sandbox — o feed precisa de aceder a window.parent/Supabase normalmente. */
export function openFeedPanel(patientId, sessionClinicId, options = {}) {
  if (!allowCareNavigation()) return null;
  const content = document.querySelector(".gc-content");
  if (!content) return null;

  let iframe = document.getElementById("gcFeedPanelIframe");
  if (!iframe) {
    iframe = document.createElement("iframe");
    iframe.id = "gcFeedPanelIframe";
    iframe.style.width  = "100%";
    iframe.style.height = "100%";
    iframe.style.border = "none";
    iframe.style.display = "block";
    content.innerHTML = "";
    content.appendChild(iframe);
  }

  const params = new URLSearchParams();
  if (patientId)       params.set("patientId", patientId);
  if (sessionClinicId) params.set("sessionClinicId", sessionClinicId);

  G._careEditorReturn = null;
  if (options.fromCare) selectPanelNavigation("doentes");
  content.scrollTop = 0;
  document.querySelectorAll('.gc-mobile-nav button').forEach(button => {
    const active = button.dataset.nav === 'doentes';
    button.classList.toggle('active', active);
    if (active) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
  iframe.title = 'Processo clínico do doente';
  iframe.src = `${FEED_DOENTE_URL}?${params.toString()}`;
  return iframe;
}

const ACOMPANHAMENTO_URL = "/modules/acompanhamento-clinico.html?v=20261219-percurso-clinico";

/* ---- openAcompanhamentoPanel ----
   Mesmo iframe/mecanismo do openFeedPanel, mas reabre directamente a área de
   Acompanhamento do doente — usado para o botão "voltar" a partir de um fluxo
   de prescrição lançado por lá (ex: Patologias/Protocolos), já que entrar
   nesse fluxo troca G.currentView e destrói o iframe original do feed. */
export function openAcompanhamentoPanel(patientId, clinicId, options = {}) {
  if (!patientId || !clinicId || !allowCareNavigation()) return null;
  const content = document.querySelector(".gc-content");
  if (!content) return null;

  let iframe = document.getElementById("gcFeedPanelIframe");
  if (!iframe) {
    iframe = document.createElement("iframe");
    iframe.id = "gcFeedPanelIframe";
    iframe.style.width  = "100%";
    iframe.style.height = "100%";
    iframe.style.border = "none";
    iframe.style.display = "block";
    content.innerHTML = "";
    content.appendChild(iframe);
  }

  const params = new URLSearchParams();
  if (patientId) params.set("patientId", patientId);
  if (clinicId)  params.set("clinicId", clinicId);

  if (['blank', 'pathology', 'coifa', 'bankart', 'tsa', 'rsa', 'previous', 'catalog', 'calendar', 'activity', 'question', 'diary', 'med', 'access', 'share'].includes(options.mode)) params.set('mode', options.mode);
  // Bind the return context to the exact patient/clinic opened, never to a different episode.
  const back=options.returnTo;
  G._careEditorReturn=back&&back.patientId===patientId&&back.clinicId===clinicId&&back.episodeKey?{...back}:null;
  if(G._careEditorReturn)params.set('return','analysis');
  selectPanelNavigation(canAccessExercise() ? 'exercicio-clinico' : 'doentes');
  content.scrollTop = 0;
  iframe.src = `${ACOMPANHAMENTO_URL}&${params.toString()}`;
  return iframe;
}
