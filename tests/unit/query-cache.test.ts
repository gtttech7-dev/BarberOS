import {test} from 'node:test';import assert from 'node:assert/strict';import {cached,setQueryScope,clearQueryCache,invalidateDomain} from '../../src/lib/query-cache.ts';
test('deduplicates and reuses a recent scoped query',async()=>{setQueryScope('user-a:unit-a');let count=0;const load=async()=>++count;assert.deepEqual(await Promise.all([cached('catalog','list',{},10000,load),cached('catalog','list',{},10000,load)]),[1,1]);assert.equal(await cached('catalog','list',{},10000,load),1);assert.equal(count,1);clearQueryCache()});
test('scope change and invalidation do not reuse private data',async()=>{setQueryScope('a');await cached('catalog','list',{},10000,async()=>1);setQueryScope('b');assert.equal(await cached('catalog','list',{},10000,async()=>2),2);invalidateDomain('catalog');assert.equal(await cached('catalog','list',{},10000,async()=>3),3);clearQueryCache()});
test('invalidating during an in-flight query prevents stale cache write',async()=>{setQueryScope('a');let finish!:(v:number)=>void;const running=cached('catalog','list',{},10000,()=>new Promise<number>(r=>{finish=r}));invalidateDomain('catalog');finish(1);await running;assert.equal(await cached('catalog','list',{},10000,async()=>2),2);clearQueryCache()});

import {invalidateAction,setQueryUnit,clearOnDenied} from '../../src/lib/query-cache.ts';
import {api,ApiError,isAbortError} from '../../src/lib/api.ts';
function controlledRead(){let signal!:AbortSignal,finish!:(value:number)=>void,calls=0;const load=(next:AbortSignal)=>{calls++;signal=next;return new Promise<number>((resolve,reject)=>{finish=resolve;next.addEventListener('abort',()=>reject(next.reason),{once:true})})};return {load,get signal(){return signal},get calls(){return calls},finish:(value:number)=>finish(value)};}
test('one cancelled consumer leaves the shared HTTP read available to another',async()=>{
 setQueryScope('abort-shared');const read=controlledRead(),first=new AbortController(),second=new AbortController();
 const a=cached('oper','catalog',{},10000,read.load,false,first.signal),b=cached('oper','catalog',{},10000,read.load,false,second.signal);
 first.abort();await assert.rejects(a,{name:'AbortError'});await Promise.resolve();assert.equal(read.signal.aborted,false);assert.equal(read.calls,1);
 read.finish(7);assert.equal(await b,7);assert.equal(await cached('oper','catalog',{},10000,async()=>8),7);clearQueryCache();
});
test('the last cancelled consumer aborts the transport and cannot populate cache',async()=>{
 setQueryScope('abort-last');const read=controlledRead(),consumer=new AbortController();const result=cached('oper','catalog',{},10000,read.load,false,consumer.signal);
 consumer.abort();await assert.rejects(result,{name:'AbortError'});await Promise.resolve();assert.equal(read.signal.aborted,true);read.finish(1);
 assert.equal(await cached('oper','catalog',{},10000,async()=>2),2);clearQueryCache();
});
test('a completion queued before the last cleanup still cannot repopulate cache',async()=>{
 setQueryScope('abort-late-completion');let finish!:(value:number)=>void;const consumer=new AbortController();
 const result=cached('oper','catalog',{},10000,()=>new Promise<number>(resolve=>{finish=resolve}),false,consumer.signal);
 finish(1);consumer.abort();await assert.rejects(result,{name:'AbortError'});await Promise.resolve();
 assert.equal(await cached('oper','catalog',{},10000,async()=>2),2);clearQueryCache();
});
test('StrictMode release and reattach in the same turn preserve deduplication',async()=>{
 setQueryScope('abort-strict');const read=controlledRead(),first=new AbortController(),second=new AbortController();
 const a=cached('oper','catalog',{},10000,read.load,false,first.signal);first.abort();const b=cached('oper','catalog',{},10000,read.load,false,second.signal);
 await assert.rejects(a,{name:'AbortError'});await Promise.resolve();assert.equal(read.signal.aborted,false);assert.equal(read.calls,1);read.finish(4);assert.equal(await b,4);clearQueryCache();
});
test('an already aborted consumer never starts a read',async()=>{
 setQueryScope('abort-before');let calls=0;const consumer=new AbortController();consumer.abort();await assert.rejects(cached('oper','catalog',{},10000,async()=>++calls,false,consumer.signal),{name:'AbortError'});assert.equal(calls,0);clearQueryCache();
});
test('selective invalidation aborts affected reads before their replacements start',async()=>{
 setQueryScope('abort-invalidate');const old=controlledRead(),other=controlledRead(),fresh=controlledRead();
 const a=cached('oper','catalog',{},10000,old.load,false,new AbortController().signal),b=cached('business','notifications',{},10000,other.load,false,new AbortController().signal);
 invalidateAction('oper','catalog');const next=cached('oper','catalog',{},10000,fresh.load,false,new AbortController().signal);
 await assert.rejects(a,{name:'AbortError'});assert.equal(old.signal.aborted,true);assert.equal(other.signal.aborted,false);assert.equal(fresh.signal.aborted,false);
 old.finish(1);fresh.finish(2);other.finish(3);assert.equal(await next,2);assert.equal(await b,3);assert.equal(await cached('oper','catalog',{},10000,async()=>9),2);clearQueryCache();
});
test('scope, unit and denial changes abort obsolete reads',async()=>{
 for(const [index,change] of [()=>setQueryScope('another-context'),()=>setQueryUnit('another-unit'),()=>clearOnDenied()].entries()){
  setQueryScope('abort-context-'+index);const read=controlledRead();const result=cached('oper','catalog',{},10000,read.load,false,new AbortController().signal);change();await assert.rejects(result,{name:'AbortError'});assert.equal(read.signal.aborted,true);
 }
 setQueryScope('after-abort');clearQueryCache();
});
test('HTTP 401, 403 and 428 remain ApiErrors for active shared consumers and retain gate events',async()=>{
 const originalFetch=globalThis.fetch,originalWindow=Object.getOwnPropertyDescriptor(globalThis,'window'),originalBroadcast=Object.getOwnPropertyDescriptor(globalThis,'BroadcastChannel');Object.defineProperty(globalThis,'BroadcastChannel',{value:undefined,configurable:true});const events=new EventTarget();let sessionEvents=0,legalEvents=0;
 events.addEventListener('barberos-session-invalid',()=>sessionEvents++);events.addEventListener('barberos-legal-required',()=>legalEvents++);Object.defineProperty(globalThis,'window',{value:events,configurable:true});
 try{for(const status of [401,403,428]){
  setQueryScope('denial-'+status);globalThis.fetch=async()=>Response.json({error:{code:'DENIED_'+status,message:'Negativa '+status}},{status});
  const load=(signal:AbortSignal)=>api('/commands/oper',{action:'catalog'},signal);
  const a=cached('oper','catalog',{},10000,load,false,new AbortController().signal),b=cached('oper','catalog',{},10000,load,false,new AbortController().signal);
  for(const result of [a,b])await assert.rejects(result,(error:unknown)=>error instanceof ApiError&&error.status===status&&error.message==='Negativa '+status&&!isAbortError(error));
 }assert.equal(sessionEvents,1);assert.equal(legalEvents,1);
 }finally{globalThis.fetch=originalFetch;if(originalWindow)Object.defineProperty(globalThis,'window',originalWindow);else Reflect.deleteProperty(globalThis,'window');if(originalBroadcast)Object.defineProperty(globalThis,'BroadcastChannel',originalBroadcast);else Reflect.deleteProperty(globalThis,'BroadcastChannel');setQueryScope('after-denial');clearQueryCache();}
});
test('a received denial remains authoritative when its body read was aborted',async()=>{
 const originalFetch=globalThis.fetch;try{setQueryScope('denial-body');globalThis.fetch=async()=>{const response=new Response(null,{status:403});Object.defineProperty(response,'json',{value:async()=>{throw new DOMException('body cancelled','AbortError')}});return response;};
  const result=cached('oper','catalog',{},10000,signal=>api('/commands/oper',{action:'catalog'},signal),false,new AbortController().signal);
  await assert.rejects(result,(error:unknown)=>error instanceof ApiError&&error.status===403&&!isAbortError(error));
 }finally{globalThis.fetch=originalFetch;setQueryScope('after-body-denial');clearQueryCache();}
});
