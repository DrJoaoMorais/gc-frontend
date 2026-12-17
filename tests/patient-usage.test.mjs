import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
const code=fs.readFileSync(new URL('../patient-usage.js',import.meta.url),'utf8');
const settle=()=>new Promise(r=>setImmediate(r));
function fixture({secret='authorized',first=false}={}){
 const calls=[],events={},windowEvents={},timers=new Map();let seq=0,opens=0;
 const document={hidden:false,addEventListener:(name,fn)=>events[name]=fn};
 const window={gcPatientAccess:{secret:()=>secret},sb:{rpc:async(name,body)=>{calls.push(body);return {data:body.p_action==='open'&&first&&++opens===1?false:true};}},addEventListener:(name,fn)=>windowEvents[name]=fn};
 vm.runInNewContext(code,{window,document,crypto:{randomUUID:()=> '11111111-1111-4111-8111-111111111111'},setInterval:fn=>{timers.set(++seq,fn);return seq;},clearInterval:id=>timers.delete(id)});
 return {window,document,calls,events,windowEvents,timers,fire:()=>[...timers.values()].forEach(fn=>fn())};
}
test('No authorized device: never sends analytics',async()=>{const f=fixture({secret:''});f.window.gcStartPatientUsage('portal','fake');await settle();assert.equal(f.calls.length,0);});
test('One open; tick visible; pause hidden; resume same visit; no duplicate tracker',async()=>{const f=fixture();f.window.gcStartPatientUsage('portal','fake');f.window.gcStartPatientUsage('portal','fake');await settle();f.fire();await settle();f.document.hidden=true;f.events.visibilitychange();await settle();assert.equal(f.timers.size,0);f.fire();f.document.hidden=false;f.events.visibilitychange();await settle();f.fire();await settle();assert.deepEqual(f.calls.map(c=>c.p_action),['open','beat','pause','resume','beat']);assert.equal(new Set(f.calls.map(c=>c.p_visit)).size,1);});
test('Failed initial analytics submission does not block or duplicate the page visit',async()=>{const f=fixture({first:true});f.window.gcStartPatientUsage('exercise','fake');await settle();f.fire();await settle();f.fire();await settle();assert.deepEqual(f.calls.map(c=>c.p_action),['open','open','beat']);});
