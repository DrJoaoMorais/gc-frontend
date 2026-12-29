import { mergeTreatmentPlan } from "../../../consultation-treatment-plan.js?v=20261229-tratamentos";
import { createPdfPages } from "./pdf-pages.js";
import { createPdfDraft } from "./pdf-draft.js";
import { clinicalHTML } from "../../../clinical-editor/content.js";
import { fetchPrivatePdf } from "../../_shared/doctor-signature.js";

// =================================================================
// relatorio-consulta.js  ·  Relatório de Consulta v2
// =================================================================
// Modal split form/preview. Carrega dados de uma consulta específica.
// Renderiza preview live com shell v2 + patient-card + secções.
// PDF e exame objectivo entram nos sub-passos seguintes (3.5.b/c).
// =================================================================

import { buildShellV2, loadClinicById, loadCurrentDoctor, getVinhetaDataUrl, buildFriendlyFileName, openAndDownloadPdf } from '../_shell/shell-v2.js?v=2026-10-08-pdf-nomes';
import { buildPatientCard } from '../_components/patient-card.js?v=2026-10-06-seguros-v2';
import { makeModalDraggable } from '../shared/modal-drag.js';

const escAttr = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({
  '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
}[c]));
const escHtml = escAttr;

// Sanitiza HTML do editor Quill (HDA): mantém tags de formatação seguras,
// remove scripts, handlers de eventos e atributos perigosos.
function gcv2SanitizeHTML(html) { return clinicalHTML(html); }
if (typeof window !== 'undefined') {
  window.gcv2SanitizeHTML = gcv2SanitizeHTML;
}

// -----------------------------------------------------------------
// CSS loaders
// -----------------------------------------------------------------
function ensureShellCss() {
  if (document.querySelector('link[data-gcv2-shell]')) return;
  const lnk = document.createElement('link');
  lnk.rel = 'stylesheet';
  lnk.href = new URL('../_shell/shell-v2.css', import.meta.url).href;
  lnk.dataset.gcv2Shell = '1';
  document.head.appendChild(lnk);
}

function ensureAtestadoCss() {
  if (document.querySelector('link[data-gcv2-atestado]')) return;
  const lnk = document.createElement('link');
  lnk.rel = 'stylesheet';
  lnk.href = new URL('../atestados/atestado.css', import.meta.url).href;
  lnk.dataset.gcv2Atestado = '1';
  document.head.appendChild(lnk);
}

function ensureEvolutivoCss() {
  if (document.querySelector('link[data-gcv2-evo]')) return;
  const lnk = document.createElement('link');
  lnk.rel = 'stylesheet';
  lnk.href = new URL('../../../comparativo/evolutivo.css', import.meta.url).href;
  lnk.dataset.gcv2Evo = '1';
  document.head.appendChild(lnk);
}
function ensureRelConsultaCss() {
  if (document.querySelector('link[data-gcv2-rc]')) return;
  const lnk = document.createElement('link');
  lnk.rel = 'stylesheet';
  lnk.href = new URL('./relatorio-consulta.css?v=2026-10-05-pdf-paginas', import.meta.url).href;
  lnk.dataset.gcv2Rc = '1';
  document.head.appendChild(lnk);
}

// -----------------------------------------------------------------
// Carregamento de dados
// -----------------------------------------------------------------
async function loadConsultation(consultationId) {
  if (!consultationId) return null;
  const { data, error } = await window.sb
    .from('consultations')
    .select('id, clinic_id, patient_id, report_date, hda, objectives, plan_text, created_at, updated_at')
    .eq('id', consultationId)
    .single();
  if (error) { console.error('[rc] erro a obter consulta:', error); return null; }
  return data;
}

async function loadPatient(patientId) {
  if (!patientId) return null;
  const { data, error } = await window.sb
    .from('patients')
    .select('id, full_name, dob, sex, nif, sns, cc_number, passport_id, address_line1, postal_code, city, insurance_provider, insurance_policy_number, insurances')
    .eq('id', patientId)
    .single();
  if (error) { console.error('[rc] erro a obter doente:', error); return null; }
  return data;
}

async function loadDiagnoses(consultationId) {
  const { data: links, error } = await window.sb
    .from("consultation_diagnoses")
    .select("diagnosis_id")
    .eq("consultation_id", consultationId);
  if (error || !links?.length) return [];

  const ids = [...new Set(links.map(l => l.diagnosis_id).filter(Boolean))];
  if (!ids.length) return [];

  const { data: cat } = await window.sb
    .from("diagnoses_catalog")
    .select("id, code, label")
    .in("id", ids);

  return (cat || []).map(d => ({ id: d.id, code: d.code || "", label: d.label || "" }));
}

async function loadPlano(consultationId, planText) {
  const { data: links, error } = await window.sb
    .from("consultation_treatments")
    .select("treatment_id, qty")
    .eq("consultation_id", consultationId);
  if (error) throw error;
  if (!links?.length) return mergeTreatmentPlan([], planText);

  const ids = [...new Set(links.map(l => l.treatment_id).filter(Boolean))];
  if (!ids.length) return mergeTreatmentPlan([], planText);

  const { data: cat, error: catalogError } = await window.sb
    .from("treatments_catalog")
    .select("id, code, label, sort_order")
    .in("id", ids);

  if (catalogError) throw catalogError;
  const byId = Object.fromEntries((cat || []).map(t => [t.id, t]));
  return mergeTreatmentPlan(links
    .map(l => ({
      id: l.treatment_id,
      code: byId[l.treatment_id]?.code || "",
      label: byId[l.treatment_id]?.label || "",
      qty: l.qty || null,
      sort_order: byId[l.treatment_id]?.sort_order ?? 999
    }))
    .sort((a, b) => a.sort_order - b.sort_order), planText);
}

async function loadAssessments(consultationId) {
  const { data, error } = await window.sb
    .from('consultation_assessments')
    .select('id, assessment_type, assessment_side, assessment_date, data')
    .eq('consultation_id', consultationId);
  if (error) { console.error('[rc] erro a obter assessments:', error); return []; }
  return data || [];
}

// -----------------------------------------------------------------
// Renderers dinâmicos (IIFEs carregadas como <script>)
// -----------------------------------------------------------------

function ensureExameRender() {
  if (typeof window.gcv2RenderExameObjectivoV2 === 'function') return Promise.resolve();
  return new Promise((resolve) => {
    const s = document.createElement('script');
    s.src = new URL('../_renderers/exame-render-v2.js', import.meta.url).href;
    s.onload = resolve;
    s.onerror = () => { console.warn('[rc] exame-render-v2.js não carregou'); resolve(); };
    document.head.appendChild(s);
  });
}

function ensureDinamometriaTable() {
  if (typeof window.gcv2HydrateDynTables === 'function') return Promise.resolve();
  return new Promise((resolve) => {
    const s = document.createElement('script');
    s.src = new URL('../_components/dinamometria-table.js', import.meta.url).href;
    s.onload = resolve;
    s.onerror = () => { console.warn('[rc] dinamometria-table.js não carregou'); resolve(); };
    document.head.appendChild(s);
  });
}

// -----------------------------------------------------------------
// Modal principal
// -----------------------------------------------------------------
export async function openRelatorioConsultaModal({ patientId, consultationId, onClose } = {}) {
  if (!patientId || !consultationId) {
    console.warn('[rc] precisa de patientId E consultationId');
    return;
  }

  ensureShellCss();
  ensureAtestadoCss();
  ensureRelConsultaCss();
  ensureEvolutivoCss();

  const consultation = await loadConsultation(consultationId);
  if (!consultation) { alert('Consulta não encontrada'); return; }

  const clinicId = consultation.clinic_id;

  const [patient, clinic, doctor, vinhetaUrl, diagnoses, plano, assessments] = await Promise.all([
    loadPatient(consultation.patient_id),
    loadClinicById(clinicId),
    loadCurrentDoctor(),
    getVinhetaDataUrl(),
    loadDiagnoses(consultationId),
    loadPlano(consultationId, consultation.plan_text),
    loadAssessments(consultationId),
  ]);

  let therapistHtml = '';
  if (assessments.some(a => a.assessment_type === 'teleconsulta')) {
    try {
      const { data: requests, error } = await window.sb.rpc('therapist_scale_list', { p_consultation: consultationId });
      if (error && error.code !== 'PGRST202') throw error;
      if (!error) {
        const { clinicalResultHtml } = await import('../../../terapeuta/forms.js');
        therapistHtml = (requests || []).filter(r => r.status === 'completed').map(clinicalResultHtml).join('');
        if (therapistHtml) therapistHtml = '<h3>Avaliações realizadas</h3>' + therapistHtml;
      }
    } catch (error) {
      console.warn('[rc] respostas do terapeuta indisponíveis', error);
      therapistHtml = '<p>Não foi possível carregar os resultados do terapeuta. Atualize antes de emitir.</p>';
    }
  }
  await Promise.all([ensureExameRender(), ensureDinamometriaTable()]);

  // ── Quadro Evolutivo: dados brutos para a selecção de regiões no modal ──
  const { data: todosAssessments } = await window.sb
    .from('consultation_assessments')
    .select('assessment_type, assessment_side, assessment_date, consultation_id, data')
    .eq('patient_id', consultation.patient_id)
    .order('assessment_date', { ascending: true });

  const { labelRegiao } = await import(
    new URL('../../../comparativo/evolutivo-motor.js', import.meta.url)
  );
  const regioesEvo = (() => {
    const porRegiao = {};
    for (const r of (todosAssessments || [])) {
      const chave = `${r.assessment_type}|${r.assessment_side || ''}`;
      if (!porRegiao[chave]) {
        porRegiao[chave] = {
          chave,
          tipo: r.assessment_type,
          lado: r.assessment_side,
          label: labelRegiao(r.assessment_type, r.assessment_side),
          datas: [],
        };
      }
      porRegiao[chave].datas.push(r.assessment_date);
    }
    const chavesHoje = new Set((assessments || []).map(a => `${a.assessment_type}|${a.assessment_side || ''}`));
    return Object.values(porRegiao).map(reg => ({
      ...reg,
      datas: [...new Set(reg.datas)].sort(),
      hoje: chavesHoje.has(reg.chave),
    })).sort((a, b) => (b.hoje - a.hoje) || a.label.localeCompare(b.label));
  })();
  const evoTodasDatas = [...new Set(regioesEvo.flatMap(r => r.datas))].sort();
  const evoDataMin = evoTodasDatas[0] || '';
  const evoDataMax = evoTodasDatas[evoTodasDatas.length - 1] || '';

  // Estado local — campos editáveis
  const _y = new Date().getFullYear().toString().slice(-2);
  const _s = String(Math.floor(Date.now() / 1000) % 100000).padStart(5, '0');
  const state = {
    date: consultation.report_date || new Date().toISOString().slice(0, 10),
    hda: consultation.hda || '',
    objectives: consultation.objectives || '',
    incluirObjectivos: !!(consultation.objectives && consultation.objectives.trim()),
    conclusao: '',
    compacto: false,
    sessoes: 20,
    docNumber: 'JM-' + _y + '-' + _s + '-A',
    evoSelecionadas: new Set(
      regioesEvo.filter(r => r.hoje).flatMap(r => r.datas.map(d => `${r.chave}|${d}`))
    ),
  };

  // Construir overlay
  const overlay = document.createElement('div');
  overlay.className = 'gcv2-atestado-overlay';
  overlay.innerHTML = `
    <div class="gcv2-atestado-modal gcv2-rc-modal">
      <header class="gcv2-atestado-head">
        <h2>Relatório Médico</h2>
        <button class="gcv2-at-close" aria-label="Fechar">×</button>
      </header>

      <div class="gcv2-atestado-split">
        <aside class="gcv2-atestado-form">

          <label class="gcv2-at-field">
            <span>Data do relatório</span>
            <input type="date" id="gcv2-rc-date" value="${escAttr(state.date)}">
          </label>

          <label class="gcv2-at-field">
            <span>Anamnese / HDA <small>(editável)</small></span>
            <textarea id="gcv2-rc-hda" rows="8" placeholder="História da doença actual…">${escHtml(state.hda)}</textarea>
          </label>

          <div class="gcv2-rc-evo-select" id="gcv2-rc-evo-select">
            <span class="gcv2-at-field-label">Quadro Evolutivo <small>(seleccione o que entra no PDF)</small></span>
            <div class="gcv2-rc-evo-toggle-all">
              <a href="#" id="gcv2-rc-evo-all">Seleccionar tudo</a>
              <a href="#" id="gcv2-rc-evo-none">Limpar tudo</a>
            </div>
            ${regioesEvo.map(reg => `
              <div class="gcv2-rc-evo-bloco${reg.hoje ? ' aberto' : ''}" data-chave="${escAttr(reg.chave)}">
                <label class="gcv2-rc-evo-row${reg.hoje ? ' hoje' : ''}">
                  <input type="checkbox" class="gcv2-rc-evo-master" ${reg.hoje ? 'checked' : ''}>
                  <span class="gcv2-rc-evo-nome">${escHtml(reg.label)}</span>
                  <span class="gcv2-rc-evo-count">${reg.datas.length} avaliaç${reg.datas.length === 1 ? 'ão' : 'ões'}</span>
                  <span class="gcv2-rc-evo-chevron">${reg.hoje ? '▾' : '▸'}</span>
                </label>
                <div class="gcv2-rc-evo-datas">
                  ${reg.datas.map(d => {
                    const [ano, mes, dia] = d.split('-');
                    const meses = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
                    const dLabel = `${parseInt(dia)} ${meses[parseInt(mes) - 1]} ${ano}`;
                    return `
                    <label class="gcv2-rc-evo-data-row">
                      <input type="checkbox" class="gcv2-rc-evo-data" data-key="${escAttr(reg.chave + '|' + d)}" ${reg.hoje ? 'checked' : ''}>
                      ${escHtml(dLabel)}
                    </label>`;
                  }).join('')}
                </div>
              </div>`).join('')}
            <div class="gcv2-rc-evo-datas-intervalo">
              <div class="gcv2-rc-evo-dt">
                <label for="gcv2-rc-evo-de">De</label>
                <input type="date" id="gcv2-rc-evo-de" value="${escAttr(evoDataMin)}" min="${escAttr(evoDataMin)}" max="${escAttr(evoDataMax)}">
              </div>
              <div class="gcv2-rc-evo-dt">
                <label for="gcv2-rc-evo-ate">Até</label>
                <input type="date" id="gcv2-rc-evo-ate" value="${escAttr(evoDataMax)}" min="${escAttr(evoDataMin)}" max="${escAttr(evoDataMax)}">
              </div>
            </div>
            <p class="gcv2-rc-evo-hint">Sem selecção, o Quadro Evolutivo não aparece no PDF.</p>
          </div>

          <label class="gcv2-at-field">
            <span>
              <input type="checkbox" id="gcv2-rc-objectivos-check" ${state.incluirObjectivos ? 'checked' : ''}>
              Objectivos <small>(seleccione se entra no PDF)</small>
            </span>
            <textarea id="gcv2-rc-objectivos" rows="4" placeholder="Objectivos da consulta…">${escHtml(state.objectives)}</textarea>
          </label>

          <div class="gcv2-rc-readonly-block">
            <span class="gcv2-at-field-label">Diagnósticos <small>(só leitura · da consulta)</small></span>
            <div class="gcv2-rc-list" id="gcv2-rc-dx-list">
              ${diagnoses.length === 0
                ? '<em>(sem diagnósticos registados nesta consulta)</em>'
                : diagnoses.map(d => `<div>• ${escHtml(d.label || '—')}</div>`).join('')}
            </div>
          </div>

            <div class="gcv2-rc-row">
          <label class="gcv2-at-field">
            <span>Nº de sessões <small>(prescrição do plano)</small></span>
            <input type="number" id="gcv2-rc-sessoes" min="1" max="60" step="1" value="20">
          </label>
          <div class="gcv2-rc-readonly-block">
            <span class="gcv2-at-field-label">Plano terapêutico <small>(só leitura · da consulta)</small></span>
            <div class="gcv2-rc-list" id="gcv2-rc-plano-list">
              ${plano.length === 0
                ? '<em>(sem plano registado nesta consulta)</em>'
                : plano.map(p => `<div>• ${escHtml(p.label || '—')}</div>`).join('')}
            </div>
          </div>
            </div>

          <label class="gcv2-at-field">
            <span>Conclusão <small>(opcional · só aparece no PDF se preenchida)</small></span>
            <textarea id="gcv2-rc-conclusao" rows="4" placeholder="Síntese clínica / parecer (opcional)…"></textarea>
          </label>

          <label class="gcv2-at-field">
            <span>Espaçamento do relatório</span>
            <select id="gcv2-rc-spacing">
              <option value="normal">Normal</option>
              <option value="compact">Compacto</option>
            </select>
          </label>
          <p id="gcv2-rc-pdf-status" role="status" aria-live="polite">Ver PDF mostra as páginas reais à direita, sem guardar o documento.</p>
          <div class="gcv2-at-actions" style="flex-wrap:wrap;">
            <button class="gcv2-btn gcv2-btn-secondary" id="gcv2-rc-cancel">Fechar</button>
            <button class="gcv2-btn gcv2-btn-secondary" id="gcv2-rc-view">Ver PDF</button>
            <button class="gcv2-btn gcv2-btn-primary" id="gcv2-rc-gen" disabled>Guardar PDF</button>
          </div>

        </aside>

        <main class="gcv2-atestado-preview">
          <div id="gcv2-rc-preview-host"></div>
          <div id="gcv2-rc-pdf-pages" hidden></div>
        </main>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  makeModalDraggable(
    overlay,
    overlay.querySelector('.gcv2-atestado-modal'),
    overlay.querySelector('.gcv2-atestado-head')
  );

  // -------- Conteúdo do relatório --------
  async function buildReportContent() {
    const cardHtml = buildPatientCard({ patient, mode: 'full' });

    const hdaHtml = state.hda && state.hda.trim()
      ? `<section class="gcv2-rc-section gcv2-rc-flow">
           <h3 class="gcv2-rc-h3">Anamnese / História da Doença Actual</h3>
           <div class="gcv2-rc-prose">${window.gcv2SanitizeHTML(state.hda)}</div>
         </section>`
      : '';

    const dxHtml = diagnoses.length
      ? `<section class="gcv2-rc-section">
           <h3 class="gcv2-rc-h3">Diagnósticos</h3>
           <ul class="gcv2-rc-list-ul">${diagnoses.map(d => `<li>${d.code ? 'ICD-9 ' + escHtml(d.code) + ' — ' : ''}${escHtml(d.label || '—')}</li>`).join('')}</ul>
         </section>`
      : '';

    const examHtml = await (async () => {
      if (!assessments.length || typeof window.gcv2RenderExameObjectivoV2 !== 'function') return '';
      const parts = [];
      for (const a of assessments) {
        if (!a.assessment_type || !a.data) continue;
        try {
          const mod = await import(new URL(`../../../obj/configs/${a.assessment_type}.js`, import.meta.url));
          const cfg = mod.default;
          const html = window.gcv2RenderExameObjectivoV2(cfg, a.data);
          if (html) parts.push(`<section class="gcv2-rc-section gcv2-rc-flow"><div class="gcv2-rc-exam">${html}</div></section>`);
        } catch (e) {
          console.warn('[rc] config não encontrada para:', a.assessment_type, e);
        }
      }
      if (therapistHtml) parts.push('<section class="gcv2-rc-section">' + therapistHtml + '</section>');
      return parts.join('\n');
    })();

    const planoHtml = plano.length
      ? `<section class="gcv2-rc-section">
           <h3 class="gcv2-rc-h3">Plano Terapêutico</h3>
           <p class="gcv2-rc-prescricao">R/ ${state.sessoes} Sessões de Tratamentos de Medicina Física e de Reabilitação com:</p>
           <ul class="gcv2-rc-list-ul">${plano.map(p => `<li>${p.code ? escHtml(p.code) + ' - ' : ''}${escHtml(p.label || '—')}</li>`).join('')}</ul>
         </section>`
      : '';

    const conclusaoHtml = state.conclusao && state.conclusao.trim()
      ? `<section class="gcv2-rc-section">
           <h3 class="gcv2-rc-h3">Conclusão</h3>
           <div class="gcv2-rc-prose">${escHtml(state.conclusao).replace(/\n/g, '<br>')}</div>
         </section>`
      : '';

    /* ── Quadro Evolutivo ── */
    const evolutivoHtml = await (async () => {
      if (!assessments.length) return '';
      try {
        const { construirEvolutivo } = await import(
          new URL('../../../comparativo/evolutivo-motor.js', import.meta.url)
        );
        const { renderEvoTabelas } = await import(
          new URL('../../../comparativo/evolutivo-render.js', import.meta.url)
        );
        const { data: todos, error } = await window.sb
          .from('consultation_assessments')
          .select('assessment_type, assessment_side, assessment_date, consultation_id, data')
          .eq('patient_id', consultation.patient_id)
          .order('assessment_date', { ascending: true });
        if (error || !todos?.length) return '';
        const registosSelecionados = todos.filter(r => {
          const chave = `${r.assessment_type}|${r.assessment_side || ''}|${r.assessment_date}`;
          return state.evoSelecionadas.has(chave);
        });
        if (!registosSelecionados.length) return '';
        const registosAteData = registosSelecionados;
        const datas = [...new Set(registosAteData.map(r => r.assessment_date))].sort();
        const estrutura = construirEvolutivo(registosAteData, datas);
        if (!estrutura.length) return '';
        return `<section class="gcv2-rc-section gcv2-rc-flow">
          <h3 class="gcv2-rc-h3">Quadro Evolutivo</h3>
          <div class="gcv2-rc-evolutivo">${renderEvoTabelas(estrutura, datas)}</div>
        </section>`;
      } catch(e) {
        console.warn('[rc] evolutivo erro:', e);
        return '';
      }
    })();

    const objectivosHtml = (state.incluirObjectivos && state.objectives && state.objectives.trim())
      ? `<section class="gcv2-rc-section gcv2-rc-flow">
           <h3 class="gcv2-rc-h3">Objectivos</h3>
           <div class="gcv2-rc-prose">${window.gcv2SanitizeHTML(state.objectives)}</div>
         </section>`
      : '';

    return `
      <div class="gcv2-rc-content">
        ${cardHtml}
        ${hdaHtml}
        ${examHtml}
        ${evolutivoHtml}
        ${objectivosHtml}
        ${dxHtml}
        ${planoHtml}
        ${conclusaoHtml}
      </div>
    `;
  }

  // -------- Render do preview --------
  let previewRevision = 0;
  let previewReady;
  function renderPreview() {
    previewReady = updatePreview(++previewRevision);
    return previewReady;
  }
  async function updatePreview(revision) {
    const contentHtml = await buildReportContent();
    const shellHtml = buildShellV2({
      clinic, doctor,
      config: {
        kicker: '',
        title: 'Relatório Médico',
        date: state.date,
        vinhetaUrl,
      },
      contentHtml,
    });
    const host = overlay.querySelector('#gcv2-rc-preview-host');
    if (host && overlay.isConnected && revision === previewRevision) {
      host.innerHTML = shellHtml;
      host.classList.toggle('gcv2-rc-compact', state.compacto);
      if (typeof window.gcv2HydrateDynTables === 'function') window.gcv2HydrateDynTables(host);
    }
  }

  renderPreview();

  // -------- Bindings (live preview) --------
  overlay.querySelector('#gcv2-rc-date').addEventListener('change', (e) => {
    state.date = e.target.value;
    renderPreview();
  });

  overlay.querySelector('#gcv2-rc-hda').addEventListener('input', (e) => {
    state.hda = e.target.value;
    renderPreview();
  });

  overlay.querySelector('#gcv2-rc-objectivos-check').addEventListener('change', (e) => {
    state.incluirObjectivos = e.target.checked;
    renderPreview();
  });

  overlay.querySelector('#gcv2-rc-objectivos').addEventListener('input', (e) => {
    state.objectives = e.target.value;
    renderPreview();
  });

  overlay.querySelector('#gcv2-rc-conclusao').addEventListener('input', (e) => {
    state.conclusao = e.target.value;
    renderPreview();
  });

  overlay.querySelector('#gcv2-rc-sessoes').addEventListener('input', (e) => {
    const n = parseInt(e.target.value, 10);
    state.sessoes = (Number.isFinite(n) && n > 0) ? n : 20;
    renderPreview();
  });

  // -------- Quadro Evolutivo: selecção de regiões/datas --------
  const evoSelectEl = overlay.querySelector('#gcv2-rc-evo-select');
  evoSelectEl.addEventListener('click', (e) => {
    const chevron = e.target.closest('.gcv2-rc-evo-chevron');
    if (chevron) {
      chevron.closest('.gcv2-rc-evo-bloco').classList.toggle('aberto');
      chevron.textContent = chevron.closest('.gcv2-rc-evo-bloco').classList.contains('aberto') ? '▾' : '▸';
      return;
    }
  });
  evoSelectEl.addEventListener('change', (e) => {
    if (e.target.classList.contains('gcv2-rc-evo-master')) {
      const bloco = e.target.closest('.gcv2-rc-evo-bloco');
      const checked = e.target.checked;
      bloco.querySelectorAll('.gcv2-rc-evo-data').forEach(cb => {
        cb.checked = checked;
        if (checked) state.evoSelecionadas.add(cb.dataset.key);
        else state.evoSelecionadas.delete(cb.dataset.key);
      });
      renderPreview();
      return;
    }
    if (e.target.classList.contains('gcv2-rc-evo-data')) {
      if (e.target.checked) state.evoSelecionadas.add(e.target.dataset.key);
      else state.evoSelecionadas.delete(e.target.dataset.key);
      const bloco = e.target.closest('.gcv2-rc-evo-bloco');
      const todas = bloco.querySelectorAll('.gcv2-rc-evo-data');
      const marcadas = bloco.querySelectorAll('.gcv2-rc-evo-data:checked');
      bloco.querySelector('.gcv2-rc-evo-master').checked = marcadas.length === todas.length;
      bloco.querySelector('.gcv2-rc-evo-master').indeterminate = marcadas.length > 0 && marcadas.length < todas.length;
      renderPreview();
    }
  });
  overlay.querySelector('#gcv2-rc-evo-all').addEventListener('click', (e) => {
    e.preventDefault();
    evoSelectEl.querySelectorAll('.gcv2-rc-evo-data').forEach(cb => {
      cb.checked = true;
      state.evoSelecionadas.add(cb.dataset.key);
    });
    evoSelectEl.querySelectorAll('.gcv2-rc-evo-master').forEach(cb => { cb.checked = true; cb.indeterminate = false; });
    renderPreview();
  });
  overlay.querySelector('#gcv2-rc-evo-none').addEventListener('click', (e) => {
    e.preventDefault();
    state.evoSelecionadas.clear();
    evoSelectEl.querySelectorAll('.gcv2-rc-evo-data, .gcv2-rc-evo-master').forEach(cb => { cb.checked = false; cb.indeterminate = false; });
    renderPreview();
  });
  function aplicarIntervaloEvo() {
    const de = overlay.querySelector('#gcv2-rc-evo-de').value;
    const ate = overlay.querySelector('#gcv2-rc-evo-ate').value;
    if (!de || !ate) return;
    evoSelectEl.querySelectorAll('.gcv2-rc-evo-bloco').forEach(bloco => {
      bloco.querySelectorAll('.gcv2-rc-evo-data').forEach(cb => {
        const data = cb.dataset.key.split('|').pop();
        const dentro = data >= de && data <= ate;
        cb.checked = dentro;
        if (dentro) state.evoSelecionadas.add(cb.dataset.key);
        else state.evoSelecionadas.delete(cb.dataset.key);
      });
      const todas = bloco.querySelectorAll('.gcv2-rc-evo-data');
      const marcadas = bloco.querySelectorAll('.gcv2-rc-evo-data:checked');
      const master = bloco.querySelector('.gcv2-rc-evo-master');
      master.checked = marcadas.length === todas.length && todas.length > 0;
      master.indeterminate = marcadas.length > 0 && marcadas.length < todas.length;
    });
    renderPreview();
  }
  overlay.querySelector('#gcv2-rc-evo-de').addEventListener('change', aplicarIntervaloEvo);
  overlay.querySelector('#gcv2-rc-evo-ate').addEventListener('change', aplicarIntervaloEvo);

  // -------- Pré-visualização PDF sem persistência --------
  const viewBtn = overlay.querySelector('#gcv2-rc-view');
  const saveBtn = overlay.querySelector('#gcv2-rc-gen');
  const pdfStatus = overlay.querySelector('#gcv2-rc-pdf-status');
  let busy = false;
  const pdfPages = createPdfPages(overlay.querySelector('#gcv2-rc-pdf-pages'));
  const draft = createPdfDraft({
    async buildHtml() {
      await previewReady;
      const host = overlay.querySelector('#gcv2-rc-preview-host');
      const html = host.innerHTML;
      const styles = Array.from(document.querySelectorAll('link[data-gcv2-shell], link[data-gcv2-atestado], link[data-gcv2-rc], link[data-gcv2-evo]'))
        .map(l => `<link rel="stylesheet" href="${l.href}${l.href.includes('?') ? '&' : '?'}v=${Date.now()}">`).join('\n');
      return `<!doctype html><html lang="pt-PT"><head><meta charset="utf-8">${styles}</head><body class="${state.compacto ? 'gcv2-rc-compact' : ''}">${html}</body></html>`;
    },
    async generate(fullHtml) {
      const resp = await fetchPrivatePdf('https://gc-pdf-proxy.dr-joao-morais.workers.dev/pdf', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ html: fullHtml, media: 'print' }),
      });
      if (!resp.ok) throw new Error(`PDF worker erro ${resp.status}: ${(await resp.text().catch(() => '')).slice(0, 200)}`);
      return new Blob([await resp.arrayBuffer()], { type: 'application/pdf' });
    },
  });
  function invalidatePdf() {
    draft.invalidate();
    pdfPages.clear();
    overlay.querySelector('#gcv2-rc-preview-host').hidden = false;
    saveBtn.disabled = true;
    pdfStatus.textContent = 'O relatório mudou. Selecione Ver PDF para rever as páginas antes de guardar.';
  }
  const form = overlay.querySelector('.gcv2-atestado-form');
  form.addEventListener('input', invalidatePdf, true);
  form.addEventListener('change', invalidatePdf, true);
  form.addEventListener('click', event => {
    if (event.target.closest('#gcv2-rc-evo-all, #gcv2-rc-evo-none')) invalidatePdf();
  }, true);
  overlay.querySelector('#gcv2-rc-spacing').addEventListener('change', event => {
    state.compacto = event.target.value === 'compact';
    renderPreview();
  });
  function lockForm() {
    busy = true;
    const controls = [...form.querySelectorAll('input, textarea, select, button')];
    const disabled = controls.map(control => control.disabled);
    controls.forEach(control => { control.disabled = true; });
    form.querySelectorAll('a').forEach(link => { link.style.pointerEvents = 'none'; });
    return () => {
      busy = false;
      controls.forEach((control, index) => { control.disabled = disabled[index]; });
      form.querySelectorAll('a').forEach(link => { link.style.pointerEvents = ''; });
      saveBtn.disabled = !draft.current();
    };
  }
  viewBtn.addEventListener('click', async () => {
    if (busy) return;
    const unlock = lockForm();
    viewBtn.textContent = 'A preparar PDF…';
    try {
      const { blob } = await draft.preview();
      if (!overlay.isConnected) return;
      overlay.querySelector('#gcv2-rc-preview-host').hidden = true;
      const count = await pdfPages.show(blob);
      if (count === null) return;
      pdfStatus.textContent = `PDF real: ${count} ${count === 1 ? 'página' : 'páginas'}. Veja o conteúdo de cada página à direita. Guardar PDF guarda esta versão.`;
    } catch (error) {
      pdfPages.clear();
      draft.invalidate();
      overlay.querySelector('#gcv2-rc-preview-host').hidden = false;
      pdfStatus.textContent = 'Não foi possível mostrar as páginas do PDF: ' + (error?.message || error);
    } finally { unlock(); viewBtn.textContent = 'Ver PDF'; }
  });

  // -------- Guardar exatamente o PDF revisto --------
  saveBtn.addEventListener('click', async () => {
    if (busy || !draft.current()) return;
    const { blob, html: fullHtml } = draft.current();
    const unlock = lockForm();
    saveBtn.textContent = 'A guardar PDF…';
    try {
      const friendlyFileName = buildFriendlyFileName('RelatorioConsulta', patient?.full_name, state.date);
      openAndDownloadPdf(blob, friendlyFileName);

      const ts = new Date().toISOString().replace(/[:.]/g, '-');
      const title = `Relatório clínico — ${patient?.full_name || 'desconhecido'} — ${state.date}`;
      const fileName = `relatorio-clinico_${state.date}_${ts}.pdf`;
      const path = `clinic_${clinicId || 'unknown'}/patient_${patientId}/relatorios-clinicos/${fileName}`;

      const { error: upErr } = await window.sb.storage.from('documents').upload(path, blob, {
        contentType: 'application/pdf',
        upsert: true,
      });
      if (upErr) throw upErr;

      const { error: insErr } = await window.sb.from('documents').insert({
        clinic_id: clinicId,
        patient_id: patientId,
        consultation_id: consultationId,
        title: `Relatório Médico — ${state.date}`,
        html: fullHtml,
        storage_path: path,
        category: 'relatorio_consulta',
        doc_number: state.docNumber,
      });
      if (insErr) throw insErr;

      closeModal();
    } catch (err) {
      console.error('[rc] erro a gerar PDF:', err);
      pdfStatus.textContent = 'Erro ao guardar PDF: ' + (err?.message || err);
    } finally {
      unlock();
      saveBtn.textContent = 'Guardar PDF';
    }
  });

  // -------- Fechar --------
  function closeModal() {
    draft.invalidate();
    pdfPages.clear();
    previewRevision++;
    overlay.remove();
    if (typeof onClose === 'function') onClose();
  }
  overlay.querySelector('.gcv2-at-close').addEventListener('click', closeModal);
  overlay.querySelector('#gcv2-rc-cancel').addEventListener('click', closeModal);
}

// Expor globalmente
if (typeof window !== 'undefined') {
  window.__gcv2_openRelatorioConsultaModal = openRelatorioConsultaModal;
}
