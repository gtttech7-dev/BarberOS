import {persistentPayloadAllowed} from './cache-policy.ts';
import {PRIVATE_ENTRY_BUDGET,PRIVATE_ENTRY_OVERHEAD,privateEvictions,type BudgetRow} from './storage-budgets.ts';
export {PRIVATE_ACCOUNT_BUDGET,PRIVATE_GLOBAL_BUDGET,PRIVATE_ENTRY_BUDGET} from './storage-budgets.ts';
import type {LocalCacheGrant} from '../../shared/contracts.ts';

// Only ciphertext and non-personal routing metadata are written to IndexedDB.
// Decryption material is imported after an online session check and kept in RAM.
const DB_NAME='barberos-smart-private-v1';
const STORE='entries',META='revisions',BUDGET_INDEX='budget-metadata';
const BUDGET_FIELDS=['account','scope','schema','until','lastUsed','bytes','domain','action','query'];
export type StoragePreference='disabled'|'trusted'|'shared';
type GrantState={scope:string;account:string;root:CryptoKey;issuedAt:number;expiresAt:number;started:number;wallStarted:number;generation:number};
type Entry={id:string;scope:string;account:string;domain:string;action:string;query:string;unit:string;schema:1;until:number;lastUsed:number;bytes:number;iv:Uint8Array;cipher:ArrayBuffer};
type Snapshot<T>={value:T;until:number;observedAt:number};
let grant:GrantState|null=null,epoch=0,enabled=false,dbPromise:Promise<IDBDatabase>|null=null;
let lastAccount='',failure='',readHits=0,readMisses=0,writes=0;
let preference:StoragePreference='disabled';
const keyCache=new Map<string,Promise<CryptoKey>>();
type Invalidation={domain?:string;action?:string};
const invalidationListeners=new Set<(change?:Invalidation)=>void>();
let broadcast:BroadcastChannel|null=null;
let localQueue:Promise<unknown>=Promise.resolve();
let invalidationWork:Promise<unknown>=Promise.resolve();
const encode=(value:string)=>new TextEncoder().encode(value);
const monotonic=()=>typeof performance==='undefined'?Date.now():performance.now();
function queue<T>(work:()=>Promise<T>):Promise<T>{const result=localQueue.then(work,work);localQueue=result.catch(()=>{});return result;}
export function getStoragePreference(userId:string):StoragePreference {try{const raw=localStorage.getItem('barberos:private-storage:v1:'+userId);return raw==='trusted'||raw==='shared'?raw:'disabled';}catch{return 'disabled';}}
export function setStoragePreference(userId:string,value:StoragePreference){preference=value;try{localStorage.setItem('barberos:private-storage:v1:'+userId,value);}catch{/* Memory-only remains usable. */}enabled=value==='trusted';if(enabled){try{if(typeof navigator!=='undefined'&&navigator.storage?.persist)void navigator.storage.persist().catch(()=>{});}catch{/* The browser retains control. */}}if(!enabled){lockLocalCache();void purgePrivateCache();}dispatchStorageChange();}
function dispatchStorageChange(){if(typeof window!=='undefined')window.dispatchEvent(new Event('barberos-storage-change'));}
function connectChannel(){if(broadcast||typeof window==='undefined'||typeof BroadcastChannel==='undefined')return;try{broadcast=new BroadcastChannel('barberos-private-cache-events-v1');broadcast.onmessage=event=>{const v=event.data as {type?:string;scope?:string;account?:string;domain?:string;action?:string};if(!v||!['invalidate','purge','lock'].includes(v.type??''))return;if(v.type==='purge'||v.type==='lock'){lockLocalCache(false);for(const fn of invalidationListeners)fn();return;}if(v.scope&&v.scope===grant?.scope)for(const fn of invalidationListeners)fn({domain:v.domain,action:v.action});};}catch{/* cross-tab signals are optional; leases still apply. */}}
export function subscribeLocalInvalidation(fn:(change?:Invalidation)=>void){invalidationListeners.add(fn);return()=>{invalidationListeners.delete(fn)};}
function live():GrantState|null {const current=grant;if(!current||!enabled)return null;const elapsed=Math.max(0,monotonic()-current.started);if(elapsed>current.expiresAt-current.issuedAt||Math.abs((Date.now()-current.wallStarted)-elapsed)>15_000){lockLocalCache(false);return null;}return current;}
export function hasLocalAuthorization(){return live()!==null;}
export function serverCacheTime(){const current=live();return current?current.issuedAt+Math.max(0,monotonic()-current.started):null;}
export function lockLocalCache(signal=false){epoch++;grant=null;keyCache.clear();if(signal){connectChannel();broadcast?.postMessage({type:'lock'});}}
function fromBase64Url(value:string){const binary=atob(value.replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from(binary,c=>c.charCodeAt(0));}
export async function authorizeLocalCache(next:LocalCacheGrant|undefined,userId:string){
 let timer:ReturnType<typeof setTimeout>|undefined;
 const work=authorizeStorage(next,userId);
 const expected=epoch;
 try {
  await Promise.race([work,new Promise<void>(resolve=>{
   timer=setTimeout(()=>{if(epoch===expected)lockLocalCache();resolve();},3500);
  })]);
 } finally {clearTimeout(timer);}
}
async function authorizeStorage(next:LocalCacheGrant|undefined,userId:string){
 const request=++epoch;grant=null;keyCache.clear();preference=getStoragePreference(userId);enabled=preference==='trusted';connectChannel();
 if(!next||preference!=='trusted'){await purgePrivateCache();return;}
 if(next.schema!==1||!/^[a-f0-9]{64}$/.test(next.scope)||!/^[a-f0-9]{64}$/.test(next.account)||!Number.isFinite(next.issuedAt)||!Number.isFinite(next.expiresAt)||next.expiresAt<=next.issuedAt||next.expiresAt-next.issuedAt>300_000||!globalThis.crypto?.subtle)return;
 try{
  const raw=fromBase64Url(next.key);if(raw.byteLength!==32)return;
  const root=await crypto.subtle.importKey('raw',raw,'HKDF',false,['deriveKey']);raw.fill(0);
  if(request!==epoch)return;
  const previous=lastAccount;lastAccount=next.account;
  await queue(async()=>{await removeEntries(e=>e.account!==next.account||e.scope!==next.scope);});
  if(request!==epoch)return;
  if(previous&&previous!==next.account)for(const fn of invalidationListeners)fn();
  grant={scope:next.scope,account:next.account,root,issuedAt:next.issuedAt,expiresAt:next.expiresAt,started:monotonic(),wallStarted:Date.now(),generation:request};
  failure='';dispatchStorageChange();
 }catch{failure='Persistência indisponível. O sistema continuará usando memória e conexão segura.';dispatchStorageChange();}
}
async function database(){
 if(!globalThis.indexedDB)throw new Error('unavailable');
 if(!dbPromise)dbPromise=new Promise<IDBDatabase>((resolve,reject)=>{const request=indexedDB.open(DB_NAME,2);let settled=false;const fail=(error:unknown)=>{if(settled)return;settled=true;clearTimeout(timeout);reject(error);};const timeout=setTimeout(()=>fail(new Error('blocked')),2000);request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains(STORE)){const store=db.createObjectStore(STORE,{keyPath:'id'});store.createIndex('account','account');store.createIndex('scope','scope');}if(!db.objectStoreNames.contains(META))db.createObjectStore(META,{keyPath:'id'});const store=request.transaction!.objectStore(STORE);if(!store.indexNames.contains(BUDGET_INDEX))store.createIndex(BUDGET_INDEX,BUDGET_FIELDS);};request.onsuccess=()=>{clearTimeout(timeout);const db=request.result;if(settled){db.close();return;}settled=true;db.onversionchange=()=>{db.close();dbPromise=null;lockLocalCache(false);};resolve(db);};request.onerror=()=>fail(request.error??new Error('storage'));request.onblocked=()=>fail(new Error('blocked'));}).catch(error=>{dbPromise=null;throw error;});
 return dbPromise;
}
function requestResult<T>(request:IDBRequest<T>):Promise<T>{return new Promise((resolve,reject)=>{request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error??new Error('storage'));});}
// Key-only cursor: expanding the cache must not deserialize gigabytes of ciphertext
// on every write, cleanup, or status check.
function metadataRows(store:IDBObjectStore):Promise<BudgetRow[]>{return new Promise((resolve,reject)=>{const rows:BudgetRow[]=[];const request=store.index(BUDGET_INDEX).openKeyCursor();request.onsuccess=()=>{const cursor=request.result;if(!cursor){const count=store.count();count.onsuccess=()=>count.result===rows.length?resolve(rows):reject(new Error('Invalid cache metadata'));count.onerror=()=>reject(count.error);return;}const [account,scope,schema,until,lastUsed,bytes,domain,action,query]=cursor.key as [string,string,number,number,number,number,string,string,string];rows.push({id:String(cursor.primaryKey),account,scope,schema,until,lastUsed,bytes,domain,action,query});cursor.continue();};request.onerror=()=>reject(request.error??new Error('storage'));});}
function transactionDone(transaction:IDBTransaction){return new Promise<void>((resolve,reject)=>{transaction.oncomplete=()=>resolve();transaction.onerror=()=>reject(transaction.error??new Error('storage'));transaction.onabort=()=>reject(transaction.error??new Error('aborted'));});}
async function digest(value:string){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',encode(value)))).map(x=>x.toString(16).padStart(2,'0')).join('');}
async function descriptor(scope:string,domain:string,action:string,params:unknown){const serialized=JSON.stringify(params);const query=await digest(domain+'|'+action+'|'+serialized);const p=params&&typeof params==='object'?params as Record<string,unknown>:{};const unit=await digest(String(p.unit_id??p.organization_id??'scope'));return {id:scope+':'+query,query,unit};}
function aad(row:Pick<Entry,'id'|'scope'|'domain'|'action'|'unit'|'schema'|'until'>){return encode(JSON.stringify([row.schema,row.id,row.scope,row.domain,row.action,row.unit,row.until]));}
function unitKey(state:GrantState,unit:string){if(live()!==state)return Promise.reject(new Error('cache authorization changed'));const cacheKey=state.generation+':'+state.scope+':'+unit;let key=keyCache.get(cacheKey);if(!key){key=crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:encode(state.scope),info:encode('barberos:private-cache:unit:v1:'+unit)},state.root,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);keyCache.set(cacheKey,key);}return key;}
async function removeEntries(matches:(entry:BudgetRow)=>boolean){try{const db=await database();const tx=db.transaction(STORE,'readwrite');const done=transactionDone(tx);void done.catch(()=>{});const store=tx.objectStore(STORE);try{for(const row of await metadataRows(store))if(matches(row))store.delete(row.id);}catch{store.clear();}await done;}catch{/* A denied or corrupt database cannot unlock any data. */}}
export async function purgePrivateCache(){lockLocalCache(false);connectChannel();broadcast?.postMessage({type:'purge'});for(const fn of invalidationListeners)fn();await queue(async()=>{try{const db=await database();const tx=db.transaction([STORE,META],'readwrite');const done=transactionDone(tx);tx.objectStore(STORE).clear();tx.objectStore(META).clear();await done;}catch{/* Fallback does not depend on storage availability. */}});dispatchStorageChange();}
export async function privateRevision(domain:string,action:string,params:unknown):Promise<string>{await invalidationWork;await localQueue;const state=live();if(!state)return '';try{const desc=await descriptor(state.scope,domain,action,params);const db=await database();const tx=db.transaction(META,'readonly');const keys=[state.scope+'|generation',state.scope+'|'+domain,state.scope+'|'+domain+'|'+action,state.scope+'|q|'+desc.query];const values=await Promise.all(keys.map(id=>requestResult(tx.objectStore(META).get(id))));return values.map(v=>v?.value??0).join(':');}catch{return '';}}
export function invalidatePrivateCache(domain:string,action?:string,params?:unknown):Promise<void>{const state=grant;if(!state)return Promise.resolve();const work=(async()=>{const scope=state.scope;const query=params===undefined?undefined:(await descriptor(scope,domain,action??'',params)).query;await queue(async()=>{try{const db=await database();const tx=db.transaction([STORE,META],'readwrite');const done=transactionDone(tx);void done.catch(()=>{});const id=query?scope+'|q|'+query:scope+'|'+domain+(action?'|'+action:'');const meta=tx.objectStore(META);const revision=meta.get(id);revision.onsuccess=()=>{meta.put({id,value:Number(revision.result?.value??0)+1});const count=meta.count();count.onsuccess=()=>{if(count.result>10240){meta.clear();meta.put({id:scope+'|generation',value:crypto.randomUUID()});tx.objectStore(STORE).clear();}};};const store=tx.objectStore(STORE);try{for(const entry of await metadataRows(store))if(entry.scope===scope&&entry.domain===domain&&(!action||entry.action===action)&&(!query||entry.query===query))store.delete(entry.id);}catch{store.clear();}await done;}catch{failure='O cache local foi ignorado por uma falha de armazenamento.';}});connectChannel();broadcast?.postMessage({type:'invalidate',scope,domain,action});})();invalidationWork=Promise.all([invalidationWork,work]).catch(()=>{});return work;}
export async function readPrivateCache<T>(domain:string,action:string,params:unknown):Promise<Snapshot<T>|null>{
 await invalidationWork;await localQueue;const state=live();if(!state){readMisses++;return null;}
 try{const desc=await descriptor(state.scope,domain,action,params);const db=await database();const tx=db.transaction(STORE,'readonly');const row=await requestResult(tx.objectStore(STORE).get(desc.id)) as Entry|undefined;const now=serverCacheTime();if(!row||now===null||row.until<=now||row.schema!==1||row.scope!==state.scope||row.account!==state.account||row.unit!==desc.unit||row.domain!==domain||row.action!==action){readMisses++;return null;}
  const plaintext=await crypto.subtle.decrypt({name:'AES-GCM',iv:new Uint8Array(row.iv),additionalData:aad(row)},await unitKey(state,row.unit),row.cipher);
  if(live()!==state){readMisses++;return null;}
  const payload=JSON.parse(new TextDecoder().decode(plaintext)) as {value:T;observedAt:number};
  if(!Number.isFinite(payload.observedAt)||payload.observedAt>now+1000)throw new Error('invalid payload');
  readHits++;void queue(async()=>{try{if(live()!==state)return;const store=(await database()).transaction(STORE,'readwrite').objectStore(STORE);const current=store.get(row.id);current.onsuccess=()=>{if(current.result&&current.result.until===row.until)store.put({...current.result,lastUsed:now});};}catch{/* LRU metadata is best-effort. */}});
  return {value:payload.value,until:row.until,observedAt:payload.observedAt};
 }catch{readMisses++;if(live()!==state)return null;failure='Um cache local inválido foi descartado; os dados serão consultados online.';await removeEntries(e=>e.scope===state.scope&&e.domain===domain&&e.action===action);return null;}
}
export async function writePrivateCache(domain:string,action:string,params:unknown,value:unknown,ttl:number,revision:string,observedAt?:number){
 const state=live(),now=serverCacheTime();if(!state||now===null||ttl<=0||!revision||!persistentPayloadAllowed(domain,action,value))return;
 try{
  const desc=await descriptor(state.scope,domain,action,params);const raw=encode(JSON.stringify({value,observedAt:observedAt??now}));if(raw.byteLength>PRIVATE_ENTRY_BUDGET)return;
  const until=now+ttl,iv=crypto.getRandomValues(new Uint8Array(12));const tags={...desc,scope:state.scope,domain,action,schema:1 as const,until};
  const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(tags)},await unitKey(state,desc.unit),raw);raw.fill(0);
  if(live()!==state)return;
  await queue(async()=>{
   if(live()!==state)return;const db=await database();const tx=db.transaction([STORE,META],'readwrite');const done=transactionDone(tx);void done.catch(()=>{});const meta=tx.objectStore(META),store=tx.objectStore(STORE);const ids=[state.scope+'|generation',state.scope+'|'+domain,state.scope+'|'+domain+'|'+action,state.scope+'|q|'+desc.query];
   const revs=await Promise.all(ids.map(id=>requestResult(meta.get(id))));if(revs.map(v=>v?.value??0).join(':')!==revision){tx.abort();await done.catch(()=>{});return;}
   const entry:Entry={...tags,account:state.account,lastUsed:now,bytes:cipher.byteLength+PRIVATE_ENTRY_OVERHEAD-16,iv,cipher};
   let all:BudgetRow[];try{all=await metadataRows(store);}catch{store.clear();all=[];}
   for(const id of privateEvictions(all,entry,now))store.delete(id);
   store.put(entry);await done;writes++;
  });
 }catch{if(live()!==state)return;failure='Sem espaço ou permissão para cache local. O acesso online continua disponível.';dispatchStorageChange();}
}
export async function localStorageStatus(){let bytes=0,entries=0;try{const all=await metadataRows((await database()).transaction(STORE,'readonly').objectStore(STORE));entries=all.length;bytes=all.reduce((n,e)=>n+e.bytes,0);}catch{/* no persistence */}return {preference,available:!!globalThis.indexedDB&&!!globalThis.crypto?.subtle,authorized:hasLocalAuthorization(),entries,bytes,hits:readHits,misses:readMisses,writes,notice:failure};}
