import {RAM_BUDGET,RAM_ENTRIES,RAM_ENTRY_BUDGET} from './storage-budgets.ts';
import {publicSlug,readPublicCatalog,writePublicCatalog,invalidatePublicCatalog,PUBLIC_MAX_AGE} from './public-catalog-cache.ts';
import {persistentTtl,persistentPayloadAllowed,manualSnapshot} from './cache-policy.ts';
import {readPrivateCache,writePrivateCache,privateRevision,invalidatePrivateCache,lockLocalCache,purgePrivateCache,hasLocalAuthorization,serverCacheTime,subscribeLocalInvalidation} from './smart-local-storage.ts';
// RAM and encrypted persistence share the validated authorization context.
let validatedAt=0;
const scopeClock=()=>typeof performance==='undefined'?Date.now():performance.now();
let activeUnit='';
let scope = '',
  generation = 0,
  denied = false;
const versions = new Map<string, number>();
const listeners = new Map<string, Set<() => void>>();
type Tags = { domain: string; action: string; query: string };
const values = new Map<string, Tags & { value: unknown; until: number; bytes: number; updatedAt:number }>();
const MAX_ENTRIES=RAM_ENTRIES, MAX_BYTES=RAM_BUDGET, MAX_ENTRY_BYTES=RAM_ENTRY_BUDGET;
let storedBytes = 0;
function removeValue(key: string) { const entry=values.get(key); if(entry){ storedBytes-=entry.bytes; values.delete(key); } }
function storeValue(key:string, tags:Tags, value:unknown, ttl:number, updatedAt=Date.now()) {
  let bytes:number; try { bytes = new TextEncoder().encode(JSON.stringify(value)).byteLength; } catch { return; }
  if(bytes>MAX_ENTRY_BYTES)return;
  const now=Date.now(); for(const [k,v] of values)if(v.until<=now)removeValue(k);
  removeValue(key);
  while(values.size>=MAX_ENTRIES||storedBytes+bytes>MAX_BYTES){const first=values.keys().next().value; if(first===undefined)break; removeValue(first);}
  values.set(key,{...tags,value,until:now+ttl,bytes,updatedAt}); storedBytes+=bytes;
}
type PendingRead = Tags & { promise:Promise<unknown>;controller:AbortController;consumers:number;settled:boolean };
const pending = new Map<string, PendingRead>();
const aborted=()=>new DOMException('Consulta cancelada.','AbortError');
function cancelPending(key:string,request:PendingRead,reason:unknown=aborted()){
  // Remove before aborting so an invalidation listener can start a fresh read.
  if(pending.get(key)===request)pending.delete(key);
  request.controller.abort(reason);
}
function consume<T>(key:string,request:PendingRead,signal?:AbortSignal):Promise<T>{
  if(signal?.aborted)return Promise.reject(aborted());
  request.consumers++;
  const release=()=>{
    request.consumers--;
    if(!request.settled&&request.consumers===0)queueMicrotask(()=>{
      // React StrictMode may release and reattach during the same effect cycle.
      if(!request.settled&&request.consumers===0)cancelPending(key,request);
    });
  };
  // Imperative callers remain consumers until settlement. A loader that cannot
  // abort still has its stale result excluded by the version/context checks.
  if(!signal)return (request.promise as Promise<T>).finally(release);
  return new Promise<T>((resolve,reject)=>{
    let attached=true;
    const detach=()=>{if(!attached)return false;attached=false;signal.removeEventListener('abort',onAbort);request.controller.signal.removeEventListener('abort',onSharedAbort);release();return true;};
    const onAbort=()=>{if(detach())reject(aborted());};
    const onSharedAbort=()=>{if(detach())reject(request.controller.signal.reason??aborted());};
    signal.addEventListener('abort',onAbort,{once:true});
    request.controller.signal.addEventListener('abort',onSharedAbort,{once:true});
    if(signal.aborted)onAbort();else if(request.controller.signal.aborted)onSharedAbort();
    request.promise.then(value=>{if(detach())resolve(value as T)},error=>{if(detach())reject(error)});
  });
}
const actionTag = (domain: string, action: string) => domain + '|' + action;
const queryTag = (domain: string, action: string, key: string) =>
  actionTag(domain, action) + '|' + key;
export function setQueryScope(next: string) {
  validatedAt=scopeClock();
  const wasDenied=denied;
  denied = false;
  if (next !== scope || wasDenied) {
    scope = next;
    clearQueryCache();
  }
}
export function queryScope() {
  return scope?scope+'|unit:'+activeUnit:'';
}
export function setQueryUnit(next:string){if(next!==activeUnit){activeUnit=next;clearQueryCache();}}
export function domainVersion(domain: string) {
  return generation + ':' + (versions.get(domain) ?? 0);
}
export function queryVersion(domain: string, action: string, key: string) {
  return (
    domainVersion(domain) +
    ':' +
    (versions.get(actionTag(domain, action)) ?? 0) +
    ':' +
    (versions.get(queryTag(domain, action, key)) ?? 0)
  );
}
function subscribe(tag: string, fn: () => void) {
  const group = listeners.get(tag) ?? new Set();
  listeners.set(tag, group);
  group.add(fn);
  return () => {
    group.delete(fn);
    if (!group.size) {
      listeners.delete(tag);
      if (tag.includes('|')) versions.delete(tag);
    }
  };
}
export function subscribeQuery(
  domain: string,
  action: string,
  key: string,
  fn: () => void
) {
  const clean = [
    domain,
    actionTag(domain, action),
    queryTag(domain, action, key)
  ].map((tag) => subscribe(tag, fn));
  return () => clean.forEach((f) => f());
}
export function clearQueryCache(reason?:unknown) {
  generation++;
  values.clear();
  storedBytes = 0;
  for(const [key,request] of [...pending])cancelPending(key,request,reason);
  queryTimes.clear();
  versions.clear();
  const notify = new Set(
    [...listeners.values()].flatMap((group) => [...group])
  );
  for (const fn of notify) fn();
}
export function clearOnDenied(reason?:unknown) {
  if (!denied) {
    denied = true;
    // Preserve an actual HTTP denial for active consumers before the storage
    // purge broadcasts generic invalidation signals to this and other tabs.
    clearQueryCache(reason);
    lockLocalCache(true); void purgePrivateCache();
  }
}
function invalidate(tag: string, matches: (v: Tags) => boolean) {
  if(tag==='public'||tag==='public|catalog'||tag.startsWith('public|catalog|'))void invalidatePublicCatalog();
  versions.set(tag, (versions.get(tag) ?? 0) + 1);
  for (const [k, v] of values) if (matches(v)) removeValue(k);
  for (const [k, v] of [...pending]) if (matches(v)) cancelPending(k,v);
  for (const fn of listeners.get(tag) ?? []) fn();
}
export function invalidateDomain(domain: string) {
  if(domain!=='public')void invalidatePrivateCache(domain);
  invalidate(domain, (v) => v.domain === domain);
}
export function invalidateAction(domain: string, action: string) {
  if(domain!=='public')void invalidatePrivateCache(domain,action);
  invalidate(
    actionTag(domain, action),
    (v) => v.domain === domain && v.action === action
  );
}
export function invalidateQuery(domain: string, action: string, key: string) {
  const query = queryTag(domain, action, key);
  if(domain!=='public'){try{void invalidatePrivateCache(domain,action,JSON.parse(key));}catch{/* invalidation still clears RAM */}}
  invalidate(query, (v) => v.query === query);
}
const queryTimes=new Map<string,number>();
function rememberTime(key:string,time:number){queryTimes.delete(key);queryTimes.set(key,time);while(queryTimes.size>MAX_ENTRIES){const first=queryTimes.keys().next().value;if(first===undefined)break;queryTimes.delete(first);}}
export function queryUpdatedAt(domain:string,action:string,params:unknown){return queryTimes.get(JSON.stringify([scope,domain,action,JSON.stringify(params)]));}
export function cached<T>(
  domain:string,action:string,params:unknown,ttl:number,load:(signal:AbortSignal)=>Promise<T>,force=false,signal?:AbortSignal
):Promise<T>{
 if(signal?.aborted)return Promise.reject(aborted());
 const anonymous=domain==='public'&&(action==='catalog'||action==='slots');
 const cacheAllowed=anonymous||!!scope&&!denied;
 const serialized=JSON.stringify(params), key=JSON.stringify([scope,domain,action,serialized]);
 const persistTtl=cacheAllowed&&!anonymous?persistentTtl(domain,action):0;
 const usableTtl=manualSnapshot(domain,action)&&hasLocalAuthorization()?persistTtl:ttl;
 const leaseValid=scopeClock()-validatedAt<300_000;
 const entry=cacheAllowed?values.get(key):undefined;
 if(entry&&(entry.until<=Date.now()||!leaseValid))removeValue(key);
 if(usableTtl>0&&!force&&entry&&entry.until>Date.now()&&(anonymous||leaseValid)){
  values.delete(key);values.set(key,entry);rememberTime(key,entry.updatedAt);return Promise.resolve(entry.value as T);
 }
 const running=pending.get(key);if(running)return consume<T>(key,running,signal);
 const version=queryVersion(domain,action,serialized), scopeAtStart=scope;
 const tags={domain,action,query:queryTag(domain,action,serialized)};
 const slug=domain==='public'&&action==='catalog'&&ttl>0&&!force?publicSlug(params):null;
 const privateEligible=!!persistTtl&&hasLocalAuthorization();
 const request:PendingRead={...tags,promise:Promise.resolve(),controller:new AbortController(),consumers:0,settled:false};
 pending.set(key,request);
 const checkActive=()=>{if(request.controller.signal.aborted)throw request.controller.signal.reason??aborted();};
 const fetchRead=()=>{checkActive();return load(request.controller.signal);};
 const execute=async()=>{
  if(privateEligible){
   const revision=await privateRevision(domain,action,params);
   checkActive();
   const hit=!force?await readPrivateCache<T>(domain,action,params):null;
   checkActive();
   if(hit){const now=serverCacheTime();return {value:hit.value,remaining:now===null?0:Math.max(0,hit.until-now),updatedAt:hit.observedAt,privateRevision:revision,persistPrivate:false};}
   const value=await fetchRead();return {value,remaining:manualSnapshot(domain,action)?persistTtl:Math.max(ttl,persistTtl),updatedAt:serverCacheTime()??Date.now(),privateRevision:revision,persistPrivate:true};
  }
  if(slug){const snapshot=await readPublicCatalog(slug),hit=snapshot?.entry;checkActive();const value=hit?hit.value as T:await fetchRead();return {value,remaining:hit?Math.max(0,hit.until-Date.now()):ttl,updatedAt:Date.now(),publicRevision:snapshot?.revision,persistPublic:!hit};}
  const value=await fetchRead();return {value,remaining:ttl,updatedAt:Date.now()};
 };
 // Keep non-persistent legacy loads synchronous, preserving deduplication timing.
 type Result={value:T;remaining:number;updatedAt:number;privateRevision?:string;persistPrivate?:boolean;publicRevision?:number;persistPublic?:boolean};
 let work:Promise<Result>;
 try{work=privateEligible||slug?execute():fetchRead().then(value=>({value,remaining:ttl,updatedAt:Date.now()}));}catch(error){work=Promise.reject(error);}
 const promise=work.then(result=>{
  const {value,remaining,updatedAt}=result;
  if(cacheAllowed&&request.consumers>0&&!request.controller.signal.aborted&&pending.get(key)===request&&version===queryVersion(domain,action,serialized)&&scope===scopeAtStart&&(!denied||anonymous)){
   rememberTime(key,updatedAt);
   if(remaining>0)storeValue(key,tags,value,remaining,updatedAt);
   if(slug&&result.persistPublic&&result.publicRevision!==undefined)void writePublicCatalog(slug,value,result.publicRevision,Date.now()+Math.min(remaining,PUBLIC_MAX_AGE));
   if(result.persistPrivate&&result.privateRevision&&persistentPayloadAllowed(domain,action,value))void writePrivateCache(domain,action,params,value,persistTtl,result.privateRevision,updatedAt);
  }
  return value;
 }).finally(()=>{request.settled=true;if(pending.get(key)===request)pending.delete(key);});
 request.promise=promise;return consume<T>(key,request,signal);
}
subscribeLocalInvalidation(change=>{if(change?.domain){const {domain,action}=change;invalidate(action?actionTag(domain,action):domain,v=>v.domain===domain&&(!action||v.action===action));}else clearQueryCache();});
export function subscribeDomain(domain: string, fn: () => void) {
  return subscribe(domain, fn);
}
