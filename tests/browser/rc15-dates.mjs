// Actual component, DOM accessibility tree, keyboard and mobile viewport.
// No accounts, external services or real customer data.
import {spawn} from 'node:child_process';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const root=fileURLToPath(new URL('../../',import.meta.url)),port=Number(process.env.RC15_DATE_TEST_PORT??4192);
const cache=await mkdtemp(path.join(tmpdir(),'barberos-date-vite-'));
const evidence=path.join(root,'docs/RC15/evidence'),results=[];
const settings={headless:true};
if(process.env.RC15_CHROMIUM_MODULE){const {default:binary}=await import(pathToFileURL(process.env.RC15_CHROMIUM_MODULE).href);settings.executablePath=await binary.executablePath();settings.args=binary.args.filter(arg=>!['--disable-web-security','--allow-running-insecure-content'].includes(arg));}
const source=`const {createServer}=await import('vite');const server=await createServer({cacheDir:${JSON.stringify(cache)},server:{host:'127.0.0.1',port:${port},strictPort:true,watch:null,hmr:false}});await server.listen();console.log('DATE_READY');`;
const server=spawn(process.execPath,['--input-type=module','-e',source],{cwd:root,stdio:['ignore','pipe','pipe']});
let browser;
async function check(name,work){await work();results.push({name,status:'passed'});console.log('PASS '+name);}
try{
 await new Promise((resolve,reject)=>{server.stdout.on('data',data=>{if(data.toString().includes('DATE_READY'))resolve()});server.stderr.on('data',data=>process.stderr.write(data));server.on('exit',code=>reject(new Error('Vite exit '+code)));setTimeout(()=>reject(new Error('Vite timeout')),15000).unref()});
 browser=await chromium.launch(settings);const page=await browser.newPage();page.setDefaultTimeout(10000);
 await page.goto(`http://127.0.0.1:${port}/tests/browser/date-harness.html`);await page.waitForFunction(()=>window.dateHarnessReady);
 const input=page.getByRole('textbox',{name:'Data',exact:true}),picker=page.getByLabel('Data: abrir calendário',{exact:true});
 await check('each date field has an explicit label without ISO value in its accessible name',async()=>{
  assert.equal(await input.inputValue(),'11/12/2026');assert.equal(await page.getByRole('textbox',{name:'Data de pagamento',exact:true}).count(),1);
  const snapshot=await page.locator('main').ariaSnapshot();assert.ok(snapshot.includes('textbox "Data"'));assert.equal(/textbox "[^"]*2026/.test(snapshot),false);
  const labels=await page.locator('.br-date-field').evaluateAll(fields=>fields.map(field=>{const label=field.querySelector('label'),text=field.querySelector('input[type=text]'),native=field.querySelector('input[type=date]');return {correct:label.control===text,wrapped:!!text.closest('label')||!!native.closest('label'),help:!!text.getAttribute('aria-describedby')}}));
  assert.equal(labels.length,5);assert.ok(labels.every(value=>value.correct&&!value.wrapped));assert.ok(labels[1].help);
 });
 await check('masked typing emits ISO only after a valid complete date and enforces bounds',async()=>{
  await input.fill('20122026');assert.equal(await input.inputValue(),'20/12/2026');assert.equal(await page.getByTestId('iso-value').innerText(),'2026-12-20');
  await input.fill('32122026');assert.equal(await input.evaluate(node=>node.checkValidity()),false);assert.equal(await page.getByTestId('iso-value').innerText(),'2026-12-20');
  await input.fill('01012027');assert.equal(await input.evaluate(node=>node.checkValidity()),false);
  await input.fill('22122026');await page.getByRole('button',{name:'Salvar data',exact:true}).click();assert.equal(await page.getByTestId('saved-value').innerText(),'2026-12-22');
 });
 await check('label click and keyboard navigation retain text and native calendar access',async()=>{
  await page.locator('label').filter({hasText:/^Data\*$/}).click();assert.equal(await input.evaluate(node=>node===document.activeElement),true);
  await page.keyboard.press('Tab');assert.equal(await picker.evaluate(node=>node===document.activeElement),true);
  await picker.fill('2026-12-23');assert.equal(await input.inputValue(),'23/12/2026');assert.equal(await page.getByTestId('iso-value').innerText(),'2026-12-23');
  assert.equal(await page.getByLabel('Data bloqueada: abrir calendário',{exact:true}).isDisabled(),true);
  assert.equal(await page.getByLabel('Data de referência: abrir calendário',{exact:true}).getAttribute('readonly'),'');
 });
 await check('shared Form uses the same explicit label and submits ISO',async()=>{
  const shared=page.getByRole('textbox',{name:'Vencimento',exact:true});await shared.fill('24122026');await page.getByRole('button',{name:'Salvar',exact:true}).click();assert.equal(await page.getByTestId('saved-value').innerText(),'2026-12-24');
 });
 await check('mobile viewport keeps numeric text entry and a directly operable native date input',async()=>{
  const mobile=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});await mobile.goto(`http://127.0.0.1:${port}/tests/browser/date-harness.html`);await mobile.waitForFunction(()=>window.dateHarnessReady);
  const text=mobile.getByRole('textbox',{name:'Data',exact:true}),native=mobile.getByLabel('Data: abrir calendário',{exact:true});assert.equal(await text.getAttribute('inputmode'),'numeric');
  const box=await native.boundingBox();assert.ok(box&&box.width>=40&&box.height>=40&&box.x>=0&&box.x+box.width<=390);
  await native.tap();await mobile.keyboard.press('Escape');await native.fill('2026-12-27');assert.equal(await text.inputValue(),'27/12/2026');
  assert.equal(await mobile.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await mobile.close();
 });
}catch(error){results.push({status:'failed',message:error.message,stack:error.stack});console.error(error);process.exitCode=1;}finally{if(browser)await browser.close();server.kill();await rm(cache,{recursive:true,force:true});await mkdir(evidence,{recursive:true});await writeFile(path.join(evidence,'date-accessibility-browser.json'),JSON.stringify({environment:'Actual Chromium with native date input; desktop and mobile viewport; no physical iOS device',tests:results},null,2));console.log(JSON.stringify({passed:results.filter(r=>r.status==='passed').length,failed:results.filter(r=>r.status==='failed').length}));}
