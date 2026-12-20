/* Only fictional fixture data. No live Supabase, no credentials. */
(() => {
  const C1='10000000-0000-4000-8000-000000000001', C2='10000000-0000-4000-8000-000000000002',
  USER='20000000-0000-4000-8000-000000000001', OTHER='20000000-0000-4000-8000-000000000002';
  const cfg=window.__fixtureConfig;
  let aal=cfg.aal||'aal2';
  const session={user:{id:USER,email:'fixture@example.invalid'},access_token:'fake-local-only'};
  window.__fixtureSession=session;window.__fixtureGlobalAllowed=cfg.global===true;
  window.__fixtureQueries=[];window.__fixtureRpc=[];window.__fixtureAppointments=[];
  const PID='30000000-0000-4000-8000-000000000001';
  const clinics=[{id:C1,name:'Clínica teste A',slug:'test-a'},{id:C2,name:'Clínica teste B',slug:'test-b'}];
  const members=[{user_id:USER,clinic_id:C1,role:cfg.role,display_name:'Utilizador teste',is_active:true,profiles:{nome_completo:'Utilizador teste'}},
  {user_id:OTHER,clinic_id:C2,role:'medico',display_name:'Médico B',is_active:true,profiles:{nome_completo:'Médico B'}}];
  function query(table){
    const ops=[]; let single=false;
    const methods=['select','eq','neq','in','is','or','gt','gte','lt','lte','order','limit','range','not','like','ilike','filter','match','contains','overlaps','insert','update','delete','upsert','returns'];
    const obj={};for(const m of methods)obj[m]=(...args)=>{ops.push([m,...args]);return obj};
    obj.single=obj.maybeSingle=()=>{single=true;return obj};
    obj.then=(resolve,reject)=>{
      window.__fixtureQueries.push({table,ops});
      const insertion=ops.find(o=>o[0]==='insert');
      if(cfg.booking===true && table==='appointments' && insertion){
        const payload=insertion[1];
        if(payload.patient_id!==PID||payload.clinic_id!==C2||payload.provider_id!==OTHER)throw Error('wrong fixture booking scope');
        const row={...payload,id:'40000000-0000-4000-8000-'+String(window.__fixtureAppointments.length+1).padStart(12,'0')};
        window.__fixtureAppointments.push(row);
        const delay=30+(window.__fixtureAppointments.length%5)*20;
        return new Promise(r=>setTimeout(()=>r({data:[{id:row.id}],error:null}),delay)).then(resolve,reject);
      }
      if(ops.some(o=>['insert','update','delete','upsert'].includes(o[0])))return Promise.resolve({error:{message:'Mutação não autorizada no ensaio local'},data:null}).then(resolve,reject);
      let rows=table==='clinics'?clinics:table==='clinic_members'?members:table==='procedure_types'?[{id:1,name:'Consulta',active:true}]:cfg.booking&&table==='patient_clinic'?[{patient_id:PID,clinic_id:C2,is_active:true}]:cfg.booking&&table==='patients'?[{id:PID,full_name:'Paciente fictício B'}]:[];
      for(const [m,k,v] of ops){if(m==='eq')rows=rows.filter(r=>r[k]===v);if(m==='in')rows=rows.filter(r=>v?.includes(r[k]));}
      const result={data:single?(rows[0]||null):rows,error:null,count:rows.length};
      if(cfg.booking&&['dias_consulta_avulsos','horarios_recorrentes','clinic_members','patient_clinic'].includes(table)){
        const delay=20+(window.__fixtureQueries.length%7)*25;
        return new Promise(r=>setTimeout(()=>r(result),delay)).then(resolve,reject);
      }
      return Promise.resolve(result).then(resolve,reject);
    };return obj;
  }
  window.supabase={createClient(url,key){
    if(url!=='http://127.0.0.1:1'||key!=='fixture-only')throw Error('Live config forbidden');
    return {from:query,rpc:async (name,args)=>{
      window.__fixtureRpc.push({name,args,aal});
      if(name==='gc_my_global_admin')return (cfg.rpcFailure||window.__fixtureRpcFailure)?{data:null,error:{message:'Unavailable simulated'}}:{data:aal==='aal2'&&window.__fixtureGlobalAllowed,error:null};
      if(name==='gc_agenda_pending_finance_status')return {data:{count:0,rows:[]},error:null};
      return {data:[],error:null};
    },auth:{getSession:async()=>({data:{session},error:null}),getUser:async()=>({data:{user:session.user},error:null}),
      onAuthStateChange:fn=>{window.__fixtureAuthCallback=fn;return {data:{subscription:{unsubscribe(){}}}};},
      signOut:async()=>({error:null}),mfa:{
        getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:aal,nextLevel:'aal2'},error:null}),
        listFactors:async()=>({data:{totp:[{id:'fake-factor',status:'verified'}]},error:null}),
        challengeAndVerify:async({code})=>{if(code!=='123456')return {error:{message:'Código fictício incorreto'}};aal='aal2';return {error:null};}
      }
    },channel:()=>({on(){return this},subscribe(){return this},unsubscribe(){}}),removeChannel:async()=>{},
    storage:{from:()=>({})},functions:{invoke:async()=>({error:{message:'Disabled in fixture'}})}};
  }};
})();
