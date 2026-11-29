// Production-build integration, existing isolated PostgreSQL only. No traces or secret output.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),assert=require('node:assert/strict');
const {chromium}=require('../frontend/node_modules/playwright');
const root=path.resolve(__dirname,'..'),baseURL='http://localhost:5179',out=path.join(root,'docs/evidence/pwa-v1');fs.mkdirSync(out,{recursive:true});
const config=JSON.parse(fs.readFileSync(path.join(root,'.local/auth-v22/runtime.json'),'utf8'));
assert.match(config.browser,/Database=alinea02d_browser_[a-z0-9]+;/);
const swPath=path.join(root,'frontend/dist/sw.js'),originalWorker=fs.readFileSync(swPath,'utf8');
const checks=[];function check(value,name){assert.ok(value,name);checks.push(name);}
async function post(context,route,data){const csrf=await(await context.request.get('/api/auth/csrf')).json();return context.request.post(route,{data,headers:{'X-CSRF-TOKEN':csrf.token,Origin:baseURL}});}
(async()=>{const browser=await chromium.launch();try{
 const context=await browser.newContext({baseURL,viewport:{width:390,height:844},isMobile:true,hasTouch:true});const page=await context.newPage();page.setDefaultTimeout(15000);
 const errors=[];page.on('pageerror',()=>errors.push(true));
 await page.goto('/');await page.getByRole('button',{name:'Entrar con Passkey',exact:true}).waitFor();
 await page.evaluate(async()=>{await navigator.serviceWorker.ready;if(!navigator.serviceWorker.controller)await new Promise(resolve=>navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true}));});
 check(true,'production worker active under same-origin CSP');
 const manifest=await(await context.request.get('/manifest.webmanifest')).json();
 check(manifest.name==='AlineaApp'&&manifest.short_name==='Alinea'&&manifest.lang==='es-PA'&&manifest.display==='standalone','manifest identity, locale and standalone');
 for(const icon of manifest.icons){const r=await context.request.get(icon.src);check(r.ok()&&r.headers()['content-type']==='image/png','manifest icon '+icon.sizes+' '+icon.purpose);}
 const sizes=await page.evaluate(async icons=>{const urls=[...icons.map(i=>i.src),document.querySelector('link[rel=apple-touch-icon]').getAttribute('href')];return Promise.all(urls.map(async src=>{const img=new Image();img.src=src;await img.decode();return [img.naturalWidth,img.naturalHeight]}));},manifest.icons);
 check(JSON.stringify(sizes)===JSON.stringify([[192,192],[512,512],[512,512],[180,180]]),'all installation pixel sizes including Apple Touch');
 check((await page.locator('meta[name=viewport]').getAttribute('content')).includes('viewport-fit=cover'),'iOS edge-to-edge viewport');
 const cacheUrls=()=>page.evaluate(async()=>{const urls=[];for(const name of await caches.keys())for(const key of await(await caches.open(name)).keys())urls.push(key.url);return urls.sort();});
 const baseline=await cacheUrls();check(baseline.length===11&&baseline.every(url=>/\.[a-f0-9]{16}\./.test(url)),'cache contains exactly versioned public build files');
 const suffix=process.env.PWA_FIXTURE_SUFFIX||String(require('node:crypto').randomInt(100000,999999));assert.match(suffix,/^\d{3,6}$/);const phone='+999000000'+suffix;
 const env={...process.env,ASPNETCORE_ENVIRONMENT:'Testing',Database__ConnectionString:config.browser,Database__ApplyMigrationsOnStartup:'false',Auth__OtpKey:config.otpKey,ALINEA_ADMIN_PHONE:phone,ALINEA_ADMIN_EMAIL:'pwa'+suffix+'@example.invalid'};
 for(const command of ['--allow-phone','--associate-email'])check(cp.spawnSync('dotnet',[path.join(root,'backend/Alinea.Api/bin/AuthV22/net10.0/Alinea.Api.dll'),command],{env,stdio:'ignore',windowsHide:true}).status===0,'isolated synthetic identity '+command);
 await page.getByRole('button',{name:'Usar código por correo',exact:true}).click();await page.getByRole('button',{name:'Registrarme',exact:true}).click();await page.locator('#phone').fill(phone);
 const requested=page.waitForResponse(r=>r.url().endsWith('/api/auth/otp/request')&&r.request().method()==='POST');await page.locator('button[type=submit]').click();const payload=await(await requested).json();
 const mail=await context.request.get('/api/development/email/'+payload.challengeId,{headers:{'X-Local-Email-Inbox':config.inboxKey}});check(mail.ok(),'local OTP with active service worker');const message=await mail.json();await page.locator('#code').fill(message.code);message.code='';await page.locator('button[type=submit]').click();await page.locator('#name').fill('Piloto PWA');await page.locator('button[type=submit]').click();
 await page.getByRole('button',{name:'Activar Passkey',exact:true}).click();const cdp=await context.newCDPSession(page);await cdp.send('WebAuthn.enable');await cdp.send('WebAuthn.addVirtualAuthenticator',{options:{protocol:'ctap2',transport:'internal',hasResidentKey:true,hasUserVerification:true,isUserVerified:true,automaticPresenceSimulation:true}});
 await page.getByRole('button',{name:'Añadir Passkey',exact:true}).click();await page.getByText('Passkey lista. Ya puedes usarla para entrar.',{exact:true}).waitFor();await page.getByRole('button',{name:'Cerrar panel',exact:true}).click();await page.getByRole('button',{name:'Ajustes',exact:true}).click();await page.getByRole('button',{name:'Cerrar sesión',exact:true}).click();await page.getByRole('button',{name:'Entrar con Passkey',exact:true}).click();await page.getByRole('button',{name:'Registrar gasto',exact:true}).waitFor();check(true,'OTP registration, Passkey registration and passwordless login with worker');
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Panama'}).format(new Date());
 check((await post(context,'/api/finance/accounts',{name:'Efectivo PWA',kind:'cash',bankId:null,currency:'USD',openingBalance:'100.00',openingDate:today,confirmOpeningChange:false})).ok(),'isolated cash fixture');
 check((await post(context,'/api/finance/categories',{name:'Café PWA',kind:'expense'})).ok(),'isolated category fixture');
 await page.reload();await page.getByRole('button',{name:'Ajustes',exact:true}).click();
 // iOS instruction branch, while preserving actual Chromium service worker execution.
 await page.evaluate(()=>Object.defineProperty(navigator,'userAgent',{configurable:true,value:'iPhone'}));
 await page.getByRole('button',{name:/Instalar AlineaApp/}).click();await page.getByRole('dialog').waitFor();check((await page.getByRole('dialog').innerText()).includes('Safari'),'iPhone installation instructions');
 await page.screenshot({path:path.join(out,'mobile-install.png')});await page.getByRole('button',{name:'Cerrar panel',exact:true}).click();
 await page.getByRole('button',{name:'Inicio',exact:true}).click();await page.getByRole('button',{name:'Registrar gasto',exact:true}).click();await page.getByRole('button',{name:'Café PWA',exact:true}).click();await page.locator('#quick-amount').fill('4.50');
 check(await page.locator('.finance-navigation').count()===0,'quick expense excludes bottom navigation');
 await page.screenshot({path:path.join(out,'mobile-expense.png')});
 for(const [name,width,height]of [['compact',320,740],['landscape',844,390]]){await page.setViewportSize({width,height});await page.waitForTimeout(100);const layout=await page.locator('.quick-save').evaluate(el=>({bottom:el.getBoundingClientRect().bottom,overflow:document.documentElement.scrollWidth>innerWidth}));check(layout.bottom<=height+1&&!layout.overflow,name+' expense save visible without horizontal overflow');await page.screenshot({path:path.join(out,name+'-expense.png')});}
 await page.setViewportSize({width:390,height:480});await page.locator('#quick-amount').focus();
 const g=await page.locator('.quick-movement').evaluate(el=>({height:el.clientHeight,viewport:visualViewport.height,overflow:document.documentElement.scrollWidth>innerWidth}));check(g.height<=g.viewport&&!g.overflow,'reduced visual viewport retains scrollable quick form');await page.screenshot({path:path.join(out,'mobile-reduced-viewport.png')});await page.setViewportSize({width:390,height:844});
 let writes=0;page.on('request',r=>{if(r.method()==='POST'&&r.url().endsWith('/api/finance/transactions'))writes++;});
 await context.setOffline(true);await page.getByText(/Sin conexión\. Puedes conservar/).waitFor();await page.getByRole('button',{name:'Guardar gasto',exact:true}).click();await page.getByRole('alert').waitFor();
 check(await page.locator('#quick-amount').inputValue()==='4.50','offline save preserves draft in memory');check(writes===0,'no transaction sent or queued while offline');await page.screenshot({path:path.join(out,'mobile-offline-draft.png')});
 await context.setOffline(false);await page.waitForTimeout(300);check(writes===0,'reconnection does not submit automatically');
 const saved=page.waitForResponse(r=>r.url().endsWith('/api/finance/transactions')&&r.request().method()==='POST');await page.getByRole('button',{name:'Guardar gasto',exact:true}).click();check((await saved).ok(),'manual expense save after reconnect');await page.getByText('Gasto guardado.',{exact:true}).waitFor();check(writes===1,'one financial write after explicit retry');
 const accounts=await(await context.request.get('/api/finance/accounts')).json();check(accounts.length===1&&accounts[0].currentBalance==='95.50','expense persisted once in isolated PostgreSQL');
 await page.evaluate(async()=>{await fetch('/api/auth/session',{cache:'no-store'});await fetch('/api/auth/csrf',{cache:'no-store'});await fetch('/api/finance/accounts',{cache:'no-store'});await fetch('/health/ready',{cache:'no-store'});});
 check(JSON.stringify(await cacheUrls())===JSON.stringify(baseline),'sessions, OTP, CSRF, finance and health never added to cache');
 await page.getByRole('button',{name:'Registrar gasto',exact:true}).click();await page.getByRole('button',{name:'Café PWA',exact:true}).click();await page.locator('#quick-amount').fill('2.25');
 const variant=originalWorker.replace(/const VERSION = "[^"]+";/,'const VERSION = "integration-update";');fs.writeFileSync(swPath,variant);
 await page.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration();await r.update();});
 for(let i=0;i<50;i++){if(await page.evaluate(async()=>!!(await navigator.serviceWorker.getRegistration()).waiting))break;await page.waitForTimeout(100);}
 check(await page.evaluate(async()=>!!(await navigator.serviceWorker.getRegistration()).waiting),'new worker waits while a form is open');check(await page.locator('#quick-amount').inputValue()==='2.25','update does not reload or discard expense');check(await page.locator('.pwa-update').isHidden(),'update notice deferred until leaving the form');await page.screenshot({path:path.join(out,'mobile-update-draft.png')});
 await page.getByRole('button',{name:'Volver a Inicio',exact:true}).click();await page.locator('.pwa-update').waitFor();await page.locator('.balance-card').waitFor();await page.setViewportSize({width:1440,height:900});await page.screenshot({path:path.join(out,'desktop-update.png')});
 const second=await context.newPage();await second.goto('/');await second.getByRole('button',{name:'Registrar gasto',exact:true}).waitFor();await page.close();
 check(await second.evaluate(async()=>!!(await navigator.serviceWorker.getRegistration()).waiting),'update waits for all open windows');await second.close();
 await new Promise(resolve=>setTimeout(resolve,200));
 const reopened=await context.newPage();await reopened.goto('/');await reopened.getByRole('button',{name:'Registrar gasto',exact:true}).waitFor();
 for(let i=0;i<30;i++){if((await reopened.evaluate(()=>caches.keys())).length===1)break;await reopened.waitForTimeout(100);}
 check(JSON.stringify(await reopened.evaluate(()=>caches.keys()))===JSON.stringify(['alinea-public-integration-update']),'update activates after all windows close and removes old public cache');
 fs.writeFileSync(swPath,originalWorker);
 const offline=reopened;await context.setOffline(true);await offline.reload();await offline.getByRole('button',{name:'Solicitar código',exact:true}).waitFor();check(await offline.locator('.pwa-status').count()>0,'offline relaunch loads public shell and connection guidance');
 check(!(await offline.evaluate(async()=>{try{return(await fetch('/api/auth/session',{cache:'no-store'})).ok;}catch{return false;}})),'offline reload cannot replay an authenticated API response');await offline.screenshot({path:path.join(out,'mobile-offline-launch.png')});
 check(errors.length===0,'no page JavaScript errors');
 fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({checks,webkitAvailable:false,physicalIphoneTested:false,virtualAuthenticator:true,privateDataCached:false,realMessagesSent:false},null,2));console.log('PWA checks passed: '+checks.length);
}finally{fs.writeFileSync(swPath,originalWorker);await browser.close();}})().catch(error=>{console.error('PWA verification failed: '+error.message);process.exitCode=1;});
