const {chromium}=require('/Users/joaomorais/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const dir=path.join(__dirname,'..');
(async()=>{const browser=await chromium.launch({channel:'chrome',headless:true});try{
 const page=await browser.newPage({viewport:{width:1280,height:1050}}),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.clock.install({time:new Date('2026-11-13T12:00:00Z')});
 await page.addInitScript(()=>{window.opened=[];window.open=(url)=>{opened.push(url);return {}};window.sb={rpc:async(name,args)=>({data:name==='set_patient_portal_access'?{access_expires_at:args.p_expires_at,access_modules:{...portal.access_modules,...args.p_modules}}:true}),from:()=>({select(){return this},eq(){return this},single:async()=>({data:{phone:'+351 910 000 000',email:'teste@example.invalid'}})})};});
 await page.route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname!=='access.test')return r.abort();try{let source=fs.readFileSync(path.join(dir,u.pathname),'utf8');if(u.pathname.endsWith('acompanhamento-clinico.html'))source=source.replace('if(!isLocalPreview)load().then','if(false)load().then');return r.fulfill({contentType:u.pathname.endsWith('.html')?'text/html':u.pathname.endsWith('.css')?'text/css':'text/javascript',body:source});}catch(_){return r.fulfill({status:404,body:''})}});
 await page.goto('https://access.test/modules/acompanhamento-clinico.html?patientId=fake-patient&clinicId=fake-clinic');await page.waitForSelector('#asModules',{state:'attached'});
 await page.evaluate(()=>{token='fake-token';portal={id:'fake',token,access_expires_at:'2026-11-30T23:59:59Z',access_modules:{},device_bound_at:'2026-11-13T09:00:00Z',last_opened_at:'2026-11-13T09:42:00Z'};patientName='Maria fictícia';document.getElementById('patientName').textContent=patientName;accessTerminated=false;diaryActive=true;diaryCalendarPeriod={start:'2026-11-13',end:'2026-11-27'};medications=[{id:'med',nome:'Medicação fictícia',enabled:true,data_inicio:'2026-11-13',data_fim:'2026-12-15'}];questionHistory=[{id:'q',token:'fake-question',status:'pending_rgpd',expires_at:'2026-11-20T23:59:59Z'}];exercisePlan={data:{endDate:'2026-11-30',sessions:[{date:'2026-11-30',notes:'Origem: Ombro'},{date:'2026-11-28',notes:'',title:'Fortalecimento'}]}};exerciseActive=true;initCareCalendar=async()=>{};careExercise={hasUnsavedChanges:()=>false,hasActiveEditor:()=>false,open:()=>{},closePathology:()=>{}};refreshAccessSummary();});
 assert.equal(await page.locator('.care-module-summary > .access-card').count(),6);assert.equal(await page.locator('.care-module-summary > .access-card').last().getAttribute('id'),'asShareCard');assert.equal(await page.locator('.as-navigation-row > #careShareToggle').count(),1);assert.equal(await page.locator('.top #careShareToggle').count(),0);await page.locator('#asOpenFromSummary').click();assert.equal(await page.locator('.as-module').count(),5);assert.match(await page.locator('#asConflicts').innerText(),/Medicação/);
 for(const key of ['pathology','activity','diary','med','question']){await page.locator(`.as-module-open[data-as-open="${key}"]`).click();assert.equal(await page.evaluate(()=>careArea),key);await page.locator('#asBackToShare').click();assert.equal(await page.locator('#patientLinkPanel').isVisible(),true);}
 await page.evaluate(()=>{window.testSessions=exercisePlan.data.sessions;exercisePlan.data.sessions=testSessions.filter(s=>!s.notes.startsWith('Origem:'));refreshAccessSummary()});
 assert.equal(await page.locator('[data-as-include="pathology"]').count(),0);
 await page.locator('[data-as-setup][data-as-open="pathology"]').click();
 assert.equal(await page.evaluate(()=>careArea),'pathology');
 await page.locator('#asBackToShare').click();
 assert.equal(await page.locator('#rotateLink').isVisible(),false);
 await page.evaluate(()=>{exercisePlan.data.sessions=testSessions;refreshAccessSummary()});
 await page.locator('#asPhone').fill('+351 910 000 000');await page.locator('#asWhatsApp').click();const opened=await page.evaluate(()=>opened);assert.equal(opened.length,1);assert.equal(new URL(opened[0]).pathname,'/351910000000');assert.match(new URL(opened[0]).searchParams.get('text'),/fake-token/);assert.match(await page.locator('#asSendStatus').innerText(),/Mensagem preparada/);
 await page.evaluate(()=>{const root=document.getElementById('gcwoPrescricaoRoot');root.innerHTML='<button id="gcwoPatAvancar">Guardar plano</button>';});
 await page.locator('[data-care-area="pathology"]').click();
 assert.equal(await page.locator('#asQuickShare').isVisible(),false);
 await page.evaluate(()=>document.getElementById('gcwoPrescricaoRoot').dispatchEvent(new CustomEvent('gc-phase-rendered',{detail:{saved:true}})));
 await page.locator('#asQuickWhatsApp').click();
 assert.equal(new URL((await page.evaluate(()=>opened)).at(-1)).searchParams.get('text'),await page.evaluate(()=>portalLink()));
 assert.equal(await page.locator('#resetDevice').innerText(),'Trocar dispositivo');
 await page.locator('#asBackToShare').click();
 await page.locator('#asMessage').fill('Texto sem ligação');await page.locator('#asWhatsApp').click();assert.equal(await page.evaluate(()=>opened.length),2);await page.locator('#asResetMessage').click();
 await page.locator('#accessExpiry').fill('2026-12-20');assert.equal(await page.locator('#asWhatsApp').isDisabled(),true);await page.locator('#saveAccessExpiry').click();assert.match(await page.locator('#asEnd').innerText(),/20\/12\/2026/);assert.equal(await page.locator('#asWhatsApp').isEnabled(),true);
 await page.locator('[data-as-include="med"]').uncheck();assert.doesNotMatch(await page.locator('#asSendSummary').innerText(),/Medicação/);
 await page.evaluate(()=>{dirty=true});await page.locator('[data-as-open="med"]').click();assert.equal(await page.evaluate(()=>careArea),'summary');await page.evaluate(()=>{dirty=false});
 const dates=await page.evaluate(()=>({summer:__gc_accessSharingTest.dateEnd('2026-07-15'),winter:__gc_accessSharingTest.dateEnd('2026-11-30'),valid:__gc_accessSharingTest.phoneNumber('00351 910 000 000'),invalid:__gc_accessSharingTest.phoneNumber('numero errado')}));assert.equal(dates.summer,'2026-07-15T22:59:59.999Z');assert.equal(dates.winter,'2026-11-30T23:59:59.999Z');assert.equal(dates.valid,'351910000000');assert.equal(dates.invalid,null);
 for(const width of [1280,768,390,320]){await page.setViewportSize({width,height:1000});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'overflow '+width);if(width===1280||width===390)await page.screenshot({path:'/tmp/access-sharing-'+width+'.png',fullPage:false});}
 assert.deepEqual(errors,[]);console.log('Acesso/partilha: navegação 5 áreas, regresso, rascunhos, prazos, inclusão, contactos, WhatsApp e 4 larguras OK');
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});
