// LOCAL TEST SERVER ONLY. Simulates Supabase Auth/transport, executes real RPC SQL.
// No remote credentials, production URLs, SMTP or network transport are used.
import {createServer} from 'node:http';
import {randomUUID} from 'node:crypto';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createFixture} from './runtime.mjs';
import {projectRoot} from './paths.mjs';

// Optional local source selection lets the controlled benchmark compare the
// actual BFF of each release against the same synthetic database schema.
const sourceRoot=path.resolve(process.env.BARBEROS_TEST_SOURCE_ROOT||projectRoot);
const {handle}=await import(pathToFileURL(path.join(sourceRoot,'server/http/router.ts')).href);
const release=process.env.BARBEROS_TEST_RELEASE||'rc15';
if(!['rc14','rc15'].includes(release))throw new Error('Unsupported local fixture release.');
const port=Number(process.env.BARBEROS_TEST_API_PORT||8787);
if(!Number.isInteger(port)||port<1024||port>65535)throw new Error('Invalid local fixture port.');

const origin=process.env.BARBEROS_TEST_ORIGIN||'http://127.0.0.1:5173';
if(!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin))throw new Error('Test harness requires a loopback origin.');
const cfg={url:'https://fixture.supabase.invalid',key:'sb_publishable_fixture_only',adminKey:'sb_secret_fixture_only',bookingSecret:'fixture-booking-secret-with-no-production-value',origin,legalGate:true,contextRpc:true,contextRpcV15:release==='rc15',cacheSecret:'fixture-cache-key-0123456789abcdef0123456789abcdef0123456789abcdef',loginRateLimit:release==='rc15'};
const tokens=new Map();const refreshes=new Map();const passwords=new Map();const metrics={authCalls:0,rpcCalls:0,tableCalls:0,byRpc:{},byRpcAction:{},rpcResponseBytes:0,apiCalls:0};
let serial=Promise.resolve();
const enqueue=fn=>{const p=serial.then(fn,fn);serial=p.catch(()=>{});return p;};
const fixture=await createFixture();const {pg,transaction}=fixture;
const respond=(body,status=200)=>Response.json(body,{status});
function makeToken(user,session){const token=Buffer.from('{"alg":"fixture","typ":"JWT"}').toString('base64url')+'.'+Buffer.from(JSON.stringify({sub:user.id,session_id:session,role:'authenticated',iat:Math.floor(Date.now()/1000),exp:Math.floor(Date.now()/1000)+3600})).toString('base64url')+'.fixture';return token;}
const transport=async(input,init={})=>enqueue(async()=>{
 const url=new URL(String(input));if(url.origin!==cfg.url)throw new Error('Unexpected outbound transport');
 const headers=new Headers(init.headers);const bearer=headers.get('authorization')?.replace(/^Bearer /,'');
 const session=bearer?tokens.get(bearer):undefined;
 const data=init.body?JSON.parse(String(init.body)):{};
 const service=headers.get('apikey')===cfg.adminKey;
 if(url.pathname.startsWith('/auth/v1/')){
  metrics.authCalls++;
  if(url.pathname==='/auth/v1/token'){
   if(url.searchParams.get('grant_type')==='refresh_token'){
    const token=refreshes.get(data.refresh_token);const old=token&&tokens.get(token);
    if(!old)return respond({error:'invalid_grant'},400);
    const exists=(await pg.query('select 1 from auth.sessions where id=$1',[old.session])).rows.length;
    if(!exists)return respond({error:'invalid_grant'},400);
    return respond({access_token:token,refresh_token:data.refresh_token,expires_in:3600,user:{id:old.user.id,email:old.user.email}});
   }
   const user=(await pg.query('select id,email from auth.users where email=$1',[data.email])).rows[0];
   if(!user||data.password!==(passwords.get(user.id)||'TesteRC15!2026'))return respond({error:'invalid_grant',error_code:'invalid_credentials'},400);
   const id=randomUUID();await pg.query('insert into auth.sessions(id,user_id,created_at,updated_at) values($1,$2,clock_timestamp(),clock_timestamp())',[id,user.id]);
   const token=makeToken(user,id);const refresh='fixture-'+randomUUID();tokens.set(token,{user,session:id,refresh});refreshes.set(refresh,token);
   return respond({access_token:token,refresh_token:refresh,expires_in:3600,user:{id:user.id,email:user.email}});
  }
  // Loopback-only Auth adapter. No password or credential goes into the DB.
  if(service && url.pathname==='/auth/v1/admin/users' && init.method==='POST'){
   if(!data.email?.endsWith('@example.invalid'))return respond({},400);
   if((await pg.query('select id from auth.users where email=$1',[data.email])).rows.length)return respond({},422);
   const id=randomUUID();
   await pg.query("insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,role,aud) values($1,$2,now(),$3,'authenticated','authenticated')",[id,data.email,data.app_metadata??{}]);
   passwords.set(id,data.password);
   return respond({id});
  }
  if(service && url.pathname.startsWith('/auth/v1/admin/users/') && init.method==='DELETE'){
   const id=url.pathname.split('/').pop();
   if(!passwords.has(id))return respond({},404);
   await pg.query('delete from auth.users where id=$1',[id]);
   passwords.delete(id);
   return respond({});
  }
  if(!session)return respond({error:'invalid_token'},401);
  const exists=(await pg.query('select 1 from auth.sessions where id=$1',[session.session])).rows.length;
  if(!exists)return respond({error:'invalid_token'},401);
  if(url.pathname==='/auth/v1/logout'){
   if(url.searchParams.get('scope')==='global'){await pg.query('delete from auth.sessions where user_id=$1',[session.user.id]);for(const [token,s] of tokens)if(s.user.id===session.user.id){tokens.delete(token);refreshes.delete(s.refresh);}}
   else {await pg.query('delete from auth.sessions where id=$1',[session.session]);tokens.delete(bearer);refreshes.delete(session.refresh);}
   return new Response(null,{status:204});
  }
  if(url.pathname==='/auth/v1/user'){
   if(init.method==='PUT'){
    if(data.password){passwords.set(session.user.id,data.password);await pg.query('update auth.users set encrypted_password=$1 where id=$2',['fixture-hash-'+randomUUID(),session.user.id]);}
    // Email verification delivery is deliberately not simulated as a completed change.
    return respond({id:session.user.id,email:session.user.email,new_email:data.email});
   }
   return respond({id:session.user.id,email:session.user.email});
  }
  return respond({message:'Auth route not simulated'},404);
 }
 const claims=service?{role:'service_role'}:session?{sub:session.user.id,session_id:session.session,role:'authenticated'}:{role:'anon'};
 const role=service?'service_role':session?'authenticated':'anon';
 const rpc=/^\/rest\/v1\/rpc\/(barberos_[a-z0-9_]+)$/.exec(url.pathname);
 try{
  if(rpc){
   metrics.rpcCalls++;metrics.byRpc[rpc[1]]=(metrics.byRpc[rpc[1]]||0)+1;
   const actionKey=rpc[1]+(data.action?':'+data.action:'');metrics.byRpcAction[actionKey]=(metrics.byRpcAction[actionKey]||0)+1;
   return await transaction(role,claims,async db=>{
    const args=Object.entries(data);if(args.some(([key])=>!/^[_a-z][_a-z0-9]*$/.test(key)))throw new Error('Invalid fixture RPC argument');
    const result=(await db.query(`select public.${rpc[1]}(${args.map(([key],i)=>`${key} => $${i+1}`).join(',')}) as result`,args.map(([,v])=>v))).rows[0].result;
    metrics.rpcResponseBytes+=Buffer.byteLength(JSON.stringify(result??null));
    return respond(result);
   });
  }
  // Only the server-side marketing adapter uses this synthetic service identity.
  if(service && url.pathname==='/rest/v1/marketing_site' && init.method==='PATCH'){
   await pg.query("update public.marketing_site set draft=coalesce($1,draft), published=coalesce($2,published),version=coalesce($3,version), updated_by=$4 where id='main'",[data.draft??null,data.published??null,data.version??null,data.updated_by]);
   return respond({});
  }
  if(service && url.pathname==='/rest/v1/marketing_revisions' && init.method==='POST'){
   await pg.query("insert into public.marketing_revisions(version,snapshot,published_at,actor_id) values($1,$2,$3,$4)",[data.version,data.snapshot,data.published_at,data.actor_id]);
   return respond({});
  }
  if(service && url.pathname.startsWith('/storage/v1/object/upload/sign/barberos-marketing/site/') && init.method==='POST'){
    return respond({url:url.pathname.replace('/storage/v1','')+'?token=synthetic'});
  }
  const table=/^\/rest\/v1\/(profiles|platform_admins|memberships|organizations|barbershops|permission_overrides|marketing_site|marketing_revisions|marketing_leads)$/.exec(url.pathname);
  if(table){
   metrics.tableCalls++;
   return await transaction(role,claims,async db=>{
    const columns=url.searchParams.get('select')||'*';if(!/^(\*|[a-z_]+(,[a-z_]+)*)$/.test(columns))throw new Error('Unsupported fixture select');
    const conditions=[];const values=[];
    for(const [key,value]of url.searchParams){if(['select','order','limit'].includes(key))continue;if(!/^[a-z_]+$/.test(key)||!value.startsWith('eq.'))throw new Error('Unsupported fixture filter');values.push(value.slice(3));conditions.push(`${key}=$${values.length}`);}
    const ordering=url.searchParams.get('order');if(ordering&&!/^[a-z_]+\.(asc|desc)$/.test(ordering))throw new Error('Unsupported fixture order');
    return respond((await db.query(`select ${columns} from public.${table[1]}${conditions.length?' where '+conditions.join(' and '):''}${ordering?' order by '+ordering.replace('.',' '):''}`,values)).rows);
   });
  }
  return respond({message:'Transport route not simulated'},404);
 }catch(error){
  console.error('SQL transport error',{rpc:rpc?.[1],action:data.action,code:error.code,message:error.message,where:error.where});
  return respond({code:error.code||'XX000',message:error.message},error.code==='42501'?403:error.code==='PT404'?404:['23505','23P01'].includes(error.code)?409:400);
 }
});

const server=createServer(async(req,res)=>{
 try{
  const chunks=[];for await(const chunk of req)chunks.push(chunk);const body=Buffer.concat(chunks);
  if(req.url==='/__fixture/metrics'){
   // Local observer probe; excluded from the application/Auth/RPC counters.
   const database=await enqueue(async()=>{const row=(await pg.query('select pg_database_size(current_database())::bigint as bytes')).rows[0];return {bytes:Number(row.bytes),engine:'PGlite PostgreSQL',synthetic:true};});
   res.setHeader('Content-Type','application/json');res.end(JSON.stringify({synthetic:true,...metrics,database}));return;
  }
  if(req.url==='/__fixture/health'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify({synthetic:true,postgres:'PGlite',auth:'simulated',release,origin}));return;}
  if(req.url==='/__fixture/control'&&req.method==='POST'){
   // The controls are a local test driver, never part of the application router.
   // Requiring a custom header and the configured origin prevents form-based
   // cross-origin requests from mutating even this disposable local fixture.
   if(req.headers['x-barberos-fixture']!=='local-test'||(req.headers.origin&&req.headers.origin!==origin)){
    res.statusCode=403;res.end('Local fixture control header required');return;
   }
   const control=JSON.parse(body.toString()||'{}');
   const result=await enqueue(async()=>{
    if(control.action==='reset_metrics'){Object.assign(metrics,{authCalls:0,rpcCalls:0,tableCalls:0,byRpc:{},byRpcAction:{},rpcResponseBytes:0,apiCalls:0});return {ok:true};}
    if(control.action==='revoke_user'){const u=(await pg.query('select id from auth.users where email=$1',[control.email])).rows[0];if(!u)return {ok:false};await pg.query('delete from auth.sessions where user_id=$1',[u.id]);return {ok:true};}
    if(control.action==='clear_acceptances'){await pg.exec('delete from public.legal_acceptances');return {ok:true};}
    if(control.action==='seed_benchmark_customers'){
     const count=Number(control.count||100);if(!Number.isInteger(count)||count<1||count>1000)return {ok:false,error:'Invalid synthetic customer count'};
     await pg.query("insert into public.customers(id,organization_id,unit_id,first_name,last_name,phone) select ('71100000-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid,'30000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000001','Benchmark '||lpad(n::text,4,'0'),'Fictício','6298'||lpad(n::text,7,'0') from generate_series(1,$1::int) n on conflict(id) do nothing",[count]);
     return {ok:true,synthetic:true,customers_added:count};
    }
    if(control.action==='set_role'){
     if(!['owner','manager','barber','receptionist'].includes(control.role))return {ok:false,error:'Invalid fixture role'};
     const r=await pg.query('update public.memberships m set role=$1::public.member_role from auth.users u where u.id=m.user_id and u.email=$2 returning m.id',[control.role,control.email]);
     return {ok:r.rows.length===1};
    }
    if(control.action==='set_permission'){
     if(!/^[a-z_]+\.[a-z_]+$/.test(control.permission||'')||![true,false,null].includes(control.allowed))return {ok:false,error:'Invalid fixture permission'};
     const m=(await pg.query('select m.id,m.organization_id from public.memberships m join auth.users u on u.id=m.user_id where u.email=$1',[control.email])).rows[0];
     if(!m)return {ok:false};
     const unit=control.unit_id||null;
     if(control.allowed===null)await pg.query('delete from public.permission_overrides where membership_id=$1 and unit_id is not distinct from $2::uuid and permission=$3',[m.id,unit,control.permission]);
     else await pg.query('insert into public.permission_overrides(organization_id,membership_id,unit_id,permission,allowed) values($1,$2,$3,$4,$5) on conflict(membership_id,unit_id,permission) do update set allowed=excluded.allowed',[m.organization_id,m.id,unit,control.permission,control.allowed]);
     return {ok:true};
    }
    if(control.action==='set_org_status'||control.action==='set_member_status'){
     if(!['active','suspended'].includes(control.status))return {ok:false,error:'Invalid fixture status'};
     const m=(await pg.query('select m.id,m.organization_id from public.memberships m join auth.users u on u.id=m.user_id where u.email=$1',[control.email])).rows[0];
     if(!m)return {ok:false};
     if(control.action==='set_org_status')await pg.query('update public.organizations set status=$1::public.account_status where id=$2',[control.status,m.organization_id]);
     else await pg.query('update public.memberships set status=$1::public.account_status where id=$2',[control.status,m.id]);
     return {ok:true};
    }
    if(control.action==='publish_legal_revision'){
     const kind=control.kind||'terms';if(!['terms','privacy','cookies'].includes(kind))return {ok:false,error:'Invalid fixture document'};
     // Publish through the same guarded SQL as the product, using only the
     // seeded synthetic Super Admin and a visibly fictitious document.
     const ids=(await pg.query('select id from private.legal_current()')).rows.map(x=>x.id);
     await fixture.call(5,'barberos_legal',{action:'accept',p:{terms:true,privacy:true,cookies:true,document_ids:ids}});
     const date=(await pg.query("select to_char(now() at time zone 'America/Sao_Paulo','YYYY-MM-DD') value")).rows[0].value;
     const d=await fixture.call(5,'barberos_legal',{action:'document_save',p:{kind,version:'fixture-'+Date.now(),content:'Documento fictício para testar mudança de versão no ambiente local.',effective_on:date,requires_ack:true}});
     await fixture.call(5,'barberos_legal',{action:'publish',p:{id:d.id,reviewed:true}});
     return {ok:true,document_id:d.id};
    }
    return {ok:false,error:'Unsupported fixture control'};
   });res.setHeader('Content-Type','application/json');res.end(JSON.stringify(result));return;
  }
  metrics.apiCalls++;
  const request=new Request(new URL(req.url||'/',origin),{method:req.method,headers:req.headers,...(body.length?{body}:{}),duplex:'half'});
  const response=await handle(request,cfg,transport);res.statusCode=response.status;
  for(const [key,value]of response.headers)if(key!=='set-cookie')res.setHeader(key,value);
  const cookies=response.headers.getSetCookie();if(cookies.length)res.setHeader('set-cookie',cookies);
  res.end(Buffer.from(await response.arrayBuffer()));
 }catch(error){console.error('Fixture server error',error.message);res.statusCode=500;res.end('Fixture server error');}
});
server.listen(port,'127.0.0.1',()=>console.log('LOCAL_FIXTURE_READY http://127.0.0.1:'+port+'; origin='+origin+'; release='+release+'; auth simulated; RPC SQL real; password=TesteRC15!2026'));
for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>server.close(async()=>{await pg.close();process.exit(0)}));
