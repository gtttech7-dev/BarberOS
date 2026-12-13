import {test} from 'node:test';
import assert from 'node:assert/strict';
import {context} from '../../server/auth/context.ts';
import {Supabase,settings,type Settings} from '../../server/integrations/supabase.ts';
const cfg:Settings={url:'https://test.invalid',key:'sb_publishable_test',origin:'https://app.invalid'};
const user={id:'user-a',email:'owner@example.invalid'};
const profile={id:user.id,display_name:'Owner A',status:'active',must_change_password:false};
const member={id:'membership-a',organization_id:'org-a',role:'owner',status:'active'};
const org={id:'org-a',name:'Org A',status:'active',multiunit_enabled:false};
const unit={id:'unit-a',organization_id:org.id,name:'Unit A',slug:'unit-a',timezone:'America/Sao_Paulo',status:'active',is_primary:true};
const snapshot={user_id:user.id,profiles:[profile],admins:[],members:[member],orgs:[org],units:[unit],overrides:[]};
function transport(data:unknown=snapshot){const calls:string[]=[];const fetcher:typeof fetch=async(input,init)=>{const p=new URL(String(input)).pathname;calls.push(p);assert.equal(new Headers(init?.headers).get('authorization'),'Bearer test-token');if(p==='/auth/v1/user')return Response.json(user);if(p.endsWith('/barberos_rc14_context'))return Response.json(data);const rows:Record<string,unknown>={profiles:[profile],platform_admins:[],memberships:[member],organizations:[org],barbershops:[unit],permission_overrides:[]};return Response.json(rows[p.split('/').at(-1)!]);};return {db:new Supabase(cfg,fetcher),calls};}
test('consolidated tenant context matches legacy authorization and reduces upstream calls from 7 to 2',async()=>{const a=transport(),b=transport();assert.deepEqual(await context(a.db,'test-token',true),await context(b.db,'test-token'));assert.equal(a.calls.length,2);assert.equal(b.calls.length,7);});
test('consolidated context rejects identity mismatch, inactive profile or membership, and suspended organization',async()=>{for(const bad of [{...snapshot,user_id:'other'},{...snapshot,profiles:[{...profile,status:'suspended'}]},{...snapshot,members:[{...member,status:'suspended'}]},{...snapshot,orgs:[{...org,status:'suspended'}]},{...snapshot,admins:[{user_id:user.id}]}])await assert.rejects(context(transport(bad).db,'test-token',true),{status:403});});
test('consolidation excludes foreign and inactive units',async()=>{const c=await context(transport({...snapshot,units:[unit,{...unit,id:'other',organization_id:'org-b'},{...unit,id:'suspended',status:'suspended'}]}).db,'test-token',true);assert.deepEqual(c.units,[unit]);});
test('RPC remains explicitly opt-in until isolated migration is validated',()=>{const e={SUPABASE_URL:cfg.url,SUPABASE_PUBLISHABLE_KEY:cfg.key,APP_ORIGIN:cfg.origin};assert.equal(settings(e).contextRpc,false);assert.equal(settings({...e,RC14_CONTEXT_RPC:'1'}).contextRpc,true);});
import {handle} from '../../server/http/router.ts';
import {retryAfterSeconds} from '../../shared/retry-after.ts';
test('native Auth rate limit retains HTTP 429 and actual Retry-After',async()=>{const request=new Request(cfg.origin+'/api/v1/auth/login',{method:'POST',headers:{Origin:cfg.origin,'Content-Type':'application/json'},body:JSON.stringify({email:'test@example.invalid',password:'x'})});const response=await handle(request,cfg,async()=>Response.json({}, {status:429,headers:{'Retry-After':'15'}}));assert.equal(response.status,429);assert.equal(response.headers.get('retry-after'),'15');assert.equal((await response.json()).error.code,'RATE_LIMIT');assert.equal(retryAfterSeconds('15'),15);assert.equal(retryAfterSeconds('invalid'),undefined);assert.equal(retryAfterSeconds(null),undefined);});
import {privateCommand} from '../../server/features/commands.ts';
test('global performance settings require current Super Admin; tenant cannot call mutation',async()=>{const a=transport({...snapshot,performance_mode:'balanced'});const tenant=await context(a.db,'test-token',true);assert.equal(tenant.performanceMode,'balanced');await assert.rejects(privateCommand('admin',{action:'performance_mode_set',p:{mode:'economy'}},tenant,a.db,'test-token',{...cfg,contextRpc:true},fetch),{status:403});assert.equal(a.calls.length,2);});

test('production enables installed RC14 RPC by default; explicit zero disables it',()=>{const e={SUPABASE_URL:cfg.url,SUPABASE_PUBLISHABLE_KEY:cfg.key,APP_ORIGIN:cfg.origin,VERCEL:'1',VERCEL_ENV:'production'};assert.equal(settings(e).contextRpc,true);assert.equal(settings({...e,RC14_CONTEXT_RPC:'0'}).contextRpc,false);});
