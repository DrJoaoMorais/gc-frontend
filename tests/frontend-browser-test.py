"""Run real pinned frontend in Chromium with fully simulated local Supabase SDK.
No external requests, no live MFA, no real records. Usage: python3 ... preview-path.
"""
from pathlib import Path
import json,re,sys,threading,functools
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
ROOT=Path(sys.argv[1]).resolve()
FIXTURE=Path(__file__).with_name('frontend-browser-fixture.js').read_text()
class Handler(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
 def do_GET(self):
  if self.path.split('?')[0]=='/app.html':
   html=(ROOT/'app.html').read_text()
   html=re.sub(r'<script\s+src="https?://[^>]+></script>','',html)
   html=re.sub(r'<link[^>]+href="https?://[^>]+>','',html)
   html=re.sub(r'window.SUPABASE_URL\s*=\s*"[^"]+";', 'window.SUPABASE_URL = "http://127.0.0.1:1";',html)
   html=re.sub(r'window.SUPABASE_ANON_KEY\s*=\s*"[^"]+";', 'window.SUPABASE_ANON_KEY = "fixture-only";',html)
   data=html.encode()
   self.send_response(200);self.send_header('Content-type','text/html');self.end_headers();self.wfile.write(data);return
  return super().do_GET()
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}'
results=[]
with sync_playwright() as pw:
 browser=pw.chromium.launch(**({'executable_path':'/usr/bin/chromium'} if Path('/usr/lib/chromium/chromium').is_file() else {}), args=['--no-sandbox','--disable-dev-shm-usage'])
 def run(name,cfg,callback,engine=None,device=None):
  ctx=(engine or browser).new_context(service_workers='block',**(device or {'viewport':{'width':1400,'height':1000}}))
  blocked=[];errors=[];failed=[]
  def route(r):
   if r.request.url.startswith(url+'/'):r.continue_()
   else:blocked.append(r.request.url.split('?')[0]);r.abort()
  ctx.route('**/*',route)
  ctx.add_init_script('window.__fixtureConfig='+json.dumps(cfg)+';'+FIXTURE)
  page=ctx.new_page()
  page.on('pageerror',lambda e: errors.append(str(e)))
  page.on('response', lambda r: failed.append(r.url.split('?')[0].removeprefix(url)) if r.status>=400 else None)
  try:
   page.goto(url+'/app.html',wait_until='domcontentloaded')
   callback(page)
   assert not errors, errors
   results.append({'scenario':name,'passed':True,'blocked_external_count':len(blocked),'missing_local_assets':sorted(set(failed))})
   print('PASS',name,flush=True)
  except Exception as e:
   print('FAIL',name,str(e)[:800], 'errors:',errors[:3],'404:',sorted(set(failed))[:15],flush=True)
   print('state',page.evaluate('({role:window.G?.role, view:window.G?.currentView, clinics:window.G?.clinics?.length, body:document.body.innerText.slice(0,350)})'),flush=True)
   results.append({'scenario':name,'passed':False,'error':str(e)[:800],'pageerrors':errors[:3]})
  finally:ctx.close()
 def ready(p,role,count,management,global_):
  p.wait_for_function('window.G?.clinics?.length === '+str(count)+' && document.querySelector("#hdrRole")?.textContent.includes('+json.dumps(role)+')')
  assert p.locator('[data-nav="management"]').count()>0 if management else p.locator('[data-nav="management"]').count()==0
  assert p.evaluate('window.G.globalAdminCapability.allowed')==global_
  p.wait_for_function('window.__fixtureQueries.some(q=>q.table==="appointments")')
 def own(p):return p.evaluate('window.__fixtureQueries.filter(q=>q.table==="appointments" && q.ops.some(o=>o[0]==="gte")).some(q=>q.ops.some(o=>o[0]==="or"&&String(o[1]).includes("provider_id.eq.")))')
 def global_case(p):
  ready(p,'Médico',2,True,True)
  assert p.evaluate('window.__GC_IS_SUPERADMIN__') is False
  assert own(p)
  btn=p.locator('#awAllProviders');assert btn.get_attribute('aria-pressed')=='false'
  p.evaluate('window.__fixtureQueries.length=0');btn.click()
  p.wait_for_function('window.__fixtureQueries.some(q=>q.table==="appointments"&&q.ops.some(o=>o[0]==="gte")&&!q.ops.some(o=>o[0]==="or"&&String(o[1]).includes("provider_id.eq.")))')
  assert btn.get_attribute('aria-pressed')=='true'
  assert p.locator('#awFinance').count()==1
  # Return to own and test a global-managed provider in a second clinic.
  btn.click();p.wait_for_function('window.G.globalAgendaViewAll === false')
  # The existing GC deliberately refuses a new appointment until one clinic is selected.
  p.locator('#awClinicPicker summary').click()
  p.locator('#awClinicPicker input[data-clinic="10000000-0000-4000-8000-000000000002"]').click()
  p.wait_for_function('document.querySelector("#selClinic")?.value==="10000000-0000-4000-8000-000000000002"')
  p.locator('#btnNewAppt').click()
  assert p.locator('#mClinic').input_value()=='10000000-0000-4000-8000-000000000002'
  p.wait_for_function('document.querySelector("#mProvider")?.options.length===2 && !document.querySelector("#mProvider").disabled')
  assert p.locator('#mProvider').input_value()==''
  assert p.locator('#mProvider option').evaluate_all('(opts)=>opts.map(o=>o.value)')==['','20000000-0000-4000-8000-000000000002']
  p.locator('#mProvider').select_option('20000000-0000-4000-8000-000000000002')
  assert p.locator('#mProvider').input_value()=='20000000-0000-4000-8000-000000000002'
  # Revocation in a separate scenario: no appointment submitted.
 def revoked(p):
  ready(p,'Médico',2,True,True)
  p.locator('#awAllProviders').click()
  p.evaluate('window.__fixtureGlobalAllowed=false;window.__fixtureAuthCallback("TOKEN_REFRESHED",window.__fixtureSession)')
  p.wait_for_function('window.G?.clinics?.length===1 && window.G.globalAdminCapability.allowed===false && !document.querySelector("[data-nav=management]")')
  assert p.locator('#awAllProviders').count()==0
  assert 'Médico' in p.locator('#hdrRole').inner_text()
  assert p.evaluate('window.G.globalAgendaViewAll') is False
 def transport_failure_draft(p):
  ready(p,'Médico',2,True,True)
  p.locator('#awClinicPicker summary').click()
  p.locator('#awClinicPicker input[data-clinic="10000000-0000-4000-8000-000000000001"]').click()
  p.wait_for_function('document.querySelector("#selClinic")?.value==="10000000-0000-4000-8000-000000000001"')
  p.locator('#btnNewAppt').click()
  p.locator('#mNotes').fill('Rascunho clínico fictício não gravado')
  p.evaluate('window.__fixtureRpcFailure=true;window.__fixtureAuthCallback("TOKEN_REFRESHED",window.__fixtureSession)')
  p.wait_for_function('window.G.globalAdminCapability.verified===false && window.G.globalAdminCapability.allowed===false')
  assert p.locator('#mNotes').input_value()=='Rascunho clínico fictício não gravado'
  p.evaluate('window.__fixtureRpcFailure=false;window.__fixtureAuthCallback("TOKEN_REFRESHED",window.__fixtureSession)')
  p.wait_for_function('window.G.globalAdminCapability.verified===true && window.G.globalAdminCapability.allowed===true')
  assert p.locator('#mNotes').input_value()=='Rascunho clínico fictício não gravado'
 def ordinary(p):
  ready(p,'Médico',1,False,False);assert p.locator('#awAllProviders').count()==0;assert own(p)
 def legacy(p):
  ready(p,'SUPERADMINISTRADOR',2,True,False);assert p.evaluate('window.__GC_IS_SUPERADMIN__') is True
 def admin(p):
  ready(p,'Administrador',1,True,False);assert p.locator('#awAllProviders').count()==0
 def repeated_booking_close(p):
  ready(p,'Médico',2,True,True)
  p.locator('#awClinicPicker summary').click()
  p.locator('#awClinicPicker input[data-clinic="10000000-0000-4000-8000-000000000002"]').click()
  p.wait_for_function('document.querySelector("#selClinic")?.value==="10000000-0000-4000-8000-000000000002"')
  p.evaluate('''() => {window.__closeEvents=[];window.__declineTrace=[];for(const type of ['pointerdown','mousedown','mouseup','click'])document.addEventListener(type,e=>{const b=document.querySelector('#btnFtNao');if(!b)return;const r=b.getBoundingClientRect();const target=e.target.closest('button')||e.target;window.__declineTrace.push({type,target:target.id||target.tagName,x:e.clientX,y:e.clientY,bounds:[r.x,r.y,r.width,r.height],notice:document.querySelector('#mAvisoTurno')?.style.display,results:document.querySelector('#mPatientResults')?.style.display})},true);document.addEventListener('click',e=>{if(e.target.closest('#btnFtNao'))window.__closeEvents.push('decline')},true)}''')
  for i in range(24):
   p.evaluate('''() => window.__gc_openApptModal({mode:"new",row:null,prefillPatientId:"30000000-0000-4000-8000-000000000001",prefillPatientName:"Paciente fictício B",prefillClinicId:"10000000-0000-4000-8000-000000000002"})''')
   p.wait_for_function('document.querySelector("#mProvider")?.options.length===2 && !document.querySelector("#mProvider").disabled')
   p.locator('#mProvider').select_option('20000000-0000-4000-8000-000000000002')
   p.locator('.gm-procedure[data-value="Consulta"]').click()
   p.locator('#gmTime').fill('10:00')
   p.locator('#mNotes').fill('Synthetic cycle '+str(i))
   p.locator('#btnSave').click()
   p.locator('#btnFtNao').wait_for()
   p.evaluate('window.__declineTrace.length=0')
   p.locator('#btnFtNao').click()
   try:
    p.locator('#modalOverlay').wait_for(state='detached',timeout=3000)
   except Exception:
    print('MODAL_DIAGNOSTIC '+json.dumps({'cycle':i,'trace':p.evaluate('window.__declineTrace'),'state':p.evaluate('()=>({decline:!!document.querySelector("#btnFtNao"),roots:document.querySelectorAll("#modalRoot").length,inserted:window.__fixtureAppointments.length})')}),flush=True)
    raise
   assert p.evaluate('window.__fixtureAppointments.length')==i+1
   assert p.evaluate('window.__closeEvents.length')==i+1
  assert p.evaluate('window.__fixtureAppointments.every(x=>x.provider_id==="20000000-0000-4000-8000-000000000002")')
  print('PASS 24 repeated synthetic appointment saves and FT declines, no duplicate inserts',flush=True)
 def mobile_case(p):
  ready(p,'Médico',2,True,True)
  assert p.evaluate('window.innerWidth<=430')
  assert p.locator('#awAllProviders').get_attribute('aria-pressed')=='false'
  p.evaluate('window.__fixtureGlobalAllowed=false;window.__fixtureAuthCallback("TOKEN_REFRESHED",window.__fixtureSession)')
  p.wait_for_function('window.G?.clinics?.length===1 && window.G.globalAdminCapability.allowed===false && !document.querySelector("[data-nav=management]")')
  assert 'Médico' in p.locator('#hdrRole').inner_text()
  assert p.locator('#awAllProviders').count()==0
 def mfa(p):
  p.locator('#inpMFACode').wait_for()
  assert not p.evaluate('window.__fixtureRpc.some(x=>x.name==="gc_my_global_admin")')
  p.locator('#inpMFACode').fill('654321');p.locator('#btnMFAVerify').click()
  p.get_by_text('Código fictício incorreto',exact=False).wait_for()
  assert not p.evaluate('window.__fixtureRpc.some(x=>x.name==="gc_my_global_admin")')
  p.locator('#inpMFACode').fill('123456');p.locator('#btnMFAVerify').click()
  ready(p,'Médico',2,True,True)
 run('global médico, scope agenda and provider',{'role':'medico','global':True},global_case)
 run('global revocation',{'role':'medico','global':True},revoked)
 run('temporary network failure preserves clinical draft',{'role':'medico','global':True},transport_failure_draft)
 run('ordinary doctor',{'role':'medico'},ordinary)
 run('RPC failure fallback',{'role':'medico','global':True,'rpcFailure':True},ordinary)
 run('legacy superadmin',{'role':'super_admin'},legacy)
 run('local administrator',{'role':'admin'},admin)
 run('MFA simulated gating',{'role':'medico','global':True,'aal':'aal1'},mfa)
 run('repeated appointment modal closure',{'role':'medico','global':True,'booking':True},repeated_booking_close)
 browser.close()
 if '--webkit' in sys.argv:
  webkit=pw.webkit.launch()
  run('WebKit iPhone emulation role and revocation',{'role':'medico','global':True},mobile_case,engine=webkit,device=pw.devices['iPhone 13'])
  webkit.close()
server.shutdown()
print(json.dumps(results,ensure_ascii=False))
if any(not r["passed"] for r in results): sys.exit(1)
