// Teste isolado, sem autenticação, rede ou dados clínicos reais.
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
const src=readFileSync(new URL('../../modules/exercicio/prescricao/prescricao.js',import.meta.url),'utf8');
const slice=(inicio,fim)=>{const a=src.indexOf(inicio);const b=src.indexOf(fim,a+1);assert.ok(a>=0&&b>a);return src.slice(a,b)};
let harness="'use strict';\nconst results=[];\nconst assert=(condition,label)=>{if(!condition)throw Error(label);results.push(label)};\nconst clone=value=>JSON.parse(JSON.stringify(value));const structuredClone=clone;\nlet nextId=0, calls=0, shouldSave=true, feedback=false, asked=0, allowReplace=true, include=false, includeAttempts=0;\nconst _embeddedCare={saving:false,onSaved:async()=>{includeAttempts++;return include}}, _savingPrescription=false;\nconst DIAS_SEMANA=['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'].map(label=>({label,full:label}));\nconst escAttr=x=>String(x??''),escHtml=escAttr;\nconst root={inert:false}, button={disabled:false}, err={textContent:''};\nconst document={getElementById:id=>id==='gcwoPrescricaoRoot'?root:id==='gcwoPatAvancar'?button:id==='gcwoPatGuardarErro'?err:null,querySelector:()=>null};\nconst CSS={escape:x=>x}, hojeEmLisboa=()=>({year:2026,month:12,day:19});\nconst window={confirm:()=>{asked++;return allowReplace},sb:{from:()=>({select(){return this},eq(){return this},in(){return this},async limit(){return {data:feedback?[{session_id:'logged'}]:[],error:null}}})}};\nconst renderPatologiaBody=()=>{}, regrasExercicioPatologia=()=>[], faseEntorseAtual=()=>null, ombroEmSeguimento=()=>false;\nconst doseProtocoloCompleta=d=>!!(d&&d.sets&&d.reps_fixed&&d.rest_set!=null);\nconst doseInicialGenerica=()=>({}), validarPrescricao=()=>null;\nconst conteudoParaDoente=x=>clone(x), textoParaDoente=x=>x;\nconst orientacaoParaSessao=f=>({recommendations:f.data.recomendacoes});\nconst recomendacoesParaSessao=f=>f.data.recomendacoes.map(r=>r.title+': '+r.text).join('\\n');\nconst exercicioUsaTempoPorDefeito=()=>false;\nconst novaSessaoSkeleton=(modality,kind,date)=>({session_id:'new-'+(++nextId),modality,kind,date,order:0});\nconst handleGerar=async(opcoes)=>{calls++;if(shouldSave){opcoes.manterFase.coifaInclusaoConfirmada=include;opcoes.manterFase.coifaPlanoGuardado=true}return shouldSave};\nconst P={id:'pub',name:'Síndrome pubálgico'}, F={id:'fase',name:'Semanas 5–6',data:{circuitos_pubalgia:{A:['shared','a'],B:['shared','b']},recommendations_scope:'pub:fase',recomendacoes:[{title:'Organização',text:'Três sessões'},{title:'Futebol',text:'Autorização clínica'}]}};\nconst defaultDose=()=>({sets:2,reps_fixed:10,reps_min:10,reps_max:10,rest_set:45,rest_next:45,series:[{reps:10,load:null},{reps:10,load:null}]});\nconst _state={startDate:'2026-12-19',endDate:'2027-01-15',linkExpiryDate:'2027-01-02',sessions:[],activePrescriptionId:'plan',exercisesCatalog:['shared','a','b'].map(id=>({id,name:id}))};\nlet _patologia={faseId:'fase',protocoloId:'pub',fases:[F],protocolos:[P],exercicios:['shared','a','b'].map(exercise_id=>({exercise_id,prescription_defaults:defaultDose(),context:'indiferente',clinical_note:'Circuito A · por lado'})),selecionados:new Map(),adicionadosCatalogo:[]};\n__SOURCE_4__\n__SOURCE_0__\n__SOURCE_3__\n__SOURCE_2__\n__SOURCE_1__\nasync function run(){\ninicializarPubalgia(F.data.circuitos_pubalgia);let p=_patologia.pubalgia;\nassert(p.ativo==='A'&&p.selecoes.A.size===2&&p.selecoes.B.size===2,'Inicializa ambos os circuitos');\nassert(p.selecoes.A.get('shared')!==p.selecoes.B.get('shared'),'Exercício partilhado tem estado independente');\np.selecoes.A.get('shared').prescription_defaults.sets=4;\nassert(p.selecoes.B.get('shared').prescription_defaults.sets===2,'Doses independentes A/B');\nselecionarAbaPubalgia('B');_patologia.selecionados.delete('b');selecionarAbaPubalgia('A');\nassert(p.selecoes.A.size===2&&p.selecoes.B.size===1,'Seleções não se substituem');\np.inicio='2026-12-21';p.fim='2027-01-02';p.confirmado=true;\nlet dias=diasPubalgia(p);\nassert(dias.length===12&&dias[0].date==='2026-12-21'&&dias[0].letra==='A'&&dias[1].letra==='B'&&dias.every(d=>!['2026-12-27','2027-01-03'].includes(d.date)),'12 sessões reais em 2 semanas, domingo descanso');\np.modo='three';dias=diasPubalgia(p);\nassert(dias.map(x=>x.letra).join('')==='ABABAB','Alternância de semanas A/B/A e B/A/B');\np.modo='six';p.confirmado=false;assert(erroPubalgia(p).includes('Confirme')&&!erroPubalgia(p,false),'A confirmação é obrigatória ao clicar, mas não bloqueia o botão');\np.confirmado=true;p.fim='2027-01-03';assert(erroPubalgia(p).includes('validade'),'Não ultrapassa validade link');\np.fim='2027-01-02';assert(!erroPubalgia(p),'Período válido');\np.selecoes.B.clear();assert(erroPubalgia(p).includes('Circuito B'),'Bloqueia circuito agendado vazio');\np.selecoes.B.set('shared',{prescription_defaults:defaultDose(),context:null,doseInstruction:'Por lado'});\np.selecoes.A.get('shared').prescription_defaults=defaultDose();\nconst old={session_id:'other',date:'2026-12-22',order:0,notes:'Outro plano'};\nconst past={session_id:'past',date:'2026-12-18',order:0,notes:'Origem: Síndrome pubálgico — Semanas 5–6.',recommendations_scope:'pub:fase'};\n_state.sessions=[old,past];\np.confirmado=false;allowReplace=false;\nawait avancarPubalgia();assert(calls===0&&_state.sessions.length===2&&!p.confirmado,'Cancelar confirmação não grava nem altera sessões');\nallowReplace=true;\nawait avancarPubalgia();assert(calls===1&&_state.sessions.length===14&&p.confirmado,'Um clique mais confirmação cria sessões e conserva outras e passadas');\nassert(_state.sessions.includes(old)&&_state.sessions.includes(past),'Sessões não relacionadas intactas');\nconst generated=_state.sessions.filter(s=>s.pubalgia_circuit);assert(generated.length===12&&generated.every(s=>s.notes.includes('Circuito '+s.pubalgia_circuit)),'Metadado A/B e nota no snapshot');\nassert(generated.every(s=>s.recommendations[0].text.includes('calendário')&&s.recommendations[1].text==='Autorização clínica'),'Orientação agendada coerente, restantes recomendações preservadas');\nassert(generated.filter(s=>s.pubalgia_circuit==='A').every(s=>s.items.length===2)&&generated.filter(s=>s.pubalgia_circuit==='B').every(s=>s.items.length===1),'Conteúdo correto para cada dia');\nconst ids=generated.map(s=>s.session_id);\nassert(!p.rascunhoAlterado&&p.guardado&&!_patologia.coifaInclusaoConfirmada,'Plano gravado distinto de acesso confirmado');\ninclude=true;await avancarPubalgia();assert(includeAttempts===1&&calls===1&&_patologia.coifaInclusaoConfirmada&&_state.sessions.filter(s=>s.pubalgia_circuit).every(s=>ids.includes(s.session_id)),'Retry apenas de acesso não regrava nem duplica');\ninvalidarPubalgia();assert(pubalgiaRascunhoPendente()&&!p.confirmado&&!button.disabled,'Alterações mantêm rascunho, exigem nova confirmação, mas permitem gravar');p.confirmado=true;\nawait avancarPubalgia();assert(asked===3&&calls===2&&_state.sessions.filter(s=>s.pubalgia_circuit).every(s=>ids.includes(s.session_id)),'Regravar não duplica e preserva IDs');\nfeedback=true;const snapshot=JSON.stringify(_state.sessions);await avancarPubalgia();assert(calls===2&&JSON.stringify(_state.sessions)===snapshot,'Bloqueia substituição com registos');\nfeedback=false;shouldSave=false;await avancarPubalgia();assert(calls===3&&JSON.stringify(_state.sessions)===snapshot,'Rollback se falhar gravação');\nshouldSave=true;const conflicting={session_id:'conflict',date:'2026-12-22',notes:'Origem: Síndrome pubálgico — outra fase.',recommendations_scope:'pub:outra'};_state.sessions.push(conflicting);await avancarPubalgia();assert(calls===3&&_state.sessions.includes(conflicting),'Bloqueia sobreposição de fases');\n_state.sessions=[old,past,{session_id:'today',date:'2026-12-19',notes:'Origem: Síndrome pubálgico — Semanas 5–6.',recommendations_scope:'pub:fase'}];p.inicio='2026-12-19';await avancarPubalgia();assert(calls===3&&_state.sessions.length===3,'Não sobrescreve sessão de hoje');\nreturn results;\n}\nreturn run();";
for(const [key,a,b] of [["__SOURCE_0__","function circuitosPubalgia()","function alternarSelecaoExercicioPatologia("],["__SOURCE_1__","function prepararGruposPubalgia","async function guardarPlanoNaFase"],["__SOURCE_2__","function faseDoseInicial(","function doseNaFaseHtml("],["__SOURCE_3__","const PATOLOGIA_CHAVES_DOSE","// \"Avançar para prescrição\""],["__SOURCE_4__","function isoDeData(","function fmtDiaMesCurtoIso("]]) harness=harness.replace(key,()=>slice(a,b));
test('Pubalgia A/B: datas, seleção/dose independente, confirmação, gravação e proteção de sessões',async()=>{
  const results=await new Function(harness)();
  assert.equal(results.length,24);
});

test('Pubalgia A/B: ação única para confirmar, gravar e disponibilizar',()=>{
  const footer= slice('function renderResumoProtocoloPatologia(', 'function eProtocoloCoifa(');
  const calendar= slice('function renderPlaneamentoPubalgia(', 'function fasePubalgiaParaDoente(');
  assert.ok(!calendar.includes('gcwoPubalgiaConfirmar'),'Não duplica a confirmação no calendário');
  const render=new Function('modo','confirmado','problema','guardado','incluido',`
    const pubalgia = modo ? {modo,confirmado,guardado,selecoes:{A:new Map([['a',{}]]),B:new Map([['b',{}]])}} : null;
    const _patologia={protocolos:[{id:'p',name:'Protocolo'}],protocoloId:'p',fases:[],faseExerciciosCount:{},selecionados:new Map([['a',{}]]),pubalgia,coifaInclusaoConfirmada:incluido};
    const _embeddedCare=true, PUBALGIA_CIRCUITOS=['A','B'];
    const agruparSelecaoPatologiaPorLocal=()=>new Map(), renderResumoPubalgia=()=>'<div>Resumo A/B</div>';
    const erroPubalgia=(p,exigirConfirmacao=true)=>problema || (exigirConfirmacao && p.modo!=='three' && !p.confirmado?'Confirme a distribuição e a adequação da carga semanal.':'');
    const escHtml=x=>String(x??'');
    ${footer}
    return renderResumoProtocoloPatologia(true);
  `);
  const initial=render('six',false,'');
  assert.doesNotMatch(initial,/gcwoPubalgiaConfirmar|id="gcwoPatAvancar" disabled/);
  assert.match(initial,/Confirmação clínica/);
  assert.match(initial,/Gravar e disponibilizar ao doente/);
  const confirmed=render('six',true,'');
  assert.doesNotMatch(confirmed,/id="gcwoPatAvancar" disabled|Confirmação clínica/);
  assert.match(render('custom',true,'Período inválido'),/id="gcwoPatAvancar" disabled/);
  assert.doesNotMatch(render('three',false,''),/Confirmação clínica|id="gcwoPatAvancar" disabled/);
  assert.doesNotMatch(render(null,false,''),/Confirmação clínica|id="gcwoPatAvancar" disabled/);
  assert.match(render('six',true,'',true,false),/Confirmar acesso ao plano gravado/);
});

test('Integração simulada: gravação real do código, resposta persistida e inclusão na ligação', async()=>{
  const care=readFileSync(new URL('../../modules/acompanhamento-clinico.html',import.meta.url),'utf8');
  const start=care.indexOf('async function refreshCareExercise('), end=care.indexOf('function trainingDurationLabel',start);
  assert.ok(start>=0&&end>start);
  const save=slice('function validarPrescricao()', '/* ================================================================\n   PASSO 3');
  const serialization=slice('function sessaoParaGravar(s)', '// Chave de "slot"');
  const scope=slice('function scopeCarePrescription(query)', 'async function carregarPlanoActivoSeExistir()');
  const run=new Function(`
    const clone=x=>JSON.parse(JSON.stringify(x));
    const structuredClone=clone, conteudoParaDoente=clone;
    const G={sessionUser:{id:'medico-teste'}}, _savingState={};
    const TREINO_BASE_URL='https://invalid.example/', uuid=()=>'token-ficticio';
    const patientId='doente-teste',clinicId='clinica-teste',portal={id:'ligacao-teste',access_modules:{pathology:false}};
    const accessTerminated=false, _renewingAccess=false;
    let exercisePlan=null,exerciseActive=false,_savingPrescription=false,stored=null,insertCount=0,includeCount=0;
    const root={inert:false}, button={disabled:false,textContent:''}, status={textContent:''}, elements=new Map();
    const document={getElementById:id=>id==='gcwoPrescricaoRoot'?root:null};
    const $=id=>{if(!elements.has(id))elements.set(id,{});return elements.get(id)};
    const setModule=()=>{},setStatus=()=>{},renderCareCalendar=()=>{},fmt=x=>x;
    const persistAccess=async(modules)=>{includeCount++;Object.assign(portal.access_modules,modules);return true};
    const alert=()=>{},renderStep2=()=>{},labelBotaoGerar=()=>'',normalizarDisponibilidade=x=>x;
    const sessoesForaDoPeriodo=()=>[],confirmarPeriodoPlano=()=>true,ultimoDiaPrescrito=()=>null;
    const expiresAtDeIso=s=>new Date(s+'T23:59:59Z'),restricoesAtuais=()=>[],modoExecucaoGinasio=()=>null;
    const sb={from(table){
      if(table!=='wo_prescriptions')throw Error('Tabela inesperada');
      let inserting=false;
      return {select(){return this},eq(){return this},gt(){return this},order(){return this},limit(){return this},
        maybeSingle:async()=>({data:stored,error:null}),
        insert(row){insertCount++;inserting=true;stored={id:'plano-teste',...clone(row),status:'active',content_version:1};return this},
        async single(){if(!inserting)throw Error('Esperado insert');return {data:clone(stored),error:null}}
      };
    }};
    const window={sb,confirm:()=>true};
    const _state={clinicId,patient:{id:patientId},startDate:'2099-01-01',endDate:'2099-01-14',linkExpiryDate:'2099-01-31',linkExpiryMode:'selected_date',
      sessions:['A','B'].map((pubalgia_circuit,i)=>({session_id:'s'+i,date:'2099-01-0'+(i+1),kind:'list',modality:'Ginásio',local:null,order:0,pubalgia_circuit,notes:'Origem: Protocolo — Fase. Circuito '+pubalgia_circuit,items:[{name:'Exercício de teste',sets:2,reps_fixed:10}]})),
      activePrescriptionId:null};
    const _embeddedCare={portalLinkId:portal.id,saving:false,onSaved:refreshCareExercise,onChange:()=>{}};
    ${scope}
    ${serialization}
    ${save}
    ${care.slice(start,end)}
    return (async()=>{
      const fase={};
      const ok=await handleGerar({button,error:status,manterFase:fase});
      const result={ok,insertCount,includeCount,access:portal.access_modules.pathology,saved:fase.coifaPlanoGuardado,included:fase.coifaInclusaoConfirmada,sessions:stored?.data.sessions.map(x=>x.pubalgia_circuit),bound:stored?.portal_link_id===portal.id,unlocked:!root.inert};
      const wrong=await refreshCareExercise({incluirPatologia:true,prescricaoGuardada:{...stored,portal_link_id:'outra-ligacao'}});
      return {...result,wrong,includeCountAfterWrong:includeCount};
    })();
  `);
  const result=await run();
  assert.deepEqual(result,{ok:true,insertCount:1,includeCount:1,access:true,saved:true,included:true,sessions:['A','B'],bound:true,unlocked:true,wrong:false,includeCountAfterWrong:1});
});
