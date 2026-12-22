import { fetchPrivatePdf } from "../../_shared/doctor-signature.js";

// =================================================================
// intake-viewer.js  ·  Leitura de respostas de Questionário (intake) + PDF
// =================================================================
// Modal só de leitura (sem formulário): mostra as respostas de um
// intake_token concluído, agrupadas por secção conforme a config do
// questionnaire_type (mesmo import dinâmico que intake-motor.js usa).
// Gera PDF via Cloudflare Worker, guarda em documents/ — mesmo padrão
// de relatorio-consulta.js.
// =================================================================

import { buildShellV2, loadClinicById, loadCurrentDoctor, getVinhetaDataUrl, buildFriendlyFileName, openAndDownloadPdf } from '../_shell/shell-v2.js?v=2026-10-08-pdf-nomes';
import { buildPatientCard } from '../_components/patient-card.js?v=2026-10-06-seguros-v2';
import { buildReumaReport } from './reuma-report.js?v=20261218-reuma-copy';

import { isWhodas, fetchWhodasForm, buildWhodasReport, whodasLabel, WORK_IDS, validItem } from '../../../intake/whodas.js?v=20261222-whodas';

const escAttr = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({
  '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
}[c]));
const escHtml = escAttr;

// -----------------------------------------------------------------
// Helpers de CSS (padrão atestado.js / prp.js)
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
  // .gcv2-btn/.gcv2-btn-primary/.gcv2-btn-secondary e .gcv2-patient-card/.gcv2-pc-*
  // só têm estilo em atestado.css — reutilizado como CSS partilhado do design
  // system v2, mesmo padrão que prp.js já usa. Mesmo atributo data-gcv2-atestado
  // que atestado.js/prp.js já usam — se vários módulos carregarem na mesma
  // página, só injecta uma vez.
  if (document.querySelector('link[data-gcv2-atestado]')) return;
  const lnk = document.createElement('link');
  lnk.rel = 'stylesheet';
  lnk.href = new URL('../atestados/atestado.css', import.meta.url).href;
  lnk.dataset.gcv2Atestado = '1';
  document.head.appendChild(lnk);
}

function ensureIntakeViewerCss() {
  if (document.querySelector('link[data-gcv2-iv]')) return;
  const lnk = document.createElement('link');
  lnk.rel = 'stylesheet';
  lnk.href = new URL('./intake-viewer.css?v=20261218-questionarios-workspace', import.meta.url).href;
  lnk.dataset.gcv2Iv = '1';
  document.head.appendChild(lnk);
}

// -----------------------------------------------------------------
// Dados
// -----------------------------------------------------------------
async function loadPatient(patientId) {
  const { data, error } = await window.sb
    .from('patients')
    .select('id, full_name, dob, sex, nif, sns, cc_number, passport_id, address_line1, postal_code, city, insurance_provider, insurance_policy_number, insurances')
    .eq('id', patientId)
    .single();
  if (error) { console.error('[intake-viewer] erro a obter doente:', error); return null; }
  return data;
}

async function loadRespostas(tokenId) {
  const { data, error } = await window.sb
    .from('intake_responses')
    .select('question_id, answer')
    .eq('token_id', tokenId);
  if (error) { console.error('[intake-viewer] erro a obter respostas:', error); return []; }
  return data || [];
}

function fmtDataHora(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('pt-PT', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch (e) { return iso; }
}

// -----------------------------------------------------------------
// Formatação de resposta por tipo de pergunta
// (formato de answer por tipo: ver cabeçalho de intake-motor.js)
// -----------------------------------------------------------------
function formatAnswer(p, val) {
  if (val == null) return '<span class="gcv2-iv-empty">— sem resposta —</span>';

  switch (p.tipo) {
    case 'texto_curto': {
      const txt = typeof val === 'string' ? val.trim() : '';
      if (!txt) return '<span class="gcv2-iv-empty">— sem resposta —</span>';
      return escHtml(txt).replace(/\n/g, '<br>');
    }

    case 'whodas_item': return validItem(val) ? escHtml(p.choices[val])+' ('+val+')' : '<span class="gcv2-iv-empty">— resposta não válida —</span>';
    case 'reuma_resposta': {
      if (typeof val !== 'number' || !Number.isFinite(val) || val < p.min || val > p.max ||
          Math.abs(val/p.step-Math.round(val/p.step))>1e-8) return '<span class="gcv2-iv-empty">— resposta não válida —</span>';
      if (p.binary) return val===1?'Sim':'Não';
      if(p.choices && !p.anchors){
        const choice=p.choices.find(c=>c.value===val);
        if(choice)return escHtml(choice.label)+' ('+val+')';
      }
      return escHtml(String(val).replace('.',',')) + (p.id==='basdai_6_min'?' min':'');
    }
    case 'numero': {
      if (val === '' || val == null) return '<span class="gcv2-iv-empty">— sem resposta —</span>';
      return escHtml(String(val)) + (p.apoio ? ' ' + escHtml(p.apoio) : '');
    }

    case 'escala': {
      if (val === '' || val == null) return '<span class="gcv2-iv-empty">— sem resposta —</span>';
      return `${escHtml(String(val))} / ${escHtml(String(p.max))}`;
    }

    case 'dropdown': {
      return val ? escHtml(String(val)) : '<span class="gcv2-iv-empty">— sem resposta —</span>';
    }

    case 'escolha_unica': {
      if (p.outro && val && typeof val === 'object') {
        const base = val.v ? escHtml(val.v) : '';
        const outro = val.outro_texto ? ` (${escHtml(val.outro_texto)})` : '';
        const junto = (base + outro).trim();
        return junto || '<span class="gcv2-iv-empty">— sem resposta —</span>';
      }
      return val ? escHtml(String(val)) : '<span class="gcv2-iv-empty">— sem resposta —</span>';
    }

    case 'escolha_multipla': {
      let arr = [];
      let outroTexto = '';
      if (p.outro && val && typeof val === 'object') {
        arr = Array.isArray(val.v) ? val.v : [];
        outroTexto = val.outro_texto || '';
      } else if (Array.isArray(val)) {
        arr = val;
      }
      if (!arr.length && !outroTexto) return '<span class="gcv2-iv-empty">— sem resposta —</span>';
      const itens = arr.map(v => `<li>${escHtml(v)}</li>`);
      if (outroTexto) itens.push(`<li>Outro: ${escHtml(outroTexto)}</li>`);
      return `<ul class="gcv2-iv-list">${itens.join('')}</ul>`;
    }

    case 'grelha': {
      if (!val || typeof val !== 'object' || !Object.keys(val).length) return '<span class="gcv2-iv-empty">— sem resposta —</span>';
      const linhas = (p.linhas || []).map(l =>
        `<tr><td>${escHtml(l.label)}</td><td>${escHtml(val[l.id] || '—')}</td></tr>`
      ).join('');
      return `<table class="gcv2-iv-grelha">${linhas}</table>`;
    }

    default:
      return escHtml(String(val));
  }
}

// -----------------------------------------------------------------
// Corpo do documento (preview + PDF)
// -----------------------------------------------------------------
function buildIntakeBody({ patient, tokenRow, cfg, answersByQid, reumaReport }) {
  const patientCard = buildPatientCard({ patient, mode: 'full' });

  const metaHtml = `
    <div class="gcv2-iv-meta">
      <div><span class="gcv2-iv-meta-k">Consentimento RGPD aceite em</span> ${escHtml(fmtDataHora(tokenRow.rgpd_accepted_at))}</div>
      <div><span class="gcv2-iv-meta-k">Questionário concluído em</span> ${escHtml(fmtDataHora(tokenRow.completed_at))}</div>
    </div>`;

  const seccoesHtml = (cfg.seccoes || []).map(sec => {
    const perguntasHtml = (sec.perguntas || []).map(p => {
      const val = answersByQid.has(p.id) ? answersByQid.get(p.id) : null;
      const label = p.label || p.titulo || '';
      return `
        <div class="gcv2-iv-q">
          <div class="gcv2-iv-qlabel">${escHtml(label)}</div>
          <div class="gcv2-iv-qval">${formatAnswer(p, val)}</div>
        </div>`;
    }).join('');
    return `
      <div class="gcv2-iv-sec">
        <div class="gcv2-iv-slabel">${escHtml(sec.titulo)}</div>
        ${perguntasHtml}
      </div>`;
  }).join('');

  const scoreHtml = reumaReport ? `<div class="gcv2-iv-sec gcv2-iv-synthesis"><div class="gcv2-iv-slabel">Síntese clínica automática — por rever</div>${reumaReport.entries.map(r=>`<div class="gcv2-iv-q"><strong>${escHtml(r.name)}: ${escHtml(r.score)}</strong><p>${escHtml(r.detail)}</p></div>`).join('')}<div class="gcv2-iv-synthesis-notes">${reumaReport.notes.map(note=>`<p>${escHtml(note)}</p>`).join('')}</div></div>` : '';
  return `${patientCard}${metaHtml}${scoreHtml}${seccoesHtml}`;
}

// -----------------------------------------------------------------
// Modal principal
// -----------------------------------------------------------------
export async function openIntakeResponseModal({ patientId, clinicId, tokenRow, onClose, mount } = {}) {
  const inline = !!mount;
  if (inline && !mount.isConnected) return;
  if (!patientId || !tokenRow?.id) { console.warn('[intake-viewer] parâmetros em falta'); return; }

  ensureShellCss();
  ensureAtestadoCss();
  ensureIntakeViewerCss();

  const tipo = tokenRow.questionnaire_type;
  let cfgMod, reuma = null, whodasForm=null;
  try {
    if(isWhodas(tipo)) {
      const {data: verified,error}=await window.sb.from('intake_tokens').select('id,patient_id,clinic_id,questionnaire_type,status,created_at,completed_at,rgpd_accepted_at').eq('id',tokenRow.id).eq('patient_id',patientId).eq('questionnaire_type',tipo).eq('status','completed').single();
      if(error||!verified||inline&&!mount.isConnected)return;
      tokenRow=verified; clinicId=verified.clinic_id;
      whodasForm=await fetchWhodasForm(window.sb,{type:tipo,requestId:verified.id});
      cfgMod={default:{titulo:whodasLabel(tipo),seccoes:whodasForm.sections.map(s=>({titulo:s.title||whodasLabel(tipo),perguntas:s.items.map(([id,label])=>({id,label,tipo:'whodas_item',choices:whodasForm.choices}))})).concat([{titulo:'Dias nos últimos 30 dias',perguntas:whodasForm.days.map(([id,label])=>({id,label,tipo:'numero',apoio:'dias'}))}])}};
    } else if (/^reumatologia_v[12]_(?:[1-9]|1[0-5])$/.test(tipo)) {
      reuma = await import('../../../intake/configs/reumatologia-v2.js?v=20261218-reuma-v2');
      cfgMod = { default: reuma.buildReumaConfig(tipo) };
      // Verify this request is genuinely for this patient before retrieving responses.
      const {data: verified, error} = await window.sb.from('intake_tokens')
        .select('id,patient_id,clinic_id,questionnaire_type,status,created_at,completed_at,rgpd_accepted_at')
        .eq('id',tokenRow.id).eq('patient_id',patientId).eq('questionnaire_type',tipo).eq('status','completed').single();
      if (inline && !mount.isConnected) return;
      if(error || !verified) { if (!inline) alert('Pedido não disponível para este doente.'); return; }
      tokenRow=verified;
      clinicId=verified.clinic_id;
    } else {
      cfgMod = await import('../../../intake/configs/' + tipo + '.js?v=2026-11-08-disponibilidade-passo5');
    }
  } catch (e) {
    if (!inline) alert('Tipo de questionário desconhecido: ' + tipo);
    return;
  }
  const cfg = cfgMod.default;

  const [patient, clinic, doctor, vinhetaUrl, respostas] = await Promise.all([
    loadPatient(patientId),
    clinicId ? loadClinicById(clinicId) : Promise.resolve(null),
    loadCurrentDoctor(),
    getVinhetaDataUrl(),
    loadRespostas(tokenRow.id),
  ]);

  const answersByQid = new Map((respostas || []).map(r => [r.question_id, r.answer]));
  const dataRef = (tokenRow.completed_at || tokenRow.created_at || '').slice(0, 10);
  const reumaScores = reuma ? reuma.scoreSummary(cfg,Object.fromEntries(answersByQid)) : null;

  if(whodasForm && answersByQid.get('work_applicable')===false)for(const sec of cfg.seccoes)sec.perguntas=sec.perguntas.filter(p=>!WORK_IDS.includes(p.id));
  const reumaReport = whodasForm ? buildWhodasReport(whodasForm,Object.fromEntries(answersByQid)) : reuma ? buildReumaReport({cfg,scores:reumaScores,answers:answersByQid,completedAt:tokenRow.completed_at,isValidScaleAnswer:reuma.isValidScaleAnswer}) : null;
  const scored=!!(reuma||whodasForm);
  const copyText = reumaReport?.text;
  if (inline && !mount.isConnected) return;
  const overlay = document.createElement('div');
  overlay.className = inline ? 'gcv2-iv-inline' : 'gcv2-iv-overlay';
  overlay.innerHTML = `
    <div class="gcv2-iv-modal">
      <header class="gcv2-iv-head">
        <h2>${escHtml(cfg.titulo || 'Questionário')}</h2>
        ${inline ? '<span class="gcv2-iv-completed">Concluído</span>' : '<button class="gcv2-iv-close" aria-label="Fechar">×</button>'}
      </header>

      ${inline && reumaReport ? `<div class="gcv2-iv-view-tabs" aria-label="Visualização dos resultados">
        <button type="button" class="is-active" data-iv-view="summary" aria-pressed="true">Síntese e pontuações</button>
        <button type="button" data-iv-view="pdf" aria-pressed="false">Ver relatório / PDF</button>
      </div>
      <section class="gcv2-iv-screen-summary">
        <div class="gcv2-iv-score-grid">${reumaReport.entries.map(r=>`<article class="gcv2-iv-score"><strong>${escHtml(r.name)}</strong><span>${escHtml(r.score)}</span></article>`).join('')}</div>
        <h3>Síntese clínica automática — por rever</h3>
        ${reumaReport.entries.map(r=>`<div class="gcv2-iv-screen-entry"><b>${escHtml(r.name)}</b><p>${escHtml(r.detail)}</p></div>`).join('')}
        <div class="gcv2-iv-synthesis-notes">${reumaReport.notes.map(note=>`<p>${escHtml(note)}</p>`).join('')}</div>
      </section>` : ''}
      <main class="gcv2-iv-preview" ${inline && reumaReport ? 'hidden' : ''}>
        <div id="gcv2-iv-preview-host"></div>
      </main>

      ${scored ? `<div class="gcv2-iv-export">
        <div class="gcv2-iv-export-note">Respostas registadas no GC. Pode arquivar o PDF ou copiar o resumo clínico.</div>
        <div id="gcv2-iv-export-status" role="status" aria-live="polite"></div>
        <div id="gcv2-iv-copy-fallback" hidden>
          <label for="gcv2-iv-copy-text">Resumo para copiar manualmente</label>
          <textarea id="gcv2-iv-copy-text" readonly rows="5"></textarea>
        </div>
      </div>` : ''}
      <div class="gcv2-iv-actions${scored?' gcv2-iv-actions-reuma':''}">
        ${inline ? '' : '<button class="gcv2-btn gcv2-btn-secondary" id="gcv2-iv-fechar">Fechar</button>'}
        <button class="gcv2-btn ${scored?'gcv2-btn-secondary':'gcv2-btn-primary'}" id="gcv2-iv-pdf">${scored?'Guardar PDF no GC':'Gerar PDF'}</button>
        ${scored ? '<button class="gcv2-btn gcv2-btn-primary" id="gcv2-iv-copy">Copiar resultados</button>' : ''}
      </div>
    </div>`;
  if (inline) mount.replaceChildren(overlay);
  else document.body.appendChild(overlay);

  function renderPreview() {
    const body = buildIntakeBody({ patient, tokenRow, cfg, answersByQid, reumaReport });
    const shellHtml = buildShellV2({
      clinic, doctor,
      config: {
        kicker: 'Medicina Física & Reabilitação',
        title: cfg.titulo || 'Questionário',
        date: dataRef,
        vinhetaUrl,
      },
      contentHtml: body,
    });
    const host = overlay.querySelector('#gcv2-iv-preview-host');
    if (host) host.innerHTML = shellHtml;
  }
  renderPreview();
  // Fit the unmodified A4 document to the available panel width. Only the
  // outer preview host is zoomed; exported PDF still uses its original HTML.
  function fitInlinePreview() {
    if (!inline || !overlay.isConnected) return;
    const preview=overlay.querySelector('.gcv2-iv-preview');
    const paperHost=overlay.querySelector('#gcv2-iv-preview-host');
    if (!preview || preview.hidden || !preview.clientWidth || !paperHost.querySelector('.gcv2-page')) return;
    const a4Width=210*96/25.4;
    paperHost.style.zoom=String(Math.min(1,Math.max(0.25,(preview.clientWidth-24)/a4Width)));
  }
  if (inline) {
    fitInlinePreview();
    if (typeof ResizeObserver !== 'undefined') {
      const resizeObserver=new ResizeObserver(()=>{if(!overlay.isConnected)resizeObserver.disconnect();else fitInlinePreview();});
      resizeObserver.observe(overlay.querySelector('.gcv2-iv-preview'));
    }
  }

  function closeModal() {
    overlay.remove();
    if (typeof onClose === 'function') onClose();
  }
  if (!inline) {
    overlay.addEventListener('click', e => { if (e.target === overlay) closeModal(); });
    overlay.querySelector('.gcv2-iv-close').addEventListener('click', closeModal);
    overlay.querySelector('#gcv2-iv-fechar').addEventListener('click', closeModal);
  } else if (reumaReport) {
    overlay.querySelectorAll('[data-iv-view]').forEach(button => button.addEventListener('click', () => {
      const summary = button.dataset.ivView === 'summary';
      overlay.querySelector('.gcv2-iv-screen-summary').hidden = !summary;
      overlay.querySelector('.gcv2-iv-preview').hidden = summary;
      if (!summary) fitInlinePreview();
      overlay.querySelectorAll('[data-iv-view]').forEach(b=>{b.classList.toggle('is-active',b===button);b.setAttribute('aria-pressed',String(b===button));});
    }));
  }

  // -------- Copiar resumo (sem nova gravação no GC) --------
  const exportStatus = overlay.querySelector('#gcv2-iv-export-status');
  if (scored) overlay.querySelector('#gcv2-iv-copy').addEventListener('click', async () => {
    const fallback = overlay.querySelector('#gcv2-iv-copy-fallback');
    const field = overlay.querySelector('#gcv2-iv-copy-text');
    try {
      await navigator.clipboard.writeText(copyText);
      fallback.hidden = true;
      exportStatus.textContent = 'Resultados copiados. Pode colá-los no outro programa.';
    } catch (err) {
      fallback.hidden = false;
      field.value = copyText;
      field.focus();
      field.select();
      exportStatus.textContent = 'Não foi possível copiar automaticamente. Utilize Ctrl+C ou Cmd+C para copiar o texto selecionado.';
    }
  });

  // -------- Gerar PDF + guardar --------
  overlay.querySelector('#gcv2-iv-pdf').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    btn.textContent = 'A gerar PDF…';

    try {
      const html = overlay.querySelector('#gcv2-iv-preview-host').innerHTML;
      const styles = Array.from(document.querySelectorAll('link[data-gcv2-shell], link[data-gcv2-atestado], link[data-gcv2-iv]'))
        .map(l => `<link rel="stylesheet" href="${l.href}">`).join('\n');

      const fullHtml = `<!doctype html><html lang="pt-PT"><head><meta charset="utf-8">${styles}</head><body>${html}</body></html>`;

      const resp = await fetchPrivatePdf('https://gc-pdf-proxy.dr-joao-morais.workers.dev/pdf', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ html: fullHtml, media: 'print' }),
      });

      if (!resp.ok) {
        const errText = await resp.text().catch(() => '');
        throw new Error(`PDF worker erro ${resp.status}: ${errText.slice(0, 200)}`);
      }
      const buf = await resp.arrayBuffer();
      const blob = new Blob([buf], { type: 'application/pdf' });

      const friendlyFileName = buildFriendlyFileName('Questionario', patient?.full_name, dataRef);
      if (!scored) openAndDownloadPdf(blob, friendlyFileName);

      // Guardar em documents/
      const ts = new Date().toISOString().replace(/[:.]/g, '-');
      const fileName = `questionario_${dataRef}_${ts}.pdf`;
      const path = `clinic_${clinic?.id || 'unknown'}/patient_${patientId}/questionarios/${whodasForm?'whodas/':''}${fileName}`;
      const { error: upErr } = await window.sb.storage.from('documents').upload(path, blob, {
        contentType: 'application/pdf',
        upsert: true,
      });
      if (upErr) throw new Error(`Falha no upload para Storage: ${upErr.message || upErr}`);

      const { error: insErr } = await window.sb.from('documents').insert({
        clinic_id: clinic?.id || null,
        patient_id: patientId,
        consultation_id: null,
        title: `${cfg.titulo || 'Questionário'} — ${patient?.full_name || 'desconhecido'} — ${dataRef}`,
        html: fullHtml,
        storage_path: path,
        category: 'questionario',
      });
      if (insErr) throw new Error(`Falha ao registar em documents: ${insErr.message || insErr}`);

      if (scored) {
        btn.textContent = 'PDF guardado';
        exportStatus.textContent = 'PDF guardado nos documentos do doente no GC.';
        // A gravação já foi confirmada; uma falha ao abrir não altera esse estado.
        try { if (!inline) openAndDownloadPdf(blob, friendlyFileName); } catch (err) {
          exportStatus.textContent = 'PDF guardado no GC; não foi possível abri-lo automaticamente.';
        }
      } else {
        btn.disabled = false;
        btn.textContent = 'Gerar PDF';
      }
    } catch (err) {
      console.error('[intake-viewer] erro a gerar PDF:', err);
      if (scored) exportStatus.textContent = 'Não foi possível confirmar a gravação do PDF no GC. As respostas originais mantêm-se.';
      alert('Erro a gerar PDF: ' + (err?.message || err));
      btn.disabled = false;
      btn.textContent = scored?'Guardar PDF no GC':'Gerar PDF';
    }
  });
  return overlay;
}

// Expor globalmente (padrão dos outros geradores v2)
if (typeof window !== 'undefined') {
  window.__gcv2_openIntakeResponseModal = openIntakeResponseModal;
}
