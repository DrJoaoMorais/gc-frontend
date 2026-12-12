import { requireExerciseAccess } from '../permissoes.js';
/* =================================================================
   CATALOGO.JS — Gestão do catálogo de exercícios (wo_exercises)
   -----------------------------------------------------------------
   Catálogo global ao sistema (não por clínica). Listar, criar,
   editar (incl. foto), desativar/reativar (nunca DELETE — não
   partir prescrições antigas que referenciem o exercício).
   Foto vai para o bucket wo-exercises (público), URL público
   gravado em photo_url.
   ================================================================= */

import { G } from '../../state.js';

const escAttr = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({
  '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
}[c]));
const escHtml = escAttr;

const MIME_EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

const CATEGORIA_OPCOES = ['Corpo Inteiro', 'Membro Superior', 'Membro Inferior', 'Core'];
const LOCAIS_OPCOES = ['Casa', 'Ginásio', 'Clínica'];
const EQUIPAMENTO_OPCOES = ['Máquina', 'TRX', 'Elásticos', 'Halteres', 'Peso Corporal', 'Sem equipamento', 'Bastão', 'Polia', 'Bola'];
const CONTEXTOS_EXERCICIO_OPCOES = ['Reabilitação', 'Treino'];
const OBJETIVOS_EXERCICIO_OPCOES = ['Mobilidade / Alongamento', 'Fortalecimento', 'Propriocepção / Equilíbrio', 'Cardiovascular'];

const FILTROS_CATALOGO = [
  ['categoria', 'Categoria', CATEGORIA_OPCOES],
  ['locais', 'Local', LOCAIS_OPCOES],
  ['equipamento', 'Equipamento', EQUIPAMENTO_OPCOES],
  ['contextos_exercicio', 'Contexto', CONTEXTOS_EXERCICIO_OPCOES],
  ['objetivos_exercicio', 'Objetivo', OBJETIVOS_EXERCICIO_OPCOES],
];
const filtrosVazios = () => ({ busca: '', favorito: false, ...Object.fromEntries(FILTROS_CATALOGO.map(([key]) => [key, ''])) });
const normalizarBusca = valor => String(valor ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const valoresFiltro = (ex, key) => Array.isArray(ex[key]) ? ex[key].filter(v => typeof v === 'string' && v.trim()) : [];
function correspondeFiltro(ex, filtros) {
  if (filtros.favorito && !ex.is_favorite) return false;
  if (!FILTROS_CATALOGO.every(([key]) => !filtros[key] || valoresFiltro(ex, key).some(v => normalizarBusca(v) === normalizarBusca(filtros[key])))) return false;
  const termos = normalizarBusca(filtros.busca).split(' ').filter(Boolean);
  const texto = normalizarBusca([ex.name, ...FILTROS_CATALOGO.flatMap(([key]) => valoresFiltro(ex, key))].join(' '));
  return termos.every(termo => texto.includes(termo));
}
function opcoesFiltro(key, base, exercicios, selecionado) {
  const opcoes = new Map();
  for (const valor of [...base, ...exercicios.flatMap(ex => valoresFiltro(ex, key)), selecionado].filter(Boolean)) {
    const normalizado = normalizarBusca(valor);
    if (!opcoes.has(normalizado)) opcoes.set(normalizado, valor);
  }
  return [...opcoes.values()].sort((a, b) => a.localeCompare(b, 'pt'));
}

function categoriaVisual(valor) {
  return ({'membro superior':'superior','membro inferior':'inferior','core':'core','corpo inteiro':'inteiro'})[normalizarBusca(valor)] || 'neutra';
}
function classificacaoVisual(ex) {
  const categorias = valoresFiltro(ex, 'categoria');
  return categorias.length === 1 ? categoriaVisual(categorias[0]) : 'neutra';
}
function metadadosCartao(ex) {
  return [['equipamento', 'Equipamento'], ['locais', 'Local'], ['objetivos_exercicio', 'Objetivo']].map(([key, titulo]) => {
    const valores = valoresFiltro(ex, key);
    return valores.length ? `<div class="gcwo-cat-detail"><span>${titulo}</span><strong>${escHtml(valores.join(' · '))}</strong></div>` : '';
  }).join('');
}
function ensureCatalogoCss() {
  if (document.querySelector('link[data-gcwo-catalogo]')) return;
  const lnk = document.createElement('link');
  lnk.rel = 'stylesheet';
  lnk.href = new URL('./catalogo.css?v=20261212-compacto', import.meta.url).href;
  lnk.dataset.gcwoCatalogo = '1';
  document.head.appendChild(lnk);
}

/* ── Estado local do módulo ─────────────────────────────── */
let _state = null;
let _onVoltar = null;

function freshState() {
  return {
    tab: 'ativos',
    filtros: filtrosVazios(),
    exercicios: [],
    loaded: false,
    panelExercicio: null,   // null = painel fechado; objeto = a criar/editar
    panelFotoFile: null,    // File novo escolhido, ainda não gravado
    panelFotoPreviewUrl: null,
    panelFotoRemovida: false,
    panelErro: '',
    panelSaving: false,
    tecnicaInfoDisponivel: false,
  };
}

function novoExercicioVazio() {
  return { id: null, name: '', categoria: [], locais: [], equipamento: [], contextos_exercicio: [], objetivos_exercicio: [], tempo_concentrico_s: null, tempo_excentrico_s: null, ajustes_maquina: [], photo_url: null, is_active: true, is_favorite: false, incremento_default: null, tecnica_info: tecnicaInfoVazia(), tecnica_notas: null };
}

const TECNICA_SECCOES = [
  ['posicao_inicial', 'Posição inicial'], ['execucao', 'Execução'], ['pontos_chave', 'Pontos-chave'],
  ['erros_comuns', 'Erros comuns'], ['dicas', 'Dicas'],
];
function tecnicaInfoVazia() { return Object.fromEntries(TECNICA_SECCOES.map(([chave]) => [chave, []])); }
function normalizarTecnicaInfo(valor) {
  const base = tecnicaInfoVazia();
  if (!valor || typeof valor !== 'object' || Array.isArray(valor)) return base;
  TECNICA_SECCOES.forEach(([chave]) => { base[chave] = Array.isArray(valor[chave]) ? valor[chave].map(String).filter(Boolean) : []; });
  return base;
}
function linhasTecnica(texto) { return String(texto || '').split('\n').map(v => v.trim()).filter(Boolean); }
function tecnicaTemConteudo(info) { return TECNICA_SECCOES.some(([chave]) => info?.[chave]?.length); }
function tecnicaTextoLegado(info) {
  return TECNICA_SECCOES.map(([chave, titulo]) => info[chave]?.length ? `${titulo}\n${info[chave].map(v => `• ${v}`).join('\n')}` : '').filter(Boolean).join('\n\n') || null;
}

/* ── Entry point ─────────────────────────────────────────── */
export async function initCatalogo({ onVoltar } = {}) {
  requireExerciseAccess();
  const root = document.getElementById('gcwoPrescricaoRoot');
  if (!root) return;

  ensureCatalogoCss();
  _state = freshState();
  _onVoltar = typeof onVoltar === 'function' ? onVoltar : null;

  renderShell();
  await loadExercicios();
}

/* ── Leitura ─────────────────────────────────────────────── */
async function loadExercicios() {
  const camposBase = 'id,name,categoria,locais,equipamento,contextos_exercicio,objetivos_exercicio,tempo_concentrico_s,tempo_excentrico_s,ajustes_maquina,photo_url,is_active,is_favorite,incremento_default,tecnica_notas';
  let { data, error } = await window.sb
    .from('wo_exercises')
    .select(`${camposBase},tecnica_info`)
    .order('name');

  if (error && (error.code === '42703' || error.code === 'PGRST204')) {
    ({ data, error } = await window.sb.from('wo_exercises').select(camposBase).order('name'));
    _state.tecnicaInfoDisponivel = false;
  } else {
    _state.tecnicaInfoDisponivel = !error;
  }

  if (error) {
    console.error('[catalogo] falha a carregar wo_exercises:', error);
    _state.exercicios = [];
  } else {
    _state.exercicios = data || [];
  }
  _state.loaded = true;
  atualizarOpcoesFiltros();
  renderGrid();
}

/* ================================================================
   Shell — topbar + separadores + grelha + painel
   ================================================================ */
function renderShell() {
  const root = document.getElementById('gcwoPrescricaoRoot');
  root.innerHTML = `
    <div class="gcwo-cat-header">
      <div class="gcwo-cat-heading">
        <div><div class="gc-page-title">Catálogo de Exercícios</div><div class="gc-page-sub">Global a todas as clínicas</div></div>
        <div class="gcwo-cat-tabs">
          <button type="button" class="gcwo-cat-tab" data-tab="ativos">Ativos <span class="n" id="gcwoCatCountAtivos"></span></button>
          <button type="button" class="gcwo-cat-tab" data-tab="inativos">Desativados <span class="n" id="gcwoCatCountInativos"></span></button>
        </div>
      </div>
      <div id="gcwoCatFiltros" class="gcwo-cat-filters" aria-label="Pesquisar e filtrar exercícios">
        <div class="gcwo-cat-searchrow">
          <label class="gcwo-cat-field gcwo-cat-search"><span class="gcwo-cat-sr-only">Pesquisar exercício</span><div class="gcwo-cat-searchbox"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg><input type="search" id="gcwoCatBusca" placeholder="Pesquisar exercício: anca, abdução, elástico…" autocomplete="off"></div></label>
          <button type="button" class="gcBtnGhost" id="gcwoCatLimparFiltros">Limpar</button>
        </div>
        <div class="gcwo-cat-filtergrid">
          ${FILTROS_CATALOGO.map(([key, titulo]) => `<label class="gcwo-cat-field"><span>${titulo}</span><select data-cat-filtro="${key}"><option value="">Todos</option></select></label>`).join('')}
        </div>
        <div class="gcwo-cat-filterfooter">
          <label class="gcwo-cat-favorites"><input type="checkbox" id="gcwoCatSoFavoritos"> Apenas favoritos</label>
          <span id="gcwoCatResultados" role="status" aria-live="polite"></span>
        </div>
      </div>
      <div class="gcwo-headeractions gcwo-cat-actions">
        <button type="button" class="gcBtnPrimary" id="gcwoCatNovo">+ Novo exercício</button>
        <button type="button" class="gcBtnGhost" id="gcwoBtnVoltarPrescricao">‹ Voltar à prescrição</button>
      </div>
    </div>

    <div class="gcwo-cat-body">
      <main class="gcwo-cat-main">
        <div class="gcwo-cat-grid" id="gcwoCatGrid"></div>
      </main>
      <aside class="gcwo-cat-panel empty" id="gcwoCatPanel">Seleciona "Editar" num exercício, ou "+ Novo exercício".</aside>
    </div>
  `;

  document.getElementById('gcwoBtnVoltarPrescricao').addEventListener('click', () => {
    if (typeof _onVoltar === 'function') _onVoltar();
  });
  document.getElementById('gcwoCatNovo').addEventListener('click', () => openPanel(null));
  const filtrosHost = document.getElementById('gcwoCatFiltros');
  document.getElementById('gcwoCatBusca').addEventListener('input', e => { _state.filtros.busca = e.target.value; renderGrid(); });
  document.getElementById('gcwoCatSoFavoritos').addEventListener('change', e => { _state.filtros.favorito = e.target.checked; renderGrid(); });
  filtrosHost.querySelectorAll('[data-cat-filtro]').forEach(sel => sel.addEventListener('change', e => {
    _state.filtros[sel.dataset.catFiltro] = e.target.value;
    renderGrid();
  }));
  document.getElementById('gcwoCatLimparFiltros').addEventListener('click', () => {
    _state.filtros = filtrosVazios();
    atualizarOpcoesFiltros();
    renderGrid();
    document.getElementById('gcwoCatBusca').focus();
  });
  atualizarOpcoesFiltros();
  document.querySelectorAll('.gcwo-cat-tab').forEach(btn => {
    btn.addEventListener('click', () => { _state.tab = btn.getAttribute('data-tab'); renderGrid(); });
  });
}

/* ================================================================
   Grelha
   ================================================================ */
function photoTileHtml(ex) {
  const info = normalizarTecnicaInfo(ex.tecnica_info);
  const botaoInfo = tecnicaTemConteudo(info) ? `<button type="button" class="gcwo-cat-info-btn" data-info="${escAttr(ex.id)}" aria-label="Ver execução correta">i</button>` : '';
  if (ex.photo_url) {
    return `<div class="gcwo-cat-photo"><div class="frame"><img src="${escAttr(ex.photo_url)}" alt=""></div>${botaoInfo}</div>`;
  }
  return `<div class="gcwo-cat-photo empty"><div class="frame">${ICON_PHOTO}</div><span class="semfoto">Sem foto</span>${botaoInfo}</div>`;
}

function abrirTecnicaModal(ex) {
  const info = normalizarTecnicaInfo(ex.tecnica_info);
  if (!tecnicaTemConteudo(info)) return;
  const overlay = document.createElement('div');
  overlay.className = 'gcwo-tech-overlay';
  overlay.innerHTML = `<section class="gcwo-tech-modal" role="dialog" aria-modal="true" aria-label="Execução correta de ${escAttr(ex.name)}">
    <header><div><small>Execução correta</small><h3>${escHtml(ex.name)}</h3></div><button type="button" aria-label="Fechar">×</button></header>
    <div class="gcwo-tech-grid">${TECNICA_SECCOES.map(([chave, titulo], i) => info[chave]?.length ? `<section class="${chave === 'pontos_chave' ? 'positive' : chave === 'erros_comuns' ? 'negative' : ''}"><h4>${i < 2 ? `${i + 1}. ` : ''}${titulo}</h4><ul>${info[chave].map(v => `<li>${escHtml(v)}</li>`).join('')}</ul></section>` : '').join('')}</div>
    <p class="gcwo-tech-note">A amplitude, a carga e as adaptações dependem da prescrição individual.</p>
  </section>`;
  document.body.appendChild(overlay);
  const fechar = () => overlay.remove();
  overlay.querySelector('header button').addEventListener('click', fechar);
  overlay.addEventListener('click', e => { if (e.target === overlay) fechar(); });
}

const ICON_PHOTO = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="10" r="1.5"/><path d="M21 15l-5-5-4 4-2-2-4 4"/></svg>`;
const ICON_CLOCK = `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="10" r="7.2"/><path d="M10 6v4l2.6 1.6"/></svg>`;
const ICON_WRENCH = `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M13.5 3.5a3.8 3.8 0 00-5 4.6L3 13.5 6.5 17l5.4-5.5a3.8 3.8 0 004.6-5l-3 3-2-2 3-3z"/></svg>`;
const ICON_UPLOAD = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V4M7 9l5-5 5 5"/><path d="M4 16v3a2 2 0 002 2h12a2 2 0 002-2v-3"/></svg>`;
const ICON_PLUS = `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M10 4v12M4 10h12"/></svg>`;
const ICON_TRASH = `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h12M8 6V4.5A1.5 1.5 0 019.5 3h1A1.5 1.5 0 0112 4.5V6m-6.5 0L6 16.5A1.5 1.5 0 007.5 18h5a1.5 1.5 0 001.5-1.5L14.5 6"/></svg>`;
const ICON_CLOSE = `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M5 5l10 10M15 5L5 15"/></svg>`;
const ICON_STAR = `<svg viewBox="0 0 20 20" fill="currentColor"><path d="M10 2.5l2.35 4.76 5.25.76-3.8 3.7.9 5.23L10 14.5l-4.7 2.45.9-5.23-3.8-3.7 5.25-.76z"/></svg>`;

function atualizarOpcoesFiltros() {
  const host = document.getElementById('gcwoCatFiltros');
  if (!host) return;
  document.getElementById('gcwoCatBusca').value = _state.filtros.busca;
  document.getElementById('gcwoCatSoFavoritos').checked = _state.filtros.favorito;
  FILTROS_CATALOGO.forEach(([key, , base]) => {
    const select = host.querySelector(`[data-cat-filtro="${key}"]`);
    const atual = _state.filtros[key];
    const opcoes = opcoesFiltro(key, base, _state.exercicios, atual);
    select.innerHTML = '<option value="">Todos</option>' + opcoes.map(v => `<option value="${escAttr(v)}">${escHtml(v)}</option>`).join('');
    select.value = opcoes.find(v => atual && normalizarBusca(v) === normalizarBusca(atual)) || '';
  });
}

function renderGrid() {
  const ativos = _state.exercicios.filter(e => e.is_active);
  const inativos = _state.exercicios.filter(e => !e.is_active);

  const countAtivosEl = document.getElementById('gcwoCatCountAtivos');
  const countInativosEl = document.getElementById('gcwoCatCountInativos');
  if (countAtivosEl) countAtivosEl.textContent = `(${ativos.length})`;
  if (countInativosEl) countInativosEl.textContent = `(${inativos.length})`;

  document.querySelectorAll('.gcwo-cat-tab').forEach(t => t.classList.toggle('active', t.getAttribute('data-tab') === _state.tab));

  const totalTab = _state.tab === 'ativos' ? ativos : inativos;
  const list = totalTab.filter(ex => correspondeFiltro(ex, _state.filtros));
  const resultado = document.getElementById('gcwoCatResultados');
  const filtrosAtivos = Number(Boolean(normalizarBusca(_state.filtros.busca))) + Number(_state.filtros.favorito) + FILTROS_CATALOGO.filter(([key]) => Boolean(_state.filtros[key])).length;
  if (resultado) {
    resultado.textContent = !_state.loaded ? 'A carregar…' : filtrosAtivos ? `${list.length} de ${totalTab.length} exercícios · ${filtrosAtivos} filtro${filtrosAtivos === 1 ? '' : 's'} ativo${filtrosAtivos === 1 ? '' : 's'}` : `${totalTab.length} exercício${totalTab.length === 1 ? '' : 's'}`;
    resultado.classList.toggle('is-filtered', filtrosAtivos > 0);
  }
  const limpar = document.getElementById('gcwoCatLimparFiltros');
  if (limpar) limpar.disabled = filtrosAtivos === 0 && !_state.filtros.busca;
  const grid = document.getElementById('gcwoCatGrid');
  if (!grid) return;
  const filtrosHost = document.getElementById('gcwoCatFiltros');
  filtrosHost?.querySelectorAll('[data-cat-filtro]').forEach(sel => sel.classList.toggle('has-filter', Boolean(sel.value)));
  document.getElementById('gcwoCatBusca')?.classList.toggle('has-filter', Boolean(normalizarBusca(_state.filtros.busca)));

  if (!_state.loaded) {
    grid.innerHTML = `<div class="gcwo-cat-empty">A carregar…</div>`;
    return;
  }
  if (!list.length) {
    const mensagem = totalTab.length ? 'Nenhum exercício corresponde à pesquisa e aos filtros. Altera ou limpa os filtros.' : (_state.tab === 'ativos' ? 'Nenhum exercício ativo ainda.' : 'Nenhum exercício desativado.');
    grid.innerHTML = `<div class="gcwo-cat-empty" style="grid-column:1/-1">${mensagem}</div>`;
    return;
  }

  grid.innerHTML = list.map(ex => `
    <div class="gcwo-cat-card${ex.is_active ? '' : ' inactive'}" data-cat-tone="${classificacaoVisual(ex)}">
      ${photoTileHtml(ex)}
      ${ex.is_favorite ? `<span class="gcwo-cat-favbadge" title="Favorito">${ICON_STAR}</span>` : ''}
      <div class="gcwo-cat-info">
        <div class="gcwo-cat-cats">${valoresFiltro(ex, 'categoria').map(c => `<span class="gcwo-cat-cat" data-cat-tone="${categoriaVisual(c)}">${escHtml(c)}</span>`).join('') || '<span class="gcwo-cat-cat" data-cat-tone="neutra">Sem categoria</span>'}</div>
        <div class="gcwo-cat-name">${escHtml(ex.name)}</div>
        <div class="gcwo-cat-details">${metadadosCartao(ex)}</div>
        <div class="gcwo-cat-meta">
          ${ex.tempo_concentrico_s || ex.tempo_excentrico_s ? `<span>${ICON_CLOCK}${ex.tempo_concentrico_s ?? '—'}s / ${ex.tempo_excentrico_s ?? '—'}s</span>` : ''}
          ${ex.ajustes_maquina?.length ? `<span>${ICON_WRENCH}${ex.ajustes_maquina.length} ajuste${ex.ajustes_maquina.length === 1 ? '' : 's'}</span>` : ''}
        </div>
      </div>
      <div class="gcwo-cat-cardactions">
        ${ex.is_active
          ? `<button type="button" class="gcBtnGhost gcwo-cat-edit" data-editar="${ex.id}">Editar</button><button type="button" class="gcwo-cat-btn-desativar" data-desativar="${ex.id}">Desativar</button>`
          : `<button type="button" class="gcBtnPrimary" data-reativar="${ex.id}">Reativar</button>`}
      </div>
    </div>`).join('');

  grid.querySelectorAll('[data-editar]').forEach(b => b.addEventListener('click', () => {
    const ex = _state.exercicios.find(e => e.id === b.getAttribute('data-editar'));
    if (ex) openPanel(ex);
  }));
  grid.querySelectorAll('[data-info]').forEach(b => b.addEventListener('click', () => {
    const ex = _state.exercicios.find(e => e.id === b.getAttribute('data-info'));
    if (ex) abrirTecnicaModal(ex);
  }));
  grid.querySelectorAll('[data-desativar]').forEach(b => b.addEventListener('click', () => handleAtivar(b.getAttribute('data-desativar'), false)));
  grid.querySelectorAll('[data-reativar]').forEach(b => b.addEventListener('click', () => handleAtivar(b.getAttribute('data-reativar'), true)));
}

async function handleAtivar(id, ativo) {
  try {
    const { error } = await window.sb.from('wo_exercises').update({ is_active: ativo }).eq('id', id);
    if (error) throw new Error(`Falha ao ${ativo ? 'reativar' : 'desativar'} exercício: ${error.message || error}`);
    await loadExercicios();
  } catch (err) {
    console.error('[catalogo] erro a ativar/desativar:', err);
    alert(err?.message || String(err));
  }
}

/* ================================================================
   Painel — criar / editar
   ================================================================ */
function openPanel(ex) {
  _state.panelExercicio = ex ? {
    ...ex,
    categoria: [...(ex.categoria || [])],
    locais: [...(ex.locais || [])],
    equipamento: [...(ex.equipamento || [])],
    contextos_exercicio: Array.isArray(ex.contextos_exercicio) ? [...ex.contextos_exercicio] : [],
    objetivos_exercicio: Array.isArray(ex.objetivos_exercicio) ? [...ex.objetivos_exercicio] : [],
    ajustes_maquina: (ex.ajustes_maquina || []).map(a => ({ ...a })),
    tecnica_info: normalizarTecnicaInfo(ex.tecnica_info),
  } : novoExercicioVazio();
  _state.panelFotoFile = null;
  _state.panelFotoPreviewUrl = null;
  _state.panelFotoRemovida = false;
  _state.panelErro = '';
  renderPanel();
}

function closePanel() {
  _state.panelExercicio = null;
  renderPanel();
}

function renderPanel() {
  const panel = document.getElementById('gcwoCatPanel');
  if (!panel) return;

  if (!_state.panelExercicio) {
    panel.className = 'gcwo-cat-panel empty';
    panel.textContent = 'Seleciona "Editar" num exercício, ou "+ Novo exercício".';
    return;
  }

  panel.className = 'gcwo-cat-panel';
  const ex = _state.panelExercicio;
  const isNovo = !ex.id;
  const ritmoInicial = ex.tempo_concentrico_s != null || ex.tempo_excentrico_s != null;

  let fotoBodyHtml;
  if (_state.panelFotoPreviewUrl) {
    fotoBodyHtml = `<img src="${_state.panelFotoPreviewUrl}" alt="pré-visualização">`;
  } else if (ex.photo_url && !_state.panelFotoRemovida) {
    fotoBodyHtml = `<img src="${escAttr(ex.photo_url)}" alt="">`;
  } else {
    fotoBodyHtml = `<div class="hint">${ICON_UPLOAD}<strong>Adicionar fotografia</strong><span>Arraste uma fotografia para aqui<br>ou clique para escolher</span><small>PNG, JPG ou WebP</small></div>`;
  }

  panel.innerHTML = `
    <div class="gcwo-cat-panel-head">
      <h3>${isNovo ? 'Novo exercício' : 'Editar exercício'}</h3>
      <button type="button" id="gcwoCatFechar" title="Fechar">${ICON_CLOSE}</button>
    </div>
    <div class="gcwo-cat-panel-body">
      <div class="gcwo-photo-drop${_state.panelFotoPreviewUrl || (ex.photo_url && !_state.panelFotoRemovida) ? ' has-photo' : ''}" id="gcwoCatFotoDrop" role="button" tabindex="0" aria-label="Adicionar fotografia. Arraste uma fotografia para aqui ou clique para escolher.">
        ${fotoBodyHtml}
        <input type="file" id="gcwoCatFotoInput" accept="image/png,image/jpeg,image/webp" style="display:none">
      </div>
      <div class="gcwo-photo-actions">
        <button type="button" class="gcBtnGhost" id="gcwoCatTrocarFoto">Trocar foto</button>
        <button type="button" class="gcBtnGhost" id="gcwoCatRemoverFoto">Remover foto</button>
      </div>

      <label class="gcwo-cat-field"><span>Nome</span><input type="text" id="gcwoCatNome" value="${escAttr(ex.name)}" placeholder="Ex: Leg press"></label>

      <div class="gcwo-cat-togglerow">
        <span class="gcwo-cat-togglelabel">Favorito — aparece primeiro na prescrição</span>
        <label class="gcwo-cat-switch">
          <input type="checkbox" id="gcwoCatFavorito" ${ex.is_favorite ? 'checked' : ''}>
          <span class="gcwo-cat-track"></span><span class="gcwo-cat-thumb"></span>
        </label>
      </div>
      <label class="gcwo-cat-field"><span>Incremento por omissão (kg) — opcional</span><input type="number" min="0" step="0.5" id="gcwoCatIncremento" value="${ex.incremento_default ?? ''}" placeholder="Ex: 2.5"></label>

      <div class="gcwo-cat-field"><span>Categoria</span>${chipGroupHtml('gcwoCatCategoria', CATEGORIA_OPCOES, ex.categoria)}</div>
      <div class="gcwo-cat-field"><span>Locais</span>${chipGroupHtml('gcwoCatLocais', LOCAIS_OPCOES, ex.locais)}</div>
      <div class="gcwo-cat-field"><span>Equipamento</span>${chipGroupHtml('gcwoCatEquipamento', EQUIPAMENTO_OPCOES, ex.equipamento)}</div>
      <div class="gcwo-cat-field"><span>Contexto do exercício</span>${chipGroupHtml('gcwoCatContextos', CONTEXTOS_EXERCICIO_OPCOES, ex.contextos_exercicio)}</div>
      <div class="gcwo-cat-field"><span>Objetivo</span>${chipGroupHtml('gcwoCatObjetivos', OBJETIVOS_EXERCICIO_OPCOES, ex.objetivos_exercicio)}</div>

      <div class="gcwo-cat-togglerow">
        <span class="gcwo-cat-togglelabel">Definir ritmo desta série</span>
        <label class="gcwo-cat-switch">
          <input type="checkbox" id="gcwoCatRitmoToggle" ${ritmoInicial ? 'checked' : ''}>
          <span class="gcwo-cat-track"></span><span class="gcwo-cat-thumb"></span>
        </label>
      </div>
      <div class="gcwo-cat-row2" id="gcwoCatRitmoFields" style="display:${ritmoInicial ? '' : 'none'}">
        <label class="gcwo-cat-field"><span>Concêntrica (s)</span><input type="number" min="0" id="gcwoCatConc" value="${ex.tempo_concentrico_s ?? ''}"></label>
        <label class="gcwo-cat-field"><span>Excêntrica (s)</span><input type="number" min="0" id="gcwoCatExc" value="${ex.tempo_excentrico_s ?? ''}"></label>
      </div>

      <div class="gcwo-cat-section">
        <h4>Ajustes de máquina</h4>
        <button type="button" class="gcBtnGhost gcBtnSm" id="gcwoCatAddAjuste">${ICON_PLUS} Ajuste</button>
      </div>
      <div class="gcwo-ajustelist" id="gcwoCatAjustes"></div>

      <div class="gcwo-cat-technique">
        <h4>Execução correta</h4>
        ${_state.tecnicaInfoDisponivel ? TECNICA_SECCOES.map(([chave, titulo]) => `<label class="gcwo-cat-field"><span>${titulo}</span><textarea data-tecnica="${chave}" rows="4" placeholder="Uma indicação por linha">${escHtml((ex.tecnica_info[chave] || []).join('\n'))}</textarea></label>`).join('') : '<p>A informação estruturada ficará disponível depois de aplicar a migração aprovada.</p>'}
      </div>

      <span class="gcwo-cat-erro" id="gcwoCatErro">${escHtml(_state.panelErro)}</span>
    </div>
    <div class="gcwo-cat-panel-footer">
      <button type="button" class="gcBtnGhost" id="gcwoCatCancelar">Cancelar</button>
      <button type="button" class="gcBtnPrimary" id="gcwoCatGuardar">Guardar exercício</button>
    </div>
  `;

  renderAjustes();

  document.getElementById('gcwoCatFechar').addEventListener('click', closePanel);
  document.getElementById('gcwoCatCancelar').addEventListener('click', closePanel);
  document.getElementById('gcwoCatGuardar').addEventListener('click', handleGuardar);

  document.getElementById('gcwoCatNome').addEventListener('input', e => { ex.name = e.target.value; });
  document.getElementById('gcwoCatFavorito').addEventListener('change', e => { ex.is_favorite = e.target.checked; });
  document.getElementById('gcwoCatIncremento').addEventListener('input', e => { ex.incremento_default = e.target.value === '' ? null : Number(e.target.value); });
  wireChipGroup('gcwoCatCategoria', ex.categoria);
  wireChipGroup('gcwoCatLocais', ex.locais);
  wireChipGroup('gcwoCatEquipamento', ex.equipamento);
  wireChipGroup('gcwoCatContextos', ex.contextos_exercicio);
  wireChipGroup('gcwoCatObjetivos', ex.objetivos_exercicio);
  panel.querySelectorAll('[data-tecnica]').forEach(campo => campo.addEventListener('input', e => { ex.tecnica_info[e.target.dataset.tecnica] = linhasTecnica(e.target.value); }));

  document.getElementById('gcwoCatRitmoToggle').addEventListener('change', e => {
    document.getElementById('gcwoCatRitmoFields').style.display = e.target.checked ? '' : 'none';
  });
  document.getElementById('gcwoCatConc').addEventListener('input', e => { ex.tempo_concentrico_s = e.target.value === '' ? null : Number(e.target.value); });
  document.getElementById('gcwoCatExc').addEventListener('input', e => { ex.tempo_excentrico_s = e.target.value === '' ? null : Number(e.target.value); });

  const drop = document.getElementById('gcwoCatFotoDrop');
  const input = document.getElementById('gcwoCatFotoInput');
  const selecionarFoto = (file) => {
    if (!file || !file.type.startsWith('image/')) return;
    _state.panelFotoFile = file;
    _state.panelFotoRemovida = false;
    _state.panelFotoPreviewUrl = URL.createObjectURL(file);
    renderPanel();
  };
  drop.addEventListener('click', () => input.click());
  drop.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      input.click();
    }
  });
  ['dragenter', 'dragover'].forEach(eventName => drop.addEventListener(eventName, (e) => {
    e.preventDefault();
    drop.classList.add('is-dragging');
  }));
  ['dragleave', 'drop'].forEach(eventName => drop.addEventListener(eventName, (e) => {
    e.preventDefault();
    drop.classList.remove('is-dragging');
  }));
  drop.addEventListener('drop', (e) => selecionarFoto(e.dataTransfer?.files?.[0]));
  input.addEventListener('change', () => {
    selecionarFoto(input.files[0]);
  });
  document.getElementById('gcwoCatTrocarFoto').addEventListener('click', (e) => { e.stopPropagation(); input.click(); });
  document.getElementById('gcwoCatRemoverFoto').addEventListener('click', (e) => {
    e.stopPropagation();
    _state.panelFotoFile = null;
    _state.panelFotoPreviewUrl = null;
    _state.panelFotoRemovida = true;
    renderPanel();
  });

  document.getElementById('gcwoCatAddAjuste').addEventListener('click', () => {
    ex.ajustes_maquina.push({ etiqueta: '', valor: '' });
    renderAjustes();
  });
}

function chipGroupHtml(id, opcoes, selecionados) {
  return `<div class="gcwo-cat-chipgroup" id="${id}">${opcoes.map(o => `<span class="gcwo-cat-chip${selecionados.includes(o) ? ' on' : ''}" data-value="${escAttr(o)}">${escHtml(o)}</span>`).join('')}</div>`;
}

function wireChipGroup(id, arr) {
  document.getElementById(id).querySelectorAll('.gcwo-cat-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      const v = chip.getAttribute('data-value');
      const i = arr.indexOf(v);
      if (i === -1) arr.push(v); else arr.splice(i, 1);
      chip.classList.toggle('on');
    });
  });
}

function renderAjustes() {
  const ex = _state.panelExercicio;
  const host = document.getElementById('gcwoCatAjustes');
  if (!host) return;
  if (!ex.ajustes_maquina.length) {
    host.innerHTML = `<div class="gcwo-cat-empty" style="padding:2px;">Sem ajustes definidos.</div>`;
    return;
  }
  host.innerHTML = ex.ajustes_maquina.map((a, i) => `
    <div class="gcwo-ajusterow" data-i="${i}">
      <input type="text" class="aEtiqueta" placeholder="Etiqueta — ex: Altura do banco" value="${escAttr(a.etiqueta)}">
      <input type="text" class="aValor" placeholder="Valor — ex: 3" value="${escAttr(a.valor)}">
      <button type="button" title="Remover ajuste">${ICON_TRASH}</button>
    </div>`).join('');
  host.querySelectorAll('.gcwo-ajusterow').forEach(row => {
    const i = Number(row.getAttribute('data-i'));
    row.querySelector('.aEtiqueta').addEventListener('input', e => { ex.ajustes_maquina[i].etiqueta = e.target.value; });
    row.querySelector('.aValor').addEventListener('input', e => { ex.ajustes_maquina[i].valor = e.target.value; });
    row.querySelector('button').addEventListener('click', () => { ex.ajustes_maquina.splice(i, 1); renderAjustes(); });
  });
}

/* ================================================================
   Gravação — upload de foto (se aplicável) + insert/update
   ================================================================ */
async function handleGuardar() {
  const ex = _state.panelExercicio;
  const btn = document.getElementById('gcwoCatGuardar');
  const erroEl = document.getElementById('gcwoCatErro');
  erroEl.textContent = '';

  const nome = (ex.name || '').trim();
  const categoria = ex.categoria || [];
  const locais = ex.locais || [];
  const equipamento = ex.equipamento || [];
  const contextosExercicio = ex.contextos_exercicio || [];
  const objetivosExercicio = ex.objetivos_exercicio || [];
  if (!nome) { erroEl.textContent = 'Falta o nome do exercício.'; return; }
  if (!categoria.length) { erroEl.textContent = 'Falta pelo menos uma categoria.'; return; }
  if (!locais.length) { erroEl.textContent = 'Falta pelo menos um local.'; return; }
  if (!equipamento.length) { erroEl.textContent = 'Falta pelo menos um equipamento.'; return; }
  if (!contextosExercicio.length) { erroEl.textContent = 'Falta pelo menos um contexto do exercício.'; return; }
  if (!objetivosExercicio.length) { erroEl.textContent = 'Falta pelo menos um objetivo do exercício.'; return; }

  const ritmoOn = document.getElementById('gcwoCatRitmoToggle').checked;
  const tempoConcentrico = ritmoOn ? ex.tempo_concentrico_s : null;
  const tempoExcentrico = ritmoOn ? ex.tempo_excentrico_s : null;
  if (ritmoOn && (tempoConcentrico == null || tempoExcentrico == null)) {
    erroEl.textContent = 'Preenche os dois campos de ritmo, ou desliga o interruptor.';
    return;
  }

  btn.disabled = true;
  btn.textContent = 'A gravar…';

  try {
    let photoUrl = ex.photo_url || null;

    if (_state.panelFotoFile) {
      const file = _state.panelFotoFile;
      const ext = MIME_EXT[file.type] || 'jpg';
      const path = `${crypto.randomUUID()}.${ext}`;
      const { error: upErr } = await window.sb.storage.from('wo-exercises').upload(path, file, { contentType: file.type });
      if (upErr) throw new Error(`Falha no upload da foto: ${upErr.message || upErr}`);
      const { data: pub } = window.sb.storage.from('wo-exercises').getPublicUrl(path);
      photoUrl = pub?.publicUrl || null;
    } else if (_state.panelFotoRemovida) {
      photoUrl = null;
    }

    const ajustesLimpos = ex.ajustes_maquina
      .map(a => ({ etiqueta: (a.etiqueta || '').trim(), valor: (a.valor || '').trim() }))
      .filter(a => a.etiqueta);

    const payload = {
      name: nome,
      categoria,
      locais,
      equipamento,
      contextos_exercicio: contextosExercicio,
      objetivos_exercicio: objetivosExercicio,
      tempo_concentrico_s: tempoConcentrico,
      tempo_excentrico_s: tempoExcentrico,
      ajustes_maquina: ajustesLimpos,
      photo_url: photoUrl,
      is_favorite: !!ex.is_favorite,
      incremento_default: ex.incremento_default,
    };
    if (_state.tecnicaInfoDisponivel) {
      payload.tecnica_info = tecnicaTemConteudo(ex.tecnica_info) ? ex.tecnica_info : null;
      payload.tecnica_notas = tecnicaTextoLegado(ex.tecnica_info);
    }

    if (!ex.id) {
      payload.created_by = G.sessionUser.id;
      const { error } = await window.sb.from('wo_exercises').insert(payload);
      if (error) throw new Error(`Falha ao criar exercício: ${error.message || error}`);
    } else {
      const { error } = await window.sb.from('wo_exercises').update(payload).eq('id', ex.id);
      if (error) throw new Error(`Falha ao atualizar exercício: ${error.message || error}`);
    }

    closePanel();
    await loadExercicios();
  } catch (err) {
    console.error('[catalogo] erro a gravar exercício:', err);
    erroEl.textContent = 'Erro ao gravar: ' + (err?.message || err);
    btn.disabled = false;
    btn.textContent = 'Guardar exercício';
  }
}
