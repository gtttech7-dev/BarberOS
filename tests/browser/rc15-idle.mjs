// Thirty real minutes of idle observation, with two tabs and a separate mobile profile.
// Does not accelerate clocks, call production, or reload pages while measuring.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir,writeFile,mkdtemp,rm,cp,symlink,readFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
const root=fileURLToPath(new URL('../../',import.meta.url));
const rc14Root=process.env.RC14_ROOT&&path.resolve(process.env.RC14_ROOT);
if(!rc14Root)throw new Error('RC14_ROOT must point to the local RC14 production source.');
const evidence=path.join(root,'docs/RC15/evidence');await mkdir(evidence,{recursive:true});
const startedAt=new Date().toISOString(),runs=[],logs=[];const abort=new AbortController();
const launch={headless:true};
if(process.env.RC15_CHROMIUM_MODULE){const module=await import(pathToFileURL(path.resolve(process.env.RC15_CHROMIUM_MODULE)).href);launch.executablePath=await module.default.executablePath();launch.args=module.default.args.filter(arg=>!arg.startsWith('--disable-web-security'));}
async function persist(){await writeFile(path.join(evidence,'idle-real.json'),JSON.stringify({started_at:startedAt,updated_at:new Date().toISOString(),synthetic:true,clock:'real elapsed time; no acceleration',planned_duration_ms:1800000,conditions:'Two desktop tabs sharing one Chromium profile, plus a separate mobile viewport Chromium profile using the synthetic manager account per release. Versions run concurrently on separate loopback ports. Auth transport simulated; actual release BFF and SQL RPCs.',limitations:['Vite local timing and synthetic data; no billed egress or monthly extrapolation.','Separate browser profiles model isolated storage, not physical mobile hardware.','Both releases use the same current synthetic PostgreSQL schema.','RC15 source is copied at startup so concurrent code edits do not trigger hot reload during idle measurement.','Visibility states are recorded; the app may legitimately skip background-tab session refresh.'],runs},null,2));}
const ready=(child,marker)=>new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('Startup timeout '+marker)),60000);child.stdout.on('data',data=>{logs.push(data.toString());if(String(data).includes(marker)){clearTimeout(timer);resolve();}});child.stderr.on('data',data=>logs.push(data.toString()));child.on('exit',code=>{clearTimeout(timer);reject(new Error('Child exited '+code));});});
const stop=child=>new Promise(resolve=>{if(!child||child.exitCode!==null){resolve();return;}const timer=setTimeout(()=>{child.kill('SIGKILL');resolve();},3000);child.once('exit',()=>{clearTimeout(timer);resolve();});child.kill('SIGTERM');});
async function snapshotSource(source,target){await mkdir(target,{recursive:true});for(const name of ['src','server','shared','public','index.html','vite.config.ts','package.json','tsconfig.json'])await cp(path.join(source,name),path.join(target,name),{recursive:true});await symlink(path.join(root,'node_modules'),path.join(target,'node_modules'),'dir');const hashes={};async function visit(dir){for(const entry of(await readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const abs=path.join(dir,entry.name);if(entry.isDirectory())await visit(abs);else if(entry.isFile())hashes[path.relative(target,abs)]=createHash('sha256').update(await readFile(abs)).digest('hex');}}for(const name of ['src','server','shared'])await visit(path.join(target,name));return {sha256:createHash('sha256').update(JSON.stringify(hashes)).digest('hex'),files:hashes};}
async function settle(page){await page.waitForLoadState('networkidle');await page.waitForTimeout(200);}
async function signIn(page,origin,release,email='owner-a@example.invalid'){
 await page.goto(origin+'/login');await page.getByLabel('E-mail',{exact:true}).fill(email);await page.getByLabel('Senha',{exact:true}).fill('TesteRC15!2026');await page.getByRole('button',{name:'Entrar',exact:true}).click();
 const heading=page.getByRole('heading',{name:release==='rc15'?'Termos, privacidade e este dispositivo':'Termos e privacidade',exact:true});await Promise.race([heading.waitFor(),page.locator('#main').waitFor()]);
 if(await heading.isVisible()){
  for(const label of release==='rc15'?['Li e concordo com os Termos de Uso do BarberOS.','Li e estou ciente da Política de Privacidade e das informações sobre o tratamento de dados pessoais.','Li e aceito as condições de armazenamento local necessário ao funcionamento e à segurança do BarberOS neste dispositivo, descritas na Política de Cookies e Armazenamento Local.']:['Aceito os Termos de Uso.','Confirmo ciência da Política de Privacidade.','Confirmo ciência sobre cookies e armazenamento local.'])await page.getByLabel(label,{exact:true}).check();
  if(release==='rc15')await page.getByLabel('Permitir cache privado criptografado neste dispositivo pessoal.',{exact:true}).check();
  await page.getByRole('button',{name:release==='rc15'?'Continuar':'Aceitar e continuar',exact:true}).click();
 }
 await page.locator('#main').waitFor();await settle(page);
}
async function run(release,source,webPort,apiPort){
 const temp=await mkdtemp(path.join(tmpdir(),'barberos-idle-'+release+'-'));const sourceCopy=path.join(temp,'source');
 const version=await snapshotSource(source,sourceCopy);
 const result={release,status:'starting',source:release==='rc14'?'05aad95fc5abdf20cc4d64855ae8171dce3546e1':'RC15 working snapshot with customer pagination',source_fingerprint:version.sha256,web_port:webPort,api_port:apiPort,snapshots:[],requests:[],errors:[]};runs.push(result);await writeFile(path.join(evidence,'idle-'+release+'-source-manifest.json'),JSON.stringify(version,null,2));await persist();
 const origin='http://127.0.0.1:'+webPort,apiOrigin='http://127.0.0.1:'+apiPort;
 const env={...process.env,BARBEROS_TEST_ORIGIN:origin,BARBEROS_TEST_API_PORT:String(apiPort),BARBEROS_TEST_SOURCE_ROOT:sourceCopy,BARBEROS_TEST_RELEASE:release,BARBEROS_BENCH_SOURCE_ROOT:sourceCopy,BARBEROS_BENCH_WEB_PORT:String(webPort)};
 let desktop,mobile,measuring=false;const pages=[];const bodies=new Set();
 const fixture=spawn(process.execPath,['--experimental-strip-types','tests/isolated-db/http-harness.mjs'],{cwd:root,env,stdio:['ignore','pipe','pipe']});const vite=spawn(process.execPath,['tests/browser/benchmark-vite.mjs'],{cwd:root,env,stdio:['ignore','pipe','pipe']});
 function observe(page,label){page.setDefaultTimeout(20000);pages.push({page,label});const requests=new Map();page.on('pageerror',e=>{if(measuring)result.errors.push({device:label,type:'javascript',message:e.message});});page.on('request',r=>{if(!measuring||!r.url().includes('/api/'))return;let data;try{data=r.postDataJSON();}catch{}const item={device:label,path:new URL(r.url()).pathname,action:data?.action||null,at:new Date().toISOString()};result.requests.push(item);requests.set(r,item);});page.on('response',response=>{const item=requests.get(response.request());if(!item)return;const work=(async()=>{item.status=response.status();try{item.response_bytes=(await response.body()).length;}catch(e){item.measurement_error=e.message;}if(item.status>=400)result.errors.push({device:label,type:'http',path:item.path,status:item.status});})();bodies.add(work);work.finally(()=>bodies.delete(work));});page.on('requestfailed',r=>{const item=requests.get(r);if(item)result.errors.push({device:label,type:'network',path:item.path,message:r.failure()?.errorText});});}
 async function route(page,pathname,marker){await page.goto(origin+pathname);await page.waitForFunction(marker=>document.querySelector('#main')?.textContent?.includes(marker),marker);await settle(page);assert.equal(await page.locator('#main [role="alert"]').count(),0);}
 try{
  await Promise.all([ready(fixture,'LOCAL_FIXTURE_READY'),ready(vite,'BENCHMARK_VITE_READY')]);
  desktop=await chromium.launchPersistentContext(path.join(temp,'desktop'),{...launch,viewport:{width:1440,height:1000}});const first=await desktop.newPage();observe(first,'desktop_tab_1');await signIn(first,origin,release);await route(first,'/app/servicos','Corte de teste');
  const second=await desktop.newPage();observe(second,'desktop_tab_2');await route(second,'/app/clientes','Cliente');
  mobile=await chromium.launchPersistentContext(path.join(temp,'mobile'),{...launch,viewport:{width:390,height:844},isMobile:true,hasTouch:true});const small=await mobile.newPage();observe(small,'mobile_separate_profile');await signIn(small,origin,release,'manager-a@example.invalid');await route(small,'/app/estoque','Pomada de teste');
  await first.bringToFront();await small.bringToFront();
  const reset=await fetch(apiOrigin+'/__fixture/control',{method:'POST',headers:{'Content-Type':'application/json','x-barberos-fixture':'local-test'},body:JSON.stringify({action:'reset_metrics'})});assert.equal((await reset.json()).ok,true);
  const begin=performance.now();result.measurement_started_at=new Date().toISOString();result.status='measuring';measuring=true;
  async function capture(label){await Promise.allSettled([...bodies]);const server=await(await fetch(apiOrigin+'/__fixture/metrics')).json();const devices=await Promise.all(pages.map(async({page,label:device})=>({device,visibility:await page.evaluate(()=>document.visibilityState),url:new URL(page.url()).pathname,root_nonempty:(await page.locator('#main').innerText()).trim().length>0})));const snapshot={label,observed_at:new Date().toISOString(),elapsed_ms:Math.round(performance.now()-begin),browser_requests:result.requests.length,response_bytes:result.requests.reduce((n,x)=>n+(x.response_bytes||0),0),server,devices,error_count:result.errors.length};result.snapshots.push(snapshot);await persist();console.log('IDLE_SNAPSHOT',release,JSON.stringify({label,elapsed_ms:snapshot.elapsed_ms,http:snapshot.browser_requests,bytes:snapshot.response_bytes,rpc:server.rpcCalls,auth:server.authCalls,errors:snapshot.error_count}));}
  await capture('start');
  for(const minutes of [5,10,15,20,25,30]){const label=minutes+'_minutes',target=minutes*60000,delay=target-(performance.now()-begin);await new Promise((resolve,reject)=>{const timer=setTimeout(resolve,Math.max(0,delay));abort.signal.addEventListener('abort',()=>{clearTimeout(timer);reject(new Error('Idle measurement interrupted'));},{once:true});});await capture(label);}
  measuring=false;result.status=result.errors.length?'completed_with_errors':'passed';
 }catch(error){measuring=false;result.status='failed';result.error=error.message;for(const {page,label}of pages){await writeFile(path.join(evidence,'idle-'+release+'-'+label+'-failure.txt'),await page.locator('body').innerText().catch(()=>''));await page.screenshot({path:path.join(evidence,'idle-'+release+'-'+label+'-failure.png'),fullPage:true}).catch(()=>{});}console.error('IDLE_FAILED',release,error.message);}
 finally{if(desktop)await desktop.close();if(mobile)await mobile.close();await stop(vite);await stop(fixture);await rm(temp,{recursive:true,force:true});await persist();}
}
for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>abort.abort());
const progress=setInterval(()=>console.log('IDLE_PROGRESS',new Date().toISOString(),JSON.stringify(runs.map(r=>({release:r.release,status:r.status,checkpoints:r.snapshots.length})))),60000);
try{await Promise.all([run('rc14',rc14Root,5185,8785),run('rc15',root,5186,8786)]);}finally{clearInterval(progress);await persist();await writeFile(path.join(evidence,'idle-servers.log'),logs.join(''));console.log('IDLE_RESULT',JSON.stringify(runs.map(r=>({release:r.release,status:r.status,checkpoints:r.snapshots.length}))));if(runs.some(r=>r.status!=='passed'))process.exitCode=1;}
