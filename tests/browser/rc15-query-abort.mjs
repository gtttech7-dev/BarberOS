// Actual useQuery/cmd/api with browser fetch. All responses are synthetic.
import {spawn} from 'node:child_process';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const root=fileURLToPath(new URL('../../',import.meta.url)),port=Number(process.env.RC15_QUERY_TEST_PORT??4193);
const cache=await mkdtemp(path.join(tmpdir(),'barberos-query-vite-')),results=[];
const settings={headless:true};
if(process.env.RC15_CHROMIUM_MODULE){const {default:binary}=await import(pathToFileURL(process.env.RC15_CHROMIUM_MODULE).href);settings.executablePath=await binary.executablePath();settings.args=binary.args.filter(arg=>!['--disable-web-security','--allow-running-insecure-content'].includes(arg));}
const source=`const {createServer}=await import('vite');const server=await createServer({cacheDir:${JSON.stringify(cache)},server:{host:'127.0.0.1',port:${port},strictPort:true,watch:null,hmr:false}});await server.listen();console.log('QUERY_READY');`;
const server=spawn(process.execPath,['--input-type=module','-e',source],{cwd:root,stdio:['ignore','pipe','pipe']});
let browser;
async function check(name,work){await work();results.push({name,status:'passed'});console.log('PASS '+name);}
try{
 await new Promise((resolve,reject)=>{server.stdout.on('data',data=>{if(data.toString().includes('QUERY_READY'))resolve()});server.stderr.on('data',data=>process.stderr.write(data));server.on('exit',code=>reject(new Error('Vite exit '+code)));setTimeout(()=>reject(new Error('Vite timeout')),15000).unref()});
 browser=await chromium.launch(settings);const page=await browser.newPage();page.setDefaultTimeout(10000);
 await page.route('**/api/v1/commands/**',async route=>{const body=route.request().postDataJSON(),filter=String(body.p?.filter??'');if(['initial','slow'].includes(filter)||body.action!=='catalog')await new Promise(resolve=>setTimeout(resolve,500));const status=filter==='deny403'?403:filter==='deny428'?428:200;try{await route.fulfill({status,contentType:'application/json',body:JSON.stringify(status===200?{value:filter||'write-complete'}:{error:{code:'SYNTHETIC_DENIAL',message:'Acesso recusado '+status}})});}catch{/* A legitimately aborted browser request has no response recipient. */}});
 await page.goto(`http://127.0.0.1:${port}/tests/browser/query-abort-harness.html`);await page.waitForFunction(()=>window.queryAbortReady&&window.queryAbortRequests.length>0);
 await check('StrictMode and two consumers share one HTTP request when one unmounts',async()=>{
  await page.evaluate(()=>window.queryAbort.setCount(1));await page.getByTestId('value-0').waitFor();assert.equal(await page.getByTestId('value-0').innerText(),'initial');const reads=await page.evaluate(()=>window.queryAbortRequests.filter(r=>r.filter==='initial'));assert.equal(reads.length,1);assert.equal(reads[0].hasSignal,true);assert.equal(reads[0].aborted,false);
 });
 await check('changing a filter aborts obsolete HTTP without an alert or stale rendering',async()=>{
  await page.evaluate(()=>window.queryAbort.setFilter('slow'));await page.waitForFunction(()=>window.queryAbortRequests.some(r=>r.filter==='slow'));
  await page.evaluate(()=>window.queryAbort.setFilter('fresh'));await page.waitForFunction(()=>document.querySelector('[data-testid=value-0]')?.textContent==='fresh');await page.waitForFunction(()=>window.queryAbortRequests.some(r=>r.filter==='slow'&&r.aborted));assert.equal(await page.getByRole('alert').count(),0);assert.equal(await page.getByTestId('value-0').innerText(),'fresh');
 });
 await check('real HTTP 403 and 428 remain visible authorization failures with legal gate events',async()=>{
  for(const status of [403,428]){await page.evaluate(value=>window.queryAbort.setFilter(value),'deny'+status);await page.getByRole('alert').filter({hasText:'Acesso recusado '+status}).waitFor();assert.equal(await page.getByTestId('value-0').count(),0);}assert.ok(await page.evaluate(()=>window.legalRequiredEvents>0));
 });
 await check('financial appointment and checkout writes ignore read cancellation signals',async()=>{
  await page.evaluate(()=>window.queryAbort.setCount(0));const outcome=await page.evaluate(async()=>{const values=[];for(const [domain,action] of [['finance','expense_create'],['oper','appointment_create'],['checkout','create']]){const control=new AbortController();const work=window.queryAbort.cmd(domain,action,{synthetic:true},control.signal);control.abort();window.queryAbort.clearQueryCache();values.push(await work);}return {values,writes:window.queryAbortRequests.filter(r=>r.action!=='catalog')}});assert.equal(outcome.values.length,3);assert.ok(outcome.values.every(value=>value.value==='write-complete'));assert.ok(outcome.writes.every(value=>!value.hasSignal&&!value.aborted));
 });
}catch(error){results.push({status:'failed',message:error.message,stack:error.stack});console.error(error);process.exitCode=1;}finally{if(browser)await browser.close();server.kill();await rm(cache,{recursive:true,force:true});const evidence=path.join(root,'docs/RC15/evidence');await mkdir(evidence,{recursive:true});await writeFile(path.join(evidence,'query-abort-browser.json'),JSON.stringify({environment:'Real Chromium fetch/React StrictMode; synthetic controlled HTTP responses; local Vite',tests:results},null,2));console.log(JSON.stringify({passed:results.filter(r=>r.status==='passed').length,failed:results.filter(r=>r.status==='failed').length}));}
