"""Focused real Chromium cache verification, without npm install.
Requires Python Playwright, Node 22 and installed Chromium. No hosted data.
Synthetic metadata reaches budget boundaries without reserving 1+ GiB on disk.
"""
from pathlib import Path
from tempfile import TemporaryDirectory
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from functools import partial
import json, os, shutil, subprocess
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parents[2]
modules=['storage-budgets','cache-policy','smart-local-storage','public-catalog-cache','query-cache']
with TemporaryDirectory(prefix='barberos-cache-test-') as directory:
    local=Path(directory)
    lib=local/'src/lib';lib.mkdir(parents=True)
    for module in modules:
        source=root/'src/lib'/f'{module}.ts'
        result=subprocess.check_output(['node','--disable-warning=ExperimentalWarning','--input-type=module','-e',"import {readFileSync} from 'node:fs';import {stripTypeScriptTypes} from 'node:module';process.stdout.write(stripTypeScriptTypes(readFileSync(process.argv[1],'utf8')))",str(source)])
        (lib/f'{module}.ts').write_bytes(result)
    shutil.copyfile(root/'public/sw.js',local/'sw.js')
    (local/'index.html').write_text('<!doctype html><title>BarberOS synthetic verification</title><main>Fixture</main>')
    (local/'assets').mkdir();(local/'assets'/'real-test.js').write_text('export const value=1;')
    class Handler(SimpleHTTPRequestHandler):
        extensions_map={**SimpleHTTPRequestHandler.extensions_map,'.ts':'application/javascript'}
        def log_message(self,*args): pass
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=directory))
    Thread(target=server.serve_forever,daemon=True).start()
    origin=f'http://127.0.0.1:{server.server_port}'
    passed=[]
    try:
        with sync_playwright() as p:
            browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox','--disable-dev-shm-usage'])
            page=browser.new_page();page.goto(origin)
            page.evaluate('''async()=>{window.engine=await import('/src/lib/smart-local-storage.ts');window.pub=await import('/src/lib/public-catalog-cache.ts');window.budget=await import('/src/lib/storage-budgets.ts');window.openDb=async name=>new Promise((resolve,reject)=>{const r=indexedDB.open(name);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});window.authorize=async(scope='b',account='a')=>{let now=Date.now();engine.setStoragePreference('synthetic','trusted');await engine.authorizeLocalCache({schema:1,scope:scope.repeat(64),account:account.repeat(64),key:btoa('x'.repeat(32)).replace(/=+$/,''),issuedAt:now,expiresAt:now+300000},'synthetic')};window.put=async(params,value)=>engine.writePrivateCache('oper','catalog',params,value,300000,await engine.privateRevision('oper','catalog',params));}''')
            def check(name,expression):
                value=page.evaluate(expression)
                assert value is True,(name,value)
                passed.append(name);print('PASS',name,flush=True)
            check('v1 upgrade and authenticated AES-GCM entry of 1 MiB', '''async()=>{await new Promise((resolve,reject)=>{const r=indexedDB.open('barberos-smart-private-v1',1);r.onupgradeneeded=()=>{const s=r.result.createObjectStore('entries',{keyPath:'id'});s.createIndex('account','account');s.createIndex('scope','scope');r.result.createObjectStore('revisions',{keyPath:'id'})};r.onsuccess=()=>{r.result.close();resolve()};r.onerror=()=>reject(r.error)});await authorize();const params={page:'first'};await put(params,{value:'x'.repeat(1048576)});const result=await engine.readPrivateCache('oper','catalog',params);const db=await openDb('barberos-smart-private-v1');const ok=db.version===2&&db.transaction('entries').objectStore('entries').indexNames.contains('budget-metadata');db.close();return ok&&result?.value.value.length===1048576;}''')
            check('750 MiB account eviction via indexed metadata and genuine encrypted write', '''async()=>{const db=await openDb('barberos-smart-private-v1');await new Promise((resolve,reject)=>{const tx=db.transaction('entries','readwrite'),s=tx.objectStore('entries'),r=s.getAll();r.onsuccess=()=>{const seed=r.result[0];for(let i=0;i<150;i++)s.put({...seed,id:'fixture-'+i,query:'fixture-'+i,lastUsed:Date.now()-200000+i,bytes:5*1048576,cipher:new Uint8Array([0]).buffer})};tx.oncomplete=resolve;tx.onerror=reject});db.close();const params={page:'next'};await put(params,{value:'fresh'});const status=await engine.localStorageStatus();const fresh=await engine.readPrivateCache('oper','catalog',params);return status.bytes<=750*1048576&&status.entries<152&&fresh?.value.value==='fresh';}''')
            check('scope change removes old ciphertext and locks old cache', '''async()=>{await authorize('c','d');const status=await engine.localStorageStatus();return status.entries===0&&(await engine.readPrivateCache('oper','catalog',{page:'first'}))===null;}''')
            check('public catalog above former 128 KiB entry limit', '''async()=>{const value={unit:{slug:'demo'},page:{description:'x'.repeat(500000)},services:[],professionals:[],assignments:[],hours:[]};await pub.writePublicCatalog('demo',value,0,Date.now()+45000);const snapshot=await pub.readPublicCatalog('demo');return snapshot?.entry?.value.page.description.length===500000;}''')
            check('service worker caches a genuine public static response', '''async()=>{await navigator.serviceWorker.register('/sw.js');await navigator.serviceWorker.ready;if(!navigator.serviceWorker.controller)await new Promise(resolve=>{navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true})});await (await fetch('/assets/real-test.js')).text();for(let i=0;i<60;i++){const cache=await caches.open('barberos-static-rc15-v1');const hit=await cache.match('/assets/real-test.js');if(hit)return (await hit.text())==='export const value=1;';await new Promise(r=>setTimeout(r,50));}return false;}''')
            check('500 MiB static budget evicts declared older assets', '''async()=>{const cache=await caches.open('barberos-static-rc15-v1');for(let i=0;i<56;i++)await cache.put('/assets/fixture-'+i+'.js',new Response('x',{headers:{'x-barberos-cached-at':String(Date.now()-200000+i),'x-barberos-cache-bytes':String(9*1048576)}}));await cache.delete('/assets/real-test.js');await(await fetch('/assets/real-test.js')).text();for(let i=0;i<100;i++){const keys=await cache.keys();let bytes=0;for(const key of keys){const value=await cache.match(key);bytes+=Number(value?.headers.get('x-barberos-cache-bytes')||0)}if(bytes<=500*1048576&&!(await cache.match('/assets/fixture-0.js'))&&(await cache.match('/assets/real-test.js')))return true;await new Promise(r=>setTimeout(r,50));}return false;}''')
            browser.close()
    finally:
        server.shutdown()
    print(json.dumps({'passed':len(passed),'tests':passed,'environment':'Chromium real, standalone browser modules and service worker; synthetic metadata for quota boundaries; no full application or Supabase connection.'},ensure_ascii=False))
