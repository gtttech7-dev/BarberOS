// UI, BFF and SQL authorization exercise with synthetic local records only.
// Supabase Auth/SMTP and the remote Data API transport are simulated by the fixture.
import {spawn} from 'node:child_process';
import {mkdir,mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const root=fileURLToPath(new URL('../../',import.meta.url));
const port=Number(process.env.RC15_ACCESS_PORT??5177),apiPort=Number(process.env.RC15_ACCESS_API_PORT??8788);
const origin=`http://127.0.0.1:${port}`,apiOrigin=`http://127.0.0.1:${apiPort}`;
const evidence=path.join(root,'docs/RC15/evidence');
const unitA='40000000-0000-0000-0000-000000000001',unitB='40000000-0000-0000-0000-000000000003';
const ids={barber:'10000000-0000-0000-0000-000000000003',owner:'10000000-0000-0000-0000-000000000001',admin:'10000000-0000-0000-0000-000000000005',ownerB:'10000000-0000-0000-0000-000000000006'};
const labels={terms:'Li e concordo com os Termos de Uso do BarberOS.',privacy:'Li e estou ciente da Política de Privacidade e das informações sobre o tratamento de dados pessoais.',cookies:'Li e aceito as condições de armazenamento local necessário ao funcionamento e à segurança do BarberOS neste dispositivo, descritas na Política de Cookies e Armazenamento Local.',optional:'Permitir cache privado criptografado neste dispositivo pessoal.'};
async function eventually(read,description,timeout=15000){const end=performance.now()+timeout;while(performance.now()<end){if(await read())return;await new Promise(resolve=>setTimeout(resolve,75))}throw new Error('Timed out waiting for '+description)}

async function viteServer(){
 const {createServer}=await import('vite');const cacheDir=await mkdtemp(path.join(tmpdir(),'barberos-access-vite-'));
 const server=await createServer({root,cacheDir,server:{host:'127.0.0.1',port,strictPort:true,watch:null,hmr:false,proxy:{'/api':{target:apiOrigin,changeOrigin:false}}}});
 await server.listen();console.log('ACCESS_VITE_READY');
 for(const signal of ['SIGTERM','SIGINT'])process.on(signal,async()=>{await server.close();await rm(cacheDir,{recursive:true,force:true});process.exit(0)});
}

async function run(){
 await mkdir(evidence,{recursive:true});const profile=await mkdtemp(path.join(tmpdir(),'barberos-rc15-access-'));
 const tests=[],pageErrors=[],crashes=[],responses=[],logs=[],observations={public_bookings:[]};let context,page,current='startup';
 const launch={headless:true,viewport:{width:1440,height:1000}};
 if(process.env.RC15_CHROMIUM_MODULE){const binary=(await import(pathToFileURL(process.env.RC15_CHROMIUM_MODULE).href)).default;launch.executablePath=await binary.executablePath();launch.args=binary.args.filter(arg=>!arg.startsWith('--disable-web-security')&&!arg.startsWith('--allow-running-insecure-content')&&arg!=='--single-process');}
 const children=[
  spawn(process.execPath,['--experimental-strip-types','tests/isolated-db/http-harness.mjs'],{cwd:root,env:{...process.env,BARBEROS_TEST_API_PORT:String(apiPort),BARBEROS_TEST_ORIGIN:origin,BARBEROS_TEST_RELEASE:'rc15'},stdio:['ignore','pipe','pipe']}),
  spawn(process.execPath,[fileURLToPath(import.meta.url),'--vite'],{cwd:root,env:process.env,stdio:['ignore','pipe','pipe']})
 ];
 const ready=(child,marker)=>new Promise((resolve,reject)=>{let output='';child.stdout.on('data',chunk=>{output+=chunk;logs.push(String(chunk));if(output.includes(marker))resolve()});child.stderr.on('data',chunk=>logs.push(String(chunk)));child.once('exit',code=>reject(new Error('Child stopped '+code)));setTimeout(()=>reject(new Error('Startup timed out: '+marker)),45000).unref();});
 const check=async(name,work)=>{current=name;const start=performance.now();await work();tests.push({name,status:'passed',duration_ms:Math.round(performance.now()-start)});console.log('PASS '+name)};
 const control=async(body)=>{const response=await fetch(apiOrigin+'/__fixture/control',{method:'POST',headers:{'Content-Type':'application/json',Origin:origin,'x-barberos-fixture':'local-test'},body:JSON.stringify(body)});assert.equal(response.status,200);const result=await response.json();assert.equal(result.ok,true);return result;};
 const api=async(pathname,body)=>page.evaluate(async({pathname,body})=>{const response=await fetch('/api/v1'+pathname,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store',credentials:'same-origin'});return {status:response.status,data:await response.json()}},{pathname,body});
 const customers=unit=>api('/commands/business',{action:'customers_page',p:{unit_id:unit,status:'active',search:'',page:0,size:30}});
 const cacheRows=()=>page.evaluate(async()=>{const request=indexedDB.open('barberos-smart-private-v1');const db=await new Promise((resolve,reject)=>{request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error)});if(!db.objectStoreNames.contains('entries')){db.close();return []}const q=db.transaction('entries','readonly').objectStore('entries').getAll();const rows=await new Promise((resolve,reject)=>{q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)});db.close();return rows.map(row=>({account:row.account,scope:row.scope,domain:row.domain,action:row.action,cipher:row.cipher instanceof ArrayBuffer&&!('value' in row)&&!('key' in row)}))});
 const navigate=async(route)=>{await page.goto(origin+route,{waitUntil:'domcontentloaded'});await page.locator('#main').waitFor();assert.equal(await page.getByRole('heading',{name:'Não foi possível abrir esta tela',exact:true}).count(),0);};
 const login=async(email)=>{await page.goto(origin+'/login',{waitUntil:'domcontentloaded'});await page.getByLabel('E-mail',{exact:true}).fill(email);await page.getByLabel('Senha',{exact:true}).fill('TesteRC15!2026');await page.getByRole('button',{name:'Entrar',exact:true}).click();};
 const gate=()=>page.getByRole('heading',{name:'Termos, privacidade e este dispositivo',exact:true});
 const accept=async(persistent=false)=>{await gate().waitFor();for(const label of [labels.terms,labels.privacy,labels.cookies])await page.getByLabel(label,{exact:true}).check();if(persistent)await page.getByLabel(labels.optional,{exact:true}).check();else assert.equal(await page.getByLabel(labels.optional,{exact:true}).isChecked(),false);await page.getByRole('button',{name:'Continuar',exact:true}).click();await page.locator('#main').waitFor();};
 const logout=async()=>{await page.getByRole('button',{name:'Sair da conta',exact:true}).click();await page.getByLabel('E-mail',{exact:true}).waitFor();await eventually(async()=>!(await cacheRows()).length,'private cache purged after logout');assert.ok((await context.cookies()).every(cookie=>!cookie.name.includes('barberos_access')&&!cookie.name.includes('barberos_refresh')));};
 const blocked=async()=>{await page.reload({waitUntil:'domcontentloaded'});await page.getByLabel('E-mail',{exact:true}).waitFor();assert.equal(await page.locator('#main').count(),0);assert.equal((await page.locator('body').innerText()).includes('Cliente Teste A'),false);await eventually(async()=>!(await cacheRows()).length,'revoked private cache removed');};
 const dock=()=>page.locator('.bottom-dock a').evaluateAll(links=>links.map(link=>link.getAttribute('href')));
 const publicBooking=async(label,index)=>{
  const anonymous=await context.browser().newContext({viewport:{width:1440,height:1000}});
  const publicPage=await anonymous.newPage();
  publicPage.setDefaultTimeout(15000);publicPage.setDefaultNavigationTimeout(20000);
  const result={label,anonymous:true,console:[],request_failed:[],page_errors:[],crashes:[]};
  observations.public_bookings.push(result);
  const redact=value=>String(value).replace(/\/reserva\/[A-Za-z0-9_-]+/g,'/reserva/[private-token]');
  publicPage.on('console',message=>result.console.push({type:message.type(),text:redact(message.text())}));
  publicPage.on('requestfailed',request=>result.request_failed.push({path:new URL(request.url()).pathname,error:request.failure()?.errorText}));
  publicPage.on('pageerror',error=>{const failure={test:current,message:error.message};result.page_errors.push(failure);pageErrors.push(failure)});
  publicPage.on('crash',()=>{const failure={test:current,url:publicPage.url()};result.crashes.push(failure);crashes.push(failure)});
  const noSession=async()=>assert.ok((await anonymous.cookies()).every(cookie=>!cookie.name.includes('barberos_access')&&!cookie.name.includes('barberos_refresh')));
  const publicResponse=(action,filter=()=>true)=>publicPage.waitForResponse(response=>{
   if(!response.url().endsWith('/api/v1/commands/public')||response.request().method()!=='POST')return false;
   const body=response.request().postDataJSON();return body?.action===action&&filter(body.p);
  });
  try{
   await noSession();
   const started=performance.now();
   await publicPage.goto(origin+'/b/test-a1',{waitUntil:'domcontentloaded'});
   await publicPage.getByRole('button',{name:/Corte de teste/}).click();
   result.service_ready_ms=Math.round(performance.now()-started);
   assert.equal(await publicPage.locator('#main').count(),0);
   await publicPage.getByRole('button',{name:'Continuar',exact:true}).click();
   await publicPage.getByRole('combobox',{name:'Profissional',exact:true}).selectOption('50000000-0000-0000-0000-000000000003');
   const dateInput=publicPage.getByRole('textbox',{name:'Data',exact:true});
   const currentDate=await dateInput.inputValue();
   assert.match(currentDate,/^\d{2}\/\d{2}\/\d{4}$/);
   const [day,month,year]=currentDate.split('/').map(Number),date=new Date(Date.UTC(year,month-1,day+3));
   const iso=date.toISOString().slice(0,10),br=[iso.slice(8),iso.slice(5,7),iso.slice(0,4)].join('/');
   const slotsResponse=publicResponse('slots',p=>p.day===iso);
   await dateInput.fill(br);assert.equal((await slotsResponse).status(),200);
   const slot=publicPage.locator('.booking-slots button:not([disabled])').first();
   await slot.waitFor();result.slot_label=(await slot.innerText()).replace(/\s+/g,' ').trim();
   await slot.click();
   await publicPage.getByRole('button',{name:'Continuar',exact:true}).click();
   await publicPage.getByLabel('Nome',{exact:true}).fill('Reserva');
   await publicPage.getByLabel('Sobrenome',{exact:true}).fill(index===1?'Anônima antes RC15':'Anônima durante RC15');
   await publicPage.getByLabel('Telefone / WhatsApp',{exact:true}).fill(index===1?'62999003001':'62999003002');
   const bookingResponse=publicResponse('book');
   await publicPage.getByRole('button',{name:'Confirmar reserva',exact:true}).click();
   const response=await bookingResponse,booking=await response.json();
   assert.equal(response.status(),200);assert.ok(booking.token);
   await publicPage.getByRole('heading',{name:'Reserva confirmada!',exact:true}).waitFor();
   const manage=publicPage.getByRole('link',{name:'Gerenciar reserva',exact:true});
   await manage.waitFor();assert.equal(await manage.getAttribute('href'),'/reserva/'+booking.token);
   assert.equal(new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date(booking.starts_at)),iso);
   await noSession();assert.deepEqual(result.page_errors,[]);assert.deepEqual(result.crashes,[]);
   Object.assign(result,{status:response.status(),day:br,private_management_link:true,auth_cookies:0});
   await publicPage.screenshot({path:path.join(evidence,`access-public-${index}.png`),fullPage:false});
  }catch(error){
   result.failure=error.message;result.url=redact(publicPage.url());
   if(!publicPage.isClosed()&&!result.crashes.length){
    await writeFile(path.join(evidence,`access-public-${index}-failure-dom.html`),redact(await publicPage.content().catch(()=>'')));
    await writeFile(path.join(evidence,`access-public-${index}-failure-text.txt`),redact(await publicPage.locator('body').innerText({timeout:5000}).catch(()=>'')));
    await publicPage.screenshot({path:path.join(evidence,`access-public-${index}-failure.png`),fullPage:false,timeout:5000}).catch(()=>{});
   }
   throw error;
  }finally{
   publicPage.removeAllListeners('requestfailed');await anonymous.close();
  }
 };
 try{
  await Promise.all([ready(children[0],'LOCAL_FIXTURE_READY'),ready(children[1],'ACCESS_VITE_READY')]);
  context=await chromium.launchPersistentContext(profile,launch);page=await context.newPage();page.setDefaultTimeout(15000);page.setDefaultNavigationTimeout(20000);
  page.on('pageerror',error=>pageErrors.push({test:current,message:error.message}));page.on('crash',()=>crashes.push({test:current,url:page.url()}));page.on('response',response=>{if(response.url().includes('/api/')&&response.status()>=400)responses.push({test:current,path:new URL(response.url()).pathname,status:response.status()})});
  observations.browser=context.browser()?.version()??'Chromium';observations.multiple_processes=!launch.args?.includes('--single-process');
  await check('an anonymous separate context completes a real public booking before any account login',()=>publicBooking('before any account login',1));
  await check('barber first access starts with three unchecked acknowledgements and an optional cache choice',async()=>{await login('barber-a@example.invalid');await gate().waitFor();for(const label of Object.values(labels))assert.equal(await page.getByLabel(label,{exact:true}).isChecked(),false);assert.equal(await page.getByRole('button',{name:'Continuar',exact:true}).isEnabled(),false);assert.equal(await page.locator('#main').count(),0);const r=await customers(unitA);assert.equal(r.status,428);observations.before_acceptance_status=r.status;await page.screenshot({path:path.join(evidence,'access-barber-legal.png'),fullPage:false});});
  await check('refusing the required documents can end the session without storing private data',async()=>{await logout();assert.equal((await cacheRows()).length,0)});
  await check('accepting all three without optional persistence permits normal authorized use',async()=>{await login('barber-a@example.invalid');await accept(false);await navigate('/app/clientes');await page.getByRole('cell',{name:'Teste A',exact:true}).waitFor();const r=await customers(unitA);assert.equal(r.status,200);assert.ok(r.data.items.some(customer=>customer.last_name==='Teste A'));assert.equal(await page.evaluate(id=>localStorage.getItem('barberos:private-storage:v1:'+id),ids.barber),'disabled');assert.equal((await cacheRows()).length,0);observations.opt_out_access_status=r.status});
  await check('removed customer permission denies the live API and removes cached or visible customer data after revalidation',async()=>{await control({action:'set_permission',email:'barber-a@example.invalid',permission:'customers.view',allowed:false});assert.equal((await customers(unitA)).status,403);await blocked();await login('barber-a@example.invalid');await page.locator('#main').waitFor();await page.goto(origin+'/app/clientes');await page.locator('#main').waitFor();await page.getByText('Seu acesso não permite consultar clientes desta unidade.',{exact:true}).waitFor();assert.equal(await page.getByRole('cell',{name:'Teste A',exact:true}).count(),0);assert.equal(await page.locator('nav[aria-label="Menu principal"] a[href="/app/clientes"]').count(),0);await control({action:'set_permission',email:'barber-a@example.invalid',permission:'customers.view',allowed:null});await blocked();await login('barber-a@example.invalid');await page.locator('#main').waitFor();await page.goto(origin+'/app/clientes');await page.getByRole('cell',{name:'Teste A',exact:true}).waitFor()});
  await check('member suspension blocks the interface and clears the local session on reload',async()=>{await control({action:'set_member_status',email:'barber-a@example.invalid',status:'suspended'});await blocked();await control({action:'set_member_status',email:'barber-a@example.invalid',status:'active'});await login('barber-a@example.invalid');await page.locator('#main').waitFor()});
  await check('organization suspension also blocks a previously authenticated member',async()=>{await control({action:'set_org_status',email:'barber-a@example.invalid',status:'suspended'});await blocked();await control({action:'set_org_status',email:'barber-a@example.invalid',status:'active'});await login('barber-a@example.invalid');await page.locator('#main').waitFor()});
  await check('revoked Auth session cannot be restored by access or refresh cookies',async()=>{await control({action:'revoke_user',email:'barber-a@example.invalid'});await blocked();await login('barber-a@example.invalid');await page.locator('#main').waitFor()});
  await check('a newly published legal version returns the current account to the legal gate',async()=>{await control({action:'publish_legal_revision',kind:'terms'});await page.reload({waitUntil:'domcontentloaded'});await gate().waitFor();for(const label of [labels.terms,labels.privacy,labels.cookies])assert.equal(await page.getByLabel(label,{exact:true}).isChecked(),false);assert.equal((await customers(unitA)).status,428);assert.equal((await cacheRows()).length,0);await accept(false);await logout()});
  let ownerShortcuts,ownerAccount;
  await check('owner A stores only authorized ciphertext and customizes its own shortcuts',async()=>{await login('owner-a@example.invalid');await accept(true);await navigate('/app/clientes');await page.getByRole('cell',{name:'Teste A',exact:true}).waitFor();assert.equal(await page.getByRole('cell',{name:'Privado B',exact:true}).count(),0);await eventually(async()=>(await cacheRows()).some(row=>row.domain==='business'&&row.action==='customers_page'),'owner customer ciphertext');const rows=await cacheRows();assert.ok(rows.every(row=>row.cipher));ownerAccount=rows[0].account;await navigate('/app/configuracoes?tab=appearance');await page.getByRole('button',{name:'Restaurar navegação padrão',exact:true}).click();await page.locator('.mobile-shortcut-order li').first().getByRole('button',{name:/Descer/}).click();ownerShortcuts=await dock();assert.equal(ownerShortcuts[0],'/app/agenda');observations.owner_shortcuts=ownerShortcuts;await logout()});
  await check('the same browser profile enters Super Admin with separate data, permissions and shortcuts',async()=>{await login('admin@example.invalid');await accept(true);await page.locator('.platform-shell').waitFor();const paths=await dock();assert.ok(paths.length&&paths.every(route=>route.startsWith('/admin')));assert.equal((await customers(unitA)).status,403);await navigate('/admin/barbearias');await page.getByRole('heading',{name:'Barbearias',exact:true}).waitFor();await eventually(async()=>(await cacheRows()).some(row=>row.domain==='admin'),'admin ciphertext');const rows=await cacheRows();assert.ok(rows.every(row=>row.account!==ownerAccount&&row.cipher));observations.admin_shortcuts=paths;await logout()});
  await check('owner B sees only tenant B and does not inherit owner A or admin shortcuts',async()=>{await login('owner-b@example.invalid');await accept(true);await navigate('/app/clientes');await page.getByRole('cell',{name:'Privado B',exact:true}).waitFor();assert.equal(await page.getByRole('cell',{name:'Teste A',exact:true}).count(),0);assert.equal((await customers(unitA)).status,403);const own=await customers(unitB);assert.equal(own.status,200);assert.deepEqual(own.data.items.map(item=>item.last_name),['Privado B']);const paths=await dock();assert.equal(paths[0],'/app');assert.ok(paths.every(route=>route.startsWith('/app')));assert.notDeepEqual(paths,ownerShortcuts);await eventually(async()=>(await cacheRows()).some(row=>row.domain==='business'&&row.action==='customers_page'),'tenant B ciphertext');assert.ok((await cacheRows()).every(row=>row.account!==ownerAccount&&row.cipher));observations.owner_b_shortcuts=paths;await page.screenshot({path:path.join(evidence,'access-tenant-b.png'),fullPage:false})});
  await check('a second anonymous context can book tenant A while the primary profile stays signed into tenant B',async()=>{await publicBooking('while owner B is authenticated',2);await page.getByRole('cell',{name:'Privado B',exact:true}).waitFor();assert.equal((await customers(unitA)).status,403);const own=await customers(unitB);assert.equal(own.status,200);assert.deepEqual(own.data.items.map(item=>item.last_name),['Privado B']);assert.deepEqual(await dock(),observations.owner_b_shortcuts);await logout()});
  assert.deepEqual(pageErrors,[]);assert.deepEqual(crashes,[]);
 }catch(error){tests.push({name:current,status:'failed',message:error.message,stack:error.stack});process.exitCode=1;console.error(error);if(page&&!page.isClosed()&&!crashes.length){await writeFile(path.join(evidence,'access-failure-text.txt'),await page.locator('body').innerText({timeout:5000}).catch(()=>''));await page.screenshot({path:path.join(evidence,'access-failure.png'),fullPage:false,timeout:5000}).catch(()=>{});}}
 finally{if(context)await context.close();for(const child of children)child.kill();await rm(profile,{recursive:true,force:true});await writeFile(path.join(evidence,'access-browser.json'),JSON.stringify({environment:'Actual BarberOS UI and BFF; PostgreSQL SQL/RLS through local PGlite; Supabase Auth transport simulated; synthetic fixture users only; persistent Chromium profile with web security enabled',limitations:['These are local authorization tests, not a test of hosted Supabase Auth, real email delivery or the production CDN.','Revocation and legal changes are observed after explicit session revalidation by reload; the test does not claim instantaneous offline revocation.','The same persistent browser profile is reused between accounts; all fixture records and cookies are disposable.','Public reservations use two separate anonymous browser contexts and real public booking commands; external WhatsApp delivery is not tested.'],tests,pageErrors,crashes,expected_denials:responses,observations},null,2));await writeFile(path.join(evidence,'access-servers.log'),logs.join(''));console.log(JSON.stringify({passed:tests.filter(t=>t.status==='passed').length,failed:tests.filter(t=>t.status==='failed').length,crashes:crashes.length}));}
}
if(process.argv.includes('--vite'))await viteServer();else await run();
