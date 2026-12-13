import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.window={};
const {indicators}=await import('../modules/exercicio/clinical-indicators.js');
test('Indicadores separam modalidades, respeitam clínica e não inferem duração nem faltas',()=>{
 const sessions=['a','b','c','d','e','f'].map((session_id,i)=>({session_id,date:'2026-12-'+(10+i),notes:i===0?'Origem: Ombro':''}));
 const c={patientId:'p',clinicId:'c',clinical:{today:'2026-12-14'},rx:[{id:'rx',data:{sessions}}]};
 const log={patient_id:'p',clinic_id:'c',prescription_id:'rx',rpe:5,actual_minutes:30,feel:4};
 const data={logs:[{...log,session_id:'a'},{...log,session_id:'b'},{...log,session_id:'c',actual_minutes:null},{...log,session_id:'d',clinic_id:'other'}],readiness:[],snapshots:[]};
 const m=indicators(c,data,'exercise',14);
 assert.deepEqual([m.total,m.done,m.load,m.minutes,m.paired],[3,2,150,30,1]);
 assert.equal(indicators(c,data,'rehab',14).total,1);
 assert.equal(indicators(c,data,'rehab',2).total,0);
});
