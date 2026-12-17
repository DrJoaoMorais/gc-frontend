import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.window={};
const {weeklySessions,plannedSeconds,loggedSeconds,mondayOf,renderWeek}=await import('../modules/exercicio/clinical-week.js');
const now=new Date('2026-12-17T17:00:00Z');
const sessions=[
 {session_id:'a',date:'2026-12-14',kind:'circuit',label:'Circuito A',blocks:[{intervals:[{duration_sec:1800}]}]},
 {session_id:'b',date:'2026-12-15',kind:'card',blocks:[{type:'continuous',duration_sec:1800}]},
 {session_id:'c',date:'2026-12-16',kind:'walk',walks:[{duration_sec:1800}]},
 {session_id:'d',date:'2026-12-17',kind:'list',items:[{sets:3,reps_fixed:10,tempo_concentrico_s:2,tempo_excentrico_s:2,rest_set:20}]},
 {session_id:'e',date:'2026-12-18',kind:'card',blocks:[{type:'continuous',distance_m:400}]},
 {session_id:'f',date:'2026-12-20',kind:'list',items:[{duration_sec:90}]},
 {session_id:'prev',date:'2026-12-13',kind:'list',items:[{duration_sec:90}]},
 {session_id:'next',date:'2026-12-21',kind:'list',items:[{duration_sec:90}]}
];
const c={patientId:'p',clinicId:'c',rx:[{id:'rx',status:'active',data:{sessions}}]};
const data={logs:[{prescription_id:'rx',clinic_id:'c',patient_id:'p',session_id:'a',logged_at:'2026-12-14',sets:[{tipo:'resumo',duracao_real_sec:1200}]},{prescription_id:'rx',clinic_id:'other',patient_id:'p',session_id:'b',logged_at:'2026-12-15'}],readiness:[{prescription_id:'rx',clinic_id:'c',patient_id:'p',session_id:'c',answered_at:'2026-12-16'}],snapshots:[]};
test('Monday through Sunday; current/future status and cross-clinic isolation',()=>{const w=weeklySessions(c,data,0,now);assert.equal(w.start,'2026-12-14');assert.equal(w.end,'2026-12-20');assert.equal(w.days.length,7);assert.equal(w.days[0].sessions[0].state,'REALIZADA');assert.equal(w.days[1].sessions[0].state,'NAO_REALIZADA');assert.equal(w.days[2].sessions[0].state,'INICIADA_SEM_REGISTO');assert.equal(w.days[3].sessions[0].state,'HOJE');assert.equal(w.days[4].sessions[0].state,'PREVISTA');assert.equal(w.days[5].sessions.length,0);assert.equal(w.counts.done,1);assert.equal(w.due,3);assert.equal(w.recorded.seconds,1200);assert.equal(w.estimated.known,5);assert.equal(w.estimated.total,6);assert.equal(weeklySessions(c,data,-1,now).days[6].sessions[0].id,'prev');assert.equal(weeklySessions(c,data,1,now).days[0].sessions[0].id,'next');assert.equal(mondayOf('2027-01-03'),'2026-12-28');});
test('unknown duration is not invented and multiple sessions remain distinct',()=>{assert.equal(plannedSeconds(sessions[4]),null);assert.equal(plannedSeconds(sessions[3]),160);assert.equal(loggedSeconds({sets:[{tipo:'resumo',duracao_real_sec:null}]}),null);const w=weeklySessions({...c,rx:[{...c.rx[0],data:{sessions:[...sessions,{...sessions[0],session_id:'a2'}]}}]},data,0,now);assert.equal(w.days[0].sessions.length,2);assert.equal(w.counts.done,1);assert.equal(w.counts.missing,2);});
test('weekly table always 7 rows even for 50 sessions; details consume no space by default',()=>{const many=Array.from({length:50},(_,i)=>({...sessions[0],session_id:'many'+i}));const html=renderWeek({...c,rx:[{...c.rx[0],data:{sessions:many}}]},data,0,v=>String(v),now);assert.equal((html.match(/<tbody>.*<\/tbody>/s)[0].match(/<tr>/g)||[]).length,7);assert.match(html,/50 sessões/);assert.doesNotMatch(html,/<details open/);});
test('usage is assigned to the Lisbon opening day and all 7 weekdays are rendered',async()=>{const {renderUsageWeek}=await import('../modules/exercicio/clinical-week.js');const h=renderUsageWeek([{surface:'portal',opened_at:'2026-12-14T06:00:00Z',last_seen_at:'2026-12-14T06:01:00Z',visible_seconds:60},{surface:'exercise',opened_at:'2026-12-20T10:00:00Z',last_seen_at:'2026-12-20T10:02:00Z',visible_seconds:120},{surface:'portal',opened_at:'2026-12-13T23:59:00Z',visible_seconds:900}],0,String,now);assert.match(h,/<b>1<\/b><small>Aberturas do portal/);assert.match(h,/<b>1<\/b><small>Aberturas do leitor/);assert.match(h,/<b>3 min<\/b>/);assert.equal((h.match(/<tbody>.*<\/tbody>/s)[0].match(/<tr>/g)||[]).length,7);});
