const {chromium}=require('playwright-core');
const base=require('node:path').resolve(__dirname,'..');
const fs=require('fs'),assert=require('assert')
;(async()=>{const b=await chromium.launch({channel:'chrome'});try{
const p=await b.newPage({viewport:{width:1250,height:940}});p.setDefaultTimeout(2000)
const errors=[];p.on('pageerror',err=>errors.push(err.message))
await p.route('**/*',r=>{let path=new URL(r.request().url()).pathname;if(path==='/')return r.fulfill({contentType:'text/html',body:'<meta charset=utf-8><style>body{background:#eff4fa;color:#102e51;font:15px/1.45 Arial;padding:20px}*{box-sizing:border-box}</style>'});if(!path.startsWith('/modules/'))return r.abort();return r.fulfill({path:base+path,contentType:'text/javascript'})})
await p.goto('https://test.invalid/')
await p.evaluate(async()=>{
const h=await import('/modules/home-dashboard.js'),rx=await import('/modules/home-reception.js?v=20261214-conversas')
Object.assign(G,{role:'administrativo',sessionUser:{id:'test'},selectedDayISO:'2026-12-14',clinicsById:{a:{name:'Clínica Porto'}}})
window.sb={from(t){
const day='2026-12-15',date=day+'T09:30:00'
const people=['Ana Martins','Duarte Neves','Leonor Costa','Miguel Santos','Sofia Almeida'].map((full_name,i)=>({id:i+1,full_name,phone:'900 000 00'+i,email:'teste'+i+'@example.com',dob:'1980-03-12',address_line1:'Rua do Parque, 12',city:'Porto',insurance_provider:'Seguro A',nif:i?'000000000':null}))
const q={data:({patients:people,appointments:people.map((x,i)=>({id:x.id,clinic_id:'a',patient_id:x.id,status:i?'scheduled':'arrived',start_at:[date,day+'T10:00:00',day+'T10:30:00',day+'T11:00:00',day+'T11:30:00'][i]})),agenda_messages:[{body:'Entregar o relatório no final da consulta.',patient_id:1,created_at:date,status:'pending'}],consents:[{type:'rgpd',status:'signed',created_at:date,patient_id:1},{type:'prp',status:'pending',patient_id:1,created_at:date}],documents:['Relatório de consulta','Pedido de exames'].map(title=>({title,storage_path:'test.pdf',created_at:date,patient_id:1}))})[t]||[]}
for(const k of ['select','or','order','lt','in'])q[k]=()=>q
q.update=({status})=>{q.data=[{id:1,status}];return q}
q.gte=(k,v)=>{if(!v.includes('2026-12-14T23')&&!v.includes(day))q.data=[];return q}
q.eq=(k,v)=>{if(k==='patient_id')q.data=q.data.filter(x=>x.patient_id===v);return q}
return q}}
document.body.innerHTML='<style>'+h.homeDashboardStyles()+'</style>'+h.homeDashboardHtml()
gcHomeClinicSelect.textContent='Clínica Porto · Demonstração com dados fictícios'
window.M=await import('/modules/agenda-messages.js?v=20261214-conversas')
window.H=h
window.rows=[{id:'one',author_id:'doc',recipient_id:'test',clinic_id:'a',patient_id:'1',patients:{full_name:'Ana Martins'},body:'Entregar o relatório',status:'pending',created_at:new Date().toISOString()}]
const from=sb.from
sb.rpc=()=>({data:[{user_id:'doc',display_name:'Dr. João Morais'},{user_id:'test',display_name:'Secretariado'},{user_id:'ft',display_name:'Fisioterapeuta'}]})
sb.from=t=>{
 if(t!=='agenda_messages')return from(t)
 const obj={data:rows}
 obj.in=(k,ids)=>{obj.data=rows.filter(m=>ids.includes(m[k])&&[m.recipient_id,m.author_id].includes(G.sessionUser.id));return obj};for(const k of ['select','or','order','range'])obj[k]=()=>obj
 obj.insert=x=>{if(x.reply_to)rows.find(m=>m.id===x.reply_to).status='resolved';rows.unshift({...x,id:'m'+rows.length,author_id:G.sessionUser.id,status:'pending',created_at:new Date().toISOString(),patients:x.patient_id?{full_name:'Ana Martins'}:null});return obj}
 obj.update=x=>{obj.updated=x;return obj}
 obj.eq=(k,v)=>{if(k==='id')Object.assign(rows.find(r=>r.id===v),obj.updated);return obj}
 return obj
}
await M.loadMessages(['a'])
gcHomeStatPedidosOnline.textContent='0'
window.draw=ids=>rx.renderReception(ids,()=>{},{book:opts=>window.booked=opts,create:opts=>window.created=opts})
await draw(['a'])
})
await p.click('#rxBook');await p.click('#rxCreate');assert(await p.evaluate(()=>booked.prefillClinicId==='a'&&created.clinicId==='a'));await p.evaluate(()=>created.onCreated({patientId:'new',patient:{full_name:'Ana'}}));assert(await p.evaluate(()=>booked.prefillPatientId==='new'));await p.click('#rxNext');await p.waitForSelector('.rx-person');await p.waitForSelector('#rxPatient .rx-item')
await p.waitForSelector('.gm-detail [data-gm=reply]')
await p.click('.gm-detail [data-gm=reply]')
await p.fill('dialog textarea','Recebido')
await p.click('dialog [type=submit]')
await p.waitForSelector('text=A aguardar resposta')
await p.click('.gm-detail [data-gm=new]')
await p.selectOption('dialog select[name=recipient]','ft')
await p.fill('dialog textarea','Sobre a doente')
await p.click('dialog [type=submit]')
assert(await p.evaluate(()=>rows[0].patient_id==='1'&&rows[0].recipient_id==='ft'))
await p.click('#gmInbox [data-gm=new]')
assert.deepEqual(await p.locator('dialog select[name=recipient] option').evaluateAll(options=>options.map(o=>o.value)),['','doc','ft'])
await p.selectOption('dialog select[name=recipient]','doc')
await p.fill('dialog textarea','Pergunta geral');await p.click('dialog [type=submit]')
assert(await p.evaluate(()=>rows[0].patient_id===null&&rows[2].reply_to==='one'&&rows[2].patient_id==='1'))
if(process.env.GC_PREVIEW)await p.locator("#gmInbox").screenshot({path:process.env.GC_PREVIEW})
assert.equal(await p.locator('#gmInbox .gm-mine').count(),3)
await p.click('[data-gm=filter][data-id=received]')
assert.equal(await p.locator('#gmInbox .gm-entry').count(),0)
await p.click('[data-gm=filter][data-id=sent]')
await p.locator('#gmInbox .gm-open').last().click()
assert((await p.innerText('dialog')).includes('Entregar o relatório'))
await p.click('dialog [data-gm=close]')
await p.locator('#gmInbox [data-gm=resolve]').first().click()
assert.equal(await p.locator('#gmInbox .gm-entry').count(),2)
await p.click('[data-gm=history]')
assert((await p.innerText('dialog')).includes('Pergunta geral'))
await p.click('dialog [data-gm=reopen]')
assert.equal(await p.locator('#gmInbox .gm-entry').count(),3)
await p.evaluate(async()=>{G.role='super_admin';G.sessionUser.id='doc';document.body.innerHTML=H.homeDashboardHtml();await M.loadMessages(['a'])})
assert.equal(await p.locator('.gm-entry').count(),2)
await p.evaluate(async()=>{const A=await import('/modules/agenda-workspace.js?v=20261214-conversas');G.activeClinicId='a';G.agendaClinicIds=['a'];document.body.innerHTML=A.agendaWorkspaceHTML();document.querySelector('#gmInbox').insertAdjacentHTML('afterend','<ul>'+A.appointmentCard({id:'r',patient_id:'1',clinic_id:'a'},{patient:{full_name:'Ana'},statusHTML:''})+'</ul>');await M.refreshAgendaMessages()})
await p.click('[data-gm=toggle]');await p.click('[data-gm=toggle]')
await p.click('button[data-gm-patient]');await p.click('dialog [data-gm=resolve]')
assert.equal(await p.locator('.gm-entry').count(),1)
await p.click('[data-gm=history]');await p.locator('dialog [data-gm=view]').first().click()
assert((await p.innerText('dialog')).includes('Recebido'))
await p.evaluate(async()=>{G.activeClinicId='b';G.agendaClinicIds=['b'];await M.refreshAgendaMessages()})
assert.equal(await p.locator('dialog[open]').count(),0);assert.equal(await p.locator('.gm-entry').count(),0)
assert.deepEqual(errors,[]);console.log('OK')
}finally{await b.close()}})()
