import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cached,clearQueryCache,invalidateAction,invalidateQuery,setQueryScope,subscribeQuery} from '../../src/lib/query-cache.ts';

test('RC8 atualizar uma consulta preserva outros filtros da mesma unidade',async()=>{
 setQueryScope('owner-a');const first={unit:'a',from:'01'},second={unit:'a',from:'02'};
 let reads=0,notifications=0;
 const load=(params:typeof first)=>cached('oper','catalog',params,60000,async()=>++reads);
 const unsub=subscribeQuery('oper','catalog',JSON.stringify(second),()=>notifications++);
 await load(first);await load(second);invalidateQuery('oper','catalog',JSON.stringify(first));
 assert.equal(await load(second),2);assert.equal(await load(first),3);assert.equal(notifications,0);
 invalidateAction('oper','catalog');assert.equal(notifications,1);unsub();clearQueryCache();
});
test('RC8 catálogo público deduplica por slug, horários são relidos e tokens não são armazenados',async()=>{
 setQueryScope('');let count=0;
 const read=(action:string,slug:string,ttl:number)=>cached('public',action,{slug},ttl,async()=>++count);
 assert.deepEqual(await Promise.all([read('catalog','azul',30000),read('catalog','azul',30000)]),[1,1]);
 assert.equal(await read('catalog','azul',30000),1);assert.equal(await read('catalog','verde',30000),2);
 assert.equal(await read('slots','azul',0),3);assert.equal(await read('slots','azul',0),4);
 assert.equal(await read('manage','privado',0),5);assert.equal(await read('manage','privado',0),6);clearQueryCache();
});
test('RC8 uma resposta iniciada antes de trocar a permissão não volta ao cache',async()=>{
 setQueryScope('owner-a');let finish!:(value:number)=>void;
 const params={unit:'a'};const first=cached('home','summary',params,10000,()=>new Promise<number>(resolve=>{finish=resolve}));
 invalidateQuery('home','summary',JSON.stringify(params));const second=cached('home','summary',params,10000,async()=>2);
 finish(1);await Promise.all([first,second]);
 assert.equal(await cached('home','summary',params,10000,async()=>3),2);
 setQueryScope('barber-a');assert.equal(await cached('home','summary',params,10000,async()=>4),4);clearQueryCache();
});
