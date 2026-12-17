/* Patient page visibility is an estimate, never a proof of exercise.
   Starts only after the existing access flow has validated the content. */
(()=>{
 let started=false;
 window.gcStartPatientUsage=(kind,token)=>{
   if(started||!token||!window.gcPatientAccess?.secret()||!globalThis.crypto?.randomUUID||!window.sb)return;
   started=true;
   const visit=crypto.randomUUID();
   let opened=false,visible=false,pending=Promise.resolve(),timer=null;
   const send=action=>{
     pending=pending.then(async()=>{
       const {data,error}=await window.sb.rpc('gc_record_usage_visit',{p_kind:kind,p_token:token,p_visit:visit,p_action:action});
       return !error&&data===true;
     }).catch(()=>false);
     return pending;
   };
   const show=()=>{
     if(document.hidden||visible)return;
     visible=true;
     pending=pending.then(async()=>{
       try{
         const {data,error}=await window.sb.rpc('gc_record_usage_visit',{p_kind:kind,p_token:token,p_visit:visit,p_action:opened?'resume':'open'});
         if(!error&&data===true)opened=true;
       }catch(_){}
     });
     timer=setInterval(()=>{
       if(!visible||document.hidden)return;
       // Avoid enqueuing a backlog if the network is stalled.
       if(timerBusy)return;
       timerBusy=true;send(opened?'beat':'open').then(ok=>{if(ok)opened=true;}).finally(()=>{timerBusy=false;});
     },30000);
   };
   let timerBusy=false;
   const hide=()=>{
     if(!visible)return;
     visible=false;clearInterval(timer);timer=null;
     // Best-effort; the preceding heartbeat remains useful if closing loses connectivity.
     pending=pending.then(async()=>{if(opened){try{await window.sb.rpc('gc_record_usage_visit',{p_kind:kind,p_token:token,p_visit:visit,p_action:'pause'});}catch(_){}}});
   };
   document.addEventListener('visibilitychange',()=>document.hidden?hide():show());
   window.addEventListener('pagehide',hide);
   window.addEventListener('pageshow',show);
   show();
 };
})();
