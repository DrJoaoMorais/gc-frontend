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
   if u.startswith(local+'/') or u.startswith(DEV+'/'):r.continue_()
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
