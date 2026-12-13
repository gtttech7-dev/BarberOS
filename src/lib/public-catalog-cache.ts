import {PUBLIC_MAX_ENTRIES,PUBLIC_MAX_ENTRY_BYTES} from './storage-budgets.ts';
export {PUBLIC_MAX_ENTRIES,PUBLIC_MAX_ENTRY_BYTES} from './storage-budgets.ts';
// Persistent storage is deliberately restricted to published, anonymous catalogue reads.
// No private records, auth context, reservations, availability or credentials enter this database.
const DB_NAME='barberos-public-catalog-v1', STORE='entries', REV='@revision', INDEX='catalog-metadata';
export const PUBLIC_MAX_AGE=60_000;
type Entry={key:string;revision:number;until:number;value?:unknown;written:number};
type Snapshot={revision:number;entry?:Entry};
let invalidation:Promise<void>=Promise.resolve();
function request<T>(r:IDBRequest<T>):Promise<T>{return new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
function done(tx:IDBTransaction):Promise<void>{return new Promise((resolve,reject)=>{tx.oncomplete=()=>resolve();tx.onabort=tx.onerror=()=>reject(tx.error);});}
async function open():Promise<IDBDatabase|null>{
 if(typeof indexedDB==='undefined')return null;
 return new Promise(resolve=>{
  let settled=false;const finish=(db:IDBDatabase|null)=>{if(settled){db?.close();return;}settled=true;clearTimeout(timer);resolve(db);};
  const timer=setTimeout(()=>finish(null),350);
  try{const r=indexedDB.open(DB_NAME,2);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains(STORE))r.result.createObjectStore(STORE,{keyPath:'key'});const store=r.transaction!.objectStore(STORE);if(!store.indexNames.contains(INDEX))store.createIndex(INDEX,['revision','until','written']);};r.onsuccess=()=>finish(r.result);r.onerror=r.onblocked=()=>finish(null);}catch{finish(null);}
 });
}
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
export function publicSlug(params:unknown):string|null{return record(params)&&Object.keys(params).length===1&&typeof params.slug==='string'&&params.slug.length<=80&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(params.slug)?params.slug:null;}
export function publicProjection(slug:string,value:unknown):Record<string,unknown>|null{
 if(!record(value)||!record(value.unit)||value.unit.slug!==slug||!record(value.page)||!['services','professionals','assignments','hours'].every(k=>Array.isArray(value[k])))return null;
 // Only the server's explicit published projection is eligible, never arbitrary response fields.
 const projection=Object.fromEntries(['unit','page','services','professionals','assignments','hours','reviews','published_at'].filter(k=>k in value).map(k=>[k,value[k]]));
 try{if(new TextEncoder().encode(JSON.stringify(projection)).byteLength>PUBLIC_MAX_ENTRY_BYTES)return null;}catch{return null;}
 return projection;
}
export async function readPublicCatalog(slug:string):Promise<Snapshot|null>{
 if(typeof navigator!=='undefined'&&navigator.onLine===false)return null;
 await invalidation;
 const db=await open();if(!db)return null;
 try{const tx=db.transaction(STORE,'readonly'),store=tx.objectStore(STORE),finished=done(tx);void finished.catch(()=>{});const [meta,entry]=await Promise.all([request<Entry|undefined>(store.get(REV)),request<Entry|undefined>(store.get(slug))]);await finished;const revision=meta?.revision??0,now=Date.now();const value=entry?publicProjection(slug,entry.value):null;return {revision,entry:entry&&entry.revision===revision&&entry.until>now&&entry.until<=now+PUBLIC_MAX_AGE&&entry.written<=now&&value?{...entry,value}:undefined};}catch{return null;}finally{db.close();}
}
export async function writePublicCatalog(slug:string,value:unknown,revision:number,until:number):Promise<void>{
 const projection=publicProjection(slug,value),now=Date.now();if(!projection||until<=now||until>now+PUBLIC_MAX_AGE)return;
 const db=await open();if(!db)return;
 try{const tx=db.transaction(STORE,'readwrite'),store=tx.objectStore(STORE),finished=done(tx);void finished.catch(()=>{});const all=await new Promise<Pick<Entry,'key'|'revision'|'until'|'written'>[]>((resolve,reject)=>{const result:Pick<Entry,'key'|'revision'|'until'|'written'>[]=[];const cursor=store.index(INDEX).openKeyCursor();cursor.onerror=()=>reject(cursor.error);cursor.onsuccess=()=>{const row=cursor.result;if(!row){resolve(result);return;}const [revision,until,written]=row.key as [number,number,number];result.push({key:String(row.primaryKey),revision,until,written});row.continue();};});const current=all.find(e=>e.key===REV)?.revision??0;
 if(current===revision){const keep=all.filter(e=>e.key!==REV&&e.key!==slug&&e.revision===revision&&e.until>now).sort((a,b)=>b.written-a.written).slice(0,PUBLIC_MAX_ENTRIES-1);const keys=new Set(keep.map(e=>e.key));for(const e of all)if(e.key!==REV&&e.key!==slug&&!keys.has(e.key))store.delete(e.key);store.put({key:slug,value:projection,revision,until,written:now} satisfies Entry);}await finished;
 }catch{/* Storage disabled, full or unavailable: online requests remain authoritative. */}finally{db.close();}
}
async function invalidateStored():Promise<void>{
 const db=await open();if(!db)return;
 try{const tx=db.transaction(STORE,'readwrite'),store=tx.objectStore(STORE),finished=done(tx);void finished.catch(()=>{});const meta=await request<Entry|undefined>(store.get(REV));store.clear();store.put({key:REV,revision:(meta?.revision??0)+1,until:0,written:0} satisfies Entry);await finished;}catch{/* optional cache */}finally{db.close();}
}
export function invalidatePublicCatalog():Promise<void>{invalidation=invalidation.then(invalidateStored,invalidateStored);return invalidation;}
