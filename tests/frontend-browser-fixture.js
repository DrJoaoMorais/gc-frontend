/* Only fictional fixture data. No live Supabase, no credentials. */
(() => {
  const C1='10000000-0000-4000-8000-000000000001', C2='10000000-0000-4000-8000-000000000002',
  USER='20000000-0000-4000-8000-000000000001', OTHER='20000000-0000-4000-8000-000000000002';
  const cfg=window.__fixtureConfig;
  let aal=cfg.aal||'aal2';
  const session={user:{id:USER,email:'fixture@example.invalid'},access_token:'fake-local-only'};
  window.__fixtureSession=session;window.__fixtureGlobalAllowed=cfg.global===true;
  window.__fixtureQueries=[];window.__fixtureRpc=[];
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
      if(ops.some(o=>['insert','update','delete','upsert'].includes(o[0])))return Promise.resolve({error:{message:'Mutação não autorizada no ensaio local'},data:null}).then(resolve,reject);
      let rows=table==='clinics'?clinics:table==='clinic_members'?members:table==='procedure_types'?[{id:1,name:'Consulta',active:true}]:[];
      for(const [m,k,v] of ops){if(m==='eq')rows=rows.filter(r=>r[k]===v);if(m==='in')rows=rows.filter(r=>v?.includes(r[k]));}
      return Promise.resolve({data:single?(rows[0]||null):rows,error:null,count:rows.length}).then(resolve,reject);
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
