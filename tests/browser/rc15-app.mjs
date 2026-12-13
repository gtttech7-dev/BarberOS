// Browser + actual BarberOS BFF + isolated PostgreSQL RPCs. Supabase Auth is simulated.
import {spawn} from 'node:child_process';
import {mkdir,writeFile,mkdtemp,rm} from 'node:fs/promises';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {businessDay,addCalendarDays,formatDateBR} from '../../shared/dates.ts';
const root=fileURLToPath(new URL('../../',import.meta.url));
const appMode=process.env.RC15_APP_MODE??'dist';
if(!['dist','vite'].includes(appMode))throw new Error('RC15_APP_MODE must be dist or vite.');
const evidence=path.join(root,'docs/RC15/evidence');await mkdir(evidence,{recursive:true});
const results=[],pageErrors=[],httpErrors=[],requestFailures=[],browserConsole=[],apiRequests=[],publicEvents=[];const logs=[];const observations={agenda_refreshes:[]};let context,browser,current='startup';
const profile=await mkdtemp(path.join(tmpdir(),'barberos-rc15-app-'));
const launch={headless:true,viewport:{width:1440,height:1000}};
// External packages locate a binary only. Keep Playwright's Chromium launch defaults.
if(process.env.RC15_CHROMIUM_MODULE){const module=await import(pathToFileURL(process.env.RC15_CHROMIUM_MODULE).href);launch.executablePath=process.env.RC15_CHROMIUM_EXECUTABLE??await module.default.executablePath();}
else if(process.env.RC15_CHROMIUM_EXECUTABLE)launch.executablePath=process.env.RC15_CHROMIUM_EXECUTABLE;
const fixture=spawn(process.execPath,['--experimental-strip-types',process.env.RC15_FIXTURE_HARNESS??'tests/isolated-db/http-harness.mjs'],{cwd:root,stdio:['ignore','pipe','pipe']});
const appServer=spawn(process.execPath,[appMode==='dist'?'tests/browser/app-static.mjs':'tests/browser/app-vite.mjs'],{cwd:root,stdio:['ignore','pipe','pipe']});
const ready=(child,mark)=>new Promise((resolve,reject)=>{child.stdout.on('data',data=>{logs.push(data.toString());if(data.toString().includes(mark))resolve()});child.stderr.on('data',data=>logs.push(data.toString()));child.on('exit',code=>reject(new Error('Server stopped '+code)));setTimeout(()=>reject(new Error('Startup timeout '+mark)),60000).unref();});
async function check(name,fn){current=name;const start=performance.now();await fn();results.push({name,status:'passed',duration_ms:Math.round(performance.now()-start)});console.log('PASS '+name);}
function observe(page){
 const publicEvent=event=>{if(current==='public booking creates a real reservation with a management link')publicEvents.push({at_ms:Math.round(performance.now()),...event})};
 page.on('domcontentloaded',()=>publicEvent({event:'domcontentloaded',path:new URL(page.url()).pathname}));
 page.on('load',()=>publicEvent({event:'load',path:new URL(page.url()).pathname}));
 page.on('crash',()=>pageErrors.push({test:current,message:'Chromium renderer crashed',url:page.url()}));
 page.on('request',request=>{const url=new URL(request.url());if(url.pathname.startsWith('/api/'))apiRequests.push({test:current,path:url.pathname,action:request.postDataJSON()?.action});if(url.pathname==='/api/v1/commands/public')publicEvent({event:'request',action:request.postDataJSON()?.action});if(url.hostname==='maps.google.com')publicEvent({event:'map_request'});if(url.pathname.startsWith('/api/v1/auth/')){const h=request.headers();logs.push(JSON.stringify({request:url.pathname,origin:h.origin,fetchSite:h['sec-fetch-site']})+'\n')}});
 page.on('requestfailed',request=>{const url=new URL(request.url());requestFailures.push({test:current,at_ms:Math.round(performance.now()),origin:url.origin,path:url.pathname,reason:request.failure()?.errorText})});
 page.on('console',message=>{if(message.type()==='error'||message.type()==='warning')browserConsole.push({test:current,type:message.type(),text:message.text()})});
 page.on('pageerror',error=>pageErrors.push({test:current,message:error.message,stack:error.stack}));
 page.on('response',response=>{const url=new URL(response.url());if(url.pathname==='/api/v1/commands/public')publicEvent({event:'response',action:response.request().postDataJSON()?.action,status:response.status()});if(url.pathname.startsWith('/api/')&&response.status()>=400)httpErrors.push({test:current,path:url.pathname,status:response.status()})});
}
async function eventually(read,description,timeout=15000){const deadline=performance.now()+timeout;while(performance.now()<deadline){if(await read())return;await new Promise(resolve=>setTimeout(resolve,75))}throw new Error('Timed out waiting for '+description)}
async function storageMetadata(page){return page.evaluate(async()=>{
 const request=indexedDB.open('barberos-smart-private-v1');const db=await new Promise((resolve,reject)=>{request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error)});
 if(!db.objectStoreNames.contains('entries')){db.close();return []}
 const q=db.transaction('entries').objectStore('entries').getAll();const rows=await new Promise((resolve,reject)=>{q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)});db.close();
 return Promise.all(rows.map(async row=>({id:row.id,domain:row.domain,action:row.action,hasCipher:row.cipher instanceof ArrayBuffer,cipher_bytes:row.cipher?.byteLength??0,cipher_sha256:row.cipher instanceof ArrayBuffer?Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',row.cipher)),b=>b.toString(16).padStart(2,'0')).join(''):null,plaintext:Object.keys(row).some(key=>['value','key','token','phone'].includes(key))})));
})}
async function routeTimings(page){return page.evaluate(()=>{
 const nav=performance.getEntriesByType('navigation')[0];
 const resources=performance.getEntriesByType('resource').filter(entry=>new URL(entry.name).origin===location.origin);
 const serialize=entry=>({path:new URL(entry.name).pathname,type:entry.initiatorType,start_ms:Math.round(entry.startTime),duration_ms:Math.round(entry.duration),response_start_ms:Math.round(entry.responseStart),response_end_ms:Math.round(entry.responseEnd)});
 return {document_state:{visibility:document.visibilityState,focused:document.hasFocus()},telemetry:window.__rc15RouteTelemetry??[],navigation:nav?{response_end_ms:Math.round(nav.responseEnd),dom_content_loaded_ms:Math.round(nav.domContentLoadedEventEnd),load_ms:Math.round(nav.loadEventEnd)}:null,key_resources:resources.filter(entry=>/^\/src\/(main\.tsx|app\/App\.tsx|styles\/|features\/management\/PublicBooking\.tsx)/.test(new URL(entry.name).pathname)||/^\/assets\/(index-|PublicBooking-)/.test(new URL(entry.name).pathname)||new URL(entry.name).pathname==='/api/v1/commands/public').map(serialize),slow_resources:resources.sort((a,b)=>b.duration-a.duration).slice(0,15).map(serialize)};
})}
async function navigate(page,url){
 const origin='http://127.0.0.1:5173';
 if(page.url().startsWith(origin+'/app')||page.url().startsWith(origin+'/admin'))await page.evaluate(next=>{history.pushState({},'',next);window.dispatchEvent(new PopStateEvent('popstate'));},url);else await page.goto(origin+url,{waitUntil:'domcontentloaded'});
 const route=new URL(url,origin);const titles={'/app/agenda':'Agenda','/app/clientes':'Clientes','/app/servicos':'Serviços e disponibilidade','/app/estoque':'Estoque','/app/financeiro':'Financeiro e caixa','/app/relatorios':route.searchParams.get('tab')==='forecast'?'Previsão de faturamento':route.searchParams.get('tab')==='demand'?'Horários de maior movimento':'Relatórios e ranking','/app/configuracoes':'Configurações','/app/ajuda':'Central de ajuda','/app/comissoes':'Comissões','/app/pdv':'Vendas'};
 await page.locator('#main').waitFor();await page.waitForTimeout(100);
 if(titles[route.pathname])await page.locator('#main').getByRole('heading',{name:route.pathname==='/app/agenda'&&route.searchParams.get('tab')==='attendance'?'Atendimentos':titles[route.pathname],exact:true}).first().waitFor();else await page.waitForFunction(()=>{const main=document.querySelector('#main');return main&&main.querySelector('h1,h2')&&!main.querySelector('.route-loading')});
 await page.waitForFunction(()=>!document.querySelector('#main .query-loading'));
}
async function login(page,email){await page.goto('http://127.0.0.1:5173/login');await page.getByLabel('E-mail',{exact:true}).fill(email);await page.getByLabel('Senha',{exact:true}).fill('TesteRC15!2026');await page.getByRole('button',{name:'Entrar',exact:true}).click();}
async function uiWrite(page,domain,action,fn){const response=page.waitForResponse(r=>r.url().endsWith('/api/v1/commands/'+domain)&&r.request().postDataJSON()?.action===action);await fn();const r=await response;const data=await r.json();assert.equal(r.status(),200,action+': '+JSON.stringify(data));return data;}
async function query(page,domain,action,p){const result=await page.evaluate(async({domain,action,p})=>{const response=await fetch('/api/v1/commands/'+domain,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,p})});return{status:response.status,data:await response.json()};},{domain,action,p});assert.equal(result.status,200,action+': '+JSON.stringify(result.data));return result.data;}
const unitId='40000000-0000-0000-0000-000000000001',barberId='50000000-0000-0000-0000-000000000003';
const today=businessDay('America/Sao_Paulo'),tomorrow=addCalendarDays(today,1);
async function accept(page,persistent){await page.getByRole('heading',{name:'Termos, privacidade e este dispositivo',exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'Continuar',exact:true}).isEnabled(),false);await page.getByLabel('Li e concordo com os Termos de Uso do BarberOS.',{exact:true}).check();await page.getByLabel('Li e estou ciente da Política de Privacidade e das informações sobre o tratamento de dados pessoais.',{exact:true}).check();await page.getByLabel('Li e aceito as condições de armazenamento local necessário ao funcionamento e à segurança do BarberOS neste dispositivo, descritas na Política de Cookies e Armazenamento Local.',{exact:true}).check();if(persistent)await page.getByLabel('Permitir cache privado criptografado neste dispositivo pessoal.',{exact:true}).check();await page.getByRole('button',{name:'Continuar',exact:true}).click();await page.locator('#main').waitFor();}
try{
 await Promise.all([ready(fixture,'LOCAL_FIXTURE_READY'),ready(appServer,appMode==='dist'?'APP_STATIC_READY':'APP_VITE_READY')]);
 context=await chromium.launchPersistentContext(profile,launch);
 await context.addInitScript(()=>{
   if(!location.pathname.startsWith('/b/'))return;
   const events=[];window.__rc15RouteTelemetry=events;
   const record=event=>events.push({event,ms:Math.round(performance.now()),visibility:document.visibilityState,focused:document.hasFocus()});
   record('init');document.addEventListener('visibilitychange',()=>record('visibilitychange'));requestAnimationFrame(()=>record('first-animation-frame'));
   document.addEventListener('DOMContentLoaded',()=>{record('dom-ready');const observer=new MutationObserver(()=>{if(document.querySelector('.booking-service')){record('booking-service-dom');observer.disconnect()}});observer.observe(document.documentElement,{childList:true,subtree:true})});
 });
 const page=await context.newPage();observe(page);page.setDefaultTimeout(15000);page.setDefaultNavigationTimeout(30000);observations.browser=context.browser()?.version();observations.launch_configuration='Playwright defaults; optional external package supplies the executable only';
 observations.custom_launch_arguments=launch.args??[];observations.multiple_processes=!observations.custom_launch_arguments.includes('--single-process');
 const browserSession=await context.browser().newBrowserCDPSession();
 const processInfo=await browserSession.send('SystemInfo.getProcessInfo').catch(()=>null);await browserSession.detach();
 observations.browser_process_types=processInfo?.processInfo.map(info=>info.type)??null;
 assert.ok(!observations.custom_launch_arguments.some(arg=>arg.startsWith('--disable-web-security')||arg.startsWith('--allow-running-insecure-content')));assert.ok(observations.multiple_processes);
 await check('owner first login requires explicit legal acknowledgements',async()=>{await login(page,'owner-a@example.invalid');await accept(page,true);assert.ok((await context.cookies()).filter(cookie=>cookie.name.startsWith('barberos_')).every(cookie=>cookie.httpOnly));});
 await check('all principal routes render with real isolated RPCs',async()=>{for(const route of ['/app','/app/agenda','/app/clientes','/app/servicos','/app/estoque','/app/financeiro?tab=closing','/app/relatorios?tab=forecast','/app/relatorios?tab=demand','/app/configuracoes?tab=setup','/app/configuracoes?tab=whatsapp','/app/ajuda']){await navigate(page,route);assert.equal(await page.getByRole('heading',{name:'Não foi possível abrir esta tela',exact:true}).count(),0,route);assert.equal(await page.locator('#main').getByRole('button',{name:'Tentar novamente',exact:true}).count(),0,route+': '+await page.locator('#main').innerText());assert.ok((await page.locator('#main').innerText()).length>100,route);}});
 await check('the ten setup steps render and a WhatsApp template can be saved and reopened in the interface',async()=>{
   await navigate(page,'/app/configuracoes?tab=setup');
   await eventually(async()=>await page.locator('.setup-checklist li').count()===10,'all ten setup steps');
   const progress=page.getByRole('progressbar',{name:'Progresso da configuração',exact:true});
   assert.equal(await progress.getAttribute('max'),'10');
   assert.equal(await page.locator('.setup-checklist li a').count(),10);
   observations.setup={steps:10,completed:Number(await progress.getAttribute('value'))};
   await navigate(page,'/app/configuracoes?tab=whatsapp');
   const template=page.locator('details').filter({has:page.locator('summary').filter({hasText:'Confirmar agendamento'})});
   await template.locator('summary').click();
   const text='Olá, {cliente}! Confirmação RC15 para {data}, às {horario}, na {barbearia}.';
   await template.locator('textarea').fill(text);
   await uiWrite(page,'business','whatsapp_templates_save',()=>page.getByRole('button',{name:'Salvar modelos',exact:true}).click());
   await page.getByText('Modelos salvos para esta unidade.',{exact:true}).waitFor();
   await page.reload({waitUntil:'domcontentloaded'});
   await template.locator('summary').waitFor({timeout:45000});await template.locator('summary').click();
   assert.equal(await template.locator('textarea').inputValue(),text);
   observations.whatsapp_template={saved:true,reopened:true};
 });
 await check('six synthetic customers can be created in the actual interface',async()=>{await navigate(page,'/app/clientes');for(let i=1;i<=6;i++){await page.getByRole('button',{name:'Cadastrar cliente',exact:true}).click();const panel=page.getByRole('dialog',{name:'Cadastrar cliente',exact:true});await panel.getByLabel(/^Nome/).fill('Cliente RC15 '+i);await panel.getByLabel(/^Sobrenome/).fill('Sintético');await panel.getByLabel(/^WhatsApp/).fill('6299900100'+i);await uiWrite(page,'oper','customer_save',()=>panel.getByRole('button',{name:'Salvar',exact:true}).click());await panel.waitFor({state:'hidden'});await page.getByRole('row').filter({hasText:'Cliente RC15 '+i}).waitFor();}assert.equal(await page.locator('table').getByText('Cliente RC15 ',{exact:false}).count(),6);});
 await check('appointment creation, WhatsApp preparation, rescheduling and cancellation use current SQL',async()=>{
   await navigate(page,'/app/agenda');await page.getByRole('button',{name:'Novo agendamento',exact:true}).click();
   const dialog=page.getByRole('dialog',{name:'Novo agendamento',exact:true});await dialog.getByRole('combobox',{name:/^Profissional/}).selectOption(barberId);await dialog.locator('input[type="text"][placeholder="DD/MM/AAAA"]').first().fill(formatDateBR(tomorrow));await dialog.getByRole('combobox',{name:/^Cliente cadastrado \(opcional\)/}).selectOption({label:'Cliente RC15 1 Sintético'});await dialog.getByLabel('Corte de teste · R$ 40,00',{exact:true}).check();
   await dialog.getByRole('combobox',{name:/^Horário/}).locator('option').nth(1).waitFor({state:'attached'});const value=await dialog.getByRole('combobox',{name:/^Horário/}).locator('option').nth(1).getAttribute('value');await dialog.getByRole('combobox',{name:/^Horário/}).selectOption(value);
   await uiWrite(page,'oper','appointment_create',()=>dialog.getByRole('button',{name:'Confirmar agendamento',exact:true}).click());await dialog.waitFor({state:'hidden'});
   await page.locator('input[type="text"][placeholder="DD/MM/AAAA"]').first().fill(formatDateBR(tomorrow));await page.getByRole('combobox',{name:/^Visualização/}).selectOption('list');const row=page.getByRole('row').filter({hasText:'Cliente RC15 1'});await row.waitFor();await row.getByRole('button',{name:'WhatsApp',exact:true}).click();
   const whatsapp=page.getByRole('dialog',{name:'Mensagem pelo WhatsApp',exact:true});await whatsapp.getByLabel('Revise a mensagem').waitFor();assert.ok((await whatsapp.getByLabel('Revise a mensagem').inputValue()).includes(formatDateBR(tomorrow)));await whatsapp.getByRole('button',{name:'Continuar para o WhatsApp',exact:true}).click();await whatsapp.getByRole('link',{name:'Abrir WhatsApp',exact:true}).waitFor();const href=await whatsapp.getByRole('link',{name:'Abrir WhatsApp',exact:true}).getAttribute('href');assert.ok(href.startsWith('https://wa.me/5562999001001?text='));await whatsapp.getByRole('button',{name:'Fechar',exact:true}).click();
   await row.getByRole('button',{name:'Reagendar',exact:true}).click();const reschedule=page.getByRole('dialog',{name:'Reagendar',exact:true});await reschedule.getByLabel('Nova data',{exact:true}).fill(formatDateBR(addCalendarDays(today,2)));await reschedule.locator('.slot-grid button').first().waitFor();await uiWrite(page,'oper','appointment_reschedule',()=>reschedule.locator('.slot-grid button').first().click());await reschedule.waitFor({state:'hidden'});
   await page.locator('input[type="text"][placeholder="DD/MM/AAAA"]').first().fill(formatDateBR(addCalendarDays(today,2)));await row.waitFor();await uiWrite(page,'oper','appointment_status',()=>row.getByLabel('Alterar status',{exact:true}).selectOption('cancelled'));await row.getByText('Cancelado',{exact:true}).waitFor();
 });
 await check('walk-in attendance can be completed and checked out through the interface',async()=>{
   await navigate(page,'/app/agenda?tab=attendance');await page.getByRole('button',{name:'Atender agora',exact:true}).click();const dialog=page.getByRole('dialog',{name:'Atender agora',exact:true});await dialog.getByRole('combobox',{name:/^Profissional/}).selectOption(barberId);await dialog.getByRole('combobox',{name:/^Cliente cadastrado/}).selectOption({label:'Cliente RC15 2 Sintético'});await dialog.getByLabel(/Corte de teste/).check();await uiWrite(page,'oper','quick_create',()=>dialog.getByRole('button',{name:'Iniciar atendimento',exact:true}).click());await dialog.waitFor({state:'hidden'});await page.getByRole('combobox',{name:/^Visualização/}).selectOption('list');const row=page.getByRole('row').filter({hasText:'Cliente RC15 2'});await row.waitFor();await uiWrite(page,'oper','appointment_status',()=>row.getByLabel('Alterar status',{exact:true}).selectOption('completed'));await row.getByRole('link',{name:'Receber pagamento',exact:true}).click();await page.getByRole('button',{name:'PIX',exact:true}).click();await page.getByRole('button',{name:/^Confirmar venda/}).click();const confirm=page.getByRole('dialog',{name:'Conferir e confirmar venda'});const result=await uiWrite(page,'checkout','create',()=>confirm.getByRole('button',{name:'Confirmar venda',exact:true}).click());assert.equal(result.received_cents,4000);assert.equal(result.pending_cents,0);await confirm.waitFor({state:'hidden'});
 });
 await check('paid and pending expenses persist with Brazilian dates and correct state',async()=>{
   await navigate(page,'/app/financeiro?tab=expenses');const form=page.locator('section.panel').filter({has:page.getByRole('heading',{name:'Registrar despesa',exact:true})});assert.equal(await form.getByLabel('Data do pagamento',{exact:false}).first().inputValue(),formatDateBR(today));await form.getByLabel(/^Descrição/).fill('Despesa RC15 paga');const category=form.getByLabel(/^Categoria/);if(await category.locator('option').count()===1){await page.getByText('Gerenciar categorias financeiras',{exact:true}).click();const c=page.locator('section.panel').filter({has:page.getByRole('heading',{name:'Nova categoria',exact:true})});await c.getByLabel(/^Nome/).fill('Operação de teste');await uiWrite(page,'finance','financial_category_save',()=>c.getByRole('button',{name:'Salvar',exact:true}).click());}
   await category.locator('option').nth(1).waitFor({state:'attached'});await category.selectOption(await category.locator('option').nth(1).getAttribute('value'));await form.getByLabel(/^Valor/).fill('12,34');await form.getByRole('combobox',{name:/^Forma de pagamento \(opcional\)/}).selectOption('pix');await uiWrite(page,'finance','expense',()=>form.getByRole('button',{name:'Salvar',exact:true}).click());
   await page.getByRole('combobox',{name:/^Situação/}).selectOption('pending');await form.getByLabel(/^Descrição/).fill('Despesa RC15 pendente');await category.selectOption(await category.locator('option').nth(1).getAttribute('value'));await form.getByLabel(/^Valor/).fill('21,00');await form.getByLabel(/^Vencimento/).first().fill(formatDateBR(tomorrow));await uiWrite(page,'finance','expense',()=>form.getByRole('button',{name:'Salvar',exact:true}).click());
   const data=await query(page,'finance','overview',{unit_id:unitId,from:today,to:tomorrow});const paid=data.expenses.find(e=>e.description==='Despesa RC15 paga'),pending=data.expenses.find(e=>e.description==='Despesa RC15 pendente');assert.equal(paid.paid_on,today);assert.equal(paid.due_on,today);assert.equal(paid.amount_cents,1234);assert.equal(pending.paid_on,null);assert.equal(pending.amount_cents,2100);
 });
 await check('product checkout records payment and decrements stock once',async()=>{
   await navigate(page,'/app/pdv');await page.getByRole('button',{name:/Pomada de teste/}).click();await page.getByRole('button',{name:'PIX',exact:true}).click();await page.getByRole('button',{name:/^Confirmar venda/}).click();const confirm=page.getByRole('dialog',{name:'Conferir e confirmar venda'});const result=await uiWrite(page,'checkout','create',()=>confirm.getByRole('button',{name:'Confirmar venda',exact:true}).click());assert.equal(result.received_cents,2500);assert.equal(result.pending_cents,0);await confirm.waitFor({state:'hidden'});const products=await query(page,'finance','products',{unit_id:unitId});assert.equal(Number(products.find(p=>p.name==='Pomada de teste').quantity),16);await navigate(page,'/app/comissoes');assert.ok((await page.locator('#main').innerText()).includes('Comiss'));
 });
 await check('public booking creates a real reservation with a management link',async()=>{
   const started=performance.now(),bookingDay=addCalendarDays(today,3);
   publicEvents.push({at_ms:Math.round(started),event:'navigation_start'});
   const documentResponse=await page.goto('http://127.0.0.1:5173/b/test-a1',{waitUntil:'domcontentloaded'});
   const headers=documentResponse?.headers()??{};
   observations.document_headers={csp:headers['content-security-policy']??null,nosniff:headers['x-content-type-options']??null,frame_options:headers['x-frame-options']??null};
   if(appMode==='dist'){assert.equal(headers['x-content-type-options'],'nosniff');assert.equal(headers['x-frame-options'],'DENY');assert.ok(headers['content-security-policy']?.includes("script-src 'self'"));}
   // Keep route readiness separate from individual UI actions, and record the actual duration.
   const service=page.getByRole('button',{name:/Corte de teste/});
   await service.waitFor({state:'visible',timeout:45000});
   observations.public_route={service_ready_ms:Math.round(performance.now()-started),authenticated_profile:true,timings:await routeTimings(page)};
   await service.click();
   const pointerStarted=performance.now();
   await page.getByRole('button',{name:'Continuar',exact:true}).click();
   await page.getByRole('heading',{name:'Profissional e horário',exact:true}).waitFor();
   observations.public_route.pointer_next_ms=Math.round(performance.now()-pointerStarted);
   await page.getByRole('button',{name:'Voltar',exact:true}).press('Enter');
   await page.getByRole('heading',{name:'Escolha seus serviços',exact:true}).waitFor();
   const keyboardStarted=performance.now();
   await page.getByRole('button',{name:'Continuar',exact:true}).press('Enter');
   await page.getByRole('heading',{name:'Profissional e horário',exact:true}).waitFor();
   observations.public_route.keyboard_next_ms=Math.round(performance.now()-keyboardStarted);
   await page.getByRole('combobox',{name:'Profissional',exact:true}).selectOption(barberId);
   const slots=page.waitForResponse(response=>response.url().endsWith('/api/v1/commands/public')&&response.request().postDataJSON()?.action==='slots'&&response.request().postDataJSON()?.p.day===bookingDay);
   await page.getByRole('textbox',{name:'Data',exact:true}).fill(formatDateBR(bookingDay));
   assert.equal((await slots).status(),200);
   await page.locator('.booking-slots button:not([disabled])').first().click();
   await page.getByRole('button',{name:'Continuar',exact:true}).click();
   await page.getByLabel('Nome',{exact:true}).fill('Reserva');await page.getByLabel('Sobrenome',{exact:true}).fill('Pública sintética');await page.getByLabel('Telefone / WhatsApp',{exact:true}).fill('62999002001');
   const result=await uiWrite(page,'public','book',()=>page.getByRole('button',{name:'Confirmar reserva',exact:true}).click());
   assert.ok(result.token);assert.equal(businessDay('America/Sao_Paulo',new Date(result.starts_at)),bookingDay);
   const link=page.getByRole('link',{name:'Gerenciar reserva',exact:true});await link.waitFor();assert.equal(await link.getAttribute('href'),'/reserva/'+result.token);
   Object.assign(observations.public_route,{status:200,day:formatDateBR(bookingDay),management_link:true});
   await page.screenshot({path:path.join(evidence,'public-booking.png'),fullPage:false});
   await navigate(page,'/app');
 });
 await check('agenda remains visible through repeated desktop and mobile navigation',async()=>{
   for(const viewport of [{width:1440,height:1000},{width:390,height:844}]){
     await page.setViewportSize(viewport);
     for(let i=0;i<8;i++){
       await navigate(page,'/app/agenda');
       const data=await uiWrite(page,'oper','agenda',()=>page.getByRole('button',{name:'Atualizar agenda',exact:true}).click());assert.ok(Array.isArray(data));
       await page.waitForFunction(()=>!document.querySelector('#main .query-loading'));
       assert.ok((await page.locator('#main').innerText()).includes('Última consulta:'));
       assert.equal(await page.getByRole('heading',{name:'Não foi possível abrir esta tela',exact:true}).count(),0);
       observations.agenda_refreshes.push({width:viewport.width,iteration:i+1,status:200,appointments:data.length});
       await navigate(page,'/app/servicos');
     }
     await navigate(page,'/app/agenda');await page.screenshot({path:path.join(evidence,viewport.width===390?'agenda-mobile.png':'agenda-desktop.png'),fullPage:false});
   }
 });
 await check('help search is local and mobile navigation customization persists for this account',async()=>{
   await page.setViewportSize({width:390,height:844});await navigate(page,'/app/ajuda');
   const before=apiRequests.length;await page.getByLabel('Buscar assunto').fill('whatsapp');assert.ok(await page.getByText('Usar lembretes manuais no WhatsApp',{exact:true}).isVisible());assert.equal(apiRequests.length,before);observations.help_search_api_requests=apiRequests.length-before;
   await navigate(page,'/app/configuracoes?tab=appearance');await page.getByRole('button',{name:'Restaurar navegação padrão',exact:true}).click();
   const first=page.locator('.mobile-shortcut-order li').first();await first.getByRole('button',{name:/Descer/}).click();
   const paths=await page.locator('.bottom-dock a').evaluateAll(links=>links.map(link=>link.getAttribute('href')));assert.equal(paths[0],'/app/agenda');assert.equal(paths.length,4);
   await navigate(page,'/app/ajuda');assert.deepEqual(await page.locator('.bottom-dock a').evaluateAll(links=>links.map(link=>link.getAttribute('href'))),paths);
   observations.mobile_shortcuts=paths;
 });
 await check('private ciphertext survives a real browser restart before app bootstrap, then the account returns online',async()=>{
   await navigate(page,'/app/servicos');
   await eventually(async()=>(await storageMetadata(page)).some(row=>row.domain==='oper'&&row.action==='catalog'),'private catalog ciphertext');
   const stored=await storageMetadata(page);assert.ok(stored.length>0);assert.ok(stored.every(row=>row.hasCipher&&!row.plaintext));
   await writeFile(path.join(evidence,'app-storage-metadata.json'),JSON.stringify(stored,null,2));
   await context.close();context=await chromium.launchPersistentContext(profile,launch);const reopened=await context.newPage();observe(reopened);reopened.setDefaultTimeout(15000);
   // This real static document cannot bootstrap Auth or replace cache rows before inspection.
   await reopened.goto('http://127.0.0.1:5173/offline.html',{waitUntil:'domcontentloaded'});
   const restored=await storageMetadata(reopened);
   for(const row of stored)assert.ok(restored.some(item=>item.id===row.id&&item.cipher_sha256===row.cipher_sha256));
   observations.storage_restart={before:stored.length,after_before_bootstrap:restored.length,ciphertext_preserved:true};
   await navigate(reopened,'/app/servicos');assert.ok((await reopened.locator('#main').innerText()).includes('Serviços e disponibilidade'));
   assert.deepEqual(await reopened.locator('.bottom-dock a').evaluateAll(links=>links.map(link=>link.getAttribute('href'))),observations.mobile_shortcuts);
 });
 assert.deepEqual(pageErrors,[]);
}catch(error){results.push({name:current,status:'failed',message:error.message,stack:error.stack});process.exitCode=1;console.error(error.message);if(context){const page=context.pages().at(-1);if(page&&!page.isClosed()){observations.failure_timings=await routeTimings(page).catch(()=>null);await writeFile(path.join(evidence,'app-failure-text.txt'),await page.locator('body').innerText({timeout:5000}).catch(()=>''));await writeFile(path.join(evidence,'app-failure-dom.html'),await page.content().catch(()=>''));await page.screenshot({path:path.join(evidence,'app-failure.png'),fullPage:true,timeout:5000}).catch(()=>{});}}}
finally{if(context)await context.close();if(browser)await browser.close();fixture.kill();appServer.kill();await rm(profile,{recursive:true,force:true});await writeFile(path.join(evidence,'app-browser.json'),JSON.stringify({environment:`Chromium desktop and mobile viewport; ${appMode==='dist'?'production build served locally':'Vite development server'}; actual BFF and PostgreSQL; Supabase Auth simulated; synthetic data only`,mode:appMode,recorded_at:new Date().toISOString(),limitations:['Route readiness timings are local observations, not production CDN benchmarks. The Vite diagnostic is preserved separately.','WhatsApp links are prepared and reviewed but no external messages are sent.','Browser restart verifies stored ciphertext before application bootstrap; restoring the authenticated workspace uses online session validation.'],tests:results,pageErrors,httpErrors,requestFailures,browserConsole,publicEvents,observations},null,2));await writeFile(path.join(evidence,'app-servers.log'),logs.join(''));console.log(JSON.stringify({passed:results.filter(r=>r.status==='passed').length,failed:results.filter(r=>r.status==='failed').length,pageErrors:pageErrors.length}));}
