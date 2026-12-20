"""Actual GC browser + development Supabase only. All identities and records synthetic.
No passwords, access tokens, OTP seeds, signed URLs or browser diagnostics are logged.
An operator seeds and revokes the exact disposable account while the test waits.
"""
import traceback
import base64, hashlib, hmac, json, os, re, secrets, struct, sys, threading, time, urllib.error, urllib.request, functools
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
ROOT=Path(sys.argv[1]).resolve()
CFG=json.loads(Path(__file__).with_name('dev-public-config.json').read_text())
DEV=CFG['url']; KEY=CFG['publishable_key']
assert DEV=='https://mkorrluxdmvpyxurrcyj.supabase.co' and KEY.startswith('sb_publishable_')
RUN=os.environ['GITHUB_RUN_ID']; ATTEMPT=os.environ['GITHUB_RUN_ATTEMPT']
assert RUN.isdecimal() and ATTEMPT.isdecimal()
EMAIL=f'gc-e2e-{RUN}-{ATTEMPT}@example.invalid'
PASSWORD=secrets.token_urlsafe(36)+'aA1!'
PATIENT='ae933333-3333-4333-8333-333333333332'
CLINIC_A='ae922222-2222-4222-8222-222222222221'
CLINIC_B='ae922222-2222-4222-8222-222222222222'
PROVIDER_B='ae944444-4444-4444-8444-444444444444'
ENTITY_B='ae955555-5555-4555-8555-555555555555'
NEW_NAME='GC UI Synthetic New Patient'
PROC='Primeira Consulta'
phase='preflight'
def api(path,body=None,token=None):
 headers={'apikey':KEY,'Content-Type':'application/json'}
 if token: headers['Authorization']='Bearer '+token
 req=urllib.request.Request(DEV+path, data=None if body is None else json.dumps(body).encode(),headers=headers)
 with urllib.request.urlopen(req,timeout=12) as res:return json.loads(res.read())
def code(secret):
 k=base64.b32decode(secret.upper()+'='*((-len(secret))%8));digest=hmac.new(k,struct.pack('>Q',int(time.time())//30),hashlib.sha1).digest();i=digest[-1]&15
 return f'{(int.from_bytes(digest[i:i+4],"big")&0x7fffffff)%1000000:06d}'
class Handler(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
 def end_headers(self):
  self.send_header('Cache-Control','no-store');super().end_headers()
 def do_GET(self):
  path=urlsplit(self.path).path
  if path=='/gc-test-sdk.js':
   self.send_response(200);self.send_header('Content-type','text/javascript');self.end_headers();self.wfile.write(sdk_bytes);return
  if path in ('/','/index.html','/app.html','/login.js'):
   name='index.html' if path=='/' else path[1:]
   src=(ROOT/name).read_text()
   if name=='app.html':
    src,n1=re.subn(r'window\.SUPABASE_URL\s*=\s*"[^"]+";', 'window.SUPABASE_URL = '+json.dumps(DEV)+';',src)
    src,n2=re.subn(r'window\.SUPABASE_ANON_KEY\s*=\s*"[^"]+";', 'window.SUPABASE_ANON_KEY = '+json.dumps(KEY)+';',src)
    assert n1==n2==1
   elif name=='login.js':
    src,n1=re.subn(r'const SUPABASE_URL\s*=\s*"[^"]+";', 'const SUPABASE_URL = '+json.dumps(DEV)+';',src)
    src,n2=re.subn(r'const SUPABASE_KEY\s*=\s*"[^"]+";', 'const SUPABASE_KEY = '+json.dumps(KEY)+';',src)
    assert n1==n2==1
   if name in ('index.html','app.html'):
    src,n=re.subn(r'https://(?:cdn\.jsdelivr\.net/npm|unpkg\.com)/@supabase/supabase-js@2', '/gc-test-sdk.js',src)
    assert n==1
   data=src.encode();self.send_response(200);self.send_header('Content-type','text/javascript' if name.endswith('.js') else 'text/html');self.end_headers();self.wfile.write(data);return
  # Only normal frontend resources. No unrelated HTML pages or private files.
  if path.startswith(('/modules/','/assets/','/icons/')) or path in ('/main.js','/manifest.webmanifest','/favicon.ico','/favicon.svg','/logo.png'):
   return super().do_GET()
  self.send_error(404)
server=None
sdk_bytes=None
page=None
network=[]
try:
 settings=api('/auth/v1/settings')
 assert settings['mailer_autoconfirm'] is True and settings['disable_signup'] is False
 phase='download official browser SDK'
 # Use the same official v2 UMD bundle as index.html and app.html, but serve it
 # locally for CI so CDN redirects/CORS cannot interfere with the test.
 with urllib.request.urlopen('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js',timeout=30) as resp:
  sdk_bytes=resp.read()
 assert len(sdk_bytes)>100000
 phase='signup synthetic account'
 created=api('/auth/v1/signup',{'email':EMAIL,'password':PASSWORD,'data':{'nome_completo':'GC Browser Synthetic'}})
 token=created['access_token'];assert created['user']['email']==EMAIL and created['user'].get('email_confirmed_at')
 print('WAITING_FOR_SYNTHETIC_CLINIC_SEED',flush=True)
 phase='wait for operator synthetic seed'
 until=time.monotonic()+240
 while time.monotonic()<until:
  if len(api('/rest/v1/clinics?select=id',token=token))==1:break
  time.sleep(2)
 else:raise RuntimeError('fixture seed timed out')
 server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start()
 local=f'http://127.0.0.1:{server.server_port}'
 with sync_playwright() as pw:
  browser=pw.chromium.launch(args=['--no-sandbox','--disable-dev-shm-usage'])
  ctx=browser.new_context(service_workers='block',viewport={'width':1400,'height':1000})
  blocked=[]
  def route(r):
   u=r.request.url
   # Only the temporary local frontend, dev API, and official SDK CDN paths
   # already used by the audited GC. No production service or third parties.
   sdk=(u.startswith('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@') or u.startswith('https://unpkg.com/@supabase/supabase-js@')) and r.request.resource_type=='script'
   # Never allow Edge Functions, external messaging, or other destinations.
   if u.startswith(local+'/') or any(u.startswith(DEV+x) for x in ('/auth/v1/','/rest/v1/','/storage/v1/','/realtime/v1/')):r.continue_()
   else:blocked.append(urlsplit(u).netloc);r.abort()
  ctx.route('**/*',route)
  page=ctx.new_page()
  page.set_default_timeout(20000)
  def record(resp):
   u=urlsplit(resp.url)
   if resp.url.startswith(DEV+'/'):
    # Do not log paths that contain user/factor identifiers or any query.
    s=u.path.split('/')
    label='/'.join(s[:4]) if len(s)>3 and s[1] in ('auth','rest') else '/other'
    if label.startswith('/auth/v1/factors'):label='/auth/v1/factors'
    network.append((label,resp.status))
   elif resp.url.startswith(local+'/') and u.path in ('/index.html','/app.html','/login.js','/gc-test-sdk.js','/main.js'):
    network.append((u.path,resp.status))
  page.on('response',record)
  phase='real browser login page'
  page.goto(local+'/index.html',wait_until='domcontentloaded')
  phase='real browser SDK ready'
  page.wait_for_function('typeof window.supabase?.createClient==="function"')
  phase='real browser credentials'
  page.locator('#email').fill(EMAIL);page.locator('#password').fill(PASSWORD);page.locator('#btnLogin').click(no_wait_after=True)
  phase='real browser navigation'
  # Existing login.js calls location.replace from the Auth event AND after
  # signInWithPassword; a first navigation can be cancelled by the second.
  # Wait for the actual MFA control rather than an intermediate load event.
  phase='real browser TOTP enrollment'
  page.locator('#inpMFACode').wait_for(timeout=45000)
  assert urlsplit(page.url).path=='/app.html'
  assert page.locator('[data-nav="management"]').count()==0
  secret=page.locator('b').filter(has_text=re.compile(r'^Secret:$')).locator('..').locator('span').inner_text()
  if int(time.time())%30>26:time.sleep(5)
  page.locator('#inpMFACode').fill(code(secret));page.locator('#btnMFAVerify').click()
  phase='real UI after MFA'
  page.wait_for_function('window.G?.globalAdminCapability?.allowed===true && window.G?.clinics?.length===2 && document.querySelector("#hdrRole")?.textContent.includes("Médico")',timeout=45000)
  assert page.locator('[data-nav="management"]').count()>0
  assert page.locator('#awAllProviders').get_attribute('aria-pressed')=='false'
  assert page.evaluate('window.G.role==="medico" && window.__GC_IS_SUPERADMIN__===false')
  assert page.evaluate('async()=> (await window.sb.auth.mfa.getAuthenticatorAssuranceLevel()).data.currentLevel')=='aal2'
  print('PASS real browser login, enrollment, AAL2, medical label and two-clinic scope',flush=True)
  # The clinical journey is reproducible with --clinical. Keep the
  # session-revocation test independent of the appointment modal timing.
  if '--clinical' in sys.argv:
   # End-to-end clinical + billing flows. No email, SMS, FT link, receipt or payment sent.
   phase='select other clinic in Agenda'
   page.locator('#awClinicPicker summary').click()
   page.locator('#awClinicPicker input[data-clinic="'+CLINIC_B+'"]').click()
   page.wait_for_function('document.querySelector("#selClinic")?.value==='+json.dumps(CLINIC_B))
   phase='new patient via actual UI'
   page.locator('#btnNewPatientMain').click()
   page.locator('#npFullName').fill(NEW_NAME)
   page.locator('#npDob').fill('1990-01-01')
   page.locator('#npNotes').fill('GC synthetic UI test only')
   page.locator('#npCreate').click()
   page.locator('#mPatientId').wait_for(state='attached',timeout=30000)
   new_pid=page.locator('#mPatientId').input_value()
   assert re.fullmatch(r'[0-9a-f-]{36}',new_pid) and new_pid!=PATIENT
   assert page.locator('#mClinic').input_value()==CLINIC_B
   assert page.evaluate('async ([id,n,c])=>{let p=await sb.from("patients").select("id,full_name").eq("id",id).single();let m=await sb.from("patient_clinic").select("clinic_id,is_active").eq("patient_id",id).eq("clinic_id",c).single();return !p.error&&!m.error&&p.data.full_name===n&&m.data.is_active===true}',[new_pid,NEW_NAME,CLINIC_B])
   print('PASS new patient via real UI and cross-clinic membership',flush=True)
   phase='create real appointment with validated provider'
   page.wait_for_function('document.querySelector("#mProvider")?.options.length===2 && !document.querySelector("#mProvider").disabled')
   assert page.locator('#mProvider').input_value()==''
   page.locator('#mProvider').select_option(PROVIDER_B)
   page.locator('.gm-procedure[data-value="'+PROC+'"]').click()
   # Default selected day of the runner; no future date and no real contacts.
   test_day=page.locator('#gmDate').input_value()
   assert re.fullmatch(r'\d{4}-\d{2}-\d{2}',test_day)
   page.locator('#gmTime').fill('10:00')
   page.locator('#mNotes').fill('GC synthetic appointment')
   page.locator('#btnSave').click()
   page.locator('#btnFtNao').wait_for(timeout=30000)
   phase='decline optional FT link and close appointment'
   # Collect only event categories/DOM booleans, never text or patient data.
   page.evaluate('''() => {window.__gcTestDeclineEvents=[];for(const e of ['pointerdown','mousedown','mouseup','click'])document.addEventListener(e,x=>{if(x.target.closest('#btnFtNao'))window.__gcTestDeclineEvents.push(e)},true)}''')
   page.locator('#btnFtNao').click()
   try:
    page.locator('#modalOverlay').wait_for(state='detached',timeout=15000)
   except BaseException:
    print('MODAL_DIAGNOSTIC '+json.dumps(page.evaluate('''()=>({events:window.__gcTestDeclineEvents,modal:!!document.querySelector('#modalOverlay'),declinePresent:!!document.querySelector('#btnFtNao'),savePresent:!!document.querySelector('#btnSave'),modalRootCount:document.querySelectorAll('#modalRoot').length})''')),flush=True)
    raise
   assert page.evaluate('window.__gcTestDeclineEvents.includes("click")')
   print('PASS optional FT decline closed actual modal',flush=True)
   phase='verify saved appointment'
   # Validate actual persisted booking before looking at the UI.
   appt=page.evaluate('async ([p,c])=>{let r=await sb.from("appointments").select("id,provider_id,status,notes").eq("patient_id",p).eq("clinic_id",c).single();return r.error?null:r.data;}',[new_pid,CLINIC_B])
   assert appt and appt['provider_id']==PROVIDER_B and appt['status']=='scheduled' and appt['notes']=='GC synthetic appointment'
   aid=appt['id'];assert re.fullmatch(r'[0-9a-f-]{36}',aid)
   print('PASS actual appointment created with real B-clinic provider',flush=True)
   # Own-only agenda must not display this other provider's booking.
   phase='agenda personal and all providers'
   row=page.locator('li[data-appt-id="'+aid+'"]')
   assert row.count()==0
   page.locator('#awAllProviders').click()
   row.wait_for(timeout=30000)
   phase='edit real appointment'
   row.locator('[data-aw-edit]').click()
   page.locator('#mNotes').fill('GC synthetic appointment edited')
   # The existing edit dialog uses a datetime-local field; new-booking layout differs.
   edit_start=page.locator('#mStart').input_value()
   assert edit_start[:10]==test_day
   page.locator('#mStart').fill(test_day+'T10:30')
   page.locator('#btnSave').click()
   page.locator('#modalOverlay').wait_for(state='detached',timeout=30000)
   assert page.evaluate('async id=>{let r=await sb.from("appointments").select("notes,start_at,provider_id").eq("id",id).single();return !r.error&&r.data.notes==="GC synthetic appointment edited"&&new Date(r.data.start_at).getMinutes()===30&&r.data.provider_id==='+json.dumps(PROVIDER_B)+'}',aid)
   print('PASS actual appointment edit, time + notes, provider preserved',flush=True)
   phase='complete appointment and reconcile financial record'
   row.wait_for(timeout=30000)
   row.locator('select[data-status-select]').select_option('done')
   page.wait_for_function('async ([id,e])=>{let r=await sb.from("registos_financeiros").select("valor,appt_status,entidade_id").eq("appointment_id",id).single();return !r.error&&r.data.appt_status==="done"&&Number(r.data.valor)===60&&r.data.entidade_id===e;}',arg=[aid,ENTITY_B],timeout=30000,polling=500)
   print('PASS completed real booking creates exact synthetic 60 EUR finance record',flush=True)
   phase='daily finance preview in real UI'
   page.locator('#awFinance > summary').click()
   page.locator('#awFinanceBody .aw-fecho-card').wait_for(timeout=30000)
   card=page.locator('#awFinanceBody .aw-fecho-card')
   assert card.get_by_text('1 ato por enviar',exact=False).count()==1
   assert re.search(r'60[,\.]00',card.inner_text())
   card.locator('[data-day]').click()
   card.locator('[data-draft] [data-save]').wait_for(timeout=30000)
   assert card.locator('[data-draft] [data-save]').is_disabled()
   assert card.locator('[data-draft] [data-confirm]').is_checked() is False
   print('PASS daily finance preview, correct amount, no send confirmed',flush=True)
   page.locator('#awFinance > summary').click()
  # Create second tab sharing the same browser session; narrow viewport is
  # responsive-layout emulation, not an actual iPhone nor service worker.
  phase='same-account second mobile-width tab'
  tab2=ctx.new_page()
  tab2.set_viewport_size({'width':390,'height':844})
  tab2.goto(local+'/app.html',wait_until='domcontentloaded')
  tab2.wait_for_function('window.G?.globalAdminCapability?.allowed===true && window.G?.clinics?.length===2 && document.querySelector("#hdrRole")?.textContent.includes("Médico")',timeout=45000)
  print('PASS second tab at mobile width authenticated with medical role and global scope',flush=True)
  phase='actual cross-clinic patient write via SDK'
  result=page.evaluate("""async pid=>{const r=await window.sb.from('patients').update({full_name:'GC E2E READY FOR REVOCATION'}).eq('id',pid).select('id');return {ok:!r.error,count:r.data?.length||0};}""",PATIENT)
  assert result=={'ok':True,'count':1}
  print('WAITING_FOR_OPERATOR_REVOCATION',flush=True)
  phase='real global revocation during active browser session'
  until=time.monotonic()+180
  while time.monotonic()<until:
   if page.evaluate('async()=>{const r=await window.sb.rpc("gc_my_global_admin");return r.error?null:r.data;}') is False:break
   time.sleep(2)
  else:raise RuntimeError('fixture revocation timed out')
  page.evaluate('async()=>{await window.sb.auth.refreshSession();}')
  page.wait_for_function('window.G?.globalAdminCapability?.allowed===false && window.G?.clinics?.length===1 && !document.querySelector("[data-nav=management]")',timeout=40000)
  assert 'Médico' in page.locator('#hdrRole').inner_text()
  assert page.locator('#awAllProviders').count()==0
  assert page.evaluate('async()=>{const r=await window.sb.from("patients").select("id");return !r.error&&r.data.length===1;}')
  print('PASS real privilege revocation, medical session and own-patient access retained',flush=True)
  phase='second tab after confirmed revocation'
  tab2.evaluate('async()=>{await window.sb.auth.refreshSession();}')
  tab2.wait_for_function('window.G?.globalAdminCapability?.allowed===false && window.G?.clinics?.length===1 && !document.querySelector("[data-nav=management]")',timeout=40000)
  assert tab2.evaluate('window.G.role==="medico"')
  tab2.close()
  print('PASS second mobile-width tab revalidated revoked global scope',flush=True)
  phase='real UI logout'
  page.locator('#btnLogout').click()
  page.wait_for_url('**/index.html',timeout=30000)
  page.locator('#btnLogin').wait_for()
  print('PASS real browser logout',flush=True)
  ctx.close();browser.close()
 print('PASS browser end-to-end connected only to isolated development Supabase',flush=True)
except BaseException as e:
 msg=str(e)
 reasons=[tag for tag in ('ERR_ABORTED','ERR_CONNECTION_REFUSED','ERR_EMPTY_RESPONSE','ERR_CERT','Timeout','Target page','interrupted by another navigation','strict mode violation','not visible','not enabled','Execution context was destroyed','Connection closed') if tag.lower() in msg.lower()]
 # Only whitelisted categories, never the raw exception nor arbitrary page text.
 print('FAIL sanitized phase='+phase+' type='+type(e).__name__+' reasons='+str(reasons)+' lines='+str([f.lineno for f in traceback.extract_tb(e.__traceback__) if f.filename.endswith('frontend-live-dev-e2e.py')])+' status='+str(network[-35:]),flush=True)
 sys.exit(1)
finally:
 if server:server.shutdown()
