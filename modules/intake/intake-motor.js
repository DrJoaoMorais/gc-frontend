/* intake-motor.js — motor genérico de questionários pré-consulta. Config em ./configs/<questionnaire_type>.js
   Contrato de página: <div id="intake-root"></div> + window.sb inicializado antes deste módulo.
   Navegação por secção (uma secção por ecrã), não scroll único nem pergunta-a-pergunta.
   Formato de answer (jsonb) por tipo de pergunta:
     texto_curto     → string
     escala          → number
     dropdown        → string
     escolha_unica   → string (ou { v, outro_texto } se a pergunta tiver outro:true)
     escolha_multipla→ string[] (ou { v: string[], outro_texto } se outro:true)
     grelha          → { [linha_id]: coluna_selecionada }
*/

let _cfg = null;
let _token = null;
let _ctx = null;
let _respostas = {};
let _secaoIdx = 0;
let _maxSecaoAlcancada = 0;
let _indexAberto = false;
let _toastTimer = null;
let _root = null;
let _reuma = null;
let _reumaBusy = false;
let _staffMode = null;
const URINARY_TYPE='urinary_symptoms_v1';

// Private clinical capture is mounted only by the authenticated patient workspace.
// It never calls token/consent RPCs and never saves until explicit conclusion.
export async function mountStaffIntake({root,type,form,save,onComplete}) {
  if(!root || typeof save!=='function') throw Error('Contexto clínico indisponível');
  _root=root; _staffMode={form,save,onComplete}; _ctx={questionnaire_type:type,respostas:{}};
  _token=null; _respostas={}; _secaoIdx=0; _maxSecaoAlcancada=0; _indexAberto=false;
  await _iniciarQuestionario(root);
}

(async function () {
  const root = document.getElementById('intake-root');
  if (!root || root.dataset.staff === 'true') return;
  _root = root;
  const qp = new URLSearchParams(location.search);
  _token = qp.get('t') || '';
  if (!_token) { _renderErro(root, 'invalido'); return; }
  await _carregarToken(root);
})();

/* ════════ TOKEN ════════
   Acesso público exclusivamente via funções SECURITY DEFINER (intake_get_context,
   intake_aceitar_rgpd, intake_gravar_resposta, intake_concluir). Não há SELECT/UPDATE/INSERT
   de anon nas tabelas base — cada função valida o token internamente e nunca expõe outras linhas. */
async function _carregarToken(root) {
  const sb = window.sb;
  if (!sb) { _renderErro(root, 'generico'); return; }
  root.innerHTML = '<div class="gate" id="gate-loading"><p>A abrir…</p></div>';
  let data, error;
  try {
    ({ data, error } = await sb.rpc('intake_get_context', { p_token: _token }));
  } catch (e) {
    _renderErro(root, 'generico');
    return;
  }
  if (error) { _renderErro(root, 'generico'); return; }
  const ctx = Array.isArray(data) ? data[0] : data;
  if (!ctx || ctx.status === 'invalid') { _renderErro(root, 'invalido'); return; }
  if (ctx.status === 'expired') { _renderErro(root, 'expirado'); return; }
  if (ctx.status === 'completed') { _renderConcluido(root); return; }
  _ctx = ctx;
  if (!ctx.rgpd_accepted_at) { _renderRgpd(root); return; }
  await _iniciarQuestionario(root);
}

function _renderErro(root, tipo) {
  const msgs = {
    invalido: { h: 'Este link não é válido', p: 'Confirme o link recebido ou contacte a clínica para lhe ser enviado um novo.' },
    expirado: { h: 'Este link expirou', p: 'Contacte a clínica para lhe ser enviado um novo link.' },
    generico: { h: 'Não foi possível carregar o questionário', p: 'Verifique a ligação à internet e tente novamente.' },
  };
  const m = msgs[tipo] || msgs.generico;
  root.innerHTML =
    '<div class="gate">' +
    '<h2>' + m.h + '</h2>' +
    '<p>' + m.p + '</p>' +
    (tipo === 'generico' ? '<button id="intake-retry" class="mini-btn" style="margin-top:14px;">Tentar novamente</button>' : '') +
    '</div>';
  if (tipo === 'generico') {
    const btn = document.getElementById('intake-retry');
    if (btn) btn.addEventListener('click', function () { _carregarToken(root); });
  }
}

function _renderConcluido(root) {
  if(_staffMode){root.innerHTML='<div class="gate"><h2>Registo guardado</h2><p>O resultado está disponível no histórico da ficha.</p></div>';_staffMode.onComplete?.();return;}
  root.innerHTML =
    '<div class="gate">' +
    '<h2>Questionário já concluído</h2>' +
    '<p>Obrigado — as suas respostas já foram registadas. Se precisar de alterar alguma coisa, contacte a clínica.</p>' +
    '</div>';
}

/* ════════ RGPD ════════ */
function _renderRgpd(root) {
  const dataConsulta = _ctx.appointment_date;
  const limite = _ctx.expires_at ? _formatarData(_ctx.expires_at) : null;

  root.innerHTML =
    '<div class="gate gate-rgpd">' +
    '<h2>Proteção de Dados</h2>' +
    '<p>Antes de preencher este questionário, é necessário o seu consentimento para o tratamento dos dados de saúde que vai fornecer, nos termos do RGPD.</p>' +
    '<p>Os dados destinam-se exclusivamente à preparação da sua consulta e ficam associados ao seu processo clínico.</p>' +
    '<div class="rgpd-info">' +
    (dataConsulta ? '<div class="rgpd-info-row"><span>Consulta</span><strong>' + _formatarData(dataConsulta) + '</strong></div>' : '') +
    (limite ? '<div class="rgpd-info-row"><span>Prazo para responder</span><strong>' + limite + '</strong></div>' : '') +
    '</div>' +
    '<label class="rgpd-check"><input type="checkbox" id="intake-rgpd-aceite"> Li e aceito os termos de tratamento de dados.</label>' +
    '<button id="intake-rgpd-btn" class="mini-btn" disabled>Continuar</button>' +
    '</div>';
  const chk = document.getElementById('intake-rgpd-aceite');
  const btn = document.getElementById('intake-rgpd-btn');
  chk.addEventListener('change', function () { btn.disabled = !chk.checked; });
  btn.addEventListener('click', async function () {
    btn.disabled = true;
    btn.textContent = 'A gravar…';
    const sb = window.sb;
    let data, error;
    try {
      ({ data, error } = await sb.rpc('intake_aceitar_rgpd', { p_token: _token, p_user_agent: navigator.userAgent }));
    } catch (e) { error = e; }
    const ctx = Array.isArray(data) ? data[0] : data;
    if (error || !ctx || ctx.status !== 'ok') {
      btn.disabled = false;
      btn.textContent = 'Continuar';
      return;
    }
    _ctx = ctx;
    await _iniciarQuestionario(root);
  });
}

function _formatarData(iso) {
  try {
    return new Date(iso).toLocaleDateString('pt-PT', { day: '2-digit', month: '2-digit', year: 'numeric' });
  } catch (e) { return iso; }
}

/* ════════ QUESTIONÁRIO ════════ */
async function _iniciarQuestionario(root) {
  const tipo = _ctx.questionnaire_type;
  let mod;
  if (/^whodas(?:12|36)_self_ptbr_v1$/.test(tipo)) {
    try {
      const whodas=await import('./whodas.js?v=20261222-direct');
      const form=_staffMode?whodas.validateForm(_staffMode.form,tipo):await whodas.fetchWhodasForm(window.sb,{type:tipo,token:_token});
      whodas.mountWhodasPatient({root,form,answers:_ctx.respostas,sb:window.sb,token:_token,saveAnswers:_staffMode?(_answers)=>_staffMode.save(_answers):null,onComplete:()=>_renderConcluido(root)});
    } catch { _renderErro(root,'generico'); }
    return;
  }
  try {
    if (/^reumatologia_v[12]_(?:[1-9]|1[0-5])$/.test(tipo)) {
      _reuma = await import('./configs/reumatologia-v2.js?v=20261218-reuma-v2');
      mod = { default: _reuma.buildReumaConfig(tipo) };
    } else {
      _reuma = null;
      mod = await import('./configs/' + tipo + '.js?v=2026-11-08-disponibilidade-passo5');
    }
  } catch (e) {
    root.innerHTML = '<div class="gate"><h2>Tipo de questionário desconhecido</h2></div>';
    return;
  }
  _cfg = mod.default;
  _respostas = _ctx.respostas || {};
  _maxSecaoAlcancada = _calcularMaxAlcancada();
  _secaoIdx = _maxSecaoAlcancada;
  _render();
}

function _calcularMaxAlcancada() {
  let max = 0;
  _cfg.seccoes.forEach(function (sec, i) {
    const temResposta = sec.perguntas.some(function (p) { return _perguntaTemAlgumaResposta(p); });
    if (temResposta) max = i;
  });
  return max;
}

/* progresso parcial — usado para saber até onde o doente já chegou (não exige a secção completa) */
function _perguntaTemAlgumaResposta(p) {
  const v = _respostas[p.id];
  if (v == null) return false;
  if (p.tipo === 'grelha') return typeof v === 'object' && Object.keys(v).length > 0;
  if (p.tipo === 'escolha_multipla') {
    if (p.outro) return (Array.isArray(v.v) && v.v.length > 0) || !!(v.outro_texto);
    return Array.isArray(v) && v.length > 0;
  }
  if (p.tipo === 'escolha_unica' && p.outro) return !!(v && (v.v || v.outro_texto));
  if (typeof v === 'string') return v.trim().length > 0;
  return true;
}

/* secção completa — usado só para o ✓ no índice de secções */
function _perguntaVisivel(p) {
  if (!p.depende) return true;
  const valor = _respostas[p.depende];
  return p.depende === 's4_dias_exercicio' ? parseInt(valor, 10) > 0 : typeof valor === 'string' && valor.startsWith('Sim');
}
function _perguntaRespondida(p) {
  if (!_perguntaVisivel(p)) return true;
  if (_cfg.reuma && p.tipo === 'reuma_resposta') return _reuma.isValidScaleAnswer(p,_respostas[p.id]);
  const v = _respostas[p.id];
  if (v == null) return false;
  if (p.tipo === 'grelha') return typeof v === 'object' && Object.keys(v).length >= p.linhas.length;
  if (p.tipo === 'escolha_multipla') {
    if (p.outro) return Array.isArray(v.v) && v.v.length > 0;
    return Array.isArray(v) && v.length > 0;
  }
  if (p.tipo === 'escolha_unica' && p.outro) return !!(v && v.v);
  if (typeof v === 'string') return v.trim().length > 0;
  return true;
}

/* ════════ RENDER PRINCIPAL ════════ */
function _render() {
  const root = _root;
  const total = _cfg.seccoes.length;
  const sec = _cfg.seccoes[_secaoIdx];
  const pct = Math.round(((_secaoIdx + 1) / total) * 100);
  const ultima = _secaoIdx === total - 1;

  const compact = _cfg.reumaVersion===2;
  const answered = compact ? sec.perguntas.filter(_perguntaRespondida).length : 0;
  const currentPct = compact ? Math.round(answered/sec.perguntas.length*100) : pct;
  let h = '<div class="app'+(compact?' reuma-compact':'')+'">';
  h += '<header class="topbar">' +
    '<button class="progress-tap" id="progressTap" aria-label="Abrir índice de secções">' +
    '<div class="progress-bar"><div class="progress-fill" style="width:' + currentPct + '%"></div></div>' +
    '<div class="progress-label">' +
    (compact?'<span>Secção '+(_secaoIdx+1)+' de '+total+' <span class="chevron">▾</span></span><span id="reumaProgressLabel">'+answered+'/'+sec.perguntas.length+' respondidas</span>':'Secção ' + (_secaoIdx + 1) + ' de ' + total + ' <span class="chevron">▾</span>') +
    '</div></button></header>';

  if (_secaoIdx === 0 && _cfg.intro && !compact) {
    h += '<div class="questionario-intro">' + _cfg.intro.split('\n\n').map(function(p){ return '<p>' + p + '</p>'; }).join('') + '</div>';
  }

  h += '<div class="secao-head">'+(compact?'':'<div class="secao-kicker">SECÇÃO ' + (_secaoIdx + 1) + ' DE ' + total + '</div>')+'<h2>' + sec.titulo + '</h2></div>';

  if (sec.intro) h += '<p class="secao-intro'+(compact?' reuma-intro':'')+'">' + sec.intro + '</p>';
  if (_cfg.reuma && !_cfg.reumaVersion && sec.source) h += '<p><a class="reuma-source" href="' + sec.source + '" target="_blank" rel="noopener noreferrer">' + sec.sourceLabel + ' ↗</a></p>';

  h += '<div class="perguntas">';
  sec.perguntas.forEach(function (p) {
    if (p.grupo) h += '<h3'+(_cfg.reuma?' class="reuma-group"':'')+'>' + p.grupo + '</h3>';
    h += '<div data-pergunta="' + p.id + '"' + (_perguntaVisivel(p) ? '' : ' hidden') + '>' + _renderPergunta(p) + '</div>';
  });
  h += '</div>';
  if (sec.nota) h += '<p class="secao-nota'+(_cfg.reumaVersion===2?' reuma-note':'')+'">' + sec.nota + '</p>';
  if (_cfg.reumaVersion===2 && sec.source) h += '<p class="reuma-reference"><a class="reuma-source" href="'+sec.source+'" target="_blank" rel="noopener noreferrer">'+sec.sourceLabel+' ↗</a></p>';

  h += '<div class="navbar">' +
    '<button id="btnAnterior" class="nav-btn ghost"' + (_secaoIdx === 0 ? ' disabled' : '') + '>Anterior</button>' +
    (_cfg.reuma && !_staffMode ? '<button id="btnGuardarReuma" class="nav-btn ghost">Guardar</button>' : '') +
    '<button id="btnSeguinte" class="nav-btn primary">' + (ultima ? (_staffMode?'Guardar na ficha':'Concluir questionário') : 'Seguinte') + '</button>' +
    '</div>';

  h += '</div>'; // .app

  h += '<div class="toast" id="toast">✓ Guardado</div>';

  h += '<div class="index-overlay" id="indexOverlay"' + (_indexAberto ? '' : ' hidden') + '>' +
    '<div class="index-sheet">' +
    '<div class="index-head"><h3>Secções</h3><button class="index-close" id="indexClose">✕</button></div>' +
    '<div class="index-list" id="indexList">' + _renderIndexList() + '</div>' +
    '</div></div>';

  root.innerHTML = h;
  _wireApp();
  sec.perguntas.forEach(function (p) { _wirePergunta(p); });
}

function _renderIndexList() {
  return _cfg.seccoes.map(function (sec, i) {
    const alcancavel = i <= _maxSecaoAlcancada;
    const completa = _cfg.reuma ? _reuma.getScore(sec,_respostas)!==null : sec.perguntas.every(_perguntaRespondida);
    let cls = 'index-item';
    if (i === _secaoIdx) cls += ' atual';
    if (!alcancavel) cls += ' bloqueada';
    return '<button class="' + cls + '" data-idx="' + i + '"' + (alcancavel ? '' : ' disabled') + '>' +
      '<span class="index-num">' + (i + 1) + '</span>' +
      '<span class="index-titulo">' + sec.titulo + '</span>' +
      (completa ? '<span class="index-check">✓</span>' : '') +
      '</button>';
  }).join('');
}

function _wireApp() {
  const tap = document.getElementById('progressTap');
  const overlay = document.getElementById('indexOverlay');
  const close = document.getElementById('indexClose');
  if (tap) tap.addEventListener('click', function () { if (_reumaBusy) return; _indexAberto = true; _render(); });
  if (close) close.addEventListener('click', function () { _indexAberto = false; _render(); });
  if (overlay) overlay.addEventListener('click', function (e) { if (e.target === overlay) { _indexAberto = false; _render(); } });
  document.querySelectorAll('.index-item').forEach(function (btn) {
    btn.addEventListener('click', function () {
      if (btn.disabled || _reumaBusy) return;
      _secaoIdx = parseInt(btn.dataset.idx, 10);
      _indexAberto = false;
      _render();
    });
  });
  const btnGuardarReuma = document.getElementById('btnGuardarReuma');
  if (btnGuardarReuma) btnGuardarReuma.addEventListener('click', async () => {
    if (_reumaBusy) return;
    _reumaBusy = true; btnGuardarReuma.disabled = true;
    try { await _guardarReuma([_cfg.seccoes[_secaoIdx]]); _mostrarToast(); }
    catch { _avisarErroGravacao(); }
    finally { _reumaBusy = false; btnGuardarReuma.disabled = false; }
  });
  const btnAnt = document.getElementById('btnAnterior');
  const btnSeg = document.getElementById('btnSeguinte');
  if (btnAnt) btnAnt.addEventListener('click', function () {
    if (!_reumaBusy && _secaoIdx > 0) { _secaoIdx--; _render(); window.scrollTo(0, 0); }
  });
  if (btnSeg) btnSeg.addEventListener('click', async function () {
    if (_cfg.reuma) {
      if (_reumaBusy) return;
      const final = _secaoIdx === _cfg.seccoes.length - 1;
      const sections = final ? _cfg.seccoes : [_cfg.seccoes[_secaoIdx]];
      const incomplete = sections.find(sec => _reuma.getScore(sec,_respostas)===null);
      if (incomplete) { alert('Complete as respostas de ' + incomplete.titulo + '. O QuickDASH exige 10 respostas válidas e o HAQ-DI pelo menos seis domínios com indicação de apoio.'); return; }
      _reumaBusy = true; btnSeg.disabled = true;
      try { await _guardarReuma(sections); }
      catch { _avisarErroGravacao(); btnSeg.disabled = false; return; }
      finally { _reumaBusy = false; }
    }
    let urinaryControls=[];
    if(_ctx.questionnaire_type===URINARY_TYPE){
      if(_reumaBusy)return;
      const {validUrinaryAnswers}=await import('./configs/urinary_symptoms_v1.js');
      if(!validUrinaryAnswers(_respostas)){alert('Responda a todos os itens antes de concluir.');return;}
      _reumaBusy=true;btnSeg.disabled=true;
      urinaryControls=Array.from(_root.querySelectorAll('.choice-item')).filter(el=>!el.disabled);urinaryControls.forEach(el=>el.disabled=true);
      try{if(!_staffMode){const frozen=structuredClone(_respostas);const writes=await Promise.all(Object.entries(frozen).map(([id,value])=>window.sb.rpc('intake_gravar_resposta',{p_token:_token,p_question_id:id,p_answer:value})));if(writes.some(r=>r.error||r.data!==true))throw Error('Gravação recusada');}}
      catch{_avisarErroGravacao();btnSeg.disabled=false;urinaryControls.forEach(el=>el.disabled=false);return;}
      finally{_reumaBusy=false;}
    }
    const semana = _cfg.seccoes.flatMap(sec => sec.perguntas).find(p => p.tipo === 'semana_treino');
    if (semana && (_cfg.seccoes[_secaoIdx].perguntas.includes(semana) || _secaoIdx === _cfg.seccoes.length - 1)) {
      const dias = _respostas[semana.id];
      if (!Array.isArray(dias) || dias.length !== 7 || dias.some(d => !d.estado || (d.estado === 'treino' && !d.tempo))) {
        alert('Indique a disponibilidade dos sete dias e o tempo dos dias em que quer treinar.');
        return;
      }
      btnSeg.disabled = true;
      try {
        if(!_staffMode){const saved = await window.sb.rpc('intake_gravar_resposta', { p_token: _token, p_question_id: semana.id, p_answer: dias });
        if (saved.error || saved.data !== true) throw new Error('Gravação recusada');}
      } catch {
        _avisarErroGravacao();
        btnSeg.disabled = false;
        return;
      }
    }
    const ultima = _secaoIdx === _cfg.seccoes.length - 1;
    if (!ultima) {
      _secaoIdx++;
      _maxSecaoAlcancada = Math.max(_maxSecaoAlcancada, _secaoIdx);
      _render();
      window.scrollTo(0, 0);
      return;
    }
    btnSeg.disabled = true;
    btnSeg.textContent = 'A concluir…';
    const sb = window.sb;
    let data, error;
    try {
      if(_staffMode){await _staffMode.save(structuredClone(_respostas));data=true;}else ({ data, error } = await sb.rpc('intake_concluir', { p_token: _token }));
    } catch (e) { error = e; }
    if (error || data !== true) {
      urinaryControls.forEach(el=>el.disabled=false);
      btnSeg.disabled = false;
      btnSeg.textContent = _staffMode?'Guardar na ficha':'Concluir questionário';
      if(_staffMode)_avisarErroGravacao();
      return;
    }
    _renderConcluido(_root);
  });
}

/* ════════ RENDER PERGUNTAS ════════ */
async function _guardarReuma(sections) {
  const snapshot = sections.flatMap(sec => sec.perguntas.map(p => {
    const v=_respostas[p.id];
    if (v !== undefined && v !== null && !_reuma.isValidScaleAnswer(p,v)) throw new Error('Resposta inválida');
    return [p.id, v ?? null];
  }));
  if(_staffMode)return;
  const controls=[..._root.querySelectorAll('.perguntas input,.perguntas select,.reuma-tick')];
  controls.forEach(el=>el.disabled=true);
  try {
    for(let i=0;i<snapshot.length;i+=6) {
      const results=await Promise.all(snapshot.slice(i,i+6).map(([id,value])=>
        window.sb.rpc('intake_gravar_resposta',{p_token:_token,p_question_id:id,p_answer:value})));
      if(results.some(r=>r.error || r.data!==true)) throw new Error('Gravação recusada');
    }
    document.getElementById('intake-erro-gravacao')?.remove();
  } finally { controls.forEach(el=>el.disabled=false); }
}

function _renderReumaResposta(p) {
  const raw = _valorAtual(p.id);
  const val = _reuma.isValidScaleAnswer(p,raw) ? raw : '';
  const label = '<label class="q-lbl" for="q_' + p.id + '">' + p.label + '</label>';
  if ((p.choices && !p.binary) || p.duration) {
    const categorical=!!p.choices&&!p.anchors;
    const anchors=p.anchors || (p.duration?['Sem rigidez','2 h ou mais']:[p.choices[0].label,p.choices.at(-1).label]);
    const midpoint=Math.round((p.min+p.max)/2);
    const description=val===''?'Por responder':p.duration?val+' min':categorical?p.choices.find(c=>c.value===val).label:val===p.min?anchors[0]:val===p.max?anchors[1]:'';
    const ticks=p.duration?[{value:0,label:'0'},{value:30,label:'30'},{value:60,label:'60'},{value:90,label:'90'},{value:120,label:'120+'}]:p.choices;
    const tickHtml=ticks.map(c=>'<button type="button" class="reuma-tick'+(val===c.value?' selected':'')+'" data-scale-value="'+c.value+'" aria-pressed="'+(val===c.value?'true':'false')+'"><strong>'+c.value+(p.duration&&c.value===120?'+':'')+'</strong>'+(categorical?'<small>'+c.label+'</small>':'')+'</button>').join('');
    return '<fieldset class="q reuma-question reuma-line-question'+(val!==''?' answered':'')+'" data-id="'+p.id+'"><legend class="reuma-sr-only" id="label_'+p.id+'">'+p.label+'</legend>'+
      '<div class="reuma-question-head"><div class="reuma-question-text" aria-hidden="true">'+p.label+'</div><label class="reuma-value-label" for="q_'+p.id+'"><span class="reuma-sr-only">'+(p.duration?'Minutos':'Valor')+'</span><input type="number" class="reuma-number" id="q_'+p.id+'" inputmode="numeric" min="'+p.min+'" max="'+p.max+'" step="'+p.step+'" placeholder="—" value="'+val+'" aria-label="Introduzir '+(p.duration?'minutos':'valor')+'" aria-describedby="label_'+p.id+'"></label></div>'+
      (p.duration?_renderApoio(p):'')+
      (categorical?'':'<div class="reuma-anchors"><span>'+p.min+' — '+anchors[0]+'</span><span>'+p.max+' — '+anchors[1]+'</span></div>')+
      '<input class="reuma-range'+(val===''?' unanswered':'')+'" type="range" id="range_'+p.id+'" min="'+p.min+'" max="'+p.max+'" step="'+p.step+'" value="'+(val===''?midpoint:val)+'" aria-labelledby="label_'+p.id+'" aria-valuetext="'+(val===''?'Por responder':val+(description?' — '+description:''))+'">'+
      '<div class="reuma-ticks'+(categorical?' categorical':'')+'" style="--ticks:'+ticks.length+'">'+tickHtml+'</div>'+
      '<span class="reuma-value-text reuma-sr-only" aria-live="polite">'+(description||'Valor selecionado')+'</span><p class="reuma-input-error" hidden>Escolha um valor entre '+p.min+' e '+p.max+'.</p>'+
      '</fieldset>';
  }
  if (p.choices) {
    const choices=p.choices.map(c=>{
      const id='q_'+p.id+'_'+c.value;
      return '<label class="reuma-option" for="'+id+'"><input type="radio" name="q_'+p.id+'" id="'+id+'" value="'+c.value+'"'+(val===c.value?' checked':'')+'><span>'+c.label+'</span></label>';
    }).join('');
    return '<fieldset class="q reuma-question" data-id="'+p.id+'"><legend class="q-lbl">'+p.label+'</legend><div class="reuma-options">'+choices+'</div></fieldset>';
  }
  if (p.binary || (p.step===1 && p.max<=5)) {
    const opts = Array.from({length:p.max-p.min+1},(_,i)=>p.min+i).map(n=>'<option value="'+n+'"'+(val===n?' selected':'')+'>'+(p.binary?(n===1?'Sim':'Não'):p.haqChoice?['0 — Sem dificuldade','1 — Alguma dificuldade','2 — Muita dificuldade','3 — Incapaz'][n]:n)+'</option>').join('');
    return '<div class="q" data-id="'+p.id+'">'+label+'<select class="q-select" id="q_'+p.id+'"><option value="">—</option>'+opts+'</select></div>';
  }
  return '<div class="q" data-id="'+p.id+'">'+label+_renderApoio(p)+'<input class="q-input" type="number" inputmode="decimal" id="q_'+p.id+'" min="'+p.min+'" max="'+p.max+'" step="'+p.step+'" placeholder="'+p.min+'–'+p.max+'" value="'+val+'"></div>';
}

function _renderPergunta(p) {
  switch (p.tipo) {
    case 'reuma_resposta':   return _renderReumaResposta(p);
    case 'texto_curto':      return _renderTextoCurto(p);
    case 'semana_treino':     return _renderSemanaTreino(p);
    case 'numero':           return _renderNumero(p);
    case 'escolha_unica':    return _renderEscolha(p, false);
    case 'escolha_multipla': return _renderEscolha(p, true);
    case 'escala':           return _renderEscala(p);
    case 'dropdown':         return _renderDropdown(p);
    case 'grelha':           return _renderGrelha(p);
    default: return '';
  }
}

function _valorAtual(id) {
  if (id === 's4_dias_exercicio' && Number.isInteger(_respostas[id])) {
    const dias = _respostas[id];
    return ['0 dias', '1 dia', '2–3 dias', '2–3 dias', '4–5 dias', '4–5 dias', '6–7 dias', '6–7 dias'][dias] ?? null;
  }
  return Object.prototype.hasOwnProperty.call(_respostas, id) ? _respostas[id] : null; }
function _esc(s) { return String(s == null ? '' : s).replace(/"/g, '&quot;'); }
function _renderApoio(p) { return p.apoio ? '<div class="q-apoio">' + p.apoio + '</div>' : ''; }

function _renderTextoCurto(p) {
  const val = _valorAtual(p.id);
  if (p.multilinha) {
    return '<div class="q" data-id="' + p.id + '">' +
      '<label class="q-lbl" for="q_' + p.id + '">' + p.label + (p.obrigatorio ? ' *' : '') + '</label>' +
      _renderApoio(p) +
      '<textarea id="q_' + p.id + '" class="q-textarea">' + _esc(val || '') + '</textarea>' +
      '</div>';
  }
  return '<div class="q" data-id="' + p.id + '">' +
    '<label class="q-lbl" for="q_' + p.id + '">' + p.label + (p.obrigatorio ? ' *' : '') + '</label>' +
    _renderApoio(p) +
    '<input type="text" id="q_' + p.id + '" class="q-input" value="' + _esc(val) + '">' +
    '</div>';
}

function _renderNumero(p) {
  const val = _valorAtual(p.id);
  return '<div class="q" data-id="' + p.id + '">' +
    '<label class="q-lbl" for="q_' + p.id + '">' + p.label + (p.obrigatorio ? ' *' : '') + '</label>' +
    _renderApoio(p) +
    '<input type="number" inputmode="decimal" id="q_' + p.id + '" class="q-input"' +
    (p.min != null ? ' min="' + p.min + '"' : '') +
    (p.max != null ? ' max="' + p.max + '"' : '') +
    (p.inteiro ? ' step="1"' : '') +
    ' value="' + (val != null ? val : '') + '">' +
    '</div>';
}

function _renderEscolha(p, multi) {
  const val = _valorAtual(p.id);
  const selecionados = p.outro
    ? (val && Array.isArray(val.v) ? val.v : val && typeof val.v === 'string' ? [val.v] : [])
    : (multi ? (Array.isArray(val) ? val : []) : (val != null ? [val] : []));
  const outroTexto = p.outro && val && typeof val === 'object' ? (val.outro_texto || '') : '';
  const markCls = multi ? 'check' : 'radio';

  let h = '<div class="q" data-id="' + p.id + '" data-multi="' + (multi ? '1' : '0') + '">' +
    '<div class="q-lbl">' + p.label + (p.obrigatorio ? ' *' : '') + '</div>' +
    '<div class="choice-list">';
  p.opcoes.forEach(function (o) {
    const sel = selecionados.indexOf(o) > -1;
    h += '<button type="button" class="choice-item' + (sel ? ' sel' : '') + '" data-v="' + _esc(o) + '">' +
      '<span class="choice-mark ' + markCls + '"></span><span class="choice-label">' + o + '</span></button>';
  });
  if (p.outro) {
    const sel = selecionados.indexOf('Outro') > -1;
    h += '<button type="button" class="choice-item outro-toggle' + (sel ? ' sel' : '') + '" data-v="Outro">' +
      '<span class="choice-mark ' + markCls + '"></span><span class="choice-label">Outro</span></button>';
  }
  h += '</div>';
  if (p.outro) {
    const mostraOutro = selecionados.indexOf('Outro') > -1;
    h += '<input type="text" class="q-input q-outro" placeholder="Especifique…" value="' + _esc(outroTexto) + '" style="' + (mostraOutro ? '' : 'display:none;') + '">';
  }
  if (p.max) h += '<div class="q-nota">Escolha até ' + p.max + '</div>';
  return h + '</div>';
}

function _renderEscala(p) {
  const val = _valorAtual(p.id);
  let h = '<div class="q" data-id="' + p.id + '">' +
    '<div class="q-lbl">' + p.label + '</div>' +
    _renderApoio(p) +
    '<div class="escala-top"><span class="escala-val">' + (val != null ? val : '—') + '</span></div>' +
    '<div class="bar escala-bar">';
  for (let v = p.min; v <= p.max; v++) {
    h += '<div class="seg' + (val != null && v <= val ? ' on' : '') + '" data-v="' + v + '"></div>';
  }
  return h + '</div><div class="escala-minmax"><span>' + p.min + '</span><span>' + p.max + '</span></div></div>';
}

function _renderDropdown(p) {
  const val = _valorAtual(p.id);
  let h = '<div class="q" data-id="' + p.id + '">' +
    '<label class="q-lbl" for="q_' + p.id + '">' + p.label + '</label>' +
    '<select id="q_' + p.id + '" class="q-select"><option value="">—</option>';
  p.opcoes.forEach(function (o) {
    h += '<option value="' + _esc(o) + '"' + (val === o ? ' selected' : '') + '>' + o + '</option>';
  });
  return h + '</select></div>';
}

function _renderGrelha(p) {
  const val = _valorAtual(p.id) || {};
  let h = '<div class="q q-grelha" data-id="' + p.id + '">';
  if (p.titulo) h += '<div class="q-lbl">' + p.titulo + '</div>';
  h += '<div class="grelha-header"><span></span>' + p.colunas.map(function (c) { return '<span>' + c + '</span>'; }).join('') + '</div>';
  p.linhas.forEach(function (linha) {
    h += '<div class="grelha-linha" data-linha="' + linha.id + '">' +
      '<span class="grelha-lbl">' + linha.label + '</span>';
    p.colunas.forEach(function (c) {
      const sel = val[linha.id] === c;
      h += '<button type="button" class="grelha-cell' + (sel ? ' sel' : '') + '" data-v="' + _esc(c) + '"><span class="choice-mark radio"></span></button>';
    });
    h += '</div>';
  });
  return h + '</div>';
}

const DIAS_TREINO = ['Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado', 'Domingo'];
const ESTADOS_TREINO = { treino: 'Quero treinar', descanso: 'Prefiro descansar', indisponivel: 'Não posso treinar' };
const TEMPOS_TREINO = { curto: 'Menos de 20 min', 30: '30 min', 45: '45 min', 60: '60 min' };
const MODALIDADES_FUTURAS = [['Caminhada','Caminhada'],['Corrida','Corrida'],['Ciclismo','Ciclismo'],['Natação','Natação'],['Circuito','Exercícios de força ou em circuito'],['Outra atividade','Outra atividade'],['Sem preferência','Sem preferência']];
const MODALIDADES_TREINO = ['Corrida', 'Ciclismo', 'Natação', 'Ginásio', 'Exercício em casa', 'Sem preferência'];

const diaTreinoCompleto = d => Boolean(d?.estado && (d.estado !== 'treino' || d.tempo));
let diaTreinoVisivel = 0;
function _renderSemanaTreino(p) {
  const dias = _respostas[p.id] || [];
  const tempos = p.disponibilidadeFutura ? ['curto','20','30','45','60','outro'] : ['curto','30','45','60'];
  const modalidades = p.disponibilidadeFutura ? MODALIDADES_FUTURAS : MODALIDADES_TREINO.map(m => [m,m]);
  const opcoes = (values, name, checked, type = 'radio') => values.map(([value, label]) =>
    `<label class="choice-item"><input type="${type}" name="${name}" value="${value}" ${checked.includes(value) ? 'checked' : ''}> <span>${label}</span></label>`).join('');
  return `<div class="q" data-id="${p.id}"><div class="q-lbl">${p.label}</div>
    <p>Indique o tempo total disponível em cada dia. Pode escolher várias modalidades.</p>
    ${p.disponibilidadeFutura ? `<nav class="training-days" aria-label="Dias da semana">${DIAS_TREINO.map((nome,i)=>`<button type="button" data-ver-dia="${i}" aria-label="${nome}" aria-pressed="${i===diaTreinoVisivel}">${nome.slice(0,3)}<span data-concluido>${diaTreinoCompleto(dias[i])?'✓':''}</span></button>`).join('')}</nav>` : '<button type="button" data-todos>Quero treinar todos os dias</button>'}
    ${DIAS_TREINO.map((nome, i) => {
      const d = dias[i] || {};
      return `<fieldset data-dia ${p.disponibilidadeFutura && i!==diaTreinoVisivel?'hidden':''}><legend>${nome}</legend><div class="choice-list">${opcoes(Object.entries(ESTADOS_TREINO), 'estado-' + i, [d.estado])}</div>
        <div data-treino ${d.estado === 'treino' ? '' : 'hidden'}><p>Tempo total disponível</p>
        <div class="choice-list">${opcoes(tempos.map(t => [t, TEMPOS_TREINO[t] || (t === 'outro' ? 'Outro' : '20 min')]), 'tempo-' + i, [d.tempo && !tempos.includes(d.tempo) ? 'outro' : d.tempo])}</div>
         ${p.disponibilidadeFutura ? `<label data-tempo-outro ${d.tempo && !tempos.includes(d.tempo) ? '' : 'hidden'}>Minutos <input type="number" min="1" max="1440" step="1" value="${/^\d+$/.test(d.tempo) && !tempos.includes(d.tempo) ? d.tempo : ''}"></label>` : ''}
        <p>Que atividade gostaria de fazer?</p><div class="choice-list">${opcoes(modalidades, 'modalidade-' + i, (d.modalidades || []).map(m => p.disponibilidadeFutura && ['Ginásio','Exercício em casa'].includes(m) ? 'Circuito' : m), 'checkbox')}</div></div></fieldset>`;
    }).join('')}
    ${p.disponibilidadeFutura ? `<div class="training-controls"><button type="button" data-copiar>Copiar este dia</button><button type="button" data-proximo>Próximo dia →</button></div>
    <fieldset data-destinos hidden><legend>Copiar para…</legend><div class="choice-list">${opcoes(DIAS_TREINO.map((nome,i)=>[i,nome]),'destino',[],'checkbox')}</div>
    <div class="training-controls"><button type="button" data-cancelar-copia>Cancelar</button><button type="button" data-aplicar-copia>Copiar para os dias selecionados</button></div></fieldset><p data-copia-status role="status"></p>` : ''}
    </div>`;
}

function _wireSemanaTreino(el, id) {
  const dias = [...el.querySelectorAll('[data-dia]')];
  const tabs = [...el.querySelectorAll('[data-ver-dia]')];
  const destinos = el.querySelector('[data-destinos]');
  function atualizarBotoes() {
    const respostas = _respostas[id] || [];
    tabs.forEach((tab,i)=>{
      tab.setAttribute('aria-pressed', String(i===diaTreinoVisivel));
      tab.querySelector('[data-concluido]').textContent=diaTreinoCompleto(respostas[i])?'✓':'';
    });
    if (destinos) {
      el.querySelector('[data-copiar]').disabled=!diaTreinoCompleto(respostas[diaTreinoVisivel]);
      el.querySelector('[data-proximo]').hidden=diaTreinoVisivel===6;
    }
  }
  function mostrarDia(i) {
    diaTreinoVisivel=i;
    dias.forEach((d,j)=>{d.hidden=i!==j});
    destinos.hidden=true;
    atualizarBotoes();
    tabs[i].focus();
  }
  function atualizar() {
    _respostas[id] = dias.map(d => {
      const estado = d.querySelector('[name^="estado-"]:checked')?.value || null;
      d.querySelector('[data-treino]').hidden = estado !== 'treino';
      if (estado !== 'treino') return { estado };
      const escolha = d.querySelector('[name^="tempo-"]:checked')?.value || null;
      const outro = d.querySelector('[data-tempo-outro]');
      if (outro) outro.hidden = escolha !== 'outro';
      const minutos = outro?.querySelector('input').value;
      const tempo = escolha === 'outro' ? (/^\d+$/.test(minutos) && Number(minutos) > 0 && Number(minutos) <= 1440 ? String(Number(minutos)) : null) : escolha;
      return { estado, tempo,
        modalidades: [...d.querySelectorAll('input[type="checkbox"]:checked')].map(m => m.value) };
    });
    atualizarBotoes();
  }
  el.addEventListener('change', e => {
    if (destinos?.contains(e.target)) return;
    if (e.target.type === 'checkbox' && e.target.checked) {
      for (const input of e.target.closest('[data-dia]').querySelectorAll('input[type="checkbox"]:checked')) {
        if (input !== e.target && [input.value, e.target.value].includes('Sem preferência')) input.checked = false;
      }
    }
    atualizar();
  });
  const todos = el.querySelector('[data-todos]');
  if (todos) todos.onclick = () => {
    dias.forEach(d => { d.querySelector('input[value="treino"]').checked = true; });
    atualizar();
  };
  if (!destinos) return;
  tabs.forEach((tab,i)=>{tab.onclick=()=>mostrarDia(i)});
  el.querySelector('[data-proximo]').onclick=()=>mostrarDia(diaTreinoVisivel+1);
  el.querySelector('[data-copiar]').onclick=()=>{
    destinos.hidden=false;
    for (const input of destinos.querySelectorAll('input')) {
      input.checked=false;
      input.closest('label').hidden=Number(input.value)===diaTreinoVisivel;
    }
    destinos.querySelector('input:not([disabled])')?.closest('fieldset')?.scrollIntoView({block:'nearest'});
  };
  el.querySelector('[data-cancelar-copia]').onclick=()=>{destinos.hidden=true;el.querySelector('[data-copiar]').focus()};
  el.querySelector('[data-aplicar-copia]').onclick=()=>{
    const indices=[...destinos.querySelectorAll('input:checked')].map(input=>Number(input.value));
    if (!indices.length) { alert('Selecione pelo menos um dia.'); return; }
    const respostas=_respostas[id];
    const preenchidos=indices.filter(i=>respostas[i]?.estado);
    if (preenchidos.length && !window.confirm('Substituir as respostas de '+preenchidos.map(i=>DIAS_TREINO[i]).join(', ')+'?')) return;
    for (const i of indices) respostas[i]=structuredClone(respostas[diaTreinoVisivel]);
    const p=_cfg.seccoes[_secaoIdx].perguntas.find(pergunta=>pergunta.id===id);
    el.outerHTML=_renderSemanaTreino(p);
    _wirePergunta(p);
    const atualizado=document.querySelector('.q[data-id="'+id+'"]');
    atualizado.querySelector('[data-copia-status]').textContent=indices.length===1?'Copiado para 1 dia.':'Copiado para '+indices.length+' dias.';
    atualizado.querySelector('[data-copiar]').focus();
  };
  atualizarBotoes();
}

function _updateReumaProgress() {
  if (_cfg?.reumaVersion!==2) return;
  const sec=_cfg.seccoes[_secaoIdx];
  const answered=sec.perguntas.filter(_perguntaRespondida).length;
  const label=document.getElementById('reumaProgressLabel');
  if(label)label.textContent=answered+'/'+sec.perguntas.length+' respondidas';
  const fill=_root.querySelector('.progress-fill');
  if(fill)fill.style.width=Math.round(answered/sec.perguntas.length*100)+'%';
}

/* ════════ WIRING PERGUNTAS + GRAVAÇÃO ════════ */
function _wirePergunta(p) {
  const el = document.querySelector('.q[data-id="' + p.id + '"]');
  if (!el) return;
  if (p.tipo === 'semana_treino') return _wireSemanaTreino(el, p.id);
  if (p.tipo === 'reuma_resposta') {
    const range=el.querySelector('input[type="range"]');
    if(range){
      const number=el.querySelector('.reuma-number');
      const status=el.querySelector('.reuma-value-text');
      const categorical=!!p.choices&&!p.anchors;
      const sync=(value,fromNumber=false)=>{
        const valid=_reuma.isValidScaleAnswer(p,value);
        const description=valid?(p.duration?value+' min':categorical?p.choices.find(c=>c.value===value).label:value===p.min?p.anchors[0]:value===p.max?p.anchors[1]:'Valor selecionado'):(value===null?'Por responder':'Introduza um valor válido de '+p.min+' a '+p.max);
        _respostas[p.id]=value;
        if(!fromNumber)number.value=valid?String(value):'';
        if(valid)range.value=String(value);
        else range.value=String(Math.round((p.min+p.max)/2));
        range.classList.toggle('unanswered',!valid);
        el.classList.toggle('answered',valid);
        el.querySelector('.reuma-input-error').hidden=value===null||valid;
        _updateReumaProgress();
        range.setAttribute('aria-valuetext',valid?value+' — '+description:description);
        status.textContent=description;
        number.setAttribute('aria-invalid',String(value!==null&&!valid));
        el.querySelectorAll('[data-scale-value]').forEach(btn=>{
          const active=valid&&Number(btn.dataset.scaleValue)===value;
          btn.classList.toggle('selected',active);btn.setAttribute('aria-pressed',String(active));
        });
      };
      const fromSlider=()=>sync(Number(range.value));
      range.addEventListener('input',fromSlider);
      range.addEventListener('change',fromSlider);
      range.addEventListener('click',fromSlider);
      range.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&range.classList.contains('unanswered')){e.preventDefault();fromSlider();}});
      number.addEventListener('input',()=>sync(number.value===''?null:Number(number.value),true));
      number.addEventListener('change',()=>sync(number.value===''?null:Number(number.value),true));
      el.querySelectorAll('[data-scale-value]').forEach(btn=>btn.addEventListener('click',()=>sync(Number(btn.dataset.scaleValue))));
      return;
    }
    if(p.choices){
      el.querySelectorAll('input[type="radio"]').forEach(input=>input.addEventListener('change',()=>{
        if(input.checked){_respostas[p.id]=Number(input.value);el.classList.add('answered');_updateReumaProgress();}
      }));
      return;
    }
    const input=el.querySelector('input,select');
    const capture=()=>{ const v=input.value===''?null:Number(input.value); _respostas[p.id]=v; };
    input.addEventListener('input',capture); input.addEventListener('change',capture);
    return;
  }

  if (p.tipo === 'texto_curto') {
    const input = el.querySelector('.q-input, .q-textarea');
    input.addEventListener('blur', function () { _gravarResposta(p.id, input.value); });
    return;
  }

  if (p.tipo === 'numero') {
    const input = el.querySelector('.q-input');
    input.addEventListener('blur', function () {
      if (p.inteiro) {
        input.setCustomValidity('');
        const n = Number(input.value);
        if (input.validity.badInput || (input.value !== '' && (!Number.isInteger(n) || (p.min != null && n < p.min) || (p.max != null && n > p.max)))) {
          input.setCustomValidity('Indique um número inteiro de minutos entre ' + p.min + ' e ' + p.max + ', ou deixe em branco.');
          input.reportValidity();
          return;
        }
      }
      _gravarResposta(p.id, input.value === '' ? null : parseFloat(input.value));
    });
    return;
  }

  if (p.tipo === 'dropdown') {
    const sel = el.querySelector('select');
    sel.addEventListener('change', function () { _gravarResposta(p.id, sel.value || null); });
    return;
  }

  if (p.tipo === 'escala') {
    el.querySelectorAll('.seg').forEach(function (seg) {
      seg.addEventListener('click', function () {
        const v = parseInt(seg.dataset.v, 10);
        el.querySelectorAll('.seg').forEach(function (s) { s.classList.toggle('on', parseInt(s.dataset.v, 10) <= v); });
        el.querySelector('.escala-val').textContent = v;
        _gravarResposta(p.id, v);
      });
    });
    return;
  }

  if (p.tipo === 'grelha') {
    el.querySelectorAll('.grelha-linha').forEach(function (linhaEl) {
      const linhaId = linhaEl.dataset.linha;
      linhaEl.querySelectorAll('.grelha-cell').forEach(function (btn) {
        btn.addEventListener('click', function () {
          linhaEl.querySelectorAll('.grelha-cell').forEach(function (b) { b.classList.remove('sel'); });
          btn.classList.add('sel');
          const atual = Object.assign({}, _valorAtual(p.id) || {});
          atual[linhaId] = btn.dataset.v;
          _gravarResposta(p.id, atual);
        });
      });
    });
    return;
  }

  if (p.tipo === 'escolha_unica' || p.tipo === 'escolha_multipla') {
    const multi = p.tipo === 'escolha_multipla';
    const outroInput = el.querySelector('.q-outro');

    function coletar() {
      const sel = Array.from(el.querySelectorAll('.choice-item.sel')).map(function (b) { return b.dataset.v; });
      if (p.outro) {
        const outroTexto = outroInput ? outroInput.value : '';
        return { v: multi ? sel : (sel[0] || null), outro_texto: outroTexto || null };
      }
      return multi ? sel : (sel[0] || null);
    }

    el.querySelectorAll('.choice-item').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const isOutro = btn.classList.contains('outro-toggle');
        if (multi) {
          btn.classList.toggle('sel');
          if (p.max) {
            const selCount = el.querySelectorAll('.choice-item.sel').length;
            if (selCount > p.max) btn.classList.remove('sel');
          }
        } else {
          const was = btn.classList.contains('sel');
          el.querySelectorAll('.choice-item').forEach(function (b) { b.classList.remove('sel'); });
          if (!was) btn.classList.add('sel');
        }
        if (outroInput) {
          const outroSel = !!el.querySelector('.outro-toggle.sel');
          outroInput.style.display = outroSel ? '' : 'none';
        }
        _gravarResposta(p.id, coletar());
      });
    });
    if (outroInput) outroInput.addEventListener('blur', function () { _gravarResposta(p.id, coletar()); });
    return;
  }
}

function _gravarResposta(questionId, valor) {
  _respostas[questionId] = valor;
  for (const pergunta of _cfg.seccoes[_secaoIdx].perguntas) {
    if (pergunta.depende === questionId) {
      const campo = document.querySelector('[data-pergunta="' + pergunta.id + '"]');
      if (campo) campo.hidden = !_perguntaVisivel(pergunta);
    }
  }
  const sb = window.sb;
  if (_staffMode || _ctx.questionnaire_type===URINARY_TYPE || !sb || !_token) return;
  sb.rpc('intake_gravar_resposta', { p_token: _token, p_question_id: questionId, p_answer: valor })
    .then(function (res) {
      if (!res || res.error || res.data !== true) { _avisarErroGravacao(); return; }
      _mostrarToast();
    });
}

function _mostrarToast() {
  const t = document.getElementById('toast');
  if (!t) return;
  t.classList.add('show');
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(function () { t.classList.remove('show'); }, 1600);
}

function _avisarErroGravacao() {
  const el = document.getElementById('intake-erro-gravacao');
  if (el) { el.classList.add('show'); return; }
  const div = document.createElement('div');
  div.id = 'intake-erro-gravacao';
  div.className = 'alerta-falha show';
  div.textContent = '⚠ Não foi possível gravar esta resposta. Verifique a ligação e tente novamente.';
  document.body.appendChild(div);
  setTimeout(function () { div.classList.remove('show'); }, 3500);
}
