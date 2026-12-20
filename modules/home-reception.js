import { paintPatientMessages } from './agenda-messages.js?v=20261220-global-admin';
import {G,statusMeta} from './state.js';
import {escapeHtml as e,fmtDateISO,isoLocalDayRangeFromISODate} from './helpers.js';
import {loadAppointmentsForRange} from './db.js?v=20261220-global-admin';
import {resourceURL} from './agenda-documentos.js';

const date = value => value ? new Date(value).toLocaleDateString('pt-PT') : '—';
const missing = p => ['nif','phone','email'].filter(k=>!String(p[k]||'').trim()).map(k=>({nif:'NIF',phone:'Telefone',email:'Email'})[k]);
const categories = ['relatorio_consulta','relatorio-clinico','simples','atestado_doenca','atestado_edfisica','analises','exames'];
const formatTime = value => new Date(value).toLocaleTimeString('pt-PT',{hour:'2-digit',minute:'2-digit'});

export function receptionHtml(){
  return `<style>
  .gc-home .rx{display:grid;grid-template-columns: minmax(345px,34%) minmax(0,1fr);gap:18px;align-items:start}
  .gc-home .rx-box{padding:18px;background:white;border-radius:14px;border:1px solid #dce5ef;overflow-wrap:anywhere}
  .gc-home .rx-box+.rx-box{margin-top:12px}
  .gc-home .rx-box h2{margin:0 0 10px;font-size:18px;color:#102e51}
  .gc-home .rx-box small{display:block;color:#56708b;margin:4px 0;font-size:13px}
  .gc-home .rx-bar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:14px}
  .gc-home .rx-btn,.gc-home .rx-input{background:white;border:1px solid #cedcea;color:#154e91;padding:9px 11px;font:inherit;border-radius:8px;max-width:100%;min-width:0}
  .gc-home .rx-btn{cursor:pointer;font-weight:600}
  .gc-home .rx-btn:hover{background:#edf5ff}
  .gc-home .rx-person{display:grid;grid-template-columns:45px minmax(0,1fr);width:100%;text-align:left;border:1px solid transparent;padding:12px 8px;margin-top:4px;color:#102e51}
  .gc-home .rx-entry:has([aria-pressed=true]){background:#eaf4ff;border-color:#5097ec}
  .gc-home .rx-entry{display:grid;grid-template-columns:minmax(0,1fr) 102px;align-items:start;border:1px solid transparent;border-radius:10px;padding:4px;gap:4px;margin-top:5px}
  .gc-home .rx-entry .rx-person{margin:0;padding:8px 2px;background:transparent;overflow-wrap:anywhere}
  .gc-home .rx-entry select{width:100%;margin-top:5px;font-family:inherit;font-size:12px;font-weight:600;padding:6px 2px;border-radius:7px;cursor:pointer}
  .gc-home .rx-person time{color:#155fab}
  .gc-home .rx-fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px}
  .gc-home .rx-item{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;border-top:1px solid #e6edf5;padding:10px 0}
  .gc-home .rx-box .rx-warn{color:#95500a;font-weight:600}
  .gc-home #rxList{max-height:68vh;overflow:auto}
  @media(max-width:800px){.gc-home .rx{grid-template-columns:100%}.gc-home #rxList{max-height:245px}}
  </style>
  <div class="gc-home-head"><div class="gc-home-title">Início</div><div id="gcHomeClinicSelect"></div></div>
  <div class="rx-bar"><button class="rx-btn" id="rxPrev" aria-label="Dia anterior">‹</button><input id="rxDate" class="rx-input" type="date" aria-label="Dia das consultas"><button class="rx-btn" id="rxNext" aria-label="Dia seguinte">›</button><button class="rx-btn" id="rxToday">Hoje</button><span id="rxSummary"></span><button class="day-action" style="margin-left:auto" id="rxBook">+ Nova consulta</button><button class="rx-btn" id="rxCreate">+ Novo doente</button><button class="rx-btn" id="dayAgenda">Ver agenda →</button></div>
  <div id="rxContent" aria-live="polite"></div>`;
}

const stateLabel = status => ({arrived:'Em espera',no_show:'Faltou'})[status] || statusMeta(status).label;
export async function renderReception(ids,go,actions){
  const host=document.getElementById('rxContent');
  const input=document.getElementById('rxDate');
  const summary=document.getElementById('rxSummary');
  const panel=document.createElement('div');
  const inbox=document.getElementById('gmInbox'),jobs=document.getElementById('gmJobs');
  const columns=document.getElementById('gmColumns');
  columns.append(jobs,inbox);
  host.replaceChildren(panel);
  const day=G.selectedDayISO||fmtDateISO(new Date());
  input.value=day;
  const book=(create)=>{
    if(ids.length!==1){alert('Seleciona uma clínica antes de continuar.');return}
    const clinicId=ids[0];
    const start=({patientId,patient}={})=>actions.book({
      mode:'new',row:null,prefillClinicId:clinicId,prefillPatientId:patientId,
      prefillPatientName:patient?.full_name,
      onSaved:()=>{if(panel.isConnected)return renderReception(ids,go,actions)}
    });
    if(create) actions.create({clinicId,onCreated:start});
    else start();
  };
  document.getElementById('rxBook').onclick=()=>book(false);
  document.getElementById('rxCreate').onclick=()=>book(true);
  const change=value=>{
    if(!value){input.value=day;return}
    G.selectedDayISO=value;
    renderReception(ids,go,actions);
  };
  input.onchange=()=>change(input.value);
  document.getElementById('rxToday').onclick=()=>change(fmtDateISO(new Date()));
  for(const [id,n] of [['rxPrev',-1],['rxNext',1]]){
    document.getElementById(id).onclick=()=>{
      const d=new Date(day+'T12:00:00');
      d.setDate(d.getDate()+n);
      change(fmtDateISO(d));
    };
  }
  summary.textContent='';
  panel.className='rx-box';
  panel.textContent='A carregar consultas…';
  try{
    if(!ids.length) throw new Error();
    const range=isoLocalDayRangeFromISODate(day);
    const {data,timeColUsed}=await loadAppointmentsForRange({clinicId:ids.length===1?ids[0]:null,startISO:range.startISO,endISO:range.endISO});
    if(!panel.isConnected)return;
    const rows=data.filter(r=>ids.includes(String(r.clinic_id)) && r.mode!=='bloqueio' && !['cancelled','rescheduled'].includes(r.status));
    if(!rows.length){panel.textContent='Sem consultas neste dia. Escolhe outra data ou avança para o dia seguinte.';return}
    const patientIds=[...new Set(rows.map(r=>r.patient_id).filter(Boolean))];
    const {data:people,error}=patientIds.length?await window.sb.from('patients').select('id,full_name,dob,nif,email,phone,address_line1,postal_code,city,insurance_provider,insurance_policy_number').in('id',patientIds):{data:[]};
    if(!panel.isConnected)return;
    if(error)throw error;
    const patients=new Map(people.map(p=>[p.id,p]));
    const updateCounts=()=>{
      const count=status=>rows.filter(r=>r.status===status).length;
      const done=count('confirmed')+count('done')+count('honorarios_dispensados');
      const absent=count('no_show');
      summary.textContent=count('arrived')+' em espera · '+done+' realizadas · '+(rows.length-count('arrived')-done-absent)+' marcadas'+(absent?' · Faltas: '+absent:'');
    };
    updateCounts();
    panel.className='rx';
    panel.innerHTML=`<div style="min-width:0"><div class="rx-box"><h2>Consultas do dia · ${rows.length}</h2><input class="rx-input" type="search" aria-label="Pesquisar doente" placeholder="Pesquisar doente" style="width:100%"><div id="rxList"></div></div></div><div id="rxPatient"></div>`;
    panel.firstElementChild.append(inbox,jobs);
    const list=panel.querySelector('#rxList'),detail=panel.querySelector('#rxPatient');
    const buttons=rows.map((r,i)=>{
      const p=patients.get(r.patient_id),btn=document.createElement('button');
      btn.className='rx-btn rx-person';
      const warn=p?missing(p):[];
      btn.innerHTML=`<time>${formatTime(r[timeColUsed])}</time><span>${e(p?.full_name||'Nome indisponível')}<span data-gm-patient="${e(r.patient_id||'')}" data-gm-clinic="${e(r.clinic_id)}"></span>${ids.length>1?'<small>'+e(G.clinicsById?.[r.clinic_id]?.name||'')+'</small>':''}${warn.length?'<small class="rx-warn">Em falta · '+warn.join(', ')+'</small>':''}</span>`;
      btn.onclick=()=>{
        buttons.forEach(b=>b.setAttribute('aria-pressed',String(b===btn)));
        if(!p){detail.textContent='Ficha indisponível para esta marcação.';return}
        showPatient(detail,p,r,timeColUsed,go);
      };
      const entry=document.createElement('div');
      entry.className='rx-entry';
      const select=document.createElement('select');
      select.setAttribute('aria-label','Estado da consulta de '+(p?.full_name||formatTime(r[timeColUsed])));
      const states=['scheduled','arrived','no_show','done','honorarios_dispensados'];
      for(const value of states)select.add(new Option(stateLabel(value),value));
      function sync(){
        select.value=r.status==='confirmed'?'done':r.status||'scheduled';
        const meta=statusMeta(select.value);
        Object.assign(select.style,{color:meta.fg,backgroundColor:meta.bg,border:'1px solid '+meta.br});
      }
      sync();
      select.onchange=async()=>{
        const status=select.value;
        if(!states.includes(status))return sync();
        select.disabled=true;
        try{
          let q=window.sb.from('appointments').update({status}).eq('id',r.id).eq('clinic_id',r.clinic_id);
          q=r.status==null?q.is('status',null):q.eq('status',r.status);
          const {data,error}=await q.select('id,status');
          if(error||data?.length!==1||data[0].status!==status)throw new Error();
          r.status=status;
          if(panel.isConnected){
            updateCounts();
            if(btn.getAttribute('aria-pressed')==='true'){
              const label=detail.querySelector('[data-state]');
              if(label)label.textContent=stateLabel(status);
            }
          }
        }catch{
          if(panel.isConnected)alert('Não foi possível guardar o estado. Volta a abrir o dia para verificar a marcação.');
        }finally{sync();select.disabled=false}
      };
      entry.append(btn,select);
      list.append(entry);
      return btn;
    });
    const search=panel.querySelector('input');
    const normal=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
    search.oninput=()=>{
      buttons.forEach(btn=>btn.parentElement.style.display=normal(btn.textContent).includes(normal(search.value))?'':'none');
      const visible=buttons.filter(b=>!b.parentElement.style.display);
      if(!visible.length)detail.textContent='Sem resultados.';
      else if(!visible.some(b=>b.getAttribute('aria-pressed')==='true')||!detail.querySelector('h2'))visible[0].click();
    };
    (buttons[rows.findIndex(r=>r.status==='arrived')]||buttons[rows.findIndex(r=>r.status==='scheduled')]||buttons[0]).click();
  }catch{panel.textContent='Não foi possível carregar as consultas. Consulta a Agenda.'}
}

function showPatient(detail,p,r,col,go){
  const fields={'Data de nascimento':p.dob?date(p.dob+'T12:00:00'):'','NIF':p.nif,'Telefone':p.phone,'Email':p.email,'Seguro / apólice':[p.insurance_provider,p.insurance_policy_number].filter(Boolean).join(' · '),'Morada':[p.address_line1,p.postal_code,p.city].filter(Boolean).join(', ')};
  detail.innerHTML=`<div class="rx-box"><small>${formatTime(r[col])} · <span data-state>${e(stateLabel(r.status))}</span> · ${e(G.clinicsById?.[r.clinic_id]?.name||'')}</small><h2>${e(p.full_name)}</h2>
  <div class="rx-fields">${Object.entries(fields).map(([k,v])=>'<div><small>'+k+'</small>'+e(String(v||'—'))+'</div>').join('')}</div>
  <div class="rx-bar" style="margin:15px 0 0"><button class="rx-btn" data-agenda>Gerir na Agenda →</button></div></div>
  <section class="gcm gm-detail" data-gm-patient="${e(p.id)}" data-gm-clinic="${e(r.clinic_id)}" data-gm-name="${e(p.full_name||'Doente')}"></section>
  ${['RGPD e consentimentos','Documentos · PDF'].map(t=>'<div class="rx-box"><h2>'+t+'</h2><div data-result>A carregar…</div></div>').join('')}`;
  detail.querySelector('[data-agenda]').onclick=()=>go(r.clinic_id);
  paintPatientMessages();
  const [cons,docs]=detail.querySelectorAll('[data-result]');
  const query=(table,cols)=>window.sb.from(table).select(cols).eq('clinic_id',r.clinic_id).eq('patient_id',p.id).order('created_at',{ascending:false});
  async function load(box,request,display){
    try{
      const result=await request;
      if(box.isConnected)display(result);
    }catch{box.textContent='Informação indisponível.'}
  }
  async function read(q){
    const {data,error}=await q;
    if(error)throw error;
    return data;
  }
  load(cons,Promise.all([read(query('consents','type,status,created_at,signed_at')),read(query('consent_tokens','document_type,status,created_at,signed_at'))]),sets=>{
    const rows=sets.flat().sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));
    const type=x=>x.type||x.document_type;
    const signed=x=>['signed','paper_signed'].includes(x?.status);
    const labels={rgpd:'RGPD',prp:'PRP',ah:'Ácido hialurónico',corticoide:'Corticosteroide'};
    cons.innerHTML=[...new Set(['rgpd',...rows.map(type).filter(Boolean)])].map(k=>{
      const list=rows.filter(x=>type(x)===k);
      const item=(k==='rgpd'&&list.find(signed))||list[0];
      const state=signed(item)?'Assinado · '+date(item.signed_at||item.created_at):!item?'Sem registo':({expired:'Expirado',revoked:'Revogado',pending:'Por assinar',printed:'Por assinar',paper_sent:'Por assinar'})[item.status]||'A verificar';
      return `<div class="rx-item">${e(labels[k]||k)}<small class="${signed(item)?'':'rx-warn'}">${state}</small></div>`;
    }).join('');
  });
  load(docs,read(query('documents','title,category,created_at,storage_path,status').in('category',categories)),rows=>{
    docs.replaceChildren();
    for(const doc of rows){
      if(!doc.storage_path||!/\.pdf$/i.test(doc.storage_path)||/draft|rascunho|revog|revok|cancel|deleted/i.test(doc.status))continue;
      const line=document.createElement('div');
      line.className='rx-item';
      line.innerHTML=`<span><small>${date(doc.created_at)}</small>${e(doc.title||doc.category)}</span><button class="rx-btn">Abrir PDF</button>`;
      const btn=line.querySelector('button');
      btn.onclick=async()=>{
        const tab=window.open('about:blank','_blank');
        if(!tab){btn.textContent='Permite janelas e tenta novamente';return}
        tab.opener=null;
        try{
          const url=await resourceURL(window.sb,doc);
          if(!url||!line.isConnected)throw new Error();
          tab.location.replace(url);
        }catch{tab.close();btn.textContent='PDF indisponível'}
      };
      docs.append(line);
    }
    if(!docs.childElementCount)docs.textContent='Sem PDF disponíveis nesta clínica.';
  });
}
