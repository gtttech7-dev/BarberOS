import {test} from 'node:test';
import assert from 'node:assert/strict';
import {privateCommand} from '../../server/features/commands.ts';
import {Supabase} from '../../server/integrations/supabase.ts';
import type {Context} from '../../shared/contracts.ts';
const id='10000000-0000-0000-0000-000000000001',foreign='10000000-0000-0000-0000-000000000002';
const cfg={url:'https://test.invalid',key:'sb_publishable_test',origin:'http://localhost:5173'};
const owner:Context={user:{id,email:'owner@example.invalid'},profile:{id,display_name:'Owner',status:'active'},admin:false,membership:{id,organization_id:id,role:'owner',status:'active'},organization:{id,name:'Test',status:'active'},units:[{id,organization_id:id,name:'Test',slug:'test',timezone:'America/Sao_Paulo',status:'active'}],overrides:[]};
const queries=[['finance','daily_close'],['reports','forecast'],['reports','demand'],['business','inventory_history']] as const;
test('RC15 commercial commands reject another tenant before database access',async()=>{
 const never:typeof fetch=async()=>{throw Error('Unexpected database request')};const db=new Supabase(cfg,never);
 for(const [domain,action] of queries)await assert.rejects(privateCommand(domain,{action,p:{unit_id:foreign}},owner,db,'token',cfg,never),{status:403});
});
test('RC15 commercial commands use one authorized aggregate RPC per request',async()=>{
 for(const [domain,action] of queries){let calls=0;const transport:typeof fetch=async(input,init)=>{calls++;assert.match(String(input),/barberos_rc15_commercial$/);assert.equal(new Headers(init?.headers).get('authorization'),'Bearer user-token');assert.deepEqual(JSON.parse(String(init?.body)),{action,p:{unit_id:id}});return Response.json({ok:true});};
 const db=new Supabase(cfg,transport);assert.deepEqual(await privateCommand(domain,{action,p:{unit_id:id}},owner,db,'user-token',cfg,transport),{ok:true});assert.equal(calls,1);}
});
test('RC15 forecast requires financial permission in addition to reports permission',async()=>{
 const actor:Context={...owner,membership:{...owner.membership!,role:'barber'},overrides:[{permission:'reports.view',allowed:true,unit_id:id}]};
 const never:typeof fetch=async()=>{throw Error('Unexpected database request')};const db=new Supabase(cfg,never);
 await assert.rejects(privateCommand('reports',{action:'forecast',p:{unit_id:id}},actor,db,'token',cfg,never),{status:403});
 await assert.rejects(privateCommand('finance',{action:'daily_close',p:{unit_id:id}},actor,db,'token',cfg,never),{status:403});
});
test('RC15 reports access does not grant inventory history or global admin tenant access',async()=>{
 const actor:Context={...owner,membership:{...owner.membership!,role:'barber'},overrides:[{permission:'reports.view',allowed:true,unit_id:id}]};
 const never:typeof fetch=async()=>{throw Error('Unexpected database request')};const db=new Supabase(cfg,never);
 await assert.rejects(privateCommand('business',{action:'inventory_history',p:{unit_id:id}},actor,db,'token',cfg,never),{status:403});
 await assert.rejects(privateCommand('reports',{action:'forecast',p:{unit_id:id}},{...owner,admin:true},db,'token',cfg,never),{status:403});
});
