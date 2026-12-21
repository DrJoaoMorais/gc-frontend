import { PROGRAMA_LOMBALGIA, TITULO_LOMBALGIA, AQUECIMENTO, CIRCUITOS_LOMBALGIA, circuitoLombalgiaNoDia, exerciciosLombalgiaEmFalta, blocosLombalgia } from './lombalgia-desportista.mjs?v=20261212';
import { listarModelosForca, guardarModeloForca, aplicarModeloForca } from './forca-modelos.js?v=2026-11-08-modelos-ajustes';
import { prepararForca, itemForca, novoBlocoForca, cadenciaForca, erroForca, compilarForca, tempoForca, sessaoForcaGuardada } from './forca-blocos.js?v=2026-12-12-cadencia-lombalgia';
import { renderBlocosForca, renderItemsForca, wireBlocosForca, textoTempoForca, textoTempoExercicioForca } from './forca-editor.js?v=2026-12-12-cadencia-lombalgia';
import { BLOCOS_EXERCICIO, resolverBloco, exerciciosDaSessao, distribuicaoRegional } from './biblioteca-blocos.js?v=2026-11-05-semana-hoje';
import { PLANOS_CASA, configuracaoPlanoCasa, preverPlanoCasa, tempoPlanoCasa } from './planos-casa.js?v=2026-11-01-1';
import { PADROES_CASA, catalogoCasa, sugerirVariantesCasa, semanaCasa, proporProgramaCasa } from './programa-casa.js?v=2026-11-01-1';
import { organizarExercicio, pertenceFinalidade, doseInicialDoCatalogo, doseCatalogoDefinida as validarDoseCatalogo } from './catalogo-organizacao.js?v=2026-10-31-organizacao';
import { lerDisponibilidadeQuestionario, normalizarDisponibilidade, disponibilidadeInicial, capturarDisponibilidade, minutosDisponiveis } from './disponibilidade-treino.js?v=2026-11-05-ponto4';
import { construirDoseIndividual, doseProtocoloCompleta, pedirDosesIndividuais } from './dose-protocolo.js?v=2026-10-30-doses-genericas-1';
import { requireExerciseAccess } from '../permissoes.js';
import { abrirEditorProtocolo } from './protocolo-editor.js?v=2026-12-01-exercicios-fase';
import { renderRecomendacoesFase, recomendacoesParaSessao, orientacaoParaSessao, textoParaDoente, conteudoParaDoente } from './recomendacoes.js?v=2026-10-28-ciencia-1';
import { mountClinicPicker, normalizeClinicIds } from '../../clinic-picker.js';
/* =================================================================
   PRESCRICAO.JS — Prescrição de exercício físico (Vertente 1)
   -----------------------------------------------------------------
   Pesquisa/seleciona doente, constrói o plano semanal (sessões de
   ginásio ou modalidade — corrida, natação, etc., como sequência
   de tarefas), organizado por dia sugerido (Seg–Dom) + secção
   "sem dia atribuído". Edição de sessão num painel lateral.
   Grava snapshot em wo_prescriptions.data, gera token e mostra o
   link de acesso do doente (treino.joaomorais.pt/t/{token}).
   ================================================================= */

import { G } from '../../state.js';
import { disponibilidadeCircuito, proporComposicaoCircuito, tempoCircuitoGuardado, editarBlocosCircuito, assinaturaBlocoCircuito } from './circuito-tempo.js?v=2026-11-01-repeticoes-v2';
import { initCatalogo } from '../catalogo/catalogo.js';
import { fmtPaceEditavel, parsePaceParaSegundos } from '../shared/pace.js';
import { abrirZonasTreino } from '../shared/zonas-treino.js?v=2026-08-12-5';

const escAttr = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({
  '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
}[c]));
const escHtml = escAttr;

const TREINO_BASE_URL = 'https://treino.joaomorais.pt/t/';

// Sobe este número sempre que prescricao.css mudar de forma visível. Sem isto, o
// <link> é injectado sempre com o mesmo URL e o browser (ou o CDN) pode continuar a
// servir a folha de estilo antiga depois de um deploy — foi o que aconteceu a 9 ago
// 2026 com o ecrã de 2 modos: HTML novo, CSS velho, tudo sem estilo nenhum.
const PRESCRICAO_CSS_VERSION = '2026-12-19-pubalgia-ab';

const DIAS_SEMANA = [
  { value: 'seg', label: 'Seg', full: 'Segunda-feira' },
  { value: 'ter', label: 'Ter', full: 'Terça-feira' },
  { value: 'qua', label: 'Qua', full: 'Quarta-feira' },
  { value: 'qui', label: 'Qui', full: 'Quinta-feira' },
  { value: 'sex', label: 'Sex', full: 'Sexta-feira' },
  { value: 'sab', label: 'Sáb', full: 'Sábado' },
  { value: 'dom', label: 'Dom', full: 'Domingo' },
];

const RESTRICOES_PREDEFINIDAS = [
  'Sem impacto',
  'Sem carga axial',
  'Sem carga no membro superior direito',
  'Sem carga no membro superior esquerdo',
  'Sem carga no membro inferior direito',
  'Sem carga no membro inferior esquerdo',
  'Amplitude articular limitada',
  'Sem material de resistência',
];

/* ── Ícones — traço, currentColor, estilo do rail real (shell.js) ── */
const ICON_GINASIO = `<svg viewBox="0 0 20 20" fill="none"><rect x="1.5" y="7" width="3" height="6" rx="1" stroke="currentColor" stroke-width="1.6"/><rect x="15.5" y="7" width="3" height="6" rx="1" stroke="currentColor" stroke-width="1.6"/><path d="M4.5 10h11" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M6.5 8v4M13.5 8v4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`;
const ICON_CORRIDA = `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="13" cy="3.6" r="1.4" fill="currentColor" stroke="none"/><path d="M9 6.5l2.3 2 .7 3-2 4.5M11.3 8.5L8 9.7l-2 3.3M11.3 8.5l3 .8 2 2.7M6 18l2-3.3"/></svg>`;
const ICON_NATACAO = `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M2 8.5c1.4 1.6 4 2 5.5 0S11 6.9 12.5 8.5s4.1 1.6 5.5 0"/><path d="M2 13c1.4 1.6 4 2 5.5 0s3.5-1.6 5-0 4.1 1.6 5.5 0"/><path d="M6 6l2.2-3 3 1.4-1 2.3"/></svg>`;
const ICON_CICLISMO = `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="5" cy="14.5" r="3"/><circle cx="15" cy="14.5" r="3"/><path d="M5 14.5l3.5-7h4L15 14.5M8.5 7.5H7M11 4h2.5l1.5 3.5"/></svg>`;
const ICON_REMO = `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l9 9M9.5 5.5l-6 6M14.5 10.5l-6 6"/><path d="M13 3l4 4M14 12.5c1.8 1.6 2 3.3 1 4.5-1.2 1-2.9.8-4.5-1"/></svg>`;
const ICON_OUTRO = `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="10" r="7.2"/><path d="M10 6.3v3.7l2.4 1.4"/></svg>`;
// Cruz preenchida (não traçada) — testada com renderização real (cairosvg) fora do
// browser depois de o Morais reportar "nota-se mas não se vê": um traço fino de
// 1.6px sobre fundo claro é demasiado subtil para se ver com confiança num ecrã
// real; barras preenchidas + fundo/ícone a alto contraste resolvem isso de vez.
const ICON_MAIS = `<svg viewBox="0 0 20 20"><rect x="8.6" y="4.5" width="2.8" height="11" rx="1.2" fill="currentColor"/><rect x="4.5" y="8.6" width="11" height="2.8" rx="1.2" fill="currentColor"/></svg>`;
const ICON_PENCIL = `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12.5 3.5l4 4L6 18H2v-4L12.5 3.5z"/></svg>`;
const ICON_TRASH = `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h12M8 6V4.5A1.5 1.5 0 019.5 3h1A1.5 1.5 0 0112 4.5V6m-6.5 0L6 16.5A1.5 1.5 0 007.5 18h5a1.5 1.5 0 001.5-1.5L14.5 6"/></svg>`;
const ICON_CLOSE = `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M5 5l10 10M15 5L5 15"/></svg>`;
const ICON_FLAG = `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 17V3.8c2.6-1.2 4.6-1.2 7 0s4.4 1.2 5.6.5V11c-2.6 1.2-4.6 1.2-7 0s-4.4-1.2-5.6-.5"/></svg>`;
const ICON_CLOCK = `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="10" r="7.2"/><path d="M10 6v4l2.6 1.6"/></svg>`;
const ICON_RULER = `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 13l4-4 10 10-4 4-10-10z"/><path d="M8 9l1.5 1.5M10.5 6.5L12 8M13 4l1.5 1.5"/></svg>`;
const ICON_CAMINHADA = `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="11.5" cy="3.6" r="1.4" fill="currentColor" stroke="none"/><path d="M9 6l3 2-1 3 3 3M11 8l-3 1-2 4M8 11l-2.5 1.5"/></svg>`;
const ICON_CIRCUITO = `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8a6 6 0 0110-4.5M16 12a6 6 0 01-10 4.5"/><path d="M13 2l1.5 1.5L13 5M7 18l-1.5-1.5L7 15"/></svg>`;
const ICON_DIAMOND = `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M10 2.5l7.5 7.5-7.5 7.5-7.5-7.5z"/></svg>`;
// Menu de acções por sessão no calendário (⋮): Mover/Duplicar (9 ago 2026).
const ICON_DOTS = `<svg viewBox="0 0 20 20" fill="currentColor"><circle cx="10" cy="4" r="2.3"/><circle cx="10" cy="10" r="2.3"/><circle cx="10" cy="16" r="2.3"/></svg>`;
const ICON_MOVE = `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10h14M3 10l3.5-3.5M3 10l3.5 3.5M17 10l-3.5-3.5M17 10l-3.5 3.5"/></svg>`;
const ICON_COPY = `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><rect x="7" y="7" width="10" height="10" rx="2"/><path d="M13 7V5a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2"/></svg>`;
// Pega de arrastar da sessão no calendário — seis pontos em 2 colunas x 3 linhas,
// elemento à parte do menu ⋮ (redesenho do calendário, 9 ago 2026).
const ICON_GRIP = `<svg viewBox="0 0 20 20" fill="currentColor"><circle cx="7" cy="5" r="1.3"/><circle cx="13" cy="5" r="1.3"/><circle cx="7" cy="10" r="1.3"/><circle cx="13" cy="10" r="1.3"/><circle cx="7" cy="15" r="1.3"/><circle cx="13" cy="15" r="1.3"/></svg>`;

// kind por sessão: só 'list' (ginásio) está activo — 'card'/'walk'/'circuit' ficam para os Passos 4/5 (secção 5 do briefing).
const SESSAO_MODALIDADES = [
  { modality: 'Ginásio',   kind: 'list',    enabled: true },
  { modality: 'Corrida',   kind: 'card',    enabled: true },
  { modality: 'Ciclismo',  kind: 'card',    enabled: true },
  { modality: 'Natação',   kind: 'card',    enabled: true },
  { modality: 'Caminhada', kind: 'walk',    enabled: true },
  { modality: 'Outra atividade', kind: 'custom', enabled: false },
];
const LOCAIS_SESSAO = ['Ginásio', 'Casa', 'Clínica'];
// Chips de momento do dia — inclui as "rotinas curtas" (pós-almoço/pós-jantar) como
// valores do mesmo campo, em vez de um conceito à parte (9 ago 2026). Simplificação
// consciente: por agora são etiquetas fixas, não uma hora exacta (HH:MM) — fica para
// mais tarde se vier a fazer falta.
const MOMENTOS_SESSAO = [
  { value: 'manha', label: 'Manhã' },
  { value: 'almoco', label: 'Almoço' },
  { value: 'tarde', label: 'Tarde' },
  { value: 'noite', label: 'Noite' },
  { value: 'pos_almoco', label: 'Pós-almoço' },
  { value: 'pos_jantar', label: 'Pós-jantar' },
];
const TIPO_BLOCO_LABELS_PT = { continuous: 'Contínuo', series: 'Séries', closing: 'Fecho' };
const ZONAS = ['Z1', 'Z2', 'Z3', 'Z4', 'Z5', 'Z6', 'Z7'];
const ZONAS_NATACAO = ['A1', 'A2', 'A3', 'SP1', 'SP2', 'SP3'];
const CLOSING_MODES = [
  { value: 'rest', label: 'Descanso' },
  { value: 'cooldown', label: 'Arrefecimento' },
  { value: 'walk', label: 'Caminhada' },
  { value: 'easy', label: 'Fácil' },
];
// Cada modalidade mantém o seu sistema: corrida Z1-Z5, ciclismo Coggan Z1-Z7
// e natação A1/A2/A3/SP1/SP2/SP3.
function modalidadeTemZona(modality) {
  return modality === 'Corrida' || modality === 'Ciclismo' || modality === 'Natação';
}

const TIPO_META = {
  // O valor antigo "Ginásio" continua nos dados para não quebrar planos existentes.
  ginasio:   { label: 'Fortalecimento', icon: ICON_GINASIO, fg: '#7c3aed', bg: '#f3e8ff' },
  patologia: { label: 'Patologias/Protocolos', icon: '<span aria-hidden="true">🦵</span>', fg: '#b45309', bg: '#fff4d6' },
  corrida:   { label: 'Corrida',   icon: ICON_CORRIDA,   fg: '#c2410c', bg: '#ffedd5' },
  natacao:   { label: 'Natação',   icon: ICON_NATACAO,   fg: '#1a56db', bg: '#eaf0fd' },
  ciclismo:  { label: 'Ciclismo',  icon: ICON_CICLISMO,  fg: '#0f8a74', bg: '#e3f6f2' },
  caminhada: { label: 'Caminhada', icon: ICON_CAMINHADA, fg: '#15803d', bg: '#dcfce7' },
  circuito:  { label: 'Circuito',  icon: ICON_CIRCUITO,  fg: '#be185d', bg: '#fce7f3' },
  outra:     { label: 'Outra atividade', icon: ICON_MAIS, fg: '#475569', bg: '#f1f5f9' },
};
// Sessões novas usam { kind, modality, local } (secção 5). tipoKey mapeia a modalidade para a chave de TIPO_META.
function tipoKey(s) {
  if (String(s?.notes || '').startsWith('Origem:')) return 'patologia';
  const m = (s.modality || '').toLowerCase();
  if (m === 'corrida') return 'corrida';
  if (m === 'natação' || m === 'natacao') return 'natacao';
  if (m === 'ciclismo') return 'ciclismo';
  if (m === 'caminhada') return 'caminhada';
  if (m === 'circuito') return 'circuito';
  if (m === 'outra atividade') return 'outra';
  return 'ginasio';
}
function metaSessao(s) {
  if (tipoKey(s) !== 'patologia') return TIPO_META[tipoKey(s)];
  const local = String(s?.local || '').toLowerCase();
  if (local === 'casa') return { ...TIPO_META.patologia, label: 'HEP · em casa', icon: '<span aria-hidden="true">🏠</span>' };
  if (local === 'clínica' || local === 'clinica') return { ...TIPO_META.patologia, label: 'Na clínica', icon: '<span aria-hidden="true">🏥</span>' };
  return TIPO_META.patologia;
}

function modoExecucaoGinasio(s) {
  return s?.execution_mode === 'guided' ? 'guided' : 'free';
}

function uuid() { return crypto.randomUUID(); }

// Contagem de conteúdo por kind — usada onde antes só se olhava para `s.items`
// (lista do dia, histórico, botão "Gerar", validação ao guardar).
function sessaoContagem(s) {
  if(s.strength_blocks){const n=s.strength_blocks.reduce((sum,b)=>sum+(b.type==='legacy'?1:b.items.length),0);return {n,label:n===1?'exercício':'exercícios'};}
  if (s.kind === 'walk') {
    const n = (s.walks || []).filter(w => Number(w.duration_sec) > 0 || String(w.label || '').trim()).length
      + (Number(s.stairs_flights) > 0 ? 1 : 0);
    return { n, label: n === 1 ? 'item' : 'itens' };
  }
  if (s.kind === 'card' || s.kind === 'circuit') {
    const n = (s.blocks || []).length;
    return { n, label: n === 1 ? 'bloco' : 'blocos' };
  }
  const n = (s.items || []).length;
  return { n, label: n === 1 ? 'exercício' : 'exercícios' };
}
function sessaoTemConteudo(s) {
  return sessaoContagem(s).n > 0;
}

/* ── Ações do topo (Biblioteca/Modelos inertes; Catálogo funcional) ── */
function topActionsHtml(extraButtonsHtml = '', mostrarCatalogo = true, mostrarFuturos = true) {
  return `
    <div class="gcwo-headeractions">
      ${mostrarFuturos ? '<button type="button" class="gcBtnGhost" disabled title="Em breve">Biblioteca de sessões</button><button type="button" class="gcBtnGhost" disabled title="Em breve">Modelos</button>' : ''}
      ${mostrarCatalogo ? '<button type="button" class="gcBtnOutline" id="gcwoBtnCatalogo">Catálogo</button>' : ''}
      ${extraButtonsHtml}
    </div>`;
}
function wireTopActions() {
  document.getElementById('gcwoBtnCatalogo')?.addEventListener('click', () => {
    initCatalogo({ onVoltar: voltarDaCatalogo });
  });
}
function voltarDaCatalogo() {
  loadExercisesCatalog();
  renderCurrentStep();
}
function renderCurrentStep() {
  if (_state.savedLink) renderStep3();
  else if (_state.patient) renderStep2();
  else renderStep1();
}

function ensurePrescricaoCss() {
  const existente = document.querySelector('link[data-gcwo-prescricao]');
  const url = new URL('./prescricao.css', import.meta.url);
  url.searchParams.set('v', PRESCRICAO_CSS_VERSION);
  if (existente) {
    // Já existe uma tag de uma sessão anterior desta mesma página (SPA) — se a versão
    // mudou entretanto, força a recarga da folha de estilo em vez de confiar na antiga.
    if (existente.href !== url.href) existente.href = url.href;
    return;
  }
  const lnk = document.createElement('link');
  lnk.rel = 'stylesheet';
  lnk.href = url.href;
  lnk.dataset.gcwoPrescricao = '1';
  document.head.appendChild(lnk);
}

/* ── Estado local do módulo ─────────────────────────────── */
// Modelo de datas (9 ago 2026, Fase A): cada sessão tem `date` real (ISO "yyyy-mm-dd"),
// não `week`+`day` relativos. O plano tem `startDate`/`endDate` reais em vez de uma
// "duração em semanas" — o calendário passa a ser uma janela rolante (pelo menos 4
// semanas, estica até endDate se o plano for mais comprido), nunca um bloco fixo de N
// semanas. dataRevisao é uma data à parte, só para o Morais se lembrar de reavaliar —
// não tem efeito no link do doente nem no aviso automático (esse continua ligado a
// endDate). duracaoSessaoPadrao/diasPorSemanaHabitual ficam já no modelo de dados;
// o ecrã para os editar fica para a Fase B — por agora só vão com valores por omissão.
function freshState(embeddedCare = false) {
  const inicio = embeddedCare ? isoHoje() : isoAmanha();
  return {
    clinicId: null,
    patient: null,
    exercisesCatalog: [],
    catalogLoaded: false,
    sessions: [],
    archivedPeriodSessions: [],
    restricoesPredefinidas: [],
    restricoesTexto: '',
    restricoesEditing: false,
    startDate: inicio,
    endDate: addDiasIso(inicio, 27), // 4 semanas por omissão — ajustável nos campos de data
    linkExpiryMode: 'selected_date',
    linkExpiryDate: addDiasIso(inicio, 14),
    dataRevisao: null,
    duracaoSessaoPadrao: 30,
    diasPorSemanaHabitual: null,
    disponibilidadeTreino: null,
    savedLink: null,
    savedExpiresAt: null,
    // Plano activo carregado para edição directa (9 ago 2026) — ver carregarPlanoActivoSeExistir().
    // activePrescriptionId != null ⇒ gravar actualiza esta linha tal como está no ecrã, sem
    // fundir por chave — essa fusão só faz sentido quando o ecrã nunca mostrou o que já existia.
    activePrescriptionId: null,
    // Snapshot (JSON) das sessões tal como estavam da última vez que "Gerar prescrição
    // e link" gravou com sucesso — null enquanto nada foi gravado ainda. Usado para
    // avisar antes de sair da página com sessões só locais, nunca escritas na base de
    // dados (bug reportado 9 ago 2026: sessões "desaparecem" ao actualizar a página
    // porque só existiam em memória — nunca se tinha carregado em "Gerar prescrição e link").
    __ultimoSnapshotGravado: null,
  };
}
let _state = freshState();
let _disponibilidadeQuestionario = null;
let _embeddedCare = null;
let _savingPrescription = false;
let _renewingAccess = false;
let _step1Destination = 'prescription'; // 'acompanhamento' quando a entrada deve abrir o cérebro do doente
let _loadingPlanoActivo = false;        // a verificar/carregar o plano activo do doente escolhido (9 ago 2026)
let _expandedCardIds = new Set();       // sessões expandidas na lista principal (leitura)
let _panelExpandedTarefaId = null;      // dentro do painel, tarefa expandida (só uma)
let _panelDraft = null;                 // clone de trabalho da sessão em edição — null = painel fechado
let _panelIsNovo = false;
let _panelDestino = null;              // { onGuardar(sessao), onFechar() } — painel a editar uma sessão do "Criar treino" (não toca em _state.sessions)
let _panelCatalogFavoritos = false;
let _panelCatalogFiltro = 'todos';  // mostra o catálogo; "Favoritos" continua a um clique
let _panelCatalogBusca = '';
let _panelCatalogPage = 0;
let _panelFinalidade = 'todos';
let _panelEquipFiltro = new Set();      // filtro de equipamento (multi-selecção) dentro do painel de ginásio
let _planSettingsExpanded=false;
let _pendingSlot = null;                // {date} — dia escolhido na grelha, modalidade por escolher (ecrã de 2 modos, 9 ago 2026)
let _calMenuDocClickWired = false;      // menu ⋮ por sessão no calendário — fecha ao clicar fora (9 ago 2026)
let _beforeUnloadWired = false;         // aviso ao sair com sessões só locais, nunca gravadas (9 ago 2026)
let _dayPicker = null;                  // {sessionId, mode:'mover'|'duplicar', selecionados:Set(iso)} — modal de escolha de dia(s) (9 ago 2026)
let _calendarFirstMonday = null;        // primeira das duas semanas visíveis no calendário
let _historyOpen = false;               // modal "Ver planos anteriores" aberto/fechado
let _historyLoading = false;
let _historyError = '';
let _historyList = [];                  // prescrições deste doente (activas, expiradas ou revogadas)
let _historyDetail = null;              // prescrição seleccionada na lista — null = a mostrar a lista

const CATALOG_FILTROS = [
  { value: 'favoritos', label: 'Favoritos' },
  { value: 'todos', label: 'Todos' },
  { value: 'Corpo Inteiro', label: 'Corpo Inteiro' },
  { value: 'Membro Inferior', label: 'Membro Inferior' },
  { value: 'Core', label: 'Core' },
  { value: 'Membro Superior', label: 'Membro Superior' },
];
// Taxonomia visual dos filtros de equipamento.
// "Outros" nunca é gravado em wo_exercises.equipamento; é apenas uma agregação da UI.
// Atualmente agrupa Bastão, Bola, Polia e Sem equipamento.
// "Polia" mantém o seu valor técnico próprio na BD e não é convertida em "Máquina".
const EQUIPAMENTO_FILTROS = ['Máquina', 'TRX', 'Elásticos', 'Halteres', 'Peso Corporal', 'Outros'];
const EQUIPAMENTO_OUTROS_VALORES = ['Bastão', 'Bola', 'Polia', 'Sem equipamento'];
function exercicioBateFiltroEquipamento(ex, filtroSet) {
  if (!filtroSet.size) return true;
  const equipamento = Array.isArray(ex.equipamento) ? ex.equipamento : [];
  return equipamento.some(eq => filtroSet.has(eq) || (filtroSet.has('Outros') && EQUIPAMENTO_OUTROS_VALORES.includes(eq)));
}

function fmtNum(n) {
  if (n == null) return '';
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100);
}
function fmtDistanciaTotal(m) {
  const km = m / 1000;
  const kmTxt = m >= 1000 ? ` (${km.toLocaleString('pt-PT', { maximumFractionDigits: 2 })} km)` : '';
  return `${Math.round(m).toLocaleString('pt-PT')} m${kmTxt}`;
}
function fmtDuracaoTotal(totalS) {
  const totalMin = Math.round(totalS / 60);
  const h = Math.floor(totalMin / 60), mm = totalMin % 60;
  return h > 0 ? `${h}h${String(mm).padStart(2, '0')}` : `${totalMin} min`;
}
function calcIdade(dob) {
  if (!dob) return null;
  const d = new Date(dob);
  if (Number.isNaN(d.getTime())) return null;
  const hoje = new Date();
  let idade = hoje.getFullYear() - d.getFullYear();
  const aindaNaoFezAnos = (hoje.getMonth() < d.getMonth()) || (hoje.getMonth() === d.getMonth() && hoje.getDate() < d.getDate());
  if (aindaNaoFezAnos) idade--;
  return idade;
}

// Intervalo de bpm sugerido para a zona escolhida (secção 3 do briefing, 8 ago 2026).
// Prioridade: hr_zones_bpm manual do doente (prova de esforço) > fórmula (Tanaka/Fox) + idade.
// Só há dados de FC para Z1–Z5 — Z6/Z7 do select genérico ficam sem sugestão.
function calcFcMaxFormula(formula, idade) {
  if (idade == null) return null;
  return formula === 'fox' ? Math.round(220 - idade) : Math.round(208 - 0.7 * idade);
}
// tipoKey() espera um objecto com .modality (é o que lê de uma sessão `s`), não uma
// string em bruto — este wrapper reutiliza a mesma normalização (minúsculas, acentos)
// sem precisar de passar a sessão inteira até aqui. NUNCA comparar modality em bruto
// (ex.: "Corrida" capitalizado) com wo_zone_profiles.modality (sempre minúsculo) —
// spec-zonas-treino.md, Fase 1.
function modalidadeCanonica(modality) {
  return tipoKey({ modality });
}

// Modalidades que já têm perfis em wo_zone_profiles (Fases 1-2 do spec-zonas-treino.md).
// Ciclismo entra na Fase 2 — natação (Fase 3) continua sem perfil, cai sempre no
// comportamento antigo/genérico, como sempre foi.
const MODALIDADES_COM_PERFIL = ['corrida', 'ciclismo', 'natacao'];

// Prioridade: perfil activo em wo_zone_profiles/wo_zone_ranges (carregado uma vez por
// doente em carregarZonaPerfis(), síncrono aqui porque o render monta HTML em string) >
// hr_zones_bpm manual do doente (prova de esforço antiga, só fazia sentido para corrida)
// > fórmula (Tanaka) + idade. Modalidades sem perfil (natação) caem sempre no
// comportamento antigo, sem aviso (é o esperado, não uma falha: ainda não têm perfil
// para cair).
function bpmRangeParaZona(zona, modality) {
  const p = _state.patient;
  if (!p || !zona) return '';
  const modalidade = modalidadeCanonica(modality);
  if (modalidade === 'natacao') {
    const perfil = _state.zonaPerfis && _state.zonaPerfis.natacao && _state.zonaPerfis.natacao.heart_rate;
    if (!perfil) return '';
    const r = (perfil.wo_zone_ranges || []).find(r => r.zone_key === zona);
    return formatarRangeNumerico(r, 'bpm');
  }
  const idx = Number(String(zona).replace('Z', ''));
  if (!(idx >= 1 && idx <= 5)) return '';
  const key = 'z' + idx;
  if (MODALIDADES_COM_PERFIL.includes(modalidade)) {
    const perfil = _state.zonaPerfis && _state.zonaPerfis[modalidade] && _state.zonaPerfis[modalidade].heart_rate;
    if (perfil) {
      const r = (perfil.wo_zone_ranges || []).find(r => r.zone_key === zona);
      return formatarRangeNumerico(r, 'bpm');
    }
    // Só corrida tinha hr_zones_bpm/hr_zone_formula antes da Fase 1 — para ciclismo não
    // há fallback antigo com sentido nenhum (nunca existiu perfil de FC de ciclismo em
    // patients.*), por isso só avisamos quando é mesmo corrida a cair no antigo.
    if (modalidade === 'corrida') {
      console.warn('[prescricao] fallback a hr_zone_formula/hr_zones_bpm — sem perfil activo em wo_zone_profiles para corrida', { patientId: p.id });
    } else {
      return '';
    }
  }

  const manual = p.hr_zones_bpm && p.hr_zones_bpm[key];
  if (manual && (manual.min != null || manual.max != null)) {
    return formatarRangeNumerico({ lower_value:manual.min, upper_value:manual.max }, 'bpm');
  }
  const fcmax = calcFcMaxFormula(p.hr_zone_formula || 'tanaka', calcIdade(p.dob));
  if (fcmax == null) return '';
  const pct = [0, .60, .70, .80, .90, 1];
  const min = Math.round(fcmax * pct[idx - 1]);
  const max = Math.round(fcmax * pct[idx]);
  return formatarRangeNumerico({ lower_value:idx === 1 ? null : min, upper_value:idx === 5 ? null : max }, 'bpm');
}

// Fase 2 (ciclismo) — zonas de Coggan são Z1-Z7, nunca 5, por isso não reaproveita o
// early-return de bpmRangeParaZona (que só existe para o modelo antigo Z1-Z5). Só
// ciclismo tem perfil de potência; sem perfil activo devolve '' sem aviso (natação/
// outras modalidades nunca tiveram potência prescrita, não é uma regressão).
function potenciaRangeParaZona(zona, modality) {
  if (!zona || modalidadeCanonica(modality) !== 'ciclismo') return '';
  const perfil = _state.zonaPerfis && _state.zonaPerfis.ciclismo && _state.zonaPerfis.ciclismo.power;
  if (!perfil) return '';
  const r = (perfil.wo_zone_ranges || []).find(r => r.zone_key === zona);
  return formatarRangeNumerico(r, 'W');
}

function rangePerfilParaZona(zona, modality, metric) {
  const modalidade = modalidadeCanonica(modality);
  const perfil = _state.zonaPerfis?.[modalidade]?.[metric];
  if (!perfil || !zona) return null;
  return (perfil.wo_zone_ranges || []).find(r => r.zone_key === zona) || null;
}
function formatarRangeNumerico(r, unidade) {
  if (!r) return '';
  const inferior = r.lower_value;
  const superior = r.upper_value;
  if (inferior == null && superior == null) return '';
  if (inferior == null) return `<${superior} ${unidade}`;
  if (superior == null) return `≥${inferior} ${unidade}`;
  return `${inferior}–${superior} ${unidade}`;
}
function ritmoRangeParaZona(zona, modality) {
  const r = rangePerfilParaZona(zona, modality, 'pace');
  if (!r) return '';
  const unidade = modalidadeCanonica(modality) === 'natacao' ? '/100 m' : '/km';
  const inferior = r.lower_value;
  const superior = r.upper_value;
  if (inferior == null && superior == null) return '';
  if (inferior == null) return `<${fmtPaceEditavel(superior)}${unidade}`;
  if (superior == null) return `≥${fmtPaceEditavel(inferior)}${unidade}`;
  return `${fmtPaceEditavel(inferior)}–${fmtPaceEditavel(superior)}${unidade}`;
}
function intervalosZonaCardio(zona, modality) {
  if (!zona) return [];
  const modalidade = modalidadeCanonica(modality);
  const fc = bpmRangeParaZona(zona, modality);
  if (modalidade === 'ciclismo') return [potenciaRangeParaZona(zona, modality), fc].filter(Boolean);
  return [ritmoRangeParaZona(zona, modality), fc].filter(Boolean);
}
function alvoOuIntervaloCardio(intensidade, zona, modality) {
  const modalidade = modalidadeCanonica(modality);
  const intervaloPrincipal = modalidade === 'ciclismo'
    ? potenciaRangeParaZona(zona, modality)
    : ritmoRangeParaZona(zona, modality);
  if (modalidade === 'ciclismo' && Number(intensidade?.power_w) > 0) return `Alvo ${intensidade.power_w} W${intervaloPrincipal ? ` · ${intervaloPrincipal}` : ''}`;
  if (modalidade === 'natacao' && Number(intensidade?.pace_sec_per_100m) > 0) return `Alvo ${fmtPaceEditavel(intensidade.pace_sec_per_100m)}/100 m${intervaloPrincipal ? ` · ${intervaloPrincipal}` : ''}`;
  if (modalidade === 'corrida' && Number(intensidade?.pace_sec_per_km) > 0) return `Alvo ${fmtPaceEditavel(intensidade.pace_sec_per_km)}/km · ${ritmoParaKmh(intensidade.pace_sec_per_km)} km/h${intervaloPrincipal ? ` · ${intervaloPrincipal}` : ''}`;
  return intervaloPrincipal;
}

function restricoesAtuais() {
  const lista = [..._state.restricoesPredefinidas];
  const texto = (_state.restricoesTexto || '').trim();
  if (texto) lista.push(texto);
  return lista;
}

const MESES_PT = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const MESES_ABREV = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/* ================================================================
   Datas — modelo por ISO "yyyy-mm-dd" (Fase A, 9 ago 2026)
   Cada sessão grava a data real em que acontece (não week+day relativos). Todas as
   strings de data neste módulo são "yyyy-mm-dd" — comparáveis e ordenáveis como texto
   sem ambiguidade de fuso, e só passam por um Date (sempre UTC-meia-noite) quando é
   preciso somar/subtrair dias ou ler o dia da semana.
   ================================================================ */
function isoDeData(d) {
  const y = d.getUTCFullYear(), m = String(d.getUTCMonth() + 1).padStart(2, '0'), dd = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
}
function dataDeIso(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}
function addDiasIso(iso, n) {
  const d = dataDeIso(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return isoDeData(d);
}
function diasEntreInclusivo(startIso, endIso) {
  if (!startIso || !endIso) return 0;
  return Math.round((dataDeIso(endIso) - dataDeIso(startIso)) / 86400000) + 1;
}
function isoHoje() {
  const h = hojeEmLisboa();
  return isoDeData(new Date(Date.UTC(h.year, h.month - 1, h.day)));
}
function isoAmanha() {
  return addDiasIso(isoHoje(), 1);
}
// Segunda-feira (ISO) da semana em que a data cai — base para desenhar a grelha em
// colunas Seg..Dom verdadeiras, mesmo quando startDate/endDate caem a meio da semana.
function segundaFeiraDeIso(iso) {
  const d = dataDeIso(iso);
  const dow = d.getUTCDay(); // 0=Dom..6=Sáb
  const diff = dow === 0 ? -6 : 1 - dow;
  d.setUTCDate(d.getUTCDate() + diff);
  return isoDeData(d);
}
function diaSemanaDeIso(iso) {
  const dow = dataDeIso(iso).getUTCDay(); // 0=Dom..6=Sáb
  return DIAS_SEMANA[dow === 0 ? 6 : dow - 1]; // reindexa para a ordem Seg..Dom de DIAS_SEMANA
}
function fmtDiaMesCurtoIso(iso) {
  const d = dataDeIso(iso);
  return `${d.getUTCDate()} ${MESES_ABREV[d.getUTCMonth()]}.`;
}
function fmtDataPtIso(iso) {
  const d = dataDeIso(iso);
  return `${d.getUTCDate()} de ${MESES_PT[d.getUTCMonth()]} de ${d.getUTCFullYear()}`;
}
function fmtIntervaloIso(inicioIso, fimIso) {
  const i = dataDeIso(inicioIso), f = dataDeIso(fimIso);
  const mesmoMes = i.getUTCMonth() === f.getUTCMonth() && i.getUTCFullYear() === f.getUTCFullYear();
  if (mesmoMes) return `${i.getUTCDate()}–${f.getUTCDate()} ${MESES_PT[f.getUTCMonth()]}`;
  return `${i.getUTCDate()} ${MESES_ABREV[i.getUTCMonth()]}. – ${f.getUTCDate()} ${MESES_ABREV[f.getUTCMonth()]}.`;
}
// Pré-visualização "N dias · válido de X a Y · aviso a partir de Z" a partir das datas
// reais do plano — substitui o antigo fmtJanelaPlano(semanas), que assumia sempre
// "a começar hoje" e não sabia nada de planos com datas próprias.
function fmtJanelaPlanoIso(startIso, endIso) {
  const dias = Math.round((dataDeIso(endIso) - dataDeIso(startIso)) / 86400000) + 1;
  const avisoIso = addDiasIso(endIso, -4);
  return `${dias} dias · válido de ${fmtDataPtIso(startIso)} a ${fmtDataPtIso(endIso)} · aviso a partir de ${fmtDataPtIso(avisoIso)}`;
}

// Datas reais do ecrã inicial (landing) — created_at/expires_at já são timestamps exactos
// gravados em wo_prescriptions (secção "Gravação"); estes dois usam Date reais (não ISO
// de calendário) porque vêm directamente de colunas timestamptz, não de `sessions[].date`.
function fmtIntervaloPlano(inicio, fim) {
  const mesmoMes = inicio.getMonth() === fim.getMonth() && inicio.getFullYear() === fim.getFullYear();
  if (mesmoMes) return `${inicio.getDate()}–${fim.getDate()} ${MESES_PT[fim.getMonth()]}`;
  return `${inicio.getDate()} ${MESES_ABREV[inicio.getMonth()]}. – ${fim.getDate()} ${MESES_ABREV[fim.getMonth()]}.`;
}
function fmtRelativo(data) {
  if (!data) return '—';
  const dias = Math.floor((Date.now() - data.getTime()) / 86400000);
  if (dias <= 0) return 'Hoje';
  if (dias === 1) return 'Ontem';
  if (dias < 7) return `Há ${dias} dias`;
  return `${data.getDate()} ${MESES_ABREV[data.getMonth()]}.`;
}

// Sessão nova: session_id/date/order/kind/modality/local/momento + o contentor próprio
// de cada kind — items (ginásio), blocks (cardio/circuito) ou walks+stairs_flights
// (caminhada). `date` é ISO "yyyy-mm-dd" real (Fase A, 9 ago 2026) — já não há week/day.
function novaSessaoSkeleton(modality, kind, date) {
  const sessoesNoDia = _state.sessions.filter(s => s.date === date);
  const base = {
    session_id: uuid(),
    date,
    order: sessoesNoDia.length,
    kind,
    modality,
    local: null,
    momento: null,
    notes: '',
    execution_mode: kind === 'list' ? 'free' : null,
  };
  if (kind === 'walk') return { ...base, walks: [novaCaminhada()], stairs_flights: null };
  if (kind === 'card' && modality === 'Natação') return { ...base, blocks: [], pool_length_m: 25, stroke: 'crol' };
  if (kind === 'card' || kind === 'circuit') return { ...base, blocks: [] };
  return { ...base, items: [] };
}
function cloneSession(s) {
  return structuredClone(s);
}

// Fases 1-2 (corrida + ciclismo) do spec-zonas-treino.md — todos os perfis activos em
// wo_zone_profiles/wo_zone_ranges para o doente escolhido, de qualquer modalidade (um
// plano pode ter sessões de corrida e de ciclismo em simultâneo). Carregado uma vez aqui
// (não a cada render) porque bpmRangeParaZona()/potenciaRangeParaZona() são chamadas a
// meio de uma construção de HTML em string — não podem ser assíncronas. Guardado em
// _state.zonaPerfis = { corrida: {heart_rate, pace}, ciclismo: {heart_rate, power} },
// cada entrada null ou a linha de wo_zone_profiles com wo_zone_ranges embutido.
function zonaPerfisVazio() {
  return { corrida: { heart_rate: null, pace: null }, ciclismo: { heart_rate: null, power: null } };
}

async function carregarZonaPerfis() {
  _state.zonaPerfis = zonaPerfisVazio();
  if (!_state.patient) return;

  const { data, error } = await window.sb
    .from('wo_zone_profiles')
    .select('*, wo_zone_ranges(*)')
    .eq('patient_id', _state.patient.id)
    .eq('is_active', true);

  if (error) {
    console.error('[prescricao] falha a carregar wo_zone_profiles:', error);
    return;
  }
  (data || []).forEach(row => {
    if (!_state.zonaPerfis[row.modality]) _state.zonaPerfis[row.modality] = {};
    _state.zonaPerfis[row.modality][row.metric] = row;
  });
}

// Only read a completed questionnaire belonging to the current patient and clinic.
async function carregarDisponibilidadeQuestionario() {
  const patientId = _state.patient?.id, clinicId = _state.clinicId;
  const result = await lerDisponibilidadeQuestionario(window.sb, patientId, clinicId);
  if (_state.patient?.id === patientId && _state.clinicId === clinicId) _disponibilidadeQuestionario = result;
}

// Ao escolher um doente (landing ou pesquisa), verifica se já tem um plano activo e, se
// tiver, carrega-o tal como está — sessões reais nas datas reais, prontas a editar (9 ago
// 2026). Antes disto o ecrã começava sempre vazio e só se fundia com o plano activo ao
// gravar (mesclarSessoes/chaveSessao) — com o calendário sempre visível isso passou a
// parecer avariado (o doente via "não tenho nada", mesmo já tendo um plano a decorrer).
// Desde a Fase A (datas reais em vez de week+day), startDate/endDate/etc. vêm gravados
// tal e qual em `data` — já não é preciso derivar nada de created_at.
function scopeCarePrescription(query){return _embeddedCare?.portalLinkId?query.eq('portal_link_id',_embeddedCare.portalLinkId):query;}
async function carregarPlanoActivoSeExistir() {
  _state.activePrescriptionId = null;
  _state.activePrescriptionVersion = null;
  _state.archivedPeriodSessions = [];
  _patientHasFeedback = false;
  if (!_state.patient) return;

  const { data, error } = await scopeCarePrescription(window.sb
    .from('wo_prescriptions')
    .select('id,data,expires_at,content_version'))
    .eq('patient_id', _state.patient.id)
    .eq('clinic_id', _state.clinicId)
    .eq('status', 'active')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    // Falhar a leitura não pode converter um plano existente numa prescrição vazia.
    console.error('[prescricao] falha a verificar plano activo:', error);
    throw new Error('Não foi possível carregar o plano. Tente novamente antes de criar ou alterar uma prescrição.');
  }
  if (!data) return; // sem plano activo — quadro em branco, como sempre foi para doentes novos

  _state.activePrescriptionId = data.id;
  _state.activePrescriptionVersion = data.content_version;
  const { data: feedback } = await window.sb
    .from('wo_session_logs')
    .select('session_id')
    .eq('prescription_id', data.id)
    .limit(1);
  _patientHasFeedback = !!feedback?.length;
  refreshPatientFeedbackDot();
  _state.startDate = data.data?.startDate || _state.startDate;
  _state.endDate = data.data?.endDate || _state.endDate;
  _state.linkExpiryMode = 'selected_date';
  _state.linkExpiryDate = isoLisboa(data.expires_at) || data.data?.linkExpiryDate || data.data?.endDate || null;
  _state.dataRevisao = data.data?.dataRevisao || null;
  _state.duracaoSessaoPadrao = data.data?.duracaoSessaoPadrao || 30;
  _state.diasPorSemanaHabitual = data.data?.diasPorSemanaHabitual ?? null;
  _state.disponibilidadeTreino = normalizarDisponibilidade(data.data?.disponibilidadeTreino);
  const restricoesGuardadas = Array.isArray(data.data?.restricoes) ? data.data.restricoes : [];
  _state.restricoesPredefinidas = restricoesGuardadas.filter(r => RESTRICOES_PREDEFINIDAS.includes(r));
  _state.restricoesTexto = restricoesGuardadas.filter(r => !RESTRICOES_PREDEFINIDAS.includes(r)).join('; ');
  _state.sessions = structuredClone(data.data?.sessions || []);
  _state.archivedPeriodSessions = structuredClone(data.data?.archived_period_sessions || []);
  // Isto veio da base de dados — não é trabalho por gravar. Sem isto, o aviso de "vais
  // perder sessões" apareceria logo ao abrir um plano já existente, mesmo sem tocar em nada.
  _state.__ultimoSnapshotGravado = JSON.stringify(_state.sessions);
  _state.savedFingerprint = JSON.stringify(buildFinalData());
}

/* ── Entry point ─────────────────────────────────────────── */
export async function initPrescricao(options = {}) {
  requireExerciseAccess();
  if (options.patientId && !options.embeddedCare) {
    return openPatientCare(options.patientId, options.clinicId, options.mode);
  }
  const root = document.getElementById('gcwoPrescricaoRoot');
  if (!root) return;

  ensurePrescricaoCss();
  _embeddedCare = options.embeddedCare || null;
  _state = freshState(Boolean(_embeddedCare));
  _biblioteca = bibliotecaVazia();
  modelosEditados.clear();
  rascunhosModalidades.clear();
  _disponibilidadeQuestionario = null;
  _landing = options.restoreList && _landingReturnContext
    ? { ...freshLanding(), clinicIds: _landingReturnContext.clinicIds, search: _landingReturnContext.search, tab: _landingReturnContext.tab }
    : null;
  _restoreLandingScroll = options.restoreList ? _landingReturnContext?.scrollTop ?? null : null;
  _expandedCardIds = new Set();
  _panelExpandedTarefaId = null;
  _panelDraft = null;
  if (_embeddedCare) _pendingSlot = null;
  _panelIsNovo = false;
  _step1Destination = 'prescription';
  _historyOpen = false;
  _historyDetail = null;
  document.getElementById('gcwoHistoryOverlay')?.remove();
  _dayPicker = null;
  document.getElementById('gcwoDayPickerOverlay')?.remove();
  _patologia = null;
  _patologiaPendente = null;
  _returnToAcompanhamento = options.returnToAcompanhamento || null;

  const clinicas = G.clinics || [];
  if (clinicas.length === 1) _state.clinicId = clinicas[0].id;

  loadExercisesCatalog(); // não bloqueia o primeiro render
  wireAvisoSairSemGravar();

  const patientId = options.patientId || null;
  const clinicId = options.clinicId || null;
  if (!patientId) {
    renderLanding();
    return;
  }

  _state.clinicId = clinicId || _state.clinicId;
  const { data: patient, error } = await window.sb
    .from('patients')
    .select('id,full_name,dob,phone,hr_zone_formula,hr_zones_bpm')
    .eq('id', patientId)
    .maybeSingle();
  if (error || !patient) {
    if (_embeddedCare) throw new Error('Não foi possível carregar o doente.');
    console.error('[prescricao] falha a abrir doente pré-seleccionado:', error);
    renderStep1();
    return;
  }
  _state.patient = patient;
  _loadingPlanoActivo = true;
  await Promise.all([carregarPlanoActivoSeExistir(), carregarZonaPerfis(), carregarDisponibilidadeQuestionario()]);
  _loadingPlanoActivo = false;
  if (options.mode === 'pathology') abrirPatologia();
  else if (options.mode === 'previous') { renderStep2(); openHistoryModal(); }
  else if (options.mode === 'catalog') initCatalogo({ onVoltar: voltarDaCatalogo });
  else renderStep2();
}


// Mantém o editor junto dos formulários do acompanhamento, incluindo os rascunhos.
export async function initCarePrescription({ patientId, clinicId, portalLinkId, onCalendar, onSaved, onChange }) {
  const { data, error } = await window.sb.auth.getUser();
  if (error || !data?.user) throw new Error('Não foi possível confirmar a sessão.');
  G.sessionUser = data.user;
  G.clinics = [{ id: clinicId }];
  await initPrescricao({ patientId, clinicId, embeddedCare: { portalLinkId, onCalendar, onSaved, onChange } });
  _calendarFirstMonday = segundaFeiraDeIso(isoHoje());
  _embeddedCare.savedFingerprint = JSON.stringify(buildFinalData());
  renderStep2();
  return {
    getPlanSummary() { return { startDate:_state.startDate,endDate:_state.endDate,reviewDate:_state.dataRevisao,expiry:_state.linkExpiryDate,saving:!!_embeddedCare?.saving,editing:step2EmEdicao()||!!_criarTreino?.editar,pending:haSessoesPorGravar()||step2EmEdicao() }; },
    openSettings() { if(_embeddedCare?.saving||step2EmEdicao())return;const settings=document.getElementById('gcwoPlanSettings');if(!settings)return;settings.open=true;settings.scrollIntoView({block:'start',behavior:'smooth'}); },
    refreshCalendar() { if (!step2EmEdicao() && !_patologia) renderCalGrid(); },
    hasActiveEditor() { return !!_patologia?.coifaSaving || !!_criarTreino?.editar || !!_criarTreino?.destinoEscolha || step2EmEdicao(); },
    hasUnsavedChanges() { return haSessoesPorGravar() || pubalgiaRascunhoPendente() || !!_criarTreino?.dirty || !!_panelDraft || !!_pendingSlot; },
    open(mode) {
      if (_embeddedCare.saving) return;
      if (['coifa', 'bankart', 'tsa', 'rsa'].includes(mode) && !step2EmEdicao()) abrirPatologia({ protocoloInicial: mode });
      else if (mode === 'pathology' && !step2EmEdicao()) abrirPatologia();
      else if (mode === 'previous' && !step2EmEdicao()) openHistoryModal();
      else if (mode === 'catalog' && !step2EmEdicao()) initCatalogo({ onVoltar: voltarDaCatalogo });
      else if (mode === 'blank' && !_patologia && !step2EmEdicao() && !_criarTreino) abrirCriarTreino();
      else if (!_patologia && !step2EmEdicao() && !_criarTreino) renderStep2();
    },
    // Sai da subvista Patologias/Protocolos (só o estado de navegação dessa subvista) e volta à
    // vista inicial do Exercício. Sessões, calendário e restante estado do plano ficam intactos.
    closePathology() {
      if (_criarTreino) { if (_criarTreino.dirty || _criarTreino.editar || _criarTreino.destinoEscolha) return; _criarTreino = null; renderStep2(); return; }
      if (!_patologia) return;
      _patologia = null;
      renderStep2();
    },
  };
}

// Sessões adicionadas ao calendário só existem em memória (_state.sessions) até se
// clicar em "Gerar prescrição e link" — foi isto que causou o bug reportado 9 ago 2026
// ("faço vários treinos, dou refresh, desaparecem"): os treinos apareciam no calendário
// mas nunca tinham sido gravados na base de dados, porque esse botão final nunca tinha
// sido premido. Isto avisa antes de sair/actualizar a página nessas condições — não
// resolve sozinho a confusão de "o que é que já ficou gravado", mas evita perder o
// trabalho sem aviso nenhum.
function haSessoesPorGravar() {
  if (_embeddedCare?.savedFingerprint) return JSON.stringify(buildFinalData()) !== _embeddedCare.savedFingerprint;
  if (_state.savedFingerprint) return JSON.stringify(buildFinalData()) !== _state.savedFingerprint;
  if (!_state.sessions.length) return false;
  const actual = JSON.stringify(_state.sessions);
  return actual !== _state.__ultimoSnapshotGravado;
}
function wireAvisoSairSemGravar() {
  if (_beforeUnloadWired) return;
  _beforeUnloadWired = true;
  window.addEventListener('beforeunload', (e) => {
    if (!haSessoesPorGravar() && !pubalgiaRascunhoPendente() && !_criarTreino?.dirty && !_panelDraft) return;
    e.preventDefault();
    e.returnValue = '';
  });
}

/* ── Catálogo de exercícios (wo_exercises, global ao sistema) ── */
async function loadExercisesCatalog() {
  const camposBase = 'id,name,categoria,equipamento,locais,objetivos_exercicio,contextos_exercicio,photo_url,tempo_concentrico_s,tempo_excentrico_s,tempo_exercicio_s,ajustes_maquina,is_favorite,incremento_default,video_url,tecnica_notas';
  let { data, error } = await window.sb
    .from('wo_exercises')
    .select(`${camposBase},tecnica_info`)
    .eq('is_active', true)
    .order('categoria')
    .order('name');

  if (error && (error.code === '42703' || error.code === 'PGRST204')) {
    ({ data, error } = await window.sb.from('wo_exercises').select(camposBase).eq('is_active', true).order('categoria').order('name'));
  }

  if (error) {
    console.error('[prescricao] falha a carregar wo_exercises:', error);
    _state.exercisesCatalog = [];
  } else {
    _state.exercisesCatalog = (data || []).map(organizarExercicio);
  }
  _state.catalogLoaded = true;

  // Se o painel de ginásio já está aberto, refresca para o select ganhar opções
  if (_panelDraft) renderPanel();
  if (_criarTreino) ctRender();
  else if (document.getElementById('gcwoBiblioteca')) renderStep2Body();
}

// "dos"/"do"/"da"/"das"/"e" nunca ajudam a identificar a clínica — ficam de fora tanto
// das iniciais do avatar como do nome curto (bug da "Liga dos Amigos do Hospital de
// Santarém" a esticar a grelha do popover, 9 ago 2026).
const STOPWORDS_CLINICA = new Set(['de', 'do', 'da', 'dos', 'das', 'e']);
function palavrasSignificativasClinica(nome) {
  return String(nome || '').trim().split(/\s+/).filter(Boolean).filter(p => !STOPWORDS_CLINICA.has(p.toLowerCase()));
}
function iniciaisClinica(nome) {
  const palavras = palavrasSignificativasClinica(nome);
  if (!palavras.length) return '?';
  return palavras.slice(0, 2).map(w => w[0]).join('').toUpperCase();
}
// Nomes compridos ficam "Primeira palavra (SIGLA)" só neste ecrã (grelha do popover
// e pill) — nunca se toca no nome real da clínica gravado na base de dados.
function nomeCurtoClinica(nome, limite = 16) {
  const texto = String(nome || '').trim();
  if (texto.length <= limite) return texto;
  const palavras = palavrasSignificativasClinica(texto);
  if (palavras.length < 2) return texto;
  const sigla = palavras.map(w => w[0].toUpperCase()).join('');
  return `${palavras[0]} (${sigla})`;
}

/* ================================================================
   PASSO 0 — ecrã inicial do módulo Exercício (landing)
   4 cartões de acesso rápido + lista de doentes com prescrição activa
   (filtrável por clínica, pesquisa e situação). "Exercícios por
   patologia" fica marcado "Em breve" — ainda não tem código nenhum,
   é só o lugar reservado no ecrã (decisão de 9 ago 2026).
   ================================================================ */
let _landing = null;
let _landingReturnContext = null;
let _restoreLandingScroll = null;
let _careEntryMode = 'blank';
let _landingRequest = 0;
let _patientFollowupTab = 'readiness';
let _patientMainTab = 'prescription';
let _patientHasFeedback = false;

function freshLanding() {
  return {
    clinicIds: null, search: '', tab: 'todos', rows: [], attention: [],
    loading: true, attentionLoading: true, error: '', attentionError: ''
  };
}

function renderLanding() {
  const root = document.getElementById('gcwoPrescricaoRoot');
  if (!root) return;
  // Voltar à landing sem ter escolhido doente abandona qualquer selecção de "Exercícios
  // por patologia" por gravar — nunca deixa ficar pendente para se colar sem querer à
  // próxima prescrição (doente diferente, fluxo diferente).
  _patologia = null;
  _patologiaPendente = null;
  // Só reinicia tudo (incl. filtro de clínica) na primeira entrada no ecrã. Escolher
  // uma clínica chama renderLanding() outra vez para redesenhar — se isto fizesse
  // sempre freshLanding(), o filtro escolhido era apagado no mesmo instante em que
  // era escolhido.
  if (!_landing) _landing = freshLanding();
  else {
    _landing.loading = true; _landing.attentionLoading = true;
    _landing.rows = []; _landing.attention = []; _landing.error = ''; _landing.attentionError = '';
  }

  const clinicas = G.clinics || [];
  root.innerHTML = `
    <div class="gc-page-header">
      <div><div class="gc-page-title">Exercício</div><div class="gc-page-sub">Prescrição, documentos e catálogo</div></div>
      <div id="gcwoLandingClinicPicker"></div>
    </div>

    <section class="gcwo-landing-group" aria-labelledby="gcwoPrescricaoTitle">
      <div class="gcwo-landing-group-head">
        <div><span class="gcwo-landing-kicker">Área de trabalho</span><h2 id="gcwoPrescricaoTitle">Prescrição de exercício</h2></div>
        <p>Criar, rever e preparar os planos dos doentes.</p>
      </div>
      <div class="gcwo-landing-cards">
      <button type="button" class="gcwo-landing-card primary" id="gcwoCardPrescrever">
        <span class="gcwo-landing-card-icon">${ICON_MAIS}</span>
        <span class="gcwo-landing-card-title">Prescrever exercício</span>
        <span class="gcwo-landing-card-sub">Escolher um doente e abrir o respetivo acompanhamento digital.</span>
        <span class="gcwo-landing-card-cta">Procurar doente →</span>
      </button>
      <button type="button" class="gcwo-landing-card" id="gcwoCardPatologia">
        <span class="gcwo-landing-card-icon doc">${ICON_FLAG}</span>
        <span class="gcwo-landing-card-title">Patologias/Protocolos</span>
        <span class="gcwo-landing-card-sub">Consultar e gerir os protocolos de reabilitação.</span>
        <span class="gcwo-landing-card-cta">Abrir protocolos →</span>
      </button>
      <button type="button" class="gcwo-landing-card" id="gcwoCardCatalogo">
        <span class="gcwo-landing-card-icon cat">${ICON_GINASIO}</span>
        <span class="gcwo-landing-card-title">Catálogo de exercícios</span>
        <span class="gcwo-landing-card-sub">Gerir exercícios, imagens, equipamento e tempos de execução.</span>
        <span class="gcwo-landing-card-cta">Abrir catálogo →</span>
      </button>
      <button type="button" class="gcwo-landing-card" id="gcwoCardModelos" disabled title="Em breve — ainda não construído">
        <span class="gcwo-landing-card-icon rev">${ICON_DIAMOND}</span>
        <span class="gcwo-landing-card-title">Modelos de treino <span class="gcwo-landing-soon">Em breve</span></span>
        <span class="gcwo-landing-card-sub">Criar sessões e planos reutilizáveis para aplicar e adaptar rapidamente.</span>
      </button>
      </div>
    </section>
    ${patientPickerHtml()}
  `;

  _step1Destination = 'acompanhamento';
  _careEntryMode = null;
  wirePatientPicker();

  document.getElementById('gcwoCardPrescrever').addEventListener('click', () => {
    _step1Destination = 'acompanhamento';
    _careEntryMode = null;
    document.getElementById('gcwoPatientQuery').focus();
  });
  document.getElementById('gcwoCardCatalogo').addEventListener('click', () => {
    initCatalogo({ onVoltar: () => { loadExercisesCatalog(); renderLanding(); } });
  });
  document.getElementById('gcwoCardPatologia').addEventListener('click', () => abrirPatologia({ biblioteca: true }));
  mountClinicPicker(document.getElementById('gcwoLandingClinicPicker'), {
    clinics: clinicas, selected: _landing.clinicIds,
    onChange: ids => { _landing.clinicIds = ids; renderLanding(); document.querySelector('#gcwoLandingClinicPicker summary')?.focus(); }
  });


}

// Situação da linha — prioridade: feedback novo > a terminar/terminada > em curso
// (ponto 8 do briefing de 9 ago 2026). "Feedback novo" é uma aproximação: não existe
// ainda uma coluna "revisto pelo médico" em wo_prescriptions — usa-se um registo em
// wo_session_logs nos últimos 3 dias como sinal. Fica documentado para decidir depois
// se vale a pena a migração que acrescenta o campo real.
function situacaoLinha(row, now) {
  const TRES_DIAS_MS = 3 * 24 * 3600 * 1000;
  if (row.lastLogAt && (now - row.lastLogAt) < TRES_DIAS_MS) return { cls: 'feedback', label: 'Feedback novo' };
  if (row.expiresAt < now) return { cls: 'terminada', label: 'Terminada · por rever' };
  if (row.expiresAt - now < TRES_DIAS_MS) return { cls: 'aterminar', label: 'A terminar' };
  return { cls: 'curso', label: 'Em curso' };
}

function podeLerDiarioClinico() {
  if (window.__GC_IS_SUPERADMIN__) return true;
  if (String(G.role || '').toLowerCase() === 'medico') return true;
  return Object.values(G.myClinicRoles || {}).some(role => ['medico', 'super_admin'].includes(String(role || '').toLowerCase()));
}

function fmtDataHoraClinica(value) {
  if (!value) return '—';
  try { return new Date(value).toLocaleString('pt-PT', { dateStyle: 'medium', timeStyle: 'short' }); }
  catch (_) { return String(value); }
}

function tipoAtencaoMeta(tipo) {
  const mapa = {
    exercise_readiness: { rotulo: 'Exercício · Antes de começar', cls: 'exercise' },
    exercise_session: { rotulo: 'Exercício · Treino', cls: 'exercise' },
    diary_entry: { rotulo: 'Diário clínico', cls: 'diary' },
    intake_completed: { rotulo: 'Questionário concluído', cls: 'intake' },
  };
  return mapa[tipo] || { rotulo: tipo, cls: 'other' };
}

function renderLandingAttention() {
  const host = document.getElementById('gcwoAttentionHost');
  const count = document.getElementById('gcwoAttentionCount');
  if (!host || !_landing) return;
  if (_landing.attentionLoading) { host.innerHTML = '<div class="gcwo-muted" style="padding:14px 2px;">A carregar…</div>'; return; }
  if (_landing.attentionError) { host.innerHTML = `<div class="gcwo-muted" style="padding:14px 2px;">${escHtml(_landing.attentionError)}</div>`; return; }
  const termo = _landing.search.trim().toLowerCase();
  const items = _landing.attention.filter(item => !termo || (item.patientName || '').toLowerCase().includes(termo));
  if (count) count.textContent = `${items.length} registo${items.length === 1 ? '' : 's'}`;
  if (!items.length) { host.innerHTML = '<div class="gcwo-attention-empty">Sem novos registos clínicos para mostrar.</div>'; return; }
  host.innerHTML = `<div class="gcwo-attention-list">${items.map(item => {
    const meta = tipoAtencaoMeta(item.type);
    return `<article class="gcwo-attention-item">
      <span class="gcwo-attention-dot ${meta.cls}"></span>
      <div class="gcwo-attention-main"><strong>${escHtml(item.patientName)}</strong><span>${escHtml(meta.rotulo)} · ${escHtml(fmtDataHoraClinica(item.at))}</span><small>${escHtml(item.summary || '')}</small></div>
      <span class="gcwo-attention-new">NOVO</span>
      <button type="button" class="gcBtnOutline gcBtnSm" data-attention-open="${escAttr(item.key)}">Ver</button>
    </article>`;
  }).join('')}</div>`;
  host.querySelectorAll('[data-attention-open]').forEach(btn => btn.addEventListener('click', () => {
    const item = _landing.attention.find(row => row.key === btn.getAttribute('data-attention-open'));
    if (item) abrirAtencao(item);
  }));
}

function abrirFeedDoente(patientId, clinicId) {
  const params = new URLSearchParams({ patientId: patientId || '', sessionClinicId: clinicId || '' });
  window.open(`/modules/consulta/v2/consulta-completa/feed-doente.html?${params.toString()}`, '_blank', 'noopener');
}

function fecharModalClinico() { document.getElementById('gcwoClinicalViewer')?.remove(); }

function imprimirModalClinico() {
  const modal = document.getElementById('gcwoClinicalViewer');
  const titulo = modal?.querySelector('.gcwo-modal-head h3')?.textContent || 'Registo clínico';
  const subtitulo = modal?.querySelector('.gcwo-modal-head small')?.textContent || '';
  const corpo = modal?.querySelector('#gcwoClinicalBody')?.innerHTML || '';
  if (!modal || !corpo) return;
  const pagina = `<!doctype html><html lang="pt-PT"><head><meta charset="utf-8"><title>${escHtml(titulo)}</title><style>
    @page{size:A4;margin:16mm}*{box-sizing:border-box}body{margin:0;color:#0f172a;font:12px/1.45 Arial,sans-serif}.printbar{position:sticky;top:0;z-index:2;display:flex;justify-content:flex-end;padding:10px 16px;background:#0f2d52}.printbar button{padding:9px 16px;border:0;border-radius:7px;background:#fff;color:#0f2d52;font-weight:700;cursor:pointer}.page{max-width:900px;margin:0 auto;padding:22px}h1{margin:0;color:#0f2d52;font-size:20px}header{padding-bottom:12px;border-bottom:2px solid #0f2d52;margin-bottom:14px}header p{margin:4px 0 0;color:#64748b}.gcwo-readonly-note{display:none}.gcwo-answer-section{break-inside:avoid;margin:0 0 14px}.gcwo-answer-section h4{margin:0;padding:7px 9px;border-radius:5px;background:#edf2f7;color:#0f2d52;font-size:13px}.gcwo-answer-row{display:grid;grid-template-columns:42% 58%;gap:12px;padding:7px 9px;border-bottom:1px solid #e2e8f0;break-inside:avoid}.gcwo-answer-row span{color:#64748b}.gcwo-answer-row strong{font-weight:600;white-space:pre-wrap}.gcwo-diary-timeline{display:block}.gcwo-diary-timeline article{break-inside:avoid;margin-bottom:9px;padding:9px 11px;border:1px solid #e2e8f0;border-left:3px solid #0f8a74;border-radius:6px}.gcwo-diary-timeline time{color:#64748b;font-size:10px;font-weight:700}.gcwo-diary-timeline p{margin:5px 0 0;white-space:pre-wrap}.gcwo-diary-images{display:flex;gap:7px;flex-wrap:wrap;margin-top:7px}.gcwo-diary-images span{display:none}.gcwo-diary-images img{width:110px;height:82px;border-radius:5px;object-fit:cover}.muted{color:#94a3b8}@media print{.printbar{display:none}.page{max-width:none;margin:0;padding:0}body{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
  </style></head><body><div class="printbar"><button type="button" onclick="window.print()">Imprimir esta página</button></div><main class="page"><header><h1>${escHtml(titulo)}</h1><p>${escHtml(subtitulo)}</p></header>${corpo}</main></body></html>`;
  const url = URL.createObjectURL(new Blob([pagina], { type: 'text/html;charset=utf-8' }));
  const janela = window.open(url, '_blank');
  if (!janela) { URL.revokeObjectURL(url); alert('O navegador bloqueou a janela de impressão. Autorize janelas pop-up para este endereço.'); return; }
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

function criarModalClinico(titulo, subtitulo) {
  fecharModalClinico();
  const overlay = document.createElement('div');
  overlay.id = 'gcwoClinicalViewer'; overlay.className = 'gcwo-modal-overlay';
  overlay.innerHTML = `<div class="gcwo-modal gcwo-clinical-modal"><div class="gcwo-modal-head"><div><h3>${escHtml(titulo)}</h3><small>${escHtml(subtitulo || '')}</small></div><button type="button" class="gcwo-print-btn" id="gcwoClinicalPrint">Imprimir</button><button type="button" id="gcwoClinicalClose" title="Fechar">${ICON_CLOSE}</button></div><div class="gcwo-modal-body" id="gcwoClinicalBody"><div class="gcwo-muted">A carregar…</div></div></div>`;
  overlay.addEventListener('click', event => { if (event.target === overlay) fecharModalClinico(); });
  document.body.appendChild(overlay);
  document.getElementById('gcwoClinicalClose')?.addEventListener('click', fecharModalClinico);
  document.getElementById('gcwoClinicalPrint')?.addEventListener('click', imprimirModalClinico);
  return document.getElementById('gcwoClinicalBody');
}

function respostaClinicaHtml(value) {
  if (value == null || value === '') return '<span class="muted">Sem resposta</span>';
  if (Array.isArray(value)) return escHtml(value.join(', '));
  if (typeof value === 'object') {
    if ('v' in value) {
      const principal = Array.isArray(value.v) ? value.v.join(', ') : value.v;
      return escHtml([principal, value.outro_texto].filter(Boolean).join(' · '));
    }
    return escHtml(Object.entries(value).map(([k, v]) => `${k}: ${v}`).join(' · '));
  }
  return escHtml(String(value));
}

async function abrirQuestionarioLeitura(item) {
  const body = criarModalClinico(`Questionário — ${item.patientName}`, `Concluído em ${fmtDataHoraClinica(item.at)} · apenas leitura`);
  try {
    const [{ data: respostas, error }, configModule] = await Promise.all([
      window.sb.from('intake_responses').select('question_id,answer,updated_at').eq('token_id', item.sourceId),
      import(`../../intake/configs/${item.questionnaireType}.js`),
    ]);
    if (error) throw error;
    const cfg = configModule.default;
    const porId = new Map((respostas || []).map(r => [r.question_id, r.answer]));
    body.innerHTML = `<div class="gcwo-readonly-note">Histórico protegido: este ecrã não altera nem elimina respostas.</div>${(cfg.seccoes || []).map(sec => {
      const perguntas = (sec.perguntas || []).filter(p => porId.has(p.id));
      if (!perguntas.length) return '';
      return `<section class="gcwo-answer-section"><h4>${escHtml(sec.titulo)}</h4>${perguntas.map(p => `<div class="gcwo-answer-row"><span>${escHtml(p.label)}</span><strong>${respostaClinicaHtml(porId.get(p.id))}</strong></div>`).join('')}</section>`;
    }).join('')}`;
  } catch (error) {
    console.error('[prescricao] falha a ler questionário:', error);
    body.innerHTML = '<div class="gcwo-muted">Não foi possível abrir as respostas deste questionário.</div>';
  }
}

async function abrirDiarioLeitura(item) {
  if (!podeLerDiarioClinico()) return;
  const body = criarModalClinico(`Diário clínico — ${item.patientName}`, 'Registos cronológicos · apenas leitura');
  const { data, error } = await window.sb.from('patient_diary_entries')
    .select('id,entered_at,raw_text,images').eq('patient_id', item.patientId).order('entered_at', { ascending: false }).limit(200);
  if (error) { console.error('[prescricao] falha a ler diário:', error); body.innerHTML = '<div class="gcwo-muted">Não foi possível abrir o diário clínico.</div>'; return; }
  body.innerHTML = `<div class="gcwo-readonly-note">Registos do doente. Este ecrã não permite editar ou apagar.</div><div class="gcwo-diary-timeline">${(data || []).map(row => `<article><time>${escHtml(fmtDataHoraClinica(row.entered_at))}</time><p>${escHtml(row.raw_text || 'Registo com imagem')}</p>${Array.isArray(row.images) && row.images.length ? `<div class="gcwo-diary-images">${row.images.map((path, index) => `<span data-diary-image="${escAttr(path)}">Imagem ${index + 1} a carregar…</span>`).join('')}</div>` : ''}</article>`).join('') || '<div class="gcwo-muted">Sem registos no diário.</div>'}</div>`;
  await Promise.all(Array.from(body.querySelectorAll('[data-diary-image]')).map(async host => {
    const path = host.getAttribute('data-diary-image');
    const { data: signed, error: signedError } = await window.sb.storage.from('patient-diary').createSignedUrl(path, 300);
    if (signedError || !signed?.signedUrl) { host.textContent = 'Imagem indisponível'; return; }
    host.innerHTML = `<a href="${escAttr(signed.signedUrl)}" target="_blank" rel="noopener"><img src="${escAttr(signed.signedUrl)}" alt="Imagem enviada pelo doente"></a>`;
  }));
}

function abrirAtencao(item) {
  if (item.type === 'intake_completed') { abrirQuestionarioLeitura(item); return; }
  if (item.type === 'diary_entry') { abrirDiarioLeitura(item); return; }
  const row = _landing.rows.find(r => r.patient?.id === item.patientId && r.id === item.prescriptionId);
  if (item.type === 'exercise_session' && row?.lastLog) { abrirFeedbackModal(row); return; }
  abrirFeedDoente(item.patientId, item.clinicId);
}

function openPatientCare(patientId, clinicId, mode) {
  if (!patientId || !clinicId) { window.alert('Não foi possível identificar o doente e a clínica.'); return; }
  if (typeof window.__gc_openAcompanhamentoPanel !== 'function') { window.alert('Não foi possível abrir o acompanhamento do doente.'); return; }
  if (_landing) {
    _landingReturnContext = {
      clinicIds: _landing.clinicIds ? [..._landing.clinicIds] : null,
      search: _landing.search, tab: _landing.tab,
      scrollTop: document.querySelector('.gc-content')?.scrollTop || 0,
    };
  }
  return window.__gc_openAcompanhamentoPanel(patientId, clinicId, { mode });
}

function renderLandingTableHost() {
  const host = document.getElementById('gcwoLandingTableHost');
  const countEl = document.getElementById('gcwoLandingCount');
  if (!host || !_landing) return;

  if (_landing.loading) {
    host.innerHTML = `<div class="gcwo-muted" style="padding:14px 2px;">A carregar…</div>`;
    return;
  }
  if (_landing.error) {
    host.innerHTML = `<div class="gcwo-muted" style="padding:14px 2px;">${escHtml(_landing.error)}</div>`;
    return;
  }
  const now = new Date();
  const termo = _landing.search.trim().toLowerCase();
  const linhas = _landing.rows
    .map(r => ({ ...r, situacao: situacaoLinha(r, now) }))
    .filter(r => !termo || (r.patient?.full_name || '').toLowerCase().includes(termo))
    .filter(r => {
      if (_landing.tab === 'aterminar') return r.situacao.cls === 'aterminar' || r.situacao.cls === 'terminada';
      if (_landing.tab === 'feedback') return r.situacao.cls === 'feedback';
      return true;
    });
  if (countEl) countEl.textContent = `${linhas.length} doente${linhas.length === 1 ? '' : 's'}`;

  if (!linhas.length) {
    host.innerHTML = `<div class="gcwo-muted" style="padding:14px 2px;">Sem doentes para mostrar aqui.</div>`;
    return;
  }

  host.innerHTML = `
    <div class="gcwo-tablewrap">
      <table class="gcwo-readtable gcwo-landing-table">
        <thead><tr>
          <th>Doente</th><th>Plano</th><th>Exercício</th><th>Diário</th><th>Questionário</th><th>Última atividade</th><th>Situação</th>
        </tr></thead>
        <tbody>
          ${linhas.map(r => `
            <tr data-rid="${escAttr(r.id)}" class="gcwo-landing-row">
              <td><button type="button" class="gcwo-clinical-link" aria-label="Abrir acompanhamento de ${escAttr(r.patient?.full_name || 'doente')}"><strong>${escHtml(r.patient?.full_name || '—')}</strong></button></td>
              <td class="muted">${escHtml(fmtIntervaloPlano(r.startDate, r.expiresAt))}</td>
              <td>${r.lastLog ? `<button type="button" class="gcwo-feedback-btn" data-feedback-rid="${escAttr(r.id)}">Ver treino</button>` : '<span class="muted">Sem treino</span>'}</td>
              <td>${podeLerDiarioClinico() ? (r.lastDiary ? `<button type="button" class="gcwo-clinical-link" data-diary-rid="${escAttr(r.id)}">${escHtml(fmtRelativo(new Date(r.lastDiary.entered_at)))}</button>` : '<span class="muted">Sem registo</span>') : '<span class="muted">Restrito</span>'}</td>
              <td>${r.lastIntake ? `<button type="button" class="gcwo-clinical-link" data-intake-rid="${escAttr(r.id)}">Respondido</button>` : '<span class="muted">—</span>'}</td>
              <td class="muted">${escHtml(fmtRelativo(r.lastActivityAt))}</td>
              <td><span class="gcwo-situacao-dot ${r.situacao.cls}"></span>${escHtml(r.situacao.label)}</td>
            </tr>`).join('')}
        </tbody>
      </table>
    </div>`;

  host.querySelectorAll('[data-rid]').forEach(tr => {
    tr.addEventListener('click', () => {
      const row = _landing.rows.find(x => x.id === tr.getAttribute('data-rid'));
      if (!row || !row.patient) return;
      openPatientCare(row.patient.id, row.clinicId);
    });
  });
  host.querySelectorAll('[data-feedback-rid]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const row = _landing.rows.find(x => x.id === btn.getAttribute('data-feedback-rid'));
      if (row?.lastLog) abrirFeedbackModal(row);
    });
  });
  host.querySelectorAll('[data-diary-rid]').forEach(btn => btn.addEventListener('click', event => {
    event.stopPropagation();
    const row = _landing.rows.find(x => x.id === btn.getAttribute('data-diary-rid'));
    if (row?.lastDiary) abrirDiarioLeitura({ patientId: row.patient.id, patientName: row.patient.full_name, at: row.lastDiary.entered_at });
  }));
  host.querySelectorAll('[data-intake-rid]').forEach(btn => btn.addEventListener('click', event => {
    event.stopPropagation();
    const row = _landing.rows.find(x => x.id === btn.getAttribute('data-intake-rid'));
    if (row?.lastIntake) abrirQuestionarioLeitura({ patientName: row.patient.full_name, at: row.lastIntake.completed_at || row.lastIntake.created_at, sourceId: row.lastIntake.id, questionnaireType: row.lastIntake.questionnaire_type });
  }));
}

function fecharFeedbackModal() {
  document.getElementById('gcwoFeedbackOverlay')?.remove();
}

function nomeEntradaFeedback(entrada, sessao) {
  const item = (sessao?.items || []).find(it => it.exercise_id === entrada.exercise_id);
  if (item) return item.name;
  const block = (sessao?.blocks || []).find(b => b.block_id === entrada.block_id);
  if (block) return block.name || block.label || 'Bloco';
  const walk = (sessao?.walks || []).find(w => w.walk_id === entrada.walk_id);
  return walk?.label || entrada.exercise_name || 'Exercício';
}

function renderSeriesFeedback(series) {
  if (!Array.isArray(series) || !series.length) return '';
  return `<div class="gcwo-feedback-series">${series.map((s, i) => {
    if (s.skipped) return `<div><b>Série ${i + 1}</b><span class="nao">Não realizada</span></div>`;
    const partes = [];
    if (s.reps != null) partes.push(`${escHtml(String(s.reps))} repetições`);
    if (s.load != null && s.load !== '') partes.push(`${escHtml(String(s.load))} kg`);
    if (s.duration_sec != null) partes.push(`${Math.round(Number(s.duration_sec) / 60 * 10) / 10} min`);
    return `<div><b>Série ${i + 1}</b><span>${partes.join(' · ') || 'Realizada'}</span></div>`;
  }).join('')}</div>`;
}

function abrirFeedbackModal(row) {
  fecharFeedbackModal();
  const log = row.lastLog;
  const sessao = (row.prescriptionData?.sessions || []).find(s => s.session_id === log.session_id);
  const entradas = Array.isArray(log.sets) ? log.sets : [];
  const feelLabels = ['—', 'Muito mal', 'Mal', 'Normal', 'Bem', 'Muito bem'];
  const overlay = document.createElement('div');
  overlay.id = 'gcwoFeedbackOverlay';
  overlay.className = 'gcwo-modal-overlay';
  overlay.addEventListener('click', (e) => { if (e.target === overlay) fecharFeedbackModal(); });
  overlay.innerHTML = `
    <div class="gcwo-modal">
      <div class="gcwo-modal-head"><h3>Resultado do treino</h3><button type="button" id="gcwoFeedbackClose" title="Fechar">${ICON_CLOSE}</button></div>
      <div class="gcwo-modal-body">
        <div class="gcwo-feedback-who"><strong>${escHtml(row.patient?.full_name || '')}</strong><span>${escHtml(sessao?.modality || 'Sessão')} · ${escHtml(new Date(log.logged_at).toLocaleString('pt-PT', { dateStyle: 'medium', timeStyle: 'short' }))}</span></div>
        <div class="gcwo-feedback-metrics">
          <div><b>${escHtml(String(log.rpe))}/10</b><span>Esforço</span></div>
          <div><b>${escHtml(String(log.feel))}/5</b><span>${escHtml(feelLabels[log.feel] || 'Bem-estar')}</span></div>
        </div>
        <div class="gcwo-feedback-list">${entradas.map(entrada => {
          const estado = entrada.status === 'as_prescribed' ? 'Como planeado' : entrada.status === 'skipped' ? 'Não realizado' : 'Alterado';
          const cls = entrada.status === 'as_prescribed' ? 'feito' : entrada.status === 'skipped' ? 'nao' : 'alterado';
          return `<div class="gcwo-feedback-item"><div class="gcwo-feedback-item-head"><strong>${escHtml(nomeEntradaFeedback(entrada, sessao))}</strong><span class="${cls}">${estado}</span></div>${renderSeriesFeedback(entrada.series)}</div>`;
        }).join('') || '<div class="gcwo-muted">Sem detalhe de exercícios neste registo.</div>'}</div>
        ${log.note ? `<div class="gcwo-feedback-note"><b>Nota do doente</b><br>${escHtml(log.note)}</div>` : ''}
        <div class="gcwo-feedback-images" id="gcwoFeedbackImages"><span>A carregar imagens privadas…</span></div>
      </div>
    </div>`;
  document.body.appendChild(overlay);
  document.getElementById('gcwoFeedbackClose').addEventListener('click', fecharFeedbackModal);
  carregarImagensFeedback(row.id, log.session_id);
}

async function carregarImagensFeedback(prescriptionId, sessionId) {
  const host = document.getElementById('gcwoFeedbackImages');
  if (!host) return;
  try {
    const body = new FormData();
    body.append('action', 'list');
    body.append('prescription_id', prescriptionId);
    const { data, error } = await window.sb.functions.invoke('wo-session-image', { body });
    if (error || !data?.ok) throw new Error('sem acesso');
    const images = (data.images || []).filter(image => image.session_id === sessionId && image.signed_url);
    if (!images.length) { host.innerHTML = '<span>Sem imagens associadas a este treino.</span>'; return; }
    host.innerHTML = `<b>Imagens do treino</b><div>${images.map((image, index) => `<a href="${escAttr(image.signed_url)}" target="_blank" rel="noopener"><img src="${escAttr(image.signed_url)}" alt="Imagem ${index + 1} enviada pelo doente"></a>`).join('')}</div>`;
  } catch (_) {
    host.innerHTML = '<span>Não foi possível carregar as imagens privadas.</span>';
  }
}

// Lê wo_prescriptions activas (filtradas por clínica visível ou escolhida) + o último
// registo de wo_session_logs por prescrição, para a tabela do ecrã inicial.
async function loadLandingRows() {
  const request = ++_landingRequest;
  const clinicas = G.clinics || [];
  const clinicIds = normalizeClinicIds(clinicas, _landing.clinicIds);

  if (!clinicIds.length) {
    _landing.rows = [];
    _landing.loading = false;
    renderLandingTableHost();
    return;
  }

  const { data, error } = await window.sb
    .from('wo_prescriptions')
    .select('id,patient_id,clinic_id,created_at,expires_at,status,data,patients(id,full_name,dob,hr_zone_formula,hr_zones_bpm),clinics(name)')
    .eq('status', 'active')
    .in('clinic_id', clinicIds)
    .order('created_at', { ascending: false })
    .limit(200);

  if (request !== _landingRequest) return;
  if (error) {
    console.error('[prescricao] falha a carregar prescrições activas:', error);
    _landing.error = 'Erro ao carregar a lista de doentes.';
    _landing.loading = false;
    renderLandingTableHost();
    return;
  }

  const rows = data || [];
  const ids = rows.map(r => r.id);
  const logsByRx = new Map();
  if (ids.length) {
    const { data: logs, error: logsErr } = await window.sb
      .from('wo_session_logs')
      .select('prescription_id, session_id, logged_at, rpe, feel, sets, note')
      .in('prescription_id', ids)
      .order('logged_at', { ascending: false });
    if (logsErr) {
      console.error('[prescricao] falha a carregar wo_session_logs:', logsErr);
    } else {
      (logs || []).forEach(l => {
        if (!logsByRx.has(l.prescription_id)) logsByRx.set(l.prescription_id, l);
      });
    }
  }

  if (request !== _landingRequest) return;
  _landing.rows = rows
    .filter(r => r.patients) // doente inativo/apagado — não mostra linha órfã
    .map(r => ({
      id: r.id,
      patient: r.patients,
      clinicName: r.clinics?.name || '',
      clinicId: r.clinic_id,
      // Início real do plano — vem de data.startDate (a data escolhida no calendário),
      // não de created_at (quando o registo foi gravado, que pode ser um dia antes de o
      // plano começar, ou continuar igual depois de o plano ser editado). Cai para
      // created_at só em registos antigos sem data.startDate gravado (9 ago 2026).
      startDate: r.data?.startDate ? dataDeIso(r.data.startDate) : new Date(r.created_at),
      expiresAt: new Date(r.expires_at),
      prescriptionData: r.data || {},
      lastLog: logsByRx.get(r.id) || null,
      lastLogAt: logsByRx.has(r.id) ? new Date(logsByRx.get(r.id).logged_at) : null,
    }));
  _landing.loading = false;
  renderLandingTableHost();
  await loadLandingAttention(clinicIds, request);
}

async function loadLandingAttention(clinicIds, request) {
  _landing.attentionLoading = true;
  renderLandingAttention();
  try {
    const prescriptionIds = _landing.rows.map(row => row.id);
    const canReadDiary = podeLerDiarioClinico();
    const [readinessRes, diaryRes, intakeRes] = await Promise.all([
      prescriptionIds.length
        ? window.sb.from('wo_session_readiness')
          .select('id,prescription_id,patient_id,clinic_id,feeling,has_symptoms,symptom_note,answered_at')
          .in('prescription_id', prescriptionIds).eq('has_symptoms', true).order('answered_at', { ascending: false }).limit(100)
        : Promise.resolve({ data: [], error: null }),
      canReadDiary
        ? window.sb.from('patient_diary_entries')
          .select('id,patient_id,clinic_id,entered_at,raw_text,images,patients(id,full_name)')
          .in('clinic_id', clinicIds).order('entered_at', { ascending: false }).limit(200)
        : Promise.resolve({ data: [], error: null }),
      window.sb.from('intake_tokens')
        .select('id,patient_id,clinic_id,questionnaire_type,status,completed_at,created_at,patients(id,full_name)')
        .in('clinic_id', clinicIds).eq('status', 'completed').order('completed_at', { ascending: false }).limit(100),
    ]);

    if (request !== _landingRequest) return;
    [readinessRes, diaryRes, intakeRes].forEach(result => {
      if (result.error) throw result.error;
    });
    const rowByPatient = new Map(_landing.rows.map(row => [row.patient?.id, row]));
    const latestDiaryByPatient = new Map();
    (diaryRes.data || []).forEach(entry => {
      if (!latestDiaryByPatient.has(entry.patient_id)) latestDiaryByPatient.set(entry.patient_id, entry);
    });
    const attention = [];
    (readinessRes.data || []).forEach(entry => {
      const row = rowByPatient.get(entry.patient_id);
      if (!row) return;
      attention.push({
        key: `readiness:${entry.id}`, type: 'exercise_readiness', sourceId: entry.id,
        prescriptionId: entry.prescription_id, patientId: entry.patient_id, clinicId: entry.clinic_id,
        patientName: row.patient.full_name, at: entry.answered_at,
        summary: entry.symptom_note || 'O doente indicou sintomas ou dor antes do treino.',
      });
    });
    _landing.rows.filter(row => row.lastLog).forEach(row => {
      const sets = Array.isArray(row.lastLog.sets) ? row.lastLog.sets : [];
      const alterado = sets.some(entry => entry.status && entry.status !== 'as_prescribed');
      if (!row.lastLog.note && !alterado && Number(row.lastLog.rpe || 0) < 8) return;
      attention.push({
        key: `session:${row.id}:${row.lastLog.session_id}`, type: 'exercise_session', sourceId: row.lastLog.session_id,
        prescriptionId: row.id, patientId: row.patient.id, clinicId: row.clinicId,
        patientName: row.patient.full_name, at: row.lastLog.logged_at,
        summary: row.lastLog.note || (alterado ? 'Treino realizado com alterações.' : `Esforço elevado: ${row.lastLog.rpe}/10.`),
      });
    });
    latestDiaryByPatient.forEach(entry => attention.push({
      key: `diary:${entry.id}`, type: 'diary_entry', sourceId: entry.id,
      patientId: entry.patient_id, clinicId: entry.clinic_id,
      patientName: entry.patients?.full_name || rowByPatient.get(entry.patient_id)?.patient?.full_name || 'Doente',
      at: entry.entered_at, summary: entry.raw_text || 'Novo registo com imagem.',
    }));
    (intakeRes.data || []).forEach(token => attention.push({
      key: `intake:${token.id}`, type: 'intake_completed', sourceId: token.id,
      patientId: token.patient_id, clinicId: token.clinic_id, questionnaireType: token.questionnaire_type,
      patientName: token.patients?.full_name || rowByPatient.get(token.patient_id)?.patient?.full_name || 'Doente',
      at: token.completed_at || token.created_at, summary: 'Respostas disponíveis para leitura clínica.',
    }));
    const latestIntakeByPatient = new Map();
    (intakeRes.data || []).forEach(token => { if (!latestIntakeByPatient.has(token.patient_id)) latestIntakeByPatient.set(token.patient_id, token); });
    _landing.rows.forEach(row => {
      row.lastDiary = latestDiaryByPatient.get(row.patient.id) || null;
      row.lastIntake = latestIntakeByPatient.get(row.patient.id) || null;
      const dates = [row.lastLogAt, row.lastDiary?.entered_at, row.lastIntake?.completed_at || row.lastIntake?.created_at].filter(Boolean).map(value => new Date(value));
      row.lastActivityAt = dates.length ? new Date(Math.max(...dates.map(value => value.getTime()))) : null;
    });
    _landing.attention = attention.sort((a, b) => new Date(b.at || 0) - new Date(a.at || 0));
  } catch (error) {
    if (request !== _landingRequest) return;
    console.error('[prescricao] falha a carregar fila de atenção:', error);
    _landing.attentionError = 'Não foi possível carregar todos os registos clínicos.';
  } finally {
    if (request !== _landingRequest) return;
    _landing.attentionLoading = false;
    renderLandingTableHost();
    renderLandingAttention();
    if (_restoreLandingScroll != null) {
      const top = _restoreLandingScroll;
      _restoreLandingScroll = null;
      requestAnimationFrame(() => { const content = document.querySelector('.gc-content'); if (content) content.scrollTop = top; });
    }
  }
}

/* ================================================================
   PASSO 1 — clínica (cartões) + pesquisa/seleção de doente
   ================================================================ */
// A pesquisa já não pede a clínica primeiro (decisão de 9 ago 2026): a RPC
// search_patients_v2 nunca filtrou por p_clinic_id — só o usava para ordenar
// (in_target_clinic). Já procura em todas as clínicas do utilizador (a RLS de
// `patients`/`patient_clinic` é que continua a limitar quem aparece). Por isso a
// clínica de cada doente sai da própria pesquisa (active_clinic_id) e fica escrita
// ao lado do nome — só se define _state.clinicId quando se escolhe o doente.
function renderStep1() {
  const root = document.getElementById('gcwoPrescricaoRoot');
  if (!root) return;

  root.innerHTML = `
    <div class="gc-page-header">
      <div>
        <button type="button" class="gcwo-backlink" id="gcwoBackToLanding">← Exercício</button>
        <div class="gc-page-title">Escolher doente</div><div class="gc-page-sub">${_step1Destination === 'acompanhamento' ? 'Abrir configuração do acompanhamento' : 'Nova prescrição'}</div>
      </div>
      ${topActionsHtml()}
    </div>
    ${patientPickerHtml()}
  `;
  wireTopActions();
  document.getElementById('gcwoBackToLanding').addEventListener('click', () => renderLanding());

  wirePatientPicker({ focus: true });
}

function campoPesquisaPrescricao(id, label, placeholder, value = '') {
  return `<label class="gcwo-search-control">
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="10.8" cy="10.8" r="6.3"/><path d="m16 16 4 4"/></svg>
    <input id="${escAttr(id)}" type="search" aria-label="${escAttr(label)}" placeholder="${escAttr(placeholder)}" value="${escAttr(value)}" autocomplete="off" spellcheck="false">
  </label>`;
}

function patientPickerHtml() {
  return `    <div class="gcwo-step1-wrap gcwo-inline-patient-picker">
      <div class="gcwo-step1-card">
        <p class="gcwo-step1-intro">Selecione o doente para abrir a ligação, os módulos e o acompanhamento.</p>

        ${campoPesquisaPrescricao('gcwoPatientQuery', 'Procurar doente', 'Nome, SNS, NIF ou telefone')}
        <div id="gcwoPatientResults" class="gcwo-results" style="display:none;"></div>
      </div>
    </div>`;
}

function wirePatientPicker({ focus = false, onChoose = null } = {}) {
  const input = document.getElementById('gcwoPatientQuery');
  const resHost = document.getElementById('gcwoPatientResults');
  if (focus) input.focus();

  let timer = null;
  let searchVersion = 0;
  input.addEventListener('input', () => {
    if (timer) clearTimeout(timer);
    searchVersion++;
    timer = setTimeout(() => runPatientSearch(input.value), 250);
  });

  async function runPatientSearch(term) {
    const version = ++searchVersion;
    term = (term || '').trim();
    if (term.length < 2) {
      resHost.style.display = 'none';
      resHost.innerHTML = '';
      return;
    }
    resHost.style.display = 'block';
    resHost.innerHTML = `<div class="gcwo-muted">A pesquisar…</div>`;

    const { data, error } = await window.sb.rpc('search_patients_v2', {
      p_clinic_id: _state.clinicId || null,
      p_term: term,
      p_limit: 15,
    });

    if (!input.isConnected || version !== searchVersion) return;

    if (error) {
      console.error('[prescricao] search_patients_v2 falhou:', error);
      resHost.innerHTML = `<div class="gcwo-muted">Erro na pesquisa.</div>`;
      return;
    }

    const results = Array.isArray(data) ? data : [];
    if (!results.length) {
      resHost.innerHTML = `<div class="gcwo-muted">Sem resultados.</div>`;
      return;
    }

    const clinicas = G.clinics || [];
    resHost.innerHTML = results.map(p => {
      const clinicaNome = clinicas.find(c => c.id === p.active_clinic_id)?.name || '';
      return `
      <button type="button" class="gcwo-result-item" data-pid="${escAttr(p.id)}">
        <span class="gcwo-result-name">${escHtml(p.full_name)}</span>
        <span class="gcwo-result-meta">
          ${p.dob ? new Date(p.dob).toLocaleDateString('pt-PT') : '—'}${p.phone ? ' · ' + escHtml(p.phone) : ''}
          ${clinicaNome ? ` · <span class="gcwo-result-clinic">${escHtml(clinicaNome)}</span>` : ''}
        </span>
      </button>`;
    }).join('');

    resHost.querySelectorAll('[data-pid]').forEach(btn => {
      btn.addEventListener('click', () => {
        const pid = btn.getAttribute('data-pid');
        const p = results.find(r => r.id === pid);
        if (!p) return;
        const selectedClinicId = p.active_clinic_id || _state.clinicId;
        if (onChoose) { onChoose(p, selectedClinicId); return; }
        if (_step1Destination === 'acompanhamento') {
          if (!selectedClinicId) {
            alert('Este doente não tem uma clínica ativa identificada.');
            return;
          }
          if (typeof window.__gc_openAcompanhamentoPanel !== 'function') {
            alert('Não foi possível abrir a configuração do acompanhamento.');
            return;
          }
          openPatientCare(p.id, selectedClinicId, _careEntryMode);
          return;
        }
        _state.patient = p;
        _state.clinicId = selectedClinicId;
        _state.disponibilidadeTreino = null;
        _disponibilidadeQuestionario = null;
        _panelDraft = null; _panelIsNovo = false; _pendingSlot = null; // doente novo — nunca herdar edição do doente anterior
        _loadingPlanoActivo = true;
        renderStep2();
        Promise.all([carregarPlanoActivoSeExistir(), carregarZonaPerfis(), carregarDisponibilidadeQuestionario()]).finally(() => {
          _loadingPlanoActivo = false;
          // Só depois do plano activo (se existir) já ter resolvido startDate/sessions — a(s)
          // sessão(ões) vinda(s) de "Patologias/Protocolos" (EX-07) caem na janela certa.
          aplicarPatologiaPendenteAoEstado();
          renderStep2Body();
        });
      });
    });
  }
}

/* ── Cabeçalho do doente — idade + restrições em chips numa linha ── */
function renderPatientBanner() {
  return `
    <div class="gcwo-patient-banner">
      <div class="gcwo-restricoes-line" id="gcwoRestricoesLine">${restricoesLineHtml()}</div>
      <button type="button" class="gcwo-restricoes-editbtn" id="gcwoRestricoesEditBtn" title="Editar restrições">${ICON_PENCIL}<span>Editar restrições</span></button>
    </div>
    <div class="gcwo-restricoes-editor" id="gcwoRestricoesEditor" ${_state.restricoesEditing ? '' : 'hidden'}>
      <div class="gcwo-chips" id="gcwoRestricoesChips">
        ${RESTRICOES_PREDEFINIDAS.map(r => `
          <button type="button" class="gcwo-chip${_state.restricoesPredefinidas.includes(r) ? ' on' : ''}" data-restr="${escAttr(r)}">${escHtml(r)}</button>
        `).join('')}
      </div>
      <textarea id="gcwoRestricoesTexto" rows="2" placeholder="Outras restrições, em texto livre…">${escHtml(_state.restricoesTexto)}</textarea>
      <div class="gcwo-restricoes-editor-actions">
        <button type="button" class="gcBtnGhost gcBtnSm" id="gcwoRestricoesFechar">Concluído</button>
      </div>
    </div>`;
}
function restricoesLineHtml() {
  const restr = restricoesAtuais();
  return restr.length
    ? restr.map(r => `<span class="gcwo-restr-chip">${escHtml(r)}</span>`).join('')
    : `<span class="gcwo-muted">Sem restrições registadas.</span>`;
}
function refreshRestricoesLine() {
  const el = document.getElementById('gcwoRestricoesLine');
  if (el) el.innerHTML = restricoesLineHtml();
}
function wirePatientBanner() {
  document.getElementById('gcwoRestricoesEditBtn').addEventListener('click', () => {
    _state.restricoesEditing = !_state.restricoesEditing;
    document.getElementById('gcwoRestricoesEditor').hidden = !_state.restricoesEditing;
  });
  document.getElementById('gcwoRestricoesFechar').addEventListener('click', () => {
    _state.restricoesEditing = false;
    document.getElementById('gcwoRestricoesEditor').hidden = true;
  });
  document.getElementById('gcwoRestricoesTexto').addEventListener('input', (e) => {
    _state.restricoesTexto = e.target.value;
    refreshRestricoesLine();
  });
  document.getElementById('gcwoRestricoesChips').querySelectorAll('[data-restr]').forEach(chip => {
    chip.addEventListener('click', () => {
      const r = chip.getAttribute('data-restr');
      const idx = _state.restricoesPredefinidas.indexOf(r);
      if (idx >= 0) _state.restricoesPredefinidas.splice(idx, 1);
      else _state.restricoesPredefinidas.push(r);
      chip.classList.toggle('on');
      refreshRestricoesLine();
    });
  });
}

/* ── Datas do plano — início/fim/revisão reais (Fase A, 9 ago 2026) ──────
   Substitui as chips "2/3/4 semanas": já não há uma duração fixa, há datas reais.
   O calendário passa a mostrar-se sempre (ver renderCalendarMode) — escolher datas
   aqui só ajusta a janela, nunca é uma condição para o calendário aparecer. */
function renderDatasPlanoSection() {
  return `
    <div class="gcwo-plan-settings">
      <div class="gcwo-settings-head">
        <div><h2 class="gcwo-section-title">Configuração do plano</h2><p>Defina o período e a validade do acesso do doente.</p></div>
        <div class="gcwo-plan-summary" id="gcwoDuracaoInfo">${escHtml(fmtJanelaPlanoIso(_state.startDate, _state.endDate))}</div>
      </div>
      <div class="gcwo-settings-grid">
        <div class="gcwo-settings-group">
          <span class="gcwo-settings-label">Período do plano</span>
          <div class="gcwo-datasplano-row">
            <label class="gcwo-field"><span>Início</span><input type="date" id="gcwoDataInicio" value="${_state.startDate}"></label>
            <label class="gcwo-field"><span>Fim</span><input type="date" id="gcwoDataFim" value="${_state.endDate}" min="${_state.startDate}"></label>
            <label class="gcwo-field"><span>Revisão <small>opcional</small></span><input type="date" id="gcwoDataRevisao" value="${_state.dataRevisao || ''}"></label>
          </div>
          ${sessoesForaDoPeriodo(_state.sessions, _state.startDate, _state.endDate).length ? `<p class="gcwo-erro" role="alert">${sessoesForaDoPeriodo(_state.sessions, _state.startDate, _state.endDate).length} sessões fora do período. Serão revistas ao guardar o plano.</p>` : ''}
        </div>
        <div class="gcwo-settings-group gcwo-link-settings">
          <span class="gcwo-settings-label">Acesso do doente</span>
          <div class="gcwo-datasplano-row">
            <label class="gcwo-field"><span>Link válido até · inclusive</span><input type="date" id="gcwoDataValidadeLink" value="${_state.linkExpiryDate || ''}"></label>
            ${_state.activePrescriptionId ? '<button type="button" class="gcBtnGhost" id="gcwoRenovarAcesso">Renovar apenas o acesso</button>' : ''}
          </div>
          <div class="gcwo-link-hint">Validade independente das datas dos treinos. Às 23:59 desta data (Lisboa), o acesso termina; o programa completo mantém-se guardado.</div>
          <span id="gcwoRenovarEstado" class="gcwo-link-hint" role="status"></span>
        </div>
        ${_embeddedCare ? (_state.activePrescriptionId ? '<button type="button" id="gcwoTerminarPlano" class="gcBtnDanger">Terminar plano</button>' : '') : renderEstadoPlanoGroup()}
      </div>
    </div>`;
}
// Estado do plano + Terminar/Guardar, na mesma faixa do período (antes ficava num bloco por
// baixo do calendário). Mesmos ids e handlers de sempre — só mudou de sítio.
function renderEstadoPlanoGroup() {
  if(_embeddedCare)return `<div class="gcwo-plan-savebar"><span id="gcwoPlanSaveState">${haSessoesPorGravar()?'Alterações por guardar':'Todas as alterações guardadas'}</span><button type="button" id="gcwoGerar" class="gcBtnSuccess" ${hasSessionComExercicios()?'':'disabled'}>Guardar plano</button><span id="gcwoGerarErro" class="gcwo-erro" role="alert"></span></div>`;
  return `
        <div class="gcwo-settings-group gcwo-estado-settings">
          <span class="gcwo-settings-label">Estado</span>
          <div class="gcwo-estado-row">
            <strong class="gcwo-estado-plano">${_returnToAcompanhamento ? 'Pronto para guardar?' : (_state.activePrescriptionId ? 'Plano em curso' : 'Plano pronto?')}</strong>
            <div class="gcwo-generate-actions">
              ${_state.activePrescriptionId ? '<button type="button" id="gcwoTerminarPlano" class="gcBtnDanger">Terminar plano</button>' : ''}
              <button type="button" id="gcwoGerar" class="gcBtnSuccess" ${hasSessionComExercicios() ? '' : 'disabled'} title="${hasSessionComExercicios() ? '' : 'Adiciona pelo menos uma sessão com conteúdo para criar o plano.'}">${labelBotaoGerar()}</button>
            </div>
          </div>
          <span id="gcwoGerarErro" class="gcwo-erro"></span>
          <span id="gcwoPorGravarAviso" class="gcwo-porgravar-aviso" style="display:${haSessoesPorGravar() ? '' : 'none'}">⚠ As sessões do calendário só ficam realmente gravadas depois de guardar o plano.</span>
        </div>`;
}
// Datas do programa e validade do acesso são independentes.
function isoLisboa(timestamp) {
  if (!timestamp) return null;
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(timestamp));
  const v = Object.fromEntries(parts.map(p => [p.type, p.value]));
  return `${v.year}-${v.month}-${v.day}`;
}
// O período da prescrição é inclusivo e independente da validade do link.
function sessoesForaDoPeriodo(sessions, inicio, fim) {
  return (sessions || []).filter(s => !s.date || s.date < inicio || s.date > fim);
}
function guardarSessoesRetiradasPorPeriodo(anteriores, retiradas) {
  const porId = new Map((anteriores || []).map(s => [s.session_id, s]));
  retiradas.forEach(s => porId.set(s.session_id, s));
  return [...porId.values()];
}
function confirmarPeriodoPlano(inicio, fim) {
  const fora = sessoesForaDoPeriodo(_state.sessions, inicio, fim);
  if (fora.length && !window.confirm(
    'Existem ' + fora.length + ' sessões fora do período de ' + fmtDataPtIso(inicio) + ' a ' + fmtDataPtIso(fim) +
    '.\n\nRetirar estas sessões da programação ativa? O histórico e os registos do doente serão preservados. A alteração só será guardada ao carregar em Guardar plano.'
  )) return false;
  if (fora.length) {
    const ids = new Set(fora.map(s => s.session_id));
    _state.archivedPeriodSessions = guardarSessoesRetiradasPorPeriodo(_state.archivedPeriodSessions, fora);
    _state.sessions = _state.sessions.filter(s => !ids.has(s.session_id));
  }
  _state.startDate = inicio;
  _state.endDate = fim;
  return true;
}
function wireDatasPlanoSection() {
  const disclosure=document.getElementById('gcwoPlanSettings');if(disclosure)disclosure.addEventListener('toggle',()=>{if(disclosure.isConnected)_planSettingsExpanded=disclosure.open;});
  document.getElementById('gcwoRenovarAcesso')?.addEventListener('click', renovarApenasAcesso);
  document.getElementById('gcwoDataInicio').addEventListener('change', (e) => {
    if (!e.target.value) return;
    const inicio = e.target.value;
    const fim = _state.endDate < inicio ? addDiasIso(inicio, 27) : _state.endDate;
    confirmarPeriodoPlano(inicio, fim);
    renderStep2Body();
  });
  document.getElementById('gcwoDataFim').addEventListener('change', (e) => {
    if (!e.target.value || e.target.value < _state.startDate) { renderStep2Body(); return; }
    confirmarPeriodoPlano(_state.startDate, e.target.value);
    renderStep2Body();
  });
  document.getElementById('gcwoDataRevisao').addEventListener('change', (e) => {
    _state.dataRevisao = e.target.value || null;
    updateGerarButtonState();
  });
  document.getElementById('gcwoDataValidadeLink')?.addEventListener('change', (e) => {
    _state.linkExpiryMode = 'selected_date';
    _state.linkExpiryDate = e.target.value || null;
    updateGerarButtonState();
  });
}

function ultimoDiaPrescrito() {
  return (_state.sessions || []).map(s => s.date).filter(Boolean).sort().at(-1) || null;
}

/* ================================================================
   PASSO 2 — plano semanal
   ================================================================ */
function renderStep2() {
  const root = document.getElementById('gcwoPrescricaoRoot');
  if (!root) return;
  if (_criarTreino) { ctFecharEditorSemGuardar(); _criarTreino = null; } // sair do Criar treino descarta a proposta

  if (_embeddedCare) {
    root.innerHTML = `<div class="gcwo-step2-shell gcwo-care-editor"><div class="gcwo-care-tools"><button type="button" class="gcBtnGhost" id="gcwoVerHistorico">Planos anteriores</button>${renderPatientBanner()}</div><div id="gcwoStep2Body"></div></div>`;
    document.getElementById('gcwoVerHistorico').onclick = openHistoryModal;
    wirePatientBanner();
    _patientMainTab = 'prescription';
    renderStep2Body();
    return;
  }

  const p = _state.patient;
  const idade = calcIdade(p.dob);
  // _panelDraft/_pendingSlot NÃO se reiniciam aqui — renderStep2() é chamado outra vez
  // ao voltar do Catálogo (topActionsHtml) a meio de uma edição, e essa edição tem de
  // sobreviver à viagem (o comportamento de sempre, antes dos 2 modos).

  root.innerHTML = `
    <div class="gcwo-step2-shell">
    <div class="gc-page-header gcwo-patient-header">
      <div class="gcwo-patient-main">${_returnToAcompanhamento ? '<button type="button" class="gcwo-backlink acompanhamento" id="gcwoStep2BackToAcompanhamento">← Voltar ao acompanhamento do doente</button>' : ''}<div class="gc-page-eyebrow">Prescrição de exercício</div><div class="gcwo-patient-name-row"><div class="gc-page-title">${escHtml(p.full_name)}</div><span class="gcwo-patient-age">${idade != null ? `${idade} anos` : 'Idade não indicada'}</span><button type="button" class="gcwo-linkbtn" id="gcwoVerHistorico">Planos anteriores</button>${renderPatientBanner()}</div></div>
      ${topActionsHtml(`
        <button type="button" class="gcBtnGhost" id="gcwoTrocarDoente">Escolher doente</button>
      `, false, false)}
    </div>

    <div class="gcwo-patient-main-tabs" role="tablist" aria-label="Áreas da ficha de exercício">
      <button type="button" role="tab" data-patient-main-tab="prescription" class="${_patientMainTab === 'prescription' ? 'on' : ''}">Prescrição</button>
      <button type="button" role="tab" data-patient-main-tab="followup" class="${_patientMainTab === 'followup' ? 'on' : ''}">Acompanhamento<span class="gcwo-main-tab-dot" title="Existem resultados de treino" ${_patientHasFeedback ? '' : 'hidden'}></span></button>
    </div>
    <div id="gcwoStep2Body"></div>
    </div>
  `;

  wireTopActions();
  wirePatientBanner();
  wirePatientMainTabs();
  document.getElementById('gcwoStep2BackToAcompanhamento')?.addEventListener('click', () => {
    if (haSessoesPorGravar() && !window.confirm('Há sessões no calendário que ainda não foram gravadas — se saíres agora, perdem-se.\n\nSair mesmo assim?')) return;
    window.__gc_openAcompanhamentoPanel(_returnToAcompanhamento.patientId, _returnToAcompanhamento.clinicId);
  });
  document.getElementById('gcwoVerHistorico').addEventListener('click', () => openHistoryModal());
  document.getElementById('gcwoTrocarDoente').addEventListener('click', () => {
    closeHistoryModal();
    _returnToAcompanhamento = null; // doente escolhido à mão deixa de ter ligação ao acompanhamento de que se partiu
    _state.patient = null;
    _state.zonaPerfis = zonaPerfisVazio();
    _state.restricoesPredefinidas = [];
    _state.restricoesTexto = '';
    _state.restricoesEditing = false;
    _state.startDate = isoAmanha();
    _state.endDate = addDiasIso(_state.startDate, 27);
    _state.dataRevisao = null;
    _state.sessions = [];
    _state.archivedPeriodSessions = [];
    _state.activePrescriptionId = null;
    _patientHasFeedback = false;
    renderStep1();
  });

  renderStep2Body();
}

// Só isto troca entre "calendário" (modo 1) e "edição em ecrã inteiro" (modo 2) —
// cabeçalho e ficha do doente ficam sempre visíveis, por cima (decisão de 9 ago 2026).
// A condição de qual modo mostrar é _panelDraft/_pendingSlot — não há uma 3ª variável
// de "modo actual" para manter sincronizada à parte.
/* ── "Criar treino" — camada simples para construir as MESMAS sessões da prescrição ──
   Tudo aqui é estado temporário (_criarTreino): nada toca em _state.sessions até
   "Adicionar à prescrição", e nada é gravado na BD (isso continua a ser "Guardar plano").
   Reutiliza: wo_exercises (_state.exercisesCatalog), novaSessaoSkeleton, novoItemDeExercicio,
   o painel de sessão existente (renderPanel, via _panelDestino) e copiarSessaoParaData. ── */
let _criarTreino = null;
const CT_MINUTOS = [10, 15, 20, 30, 45, 60];
const CT_TIPOS = [
  { value: 'exercicios', label: 'Força / exercícios', modality: 'Ginásio', kind: 'list' },
  { value: 'caminhada', label: 'Caminhada', modality: 'Caminhada', kind: 'walk' },
  { value: 'corrida', label: 'Corrida', modality: 'Corrida', kind: 'card' },
  { value: 'ciclismo', label: 'Ciclismo', modality: 'Ciclismo', kind: 'card' },
  { value: 'natacao', label: 'Natação', modality: 'Natação', kind: 'card' },
];
function ctTipoAtual(ct) {
  return CT_TIPOS.find(t=>t.value===ct.tipo) || (ct.tipo==='circuito'
    ? {value:'circuito',label:'Circuito',modality:'Circuito',kind:'circuit'}
    : CT_TIPOS[0]);
}
const CT_GRUPOS = ['Todos', 'Criar hábitos', 'Força', 'Mobilidade', 'Recuperação', 'Corpo inteiro'];
const CT_ZONAS = ['Membro Superior', 'Membro Inferior', 'Core', 'Corpo Inteiro'];
const CT_OBJETIVOS = ['Fortalecimento', 'Mobilidade / Alongamento', 'Cardiovascular', 'Propriocepção / Equilíbrio'];
const CT_EQUIP_SEM = ['Peso Corporal', 'Sem equipamento'];
const CT_MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
// Treinos rápidos: só critérios de selecção sobre o catálogo real (wo_exercises) —
// nenhum exercício é inventado. Sem tabela de modelos nesta fase.
// `dose` é só destes modelos (não altera os valores por defeito do catálogo): séries,
// repetições (ou segundos, em exercícios por tempo) e descansos, escolhidos para a duração
// estimada ficar próxima da anunciada. O médico pode editar tudo depois.
const CT_MODELOS = [
  { id: 'comecar', nome: 'Começar a mexer', grupos: ['Criar hábitos', 'Corpo inteiro'], min: 10, resumo: 'Corpo inteiro · Casa · Sem equipamento',
    dose: { sets: 2, reps: 10, hold: 30, rest_set: 30, rest_next: 45 },
    filtro: { locais: ['Casa'], equipamento: CT_EQUIP_SEM, distribuir: ['Membro Inferior', 'Membro Superior', 'Core', 'Corpo Inteiro'] } },
  { id: 'mobilidade', nome: 'Mobilidade diária', grupos: ['Mobilidade', 'Criar hábitos'], min: 10, resumo: 'Corpo inteiro · Casa',
    dose: { sets: 2, reps: 10, hold: 30, rest_set: 20, rest_next: 30 },
    filtro: { objetivos: ['Mobilidade / Alongamento'], locais: ['Casa'] } },
  { id: 'core', nome: 'Core rápido', grupos: ['Força'], min: 10, resumo: 'Abdómen/Core · Casa',
    dose: { sets: 2, reps: 12, hold: 30, rest_set: 30, rest_next: 45 },
    filtro: { categorias: ['Core'], locais: ['Casa'] } },
  { id: 'forca', nome: 'Força — início', grupos: ['Força', 'Corpo inteiro'], min: 15, resumo: 'Corpo inteiro · Casa ou Ginásio',
    dose: { sets: 3, reps: 10, hold: 30, rest_set: 45, rest_next: 60 },
    filtro: { objetivos: ['Fortalecimento'], locais: ['Casa', 'Ginásio'], distribuir: ['Membro Inferior', 'Membro Superior', 'Core'] } },
  { id: 'recuperacao', nome: 'Recuperação ativa', grupos: ['Recuperação'], min: 10, resumo: 'Mobilidade e equilíbrio · Casa',
    dose: { sets: 2, reps: 10, hold: 30, rest_set: 20, rest_next: 30 },
    filtro: { objetivos: ['Mobilidade / Alongamento', 'Propriocepção / Equilíbrio'], locais: ['Casa'], contextos: ['Reabilitação'] } },
  { id: 'equilibrio', nome: 'Equilíbrio', grupos: ['Recuperação'], min: 10, resumo: 'Propriocepção · Casa',
    dose: { sets: 2, reps: 10, hold: 30, rest_set: 20, rest_next: 30 },
    filtro: { objetivos: ['Propriocepção / Equilíbrio'], locais: ['Casa'] } },
];

function ctFmtDia(iso) { const d = dataDeIso(iso); return `${d.getUTCDate()} ${CT_MESES[d.getUTCMonth()]}`; }
function ctFmtIntervalo(a, b) { return `${ctFmtDia(a)} – ${ctFmtDia(b)} ${dataDeIso(b).getUTCFullYear()}`; }
// Semanas visuais sempre Segunda → Domingo; o plano efectivo vai de `inicio` a `fim`
// (dias fora desse intervalo aparecem, mas não recebem treinos).
function ctDataDoDia(d, w = 0) { return addDiasIso(segundaFeiraDeIso(_criarTreino.inicio), w * 7 + d); }
function ctDomingoDaSemana(w) { return ctDataDoDia(6, w); }
function ctNoPlano(iso) { return iso >= _criarTreino.inicio && iso <= _criarTreino.fim; }
function ctSemanaVazia() { return { disp: Array(7).fill(null), dias: Array.from({ length: 7 }, () => []) }; } // disp null = herda da semana anterior
// Ajusta o número de semanas para cobrir `fim`; semanas novas herdam a disponibilidade.
function ctAjustarSemanas() {
  const ct = _criarTreino;
  if (ct.fim < ct.inicio) ct.fim = ct.inicio;
  const n = Math.max(1, Math.ceil(diasEntreInclusivo(segundaFeiraDeIso(ct.inicio), ct.fim) / 7));
  while (ct.semanas.length < n) {
    const w = ct.semanas.length, semana = ctSemanaVazia();
    semana.disp = semana.disp.map((dia, d) => ct.disponibilidadeBase?.porData?.[ctDataDoDia(d, w)] ? { ...ct.disponibilidadeBase.porData[ctDataDoDia(d, w)] } : null);
    ct.semanas.push(semana);
  }
  ct.semanas.length = n;
  if (ct.editar?.alvo === 'slot' && ct.editar.w >= n) ctFecharEditorSemGuardar();
}
function ctDefinirSemanas(n) { _criarTreino.fim = ctDomingoDaSemana(n - 1); ctAjustarSemanas(); }
function ctDisp(w, d) {
  const sem = _criarTreino.semanas;
  for (let i = w; i >= 0; i--) if (sem[i].disp[d]) return sem[i].disp[d];
  return { ativo: true, min: 30, local: 'Casa' };
}
function ctSetDisp(w, d, alteracao) { _criarTreino.semanas[w].disp[d] = { ...ctDisp(w, d), ...alteracao }; }

// Duração prevista (min), com as funções de cálculo que o editor já usa por modalidade.
function ctMinutosSessao(s) {
  let seg = 0;
  if(s.strength_blocks)return Math.round(tempoForca(s.strength_blocks).seconds/60);
  if (s.kind === 'list') seg = duracaoEstimadaSessao(s);
  else if (s.kind === 'walk') seg = (s.walks || []).reduce((t, w) => t + (Number(w.duration_sec) || 0), 0);
  else if (s.kind === 'card') seg = calcularCargaPorZona(s).totalGeral;
  else if (s.kind === 'circuit') seg = calcularTempoTotalCircuito(s).total;
  return Math.round(seg / 60);
}
function ctTempoPorCalcular(s) {
  if(s.strength_blocks)return !!erroForca(s.strength_blocks)||tempoForca(s.strength_blocks).incomplete;
  return s.kind === 'list' ? (s.items || []).some(it=>!doseCatalogoDefinida(it)) : s.kind === 'card' && (s.blocks || []).some(b => b.type === 'series'
    ? serieTemDistanciaSemTempo(b, s.modality)
    : b.type === 'continuous' && medidaContinua(b, s.modality) === 'distance' && !tempoBlocoContinuo(b, s.modality));
}

function ctTreinoAtualPronto() {
  return Boolean(_criarTreino?.atual && sessaoTemConteudo(_criarTreino.atual.sessao));
}

function ctTemValor(arr, vals) { return !vals || !vals.length || (Array.isArray(arr) && arr.some(v => vals.includes(v))); }
function ctExerciciosDoModelo(m) {
  const f = m.filtro;
  const lista = _state.exercisesCatalog
    .filter(e => ctTemValor(e.objetivos_exercicio, f.objetivos) && ctTemValor(e.categoria, f.categorias) && ctTemValor(e.locais, f.locais)
      && ctTemValor(e.equipamento, f.equipamento))
    // `contextos` é preferência de ordem (primeiro os desse contexto), não exclusão.
    .sort((a, b) => (ctTemValor(b.contextos_exercicio, f.contextos) - ctTemValor(a.contextos_exercicio, f.contextos)) || a.name.localeCompare(b.name, 'pt'));
  if (!f.distribuir) return lista;
  // Ordem alternada entre zonas, para o treino não ficar só numa região (ordem fixa, sem
  // aleatoriedade). Quantos se usam é decidido depois em ctItensDoModelo, pela duração.
  const filas = f.distribuir.map(z => lista.filter(e => (e.categoria || []).includes(z)));
  const ordenados = [];
  while (filas.some(fila => fila.some(e => !ordenados.includes(e)))) {
    filas.forEach(fila => { const ex = fila.find(e => !ordenados.includes(e)); if (ex) ordenados.push(ex); });
  }
  return ordenados;
}
function ctAplicarDose(it, dose) {
  it.rest_set = dose.rest_set;
  it.rest_next = dose.rest_next;
  it.sets = dose.sets;
  if (itemDuracaoMode(it) === 'duracao') {
    it.duration_sec = null;
    it.duration_series = Array.from({ length: dose.sets }, () => ({ duration_sec: dose.hold }));
  } else {
    it.reps_min = dose.reps; it.reps_max = dose.reps; it.reps_fixed = null;
    it.series = Array.from({ length: dose.sets }, () => ({ reps: dose.reps, load: null }));
  }
  return it;
}
// Escolhe quantos exercícios (e, se faltarem exercícios compatíveis, mais uma série) para a
// duração estimada ficar o mais perto possível da anunciada.
// A duração anunciada só aparece se o treino a cumprir (±15%, mínimo ±2 min).
function ctDuracaoCumpre(alvo, est) { return Math.abs(est - alvo) <= Math.max(2, alvo * 0.15); }
function ctItensDoModelo(m) {
  const exs = ctExerciciosDoModelo(m);
  const alvo = m.min * 60;
  const itens = (n, sets) => exs.slice(0, n).map(ex => ctAplicarDose(novoItemDeExercicio(ex), { ...m.dose, sets }));
  const dur = (lista) => lista.reduce((t, it) => t + duracaoEstimadaItem(it), 0);
  let melhor = null;
  for (let sets = m.dose.sets; sets <= Math.max(4, m.dose.sets); sets++) {
    for (let n = 1; n <= exs.length; n++) {
      const lista = itens(n, sets), diff = Math.abs(dur(lista) - alvo);
      if (!melhor || diff < melhor.diff) melhor = { lista, diff };
    }
    if (melhor && dur(melhor.lista) >= alvo * 0.85) break; // só acrescenta séries se faltar exercício
  }
  return melhor ? melhor.lista : [];
}
function ctSessaoExercicios(exs) {
  const s = novaSessaoSkeleton('Ginásio', 'list', _criarTreino.inicio);
  s.local = ctLocalPorDefeito();
  s.items = exs.map(ex => (ex.exercise_id ? ex : novoItemDeExercicio(ex)));
  return s;
}
function ctLocalPorDefeito() {
  const d = [0, 1, 2, 3, 4, 5, 6].find(i => ctNoPlano(ctDataDoDia(i)) && ctDisp(0, i).ativo);
  return ctDisp(0, d ?? 0).local;
}

function ctNomeSessaoExistente(sessao) {
  return sessao.modality || TIPO_META[tipoKey(sessao)]?.label || 'Treino';
}

// O calendário de "Criar treino" é uma vista de trabalho do calendário principal.
// Copia as sessões existentes para os mesmos dias, mas só altera _state.sessions quando
// o médico confirma no fim. `origemSessionId` permite actualizar/remover sem duplicar e
// preserva a ligação aos registos que o doente possa já ter feito nessa sessão.
function ctCarregarCalendarioExistente() {
  const ct = _criarTreino;
  const segunda = segundaFeiraDeIso(ct.inicio);
  (_state.sessions || [])
    .filter(sessao => sessao.date >= ct.inicio && sessao.date <= ct.fim)
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date) || (Number(a.order) || 0) - (Number(b.order) || 0))
    .forEach(sessao => {
      const deslocamento = Math.round((dataDeIso(sessao.date) - dataDeIso(segunda)) / 86400000);
      const w = Math.floor(deslocamento / 7), d = ((deslocamento % 7) + 7) % 7;
      if (!ct.semanas[w]) return;
      ct.semanas[w].dias[d].push({
        id: uuid(),
        nome: ctNomeSessaoExistente(sessao),
        sessao: cloneSession(sessao),
        origemSessionId: sessao.session_id,
      });
    });
}

function abrirCriarTreino() {
  const root = document.getElementById('gcwoPrescricaoRoot');
  if (!root) return;
  const hoje = isoHoje();
  const temCalendario = Boolean((_state.sessions || []).length || _state.activePrescriptionId);
  const inicio = temCalendario && _state.startDate ? _state.startDate : (_state.startDate && _state.startDate > hoje ? _state.startDate : hoje);
  const fim = temCalendario && _state.endDate && _state.endDate >= inicio ? _state.endDate : inicio;
  const disponibilidade = disponibilidadeInicial(_state.disponibilidadeTreino, _disponibilidadeQuestionario);
  const semana1 = ctSemanaVazia();
  semana1.disp = disponibilidade ? disponibilidade.semanal.map(d => ({ ...d })) : Array.from({ length: 7 }, () => ({ ativo: true, min: 30, local: 'Casa' }));
  _criarTreino = {
    inicio, fim, mostrarFim: false,
    disponibilidadeBase: disponibilidade,
    origemDisponibilidade: disponibilidade?.origem || null,
    semanas: [semana1],   // por semana: { disp[7] (null = herda), dias[7]: [{ id, nome, sessao }] }
    vista: 'calendario', destinoEscolha: null, ultimoTreinoConfirmado: null, dirty: false, mensagem: '', definicoesAbertas: false,
    semanaFoco: 0,        // semana onde "Aplicar aos dias disponíveis" coloca o treino escolhido
    tipo: 'exercicios', grupo: 'Todos', personalizado: null,
    atual: null,          // { nome, sessao } — treino escolhido, pronto a aplicar aos dias
    treinosPorTipo: {},   // conserva cada treino configurado ao alternar Corrida/Ciclismo/Natação/etc.
    editar: null,         // { alvo: 'atual' } | { alvo: 'slot', w, dia, id }
    erro: '',
  };
  if (temCalendario) {
    ctAjustarSemanas();
    ctCarregarCalendarioExistente();
  } else {
    ctDefinirSemanas(1); // começa na semana da data de início; cresce com "+ Adicionar semana" / "Copiar"
  }
  for (let d = 0; d < 7; d++) {
    const exception = disponibilidade?.porData?.[ctDataDoDia(d, 0)];
    if (exception) _criarTreino.semanas[0].disp[d] = { ...exception };
  }
  ctRender();
  root.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// A scheduled slot, a new slot and a reusable model are distinct edit destinations.
function ctAbrirEscolha(w, dia, id = null) {
  const ct = _criarTreino;
  ct.semanaFoco = w; ct.destinoEscolha = { w, dia, id }; ct.vista = 'biblioteca';
  ct.mensagem = ''; ctRender(); ctMostrarInicio();
}
function ctEditarEscolhido() {
  const ct = _criarTreino, destino = ct.destinoEscolha;
  if (!ct.atual) return;
  if (!destino) return ctAbrirEditor(ct.atual.sessao, { alvo: 'atual' });
  const sessao = cloneSession(ct.atual.sessao);
  sessao.local = ctDisp(destino.w, destino.dia).local;
  ctAbrirEditor(sessao, { ...destino, alvo: destino.id ? 'slot' : 'novo', nome: ct.atual.nome });
}
function ctMostrarInicio() {
  const root = document.getElementById('gcwoCt');
  if (!root) return;
  const header = document.querySelector('.care-workspace-header');
  root.style.scrollMarginTop = `${(header?.offsetHeight || 0) + 12}px`;
  root.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function ctAbrirEditor(sessao, alvo) {
  const ct = _criarTreino;
  ct.editar = alvo;
  _panelCatalogFiltro = 'todos'; _panelCatalogFavoritos = false; _panelCatalogBusca = ''; _panelCatalogPage = 0; _panelFinalidade = 'todos'; _panelEquipFiltro = new Set();
  _panelDraft = cloneSession(sessao);
  if (alvo.alvo !== 'atual') _panelDraft.date = ctDataDoDia(alvo.dia, alvo.w);
  _panelIsNovo = false;
  const voltar = () => { ct.editar = null; ct.destinoEscolha = null; ct.vista = 'calendario'; if (alvo.w != null) ct.semanaFoco = alvo.w; ctRender(); ctMostrarInicio(); };
  _panelDestino = {
    onGuardar: (editada) => {
      if (alvo.alvo === 'atual') {
        const treinoGuardado = { ...ct.atual, sessao: cloneSession(editada) };
        ct.atual = treinoGuardado; ct.treinosPorTipo[ct.tipo] = treinoGuardado;
      } else {
        const lista = ct.semanas[alvo.w]?.dias[alvo.dia];
        if (!lista) return;
        const slot = alvo.alvo === 'slot' ? lista.find(x => x.id === alvo.id) : null;
        if (alvo.alvo === 'slot' && !slot) return;
        const sessaoFinal = cloneSession(editada);
        sessaoFinal.date = ctDataDoDia(alvo.dia, alvo.w);
        sessaoFinal.order = slot ? lista.indexOf(slot) : lista.length;
        if (slot) {
          sessaoFinal.session_id = slot.sessao.session_id;
          slot.sessao = sessaoFinal;
          if (alvo.nome) slot.nome = alvo.nome;
        } else {
          sessaoFinal.session_id = uuid();
          lista.push({ id: uuid(), nome: alvo.nome || ct.atual?.nome || editada.modality, sessao: sessaoFinal });
        }
        ct.ultimoTreinoConfirmado = { nome: alvo.nome || slot?.nome || editada.modality, sessao: cloneSession(sessaoFinal) };
        ct.mensagem = `${diaSemanaDeIso(sessaoFinal.date).full}, ${ctFmtDia(sessaoFinal.date)}: treino atualizado para ≈ ${ctMinutosSessao(sessaoFinal)} min. Por guardar no plano.`;
      }
      ct.dirty = true; voltar();
    },
    onFechar: voltar,
  };
  ctRender(); ctMostrarInicio();
}
function ctAtualizarResumoEdicao() {
  const el = document.getElementById('gcwoCtDuracaoEdicao'), ct = _criarTreino;
  if (!el || !ct?.editar || !_panelDraft) return;
  const alvo = ct.editar, estimado = ctMinutosSessao(_panelDraft);
  const disp = alvo.alvo !== 'atual' ? ctDisp(alvo.w, alvo.dia) : null;
  const disponivel = disp ? (!disp.ativo ? 'sem disponibilidade' : disp.min === null ? 'disponibilidade por definir' : `${disp.min} min disponíveis`) : 'modelo para reutilizar';
  el.textContent = `Treino: ${ctTempoPorCalcular(_panelDraft) ? 'duração por calcular' : `≈ ${estimado} min`} · ${disponivel}`;
  el.classList.toggle('aviso', !!disp && disp.min !== null && estimado > (disp.ativo ? disp.min : 0));
  const sidebar = document.getElementById('gcwoCtSidebar');
  if (sidebar) sidebar.innerHTML = ctRenderCalendario();
}
function ctSlotsVisiveis(w, dia) {
  const ct = _criarTreino, alvo = ct.editar;
  const slots = ct.semanas[w].dias[dia];
  if (!_panelDraft || !alvo || alvo.w !== w || alvo.dia !== dia || alvo.alvo === 'atual') return slots;
  if (alvo.alvo === 'slot') return slots.map(slot => slot.id === alvo.id ? { ...slot, sessao: _panelDraft } : slot);
  return [...slots, { id: '__rascunho', nome: alvo.nome || _panelDraft.modality, sessao: _panelDraft, rascunho: true }];
}

function ctFecharEditorSemGuardar() {
  if (_panelDestino) { _panelDraft = null; _panelIsNovo = false; _panelDestino = null; }
  if (_criarTreino) _criarTreino.editar = null;
}

function ctAplicarAoDia(w, d, treino = _criarTreino.atual) {
  const ct = _criarTreino;
  if (!treino || !sessaoTemConteudo(treino.sessao) || !ctDisp(w, d).ativo || !ctNoPlano(ctDataDoDia(d, w))) return;
  const sessao = cloneSession(treino.sessao);
  sessao.local = ctDisp(w, d).local;
  sessao.date = ctDataDoDia(d, w);
  sessao.order = ct.semanas[w].dias[d].length;
  ct.semanas[w].dias[d].push({ id: uuid(), nome: treino.nome, sessao });
  ct.semanaFoco = w;
}
function ctAplicarASemana(w) {
  for (let d = 0; d < 7; d++) if (ctDisp(w, d).ativo) ctAplicarAoDia(w, d, _criarTreino.ultimoTreinoConfirmado || _criarTreino.atual);
}
// Copia os treinos da semana w para a seguinte (cópias independentes, datas da semana de
// destino ao confirmar). modo 'substituir' troca só os treinos do destino; 'juntar' acrescenta-os.
// A disponibilidade nunca faz parte da cópia (continua herdada/editada à parte).
function ctSemanaTemTreinos(w) { return !!_criarTreino.semanas[w]?.dias.some(l => l.length); }
function ctCopiarSemana(w, modo = 'substituir') {
  const ct = _criarTreino;
  if (w + 1 >= ct.semanas.length) ctDefinirSemanas(w + 2);
  const destino = ct.semanas[w + 1];
  destino.dias = ct.semanas[w].dias.map((lista, d) => {
    const copias = ctNoPlano(ctDataDoDia(d, w + 1))
      ? lista.map((slot, order) => {
          const sessao = cloneSession(slot.sessao);
          sessao.date = ctDataDoDia(d, w + 1);
          sessao.order = order;
          return { id: uuid(), nome: slot.nome, sessao };
        })
      : [];
    return modo === 'juntar' ? [...destino.dias[d], ...copias] : copias;
  });
  if (ct.editar?.alvo === 'slot' && ct.editar.w === w + 1) ctFecharEditorSemGuardar();
  ct.semanaFoco = w + 1;
}

function ctAdicionarAPrescricao() {
  const ct = _criarTreino;
  ct.erro = '';
  const slots = ct.semanas.flatMap((sem, w) => sem.dias.flatMap((lista, d) => lista.map(slot => ({ w, d, date: ctDataDoDia(d, w), slot }))))
    .filter(x => ctNoPlano(x.date));
  if (!slots.length) { ct.erro = 'Adicione pelo menos um treino a um dia do plano.'; ctRender(); return false; }
  const vazios = slots.filter(({ slot }) => !sessaoTemConteudo(slot.sessao));
  if (vazios.length) {
    ct.erro = `Sem conteúdo: ${vazios.map(({ date, slot }) => `${diaSemanaDeIso(date).full} ${ctFmtDia(date)} (${slot.nome})`).join(', ')}. Edite ou remova antes de adicionar.`;
    ctRender(); return false;
  }
  // Este calendário é o espelho editável do principal: substitui apenas o intervalo que
  // esteve visível. Sessões existentes mantêm o ID; sessões novas recebem um ID único.
  const foraDoIntervalo = _state.sessions.filter(sessao => sessao.date < ct.inicio || sessao.date > ct.fim);
  const ordensPorDia = new Map();
  const calendarioConfirmado = slots.map(({ date, slot }) => {
    const sessao = cloneSession(slot.sessao);
    sessao.session_id = slot.origemSessionId || uuid();
    sessao.date = date;
    sessao.order = ordensPorDia.get(date) || 0;
    ordensPorDia.set(date, sessao.order + 1);
    return sessao;
  });
  _state.sessions = [...foraDoIntervalo, ...calendarioConfirmado]
    .sort((a, b) => a.date.localeCompare(b.date) || (Number(a.order) || 0) - (Number(b.order) || 0));
  _state.disponibilidadeTreino = capturarDisponibilidade(ct, ctDisp, ctDataDoDia, _state.disponibilidadeTreino);
  if (ct.programReviewDate) _state.dataRevisao=ct.programReviewDate;
  if (ct.inicio < _state.startDate) _state.startDate = ct.inicio;
  if (ct.fim > _state.endDate) _state.endDate = ct.fim;
  _criarTreino = null;
  renderStep2();
  updateGerarButtonState();
  return true;
}

async function ctGuardarPlano() {
  const ct = _criarTreino;
  if (!ct || ct.aGuardar) return;
  if (ct.editar) { handleGuardarSessao(); if (_panelDraft) return; }
  ct.aGuardar = true;
  const button = document.querySelector('[data-ct="adicionar"]');
  if (button) { button.disabled = true; button.textContent = 'A guardar…'; }
  if (!ctAdicionarAPrescricao()) { ct.aGuardar = false; return; }
  // Use the existing authenticated save, preserving its validations and history rules.
  await handleGerar();
}

/* ── Render ── */
function ctRender() {
  const root = document.getElementById('gcwoPrescricaoRoot'), ct = _criarTreino;
  if (!root || !ct) return;
  ct.semanaFoco = Math.max(0, Math.min(ct.semanaFoco, ct.semanas.length - 1));
  const editar = !!ct.editar, biblioteca = !editar && ct.vista === 'biblioteca';
  const titulo = editar ? 'Editar treino' : biblioteca ? 'Escolher treino para este dia' : 'Plano de exercício';
  const back = editar ? 'Cancelar edição e voltar ao plano' : biblioteca ? 'Voltar ao plano' : 'Voltar à prescrição';
  root.innerHTML = `
    <section class="gcwo-ct gcwo-ct-flow" id="gcwoCt" data-ct-view="${editar ? 'editor' : biblioteca ? 'biblioteca' : 'calendario'}">
      <div class="gcwo-ct-top"><div><button type="button" class="gcwo-backlink" id="gcwoVoltarPrescricao">← ${back}</button><h2>${titulo}</h2></div>${!editar && !_embeddedCare ? '<button type="button" class="gcBtnOutline" data-ct="programa-casa">Planos pré-feitos · Casa</button>' : ''}<span class="gcwo-ct-nota">${escHtml(ctFmtIntervalo(ct.inicio, ct.fim))}</span></div>
      <details class="gcwo-ct-periodo" id="gcwoCtPeriodo" ${ct.definicoesAbertas ? 'open' : ''}><summary>Período do plano · ${escHtml(ctFmtIntervalo(ct.inicio, ct.fim))}</summary>${ctRenderDefinicoes()}</details>
      <div class="gcwo-ct-workspace">
        <aside class="gcwo-ct-sidebar" id="gcwoCtSidebar" aria-label="Semana e disponibilidade">${ctRenderCalendario()}</aside>
        <main class="gcwo-ct-main" aria-label="Prescrição do treino">${editar ? ctRenderDetalhe() : biblioteca ? ctRenderEscolha() : ctRenderDetalhe()}</main>
      </div>
      ${ct.mensagem ? `<p class="gcwo-ct-feedback" role="status">${escHtml(ct.mensagem)}</p>` : ''}
      <div class="gcwo-ct-footer"><span class="gcwo-ct-nota">${ct.dirty || editar ? 'Alterações por guardar.' : 'Escolha um treino na semana ou adicione uma sessão.'}</span>${ct.erro ? `<span class="gcwo-erro" role="alert">${escHtml(ct.erro)}</span>` : ''}<button type="button" class="gcwo-ct-primario" data-ct="adicionar">Guardar plano</button></div>
    </section>`;
  ctWire();
  if (_panelDestino && _panelDraft) {
    renderPanel(); ctAtualizarResumoEdicao();
    const panel = document.getElementById('gcwoPanel');
    ['input', 'change', 'click'].forEach(event => panel.addEventListener(event, ctAtualizarResumoEdicao));
    const button = document.getElementById('gcwoPGuardar');
    if (button) button.textContent = ct.editar?.alvo === 'atual' ? 'Guardar modelo' : 'Atualizar treino deste dia';
  }
  document.getElementById('gcwoCtPeriodo')?.addEventListener('toggle', event => { ct.definicoesAbertas = event.target.open; });
  _embeddedCare?.onChange?.(ct.dirty || editar);
}

function ctBloco(n, titulo, sub, corpo, extraHead = '') {
  return `<section class="gcwo-ct-bloco"><div class="gcwo-ct-bloco-head"><span class="gcwo-ct-num">${n}</span><div><h3>${escHtml(titulo)}</h3>${sub ? `<p>${escHtml(sub)}</p>` : ''}</div>${extraHead}</div>${corpo}</section>`;
}

function ctRenderEscolha() {
  const ct = _criarTreino;
  const tipo = ctTipoAtual(ct);
  const tipos = `<div class="gcwo-ct-tipos">${CT_TIPOS.map(t => {
    const meta = TIPO_META[tipoKey({ modality: t.modality })];
    return `<button type="button" class="gcwo-ct-tipo${ct.tipo === t.value ? ' on' : ''}" data-ct-tipo="${t.value}"><span style="background:${meta.bg};color:${meta.fg}">${meta.icon}</span>${escHtml(t.label)}</button>`;
  }).join('')}</div>`;
  let corpo = '';
  if (tipo.kind === 'list') {
    ct.personalizado ||= { zonas: new Set(), objetivos: new Set(), min: 20, local: '', equip: new Set(), escolhidos: [], finalidade: 'todos' };
    corpo = ctRenderPersonalizado();
  } else {
    const meta = TIPO_META[tipoKey({ modality: tipo.modality })];
    const atualDoTipo = ct.atual && ct.atual.sessao.modality === tipo.modality ? ct.atual : null;
    const atualDoTipoPronto = Boolean(atualDoTipo && sessaoTemConteudo(atualDoTipo.sessao));
    corpo = `
      <div class="gcwo-ct-cardio">
        <span class="gcwo-ct-cardio-icon" style="background:${meta.bg};color:${meta.fg}">${meta.icon}</span>
        <div><strong>Sessão de ${escHtml(tipo.label)}</strong><span>Configure a sessão no editor habitual${tipo.kind === 'card' ? ' (blocos, zonas' + (tipo.modality === 'Natação' ? ', piscina e estilo' : '') + ')' : tipo.kind === 'circuit' ? ' (exercícios, voltas, pausas e duração)' : ' (caminhadas e escadas)'}.</span>
          ${atualDoTipo ? `<span>${sessaoTemConteudo(atualDoTipo.sessao) ? `≈ ${ctMinutosSessao(atualDoTipo.sessao)} min · ${sessaoContagem(atualDoTipo.sessao).n} ${sessaoContagem(atualDoTipo.sessao).label}` : 'Ainda sem conteúdo'}</span>` : ''}</div>
        <button type="button" class="gcwo-ct-primario" data-ct="cardio">${atualDoTipoPronto ? 'Editar sessão' : `Configurar ${escHtml(tipo.label)}`}</button>
      </div>`;
  }
  const destino = ct.destinoEscolha;
  const data = destino ? ctDataDoDia(destino.dia, destino.w) : null;
  const titulo = data ? `${diaSemanaDeIso(data).full}, ${ctFmtDia(data)}` : 'Escolher treino';
  const disp = destino ? ctDisp(destino.w, destino.dia) : null;
  const tempo = disp ? (disp.min === null ? 'Disponibilidade por definir.' : `Disponível: ${disp.ativo ? disp.min : 0} min.`) : '';
  return ctBloco(3, titulo, `${tempo} Escolha os exercícios ou uma modalidade. A edição seguinte aplica-se apenas a este dia.`, `${tipos}<div class="gcwo-ct-future" aria-label="Funcionalidades futuras"><span>HIIT · em preparação</span></div>${corpo}`);
}

function ctRenderModelos() {
  const ct = _criarTreino;
  if (!_state.catalogLoaded) return `<div class="gcwo-muted">A carregar catálogo de exercícios…</div>`;
  const modelos = CT_MODELOS.filter(m => ct.grupo === 'Todos' || m.grupos.includes(ct.grupo));
  return `<div class="gcwo-ct-modelos">${modelos.map(m => {
    const itens = ctItensDoModelo(m);
    const foto = itens.find(e => e.photo_url)?.photo_url;
    const est = itens.length ? ctMinutosSessao({ kind: 'list', items: itens }) : 0;
    const exs = itens;
    const on = ct.atual?.modeloId === m.id;
    return `
      <div class="gcwo-ct-modelo${on ? ' on' : ''}${exs.length ? '' : ' vazio'}">
        ${foto ? `<img src="${escAttr(foto)}" alt="" loading="lazy">` : '<span class="gcwo-ct-modelo-img"></span>'}
        <div class="gcwo-ct-modelo-txt">
          <strong>${escHtml(m.nome)}</strong>
          <span>${ctDuracaoCumpre(m.min, est) ? m.min : est} min · ${escHtml(m.resumo)}${exs.length && !ctDuracaoCumpre(m.min, est) ? ' · poucos exercícios compatíveis no catálogo' : ''}</span>
          <div class="gcwo-bib-nota">${escHtml(resumoRegioes(exs))}</div><ol>${exs.map(ex => `<li>${escHtml(ex.name)}</li>`).join('')}</ol>
          <span>${exs.length ? `${exs.length} exercícios do catálogo · ${exs[0].sets} séries · ≈ ${est} min estimado` : 'Sem exercícios compatíveis no catálogo'}</span>
          <button type="button" class="${on ? 'gcBtnGhost' : 'gcwo-ct-primario'}" data-ct-modelo="${m.id}" ${exs.length ? '' : 'disabled'}>Configurar para este dia</button>
        </div>
      </div>`;
  }).join('')}</div>`;
}

function ctNormalizarPesquisa(value) { return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-PT').trim(); }
function ctPersonalizadoCompativeis() {
  const p = _criarTreino.personalizado;
  return _state.exercisesCatalog
    .filter(e => ctTemValor(organizarExercicio(e).regioes_catalogo, [...p.zonas]) && ctTemValor(organizarExercicio(e).objetivos_catalogo, [...p.objetivos]) && pertenceFinalidade(e, p.finalidade)
      && ctTemValor(organizarExercicio(e).locais, p.local ? [p.local] : []) && ctTemValor(organizarExercicio(e).equipamento, [...p.equip])
      && ctNormalizarPesquisa(e.name).includes(ctNormalizarPesquisa(p.busca)))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt'));
}
function ctRenderPersonalizado() {
  const p = _criarTreino.personalizado;
  const equipReais = [...new Set(_state.exercisesCatalog.flatMap(e => organizarExercicio(e).equipamento))].sort((a, b) => a.localeCompare(b, 'pt'));
  const chips = (lista, set, attr) => lista.map(v => `<button type="button" class="gcwo-chip${set.has(v) ? ' on' : ''}" ${attr}="${escAttr(v)}">${escHtml(v)}</button>`).join('');
  return `
    <div class="gcwo-ct-pers">
      <div class="gcwo-ct-finalidades" role="group" aria-label="Finalidade dos exercícios">${[['todos','Todos'],['terapeutico','Exercício terapêutico'],['treino','Treino e condição física']].map(([value,label])=>`<button type="button" class="gcwo-chip${(p.finalidade || 'todos')===value?' on':''}" data-ct-finalidade="${value}">${label}</button>`).join('')}</div>
      <small class="gcwo-ct-nota">O mesmo exercício pode aparecer nas duas vistas. A dose e a adequação são definidas na prescrição.</small>
      <div class="gcwo-ct-pers-filtros">
        <div><span class="gcwo-settings-label">Região</span><div class="gcwo-chips">${chips([...new Set(_state.exercisesCatalog.flatMap(e=>organizarExercicio(e).regioes_catalogo))].sort((a,b)=>a.localeCompare(b,'pt')), p.zonas, 'data-ct-p-zona')}</div></div>
        <div><span class="gcwo-settings-label">Objetivo</span><div class="gcwo-chips">${chips([...new Set(_state.exercisesCatalog.flatMap(e=>organizarExercicio(e).objetivos_catalogo))].sort((a,b)=>a.localeCompare(b,'pt')), p.objetivos, 'data-ct-p-obj')}</div></div>

        <div><span class="gcwo-settings-label">Local</span><div class="gcwo-chips">${['',...LOCAIS_SESSAO].map(l => `<button type="button" class="gcwo-chip${p.local === l ? ' on' : ''}" data-ct-p-local="${escAttr(l)}">${escHtml(l || 'Todos os locais')}</button>`).join('')}</div></div>
        <div><span class="gcwo-settings-label">Equipamento</span><div class="gcwo-chips">${chips(equipReais, p.equip, 'data-ct-p-equip')}</div></div>
      </div>
      <label class="gcwo-field gcwo-ct-pesquisa"><span>Pesquisar exercícios</span><input type="search" data-ct-p-busca placeholder="Pesquisar pelo nome do exercício…" aria-label="Pesquisar exercícios compatíveis" autocomplete="off" value="${escAttr(p.busca || '')}"></label>
      <div id="gcwoCtPersResultados" aria-live="polite">${ctRenderResultadosPersonalizado()}</div>
    </div>`;
}

// Resultados da pesquisa sem reconstruir o campo em que o médico está a escrever.
function ctRenderResultadosPersonalizado() {
  const p = _criarTreino.personalizado;
  const compat = _state.catalogLoaded ? ctPersonalizadoCompativeis() : [];
  const escolhidos = p.escolhidos.map(id => _state.exercisesCatalog.find(e => e.id === id)).filter(Boolean);
  const est = escolhidos.length ? ctMinutosSessao({ kind: 'list', items: escolhidos.map(novoItemDeExercicio) }) : 0;
  return `      <div class="gcwo-ct-pers-head"><strong>${compat.length} exercícios compatíveis</strong><span>${escolhidos.length} escolhido${escolhidos.length === 1 ? '' : 's'} · dose a definir no editor</span>
        <button type="button" class="gcwo-ct-primario" data-ct="usar-pers" ${escolhidos.length ? '' : 'disabled'}>Usar este treino</button></div>
      <div class="gcwo-ct-pers-lista">${compat.map(e => `
        <button type="button" class="gcwo-ct-ex${p.escolhidos.includes(e.id) ? ' on' : ''}" data-ct-p-ex="${escAttr(e.id)}">
          ${e.photo_url ? `<img src="${escAttr(e.photo_url)}" alt="" loading="lazy">` : '<span class="gcwo-ct-ex-img"></span>'}
          <span>${escHtml(e.name)}</span>${p.escolhidos.includes(e.id) ? '<b>✓</b>' : ''}
        </button>`).join('') || '<div class="gcwo-muted">Nenhum exercício com estes critérios.</div>'}</div>`;
}

function ctRenderColuna(w, i) {
  const ct = _criarTreino;
  const iso = ctDataDoDia(i, w), d = ctDisp(w, i), noPlano = ctNoPlano(iso);
  const slots = ctSlotsVisiveis(w, i);
  const total = slots.reduce((t, slot) => t + ctMinutosSessao(slot.sessao), 0);
  const tempoIncompleto = slots.some(slot => ctTempoPorCalcular(slot.sessao));
  const atualPronto = ctTreinoAtualPronto();
  const herdado = w > 0 && !ct.semanas[w].disp[i];
  const compat = !slots.length || !noPlano ? '' : tempoIncompleto ? '<span class="gcwo-ct-compat aviso">Duração por calcular</span>' : !d.ativo
    ? `<span class="gcwo-ct-compat aviso" title="Treino num dia sem tempo disponível">⚠ ${total} min / sem tempo</span>`
    : d.min === null
      ? `<span class="gcwo-ct-compat aviso">≈ ${total} min · disponibilidade por definir</span>`
    : total > d.min
      ? `<span class="gcwo-ct-compat aviso" title="${total} min de treino para ${d.min} min disponíveis">⚠ ${total} / ${d.min} min</span>`
      : `<span class="gcwo-ct-compat ok" title="${total} min de treino para ${d.min} min disponíveis">✓ ${total} / ${d.min} min</span>`;
  const disp = !noPlano ? `<small class="gcwo-ct-fora">Fora do plano</small>` : `
    <details class="gcwo-ct-day-availability"><summary>Disponibilidade e local</summary><span class="gcwo-ct-col-disp${herdado ? ' herdado' : ''}" title="${herdado ? 'Herdado da semana anterior — altere para mudar só a partir desta semana' : 'Tempo disponível e local'}">
      <label class="gcwo-ct-tempo"><input type="number" inputmode="numeric" min="0" max="1440" step="1" data-ct-col-min="${w}:${i}" aria-label="Tempo disponível em minutos" placeholder="A definir" value="${d.min ?? ''}" ${d.ativo ? '' : 'disabled'}><span>min</span></label>
      <select data-ct-col-local="${w}:${i}" aria-label="Local" ${d.ativo ? '' : 'disabled'}>${LOCAIS_SESSAO.map(l => `<option${d.local === l ? ' selected' : ''}>${escHtml(l)}</option>`).join('')}</select>
    </span></details>`;
  return `
    <div data-ct-day="${w}:${i}" class="gcwo-ct-col${noPlano ? '' : ' fora'}${noPlano && !d.ativo ? ' off' : ''}">
      <div class="gcwo-ct-col-head"><div class="gcwo-ct-col-date"><label class="gcwo-ct-day-toggle">${noPlano ? `<input type="checkbox" data-ct-col-ativo="${w}:${i}" ${d.ativo ? 'checked' : ''} aria-label="Disponibilidade de ${escAttr(diaSemanaDeIso(iso).full)}, ${escAttr(ctFmtDia(iso))}">` : ''}<strong>${escHtml(diaSemanaDeIso(iso).label)}</strong></label><span>${escHtml(ctFmtDia(iso))}</span></div>${disp}</div>
      ${slots.map(slot => {
        const foto = (slot.sessao.items || []).find(it => it.photo_url)?.photo_url;
        const meta = TIPO_META[tipoKey(slot.sessao)];
        const ref = `${w}:${i}:${slot.id}`;
        const editando = ct.editar?.alvo === 'slot' && ct.editar.id === slot.id;
        return `
          <div class="gcwo-ct-slot${editando ? ' on' : ''}">
            <button type="button" class="gcwo-ct-slot-main" ${slot.rascunho ? 'disabled' : ''} data-ct-slot-editar="${ref}" title="Ver e editar">
              ${foto ? `<img src="${escAttr(foto)}" alt="">` : `<span class="gcwo-ct-slot-icon" style="background:${meta.bg};color:${meta.fg}">${meta.icon}</span>`}
              <span><strong>${escHtml(slot.nome)}</strong><small>${sessaoTemConteudo(slot.sessao) ? (ctTempoPorCalcular(slot.sessao) ? 'Tempo por calcular' : `≈ ${ctMinutosSessao(slot.sessao)} min`) : 'Sem conteúdo'} · ${escHtml(slot.sessao.local || '')}</small></span>
            </button>
            ${resumoExerciciosSessao(slot.sessao)}
            <details class="gcwo-ct-slot-tools" ${slot.rascunho ? 'hidden' : ''}><summary>Ações</summary><span class="gcwo-ct-slot-acoes">
              <button type="button" data-ct-slot-editar="${ref}" title="Editar apenas este treino">Editar</button>
              <button type="button" data-ct-slot-trocar="${ref}" title="Escolher outro treino para substituir este">Substituir</button>
              <button type="button" data-ct-slot-remover="${ref}" title="Remover">Remover</button>
            </span></details>
          </div>`;
      }).join('')}
      ${noPlano && !slots.length ? `<span class="gcwo-ct-sem-treino">Sem treino</span>` : ''}
      ${compat}
      ${noPlano ? `<button type="button" class="gcwo-ct-add" data-ct-add="${w}:${i}" ${d.ativo ? '' : 'disabled'}>+ Adicionar treino</button>` : ''}
    </div>`;
}
function ctRenderCalendario() {
  const ct = _criarTreino;
  const n = ct.semanas.length;
  const semanas = ct.semanas.map((sem, w) => {
    if (w !== ct.semanaFoco) return '';
    const diasPlano = [0, 1, 2, 3, 4, 5, 6].filter(i => ctNoPlano(ctDataDoDia(i, w)));
    const disponivel = diasPlano.reduce((t, i) => t + (ctDisp(w, i).ativo ? ctDisp(w, i).min : 0), 0);
    const disponibilidadeIncompleta = diasPlano.some(i => ctDisp(w, i).ativo && ctDisp(w, i).min === null);
    const disponivelTexto = disponibilidadeIncompleta ? `a completar (${disponivel} min indicados)` : `${disponivel} min`;
    const prescrito = diasPlano.reduce((t, i) => t + ctSlotsVisiveis(w, i).reduce((x, slot) => x + ctMinutosSessao(slot.sessao), 0), 0);
    const tempoIncompleto = diasPlano.some(i => ctSlotsVisiveis(w, i).some(slot => ctTempoPorCalcular(slot.sessao)));
    const temTreinos = sem.dias.some(l => l.length);
    return `
      <div class="gcwo-ct-semana-bloco">
        <div class="gcwo-ct-semana-head">
          <div class="gcwo-ct-semana-tit"><strong>Semana ${w + 1}</strong><span>${escHtml(ctFmtDia(ctDataDoDia(0, w)))} – ${escHtml(ctFmtDia(ctDomingoDaSemana(w)))}</span>
            <small>Total disponível: <b>${disponivelTexto}</b> · Total prescrito: <b class="${prescrito > disponivel ? 'aviso' : ''}">${prescrito} min${tempoIncompleto ? ' + por calcular' : ''}</b></small></div>
          <details class="gcwo-ct-week-tools"><summary>Ações da semana</summary><div class="gcwo-ct-semana-acoes">
            <button type="button" class="gcBtnGhost" data-ct-copiar-semana="${w}" ${temTreinos ? '' : 'disabled'}>Copiar para semana seguinte ↓</button>
            <button type="button" class="gcBtnGhost" data-ct-limpar-semana="${w}" ${temTreinos ? '' : 'disabled'}>Limpar semana</button>
            <button type="button" class="gcBtnGhost" data-ct-aplicar-semana="${w}" ${ct.ultimoTreinoConfirmado ? '' : 'disabled'} title="Adiciona uma cópia do último treino confirmado a cada dia disponível desta semana">Adicionar cópia do último treino aos dias disponíveis</button>
            ${w === n - 1 ? `<button type="button" class="gcBtnGhost" data-ct="add-semana">+ Adicionar semana</button>` : ''}
            ${w === n - 1 && n > 1 ? `<button type="button" class="gcBtnGhost gcwo-ct-remover-semana" data-ct-remover-semana="${w}">Remover semana</button>` : ''}
          </div></details>
        </div>
        ${ct.confirmarCopia === w ? `
        <div class="gcwo-ct-confirmar" role="alertdialog" aria-label="Copiar para a semana ${w + 2}">
          <span>A Semana ${w + 2} já tem treinos. O que pretende fazer? <small>A disponibilidade da Semana ${w + 2} não é alterada.</small></span>
          <button type="button" class="gcwo-ct-primario" data-ct-copia="substituir">Substituir semana</button>
          <button type="button" class="gcBtnGhost" data-ct-copia="juntar">Juntar aos treinos existentes</button>
          <button type="button" class="gcBtnGhost" data-ct-copia="cancelar">Cancelar</button>
        </div>` : ''}
        <div class="gcwo-ct-semana">${[0, 1, 2, 3, 4, 5, 6].map(i => ctRenderColuna(w, i)).join('')}</div>
      </div>`;
  }).join('');
  const nav = `<div class="gcwo-ct-week-nav"><button type="button" class="gcBtnGhost" data-ct="semana-anterior" ${ct.semanaFoco === 0 ? 'disabled' : ''}>‹ Semana anterior</button><strong>Semana ${ct.semanaFoco + 1} de ${n}</strong><button type="button" class="gcBtnGhost" data-ct="semana-seguinte" ${ct.semanaFoco === n - 1 ? 'disabled' : ''}>Semana seguinte ›</button></div>`;
  return ctBloco(2, 'Semana do plano', 'Treino prescrito e tempo disponível.', `<details class="gcwo-ct-source"><summary>Disponibilidade do doente</summary>${ctResumoDisponibilidade()}</details>` + nav + semanas);
}

function ctResumoDisponibilidade() {
  const origem = _criarTreino.origemDisponibilidade;
  const minutos = n => n === null ? 'não indicado' : `${n} min/dia`;
  let texto;
  if (origem) {
    const data = origem.concluidoEm ? new Date(origem.concluidoEm).toLocaleDateString('pt-PT') : 'data não indicada';
    texto = `Referido no questionário de ${data}: dias úteis ${minutos(origem.uteis)} · fim de semana ${minutos(origem.fimSemana)}. Valores editáveis; os ajustes guardados no plano têm prioridade.`;
  } else if (_state.disponibilidadeTreino) texto = 'Disponibilidade ajustada e guardada neste plano. Pode editar cada dia.';
  else if (_disponibilidadeQuestionario?.status === 'indisponivel') texto = 'Não foi possível ler a disponibilidade do questionário. Confirme os valores iniciais de cada dia.';
  else if (_disponibilidadeQuestionario?.intervaloAnterior) texto = `Questionário anterior: ${_disponibilidadeQuestionario.intervaloAnterior} por sessão, sem distribuição diária. Confirme os valores iniciais; não foi convertido automaticamente.`;
  else texto = 'Sem disponibilidade diária indicada no questionário. Confirme os valores iniciais de cada dia.';
  return `<small class="gcwo-ct-nota" role="status">${escHtml(texto)}</small>`;
}

function ctRenderDetalhe() {
  const ct = _criarTreino;
  let titulo = '';
  if (ct.editar && ct.editar.alvo !== 'atual') { const iso = ctDataDoDia(ct.editar.dia, ct.editar.w); const d = ctDisp(ct.editar.w, ct.editar.dia); titulo = `Semana ${ct.editar.w + 1} · ${diaSemanaDeIso(iso).full}, ${ctFmtDia(iso)} · ${d.ativo ? (d.min === null ? 'disponibilidade por definir' : `${d.min} min disponíveis`) : 'sem tempo disponível'}`; }
  else if (ct.editar?.alvo === 'atual') titulo = 'Treino escolhido (antes de o colocar nos dias)';
  return ctBloco(4, 'Treino deste dia', 'As alterações afetam apenas esta sessão. Os restantes dias mantêm-se.', `
    <div class="gcwo-ct-det" id="gcwoCtDetalhe">
      ${ct.editar ? `<div class="gcwo-ct-det-titulo">${escHtml(titulo)}</div><p class="gcwo-ct-edicao-duracao" id="gcwoCtDuracaoEdicao" role="status" aria-live="polite"></p><div class="gcwo-panel" id="gcwoPanel"></div>`
        : `<div class="gcwo-pat-vazio">Clique num treino do calendário para ver e editar os exercícios (séries, repetições, carga, descanso, tempos, ordem).</div>`}
    </div>`);
}

function abrirPlanosCasa() {
  if (!_criarTreino) return;
  document.getElementById('gcwoPlanosCasa')?.remove();
  const overlay=document.createElement('div');overlay.id='gcwoPlanosCasa';overlay.className='gcwo-modal-overlay';
  let escolhido=null,semana=1,sessaoIndex=0,filtro='todos';
  const fechar=()=>overlay.remove();
  const lista=()=>{
    escolhido=null;
    const planos=PLANOS_CASA.filter(p=>filtro==='todos'||String(p.minutos)===filtro);
    overlay.innerHTML=`<section class="gcwo-modal gcwo-planos-modal" role="dialog" aria-modal="true" aria-labelledby="gcwoPlanosTitulo"><div class="gcwo-modal-head"><h3 id="gcwoPlanosTitulo">Planos pré-feitos · Casa</h3><button type="button" data-plano-fechar aria-label="Fechar planos">✕</button></div><div class="gcwo-modal-body"><p class="gcwo-planos-lead">Escolha um plano com exercícios, doses e semana já preenchidos.</p><div class="gcwo-chips" aria-label="Duração dos planos">${[['todos','Todos'],['20','20 minutos'],['30','30 minutos'],['45','45 minutos']].map(([v,l])=>`<button type="button" class="gcwo-chip${filtro===v?' on':''}" data-plano-filtro="${v}">${l}</button>`).join('')}</div><div class="gcwo-planos-grid">${planos.map(p=>`<article class="gcwo-plano-card ${p.nivel==='leve'?'iniciacao':'moderado'}"><span class="gcwo-plano-nivel">${p.nivel==='leve'?'Iniciação':'Moderado'}</span><h4>${escHtml(p.nome)}</h4><p>${escHtml(p.resumo)}</p><div class="gcwo-plano-factos"><strong>${p.minutos} min/sessão</strong><strong>${p.frequencia} sessões/semana</strong><span>4 semanas · Casa · Peso corporal</span></div><button type="button" class="gcBtnPrimary" data-plano-ver="${p.id}">Ver plano preenchido</button></article>`).join('')}</div><p class="gcwo-muted">Planos-base para revisão individual pelo prescritor. Podem incluir chão, cadeira e bancada; sem saltos por defeito. Nenhum plano é atribuído ao abrir a pré-visualização.</p></div></section>`;
  };
  const detalhe=()=>{
    const p=escolhido,modelo=preverPlanoCasa(p,_state.exercisesCatalog,ex=>tempoPorRepeticaoCatalogo(ex).segundos);
    const linhas=modelo.sessoes.filter(r=>r.sessao.training_program.week===semana);
    sessaoIndex=Math.min(sessaoIndex,Math.max(0,linhas.length-1));const ativa=linhas[sessaoIndex];
    const exById=new Map(_state.exercisesCatalog.map(e=>[e.id,e]));
    const ficha=ativa?ativa.sessao.blocks.map((b,i)=>{
      if(b.tipo==='fixed')return `<section class="gcwo-plano-bloco fixo"><div><span class="gcwo-plano-num">${i+1}</span><h4>${escHtml(b.name)}</h4><strong>${tempoPlanoCasa(b.duration_sec)}</strong></div></section>`;
      return `<section class="gcwo-plano-bloco"><div><span class="gcwo-plano-num">${i+1}</span><h4>${escHtml(b.name)}</h4></div><p>${b.rounds} rondas · pausa após exercício: ${tempoPlanoCasa(b.exercicios[0]?.rest_after_s)} · entre rondas: ${tempoPlanoCasa(b.rest_between_rounds_s)}</p><div class="gcwo-plano-exercicios">${b.exercicios.map((e,j)=>{const ex=exById.get(e.exercise_id);return `<article>${ex?.photo_url?`<img src="${escAttr(ex.photo_url)}" alt="${escAttr(e.name)}" loading="lazy">`:`<span class="gcwo-plano-exnumero">${j+1}</span>`}<div><strong>${escHtml(e.name)}</strong><span>${e.measure==='reps'?`${e.value} repetições no total`:`${e.value} segundos`} · ${b.rounds} rondas</span><small>Pausa: ${tempoPlanoCasa(e.rest_after_s)}</small></div></article>`;}).join('')}</div></section>`;
    }).join(''):'';
    overlay.innerHTML=`<section class="gcwo-modal gcwo-planos-modal" role="dialog" aria-modal="true" aria-labelledby="gcwoPlanosTitulo"><div class="gcwo-modal-head"><button type="button" data-plano-voltar aria-label="Voltar aos planos">←</button><h3 id="gcwoPlanosTitulo">${escHtml(p.nome)}</h3><button type="button" data-plano-fechar aria-label="Fechar planos">✕</button></div><div class="gcwo-modal-body"><div class="gcwo-plano-resumo"><span>${p.nivel==='leve'?'Iniciação · esforço aeróbio 3–4/10':'Moderado · esforço aeróbio 5–6/10'}</span><strong>${p.minutos} min · ${p.frequencia} sessões/semana · 4 semanas</strong><p>Plano-base já preenchido. Atribuir cria uma cópia editável para o doente e ajusta a duração ao tempo disponível.</p></div>${modelo.erros.length?`<p class="gcwo-circ-warning">Não foi possível completar o modelo com o catálogo carregado: ${escHtml(modelo.erros[0])}</p>`:`<div class="gcwo-chips" aria-label="Semanas do plano">${[1,2,3,4].map(w=>`<button type="button" class="gcwo-chip${semana===w?' on':''}" data-plano-semana="${w}">Semana ${w}</button>`).join('')}</div><div class="gcwo-plano-sessoes" aria-label="Sessões da semana">${linhas.map((r,i)=>`<button type="button" class="${i===sessaoIndex?'on':''}" data-plano-sessao="${i}"><strong>${escHtml(r.nome)}</strong><span>${diaSemanaDeIso(r.date).label} · ${r.minutos} min</span></button>`).join('')}</div><p class="gcwo-muted">Nos restantes dias: recuperação ou atividade ligeira. Semanas 3–4: manter a dose até reavaliação; não há aumento automático.</p><div class="gcwo-plano-ficha"><h3>${escHtml(ativa.nome)} · ${p.minutos} minutos</h3>${ficha}<p class="gcwo-circ-warning">${escHtml(ativa.sessao.notes).replace(/\n/g,'<br>')}</p></div>`}</div><div class="gcwo-casa-footer"><button type="button" class="gcBtnOutline" data-plano-voltar>Ver outros planos</button><button type="button" class="gcBtnSuccess" data-plano-usar ${modelo.erros.length?'disabled':''}>Usar este plano no doente</button></div></section>`;
  };
  overlay.addEventListener('click',e=>{
    const el=e.target.closest('[data-plano-fechar],[data-plano-voltar],[data-plano-filtro],[data-plano-ver],[data-plano-semana],[data-plano-sessao],[data-plano-usar]');if(!el||el.disabled)return;
    if(el.hasAttribute('data-plano-fechar'))return fechar();
    if(el.hasAttribute('data-plano-voltar'))return lista();
    if(el.dataset.planoFiltro){filtro=el.dataset.planoFiltro;return lista();}
    if(el.dataset.planoVer){escolhido=PLANOS_CASA.find(p=>p.id===el.dataset.planoVer);semana=1;sessaoIndex=0;return detalhe();}
    if(el.dataset.planoSemana){semana=Number(el.dataset.planoSemana);sessaoIndex=0;return detalhe();}
    if(el.dataset.planoSessao!=null){sessaoIndex=Number(el.dataset.planoSessao);return detalhe();}
    if(el.hasAttribute('data-plano-usar')){
      if(_criarTreino.editar){
        if(_panelDraft&&sessaoTemConteudo(_panelDraft)){const aviso=document.createElement('p');aviso.className='gcwo-circ-warning';aviso.textContent='Há uma sessão em edição. Confirme-a ou cancele-a antes de atribuir um programa, para preservar o trabalho.';overlay.querySelector('.gcwo-modal-body').prepend(aviso);return;}
        ctFecharEditorSemGuardar();_criarTreino.vista='calendario';_criarTreino.destinoEscolha=null;ctRender();
      }
      const plano=escolhido;fechar();abrirProgramaCasa(plano);
    }
  });
  overlay.addEventListener('keydown',e=>{if(e.key==='Escape')fechar();});lista();document.body.appendChild(overlay);
}

function abrirProgramaCasa(preset = null) {
  if (!_criarTreino || _criarTreino.editar) return;
  const anterior = document.getElementById('gcwoProgramaCasa'); if (anterior) anterior.remove();
  const variantes = sugerirVariantesCasa(_state.exercisesCatalog), elegiveis = catalogoCasa(_state.exercisesCatalog);
  const overlay = document.createElement('div'); overlay.id='gcwoProgramaCasa'; overlay.className='gcwo-modal-overlay';
  const dias=['Segunda','Terça','Quarta','Quinta','Sexta','Sábado','Domingo'];
  const opcoes = value => `<option value="">Escolher no catálogo…</option>${elegiveis.map(e=>`<option value="${escAttr(e.id)}" ${value===e.id?'selected':''}>${escHtml(e.name)}</option>`).join('')}`;
  const inputs = (key,label,value,min=0,max=1440) => `<label class="gcwo-field"><span>${label}</span><input type="number" min="${min}" max="${max}" step="1" data-casa="${key}" value="${value}"></label>`;
  overlay.innerHTML=`<section class="gcwo-modal gcwo-homeprogram-modal" role="dialog" aria-modal="true" aria-labelledby="gcwoCasaTitulo"><div class="gcwo-modal-head"><h3 id="gcwoCasaTitulo">${preset ? `Atribuir: ${escHtml(preset.nome)}` : 'Programa de 4 semanas · Casa'}</h3><button type="button" id="gcwoCasaFechar" aria-label="Fechar programa">✕</button></div><div class="gcwo-modal-body"><p class="gcwo-readonly-note">${preset ? `<strong>${escHtml(preset.nome)} · ${preset.minutos} min · ${preset.frequencia} sessões/semana</strong><br>` : ''}Proposta editável para rever individualmente. Preserva os treinos existentes. Os dias sem sessão ficam para recuperação ou atividade ligeira. Não existe progressão automática.</p><details class="gcwo-casa-personalizar" ${preset ? '' : 'open'}><summary>Personalizar datas, dias e dose</summary><div class="gcwo-circ-config-grid"><label class="gcwo-field"><span>Início</span><input type="date" data-casa="inicio" value="${escAttr(_criarTreino.inicio)}"></label><label class="gcwo-field"><span>Sessões por semana</span><select data-casa="frequencia"><option value="3">3 · duas de força e uma de cardio</option><option value="4">4 · duas de força e duas de cardio</option><option value="5">5 · duas de força, duas de cardio e uma mista</option></select></label><label class="gcwo-field"><span>Duração máxima</span><select data-casa="minutos">${[20,30,45].map(m=>`<option value="${m}">${m} minutos</option>`).join('')}</select></label><label class="gcwo-field"><span>Intensidade aeróbia inicial</span><select data-casa="nivel"><option value="leve">Adaptação · esforço 3–4/10</option><option value="moderado">Moderado · esforço 5–6/10</option></select></label>${inputs('voltas','Voltas de força pretendidas',2,1,5)}${inputs('reps','Repetições totais por exercício',8,1,30)}${inputs('pausa','Pausa após exercício (s)',45)}${inputs('entreVoltas','Pausa entre voltas (s)',60)}</div><h4>Distribuição semanal</h4><div id="gcwoCasaSemana" class="gcwo-casa-semana"></div><p class="gcwo-muted">Pelo menos um dia entre força ou misto. A/B alternam entre semanas; o cardio varia por blocos sem saltos. Dias e exercícios podem ser ajustados.</p></details><h4>Tempo disponível do doente</h4><label class="gcwo-casa-check"><input type="checkbox" id="gcwoCasaUsarCalendario" ${_criarTreino.origemDisponibilidade?'checked':''}> Usar os tempos e dias disponíveis do calendário; confirmo a informação apresentada.</label>${inputs('tempoConfirmado','Se não usar o calendário: minutos disponíveis, confirmados em consulta','',1,1440)}<p class="gcwo-muted">A sessão usa o menor valor entre a duração escolhida e o tempo confirmado. Não considera uma resposta ausente como 30 minutos.</p><details class="gcwo-casa-personalizar"><summary>Personalizar exercícios das sessões A/B</summary><h4>Variantes A e B · apenas catálogo existente</h4><p class="gcwo-muted">Reveja a adequação ao chão, cadeira e bancada. Os apoios têm de ser estáveis. Não há saltos nem burpees por defeito. Nos unilaterais, o valor é o total dos dois lados: 8 significa 4 + 4. Pranchas, isométricos e equilíbrio estático usam inicialmente 20 s; os restantes exercícios usam as repetições indicadas.</p><div class="gcwo-casa-variantes">${['A','B'].map(t=>`<section><h4>Força ${t}</h4>${PADROES_CASA.map((p,i)=>`<label class="gcwo-field"><span>${p.nome}</span><select data-casa-variante="${t}:${i}">${opcoes(variantes[t][i])}</select></label>`).join('')}</section>`).join('')}</div></details><p class="gcwo-circ-warning">Reavaliação após 2 semanas. Nas semanas 3–4, a dose mantém-se até ser revista. Não há um plano universal para todas as pessoas com excesso de peso.</p><label class="gcwo-casa-check"><input type="checkbox" id="gcwoCasaRevisto"> Revi os exercícios, a dose, os apoios e o esforço para este doente.</label><div id="gcwoCasaPreview" role="status" aria-live="polite"><p>Calcule a proposta para ver as quatro semanas antes de aplicar.</p></div></div><div class="gcwo-casa-footer"><button type="button" class="gcBtnOutline" id="gcwoCasaCalcular">Ver calendário do doente</button><button type="button" class="gcBtnSuccess" id="gcwoCasaAplicar" disabled>Atribuir cópia ao calendário</button></div></section>`;
  document.body.appendChild(overlay);
  let proposta=null, config=null;
  const focoAnterior=document.activeElement;const fechar=()=>{overlay.remove();focoAnterior?.focus?.();};overlay.querySelector('#gcwoCasaFechar').onclick=fechar;overlay.addEventListener('keydown',e=>{if(e.key==='Escape')fechar();});overlay.querySelector('#gcwoCasaTitulo').tabIndex=-1;overlay.querySelector('#gcwoCasaTitulo').focus();
  const semanaDOM=()=>{const sem=semanaCasa(Number(overlay.querySelector('[data-casa="frequencia"]').value));overlay.querySelector('#gcwoCasaSemana').innerHTML=sem.map((d,i)=>`<label class="gcwo-field"><span>${d.tipo==='forca'?'Força '+d.variante:d.tipo==='misto'?'Misto C':'Cardio '+d.variante}</span><select data-casa-dia="${i}">${dias.map((nome,k)=>`<option value="${k}" ${d.dia===k?'selected':''}>${nome}</option>`).join('')}</select></label>`).join('');};
  if(preset){const c=configuracaoPlanoCasa(preset,_state.exercisesCatalog,_criarTreino.inicio);overlay.querySelectorAll('[data-casa]').forEach(el=>{if(c[el.dataset.casa]!=null)el.value=c[el.dataset.casa];});}
  semanaDOM();
  const limpar=()=>{proposta=null;overlay.querySelector('#gcwoCasaAplicar').disabled=true;overlay.querySelector('#gcwoCasaPreview').innerHTML='<p>Os parâmetros mudaram. Volte a calcular a proposta.</p>';};
  overlay.addEventListener('input',e=>{if(e.target.id==='gcwoCasaRevisto'){overlay.querySelector('#gcwoCasaAplicar').disabled=!proposta||proposta.erros.length>0||!e.target.checked;return;}limpar();});
  overlay.addEventListener('change',e=>{if(e.target.id==='gcwoCasaRevisto')return;if(e.target.matches('[data-casa="frequencia"]'))semanaDOM();limpar();});
  const ler=()=>{const c={};overlay.querySelectorAll('[data-casa]').forEach(el=>c[el.dataset.casa]=['inicio','nivel'].includes(el.dataset.casa)?el.value:el.value===''?null:Number(el.value));c.variantes={A:[],B:[]};overlay.querySelectorAll('[data-casa-variante]').forEach(el=>{const[t,i]=el.dataset.casaVariante.split(':');c.variantes[t][Number(i)]=el.value;});if(preset){c.programName=preset.nome;c.programSource=preset.id;}c.semana=semanaCasa(c.frequencia).map((d,i)=>({...d,dia:Number(overlay.querySelector(`[data-casa-dia="${i}"]`).value)}));return c;};
  const contexto=c=>({catalogo:_state.exercisesCatalog,criarId:uuid,tempoRepeticao:ex=>tempoPorRepeticaoCatalogo(ex).segundos,ocupado:date=>_state.sessions.some(s=>s.date===date)||_criarTreino.semanas.some((sem,w)=>sem.dias.some((slots,d)=>ctDataDoDia(d,w)===date&&slots.length)),disponibilidade:date=>{
    if(!overlay.querySelector('#gcwoCasaUsarCalendario').checked)return{ativo:c.tempoConfirmado>0,min:c.tempoConfirmado};
    const offset=Math.round((dataDeIso(date)-dataDeIso(segundaFeiraDeIso(_criarTreino.inicio)))/86400000);if(offset<0)return null;
    const w=Math.floor(offset/7),d=offset%7,excecao=_criarTreino.disponibilidadeBase?.porData?.[date];
    return excecao||ctDisp(Math.min(w,_criarTreino.semanas.length-1),d);
  }});
  const calcular=()=>{config=ler();proposta=proporProgramaCasa(config,contexto(config));const host=overlay.querySelector('#gcwoCasaPreview');
    if(proposta.erros.length){host.innerHTML=`<div class="gcwo-circ-warning"><strong>Rever antes de aplicar</strong><ul>${proposta.erros.slice(0,10).map(e=>`<li>${escHtml(e)}</li>`).join('')}</ul>${proposta.erros.length>10?`<p>Mais ${proposta.erros.length-10} dias por resolver.</p>`:''}</div>`;overlay.querySelector('#gcwoCasaAplicar').disabled=true;return;}
    host.innerHTML=`<h4>${proposta.sessoes.length} sessões · reavaliar em ${escHtml(fmtDataPtIso(proposta.review))}</h4><p>A força inclui as pausas. O cardio ocupa o tempo restante. Os tempos de execução por repetição são aproximados.</p><div class="gcwo-casa-preview-table"><table><thead><tr><th>Data</th><th>Sessão</th><th>Força e pausas</th><th>Cardio</th><th>Total</th></tr></thead><tbody>${proposta.sessoes.map(r=>`<tr><td>${escHtml(fmtDiaMesCurtoIso(r.date))}</td><td>${escHtml(r.nome)}${r.doseReduzida?' · menos voltas':''}</td><td>${fmtDuracaoTotal(r.forca)}</td><td>${fmtDuracaoTotal(r.cardio)}</td><td>${r.minutos} min${r.ajustado?' · ajustado':''}</td></tr>`).join('')}</tbody></table></div><p>Aquecimento e retorno à calma estão incluídos no total. Dias sem treino: recuperação ou atividade ligeira. O plano permanece editável antes de guardar.</p>`;
    overlay.querySelector('#gcwoCasaAplicar').disabled=!overlay.querySelector('#gcwoCasaRevisto').checked;
  };
  overlay.querySelector('#gcwoCasaCalcular').onclick=calcular;
  overlay.querySelector('#gcwoCasaAplicar').onclick=()=>{
    if(!proposta||proposta.erros.length||!overlay.querySelector('#gcwoCasaRevisto').checked)return;
    // Confere de novo o contexto no momento de aplicar; nunca substitui um dia ocupado.
    const atual=proporProgramaCasa(config,contexto(config));if(atual.erros.length){calcular();return;}
    const ct=_criarTreino;if(config.inicio<ct.inicio){overlay.querySelector('#gcwoCasaPreview').textContent='O início deve ser igual ou posterior ao início do plano atual.';return;}
    if(atual.fim>ct.fim){ct.fim=atual.fim;ctAjustarSemanas();}
    atual.sessoes.forEach(r=>{const offset=Math.round((dataDeIso(r.date)-dataDeIso(segundaFeiraDeIso(ct.inicio)))/86400000),w=Math.floor(offset/7),d=offset%7;r.sessao.circuit_availability_override={source:'consulta',minutes:contexto(config).disponibilidade(r.date).min,date:r.date};ct.semanas[w].dias[d].push({id:uuid(),nome:r.nome,sessao:r.sessao});if(!overlay.querySelector('#gcwoCasaUsarCalendario').checked)ctSetDisp(w,d,{ativo:true,min:config.tempoConfirmado,local:'Casa'});});
    ct.programReviewDate=atual.review;ct.dirty=true;ct.mensagem=`${atual.sessoes.length} sessões propostas; reavaliar em ${fmtDataPtIso(atual.review)}. Reveja cada treino antes de Guardar plano.`;ct.vista='calendario';ct.destinoEscolha=null;ct.semanaFoco=Math.floor(Math.round((dataDeIso(atual.sessoes[0].date)-dataDeIso(segundaFeiraDeIso(ct.inicio)))/86400000)/7);fechar();ctRender();ctMostrarInicio();
  };
}

function ctRenderDefinicoes() {
  const ct = _criarTreino;
  const n = ct.semanas.length;
  const chip = [2, 3, 4].find(k => k === n && ct.fim === ctDomingoDaSemana(k - 1) && !ct.mostrarFim);
  return ctBloco(1, 'Definições do plano', 'O plano termina numa data concreta, para reavaliar o doente e criar o bloco seguinte.', `
    <div class="gcwo-ct-plano">
      <span class="gcwo-settings-label">Duração do plano</span>
      <div class="gcwo-ct-plano-linha">
        <div class="gcwo-chips">${[2, 3, 4].map(k => `<button type="button" class="gcwo-chip${chip === k ? ' on' : ''}" data-ct-duracao="${k}">${k} semanas</button>`).join('')}<button type="button" class="gcwo-chip${chip ? '' : ' on'}" data-ct-duracao="custom">Personalizado</button></div>
        <div class="gcwo-ct-datas">
          <label class="gcwo-field"><span>Início</span><input type="date" data-ct-inicio value="${escAttr(ct.inicio)}"></label>
          ${!chip ? `<label class="gcwo-field"><span>Fim</span><input type="date" data-ct-fim value="${escAttr(ct.fim)}" min="${escAttr(ct.inicio)}"></label>` : ''}
        </div>
        <div class="gcwo-ct-intervalo">${escHtml(ctFmtIntervalo(ct.inicio, ct.fim))} · ${n} semana${n === 1 ? '' : 's'}</div>
      </div>
      <small class="gcwo-ct-nota">Progressão: copie a semana e ajuste os parâmetros na semana seguinte (sem progressões automáticas).</small>
    </div>`);
}

/* ── Wiring (delegação no próprio bloco; o painel de sessão tem o seu wiring) ── */
function ctWire() {
  const host = document.getElementById('gcwoCt');
  const ct = _criarTreino;
  const sair = () => {
    if (ct.editar) return fecharPanel();
    if (ct.vista === 'biblioteca') { ct.destinoEscolha = null; ct.vista = 'calendario'; ctRender(); ctMostrarInicio(); return; }
    if (ct.dirty && !confirm('Existem alterações neste plano ainda não guardadas. Sair sem guardar?')) return;
    ctFecharEditorSemGuardar(); _criarTreino = null; renderStep2();
  };
  document.getElementById('gcwoVoltarPrescricao').addEventListener('click', sair);
  const slotDe = (v) => { const [w, d, id] = v.split(':'); return { w: Number(w), d: Number(d), id }; };
  host.addEventListener('click', (e) => {
    if (e.target.closest('#gcwoPanel')) return; // cliques do editor de sessão são do painel
    const el = e.target.closest('[data-ct-finalidade],[data-ct],[data-ct-copia],[data-ct-aplicar-semana],[data-ct-copiar-semana],[data-ct-limpar-semana],[data-ct-remover-semana],[data-ct-tipo],[data-ct-grupo],[data-ct-modelo],[data-ct-add],[data-ct-slot-editar],[data-ct-slot-trocar],[data-ct-slot-remover],[data-ct-duracao],[data-ct-p-zona],[data-ct-p-obj],[data-ct-p-min],[data-ct-p-local],[data-ct-p-equip],[data-ct-p-ex]');
    if (!el || el.disabled) return;
    const ds = el.dataset;
    ct.erro = '';
    if (el.hasAttribute('data-ct-finalidade') && ct.personalizado) { ct.personalizado.finalidade = el.getAttribute('data-ct-finalidade'); ctRender(); return; }
    if (ds.ct === 'voltar') return sair();
    if (ds.ct === 'adicionar') return ctGuardarPlano();
    if (ds.ct === 'programa-casa') return abrirPlanosCasa();
    if (ct.editar && (ds.ct || ds.ctAdd || ds.ctSlotEditar || ds.ctSlotTrocar || ds.ctSlotRemover || ds.ctCopiarSemana !== undefined || ds.ctLimparSemana !== undefined || ds.ctRemoverSemana !== undefined || ds.ctAplicarSemana !== undefined || ds.ctDuracao)) { handleGuardarSessao(); if (_panelDraft) return; }
    if (ds.ct === 'semana-anterior' || ds.ct === 'semana-seguinte') { ct.semanaFoco += ds.ct === 'semana-anterior' ? -1 : 1; ctRender(); return; }
    if (ds.ct === 'personalizado') {
      ct.personalizado = ct.personalizado ? null : { zonas: new Set(), objetivos: new Set(), min: 20, local: ctLocalPorDefeito(), equip: new Set(), escolhidos: [] };
    } else if (ds.ct === 'usar-pers') {
      const exs = ct.personalizado.escolhidos.map(id => _state.exercisesCatalog.find(x => x.id === id)).filter(Boolean);
      const sessao = ctSessaoExercicios(exs); sessao.local = ct.personalizado.local || ctLocalPorDefeito();
      ct.atual = { nome: 'Treino personalizado', sessao };
      ct.treinosPorTipo.exercicios = ct.atual;
      return ctEditarEscolhido();
    } else if (ds.ct === 'cardio') {
      const tipo = ctTipoAtual(ct);
      if (!ct.atual || ct.atual.sessao.modality !== tipo.modality) {
        const sessao = novaSessaoSkeleton(tipo.modality, tipo.kind, ct.inicio);
        sessao.local = ctLocalPorDefeito();
        ct.atual = { nome: tipo.label, sessao };
        ct.treinosPorTipo[ct.tipo] = ct.atual;
      }
      return ctEditarEscolhido();
    } else if (ds.ct === 'editar-atual') {
      return ctEditarEscolhido();
    } else if (ds.ct === 'add-semana') {
      ctDefinirSemanas(ct.semanas.length + 1); ct.mostrarFim = false; ct.semanaFoco = ct.semanas.length - 1;
    } else if (ds.ctAplicarSemana !== undefined) {
      ctAplicarASemana(Number(ds.ctAplicarSemana));
    } else if (ds.ctCopiarSemana !== undefined) {
      const w = Number(ds.ctCopiarSemana);
      if (ctSemanaTemTreinos(w + 1)) ct.confirmarCopia = w; // destino com treinos → perguntar
      else { ctCopiarSemana(w); ct.mostrarFim = false; }
    } else if (ds.ctCopia) {
      const w = ct.confirmarCopia;
      ct.confirmarCopia = null;
      if (w != null && ds.ctCopia !== 'cancelar') ctCopiarSemana(w, ds.ctCopia);
    } else if (ds.ctLimparSemana !== undefined) {
      const w = Number(ds.ctLimparSemana);
      if (ct.editar?.w === w) ctFecharEditorSemGuardar();
      ct.semanas[w].dias = ct.semanas[w].dias.map(() => []);
    } else if (ds.ctRemoverSemana !== undefined) {
      ctDefinirSemanas(ct.semanas.length - 1); ct.mostrarFim = false;
    } else if (ds.ctTipo) {
      ct.tipo = ds.ctTipo;
      const tipo = ctTipoAtual(ct);
      let treino = ct.treinosPorTipo[ct.tipo] || null;
      if (!treino && tipo.kind !== 'list') {
        const sessao = novaSessaoSkeleton(tipo.modality, tipo.kind, ct.inicio);
        sessao.local = ctLocalPorDefeito();
        treino = { nome: tipo.label, sessao };
        ct.treinosPorTipo[ct.tipo] = treino;
      }
      ct.atual = treino;
    } else if (ds.ctGrupo) {
      ct.grupo = ds.ctGrupo; ct.personalizado = null;
    } else if (ds.ctModelo) {
      const m = CT_MODELOS.find(x => x.id === ds.ctModelo);
      ct.atual = { nome: m.nome, modeloId: m.id, sessao: ctSessaoExercicios(ctItensDoModelo(m)) };
      ct.treinosPorTipo.exercicios = ct.atual;
      return ctEditarEscolhido();
    } else if (ds.ctAdd) {
      const { w, d } = slotDe(ds.ctAdd);
      return ctAbrirEscolha(w, d);
    } else if (ds.ctSlotEditar) {
      const { w, d, id } = slotDe(ds.ctSlotEditar);
      const slot = ct.semanas[w].dias[d].find(x => x.id === id);
      ct.semanaFoco = w;
      if (slot) return ctAbrirEditor(slot.sessao, { alvo: 'slot', w, dia: d, id });
    } else if (ds.ctSlotTrocar) {
      const { w, d, id } = slotDe(ds.ctSlotTrocar);
      return ctAbrirEscolha(w, d, id);
    } else if (ds.ctSlotRemover) {
      const { w, d, id } = slotDe(ds.ctSlotRemover);
      ct.semanas[w].dias[d] = ct.semanas[w].dias[d].filter(x => x.id !== id);
      if (ct.editar?.id === id) ctFecharEditorSemGuardar();
    } else if (ds.ctDuracao) {
      if (ds.ctDuracao === 'custom') ct.mostrarFim = true;
      else { ct.mostrarFim = false; ctDefinirSemanas(Number(ds.ctDuracao)); }
    } else if (ct.personalizado && (ds.ctPZona || ds.ctPObj || ds.ctPEquip)) {
      const [set, v] = ds.ctPZona ? [ct.personalizado.zonas, ds.ctPZona] : ds.ctPObj ? [ct.personalizado.objetivos, ds.ctPObj] : [ct.personalizado.equip, ds.ctPEquip];
      if (set.has(v)) set.delete(v); else set.add(v);
    } else if (ct.personalizado && ds.ctPMin) {
      ct.personalizado.min = Number(ds.ctPMin);
    } else if (ct.personalizado && el.hasAttribute('data-ct-p-local')) {
      ct.personalizado.local = el.getAttribute('data-ct-p-local');
    } else if (ct.personalizado && el.hasAttribute('data-ct-p-ex')) {
      const lista = ct.personalizado.escolhidos, exerciseId = el.getAttribute('data-ct-p-ex');
      const i = lista.indexOf(exerciseId);
      if (i >= 0) lista.splice(i, 1); else lista.push(exerciseId);
    }
    if (['calendario', undefined].includes(ct.vista)) ct.dirty = true;
    ctRender();
  });
  host.addEventListener('input', event => {
    if (!event.target.matches('[data-ct-p-busca]') || !ct.personalizado) return;
    ct.personalizado.busca = event.target.value;
    document.getElementById('gcwoCtPersResultados').innerHTML = ctRenderResultadosPersonalizado();
  });
  host.addEventListener('change', (e) => {
    if (e.target.closest('#gcwoPanel')) return;
    const ds = e.target.dataset;
    const wd = (v) => { const [w, d] = v.split(':').map(Number); return { w, d }; };
    if (ds.ctColAtivo) { const { w, d } = wd(ds.ctColAtivo); ctSetDisp(w, d, { ativo: e.target.checked }); }
    else if (ds.ctColMin) {
      const { w, d } = wd(ds.ctColMin), raw = e.target.value;
      const v = raw === '' ? null : minutosDisponiveis(Number(raw));
      if (e.target.validity?.badInput || (raw !== '' && v === null)) { e.target.reportValidity(); return; }
      ctSetDisp(w, d, { ativo: v !== 0, min: v });
    }
    else if (ds.ctColLocal) { const { w, d } = wd(ds.ctColLocal); ctSetDisp(w, d, { local: e.target.value }); }
    else if ('ctInicio' in ds) {
      if (!e.target.value) return;
      const n = ct.semanas.length, personalizado = ct.mostrarFim;
      ct.inicio = e.target.value;
      if (personalizado) ctAjustarSemanas(); else ctDefinirSemanas(n);
    }
    else if ('ctFim' in ds) { if (!e.target.value || e.target.value < ct.inicio) return ctRender(); ct.fim = e.target.value; ctAjustarSemanas(); }
    else return;
    ct.dirty = true;
    ctRender();
  });
}

function step2EmEdicao() {
  return !!(_panelDraft || _pendingSlot);
}
function renderStep2Body() {
  const host = document.getElementById('gcwoStep2Body');
  if (!host) return;
  host.closest('.gcwo-care-editor')?.classList.toggle('gcwo-workout-editing',step2EmEdicao());
  if (step2EmEdicao()) {
    _patientMainTab = 'prescription';
    refreshPatientMainTabs();
    if (_embeddedCare) {
      if (!host.querySelector('#gcwoCalGrid')) renderCalendarMode(host);
      host.closest('.gcwo-care-editor')?.classList.add('gcwo-workout-editing');
      const editor = host.querySelector('#gcwoEditorInline');
      if (_panelDraft) {
        editor.innerHTML = '<div class="gcwo-panel" id="gcwoPanel"></div>';
        renderPanel();
      } else renderEditMode(editor);
      const header = document.querySelector('.care-workspace-header');
      editor.style.scrollMarginTop = header ? `${header.offsetHeight + 8}px` : '';
      editor.scrollIntoView({ block: 'start' });
    } else renderEditMode(host);
  } else if (_patientMainTab === 'followup') {
    host.innerHTML = renderPatientFollowupSection();
    wirePatientFollowupSection();
  } else renderCalendarMode(host);
  _embeddedCare?.onChange?.(haSessoesPorGravar() || step2EmEdicao());
}

function refreshPatientMainTabs() {
  document.querySelectorAll('[data-patient-main-tab]').forEach(btn => btn.classList.toggle('on', btn.getAttribute('data-patient-main-tab') === _patientMainTab));
}

function refreshPatientFeedbackDot() {
  const dot = document.querySelector('.gcwo-main-tab-dot');
  if (dot) dot.hidden = !_patientHasFeedback;
}

function wirePatientMainTabs() {
  document.querySelectorAll('[data-patient-main-tab]').forEach(btn => btn.addEventListener('click', () => {
    if (step2EmEdicao() && btn.getAttribute('data-patient-main-tab') !== 'prescription') return;
    _patientMainTab = btn.getAttribute('data-patient-main-tab');
    refreshPatientMainTabs();
    renderStep2Body();
  }));
}

/* ================================================================
   MODO 1 — calendário (datas reais, todas as semanas visíveis)
   ================================================================ */
let _biblioteca = bibliotecaVazia();
const modelosEditados = new Map();
const modelosCircuito = () => [...BLOCOS_EXERCICIO.filter(b=>b.categorias.includes('Circuitos')&&!modelosEditados.has(b.id)),...modelosEditados.values()];
const focoModelo = b => b.foco || ({inferiores:'Membro inferior',superiores:'Membro superior',core:'Core',inteiro:'Corpo todo'})[b.id];
const modeloCircuito = id => modelosCircuito().find(b=>b.id===id);
const doseModelo = (b,id) => b.doses?.[id] || {measure:'time',value:30,rest_after_s:15};
function editarModeloCircuito(modelo) {
  const sessao = modelo ? sessaoBlocoParaDia(_panelDraft.date, true, modelo) : null;
  if (modelo && !sessao) { showPanelErro('Este modelo tem exercícios indisponíveis.'); return; }
  _panelDraft.blocks = sessao?.blocks || [novoBlocoCircuitoVoltas()];
  _panelDraft.training_block = sessao?.training_block || null;
  _panelDraft.circuit_config = sessao?.circuit_config || null;
  renderStep2Body();
}
const rascunhosModalidades = new Map();
function bibliotecaVazia() { return { categoria: 'Circuitos', minutos: 20, nivel: 'leve', bloco: null, escolhidos: new Map(), aquecimento: 5, retorno: 5, dias: new Set(), repetir: false, mensagem: '' }; }

function bibliotecaSelecionados(bloco) {
  const resolvido = resolverBloco(bloco, _state.exercisesCatalog);
  const ids = _biblioteca.escolhidos.get(bloco.id) || bloco.ids;
  return resolvido.exercicios.filter(ex => ids.includes(ex.id));
}
function resumoRegioes(exercicios) {
  const grupos = distribuicaoRegional(exercicios, organizarExercicio);
  return grupos.length ? grupos.map(([nome, n]) => `${nome}: ${n}`).join(' · ') : 'Região por confirmar';
}
function resumoExerciciosSessao(s) {
  const exercicios = exerciciosDaSessao(s, _state.exercisesCatalog);
  const fixos = (s.blocks || []).filter(b => b.tipo === 'fixed' || (b.intervals || []).every(i => i.type === 'mobilizacao'));
  if (!exercicios.length && !fixos.length) return '';
  return `<details class="gcwo-bloco-exercicios"><summary>Ver exercícios / blocos (${exercicios.length || fixos.length})</summary>
    ${exercicios.length ? `<small>${escHtml(resumoRegioes(exercicios))}</small><ol>${exercicios.map(ex => `<li>${escHtml(ex.name)}</li>`).join('')}</ol>` : ''}
    ${fixos.length ? `<ul>${fixos.map(b => `<li>${escHtml(b.name)} · ${tempoPlanoCasa(b.duration_sec ?? tempoCircuitoGuardado(b))}</li>`).join('')}</ul>` : ''}
  </details>`;
}
function renderBibliotecaBlocos() {
  const b = _biblioteca;
  const escolhido = modeloCircuito(b.bloco);
  const modelos=modelosCircuito();
  const materiais=[...new Set(modelos.map(m=>m.material||'Por classificar'))];
  const filtrados=modelos.filter(m=>(!b.foco||focoModelo(m)===b.foco)&&(!b.material||(m.material||'Por classificar')===b.material));
  return `<section class="gcwo-biblioteca" id="gcwoBiblioteca">
    <h2 class="gcwo-section-title">1. Escolher um circuito pré-feito</h2>
    <p>Os exercícios, tempos e pausas já estão preenchidos. Escolha o circuito e os dias.</p>
    <div class="gcwo-bib-filtros"><label class="gcwo-field"><span>Tempo de treino principal</span><select id="gcwoBibMinutos">${[10,20,30].map(n => `<option value="${n}"${n === b.minutos ? ' selected' : ''}>${n} minutos</option>`).join('')}</select></label><label>Foco <select id="gcwoBibFoco"><option value="">Todos</option>${['Membro inferior','Membro superior','Core','Corpo todo'].map(f=>`<option ${b.foco===f?'selected':''}>${f}</option>`).join('')}</select></label>
      <label>Material <select id="gcwoBibMaterial"><option value="">Todos</option>${materiais.map(m=>`<option ${b.material===m?'selected':''}>${escHtml(m)}</option>`).join('')}</select></label><button type="button" class="gcBtnGhost" data-novo-circuito>+ Criar novo circuito</button><span class="gcwo-bib-nota">+ ${b.aquecimento} min de aquecimento e ${b.retorno} min de retorno à calma</span></div>
    ${!_state.catalogLoaded ? '<p>A carregar circuitos…</p>' : `<div class="gcwo-bib-grid">${filtrados.map(bloco => {
      const r = resolverBloco(bloco, _state.exercisesCatalog);
      const exemplo = sessaoBlocoParaDia(_state.startDate, true, bloco);
      const voltas = exemplo?.blocks.find(x => x.tipo === 'voltas')?.rounds || 0;
      return `<article class="gcwo-bib-card${b.bloco === bloco.id ? ' on' : ''}"><h3>${escHtml(bloco.nome.replace('Bloco', 'Circuito'))}</h3>
        <p><strong>${b.minutos} min de treino · ${b.minutos+b.aquecimento+b.retorno} min de duração-alvo total</strong></p>
        <p>${escHtml([focoModelo(bloco),bloco.material].filter(Boolean).join(' · '))}</p>
        <ol>${bibliotecaSelecionados(bloco).map(ex => {
          const dose=doseModelo(bloco,ex.id);
          return `<li>${ex.photo_url?`<img class="gcwo-circ-ex-thumb" src="${escAttr(ex.photo_url)}" alt="">`:''} ${escHtml(ex.name)} · ${dose.value} ${dose.measure==='reps'?'repetições':'s'}</li>`;
        }).join('')}</ol><button type="button" class="gcBtnGhost" data-editar-circuito="${escAttr(bloco.id)}">Editar modelo</button>
        <div class="gcwo-bib-dose">${voltas} voltas · 60 s entre voltas</div>
        <details><summary>Ver sessão completa</summary>${exemplo ? `<ul>${exemplo.blocks.map(x=>`<li>${escHtml(x.name)}${x.tipo==='fixed'?` · ${tempoPlanoCasa(x.duration_sec)}`:''}</li>`).join('')}</ul>` : ''}</details>
        ${r.emFalta.length ? `<p class="gcwo-erro">Modelo indisponível: faltam ${r.emFalta.length} exercícios no catálogo.</p>` : ''}
        <button type="button" class="${b.bloco===bloco.id?'gcBtnSuccess':'gcBtnGhost'}" data-bib-bloco="${bloco.id}" ${r.emFalta.length ? 'disabled' : ''}>${b.bloco === bloco.id ? 'Circuito selecionado' : 'Usar este circuito'}</button></article>`;
    }).join('')}</div>`}
    ${escolhido ? `<div class="gcwo-bib-selecao"><h3>2. Colocar ${escHtml(escolhido.nome.replace('Bloco','Circuito'))} nos dias</h3>
      <div class="gcwo-bib-presets"><button type="button" class="gcBtnGhost" data-bib-dias="0,2,4">2.ª / 4.ª / 6.ª</button><button type="button" class="gcBtnGhost" data-bib-dias="1,3">3.ª / 5.ª</button><button type="button" class="gcBtnGhost" data-bib-dias="5,6">Sábado / Domingo</button></div>
      <div class="gcwo-bib-dias">${DIAS_SEMANA.map((d,i)=>`<label class="gcwo-bib-check"><input type="checkbox" data-bib-dia="${i}" ${b.dias.has(i)?'checked':''}>${d.label}</label>`).join('')}</div>
      <label class="gcwo-bib-check"><input type="checkbox" id="gcwoBibRepetir" ${b.repetir?'checked':''}>Repetir estes dias em todas as semanas do programa</label>
      ${b.confirmar ? `<div class="gcwo-bib-conflito" role="alert"><p>Estes dias já têm treino. Como pretende colocar o circuito?</p><button type="button" class="gcBtnGhost" data-bib-confirmacao="substituir">Substituir os circuitos pré-feitos destes dias</button><button type="button" class="gcBtnGhost" data-bib-confirmacao="juntar">Acrescentar sem substituir</button><button type="button" class="gcBtnGhost" data-bib-confirmacao="cancelar">Cancelar</button><p class="gcwo-bib-nota">Treinos específicos e protocolos mantêm-se.</p></div>` : ''}
      <button type="button" class="gcBtnSuccess" id="gcwoBibAplicar" ${b.dias.size?'':'disabled'}>Colocar circuito nos dias selecionados</button>
      <p class="gcwo-muted">A colocação é direta. Pode editar um treino depois, se precisar. O programa fica gravado em «Guardar plano».</p>
      <details class="gcwo-bib-opcional"><summary>Ajustar este circuito · opcional</summary>
      ${resolverBloco(escolhido, _state.exercisesCatalog).exercicios.map(ex => `<label class="gcwo-bib-check"><input type="checkbox" data-bib-exercicio="${ex.id}" ${bibliotecaSelecionados(escolhido).some(x=>x.id===ex.id)?'checked':''}>${escHtml(ex.name)}</label>`).join('')}
      <div class="gcwo-bib-filtros"><label class="gcwo-field"><span>Aquecimento (min)</span><input id="gcwoBibAquecimento" type="number" min="0" max="30" value="${b.aquecimento}"></label><label class="gcwo-field"><span>Retorno à calma (min)</span><input id="gcwoBibRetorno" type="number" min="0" max="30" value="${b.retorno}"></label></div></details>
      </div>` : ''}
    <p class="gcwo-bib-nota" role="status">${escHtml(b.mensagem || 'Circuitos-base do catálogo para revisão clínica antes de guardar. Os vídeos enviados ainda não foram transcritos para esta biblioteca.')}</p>
  </section>`;
}
function wireBibliotecaBlocos() {
  const host = document.getElementById('gcwoBiblioteca');
  if (!host) return;
  host.addEventListener('click', e => {
    const button = e.target.closest('button'); if (!button) return;
    if(button.hasAttribute('data-novo-circuito'))return editarModeloCircuito();
    if(button.dataset.editarCircuito)return editarModeloCircuito(modeloCircuito(button.dataset.editarCircuito));
    if (button.dataset.bibCategoria) { _biblioteca.categoria = button.dataset.bibCategoria; _biblioteca.bloco = null; }
    if (button.dataset.bibConfirmacao) { if(button.dataset.bibConfirmacao==='cancelar'){_biblioteca.confirmar=false;renderStep2Body();return;} return aplicarCircuitoPreFeito(button.dataset.bibConfirmacao); }
    if (button.id === 'gcwoBibAplicar') return aplicarCircuitoPreFeito();
    if (button.dataset.bibDias) { _biblioteca.dias = new Set(button.dataset.bibDias.split(',').map(Number)); renderStep2Body(); return; }
    if (button.dataset.bibBloco) { _biblioteca.bloco = button.dataset.bibBloco; _biblioteca.dias = new Set([(dataDeIso(_panelDraft.date).getUTCDay() + 6) % 7]); _biblioteca.mensagem=''; }
    if (button.dataset.bibCategoria || button.dataset.bibBloco) renderStep2Body();
  });
  host.addEventListener('change', e => {
    if (['gcwoBibFoco','gcwoBibMaterial'].includes(e.target.id)) { _biblioteca[e.target.id==='gcwoBibFoco'?'foco':'material']=e.target.value; renderStep2Body(); return; }
    if (e.target.dataset.bibDia !== undefined) { const dia=Number(e.target.dataset.bibDia); e.target.checked ? _biblioteca.dias.add(dia) : _biblioteca.dias.delete(dia); renderStep2Body(); return; }
    if (e.target.id === 'gcwoBibRepetir') { _biblioteca.repetir=e.target.checked; return; }
    if (e.target.dataset.bibExercicio) {
      const bloco = modeloCircuito(_biblioteca.bloco);
      const ids = new Set(bibliotecaSelecionados(bloco).map(x => x.id));
      e.target.checked ? ids.add(e.target.dataset.bibExercicio) : ids.delete(e.target.dataset.bibExercicio);
      _biblioteca.escolhidos.set(bloco.id, [...ids]);
    } else {
      const campos = { gcwoBibMinutos: 'minutos', gcwoBibNivel: 'nivel', gcwoBibAquecimento: 'aquecimento', gcwoBibRetorno: 'retorno' };
      const campo = campos[e.target.id]; if (!campo) return;
      const value = campo === 'nivel' ? e.target.value : Number(e.target.value);
      if (campo !== 'nivel' && (e.target.value === '' || !Number.isFinite(value) || value < 0 || value > 30)) { e.target.reportValidity?.(); return; }
      _biblioteca[campo] = value;
    }
    renderStep2Body();
  });
}
function sessaoBlocoParaDia(date, predefinido = false, bloco = modeloCircuito(_biblioteca.bloco)) {
  if (!bloco) return;
  const exs = bibliotecaSelecionados(bloco);
  if (!exs.length || resolverBloco(bloco, _state.exercisesCatalog).emFalta.length) return;
  const b = _biblioteca, circuito = predefinido || ['Circuitos', 'HIIT'].includes(b.categoria);
  const s = novaSessaoSkeleton(circuito ? 'Circuito' : 'Ginásio', circuito ? 'circuit' : 'list', date);
  s.local = 'Casa';
  s.training_block = { id: bloco.id, name: predefinido ? bloco.nome.replace('Bloco', 'Circuito') : bloco.nome, category: b.categoria, level: b.nivel, main_target_min: b.minutos };
  if (circuito) {
    s.circuit_config = { nivel: b.nivel, minutos: b.minutos + b.aquecimento + b.retorno, aquecimento: b.aquecimento, retorno: b.retorno, voltas: 1, trabalho: 30, transicao: 15, pausa: 60 };
    s.circuit_config.voltas = Math.max(1, Math.floor((b.minutos * 60 + 60) / (exs.length * 45 + 60)));
    const segundosVolta=exs.reduce((total,ex)=>{const dose=doseModelo(bloco,ex.id);return total+duracaoTrabalhoExercicioCircuito(dose).segundos+dose.rest_after_s},0);
    const voltas=Math.floor((b.minutos*60+60)/(segundosVolta+60));
    const proposta=bloco.doses?{voltas:bloco.rounds??voltas,marcha:0,erro:(bloco.rounds??voltas)<1}:proporComposicaoCircuito(s.circuit_config,exs.length);
    s.circuit_config.voltas=proposta.voltas;
    if (proposta.erro) return;
    s._limiteMin = s.circuit_config.minutos;
    const fixo = (name, min) => ({ block_id: uuid(), tipo: 'fixed', name, duration_sec: min * 60 });
    s.blocks = [
      ...(b.aquecimento ? [fixo('Aquecimento — marcha confortável e mobilização suave', b.aquecimento)] : []),
      { block_id: uuid(), tipo: 'voltas', name: bloco.nome, rounds: proposta.voltas, rest_between_rounds_s: bloco.rest_between_rounds_s ?? 60, exercicios: exs.map(ex => ({ id: uuid(), exercise_id: ex.id, name: ex.name, ...doseModelo(bloco,ex.id) })) },
      ...(proposta.marcha > 0 ? [fixo('Complemento do bloco principal — marcha confortável', proposta.marcha / 60)] : []),
      ...(b.retorno ? [fixo('Retorno à calma — marcha lenta e respiração confortável', b.retorno)] : []),
    ];
    s.notes = `Duração-alvo do bloco principal: ${b.minutos} min. Rever voltas, execução e pausas antes de prescrever.${b.categoria === 'HIIT' ? ' HIIT: intensidade e recuperação têm de ser individualizadas pelo prescritor.' : ''}`;
  } else s.items = exs.map(novoItemDeExercicio);
  return s;
}
function aplicarCircuitoPreFeito(modo = 'perguntar') {
  const datas=[]; const primeira=_biblioteca.repetir?segundaFeiraDeIso(_state.startDate):segundaFeiraDeIso(_panelDraft.date);
  for(let segunda=primeira;segunda<=_state.endDate;segunda=addDiasIso(segunda,7)){
    for(const dia of [..._biblioteca.dias].sort()) { const date=addDiasIso(segunda,dia); if(date>=_state.startDate&&date<=_state.endDate) datas.push(date); }
    if(!_biblioteca.repetir)break;
  }
  const sessoes=datas.map(date=>sessaoBlocoParaDia(date,true));
  if(!datas.length||sessoes.some(s=>!s)){_biblioteca.mensagem='Selecione dias dentro do programa e um circuito completo.';renderStep2Body();return;}
  if(modo==='perguntar'&&datas.some(date=>_state.sessions.some(s=>s.date===date))){_biblioteca.confirmar=true;renderStep2Body();return;}
  if(modo==='substituir')_state.sessions=_state.sessions.filter(s=>!datas.includes(s.date)||!s.training_block);
  _biblioteca.confirmar=false;
  for(const s of sessoes){s.order=_state.sessions.filter(x=>x.date===s.date).length;_state.sessions.push(s);} _biblioteca.mensagem=`Circuito colocado em ${sessoes.length} dia(s). Pode escolher outro circuito e outros dias.`;
  _biblioteca.dias=new Set();renderStep2Body();renderCalGrid();updateGerarButtonState();
}

async function renovarApenasAcesso() {
  if (_renewingAccess || _savingPrescription) return;
  const patientId = _state.patient?.id, clinicId = _state.clinicId, prescriptionId = _state.activePrescriptionId;
  const date = document.getElementById('gcwoDataValidadeLink')?.value;
  const status = document.getElementById('gcwoRenovarEstado'), button = document.getElementById('gcwoRenovarAcesso');
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) { status.textContent = 'Escolha a nova data de validade.'; return; }
  // A renovação só altera a validade. Alterações ao programa precisam do botão Guardar.
  const current = buildFinalData();
  const baseline = _embeddedCare?.savedFingerprint || _state.savedFingerprint;
  if (baseline) {
    const before = JSON.parse(baseline), after = structuredClone(current);
    [before, after].forEach(x => { delete x.linkExpiryDate; delete x.linkExpiryMode; });
    if (JSON.stringify(before) !== JSON.stringify(after)) { status.textContent = 'Existem alterações ao programa. Guarde o plano antes de renovar apenas o acesso.'; return; }
  }
  button.disabled = true; _renewingAccess = true;
  try {
    const { data: saved, error } = await window.sb.from('wo_prescriptions').select('id,data,expires_at,content_version')
      .eq('id', prescriptionId).eq('patient_id', patientId).eq('clinic_id', clinicId).eq('status', 'active').single();
    if (error || !saved) throw new Error('Não foi possível confirmar o plano. Reabra a ficha.');
    if (baseline) {
      const local = JSON.parse(baseline), remote = { ...saved.data };
      [local, remote].forEach(x => { delete x.linkExpiryMode; delete x.linkExpiryDate; });
      if (JSON.stringify(local.sessions) !== JSON.stringify((remote.sessions || []).map(sessaoParaGravar))) throw new Error('O programa foi alterado noutra sessão. Reabra a ficha antes de renovar.');
    }
    const data = { ...saved.data, linkExpiryMode: 'selected_date', linkExpiryDate: date };
    const { data: updated, error: updateError } = await window.sb.from('wo_prescriptions').update({ expires_at: expiresAtDeIso(date).toISOString(), data })
      .eq('id', saved.id).eq('patient_id', patientId).eq('clinic_id', clinicId).eq('status', 'active').eq('expires_at', saved.expires_at).eq('content_version', saved.content_version)
      .select('id,content_version').single();
    if (updateError || !updated) throw new Error('Não foi possível renovar. O plano pode ter sido alterado; reabra a ficha.');
    if (_state.patient?.id !== patientId || _state.clinicId !== clinicId || _state.activePrescriptionId !== prescriptionId) return;
    _state.linkExpiryMode = 'selected_date'; _state.linkExpiryDate = date;
    _state.activePrescriptionVersion = updated.content_version;
    _state.savedFingerprint = JSON.stringify(buildFinalData());
    if (_embeddedCare) _embeddedCare.savedFingerprint = _state.savedFingerprint;
    status.textContent = `Validade atualizada até ${fmtDataPtIso(date)}. Mesmo link; programa preservado.`;
    updateGerarButtonState();
    await _embeddedCare?.onSaved?.();
  } catch (error) { status.textContent = error.message; }
  finally { _renewingAccess = false; button.disabled = false; }
}

function copiarSemanaPrincipal() {
  const segunda = semanasParaMostrar()[0], domingo = addDiasIso(segunda, 6);
  const originais = _state.sessions.filter(s => s.date >= segunda && s.date <= domingo);
  if (!originais.length) return;
  const novasDatas = originais.map(s => addDiasIso(s.date, 7));
  if (novasDatas.some(date => date > _state.endDate || date < _state.startDate)) { window.alert('A semana seguinte ultrapassa o período do plano. Altere primeiro a data de fim se pretender prolongá-lo.'); return; }
  const ocupado = novasDatas.some(date => _state.sessions.some(s => s.date === date));
  if (ocupado && !window.confirm('A semana seguinte já tem treinos. Juntar cópias sem substituir os treinos existentes?')) return;
  originais.forEach(s => copiarSessaoParaData(s, addDiasIso(s.date, 7)));
  const ultimo = novasDatas.sort().at(-1);
  _calendarFirstMonday = addDiasIso(segunda, 7);
  renderStep2Body();
  updateGerarButtonState();
}

let abrirPrescricaoLombalgia = false;
let modeloLombalgiaC = null;
function modeloLombalgiaDoDoente() {
  return modeloLombalgiaC?.patient === _state.patient?.id &&
    modeloLombalgiaC?.clinic === _state.clinicId ? modeloLombalgiaC : null;
}
function renderConteudoLombalgia() {
  const linhas = exercicios => exercicios.map(ex => `<li>${escHtml(ex.name)} · ${escHtml(ex.dose)}</li>`).join('');
  return `<h4>Aquecimento · 2 séries</h4><ol>${linhas(AQUECIMENTO)}</ol>
    ${Object.entries(CIRCUITOS_LOMBALGIA).map(([nome, ex]) => `<h4>Circuito ${nome} · 3 voltas</h4><ol>${linhas(ex)}</ol>`).join('')}
    <p>30 s entre exercícios e 60–90 s entre voltas. Aquecimento apenas no início.</p>`;
}

function renderPrescricaoLombalgia() {
  const modelo = modeloLombalgiaDoDoente();
  return `<details id="gcwoLombalgia" class="gcwo-plan-settings-disclosure" ${abrirPrescricaoLombalgia ? 'open' : ''}><summary>${escHtml(TITULO_LOMBALGIA)}</summary>
    <form id="gcwoLombalgiaForm">
      ${renderConteudoLombalgia()}
      <p>A em casa: segunda, quarta e sexta. B em casa: terça, quinta e sábado.</p>
      <label class="gcwo-field">Circuito C · Ginásio / PT
        <select name="circuitoC"><option value="">Só circuitos A e B</option>${modelo ? '<option value="C">Circuito C · modelo preparado nesta prescrição</option>' : ''}</select>
      </label>
      <p>Para disponibilizar o C, prepare a sessão no editor de força e escolha «Usar como Circuito C».</p>
      <label><input type="checkbox" name="ptPendente"> PT ainda sem dias marcados</label>
      <p>Com dias marcados: A à segunda e quinta, B à terça e sábado, C à quarta e sexta.</p>
      <button type="submit" class="gcBtnSuccess">Colocar no calendário</button>
      <p role="status" id="gcwoLombalgiaEstado"></p>
    </form>
  </details>`;
}

function colocarLombalgiaNoCalendario(event) {
  event.preventDefault();
  const status = document.getElementById('gcwoLombalgiaEstado');
  const origem = new FormData(event.currentTarget);
  const cId = origem.get('circuitoC');
  const modeloC = cId ? modeloLombalgiaDoDoente() : null;
  const pendente = Boolean(modeloC && origem.has('ptPendente'));
  const emFalta = exerciciosLombalgiaEmFalta(_state.exercisesCatalog);
  if (emFalta.length) { status.textContent = 'Exercícios por carregar no catálogo: ' + emFalta.join(', '); return; }
  const inicio = _state.startDate > isoHoje() ? _state.startDate : isoHoje();
  if (inicio > _state.endDate) { status.textContent = 'Defina as datas do plano.'; return; }
  if (_state.sessions.some(s => s.date >= inicio && s.date <= _state.endDate && s.training_block?.category === PROGRAMA_LOMBALGIA)) {
    status.textContent = 'Já existem circuitos deste protocolo no período. Reveja as sessões no calendário.';
    return;
  }
  const modeloGuardado = modeloC?.blocks || null;
  const novas = [];
  let ultimaSemana = null;
  for (let data = inicio; data <= _state.endDate; data = addDiasIso(data, 1)) {
    const letra = circuitoLombalgiaNoDia(data, Boolean(modeloC && !pendente));
    if (!letra) continue;
    const semana = segundaFeiraDeIso(data);
    const sessao = novaSessaoSkeleton('Circuito', 'circuit', data);
    sessao.local = letra === 'C' ? 'Ginásio' : 'Casa';
    sessao.notes = 'Origem: ' + TITULO_LOMBALGIA;
    sessao.training_block = { id: letra, name: 'Circuito ' + letra, category: PROGRAMA_LOMBALGIA };
    if (pendente && semana !== ultimaSemana) {
      sessao.training_block.pt_template = modeloGuardado;
      sessao.training_block.pt_strength_blocks = modeloC.strength_blocks;
    }
    sessao.strength_blocks = letra === 'C'
      ? structuredClone(modeloC.strength_blocks)
      : blocosLombalgia(letra, _state.exercisesCatalog, uuid);
    sessao.blocks = compilarForca(sessao.strength_blocks);
    sessao.strength_version = 1;
    novas.push(sessao);
    ultimaSemana = semana;
  }
  _state.sessions.push(...novas);
  renderCalGrid();
  updateGerarButtonState();
  _embeddedCare?.onChange?.(true);
  status.textContent = novas.length + ' sessões colocadas. Guarde o plano para as disponibilizar no link.';
}

function renderCalendarMode(host) {
  if (_loadingPlanoActivo) {
    host.innerHTML = `<section class="gcwo-card"><span class="gcwo-muted">A verificar se este doente já tem um plano activo…</span></section>`;
    return;
  }

  const hoje = isoHoje();
  const temPlano = Boolean(_embeddedCare && _state.activePrescriptionId);
  const terminado = temPlano && _state.endDate < hoje;
  const futuro = temPlano && _state.startDate > hoje;
  const acessoExpirado = temPlano && _state.linkExpiryDate && _state.linkExpiryDate < hoje;

  // O calendário já não fica condicionado a "escolher a duração" — startDate/endDate
  // vêm sempre com um valor (novo plano ou carregado), por isso aparece sempre (9 ago
  // 2026). "Copiar uma semana para as outras" saiu: sem semanas numeradas fixas, deixou
  // de fazer sentido — "Duplicar para…" no menu ⋮ de cada sessão cobre o mesmo caso e
  // mais (pode duplicar para dias de semanas diferentes de uma vez).
  host.innerHTML = `
    <section class="gcwo-prescription-card">
      ${terminado ? `<p>Plano anterior terminou a ${escHtml(fmtDataPtIso(_state.endDate))}.</p><button type="button" class="gcBtnGhost" id="gcwoNovoAposTermino">Prescrever novo plano</button>` : ''}
      ${futuro ? `<p>Plano agendado para ${escHtml(fmtDataPtIso(_state.startDate))}. <button type="button" class="gcBtnGhost" id="gcwoPrimeiraSemana">Ver primeira semana do plano</button></p>` : ''}
      ${!terminado && acessoExpirado ? '<p><strong>Acesso expirado.</strong> Pode renovar o acesso nas definições do plano abaixo.</p>' : ''}
    ${_embeddedCare ? `<details id="gcwoPlanSettings" class="gcwo-plan-settings-disclosure" ${_planSettingsExpanded?'open':''}><summary>Definições do plano</summary>${renderDatasPlanoSection()}</details>` : ''}
    ${!terminado ? renderPrescricaoLombalgia() : ''}
    <div class="gcwo-calendar-card">
      <div class="gcwo-cal-head">
        <div><h2 class="gcwo-section-title">${_embeddedCare ? 'Planeamento semanal' : 'Calendário do plano'}</h2><p>Adicione um treino ou arraste-o para mudar de dia.</p></div>
        <div class="gcwo-cal-nav">
          ${_embeddedCare ? '<button type="button" class="gcBtnGhost gcBtnSm" id="gcwoCalHoje">Hoje</button>' : ''}
          <button type="button" class="gcBtnGhost gcBtnSm" id="gcwoCalAnterior">‹ Semana anterior</button>
          <span id="gcwoCalIntervalo" class="gcwo-cal-nav-label"></span><button type="button" class="gcBtnGhost gcBtnSm" id="gcwoCopiarSemana" ${terminado ? 'disabled' : ''}>Copiar semana seguinte</button>
          <button type="button" class="gcBtnGhost gcBtnSm" id="gcwoCalSeguinte">Semana seguinte ›</button>
        </div>
      </div>
      <div id="gcwoCalGrid"></div>
    </div>
    <div id="gcwoEditorInline"></div>
    ${terminado || _embeddedCare ? '' : `
      <div class="gcwo-prescription-head"><div><h2>Prescrição de exercício</h2><p>Selecione um dia no calendário para prescrever.</p></div><div class="gcwo-prescription-head-right"><button type="button" class="gcwo-criar-treino-btn" id="gcwoCriarTreino">Criar treino específico</button><span>${escHtml(diasEntreInclusivo(_state.startDate, _state.endDate))} dias</span></div></div>
      ${renderDatasPlanoSection()}
    `}

    ${_embeddedCare ? renderEstadoPlanoGroup() : ''}
    </section>
  `;

  document.getElementById('gcwoLombalgiaForm')?.addEventListener('submit', colocarLombalgiaNoCalendario);
  if (abrirPrescricaoLombalgia) {
    document.getElementById('gcwoLombalgia')?.scrollIntoView({ block: 'nearest' });
    abrirPrescricaoLombalgia = false;
  }
  if (!terminado || _embeddedCare) wireDatasPlanoSection();
  document.getElementById('gcwoNovoAposTermino')?.addEventListener('click', e => terminarPlanoActivo(_state.activePrescriptionId, e.currentTarget));
  document.getElementById('gcwoCalHoje')?.addEventListener('click', () => {
    _calendarFirstMonday = segundaFeiraDeIso(isoHoje());
    renderCalGrid();
  });
  document.getElementById('gcwoPrimeiraSemana')?.addEventListener('click', () => {
    _calendarFirstMonday = segundaFeiraDeIso(_state.startDate);
    renderCalGrid();
  });
  renderCalGrid();
  document.getElementById('gcwoCalAnterior').addEventListener('click', () => navegarCalendario(-7));
  document.getElementById('gcwoCalSeguinte').addEventListener('click', () => navegarCalendario(7));
  document.getElementById('gcwoGerar')?.addEventListener('click', handleGerar);
  document.getElementById('gcwoCopiarSemana').addEventListener('click', copiarSemanaPrincipal);
  document.getElementById('gcwoCriarTreino')?.addEventListener('click', () => {
    if (!_embeddedCare) return abrirCriarTreino();
    const grid = document.getElementById('gcwoCalGrid');
    if (!grid.querySelector('[data-add-date]')) {
      const hoje = isoHoje();
      _calendarFirstMonday = segundaFeiraDeIso(hoje < _state.startDate ? _state.startDate : hoje > _state.endDate ? _state.endDate : hoje);
      renderCalGrid();
    }
    grid.scrollIntoView({ block: 'start' });
    const primeiroDia = grid.querySelector('.gcwo-calday-hoje [data-add-date]') || grid.querySelector('[data-add-date]');
    primeiroDia?.focus({ preventScroll: true });
  });
  document.getElementById('gcwoTerminarPlano')?.addEventListener('click', (e) => terminarPlanoActivo(_state.activePrescriptionId, e.currentTarget));
}

function renderPatientFollowupSection() {
  return `<section class="gcwo-patient-followup gcwo-patient-followup-tab">
    <div class="gcwo-followup-title"><div><h2>Acompanhamento</h2><span>Dados recolhidos antes e depois do treino.</span></div></div>
    <div class="gcwo-followup-tabs" role="tablist">
      <button type="button" role="tab" data-followup-tab="readiness" class="${_patientFollowupTab === 'readiness' ? 'on' : ''}">Prontidão de hoje</button>
      <button type="button" role="tab" data-followup-tab="sessions" class="${_patientFollowupTab === 'sessions' ? 'on' : ''}">Treinos realizados</button>
    </div>
    <div class="gcwo-followup-content" id="gcwoPatientFollowupContent">${_patientFollowupTab === 'readiness' ? `
      <div class="gcwo-readiness-empty"><span class="dot"></span><div><b>Sem dados de prontidão para hoje</b><p>Ainda não existe avaliação pré-treino nem ligação a VRC, sono ou energia. Não são usados dados inventados.</p></div></div>
      <div class="gcwo-planned-session">${sessaoHojeResumoHtml()}</div>` : '<div class="gcwo-muted">A carregar os treinos registados…</div>'}</div>
  </section>`;
}

function sessaoHojeResumoHtml() {
  const sessoes = (_state.sessions || []).filter(s => s.date === isoHoje());
  if (!sessoes.length) return '<span>Sem sessão prevista para hoje.</span>';
  return `<div><b>Sessão prevista</b><span>${sessoes.map(s => TIPO_META[tipoKey(s)]?.label || s.modality || 'Sessão').join(' · ')}</span></div>`;
}

function wirePatientFollowupSection() {
  document.querySelectorAll('[data-followup-tab]').forEach(btn => btn.addEventListener('click', () => {
    _patientFollowupTab = btn.getAttribute('data-followup-tab');
    const current = document.querySelector('.gcwo-patient-followup');
    const wrap = document.createElement('div'); wrap.innerHTML = renderPatientFollowupSection();
    current?.replaceWith(wrap.firstElementChild); wirePatientFollowupSection();
  }));
  if (_patientFollowupTab === 'sessions') carregarLeituraTreinosDoDoente();
}

async function carregarLeituraTreinosDoDoente() {
  const host = document.getElementById('gcwoPatientFollowupContent');
  if (!host) return;
  if (!_state.activePrescriptionId) { host.innerHTML = '<div class="gcwo-readiness-empty"><div><b>Ainda não há plano activo</b><p>Os resultados surgirão depois da primeira prescrição e do primeiro treino registado.</p></div></div>'; return; }
  const { data, error } = await window.sb.from('wo_session_logs').select('session_id,logged_at,rpe,feel,note').eq('prescription_id', _state.activePrescriptionId).order('logged_at', { ascending:false }).limit(30);
  if (error) { host.innerHTML = '<div class="gcwo-muted">Não foi possível carregar os treinos.</div>'; return; }
  if (!data?.length) { host.innerHTML = '<div class="gcwo-readiness-empty"><div><b>Sem treinos registados</b><p>O feedback aparecerá aqui ligado à sessão correspondente.</p></div></div>'; return; }
  const { data: readinessData, error: readinessError } = await window.sb.from('wo_session_readiness').select('session_id,feeling,has_symptoms,symptom_note,answered_at').eq('prescription_id', _state.activePrescriptionId);
  const readinessPorSessao = new Map((readinessError ? [] : readinessData || []).map(registo => [registo.session_id, registo]));
  const nomesSentir = [null, 'Muito mal', 'Mal', 'Razoável', 'Bem', 'Muito bem'];
  host.innerHTML = `<div class="gcwo-followup-context"><strong>Treino realizado pelo doente</strong><span>Compara como o doente estava antes da sessão com a resposta registada no final. Uma resposta isolada não condiciona automaticamente o treino.</span></div><div class="gcwo-training-reading">${data.map(log => {
    const sessao = [...(_state.sessions || []), ...(_state.archivedPeriodSessions || [])].find(s => s.session_id === log.session_id);
    const readiness = readinessPorSessao.get(log.session_id);
    const antes = readiness ? `<div class="gcwo-training-before"><b>Antes do treino</b><span>Como se sentia: <strong>${escHtml(nomesSentir[readiness.feeling] || '—')}</strong></span><span>Sintomas ou dor: <strong>${readiness.has_symptoms ? 'Sim' : 'Não'}</strong></span>${readiness.symptom_note ? `<p>${escHtml(readiness.symptom_note)}</p>` : ''}</div>` : '<div class="gcwo-training-before empty"><b>Antes do treino</b><span>Prontidão não avaliada.</span></div>';
    return `<article><div><b>${escHtml(TIPO_META[tipoKey(sessao || {})]?.label || sessao?.modality || 'Treino')}</b><span>Realizado em ${escHtml(new Date(log.logged_at).toLocaleString('pt-PT', { dateStyle:'medium', timeStyle:'short' }))}</span></div>${antes}<div class="metrics"><span>Esforço final <b>${escHtml(log.rpe ?? '—')}/10</b></span><span>Bem-estar final <b>${escHtml(log.feel ?? '—')}/5</b></span></div>${log.note ? `<p>${escHtml(log.note)}</p>` : ''}</article>`;
  }).join('')}</div>`;
}

// Uma semana de cada vez, de segunda a domingo. A navegação mantém as datas reais. Os treinos das restantes semanas continuam no programa guardado.
function semanasParaMostrar() {
  const segInicio = segundaFeiraDeIso(_state.startDate);
  const segFim = segundaFeiraDeIso(_state.endDate);
  if (!_calendarFirstMonday || (!_embeddedCare && (_calendarFirstMonday < segInicio || _calendarFirstMonday > segFim))) {
    _calendarFirstMonday = segInicio;
  }
  return [_calendarFirstMonday];
}

function navegarCalendario(dias) {
  _calendarFirstMonday = addDiasIso(_calendarFirstMonday || segundaFeiraDeIso(_state.startDate), dias);
  renderCalGrid();
}

// Posiciona o menu ⋮ como position:fixed calculado a partir do botão que o abriu.
// Bug reportado 9 ago 2026: o menu "ia para baixo" e ficava cortado — a causa era
// o overflow-x:auto de .gcwo-calrow, que em CSS também recorta a vertical. Fixed
// escapa a esse corte (não depende do overflow de nenhum antepassado) e, se não
// houver espaço por baixo do botão, abre para cima em vez de ficar escondido.
function posicionarMenuFlutuante(btn, menu) {
  const r = btn.getBoundingClientRect();
  const menuW = 172;
  const menuHEstimado = 200;
  let left = r.right - menuW;
  if (left < 8) left = 8;
  if (left + menuW > window.innerWidth - 8) left = window.innerWidth - menuW - 8;
  let top = r.bottom + 4;
  if (top + menuHEstimado > window.innerHeight - 8) top = Math.max(8, r.top - menuHEstimado - 4);
  menu.style.position = 'fixed';
  menu.style.left = left + 'px';
  menu.style.top = top + 'px';
}

function respostaQuestionarioDia(date) {
  const disponibilidade = _disponibilidadeQuestionario?.disponibilidade;
  const dia = (dataDeIso(date).getUTCDay() + 6) % 7;
  return disponibilidade?.semanal[dia];
}

function textoQuestionarioDia(resposta) {
  if (!resposta) return '';
  const tempo = resposta.tempo === 'curto' ? 'Menos de 20 min' : resposta.min == null ? '' : `${resposta.min} min`;
  const modalidades = (resposta.modalidades || []).map(m => ['Exercício em casa', 'Circuito'].includes(m) ? 'Exercício / Circuitos' : m);
  return resposta.estado === 'descanso' ? 'Prefere descansar'
    : resposta.estado === 'indisponivel' ? 'Indisponível'
    : [tempo, ...modalidades].filter(Boolean).join(' · ');
}

function resumoQuestionarioDia(resposta) {
  const resumo = textoQuestionarioDia(resposta);
  return resumo ? `<div class="gcwo-questionario-dia"><small>Questionário do doente</small><span>${escHtml(resumo)}</span></div>` : '';
}

function renderPlaneamentoQuestionario(date) {
  const questionario = _disponibilidadeQuestionario;
  const dias = questionario?.disponibilidade?.semanal;
  const rotulo = `Questionário do doente · ${diaSemanaDeIso(date).label}, ${fmtDiaMesCurtoIso(date)}`;
  if (!dias?.length) {
    const mensagem = questionario?.status === 'indisponivel'
      ? 'Não foi possível consultar a disponibilidade.'
      : 'Sem disponibilidade diária registada.';
    return `<div class="gcwo-workout-week"><small>${escHtml(rotulo)}</small><strong>${mensagem}</strong></div>`;
  }

  const inicio = segundaFeiraDeIso(date);
  const resumo = textoQuestionarioDia(respostaQuestionarioDia(date)) || 'Sem indicação para este dia';
  const semana = DIAS_SEMANA.map((dia, index) => {
    const iso = addDiasIso(inicio, index);
    return `<li${iso === date ? ' aria-current="date"' : ''}>
      <strong>${escHtml(dia.label)} · ${escHtml(fmtDiaMesCurtoIso(iso))}</strong>
      <span>${escHtml(textoQuestionarioDia(respostaQuestionarioDia(iso)) || 'Sem indicação')}</span>
    </li>`;
  }).join('');
  return `<details class="gcwo-workout-week">
    <summary><span class="gcwo-workout-week-day"><small>${escHtml(rotulo)}</small><strong>${escHtml(resumo)}</strong></span>
      <span class="gcwo-workout-week-toggle"><span>Ver semana</span><span>Recolher semana</span></span>
    </summary>
    <ul class="gcwo-workout-week-grid" aria-label="Disponibilidade semanal indicada pelo doente">${semana}</ul>
  </details>`;
}

function renderCalGrid() {
  const host = document.getElementById('gcwoCalGrid');
  if (!host) return;
  const semanas = semanasParaMostrar();
  const hoje = isoHoje();
  const primeiroDia = semanas[0];
  const ultimoDia = addDiasIso(semanas.at(-1), 6);
  const intervalo = document.getElementById('gcwoCalIntervalo');
  if (intervalo) intervalo.textContent = `${fmtDiaMesCurtoIso(primeiroDia)} – ${fmtDiaMesCurtoIso(ultimoDia)}`;
  const anterior = document.getElementById('gcwoCalAnterior');
  const seguinte = document.getElementById('gcwoCalSeguinte');
  if (anterior) anterior.disabled = !_embeddedCare && addDiasIso(primeiroDia, -1) < segundaFeiraDeIso(_state.startDate);
  if (seguinte) seguinte.disabled = !_embeddedCare && addDiasIso(ultimoDia, 1) > addDiasIso(segundaFeiraDeIso(_state.endDate), 6);

  // Cabeçalho dos dias da semana (SEG..DOM) uma única vez no topo — antes cada
  // linha de semana repetia isto por baixo do intervalo de datas, o que o Morais
  // achou poluído. Agora é só isto, sem nenhuma etiqueta de semana a separar as linhas.
  const cabecalho = _embeddedCare ? '' : `
    <div class="gcwo-calweekday-header">
      ${DIAS_SEMANA.map(d => `<span>${d.label}</span>`).join('')}
    </div>`;

  host.innerHTML = cabecalho + semanas.map((segIso, wi) => `
    <div class="gcwo-calweek">
      <div class="gcwo-calrow">
        ${DIAS_SEMANA.map((d, di) => {
          const iso = addDiasIso(segIso, di);
          // "before-start" cobre agora os dois lados fora do plano — antes de startDate
          // ou depois de endDate — reaproveitando o mesmo estilo esbatido dos dois casos.
          const fora = iso < _state.startDate || iso > _state.endDate || Boolean(_embeddedCare && _state.activePrescriptionId && _state.endDate < hoje);
          const sessions = fora ? [] : _state.sessions.filter(s => s.date === iso).sort((a, b) => a.order - b.order);
          return `
          <div class="gcwo-calday${iso === hoje ? ' gcwo-calday-hoje' : ''}${fora ? ' before-start' : ''}" data-calendar-date="${iso}"${fora ? '' : ` data-day="${iso}"`}>
            ${_embeddedCare ? `<strong class="gcwo-calday-name">${escHtml(d.full)}</strong>` : ''}
            <div class="gcwo-calday-top">
              <span class="num"${iso === hoje ? ' aria-current="date"' : ''}>${escHtml(fmtDiaMesCurtoIso(iso))}${iso === hoje ? ' · Hoje' : ''}</span>
            </div>
            ${_embeddedCare ? resumoQuestionarioDia(respostaQuestionarioDia(iso)) : ''}
            ${_embeddedCare ? `<small class="gcwo-cal-prescrito">${fora ? 'Fora do plano' : sessions.length ? 'Treino prescrito' : 'Sem treino prescrito'}</small>` : ''}
            <div class="gcwo-calsessions">
              ${sessions.map(s => {
                const meta = metaSessao(s);
                const momentoLabel = MOMENTOS_SESSAO.find(m => m.value === s.momento)?.label;
                const modoLabel = s.kind === 'list' && modoExecucaoGinasio(s) === 'guided' ? 'Guiado' : null;
                return `
                <div class="gcwo-calsession-row" data-sid="${s.session_id}">
                  <span class="gcwo-calsession-handle" data-drag-sid="${s.session_id}" title="Arrastar para mover">${ICON_GRIP}</span>
                  <button type="button" class="gcwo-calsession-body" data-edit-session="${s.session_id}">
                    <span class="gcwo-calsession-icon" style="background:${meta.bg};color:${meta.fg}">${meta.icon}</span>
                    <span class="gcwo-calsession-name">${escHtml(nomeCurtoSessao(s))}${s.local === 'Clínica' ? ' · Clínica' : ''}</span>
                  </button>
                  ${resumoExerciciosSessao(s)}
                  <button type="button" class="gcwo-calsession-menubtn" data-menu-session="${s.session_id}" title="Mais ações">${ICON_DOTS}</button>
                  <div class="gcwo-calsession-menu" id="gcwoCalMenu-${s.session_id}" hidden>
                    <button type="button" data-menu-action="editar" data-sid="${s.session_id}">${ICON_PENCIL}<span>Editar</span></button>
                    <button type="button" data-menu-action="mover" data-sid="${s.session_id}">${ICON_MOVE}<span>Mover para…</span></button>
                    <button type="button" data-menu-action="duplicar" data-sid="${s.session_id}">${ICON_COPY}<span>Duplicar para…</span></button>
                    <button type="button" class="danger" data-menu-action="apagar" data-sid="${s.session_id}">${ICON_TRASH}<span>Apagar</span></button>
                  </div>
                </div>`;
              }).join('') || (_embeddedCare && !fora ? '<small>Sem treino</small>' : '')}
            </div>
            ${!fora ? `<button type="button" class="gcwo-calday-add" data-add-date="${iso}" title="Prescrever treino" aria-label="Prescrever treino em ${escAttr(fmtDataPtIso(iso))}">${ICON_MAIS} Prescrever</button>` : ''}
          </div>`;
        }).join('')}
      </div>
    </div>
  `).join('');

  host.querySelectorAll('[data-add-date]').forEach(btn => {
    btn.addEventListener('click', () => {
      const date = btn.getAttribute('data-add-date');
      const resposta = _embeddedCare ? respostaQuestionarioDia(date) : null;
      const preferencias = resposta?.estado === 'treino' ? resposta.modalidades : null;
      const modalidade = preferencias?.length === 1
        ? SESSAO_MODALIDADES.find(tipo => tipo.enabled && tipo.modality ===
            (['Exercício em casa', 'Exercício / Circuitos'].includes(preferencias[0]) ? 'Circuito' : preferencias[0]))
        : null;
      _pendingSlot = { date };
      if (modalidade) openPanelNovo(modalidade.modality, modalidade.kind);
      else renderStep2Body();
    });
  });
  host.querySelectorAll('[data-edit-session]').forEach(btn => {
    btn.addEventListener('click', () => openPanelEditar(btn.getAttribute('data-edit-session')));
  });

  // ⋮ por sessão — só um menu aberto de cada vez; fecha os outros antes de abrir o clicado.
  host.querySelectorAll('[data-menu-session]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const sid = btn.getAttribute('data-menu-session');
      const menu = document.getElementById('gcwoCalMenu-' + sid);
      const abrir = menu.hidden;
      host.querySelectorAll('.gcwo-calsession-menu').forEach(m => { m.hidden = true; });
      if (abrir) posicionarMenuFlutuante(btn, menu);
      menu.hidden = !abrir;
    });
  });
  host.querySelectorAll('[data-menu-action]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (btn.disabled) return;
      const sid = btn.getAttribute('data-sid');
      const action = btn.getAttribute('data-menu-action');
      document.getElementById('gcwoCalMenu-' + sid).hidden = true;
      if (action === 'editar') openPanelEditar(sid);
      else if (action === 'apagar') apagarSessaoNoCalendario(sid);
      else if (action === 'mover') abrirDayPicker(sid, 'mover');
      else if (action === 'duplicar') abrirDayPicker(sid, 'duplicar');
    });
  });
  wireCalMenuDocClickOnce();
  wireCalDragAndDrop(host);
  _embeddedCare?.onCalendar?.(host, _state.sessions);
}

function nomeCurtoSessao(s) {
  if (tipoKey(s) === 'patologia') return ['A','B'].includes(s.pubalgia_circuit) ? 'Circuito '+s.pubalgia_circuit : metaSessao(s).label;
  if (s.training_block?.name) return s.training_block.name;
  const nomes = { list:'Fortal.', ginasio:'Fortal.', corrida:'Corrida', ciclismo:'Cicl.', natacao:'Natação', caminhada:'Caminh.', walk:'Caminh.', circuito:'Circuito', circuit:'Circuito' };
  return nomes[tipoKey(s)] || TIPO_META[tipoKey(s)]?.label || 'Treino';
}

// Arrastar pela pega de 6 pontos (⠿) — elemento à parte do corpo da sessão e do menu ⋮
// (redesenho do calendário, 9 ago 2026). Só a pega é `draggable`, por isso arrastar só
// começa a partir dela; o resto da sessão continua a abrir a edição normalmente. Larga
// sobre um dia e reaproveita moverSessaoParaDia() tal e qual — mesma função do menu
// "Mover para…", mantém sempre o session_id.
function wireCalDragAndDrop(host) {
  host.querySelectorAll('.gcwo-calsession-handle').forEach(handle => {
    handle.setAttribute('draggable', 'true');
    handle.addEventListener('dragstart', (e) => {
      const sid = handle.getAttribute('data-drag-sid');
      e.dataTransfer.setData('text/plain', sid);
      e.dataTransfer.effectAllowed = 'move';
      handle.closest('.gcwo-calsession-row')?.classList.add('dragging');
    });
    handle.addEventListener('dragend', () => {
      handle.closest('.gcwo-calsession-row')?.classList.remove('dragging');
      host.querySelectorAll('.gcwo-calday.drop-target').forEach(d => d.classList.remove('drop-target'));
    });
  });

  host.querySelectorAll('.gcwo-calday[data-day]').forEach(day => {
    day.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      day.classList.add('drop-target');
    });
    day.addEventListener('dragleave', () => day.classList.remove('drop-target'));
    day.addEventListener('drop', (e) => {
      e.preventDefault();
      day.classList.remove('drop-target');
      const sid = e.dataTransfer.getData('text/plain');
      const destino = day.getAttribute('data-day');
      if (sid && destino) moverSessaoParaDia(sid, destino);
    });
  });
}

// Apagar directamente do chip do calendário, sem passar pelo painel — acção mais rápida
// do que abrir para editar só para apagar. Pede confirmação por ser irreversível a partir
// daqui (o painel de edição não pede porque lá já é um passo deliberado a mais).
function apagarSessaoNoCalendario(sessionId) {
  const s = _state.sessions.find(x => x.session_id === sessionId);
  if (!s) return;
  const meta = TIPO_META[tipoKey(s)];
  if (!window.confirm(`Apagar a sessão "${meta.label}"? Não é possível desfazer.`)) return;
  _state.sessions = _state.sessions.filter(x => x.session_id !== sessionId);
  if (_panelDraft && _panelDraft.session_id === sessionId) fecharPanel();
  else renderCalGrid();
  updateGerarButtonState();
}

// Fecha qualquer menu ⋮ aberto ao clicar fora dele — mesmo padrão do popover de
// clínicas do ecrã inicial (wireLandingDocClickOnce), ligado uma única vez ao document.
function wireCalMenuDocClickOnce() {
  if (_calMenuDocClickWired) return;
  _calMenuDocClickWired = true;
  document.addEventListener('click', (e) => {
    document.querySelectorAll('.gcwo-calsession-menu').forEach(menu => {
      if (menu.hidden) return;
      if (menu.contains(e.target)) return;
      const wrap = menu.closest('.gcwo-calsession-row');
      if (wrap && wrap.contains(e.target)) return;
      menu.hidden = true;
    });
  });
}

/* ================================================================
   "Mover para…" / "Duplicar para…" — modal de escolha de dia(s)
   Mover: 1 clique num dia executa logo (muda `date`, mantém session_id).
   Duplicar: escolhe vários dias (podem ser de semanas diferentes) e
   confirma — cada cópia recebe um session_id novo. Em ambos: se o dia
   de destino já tiver outras sessões, a sessão junta-se-lhes — nunca
   substitui (decisão de 9 ago 2026). Oferece sempre os mesmos dias que
   estão visíveis no calendário (semanasParaMostrar()).
   ================================================================ */
function abrirDayPicker(sessionId, mode) {
  const sessao = _state.sessions.find(x => x.session_id === sessionId);
  _dayPicker = {
    sessionId,
    mode,
    selecionados: new Set(),
    firstMonday: segundaFeiraDeIso(sessao?.date || _state.startDate)
  };
  renderDayPicker();
}
function fecharDayPicker() {
  _dayPicker = null;
  document.getElementById('gcwoDayPickerOverlay')?.remove();
}

function renderDayPicker() {
  let overlay = document.getElementById('gcwoDayPickerOverlay');
  if (!_dayPicker) { overlay?.remove(); return; }

  const s = _state.sessions.find(x => x.session_id === _dayPicker.sessionId);
  if (!s) { fecharDayPicker(); return; }

  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'gcwoDayPickerOverlay';
    overlay.className = 'gcwo-modal-overlay';
    overlay.addEventListener('click', (e) => { if (e.target === overlay) fecharDayPicker(); });
    document.body.appendChild(overlay);
  }

  const meta = TIPO_META[tipoKey(s)];
  const segInicioPlano = segundaFeiraDeIso(_state.startDate);
  const segFimPlano = segundaFeiraDeIso(_state.endDate);
  const primeiraSegunda = _dayPicker.firstMonday || segInicioPlano;
  const semanas = [primeiraSegunda, addDiasIso(primeiraSegunda, 7)];
  const podeAnterior = primeiraSegunda > segInicioPlano;
  const podeSeguinte = addDiasIso(primeiraSegunda, 14) <= segFimPlano;
  const mover = _dayPicker.mode === 'mover';
  const nSel = _dayPicker.selecionados.size;

  overlay.innerHTML = `
    <div class="gcwo-modal gcwo-daypicker-modal">
      <div class="gcwo-modal-head">
        <span class="gcwo-panel-icon" style="background:${meta.bg};color:${meta.fg}">${meta.icon}</span>
        <h3>${mover ? 'Mover sessão para…' : 'Duplicar sessão para…'}</h3>
        <button type="button" id="gcwoDayPickerClose" title="Fechar">${ICON_CLOSE}</button>
      </div>
      <div class="gcwo-modal-body">
        <p class="gcwo-daypicker-hint">${mover ? 'Clica no dia de destino.' : 'Escolhe um ou vários dias e confirma. Cada dia recebe uma cópia independente.'}</p>
        <div class="gcwo-daypicker-nav">
          <button type="button" class="gcBtnGhost" id="gcwoDayPickerPrev" ${podeAnterior ? '' : 'disabled'}>‹ Semanas anteriores</button>
          <span>${escHtml(fmtIntervaloIso(primeiraSegunda, addDiasIso(primeiraSegunda, 13)))}</span>
          <button type="button" class="gcBtnGhost" id="gcwoDayPickerNext" ${podeSeguinte ? '' : 'disabled'}>Semanas seguintes ›</button>
        </div>
        ${semanas.map((segIso, wi) => `
          <div class="gcwo-daypicker-week">
            <div class="gcwo-calweek-label">${escHtml(fmtIntervaloIso(segIso, addDiasIso(segIso, 6)))}</div>
            <div class="gcwo-daypicker-row">
              ${DIAS_SEMANA.map((d, di) => {
                const iso = addDiasIso(segIso, di);
                const isSource = s.date === iso;
                const foraDoPlano = iso < _state.startDate || iso > _state.endDate;
                const temSessoes = _state.sessions.some(x => x.date === iso && x.session_id !== s.session_id);
                const selecionado = _dayPicker.selecionados.has(iso);
                return `
                <button type="button" class="gcwo-daypicker-cell${isSource ? ' source' : ''}${foraDoPlano ? ' out' : ''}${selecionado ? ' on' : ''}" data-date="${iso}" ${isSource || foraDoPlano ? 'disabled' : ''}>
                  <span class="dname">${d.label}</span>
                  <span class="num">${escHtml(fmtDiaMesCurtoIso(iso))}</span>
                  ${isSource ? '<span class="tag">actual</span>' : (foraDoPlano ? '<span class="tag">fora do plano</span>' : (temSessoes ? '<span class="dot" title="Já tem sessões — esta junta-se"></span>' : ''))}
                </button>`;
              }).join('')}
            </div>
          </div>`).join('')}
      </div>
      ${mover ? '' : `
      <div class="gcwo-panel-footer">
        <button type="button" class="gcBtnGhost" id="gcwoDayPickerCancelar">Cancelar</button>
        <button type="button" class="gcBtnSuccess" id="gcwoDayPickerConfirmar" ${nSel ? '' : 'disabled'}>Duplicar para ${nSel} dia${nSel === 1 ? '' : 's'}</button>
      </div>`}
    </div>
  `;
  wireDayPicker();
}

function wireDayPicker() {
  document.getElementById('gcwoDayPickerClose').addEventListener('click', fecharDayPicker);
  document.getElementById('gcwoDayPickerCancelar')?.addEventListener('click', fecharDayPicker);
  document.getElementById('gcwoDayPickerPrev')?.addEventListener('click', () => {
    _dayPicker.firstMonday = addDiasIso(_dayPicker.firstMonday, -14);
    renderDayPicker();
  });
  document.getElementById('gcwoDayPickerNext')?.addEventListener('click', () => {
    _dayPicker.firstMonday = addDiasIso(_dayPicker.firstMonday, 14);
    renderDayPicker();
  });

  document.querySelectorAll('#gcwoDayPickerOverlay [data-date]').forEach(cell => {
    cell.addEventListener('click', () => {
      const iso = cell.getAttribute('data-date');
      if (_dayPicker.mode === 'mover') {
        moverSessaoParaDia(_dayPicker.sessionId, iso);
        return;
      }
      if (_dayPicker.selecionados.has(iso)) _dayPicker.selecionados.delete(iso);
      else _dayPicker.selecionados.add(iso);
      renderDayPicker();
    });
  });

  document.getElementById('gcwoDayPickerConfirmar')?.addEventListener('click', () => {
    duplicarSessaoParaDias(_dayPicker.sessionId, [..._dayPicker.selecionados]);
  });
}

// Muda a data da própria sessão — mantém session_id (é a mesma sessão, só de dia
// diferente). Se o destino já tiver sessões, a movida entra a seguir às existentes.
function moverSessaoParaDia(sessionId, date) {
  const s = _state.sessions.find(x => x.session_id === sessionId);
  if (!s) return;
  if (date < _state.startDate || date > _state.endDate) { window.alert('A data está fora do período do plano.'); return; }
  if (s.date === date) { fecharDayPicker(); return; }
  s.date = date;
  s.order = _state.sessions.filter(x => x.date === date && x.session_id !== sessionId).length;
  fecharDayPicker();
  renderCalGrid();
  updateGerarButtonState();
}

// Cria uma cópia com session_id novo por cada dia escolhido — nunca reaproveita o
// session_id de origem, para não misturar registos que o doente já tenha feito numa
// sessão com os de outra.
// Cópia independente de uma sessão para outra data, no fim desse dia (mesma regra de sempre).
function copiarSessaoParaData(s, date) {
  const copy = structuredClone(s);
  copy.session_id = uuid();
  copy.date = date;
  copy.order = _state.sessions.filter(x => x.date === date).length;
  _state.sessions.push(copy);
  return copy;
}
function duplicarSessaoParaDias(sessionId, datas) {
  const s = _state.sessions.find(x => x.session_id === sessionId);
  if (!s || !datas.length) return;
  if (datas.some(date => date < _state.startDate || date > _state.endDate)) { window.alert('Existem datas fora do período do plano.'); return; }
  datas.forEach(date => copiarSessaoParaData(s, date));
  fecharDayPicker();
  renderCalGrid();
  updateGerarButtonState();
}

// "Copiar semana N para as outras" foi removido nesta fase (9 ago 2026): sem semanas
// numeradas fixas, "semana" deixou de ser uma unidade estável para copiar. "Duplicar
// para…" no menu ⋮ de cada sessão cobre o mesmo caso (e mais — dias de semanas
// diferentes numa só acção).

/* ================================================================
   Histórico do doente — "Ver planos anteriores"
   Lê wo_prescriptions filtrado por patient_id (activas, expiradas
   ou revogadas — nunca só "active"). O filtro tem de ir no pedido
   ao servidor (.eq no query builder → WHERE no PostgREST), nunca
   "buscar tudo e filtrar no browser".
   ================================================================ */
function prescricaoStatusInfo(p) {
  if (p.status !== 'active') return { label: 'Revogado', cls: 'revoked' };
  if (p.expires_at && new Date(p.expires_at) <= new Date()) return { label: 'Expirado', cls: 'expired' };
  return { label: 'Activo', cls: 'active' };
}

function prescricaoEstaActiva(p) {
  return p?.status === 'active' && (!p.expires_at || new Date(p.expires_at) > new Date());
}

async function openHistoryModal() {
  _historyOpen = true;
  _historyLoading = true;
  _historyError = '';
  _historyList = [];
  _historyDetail = null;
  renderHistoryModal();

  const { data, error } = await window.sb
    .from('wo_prescriptions')
    .select('id,token,status,expires_at,created_at,data')
    .eq('patient_id', _state.patient.id)
    .order('created_at', { ascending: false });

  _historyLoading = false;
  if (error) {
    console.error('[prescricao] falha a carregar histórico do doente:', error);
    _historyError = 'Erro ao carregar planos anteriores.';
  } else {
    _historyList = data || [];
  }
  renderHistoryModal();
}

function closeHistoryModal() {
  _historyOpen = false;
  _historyDetail = null;
  document.getElementById('gcwoHistoryOverlay')?.remove();
}

function renderHistoryModal() {
  let overlay = document.getElementById('gcwoHistoryOverlay');
  if (!_historyOpen) {
    overlay?.remove();
    return;
  }
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'gcwoHistoryOverlay';
    overlay.className = 'gcwo-modal-overlay';
    overlay.addEventListener('click', (e) => { if (e.target === overlay) closeHistoryModal(); });
    document.body.appendChild(overlay);
  }

  overlay.innerHTML = _historyDetail
    ? `
      <div class="gcwo-modal">
        <div class="gcwo-modal-head">
          <button type="button" class="gcwo-linkbtn" id="gcwoHistBack">‹ Planos anteriores</button>
          <button type="button" id="gcwoHistClose" title="Fechar">${ICON_CLOSE}</button>
        </div>
        <div class="gcwo-modal-body">
          <div style="margin-bottom:12px;">
            <button type="button" class="gcBtnGhost gcBtnSm" id="gcwoHistAplicar" ${(_historyDetail.data?.sessions || []).length && _historyDetail.data?.startDate ? '' : 'disabled'}>Aplicar este plano ao actual, a partir de ${escHtml(fmtDataPtIso(_state.startDate))}</button>
            ${prescricaoEstaActiva(_historyDetail) ? '<button type="button" class="gcBtnDanger gcBtnSm" id="gcwoHistTerminar">Terminar este plano</button>' : ''}
          </div>
          ${renderHistoryDetailHtml(_historyDetail)}
        </div>
      </div>`
    : `
      <div class="gcwo-modal">
        <div class="gcwo-modal-head">
          <h3>Planos anteriores</h3>
          <button type="button" id="gcwoHistClose" title="Fechar">${ICON_CLOSE}</button>
        </div>
        <div class="gcwo-modal-body">${renderHistoryListHtml()}</div>
      </div>`;

  wireHistoryModal();
}

function renderHistoryListHtml() {
  if (_historyLoading) return `<div class="gcwo-muted">A carregar…</div>`;
  if (_historyError) return `<div class="gcwo-erro">${escHtml(_historyError)}</div>`;
  if (!_historyList.length) return `<div class="gcwo-muted">Sem planos anteriores para este doente.</div>`;

  return _historyList.map(p => {
    const info = prescricaoStatusInfo(p);
    const nSessoes = (p.data?.sessions || []).length;
    const periodo = (p.data?.startDate && p.data?.endDate)
      ? fmtIntervaloIso(p.data.startDate, p.data.endDate)
      : new Date(p.created_at).toLocaleDateString('pt-PT');
    return `
      <button type="button" class="gcwo-history-item" data-id="${escAttr(p.id)}">
        <span class="gcwo-history-date">${escHtml(periodo)}</span>
        <span class="gcwo-history-meta">${nSessoes} sessõ${nSessoes === 1 ? 'ão' : 'es'}</span>
        <span class="gcwo-history-status ${info.cls}">${info.label}</span>
      </button>`;
  }).join('');
}

// Lista simples ordenada por data real — já não há "semanas" para agrupar (Fase A, 9 ago 2026).
function renderHistoryDetailHtml(p) {
  const sessions = [...(p.data?.sessions || []), ...(p.data?.archived_period_sessions || []).map(s => ({ ...s, _retiradaPeriodo: true }))].sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  if (!sessions.length) return `<div class="gcwo-muted">Este plano não tem sessões.</div>`;
  return `<ul class="gcwo-plano-itemlist">${sessions.map(s => {
    const cont = sessaoContagem(s);
    const dataTxt = s.date ? `${diaSemanaDeIso(s.date).full}, ${fmtDiaMesCurtoIso(s.date)}` : '(sem data)';
    return `<li>${escHtml(dataTxt)} — ${escHtml(s.modality)}${s.local ? ' · ' + escHtml(s.local) : ''} · ${cont.n} ${cont.label}${s._retiradaPeriodo ? ' · Retirada do período ativo' : ''}</li>`;
  }).join('')}</ul>`;
}

function wireHistoryModal() {
  document.getElementById('gcwoHistClose').addEventListener('click', closeHistoryModal);
  document.getElementById('gcwoHistBack')?.addEventListener('click', () => {
    _historyDetail = null;
    renderHistoryModal();
  });
  document.querySelectorAll('#gcwoHistoryOverlay [data-id]').forEach(btn => {
    btn.addEventListener('click', () => {
      const p = _historyList.find(x => x.id === btn.getAttribute('data-id'));
      if (!p) return;
      _historyDetail = p;
      renderHistoryModal();
    });
  });
  document.getElementById('gcwoHistAplicar')?.addEventListener('click', () => aplicarPrescricaoDoHistorico(_historyDetail));
  document.getElementById('gcwoHistTerminar')?.addEventListener('click', (e) => terminarPlanoActivo(_historyDetail?.id, e.currentTarget));
}

async function terminarPlanoActivo(prescriptionId, btn) {
  if (!prescriptionId || !_state.patient) return;
  const nome = _state.patient.full_name || 'este doente';
  const regressoAcompanhamento = _returnToAcompanhamento
    ? { ..._returnToAcompanhamento }
    : null;
  const confirmou = window.confirm(
    `Terminar o plano de ${nome}?\n\nO link deixa imediatamente de funcionar. Os treinos realizados e o histórico ficam guardados.`
  );
  if (!confirmou) return;

  const textoAnterior = btn?.textContent || 'Terminar plano';
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'A terminar…';
  }

  const { data, error } = await window.sb
    .from('wo_prescriptions')
    .update({ status: 'revoked' })
    .eq('id', prescriptionId)
    .eq('patient_id', _state.patient.id)
    .eq('clinic_id', _state.clinicId)
    .eq('status', 'active')
    .select('id')
    .maybeSingle();

  if (error || !data) {
    console.error('[prescricao] falha ao terminar plano:', error?.message || 'plano já não estava activo');
    window.alert('Não foi possível terminar o plano. Actualize a página e tente novamente.');
    if (btn) {
      btn.disabled = false;
      btn.textContent = textoAnterior;
    }
    return;
  }

  closeHistoryModal();
  _state.activePrescriptionId = null;
  _state.sessions = [];
  _state.archivedPeriodSessions = [];
  _state.__ultimoSnapshotGravado = JSON.stringify([]);
  if (_embeddedCare) {
    const novo = freshState(true);
    Object.assign(_state, { startDate: novo.startDate, endDate: novo.endDate, linkExpiryDate: novo.linkExpiryDate,
      dataRevisao: null, disponibilidadeTreino: null, savedLink: null, savedExpiresAt: null });
    _calendarFirstMonday = segundaFeiraDeIso(isoHoje());
    _embeddedCare.savedFingerprint = JSON.stringify(buildFinalData());
    renderStep2();
    await _embeddedCare.onSaved?.();
    return;
  }
  _state.patient = null;
  if (regressoAcompanhamento && typeof window.__gc_openAcompanhamentoPanel === 'function') {
    window.alert('Plano terminado. Os exercícios foram retirados do calendário e o histórico foi preservado.');
    window.__gc_openAcompanhamentoPanel(regressoAcompanhamento.patientId, regressoAcompanhamento.clinicId);
    return;
  }
  window.alert('Plano terminado. O link deixou de funcionar e o histórico foi preservado.');
  renderLanding();
}

// Aplica um plano antigo ao plano actual, deslocando as datas pela diferença entre o
// início do plano antigo e o início do plano actual — sempre com session_id novos,
// nunca reaproveitados do plano de origem (mesmo que já expirado). Acrescenta, nunca
// substitui (mesma regra do mover/duplicar de 9 ago 2026) — se um dia de destino já
// tiver sessões, a sessão aplicada junta-se-lhes.
function aplicarPrescricaoDoHistorico(prescricao) {
  const origem = prescricao?.data?.sessions || [];
  const inicioAntigo = prescricao?.data?.startDate;
  if (!origem.length || !inicioAntigo) return;

  const deslocamentoDias = Math.round((dataDeIso(_state.startDate) - dataDeIso(inicioAntigo)) / 86400000);
  const datasDestino = origem.map(s => addDiasIso(s.date, deslocamentoDias));
  const diasComConflito = [...new Set(datasDestino)].filter(iso => _state.sessions.some(s => s.date === iso));
  if (diasComConflito.length) {
    const ok = window.confirm(`Isto acrescenta sessões a ${diasComConflito.length} dia${diasComConflito.length === 1 ? '' : 's'} que já ${diasComConflito.length === 1 ? 'tem' : 'têm'} conteúdo no plano actual — nada é substituído, só se junta. Continuar?`);
    if (!ok) return;
  }

  origem.forEach(s => {
    const novaData = addDiasIso(s.date, deslocamentoDias);
    const copy = structuredClone(s);
    copy.session_id = uuid();
    copy.date = novaData;
    copy.order = _state.sessions.filter(x => x.date === novaData).length;
    _state.sessions.push(copy);
  });

  closeHistoryModal();
  renderStep2Body();
  updateGerarButtonState();
}

/* ================================================================
   MODO 2 — edição em ecrã inteiro (barra compacta + editor)
   Substitui a fila de dias + lista do dia + painel lateral (9 ago 2026):
   o calendário recolhe para uma linha, o editor ocupa o resto do ecrã.
   ================================================================ */
function renderEditMode(host) {
  const date = _panelDraft ? _panelDraft.date : _pendingSlot.date;
  const dia = diaSemanaDeIso(date);
  const modalidadeLabel = _panelDraft ? TIPO_META[tipoKey(_panelDraft)].label : 'Escolher tipo de sessão';

  const barra = `
    <div class="gcwo-editbar">
      <button type="button" class="gcwo-editbar-back" id="gcwoEditBack">← Calendário</button>
      <span class="gcwo-editbar-sep">|</span>
      <span class="gcwo-editbar-day">${dia.full}, ${escHtml(fmtDiaMesCurtoIso(date))}</span>
      <span class="gcwo-editbar-sep">|</span>
      <span class="gcwo-editbar-modalidade">${escHtml(modalidadeLabel)}</span>
    </div>`;
  host.innerHTML = `
    ${_embeddedCare ? `<div class="gcwo-workout-context">${barra}${renderPlaneamentoQuestionario(date)}</div>` : barra}
    <div id="gcwoEditArea"></div>
  `;

  document.getElementById('gcwoEditBack').addEventListener('click', fecharPanel);

  const area = document.getElementById('gcwoEditArea');
  if (_panelDraft) {
    area.innerHTML = `<div class="gcwo-panel" id="gcwoPanel"></div>`;
    renderPanel();
  } else {
    area.innerHTML = `
      <div class="gcwo-card">
        <span class="gcwo-field-label">Escolher tipo de sessão</span>
        <div class="gcwo-typegrid gcwo-typegrid-lg" id="gcwoTypegrid"></div>
      </div>`;
    renderTypegrid();
  }
}

/* ── "Escolher tipo de sessão" (dentro do modo de edição) ── */
function renderTypegrid() {
  const host = document.getElementById('gcwoTypegrid');
  if (!host) return;

  const preferencias = _embeddedCare && _pendingSlot ? respostaQuestionarioDia(_pendingSlot.date)?.modalidades || [] : [];
  const preferida = tipo => preferencias.includes(tipo.modality) || (tipo.modality === 'Circuito' && preferencias.includes('Exercício em casa'));
  const modalidades = [...SESSAO_MODALIDADES].sort((a, b) => Number(preferida(b)) - Number(preferida(a)));
  host.innerHTML = modalidades.map(t => {
    const meta = TIPO_META[tipoKey({ modality: t.modality })];
    return `
      <button type="button" class="gcwo-typecard" data-modality="${escAttr(t.modality)}" data-kind="${t.kind}"
        ${t.enabled ? '' : 'disabled title="Disponível numa próxima etapa"'}>
        <span class="ticon" style="background:${meta.bg};color:${meta.fg}">${meta.icon}</span>
        <span class="tname">${escHtml(meta.label)}</span>
        <span class="tdesc">${escHtml({
          'Ginásio': 'Máquinas, TRX, bandas e peso corporal',
          'Corrida': 'Tempo, distância, ritmo e zonas Z1–Z5',
          'Ciclismo': 'Tempo, distância, potência e Coggan Z1–Z7',
          'Natação': 'Distância, ritmo/100 m e zonas A1–SP3',
          'Caminhada': 'Tempo, distância e intensidade',
          'Circuito': 'Exercícios organizados por voltas',
          'Outra atividade': 'Nome e instruções personalizadas',
        }[t.modality] || '')}</span>
      </button>`;
  }).join('');

  host.querySelectorAll('[data-modality]:not([disabled])').forEach(btn => {
    btn.addEventListener('click', () => {
      openPanelNovo(btn.getAttribute('data-modality'), btn.getAttribute('data-kind'));
    });
  });
}

/* ================================================================
   Painel — criar/editar sessão (mesma lógica de sempre; só muda de
   moldura — deixou de ser uma aside estreita e passa a ocupar o
   ecrã inteiro dentro do modo de edição)
   ================================================================ */
function openPanelNovo(modality, kind) {
  if (!_pendingSlot) return;
  _biblioteca = bibliotecaVazia();
  rascunhosModalidades.clear();
  _panelDraft = novaSessaoSkeleton(modality, kind, _pendingSlot.date);
  _panelIsNovo = true;
  _panelCatalogFiltro = 'todos'; _panelCatalogFavoritos = false;
  _panelCatalogBusca = '';
  _panelEquipFiltro = new Set();
  _pendingSlot = null;
  renderStep2Body();
}
function openPanelEditar(sessionId) {
  const s = _state.sessions.find(x => x.session_id === sessionId);
  if (!s) return;
  _panelCatalogFiltro = 'todos'; _panelCatalogFavoritos = false;
  _panelCatalogBusca = '';
  _panelEquipFiltro = new Set();
  _panelDraft = cloneSession(s);
  _panelIsNovo = false;
  _pendingSlot = null;
  renderStep2Body();
}
function fecharPanel() {
  if (_panelDestino) {
    const destino = _panelDestino;
    _panelDraft = null; _panelIsNovo = false; _panelDestino = null;
    destino.onFechar();
    return;
  }
  _panelDraft = null;
  _panelIsNovo = false;
  _pendingSlot = null;
  renderStep2Body();
}

function renderPanel() {
  const panel = document.getElementById('gcwoPanel');
  if (!panel || !_panelDraft) return;

  const s = _panelDraft;
  const meta = usaEditorForca(s)?{...TIPO_META.ginasio,label:'Força / exercícios'}:TIPO_META[tipoKey(s)];
  const dia = diaSemanaDeIso(s.date);
  const painelCompacto = s.kind === 'card' || s.kind === 'walk';
  const cardioCare = _embeddedCare && s.kind === 'card' && modalidadeTemZona(s.modality);
  panel.classList.toggle('gcwo-care-cardio-panel', !!cardioCare);
  const locais = _embeddedCare ? ['', ...LOCAIS_SESSAO] : LOCAIS_SESSAO;
  const seletorLocal = `<span class="gcwo-field-label">Local da sessão${_embeddedCare ? ' (opcional)' : ''}</span>
    <div class="gcwo-chips" id="gcwoPLocalChips">
      ${locais.map(l => {
        const selecionado = (s.local || '') === l;
        return `<button type="button" class="gcwo-chip${selecionado ? ' on' : ''}" aria-pressed="${selecionado}" data-local="${escAttr(l)}">${escHtml(l || 'Sem local definido')}</button>`;
      }).join('')}
    </div>`;
  const cabecalhoCompacto = painelCompacto ? `
      <div class="gcwo-cardio-head-local">${seletorLocal}</div>
      ${cardioCare && s.modality === 'Natação' ? renderPainelNatacaoTopo(s) : ''}
      <button type="button" class="gcBtnGhost gcwo-session-zones" id="gcwoBtnZonasTreino">♥ ⚡ Zonas</button>` : '';

  const mostrarModalidades = _embeddedCare && _panelIsNovo && !_panelDestino;
  const tipos = mostrarModalidades ? SESSAO_MODALIDADES.filter(t => t.enabled) : [];
  const modalidadeAtiva = usaEditorForca(s) ? 'Ginásio' : s.modality;
  const modalidades = mostrarModalidades ? `<nav class="gcwo-bib-filtros" aria-label="Modalidades">${tipos.map(tipo => {
    const ativa = tipo.modality === modalidadeAtiva;
    const nome = tipo.kind === 'list' ? 'Força / exercícios' : tipo.modality;
    return `<button type="button" class="${ativa ? 'gcBtnSuccess' : 'gcBtnGhost'}" aria-pressed="${ativa}" data-modalidade-editor="${escAttr(tipo.modality)}">${escHtml(nome)}</button>`;
  }).join('')}</nav>` : '';
  const voltarCalendario = '<button type="button" class="gcwo-editbar-back" id="gcwoWorkoutBack">← Voltar ao calendário</button>';

  panel.innerHTML = `
    ${cardioCare ? `<div class="gcwo-cardio-navigation">${modalidades}${voltarCalendario}</div>`
      : _embeddedCare ? `<div class="gcwo-workout-context">${modalidades || voltarCalendario}${renderPlaneamentoQuestionario(s.date)}</div>${mostrarModalidades ? voltarCalendario : ''}` : ''}
    <div class="gcwo-panel-head${painelCompacto ? ' gcwo-cardio-panel-head' : ''}">
      <span class="gcwo-panel-icon" style="background:${meta.bg};color:${meta.fg}">${meta.icon}</span>
      <span class="gcwo-panel-titles"><h3>${meta.label}</h3><span class="sub">${dia.full}, ${escHtml(fmtDiaMesCurtoIso(s.date))}</span></span>
      ${cabecalhoCompacto}
      ${s.training_block ? `<p class="gcwo-bib-nota">${escHtml(s.training_block.name)} · alvo principal: ${s.training_block.main_target_min} min · confirme a dose e a duração calculada.</p>` : ''}
      ${!_panelIsNovo && !_panelDestino ? `<button type="button" class="gcwo-panel-headbtn" id="gcwoPanelApagar" title="Apagar sessão">${ICON_TRASH}</button>` : ''}
      <button type="button" class="gcwo-panel-headbtn close" id="gcwoPanelFechar" title="Fechar">${ICON_CLOSE}</button>
    </div>
    <div class="gcwo-panel-body">
      ${painelCompacto ? '' : `<div class="gcwo-session-setup-row${s.kind === 'list' ? '' : ' no-objective'}">
        <div class="gcwo-session-local-top">${seletorLocal}</div>
        ${s.kind === 'list' ? renderObjectiveControls() : ''}
        <button type="button" class="gcBtnGhost gcwo-session-zones" id="gcwoBtnZonasTreino">♥ ⚡ Zonas</button>
      </div>`}

      ${usaEditorForca(s)?renderPanelForca(s):s.kind === 'list' ? renderCatalogPickerSection(s) : ''}
      ${s.kind === 'walk' ? renderPanelCaminhada(s) : ''}
      ${s.kind === 'card' ? renderPanelCardio(s) : ''}
      ${s.kind === 'circuit' && !usaEditorForca(s) ? renderPanelCircuito(s) : ''}

      <details class="gcwo-session-details">
        <summary>Horário, modo de realização e anotações</summary>
        <div class="gcwo-session-details-body">
          <span class="gcwo-field-label">Momento do dia (opcional)</span>
          <div class="gcwo-chips" id="gcwoPMomentoChips">
            <button type="button" class="gcwo-chip${!s.momento ? ' on' : ''}" data-momento="">Sem indicar</button>
            ${MOMENTOS_SESSAO.map(m => `<button type="button" class="gcwo-chip${s.momento === m.value ? ' on' : ''}" data-momento="${m.value}">${escHtml(m.label)}</button>`).join('')}
          </div>
          ${s.kind === 'list' && !usaEditorForca(s) ? `
            <span class="gcwo-field-label">Como o doente realizará o treino</span>
            <div class="gcwo-mode-choice" id="gcwoPExecutionMode">
              <button type="button" class="gcwo-mode-card${modoExecucaoGinasio(s) === 'free' ? ' on' : ''}" data-execution-mode="free"><strong>Sem Tempo</strong><span>Regista séries, repetições e cargas ao seu ritmo.</span></button>
              <button type="button" class="gcwo-mode-card${modoExecucaoGinasio(s) === 'guided' ? ' on' : ''}" data-execution-mode="guided"><strong>Guiado</strong><span>O telefone conduz a sequência e os descansos.</span></button>
            </div>` : ''}
          <label class="gcwo-field gcwo-session-notes"><span>Anotações para esta sessão (opcional)</span><textarea id="gcwoPNotes" rows="2" placeholder="Atividades programadas, alternativas ou instruções específicas…">${escHtml(s.notes || '')}</textarea></label>
        </div>
      </details>

      <div class="gcwo-review-strip">
        <div><strong>${_embeddedCare?'Resumo do treino':'Rever antes de colocar no calendário'}</strong><span id="gcwoPReviewCount">${sessaoContagem(s).n} ${sessaoContagem(s).label} · ${escHtml(meta.label)}</span></div>
        <span class="gcwo-review-safe">${_embeddedCare ? 'O doente recebe apenas a versão guardada.' : _criarTreino?.editar ? 'O calendário atualiza ao confirmar. Use Guardar plano para gravar a prescrição.' : 'Nada é gravado antes da confirmação'}</span>
      </div>

      <span class="gcwo-erro" id="gcwoPErro"></span>
    </div>
    <div class="gcwo-panel-footer">
      ${_embeddedCare ? '<span class="gcwo-workout-save-note">Guarda a sessão no dia escolhido e atualiza a ligação do doente.</span>' : ''}
      <button type="button" class="gcBtnGhost" id="gcwoPCancelar">${_embeddedCare?'Descartar edição':'Cancelar'}</button>
      <button type="button" class="gcBtnSuccess" id="gcwoPGuardar">${_embeddedCare?'Guardar treino e plano':_panelDestino ? 'Aplicar alterações' : 'Colocar no calendário'}</button>
    </div>
  `;

  if (mostrarModalidades) {
    panel.querySelectorAll('[data-modalidade-editor]').forEach(btn=>btn.onclick=()=>{
      const tipo=tipos.find(t=>t.modality===btn.dataset.modalidadeEditor);
      if(tipo.modality===s.modality || (usaEditorForca(s)&&tipo.modality==='Ginásio'))return;
      rascunhosModalidades.set(s.modality,s);
      _panelDraft=rascunhosModalidades.get(tipo.modality)||novaSessaoSkeleton(tipo.modality,tipo.kind,s.date);
      _panelCatalogFiltro='todos';_panelCatalogFavoritos=false;_panelCatalogBusca='';_panelEquipFiltro=new Set();
      renderStep2Body();
    });
  }
  wirePanel();
}


/* ── Painel — wiring ─────────────────────────────────────── */
function wirePanel() {
  const s = _panelDraft;

  document.getElementById('gcwoPanelFechar').addEventListener('click', fecharPanel);
  document.getElementById('gcwoWorkoutBack')?.addEventListener('click', fecharPanel);
  document.getElementById('gcwoPCancelar').addEventListener('click', fecharPanel);
  document.getElementById('gcwoPanelApagar')?.addEventListener('click', () => {
    _state.sessions = _state.sessions.filter(x => x.session_id !== s.session_id);
    fecharPanel();
    updateGerarButtonState();
  });
  document.getElementById('gcwoPGuardar').addEventListener('click', _embeddedCare ? guardarTreinoEPlano : handleGuardarSessao);
  document.getElementById('gcwoBtnZonasTreino')?.addEventListener('click', () => {
    abrirZonasTreino(_state.patient.id, { onSaved: carregarZonaPerfis });
  });

  document.getElementById('gcwoPLocalChips')?.querySelectorAll('[data-local]').forEach(chip => {
    chip.addEventListener('click', () => {
      s.local = chip.getAttribute('data-local') || null;
      document.querySelectorAll('#gcwoPLocalChips .gcwo-chip').forEach(c => { c.classList.toggle('on', c === chip); c.setAttribute('aria-pressed', String(c === chip)); });
    });
  });

  document.getElementById('gcwoPMomentoChips').querySelectorAll('[data-momento]').forEach(chip => {
    chip.addEventListener('click', () => {
      s.momento = chip.getAttribute('data-momento') || null;
      document.querySelectorAll('#gcwoPMomentoChips .gcwo-chip').forEach(c => c.classList.toggle('on', c === chip));
    });
  });
  document.getElementById('gcwoPNotes').addEventListener('input', (e) => { s.notes = e.target.value; });
  document.getElementById('gcwoPExecutionMode')?.querySelectorAll('[data-execution-mode]').forEach(btn => {
    btn.addEventListener('click', () => {
      s.execution_mode = btn.getAttribute('data-execution-mode');
      document.querySelectorAll('#gcwoPExecutionMode .gcwo-mode-card').forEach(card => card.classList.toggle('on', card === btn));
    });
  });

  if(usaEditorForca(s))wirePanelForca(s);
  else if (s.kind === 'list') wireCatalogPicker(s);
  if (s.kind === 'walk') wirePanelCaminhada(s);
  if (s.kind === 'card') wirePanelCardio(s);
  if (s.kind === 'circuit' && !usaEditorForca(s)) wirePanelCircuito(s);
}

function refreshReviewCount(s) {
  const el = document.getElementById('gcwoPReviewCount');
  if (!el) return;
  const contagem = sessaoContagem(s);
  el.textContent = `${contagem.n} ${contagem.label} · ${TIPO_META[tipoKey(s)].label}`;
}

/* ── Painel — catálogo de exercícios (pesquisa e filtros visuais) ── */

function renderFiltrosCatalogo(circuito = false) {
  const buscaId = circuito ? 'gcwoCircSearch' : 'gcwoPCatBusca';
  const regiaoId = circuito ? 'gcwoCircRegion' : 'gcwoPCatFiltro';
  const materialId = circuito ? 'gcwoCircEquipment' : 'gcwoPEquipFiltro';
  const regiaoAttr = circuito ? 'data-circ-region' : 'data-filtro';
  const materialAttr = circuito ? 'data-circ-equipment' : 'data-equip';
  return `<div class="gcwo-catalog-search-row">
    <div class="gcwo-catalog-search">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="10" cy="10" r="7" stroke="currentColor" stroke-width="1.7"/><path d="m15 15 6 6" stroke="currentColor" stroke-width="1.7"/></svg>
      <input id="${buscaId}" type="search" placeholder="Pesquisar exercício por nome…" autocomplete="off" spellcheck="false" value="${escAttr(_panelCatalogBusca)}" aria-label="Pesquisar exercício">
    </div>
    <button type="button" class="gcwo-catalog-favorites${_panelCatalogFavoritos ? ' on' : ''}" data-catalog-favorites aria-pressed="${_panelCatalogFavoritos}">☆ Favoritos</button>
  </div>
  <div class="gcwo-catalog-all-filters">
  <div class="gcwo-catalog-purpose"><span class="gcwo-filter-label">Finalidade</span><div class="gcwo-chips" id="gcwoPFinalidade">
    ${[['todos','Todos'],['terapeutico','Exercício terapêutico'],['treino','Treino e condição física']].map(([value,label])=>`<button type="button" class="gcwo-chip${_panelFinalidade===value?' on':''}" data-finalidade="${value}" aria-pressed="${_panelFinalidade===value}">${label}</button>`).join('')}
  </div></div>
  <div class="gcwo-catalog-filter-panels">
    <section class="gcwo-catalog-filter-region" aria-label="Região do corpo">
      <span class="gcwo-filter-label">Região do corpo</span><div class="gcwo-chips" id="${regiaoId}">
        ${CATALOG_FILTROS.filter(f=>f.value!=='favoritos').map(f=>`<button type="button" class="gcwo-chip${_panelCatalogFiltro===f.value?' on':''}" ${regiaoAttr}="${escAttr(f.value)}" aria-pressed="${_panelCatalogFiltro===f.value}">${escHtml(f.label)}</button>`).join('')}
      </div>
    </section>
    <section class="gcwo-catalog-filter-material" aria-label="Material">
      <span class="gcwo-filter-label">Material</span><div class="gcwo-chips" id="${materialId}">
        ${EQUIPAMENTO_FILTROS.map(eq=>`<button type="button" class="gcwo-chip${_panelEquipFiltro.has(eq)?' on':''}" ${materialAttr}="${escAttr(eq)}" aria-pressed="${_panelEquipFiltro.has(eq)}">${escHtml(eq)}</button>`).join('')}
      </div>
    </section>
  </div></div>`;
}
function wireFavoritosCatalogo(refresh) {
  const button = document.querySelector('[data-catalog-favorites]');
  if (!button) return;
  button.addEventListener('click', () => {
    _panelCatalogFavoritos = !_panelCatalogFavoritos;
    _panelCatalogPage = 0;
    button.classList.toggle('on', _panelCatalogFavoritos);
    button.setAttribute('aria-pressed', String(_panelCatalogFavoritos));
    refresh();
  });
}
let _strengthTarget = null;
let _strengthCatalogOpenBlock = null;
const _strengthOpenDetails = new Set();
const modelosForca = new Map();
function usaEditorForca(s) {
  return ['list','circuit'].includes(s?.kind) &&
    (tipoKey(s) !== 'patologia' || s.training_block?.category === PROGRAMA_LOMBALGIA);
}
function alvoForca(s) {
  return s.strength_blocks.find(b=>b.block_id === _strengthTarget && b.type !== 'legacy')
    || s.strength_blocks.find(b=>b.type !== 'legacy');
}
function renderForcaCatalogo(s) {
  return renderCatalogPickerGrid({ items: alvoForca(s)?.items || [] });
}
function renderAlvosForca(s) {
  return s.strength_blocks.filter(b=>b.type !== 'legacy').map(b=>
    '<button type="button" class="gcwo-chip' + (alvoForca(s) === b ? ' on' : '') + '" data-strength-target="' + escAttr(b.block_id) + '">' + escHtml(b.name) + '</button>'
  ).join('');
}
function renderPanelForca(s) {
  prepararForca(s, _state.exercisesCatalog, uuid);
  return '<section class="gcwo-strength-editor">' +
    '<section id="gcwoStrengthCatalog" class="gcwo-gym-catalog gcwo-strength-catalog" hidden><div class="gcwo-catalog-heading">Catálogo de exercícios</div>' +
    renderFiltrosCatalogo() + '<div class="gcwo-strength-targets"><strong>Adicionar a</strong><div class="gcwo-chips" id="gcwoStrengthTargets">' + renderAlvosForca(s) + '</div><button type="button" class="gcBtnGhost" id="gcwoStrengthBackToBlock">Concluir seleção</button><span id="gcwoStrengthSelection" role="status"></span></div>' +
    '<div class="gcwo-catpick-grid" id="gcwoPCatGrid">' + renderForcaCatalogo(s) + '</div></section>' +
    '<div class="gcwo-strength-toolbar"><h3>Plano da sessão</h3><button type="button" class="gcBtnGhost" data-strength-new="series">Adicionar bloco por séries</button><button type="button" class="gcBtnGhost" data-strength-new="circuit">Adicionar bloco em circuito</button></div>' +
    '<details class="gcwo-strength-models" id="gcwoStrengthModels"><summary>Adicionar bloco · Biblioteca e Os meus modelos</summary><h4>Biblioteca de circuitos</h4><div class="gcwo-bib-grid">' +
    modelosCircuito().map(modelo=>'<button type="button" class="gcBtnGhost" data-strength-model="' + escAttr(modelo.id) + '">' + escHtml(modelo.nome) + '</button>').join('') +
    '</div><h4>Os meus modelos</h4><p class="gcwo-muted">Ordem dos exercícios e número de séries. Defina a dose em cada prescrição.</p><div id="gcwoStrengthOwnModels" aria-live="polite">Abra este menu para carregar os seus modelos.</div><button type="button" class="gcBtnGhost" id="gcwoStrengthReloadModels">Atualizar modelos</button></details><div id="gcwoStrengthBlocks">' + renderBlocosForca(s.strength_blocks, alvoForca(s)?.block_id) + '</div>' +
    '<div class="gcwo-strength-footer"><strong id="gcwoStrengthTime"></strong><button type="button" class="gcBtnGhost" id="gcwoStrengthSaveModel">Guardar bloco como modelo</button><button type="button" class="gcBtnGhost" id="gcwoStrengthLombalgiaC">Usar como Circuito C</button><button type="button" class="gcBtnGhost" id="gcwoStrengthPreview">Pré-visualizar como doente</button></div>' +
    '<p class="gcwo-muted">A dose é preenchida uma vez, por série. O doente inicia cada exercício e descanso, ou escolhe avanço automático.</p><p class="gcwo-muted" id="gcwoStrengthStatus" role="status"></p></section>';
}
function tempoForcaTexto(seconds) { const total=Math.round(seconds);return Math.floor(total/60)+' min '+(total%60)+' s'; }
function refreshForca(s) {
  const timing=tempoForca(s.strength_blocks);
  const label=document.getElementById('gcwoStrengthTime');
  if(label)label.textContent='Duração estimada: '+textoTempoForca(timing);
  const selected=alvoForca(s),selection=document.getElementById('gcwoStrengthSelection');
  if(selection)selection.textContent=selected?'Selecionar para '+selected.name+' · '+selected.items.length+' exercício'+(selected.items.length===1?'':'s'):'';
  const targets=document.getElementById('gcwoStrengthTargets');
  if(targets)targets.innerHTML=renderAlvosForca(s);
  const blocks=document.getElementById('gcwoStrengthBlocks');
  blocks?.querySelectorAll('[data-strength-block]').forEach(card=>{
    const block=s.strength_blocks.find(b=>b.block_id===card.dataset.strengthBlock);
    const summary=card.querySelector('[data-strength-block-time]');
    if(summary){const t=tempoForca([block]);summary.textContent=textoTempoForca(t);}
    card.querySelectorAll('[data-strength-item]').forEach(row=>{
      const item=block.items.find(i=>i.item_id===row.dataset.strengthItem);
      const itemTime=row.querySelector('[data-strength-item-time]');
      if(itemTime)itemTime.textContent=textoTempoExercicioForca(item,block);
      const title=row.querySelector('[data-details] summary');
      const seconds=cadenciaForca(item);
      if(title)title.textContent='Instruções, cadência e ajustes da máquina'+(item.dose_unit==='reps'?(seconds==null?' · tempo por definir':' · '+seconds+' s por repetição'):'');
    });
  });
  refreshReviewCount(s);
  ctAtualizarResumoEdicao();
  _embeddedCare?.onChange?.(true);
}
function wirePanelForca(s) {
  document.getElementById('gcwoStrengthLombalgiaC').onclick = () => {
    const status = document.getElementById('gcwoStrengthStatus');
    const erro = erroForca(s.strength_blocks);
    if (erro) { status.textContent = erro; return; }
    const { blocks, strength_blocks } = sessaoForcaGuardada(s);
    if (!blocks.some(b => b.intervals.some(i => i.type === 'trabalho' && i.exercise_id))) {
      status.textContent = 'Inclua exercícios com dose definida para o Circuito C.';
      return;
    }
    modeloLombalgiaC = { patient: _state.patient?.id, clinic: _state.clinicId, blocks, strength_blocks };
    status.textContent = 'Circuito C disponível no planeamento semanal de Lombalgia.';
  };
  const root=document.querySelector('.gcwo-strength-editor');
  const refreshCatalog=()=>{document.getElementById('gcwoPCatGrid').innerHTML=renderForcaCatalogo(s);};
  const refreshFilters=()=>{_panelCatalogPage=0;refreshCatalog();};
  wireFavoritosCatalogo(refreshFilters);
  document.querySelectorAll('#gcwoPPresets [data-preset]').forEach(button=>button.onclick=()=>{
    const presets={
      perda:{reps:[15,15,15],rest:60,next:60,down:2,up:1},
      hipertrofia:{reps:[10,12,12],rest:90,next:120,down:3,up:1},
      forca:{reps:[8,8,8],rest:150,next:150,down:2,up:1},
    };
    const preset=presets[button.dataset.preset];
    if(preset)s.strength_blocks.forEach(block=>(block.items||[]).forEach(item=>{
      item.dose_unit='reps';item.strength_series=preset.reps.map(reps=>({value:reps,load:item.strength_series[0]?.load??null}));
      item.rest_set=preset.rest;item.rest_next=preset.next;item.tempo_excentrico_s=preset.down;item.tempo_concentrico_s=preset.up;item.pausa_superior_s=0;item.pausa_inferior_s=0;
    }));
    if(preset){renderPanel();refreshForca(s);}
  });
  root.querySelectorAll('[data-finalidade]').forEach(button=>button.onclick=()=>{
    _panelFinalidade=button.dataset.finalidade;
    root.querySelectorAll('[data-finalidade]').forEach(el=>{el.classList.toggle('on',el===button);el.setAttribute('aria-pressed',String(el===button));});
    refreshFilters();
  });
  root.querySelectorAll('[data-filtro]').forEach(button=>button.onclick=()=>{
    _panelCatalogFiltro=button.dataset.filtro;
    root.querySelectorAll('[data-filtro]').forEach(el=>{el.classList.toggle('on',el===button);el.setAttribute('aria-pressed',String(el===button));});
    refreshFilters();
  });
  root.querySelectorAll('[data-equip]').forEach(button=>button.onclick=()=>{
    const eq=button.dataset.equip;
    _panelEquipFiltro.has(eq)?_panelEquipFiltro.delete(eq):_panelEquipFiltro.add(eq);
    button.classList.toggle('on',_panelEquipFiltro.has(eq));button.setAttribute('aria-pressed',String(_panelEquipFiltro.has(eq)));refreshFilters();
  });
  document.getElementById('gcwoPCatBusca').oninput=event=>{_panelCatalogBusca=event.target.value;refreshFilters();};
  const catalog=root.querySelector('.gcwo-strength-catalog');
  const showCatalog=id=>{
    const card=[...root.querySelectorAll('[data-strength-block]')].find(el=>el.dataset.strengthBlock===id);
    const host=card?.querySelector('[data-block-catalog]');
    if(!host)return;
    host.append(catalog);catalog.hidden=false;
    root.querySelectorAll('[data-target-block]').forEach(button=>button.setAttribute('aria-expanded',String(button.closest('[data-strength-block]')===card)));
  };
  const chooseTarget=id=>{
    _strengthTarget=id;_strengthCatalogOpenBlock=id;
    showCatalog(id);refreshCatalog();refreshForca(s);
    root.querySelectorAll('[data-strength-block]').forEach(card=>card.classList.toggle('selected',card.dataset.strengthBlock===id));
    document.getElementById('gcwoPCatBusca').focus({preventScroll:true});
    const header=document.querySelector('.care-workspace-header');
    catalog.style.scrollMarginTop=((header?.offsetHeight||0)+20)+'px';
    catalog.scrollIntoView({block:'start',behavior:'instant'});
  };
  document.getElementById('gcwoStrengthBackToBlock').onclick=()=>{
    catalog.hidden=true;_strengthCatalogOpenBlock=null;
    const card=catalog.closest('[data-strength-block]');
    card?.querySelector('[data-target-block]')?.setAttribute('aria-expanded','false');
    card?.querySelector('[data-target-block]')?.focus({preventScroll:true});
  };
  if(_strengthCatalogOpenBlock&&s.strength_blocks.some(block=>block.block_id===_strengthCatalogOpenBlock)){
    _strengthTarget=_strengthCatalogOpenBlock;showCatalog(_strengthCatalogOpenBlock);refreshCatalog();
  }
  document.getElementById('gcwoStrengthTargets').onclick=event=>{
    const button=event.target.closest('[data-strength-target]');
    if(button)chooseTarget(button.dataset.strengthTarget);
  };
  const toggleExercise=button=>{
    const block=alvoForca(s);if(!block){showPanelErro('Adicione um bloco por séries ou em circuito.');return;}
    const id=button.dataset.exid,cat=_state.exercisesCatalog.find(ex=>ex.id===id);
    if(!cat)return;
    const index=block.items.findIndex(item=>item.exercise_id===id);
    if(index>=0)block.items.splice(index,1);
    else block.items.push(itemForca({
      ...cat,exercise_id:cat.id,sets:1,series:[{reps:null,load:null}],rest_set:0,rest_next:null,
      tempo_concentrico_s:cat.tempo_concentrico_s??null,tempo_excentrico_s:cat.tempo_excentrico_s??null,
    },uuid));
    // Keep the live catalogue and its scroll/focus context mounted. Only the
    // exercise editor below it changes; selecting a card must not rebuild the panel.
    const blockCard=[...root.querySelectorAll('[data-strength-block]')].find(el=>el.dataset.strengthBlock===block.block_id);
    const itemHost=blockCard.querySelector('[data-block-items]');
    itemHost.innerHTML=renderItemsForca(block,s.strength_blocks.indexOf(block),s.strength_blocks);
    blockCard.querySelector('[data-block-empty]').hidden=block.items.length>0;
    wireBlocosForca(root,s.strength_blocks,blockOptions,block.block_id);
    refreshCatalog();refreshForca(s);
    const selectedCard=[...grid.querySelectorAll('[data-exid]')].find(el=>el.dataset.exid===id);
    selectedCard?.focus({preventScroll:true});
  };
  const grid=document.getElementById('gcwoPCatGrid');
  grid.onclick=event=>{
    const page=event.target.closest('[data-catalog-page]');
    if(page&&!page.disabled){_panelCatalogPage=Number(page.dataset.catalogPage);refreshCatalog();return;}
    const star=event.target.closest('[data-favorite-exid]');
    if(star){alternarFavoritoCatalogo(star.dataset.favoriteExid,null,refreshCatalog);return;}
    const card=event.target.closest('[data-exid]');if(card)toggleExercise(card);
  };
  grid.onkeydown=event=>{
    if(event.target.matches('[data-exid]')&&['Enter',' '].includes(event.key)){event.preventDefault();toggleExercise(event.target);}
  };
  root.querySelectorAll('[data-strength-new]').forEach(button=>button.onclick=()=>{
    const block=novoBlocoForca(uuid,button.dataset.strengthNew);s.strength_blocks.push(block);_strengthTarget=block.block_id;renderPanel();refreshForca(s);
  });
  const appendModel=blocks=>{
    const additions=structuredClone(blocks);
    additions.forEach(block=>{block.block_id=uuid();if(block.items)block.items.forEach(item=>item.item_id=uuid());if(block.type==='legacy')block.original.block_id=block.block_id;else {delete block.original;delete block.original_signature;}});
    if(s.strength_blocks.length===1&&s.strength_blocks[0].type!=='legacy'&&!s.strength_blocks[0].items.length)s.strength_blocks=[];
    s.strength_blocks.push(...additions);_strengthTarget=additions.find(b=>b.type!=='legacy')?.block_id;renderPanel();refreshForca(s);
  };
  root.querySelectorAll('[data-strength-model]').forEach(button=>button.onclick=()=>{
    const model=modeloCircuito(button.dataset.strengthModel);
    const session=sessaoBlocoParaDia(s.date,true,model);
    if(!session){showPanelErro('O modelo tem exercícios indisponíveis.');return;}
    appendModel(prepararForca(session,_state.exercisesCatalog,uuid));
  });
  const modelsHost=document.getElementById('gcwoStrengthOwnModels');
  let loadingModels=false;
  const loadModels=async()=>{
    if(loadingModels)return;
    loadingModels=true;modelosForca.clear();modelsHost.textContent='A carregar modelos…';
    try {
      const result=await listarModelosForca(window.sb);
      if(!modelsHost.isConnected)return;
      result.models.forEach(model=>modelosForca.set(model.id,model.data));
      modelsHost.innerHTML=result.models.length?result.models.map(model=>'<article class="gcwo-strength-model-card"><strong>'+escHtml(model.name)+'</strong><span>'+model.data.items.length+' exercícios · '+model.data.items.map(item=>item.sets).join(' / ')+' séries</span><button type="button" class="gcBtnGhost" data-strength-saved-model="'+escAttr(model.id)+'">Selecionar</button></article>').join(''):'<p class="gcwo-muted">Ainda não guardou modelos. Use «Guardar bloco como modelo».</p>';
    } catch(error) {if(modelsHost.isConnected)modelsHost.textContent=error.message;}
    finally {loadingModels=false;}
  };
  document.getElementById('gcwoStrengthModels').addEventListener('toggle',event=>{if(event.target.open)loadModels();});
  document.getElementById('gcwoStrengthReloadModels').onclick=loadModels;
  modelsHost.onclick=event=>{
    const button=event.target.closest('[data-strength-saved-model]');if(!button)return;
    try {appendModel([aplicarModeloForca(modelosForca.get(button.dataset.strengthSavedModel),_state.exercisesCatalog,uuid,itemForca)]);}
    catch(error){showPanelErro(error.message);}
  };
  document.getElementById('gcwoStrengthSaveModel').onclick=()=>{
    const blocks=s.strength_blocks.filter(block=>block.type!=='legacy'&&block.items.length);
    if(!blocks.length){showPanelErro('Adicione exercícios antes de guardar o modelo.');return;}
    const chosen=alvoForca(s);
    const dialog=document.createElement('dialog');dialog.className='gcwo-strength-save-model';
    dialog.innerHTML='<form><h3>Guardar bloco como modelo</h3><label class="gcwo-field"><span>Bloco a guardar</span><select name="block">'+blocks.map(block=>'<option value="'+escAttr(block.block_id)+'" '+(block===chosen?'selected':'')+'>'+escHtml(block.name)+'</option>').join('')+'</select></label><label class="gcwo-field"><span>Nome do modelo</span><input name="name" required maxlength="120" value="'+escAttr((chosen?.items.length?chosen:blocks[0]).name)+'"></label><p class="gcwo-muted">Guarda apenas a ordem dos exercícios e o número de séries. Repetições, carga, descansos e ajustes da máquina são definidos em cada prescrição.</p><p data-error role="alert"></p><div class="gcwo-strength-toolbar"><button type="button" class="gcBtnGhost" data-cancel>Cancelar</button><button type="submit" class="gcBtnPrimary">Guardar modelo</button></div></form>';
    document.body.append(dialog);let saving=false;
    dialog.onclose=()=>dialog.remove();dialog.oncancel=event=>{if(saving)event.preventDefault();};dialog.querySelector('[data-cancel]').onclick=()=>{if(!saving)dialog.close();};
    dialog.querySelector('select').onchange=event=>{dialog.querySelector('[name="name"]').value=blocks.find(block=>block.block_id===event.target.value).name;};
    dialog.querySelector('form').onsubmit=async event=>{
      event.preventDefault();if(saving)return;
      const block=blocks.find(block=>block.block_id===dialog.querySelector('select').value);
      const name=dialog.querySelector('[name="name"]').value.trim();
      saving=true;dialog.querySelectorAll('button,input,select').forEach(el=>el.disabled=true);
      try {
        await guardarModeloForca(window.sb,block,name);
        saving=false;dialog.close();
        if(!root.isConnected)return;
        const disclosure=document.getElementById('gcwoStrengthModels');
        if(disclosure.open)await loadModels();else disclosure.open=true;
        document.getElementById('gcwoStrengthStatus').textContent='Modelo «'+name+'» guardado em Adicionar bloco → Os meus modelos.';
      } catch(error) {saving=false;dialog.querySelector('[data-error]').textContent=error.message;dialog.querySelectorAll('button,input,select').forEach(el=>el.disabled=false);}
    };
    dialog.showModal();
  };
  const blockOptions={
    render:()=>{renderPanel();refreshForca(s);},change:()=>refreshForca(s),target:chooseTarget,openDetails:_strengthOpenDetails,
    zoom:item=>{const dialog=document.createElement('dialog');dialog.className='gcwo-circuit-preview';dialog.innerHTML='<h3>'+escHtml(item.name)+'</h3><img src="'+escAttr(item.photo_url)+'" alt=""><button type="button" class="gcBtnGhost">Fechar</button>';dialog.querySelector('button').onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();document.body.append(dialog);dialog.showModal();},
  };
  wireBlocosForca(root,s.strength_blocks,blockOptions);
  document.getElementById('gcwoStrengthPreview').onclick=()=>previewForcaSession(s);
  refreshForca(s);
}
function previewForcaSession(s) {
  const error=erroForca(s.strength_blocks);if(error){showPanelErro(error);return;}
  const queue=compilarForca(s.strength_blocks).flatMap(b=>b.intervals);
  const dialog=document.createElement('dialog');dialog.className='gcwo-circuit-preview';
  dialog.innerHTML='<h3>Pré-visualização do doente</h3><div data-preview></div><p data-clock></p><p data-phase></p><label><input type="checkbox" data-auto> Avançar automaticamente após iniciar</label><div><button type="button" class="gcBtnGhost" data-close>Fechar</button> <button type="button" class="gcBtnGhost" data-pause hidden>Pausar</button> <button type="button" class="gcBtnPrimary" data-start>Iniciar exercício</button></div>';
  document.body.append(dialog);let cursor=0,timer,remaining=0,paused=false,stamp=0;
  const button=dialog.querySelector('[data-start]'),pause=dialog.querySelector('[data-pause]');
  const close=()=>{clearInterval(timer);dialog.remove();};
  dialog.querySelector('[data-close]').onclick=close;dialog.oncancel=close;
  function show(){
    clearInterval(timer);pause.hidden=true;dialog.querySelector('[data-clock]').textContent='';dialog.querySelector('[data-phase]').textContent='';button.disabled=false;
    const step=queue[cursor];
    if(!step){dialog.querySelector('[data-preview]').textContent='Sessão concluída';button.textContent='Fechar';button.onclick=close;return;}
    dialog.querySelector('[data-preview]').innerHTML=(step.photo_url?'<img src="'+escAttr(step.photo_url)+'" alt="">':'')+'<h4>'+escHtml(step.label)+'</h4>'+
      (step.type==='trabalho'&&step.prescribed_measure?'<p>Série '+step.set_index+'/'+step.set_total+' · Volta '+step.round_index+'/'+step.round_total+' · '+escHtml(step.prescribed_value??(step.prescribed_reps_min+'–'+step.prescribed_reps_max))+' '+(step.prescribed_measure==='time'?'s':'repetições')+' · '+escHtml(step.load??'—')+' kg</p><p>'+escHtml(step.prescription_note||'')+'</p>'+[['machine_position','Posição da máquina'],['machine_seat_height','Altura do banco'],['machine_other','Outras regulações']].filter(([key])=>step[key]).map(([key,label])=>'<p><b>'+label+':</b> '+escHtml(step[key])+'</p>').join(''):'');
    button.textContent=step.type==='descanso'?'Iniciar descanso':'Iniciar exercício';button.onclick=start;
  }
  function next(){clearInterval(timer);cursor++;show();if(dialog.querySelector('[data-auto]').checked&&cursor<queue.length)start();}
  function start(){
    const step=queue[cursor];
    if(step.manual_reps){button.textContent='Concluir repetições';button.onclick=next;return;}
    remaining=step.duration_sec;stamp=Date.now();paused=false;pause.hidden=false;pause.textContent='Pausar';button.disabled=true;
    const update=()=>{
      const now=Date.now();if(!paused)remaining=Math.max(0,remaining-(now-stamp)/1000);stamp=now;
      dialog.querySelector('[data-clock]').textContent=Math.ceil(remaining)+' s';
      const phases=step.cadence&&[['tempo_concentrico_s','Concêntrico'],['pausa_superior_s','Pausa superior'],['tempo_excentrico_s','Excêntrico'],['pausa_inferior_s','Pausa inferior']];
      if(phases&&step.prescribed_measure==='reps'){
        const cycle=phases.reduce((sum,[key])=>sum+step.cadence[key],0);
        if(cycle>0){const elapsed=step.duration_sec-remaining;let position=elapsed%cycle;const phase=phases.find(([key])=>{if(position<step.cadence[key])return true;position-=step.cadence[key];return false;});dialog.querySelector('[data-phase]').textContent='Repetição '+(Math.floor(elapsed/cycle)+1)+' · '+(phase?.[1]||'');}
      }
      if(remaining<=0&&!paused)next();
    };
    update();timer=setInterval(update,100);
  }
  pause.onclick=()=>{paused=!paused;stamp=Date.now();pause.textContent=paused?'Retomar':'Pausar';};
  show();dialog.showModal();
}

function renderCatalogPickerSection(s) {
  return `
    <div class="gcwo-gym-workspace">
      <details class="gcwo-gym-catalog" open><summary><span>Catálogo de exercícios</span><span id="gcwoPPickedCount">${s.items.length} selecionado${s.items.length === 1 ? '' : 's'}</span></summary>
        ${renderFiltrosCatalogo()}
        <div class="gcwo-catpick-grid" id="gcwoPCatGrid">${renderCatalogPickerGrid(s)}</div>
      </details>

      <section class="gcwo-gym-plan">
        <div class="gcwo-workspace-title"><strong>2. Plano de treino</strong><span id="gcwoPDuration">${escHtml(fmtDuracaoEstimadaSessao(s))}</span></div>
        <div class="gcwo-exercicios" id="gcwoPPickedList">${renderPickedListInner(s)}</div>
        <div class="gcwo-progressao-nota">A prescrição por série permite cargas e repetições diferentes no mesmo exercício.</div>
      </section>
    </div>
  `;
}

function renderObjectiveControls() {
  return `<div class="gcwo-objective-row">
      <span class="gcwo-field-label">Objectivo</span>
      <div class="gcwo-presets" id="gcwoPPresets">
        <button type="button" data-preset="perda">Perda de gordura</button>
        <button type="button" data-preset="hipertrofia">Hipertrofia</button>
        <button type="button" data-preset="forca">Força</button>
        <button type="button" data-preset="personalizado">Personalizado</button>
      </div>
    </div>`;
}

function filteredCatalogForPanel() {
  const busca = (_panelCatalogBusca || '').trim().toLowerCase();
  let list = _state.exercisesCatalog;
  if (_panelCatalogFavoritos || _panelCatalogFiltro === 'favoritos') list = list.filter(e => e.is_favorite);
  if (!['todos','favoritos'].includes(_panelCatalogFiltro)) list = list.filter(e => Array.isArray(e.categoria) && e.categoria.includes(_panelCatalogFiltro));
  list = list.filter(e => pertenceFinalidade(e, _panelFinalidade) && exercicioBateFiltroEquipamento(organizarExercicio(e), _panelEquipFiltro));
  if (busca) list = list.filter(e => busca.split(/\s+/).every(termo => normalizarPesquisaPatologia(e.name).includes(termo)));
  return list;
}

function renderCatalogPickerGrid(s) {
  if (!_state.catalogLoaded) return `<div class="gcwo-muted">A carregar catálogo…</div>`;
  const list = filteredCatalogForPanel();
  if (!list.length) {
    if ((_panelCatalogFavoritos || _panelCatalogFiltro === 'favoritos') && !_panelCatalogBusca) {
      return `<div class="gcwo-muted">Sem resultados nos favoritos com estes filtros. Desative Favoritos ou ajuste a pesquisa.</div>`;
    }
    return `<div class="gcwo-muted">Nenhum exercício encontrado.</div>`;
  }
  const pageCount = Math.max(1, Math.ceil(list.length / 12));
  _panelCatalogPage = Math.min(_panelCatalogPage, pageCount - 1);
  const cards = list.slice(_panelCatalogPage * 12, (_panelCatalogPage + 1) * 12).map(ex => {
    const addedIndex = s.items.findIndex(it => it.exercise_id === ex.id);
    const added = addedIndex >= 0;
    return `
      <div class="gcwo-catpick-card${added ? ' added' : ''}" data-exid="${escAttr(ex.id)}" role="button" tabindex="0" title="${added ? 'Remover da sessão' : 'Adicionar à sessão'}">
        <button type="button" class="gcwo-catpick-star${ex.is_favorite ? ' on' : ''}" data-favorite-exid="${escAttr(ex.id)}" aria-label="${ex.is_favorite ? 'Retirar dos favoritos' : 'Adicionar aos favoritos'}">${ex.is_favorite ? '★' : '☆'}</button>
        ${ex.photo_url ? `<span class="gcwo-catpick-photo"><img src="${escAttr(ex.photo_url)}" alt=""></span>` : `<span class="gcwo-catpick-photo empty"></span>`}
        <span class="gcwo-catpick-name">${escHtml(ex.name)}</span>
        ${added ? `<span class="gcwo-catpick-check" title="Ordem no plano">${addedIndex + 1}</span>` : ''}
      </div>`;
  }).join('');
  return cards + `<div class="gcwo-catalog-pages"><span>${list.length} exercícios · página ${_panelCatalogPage + 1}/${pageCount}</span><button type="button" data-catalog-page="${_panelCatalogPage - 1}" ${_panelCatalogPage === 0 ? 'disabled' : ''}>Anterior</button><button type="button" data-catalog-page="${_panelCatalogPage + 1}" ${_panelCatalogPage >= pageCount - 1 ? 'disabled' : ''}>Seguinte</button></div>`;
}

async function alternarFavoritoCatalogo(exId, s, refresh = null) {
  const ex = _state.exercisesCatalog.find(e => e.id === exId);
  if (!ex) return;
  const anterior = Boolean(ex.is_favorite);
  ex.is_favorite = !anterior;
  const grid = document.getElementById('gcwoPCatGrid');
  if(refresh)refresh();else {if (grid) grid.innerHTML = renderCatalogPickerGrid(s);wireGridCardClicks(s);}
  const { error } = await window.sb.from('wo_exercises').update({ is_favorite: ex.is_favorite }).eq('id', exId);
  if (error) {
    ex.is_favorite = anterior;
    console.error('[prescricao] falha a actualizar favorito:', error);
    if(refresh)refresh();else {if (grid) grid.innerHTML = renderCatalogPickerGrid(s);wireGridCardClicks(s);}
  }
}

// Sem reps_fixed definido → intervalo (o modo por omissão de qualquer exercício novo).
function itemRepsMode(it) {
  return it.reps_fixed != null ? 'fixo' : 'intervalo';
}

// Variante "por duração" (decisão de 8 de agosto de 2026, briefing secção 3): um item de
// ginásio tem `duration_sec` OU sets/reps/incremento/rest_set, nunca os dois. `rest_next`
// aplica-se sempre, independentemente do modo. Excepção (decisão de 23 de agosto de 2026):
// `load` deixa de ser sempre nulo em modo duração quando o exercício usa equipamento
// externo — ver itemUsaEquipamentoExterno.
function itemDuracaoMode(it) {
  return it.duration_sec != null || (Array.isArray(it.duration_series) && it.duration_series.length) ? 'duracao' : 'series';
}

// Em modo Duração, exercícios com apenas Peso Corporal ou Sem equipamento não mostram/gravam
// carga em kg. Qualquer outro equipamento presente pode justificar manter o campo de carga.
function itemUsaEquipamentoExterno(it) {
  return (it.equipamento || []).some(eq => eq && eq !== 'Peso Corporal' && eq !== 'Sem equipamento');
}

function seriesDuracaoPrescritasItem(it) {
  if (Array.isArray(it.duration_series) && it.duration_series.length) return it.duration_series;
  return [{ duration_sec: it.duration_sec ?? 30 }];
}

function sincronizarResumoDuracao(it) {
  const series = seriesDuracaoPrescritasItem(it);
  it.duration_series = series;
  it.duration_sec = series.length === 1 ? series[0].duration_sec : null;
  it.sets = series.length;
}

function exercicioUsaTempoPorDefeito(ex) {
  const nome = (ex?.name || '').toLowerCase();
  return ['bicicleta', 'prancha', 'plank', 'wall sit', 'cadeira na parede', 'isométric'].some(termo => nome.includes(termo));
}

function seriesPrescritasItem(it) {
  if (Array.isArray(it.series) && it.series.length) return it.series;
  const total = Math.max(1, Number(it.sets) || 3);
  const reps = it.reps_fixed != null ? it.reps_fixed : (it.reps_max ?? 12);
  return Array.from({ length: total }, () => ({ reps, load: it.load ?? null }));
}

function sincronizarResumoSeries(it) {
  const series = seriesPrescritasItem(it);
  it.series = series;
  it.sets = series.length;
  const reps = series.map(s => s.reps).filter(v => v != null && v !== '');
  const cargas = series.map(s => s.load).filter(v => v != null && v !== '');
  if (reps.length === series.length && reps.every(v => Number(v) === Number(reps[0]))) {
    it.reps_fixed = Number(reps[0]); it.reps_min = null; it.reps_max = null;
  } else {
    it.reps_fixed = null;
    it.reps_min = reps.length ? Math.min(...reps.map(Number)) : null;
    it.reps_max = reps.length ? Math.max(...reps.map(Number)) : null;
  }
  it.load = cargas.length === series.length && cargas.every(v => Number(v) === Number(cargas[0])) ? Number(cargas[0]) : null;
}

function duracaoEstimadaItem(it) {
  const descansoFinal = Math.max(0, Number(doseComDescansoAplicavel(it).rest_next) || 0);
  if (itemDuracaoMode(it) === 'duracao') {
    const series = seriesDuracaoPrescritasItem(it);
    const trabalho = series.reduce((total, serie) => total + Math.max(0, Number(serie.duration_sec) || 0), 0);
    const pausas = Math.max(0, series.length - 1) * Math.max(0, Number(it.rest_set) || 0);
    return trabalho + pausas + descansoFinal;
  }
  const series = seriesPrescritasItem(it);
  const segundosPorRepeticao = Math.max(1,
    (Number(it.tempo_excentrico_s) || 0) + (Number(it.pausa_inferior_s) || 0) +
    (Number(it.tempo_concentrico_s) || 0) + (Number(it.pausa_superior_s) || 0));
  const trabalho = series.reduce((total, serie) => total + Math.max(0, Number(serie.reps) || 0) * segundosPorRepeticao, 0);
  const pausas = Math.max(0, series.length - 1) * Math.max(0, Number(it.rest_set) || 0);
  return trabalho + pausas + descansoFinal;
}

function duracaoEstimadaSessao(s) {
  return (s.items || []).reduce((total, item) => total + duracaoEstimadaItem(item), 0);
}

function fmtDuracaoEstimadaSessao(s) {
  if (!(s.items || []).length) return 'Tempo estimado: —';
  if ((s.items || []).some(it=>!doseCatalogoDefinida(it))) return 'Tempo por calcular · defina a dose';
  const segundos = duracaoEstimadaSessao(s);
  const minutos = Math.max(1, Math.round(segundos / 60));
  return `Tempo estimado: ≈ ${minutos} min`;
}

function refreshDuracaoEstimada(s) {
  const el = document.getElementById('gcwoPDuration');
  if (el) el.textContent = fmtDuracaoEstimadaSessao(s);
}

function renderPickedListInner(s) {
  if (!s.items.length) return `<div class="gcwo-muted">Nenhum exercício seleccionado ainda.</div>`;
  return s.items.map((item, index) => renderItemCard(item, index)).join('');
}

function temUmaSerie(it) {
  return (it.duration_series?.length ? it.duration_series : it.series)?.length === 1;
}
function doseComDescansoAplicavel(it) {
  if (!temUmaSerie(it)) return it;
  return { ...it, rest_set: 0, rest_next: it.rest_next ?? it.rest_set ?? null };
}
function doseCatalogoDefinida(it) {
  return validarDoseCatalogo(doseComDescansoAplicavel(it));
}

function renderItemCard(it, index) {
  const modoDuracao = itemDuracaoMode(it);
  const duracaoRadioName = `gcwo-duracaomode-${it.exercise_id}`;
  const series = modoDuracao === 'series' ? seriesPrescritasItem(it) : [];
  const seriesDuracao = modoDuracao === 'duracao' ? seriesDuracaoPrescritasItem(it) : [];
  return `
    <details class="gcwo-exercicio gcwo-exercicio-expand" data-exid="${escAttr(it.exercise_id)}" ${index === 0 ? 'open' : ''}>
      <summary class="gcwo-exercicio-head">
        <span class="gcwo-exercicio-drag" title="Arrastar para ordenar">${ICON_GRIP}</span>
        <span class="gcwo-exercicio-order" title="Ordem no plano">${index + 1}</span>
        ${it.photo_url ? `<img class="gcwo-exercicio-foto" src="${escAttr(it.photo_url)}" alt="">` : ''}
        <strong>${escHtml(it.name)}</strong>
        <button type="button" class="gcwo-exercicio-remove" data-remove-exid="${escAttr(it.exercise_id)}" title="Remover exercício">✕</button>
      </summary>
      ${it._dosePorDefinir && !doseCatalogoDefinida(it) ? '<p class="gcwo-dose-definir">Preencha a dose de cada série e os descansos visíveis. Indique 0 s se não quiser pausa.</p>' : ''}
      <div class="gcwo-dose-topline">
      <div class="gcwo-field">
        <span>Modo</span>
        <div class="gcwo-modo">
          <label><input type="radio" name="${duracaoRadioName}" value="series" ${modoDuracao === 'series' ? 'checked' : ''}> Séries/repetições</label>
          <label><input type="radio" name="${duracaoRadioName}" value="duracao" ${modoDuracao === 'duracao' ? 'checked' : ''}> Duração</label>
        </div>
      </div>
      <label class="gcwo-exercicio-nota-clinica">
        <span>Instrução específica para este doente</span>
        <textarea class="gcwo-it-prescription-note" rows="1" placeholder="Ex.: Executar apenas entre 0–45°. Não completar até 90°.">${escHtml(it.prescription_note || '')}</textarea>
      </label>
      </div>
      ${modoDuracao === 'duracao' ? `
        <div class="gcwo-series-table">
          <div class="gcwo-series-head gcwo-duration-head"><button type="button" class="gcwo-add-duration-serie">+ Série</button><span>Série</span><span>Tempo (s)</span><span></span></div>
          ${seriesDuracao.map((serie, index) => `<div class="gcwo-series-row gcwo-duration-row" data-duration-series-index="${index}">
            <span aria-hidden="true"></span><b>${index + 1}</b>
            <input type="number" min="1" class="gcwo-serie-duration" value="${serie.duration_sec ?? ''}" aria-label="Tempo da série ${index + 1} em segundos">
            <button type="button" class="gcwo-duration-delete" title="Remover série" ${seriesDuracao.length <= 1 ? 'disabled' : ''}>✕</button>
          </div>`).join('')}
        </div>
        ${itemUsaEquipamentoExterno(it) ? `
        <label class="gcwo-field gcwo-field-sm" style="margin-top:8px;"><span>Carga (kg)</span><input type="number" min="0" step="0.5" class="gcwo-it-carga" value="${it.load ?? ''}" aria-label="Carga (kg)"></label>
        ` : ''}
      ` : `
        <div class="gcwo-series-table">
          <div class="gcwo-series-head"><button type="button" class="gcwo-add-serie">+ Série</button><span>Série</span><span>Repetições</span><span>Carga (kg)</span><span></span></div>
          ${series.map((serie, index) => `<div class="gcwo-series-row" data-series-index="${index}">
            <span aria-hidden="true"></span><b>${index + 1}</b>
            <input type="number" min="0" class="gcwo-serie-reps" value="${serie.reps ?? ''}" aria-label="Repetições da série ${index + 1}">
            <input type="number" min="0" step="0.5" class="gcwo-serie-load" value="${serie.load ?? ''}" aria-label="Carga da série ${index + 1}">
            <button type="button" class="gcwo-serie-delete" title="Remover série" ${series.length <= 1 ? 'disabled' : ''}>✕</button>
          </div>`).join('')}
        </div>
      `}
      <div class="gcwo-exercicio-mais-grid">
        ${!temUmaSerie(it) ? `<label class="gcwo-field gcwo-field-sm"><span>Descanso entre séries (s)</span><input type="number" min="0" class="gcwo-it-restset" value="${it.rest_set ?? ''}"></label>` : ''}
        <label class="gcwo-field gcwo-field-sm"><span>Descanso entre exercícios (s)</span><input type="number" min="0" class="gcwo-it-restnext" value="${doseComDescansoAplicavel(it).rest_next ?? ''}"></label>
      </div>
      <details class="gcwo-exercicio-mais">
        <summary>＋ Cadência e outras opções</summary>
        <div class="gcwo-exercicio-mais-grid">
          <label class="gcwo-field gcwo-field-sm"><span>Incremento (kg)</span><input type="number" min="0" step="0.5" class="gcwo-it-incremento" value="${it.incremento ?? ''}"></label>
          <label class="gcwo-field gcwo-field-sm"><span>Excêntrico (s)</span><input type="number" min="0" step="0.5" class="gcwo-it-tempoexc" value="${it.tempo_excentrico_s ?? ''}"></label>
          <label class="gcwo-field gcwo-field-sm"><span>Pausa em baixo (s)</span><input type="number" min="0" step="0.5" class="gcwo-it-pausainf" value="${it.pausa_inferior_s ?? 0}"></label>
          <label class="gcwo-field gcwo-field-sm"><span>Concêntrico (s)</span><input type="number" min="0" step="0.5" class="gcwo-it-tempocon" value="${it.tempo_concentrico_s ?? ''}"></label>
          <label class="gcwo-field gcwo-field-sm"><span>Pausa em cima (s)</span><input type="number" min="0" step="0.5" class="gcwo-it-pausasup" value="${it.pausa_superior_s ?? 0}"></label>
        </div>
      </details>
    </details>`;
}

function renderItemCardSeriesFields(it) {
  const mode = itemRepsMode(it);
  const radioName = `gcwo-repsmode-${it.exercise_id}`;
  return `
      <label class="gcwo-field gcwo-field-sm" style="margin-top:8px;"><span>Séries</span><input type="number" min="1" class="gcwo-it-sets" value="${it.sets ?? ''}"></label>
      <div class="gcwo-field" style="margin-top:8px;">
        <span>Repetições</span>
        <div class="gcwo-modo">
          <label><input type="radio" name="${radioName}" value="intervalo" ${mode === 'intervalo' ? 'checked' : ''}> Intervalo</label>
          <label><input type="radio" name="${radioName}" value="fixo" ${mode === 'fixo' ? 'checked' : ''}> Fixo</label>
        </div>
      </div>
      ${mode === 'intervalo' ? `
      <div class="gcwo-row2">
        <label class="gcwo-field gcwo-field-sm"><span>Reps mín.</span><input type="number" min="0" class="gcwo-it-repsmin" value="${it.reps_min ?? ''}"></label>
        <label class="gcwo-field gcwo-field-sm"><span>Reps máx.</span><input type="number" min="0" class="gcwo-it-repsmax" value="${it.reps_max ?? ''}"></label>
      </div>` : `
      <label class="gcwo-field"><span>Repetições (número fixo)</span><input type="number" min="0" class="gcwo-it-repsfixed" value="${it.reps_fixed ?? ''}"></label>
      `}
      <div class="gcwo-row2">
        <label class="gcwo-field gcwo-field-sm"><span>Carga (kg)</span><input type="number" min="0" step="0.5" class="gcwo-it-carga" value="${it.load ?? ''}"></label>
        <label class="gcwo-field gcwo-field-sm"><span>Incremento (kg)</span><input type="number" min="0" step="0.5" class="gcwo-it-incremento" value="${it.incremento ?? ''}"></label>
      </div>
      <label class="gcwo-field gcwo-field-sm"><span>Descanso entre séries (s)</span><input type="number" min="0" class="gcwo-it-restset" value="${it.rest_set ?? ''}"></label>
      <div class="gcwo-tempo-grid">
        <label class="gcwo-field gcwo-field-sm"><span>Descer (s)</span><input type="number" min="0" step="0.5" class="gcwo-it-tempoexc" value="${it.tempo_excentrico_s ?? ''}"></label>
        <label class="gcwo-field gcwo-field-sm"><span>Pausa em baixo (s)</span><input type="number" min="0" step="0.5" class="gcwo-it-pausainf" value="${it.pausa_inferior_s ?? 0}"></label>
        <label class="gcwo-field gcwo-field-sm"><span>Subir (s)</span><input type="number" min="0" step="0.5" class="gcwo-it-tempocon" value="${it.tempo_concentrico_s ?? ''}"></label>
        <label class="gcwo-field gcwo-field-sm"><span>Pausa em cima (s)</span><input type="number" min="0" step="0.5" class="gcwo-it-pausasup" value="${it.pausa_superior_s ?? 0}"></label>
      </div>`;
}

// Item novo do catálogo com a dose generalista editável por tipo de exercício.
// Partilhado pelo painel de sessão e pelo "Criar treino" (mesmo formato de item).
function novoItemDeExercicio(ex) {
  ex = organizarExercicio(ex);
  return {
    exercise_id: ex.id,
    name: ex.name,
    photo_url: ex.photo_url || null,
    video_url: ex.video_url || null,
    tecnica_notas: textoParaDoente(ex.tecnica_notas) || null,
    tecnica_info: conteudoParaDoente(ex.tecnica_info || null),
    equipamento: ex.equipamento || [],
    machine_adjustment_suggestions: Array.isArray(ex.ajustes_maquina)
      ? ex.ajustes_maquina.map(a => a?.etiqueta).filter(Boolean)
      : [],
    prescription_note: null,
    categoria: ex.categoria || [],
    ...doseInicialDoCatalogo(ex),
    incremento: ex.incremento_default ?? null,
  };
}

function toggleExercicioNaSessao(s, exId) {
  const idx = s.items.findIndex(it => it.exercise_id === exId);
  if (idx >= 0) {
    s.items.splice(idx, 1);
  } else {
    const ex = _state.exercisesCatalog.find(e => e.id === exId);
    if (!ex) return;
    s.items.push(novoItemDeExercicio(ex));
  }
  refreshCatalogPickerDom(s);
}

// Grelha + seleccionados mudam ambos (a grelha ganha/perde o "✓") — reconstrói e reata os dois.
function refreshCatalogPickerDom(s) {
  const grid = document.getElementById('gcwoPCatGrid');
  if (grid) grid.innerHTML = renderCatalogPickerGrid(s);
  const picked = document.getElementById('gcwoPPickedList');
  if (picked) picked.innerHTML = renderPickedListInner(s);
  const count = document.getElementById('gcwoPPickedCount');
  if (count) count.textContent = `${s.items.length} escolhido${s.items.length === 1 ? '' : 's'}`;
  wireGridCardClicks(s);
  wireRemoveButtons(s);
  wirePickedItems(s);
  refreshReviewCount(s);
  refreshDuracaoEstimada(s);
}

// Só o cartão do exercício muda de forma (intervalo↔fixo) — a grelha fica intacta, não se reata.
function refreshPickedListDom(s) {
  const picked = document.getElementById('gcwoPPickedList');
  if (picked) picked.innerHTML = renderPickedListInner(s);
  wireRemoveButtons(s);
  wirePickedItems(s);
  refreshDuracaoEstimada(s);
}

function wireGridCardClicks(s) {
  document.querySelectorAll('#gcwoPCatGrid [data-exid]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      if (e.target.closest('[data-favorite-exid]')) return;
      toggleExercicioNaSessao(s, btn.getAttribute('data-exid'));
    });
    btn.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      toggleExercicioNaSessao(s, btn.getAttribute('data-exid'));
    });
  });
  document.querySelectorAll('#gcwoPCatGrid [data-favorite-exid]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      alternarFavoritoCatalogo(btn.getAttribute('data-favorite-exid'), s);
    });
  });
}

function wireRemoveButtons(s) {
  document.querySelectorAll('#gcwoPPickedList [data-remove-exid]').forEach(btn => {
    btn.addEventListener('click', () => toggleExercicioNaSessao(s, btn.getAttribute('data-remove-exid')));
  });
}

// Campos numéricos só actualizam o estado — nunca voltam a desenhar (perderiam o foco a meio de digitar).
// Só o toggle intervalo/fixo reconstrói o cartão, porque muda que campos aparecem.
function wirePickedItems(s) {
  document.querySelectorAll('#gcwoPPickedList .gcwo-exercicio').forEach(card => {
    const exId = card.getAttribute('data-exid');
    const it = s.items.find(i => i.exercise_id === exId);
    if (!it) return;

    card.setAttribute('draggable', 'true');
    card.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData('text/plain', exId);
      e.dataTransfer.effectAllowed = 'move';
      card.classList.add('dragging');
    });
    card.addEventListener('dragend', () => card.classList.remove('dragging'));
    card.addEventListener('dragover', (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; });
    card.addEventListener('drop', (e) => {
      e.preventDefault();
      const origemId = e.dataTransfer.getData('text/plain');
      if (!origemId || origemId === exId) return;
      const origem = s.items.findIndex(x => x.exercise_id === origemId);
      const destino = s.items.findIndex(x => x.exercise_id === exId);
      if (origem < 0 || destino < 0) return;
      const [movido] = s.items.splice(origem, 1);
      s.items.splice(destino, 0, movido);
      refreshCatalogPickerDom(s);
    });

    const bindNum = (selector, field) => {
      const el = card.querySelector(selector);
      if (el) el.addEventListener('input', (e) => { it[field] = e.target.value === '' ? null : Number(e.target.value); refreshDuracaoEstimada(s); });
    };
    bindNum('.gcwo-it-sets', 'sets');
    bindNum('.gcwo-it-repsmin', 'reps_min');
    bindNum('.gcwo-it-repsmax', 'reps_max');
    bindNum('.gcwo-it-repsfixed', 'reps_fixed');
    bindNum('.gcwo-it-carga', 'load');
    bindNum('.gcwo-it-incremento', 'incremento');
    bindNum('.gcwo-it-restset', 'rest_set');
    bindNum('.gcwo-it-restnext', 'rest_next');
    bindNum('.gcwo-it-tempoexc', 'tempo_excentrico_s');
    bindNum('.gcwo-it-pausainf', 'pausa_inferior_s');
    bindNum('.gcwo-it-tempocon', 'tempo_concentrico_s');
    bindNum('.gcwo-it-pausasup', 'pausa_superior_s');
    card.querySelector('.gcwo-it-prescription-note')?.addEventListener('input', (e) => {
      it.prescription_note = e.target.value;
    });

    card.querySelectorAll('.gcwo-series-row').forEach(row => {
      const index = Number(row.getAttribute('data-series-index'));
      const series = seriesPrescritasItem(it);
      row.querySelector('.gcwo-serie-reps')?.addEventListener('input', (e) => {
        series[index].reps = e.target.value === '' ? null : Number(e.target.value);
        sincronizarResumoSeries(it);
        refreshDuracaoEstimada(s);
      });
      row.querySelector('.gcwo-serie-load')?.addEventListener('input', (e) => {
        series[index].load = e.target.value === '' ? null : Number(e.target.value);
        sincronizarResumoSeries(it);
        refreshDuracaoEstimada(s);
      });
      row.querySelector('.gcwo-serie-delete')?.addEventListener('click', () => {
        if (series.length <= 1) return;
        series.splice(index, 1);
        sincronizarResumoSeries(it);
        refreshPickedListDom(s);
      });
    });
    card.querySelector('.gcwo-add-serie')?.addEventListener('click', () => {
      const series = seriesPrescritasItem(it);
      const anterior = series.at(-1) || { reps: 12, load: null };
      series.push({ reps: anterior.reps ?? (it._dosePorDefinir ? null : 12), load: anterior.load ?? null });
      sincronizarResumoSeries(it);
      refreshPickedListDom(s);
    });

    card.querySelectorAll('.gcwo-duration-row').forEach(row => {
      const index = Number(row.getAttribute('data-duration-series-index'));
      const series = seriesDuracaoPrescritasItem(it);
      row.querySelector('.gcwo-serie-duration')?.addEventListener('input', (e) => {
        series[index].duration_sec = e.target.value === '' ? null : Number(e.target.value);
        sincronizarResumoDuracao(it);
        refreshDuracaoEstimada(s);
      });
      row.querySelector('.gcwo-duration-delete')?.addEventListener('click', () => {
        if (series.length <= 1) return;
        series.splice(index, 1);
        sincronizarResumoDuracao(it);
        refreshPickedListDom(s);
      });
    });
    card.querySelector('.gcwo-add-duration-serie')?.addEventListener('click', () => {
      const series = seriesDuracaoPrescritasItem(it);
      const anterior = series.at(-1) || { duration_sec: 30 };
      series.push({ duration_sec: anterior.duration_sec ?? (it._dosePorDefinir ? null : 30) });
      sincronizarResumoDuracao(it);
      refreshPickedListDom(s);
    });

    card.querySelectorAll(`input[name="gcwo-repsmode-${CSS.escape(exId)}"]`).forEach(radio => {
      radio.addEventListener('change', (e) => {
        if (!e.target.checked) return;
        if (e.target.value === 'intervalo') {
          it.reps_fixed = null;
          if (it.reps_min == null) it.reps_min = 8;
          if (it.reps_max == null) it.reps_max = 12;
        } else {
          it.reps_min = null;
          it.reps_max = null;
          if (it.reps_fixed == null) it.reps_fixed = 12;
        }
        refreshPickedListDom(s);
      });
    });

    card.querySelectorAll(`input[name="gcwo-duracaomode-${CSS.escape(exId)}"]`).forEach(radio => {
      radio.addEventListener('change', (e) => {
        if (!e.target.checked) return;
        if (it._dosePorDefinir) {
          const timed = e.target.value === 'duracao';
          it.duration_sec = null; it.duration_series = timed ? [{duration_sec:null}] : null; it.series = timed ? null : [{reps:null,load:it.load??null}];
          it.sets=1; it.reps_min=null; it.reps_max=null; it.reps_fixed=null;
          refreshPickedListDom(s); return;
        }
        if (e.target.value === 'duracao') {
          it.sets = null;
          it.reps_min = null;
          it.reps_max = null;
          it.reps_fixed = null;
          if (!itemUsaEquipamentoExterno(it)) it.load = null;
          it.incremento = null;
          it.rest_set = null;
          it.series = null;
          if (!Array.isArray(it.duration_series) || !it.duration_series.length) it.duration_series = [{ duration_sec: it.duration_sec ?? 30 }];
          sincronizarResumoDuracao(it);
        } else {
          it.duration_sec = null;
          it.duration_series = null;
          if (it.sets == null) it.sets = 3;
          if (it.reps_min == null && it.reps_fixed == null) { it.reps_min = 8; it.reps_max = 12; }
          if (it.rest_set == null) it.rest_set = 60;
          if (!Array.isArray(it.series) || !it.series.length) it.series = Array.from({ length: it.sets || 3 }, () => ({ reps: it.reps_fixed ?? it.reps_max ?? 12, load: it.load ?? null }));
        }
        refreshPickedListDom(s);
      });
    });
  });
}

function wireCatalogPicker(s) {
  wireFavoritosCatalogo(() => {
    document.getElementById('gcwoPCatGrid').innerHTML = renderCatalogPickerGrid(s);
    wireGridCardClicks(s);
  });
  document.querySelectorAll('[data-finalidade]').forEach(button=>button.addEventListener('click',()=>{_panelFinalidade=button.dataset.finalidade;_panelCatalogPage=0;document.querySelectorAll('[data-finalidade]').forEach(b=>b.classList.toggle('on',b===button));document.getElementById('gcwoPCatGrid').innerHTML=renderCatalogPickerGrid(s);wireGridCardClicks(s)}));
  document.getElementById('gcwoPCatGrid').addEventListener('click', event => {
    const button = event.target.closest('[data-catalog-page]');
    if (!button || button.disabled) return;
    _panelCatalogPage = Number(button.dataset.catalogPage);
    document.getElementById('gcwoPCatGrid').innerHTML = renderCatalogPickerGrid(s);
    wireGridCardClicks(s);
  });

  document.querySelectorAll('#gcwoPPresets [data-preset]').forEach(btn => {
    btn.addEventListener('click', () => {
      const modelos = {
        perda: { reps: [15, 15, 15], rest_set: 60, rest_next: 60, tempo_excentrico_s: 2, tempo_concentrico_s: 1 },
        hipertrofia: { reps: [10, 12, 12], rest_set: 90, rest_next: 120, tempo_excentrico_s: 3, tempo_concentrico_s: 1 },
        forca: { reps: [8, 8, 8], rest_set: 150, rest_next: 150, tempo_excentrico_s: 2, tempo_concentrico_s: 1 },
        personalizado: null,
      };
      const modelo = modelos[btn.getAttribute('data-preset')];
      if (modelo) {
        s.items.forEach(it => {
          it.duration_sec = null;
          it.series = modelo.reps.map(reps => ({ reps, load: it.load ?? null }));
          it.rest_set = modelo.rest_set;
          it.rest_next = modelo.rest_next;
          it.tempo_excentrico_s = modelo.tempo_excentrico_s;
          it.tempo_concentrico_s = modelo.tempo_concentrico_s;
          it.pausa_inferior_s = 0;
          it.pausa_superior_s = 0;
          sincronizarResumoSeries(it);
        });
        refreshPickedListDom(s);
      }
      document.querySelectorAll('#gcwoPPresets [data-preset]').forEach(x => x.classList.toggle('on', x === btn));
    });
  });
  document.querySelectorAll('#gcwoPCatFiltro [data-filtro]').forEach(chip => {
    chip.addEventListener('click', () => {
      _panelCatalogFiltro = chip.getAttribute('data-filtro'); _panelCatalogPage = 0;
      document.querySelectorAll('#gcwoPCatFiltro .gcwo-chip').forEach(c => { c.classList.toggle('on', c === chip); c.setAttribute('aria-pressed', String(c === chip)); });
      const grid = document.getElementById('gcwoPCatGrid');
      if (grid) grid.innerHTML = renderCatalogPickerGrid(s);
      wireGridCardClicks(s);
    });
  });
  document.querySelectorAll('#gcwoPEquipFiltro [data-equip]').forEach(chip => {
    chip.addEventListener('click', () => {
      const eq = chip.getAttribute('data-equip'); _panelCatalogPage = 0;
      if (_panelEquipFiltro.has(eq)) _panelEquipFiltro.delete(eq); else _panelEquipFiltro.add(eq);
      chip.classList.toggle('on');
      chip.setAttribute('aria-pressed', String(_panelEquipFiltro.has(eq)));
      const grid = document.getElementById('gcwoPCatGrid');
      if (grid) grid.innerHTML = renderCatalogPickerGrid(s);
      wireGridCardClicks(s);
    });
  });
  document.getElementById('gcwoPCatBusca').addEventListener('input', (e) => {
    _panelCatalogBusca = e.target.value; _panelCatalogPage = 0;
    const grid = document.getElementById('gcwoPCatGrid');
    if (grid) grid.innerHTML = renderCatalogPickerGrid(s);
    wireGridCardClicks(s);
  });
  wireGridCardClicks(s);
  wireRemoveButtons(s);
  wirePickedItems(s);
}

/* ── Painel — Caminhada (secção 3/5 do briefing: sem blocos, caminhadas + escadas) ── */
const PACE_OPCOES = [
  { value: 'lento', label: 'Lento' },
  { value: 'moderado', label: 'Moderado' },
  { value: 'rapido', label: 'Rápido' },
];
function novaCaminhada() {
  return { walk_id: uuid(), label: '', duration_sec: null, pace: 'moderado', rpe_local: null };
}

function renderPanelCaminhada(s) {
  return `
    <section class="gcwo-walk-workspace">
      <header class="gcwo-walk-toolbar">
        <div><strong>Períodos de caminhada</strong><span>Defina quanto tempo e a intensidade de cada período.</span></div>
        <button type="button" class="gcBtnGhost" id="gcwoPAddWalk">+ Outro período</button>
      </header>
      <div class="gcwo-exercicios" id="gcwoPWalksList">${renderWalksListInner(s)}</div>
    </section>
  `;
}

function renderWalksListInner(s) {
  if (!s.walks.length) return `<div class="gcwo-muted">Nenhuma caminhada adicionada ainda.</div>`;
  return s.walks.map((walk, index) => renderWalkCard(walk, index === 0, s.stairs_flights)).join('');
}

function renderWalkCard(w, showStairs = false, stairsFlights = null) {
  const minutos = w.duration_sec == null ? '' : Math.round((Number(w.duration_sec) / 60) * 10) / 10;
  return `
    <div class="gcwo-exercicio gcwo-walk-card" data-wid="${escAttr(w.walk_id)}">
      <label class="gcwo-field gcwo-field-sm gcwo-walk-label-field"><span>Etiqueta (opcional)</span><input type="text" class="gcwo-walk-label" placeholder="Ex.: após almoço" value="${escAttr(w.label)}"></label>
      <div class="gcwo-walk-fields">
        <div class="gcwo-field gcwo-field-sm gcwo-walk-duration-field"><span>Duração (min)</span><div class="gcwo-walk-duration-control">
          ${[10, 20, 30, 45, 60].map(value => `<button type="button" class="gcwo-walk-duration-quick${Number(minutos) === value ? ' selected' : ''}" data-walk-minutes="${value}" aria-label="Definir ${value} minutos">${value}′</button>`).join('')}
          <input type="number" min="0" step="0.5" class="gcwo-walk-duration-min" value="${minutos}" placeholder="Outro" aria-label="Outra duração em minutos">
        </div></div>
        <label class="gcwo-field gcwo-field-sm"><span>Ritmo</span>
          <select class="gcwo-walk-pace">${PACE_OPCOES.map(p => `<option value="${p.value}" ${w.pace === p.value ? 'selected' : ''}>${p.label}</option>`).join('')}</select>
        </label>
        <label class="gcwo-field gcwo-field-sm"><span>RPE (opcional)</span><input type="number" min="1" max="10" class="gcwo-walk-rpe" value="${w.rpe_local ?? ''}"></label>
        ${showStairs ? `<label class="gcwo-field gcwo-field-sm gcwo-walk-stairs"><span>Escadas (lanços)</span><input type="number" min="0" id="gcwoPStairs" value="${stairsFlights ?? ''}"></label>` : '<div class="gcwo-walk-stairs-placeholder" aria-hidden="true"></div>'}
        <button type="button" class="gcwo-exercicio-remove" data-remove-wid="${escAttr(w.walk_id)}" title="Remover período">✕</button>
      </div>
    </div>`;
}

function refreshWalksListDom(s) {
  const host = document.getElementById('gcwoPWalksList');
  if (host) host.innerHTML = renderWalksListInner(s);
  wireWalksListItems(s);
  refreshReviewCount(s);
}

function wireWalksListItems(s) {
  document.getElementById('gcwoPStairs')?.addEventListener('input', (e) => {
    s.stairs_flights = e.target.value === '' ? null : Number(e.target.value);
  });
  document.querySelectorAll('#gcwoPWalksList [data-remove-wid]').forEach(btn => {
    btn.addEventListener('click', () => {
      const wid = btn.getAttribute('data-remove-wid');
      s.walks = s.walks.filter(w => w.walk_id !== wid);
      refreshWalksListDom(s);
    });
  });
  document.querySelectorAll('#gcwoPWalksList .gcwo-exercicio').forEach(card => {
    const wid = card.getAttribute('data-wid');
    const w = s.walks.find(x => x.walk_id === wid);
    if (!w) return;
    card.querySelector('.gcwo-walk-label').addEventListener('input', (e) => { w.label = e.target.value; });
    const durationInput = card.querySelector('.gcwo-walk-duration-min');
    const syncDurationQuick = () => {
      card.querySelectorAll('[data-walk-minutes]').forEach(btn => btn.classList.toggle('selected', Number(durationInput.value) === Number(btn.dataset.walkMinutes)));
    };
    durationInput.addEventListener('input', (e) => {
      w.duration_sec = e.target.value === '' ? null : Math.round(Number(e.target.value) * 60);
      syncDurationQuick();
    });
    card.querySelectorAll('[data-walk-minutes]').forEach(btn => btn.addEventListener('click', () => {
      durationInput.value = btn.dataset.walkMinutes;
      w.duration_sec = Number(btn.dataset.walkMinutes) * 60;
      syncDurationQuick();
    }));
    card.querySelector('.gcwo-walk-pace').addEventListener('change', (e) => { w.pace = e.target.value; });
    card.querySelector('.gcwo-walk-rpe').addEventListener('input', (e) => { w.rpe_local = e.target.value === '' ? null : Number(e.target.value); });
  });
}

function wirePanelCaminhada(s) {
  document.getElementById('gcwoPAddWalk').addEventListener('click', () => {
    s.walks.push(novaCaminhada());
    refreshWalksListDom(s);
  });
  wireWalksListItems(s);
}

/* ── Painel — Corrida/Ciclismo/Natação (secção 3/5 do briefing: blocos contínuo/séries/fecho) ── */
function novaIntensidade() {
  return { zone: null, pace_sec_per_km: null, pace_sec_per_100m: null, speed_kmh: null, heart_rate_bpm: null, power_w: null, cadence_rpm: null, rpe: null };
}
function novoBlocoContinuo() {
  return { block_id: uuid(), type: 'continuous', measure: 'time', duration_sec: null, distance_m: null, intensity: novaIntensidade() };
}
function novoBlocoSeries() {
  return { block_id: uuid(), type: 'series', count: 4, work: { measure: 'distance', value: null, distance_m: null, duration_sec: null, unit: 'm', intensity: novaIntensidade() }, recovery: { measure: 'time', duration_sec: null, distance_m: null, intensity: novaIntensidade() } };
}
function novoBlocoFecho() {
  return { block_id: uuid(), type: 'closing', mode: 'rest', duration_sec: null, intensity: novaIntensidade() };
}

function calcularCargaPorZona(s) {
  const minutosPorZona = {};
  let totalComZona = 0, totalGeral = 0;
  const somar = (segundos, zone) => {
    if (!segundos) return;
    totalGeral += segundos;
    if (zone) { minutosPorZona[zone] = (minutosPorZona[zone] || 0) + segundos; totalComZona += segundos; }
  };
  (s.blocks || []).forEach(b => {
    if (b.type === 'continuous' || b.type === 'closing') {
      somar(tempoBlocoContinuo(b, s.modality), b.intensity?.zone);
    } else if (b.type === 'series') {
      if (serieTemDistanciaSemTempo(b, s.modality)) return;
      const repeticoes = Math.max(0, Number(b.count) || 0);
      somar(repeticoes * tempoParteSeries(b.work, s.modality), b.work?.intensity?.zone);
      somar(repeticoes * tempoParteSeries(b.recovery, s.modality), b.recovery?.intensity?.zone);
    }
  });
  return { minutosPorZona, totalComZona, totalGeral };
}
function renderIndicadorZonaHtml(s) {
  const { minutosPorZona, totalComZona } = calcularCargaPorZona(s);
  if (!totalComZona) return '';
  const zonasAltasNatacao = new Set(['A3', 'SP1', 'SP2', 'SP3']);
  const z3mais = Object.entries(minutosPorZona)
    .filter(([z]) => modalidadeCanonica(s.modality) === 'natacao' ? zonasAltasNatacao.has(z) : Number(z.replace('Z', '')) >= 3)
    .reduce((a, [, v]) => a + v, 0);
  const pct = Math.round((z3mais / totalComZona) * 100);
  const etiqueta = modalidadeCanonica(s.modality) === 'natacao' ? 'A3/SP' : 'Z3+';
  return `<div class="gcwo-progressao-nota">${etiqueta}: ${fmtDuracaoTotal(z3mais)} de ${fmtDuracaoTotal(totalComZona)} · ${pct}% acima da base</div>`;
}

// Análise local da sessão prescrita. Não decide se o treino é "seguro" e não cria
// limiares clínicos: resume o que está prescrito, assinala dados incompletos e compara
// apenas com a sessão anterior da mesma modalidade quando ela existe.
function distanciaTotalCardio(s) {
  let total = 0;
  (s.blocks || []).forEach(b => {
    if (b.type === 'series') {
      const repeticoes = Math.max(0, Number(b.count) || 0);
      if (medidaParteSeries(b.work, s.modality) === 'distance') total += repeticoes * distanciaParteSeries(b.work);
      if (medidaParteSeries(b.recovery, s.modality) === 'distance') total += repeticoes * distanciaParteSeries(b.recovery);
      return;
    }
    if (medidaContinua(b, s.modality) === 'distance') total += Number(b.distance_m) || 0;
  });
  return total;
}

function zonaElevadaParaAnalise(zona, modality) {
  if (!zona) return false;
  const canonica = modalidadeCanonica(modality);
  if (canonica === 'natacao') return ['A3', 'SP1', 'SP2', 'SP3'].includes(zona);
  return Number(String(zona).replace('Z', '')) >= 3;
}

function cargaElevadaCardio(s) {
  const { minutosPorZona } = calcularCargaPorZona(s);
  return Object.entries(minutosPorZona)
    .filter(([zona]) => zonaElevadaParaAnalise(zona, s.modality))
    .reduce((total, [, segundos]) => total + segundos, 0);
}

function sessaoAnteriorComparavel(s) {
  return (_state.sessions || [])
    .filter(outra => outra.session_id !== s.session_id && outra.kind === 'card' && modalidadeCanonica(outra.modality) === modalidadeCanonica(s.modality) && outra.date && s.date && outra.date < s.date)
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))[0] || null;
}

function analisarSessaoCardio(s) {
  const carga = calcularCargaPorZona(s);
  const distancia = distanciaTotalCardio(s);
  const elevada = cargaElevadaCardio(s);
  const anterior = sessaoAnteriorComparavel(s);
  const cargaAnterior = anterior ? calcularCargaPorZona(anterior) : null;
  const distanciaAnterior = anterior ? distanciaTotalCardio(anterior) : 0;
  const elevadaAnterior = anterior ? cargaElevadaCardio(anterior) : 0;
  const avisos = [];
  const dadosEmFalta = [];

  (s.blocks || []).forEach((b, indice) => {
    const intensidade = b.type === 'series' ? b.work?.intensity : b.intensity;
    if (!intensidade?.zone) dadosEmFalta.push(`Bloco ${indice + 1} sem zona definida.`);
    if (b.type === 'series') {
      if (!(Number(b.count) > 0)) dadosEmFalta.push(`Bloco ${indice + 1} sem número de séries.`);
      if (!(tempoParteSeries(b.recovery, s.modality) > 0) && !(distanciaParteSeries(b.recovery) > 0)) dadosEmFalta.push(`Bloco ${indice + 1} sem recuperação definida.`);
    }
  });

  if (restricoesAtuais().includes('Sem impacto') && modalidadeCanonica(s.modality) === 'corrida') {
    avisos.push('A modalidade corrida não é compatível com a restrição registada “Sem impacto”.');
  }
  if (anterior && elevada > elevadaAnterior) {
    avisos.push(`O tempo em zonas moderadas/altas aumentou de ${fmtDuracaoTotal(elevadaAnterior)} para ${fmtDuracaoTotal(elevada)}.`);
  }

  let estado = 'Coerente com os dados disponíveis';
  let classe = 'ok';
  if (dadosEmFalta.length || avisos.length) { estado = 'Rever antes de guardar'; classe = 'review'; }
  else if (!anterior) { estado = 'Sem sessão anterior para comparar'; classe = 'limited'; }

  return { carga, distancia, elevada, anterior, cargaAnterior, distanciaAnterior, elevadaAnterior, avisos, dadosEmFalta, estado, classe };
}

function diferencaAnalise(actual, anterior, formatar) {
  if (!anterior) return '—';
  const delta = actual - anterior;
  if (!delta) return 'Sem alteração';
  return `${delta > 0 ? '+' : '−'}${formatar(Math.abs(delta))}`;
}

function renderAnaliseSessaoCardioResultado(s) {
  const a = analisarSessaoCardio(s);
  const etiquetaElevada = modalidadeCanonica(s.modality) === 'natacao' ? 'A3/SP' : 'Z3+';
  const totalAnterior = a.cargaAnterior?.totalGeral || 0;
  const mensagens = [...a.dadosEmFalta, ...a.avisos];
  return `<section class="gcwo-training-analysis-result ${a.classe}" aria-live="polite">
    <div class="gcwo-training-analysis-head"><div><strong>Validação da prescrição</strong><span>Verifica a estrutura planeada antes de colocar a sessão no calendário. Não analisa o treino realizado.</span></div><em>${escHtml(a.estado)}</em></div>
    <div class="gcwo-training-analysis-grid">
      <div class="gcwo-training-analysis-metrics">
        <div><span>Duração calculável</span><strong>${fmtDuracaoTotal(a.carga.totalGeral)}</strong><small>${a.anterior ? `Anterior: ${fmtDuracaoTotal(totalAnterior)} · ${diferencaAnalise(a.carga.totalGeral, totalAnterior, fmtDuracaoTotal)}` : 'Sem comparação anterior'}</small></div>
        <div><span>Distância prescrita</span><strong>${a.distancia ? fmtDistanciaTotal(a.distancia) : '—'}</strong><small>${a.anterior && a.distanciaAnterior ? `Anterior: ${fmtDistanciaTotal(a.distanciaAnterior)} · ${diferencaAnalise(a.distancia, a.distanciaAnterior, fmtDistanciaTotal)}` : 'Sem comparação disponível'}</small></div>
        <div><span>${etiquetaElevada}</span><strong>${fmtDuracaoTotal(a.elevada)}</strong><small>${a.anterior ? `Anterior: ${fmtDuracaoTotal(a.elevadaAnterior)}` : 'Primeira referência desta modalidade'}</small></div>
      </div>
      <div class="gcwo-training-analysis-messages">${mensagens.length ? mensagens.map(texto => `<div>${escHtml(texto)}</div>`).join('') : '<div class="ok">Não foram encontrados dados incompletos nem incompatibilidades automáticas.</div>'}</div>
    </div>
  </section>`;
}

function renderAnaliseSessaoCardioHtml(s) {
  return `<div class="gcwo-training-analysis-actions"><button type="button" class="gcBtnPrimary" id="gcwoPAnalisarTreino">${s._analysisOpen ? 'Fechar validação' : 'Validar prescrição'}</button></div>${s._analysisOpen ? renderAnaliseSessaoCardioResultado(s) : ''}`;
}

function refreshAnaliseSessaoCardio(s) {
  const host = document.getElementById('gcwoPAnaliseTreino');
  if (!host) return;
  host.innerHTML = renderAnaliseSessaoCardioHtml(s);
  document.getElementById('gcwoPAnalisarTreino')?.addEventListener('click', () => {
    s._analysisOpen = !s._analysisOpen;
    refreshAnaliseSessaoCardio(s);
  });
}
const CARDIO_ZONE_META = {
  Z1: { cor:'#aebdca', nome:'Recuperação' }, Z2: { cor:'#20a7db', nome:'Endurance' },
  Z3: { cor:'#35b978', nome:'Tempo' }, Z4: { cor:'#ffb20d', nome:'Limiar' },
  Z5: { cor:'#ff542e', nome:'VO₂ Max' }, Z6: { cor:'#e51b23', nome:'Anaeróbica' },
  Z7: { cor:'#9f1239', nome:'Sprint' },
  A1: { cor:'#aebdca', nome:'Aeróbio ligeiro' }, A2: { cor:'#20a7db', nome:'Aeróbio médio' },
  A3: { cor:'#35b978', nome:'Aeróbio intenso' }, SP1: { cor:'#ffb20d', nome:'Limiar' },
  SP2: { cor:'#ff542e', nome:'VO₂ máx.' }, SP3: { cor:'#e51b23', nome:'Velocidade' },
};
function cardioZoneMeta(zona) { return CARDIO_ZONE_META[zona] || { cor:'#cbd5e1', nome:'' }; }
const CARDIO_ZONE_DEFAULT_SECONDS = {
  corrida: { Z1:600, Z2:1200, Z3:600, Z4:300, Z5:60 },
  ciclismo: { Z1:900, Z2:1800, Z3:900, Z4:480, Z5:180, Z6:60, Z7:15 },
};
const CARDIO_ZONE_DEFAULT_DISTANCE = {
  natacao: { A1:500, A2:400, A3:200, SP1:100, SP2:50, SP3:25 },
};
function zonasDisponiveisCardio(modality) {
  const canonica = modalidadeCanonica(modality);
  return canonica === 'natacao' ? ZONAS_NATACAO : (canonica === 'ciclismo' ? ZONAS : ZONAS.slice(0, 5));
}
function duracaoInicialZona(modality, zona) {
  return CARDIO_ZONE_DEFAULT_SECONDS[modalidadeCanonica(modality)]?.[zona] || 300;
}
function distanciaInicialZona(modality, zona) {
  return CARDIO_ZONE_DEFAULT_DISTANCE[modalidadeCanonica(modality)]?.[zona] || 100;
}
function ritmoParaKmh(segundosPorKm) {
  const segundos = Number(segundosPorKm);
  return Number.isFinite(segundos) && segundos > 0 ? (3600 / segundos).toFixed(1) : '';
}
function cardioPermiteDistancia(modality) {
  return modalidadeCanonica(modality) !== 'ciclismo';
}
function medidaContinua(b, modality) {
  return cardioPermiteDistancia(modality) && b?.measure === 'distance' ? 'distance' : 'time';
}
function medidaParteSeries(parte, modality) {
  return cardioPermiteDistancia(modality) && parte?.measure === 'distance' ? 'distance' : 'time';
}
function distanciaParteSeries(parte) {
  return Number(parte?.distance_m ?? (parte?.measure === 'distance' ? parte?.value : null)) || 0;
}
function duracaoParteSeries(parte) {
  return Number(parte?.duration_sec ?? (parte?.measure !== 'distance' ? parte?.value : null)) || 0;
}
function ritmoParaCalculo(intensidade, zona, modality) {
  const canonica = modalidadeCanonica(modality);
  const exacto = canonica === 'natacao' ? Number(intensidade?.pace_sec_per_100m) : Number(intensidade?.pace_sec_per_km);
  if (exacto > 0) return { min:exacto, max:exacto, exacto:true };
  const range = rangePerfilParaZona(zona, modality, 'pace');
  const min = Number(range?.lower_value), max = Number(range?.upper_value);
  return min > 0 && max > 0 ? { min, max, exacto:false } : null;
}
function calcularTempoPorDistancia(distanciaM, intensidade, modality) {
  const distancia = Number(distanciaM);
  if (!(distancia > 0) || !cardioPermiteDistancia(modality)) return null;
  const ritmo = ritmoParaCalculo(intensidade, intensidade?.zone, modality);
  if (!ritmo) return null;
  const factor = modalidadeCanonica(modality) === 'natacao' ? distancia / 100 : distancia / 1000;
  const min = Math.round(factor * ritmo.min), max = Math.round(factor * ritmo.max);
  return { min, max, estimado:Math.round((min + max) / 2), exacto:ritmo.exacto || min === max };
}
function fmtTempoCalculado(segundos) {
  const total = Math.max(0, Math.round(Number(segundos) || 0));
  const h = Math.floor(total / 3600), min = Math.floor((total % 3600) / 60), seg = total % 60;
  return h ? `${h}:${String(min).padStart(2, '0')}:${String(seg).padStart(2, '0')}` : `${min}:${String(seg).padStart(2, '0')}`;
}
function textoTempoDistancia(distanciaM, intensidade, modality) {
  const calculo = calcularTempoPorDistancia(distanciaM, intensidade, modality);
  if (!calculo) return 'Tempo por calcular';
  return calculo.exacto ? `Tempo calculado: ${fmtTempoCalculado(calculo.estimado)}` : `Tempo estimado: ${fmtTempoCalculado(calculo.min)}–${fmtTempoCalculado(calculo.max)}`;
}
function tempoBlocoContinuo(b, modality) {
  if (medidaContinua(b, modality) === 'distance') return calcularTempoPorDistancia(b.distance_m, b.intensity, modality)?.estimado || 0;
  return Number(b.duration_sec) || 0;
}
function tempoParteSeries(parte, modality) {
  if (medidaParteSeries(parte, modality) === 'distance') return calcularTempoPorDistancia(distanciaParteSeries(parte), parte?.intensity, modality)?.estimado || 0;
  return duracaoParteSeries(parte);
}
function serieTemDistanciaSemTempo(b, modality) {
  return [b?.work, b?.recovery].some(parte => medidaParteSeries(parte, modality) === 'distance' && !calcularTempoPorDistancia(distanciaParteSeries(parte), parte?.intensity, modality));
}
function selectorMedidaCardio(nome, medida, modality) {
  if (!cardioPermiteDistancia(modality)) return '';
  return `<div class="gcwo-modo gcwo-cardio-measure"><label><input type="radio" name="${escAttr(nome)}" value="time" ${medida === 'time' ? 'checked' : ''}> Tempo</label><label><input type="radio" name="${escAttr(nome)}" value="distance" ${medida === 'distance' ? 'checked' : ''}> Distância</label></div>`;
}
function campoDistanciaCardio(classe, valor, intensidade, modality, label='Distância') {
  return `<label class="gcwo-field gcwo-distance-field"><span>${escHtml(label)} (m)</span><input type="number" min="0" step="10" class="${classe}" value="${valor || ''}"><small class="gcwo-derived-time">${escHtml(textoTempoDistancia(valor, intensidade, modality))}</small></label>`;
}
function centroRange(r) {
  if (r?.lower_value == null || r?.upper_value == null) return null;
  const inferior = Number(r.lower_value), superior = Number(r.upper_value);
  if (Number.isFinite(inferior) && Number.isFinite(superior)) return (inferior + superior) / 2;
  return null;
}
function valorVerticalCardio(intensidade, zona, modality) {
  const canonica = modalidadeCanonica(modality);
  if (canonica === 'ciclismo') {
    const watts = Number(intensidade?.power_w);
    if (watts > 0) return watts;
    const centroWatts = centroRange(rangePerfilParaZona(zona, modality, 'power'));
    if (centroWatts != null) return centroWatts;
    return ({ Z1:100, Z2:150, Z3:210, Z4:260, Z5:320, Z6:400, Z7:500 })[zona] || 100;
  }
  if (canonica === 'natacao') {
    const pace100 = Number(intensidade?.pace_sec_per_100m);
    if (pace100 > 0) return 1000 / pace100;
    const centroPace100 = centroRange(rangePerfilParaZona(zona, modality, 'pace'));
    if (centroPace100 != null) return 1000 / centroPace100;
    return ({ A1:5.5, A2:6.5, A3:7.5, SP1:9, SP2:10.5, SP3:12 })[zona] || 5.5;
  }
  const paceKm = Number(intensidade?.pace_sec_per_km);
  if (paceKm > 0) return 3600 / paceKm;
  const centroPaceKm = centroRange(rangePerfilParaZona(zona, modality, 'pace'));
  if (centroPaceKm != null) return 3600 / centroPaceKm;
  return ({ Z1:8.5, Z2:10, Z3:12, Z4:14, Z5:16 })[zona] || 8.5;
}
function adicionarBlocoZona(s, zona) {
  if (!zonasDisponiveisCardio(s.modality).includes(zona)) return;
  const bloco = novoBlocoContinuo();
  if (modalidadeCanonica(s.modality) === 'natacao') {
    bloco.measure = 'distance';
    bloco.distance_m = distanciaInicialZona(s.modality, zona);
    bloco.duration_sec = null;
  } else {
    bloco.duration_sec = duracaoInicialZona(s.modality, zona);
  }
  bloco.intensity.zone = zona;
  s.blocks.push(bloco);
  s._selectedBlockId = bloco.block_id;
  refreshBlocosListDom(s);
}
function criarSeriesPreformatadas(modality) {
  const bloco = novoBlocoSeries();
  if (modalidadeCanonica(modality) === 'natacao') {
    bloco.count = 4;
    bloco.work.measure = 'distance';
    bloco.work.unit = 'm';
    bloco.work.value = 100;
    bloco.work.distance_m = 100;
    bloco.work.duration_sec = null;
    bloco.work.intensity.zone = 'SP1';
    bloco.recovery.measure = 'time';
    bloco.recovery.duration_sec = 30;
    bloco.recovery.distance_m = null;
    bloco.recovery.intensity.zone = null;
  } else {
    bloco.count = 3;
    bloco.work.measure = 'time';
    bloco.work.unit = 's';
    bloco.work.value = 180;
    bloco.recovery.duration_sec = 90;
  }
  return bloco;
}
function adicionarSeriesPreformatadas(s) {
  const bloco = criarSeriesPreformatadas(s.modality);
  s.blocks.push(bloco);
  s._selectedBlockId = bloco.block_id;
  refreshBlocosListDom(s);
}
function blocoSelecionadoCardio(s) {
  return (s.blocks || []).find(b => b.block_id === s._selectedBlockId) || (s.blocks || [])[0] || null;
}
function renderEditorRapidoCardio(s) {
  const bloco = blocoSelecionadoCardio(s);
  if (!bloco) return `<div class="gcwo-cardio-quick-empty"><strong>Seleccione uma zona</strong><span>O bloco aparece aqui pronto a editar.</span></div>`;
  if (bloco.type !== 'continuous') return renderBlocoCardio(bloco, s);
  const numero = s.blocks.indexOf(bloco) + 1;
  const isNatacao = modalidadeCanonica(s.modality) === 'natacao';
  if (isNatacao) bloco.measure = 'distance';
  const medida = medidaContinua(bloco, s.modality);
  const campoMedida = medida === 'distance'
    ? campoDistanciaCardio('gcwo-bloco-distance', bloco.distance_m, bloco.intensity, s.modality)
    : campoDuracaoMMSS('gcwo-bloco-duracaomin', bloco.duration_sec, 'Duração');
  return `<div class="gcwo-cardio-quick-card gcwo-exercicio" data-bid="${escAttr(bloco.block_id)}">
    <div class="gcwo-cardio-quick-head"><strong>Bloco ${numero} · ${escHtml(bloco.intensity?.zone || 'Sem zona')}</strong>${isNatacao ? '' : selectorMedidaCardio(`gcwo-cont-medida-${bloco.block_id}`, medida, s.modality)}${campoMedida}<button type="button" class="gcwo-exercicio-remove" data-remove-bid="${escAttr(bloco.block_id)}" title="Remover bloco">✕</button></div>
    ${wrapIntensidade(bloco.block_id, 'main', bloco.intensity, false, s.modality)}
    <span class="gcwo-cardio-quick-range">${escHtml(intervalosZonaCardio(bloco.intensity?.zone, s.modality).join(' · '))}</span>
  </div>`;
}
function renderPaletaCardio(s, grafico, questionario) {
  const seleccionado = blocoSelecionadoCardio(s);
  const zonaSeleccionada = seleccionado?.type === 'series' ? seleccionado.work?.intensity?.zone : seleccionado?.intensity?.zone;
  return `<section class="gcwo-cardio-builder" aria-label="Adicionar bloco por zona">
    <div class="gcwo-cardio-compact-workspace">
      <div class="gcwo-cardio-zone-tray">
        ${zonasDisponiveisCardio(s.modality).map(z => { const meta = cardioZoneMeta(z); const predefinido = modalidadeCanonica(s.modality) === 'natacao' ? `${distanciaInicialZona(s.modality, z)} m` : fmtDuracaoTotal(duracaoInicialZona(s.modality, z)); return `<button type="button" class="gcwo-cardio-zone${zonaSeleccionada === z ? ' is-current' : ''}" data-add-zone="${z}" style="--zone-color:${meta.cor}" title="Adicionar ${z}"><strong>${z}</strong><span>${escHtml(meta.nome)}</span><small>${predefinido}</small></button>`; }).join('')}
        <button type="button" class="gcwo-cardio-zone gcwo-cardio-series${seleccionado?.type === 'series' ? ' is-current' : ''}" data-add-series="true" title="Adicionar séries com descanso"><strong>${modalidadeCanonica(s.modality) === 'natacao' ? '4×' : '3×'}</strong><span>Séries</span><small>${modalidadeCanonica(s.modality) === 'natacao' ? '100 m · 30 s' : '3 min · 1:30'}</small></button>
      </div>
      <div class="gcwo-cardio-editor-column">
        ${questionario}
        <div id="gcwoPCardioQuickEdit">${renderEditorRapidoCardio(s)}</div>
        ${grafico}
      </div>
    </div>
  </section>`;
}
function renderResumoVisualCardio(s) {
  const blocos = (s.blocks || []).map((b) => {
    const zona = b.type === 'series' ? b.work?.intensity?.zone : b.intensity?.zone;
    let segundos = b.type === 'closing' ? (Number(b.duration_sec) || 0) : tempoBlocoContinuo(b, s.modality);
    const porCalcular = b.type === 'series'
      ? serieTemDistanciaSemTempo(b, s.modality)
      : medidaContinua(b, s.modality) === 'distance' && !tempoBlocoContinuo(b, s.modality);
    if (b.type === 'series') segundos = (Number(b.count) || 0) * (tempoParteSeries(b.work, s.modality) + tempoParteSeries(b.recovery, s.modality));
    const intensidade = b.type === 'series' ? b.work?.intensity : b.intensity;
    const metrica = alvoOuIntervaloCardio(intensidade, zona, s.modality);
    const zonaRecuperacao = b.type === 'series' ? b.recovery?.intensity?.zone : null;
    const valorRecuperacao = b.type === 'series' ? (modalidadeCanonica(s.modality) === 'natacao' ? 0 : valorVerticalCardio(b.recovery?.intensity, zonaRecuperacao, s.modality)) : null;
    return { bloco:b, zona, zonaRecuperacao, segundos, porCalcular, metrica, valorVertical:valorVerticalCardio(intensidade, zona, s.modality), valorRecuperacao, label: b.type === 'series' ? `${b.count || 0}× Séries` : (b.type === 'closing' ? 'Fecho' : 'Contínuo') };
  }).filter(x => x.segundos > 0 || x.porCalcular);
  if (!blocos.length) return `<div class="gcwo-cardio-empty" data-zone-drop="true"><strong>Arraste uma zona para aqui</strong><span>ou clique numa zona acima</span></div>`;
  const total = blocos.reduce((n, b) => n + b.segundos, 0);
  const temTempoPorCalcular = blocos.some(b => b.porCalcular);
  const divisorLargura = total || 1;
  const valoresVerticais = blocos.flatMap(b => [b.valorVertical, b.valorRecuperacao]).filter(Number.isFinite);
  const valorMin = Math.min(...valoresVerticais), valorMax = Math.max(...valoresVerticais);
  const alturaParaValor = valor => valorMax > valorMin ? Math.round(44 + ((valor - valorMin) / (valorMax - valorMin)) * 56) : 72;
  const totalTexto = temTempoPorCalcular ? (total > 0 ? `${fmtTempoCalculado(total)} + por calcular` : 'Por calcular') : fmtTempoCalculado(total);
  return `<div class="gcwo-cardio-overview" data-zone-drop="true"><div class="gcwo-cardio-total"><span>Duração total</span><strong>${totalTexto}</strong></div><div class="gcwo-cardio-chart"><div class="gcwo-cardio-axis"><span>Mais rápido</span><span>Mais lento</span></div><div class="gcwo-cardio-timeline">${blocos.map(b => {
    const isSeries = b.bloco.type === 'series';
    const largura = Math.max(isSeries ? 220 : 128, Math.min(isSeries ? 520 : 360, Math.round((b.segundos / divisorLargura) * 1080)));
    const altura = alturaParaValor(b.valorVertical);
    const activa = s._selectedBlockId === b.bloco.block_id;
    if (isSeries) {
      const repeticoes = Math.max(1, Number(b.bloco.count) || 1);
      const trabalhoSec = tempoParteSeries(b.bloco.work, s.modality);
      const recuperacaoSec = tempoParteSeries(b.bloco.recovery, s.modality);
      const alturaRec = alturaParaValor(b.valorRecuperacao);
      const zonaRec = b.zonaRecuperacao || 'REC';
      const intervaloTrabalho = alvoOuIntervaloCardio(b.bloco.work?.intensity, b.zona, s.modality);
      const intervaloRecuperacao = alvoOuIntervaloCardio(b.bloco.recovery?.intensity, b.zonaRecuperacao, s.modality);
      const trabalhoFlex = trabalhoSec || 60;
      const recuperacaoFlex = recuperacaoSec || 30;
      const padrao = Array.from({ length:repeticoes }, () => `<i class="gcwo-series-effort" title="${escAttr(intervaloTrabalho)}" style="--series-flex:${trabalhoFlex};--series-height:${altura}%;background:${cardioZoneMeta(b.zona).cor}"><em>${escHtml(b.zona || 'TR')}</em></i><i class="gcwo-series-recovery" title="${escAttr(intervaloRecuperacao)}" style="--series-flex:${recuperacaoFlex};--series-height:${alturaRec}%;background:${cardioZoneMeta(b.zonaRecuperacao).cor}"><em>${escHtml(zonaRec)}</em></i>`).join('');
      const trabalhoTexto = medidaParteSeries(b.bloco.work, s.modality) === 'distance' ? `${distanciaParteSeries(b.bloco.work)} m` : fmtTempoCalculado(trabalhoSec);
      const recuperacaoTexto = medidaParteSeries(b.bloco.recovery, s.modality) === 'distance' ? `${distanciaParteSeries(b.bloco.recovery)} m` : fmtTempoCalculado(recuperacaoSec);
      return `<div class="gcwo-timeline-block gcwo-timeline-series-group${activa ? ' is-selected' : ''}" data-timeline-bid="${escAttr(b.bloco.block_id)}" title="${repeticoes} séries: trabalho e recuperação" style="--block-width:${largura}px;--block-weight:${largura}"><button type="button" class="gcwo-timeline-select gcwo-timeline-series" data-select-bid="${escAttr(b.bloco.block_id)}"><span class="gcwo-series-pattern">${padrao}</span><strong class="gcwo-series-count">${repeticoes}×</strong><small class="gcwo-series-caption">${trabalhoTexto} + ${recuperacaoTexto}</small></button></div>`;
    }
    const duracaoTexto = b.porCalcular ? `${Number(b.bloco.distance_m) || 0} m` : fmtDuracaoTotal(b.segundos);
    return `<div class="gcwo-timeline-block${activa ? ' is-selected' : ''}" data-timeline-bid="${escAttr(b.bloco.block_id)}" title="Arraste para mudar a ordem" style="--block-width:${largura}px;--block-weight:${largura};--block-height:${altura}%;background:${cardioZoneMeta(b.zona).cor}"><button type="button" class="gcwo-timeline-select" data-select-bid="${escAttr(b.bloco.block_id)}"><strong>${escHtml(b.zona || b.label)}</strong><span>${duracaoTexto}</span><small>${escHtml(b.metrica || b.label)}</small></button></div>`;
  }).join('')}</div></div><div class="gcwo-timeline-help">Largura = duração · Altura = velocidade/intensidade · Arraste para ordenar · Clique para editar</div></div>`;
}
function refreshZonaResumo(s) {
  const host = document.getElementById('gcwoPZonaResumo');
  if (host) host.innerHTML = renderIndicadorZonaHtml(s);
  const overview = document.getElementById('gcwoPCardioOverview');
  if (overview) {
    overview.innerHTML = renderResumoVisualCardio(s);
    wireTimelineCardio(s);
  }
  if (s._analysisOpen) refreshAnaliseSessaoCardio(s);
}

function renderIntensidadeCampos(intensity, mostrarZona, modality) {
  const isNatacao = modalidadeCanonica(modality) === 'natacao';
  // Ciclismo (Fase 2, spec-zonas-treino.md): ritmo min/km "desaparece" — substituído por
  // velocidade (km/h), campo opcional/secundário, sem zonas próprias (só Cadência/RPE ao
  // lado). A "Zona" passa a apontar para a tabela de Coggan (potência), não FC.
  const isCiclismo = modalidadeCanonica(modality) === 'ciclismo';
  const zonaHint = intervalosZonaCardio(intensity.zone, modality).join(' · ');
  // Z6/Z7 só existem no modelo de potência de Coggan (ciclismo) — as restantes
  // modalidades (corrida, natação, ginásio, caminhada, circuito) usam o modelo
  // tradicional de 5 zonas, mesmo quando mostram este dropdown genérico.
  const zonasDisponiveis = zonasDisponiveisCardio(modality);

  const campoZona = mostrarZona ? `
      <div class="gcwo-field gcwo-zone-field"><span>Zona prescrita</span>
        <div class="gcwo-zone-palette">
          ${zonasDisponiveis.map(z => { const meta = cardioZoneMeta(z); return `<button type="button" class="gcwo-int-zone${intensity.zone === z ? ' on' : ''}" data-zone="${z}" style="--zone-color:${meta.cor}" title="${escAttr(meta.nome)}"><strong>${z}</strong><small>${escHtml(meta.nome)}</small></button>`; }).join('')}
        </div>
        <span class="gcwo-int-zone-hint">${zonaHint ? `${intensity.zone} · ${zonaHint}` : 'Seleccione a zona clínica deste passo.'}</span>
      </div>` : '';
  const campoRitmo = isNatacao
    ? `<label class="gcwo-field"><span>Alvo de ritmo (opcional)</span><input type="text" inputmode="numeric" placeholder="1:35" class="gcwo-int-pace100" value="${escAttr(fmtPaceEditavel(intensity.pace_sec_per_100m))}"><small>min:seg/100 m</small></label>`
    : `<label class="gcwo-field gcwo-pace-field"><span>Alvo de ritmo (opcional)</span><div class="gcwo-pace-pair"><div><input type="text" inputmode="numeric" placeholder="5:00" class="gcwo-int-pace" value="${escAttr(fmtPaceEditavel(intensity.pace_sec_per_km))}"><small>min/km</small></div><output class="gcwo-pace-kmh">${ritmoParaKmh(intensity.pace_sec_per_km) || '—'}</output><small>km/h</small></div></label>`;
  const campoVelocidade = `<label class="gcwo-field"><span>Velocidade (km/h, opcional)</span><input type="number" min="0" step="0.1" class="gcwo-int-speed" value="${intensity.speed_kmh ?? ''}"></label>`;
  const campoFc = `<label class="gcwo-field"><span class="gcwo-metric-label"><b class="heart">♥</b> Alvo de FC (opcional)</span><input type="number" min="0" placeholder="bpm" class="gcwo-int-fc" value="${intensity.heart_rate_bpm ?? ''}"></label>`;
  const campoPotencia = `<label class="gcwo-field"><span class="gcwo-metric-label"><b class="power">⚡</b> Alvo de potência (opcional)</span><input type="number" min="0" placeholder="W" class="gcwo-int-power" value="${intensity.power_w ?? ''}"></label>`;
  const campoCadencia = `<label class="gcwo-field"><span>Cadência (rpm)</span><input type="number" min="0" class="gcwo-int-cadence" value="${intensity.cadence_rpm ?? ''}"></label>`;
  const campoRpe = `<label class="gcwo-field"><span>RPE</span><input type="number" min="1" max="10" class="gcwo-int-rpe" value="${intensity.rpe ?? ''}"></label>`;

  // Ordem no ecrã (spec-zonas-treino.md): Corrida/Natação mantêm Ritmo→FC→Potência→
  // Cadência→RPE; Ciclismo passa a Potência→FC→Cadência→Velocidade→RPE (Zona → Potência
  // → FC → Cadência → Velocidade → RPE).
  const camposOrdenados = isCiclismo
    ? [campoZona, campoPotencia, campoFc, campoCadencia, campoVelocidade, campoRpe]
    : [campoZona, campoRitmo, campoFc, campoPotencia, campoCadencia, campoRpe];

  return `
    <div class="gcwo-row3">
      ${camposOrdenados.join('')}
    </div>`;
}
function wrapIntensidade(bid, scope, intensity, mostrarZona, modality) {
  return `<div class="gcwo-intensidade" data-bid="${escAttr(bid)}" data-scope="${scope}">${renderIntensidadeCampos(intensity, mostrarZona, modality)}</div>`;
}
function intensidadeDoScope(b, scope) {
  if (scope === 'work') return b.work.intensity;
  if (scope === 'recovery') return b.recovery.intensity;
  return b.intensity;
}

// Campo de duração em minutos+segundos (bug #3 — minutos inteiros não chegam para 20"/30").
// Guarda sempre em segundos; renderiza sempre como dois inputs pequenos, min e seg.
function campoDuracaoMMSS(baseClass, totalSec, label) {
  const min = totalSec != null ? Math.floor(totalSec / 60) : '';
  const seg = totalSec != null ? totalSec % 60 : '';
  return `
    <div class="gcwo-field gcwo-field-sm">
      <span>${escHtml(label)}</span>
      <div class="gcwo-mmss">
        <input type="number" min="0" class="${baseClass}-min" placeholder="min" value="${min}">
        <span class="gcwo-mmss-sep">:</span>
        <input type="number" min="0" max="59" class="${baseClass}-seg" placeholder="seg" value="${seg}">
      </div>
    </div>`;
}
function wireDuracaoMMSS(container, baseClass, onChange) {
  const minEl = container.querySelector(`.${baseClass}-min`);
  const segEl = container.querySelector(`.${baseClass}-seg`);
  if (!minEl || !segEl) return;
  const emit = () => {
    const temValor = minEl.value !== '' || segEl.value !== '';
    if (!temValor) { onChange(null); return; }
    const min = minEl.value === '' ? 0 : Number(minEl.value);
    const seg = segEl.value === '' ? 0 : Number(segEl.value);
    onChange(min * 60 + seg);
  };
  minEl.addEventListener('input', emit);
  segEl.addEventListener('input', emit);
}

function renderBlocoContinuo(b, temZona, modality) {
  const medida = medidaContinua(b, modality);
  return `
    <div class="gcwo-exercicio" data-bid="${escAttr(b.block_id)}">
      <div class="gcwo-exercicio-head">
        <strong>Contínuo</strong>
        <button type="button" class="gcwo-exercicio-remove" data-remove-bid="${escAttr(b.block_id)}" title="Remover bloco">✕</button>
      </div>
      <div class="gcwo-series-general">${selectorMedidaCardio(`gcwo-cont-medida-${b.block_id}`, medida, modality)}${medida === 'distance' ? campoDistanciaCardio('gcwo-bloco-distance', b.distance_m, b.intensity, modality) : campoDuracaoMMSS('gcwo-bloco-duracaomin', b.duration_sec, 'Duração')}</div>
      <span class="gcwo-field-label" style="margin-top:10px;">Intensidade</span>
      ${wrapIntensidade(b.block_id, 'main', b.intensity, temZona, modality)}
    </div>`;
}
function renderBlocoFecho(b, temZona, modality) {
  const modos = modality === 'Natação' ? CLOSING_MODES.filter(m => m.value !== 'walk') : CLOSING_MODES;
  return `
    <div class="gcwo-exercicio" data-bid="${escAttr(b.block_id)}">
      <div class="gcwo-exercicio-head">
        <strong>Fecho</strong>
        <button type="button" class="gcwo-exercicio-remove" data-remove-bid="${escAttr(b.block_id)}" title="Remover bloco">✕</button>
      </div>
      <div class="gcwo-row2" style="margin-top:8px;">
        <label class="gcwo-field gcwo-field-sm"><span>Modo</span>
          <select class="gcwo-bloco-mode">${modos.map(m => `<option value="${m.value}" ${b.mode === m.value ? 'selected' : ''}>${m.label}</option>`).join('')}</select>
        </label>
        ${campoDuracaoMMSS('gcwo-bloco-duracaomin', b.duration_sec, 'Duração')}
      </div>
      <span class="gcwo-field-label" style="margin-top:10px;">Intensidade</span>
      ${wrapIntensidade(b.block_id, 'main', b.intensity, temZona, modality)}
    </div>`;
}
function renderBlocoSeries(b, temZona, soDistancia, modality) {
  const isNatacao = modalidadeCanonica(modality) === 'natacao';
  const medida = medidaParteSeries(b.work, modality);
  const medidaRecuperacao = medidaParteSeries(b.recovery, modality);
  return `
    <div class="gcwo-exercicio gcwo-cardio-series-editor" data-bid="${escAttr(b.block_id)}">
      <div class="gcwo-exercicio-head">
        <strong>Séries</strong>
        <button type="button" class="gcwo-exercicio-remove" data-remove-bid="${escAttr(b.block_id)}" title="Remover bloco">✕</button>
      </div>
      <div class="gcwo-series-general">
        <label class="gcwo-field gcwo-field-sm"><span>Nº de séries</span><input type="number" min="1" class="gcwo-bloco-count" value="${b.count ?? ''}"></label>
      </div>
      <div class="gcwo-series-split">
        <section class="gcwo-series-side gcwo-series-work">
          <span class="gcwo-field-label">Trabalho</span>
          ${soDistancia ? '' : selectorMedidaCardio(`gcwo-medida-${b.block_id}`, medida, modality)}
          ${medida === 'distance'
            ? campoDistanciaCardio('gcwo-bloco-workdistance', distanciaParteSeries(b.work), b.work.intensity, modality)
            : campoDuracaoMMSS('gcwo-bloco-workvalue', duracaoParteSeries(b.work), 'Duração')
          }
          ${wrapIntensidade(b.block_id, 'work', b.work.intensity, temZona, modality)}
        </section>
        <section class="gcwo-series-side gcwo-series-recovery">
          <span class="gcwo-field-label">Recuperação</span>
          ${isNatacao ? '<small class="gcwo-muted">Parado</small>' : selectorMedidaCardio(`gcwo-rec-medida-${b.block_id}`, medidaRecuperacao, modality)}
          ${medidaRecuperacao === 'distance' ? campoDistanciaCardio('gcwo-bloco-recdistance', distanciaParteSeries(b.recovery), b.recovery.intensity, modality) : campoDuracaoMMSS('gcwo-bloco-recdur', duracaoParteSeries(b.recovery), 'Duração')}
          ${isNatacao ? '' : wrapIntensidade(b.block_id, 'recovery', b.recovery.intensity, temZona, modality)}
        </section>
      </div>
    </div>`;
}
function renderBlocoCardio(b, s) {
  const temZona = modalidadeTemZona(s.modality);
  if (b.type === 'series') {
    const soDistancia = s.modality === 'Natação';
    if (soDistancia) {
      b.work.measure = 'distance';
      b.recovery.measure = 'time';
      b.recovery.distance_m = null;
      b.recovery.intensity.zone = null;
    }
    return renderBlocoSeries(b, temZona, soDistancia, s.modality);
  }
  if (b.type === 'closing') return renderBlocoFecho(b, temZona, s.modality);
  return renderBlocoContinuo(b, temZona, s.modality);
}
function renderBlocosListInner(s) {
  if (!s.blocks.length) return '';
  let bloco = s.blocks.find(b => b.block_id === s._selectedBlockId);
  if (!bloco) bloco = s.blocks[0];
  s._selectedBlockId = bloco.block_id;
  if (modalidadeTemZona(s.modality) || bloco.type === 'continuous') return '';
  return `<div class="gcwo-cardio-editor"><div class="gcwo-cardio-editor-head"><strong>A editar o bloco ${s.blocks.indexOf(bloco) + 1}</strong><span>As alterações aparecem imediatamente na linha da sessão.</span></div>${renderBlocoCardio(bloco, s)}</div>`;
}

const ESTILOS_NATACAO = [
  { value: 'crol', label: 'Crol' },
  { value: 'costas', label: 'Costas' },
  { value: 'bruços', label: 'Bruços' },
  { value: 'mariposa', label: 'Mariposa' },
];
function renderPainelNatacaoTopo(s) {
  const pool = s.pool_length_m ?? 25;
  const stroke = s.stroke ?? 'crol';
  return `<div class="gcwo-cardio-swim-settings">
    <span class="gcwo-field-label">Piscina</span>
    <div class="gcwo-chips" id="gcwoPPiscina">
      <button type="button" class="gcwo-chip${pool === 25 ? ' on' : ''}" data-pool="25">25 m</button>
      <button type="button" class="gcwo-chip${pool === 50 ? ' on' : ''}" data-pool="50">50 m</button>
    </div>
    <label class="gcwo-field gcwo-field-sm"><span>Estilo</span>
      <select id="gcwoPEstilo">${ESTILOS_NATACAO.map(e => `<option value="${e.value}" ${stroke === e.value ? 'selected' : ''}>${e.label}</option>`).join('')}</select>
    </label>
  </div>`;
}
function renderPanelCardio(s) {
  const usaZonas = modalidadeTemZona(s.modality);
  const grafico = usaZonas ? `<div id="gcwoPCardioOverview">${renderResumoVisualCardio(s)}</div>` : '';
  return `
    ${s.modality === 'Natação' && !_embeddedCare ? renderPainelNatacaoTopo(s) : ''}
    ${usaZonas ? renderPaletaCardio(s, _embeddedCare ? grafico : '', _embeddedCare ? renderPlaneamentoQuestionario(s.date) : '') : ''}
    ${_embeddedCare ? '' : grafico}
    ${usaZonas ? `<div id="gcwoPZonaResumo">${renderIndicadorZonaHtml(s)}</div>` : ''}
    <div class="gcwo-exercicios" id="gcwoPBlocosList">${renderBlocosListInner(s)}</div>
  `;
}

let _ignorarCliqueCardioAte = 0;
function wireArrastoPonteiroCardio(elemento, aoLargar) {
  elemento.addEventListener('pointerdown', (inicio) => {
    if (inicio.button !== 0) return;
    const origemX = inicio.clientX, origemY = inicio.clientY;
    let arrastou = false;
    const overview = document.getElementById('gcwoPCardioOverview');
    const mover = (e) => {
      if (!arrastou && Math.hypot(e.clientX - origemX, e.clientY - origemY) < 7) return;
      arrastou = true;
      elemento.classList.add('is-pointer-dragging');
      const sobPonteiro = document.elementFromPoint(e.clientX, e.clientY);
      overview?.classList.toggle('is-dragover', !!sobPonteiro && overview.contains(sobPonteiro));
      e.preventDefault();
    };
    const terminar = (e) => {
      document.removeEventListener('pointermove', mover);
      document.removeEventListener('pointerup', terminar);
      document.removeEventListener('pointercancel', cancelar);
      elemento.classList.remove('is-pointer-dragging');
      overview?.classList.remove('is-dragover');
      if (!arrastou) return;
      _ignorarCliqueCardioAte = Date.now() + 350;
      const sobPonteiro = document.elementFromPoint(e.clientX, e.clientY);
      if (overview && sobPonteiro && overview.contains(sobPonteiro)) aoLargar(sobPonteiro);
      e.preventDefault();
    };
    const cancelar = () => {
      document.removeEventListener('pointermove', mover);
      document.removeEventListener('pointerup', terminar);
      document.removeEventListener('pointercancel', cancelar);
      elemento.classList.remove('is-pointer-dragging');
      overview?.classList.remove('is-dragover');
    };
    document.addEventListener('pointermove', mover, { passive:false });
    document.addEventListener('pointerup', terminar, { passive:false });
    document.addEventListener('pointercancel', cancelar);
  });
}

function moverBlocoCardio(s, moverBid, alvoBid=null) {
  const origem = s.blocks.findIndex(b => b.block_id === moverBid);
  if (origem < 0 || alvoBid === moverBid) return;
  const [movido] = s.blocks.splice(origem, 1);
  const destino = alvoBid ? s.blocks.findIndex(b => b.block_id === alvoBid) : s.blocks.length;
  s.blocks.splice(destino < 0 ? s.blocks.length : destino, 0, movido);
  s._selectedBlockId = moverBid;
  refreshBlocosListDom(s);
}

function wireTimelineCardio(s) {
  const overview = document.getElementById('gcwoPCardioOverview');
  if (!overview) return;
  overview.querySelectorAll('[data-select-bid]').forEach(btn => btn.addEventListener('click', (e) => {
    if (Date.now() < _ignorarCliqueCardioAte) { e.preventDefault(); return; }
    s._selectedBlockId = btn.getAttribute('data-select-bid');
    refreshBlocosListDom(s);
  }));
  overview.querySelectorAll('[data-timeline-bid]').forEach(card => {
    const bid = card.getAttribute('data-timeline-bid');
    wireArrastoPonteiroCardio(card, (sobPonteiro) => moverBlocoCardio(s, bid, sobPonteiro.closest('[data-timeline-bid]')?.getAttribute('data-timeline-bid') || null));
  });
}

function wireIntensidadeForms(s) {
  document.querySelectorAll('#gcwoPBlocosList .gcwo-intensidade, #gcwoPCardioQuickEdit .gcwo-intensidade').forEach(box => {
    const bid = box.getAttribute('data-bid');
    const scope = box.getAttribute('data-scope');
    const b = s.blocks.find(x => x.block_id === bid);
    if (!b) return;
    const intensity = intensidadeDoScope(b, scope);

    box.querySelectorAll('.gcwo-int-zone').forEach(zoneEl => zoneEl.addEventListener('click', (e) => {
      intensity.zone = e.currentTarget.getAttribute('data-zone') || null;
      box.querySelectorAll('.gcwo-int-zone').forEach(btn => btn.classList.toggle('on', btn === e.currentTarget));
      const hintEl = box.querySelector('.gcwo-int-zone-hint');
      if (hintEl) {
        const ranges = intervalosZonaCardio(intensity.zone, s.modality);
        hintEl.textContent = ranges.length ? `${intensity.zone} · ${ranges.join(' · ')}` : '';
      }
      actualizarTempoDerivadoCardio(box, intensity, s.modality);
      refreshZonaResumo(s);
    }));
    const paceEl = box.querySelector('.gcwo-int-pace');
    if (paceEl) paceEl.addEventListener('input', (e) => {
      intensity.pace_sec_per_km = parsePaceParaSegundos(e.target.value);
      const kmhEl = box.querySelector('.gcwo-pace-kmh');
      if (kmhEl) kmhEl.textContent = ritmoParaKmh(intensity.pace_sec_per_km) || '—';
      actualizarTempoDerivadoCardio(box, intensity, s.modality);
      refreshZonaResumo(s);
    });
    const pace100El = box.querySelector('.gcwo-int-pace100');
    if (pace100El) pace100El.addEventListener('input', (e) => { intensity.pace_sec_per_100m = parsePaceParaSegundos(e.target.value); actualizarTempoDerivadoCardio(box, intensity, s.modality); refreshZonaResumo(s); });
    const speedEl = box.querySelector('.gcwo-int-speed');
    if (speedEl) speedEl.addEventListener('input', (e) => { intensity.speed_kmh = e.target.value === '' ? null : Number(e.target.value); });
    box.querySelector('.gcwo-int-fc').addEventListener('input', (e) => { intensity.heart_rate_bpm = e.target.value === '' ? null : Number(e.target.value); });
    box.querySelector('.gcwo-int-power').addEventListener('input', (e) => { intensity.power_w = e.target.value === '' ? null : Number(e.target.value); refreshZonaResumo(s); });
    box.querySelector('.gcwo-int-cadence').addEventListener('input', (e) => { intensity.cadence_rpm = e.target.value === '' ? null : Number(e.target.value); });
    box.querySelector('.gcwo-int-rpe').addEventListener('input', (e) => { intensity.rpe = e.target.value === '' ? null : Number(e.target.value); });
  });
}

function actualizarTempoDerivadoCardio(box, intensity, modality) {
  const scope = box.getAttribute('data-scope');
  const card = box.closest('.gcwo-exercicio');
  const selector = scope === 'work' ? '.gcwo-bloco-workdistance' : (scope === 'recovery' ? '.gcwo-bloco-recdistance' : '.gcwo-bloco-distance');
  const input = card?.querySelector(selector);
  const output = input?.closest('.gcwo-distance-field')?.querySelector('.gcwo-derived-time');
  if (output) output.textContent = textoTempoDistancia(input.value, intensity, modality);
}

function refreshBlocosListDom(s) {
  const host = document.getElementById('gcwoPBlocosList');
  if (host) host.innerHTML = renderBlocosListInner(s);
  const quick = document.getElementById('gcwoPCardioQuickEdit');
  if (quick) quick.innerHTML = renderEditorRapidoCardio(s);
  const seleccionado = blocoSelecionadoCardio(s);
  const zonaSeleccionada = seleccionado?.type === 'series' ? seleccionado.work?.intensity?.zone : seleccionado?.intensity?.zone;
  document.querySelectorAll('.gcwo-cardio-zone[data-add-zone]').forEach(btn => btn.classList.toggle('is-current', btn.getAttribute('data-add-zone') === zonaSeleccionada));
  document.querySelector('.gcwo-cardio-series')?.classList.toggle('is-current', seleccionado?.type === 'series');
  wireBlocosList(s);
  refreshZonaResumo(s);
  const overview = document.getElementById('gcwoPCardioOverview');
  if (overview) overview.innerHTML = renderResumoVisualCardio(s);
  wireTimelineCardio(s);
  refreshReviewCount(s);
}

function wireBlocosList(s) {
  document.querySelectorAll('#gcwoPBlocosList [data-remove-bid], #gcwoPCardioQuickEdit [data-remove-bid]').forEach(btn => {
    btn.addEventListener('click', () => {
      const bid = btn.getAttribute('data-remove-bid');
      s.blocks = s.blocks.filter(b => b.block_id !== bid);
      refreshBlocosListDom(s);
    });
  });
  document.querySelectorAll('#gcwoPBlocosList .gcwo-exercicio, #gcwoPCardioQuickEdit .gcwo-exercicio').forEach(card => {
    const bid = card.getAttribute('data-bid');
    const b = s.blocks.find(x => x.block_id === bid);
    if (!b) return;

    wireDuracaoMMSS(card, 'gcwo-bloco-duracaomin', (sec) => { b.duration_sec = sec; refreshZonaResumo(s); });

    const distanceEl = card.querySelector('.gcwo-bloco-distance');
    if (distanceEl) distanceEl.addEventListener('input', (e) => {
      b.distance_m = e.target.value === '' ? null : Number(e.target.value);
      actualizarTempoDerivadoCardio(card.querySelector('[data-scope="main"]'), b.intensity, s.modality);
      refreshZonaResumo(s);
    });

    card.querySelectorAll(`input[name="gcwo-cont-medida-${CSS.escape(bid)}"]`).forEach(radio => radio.addEventListener('change', (e) => {
      if (!e.target.checked) return;
      b.measure = e.target.value;
      refreshBlocosListDom(s);
    }));

    const modeEl = card.querySelector('.gcwo-bloco-mode');
    if (modeEl) modeEl.addEventListener('change', (e) => { b.mode = e.target.value; });

    const countEl = card.querySelector('.gcwo-bloco-count');
    if (countEl) countEl.addEventListener('input', (e) => {
      b.count = e.target.value === '' ? null : Number(e.target.value);
      refreshZonaResumo(s);
    });

    if (b.work && medidaParteSeries(b.work, s.modality) === 'distance') {
      const workValEl = card.querySelector('.gcwo-bloco-workdistance');
      if (workValEl) workValEl.addEventListener('input', (e) => {
        b.work.distance_m = e.target.value === '' ? null : Number(e.target.value);
        b.work.value = b.work.distance_m;
        actualizarTempoDerivadoCardio(card.querySelector('[data-scope="work"]'), b.work.intensity, s.modality);
        refreshZonaResumo(s);
      });
    } else if (b.work) {
      wireDuracaoMMSS(card, 'gcwo-bloco-workvalue', (sec) => { b.work.duration_sec = sec; b.work.value = sec; refreshZonaResumo(s); });
    }

    if (b.recovery) {
      if (medidaParteSeries(b.recovery, s.modality) === 'distance') {
        const recDistanceEl = card.querySelector('.gcwo-bloco-recdistance');
        if (recDistanceEl) recDistanceEl.addEventListener('input', (e) => {
          b.recovery.distance_m = e.target.value === '' ? null : Number(e.target.value);
          actualizarTempoDerivadoCardio(card.querySelector('[data-scope="recovery"]'), b.recovery.intensity, s.modality);
          refreshZonaResumo(s);
        });
      } else {
        wireDuracaoMMSS(card, 'gcwo-bloco-recdur', (sec) => { b.recovery.duration_sec = sec; refreshZonaResumo(s); });
      }
    }

    card.querySelectorAll(`input[name="gcwo-medida-${CSS.escape(bid)}"]`).forEach(radio => {
      radio.addEventListener('change', (e) => {
        if (!e.target.checked) return;
        if (b.work.measure === 'distance') b.work.distance_m = distanciaParteSeries(b.work);
        else b.work.duration_sec = duracaoParteSeries(b.work);
        b.work.measure = e.target.value;
        b.work.unit = e.target.value === 'distance' ? 'm' : 's';
        b.work.value = e.target.value === 'distance' ? b.work.distance_m : b.work.duration_sec;
        refreshBlocosListDom(s);
      });
    });
    card.querySelectorAll(`input[name="gcwo-rec-medida-${CSS.escape(bid)}"]`).forEach(radio => radio.addEventListener('change', (e) => {
      if (!e.target.checked) return;
      b.recovery.measure = e.target.value;
      refreshBlocosListDom(s);
    }));
  });
  wireIntensidadeForms(s);
}

function wirePanelCardio(s) {
  document.querySelectorAll('[data-add-zone]').forEach(btn => {
    const zona = btn.getAttribute('data-add-zone');
    btn.addEventListener('click', (e) => {
      if (Date.now() < _ignorarCliqueCardioAte) { e.preventDefault(); return; }
      adicionarBlocoZona(s, zona);
    });
    wireArrastoPonteiroCardio(btn, () => adicionarBlocoZona(s, zona));
  });
  document.querySelectorAll('[data-add-series]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      if (Date.now() < _ignorarCliqueCardioAte) { e.preventDefault(); return; }
      adicionarSeriesPreformatadas(s);
    });
    wireArrastoPonteiroCardio(btn, () => adicionarSeriesPreformatadas(s));
  });
  wireBlocosList(s);
  wireTimelineCardio(s);
  refreshZonaResumo(s);

  const piscina = document.getElementById('gcwoPPiscina');
  if (piscina) piscina.querySelectorAll('[data-pool]').forEach(btn => {
    btn.addEventListener('click', () => {
      s.pool_length_m = Number(btn.getAttribute('data-pool'));
      piscina.querySelectorAll('.gcwo-chip').forEach(c => c.classList.toggle('on', c === btn));
    });
  });
  document.getElementById('gcwoPEstilo')?.addEventListener('change', (e) => { s.stroke = e.target.value; });
}

/* ── Painel — Circuito (secção 3/5 do briefing) ──────────────────────
   O ecrã edita blocos como "voltas" (rounds/exercícios) ou duração fixa
   — mas grava sempre em `intervals` já expandido (decisão de 8 de agosto
   de 2026): rounds/exercicios é só o modelo do ecrã, nunca o que fica em
   wo_prescriptions.data. flattenBlocosCircuitoParaGravar() faz a conversão. ── */
function novoBlocoCircuitoVoltas() {
  return { block_id: uuid(), tipo: 'voltas', name: '', rounds: 3, rest_between_rounds_s: 60, default_rest_s: 20, exercicios: [] };
}
function novoBlocoCircuitoFixo() {
  return { block_id: uuid(), tipo: 'fixed', name: '', duration_sec: null };
}
function novoExercicioCircuito() {
  return { id: uuid(), exercise_id: null, name: '', measure: 'reps', value: null, rest_after_s: null };
}

// tempo_por_repeticao (secção 3): tempo_exercicio_s → concêntrico+excêntrico → fallback 2s+2s aproximado.
function tempoPorRepeticaoCatalogo(catEx) {
  if (!catEx) return { segundos: 4, aproximado: true };
  if (catEx.tempo_exercicio_s != null) return { segundos: catEx.tempo_exercicio_s, aproximado: false };
  if (catEx.tempo_concentrico_s != null && catEx.tempo_excentrico_s != null) {
    return { segundos: catEx.tempo_concentrico_s + catEx.tempo_excentrico_s, aproximado: false };
  }
  return { segundos: 4, aproximado: true };
}
function duracaoTrabalhoExercicioCircuito(ex) {
  if (ex.measure === 'time') return { segundos: ex.value || 0, aproximado: false };
  const catEx = _state.exercisesCatalog.find(c => c.id === ex.exercise_id);
  const { segundos: tempoRep, aproximado } = tempoPorRepeticaoCatalogo(catEx);
  return { segundos: (ex.value || 0) * tempoRep, aproximado };
}

function calcularTempoTotalCircuito(s) {
  let total = 0, aproximado = false;
  (s.blocks || []).forEach(b => {
    if (Array.isArray(b.intervals)) { total += tempoCircuitoGuardado(b); return; }
    if (b.tipo === 'fixed') { total += b.duration_sec || 0; return; }
    const R = b.rounds || 1;
    const exs = b.exercicios || [];
    for (let r = 1; r <= R; r++) {
      exs.forEach(ex => {
        const { segundos, aproximado: aprox } = duracaoTrabalhoExercicioCircuito(ex);
        total += segundos;
        if (aprox) aproximado = true;
        if (ex.rest_after_s) total += ex.rest_after_s;
      });
      if (r < R && b.rest_between_rounds_s) total += b.rest_between_rounds_s;
    }
  });
  return { total, aproximado };
}
function renderTempoTotalCircuitoHtml(s) {
  const { total, aproximado } = calcularTempoTotalCircuito(s);
  const disponibilidade = disponibilidadeActualCircuito()?.valor;
  const limites = [s._limiteMin, configCircuito(s).minutos, disponibilidade?.min].filter(v => Number(v) > 0).map(Number);
  const limite = limites.length ? Math.min(...limites) : null;
  const excedeu = limite != null && total > limite * 60;
  return `
    <div class="gcwo-progressao-nota"${excedeu ? ' style="background:#fef2f2;color:#b91c1c;"' : ''}>Tempo total previsto: ${fmtDuracaoTotal(total)}${aproximado ? ' *' : ''}${excedeu ? ` — acima do limite de ${limite} min; reveja a sessão` : ''}</div>
    ${aproximado ? `<div class="gcwo-muted">* algum exercício sem tempo de execução no catálogo — usa 2s+2s aproximado</div>` : ''}
  `;
}
function refreshTempoTotalCircuito(s) {
  const host = document.getElementById('gcwoPTempoTotal');
  if (host) host.innerHTML = renderTempoTotalCircuitoHtml(s);
  const composicao = document.getElementById('gcwoCircComposicao');
  if (composicao) composicao.innerHTML = renderComposicaoCircuito(s);
  const aplicar = document.getElementById('gcwoCircAplicar');
  if (aplicar) aplicar.disabled = !!propostaCircuito(s).erro;
  refreshReviewCount(s);
}

// Grelha de fotos para escolher o exercício do circuito (bug #4 — era dropdown de texto).
// Mesmo padrão visual do picker de Ginásio (gcwo-catpick-*), mas selecção única por linha.
function renderCircExGridHtml(filtro) {
  if (!_state.catalogLoaded) return `<div class="gcwo-muted">A carregar catálogo…</div>`;
  const q = (filtro || '').trim().toLowerCase();
  const list = q ? _state.exercisesCatalog.filter(c => (c.name || '').toLowerCase().includes(q)) : _state.exercisesCatalog;
  if (!list.length) return `<div class="gcwo-muted">Nenhum exercício encontrado.</div>`;
  return list.map(c => `
    <button type="button" class="gcwo-catpick-card" data-pick-exercise="${escAttr(c.id)}">
      ${c.photo_url ? `<span class="gcwo-catpick-photo"><img src="${escAttr(c.photo_url)}" alt=""></span>` : `<span class="gcwo-catpick-photo empty"></span>`}
      <span class="gcwo-catpick-name">${escHtml(c.name)}</span>
    </button>`).join('');
}
function seletorCircuito(classe, valor, opcoes, unidade = '', minimo = 0) {
  return `<div class="gcwo-circ-selector"><div class="gcwo-chips">${opcoes.map(n => `<button type="button" class="gcwo-chip${Number(valor) === n && valor != null ? ' on' : ''}" data-circ-valor="${n}" aria-pressed="${Number(valor) === n && valor != null}">${n}${unidade}</button>`).join('')}</div><input type="number" min="${minimo}" step="1" class="${classe}" value="${valor ?? ''}" aria-label="Escrever outro valor"></div>`;
}
function renderCircExercicioRow(ex, index, total) {
  const catEx = _state.exercisesCatalog.find(c => c.id === ex.exercise_id);
  return `<article class="gcwo-circ-exrow" data-exid="${escAttr(ex.id)}" draggable="true">
    <div class="gcwo-circ-ex-picked"><strong>${index + 1}</strong>
      ${catEx?.photo_url ? `<img class="gcwo-circ-ex-thumb" src="${escAttr(catEx.photo_url)}" alt="">` : '<span class="gcwo-circ-ex-thumb empty"></span>'}
      <strong class="gcwo-circ-ex-name">${escHtml(ex.name || 'Escolha um exercício do catálogo')}</strong>
      <button type="button" class="gcBtnGhost gcBtnSm" data-circ-move="-1" aria-label="Subir exercício" ${index === 0 ? 'disabled' : ''}>↑</button>
      <button type="button" class="gcBtnGhost gcBtnSm" data-circ-move="1" aria-label="Descer exercício" ${index === total - 1 ? 'disabled' : ''}>↓</button>
      <button type="button" class="gcwo-exercicio-remove" data-remove-exid="${escAttr(ex.id)}" aria-label="Remover exercício">✕</button>
    </div>
    <div class="gcwo-circ-dose"><div class="gcwo-chips">${[['time','Segundos'],['reps','Repetições']].map(([v,l]) => `<button type="button" class="gcwo-chip${ex.measure === v ? ' on' : ''}" data-circ-measure="${v}" aria-pressed="${ex.measure === v}">${l}</button>`).join('')}</div>
      <label class="gcwo-field"><span>${ex.measure === 'time' ? 'Segundos' : 'Repetições'}</span><input type="number" min="1" step="1" class="gcwo-circ-ex-value" value="${ex.value ?? ''}"></label>
      <label class="gcwo-field"><span>Descanso após exercício (s)</span><input type="number" min="0" step="1" class="gcwo-circ-ex-rest" value="${ex.rest_after_s ?? ''}"></label>
    </div></article>`;
}
function renderCircBlocoVoltas(b) {
  const exs = b.exercicios || [];
  return `<section class="gcwo-exercicio gcwo-circ-round-block" data-bid="${escAttr(b.block_id)}">
    <div class="gcwo-exercicio-head"><input type="text" class="gcwo-circ-nome" placeholder="Nome do circuito" value="${escAttr(b.name)}" aria-label="Nome do circuito">
      <button type="button" class="gcwo-exercicio-remove" data-remove-cbid="${escAttr(b.block_id)}" title="Remover bloco">✕</button></div>
    <div class="gcwo-circ-settings">
      <label class="gcwo-field"><span>Voltas</span>${seletorCircuito('gcwo-circ-rounds', b.rounds, [1,3,5], '', 1)}</label>
      <label class="gcwo-field"><span>Entre exercícios (s)</span>${seletorCircuito('gcwo-circ-default-rest', b.default_rest_s, [20,30,45], '″')}</label>
      <label class="gcwo-field"><span>Entre voltas (s)</span>${seletorCircuito('gcwo-circ-restrounds', b.rest_between_rounds_s, [20,30,45], '″')}</label>
    </div>
    <p class="gcwo-muted">Uma volta é percorrer esta lista uma vez. Pode escrever qualquer valor nos campos. O descanso entre exercícios aplica-se à lista e pode ser ajustado em cada exercício.</p>
    <h4>Exercícios de uma volta · ${exs.length}</h4>
    <div class="gcwo-circ-exlist">${exs.map((ex,i) => renderCircExercicioRow(ex,i,exs.length)).join('') || '<p class="gcwo-circ-empty">Adicione exercícios do catálogo ao lado.</p>'}</div>
    <button type="button" class="gcBtnGhost gcBtnSm" data-add-ex-cbid="${escAttr(b.block_id)}">Adicionar exercícios a esta volta</button>
  </section>`;
}
function renderCircBlocoFixo(b) {
  return `
    <div class="gcwo-exercicio" data-bid="${escAttr(b.block_id)}">
      <div class="gcwo-exercicio-head">
        <input type="text" class="gcwo-circ-nome" placeholder="Nome do bloco (ex.: Mobilização geral)" value="${escAttr(b.name)}" style="flex:1;">
        <button type="button" class="gcwo-exercicio-remove" data-remove-cbid="${escAttr(b.block_id)}" title="Remover bloco">✕</button>
      </div>
      <div style="margin-top:8px;">${campoDuracaoMMSS('gcwo-circ-fixodur', b.duration_sec, 'Duração')}</div>
    </div>`;
}
function renderCircBloco(b) {
  if (Array.isArray(b.intervals)) return `<div class="gcwo-exercicio" data-bid="${escAttr(b.block_id)}"><div class="gcwo-exercicio-head"><input class="gcwo-circ-nome" value="${escAttr(b.name || 'Circuito guardado')}" aria-label="Nome do bloco"><button type="button" class="gcwo-exercicio-remove" data-remove-cbid="${escAttr(b.block_id)}" title="Remover bloco">✕</button></div><p class="gcwo-muted">Sequência guardada · ${fmtDuracaoTotal(tempoCircuitoGuardado(b))}. Os intervalos originais são preservados.</p><details><summary>Ver sequência</summary>${b.intervals.map(i => `<div class="gcwo-circ-summary-row"><span>${escHtml(i.label || i.type)}</span><span>${fmtDuracaoTotal(i.duration_sec || 0)}</span></div>`).join('')}</details></div>`;
  return b.tipo === 'fixed' ? renderCircBlocoFixo(b) : renderCircBlocoVoltas(b);
}
function renderCircBlocosListInner(s) {
  if (!s.blocks.length) return `<div class="gcwo-muted">Nenhum bloco adicionado ainda.</div>`;
  return s.blocks.map(renderCircBloco).join('');
}

// Disponibilidade lida apenas para o doente e clínica que estão em edição.
async function carregarDisponibilidadeCircuito(s) {
  const patientId = _state.patient?.id, clinicId = _state.clinicId;
  if (!patientId || !clinicId) return;
  const key = `${patientId}:${clinicId}`;
  if (_state.circuitoDisponibilidade?.key === key) return;
  const state = { key, status: 'loading', valor: null };
  _state.circuitoDisponibilidade = state;
  try {
    const tokens = await window.sb.from('intake_tokens')
      .select('id,completed_at,questionnaire_type').eq('patient_id', patientId).eq('clinic_id', clinicId)
      .eq('status', 'completed').in('questionnaire_type', ['pre_consulta_v2', 'pre_consulta'])
      .order('completed_at', { ascending: false }).limit(1);
    if (tokens.error) throw tokens.error;
    const token = tokens.data?.[0];
    if (token) {
      const questionId = token.questionnaire_type === 'pre_consulta_v2' ? 's4_tempo_realista_sessao' : 's6_duracao_sessao';
      const answers = await window.sb.from('intake_responses').select('question_id,answer')
        .eq('token_id', token.id).in('question_id', [questionId, 'exercicio_minutos_dias_uteis', 'exercicio_minutos_fim_semana']);
      if (answers.error) throw answers.error;
      const respostas = new Map((answers.data || []).map(r => [r.question_id, r.answer]));
      state.valor = disponibilidadeCircuito(respostas.get(questionId));
      state.uteis = minutosDisponiveis(respostas.get('exercicio_minutos_dias_uteis'));
      state.fimSemana = minutosDisponiveis(respostas.get('exercicio_minutos_fim_semana'));
      state.data = token.completed_at;
    }
    state.status = state.valor || state.uteis != null || state.fimSemana != null ? 'ready' : 'missing';
  } catch (error) {
    state.status = 'error';
    console.error('[prescricao] falha ao ler disponibilidade do circuito:', error);
  }
  // Uma resposta tardia nunca se aplica a outro doente ou a outra sessão.
  if (_state.circuitoDisponibilidade !== state || _state.patient?.id !== patientId || _state.clinicId !== clinicId) return;
  if (_panelDraft?.kind === 'circuit') {
    const host = document.getElementById('gcwoCircDisponibilidade');
    if (host) host.innerHTML = renderDisponibilidadeCircuito();
    refreshTempoTotalCircuito(_panelDraft);
  }
}
function disponibilidadeActualCircuito() {
  const confirmado = _panelDraft?.circuit_availability_override;
  if (confirmado?.source === 'consulta' && Number.isInteger(confirmado.minutes) && confirmado.minutes > 0 && confirmado.minutes <= 1440 && confirmado.date === _panelDraft.date) return {status:'ready',manual:true,valor:{texto:`${confirmado.minutes} min · confirmado em consulta`,min:confirmado.minutes,max:confirmado.minutes}};
  const d = _state.circuitoDisponibilidade;
  if (d?.key !== `${_state.patient?.id}:${_state.clinicId}`) return null;
  const dia = _panelDraft?.date ? new Date(_panelDraft.date + 'T12:00:00Z').getUTCDay() : null;
  const fimSemana = dia === 0 || dia === 6;
  const min = dia == null ? null : (fimSemana ? d.fimSemana : d.uteis);
  return min != null ? { ...d, valor: { texto: `${min} min · ${fimSemana ? 'fim de semana' : 'dias úteis'}`, min, max: min } } : d;
}
function renderDisponibilidadeCircuito() {
  const d = disponibilidadeActualCircuito();
  if (d?.manual) return `<strong>${escHtml(d.valor.texto)}</strong> · apenas para esta sessão.`;
  if (!d || d.status === 'loading') return 'A consultar o tempo disponível no questionário…';
  if (d.status === 'error') return 'Não foi possível ler o questionário. Volte a tentar antes de aplicar a composição.';
  if (d.status === 'missing') return 'Sem resposta de disponibilidade no último questionário concluído. A composição automática aguarda essa informação.';
  if (d.valor?.min === 0) return '<strong>O doente declarou não ter tempo disponível para exercício neste dia.</strong>';
  if (!d.valor) return 'Sem tempo declarado no questionário para este dia da semana.';
  const data = d.data ? ` · ${fmtDataHoraClinica(d.data)}` : '';
  return `<strong>Disponibilidade declarada: ${escHtml(d.valor.texto)}</strong>${escHtml(data)}<br>${d.valor.min ? `O cálculo respeita ${d.valor.min === d.valor.max ? 'o tempo declarado' : 'o valor mais baixo do intervalo'}: até ${d.valor.min} min.` : 'Esta resposta não define um limite exato. Confirme o tempo disponível antes de usar a composição automática.'}`;
}
function configCircuito(s) {
  return s.circuit_config || { nivel: 'leve', minutos: 20, trabalho: 30, transicao: 20, pausa: 180, aquecimento: 3, retorno: 2, voltas: 2 };
}
function exerciciosPlaneadorCircuito(s) {
  return (s.blocks || []).filter(b => b.tipo === 'voltas').flatMap(b => b.exercicios || []);
}
function propostaCircuito(s) {
  const d = disponibilidadeActualCircuito();
  if (!d || d.status === 'loading') return { erro: 'A aguardar a disponibilidade do questionário.' };
  if (d.valor?.min === 0) return { erro: 'O doente declarou 0 minutos disponíveis neste dia. Reveja o dia da sessão.' };
  if (d.status !== 'ready' || !d.valor?.min) return { erro: 'É necessária uma resposta do questionário com um intervalo de tempo definido.' };
  if ((s.blocks || []).some(b => Array.isArray(b.intervals))) return { erro: 'Esta sessão contém intervalos já guardados. Estão preservados; prepare a composição numa nova sessão.' };
  const exs = exerciciosPlaneadorCircuito(s);
  if (exs.some(ex => !ex.exercise_id)) return { erro: 'Escolha no catálogo todos os exercícios do circuito antes de calcular.' };
  return proporComposicaoCircuito(configCircuito(s), exs.length, d.valor);
}
function renderComposicaoCircuito(s) {
  const p = propostaCircuito(s);
  if (p.erro) return `<p class="gcwo-muted" role="status">${escHtml(p.erro)}</p>`;
  const exs = exerciciosPlaneadorCircuito(s);
  const linhas = [['Aquecimento', p.aquecimento], [`Circuito — ${exs.length} exercícios · ${p.voltas} ${p.voltas === 1 ? 'volta' : 'voltas'} (inclui transições)`, p.circuito], ['Recuperação entre voltas', p.recuperacao], ['Marcha', p.marcha], ['Retorno à calma', p.retorno]];
  return `<h4>Composição calculada da sessão</h4>${linhas.map(([nome, sec]) => `<div class="gcwo-circ-summary-row"><span>${escHtml(nome)}</span><strong>${fmtDuracaoTotal(sec)}</strong></div>`).join('')}<div class="gcwo-circ-summary-row total"><strong>Total</strong><strong>${fmtDuracaoTotal(p.total)}</strong></div>${p.ajustado ? `<p class="gcwo-circ-warning">Ajustado de ${escHtml(configCircuito(s).minutos)} para ${p.limiteMin} minutos, de acordo com a disponibilidade declarada.</p>` : ''}${p.reduzido ? `<p class="gcwo-circ-warning">${p.voltas === 1 ? 'Cabe 1 volta completa' : `Cabem ${p.voltas} voltas completas`}. Os exercícios e os tempos de pausa mantêm-se.</p>` : ''}<p class="gcwo-muted">A marcha ocupa o tempo restante. Reveja esta distribuição e a dose antes de aplicar.</p>`;
}
function renderPlaneadorCircuito(s) {
  const c = configCircuito(s);
  const campo = (key, label, min, step = 1) => `<label class="gcwo-field"><span>${label}</span><input type="number" min="${min}" step="${step}" data-circ-config="${key}" value="${escAttr(c[key])}"></label>`;
  return `<section class="gcwo-circ-planner" aria-label="Composição da sessão de circuito"><h3>Preparar a sessão</h3><label class="gcwo-field"><span>Foco desta sessão</span><select id="gcwoCircFoco">${[['forca','Força'],['cardio','Cardio'],['misto','Misto'],['recuperacao','Recuperação']].map(([v,l])=>`<option value="${v}" ${(s.training_focus || 'misto')===v?'selected':''}>${l}</option>`).join('')}</select></label>${s.training_program ? `<p class="gcwo-muted">Semana ${s.training_program.week} · ${s.training_program.frequency} sessões/semana · revisão em ${escHtml(fmtDataPtIso(s.training_program.review_date))}. Sem progressão automática.</p>` : ''}<div class="gcwo-circ-availability" id="gcwoCircDisponibilidade" aria-live="polite">${renderDisponibilidadeCircuito()}</div><span class="gcwo-field-label">Nível inicial</span><div class="gcwo-chips">${[['leve','Leve'],['moderado','Moderado'],['exigente','Exigente']].map(([v,l]) => `<button type="button" class="gcwo-chip${c.nivel === v ? ' on' : ''}" data-circ-nivel="${v}" aria-pressed="${c.nivel === v}">${l}</button>`).join('')}</div><p class="gcwo-muted">O nível é registado pelo prescritor. Os tempos abaixo são editáveis e não mudam automaticamente com o nível.</p><span class="gcwo-field-label">Duração máxima da sessão</span><div class="gcwo-chips">${[20,30,45].map(m => `<button type="button" class="gcwo-chip${Number(c.minutos) === m ? ' on' : ''}" data-circ-minutos="${m}" aria-pressed="${Number(c.minutos) === m}">${m} minutos</button>`).join('')}</div><div class="gcwo-circ-config-grid">${campo('minutos','Outra duração (min)',1)}${campo('voltas','Voltas pretendidas',1)}${campo('trabalho','Trabalho por exercício (s)',1)}${campo('transicao','Transição após exercício (s)',0)}${campo('pausa','Pausa entre voltas (s)',0)}${campo('aquecimento','Aquecimento (min)',0,0.5)}${campo('retorno','Retorno à calma (min)',0,0.5)}</div><div id="gcwoCircComposicao" aria-live="polite">${renderComposicaoCircuito(s)}</div><button type="button" class="gcBtnGhost gcBtnSm" id="gcwoCircAtualizar">Atualizar resposta do questionário</button><button type="button" class="gcBtnGhost" id="gcwoCircAplicar" ${propostaCircuito(s).erro ? 'disabled' : ''}>Aplicar composição aos blocos desta sessão</button><p class="gcwo-muted">Escolha os exercícios nos blocos abaixo. Aplicar substitui os blocos desta sessão pela composição apresentada. O plano só é gravado no botão habitual.</p><span class="gcwo-erro" id="gcwoCircErro" role="status"></span></section>`;
}
function wirePlaneadorCircuito(s) {
  document.getElementById('gcwoCircAtualizar').addEventListener('click', () => {
    _state.circuitoDisponibilidade = null;
    document.getElementById('gcwoCircDisponibilidade').innerHTML = renderDisponibilidadeCircuito();
    carregarDisponibilidadeCircuito(s);
    refreshTempoTotalCircuito(s);
  });
  const editar = (key, value) => { s.circuit_config = { ...configCircuito(s), [key]: value }; refreshTempoTotalCircuito(s); };
  document.querySelectorAll('[data-circ-config]').forEach(input => input.addEventListener('input', () => {
    editar(input.dataset.circConfig, input.value === '' ? '' : Number(input.value));
    document.querySelectorAll('[data-circ-minutos]').forEach(btn => {
      const selected = Number(btn.dataset.circMinutos) === Number(configCircuito(s).minutos);
      btn.classList.toggle('on', selected); btn.setAttribute('aria-pressed', String(selected));
    });
  }));
  document.querySelectorAll('[data-circ-minutos]').forEach(btn => btn.addEventListener('click', () => {
    editar('minutos', Number(btn.dataset.circMinutos));
    document.querySelector('[data-circ-config="minutos"]').value = configCircuito(s).minutos;
    document.querySelectorAll('[data-circ-minutos]').forEach(b => { b.classList.toggle('on', b === btn); b.setAttribute('aria-pressed', String(b === btn)); });
  }));
  document.querySelectorAll('[data-circ-nivel]').forEach(btn => btn.addEventListener('click', () => {
    editar('nivel', btn.dataset.circNivel);
    document.querySelectorAll('[data-circ-nivel]').forEach(b => { b.classList.toggle('on', b === btn); b.setAttribute('aria-pressed', String(b === btn)); });
  }));
  document.getElementById('gcwoCircAplicar').addEventListener('click', () => {
    const p = propostaCircuito(s), erro = document.getElementById('gcwoCircErro');
    erro.textContent = p.erro || '';
    if (p.erro) return;
    const exercicios = exerciciosPlaneadorCircuito(s).map(ex => ({ ...structuredClone(ex), id: uuid(), measure: 'time', value: p.trabalho, rest_after_s: p.transicao }));
    const fixo = (name, sec) => ({ ...novoBlocoCircuitoFixo(), name, duration_sec: sec });
    s.blocks = [fixo('Aquecimento', p.aquecimento), { ...novoBlocoCircuitoVoltas(), name: 'Circuito', rounds: p.voltas, rest_between_rounds_s: p.pausa, exercicios }, fixo('Marcha', p.marcha), fixo('Retorno à calma', p.retorno)].filter(b => b.tipo !== 'fixed' || b.duration_sec > 0);
    s.circuit_config = { ...configCircuito(s) };
    s._limiteMin = p.limiteMin;
    document.getElementById('gcwoPCircLimite').value = p.limiteMin;
    refreshCircBlocosListDom(s);
  });
}

function renderTempoConfirmadoCircuito(s) {
  const v=s.circuit_availability_override;
  return `<label class="gcwo-field gcwo-field-sm"><span>Tempo confirmado em consulta para esta sessão (min, opcional)</span><input type="number" min="1" max="1440" id="gcwoCircTempoConfirmado" value="${v?.date===s.date?v.minutes:''}" placeholder="Usar resposta do questionário"></label><p class="gcwo-muted">Preencha quando faltar a resposta ou quando confirmar um tempo diferente. Limpe para voltar ao questionário. Não altera as respostas do doente.</p>`;
}
function wireTempoConfirmadoCircuito(s) {
  document.getElementById('gcwoCircTempoConfirmado').addEventListener('input',e=>{
    const n=Number(e.target.value);s.circuit_availability_override=e.target.value!==''&&Number.isInteger(n)&&n>0&&n<=1440?{source:'consulta',minutes:n,date:s.date}:null;
    const host=document.getElementById('gcwoCircDisponibilidade');if(host)host.innerHTML=renderDisponibilidadeCircuito();refreshTempoTotalCircuito(s);
  });
  document.getElementById('gcwoCircFoco')?.addEventListener('change',e=>{s.training_focus=e.target.value;});
}
function renderResumoProgramaCasa(s) {
  const p=s.training_program;
  return `<section class="gcwo-circ-planner"><h3>${escHtml(p.name)} · semana ${p.week}</h3><p>${p.frequency} sessões por semana · reavaliar em ${escHtml(fmtDataPtIso(p.review_date))}.</p><label class="gcwo-field"><span>Foco desta sessão</span><select id="gcwoCircFoco">${[['forca','Força'],['cardio','Cardio'],['misto','Misto'],['recuperacao','Recuperação']].map(([v,l])=>`<option value="${v}" ${s.training_focus===v?'selected':''}>${l}</option>`).join('')}</select></label><p class="gcwo-muted">Edite os blocos abaixo. A força mantém repetições e pausas próprias; o cardio usa blocos temporizados. Não existe progressão automática.</p><div id="gcwoCircDisponibilidade" class="gcwo-circ-availability">${renderDisponibilidadeCircuito()}</div></section>`;
}
let _circTargetBlock = null;
function alvoCatalogoCircuito(s) {
  return s.blocks.find(b => b.block_id === _circTargetBlock && b.tipo === 'voltas') || s.blocks.find(b => b.tipo === 'voltas');
}
function renderCatalogoCircuito(s) {
  if (!_state.catalogLoaded) return '<p>A carregar catálogo…</p>';
  const list = filteredCatalogForPanel();
  const pages = Math.max(1, Math.ceil(list.length / 12));
  _panelCatalogPage = Math.min(_panelCatalogPage, pages - 1);
  const target = alvoCatalogoCircuito(s);
  return list.slice(_panelCatalogPage * 12, (_panelCatalogPage + 1) * 12).map(ex => {
    const added = target?.exercicios?.some(item => item.exercise_id === ex.id);
    return `<button type="button" class="gcwo-catpick-card${added ? ' added' : ''}" data-circ-add="${escAttr(ex.id)}" aria-pressed="${!!added}">
      ${ex.photo_url ? `<span class="gcwo-catpick-photo"><img src="${escAttr(ex.photo_url)}" alt=""></span>` : '<span class="gcwo-catpick-photo empty"></span>'}
      <span class="gcwo-catpick-name">${escHtml(ex.name)}</span><span>${added ? 'Selecionado · retirar' : 'Adicionar'}</span></button>`;
  }).join('') + `<div class="gcwo-catalog-pages"><span>${list.length} exercícios · ${_panelCatalogPage+1}/${pages}</span><button type="button" data-circ-page="${_panelCatalogPage-1}" ${!_panelCatalogPage?'disabled':''}>Anterior</button><button type="button" data-circ-page="${_panelCatalogPage+1}" ${_panelCatalogPage>=pages-1?'disabled':''}>Seguinte</button></div>`;
}
function renderPanelCircuito(s) {
  s.blocks = editarBlocosCircuito(s.blocks, uuid);
  if (!s.blocks.length) s.blocks.push(novoBlocoCircuitoVoltas());
  return `<div class="gcwo-circuit-workspace">
    <section class="gcwo-circuit-catalog"><h3 class="gcwo-catalog-heading">Catálogo de exercícios</h3>
      ${renderFiltrosCatalogo(true)}
      <p class="gcwo-muted" id="gcwoCircTarget"></p><div class="gcwo-catpick-grid" id="gcwoCircCatalogGrid">${renderCatalogoCircuito(s)}</div>
    </section><section class="gcwo-circuit-plan">
      <details class="gcwo-circuit-models"><summary>Usar ou editar um modelo</summary><div class="gcwo-bib-grid">${modelosCircuito().map(modelo=>`<article class="gcwo-bib-card"><h4>${escHtml(modelo.nome)}</h4><p>${modelo.ids.length} exercícios · ${escHtml(focoModelo(modelo))}</p><button type="button" class="gcBtnGhost" data-circ-model="${escAttr(modelo.id)}">Usar / editar modelo</button></article>`).join('')}</div></details>
      <div id="gcwoPTempoTotal">${renderTempoTotalCircuitoHtml(s)}</div>
      <div class="gcwo-exercicios" id="gcwoPCircBlocosList">${renderCircBlocosListInner(s)}</div>
      <div class="gcwo-chips"><button type="button" class="gcBtnGhost" id="gcwoPAddBlocoVoltas">Adicionar outro circuito</button><button type="button" class="gcBtnGhost" id="gcwoPAddBlocoFixo">Adicionar aquecimento / retorno à calma</button></div>
      <div class="gcwo-chips"><button type="button" class="gcBtnGhost" id="gcwoCircGuardarModelo">Guardar como modelo</button><button type="button" class="gcBtnGhost" id="gcwoCircPreview">Pré-visualizar como doente</button><button type="button" class="gcBtnGhost" id="gcwoCircNovo">Criar novo circuito</button></div><p class="gcwo-muted" id="gcwoCircModelStatus" role="status"></p>
    </section></div>`;
}
function refreshCatalogoCircuito(s) {
  const grid = document.getElementById('gcwoCircCatalogGrid');
  if (grid) grid.innerHTML = renderCatalogoCircuito(s);
  const target = alvoCatalogoCircuito(s);
  const label = document.getElementById('gcwoCircTarget');
  if (label) label.textContent = target ? 'Adicionar a: ' + (target.name || 'Circuito') : 'Adicione um bloco de voltas para escolher exercícios.';
}
function refreshCircBlocosListDom(s) {
  const host = document.getElementById('gcwoPCircBlocosList');
  if (host) host.innerHTML = renderCircBlocosListInner(s);
  wireCircBlocosList(s);
  refreshCatalogoCircuito(s);
  refreshTempoTotalCircuito(s);
}
function wireCircBlocosList(s) {
  document.querySelectorAll('#gcwoPCircBlocosList [data-remove-cbid]').forEach(btn => btn.onclick=()=>{
    s.blocks=s.blocks.filter(b=>b.block_id!==btn.dataset.removeCbid);refreshCircBlocosListDom(s);
  });
  document.querySelectorAll('#gcwoPCircBlocosList [data-add-ex-cbid]').forEach(btn=>btn.onclick=()=>{
    _circTargetBlock=btn.dataset.addExCbid;refreshCatalogoCircuito(s);document.getElementById('gcwoCircSearch').focus();
  });
  document.querySelectorAll('#gcwoPCircBlocosList [data-bid]').forEach(card=>{
    const b=s.blocks.find(block=>block.block_id===card.dataset.bid);
    if(!b)return;
    card.querySelector('.gcwo-circ-nome').oninput=e=>{b.name=e.target.value;refreshCatalogoCircuito(s)};
    for(const [classe,key] of [['gcwo-circ-rounds','rounds'],['gcwo-circ-restrounds','rest_between_rounds_s'],['gcwo-circ-default-rest','default_rest_s']]){
      const input=card.querySelector('.'+classe);if(!input)continue;
      const sync=()=>{
        b[key]=input.value===''?null:Number(input.value);
        input.closest('.gcwo-circ-selector').querySelectorAll('[data-circ-valor]').forEach(btn=>{
          const on=input.value!==''&&Number(btn.dataset.circValor)===b[key];btn.classList.toggle('on',on);btn.setAttribute('aria-pressed',String(on));
        });
        if(key==='default_rest_s'){
          (b.exercicios||[]).forEach(ex=>ex.rest_after_s=b[key]);
          card.querySelectorAll('.gcwo-circ-ex-rest').forEach(el=>el.value=input.value);
        }
        refreshTempoTotalCircuito(s);
      };
      input.oninput=sync;
      input.closest('.gcwo-circ-selector').querySelectorAll('[data-circ-valor]').forEach(btn=>btn.onclick=()=>{input.value=btn.dataset.circValor;sync()});
    }
    wireDuracaoMMSS(card,'gcwo-circ-fixodur',sec=>{b.duration_sec=sec;refreshTempoTotalCircuito(s)});
    card.querySelectorAll('.gcwo-circ-exrow').forEach(row=>{
      const index=b.exercicios.findIndex(ex=>ex.id===row.dataset.exid),ex=b.exercicios[index];
      row.querySelector('[data-remove-exid]').onclick=()=>{b.exercicios.splice(index,1);refreshCircBlocosListDom(s)};
      row.querySelectorAll('[data-circ-move]').forEach(btn=>btn.onclick=()=>{
        const next=index+Number(btn.dataset.circMove);if(next<0||next>=b.exercicios.length)return;
        [b.exercicios[index],b.exercicios[next]]=[b.exercicios[next],b.exercicios[index]];refreshCircBlocosListDom(s);
      });
      row.querySelectorAll('[data-circ-measure]').forEach(btn=>btn.onclick=()=>{ex.measure=btn.dataset.circMeasure;refreshCircBlocosListDom(s)});
      row.querySelector('.gcwo-circ-ex-value').oninput=e=>{ex.value=e.target.value===''?null:Number(e.target.value);refreshTempoTotalCircuito(s)};
      row.querySelector('.gcwo-circ-ex-rest').oninput=e=>{ex.rest_after_s=e.target.value===''?null:Number(e.target.value);refreshTempoTotalCircuito(s)};
      row.ondragstart=e=>e.dataTransfer.setData('text/plain',JSON.stringify({block:b.block_id,id:ex.id}));
      row.ondragover=e=>e.preventDefault();
      row.ondrop=e=>{
        e.preventDefault();let source;try{source=JSON.parse(e.dataTransfer.getData('text/plain'))}catch{return}
        if(source.block!==b.block_id)return;
        const from=b.exercicios.findIndex(item=>item.id===source.id);if(from<0||from===index)return;
        const [item]=b.exercicios.splice(from,1);b.exercicios.splice(index,0,item);refreshCircBlocosListDom(s);
      };
    });
  });
}
function guardarModeloCircuito(s) {
  const b=alvoCatalogoCircuito(s);
  if(!b?.exercicios.length){showPanelErro('Adicione exercícios antes de guardar o modelo.');return}
  if(erroDoseCircuito(s)){showPanelErro(erroDoseCircuito(s));return}
  const id=uuid(),nome=b.name.trim()||'Circuito personalizado',doses={};
  b.exercicios.forEach(ex=>doses[ex.exercise_id]={measure:ex.measure,value:ex.value,rest_after_s:ex.rest_after_s});
  modelosEditados.set(id,{id,nome,ids:b.exercicios.map(ex=>ex.exercise_id),doses,rounds:b.rounds,rest_between_rounds_s:b.rest_between_rounds_s});
  document.getElementById('gcwoCircModelStatus').textContent='Modelo disponível durante esta sessão. Guarde o plano para conservar a prescrição do doente.';
}
function erroDoseCircuito(s) {
  const numero=(n,min)=>Number.isInteger(n)&&n>=min;
  for(const b of s.blocks||[]){
    if(Array.isArray(b.intervals))continue;
    if(b.tipo==='fixed'){if(!numero(b.duration_sec,1))return 'Defina a duração do bloco.';continue}
    if(!numero(b.rounds,1)||!numero(b.rest_between_rounds_s,0))return 'Defina voltas e descanso entre voltas (0 para sem descanso).';
    if(!b.exercicios?.length)return 'Adicione pelo menos um exercício a cada circuito.';
    for(const ex of b.exercicios)if(!ex.exercise_id||!['time','reps'].includes(ex.measure)||!numero(ex.value,1)||!numero(ex.rest_after_s,0))return 'Defina os segundos ou repetições e o descanso de '+(ex.name||'cada exercício')+'.';
  }
  return '';
}
function previewCircuito(s) {
  const erro=erroDoseCircuito(s);if(erro){showPanelErro(erro);return}
  const sequence=flattenBlocosCircuitoParaGravar(s.blocks).flatMap(b=>b.intervals);
  if(!sequence.length)return;
  const dialog=document.createElement('dialog');dialog.className='gcwo-circuit-preview';
  dialog.innerHTML='<h3>Pré-visualização do doente</h3><div data-preview-step></div><p data-clock role="status"></p><button type="button" class="gcBtnGhost" data-close>Fechar</button> <button type="button" class="gcBtnPrimary" data-next>Começar</button>';
  document.body.append(dialog);let index=0,timer;
  const button=dialog.querySelector('[data-next]'),step=dialog.querySelector('[data-preview-step]'),clock=dialog.querySelector('[data-clock]');
  const close=()=>{clearInterval(timer);dialog.remove()};
  dialog.querySelector('[data-close]').onclick=close;dialog.oncancel=close;
  function show(){
    clearInterval(timer);clock.textContent='';button.disabled=false;
    const interval=sequence[index];
    if(!interval){step.textContent='Circuito concluído';button.textContent='Fechar';button.onclick=close;return}
    step.innerHTML=`<p>${interval.round_index?'Volta '+interval.round_index+' de '+interval.round_total:''}</p>${interval.photo_url?`<img src="${escAttr(interval.photo_url)}" alt="">`:''}<h4>${interval.type==='descanso'?'Descanso · ':''}${escHtml(interval.label||'Bloco')}</h4>`;
    button.textContent=interval.type==='descanso'?'Iniciar descanso':'Começar';
    const next=()=>{index++;show()};
    button.onclick=()=>{
      if(interval.prescribed_measure==='reps'){button.textContent='Concluir repetições';button.onclick=next;return}
      let remaining=interval.duration_sec;clock.textContent=remaining+' s';button.disabled=true;
      timer=setInterval(()=>{clock.textContent=--remaining+' s';if(remaining<=0){clearInterval(timer);button.disabled=false;button.textContent='Continuar';button.onclick=next}},1000);
    };
  }
  show();dialog.showModal();
}
function wirePanelCircuito(s) {
  const refresh=()=>{_panelCatalogPage=0;refreshCatalogoCircuito(s)};
  wireFavoritosCatalogo(refresh);
  document.querySelectorAll('[data-finalidade]').forEach(button => button.onclick = () => {
    _panelFinalidade = button.dataset.finalidade;
    document.querySelectorAll('[data-finalidade]').forEach(el => {
      el.classList.toggle('on', el === button);
      el.setAttribute('aria-pressed', String(el === button));
    });
    refresh();
  });
  document.getElementById('gcwoCircSearch').oninput=e=>{_panelCatalogBusca=e.target.value;refresh()};
  document.querySelectorAll('[data-circ-region]').forEach(btn=>btn.onclick=()=>{
    _panelCatalogFiltro=btn.dataset.circRegion;
    document.querySelectorAll('[data-circ-region]').forEach(el=>{el.classList.toggle('on',el===btn);el.setAttribute('aria-pressed',String(el===btn))});refresh();
  });
  document.querySelectorAll('[data-circ-equipment]').forEach(btn=>btn.onclick=()=>{
    const eq=btn.dataset.circEquipment;_panelEquipFiltro.has(eq)?_panelEquipFiltro.delete(eq):_panelEquipFiltro.add(eq);
    btn.classList.toggle('on',_panelEquipFiltro.has(eq));btn.setAttribute('aria-pressed',String(_panelEquipFiltro.has(eq)));refresh();
  });
  document.getElementById('gcwoCircCatalogGrid').onclick=e=>{
    const page=e.target.closest('[data-circ-page]');
    if(page&&!page.disabled){_panelCatalogPage=Number(page.dataset.circPage);refreshCatalogoCircuito(s);return}
    const button=e.target.closest('[data-circ-add]');if(!button)return;
    const b=alvoCatalogoCircuito(s);if(!b){showPanelErro('Adicione um bloco de voltas.');return}
    const cat=_state.exercisesCatalog.find(ex=>ex.id===button.dataset.circAdd);if(!cat)return;
    const i=b.exercicios.findIndex(ex=>ex.exercise_id===cat.id);
    if(i>=0)b.exercicios.splice(i,1);
    else b.exercicios.push({...novoExercicioCircuito(),exercise_id:cat.id,name:cat.name,measure:'time',value:30,rest_after_s:b.default_rest_s??20});
    refreshCircBlocosListDom(s);
  };
  document.querySelectorAll('[data-circ-model]').forEach(btn=>btn.onclick=()=>editarModeloCircuito(modeloCircuito(btn.dataset.circModel)));
  document.getElementById('gcwoCircNovo').onclick=()=>editarModeloCircuito();
  document.getElementById('gcwoCircGuardarModelo').onclick=()=>guardarModeloCircuito(s);
  document.getElementById('gcwoCircPreview').onclick=()=>previewCircuito(s);
  document.getElementById('gcwoPAddBlocoVoltas').onclick=()=>{const b=novoBlocoCircuitoVoltas();s.blocks.push(b);_circTargetBlock=b.block_id;refreshCircBlocosListDom(s)};
  document.getElementById('gcwoPAddBlocoFixo').onclick=()=>{s.blocks.push(novoBlocoCircuitoFixo());refreshCircBlocosListDom(s)};
  wireCircBlocosList(s);refreshCatalogoCircuito(s);refreshTempoTotalCircuito(s);
}

// Converte o modelo de edição (rounds/exercícios) em `intervals` já expandido — o que
// fica gravado em wo_prescriptions.data. Nunca o inverso: rounds/exercicios nunca é
// persistido (decisão de 8 de agosto de 2026). Um descanso nunca fica sem contexto —
// carrega sempre o exercício associado (o que acabou de fazer, ou o que vem a seguir
// no caso do descanso entre voltas), para o cronómetro do doente nunca mostrar
// "Descanso" sozinho.
function flattenBlocosCircuitoParaGravar(blocks) {
  return (blocks || []).map(b => {
    if (b._originalBlock && assinaturaBlocoCircuito(b) === b._originalSignature) return structuredClone(b._originalBlock);
    if (Array.isArray(b.intervals)) return structuredClone(b);
    if (b.tipo === 'fixed') {
      return {
        block_id: b.block_id,
        name: b.name,
        intervals: [{
          type: 'mobilizacao', label: b.name, duration_sec: b.duration_sec,
          exercise_id: null, exercise_name: null, photo_url: null, video_url: null, tecnica_notas: null, tecnica_info: null,
          exercise_index: null, exercise_total: null, round_index: null, round_total: null,
        }],
      };
    }
    const intervals = [];
    const R = b.rounds || 1;
    const exs = b.exercicios || [];
    for (let r = 1; r <= R; r++) {
      exs.forEach((ex, ei) => {
        const catEx = _state.exercisesCatalog.find(c => c.id === ex.exercise_id);
        const { segundos } = duracaoTrabalhoExercicioCircuito(ex);
        intervals.push({
          type: 'trabalho', label: ex.measure === 'reps' ? `${ex.name} · ${ex.value} repetições` : ex.name, duration_sec: Math.round(segundos),
          ...(ex.measure === 'reps' ? { prescribed_measure: 'reps', prescribed_value: ex.value } : {}),
          exercise_id: ex.exercise_id, exercise_name: ex.name,
          photo_url: catEx?.photo_url || null, video_url: catEx?.video_url || null, tecnica_notas: catEx?.tecnica_notas || null, tecnica_info: catEx?.tecnica_info || null,
          exercise_index: ei + 1, exercise_total: exs.length, round_index: r, round_total: R,
        });
        if (ex.rest_after_s) {
          intervals.push({
            type: 'descanso', label: ex.name, duration_sec: ex.rest_after_s,
            exercise_id: ex.exercise_id, exercise_name: ex.name,
            photo_url: catEx?.photo_url || null, video_url: catEx?.video_url || null, tecnica_notas: catEx?.tecnica_notas || null, tecnica_info: catEx?.tecnica_info || null,
            exercise_index: ei + 1, exercise_total: exs.length, round_index: r, round_total: R,
          });
        }
      });
      if (r < R && b.rest_between_rounds_s) {
        const proximo = exs[0] || null;
        const catProx = proximo ? _state.exercisesCatalog.find(c => c.id === proximo.exercise_id) : null;
        intervals.push({
          type: 'descanso', label: proximo ? proximo.name : b.name, duration_sec: b.rest_between_rounds_s,
          exercise_id: proximo ? proximo.exercise_id : null, exercise_name: proximo ? proximo.name : null,
          photo_url: catProx?.photo_url || null, video_url: catProx?.video_url || null, tecnica_notas: catProx?.tecnica_notas || null, tecnica_info: catProx?.tecnica_info || null,
          exercise_index: proximo ? 1 : null, exercise_total: exs.length || null, round_index: r + 1, round_total: R,
        });
      }
    }
    return { block_id: b.block_id, name: b.name, intervals };
  });
}

function showPanelErro(msg) {
  const el = document.getElementById('gcwoPErro');
  if (el) el.textContent = msg;
}

async function guardarTreinoEPlano() {
  if(_savingPrescription||_embeddedCare?.saving||!_panelDraft)return;
  if(_criarTreino?.editar)return ctGuardarPlano();
  handleGuardarSessao();
  if(_panelDraft)return;
  await handleGerar();
}
function handleGuardarSessao() {
  const s = _panelDraft;
  if(!s)return;
  showPanelErro('');

  if(s.strength_blocks){const error=erroForca(s.strength_blocks);if(error){showPanelErro(error);return;}Object.assign(s,sessaoForcaGuardada(s));}
  if (!_embeddedCare && !s.local) { showPanelErro('Falta escolher o local desta sessão.'); return; }
  if (s.kind === 'list' && !s.items.length) { showPanelErro('Adiciona pelo menos um exercício.'); return; }
  if (s.kind === 'walk' && !sessaoTemConteudo(s)) { showPanelErro('Adiciona pelo menos uma caminhada ou lanços de escadas.'); return; }
  if ((s.kind === 'card' || s.kind === 'circuit') && !s.blocks.length) { showPanelErro('Adiciona pelo menos um bloco.'); return; }

  if (s.kind === 'circuit') { const erro=erroDoseCircuito(s); if(erro){showPanelErro(erro);return} }

  if (s.kind === 'list') { const pendentes = s.items.filter(it=>!doseCatalogoDefinida(it)); if (pendentes.length) { showPanelErro(pendentes.map(it => {
    const dose=doseComDescansoAplicavel(it);
    const falta=[];
    const descansoValido=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0;
    if(!descansoValido(dose.rest_set))falta.push('descanso entre séries');
    if(!descansoValido(dose.rest_next))falta.push('descanso entre exercícios');
    if(!validarDoseCatalogo({...dose,rest_set:0,rest_next:0}))falta.push('repetições ou segundos em cada série');
    return it.name+' — '+falta.join(' e ');
  }).join('; ')); return; } s.items = s.items.map(it => { const dose = { ...doseComDescansoAplicavel(it) }; delete dose._dosePorDefinir; return dose; }); }

  if (_panelDestino) {
    const destino = _panelDestino;
    _panelDraft = null; _panelIsNovo = false; _panelDestino = null;
    destino.onGuardar(s);
    return;
  }
  if (_panelIsNovo) {
    _state.sessions.push(s);
  } else {
    const idx = _state.sessions.findIndex(x => x.session_id === s.session_id);
    if (idx >= 0) _state.sessions[idx] = s;
  }

  fecharPanel();
  updateGerarButtonState();
}

/* ── "Gerar prescrição e link" — só activo com pelo menos uma sessão com exercícios ── */
function hasSessionComExercicios() {
  // Um plano novo precisa de conteúdo. Um plano já existente pode ser gravado
  // sem sessões para permitir retirar toda a programação sem apagar o histórico.
  return Boolean(_state.activePrescriptionId) || _state.sessions.some(sessaoTemConteudo);
}
// Texto do botão único de gravar — diz a verdade sobre o que vai acontecer em vez de
// dizer sempre "Gerar…": para um doente com plano activo já carregado neste ecrã
// (activePrescriptionId != null), gravar actualiza esse registo e mantém o link que o
// doente já tem; só cria prescrição+link novos quando não há nenhum plano activo. Não
// muda o comportamento (já era assim), só o rótulo (9 ago 2026).
function labelBotaoGerar() {
  if (_embeddedCare) return 'Guardar plano';
  if (_returnToAcompanhamento) return 'Guardar e voltar ao acompanhamento';
  return _state.activePrescriptionId ? 'Atualizar plano' : 'Gerar prescrição e link';
}
function updateGerarButtonState() {
  _embeddedCare?.onChange?.(haSessoesPorGravar() || step2EmEdicao());
  const btn = document.getElementById('gcwoGerar');
  if (!btn) return;
  const ok = hasSessionComExercicios();
  btn.disabled = !ok;
  btn.textContent = labelBotaoGerar();
  const status=document.getElementById('gcwoPlanSaveState');if(status)status.textContent=haSessoesPorGravar()?'Alterações por guardar':'Todas as alterações guardadas';
  btn.title = ok ? '' : 'Adiciona pelo menos uma sessão com conteúdo para criar o plano.';
  // Usa style.display em vez do atributo "hidden" de propósito — já tivemos um bug em
  // que um CSS com a mesma especificidade do que [hidden] anulava o "hidden" (9 ago
  // 2026, menu ⋮). style.display inline ganha sempre, sem essa armadilha.
  const aviso = document.getElementById('gcwoPorGravarAviso');
  if (aviso) aviso.style.display = haSessoesPorGravar() ? '' : 'none';
}

/* ── Fim do plano às 23:59:59 em Europe/Lisbon — independente do fuso do browser ── */
function lisbonOffsetMinutesAt(utcDate) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Lisbon', hour12: false,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(utcDate).reduce((acc, p) => { acc[p.type] = p.value; return acc; }, {});
  const asUTC = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  return Math.round((asUTC - utcDate.getTime()) / 60000);
}
function hojeEmLisboa() {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon', year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(new Date()).reduce((acc, p) => { acc[p.type] = p.value; return acc; }, {});
  return { year: +parts.year, month: +parts.month, day: +parts.day };
}
// expires_at real = endDate às 23:59:59 em Europe/Lisbon (Fase A, 9 ago 2026) — já não
// se deriva de "N semanas a partir de hoje": startDate/endDate são datas reais e não
// mudam consoante o dia em que o Morais grava, por isso substitui computeExpiresAt(weeks).
function expiresAtDeIso(iso) {
  const d = dataDeIso(iso);
  const y = d.getUTCFullYear(), m = d.getUTCMonth() + 1, dd = d.getUTCDate();
  const offsetMin = lisbonOffsetMinutesAt(new Date(Date.UTC(y, m - 1, dd, 12, 0, 0))); // meio-dia UTC só para apurar o offset desse dia (evita bordas de DST à meia-noite)
  return new Date(Date.UTC(y, m - 1, dd, 23, 59, 59) - offsetMin * 60000);
}
function fmtDataPtLisboa(date) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon', year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(date).reduce((acc, p) => { acc[p.type] = p.value; return acc; }, {});
  return `${+parts.day} de ${MESES_PT[+parts.month - 1]} de ${parts.year}`;
}

/* ================================================================
   Gravação — monta o snapshot e grava em wo_prescriptions
   ================================================================ */
// Forma da Fase A (9 ago 2026): startDate/endDate/dataRevisao/duracaoSessaoPadrao/
// diasPorSemanaHabitual/restricoes/sessions (session_id/date/order/kind/modality/local/
// momento + contentor próprio do kind — já não há week/day). Circuito grava sempre
// `intervals` já expandido — o `rounds`/`exercicios` é só o modelo do ecrã de edição,
// nunca o que fica na base de dados (decisão de 8 de agosto de 2026).
function sessaoParaGravar(s) {
  return conteudoParaDoente(sessaoParaGravarBase(s));
}
function sessaoParaGravarBase(s) {
  const base = {
    session_id: s.session_id,
    date: s.date,
    order: s.order,
    kind: s.kind,
    modality: s.modality,
    local: s.local,
    momento: s.momento || null,
    notes: (s.notes || '').trim() || null,
    execution_mode: s.kind === 'list' ? modoExecucaoGinasio(s) : null,
    ...(s.training_block ? { training_block: s.training_block } : {}),
    ...(['A','B'].includes(s.pubalgia_circuit) ? { pubalgia_circuit: s.pubalgia_circuit } : {}),
    ...(s.training_focus ? { training_focus: s.training_focus } : {}),
    ...(s.training_program ? { training_program: s.training_program } : {}),
    ...(Array.isArray(s.recommendations) ? { recommendations_scope: s.recommendations_scope || null, recommendations: s.recommendations, recommendations_image: s.recommendations_image || null, recommendations_image_alt: s.recommendations_image_alt || null } : {}),
  };
  if(s.strength_blocks){const compiled=sessaoForcaGuardada(s);return {...base,kind:compiled.kind,modality:compiled.modality,execution_mode:'guided',strength_version:1,strength_blocks:compiled.strength_blocks,blocks:compiled.blocks};}
  if (s.kind === 'walk') return { ...base, walks: s.walks, stairs_flights: s.stairs_flights };
  if (s.kind === 'circuit') return { ...base, ...(s.strength_version ? { strength_version: s.strength_version } : {}), circuit_availability_override: s.circuit_availability_override || null, circuit_config: s.circuit_config || null, circuit_time_limit_min: s._limiteMin ?? s.circuit_time_limit_min ?? null, blocks: flattenBlocosCircuitoParaGravar(s.blocks) };
  if (s.kind === 'card' && s.modality === 'Natação') {
    return { ...base, blocks: s.blocks, pool_length_m: s.pool_length_m ?? 25, stroke: s.stroke ?? 'crol' };
  }
  if (s.kind === 'card') return { ...base, blocks: s.blocks };
  return { ...base, items: s.items };
}
// Fotografia das zonas em vigor no momento de gravar (spec-zonas-treino.md) — zero
// alteração a wo_prescriptions: `data` já é jsonb, isto é só mais uma chave nova. Planos
// antigos não a têm e continuam a abrir sem ela (ver leitura em renderStep3/histórico,
// que trata zone_snapshots como opcional). Guarda o perfil como estava no momento da
// gravação, não só a zona usada num bloco — se a fórmula ou os intervalos mudarem
// depois, este plano continua interpretável tal como foi prescrito. Percorre todas as
// modalidades/métricas activas do doente (Fase 2: corrida + ciclismo em simultâneo),
// não só as de corrida.
function buildZoneSnapshots() {
  const perfis = _state.zonaPerfis;
  if (!perfis) return [];
  return Object.values(perfis)
    .flatMap(porModalidade => Object.values(porModalidade || {}))
    .filter(Boolean)
    .map(perfil => ({
      profile_id: perfil.id,
      modality: perfil.modality,
      metric: perfil.metric,
      unit: perfil.unit,
      method: perfil.method,
      ftp_w: perfil.ftp_w ?? null,
      ranges: (perfil.wo_zone_ranges || [])
        .slice()
        .sort((a, b) => a.zone_order - b.zone_order)
        .map(r => ({
          zone_key: r.zone_key,
          zone_order: r.zone_order,
          lower_value: r.lower_value,
          upper_value: r.upper_value,
        })),
    }));
}

function buildFinalData() {
  return {
    startDate: _state.startDate,
    endDate: _state.endDate,
    linkExpiryMode: _state.linkExpiryMode,
    linkExpiryDate: _state.linkExpiryMode === 'selected_date' ? _state.linkExpiryDate : null,
    dataRevisao: _state.dataRevisao,
    duracaoSessaoPadrao: _state.duracaoSessaoPadrao,
    diasPorSemanaHabitual: _state.diasPorSemanaHabitual,
    ...(_state.disponibilidadeTreino ? { disponibilidadeTreino: normalizarDisponibilidade(_state.disponibilidadeTreino) } : {}),
    restricoes: restricoesAtuais(),
    sessions: _state.sessions.map(sessaoParaGravar),
    ...(_state.archivedPeriodSessions?.length ? { archived_period_sessions: _state.archivedPeriodSessions.map(sessaoParaGravar) } : {}),
    zone_snapshots: buildZoneSnapshots(),
  };
}

// Chave de "slot" para casar sessões novas com as já existentes na prescrição activa —
// só entra em jogo quando o ecrã NÃO carregou o plano activo para edição directa (ver
// carregarPlanoActivoSeExistir(), 9 ago 2026: doente novo, ou o plano activo mudou de id
// a meio da edição). Nesse cenário date+order é a única correspondência disponível —
// fiável quando há uma sessão por dia, mas pode falhar se um dia tiver várias sessões
// numa ordem diferente da versão anterior. Nesse caso a sessão fica tratada como nova
// (session_id próprio).
function chaveSessao(s) {
  return `${s.date}|${s.order}`;
}

// Fusão "às cegas" (secção 5 do briefing) — só usada quando o ecrã não carregou o plano
// activo (ver editandoPlanoCarregado em handleGerar): preserva session_id das sessões que
// correspondem a um slot já existente (para os registos do doente continuarem ligados
// à sessão certa) e nunca apaga em silêncio uma sessão antiga que não voltou a aparecer
// nesta gravação. Quando o plano activo FOI carregado para edição, esta função deixa de
// ser chamada — o ecrã já mostra tudo, por isso apagar no calendário deve mesmo apagar.
function mesclarSessoes(existentes, novas) {
  const porChave = new Map();
  (existentes || []).forEach(s => porChave.set(chaveSessao(s), s));

  const chavesUsadas = new Set();
  const resultado = novas.map(nova => {
    const chave = chaveSessao(nova);
    const existente = porChave.get(chave);
    chavesUsadas.add(chave);
    return existente ? { ...nova, session_id: existente.session_id } : nova;
  });

  (existentes || []).forEach(s => {
    if (!chavesUsadas.has(chaveSessao(s))) resultado.push(s);
  });

  return resultado;
}

function validarPrescricao() {
  if (!_state.clinicId) return 'Falta selecionar a clínica.';
  if (!_state.patient) return 'Falta selecionar o doente.';
  if (!_state.startDate || !_state.endDate) return 'Falta escolher as datas do plano.';
  if (_state.endDate < _state.startDate) return 'A data de fim não pode ser antes da data de início.';
  if (!_state.sessions.length && !_state.activePrescriptionId) return 'Adiciona pelo menos uma sessão.';
  if (sessoesForaDoPeriodo(_state.sessions, _state.startDate, _state.endDate).length) return 'Existem sessões fora do período do plano.';
  if (_state.linkExpiryMode === 'selected_date' && !_state.linkExpiryDate) return 'Falta escolher a validade do link.';
  if (!_state.linkExpiryDate || !/^\d{4}-\d{2}-\d{2}$/.test(_state.linkExpiryDate)) return 'Escolha a data de validade do link.';
  if (!_embeddedCare && _state.sessions.some(s => !s.local)) return 'Há uma sessão sem local escolhido.';
  return null;
}

async function handleGerar(opcoes = {}) {
  if (_embeddedCare?.saving || _savingPrescription || _renewingAccess) return;
  const btn = opcoes.button || document.getElementById('gcwoGerar');
  const erroEl = opcoes.error || document.getElementById('gcwoGerarErro');
  erroEl.textContent = '';

  // Também corrige inconsistências antigas, após confirmação do médico.
  if (_state.startDate && _state.endDate && _state.startDate <= _state.endDate &&
      sessoesForaDoPeriodo(_state.sessions, _state.startDate, _state.endDate).length &&
      !confirmarPeriodoPlano(_state.startDate, _state.endDate)) return;
  const problema = validarPrescricao();
  if (problema) { erroEl.textContent = problema; return; }

  if (_state.activePrescriptionId && !_state.sessions.length) {
    const confirmou = window.confirm(
      'Guardar o plano sem sessões?\n\nO doente deixará de ter exercícios programados. O acompanhamento e o histórico mantêm-se.'
    );
    if (!confirmou) return;
  }

  _savingPrescription = true;
  btn.disabled = true;
  btn.textContent = opcoes.manterFase ? 'A disponibilizar…' : 'A gravar…';
  if (_embeddedCare) { _embeddedCare.saving = true; document.getElementById('gcwoPrescricaoRoot').inert = true; }

  // Guarda todos os tokens que passem a ser conhecidos durante a gravação (o candidato
  // novo e, se existir, o da prescrição activa encontrada) para o catch conseguir sempre
  // escrubá-los da mensagem de erro — nunca aparecem em logs.
  const tokensAEscrubar = [];
  try {
    const tokenCandidato = uuid(); // aleatório (crypto.randomUUID), não sequencial
    tokensAEscrubar.push(tokenCandidato);

    // Edição de plano activo (secção 5 do briefing): havendo já uma prescrição activa
    // (não revogada, mesmo com o link expirado), actualiza a linha em vez de criar
    // outra — o link que o doente já tem continua a funcionar. Só cria linha nova quando
    // não há nenhuma activa, ou depois de o Morais revogar a anterior explicitamente.
    const { data: activaExistente, error: erroActiva } = await scopeCarePrescription(window.sb
      .from('wo_prescriptions')
      .select('id, token, data, expires_at, content_version'))
      .eq('patient_id', _state.patient.id)
      .eq('clinic_id', _state.clinicId)
      .eq('status', 'active')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (erroActiva) throw new Error(`Falha ao verificar prescrição activa: ${erroActiva.message || erroActiva}`);
    if (_state.activePrescriptionId && activaExistente?.id !== _state.activePrescriptionId) throw new Error('O plano foi terminado ou substituído. Reabra a ficha antes de guardar.');

    if (_state.activePrescriptionId && _state.activePrescriptionVersion != null &&
        activaExistente.content_version !== _state.activePrescriptionVersion) {
      throw new Error('O plano mudou entretanto. Reabra a ficha para rever o calendário antes de guardar.');
    }
    const novaData = buildFinalData();
    const ultimoTreino = ultimoDiaPrescrito();
    const dataValidade = _state.linkExpiryDate;
    const expiresAtNovo = expiresAtDeIso(dataValidade);
    let token, linkExpiresAt, savedPrescription;

    if (activaExistente) {
      tokensAEscrubar.push(activaExistente.token);

      // Se este ecrã carregou este MESMO plano activo para edição directa (9 ago 2026),
      // o que está em _state.sessions já É a lista completa e verdadeira — incluindo o
      // que o Morais tenha apagado no calendário. Gravar sobrepõe tal e qual, sem fundir
      // por chave data+ordem: essa fusão só existe para proteger o caso em que o
      // ecrã NUNCA mostrou o que já lá estava, o que deixou de acontecer aqui.
      const editandoPlanoCarregado = _state.activePrescriptionId === activaExistente.id;

      const sessoesFinais = editandoPlanoCarregado
        ? novaData.sessions
        : mesclarSessoes(activaExistente.data?.sessions, novaData.sessions);
      const expiresAtExistente = new Date(activaExistente.expires_at);
      const expiresAtFinal = editandoPlanoCarregado
        ? expiresAtNovo
        : (expiresAtNovo > expiresAtExistente ? expiresAtNovo : expiresAtExistente);
      // Fora do caso "plano carregado": o ecrã nunca viu os campos reais deste plano
      // (startDate/dataRevisao/etc.), por isso preserva os que já lá estavam em vez de
      // gravar por cima os valores por omissão de um "plano novo" que nunca foi este.
      const dataFinal = editandoPlanoCarregado
        ? novaData
        : {
            ...novaData,
            startDate: activaExistente.data?.startDate || novaData.startDate,
            dataRevisao: activaExistente.data?.dataRevisao ?? novaData.dataRevisao,
            duracaoSessaoPadrao: activaExistente.data?.duracaoSessaoPadrao ?? novaData.duracaoSessaoPadrao,
            diasPorSemanaHabitual: activaExistente.data?.diasPorSemanaHabitual ?? novaData.diasPorSemanaHabitual,
            ...(activaExistente.data?.disponibilidadeTreino ? { disponibilidadeTreino: activaExistente.data.disponibilidadeTreino } : {}),
            sessions: sessoesFinais,
          };

      if (sessoesForaDoPeriodo(dataFinal.sessions, dataFinal.startDate, dataFinal.endDate).length) throw new Error('Existem sessões fora do período após combinar os planos. Reabra a prescrição ativa e reveja as datas antes de guardar.');
      if (!editandoPlanoCarregado && activaExistente.data?.archived_period_sessions?.length) {
        dataFinal.archived_period_sessions = guardarSessoesRetiradasPorPeriodo(activaExistente.data.archived_period_sessions, dataFinal.archived_period_sessions || []);
      }
      const updateQuery = window.sb.from('wo_prescriptions')
        .update({
          clinic_id: _state.clinicId,
          created_by: G.sessionUser.id,
          expires_at: expiresAtFinal.toISOString(),
          data: dataFinal,
        })
        .eq('id', activaExistente.id).eq('patient_id', _state.patient.id).eq('clinic_id', _state.clinicId).eq('status', 'active').eq('content_version', activaExistente.content_version);
      const { data: savedRow, error } = await updateQuery.select('id,portal_link_id,status,data,expires_at,content_version').maybeSingle();
      if (!error && !savedRow) throw new Error('O plano mudou entretanto. Reabra a ficha antes de guardar.');
      savedPrescription = savedRow;
      if (error) throw new Error(`Falha ao actualizar prescrição: ${error.message || error}`);

      token = activaExistente.token;
      linkExpiresAt = expiresAtFinal;
    } else {
      token = tokenCandidato;
      const insertQuery = window.sb.from('wo_prescriptions').insert({
        token,
        portal_link_id: _embeddedCare?.portalLinkId||null,
        patient_id: _state.patient.id,
        clinic_id: _state.clinicId,
        created_by: G.sessionUser.id,
        expires_at: expiresAtNovo.toISOString(),
        data: novaData,
      });
      const { data: savedRow, error } = await insertQuery.select('id,portal_link_id,status,data,expires_at,content_version').single();
      if (!error && !savedRow) throw new Error('Não foi possível confirmar a gravação do plano.');
      savedPrescription = savedRow;
      if (error) throw new Error(`Falha ao gravar prescrição: ${error.message || error}`);
      linkExpiresAt = expiresAtNovo;
    }

    _state.savedLink = TREINO_BASE_URL + token;
    _state.savedExpiresAt = linkExpiresAt;
    _state.activePrescriptionId = savedPrescription.id;
    _state.activePrescriptionVersion = savedPrescription.content_version;
    _state.savedFingerprint = JSON.stringify(buildFinalData());
    _state.__ultimoSnapshotGravado = JSON.stringify(_state.sessions);
    if (_embeddedCare) {
      _state.savedLink = null;
      _state.activePrescriptionId = savedPrescription.id;
      _state.sessions = structuredClone(savedPrescription.data.sessions || []);
      _state.archivedPeriodSessions = structuredClone(savedPrescription.data.archived_period_sessions || []);
      _state.disponibilidadeTreino = normalizarDisponibilidade(savedPrescription.data.disponibilidadeTreino);
      _state.__ultimoSnapshotGravado = JSON.stringify(_state.sessions);
      _embeddedCare.savedFingerprint = JSON.stringify(buildFinalData());
      if (!opcoes.manterFase) renderStep2();
      _embeddedCare.onChange?.(false);
      let confirmado = false;
      try {
        confirmado = await _embeddedCare.onSaved?.({
          incluirPatologia: !!opcoes.manterFase, prescricaoGuardada: savedPrescription,
        }) === true;
      } catch (error) { console.error('[prescricao] atualização do resumo:', error); }
      if (opcoes.manterFase) {
        opcoes.manterFase.coifaInclusaoConfirmada = confirmado;
        opcoes.manterFase.coifaPlanoGuardado = true;
      }
      return true;
    }
    // Quando a prescrição nasceu no acompanhamento digital, o endereço que se
    // envia ao doente é a ligação geral. O token próprio do motor de treino fica
    // interno e regressamos ao menu, que recarrega o estado acabado de gravar.
    if (_returnToAcompanhamento && typeof window.__gc_openAcompanhamentoPanel === 'function') {
      window.__gc_openAcompanhamentoPanel(_returnToAcompanhamento.patientId, _returnToAcompanhamento.clinicId);
      return;
    }
    renderStep3();
  } catch (err) {
    // Nenhum token aparece em logs nem em mensagens de erro — mesmo na (muitíssimo improvável)
    // colisão do índice único de token, a mensagem do Postgres viria com o valor lá dentro.
    let safeMsg = err?.message || String(err);
    tokensAEscrubar.forEach((t) => { safeMsg = safeMsg.split(t).join('«token»'); });
    console.error('[prescricao] erro a gravar prescrição:', safeMsg);
    erroEl.textContent = 'Erro ao gravar: ' + safeMsg;
    btn.disabled = false;
    btn.textContent = opcoes.manterFase ? 'Disponibilizar ao doente' : labelBotaoGerar();
  } finally {
    _savingPrescription = false;
    if (_embeddedCare) { _embeddedCare.saving = false; document.getElementById('gcwoPrescricaoRoot').inert = false; }
  }
}

/* ================================================================
   PASSO 3 — link gerado
   ================================================================ */
function renderStep3() {
  const root = document.getElementById('gcwoPrescricaoRoot');
  if (!root) return;

  const validadeTxt = _state.savedExpiresAt
    ? `Link válido até às 23:59 de ${fmtDataPtLisboa(_state.savedExpiresAt)} (Europe/Lisbon).`
    : '';

  root.innerHTML = `
    <div class="gc-page-header">
      <div><div class="gc-page-title">Prescrição de exercício</div><div class="gc-page-sub">${escHtml(_state.patient?.full_name || '')} — prescrição gravada</div></div>
      ${topActionsHtml()}
    </div>
    <div class="gcwo-card gcwo-success">
      <p>${escHtml(validadeTxt)}</p>
      <div class="gcwo-linkbox">
        <input type="text" id="gcwoLink" readonly value="${escAttr(_state.savedLink)}">
        <button type="button" id="gcwoCopiar" class="gcBtnPrimary">Copiar</button>
        <button type="button" id="gcwoWhatsapp" class="gcBtnOutline">WhatsApp</button>
      </div>
      <span id="gcwoCopiadoMsg" class="gcwo-copiado"></span>
    </div>
    <div class="gcwo-generate">
      <button type="button" id="gcwoNova" class="gcBtnOutline">Nova prescrição</button>
    </div>
  `;
  wireTopActions();

  document.getElementById('gcwoCopiar').addEventListener('click', async () => {
    const inp = document.getElementById('gcwoLink');
    try {
      await navigator.clipboard.writeText(_state.savedLink);
      const msg = document.getElementById('gcwoCopiadoMsg');
      msg.textContent = 'Copiado ✓';
      setTimeout(() => { msg.textContent = ''; }, 2000);
    } catch (err) {
      console.error('[prescricao] falha a copiar link.'); // nunca regista o link (contém o token)
      inp.select();
    }
  });

  // Mensagem neutra — sem nome, diagnóstico ou restrições clínicas (o link chega ao telemóvel do doente).
  // Sem número de destino, como o resto da app (wa.me/?text=…) — abre o WhatsApp para o Morais escolher o contacto.
  document.getElementById('gcwoWhatsapp').addEventListener('click', () => {
    const msg = encodeURIComponent(`O seu plano de exercício está disponível aqui: ${_state.savedLink}`);
    const w = window.open(`https://wa.me/?text=${msg}`, '_blank');
    if (!w) prompt('O browser bloqueou a janela do WhatsApp. Copia o link e envia à mão:', _state.savedLink);
  });

  document.getElementById('gcwoNova').addEventListener('click', () => {
    initPrescricao();
  });
}

/* ================================================================
   EXERCÍCIOS POR PATOLOGIA (EX-07)
   -----------------------------------------------------------------
   Ponto de entrada a partir do cartão "Patologias/Protocolos" na
   landing do módulo. Fluxo: Região → Tipo → Protocolo → Fase →
   Exercícios → "Avançar para prescrição". 100% data-driven a partir
   de protocols_catalog/protocol_phases/protocol_phase_exercises — sem
   nomes de protocolo/fase/exercício hardcoded no JS.
   NÃO é um segundo motor de prescrição: o resultado final é sempre
   sessão(ões) no mesmo formato de _state.sessions/renderItemCard, só
   pré-preenchidas — a partir daí seguem o editor actual sem alteração.
   ================================================================= */
let _patologia = null;         // null fora do fluxo; objecto de trabalho quando activo
let _patologiaPendente = null; // selecção já confirmada, à espera de doente (ver renderStep1)
let _returnToAcompanhamento = null; // {patientId,clinicId} quando lançado a partir de acompanhamento-clinico.html — ver initPrescricao()

const TIPO_PATOLOGIA_LABELS = { cirurgico: 'Cirúrgico', conservador: 'Conservador / Não cirúrgico' };
function rotuloTipoPatologia(k) {
  return TIPO_PATOLOGIA_LABELS[k] || (k ? k.charAt(0).toUpperCase() + k.slice(1) : '');
}
function rotuloRegiaoPatologia(r) {
  return r ? r.charAt(0).toUpperCase() + r.slice(1) : '';
}

function freshPatologia() {
  return {
    regiao: null, tipo: null, protocoloId: null, faseId: null, lombalgiaBibliotecaAberta: false,
    protocolos: [], fases: [], faseExerciciosCount: {}, exercicios: [],
    dataCirurgia: '', // estado só local da UI — nunca gravado (ponto 4 do pedido)
    selecionados: new Map(), // exercise_id -> { origem:'protocolo'|'catalogo', context, is_optional, prescription_defaults, clinical_note }
    pubalgia: null, // plano A/B local, exclusivamente no acompanhamento da pubalgia
    adicionadosCatalogo: [], // exercise_ids acrescentados por "+ Adicionar exercício" (para distinguir da lista do protocolo)
    catalogAberto: false, catalogFiltro: 'todos', catalogBusca: '', catalogEquip: new Set(),
    loading: false, erro: '',
    busca: '', filtroTipo: 'todos', // pesquisa por nome e filtro Todos | Cirúrgicos | Não cirúrgicos (só UI)
    // Particularidades cirúrgicas (adenda EX-07, generalizado a qualquer protocolo) — só estado
    // local do fluxo, nunca gravado em protocol_phase_exercises/protocol_phases nem em nova
    // tabela. Chaves dinâmicas: vêm de protocols_catalog.data.modificadores do protocolo activo.
    surgicalModifiers: {},     // key -> boolean (checkbox marcado)
    surgicalModifiersText: {}, // key -> string (só para modificadores type:'text')
  };
}

// Particularidades cirúrgicas (adenda EX-07, generalizado): a lista de modificadores, os seus
// rótulos e o texto-fallback vêm de protocols_catalog.data.modificadores do protocolo activo.
// Protocolo sem modificadores definidos (ainda o caso de TSA/RSA/Capsulite) → secção não aparece.
function modificadoresDoProtocoloActual() {
  const p = _patologia.protocolos.find(x => x.id === _patologia.protocoloId);
  return eProtocoloBankart(p) ? MODIFICADORES_BANKART : (MODIFICADORES_ARTROPLASTIA[modeloProtocoloOmbro(p)] || p?.data?.modificadores || []);
}

// Cada fase pode definir o seu próprio texto em data.modificadores_cuidados[key] (jsonb, sem
// schema novo) — quando a fase actual não tiver essa chave (ou não a definir para este
// modificador em particular), cai no fallback default_text definido no protocolo. A Fase 1 da
// Sutura da coifa (já aprovada) nunca define esta chave, por isso continua a usar sempre o
// fallback — os textos que já tinha, byte a byte, sem precisar de nenhuma escrita na Fase 1.
function textoCuidadoModificadorPatologia(key) {
  const fase = _patologia.fases.find(f => f.id === _patologia.faseId);
  const overrideFase = fase?.data?.modificadores_cuidados?.[key];
  if (overrideFase) return overrideFase;
  const def = modificadoresDoProtocoloActual().find(m => m.key === key);
  return def?.default_text || '';
}

// Só entram na lista os modificadores com conteúdo real a mostrar — modificadores type:'text'
// só contam quando há texto escrito (mostrar exactamente o texto, nunca uma linha vazia);
// desmarcar uma opção fá-la desaparecer daqui de imediato (ponto 5 dos testes).
function listaCuidadosEspecificosPatologia() {
  const m = _patologia.surgicalModifiers;
  const cuidados = [];
  modificadoresDoProtocoloActual().forEach(opt => {
    if (!m[opt.key]) return;
    if (opt.type === 'text') {
      const texto = (_patologia.surgicalModifiersText[opt.key] || '').trim();
      if (texto) cuidados.push({ label: opt.label, texto });
    } else {
      cuidados.push({ label: opt.label, texto: textoCuidadoModificadorPatologia(opt.key) });
    }
  });
  return cuidados;
}

function renderModificadoresCirurgicosPatologia({ consulta = false } = {}) {
  const modificadores = modificadoresDoProtocoloActual();
  if (!modificadores.length) return '';
  const m = _patologia.surgicalModifiers;
  return `
    <div class="gcwo-field gcwo-pat-modificadores-field">
      <span class="gcwo-field-label">Particularidades cirúrgicas</span>
      <div class="gcwo-pat-modificadores-hint">${consulta
        ? 'Selecione para consultar os cuidados desta fase. As escolhas do doente são guardadas no Acompanhamento clínico.'
        : 'Selecione apenas se aplicável.'}</div>
      <div class="gcwo-pat-modificadores-lista">
        ${modificadores.map(opt => `
          <label class="gcwo-pat-modificador-item">
            <input type="checkbox" data-pat-modificador="${escAttr(opt.key)}" ${m[opt.key] ? 'checked' : ''}>
            <span>${escHtml(opt.label)}</span>
          </label>`).join('')}
      </div>
      ${modificadores.filter(opt => opt.type === 'text' && m[opt.key]).map(opt => `
      <label class="gcwo-field gcwo-field-sm gcwo-pat-restricao-texto">
        <span>Indicações/restrições específicas</span>
        <input type="text" data-pat-modificador-texto="${escAttr(opt.key)}" value="${escAttr(_patologia.surgicalModifiersText[opt.key] || '')}" placeholder="Ex.: sem rotação interna resistida até à 10ª semana">
      </label>`).join('')}
    </div>`;
}

function renderCuidadosEspecificosPatologia() {
  const cuidados = listaCuidadosEspecificosPatologia();
  if (!cuidados.length) return '';
  return `
    <div class="gcwo-pat-cuidados">
      <span class="gcwo-field-label">Cuidados específicos</span>
      <ul>${cuidados.map(c => `<li><b>${escHtml(c.label)}:</b> ${escHtml(c.texto)}</li>`).join('')}</ul>
    </div>`;
}
// Actualiza só o bloco "Cuidados específicos" a cada tecla no campo de texto da restrição do
// cirurgião — mesmo princípio dos campos numéricos do editor de dose: nunca volta a desenhar
// o ecrã todo, senão o campo de texto perdia o foco a meio de escrever.
function refreshCuidadosEspecificosPatologia() {
  const wrap = document.getElementById('gcwoPatCuidadosWrap');
  if (wrap) wrap.innerHTML = renderCuidadosEspecificosPatologia();
}

// Semanas decorridas desde a cirurgia (0 no próprio dia) — só orientação visual, nunca decide
// sozinho, o médico confirma sempre a fase (ponto 4 do pedido).
function semanasPosCirurgiaPatologia() {
  if (!_patologia.dataCirurgia) return null;
  const hoje = isoHoje();
  if (_patologia.dataCirurgia > hoje) return null; // data no futuro — não faz sentido calcular
  return Math.floor((diasEntreInclusivo(_patologia.dataCirurgia, hoje) - 1) / 7);
}

async function abrirPatologia({ biblioteca = false, protocoloInicial = null } = {}) {
  _patologia = freshPatologia();
  _patologia.biblioteca = biblioteca;
  const alvo = _patologia;
  renderPatologia();
  await carregarProtocolosCatalogo();
  if (protocoloInicial && _patologia === alvo) {
    const protocolo = alvo.protocolos.find(p => modeloProtocoloOmbro(p) === protocoloInicial);
    if (protocolo) await carregarFasesPatologia(protocolo.id);
  }
}

async function carregarProtocolosCatalogo() {
  const alvo = _patologia;
  _patologia.loading = true; _patologia.erro = ''; renderPatologiaBody();
  const { data, error } = await window.sb
    .from('protocols_catalog')
    .select('id,region,name,kind,sort_order,data')
    .eq('is_active', true)
    .order('region').order('sort_order').order('name');
  if (_patologia !== alvo) return;
  _patologia.loading = false;
  if (error) {
    console.error('[prescricao] falha a carregar protocols_catalog:', error);
    _patologia.erro = 'Não foi possível carregar os protocolos.';
  } else {
    _patologia.protocolos = data || [];
  }
  renderPatologiaBody();
}

async function carregarFasesPatologia(protocolId) {
  const alvo = _patologia;
  const mudouProtocolo = alvo.protocoloId !== protocolId;
  _patologia.protocoloId = protocolId;
  _patologia.pubalgia = null;
  if (mudouProtocolo && ombroEmSeguimento()) alvo.dataCirurgia = '';
  _patologia.coifaLado = ''; _patologia.coifaRevisoes = [];
  _patologia.coifaPlanoGuardado = false;
  _patologia.coifaMensagem = ''; _patologia.coifaErro = ''; _patologia.coifaInstrucao = '';
  _patologia.dataCirurgiaPendente = undefined; _patologia.dataCirurgiaFeedback = ''; _patologia.dataCirurgiaErro = false;
  _patologia.coifaEnvioErro = ''; _patologia.coifaCarregando = false;
  _patologia.coifaMostrarDoente = false;
  _patologia.coifaConfirmacoes = {};
  _patologia.faseId = null;
  _patologia.fases = [];
  _patologia.faseExerciciosCount = {};
  _patologia.exercicios = [];
  _patologia.selecionados = new Map();
  _patologia.adicionadosCatalogo = [];
  _patologia.surgicalModifiers = {}; _patologia.surgicalModifiersText = {}; // troca de protocolo — particularidades são só do protocolo anterior
  _patologia.loading = true; _patologia.erro = ''; renderPatologiaBody();

  const { data, error } = await window.sb
    .from('protocol_phases')
    .select('id,protocol_id,phase_order,name,anchor_kind,anchor_from,anchor_to,data')
    .eq('protocol_id', protocolId)
    .order('phase_order');
  if (_patologia !== alvo || alvo.protocoloId !== protocolId) return;
  _patologia.loading = false;
  if (error) {
    console.error('[prescricao] falha a carregar protocol_phases:', error);
    _patologia.erro = 'Não foi possível carregar as fases deste protocolo.';
  } else {
    _patologia.fases = data || [];
    carregarContagemExerciciosFasesPatologia();
  }
  alvo.coifaCarregando = !error && !!ombroEmSeguimento();
  renderPatologiaBody();
  if (alvo.coifaCarregando) {
    const carregado = await carregarRevisoesCoifa(alvo);
    if (_patologia !== alvo || alvo.protocoloId !== protocolId) return;
    alvo.coifaCarregando = false;
    if (carregado && alvo.coifaRevisoes.length) {
      const ultima = alvo.coifaRevisoes[0];
      alvo.dataCirurgia = ultima.surgery_date;
      alvo.coifaLado = ultima.operated_side;
      await recuperarRevisaoCoifa(alvo);
      return;
    }
    if (_patologia !== alvo || alvo.protocoloId !== protocolId) return;
    renderPatologiaBody();
  }
  if (!error) abrirFaseInicialPatologia(protocolId);
}

// Ao abrir um protocolo, a fase inicial fica logo seleccionada (o médico pode escolher outra
// fase nos cartões). Espera pelo catálogo, que carrega em paralelo — sem ele as sugestões do
// protocolo seriam descartadas por carregarExerciciosFasePatologia.
async function abrirFaseInicialPatologia(protocolId) {
  const alvo = _patologia;
  const fase = faseInicialPatologia();
  if (!fase) return;
  for (let i = 0; i < 100 && !_state.catalogLoaded; i++) await new Promise(r => setTimeout(r, 100));
  if (_patologia !== alvo || alvo.protocoloId !== protocolId || alvo.faseId) return; // saiu, trocou ou já escolheu fase
  carregarExerciciosFasePatologia(fase.id);
}

// Contagem de exercícios por fase para os cartões de fase (ponto 3) — uma query só,
// contada em memória (protocol_phase_exercises é uma tabela pequena, sem necessidade de RPC).
async function carregarContagemExerciciosFasesPatologia() {
  const alvo = _patologia, protocolId = alvo.protocoloId;
  const ids = _patologia.fases.map(f => f.id);
  if (!ids.length) return;
  const { data, error } = await window.sb.from('protocol_phase_exercises').select('id,phase_id').in('phase_id', ids);
  if (_patologia !== alvo || alvo.protocoloId !== protocolId) return;
  if (error) { console.error('[prescricao] falha a contar exercícios por fase:', error); return; }
  const contagem = {};
  (data || []).forEach(r => { contagem[r.phase_id] = (contagem[r.phase_id] || 0) + 1; });
  _patologia.faseExerciciosCount = contagem;
  renderPatologiaBody();
}

function faseEntorseAtual() {
  const fase = _patologia?.fases?.find(f => f.id === _patologia.faseId);
  return fase?.data?.entorse_lateral ? fase : null;
}

async function carregarExerciciosFasePatologia(faseId) {
  const alvo = _patologia;
  _patologia.faseId = faseId;
  _patologia.pubalgia = null;
  _patologia.coifaPlanoGuardado = false;
  _patologia.exercicios = [];
  _patologia.selecionados = new Map();
  _patologia.adicionadosCatalogo = [];
  _patologia.loading = true; _patologia.erro = ''; renderPatologiaBody();

  const { data, error } = await window.sb
    .from('protocol_phase_exercises')
    .select('id,exercise_id,sort_order,context,is_optional,prescription_defaults,clinical_note')
    .eq('phase_id', faseId)
    .order('sort_order', { ascending: true, nullsFirst: false });
  if (_patologia !== alvo || alvo.faseId !== faseId) return;
  _patologia.loading = false;
  if (error) {
    console.error('[prescricao] falha a carregar protocol_phase_exercises:', error);
    _patologia.erro = 'Não foi possível carregar os exercícios desta fase.';
    renderPatologiaBody();
    return;
  }
  _patologia.exercicios = data || [];
  const circuitos = circuitosPubalgia();
  if (circuitos && !_patologia.biblioteca) {
    if (_embeddedCare) inicializarPubalgia(circuitos);
    else aplicarCircuitoPubalgia('A');
  } else if (!_patologia.biblioteca && faseEntorseAtual()?.phase_order !== 3) {
    for (const row of _patologia.exercicios) {
      if (!_state.exercisesCatalog.some(ex => ex.id === row.exercise_id) ||
          regrasExercicioPatologia(row.exercise_id).length) continue;
      definirSelecaoExercicioPatologia(row.exercise_id);
    }
  }
  renderPatologiaBody();
}

function circuitosPubalgia() {
  const fase = _patologia.fases.find(f => f.id === _patologia.faseId);
  return fase?.data?.circuitos_pubalgia;
}

// O calendário do doente já usa sessões com datas ISO. O piloto não cria recorrências
// implícitas, não altera o catálogo, não cria tabelas e não modifica outros protocolos.
const PUBALGIA_SEIS = ['A','B','A','B','A','B','R'];
const PUBALGIA_TRES = [['A','R','B','R','A','R','R'],['B','R','A','R','B','R','R']];
const PUBALGIA_CIRCUITOS = ['A','B'];
function inicializarPubalgia(circuitos) {
  const inicio = _state.startDate > isoHoje() ? _state.startDate : isoHoje();
  const limite = [_state.endDate, _state.linkExpiryDate, addDiasIso(inicio,13)].filter(Boolean).sort()[0];
  const p = { ativo:'A', modo:'six', semana:0, inicio, fim:limite < inicio ? inicio : limite,
    padrao:[PUBALGIA_SEIS.slice(),PUBALGIA_SEIS.slice()], selecoes:{}, adicionados:{A:[],B:[]}, confirmado:false };
  _patologia.pubalgia = p;
  for (const letra of PUBALGIA_CIRCUITOS) {
    _patologia.selecionados = new Map();
    for (const id of circuitos[letra] || []) {
      if (_patologia.exercicios.some(row => row.exercise_id === id) &&
          _state.exercisesCatalog.some(e => e.id === id) && !regrasExercicioPatologia(id).length) {
        definirSelecaoExercicioPatologia(id);
        const info = _patologia.selecionados.get(id);
        info.prescription_defaults = structuredClone(info.prescription_defaults);
      }
    }
    p.selecoes[letra] = _patologia.selecionados;
  }
  selecionarAbaPubalgia('A');
}
function selecionarAbaPubalgia(letra) {
  const p = _patologia.pubalgia;
  if (!p || !PUBALGIA_CIRCUITOS.includes(letra)) return;
  p.ativo = letra;
  _patologia.selecionados = p.selecoes[letra];
  _patologia.adicionadosCatalogo = p.adicionados[letra];
}
function pubalgiaRascunhoPendente() {
  return !!_patologia?.pubalgia?.rascunhoAlterado && !_patologia.pubalgia.guardado;
}
function confirmarDescartarPubalgia() {
  return !pubalgiaRascunhoPendente() || window.confirm('Existem alterações por gravar nos circuitos A/B. Sair e descartar essas alterações?');
}
function invalidarPubalgia() {
  const p = _patologia.pubalgia;
  if (!p) return;
  p.confirmado = false;
  p.guardado = false;
  p.rascunhoAlterado = true;
  _patologia.coifaEnvioErro = '';
  _patologia.coifaPlanoGuardado = false;
  const botao = document.getElementById('gcwoPatAvancar');
  const problema = erroPubalgia(p, false);
  if (botao) botao.disabled = !!problema;
  const estado = document.getElementById('gcwoPatGuardarErro');
  if (estado) estado.textContent = problema || (p.modo !== 'three' ? 'A confirmação clínica será pedida ao gravar.' : '');
}
function padraoPubalgia(p) {
  return p.modo === 'three' ? PUBALGIA_TRES : p.padrao;
}
function diasPubalgia(p) {
  if (!p.inicio || !p.fim || p.fim < p.inicio ||
      diasEntreInclusivo(p.inicio,p.fim) > 370) return [];
  const segunda = segundaFeiraDeIso(p.inicio);
  const padrao = padraoPubalgia(p);
  const dias = [];
  for (let d=p.inicio; d<=p.fim; d=addDiasIso(d,1)) {
    const n = diasEntreInclusivo(segunda,d)-1;
    const letra = padrao[Math.floor(n/7)%2][n%7];
    if (PUBALGIA_CIRCUITOS.includes(letra)) dias.push({date:d,letra});
  }
  return dias;
}
function erroPubalgia(p, exigirConfirmacao = true) {
  if (!p.inicio || !p.fim || p.inicio < isoHoje() || p.inicio < _state.startDate ||
      p.fim < p.inicio || p.fim > _state.endDate ||
      (_state.linkExpiryDate && p.fim > _state.linkExpiryDate)) {
    return 'Escolha datas futuras dentro do período e da validade do link do plano. Se necessário, ajuste primeiro as definições do plano.';
  }
  if (diasEntreInclusivo(p.inicio,p.fim) > 370) return 'Escolha um período de exercício inferior a 371 dias.';
  const dias = diasPubalgia(p);
  if (!dias.length) return 'Não existem sessões agendadas neste período.';
  for (const letra of PUBALGIA_CIRCUITOS) {
    if (dias.some(d=>d.letra===letra) && !p.selecoes[letra].size) return 'Selecione pelo menos um exercício no Circuito '+letra+'.';
  }
  if (exigirConfirmacao && p.modo !== 'three' && !p.confirmado) return 'Confirme a distribuição e a adequação da carga semanal.';
  return '';
}
function mudarModoPubalgia(modo) {
  const p = _patologia.pubalgia;
  if (!p || !['six','three'].includes(modo)) return;
  p.modo = modo;
  p.padrao = [PUBALGIA_SEIS.slice(),PUBALGIA_SEIS.slice()];
  p.semana = 0;
  invalidarPubalgia();
  renderPatologiaBody();
}
function mudarDiaPubalgia(index) {
  const p = _patologia.pubalgia;
  if (!p || !Number.isInteger(index) || index<0 || index>6) return;
  if (p.modo==='three') p.padrao=PUBALGIA_TRES.map(row=>row.slice());
  p.modo='custom';
  const semana=p.padrao[p.semana];
  semana[index] = {A:'B',B:'R',R:'A'}[semana[index]];
  invalidarPubalgia();
  renderPatologiaBody();
}
function resumoPubalgia(p) {
  const dias = diasPubalgia(p);
  return PUBALGIA_CIRCUITOS.map(letra=>({letra,exercicios:p.selecoes[letra].size,sessoes:dias.filter(d=>d.letra===letra).length}));
}
function renderResumoPubalgia(p) {
  const resumo=resumoPubalgia(p);
  return '<div class="gcwo-pubalgia-resumo">'+resumo.map(r=>`<div><b class="gcwo-pubalgia-badge ${r.letra.toLowerCase()}">Circuito ${r.letra}</b><span>${r.exercicios} exercícios · ${r.sessoes} sessões no período</span></div>`).join('')+
    `<div><strong>${resumo.reduce((n,r)=>n+r.sessoes,0)} dias programados</strong><span>Um único plano e link</span></div></div>`;
}
function renderPlaneamentoPubalgia(p) {
  const padrao=padraoPubalgia(p)[p.semana];
  const rotulo = letra=>letra==='R'?'Descanso':'Circuito '+letra;
  return `<div class="gcwo-pubalgia-plan">
    <div class="gcwo-pubalgia-head"><strong>Distribuição semanal</strong><div class="gcwo-pubalgia-modos">
      <button type="button" class="gcBtn${p.modo==='six'?'Primary':'Outline'}" data-pubalgia-modo="six" aria-pressed="${p.modo==='six'}">A/B · 6 sessões</button>
      <button type="button" class="gcBtn${p.modo==='three'?'Primary':'Outline'}" data-pubalgia-modo="three" aria-pressed="${p.modo==='three'}">A/B · 3 sessões</button>
    </div></div>
    <div class="gcwo-pubalgia-datas"><label>De <input type="date" data-pubalgia-data="inicio" value="${escAttr(p.inicio)}" min="${escAttr(isoHoje())}"></label>
      <label>Até <input type="date" data-pubalgia-data="fim" value="${escAttr(p.fim)}" min="${escAttr(p.inicio)}"></label>
      <label>Semana <select data-pubalgia-semana><option value="0" ${p.semana===0?'selected':''}>Semana 1</option><option value="1" ${p.semana===1?'selected':''}>Semana 2</option></select></label></div>
    <div class="gcwo-pubalgia-dias">${padrao.map((letra,i)=>`<button type="button" class="gcwo-pubalgia-dia ${letra.toLowerCase()}" data-pubalgia-dia="${i}" aria-label="${DIAS_SEMANA[i].full}: ${rotulo(letra)}. Alterar dia."><span>${DIAS_SEMANA[i].label}</span><b>${rotulo(letra)}</b></button>`).join('')}</div>
    <p class="gcwo-muted">Clique num dia para alterar A, B ou descanso. O padrão repete-se de duas em duas semanas, dentro das datas selecionadas.</p>
    <div class="gcwo-pubalgia-abas">${PUBALGIA_CIRCUITOS.map(letra=>`<button type="button" class="gcwo-pubalgia-aba ${letra.toLowerCase()}${p.ativo===letra?' selecionada':''}" data-pubalgia="${letra}" aria-pressed="${p.ativo===letra}"><b>Circuito ${letra}</b><small>${p.selecoes[letra].size} exercícios · ${padrao.map((c,i)=>c===letra?DIAS_SEMANA[i].label:null).filter(Boolean).join(' · ')||'Sem dias nesta semana'}</small></button>`).join('')}</div>
    <p class="gcwo-muted">As seleções e doses dos dois circuitos são independentes.</p>
    <details class="gcwo-pubalgia-previa"><summary>Pré-visualizar calendário e exercícios do doente</summary>${resumoPubalgia(p).map(r=>`<h4>Circuito ${r.letra}</h4><ul>${[...p.selecoes[r.letra]].map(([id,info])=>`<li>${escHtml(_state.exercisesCatalog.find(e=>e.id===id)?.name||'Exercício')} — ${escHtml(resumoDoseNaFase({...faseDoseInicial(info),...info.doseDraft},faseDoseInicial(info)))}</li>`).join('')}</ul>`).join('')}<p>O doente vê apenas as sessões reais do dia no seu calendário.</p></details>
  </div>`;
}

function fasePubalgiaParaDoente(fase) {
  const data=fase.data||{};
  const texto='Siga o circuito indicado no calendário. Execute apenas as sessões e as doses prescritas pelo médico. As séries indicadas são o total da sessão. Respeite os repousos prescritos.';
  return {...fase,data:{...data,recomendacoes:(data.recomendacoes||[]).map(r=>r.title==='Organização'?{...r,text:texto}:r)}};
}
function aplicarCircuitoPubalgia(letra) {
  if (_patologia.pubalgia) { selecionarAbaPubalgia(letra); return; }
  const ids = circuitosPubalgia()?.[letra];
  if (!Array.isArray(ids) || _patologia.biblioteca || _patologia.loading) return;
  for (const {exercise_id: id} of _patologia.exercicios) {
    if (!ids.includes(id)) _patologia.selecionados.delete(id);
    else if (!_patologia.selecionados.has(id) && _state.exercisesCatalog.some(e => e.id === id)
      && !regrasExercicioPatologia(id).length) definirSelecaoExercicioPatologia(id);
  }
  _patologia.coifaPlanoGuardado = false;
}

function botoesPubalgia() {
  const circuitos = circuitosPubalgia();
  if (!circuitos || _patologia.biblioteca || _patologia.loading) return '';
  if (_patologia.pubalgia) return renderPlaneamentoPubalgia(_patologia.pubalgia);
  const atuais = _patologia.exercicios.filter(r => _patologia.selecionados.has(r.exercise_id));
  return `<div class="gcwo-workspace-title"><span>Escolha um circuito por sessão. A mudança substitui a seleção desta fase.</span>
    ${['A','B'].map(letra => {
      const ids = circuitos[letra] || [];
      const ativo = atuais.length === ids.length && atuais.every(r => ids.includes(r.exercise_id));
      return `<button type="button" class="${ativo?'gcBtnSuccess':'gcBtnOutline'}" data-pubalgia="${letra}" aria-pressed="${ativo}">Circuito ${letra}</button>`;
    }).join('')}</div>`;
}

function definirSelecaoExercicioPatologia(exId) {
  const row = _patologia.exercicios.find(r => r.exercise_id === exId);
  _patologia.selecionados.set(exId, row
    ? { origem: 'protocolo', context: row.context, is_optional: row.is_optional, prescription_defaults: row.prescription_defaults || {}, clinical_note: row.clinical_note }
    : { origem: 'catalogo', context: null, is_optional: false, prescription_defaults: _embeddedCare || ombroEmSeguimento() ? {} : doseInicialGenerica(_state.exercisesCatalog.find(e => e.id === exId) || {}), clinical_note: null });
  if (row?.clinical_note && faseEntorseAtual()) _patologia.selecionados.get(exId).doseInstruction = row.clinical_note;
  if (row && circuitosPubalgia()) {
    const lado = row.clinical_note?.match(/por lado|por direção|alternadas no total/)?.[0];
    if (lado) _patologia.selecionados.get(exId).doseInstruction = lado === 'alternadas no total'
      ? 'Alterne os lados. O número indicado é o total da série.'
      : 'Faça a dose indicada ' + lado + '.';
  }
}

function alternarSelecaoExercicioPatologia(exId) {
  _patologia.coifaPlanoGuardado = false;
  if (_patologia.selecionados.has(exId)) _patologia.selecionados.delete(exId);
  else if (!regrasExercicioPatologia(exId).some(regra => regra.bloqueado)) definirSelecaoExercicioPatologia(exId);
  if (_patologia.pubalgia) invalidarPubalgia();
  renderPatologiaBody();
}

function adicionarExercicioCatalogoPatologia(exId) {
  if (_patologia.selecionados.has(exId)) return;
  if (regrasExercicioPatologia(exId).some(r => r.bloqueado)) {
    window.alert('Este exercício está indisponível para esta fase ou particularidade cirúrgica.');
    return;
  }
  _patologia.coifaPlanoGuardado = false;
  definirSelecaoExercicioPatologia(exId);
  if (!_patologia.exercicios.some(row => row.exercise_id === exId) && !_patologia.adicionadosCatalogo.includes(exId)) {
    _patologia.adicionadosCatalogo.push(exId);
  }
  if (_patologia.pubalgia) invalidarPubalgia();
  renderPatologiaBody();
}
function removerAdicionadoPatologia(exId) {
  _patologia.coifaPlanoGuardado = false;
  _patologia.selecionados.delete(exId);
  _patologia.adicionadosCatalogo = _patologia.adicionadosCatalogo.filter(id => id !== exId);
  if (_patologia.pubalgia) { _patologia.pubalgia.adicionados[_patologia.pubalgia.ativo] = _patologia.adicionadosCatalogo; invalidarPubalgia(); }
  renderPatologiaBody();
}

// context='indiferente' (ou ausente) nunca força local — cai num grupo "sem local", o médico
// escolhe depois no chip do editor normal (mesma regra do EX-06). 1 sessão = 1 local: nunca
// mistura contextos diferentes na mesma sessão (ponto 7 do pedido).
function agruparSelecaoPatologiaPorLocal() {
  const grupos = new Map(); // local (string|null) -> [{ex, info}]
  _patologia.selecionados.forEach((info, exerciseId) => {
    const ex = _state.exercisesCatalog.find(e => e.id === exerciseId);
    if (!ex) return;
    const local = (info.context && info.context !== 'indiferente') ? info.context : null;
    if (!grupos.has(local)) grupos.set(local, []);
    grupos.get(local).push({ ex, info });
  });
  return grupos;
}

// Mesma forma do item que toggleExercicioNaSessao (secção "1. Escolher exercícios") já
// constrói — repetida aqui de propósito em vez de reaproveitada directamente, para não mexer
// nessa função partilhada (sem refactors grandes nesta tarefa). prescription_defaults do
// protocolo, quando presentes, sobrepõem-se aos defaults normais — só chaves de dose já
// conhecidas do editor actual, nunca inventa campos novos.
const PATOLOGIA_CHAVES_DOSE = ['sets', 'reps_min', 'reps_max', 'reps_fixed', 'load', 'incremento', 'rest_set', 'rest_next',
  'tempo_excentrico_s', 'pausa_inferior_s', 'tempo_concentrico_s', 'pausa_superior_s', 'duration_sec', 'duration_series', 'series'];
function criarItemPatologia(ex, info) {
  if (!doseProtocoloCompleta(info?.prescription_defaults)) throw new Error('Defina a dose individual antes de criar a sessão.');
  const usaTempo = exercicioUsaTempoPorDefeito(ex);
  const item = {
    exercise_id: ex.id,
    name: ex.name,
    photo_url: ex.photo_url || null,
    video_url: ex.video_url || null,
    tecnica_notas: textoParaDoente(ex.tecnica_notas) || null,
    tecnica_info: conteudoParaDoente(ex.tecnica_info || null),
    equipamento: ex.equipamento || [],
    machine_adjustment_suggestions: Array.isArray(ex.ajustes_maquina) ? ex.ajustes_maquina.map(a => a?.etiqueta).filter(Boolean) : [],
    prescription_note: null,
    categoria: ex.categoria || [],
    sets: usaTempo ? (ex.name.toLowerCase().includes('bicicleta') ? 1 : 3) : 3,
    reps_min: usaTempo ? null : 8,
    reps_max: usaTempo ? null : 12,
    reps_fixed: null,
    load: null,
    incremento: ex.incremento_default ?? null,
    rest_set: usaTempo ? 15 : 60,
    rest_next: 90,
    tempo_excentrico_s: ex.tempo_excentrico_s ?? 2,
    pausa_inferior_s: 0,
    tempo_concentrico_s: ex.tempo_concentrico_s ?? 1,
    pausa_superior_s: 0,
    duration_sec: usaTempo && ex.name.toLowerCase().includes('bicicleta') ? 600 : null,
    duration_series: usaTempo ? (ex.name.toLowerCase().includes('bicicleta') ? [{ duration_sec: 600 }] : [{ duration_sec: 30 }, { duration_sec: 30 }, { duration_sec: 30 }]) : null,
    series: usaTempo ? null : [{ reps: 12, load: null }, { reps: 12, load: null }, { reps: 12, load: null }],
  };
  const defaults = (info && info.prescription_defaults) || {};
  PATOLOGIA_CHAVES_DOSE.forEach(k => { if (defaults[k] !== undefined) item[k] = defaults[k]; });
  // A dose escolhida determina todos os blocos, sem herdar séries genéricas.
  const timed = Array.isArray(defaults.duration_series) && defaults.duration_series.length || defaults.duration_sec > 0;
  if (timed) {
    item.series = null; item.reps_min = null; item.reps_max = null; item.reps_fixed = null;
    item.duration_series = (defaults.duration_series?.length ? defaults.duration_series : null) || Array.from({length:defaults.sets}, () => ({duration_sec:defaults.duration_sec}));
  } else {
    item.duration_sec = null; item.duration_series = null;
    item.series = defaults.series || Array.from({length:defaults.sets}, () => ({reps:defaults.reps_fixed || defaults.reps_min,load:defaults.load ?? null}));
  }
  return item;
}

// "Avançar para prescrição" — não cria sessão nenhuma ainda (só depois de saber o doente e o
// plano activo dele, ver aplicarPatologiaPendente); guarda a selecção já agrupada por local e
// segue para a procura de doente actual (ponto 11: só doente GC, fluxo já existente).
async function avancarParaPrescricaoPatologia() {
  if (_patologia?.biblioteca || _patologia?.coifaSaving || _embeddedCare?.saving) return;
  if (_patologia.pubalgia && _embeddedCare) return avancarPubalgia();
  const direto = !!_embeddedCare;
  const revisaoCirurgica = direto && ombroEmSeguimento();
  const grupos = agruparSelecaoPatologiaPorLocal();
  if (!grupos.size) return;
  if (revisaoCirurgica && _patologia.dataCirurgiaPendente !== undefined &&
      _patologia.dataCirurgiaPendente !== (_patologia.dataCirurgia || '')) {
    document.getElementById('gcwoPatGuardarErro').textContent = 'Guarde primeiro a data da cirurgia.';
    document.getElementById('gcwoPatDataCirurgia')?.focus();
    return;
  }
  if (revisaoCirurgica && (!_patologia.coifaLado || !_patologia.dataCirurgia || _patologia.dataCirurgia > isoHoje())) {
    const campo = document.getElementById('gcwoPatDataCirurgia');
    document.getElementById('gcwoPatGuardarErro').textContent = 'Indique o ombro operado e uma data de cirurgia válida.';
    (_patologia.coifaLado ? campo : document.querySelector('input[name="gcwoCoifaLado"]'))?.focus();
    return;
  }
  if (!direto && ombroEmSeguimento()) {
    const revisao = revisaoAtualCoifa(_patologia);
    const faseAtual = _patologia.fases.find(f => f.id === _patologia.faseId);
    if (!revisao || !faseAtual || revisao.phase_id !== faseAtual.id ||
        Object.entries(dadosRevisaoCoifa(faseAtual)).some(([key, value]) => {
          const anterior = revisao.settings[key];
          if (value && typeof value === 'object') {
            return [...new Set([...Object.keys(value), ...Object.keys(anterior || {})])]
              .some(k => (value[k] || null) !== (anterior?.[k] || null));
          }
          return value !== anterior;
        })) {
      _patologia.coifaEnvioErro = 'Guarde a revisão clínica desta fase antes de preparar o plano.';
      renderPatologiaBody();
      return;
    }
  }
  const bankart = bankartAbertoNoEditor();
  const confirmacoes = ombroEmSeguimento() || bankart ? [...grupos.values()].flat()
    .map(({ex}) => ex).filter(ex => regrasExercicioPatologia(ex.id).length) : [];
  const bloqueado = confirmacoes.find(ex => regrasExercicioPatologia(ex.id).some(r => r.bloqueado));
  if (bloqueado) {
    _patologia.coifaEnvioErro = `Retire «${bloqueado.name}» da seleção. O exercício está indisponível nesta fase.`;
    renderPatologiaBody();
    return;
  }
  const pendenteConfirmar = confirmacoes.find(ex => {
    const confirmacao = confirmacaoExercicioCoifa(ex.id);
    return !confirmacao || (confirmacao === true && regrasExercicioPatologia(ex.id).some(regra => !regra.confirmacaoClinica));
  });
  if (pendenteConfirmar) {
    _patologia.coifaMostrarDoente = false;
    _patologia.coifaEnvioErro = `Confirme as condições de «${pendenteConfirmar.name}» ou retire-o da seleção.`;
    renderPatologiaBody();
    document.querySelector(`[data-coifa-confirmar="${CSS.escape(pendenteConfirmar.id)}"]`)?.focus();
    return;
  }
  if (!direto && ombroEmSeguimento() && confirmacoes.some(ex => revisaoAtualCoifa(_patologia)?.settings?.exercise_confirmations?.[_patologia.faseId]?.[ex.id] !== confirmacaoExercicioCoifa(ex.id))) {
    _patologia.coifaEnvioErro = 'Guarde a revisão clínica para confirmar as instruções dos exercícios.';
    renderPatologiaBody();
    return;
  }
  if (_patologia.surgicalModifiers.surgeonRestriction &&
      !(_patologia.surgicalModifiersText.surgeonRestriction || '').trim()) {
    _patologia.coifaMostrarDoente = false;
    _patologia.coifaEnvioErro = 'Escreva a restrição específica do cirurgião ou desmarque essa opção.';
    renderPatologiaBody();
    document.querySelector('[data-pat-modificador-texto="surgeonRestriction"]')?.focus();
    return;
  }
  if (direto && _patologia.coifaMostrarDoente) {
    _patologia.coifaMostrarDoente = false;
    renderPatologiaBody();
  }
  if (direto && !validarDosesNaFase(grupos)) return;
  const pendentes = [...grupos.values()].flat().filter(({info}) => !doseProtocoloCompleta(info.prescription_defaults));
  if (pendentes.length) {
    const alvo = _patologia;
    if (alvo.definindoDoses) return;
    alvo.definindoDoses = true;
    pedirDosesIndividuais(pendentes).then(rows => {
      alvo.definindoDoses = false;
      if (!rows || _patologia !== alvo) return;
      rows.forEach((row,i) => {
        pendentes[i].info.prescription_defaults = row.dose;
        pendentes[i].info.doseInstruction = row.instruction;
      });
      avancarParaPrescricaoPatologia();
    }).catch(error => { alvo.definindoDoses = false; console.error('[prescricao] doses individuais:', error); });
    return;
  }
  const alvo = _patologia;
  if (direto) {
    const problema = validarPrescricao();
    if (problema && (_state.sessions.length || problema !== 'Adiciona pelo menos uma sessão.')) {
      document.getElementById('gcwoPatGuardarErro').textContent = problema;
      return;
    }
    if (revisaoCirurgica) {
      const root = document.getElementById('gcwoPrescricaoRoot');
      root.inert = true;
      try {
        if (!await guardarRevisaoCoifa()) return;
      } finally { root.inert = false; }
    }
  }
  if (_patologia !== alvo) return;
  const protocolo = _patologia.protocolos.find(p => p.id === _patologia.protocoloId);
  const fase = _patologia.fases.find(f => f.id === _patologia.faseId);
  const gruposArr = [];
  grupos.forEach((entradas, local) => {
    gruposArr.push({ local, items: entradas.map(({ ex, info }) => {
      const item = criarItemPatologia(ex, info);
      if (info.doseInstruction) item.prescription_note = [info.doseInstruction, item.prescription_note].filter(Boolean).join('\n\n');
      const confirmacao = confirmacoes.some(c => c.id === ex.id) && confirmacaoExercicioCoifa(ex.id);
      const instrucao = typeof confirmacao === 'string' ? confirmacao : '';
      const clinica = bankart && local === 'Clínica' ? 'Exercício para realizar na clínica, com supervisão profissional.' : '';
      if (instrucao || clinica) item.prescription_note = [clinica, instrucao && textoParaDoente(instrucao), item.prescription_note].filter(Boolean).join('\n\n');
      return item;
    }) });
  });
  const faseDoente = faseParaDoenteOmbro(fase, modeloOmbroAtual());
  const instrucao = _patologia.coifaInstrucao?.trim();
  const cuidados = ombroEmSeguimento()
    ? listaCuidadosEspecificosPatologia().filter(c => c.label === 'Restrição específica do cirurgião')
    : listaCuidadosEspecificosPatologia();
  if (instrucao) cuidados.push({label:'Indicação individual',texto:instrucao});
  const orientacao = orientacaoParaSessao(faseDoente, cuidados);
  const raiz = ombroEmSeguimento() ? raizRevisaoCoifa(_patologia) : null;
  const pendente = { ...orientacao, recommendations_scope: (raiz && `${modeloOmbroAtual()}:${raiz.id}`) || fase?.data?.recommendations_scope || `${protocolo?.id || ''}:${fase?.id || ''}`, protocoloNome: protocolo?.name || '', faseNome: fase?.name || '', recomendacoes: recomendacoesParaSessao(faseDoente), grupos: gruposArr };
  if (direto) {
    await guardarPlanoNaFase(pendente, alvo);
    return;
  }
  if (raiz || bankart) {
    abrirPreviaPlanoCoifa(pendente, () => passarPatologiaAoPlano(pendente));
    return;
  }
  passarPatologiaAoPlano(pendente);
}

// O mesmo exercício pode ter doses diferentes entre A e B. Valida ambos os
// mapas, incluindo a aba não visível; nenhuma alteração chega ao plano nesta etapa.
function prepararGruposPubalgia(p) {
  const result = {};
  const erros = [];
  for (const letra of PUBALGIA_CIRCUITOS) {
    if (!diasPubalgia(p).some(d=>d.letra===letra)) continue;
    const grupos=new Map();
    for (const [id,info] of p.selecoes[letra]) {
      const ex=_state.exercisesCatalog.find(e=>e.id===id);
      if (!ex) { erros.push({letra,id,mensagem:'Exercício indisponível.'}); continue; }
      try {
        const atual = info.doseDraft ? aplicarDoseNaFase(info,info.doseDraft) :
          {dose:info.prescription_defaults,instruction:info.doseInstruction};
        const item = criarItemPatologia(ex,{...info,prescription_defaults:atual.dose});
        if (atual.instruction) item.prescription_note=[atual.instruction,item.prescription_note].filter(Boolean).join('\n\n');
        const local=info.context&&info.context!=='indiferente'?info.context:null;
        if(!grupos.has(local)) grupos.set(local,[]);
        grupos.get(local).push(item);
      } catch(error) {
        erros.push({letra,id,mensagem:ex.name+': '+(error.message||'Dose inválida.')});
      }
    }
    result[letra]=[...grupos].map(([local,items])=>({local,items}));
  }
  return {result,erros};
}
function sessoesPubalgiaNoPeriodo(sessoes, inicio, fim, protocoloNome) {
  return sessoes.filter(s=>s.date>=inicio&&s.date<=fim&&String(s.notes||'').startsWith('Origem: '+protocoloNome+' — '));
}
async function avancarPubalgia() {
  const alvo=_patologia, p=alvo.pubalgia;
  if (!p || alvo.pubalgiaSaving || _savingPrescription || _embeddedCare?.saving) return;
  const button=document.getElementById('gcwoPatAvancar');
  const error=document.getElementById('gcwoPatGuardarErro');
  const falhar=msg=>{alvo.coifaEnvioErro=msg; if(_patologia===alvo)renderPatologiaBody();};
  if (p.guardado && !alvo.coifaInclusaoConfirmada) {
    // O plano já foi gravado. Não recriar sessões nem substituir as do próprio dia.
    alvo.pubalgiaSaving=true;
    button.disabled=true;
    try {
      alvo.coifaInclusaoConfirmada=await _embeddedCare.onSaved?.({incluirPatologia:true})===true;
      alvo.coifaEnvioErro=alvo.coifaInclusaoConfirmada?'':'Plano guardado, mas não foi possível confirmar o acesso. Tente novamente.';
    } catch {
      alvo.coifaEnvioErro='Plano guardado, mas não foi possível confirmar o acesso. Tente novamente.';
    } finally {
      alvo.pubalgiaSaving=false;
      if(_patologia===alvo)renderPatologiaBody();
    }
    return;
  }
  p.rascunhoAlterado=true;
  let problema=erroPubalgia(p, false);
  if(problema){falhar(problema);return;}
  problema=validarPrescricao();
  if(problema&&(_state.sessions.length||problema!=='Adiciona pelo menos uma sessão.')){falhar(problema);return;}
  const {result:grupos,erros}=prepararGruposPubalgia(p);
  if(erros.length){
    selecionarAbaPubalgia(erros[0].letra);
    falhar('Circuito '+erros[0].letra+' · '+erros[0].mensagem);
    const campo=document.querySelector('[data-fase-dose="'+CSS.escape(erros[0].id)+'"]');
    if(campo){campo.open=true;campo.querySelector('[data-dose-erro]').textContent=erros[0].mensagem;campo.querySelector('[data-dose-key="sets"]')?.focus();}
    return;
  }
  const protocolo=alvo.protocolos.find(x=>x.id===alvo.protocoloId);
  const fase=alvo.fases.find(x=>x.id===alvo.faseId);
  const scope=fase.data?.recommendations_scope||protocolo.id+':'+fase.id;
  const anteriores=[..._state.sessions];
  const existentes=sessoesPubalgiaNoPeriodo(anteriores,p.inicio,p.fim,protocolo.name);
  // Nunca se edita uma sessão de hoje potencialmente já iniciada/realizada.
  if(existentes.some(x=>x.date<=isoHoje())){falhar('Já existe uma sessão de pubalgia hoje. Mantém-se intacta. Escolha um início a partir de amanhã ou edite esse dia no calendário.');return;}
  const prefixo='Origem: '+protocolo.name+' — '+fase.name+'.';
  if(existentes.some(x=>x.recommendations_scope!==scope||!String(x.notes||'').startsWith(prefixo))){
    falhar('Há sessões de outra fase de pubalgia neste período. Reveja o calendário antes de criar a nova distribuição.');
    return;
  }
  if (erroPubalgia(p)) {
    const resumo=resumoPubalgia(p).map(r=>'Circuito '+r.letra+': '+r.exercicios+' exercícios, '+r.sessoes+' sessões no período').join('\n');
    if (!window.confirm('Confirmação clínica da carga semanal\n\n'+resumo+'\n\nO protocolo-base prevê três sessões não consecutivas por semana. Confirma a distribuição individualizada e a adequação da carga semanal?\n\nOK = confirmar, gravar e disponibilizar.')) return;
    p.confirmado=true;
  }
  if (erroPubalgia(p)) return;
  if(existentes.length&&!window.confirm('Substituir '+existentes.length+' sessões futuras desta mesma fase dentro das datas selecionadas? As sessões de outros protocolos e as datas fora do período mantêm-se.'))return;
  alvo.pubalgiaSaving=true;
  button.disabled=true;
  const root=document.getElementById('gcwoPrescricaoRoot');
  if(root)root.inert=true;
  try {
    // Uma sessão futura pode já ter registos (por exemplo, uma antecipação). Falha fechada.
    if(existentes.length && _state.activePrescriptionId) {
      const ids=existentes.map(x=>x.session_id);
      for(const table of ['wo_session_logs','wo_session_readiness']) {
        const {data,error:err}=await window.sb.from(table).select('session_id')
          .eq('prescription_id',_state.activePrescriptionId).in('session_id',ids).limit(1);
        if(err)throw new Error('Não foi possível verificar os registos das sessões a substituir. Nada foi alterado.');
        if(data?.length)throw new Error('Uma sessão a substituir já tem registos do doente. Preserve-a e reveja o período.');
      }
    }
    if(_patologia!==alvo)return;
    const faseDoente=fasePubalgiaParaDoente(fase);
    const orientacao=orientacaoParaSessao(faseDoente);
    const orientacaoTexto=recomendacoesParaSessao(faseDoente);
    const usadas=new Set();
    _state.sessions=anteriores.filter(x=>!existentes.includes(x));
    for(const {date,letra} of diasPubalgia(p)) {
      for(const grupo of grupos[letra]||[]) {
        const sessao=novaSessaoSkeleton('Ginásio','list',date);
        sessao.local=grupo.local;
        sessao.items=structuredClone(grupo.items);
        sessao.pubalgia_circuit=letra;
        sessao.notes=[prefixo,'Circuito '+letra,orientacaoTexto].filter(Boolean).join('\n\n');
        Object.assign(sessao,conteudoParaDoente({...orientacao,recommendations_scope:scope}));
        const anterior=existentes.find(x=>!usadas.has(x)&&x.date===date&&x.local===grupo.local&&x.pubalgia_circuit===letra);
        if(anterior){sessao.session_id=anterior.session_id;sessao.order=anterior.order;usadas.add(anterior);}
        else sessao.order=1+_state.sessions.filter(x=>x.date===date).reduce((max,x)=>Math.max(max,Number(x.order)||0),-1);
        _state.sessions.push(sessao);
      }
    }
    if(!await handleGerar({button,error,manterFase:alvo})){
      _state.sessions=anteriores;
      falhar(error?.textContent || 'Não foi possível guardar os circuitos. O rascunho foi preservado; tente novamente.');
      return;
    }
    alvo.coifaEnvioErro='';
    p.guardado=true;
    p.rascunhoAlterado=false;
    renderPatologiaBody();
    document.getElementById('asQuickShare')?.scrollIntoView({block:'nearest'});
  } catch(err) {
    _state.sessions=anteriores;
    falhar(err.message||'Não foi possível guardar os circuitos.');
  } finally {
    alvo.pubalgiaSaving=false;
    if(root)root.inert=false;
    if(_patologia===alvo) {
      const btn=document.getElementById('gcwoPatAvancar');
      if(btn)btn.disabled=!!erroPubalgia(p, false);
    }
  }
}

async function guardarPlanoNaFase(pendente, alvo) {
  const button = document.getElementById('gcwoPatAvancar');
  const error = document.getElementById('gcwoPatGuardarErro');
  const anteriores = [..._state.sessions];
  const hoje = isoHoje();
  const dataSessao = _state.startDate > hoje ? _state.startDate : hoje;
  const datasAnteriores = {endDate:_state.endDate, linkExpiryDate:_state.linkExpiryDate};
  if (_state.endDate < dataSessao) _state.endDate = dataSessao;
  if (_state.linkExpiryDate < dataSessao) _state.linkExpiryDate = addDiasIso(dataSessao, 14);
  _patologiaPendente = {...pendente, dataSessao};
  aplicarPatologiaPendenteAoEstado();
  const novas = _state.sessions.slice(anteriores.length);
  const mesmas = anteriores.filter(s => s.date === dataSessao &&
    s.recommendations_scope === pendente.recommendations_scope &&
    String(s.notes || '').startsWith(`Origem: ${pendente.protocoloNome} — ${pendente.faseNome}.`));
  const usadas = new Set();
  for (const nova of novas) {
    const anterior = mesmas.find(s => !usadas.has(s) && s.local === nova.local);
    if (anterior) { nova.session_id = anterior.session_id; usadas.add(anterior); }
  }
  _state.sessions = anteriores.filter(s => !mesmas.includes(s)).concat(novas);
  if (!await handleGerar({button, error, manterFase: alvo})) {
    _state.sessions = anteriores;
    Object.assign(_state, datasAnteriores);
    return;
  }
  renderPatologiaBody();
  document.getElementById('asQuickShare')?.scrollIntoView({block:'nearest'});
}

// O editor desta fase altera apenas a dose do doente; nunca o catálogo/protocolo.
function faseDoseInicial(info) {
  const d = info.prescription_defaults || {};
  const timed = !!(d.duration_series?.length || d.duration_sec > 0);
  const rows = timed ? d.duration_series : d.series;
  const quantities = Array.isArray(rows) ? rows.map(s => timed ? s.duration_sec : s.reps).filter(v => v != null) : [];
  const varied = new Set(quantities).size > 1 || (!timed && !quantities.length && d.reps_fixed == null && d.reps_min != null && d.reps_max != null && d.reps_min !== d.reps_max);
  const loads = Array.isArray(rows) ? rows.map(s => s.load ?? d.load ?? null) : [];
  const variedLoads = new Set(loads).size > 1;
  const notes = String(info.doseInstruction || '');
  let noteLoad = '', range = '', side = '0';
  const lines = notes.split(/\r?\n/).filter(line => {
    if (/^Carga:\s*/i.test(line) && !noteLoad) { noteLoad = line.replace(/^Carga:\s*/i, ''); return false; }
    if (/^Amplitude:\s*/i.test(line) && !range) { range = line.replace(/^Amplitude:\s*/i, ''); return false; }
    if (/^\s*(?:Faça a dose indicada por lado\.|Realize a dose indicada por lado\.)\s*$/i.test(line)) { side = '1'; return false; }
    return true;
  });
  const numericLoad = variedLoads ? null : loads[0] ?? d.load;
  return {sets:String(d.sets ?? ''), mode:timed ? 'seconds' : 'reps',
    amount:String(varied ? '' : quantities[0] ?? (timed ? d.duration_sec : d.reps_fixed ?? d.reps_min) ?? ''),
    rest:String(d.rest_set ?? ''), side,
    load:noteLoad || (numericLoad == null ? '' : String(numericLoad) + ' kg'),
    range, instruction:lines.join('\n').trim(), noteLoad, varied, variedLoads};
}

function lerDoseNaFase(campo) {
  return Object.fromEntries([...campo.querySelectorAll('[data-dose-key]')].map(input =>
    [input.dataset.doseKey, input.type === 'checkbox' ? (input.checked ? '1' : '0') : input.value]));
}

function resumoDoseNaFase(valores, inicial) {
  const unidade = valores.mode === 'seconds' ? 's' : 'rep.';
  const quantidade = valores.amount || (inicial.varied && valores.mode === inicial.mode ? 'variável' : '');
  if (!valores.sets || !quantidade || valores.rest === '') return 'Definir dose';
  return valores.sets + ' × ' + quantidade + ' ' + unidade + (valores.side === '1' ? ' por lado' : '') + ' · ' + valores.rest + ' s de repouso';
}

function aplicarDoseNaFase(info, valores) {
  const anterior = info.prescription_defaults || {};
  const inicial = faseDoseInicial(info);
  const mudou = key => String(valores[key] ?? '') !== String(inicial[key] ?? '');
  const completo = doseProtocoloCompleta(anterior);
  const timed = valores.mode === 'seconds';
  const sets = Number(valores.sets), amount = Number(valores.amount), rest = Number(valores.rest);
  const quantidadeObrigatoria = !completo || mudou('mode') || mudou('amount');
  if (!['reps','seconds'].includes(valores.mode) || !String(valores.sets).trim() || !Number.isInteger(sets) || sets < 1 ||
      !String(valores.rest).trim() || !Number.isFinite(rest) || rest < 0 ||
      (quantidadeObrigatoria && (!String(valores.amount).trim() || !Number.isFinite(amount) || amount <= 0 || (!timed && !Number.isInteger(amount))))) {
    throw new Error('Indique séries, repetições ou segundos válidos e o repouso (pode ser 0).');
  }
  const alterarEstrutura = mudou('sets') || mudou('amount');
  let dose = {...anterior};
  if (!completo || mudou('mode')) {
    if (completo && inicial.variedLoads && !mudou('load')) throw new Error('Defina a nova carga antes de alterar a unidade: existem cargas diferentes por série.');
    dose = {...anterior, ...construirDoseIndividual({sets,mode:valores.mode,amount,rest,instruction:'Dose individual definida',previous:anterior})};
    // A carga continua válida quando apenas se altera a unidade ou se completa a dose.
    dose.load = anterior.load ?? null;
    if (dose.series) dose.series = dose.series.map((s,i) => ({...s,load:anterior.series?.[i]?.load ?? anterior.load ?? null}));
    if (anterior.rest_next != null) dose.rest_next = anterior.rest_next;
  } else {
    if (mudou('rest')) dose.rest_set = rest;
    if (alterarEstrutura) {
      dose.sets = sets;
      const key = timed ? 'duration_series' : 'series';
      const original = anterior[key];
      const field = timed ? 'duration_sec' : 'reps';
      if (Array.isArray(original) && original.length) {
        dose[key] = Array.from({length:sets}, (_,i) => {
          const row = {...original[Math.min(i, original.length-1)]};
          if (mudou('amount')) row[field] = amount;
          return row;
        });
      }
      if (timed && mudou('amount') && anterior.duration_sec != null) dose.duration_sec = amount;
      if (!timed && mudou('amount')) {
        dose.reps_min = amount; dose.reps_max = amount; dose.reps_fixed = amount;
        if (!dose.series?.length) dose.series = Array.from({length:sets},()=>({reps:amount,load:anterior.load ?? null}));
      } else if (!timed && mudou('sets') && dose.series?.length) {
        const reps = dose.series.map(s=>s.reps);
        dose.reps_min = Math.min(...reps); dose.reps_max = Math.max(...reps);
        dose.reps_fixed = dose.reps_min === dose.reps_max ? dose.reps_min : null;
      }
    }
  }
  // Só uma mudança explícita de carga substitui as cargas estruturadas.
  const carga = String(valores.load || '').trim();
  if (mudou('load')) {
    const m = carga.match(/^(\d+(?:[.,]\d+)?)\s*(?:kg)?$/i);
    const kg = m ? Number(m[1].replace(',','.')) : null;
    if (m && !Number.isFinite(kg)) throw new Error('Indique uma carga válida.');
    dose.load = kg;
    if (Array.isArray(dose.series)) dose.series = dose.series.map(s=>({...s,load:kg}));
    if (Array.isArray(dose.duration_series)) dose.duration_series = dose.duration_series.map(s =>
      Object.hasOwn(s,'load') ? {...s,load:kg} : s);
  }
  if (!doseProtocoloCompleta(dose)) throw new Error('A dose não está completa. Confirme os valores.');
  let instruction = String(info.doseInstruction || '');
  if (['side','load','range','instruction'].some(mudou)) {
    const nota = String(valores.instruction || '').trim();
    if (valores.side === '1' && mudou('side') && /Alterne os lados\. O número indicado é o total da série\.|Faça a dose indicada por direção\./i.test(nota)) {
      throw new Error('A indicação anterior define outra distribuição. Reveja as indicações antes de selecionar «Por lado».');
    }
    const notaCarga = mudou('load') ? carga : inicial.noteLoad;
    instruction = [
      valores.side === '1' ? 'Faça a dose indicada por lado.' : '',
      notaCarga ? 'Carga: ' + notaCarga : '',
      String(valores.range || '').trim() ? 'Amplitude: ' + String(valores.range).trim() : '',
      nota,
    ].filter(Boolean).join('\n');
  }
  return {dose,instruction};
}

function doseNaFaseHtml(id, info) {
  const inicial = faseDoseInicial(info);
  const v = {...inicial,...(info.doseDraft || {})};
  const step = (key,label,min,delta,placeholder='') => {
    const safeKey = escAttr(key);
    return '<div class="gcwo-dose-field"><span class="gcwo-dose-label">' + escHtml(label) + '</span>' +
      '<div class="gcwo-dose-stepper">' +
      '<button type="button" data-dose-step="' + safeKey + '" data-delta="-' + delta + '" aria-label="Diminuir ' + escAttr(label) + '">−</button>' +
      '<input type="number" min="' + min + '" step="' + (key === 'amount' && v.mode === 'seconds' || key === 'rest' ? 'any' : '1') + '" data-dose-key="' + safeKey + '" aria-label="' + escAttr(label) + '" value="' + escAttr(v[key]) + '" placeholder="' + escAttr(placeholder) + '">' +
      '<button type="button" data-dose-step="' + safeKey + '" data-delta="' + delta + '" aria-label="Aumentar ' + escAttr(label) + '">+</button></div></div>';
  };
  return '<details class="gcwo-inline-dose gcwo-dose-v2" data-fase-dose="' + escAttr(id) + '" ' + (info.doseDraft ? 'open' : '') + '>' +
    '<summary><span data-dose-summary>' + escHtml(resumoDoseNaFase(v,inicial)) + '</span><span class="gcwo-dose-edit">Ajustar dose</span></summary>' +
    '<div class="gcwo-dose-panel"><div class="gcwo-dose-controls">' +
    step('sets','Séries',1,1) + step('amount','Quantidade',1,1,inicial.varied ? 'Variável' : '') +
    '<div class="gcwo-dose-field"><span class="gcwo-dose-label">Unidade</span><input type="hidden" data-dose-key="mode" value="' + escAttr(v.mode) + '">' +
    '<div class="gcwo-dose-units" role="group" aria-label="Unidade"><button type="button" data-dose-mode="reps" aria-pressed="' + (v.mode === 'reps') + '">Repetições</button><button type="button" data-dose-mode="seconds" aria-pressed="' + (v.mode === 'seconds') + '">Segundos</button></div></div>' +
    step('rest','Repouso (s)',0,5) +
    '<label class="gcwo-dose-side"><input type="checkbox" data-dose-key="side" ' + (v.side === '1' ? 'checked' : '') + '> Por lado</label></div>' +
    (inicial.varied || inicial.variedLoads ? '<p class="gcwo-dose-hint">Dose diferenciada por série. Os valores existentes mantêm-se; preencher a quantidade ou carga variável uniformiza esse campo.</p>' : '') +
    '<label class="gcwo-dose-line"><span><span aria-hidden="true">↔</span> Carga</span><input type="text" data-dose-key="load" value="' + escAttr(v.load) + '" placeholder="' + (inicial.variedLoads ? 'Variável por série' : 'Ex.: peso corporal, 4 kg, banda média') + '"></label>' +
    '<label class="gcwo-dose-line"><span><span aria-hidden="true">∠</span> Amplitude</span><input type="text" data-dose-key="range" value="' + escAttr(v.range) + '" placeholder="Ex.: sem dor, 0–90°"></label>' +
    '<label class="gcwo-dose-line gcwo-dose-notes"><span>Indicações para o doente</span><textarea rows="2" data-dose-key="instruction" placeholder="Indicações específicas para este doente…">' + escHtml(v.instruction) + '</textarea></label>' +
    '<p role="alert" data-dose-erro class="gcwo-dose-error"></p></div></details>';
}

function validarDosesNaFase(grupos) {
  const pendentes = [];
  for (const {ex, info} of [...grupos.values()].flat()) {
    const campo = document.querySelector('[data-fase-dose="' + CSS.escape(ex.id) + '"]');
    if (!campo) return false;
    const erro = campo.querySelector('[data-dose-erro]');
    erro.textContent = '';
    if (!info.doseDraft && doseProtocoloCompleta(info.prescription_defaults)) continue;
    try {
      pendentes.push({info,...aplicarDoseNaFase(info,lerDoseNaFase(campo))});
    } catch (error) {
      campo.open = true;
      erro.textContent = error.message || 'Indique uma dose válida.';
      campo.querySelector('[data-dose-key="sets"]').focus();
      return false;
    }
  }
  // Só atualizar a seleção quando todos os exercícios passaram a validação.
  for (const {info,dose,instruction} of pendentes) {
    info.prescription_defaults = dose;
    info.doseInstruction = instruction;
  }
  return true;
}

function ligarDoseNaFase(campo, info, onEdit) {
  const ler = key => campo.querySelector('[data-dose-key="' + key + '"]');
  const atualizar = () => {
    const v = lerDoseNaFase(campo);
    info.doseDraft = v;
    campo.querySelector('[data-dose-summary]').textContent = resumoDoseNaFase(v,faseDoseInicial(info));
    campo.querySelector('[data-dose-erro]').textContent = '';
    campo.querySelectorAll('[data-dose-mode]').forEach(btn => btn.setAttribute('aria-pressed',String(btn.dataset.doseMode === v.mode)));
    ler('amount').step = v.mode === 'seconds' ? 'any' : '1';
    onEdit();
  };
  campo.addEventListener('input',atualizar);
  campo.querySelectorAll('[data-dose-step]').forEach(btn => btn.addEventListener('click',() => {
    const input = ler(btn.dataset.doseStep);
    const delta = Number(btn.dataset.delta) * (btn.dataset.doseStep === 'amount' && ler('mode').value === 'seconds' ? 5 : 1);
    const min = Number(input.min);
    const next = Math.max(min, (input.value === '' ? 0 : Number(input.value)) + delta);
    input.value = String(Math.round(next*1000)/1000);
    input.dispatchEvent(new Event('input',{bubbles:true}));
  }));
  campo.querySelectorAll('[data-dose-mode]').forEach(btn => btn.addEventListener('click',() => {
    const input = ler('mode');
    if (input.value === btn.dataset.doseMode) return;
    input.value = btn.dataset.doseMode;
    input.dispatchEvent(new Event('input',{bubbles:true}));
  }));
}

function passarPatologiaAoPlano(pendente) {
  _patologiaPendente = pendente;
  _patologia = null;
  if (_state.patient) {
    aplicarPatologiaPendenteAoEstado();
    renderStep2();
    return;
  }
  renderStep1();
}

// Aplica a selecção pendente ao plano do doente escolhido — chamada só depois de
// carregarPlanoActivoSeExistir() já ter resolvido startDate/sessions (ver runPatientSearch em
// renderStep1), para a(s) sessão(ões) nova(s) caírem dentro da janela certa do plano.
function aplicarPatologiaPendenteAoEstado() {
  const pendente = _patologiaPendente;
  _patologiaPendente = null;
  if (!pendente || !pendente.grupos.length) return;
  const origemTxt = pendente.faseNome ? `Origem: ${pendente.protocoloNome} — ${pendente.faseNome}.` : '';
  pendente.grupos.forEach(grupo => {
    const sessao = novaSessaoSkeleton('Ginásio', 'list', pendente.dataSessao || _state.startDate);
    sessao.local = grupo.local; // null fica por escolher (context 'indiferente' ou ausente) — nunca força
    sessao.items = grupo.items;
    // Mantém o texto para leitores anteriores; o portal atual apresenta o bloco estruturado.
    sessao.notes = [origemTxt, pendente.recomendacoes].filter(Boolean).join('\n\n');
    Object.assign(sessao, conteudoParaDoente({ recommendations_scope: pendente.recommendations_scope || null, recommendations: pendente.recommendations || [], recommendations_image: pendente.recommendations_image || null, recommendations_image_alt: pendente.recommendations_image_alt || null }));
    _state.sessions.push(sessao);
  });
}

function renderPatologia() {
  const root = document.getElementById('gcwoPrescricaoRoot');
  if (!root) return;
  root.innerHTML = `
    <div class="gc-page-header gcwo-pat-header" id="gcwoPatCatalogHeader">
      <div>
        <button type="button" class="gcwo-backlink" id="gcwoPatBackToLanding">← Exercício</button>
        <div class="gc-page-title gcwo-pat-titulo">Patologias/Protocolos</div>
        <div class="gc-page-sub gcwo-pat-sub">${_patologia.biblioteca ? 'Biblioteca de protocolos — consulta e edição do protocolo-base.' : 'Escolha um protocolo para ver o resumo e criar o plano de exercícios.'}</div>
      </div>
    </div>
    <div id="gcwoPatologiaBody"></div>
  `;
  document.getElementById('gcwoPatBackToLanding').addEventListener('click', () => {
    if (!confirmarDescartarPubalgia()) return;
    const biblioteca = _patologia.biblioteca;
    _patologia = null;
    if (biblioteca) { renderLanding(); return; }
    if (_embeddedCare) { renderStep2(); return; }
    if (_returnToAcompanhamento && typeof window.__gc_openAcompanhamentoPanel === 'function') {
      window.__gc_openAcompanhamentoPanel(_returnToAcompanhamento.patientId, _returnToAcompanhamento.clinicId);
      return;
    }
    renderLanding();
  });
  renderPatologiaBody();
}

function renderPatologiaBody() {
  const host = document.getElementById('gcwoPatologiaBody');
  if (!host || !_patologia) return;
  if (_patologia.biblioteca && _patologia.lombalgiaBibliotecaAberta) {
    document.getElementById('gcwoPatCatalogHeader').hidden = false;
    host.innerHTML = `<div class="gcwo-coifa-cabecalho"><div class="gcwo-coifa-titulo">
      <button type="button" class="gcBtnGhost" id="gcwoLombalgiaVoltar">← Protocolos</button>
      <h2>${escHtml(TITULO_LOMBALGIA)}</h2>
    </div></div><section class="gcwo-pat-main" id="gcwoPatLayout">${renderConteudoLombalgia()}</section>`;
    host.querySelector('#gcwoLombalgiaVoltar').addEventListener('click', () => {
      _patologia.lombalgiaBibliotecaAberta = false;
      renderPatologiaBody();
      const cartao = host.querySelector('[data-pat-lombalgia]');
      cartao?.focus();
      cartao?.scrollIntoView({ block: 'nearest' });
    });
    return;
  }
  const protocolo = _patologia.protocolos.find(p => p.id === _patologia.protocoloId);
  const modeloOmbro = modeloProtocoloOmbro(protocolo);
  const dentroDoProtocolo = _embeddedCare && !!protocolo;
  const vistaCompacta = modeloOmbro || (protocolo?.data?.entorse_lateral && !_patologia.biblioteca);
  document.getElementById('gcwoPatCatalogHeader').hidden = dentroDoProtocolo;
  host.innerHTML = `
    ${_patologia.erro ? `<div class="gcwo-pat-erro">${escHtml(_patologia.erro)}</div>` : ''}
    ${modeloOmbro || dentroDoProtocolo ? `<div class="${dentroDoProtocolo ? 'gcwo-pat-patient-header' : 'gcwo-coifa-cabecalho'}">
      <div class="gcwo-coifa-titulo">
        <button type="button" class="gcBtnGhost" id="gcwoCoifaVoltar">← Protocolos</button>
        <h2>${escHtml(protocolo.name)}</h2>
        ${_patologia.biblioteca && modeloOmbro
          ? '<button type="button" class="gcBtnPrimary" id="gcwoCoifaEscolherDoente">Preparar plano para um doente</button>' : ''}
      </div>
      ${ombroEmSeguimento() ? (dentroDoProtocolo
        ? `<div class="gcwo-pat-surgery-overview">
            <section aria-label="Dados da cirurgia">${renderControlosCirurgiaCoifa(protocolo, false)}</section>
            ${renderSeguimentoCoifa(protocolo)}
          </div>`
        : renderControlosCirurgiaCoifa(protocolo)) : ''}
    </div>` : renderSeletorProtocoloPatologia()}
    ${_patologia.protocoloId ? `
    <div class="gcwo-pat-layout${vistaCompacta ? ' gcwo-coifa-layout' : ''}" id="gcwoPatLayout">
      <div class="gcwo-pat-main">
        ${_patologia.biblioteca || vistaCompacta ? '' : renderModificadoresCirurgicosPatologia()}
        ${renderFasesPatologia()}
        ${_patologia.faseId ? (vistaCompacta ? renderFaseCoifa() : renderFaseDetalheEExerciciosPatologia()) : ''}
      </div>
      ${vistaCompacta ? '' : `<aside class="gcwo-pat-aside">${_patologia.biblioteca ? renderGestaoProtocoloPatologia() : renderResumoProtocoloPatologia()}</aside>`}
    </div>
    ${!vistaCompacta && _embeddedCare && !_patologia.biblioteca && _patologia.faseId ? renderResumoProtocoloPatologia(true) : ''}` : ''}
    ${renderCatalogoPatologiaOverlay()}
  `;
  wirePatologiaBody();
  if (_embeddedCare) host.dispatchEvent(new CustomEvent('gc-phase-rendered', {bubbles:true, detail:{saved:!!_patologia.coifaPlanoGuardado, included:!!_patologia.coifaInclusaoConfirmada}}));
}

// Lista inicial: pesquisa por nome + filtro por tipo + grelha compacta de cartões, visível logo
// ao entrar. Os protocolos vêm sempre de protocols_catalog — nada é criado aqui.
const FILTROS_TIPO_PATOLOGIA = [
  { value: 'todos', label: 'Todos' },
  { value: 'cirurgico', label: 'Cirúrgicos' },
  { value: 'nao_cirurgico', label: 'Não cirúrgicos' },
];
function normalizarPesquisaPatologia(t) {
  return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}
// Catálogo visual (nomes, áreas e imagens definidos pelo Dr. João Morais, 29 set 2026). Só
// apresentação: cada cartão liga-se aos protocolos já existentes em protocols_catalog pelo
// nome (match). Cartões sem protocolo correspondente aparecem desactivados ("Em preparação");
// nada é criado na base de dados. Protocolos activos que não correspondam a nenhum cartão
// aparecem em "Outros" na secção do seu tipo, para nunca ficarem escondidos.
const IMG_PROTOCOLOS_PATOLOGIA = '/assets/protocolos/';
const CATALOGO_VISUAL_PATOLOGIA = [
  { tipo: 'cirurgico', titulo: 'Cirúrgicos (pós-operatórios)', areas: [
    { area: 'Ombro', itens: [
      { nome: 'Reparação da Coifa dos Rotadores', img: 'ombro-coifa', match: ['sutura da coifa'] },
      { nome: 'Artroscopia de Descompressão / Acromioplastia', img: 'ombro-descompressao' },
      { nome: 'Estabilização Artroscópica — Bankart + Remplissage', img: 'ombro-bankart', match: ['bankart com remplissage'] },
      { nome: 'Artroplastia do Ombro (Total ou Invertida)', img: 'ombro-artroplastia', match: [
        { q: 'artroplastia anatomica do ombro', rotulo: 'Total anatómica (TSA)' },
        { q: 'artroplastia invertida do ombro', rotulo: 'Invertida (RSA)' }] },
    ] },
    { area: 'Cotovelo', itens: [
      { nome: 'Artroscopia do Cotovelo', img: 'cotovelo-artroscopia' },
      { nome: 'Reconstrução do Ligamento Colateral Ulnar (Tommy John)', img: 'cotovelo-tommy-john' },
      { nome: 'Liberação do Epicôndilo', img: 'cotovelo-epicondilo' },
      { nome: 'Osteossíntese de Fraturas', img: 'cotovelo-osteossintese' },
      { nome: 'Reparação do Bicípite Distal', img: 'cotovelo-epicondilo' }, // imagem provisória (sem ícone próprio na folha)
    ] },
    { area: 'Punho / Mão', itens: [
      { nome: 'Descompressão do Túnel do Carpo', img: 'punho-tunel-carpo' },
      { nome: 'Liberação da Polia A1 (Dedo em Gatilho)', img: 'punho-polia-a1' },
      { nome: 'Osteossíntese de Fratura do Rádio Distal', img: 'punho-radio-distal' },
      { nome: 'Artroscopia do Punho', img: 'punho-artroscopia' },
    ] },
    { area: 'Anca', itens: [
      { nome: 'Artroplastia Total da Anca (Prótese Total)', img: 'anca-artroplastia', match: ['artroplastia total da anca', 'protese total da anca'] },
      { nome: 'Osteossíntese de Fratura do Fémur Proximal', img: 'anca-femur-proximal' },
      { nome: 'Artroscopia da Anca', img: 'anca-artroscopia' },
    ] },
    { area: 'Joelho', itens: [
      { nome: 'Reconstrução do Ligamento Cruzado Anterior (LCA)', img: 'joelho-lca' },
      { nome: 'Artroscopia de Meniscectomia e/ou Sutura Meniscal', img: 'joelho-menisco' },
      { nome: 'Artroplastia Total do Joelho (Prótese)', img: 'joelho-artroplastia' },
      { nome: 'Osteotomia (Tibial ou Femoral)', img: 'joelho-osteotomia' },
      { nome: 'Reconstrução do Ligamento Cruzado Posterior (LCP)', img: 'joelho-lcp' },
    ] },
    { area: 'Tornozelo / Pé', itens: [
      { nome: 'Reconstrução dos Ligamentos Laterais', img: 'pe-ligamentos' },
      { nome: 'Correção de Joanetes (Hálux Valgo)', img: 'pe-hallux' },
      { nome: 'Artroscopia do Tornozelo', img: 'pe-artroscopia' },
      { nome: 'Artrodese do Tornozelo / Pé', img: 'pe-artrodese' },
    ] },
  ] },
  { tipo: 'nao_cirurgico', titulo: 'Não cirúrgicos (conservadores)', areas: [
    { area: 'Ombro', itens: [
      { nome: 'Tendinopatia da Coifa dos Rotadores', img: 'c-ombro-coifa', match: ['tendinopatia da coifa'] },
      { nome: 'Capsulite Adesiva do Ombro (Ombro Congelado)', img: 'c-ombro-capsulite', match: ['capsulite adesiva'] },
      { nome: 'Tendinopatia Calcificada', img: 'c-ombro-calcificada' },
      { nome: 'Instabilidade / Luxação Aguda Reduzida', img: 'c-ombro-instabilidade' },
    ] },
    { area: 'Cotovelo', itens: [
      { nome: 'Epicondilite Lateral (Cotovelo de Tenista)', img: 'c-cotovelo-lateral', match: ['epicondilite lateral'] },
      { nome: 'Epicondilite Medial (Cotovelo de Golfe)', img: 'c-cotovelo-medial' },
      { nome: 'Síndrome do Pronador Redondo / Túnel Radial', img: 'c-cotovelo-pronador' },
    ] },
    { area: 'Punho / Mão', itens: [
      { nome: 'Síndrome do Túnel do Carpo (Fase Inicial)', img: 'c-punho-tunel' },
      { nome: 'Tenossinovite de De Quervain', img: 'c-punho-quervain', match: ['tenossinovite de de quervain'] },
      { nome: 'Dedo em Gatilho', img: 'c-punho-dedo-gatilho', match: ['dedo em gatilho'] },
      { nome: 'Osteoartrite / Rizartrose', img: 'c-punho-rizartrose' },
    ] },
    { area: 'Anca', itens: [
      { nome: 'Síndrome pubálgico', img: 'c-anca-pubalgia', match: ['sindrome pubalgico'] },
      { nome: 'Trocanterite', img: 'c-anca-trocanterite', match: ['trocanterite'] },
      { nome: 'Coxartrose', img: 'anca-artroscopia', match: ['coxartrose', 'osteoartrose da anca'] }, // imagem provisória do cartão
    ] },
    { area: 'Joelho', itens: [
      { nome: 'SHER – Síndrome Hiperpressão Externa da Rótula', img: 'c-joelho-sher' },
      { nome: 'Tendinopatia do Rotuliano', img: 'c-joelho-rotuliano' },
      { nome: 'Síndrome da Banda Iliotibial', img: 'c-joelho-sher' }, // imagem provisória (sem ícone próprio na folha)
      { nome: 'Gonartrose', img: 'c-joelho-sher', match: ['gonartrose', 'osteoartrose do joelho'] }, // imagem provisória do cartão
      { nome: 'Entorse do Joelho', img: 'joelho-lca' }, // imagem provisória (sem ícone próprio na folha)
    ] },
    { area: 'Tornozelo / Pé', itens: [
      { nome: 'Tendinopatia do Aquiles', img: 'c-pe-aquiles' },
      { nome: 'Tenossinovite dos Peroneais', img: 'c-pe-peroneais' },
      { nome: 'Entorse do Tornozelo', img: 'c-pe-entorse', match: ['entorse do tornozelo', 'entorse tibiotarsica'] },
    ] },
    { area: 'Coluna / Outros', itens: [
      { nome: 'Lombalgia — Dor aguda incapacitante', img: 'c-coluna-lombalgia' },
      { nome: 'Lombalgia — Mobilidade reduzida', img: 'c-coluna-lombalgia' },
      { nome: TITULO_LOMBALGIA, img: 'c-coluna-lombalgia', programaLombalgia: true },
      { nome: 'Cervicalgia', img: 'c-coluna-cervicalgia' },
      { nome: 'Paresia Facial Periférica', img: 'c-coluna-paresia-facial' },
      { nome: 'Incontinência Urinária', img: 'c-coluna-incontinencia' },
    ] },
  ] },
];

// Liga cada cartão aos protocolos existentes → [{ secao, areas:[{ area, itens:[{ nome, img, opcoes:[{protocolo, rotulo}] }] }] }]
function catalogoVisualResolvidoPatologia() {
  const usados = new Set();
  const encontrar = (q) => _patologia.protocolos.find(p => !usados.has(p.id) && normalizarPesquisaPatologia(p.name).includes(q));
  const secoes = CATALOGO_VISUAL_PATOLOGIA.map(sec => ({
    tipo: sec.tipo, titulo: sec.titulo,
    areas: sec.areas.map(a => ({ area: a.area, itens: a.itens.map(item => {
      const opcoes = [];
      (item.match || []).forEach(m => {
        const q = typeof m === 'string' ? m : m.q;
        const protocolo = encontrar(q);
        if (protocolo) { usados.add(protocolo.id); opcoes.push({ protocolo, rotulo: typeof m === 'string' ? null : m.rotulo }); }
      });
      return { nome: item.nome, img: item.img, opcoes, programaLombalgia: item.programaLombalgia };
    }) })),
  }));
  const outros = _patologia.protocolos.filter(p => !usados.has(p.id));
  secoes.forEach(sec => {
    const daSecao = outros.filter(p => (sec.tipo === 'cirurgico') === (p.kind === 'cirurgico'));
    if (daSecao.length) sec.areas.push({ area: 'Outros', itens: daSecao.map(p => ({ nome: p.name, img: null, opcoes: [{ protocolo: p, rotulo: null }] })) });
  });
  return secoes;
}

function renderCartaoProtocoloPatologia(item) {
  const img = item.img
    ? `<img class="gcwo-pat-card-img" src="${escAttr(IMG_PROTOCOLOS_PATOLOGIA + item.img + '.png')}" alt="" loading="lazy">`
    : `<span class="gcwo-pat-card-img vazio" aria-hidden="true"></span>`;
  const on = item.opcoes.some(o => o.protocolo.id === _patologia.protocoloId);
  if (item.programaLombalgia) {
    return `<button type="button" class="gcwo-pat-card" data-pat-lombalgia>${img}<span class="gcwo-pat-card-txt"><span class="gcwo-pat-card-nome">${escHtml(item.nome)}</span></span></button>`;
  }
  if (!item.opcoes.length) {
    return `<div class="gcwo-pat-card soon" aria-disabled="true" title="Protocolo em preparação">${img}<span class="gcwo-pat-card-txt"><span class="gcwo-pat-card-nome">${escHtml(item.nome)}</span><span class="gcwo-pat-card-estado">Em preparação</span></span></div>`;
  }
  if (item.opcoes.length === 1) {
    return `<button type="button" class="gcwo-pat-card${on ? ' on' : ''}" data-pat-protocolo="${escAttr(item.opcoes[0].protocolo.id)}">${img}<span class="gcwo-pat-card-txt"><span class="gcwo-pat-card-nome">${escHtml(item.nome)}</span></span></button>`;
  }
  // Um cartão com mais de um protocolo (ex.: TSA / RSA) — escolha directa no próprio cartão.
  return `<div class="gcwo-pat-card multi${on ? ' on' : ''}">${img}<span class="gcwo-pat-card-txt"><span class="gcwo-pat-card-nome">${escHtml(item.nome)}</span><span class="gcwo-pat-card-opcoes">${item.opcoes.map(o => `<button type="button" class="gcwo-pat-card-opcao${o.protocolo.id === _patologia.protocoloId ? ' on' : ''}" data-pat-protocolo="${escAttr(o.protocolo.id)}">${escHtml(o.rotulo || o.protocolo.name)}</button>`).join('')}</span></span></div>`;
}

function renderGrelhaProtocolosPatologia() {
  const busca = normalizarPesquisaPatologia(_patologia.busca);
  let total = 0, disponiveis = 0;
  const html = catalogoVisualResolvidoPatologia()
    .filter(sec => _patologia.filtroTipo === 'todos' || _patologia.filtroTipo === sec.tipo)
    .map(sec => {
      const areas = sec.areas.map(a => {
        const itens = a.itens.filter(item => !busca || normalizarPesquisaPatologia([a.area, item.nome, ...item.opcoes.map(o => o.protocolo.name)].join(' ')).includes(busca));
        total += itens.length; disponiveis += itens.filter(i => i.opcoes.length || i.programaLombalgia).length;
        return itens.length ? `<div class="gcwo-pat-area"><div class="gcwo-pat-area-titulo">${escHtml(a.area)}</div><div class="gcwo-pat-area-cards">${itens.map(renderCartaoProtocoloPatologia).join('')}</div></div>` : '';
      }).join('');
      return areas ? `<section class="gcwo-pat-secao ${sec.tipo}"><h3 class="gcwo-pat-secao-titulo">${escHtml(sec.titulo)}</h3><div class="gcwo-pat-areas">${areas}</div></section>` : '';
    }).join('');
  return `
    <div class="gcwo-pat-contagem">${total} protocolo${total === 1 ? '' : 's'} · ${disponiveis} disponíve${disponiveis === 1 ? 'l' : 'is'}</div>
    ${html || `<div class="gcwo-pat-vazio">Nenhum protocolo encontrado.</div>`}`;
}
function renderSeletorProtocoloPatologia() {
  if (_patologia.loading && !_patologia.protocolos.length) return `<div class="gcwo-muted">A carregar protocolos…</div>`;
  return `
    <div class="gcwo-pat-selector">
      <div class="gcwo-pat-toolbar">
        <input type="search" id="gcwoPatBusca" class="gcwo-pat-busca" placeholder="Pesquisar protocolo… (ex.: ombro, joelho, LCA, capsulite…)" autocomplete="off" spellcheck="false" value="${escAttr(_patologia.busca)}" aria-label="Pesquisar protocolo">
        <div class="gcwo-pat-filtros" role="group" aria-label="Tipo de protocolo">${FILTROS_TIPO_PATOLOGIA.map(f => `<button type="button" class="gcwo-pat-filtro${_patologia.filtroTipo === f.value ? ' on' : ''}" data-pat-filtro-tipo="${escAttr(f.value)}" aria-pressed="${_patologia.filtroTipo === f.value}">${escHtml(f.label)}</button>`).join('')}</div>
      </div>
      <div id="gcwoPatProtocolGrid">${renderGrelhaProtocolosPatologia()}</div>
    </div>`;
}

function periodoFasePatologia(f) {
  return f.anchor_kind === 'semana_pos_cirurgia'
    ? (f.anchor_to != null ? `Semanas ${f.anchor_from ?? 0}–${f.anchor_to}` : `A partir da semana ${f.anchor_from ?? 0}`)
    : 'Por evolução clínica';
}

// Fase inicial = primeira fase do protocolo (phase_order mais baixo); só leitura.
function faseInicialPatologia() {
  return [..._patologia.fases].sort((a, b) => (a.phase_order ?? 0) - (b.phase_order ?? 0))[0] || null;
}

// Coluna direita: resumo da fase actualmente seleccionada (só leitura, a partir dos dados da
// fase) + "Criar plano de exercícios", que usa a selecção actual (avancarParaPrescricaoPatologia).
function renderResumoProtocoloPatologia(compacto = false) {
  const protocolo = _patologia.protocolos.find(p => p.id === _patologia.protocoloId);
  if (!protocolo) return '';
  const fase = _patologia.fases.find(f => f.id === _patologia.faseId) || null;
  const d = fase?.data || {};
  const objetivos = (Array.isArray(d.objetivos) ? d.objetivos : []).map(o => o?.label).filter(Boolean).slice(0, 4);
  const evitar = (Array.isArray(d.contraindicacoes) ? d.contraindicacoes : []).filter(Boolean);
  const nEx = fase ? _patologia.faseExerciciosCount[fase.id] : null;
  const grupos = agruparSelecaoPatologiaPorLocal();
  const pubalgia = _patologia.pubalgia;
  const total = pubalgia ? PUBALGIA_CIRCUITOS.reduce((n,l)=>n+pubalgia.selecoes[l].size,0) : _patologia.selecionados.size;
  const resumoLocais = [...grupos.entries()].map(([local, entradas]) => `${local || 'Sem local'} (${entradas.length})`).join(' · ');
  if (compacto) return `<div class="gcwo-coifa-actions" id="gcwoPatPublicacao">
    ${pubalgia && pubalgia.modo!=='three' && !pubalgia.confirmado && !pubalgia.guardado ? '<p class="gcwo-pubalgia-aviso" style="flex:0 0 100%;box-sizing:border-box;margin:0"><b>Confirmação clínica</b> — será pedida ao gravar, antes de disponibilizar o plano.</p>' : ''}
    <button type="button" class="gcBtnSuccess" id="gcwoPatAvancar" ${total && !_patologia.coifaSaving && (!pubalgia || (pubalgia.guardado && !_patologia.coifaInclusaoConfirmada) || !erroPubalgia(pubalgia, false)) ? '' : 'disabled'}>${_embeddedCare ? (pubalgia ? (pubalgia.guardado && !_patologia.coifaInclusaoConfirmada ? 'Confirmar acesso ao plano gravado' : 'Gravar e disponibilizar ao doente') : 'Disponibilizar ao doente') : 'Preparar plano do doente'}</button>
    ${pubalgia ? renderResumoPubalgia(pubalgia) : total ? `<span>${escHtml(resumoLocais)}</span>` : ''}
    <p id="gcwoPatGuardarErro" role="status">${escHtml(_patologia.coifaEnvioErro || (pubalgia ? erroPubalgia(pubalgia, false) : '') || (_embeddedCare && !_patologia.coifaPlanoGuardado ? _patologia.coifaErro || _patologia.coifaMensagem : '') || '')}</p>
  </div>`;
  return `
    <div class="gcwo-pat-resumo">
      <div class="gcwo-pat-resumo-head">
        <span class="gcwo-pat-resumo-tipo">${escHtml(rotuloTipoPatologia(protocolo.kind))}</span>
        <h3 class="gcwo-pat-resumo-nome">${escHtml(protocolo.name)}</h3>
      </div>
      <dl class="gcwo-pat-resumo-dados">
        <div><dt>Fase</dt><dd>${fase ? `${escHtml(fase.phase_order)}. ${escHtml(fase.name)}` : (_patologia.loading ? 'A carregar…' : 'Escolha uma fase')}</dd></div>
        <div><dt>Período</dt><dd>${fase ? escHtml(periodoFasePatologia(fase)) : '—'}</dd></div>
        ${pubalgia?'':`<div><dt>Exercícios</dt><dd>${fase ? `${total} de ${nEx == null ? '…' : nEx} do protocolo` : '—'}</dd></div>`}
      </dl>
      ${objetivos.length ? `<div class="gcwo-pat-resumo-bloco"><span>Objetivos</span><ul class="gcwo-pat-resumo-pontos">${objetivos.map(o => `<li>${escHtml(o)}</li>`).join('')}</ul></div>` : ''}
      ${evitar.length ? `<div class="gcwo-pat-resumo-bloco"><span>Evitar</span><ul class="gcwo-pat-resumo-pontos evitar">${evitar.map(c => `<li>${escHtml(c)}</li>`).join('')}</ul></div>` : ''}
      ${pubalgia ? renderResumoPubalgia(pubalgia) : ''}
      <div class="gcwo-pat-resumo-selecao" ${pubalgia?'hidden':''}>${total} exercício${total === 1 ? '' : 's'} seleccionado${total === 1 ? '' : 's'}${total ? ` — ${escHtml(resumoLocais)}` : ''}</div>
      ${_embeddedCare ? '' : `<button type="button" class="gcBtnSuccess gcBtnLg gcwo-pat-criar" id="gcwoPatAvancar" ${total ? '' : 'disabled'}>Criar plano de exercícios</button>`}
    </div>`;
}

function eProtocoloCoifa(protocolo) {
  return protocolo?.kind === 'cirurgico' && protocolo.region === 'ombro' &&
    normalizarPesquisaPatologia(protocolo.name) === 'sutura da coifa';
}

function eProtocoloBankart(protocolo) {
  return protocolo?.kind === 'cirurgico' && protocolo.region === 'ombro' &&
    normalizarPesquisaPatologia(protocolo.name) === 'reparacao de bankart com remplissage';
}

function bankartAbertoNoEditor() {
  return eProtocoloBankart(_patologia.protocolos.find(p => p.id === _patologia.protocoloId));
}

const MODIFICADORES_BANKART = [
  { key: 'bankartSlap', label: 'Reparação SLAP associada',
    default_text: 'Confirmar as restrições à carga do bicípite e à rotação externa com o braço elevado.' },
  { key: 'bankartPosterior', label: 'Reparação labral posterior associada',
    default_text: 'Confirmar os limites de rotação interna e adução horizontal, a autorização de apoio e a posição da ortótese.' },
  { key: 'bankartRevision', label: 'Cirurgia de revisão',
    default_text: 'Confirmar o calendário individual da mobilização e da carga e os limites de rotação externa prescritos pelo cirurgião.' },
  { key: 'bankartSubscapular', label: 'Subescapular desinserido e reparado',
    default_text: 'Confirmar o limite de rotação externa e a autorização para rotação interna ativa ou resistida, segundo o relatório operatório.' },
  { key: 'surgeonRestriction', label: 'Restrição específica do cirurgião', type: 'text' },
];

const EXERCICIOS_BANKART = {
  cotovelo: '3eb1a9fa-e078-4a56-9c32-84c90837900a',
  passiva: 'e62a352c-ea41-4fe2-ab52-0db7f30aca4d',
  mesa: 'd62e86a6-f614-4a2a-8ef3-4213a38b9224',
  bastao: '908f3e36-a9f4-4401-9072-a81bc3a7fe6b',
  externaAssistida: 'afb3cec5-955d-4121-8749-901f3cc15a20',
  internaAssistida: 'e84c8789-82e1-463e-b414-f3feb09caa52',
  aducao: 'd0afe97a-bace-4e48-8b01-d42465f378e5',
  externaElastico: 'e6b7bf62-26bf-4fa3-9ed0-d23d667968d3',
  externaLateral: 'f0b013d3-7542-48d6-b93d-5a849fd4d92d',
  externa90: 'c5c1c721-70fd-44eb-94ab-7761253f611c',
  interna90: 'ea3e4dab-8d27-4913-99d1-ba978c05cc38',
  internaElastico: 'ec1134a2-523c-42e8-9bb4-48ff667a9495',
  internaIsometrica: '35662c2b-3640-4540-bc3b-9f742e63781a',
  apoio: '43eded0f-e4e4-4908-889d-21d30a01b262',
  bola: '23635f06-663e-4bf7-85c9-96e02b47f13a',
  parede: '8b4f8992-654f-46be-a4d0-98b9953d2d20',
  paredePlus: 'fba32cd7-956f-4236-a43b-3ae9e3103ff2',
  bancada: '4502ed0f-2916-48b6-a96c-4424689454e0',
  solo: 'e109e17a-e4d3-4b2b-ab43-b45677d8858d',
};

const REGRAS_EXERCICIOS_BANKART = [
  { fichas: ['passiva','mesa','bastao','externaAssistida'], detalhe: 'Confirme a autorização para mobilizar o ombro e a amplitude permitida neste exercício.' },
  { fichas: ['internaAssistida','aducao'], detalhe: 'Proteção do remplissage · confirme a amplitude autorizada. Evite forçar o alongamento posterior.' },
  { fichas: ['externaElastico','externaLateral','externa90','interna90'], detalhe: 'Confirme a autorização para esta posição e tipo de resistência. Indique a amplitude e carga permitidas.' },
  { fichas: ['apoio','bola','parede','paredePlus','bancada','solo'], detalhe: 'Confirme a autorização para apoio no braço operado e indique a variante autorizada.' },
  { key: 'bankartSlap', fichas: ['cotovelo','externa90'], detalhe: 'SLAP associado · indique as restrições para o bicípite ou para a rotação externa com o braço elevado, conforme o exercício.' },
  { key: 'bankartPosterior', fichas: ['internaAssistida','aducao','apoio','bola','parede','paredePlus','bancada','solo'], detalhe: 'Reparação posterior associada · confirme o limite de movimento ou de apoio previsto para esta ficha.' },
  { key: 'bankartRevision', fichas: ['passiva','mesa','bastao','externaAssistida','externa90'], detalhe: 'Revisão · confirme o momento de início e os limites definidos para esta cirurgia.' },
  { key: 'bankartSubscapular', fichas: ['passiva','externaAssistida','externaElastico','externaLateral','externa90','internaIsometrica','internaElastico','interna90'], detalhe: 'Subescapular reparado · confirme a proteção da rotação externa ou a autorização para ativação e carga em rotação interna.' },
];

function modeloProtocoloOmbro(p) {
  if (eProtocoloCoifa(p)) return 'coifa';
  if (eProtocoloBankart(p)) return 'bankart';
  if (p?.kind !== 'cirurgico' || p.region !== 'ombro') return null;
  const nome = normalizarPesquisaPatologia(p.name);
  if (nome === 'artroplastia anatomica do ombro (tsa)') return 'tsa';
  if (nome === 'artroplastia invertida do ombro (rsa)') return 'rsa';
  return null;
}

function modeloOmbroAtual() {
  return modeloProtocoloOmbro(_patologia.protocolos.find(p => p.id === _patologia.protocoloId));
}

function faseParaDoenteOmbro(fase, modelo) {
  if (modelo === 'coifa') return faseParaDoenteCoifa(fase);
  if (modelo === 'bankart') return faseParaDoenteBankart(fase);
  return fase;
}

const restricaoCirurgiaoArtroplastia = { key: 'surgeonRestriction', label: 'Restrição específica do cirurgião', type: 'text' };
const tuberosidades = { key: 'tuberosidades', label: 'Fratura com tuberosidades reparadas', default_text: 'Confirmar consolidação e autorização antes de iniciar elevação ativa ou rotação externa ativa.' };
const glenoide = { key: 'glenoide', label: 'Reconstrução ou enxerto glenoideu', default_text: 'Confirmar a autorização para apoio de peso e a progressão de cargas.' };
const subescapular = { key: 'subescapularArtroplastia', label: 'Subescapular reparado', default_text: 'Confirmar o limite de rotação externa e a autorização para rotação interna contra resistência.' };

const MODIFICADORES_ARTROPLASTIA = {
  tsa: [
    { ...subescapular, label: 'Tenotomia ou desinserção do subescapular com reparação' },
    { key: 'osteotomia', label: 'Osteotomia do tubérculo menor', default_text: 'Confirmar consolidação radiográfica antes de introduzir rotação interna resistida e verificar o limite operatório de rotação externa.' },
    { key: 'viaPoupadora', label: 'Via poupadora do subescapular', default_text: 'Confirmar os limites operatórios antes de alterar a proteção e a progressão do protocolo-base.' },
    tuberosidades, glenoide,
    { key: 'coifaReparada', label: 'Reparação associada da coifa', default_text: 'Respeitar as restrições da reparação da coifa antes de progredir mobilidade ativa ou resistência.' },
    restricaoCirurgiaoArtroplastia,
  ],
  rsa: [
    subescapular, tuberosidades, glenoide,
    { key: 'revisao', label: 'Cirurgia de revisão ou osso de má qualidade', default_text: 'Confirmar o calendário individual de mobilidade, apoio e carga.' },
    { key: 'deltoide', label: 'Deltóide desinserido e reparado', default_text: 'Confirmar autorização para ativação, elevação e carga do deltóide.' },
    { key: 'transferencia', label: 'Transferência tendinosa', default_text: 'Respeitar a posição da ortótese e iniciar a reeducação da transferência com supervisão clínica.' },
    { key: 'instabilidade', label: 'Instabilidade documentada', default_text: 'Confirmar a duração das restrições à extensão, adução e rotação interna combinadas.' },
    restricaoCirurgiaoArtroplastia,
  ],
};

function regrasExercicioArtroplastia(id, modelo) {
  const ex = _state.exercisesCatalog.find(e => e.id === id);
  const nome = normalizarPesquisaPatologia(ex?.name);
  const fase = _patologia.fases.find(f => f.id === _patologia.faseId);
  const semana = semanasPosCirurgiaPatologia();
  const modificadores = _patologia.surgicalModifiers;
  const regras = [];
  if (/bastao/.test(nome) && (fase?.phase_order === 1 || (semana ?? fase?.anchor_from ?? 0) < 8)) {
    regras.push({ bloqueado: true, detalhe: 'Bastão indisponível na fase de proteção e antes da semana 8.' });
  }
  if (modelo === 'tsa' && /rotacao interna.*(elastico|resist|isometr)/.test(nome) && (fase?.phase_order <= 2 || (semana ?? fase?.anchor_from ?? 0) < 12)) {
    regras.push({ bloqueado: true, detalhe: 'Rotação interna resistida indisponível nas primeiras duas fases e antes da semana 12.' });
  }
  if (modelo === 'rsa' && /atras das costas|mao atras/.test(nome)) {
    const minimo = modificadores.instabilidade ? 16 : 12;
    regras.push({ key: 'instabilidade', bloqueado: (semana ?? fase?.anchor_from ?? 0) < minimo,
      detalhe: 'Confirme autorização individual para movimento atrás das costas e indique a amplitude permitida.' });
  }
  const distal = /^(mobilidade (cervical|de mao)|flexao\/extensao do cotovelo)/.test(nome);
  const protecao = fase?.phase_order === 1 || (semana != null && semana < 6);
  const mobilidadeProtegida = /prom|pendular|pendulares|deslizamento na mesa|assistid/.test(nome);
  if (!distal && protecao && !mobilidadeProtegida &&
      /elevacao|flexao.*ombro|abducao|rotacao|isometr|remada|parede|apoio/.test(nome)) {
    regras.push({ bloqueado: true, detalhe: 'Esta ficha de ativação, resistência ou apoio fica indisponível na fase de proteção.' });
  }
  if (!distal && protecao && modificadores.transferencia &&
      /rotacao interna|aducao/.test(nome)) {
    regras.push({ key: 'transferencia', bloqueado: true, detalhe: 'Transferência tendinosa · este movimento fica indisponível na fase de proteção.' });
  }
  if (!distal) {
    for (const opt of MODIFICADORES_ARTROPLASTIA[modelo]) {
      if (modificadores[opt.key]) {
        regras.push({ key: opt.key, detalhe: opt.type === 'text'
          ? ('Respeite a restrição do cirurgião. ' + (_patologia.surgicalModifiersText[opt.key] || ''))
          : opt.default_text });
      }
    }
    if (!regras.length) regras.push({ detalhe: 'Confirme a autorização para este exercício e indique a amplitude ou a carga permitida.' });
  }
  return regras;
}

function regrasExercicioPatologia(id) {
  const modelo = modeloOmbroAtual();
  if (MODIFICADORES_ARTROPLASTIA[modelo]) return regrasExercicioArtroplastia(id, modelo);
  if (bankartAbertoNoEditor()) {
    return REGRAS_EXERCICIOS_BANKART.filter(regra => (!regra.key || _patologia.surgicalModifiers[regra.key]) &&
      regra.fichas.some(ficha => EXERCICIOS_BANKART[ficha] === id));
  }
  return regrasExercicioCoifa(id);
}

const COIFA_FLEXAO_COTOVELO = '3eb1a9fa-e078-4a56-9c32-84c90837900a';

const COIFA_MOBILIDADE_PROTEGIDA = ['7b3e8df2-0afc-48c3-b13a-74e3f7d574a7', 'e62a352c-ea41-4fe2-ab52-0db7f30aca4d'];
const COIFA_AUTORIZACOES_POR_FASE = [
  { fase: 1, ids: COIFA_MOBILIDADE_PROTEGIDA,
    detalhe: 'Confirmo que a mobilização do ombro está autorizada nesta fase.' },
  { fase: 2, ids: ['4792ce62-8eae-45c3-bcbb-518439ac6a34'],
    detalhe: 'Confirmo que o doente pode iniciar a elevação ativa do ombro.' },
  { fase: 3, ids: ['723425b9-b485-4219-a749-31d8fb687431'],
    detalhe: 'Confirmo que está autorizado o apoio com baixa carga no braço operado.' },
];

const REGRAS_EXERCICIOS_COIFA = [
  { key: 'bicepsTenodesis', ids: [COIFA_FLEXAO_COTOVELO],
    detalhe: 'Tenodese · indique se o cotovelo se move com ajuda ou ativamente e se é permitida carga.' },
  { key: 'subscapular', ids: ['37456953-6f3b-4071-bfdf-7f7e21360d95', 'c5c1c721-70fd-44eb-94ab-7761253f611c'],
    detalhe: 'Subescapular · confirme a autorização e escreva o limite de rotação externa.' },
  { key: 'subscapular', ids: ['ec1134a2-523c-42e8-9bb4-48ff667a9495'],
    detalhe: 'Subescapular · confirme a autorização para rotação interna contra resistência e indique o limite aplicável.' },
  { key: 'extensiveOrRevision', ids: COIFA_MOBILIDADE_PROTEGIDA,
    detalhe: 'Rotura extensa ou revisão · confirme se a mobilização do ombro está autorizada e em que condições.' },
];

function regrasExercicioCoifa(id) {
  const regras = REGRAS_EXERCICIOS_COIFA.filter(regra => _patologia.surgicalModifiers[regra.key] && regra.ids.includes(id));
  const fase = _patologia.fases.find(f => f.id === _patologia.faseId);
  if (id === COIFA_FLEXAO_COTOVELO && _patologia.surgicalModifiers.bicepsTenodesis &&
      modeloOmbroAtual() === 'coifa' && fase?.phase_order === 1) {
    return [{ bloqueado: true, detalhe: 'Flexão/extensão ativa do cotovelo excluída na fase de Proteção com tenodese bicipital.' }];
  }
  if (modeloOmbroAtual() === 'coifa' && !regras.length) {
    const autorizacao = COIFA_AUTORIZACOES_POR_FASE.find(regra => regra.fase === fase?.phase_order && regra.ids.includes(id));
    if (autorizacao) return [{ ...autorizacao, confirmacaoClinica: true }];
  }
  return regras;
}

function confirmacaoExercicioCoifa(id) {
  return _patologia.coifaConfirmacoes?.[_patologia.faseId]?.[id] || '';
}

function renderConfirmacaoExercicioCoifa(ex, marcado) {
  if (!ombroEmSeguimento() && !bankartAbertoNoEditor() && !_patologia.biblioteca) return '';
  const regras = regrasExercicioPatologia(ex.id);
  if (!regras.length) return '';
  const bloqueios = regras.filter(regra => regra.bloqueado);
  if (bloqueios.length) return `<span class="gcwo-pat-clinical-note">Indisponível · ${bloqueios.map(r => escHtml(r.detalhe)).join(' ')}</span>`;
  if (_patologia.biblioteca) return `<span class="gcwo-pat-clinical-note">${regras.map(r => escHtml(r.detalhe)).join(' ')}</span>`;
  const instrucao = confirmacaoExercicioCoifa(ex.id);
  if (regras.every(regra => regra.confirmacaoClinica)) {
    return marcado
      ? `<label class="gcwo-pat-restricao-texto"><input type="checkbox" data-coifa-confirmar="${escAttr(ex.id)}" ${instrucao ? 'checked' : ''}> ${escHtml(regras[0].detalhe)}</label>`
      : '<span class="gcwo-pat-optional-tag">Requer autorização clínica</span>';
  }
  return `<span class="gcwo-pat-optional-tag">${instrucao ? 'Condições confirmadas' : 'Requer confirmação'}</span>
    ${marcado ? `<label class="gcwo-field gcwo-pat-restricao-texto">
      <span>${regras.map(r => escHtml(r.detalhe)).join(' ')}</span>
      <textarea data-coifa-confirmar="${escAttr(ex.id)}" rows="2" maxlength="600"
        placeholder="Escreva a instrução autorizada para o doente.">${escHtml(typeof instrucao === 'string' ? instrucao : '')}</textarea>
    </label>` : ''}`;
}

function ombroEmSeguimento() {
  if (_patologia.biblioteca || !_state.patient?.id || !_state.clinicId) return false;
  const protocolo = _patologia.protocolos.find(p => p.id === _patologia.protocoloId);
  return modeloProtocoloOmbro(protocolo);
}

async function carregarRevisoesCoifa(alvo) {
  const patientId = _state.patient.id, clinicId = _state.clinicId;
  const protocoloId = alvo.protocoloId;
  const { data, error } = await window.sb.from(`wo_${modeloOmbroAtual()}_reviews`)
    .select('id,surgery_date,operated_side,phase_id,settings,created_at')
    .eq('patient_id', patientId).eq('clinic_id', clinicId)
    .order('created_at', { ascending: false }).order('id', { ascending: false });
  if (_patologia !== alvo || alvo.protocoloId !== protocoloId || _state.patient?.id !== patientId || _state.clinicId !== clinicId) return false;
  alvo.coifaRevisoes = data || [];
  alvo.coifaErro = error ? 'Não foi possível carregar as revisões anteriores. Reabra o protocolo para tentar novamente.' : '';
  return !error;
}

function revisaoAtualCoifa(alvo) {
  return alvo.coifaRevisoes?.find(row => row.surgery_date === alvo.dataCirurgia && row.operated_side === alvo.coifaLado);
}

async function recuperarRevisaoCoifa(alvo = _patologia) {
  if (alvo.dataCirurgia) alvo.dataCirurgiaPendente = undefined;
  alvo.dataCirurgiaFeedback = '';
  alvo.dataCirurgiaErro = false;
  const anterior = revisaoAtualCoifa(alvo);
  if (!anterior && _embeddedCare && (!alvo.dataCirurgia || !alvo.coifaLado)) {
    renderPatologiaBody();
    return;
  }
  const dados = anterior?.settings || {};
  alvo.surgicalModifiers = { ...dados.modifiers };
  alvo.surgicalModifiersText = { ...dados.restrictions };
  alvo.coifaInstrucao = dados.patient_instruction || '';
  alvo.coifaConfirmacoes = structuredClone(dados.exercise_confirmations || {});
  alvo.coifaMensagem = '';
  const fase = alvo.fases.find(f => f.id === anterior?.phase_id) ||
    alvo.fases.find(f => f.phase_order === dados.phase_order) || faseInicialPatologia();
  if (!fase) return;
  const protocoloId = alvo.protocoloId;
  for (let i = 0; i < 100 && !_state.catalogLoaded && _patologia === alvo && alvo.protocoloId === protocoloId; i++) {
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  if (_patologia !== alvo || alvo.protocoloId !== protocoloId) return;
  await carregarExerciciosFasePatologia(fase.id);
  if (_patologia !== alvo || alvo.faseId !== fase.id || revisaoAtualCoifa(alvo)?.id !== anterior?.id) return;
  if (!Array.isArray(dados.exercises)) return;
  alvo.selecionados.clear();
  for (const id of dados.exercises) {
    if (!_state.exercisesCatalog.some(ex => ex.id === id) || alvo.selecionados.has(id) ||
        regrasExercicioPatologia(id).some(regra => regra.bloqueado)) continue;
    definirSelecaoExercicioPatologia(id);
    const guardada = dados.doses?.[id];
    if (doseProtocoloCompleta(guardada?.dose)) {
      Object.assign(alvo.selecionados.get(id), {prescription_defaults:guardada.dose, doseInstruction:guardada.instruction});
    }
    if (!alvo.exercicios.some(row => row.exercise_id === id)) alvo.adicionadosCatalogo.push(id);
  }
  renderPatologiaBody();
}

function dadosRevisaoCoifa(fase) {
  return {
    phase_order: fase.phase_order,
    phase_name: fase.name,
    modifiers: _patologia.surgicalModifiers,
    restrictions: _patologia.surgicalModifiersText,
    patient_instruction: (_patologia.coifaInstrucao || '').trim(),
  };
}

async function guardarRevisaoCoifa() {
  const alvo = _patologia;
  const fase = alvo.fases.find(f => f.id === alvo.faseId);
  if (!fase || alvo.coifaSaving || alvo.coifaErro || !alvo.dataCirurgia || alvo.dataCirurgia > isoHoje() || !alvo.coifaLado) return;
  const anterior = revisaoAtualCoifa(alvo);
  const dados = dadosRevisaoCoifa(fase);
  const settings = { ...dados, exercises: [...alvo.selecionados.keys()], exercise_confirmations: alvo.coifaConfirmacoes,
    doses: Object.fromEntries([...alvo.selecionados].map(([id, info]) => [id, { dose: info.prescription_defaults, instruction: info.doseInstruction || '' }])) };
  const fingerprint = JSON.stringify([alvo.dataCirurgia, alvo.coifaLado, fase.id, settings]);
  if (anterior && alvo.revisaoGuardadaFingerprint === fingerprint) return true;
  const protocolId = alvo.protocoloId;
  alvo.coifaSaving = true;
  if (!_embeddedCare) renderPatologiaBody();
  try {
    const {data: revisao, error} = await window.sb.from(`wo_${modeloOmbroAtual()}_reviews`).insert({
      patient_id: _state.patient.id, clinic_id: _state.clinicId,
      surgery_date: alvo.dataCirurgia, operated_side: alvo.coifaLado, phase_id: fase.id,
      previous_id: anterior?.id || null, settings,
    }).select('id,surgery_date,operated_side,phase_id,settings,created_at').single();
    if (_patologia !== alvo || alvo.protocoloId !== protocolId) return;
    if (error) {
      alvo.coifaMensagem = error.code === '23505'
        ? 'Já existe uma revisão mais recente. Reabra o protocolo antes de guardar.'
        : 'Não foi possível guardar a revisão.';
      return;
    }
    if (!revisao) return false;
    alvo.coifaRevisoes.unshift(revisao);
    alvo.revisaoGuardadaFingerprint = fingerprint;
    alvo.coifaMensagem = _embeddedCare ? '' : 'Revisão clínica guardada.';
    alvo.coifaEnvioErro = '';
    return true;
  } catch {
    alvo.coifaMensagem = 'Não foi possível confirmar a gravação. Reabra o protocolo para verificar.';
  } finally {
    alvo.coifaSaving = false;
    if (_patologia === alvo && (!_embeddedCare || alvo.coifaMensagem)) renderPatologiaBody();
  }
}

async function guardarDataCirurgia(event) {
  event.preventDefault();
  const alvo = _patologia;
  const campo = event.currentTarget.elements.namedItem('dataCirurgia');
  const data = campo.value;
  const anterior = revisaoAtualCoifa(alvo);
  if (!data || !campo.validity.valid || alvo.coifaSaving || alvo.coifaCarregando) return;

  if (data === alvo.dataCirurgia && anterior) return;
  const dataAnterior = alvo.dataCirurgia;
  const protocoloId = alvo.protocoloId;
  alvo.dataCirurgiaFeedback = '';
  alvo.dataCirurgiaErro = false;
  alvo.dataCirurgiaPendente = data;

  try {
    if (anterior) {
      alvo.coifaSaving = true;
      renderPatologiaBody();
      const {data: confirmada, error} = await window.sb.rpc('correct_shoulder_surgery_date', {
        p_protocol: modeloOmbroAtual(), p_patient_id: _state.patient.id, p_clinic_id: _state.clinicId,
        p_review_id: anterior.id, p_previous_date: dataAnterior, p_new_date: data,
      });
      if (_patologia !== alvo || alvo.protocoloId !== protocoloId) return;
      if (error || !confirmada) {
        const mensagem = error?.code === '23505'
          ? 'Já existe uma cirurgia desse lado nessa data. Escolha-a em «Cirurgia registada».'
          : 'Não foi possível guardar a data. Verifique a data ou reabra o protocolo.';
        throw new Error(mensagem);
      }
      for (const revisao of alvo.coifaRevisoes) {
        if (revisao.surgery_date === dataAnterior && revisao.operated_side === anterior.operated_side) revisao.surgery_date = data;
      }
    } else {
      alvo.dataCirurgia = data;
      if (!await guardarRevisaoCoifa()) {
        alvo.dataCirurgia = dataAnterior;
        throw new Error(alvo.coifaMensagem || 'Selecione o lado e uma fase antes de guardar a data.');
      }
    }
    alvo.dataCirurgia = data;
    alvo.dataCirurgiaPendente = undefined;
    alvo.dataCirurgiaFeedback = 'Data da cirurgia guardada.';
  } catch (error) {
    alvo.dataCirurgiaErro = true;
    alvo.dataCirurgiaFeedback = error.message || 'Não foi possível guardar a data da cirurgia.';
  } finally {
    alvo.coifaSaving = false;
    if (_patologia === alvo && alvo.protocoloId === protocoloId) renderPatologiaBody();
  }
}

function renderControlosCirurgiaCoifa(protocolo, mostrarComparacao = true) {
  const { coifaLado, coifaCarregando, coifaSaving, dataCirurgia } = _patologia;
  const disabled = coifaCarregando || coifaSaving ? 'disabled' : '';
  const editarData = !!_embeddedCare;
  const valorData = _patologia.dataCirurgiaPendente ?? dataCirurgia ?? '';
  const controloData = `<label class="gcwo-coifa-data">
    <span>Data da cirurgia</span>
    <input type="date" id="gcwoPatDataCirurgia" name="dataCirurgia" value="${escAttr(valorData)}" max="${escAttr(isoHoje())}" ${editarData ? 'required' : ''} ${disabled}>
  </label>`;
  return `<div class="gcwo-coifa-controlos">
    <fieldset class="gcwo-coifa-lado" ${disabled}>
      <legend>Ombro operado</legend>
      <div class="gcwo-coifa-segmentos">
        ${['Esquerdo', 'Direito'].map(lado => `<label>
          <input type="radio" name="gcwoCoifaLado" value="${lado}" ${lado === coifaLado ? 'checked' : ''}>
          <span>${lado}</span>
        </label>`).join('')}
      </div>
    </fieldset>
    ${editarData ? `<form id="gcwoPatDataForm" class="gcwo-pat-date-form">
      ${controloData}
      <button type="submit" class="gcBtnPrimary" ${disabled || (!valorData || valorData === dataCirurgia || !coifaLado || !_patologia.faseId ? 'disabled' : '')}>${coifaSaving ? 'A guardar…' : 'Guardar data'}</button>
    </form>` : controloData}
    ${mostrarComparacao ? renderComparacaoCoifa(protocolo) : ''}
  </div>
  ${editarData ? `<p id="gcwoPatDataFeedback" role="status" class="${_patologia.dataCirurgiaErro ? 'gcwo-pat-date-error' : ''}">${escHtml(_patologia.dataCirurgiaFeedback || '')}</p>` : ''}
  ${_embeddedCare && (!coifaLado || !dataCirurgia) ? '<p class="gcwo-muted">Indique o lado operado e a data da cirurgia para guardar o plano.</p>' : ''}`;
}

function renderSeguimentoCoifa(protocolo = null) {
  const alvo = _patologia;
  const anterior = revisaoAtualCoifa(alvo);
  const historico = (alvo.coifaRevisoes || []).filter(r => r.surgery_date === alvo.dataCirurgia && r.operated_side === alvo.coifaLado);
  const cirurgias = (alvo.coifaRevisoes || []).filter((row, i, rows) =>
    rows.findIndex(r => r.surgery_date === row.surgery_date && r.operated_side === row.operated_side) === i);
  const data = value => String(value || '').slice(0, 10).split('-').reverse().join('/');
  const compacto = !!protocolo;
  const semanas = semanasPosCirurgiaPatologia();
  const faseValidada = anterior
    ? `<p>Última fase validada · <strong>${escHtml(anterior.settings.phase_name || '')}</strong> · ${escHtml(data(anterior.created_at))}</p>`
    : '';
  const seletorCirurgia = (cirurgias.length > 1 || (cirurgias.length && (!compacto || !anterior)))
    ? `<label class="gcwo-pat-surgery-selector">Cirurgia registada <select id="gcwoCoifaAnterior" ${alvo.coifaSaving ? 'disabled' : ''}><option value="">Escolher</option>${cirurgias.map(r =>
        `<option value="${escAttr(r.id)}" ${r.id === anterior?.id ? 'selected' : ''}>${escHtml(r.operated_side)} · ${escHtml(data(r.surgery_date))}</option>`).join('')}</select></label>`
    : '';
  const historicoPlano = anterior ? `<button type="button" class="gcBtnGhost" id="gcwoCoifaPlanos">${compacto ? 'Histórico do plano' : 'Histórico do plano do doente'}</button>` : '';
  const revisoes = historico.length > 1 ? `<details class="gcwo-pat-review-history"><summary>Histórico de revisões</summary><ul>${historico.map(r =>
    `<li>${escHtml(data(r.created_at))} · ${escHtml(r.settings.phase_name || '')}${r.settings.patient_instruction ? ` — ${escHtml(r.settings.patient_instruction)}` : ''}</li>`).join('')}</ul></details>` : '';
  const feedback = alvo.coifaErro || alvo.coifaMensagem;
  if (compacto) return `
    <div class="gcwo-pat-followup-summary">
      ${semanas != null ? `<span class="gcwo-pat-postop">${semanas} sem. pós-operatórias</span>` : ''}
      ${faseValidada}
      ${seletorCirurgia}
    </div>
    <div class="gcwo-pat-followup-actions">
      ${renderComparacaoCoifa(protocolo)}
      ${historicoPlano}
      ${revisoes}
    </div>
    ${feedback ? `<p class="gcwo-pat-followup-feedback" role="status">${escHtml(feedback)}</p>` : ''}`;

  return `<section class="gcwo-coifa-seguimento" aria-label="Seguimento cirúrgico">
    ${seletorCirurgia}
    ${historicoPlano}
    ${faseValidada}
    ${revisoes}
    ${semanas != null ? `<span class="gcwo-muted">${semanas} sem. pós-operatórias</span>` : ''}
    ${feedback ? `<p role="status">${escHtml(feedback)}</p>` : ''}
  </section>`;
}

const COIFA_CUIDADOS_CASA = {
  title: 'No dia a dia',
  text: 'Vista primeiro a manga do braço operado e retire-a no fim ao despir-se. Apoie o antebraço numa almofada ao dormir, conforme a orientação da equipa. Ao levantar-se da cadeira, evite apoiar-se no braço operado.',
};
const COIFA_EMERGENCIA = {
  title: 'Quando ligar 112',
  text: 'Ligue 112 se tiver dor no peito ou dificuldade respiratória grave.',
};

function faseParaDoenteBankart(fase) {
  if (fase?.phase_order !== 1) return fase;
  return { ...fase, data: { ...fase.data, recomendacoes: [
    ...(fase.data?.recomendacoes || []),
    { title: 'Vestir e dormir', text: 'Vista primeiro a manga do braço operado e retire-a no fim ao despir-se. Ao dormir, apoie o antebraço numa almofada, conforme lhe foi indicado.' },
  ] } };
}

function faseParaDoenteCoifa(fase) {
  if (!fase) return fase;
  const recomendacoes = fase.data?.recomendacoes || [];
  const protecao = {
    'O seu plano': 'Faça apenas os exercícios que lhe foram ensinados. Mova-se devagar e respeite os limites indicados.',
    'Proteção da cirurgia': 'Use a ortótese conforme a indicação da equipa, também durante o sono se lhe foi indicado. A equipa indica quando pode avançar.',
    'Cuidados nesta fase': 'Não levante o braço operado por si nem faça força com ele. Não o use para se apoiar, puxar, empurrar ou levantar objetos. Evite movimentos bruscos e respeite a amplitude indicada.',
  };
  const cuidadosFase = {
    2: 'Mova o braço devagar, com a ajuda indicada e até ao limite marcado. Não force o movimento, não encolha o ombro para subir mais e não acrescente pesos ou elásticos por iniciativa própria.',
    3: 'Use apenas a resistência indicada e faça os movimentos sem balanço. Use o braço operado para se apoiar só se a equipa tiver autorizado. Se a dor aumentar e se mantiver após o exercício, pare e contacte a equipa.',
    4: 'Use a posição, a altura e a carga indicadas. A parede e a bancada exigem esforços diferentes. Aumente a carga ou o trabalho acima da cabeça apenas quando a equipa lhe indicar.',
    5: 'Retome as tarefas por etapas, segundo o plano combinado. Antes de voltar à competição ou a tarefas pesadas ou de risco, confirme com a equipa se já pode fazê-las.',
  };
  const texto = fase.phase_order === 1 ? recomendacoes.map(item =>
    item.title === 'No dia a dia' ? COIFA_CUIDADOS_CASA :
      protecao[item.title] ? { ...item, text: protecao[item.title] } : item) : recomendacoes.map(item =>
    item.title === 'Cuidados nesta fase' && cuidadosFase[fase.phase_order] ? { ...item, text: cuidadosFase[fase.phase_order] } : item);
  return { ...fase, data: { ...fase.data, recomendacoes: [...texto, COIFA_EMERGENCIA] } };
}

function resumoItemCoifa(item) {
  const series = item.duration_series?.length ? item.duration_series.map(s => `${s.duration_sec} s`)
    : (item.series || []).map(s => s.load == null ? `${s.reps} rep.` : `${s.reps} rep. · ${s.load} kg`);
  return `<li><strong>${escHtml(item.name || '')}</strong>${series.length ? ` — ${escHtml(series.join(' / '))}` : ''}
    ${item.prescription_note ? `<p>${escHtml(item.prescription_note)}</p>` : ''}</li>`;
}

function abrirPreviaPlanoCoifa(pendente, onConfirm) {
  const alvo = _patologia;
  const dialog = document.createElement('dialog');
  dialog.className = 'gcwo-coifa-comparacao';
  dialog.innerHTML = `<h3>Pré-visualizar plano do doente</h3>
    ${pendente.recommendations.map(r => `<p><strong>${escHtml(r.title)}</strong> — ${escHtml(r.text)}</p>`).join('')}
    ${pendente.grupos.map(g => `<h4>${escHtml(g.local || 'Sem local')}</h4><ul>${g.items.map(resumoItemCoifa).join('')}</ul>`).join('')}
    <form method="dialog" class="gcwo-coifa-actions">
      <button value="cancel" class="gcBtnGhost" autofocus>Voltar</button>
      <button value="confirm" class="gcBtnSuccess">Colocar no plano</button>
    </form>`;
  dialog.addEventListener('close', () => {
    dialog.remove();
    if (dialog.returnValue === 'confirm' && _patologia === alvo) onConfirm();
  }, { once: true });
  document.getElementById('gcwoPatLayout').append(dialog);
  dialog.showModal();
}

function raizRevisaoCoifa(alvo) {
  const episodio = (alvo.coifaRevisoes || []).filter(r => r.surgery_date === alvo.dataCirurgia && r.operated_side === alvo.coifaLado);
  return episodio.at(-1);
}

async function abrirHistoricoPlanoCoifa() {
  const dialog = document.createElement('dialog');
  dialog.className = 'gcwo-coifa-comparacao';
  dialog.innerHTML = '<form method="dialog"><button class="gcBtnGhost">Fechar</button></form><h3>Histórico do plano do doente</h3><div data-planos>A carregar…</div>';
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  const result = dialog.querySelector('[data-planos]');
  document.getElementById('gcwoPatLayout').append(dialog);
  dialog.showModal();
  try {
    const { data, error } = await window.sb.from(`wo_${modeloOmbroAtual()}_plan_history`).select('sessions,saved_at')
      .eq('review_id', raizRevisaoCoifa(_patologia).id).order('saved_at', { ascending: false }).limit(30);
    if (!dialog.isConnected) return;
    if (error) throw error;
    result.innerHTML = data.length ? data.map((plano, index) => {
      const texto = plano.sessions.map(s => `<h4>${escHtml(s.date || '')} · ${escHtml(s.local || 'Sem local')}</h4>
        <ul>${(s.items || []).map(resumoItemCoifa).join('')}</ul>
        <details><summary>Orientação enviada</summary>${(s.recommendations || []).map(r =>
          `<p><strong>${escHtml(r.title)}</strong> — ${escHtml(r.text)}</p>`).join('')}</details>`).join('');
      return `<details ${index === 0 ? 'open' : ''}><summary>${escHtml(new Date(plano.saved_at).toLocaleString('pt-PT', { timeZone: 'Europe/Lisbon' }))}</summary>
        ${texto || '<p>Os exercícios foram retirados do plano ativo.</p>'}</details>`;
    }).join('') : 'Ainda não há planos publicados para esta cirurgia.';
  } catch {
    result.textContent = 'Não foi possível carregar o histórico.';
  }
}

function escolherDoenteParaProtocoloOmbro() {
  const modo = modeloOmbroAtual();
  const host = document.getElementById('gcwoPatLayout');
  const dialog = document.createElement('dialog');
  dialog.className = 'gcwo-coifa-comparacao';
  dialog.setAttribute('aria-label', 'Escolher doente para o plano de exercícios');
  dialog.innerHTML = `<form method="dialog"><button class="gcBtnGhost">Fechar</button></form>
    <h3>Escolher doente</h3>${patientPickerHtml()}`;
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  host.append(dialog);
  dialog.showModal();
  wirePatientPicker({ focus: true, onChoose: (doente, clinicId) => {
    if (!clinicId) { window.alert('Este doente não tem uma clínica ativa identificada.'); return; }
    dialog.close();
    openPatientCare(doente.id, clinicId, modo);
  } });
}

function selecionarSugestoesOmbro() {
  if (_patologia.biblioteca || _patologia.loading) return;
  _patologia.coifaPlanoGuardado = false;
  for (const row of _patologia.exercicios) {
    if (_patologia.selecionados.has(row.exercise_id) || regrasExercicioPatologia(row.exercise_id).length ||
        !_state.exercisesCatalog.some(ex => ex.id === row.exercise_id)) continue;
    definirSelecaoExercicioPatologia(row.exercise_id);
  }
  renderPatologiaBody();
}

function renderFaseCoifa() {
  const alvo = _patologia;
  const fase = alvo.fases.find(f => f.id === alvo.faseId);
  if (!fase) return '';
  const d = fase.data || {};
  const doente = alvo.coifaMostrarDoente;
  const podeEditarFase = modeloOmbroAtual() !== 'coifa';
  const faseDoente = faseParaDoenteOmbro(fase, modeloOmbroAtual());
  const lista = itens => `<ul>${(itens || []).map(item => `<li>${escHtml(item.label || item.texto || item)}</li>`).join('')}</ul>`;
  const entorse = faseEntorseAtual();
  const desafios = entorse?.phase_order === 3;
  const detalhe = (titulo, itens) => itens?.length ? `<details ${entorse && titulo.startsWith('Critérios de') ? 'open' : ''}><summary>${titulo}</summary>${lista(itens)}</details>` : '';
  const podeGuardar = alvo.dataCirurgia && alvo.dataCirurgia <= isoHoje() && alvo.coifaLado && !alvo.coifaErro && !alvo.coifaSaving && !alvo.coifaCarregando && !alvo.loading;
  return `<h3>${escHtml(fase.name)}</h3>
    <div class="gcwo-coifa-actions">
      <button type="button" class="gcBtnGhost" data-coifa-vista="clinica" aria-pressed="${!doente}">Equipa clínica</button>
      <button type="button" class="gcBtnGhost" data-coifa-vista="doente" aria-pressed="${!!doente}">Texto para o doente</button>
      ${ombroEmSeguimento() && !_embeddedCare ? `<button type="button" class="gcBtnSuccess" id="gcwoCoifaGuardar" ${podeGuardar ? '' : 'disabled'}>Guardar revisão clínica</button>` : ''}
    </div>
    ${doente ? `<div class="gcwo-pat-fase-detalhe">
      ${ombroEmSeguimento() ? `<label class="gcwo-field">Instruções individuais a partilhar (opcional)
        <textarea id="gcwoCoifaInstrucao" rows="3" maxlength="1500" placeholder="Indique o limite de movimento, a ortótese ou como ajudar o braço.">${escHtml(alvo.coifaInstrucao || '')}</textarea></label>` : ''}
      ${renderRecomendacoesFase({ ...fase, data: { ...faseDoente.data, recomendacoes_clinicas: [] } })}
    </div>` : `
      ${renderModificadoresCirurgicosPatologia({ consulta: alvo.biblioteca })}
      ${_embeddedCare && ombroEmSeguimento() && Object.values(alvo.surgicalModifiers).some(Boolean)
        ? `<label class="gcwo-field">Indicações individuais para o doente (opcional)
          <textarea id="gcwoCoifaInstrucao" rows="2" maxlength="1500">${escHtml(alvo.coifaInstrucao || '')}</textarea></label>` : ''}
      <div class="gcwo-coifa-columns">
        <section class="gcwo-pat-fase-detalhe"><div class="gcwo-coifa-exercise-head"><h4>Exercícios da fase</h4>
          ${alvo.biblioteca ? (podeEditarFase
            ? `<button type="button" class="gcBtnPrimary" data-pat-adicionar-fase ${alvo.loading || !_state.catalogLoaded || alvo.erro ? 'disabled' : ''}>+ Adicionar exercícios</button>` : '')
            : `<button type="button" class="gcBtnGhost gcwo-procurar-catalogo" id="gcwoPatAdicionarExercicio">
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="10.8" cy="10.8" r="6.3"/><path d="m16 16 4 4"/></svg>
              Procurar no catálogo</button>`}
        </div>
          ${!alvo.biblioteca ? `<div class="gcwo-coifa-actions">
            <button type="button" class="gcBtnGhost" id="gcwoCoifaSelecionarSugestoes" ${desafios || circuitosPubalgia() ? 'hidden disabled' : ''} ${alvo.loading ? 'disabled' : ''}>Selecionar sugestões disponíveis</button>
            <span>${alvo.selecionados.size} selecionados · ${desafios ? 'marque apenas as tarefas autorizadas' : 'desmarque o que quer retirar'}</span>
          </div>` : '<p>Opções para seleção clínica. A dose é definida na prescrição.</p>'}
          ${botoesPubalgia()}
          ${renderListaExerciciosPatologia()}
        </section>
        <section class="gcwo-pat-fase-detalhe"><h4>Restrições da fase</h4>
          <div id="gcwoPatCuidadosWrap">${renderCuidadosEspecificosPatologia()}</div>
          ${lista(d.contraindicacoes)}
          ${detalhe(desafios ? 'Critérios de retorno ao desporto · PAASS' : 'Critérios de progressão', d.criterios_progressao)}
          ${detalhe('Objetivos', d.objetivos)}
          ${detalhe('Permitido', d.permitido)}
          ${detalhe('Critérios detalhados', d.objetivos_serie)}
          ${detalhe('Orientações domiciliárias', d.hep)}
          ${detalhe('Trabalho na clínica', d.clinica)}
          ${detalhe('Notas clínicas', d.recomendacoes_clinicas?.map(n => n.text))}
          ${d.nota_ancora ? `<details><summary>Referência temporal</summary><p>${escHtml(d.nota_ancora)}</p></details>` : ''}
        </section>
      </div>`}
    ${alvo.biblioteca ? '<button type="button" class="gcBtnGhost" id="gcwoPatEditarBase">Editar esta fase</button>' : renderResumoProtocoloPatologia(true)}`;
}

function renderComparacaoCoifa(protocolo) {
  if (!_state.patient?.id || !_state.clinicId || !(modeloProtocoloOmbro(protocolo))) return '';
  return `<button type="button" class="gcBtnGhost" id="gcwoCompararCoifa">Comparar consultas</button>`;
}

async function abrirComparacaoCoifa() {
  const { patient, clinicId } = _state;
  const dialog = document.createElement('dialog');
  dialog.className = 'gcwo-coifa-comparacao';
  dialog.setAttribute('aria-labelledby', 'gcwoCoifaComparacaoTitulo');
  dialog.innerHTML = `
    <form method="dialog"><button class="gcBtnGhost">Fechar</button></form>
    <h3 id="gcwoCoifaComparacaoTitulo">Comparar consultas</h3>
    <p>Exame Objetivo do ombro</p>
    <div data-comparacao aria-live="polite">A carregar exames…</div>`;
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  const result = dialog.querySelector('[data-comparacao]');
  document.getElementById('gcwoPatLayout').append(dialog);
  dialog.showModal();
  const dataCirurgia = _patologia.dataCirurgia;
  const ladoOperado = _patologia.coifaLado;
  const proximaCirurgia = _patologia.coifaRevisoes?.filter(r => r.operated_side === ladoOperado &&
    r.surgery_date > dataCirurgia).map(r => r.surgery_date).sort()[0];
  let query = window.sb.from('consultation_assessments')
    .select('id,consultation_id,assessment_date,assessment_side,data')
    .eq('patient_id', patient.id).eq('clinic_id', clinicId).eq('assessment_type', 'ombro')
    .not('consultation_id', 'is', null).lte('assessment_date', isoHoje())
    .order('assessment_date', { ascending: false }).order('id');
  if (dataCirurgia) query = query.gte('assessment_date', dataCirurgia);
  if (proximaCirurgia) query = query.lt('assessment_date', proximaCirurgia);
  try {
    const { data, error } = await query;
    if (!dialog.isConnected) return;
    if (error) throw error;
    const exames = data || [];
    result.innerHTML = `
      <label>Ombro operado <select data-lado><option value="">Escolher</option><option>Direito</option><option>Esquerdo</option></select></label>
      <p>Escolhe dois exames de consultas diferentes referentes à mesma cirurgia.</p>
      <div data-exames></div>`;
    const lado = result.querySelector('[data-lado]');
    const destino = result.querySelector('[data-exames]');
    lado.addEventListener('change', () => mostrarExamesComparacaoCoifa(destino, exames, lado.value));
    lado.value = ladoOperado || '';
    lado.disabled = !!ladoOperado;
    mostrarExamesComparacaoCoifa(destino, exames, lado.value);
  } catch {
    result.textContent = 'Não foi possível carregar os exames. Fecha e volta a tentar.';
  }
}

function mostrarExamesComparacaoCoifa(destino, exames, lado) {
  destino.onchange = null;
  if (!lado) { destino.replaceChildren(); return; }
  const candidatos = exames.filter(exame =>
    normalizarPesquisaPatologia(exame.assessment_side || exame.data?.lado) === normalizarPesquisaPatologia(lado));
  if (new Set(candidatos.map(exame => exame.consultation_id)).size < 2) {
    destino.textContent = 'Ainda não há dois exames de consultas diferentes para este ombro.';
    return;
  }
  const dataExame = exame => exame.assessment_date?.split('-').reverse().join('/') || 'Sem data';
  const opcoes = candidatos.map((exame, index) =>
    `<option value="${index}">${escHtml(dataExame(exame))}${candidatos.filter(outro => outro.assessment_date === exame.assessment_date).length > 1 ? ` · exame ${index + 1}` : ''}</option>`).join('');
  destino.innerHTML = `
    <label>Exame anterior <select data-anterior><option value="">Escolher</option>${opcoes}</select></label>
    <label>Exame mais recente <select data-atual><option value="">Escolher</option>${opcoes}</select></label>
    <div data-medicoes aria-live="polite"></div>`;
  const medicoes = destino.querySelector('[data-medicoes]');
  destino.onchange = () => {
    const anterior = candidatos[destino.querySelector('[data-anterior]').value];
    const atual = candidatos[destino.querySelector('[data-atual]').value];
    if (!anterior || !atual) { medicoes.replaceChildren(); return; }
    if (anterior.consultation_id === atual.consultation_id || anterior.assessment_date > atual.assessment_date) {
      medicoes.textContent = 'Escolhe duas consultas distintas por ordem cronológica.';
      return;
    }
    const movimentos = [['flex', 'Flexão'], ['ext', 'Extensão'], ['abd', 'Abdução'], ['re', 'Rotação externa'], ['ri', 'Rotação interna']];
    const linhas = movimentos.flatMap(([key, label]) => [['a', 'ativa'], ['p', 'passiva']].map(([tipo, nome]) =>
      [`${label} ${nome}`, '°', exame => exame.rom?.[`${key}_${tipo}`]]));
    linhas.push(
      ['Dor em repouso', '/10', exame => exame.eva?.rep],
      ['Dor na atividade', '/10', exame => exame.eva?.act],
      ['Pico de dor', '/10', exame => exame.eva?.pic]
    );
    const ladoDinamometria = lado === 'Direito' ? 'd' : 'e';
    for (const [key, label] of [...movimentos, ['adu', 'Adução']]) {
      linhas.push([`Força · ${label}`, ' kg', exame => exame.dyn?.[key]?.[ladoDinamometria]]);
    }
    const temValor = valor => valor != null && String(valor).trim() !== '';
    const formatar = (valor, unidade) => temValor(valor) ? escHtml(`${valor}${unidade}`) : 'Não registado';
    const rows = linhas.map(([label, unidade, ler]) => [label, unidade, ler(anterior.data || {}), ler(atual.data || {})])
      .filter(([, , a, b]) => temValor(a) || temValor(b));
    medicoes.innerHTML = rows.length ? `
      <table><thead><tr><th scope="col">Medição</th><th scope="col">${escHtml(dataExame(anterior))}</th><th scope="col">${escHtml(dataExame(atual))}</th></tr></thead>
      <tbody>${rows.map(([label, unidade, a, b]) => `<tr><th scope="row">${escHtml(label)}</th><td>${formatar(a, unidade)}</td><td>${formatar(b, unidade)}</td></tr>`).join('')}</tbody></table>`
      : 'Sem medições de amplitude, dor ou dinamometria nestes exames.';
  };
}

function renderEtapasBankart() {
  const fases = _patologia.fases;
  if (fases.length !== 6) return fases.map(f => renderFaseCardPatologia(f, null)).join('');
  const grupos = [[fases[0]], fases.slice(1,3), [fases[3]], [fases[4]], [fases[5]]];
  return grupos.map((grupo, i) => {
    const fase = grupo.find(f => f.id === _patologia.faseId) || grupo[0];
    const atual = grupo.some(f => f.id === _patologia.faseId);
    const titulo = i === 1 ? 'Mobilidade e controlo' : fase.name;
    return `<button type="button" class="gcwo-pat-fase-card${atual ? ' on' : ''}" data-pat-fase="${escAttr(fase.id)}" aria-pressed="${atual}">
      <div class="gcwo-pat-fase-nome">${i+1}. ${escHtml(titulo)}</div>
      <div class="gcwo-pat-fase-meta">${i === 1 ? `${grupo[0].anchor_from}–${grupo[1].anchor_to} semanas · duas subfases` : escHtml(periodoFasePatologia(fase))}</div>
      ${renderContagensFasePatologia(grupo)}
    </button>`;
  }).join('');
}

function renderSubfasesBankart() {
  const fases = _patologia.fases;
  if (fases.length !== 6 || !fases.slice(1,3).some(f => f.id === _patologia.faseId)) return '';
  return `<div class="gcwo-coifa-actions" role="group" aria-label="Subfases de mobilidade">
    ${fases.slice(1,3).map(f => `<button type="button" class="gcBtnGhost" data-pat-fase="${escAttr(f.id)}"
      aria-pressed="${f.id === _patologia.faseId}">${escHtml(f.name)} · ${escHtml(periodoFasePatologia(f))}</button>`).join('')}
  </div>`;
}

function renderEtapasTsa(semanasPos) {
  const fases = _patologia.fases;
  const principal = fases.find(f => f.phase_order === 4);
  const desporto = fases.find(f => f.phase_order === 5);
  if (!principal || !desporto) return fases.map(f => renderFaseCardPatologia(f, semanasPos)).join('');
  return fases.filter(f => f !== desporto).map(f => renderFaseCardPatologia(f, semanasPos,
    f === principal && _patologia.faseId === desporto.id)).join('');
}

function renderSubfasesTsa() {
  const fases = _patologia.fases.filter(f => [4, 5].includes(f.phase_order));
  if (fases.length !== 2 || !fases.some(f => f.id === _patologia.faseId)) return '';
  return `<div class="gcwo-coifa-actions" role="group" aria-label="Regresso à atividade">
    ${fases.map(f => `<button type="button" class="gcBtnGhost" data-pat-fase="${escAttr(f.id)}"
      aria-pressed="${f.id === _patologia.faseId}">${f.phase_order === 4 ? 'Função e atividade' : 'Regresso ao desporto'}</button>`).join('')}
  </div>`;
}

function renderFasesPatologia() {
  if (_patologia.loading && !_patologia.fases.length) return `<div class="gcwo-muted">A carregar fases…</div>`;
  if (!_patologia.fases.length) return `<div class="gcwo-pat-vazio">Este protocolo ainda não tem fases definidas.</div>`;
  // "Data da cirurgia" só faz sentido em protocolos cirúrgicos — protocolos conservadores
  // (ex.: Capsulite adesiva) não têm âncora pós-operatória.
  const protocolo = _patologia.protocolos.find(p => p.id === _patologia.protocoloId);
  const ehCirurgico = protocolo?.kind === 'cirurgico';
  const semanasPos = ehCirurgico ? semanasPosCirurgiaPatologia() : null;
  return `
    ${ombroEmSeguimento() && !_embeddedCare ? renderSeguimentoCoifa() : ''}
    ${ehCirurgico && !_patologia.biblioteca && !ombroEmSeguimento() ? `<div class="gcwo-field gcwo-pat-cirurgia-field">
      <span class="gcwo-field-label">Data da cirurgia <small>(opcional)</small></span>
      <input type="date" id="gcwoPatDataCirurgia" ${_patologia.coifaCarregando || _patologia.coifaSaving ? 'disabled' : ''} value="${escAttr(_patologia.dataCirurgia || '')}" max="${escAttr(isoHoje())}">
      ${semanasPos != null ? `<div class="gcwo-pat-hint">${semanasPos} semana${semanasPos === 1 ? '' : 's'} pós-operatório.</div>` : ''}
    </div>` : ''}
    <div class="gcwo-field">
      <span class="gcwo-field-label">Fase</span>
      <div class="gcwo-pat-fase-grid">${eProtocoloBankart(protocolo) ? renderEtapasBankart() : modeloProtocoloOmbro(protocolo) === 'tsa' ? renderEtapasTsa(semanasPos) : _patologia.fases.map(f => renderFaseCardPatologia(f, semanasPos)).join('')}</div>
      ${eProtocoloBankart(protocolo) ? renderSubfasesBankart() : modeloProtocoloOmbro(protocolo) === 'tsa' ? renderSubfasesTsa() : ''}
    </div>`;
}

function renderFaseCardPatologia(f, semanasPos, selecionadaSubfase = false) {
  const seleccionada = _patologia.faseId === f.id || selecionadaSubfase;
  const compativel = f.anchor_kind === 'semana_pos_cirurgia' && semanasPos != null
    && semanasPos >= (f.anchor_from ?? 0) && (f.anchor_to == null || semanasPos < f.anchor_to);
  const anchorTxt = f.data?.entorse_lateral ? f.data.nota_ancora : periodoFasePatologia(f);
  return `
    <button type="button" class="gcwo-pat-fase-card${seleccionada ? ' on' : ''}" data-pat-fase="${escAttr(f.id)}">
      <div class="gcwo-pat-fase-nome">${escHtml(f.phase_order)}. ${escHtml(f.name)}</div>
      <div class="gcwo-pat-fase-meta">${escHtml(anchorTxt)}</div>
      ${compativel ? `<div class="gcwo-pat-fase-badge">${_embeddedCare ? 'Compatível pelo tempo pós-operatório' : 'Pelo tempo pós-operatório, esta é a fase compatível'}</div>` : ''}
      ${renderContagensFasePatologia([f])}
    </button>`;
}

function renderContagensFasePatologia(fases) {
  const nObjetivos = fases.reduce((total, f) =>
    total + (f.data?.objetivos?.length || 0) + (f.data?.objetivos_serie?.length || 0), 0);
  const contagens = fases.map(f => _patologia.faseExerciciosCount[f.id]);
  const nExercicios = contagens.some(n => n == null) ? null : contagens.reduce((total, n) => total + n, 0);
  return `<div class="gcwo-pat-fase-stats">
    <span>${nObjetivos} objetivo${nObjetivos === 1 ? '' : 's'}/critério${nObjetivos === 1 ? '' : 's'}</span>
    <span>${nExercicios ?? '…'} exercício${nExercicios === 1 ? '' : 's'}${fases.length > 1 ? ' nas subfases' : ''}</span>
  </div>`;
}

function renderFaseDetalheEExerciciosPatologia() {
  const fase = _patologia.fases.find(f => f.id === _patologia.faseId);
  if (!fase) return '';
  const d = fase.data || {};
  const temCriteriosDetalhados = Array.isArray(d.objetivos_serie) && d.objetivos_serie.length;
  const temObjetivos = Array.isArray(d.objetivos) && d.objetivos.length;
  const temHep = Array.isArray(d.hep) && d.hep.length;
  const temClinica = Array.isArray(d.clinica) && d.clinica.length;
  const temPermitido = Array.isArray(d.permitido) && d.permitido.length;
  const temContra = Array.isArray(d.contraindicacoes) && d.contraindicacoes.length;
  const temCriteriosProgressao = Array.isArray(d.criterios_progressao) && d.criterios_progressao.length;
  const temPrincipioClinico = !!d.principio_clinico;
  const temCuidadosBase = temPermitido || temContra;
  const semConteudoClinico = !temCriteriosDetalhados && !temObjetivos && !temHep && !temClinica && !temCuidadosBase && !temCriteriosProgressao && !temPrincipioClinico && !d.nota_ancora;

  return `
    <div class="gcwo-pat-fase-detalhe">
      <h3 class="gcwo-pat-fase-titulo">${escHtml(fase.phase_order)}. ${escHtml(fase.name)}</h3>
      <div id="gcwoPatCuidadosWrap">${renderCuidadosEspecificosPatologia()}</div>
      ${d.nota_ancora ? `<p class="gcwo-pat-nota">${escHtml(d.nota_ancora)}</p>` : ''}
      ${semConteudoClinico ? `<div class="gcwo-pat-vazio">Conteúdo clínico ainda não definido.</div>` : `
        ${temPrincipioClinico ? `<p class="gcwo-pat-principio">${escHtml(d.principio_clinico)}</p>` : ''}
        ${temObjetivos ? `<div class="gcwo-pat-objetivos"><span class="gcwo-field-label">Objetivos</span><ul>${d.objetivos.map(o => `<li>${escHtml(o.label || '')}</li>`).join('')}</ul></div>` : ''}
        ${temCuidadosBase ? `<div class="gcwo-pat-cuidados-base"><span class="gcwo-field-label">Cuidados / Restrições</span>
          ${temPermitido ? `<div class="gcwo-pat-permitido"><b>Permitido</b><ul>${d.permitido.map(p => `<li>${escHtml(p)}</li>`).join('')}</ul></div>` : ''}
          ${temContra ? `<div class="gcwo-pat-contra"><b>Evitar</b><ul>${d.contraindicacoes.map(c => `<li>${escHtml(c)}</li>`).join('')}</ul></div>` : ''}
        </div>` : ''}
        ${temHep ? `<div class="gcwo-pat-hep"><span class="gcwo-field-label">Programa domiciliário (HEP)</span><ul>${d.hep.map(h => `<li>${escHtml(h)}</li>`).join('')}</ul></div>` : ''}
        ${temClinica ? `<div class="gcwo-pat-clinica"><span class="gcwo-field-label">Trabalho na clínica</span><ul>${d.clinica.map(c => `<li>${escHtml(c)}</li>`).join('')}</ul></div>` : ''}
        ${temCriteriosDetalhados ? `<details class="gcwo-pat-criterios-detalhe"><summary>Critérios detalhados (ROM / EVA)</summary><div class="gcwo-pat-criterios"><ul>${d.objetivos_serie.map(c => `<li>${escHtml(c.texto || '')}${(c.op && c.valor != null) ? ` ${escHtml(c.op)} ${escHtml(c.valor)}${escHtml(c.unidade || '')}` : ''}${c.nota ? ` <small>(${escHtml(c.nota)})</small>` : ''}</li>`).join('')}</ul></div></details>` : ''}
        ${temCriteriosProgressao ? `<div class="gcwo-pat-criterios-avancar"><span class="gcwo-field-label">Critérios para avançar</span><ul>${d.criterios_progressao.map(c => `<li>${escHtml(c.texto || '')}</li>`).join('')}</ul></div>` : ''}
      `}
    </div>
    ${renderRecomendacoesFase(_patologia.pubalgia ? fasePubalgiaParaDoente(fase) : fase)}
    <div class="gcwo-pat-exercicios">
      <div class="gcwo-workspace-title"><strong>Exercícios sugeridos</strong><span>${_patologia.biblioteca ? `${_patologia.exercicios.length} associado${_patologia.exercicios.length === 1 ? '' : 's'}` : `${_patologia.selecionados.size} seleccionado${_patologia.selecionados.size === 1 ? '' : 's'}`}</span></div>
      ${botoesPubalgia()}
      ${renderListaExerciciosPatologia()}
      ${_patologia.biblioteca ? '' : '<button type="button" class="gcBtnGhost" id="gcwoPatAdicionarExercicio">+ Adicionar exercício</button>'}
    </div>
    `;
}

function algumExercicioAdicionadoPatologia() {
  return _patologia.adicionadosCatalogo.length > 0;
}

// Agrupa por context (Casa/Clínica/Ginásio, mesma ordem do resto do EX-07; sem
// context/'indiferente' cai num grupo à parte) só para leitura — não altera a selecção
// nem o agrupamento em sessões, que continua a ser feito por agruparSelecaoPatologiaPorLocal().
const ORDEM_CONTEXTO_LISTA_PATOLOGIA = ['Casa', 'Clínica', 'Ginásio'];
function renderListaExerciciosPatologia() {
  if (_patologia.loading) return `<div class="gcwo-muted">A carregar exercícios…</div>`;
  if (!_patologia.exercicios.length && !algumExercicioAdicionadoPatologia()) {
    return `<div class="gcwo-pat-vazio">0 exercícios associados a esta fase.</div>`;
  }
  const entradas = [];
  const alternativasPubalgia = [];
  const pubalgia = _patologia.pubalgia;
  const sugeridos = pubalgia ? circuitosPubalgia()[pubalgia.ativo] : null;
  _patologia.exercicios.forEach(row => {
    const ex = _state.exercisesCatalog.find(e => e.id === row.exercise_id);
    if (!ex) return;
    const entrada = { ex, meta: row, origemTag: 'protocolo', context: row.context };
    if (pubalgia && !(sugeridos||[]).includes(ex.id) && !_patologia.selecionados.has(ex.id)) alternativasPubalgia.push(entrada);
    else entradas.push(entrada);
  });
  _patologia.adicionadosCatalogo.forEach(exId => {
    const ex = _state.exercisesCatalog.find(e => e.id === exId);
    if (ex) entradas.push({ ex, meta: {}, origemTag: 'catalogo', context: null });
  });

  const protocolo = _patologia.protocolos.find(p => p.id === _patologia.protocoloId);
  const modeloOmbro = modeloProtocoloOmbro(protocolo);
  const condicionados = [];
  const grupos = new Map();
  entradas.forEach(entrada => {
    if (modeloOmbro && regrasExercicioPatologia(entrada.ex.id).length && !confirmacaoExercicioCoifa(entrada.ex.id)) {
      condicionados.push(entrada);
      return;
    }
    const chave = (entrada.context && entrada.context !== 'indiferente') ? entrada.context : null;
    if (!grupos.has(chave)) grupos.set(chave, []);
    grupos.get(chave).push(entrada);
  });
  const chavesOrdenadas = [...grupos.keys()].sort((a, b) => {
    const ia = a ? ORDEM_CONTEXTO_LISTA_PATOLOGIA.indexOf(a) : -1;
    const ib = b ? ORDEM_CONTEXTO_LISTA_PATOLOGIA.indexOf(b) : -1;
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  });

  const blocos = chavesOrdenadas.map(chave => {
    const linhas = grupos.get(chave).map(({ ex, meta, origemTag }) => renderLinhaExercicioPatologia(ex, meta, origemTag)).join('');
    return `<div class="gcwo-pat-exercicio-grupo"><div class="gcwo-pat-exercicio-grupo-titulo">${escHtml(chave || 'Sem contexto definido')}</div>${linhas}</div>`;
  });
  const porConfirmar = condicionados.length ? `<details class="gcwo-coifa-pendentes" ${condicionados.some(({ex}) => _patologia.selecionados.has(ex.id)) ? 'open' : ''}>
    <summary>Exercícios a confirmar (${condicionados.length})</summary>
    ${ORDEM_CONTEXTO_LISTA_PATOLOGIA.concat([null]).map(local => {
      const fichas = condicionados.filter(e => (ORDEM_CONTEXTO_LISTA_PATOLOGIA.includes(e.context) ? e.context : null) === local);
      return fichas.length ? `<div class="gcwo-pat-exercicio-grupo"><div class="gcwo-pat-exercicio-grupo-titulo">${escHtml(local || 'Sem contexto definido')}</div>
        ${fichas.map(({ex,meta,origemTag}) => renderLinhaExercicioPatologia(ex,meta,origemTag)).join('')}</div>` : '';
    }).join('')}
  </details>` : '';
  const alternativas = alternativasPubalgia.length ? `<details class="gcwo-coifa-pendentes"><summary>Outros exercícios da fase (${alternativasPubalgia.length})</summary>${alternativasPubalgia.map(({ex,meta,origemTag})=>renderLinhaExercicioPatologia(ex,meta,origemTag)).join('')}</details>` : '';
  return `<div class="gcwo-pat-exercicio-lista">${blocos.join('')}${porConfirmar}${alternativas}</div>`;
}

function renderLinhaExercicioPatologia(ex, meta, origemTag) {
  const marcado = _patologia.selecionados.has(ex.id);
  const bloqueado = regrasExercicioPatologia(ex.id).some(regra => regra.bloqueado);
  const origemLabel = origemTag === 'protocolo' ? 'Protocolo' : 'Adicionado';
  const temDefaults = doseProtocoloCompleta(meta.prescription_defaults);
  const doseSimplificada = !!_embeddedCare && !_patologia.biblioteca;
  const mostrarDose = marcado && doseSimplificada && !bloqueado;
  const notaTenodeseGenerica = modeloOmbroAtual() === 'coifa' && ex.id === COIFA_FLEXAO_COTOVELO &&
    meta.clinical_note?.trim() === 'Se existir tenodese bicipital associada, respeitar as restrições específicas definidas para o procedimento.';
  return `
    <div class="gcwo-pat-exercicio-row${marcado ? ' on' : ''}">
      ${_patologia.biblioteca ? '' : origemTag === 'protocolo' || doseSimplificada || ombroEmSeguimento()
        ? `<label class="gcwo-pat-exercicio-check-wrap"><input type="checkbox" class="gcwo-pat-exercicio-check" data-pat-exid="${escAttr(ex.id)}" aria-label="Incluir ${escAttr(ex.name)} no plano" ${marcado ? 'checked' : ''} ${bloqueado && !marcado ? 'disabled' : ''}></label>`
        : `<button type="button" class="gcwo-pat-remove-btn" data-pat-remover="${escAttr(ex.id)}" title="Remover">${ICON_CLOSE}</button>`}
      ${ex.photo_url ? `<img class="gcwo-pat-exercicio-foto" src="${escAttr(ex.photo_url)}" alt="">` : `<span class="gcwo-pat-exercicio-foto empty"></span>`}
      <div class="gcwo-pat-exercicio-info">
        ${mostrarDose ? '<div class="gcwo-dose-heading">' : ''}
        <span class="gcwo-pat-exercicio-nome">${escHtml(ex.name)}</span>
        <span class="gcwo-pat-exercicio-meta">
          <span class="gcwo-pat-origem-tag ${origemTag}">${escHtml(origemTag === 'catalogo' && ombroEmSeguimento() ? 'Só neste plano' : origemLabel)}</span>
          ${meta.context ? `<span class="gcwo-pat-context-tag">${escHtml(meta.context)}</span>` : ''}
          ${meta.is_optional ? `<span class="gcwo-pat-optional-tag">Opcional</span>` : ''}
          ${doseSimplificada ? '' : temDefaults ? `<span class="gcwo-pat-defaults-tag">Dose inicial individualizável</span>` : `<span class="gcwo-pat-defaults-tag">Definir dose antes de prescrever</span>`}
        </span>
        ${meta.clinical_note && !notaTenodeseGenerica ? `<span class="gcwo-pat-clinical-note">${escHtml(_patologia.pubalgia ? meta.clinical_note.replace(/^Circuito [AB] · /,'') : meta.clinical_note)}</span>` : ''}
        ${mostrarDose ? '</div>' : ''}
        ${renderConfirmacaoExercicioCoifa(ex, marcado)}
        ${mostrarDose ? doseNaFaseHtml(ex.id, _patologia.selecionados.get(ex.id)) : ''}
      </div>
    </div>`;
}

/* ── "+ Adicionar exercício" — reaproveita filtros/pesquisa do catálogo (secção 1), com
   destino diferente (a selecção da patologia em vez de s.items) ── */
function filteredCatalogoPatologia() {
  const busca = normalizarPesquisaPatologia(_patologia.catalogBusca);
  let list = _state.exercisesCatalog;
  if (_patologia.catalogFiltro === 'favoritos') list = list.filter(e => e.is_favorite);
  else if (_patologia.catalogFiltro !== 'todos') list = list.filter(e => Array.isArray(e.categoria) && e.categoria.includes(_patologia.catalogFiltro));
  list = list.filter(e => exercicioBateFiltroEquipamento(e, _patologia.catalogEquip));
  if (busca) list = list.filter(e => (e.name || '').toLowerCase().includes(busca));
  return list;
}
function renderCatalogoPatologiaOverlay() {
  if (!_patologia.catalogAberto) return '';
  const list = filteredCatalogoPatologia();
  return `
    <div class="gcwo-modal-overlay" id="gcwoPatCatalogOverlay">
      <div class="gcwo-modal gcwo-pat-catalog-modal">
        <div class="gcwo-modal-head"><h3>${ombroEmSeguimento() ? 'Acrescentar ao plano do doente' : 'Adicionar exercício do catálogo'}</h3><button type="button" id="gcwoPatCatalogFechar" title="Fechar">${ICON_CLOSE}</button></div>
        <div class="gcwo-modal-body">
          ${campoPesquisaPrescricao('gcwoPatCatalogBusca', 'Pesquisar no catálogo', 'Pesquisar por nome do exercício', _patologia.catalogBusca)}
          <div class="gcwo-filter-line"><span class="gcwo-filter-label">Mostrar</span><div class="gcwo-chips">
            ${CATALOG_FILTROS.map(f => `<button type="button" class="gcwo-chip${_patologia.catalogFiltro === f.value ? ' on' : ''}" data-pat-cat-filtro="${escAttr(f.value)}">${escHtml(f.label)}</button>`).join('')}
          </div></div>
          <div class="gcwo-filter-line"><span class="gcwo-filter-label">Material</span><div class="gcwo-chips gcwo-equip-chips">
            ${EQUIPAMENTO_FILTROS.map(eq => `<button type="button" class="gcwo-chip${_patologia.catalogEquip.has(eq) ? ' on' : ''}" data-pat-cat-equip="${escAttr(eq)}">${escHtml(eq)}</button>`).join('')}
          </div></div>
          <div class="gcwo-catpick-grid">
            ${_state.catalogLoaded ? (list.length ? list.map(ex => `
              <button type="button" class="gcwo-catpick-card${_patologia.selecionados.has(ex.id) ? ' added' : ''}" data-pat-cat-exid="${escAttr(ex.id)}" aria-pressed="${_patologia.selecionados.has(ex.id)}">
                ${ex.photo_url ? `<span class="gcwo-catpick-photo"><img src="${escAttr(ex.photo_url)}" alt=""></span>` : `<span class="gcwo-catpick-photo empty"></span>`}
                <span class="gcwo-catpick-name">${escHtml(ex.name)}</span>
                ${_patologia.selecionados.has(ex.id) ? `<span class="gcwo-catpick-check">✓</span>` : ''}
              </button>`).join('') : `<div class="gcwo-muted">Nenhum exercício encontrado.</div>`) : `<div class="gcwo-muted">A carregar catálogo…</div>`}
          </div>
        </div>
      </div>
    </div>`;
}

function wireCartoesProtocoloPatologia(scope) {
  scope.querySelector('[data-pat-lombalgia]')?.addEventListener('click', () => {
    if (_patologia.biblioteca) {
      _patologia.lombalgiaBibliotecaAberta = true;
      renderPatologiaBody();
      document.getElementById('gcwoPatCatalogHeader')?.scrollIntoView({ block: 'start' });
      document.getElementById('gcwoLombalgiaVoltar')?.focus({ preventScroll: true });
      return;
    }
    abrirPrescricaoLombalgia = true;
    _patologia = null;
    if (_state.patient) {
      _patientMainTab = 'prescription';
      renderStep2();
    } else renderStep1();
  });
  scope.querySelectorAll('[data-pat-protocolo]').forEach(btn => btn.addEventListener('click', async () => {
    const id = btn.getAttribute('data-pat-protocolo');
    if (_patologia.protocoloId === id || !confirmarDescartarPubalgia()) return;
    await carregarFasesPatologia(id);
    document.getElementById(_embeddedCare ? 'gcwoPatologiaBody' : 'gcwoPatLayout')?.scrollIntoView({ behavior: 'instant', block: 'start' });
  }));
}

function wirePatologiaBody() {
  const host = document.getElementById('gcwoPatologiaBody');
  if (!host) return;

  host.querySelectorAll('[data-pubalgia-modo]').forEach(btn => btn.addEventListener('click',()=>mudarModoPubalgia(btn.dataset.pubalgiaModo)));
  host.querySelectorAll('[data-pubalgia-dia]').forEach(btn => btn.addEventListener('click',()=>mudarDiaPubalgia(Number(btn.dataset.pubalgiaDia))));
  host.querySelector('[data-pubalgia-semana]')?.addEventListener('change',e=>{
    _patologia.pubalgia.semana=Number(e.target.value);
    renderPatologiaBody();
  });
  host.querySelectorAll('[data-pubalgia-data]').forEach(input=>input.addEventListener('change',()=>{
    _patologia.pubalgia[input.dataset.pubalgiaData]=input.value;
    invalidarPubalgia(); renderPatologiaBody();
  }));
  host.querySelectorAll('[data-pubalgia]').forEach(btn => btn.addEventListener('click', () => {
    aplicarCircuitoPubalgia(btn.dataset.pubalgia);
    renderPatologiaBody();
  }));
  host.querySelectorAll('[data-pat-filtro-tipo]').forEach(btn => btn.addEventListener('click', () => {
    _patologia.filtroTipo = btn.getAttribute('data-pat-filtro-tipo');
    renderPatologiaBody();
  }));
  // Pesquisa em tempo real: só redesenha a grelha, para o campo não perder o foco.
  document.getElementById('gcwoPatBusca')?.addEventListener('input', (e) => {
    _patologia.busca = e.target.value;
    const grid = document.getElementById('gcwoPatProtocolGrid');
    if (grid) { grid.innerHTML = renderGrelhaProtocolosPatologia(); wireCartoesProtocoloPatologia(grid); }
  });
  wireCartoesProtocoloPatologia(host);
  host.querySelector('[data-pat-copiar-recomendacoes]')?.addEventListener('click', async () => {
    const fase = _patologia.fases.find(f => f.id === _patologia.faseId);
    const protocolo = _patologia.protocolos.find(p => p.id === _patologia.protocoloId);
    const texto = recomendacoesParaSessao(_patologia.pubalgia ? fasePubalgiaParaDoente(fase) : faseParaDoenteOmbro(fase, modeloProtocoloOmbro(protocolo)));
    const status = host.querySelector('[data-pat-copia-status]');
    try {
      await navigator.clipboard.writeText(texto);
      if (status) status.textContent = ' Recomendações copiadas, prontas para partilhar com o doente.';
    } catch {
      const field = host.querySelector('[data-pat-texto-doente]');
      if (field) { field.hidden = false; field.value = texto; field.focus(); field.select(); }
      if (status) status.textContent = ' Texto selecionado para copiar.';
    }
  });
  document.getElementById('gcwoCoifaEscolherDoente')?.addEventListener('click', escolherDoenteParaProtocoloOmbro);
  document.getElementById('gcwoCoifaSelecionarSugestoes')?.addEventListener('click', selecionarSugestoesOmbro);
  host.querySelectorAll('#gcwoPatEditarBase, [data-pat-adicionar-fase]').forEach(button => button.addEventListener('click', () => {
    const fase = _patologia.fases.find(f => f.id === _patologia.faseId);
    abrirEditorProtocolo({
      protocolo: _patologia.protocolos.find(p => p.id === _patologia.protocoloId),
      fase, exercicios: _patologia.exercicios, catalogo: _state.exercisesCatalog,
      focarExercicios: button.hasAttribute('data-pat-adicionar-fase'),
      onSaved: async id => {
        await carregarProtocolosCatalogo();
        await carregarFasesPatologia(id);
        const novaFase = _patologia.fases.find(f => f.phase_order === fase.phase_order);
        if (novaFase) await carregarExerciciosFasePatologia(novaFase.id);
      }
    });
  }));
  host.querySelectorAll('[data-pat-fase]').forEach(btn => btn.addEventListener('click', () => {
    const id = btn.getAttribute('data-pat-fase');
    if (_patologia.faseId === id || !confirmarDescartarPubalgia()) return;
    carregarExerciciosFasePatologia(id);
  }));
  host.querySelectorAll('[data-pat-modificador]').forEach(chk => chk.addEventListener('change', () => {
    const key = chk.getAttribute('data-pat-modificador');
    _patologia.coifaPlanoGuardado = false;
    _patologia.surgicalModifiers[key] = chk.checked;
    const tecnicasTsa = ['subescapularArtroplastia', 'osteotomia', 'viaPoupadora'];
    if (chk.checked && modeloOmbroAtual() === 'tsa' && tecnicasTsa.includes(key)) {
      for (const tecnica of tecnicasTsa) {
        if (tecnica !== key) _patologia.surgicalModifiers[tecnica] = false;
      }
    }
    if (ombroEmSeguimento() || bankartAbertoNoEditor()) _patologia.coifaConfirmacoes = {};
    if (chk.checked && eProtocoloCoifa(_patologia.protocolos.find(p => p.id === _patologia.protocoloId))) {
      if (key === 'bicepsTenodesis') {
        _patologia.surgicalModifiers.bicepsTenotomy = false;
        if (regrasExercicioPatologia(COIFA_FLEXAO_COTOVELO).some(regra => regra.bloqueado)) {
          _patologia.selecionados.delete(COIFA_FLEXAO_COTOVELO);
        }
      }
      if (key === 'bicepsTenotomy') _patologia.surgicalModifiers.bicepsTenodesis = false;
      if (key === 'extensiveOrRevision' && _patologia.fases.find(f => f.id === _patologia.faseId)?.phase_order === 1) {
        for (const id of COIFA_MOBILIDADE_PROTEGIDA) _patologia.selecionados.delete(id);
      }
    }
    // Desmarcar um modificador de texto livre (ex.: "Restrição específica do cirurgião") limpa
    // o texto — não fica um cuidado "fantasma" sem checkbox nenhuma a explicá-lo.
    if (!chk.checked) _patologia.surgicalModifiersText[key] = '';
    renderPatologiaBody();
  }));
  host.querySelectorAll('[data-pat-modificador-texto]').forEach(inp => inp.addEventListener('input', (e) => {
    const key = inp.getAttribute('data-pat-modificador-texto');
    _patologia.surgicalModifiersText[key] = e.target.value;
    if (ombroEmSeguimento() || bankartAbertoNoEditor()) _patologia.coifaConfirmacoes = {};
    // O bloco "Cuidados específicos" só depende da fase seleccionada, que não se altera aqui —
    // actualiza-se só o texto no estado; refreshCuidadosEspecificosPatologia evita perder o foco do campo.
    refreshCuidadosEspecificosPatologia();
  }));
  document.getElementById('gcwoCompararCoifa')?.addEventListener('click', abrirComparacaoCoifa);
  const formularioData = document.getElementById('gcwoPatDataForm');
  formularioData?.addEventListener('submit', guardarDataCirurgia);
  const atualizarDataPendente = ({target}) => {
    _patologia.dataCirurgiaPendente = target.value;
    _patologia.dataCirurgiaFeedback = '';
    _patologia.dataCirurgiaErro = false;
    const mensagem = document.getElementById('gcwoPatDataFeedback');
    mensagem.textContent = '';
    mensagem.classList.remove('gcwo-pat-date-error');
    formularioData.querySelector('button').disabled = !target.value || !target.validity.valid ||
      target.value === _patologia.dataCirurgia || !_patologia.coifaLado || !_patologia.faseId;
  };
  formularioData?.addEventListener('input', atualizarDataPendente);
  formularioData?.addEventListener('change', atualizarDataPendente);
  document.getElementById('gcwoPatDataCirurgia')?.addEventListener('change', (e) => {
    if (formularioData) return;
    _patologia.dataCirurgia = e.target.value || '';
    if (ombroEmSeguimento()) recuperarRevisaoCoifa();
    else renderPatologiaBody();
  });
  host.querySelectorAll('input[name="gcwoCoifaLado"]').forEach(input => input.addEventListener('change', () => {
    if (!input.checked) return;
    _patologia.coifaLado = input.value;
    recuperarRevisaoCoifa();
    host.querySelector('input[name="gcwoCoifaLado"]:checked')?.focus();
  }));
  document.getElementById('gcwoCoifaAnterior')?.addEventListener('change', e => {
    const row = _patologia.coifaRevisoes.find(r => r.id === e.target.value);
    if (!row) return;
    _patologia.dataCirurgia = row.surgery_date;
    _patologia.coifaLado = row.operated_side;
    recuperarRevisaoCoifa();
  });
  document.getElementById('gcwoCoifaVoltar')?.addEventListener('click', () => { if(confirmarDescartarPubalgia()) abrirPatologia({ biblioteca: _patologia.biblioteca }); });
  document.getElementById('gcwoCoifaPlanos')?.addEventListener('click', abrirHistoricoPlanoCoifa);
  document.getElementById('gcwoCoifaGuardar')?.addEventListener('click', guardarRevisaoCoifa);
  document.getElementById('gcwoCoifaInstrucao')?.addEventListener('input', e => {
    _patologia.coifaInstrucao = e.target.value;
  });
  host.querySelectorAll('[data-coifa-vista]').forEach(button => button.addEventListener('click', () => {
    _patologia.coifaMostrarDoente = button.dataset.coifaVista === 'doente';
    renderPatologiaBody();
  }));
  host.querySelectorAll('[data-coifa-confirmar]').forEach(input => input.addEventListener('change', () => {
    const fase = _patologia.faseId;
    _patologia.coifaConfirmacoes[fase] ||= {};
    _patologia.coifaConfirmacoes[fase][input.dataset.coifaConfirmar] = input.type === 'checkbox' ? input.checked : input.value.trim();
  }));
  host.querySelectorAll('[data-pat-exid]').forEach(chk => chk.addEventListener('change', () => {
    alternarSelecaoExercicioPatologia(chk.getAttribute('data-pat-exid'));
  }));
  host.querySelectorAll('[data-pat-remover]').forEach(btn => btn.addEventListener('click', () => {
    removerAdicionadoPatologia(btn.getAttribute('data-pat-remover'));
  }));
  document.getElementById('gcwoPatAdicionarExercicio')?.addEventListener('click', () => {
    _patologia.catalogAberto = true;
    renderPatologiaBody();
    document.getElementById('gcwoPatCatalogBusca')?.focus();
  });
  if (_embeddedCare && !_patologia.biblioteca) {
    const invalidarPartilha = (event) => {
      if (event.target.closest('#asQuickShare')) return;
      _patologia.coifaPlanoGuardado = false;
      host.dispatchEvent(new CustomEvent('gc-phase-rendered', {bubbles:true, detail:{saved:false}}));
    };
    host.oninput = invalidarPartilha;
    host.onchange = invalidarPartilha;
  } else {
    host.oninput = host.onchange = null;
  }
  host.querySelectorAll('[data-fase-dose]').forEach(campo => {
    const info = _patologia.selecionados.get(campo.dataset.faseDose);
    if (info) ligarDoseNaFase(campo,info,() => { _patologia.coifaPlanoGuardado = false; if (_patologia.pubalgia) invalidarPubalgia(); });
  });
  document.getElementById('gcwoPatAvancar')?.addEventListener('click', avancarParaPrescricaoPatologia);

  document.getElementById('gcwoPatCatalogFechar')?.addEventListener('click', () => {
    _patologia.catalogAberto = false; _patologia.catalogBusca = ''; _patologia.catalogFiltro = 'todos'; _patologia.catalogEquip = new Set();
    renderPatologiaBody();
  });
  document.getElementById('gcwoPatCatalogOverlay')?.addEventListener('click', (e) => {
    if (e.target.id === 'gcwoPatCatalogOverlay') document.getElementById('gcwoPatCatalogFechar')?.click();
  });
  host.querySelectorAll('[data-pat-cat-filtro]').forEach(btn => btn.addEventListener('click', () => {
    _patologia.catalogFiltro = btn.getAttribute('data-pat-cat-filtro');
    renderPatologiaBody();
  }));
  host.querySelectorAll('[data-pat-cat-equip]').forEach(btn => btn.addEventListener('click', () => {
    const eq = btn.getAttribute('data-pat-cat-equip');
    if (_patologia.catalogEquip.has(eq)) _patologia.catalogEquip.delete(eq); else _patologia.catalogEquip.add(eq);
    renderPatologiaBody();
  }));
  let patBuscaTimer = null;
  document.getElementById('gcwoPatCatalogBusca')?.addEventListener('input', (e) => {
    _patologia.catalogBusca = e.target.value;
    if (patBuscaTimer) clearTimeout(patBuscaTimer);
    const alvo = _patologia;
    const campo = e.target;
    patBuscaTimer = setTimeout(() => {
      if (_patologia !== alvo || !alvo.catalogAberto || !campo.isConnected) return;
      const foco = document.activeElement === campo;
      const posicao = campo.selectionStart;
      renderPatologiaBody();
      if (foco) {
        const novoCampo = document.getElementById('gcwoPatCatalogBusca');
        novoCampo?.focus();
        if (posicao !== null) novoCampo?.setSelectionRange(posicao, posicao);
      }
    }, 150);
  });
  host.querySelectorAll('[data-pat-cat-exid]').forEach(card => card.addEventListener('click', () => {
    const id = card.dataset.patCatExid;
    if ((_embeddedCare || ombroEmSeguimento()) && _patologia.selecionados.has(id)) alternarSelecaoExercicioPatologia(id);
    else adicionarExercicioCatalogoPatologia(id);
    document.querySelector(`[data-pat-cat-exid="${CSS.escape(id)}"]`)?.focus();
  }));
}

function renderGestaoProtocoloPatologia() {
  const protocolo = _patologia.protocolos.find(p => p.id === _patologia.protocoloId);
  return `<div class="gcwo-pat-resumo"><h3>${escHtml(protocolo?.name)}</h3>
    <p>Consulta do protocolo-base · versão ${escHtml(protocolo?.data?.version || 1)}</p>
    <p>Escolha uma fase para analisar ou editar o conteúdo clínico e os exercícios associados.</p>
    <p>Guardar uma alteração cria uma nova versão. Os protocolos associados a consultas e os planos já prescritos mantêm-se.</p>
    <button type="button" class="gcBtnSuccess" id="gcwoPatEditarBase" ${!_patologia.faseId || _patologia.loading ? 'disabled' : ''}>Editar esta fase do protocolo-base</button></div>`;
}

