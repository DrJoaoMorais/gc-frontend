import { requireExerciseAccess } from '../permissoes.js';
import { normalizarRecomendacoes, conteudoParaDoente } from './recomendacoes.js?v=2026-10-28-ciencia-1';
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pesquisa = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-PT');
const LISTAS = { permitido:'Permitido', contraindicacoes:'Evitar', hep:'Programa domiciliário', clinica:'Trabalho na clínica' };
const OBJETOS = { objetivos:['Objetivos','label'], criterios_progressao:['Critérios para avançar','texto'], objetivos_serie:['Critérios detalhados','texto'] };
const DOSES = { sets:'Séries', reps_fixed:'Repetições fixas', reps_min:'Repetições mínimas', reps_max:'Repetições máximas', duration_sec:'Duração (segundos)', rest_set:'Repouso entre séries (segundos)', rest_next:'Repouso entre exercícios (segundos)', load:'Carga' };

// Constrói uma nova fase sem eliminar campos clínicos que o formulário não edita.
export function construirFaseEditada(fase, form) {
  const data = structuredClone(fase.data || {});
  for (const key of ['nota_ancora','principio_clinico']) {
    const value = form.get(key);
    if (value !== null) data[key] = String(value).trim();
  }
  for (const key of Object.keys(LISTAS)) {
    data[key] = String(form.get(key) || '').split('\n').map(x => x.trim()).filter(Boolean);
  }
  for (const [key, [, prop]] of Object.entries(OBJETOS)) {
    const old = data[key] || [];
    data[key] = form.getAll(key).map((value, i) => {
      const item = { ...(old[i] || {}), [prop]:String(value).trim() };
      if (!item[prop]) return item;
      if (!item.id) item.id = crypto.randomUUID();
      if (key === 'objetivos_serie') {
        if (!old[i]) { item.tipo = 'qualitativo'; item.escala = 'binario'; }
        if (form.has(`criterio_valor_${i}`)) {
          const raw = form.get(`criterio_valor_${i}`);
          if (raw === '' || !Number.isFinite(Number(raw))) throw new Error('Indique um valor válido para o critério mensurável.');
          item.valor = Number(raw); item.op = form.get(`criterio_op_${i}`);
        }
        if (form.has(`criterio_nota_${i}`)) item.nota = String(form.get(`criterio_nota_${i}`)).trim();
      }
      return item;
    }).filter(x => x[prop]);
  }
  if (form.has('recomendacoes_presentes')) {
    const titulos = form.getAll('recomendacao_titulo');
    data.recomendacoes = conteudoParaDoente(normalizarRecomendacoes(form.getAll('recomendacao_texto').map((text,i) => ({ title:titulos[i], text }))));
  }
  const number = key => form.get(key) === '' ? null : Number(form.get(key));
  const from = number('anchor_from'), to = number('anchor_to');
  if ((from !== null && (!Number.isInteger(from) || from < 0)) || (to !== null && (!Number.isInteger(to) || to < 0)) || (from !== null && to !== null && to <= from)) throw new Error('O fim do período deve ser posterior ao início.');
  const name = String(form.get('name') || '').trim();
  if (!name) throw new Error('Indique o nome da fase.');
  return { name, anchor_kind:form.get('anchor_kind'), anchor_from:from, anchor_to:to, data };
}

export async function abrirEditorProtocolo({ protocolo, fase, exercicios, catalogo, onSaved, focarExercicios = false }) {
  requireExerciseAccess();
  if (!fase) return;
  const overlay = document.createElement('div');
  overlay.className = 'gcwo-modal-overlay';
  const text = (name,label,value) => `<label class="gcwo-field"><span class="gcwo-field-label">${esc(label)}</span><textarea name="${esc(name)}" rows="3">${esc(value)}</textarea></label>`;
  const recommendationFields = item => text('recomendacao_titulo','Título da recomendação',item.title) + text('recomendacao_texto','Orientação para o doente (deixar vazia para remover)',item.text);
  const rows = exercicios.map(x => structuredClone(x));
  const data = fase.data || {};
  const coifa = protocolo.kind === 'cirurgico' && protocolo.region === 'ombro' && pesquisa(protocolo.name) === 'sutura da coifa';
  const catalogoPorId = new Map(catalogo.map(ex => [ex.id, ex]));
  const catalogoOrdenado = [...catalogo].sort((a,b) => a.name.localeCompare(b.name, 'pt-PT'));
  overlay.innerHTML = `<div class="gcwo-modal gcwo-protocol-editor" role="dialog" aria-modal="true" aria-labelledby="gcProtocolEditTitle">
    <form><div class="gcwo-modal-head"><h3 id="gcProtocolEditTitle">Edição do protocolo-base</h3><button type="button" data-close aria-label="Fechar">×</button></div>
    <div class="gcwo-modal-body">
    <p><strong>${esc(protocolo.name)}</strong> — ${esc(fase.name)}</p>
    <p>Guardar cria uma nova versão para futuras prescrições. Os protocolos associados a consultas e os planos já prescritos mantêm-se.</p>
    <section class="gcwo-editor-exercise-picker" aria-labelledby="gcProtocolExercises">
      <h4 id="gcProtocolExercises">Adicionar exercícios à fase</h4>
      <label class="gcwo-field"><span class="gcwo-field-label">Pesquisar no catálogo</span>
        <input type="search" data-search placeholder="Ex.: pendular, rotação externa, bastão" autocomplete="off"></label>
      <div data-catalog></div>
      <p class="gcwo-muted" data-catalog-status role="status"></p>
      <button type="button" class="gcBtnGhost" data-more hidden>Mostrar mais</button>
    </section>
    <section aria-labelledby="gcProtocolExerciseRows">
      <h4 id="gcProtocolExerciseRows">Exercícios desta fase <span data-count></span></h4>
      <div data-exercises></div>
    </section>
    <details data-clinical><summary>Editar conteúdo clínico e texto para o doente</summary>
    <label class="gcwo-field"><span class="gcwo-field-label">Nome da fase</span><input name="name" required value="${esc(fase.name)}"></label>
    <label class="gcwo-field"><span class="gcwo-field-label">Progressão</span><select name="anchor_kind"><option value="evolucao_clinica" ${fase.anchor_kind === 'evolucao_clinica' ? 'selected':''}>Por evolução clínica</option><option value="semana_pos_cirurgia" ${fase.anchor_kind === 'semana_pos_cirurgia' ? 'selected':''}>Semanas após cirurgia</option></select></label>
    <div class="gcwo-protocol-period"><label>Início (semana)<input name="anchor_from" type="number" min="0" step="1" value="${esc(fase.anchor_from)}"></label><label>Fim (semana, exclusivo)<input name="anchor_to" type="number" min="0" step="1" value="${esc(fase.anchor_to)}"></label></div>
    ${text('nota_ancora','Nota sobre o período',data.nota_ancora)}${text('principio_clinico','Princípio clínico',data.principio_clinico)}
    ${Object.entries(LISTAS).map(([key,label]) => text(key,`${label} (um item por linha)`,(data[key] || []).join('\n'))).join('')}
    ${Object.entries(OBJETOS).map(([key,[label,prop]]) => `<fieldset><legend>${esc(label)}</legend>${[...(data[key] || []),{}].map((item,i) => text(key,label,item[prop]) + (key === 'objetivos_serie' && item[prop] ? `
      ${item.tipo === 'mensuravel' ? `<p>Critério mensurável · ${esc(item.unidade)}</p><label>Comparação<select name="criterio_op_${i}">${['<','<=','=','>=','>'].map(op => `<option value="${esc(op)}" ${item.op === op ? 'selected':''}>${esc(op)}</option>`).join('')}</select></label><label>Valor (${esc(item.unidade)})<input name="criterio_valor_${i}" type="number" step="any" required value="${esc(item.valor)}"></label>` : ''}
      ${text(`criterio_nota_${i}`,'Nota do critério',item.nota)}` : '')).join('')}<button type="button" data-add-field="${key}">+ Acrescentar item</button></fieldset>`).join('')}
    <fieldset><legend>Recomendações para o doente, antes dos exercícios</legend><input type="hidden" name="recomendacoes_presentes" value="1">
    <p>Texto para partilhar com o doente, sem rótulos de confiança. As dúvidas e o grau de evidência ficam nas notas para o médico. Estas orientações acompanham apenas novas sessões.</p>
    ${normalizarRecomendacoes(data.recomendacoes).map(recommendationFields).join('')}
    <button type="button" data-add-recommendation>+ Adicionar recomendação</button></fieldset>
    </details>
    <p role="alert" data-error></p>
    </div><div class="gcwo-modal-foot"><button type="button" data-close>Cancelar</button><button type="submit" class="gcBtnSuccess">Guardar nova versão</button></div></form></div>`;
  document.body.append(overlay);
  const form = overlay.querySelector('form');
  let dirty = false, saving = false;
  const previousFocus = document.activeElement;
  const unload = e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } };
  const close = () => {
    if (saving || (dirty && !window.confirm('Descartar as alterações ainda não guardadas?'))) return;
    window.removeEventListener('beforeunload',unload);
    overlay.remove(); previousFocus?.focus();
  };
  window.addEventListener('beforeunload',unload);
  form.addEventListener('input',e => { if (!e.target.matches('[data-search]')) dirty = true; });
  form.addEventListener('change',e => { if (!e.target.matches('[data-search]')) dirty = true; });
  form.addEventListener('invalid',e => { const details = e.target.closest('details'); if (details) details.open = true; },true);
  overlay.querySelectorAll('[data-close]').forEach(button => button.onclick = close);
  overlay.addEventListener('keydown',e => {
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    if (e.key !== 'Tab') return;
    const controls = [...overlay.querySelectorAll('button,input,select,textarea,summary')].filter(x => !x.disabled && !x.closest('[hidden]') && (x.matches('summary') || !x.closest('details') || x.closest('details').open));
    if (e.shiftKey && document.activeElement === controls[0]) { e.preventDefault(); controls.at(-1).focus(); }
    else if (!e.shiftKey && document.activeElement === controls.at(-1)) { e.preventDefault(); controls[0].focus(); }
  });
  const campoPesquisa = overlay.querySelector('[data-search]');
  const resultados = overlay.querySelector('[data-catalog]');
  const mais = overlay.querySelector('[data-more]');
  const estadoCatalogo = overlay.querySelector('[data-catalog-status]');
  let limite = 8;
  const renderCatalog = mensagem => {
    const termos = pesquisa(campoPesquisa.value).trim().split(/\s+/).filter(Boolean);
    const associados = new Set(rows.map(row => row.exercise_id));
    const encontrados = catalogoOrdenado.filter(ex => !associados.has(ex.id) &&
      termos.every(termo => pesquisa(ex.name).includes(termo)));
    resultados.innerHTML = encontrados.slice(0,limite).map(ex => `<div class="gcwo-editor-exercise-result">
      <span>${esc(ex.name)}</span><button type="button" class="gcBtnPrimary" data-add-exercise="${esc(ex.id)}"
      aria-label="Adicionar ${esc(ex.name)}">Adicionar</button></div>`).join('');
    const texto = encontrados.length ? `${Math.min(limite,encontrados.length)} de ${encontrados.length} exercícios disponíveis.`
      : 'Nenhum exercício disponível para esta pesquisa.';
    estadoCatalogo.textContent = mensagem ? `${mensagem} ${texto}` : texto;
    mais.hidden = encontrados.length <= limite;
  };
  const renderRows = () => {
    overlay.querySelector('[data-count]').textContent = `(${rows.length})`;
    overlay.querySelector('[data-exercises]').innerHTML = rows.map((row,i) => `<fieldset data-row="${i}"><legend>${esc(catalogoPorId.get(row.exercise_id)?.name || 'Exercício associado')}</legend>
      <label>Local<select data-key="context">${['Casa','Clínica','Ginásio','indiferente'].map(c => `<option ${row.context === c ? 'selected':''}>${esc(c)}</option>`).join('')}</select></label>
      <label><input type="checkbox" data-key="is_optional" ${row.is_optional ? 'checked':''}> Opcional</label>
      <label class="gcwo-field">Nota clínica<textarea data-key="clinical_note">${esc(row.clinical_note)}</textarea></label>
      ${Object.entries(DOSES).map(([key,label]) => `<label>${label}<input type="number" min="0" step="any" data-dose="${key}" value="${esc(row.prescription_defaults?.[key])}"></label>`).join('')}
      <button type="button" data-remove="${i}">Remover da fase</button></fieldset>`).join('');
    overlay.querySelectorAll('[data-row]').forEach(field => field.addEventListener('input',e => {
      const row = rows[Number(field.dataset.row)], input = e.target;
      if (input.dataset.key) row[input.dataset.key] = input.type === 'checkbox' ? input.checked : input.value;
      if (input.dataset.dose) {
        row.prescription_defaults ||= {};
        if (input.value === '') delete row.prescription_defaults[input.dataset.dose];
        else row.prescription_defaults[input.dataset.dose] = Number(input.value);
      }
    }));
    overlay.querySelectorAll('[data-remove]').forEach(button => button.onclick = () => { rows.splice(Number(button.dataset.remove),1); dirty = true; renderRows(); renderCatalog(); });
  };
  renderRows(); renderCatalog();
  overlay.querySelector('[data-add-recommendation]').onclick = event => {
    event.currentTarget.insertAdjacentHTML('beforebegin', recommendationFields({}));
    dirty = true;
    event.currentTarget.previousElementSibling.querySelector('textarea').focus();
  };
  campoPesquisa.oninput = () => { limite = 8; renderCatalog(); };
  campoPesquisa.addEventListener('keydown', e => { if (e.key === 'Enter') e.preventDefault(); });
  mais.onclick = () => {
    const primeiroNovo = limite;
    limite += 8;
    renderCatalog();
    resultados.querySelectorAll('[data-add-exercise]')[primeiroNovo]?.focus();
  };
  resultados.addEventListener('click', e => {
    const button = e.target.closest('[data-add-exercise]');
    const ex = catalogoPorId.get(button?.dataset.addExercise);
    if (!ex || rows.some(row => row.exercise_id === ex.id)) return;
    rows.push({ exercise_id:ex.id, context:'indiferente', is_optional:coifa, prescription_defaults:{}, clinical_note:null });
    dirty = true;
    renderRows();
    renderCatalog(`${ex.name} adicionado à fase.`);
    campoPesquisa.focus({ preventScroll:true });
  });
  overlay.querySelectorAll('[data-add-field]').forEach(button => button.onclick = () => {
    const key = button.dataset.addField;
    button.insertAdjacentHTML('beforebegin',text(key,OBJETOS[key][0],''));
    button.previousElementSibling.querySelector('textarea').focus();
  });
  form.onsubmit = async e => {
    e.preventDefault();
    if (saving) return;
    const errorHost = overlay.querySelector('[data-error]');
    try {
      requireExerciseAccess();
      const patch = construirFaseEditada(fase,new FormData(form));
      saving = true;
      overlay.querySelectorAll('button,input,select,textarea').forEach(b => { b.disabled = true; });
      errorHost.textContent = 'A guardar nova versão…';
      const { data:id, error } = await window.sb.rpc('gc_save_protocol_version', {
        p_protocol_id:protocolo.id, p_phase_id:fase.id, p_phase:patch,
        p_exercises:rows.map((r,i) => ({ exercise_id:r.exercise_id,sort_order:i,context:r.context,is_optional:r.is_optional,prescription_defaults:r.prescription_defaults,clinical_note:r.clinical_note }))
      });
      if (error) throw error;
      if (!id) throw new Error('A gravação não foi confirmada.');
      dirty = false; saving = false; close();
      await onSaved(id);
    } catch (error) {
      saving = false;
      overlay.querySelectorAll('button,input,select,textarea').forEach(b => { b.disabled = false; });
      errorHost.textContent = error.code === 'PGRST202' ? 'A edição ainda não foi ativada no servidor. As alterações não foram guardadas.' : (error.message || 'Não foi possível guardar. As alterações continuam no formulário.');
    }
  };
  if (focarExercicios) campoPesquisa.focus();
  else overlay.querySelector('[data-close]').focus();
}
