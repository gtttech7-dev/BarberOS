import {publicManifest} from '../../shared/public-content.ts';
import {marketingPublic,marketingAdmin,marketingLead} from '../features/marketing.ts';
import {privateCommand,publicCommand} from '../features/commands.ts';
import {randomUUID} from 'node:crypto';
import {context,requireAdmin,requireUnit,requirePermission} from '../auth/context.ts';
import {email,field,forbidden,HttpError,object,unauthorized} from './errors.ts';
import {settings,Supabase} from '../integrations/supabase.ts';
import type {Settings} from '../integrations/supabase.ts';
import {loginResult} from '../auth/local-cache.ts';
import {reserveLogin} from '../auth/login-limit.ts';
import {pendingRevocation,rememberRevocation,readCookies,issueCookies,clearCookies,validateTokens,type AuthToken} from '../auth/session.ts';
const json=(status:number,data:unknown,requestId:string)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Request-Id':requestId,'Referrer-Policy':'no-referrer'}});
async function body(request:Request,maxBytes=8192){if(!request.headers.get('content-type')?.toLowerCase().startsWith('application/json'))throw new HttpError(415,'CONTENT_TYPE','Envie JSON.');const reader=request.body?.getReader();if(!reader)throw new HttpError(400,'INVALID_BODY','Dados inválidos.');const decoder=new TextDecoder();let bytes=0;let raw='';while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>maxBytes){await reader.cancel();throw new HttpError(413,'TOO_LARGE','Dados acima do limite.');}raw+=decoder.decode(value,{stream:true});}raw+=decoder.decode();try{return object(JSON.parse(raw));}catch{throw new HttpError(400,'INVALID_BODY','Dados inválidos.');}}
const isAuthError=(e:unknown)=>e instanceof HttpError&&e.status===401;
async function rotate(db:Supabase,refresh:string){return validateTokens(await db.call<AuthToken>('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:refresh},authFailure:true}));}
async function revoke(db:Supabase,token:string,scope='local'){await db.call('/auth/v1/logout?scope='+scope,{method:'POST',token,authFailure:true});}
export async function handle(request:Request,config?:Settings,transport:typeof fetch=fetch):Promise<Response>{
 const requestId=randomUUID();
 let cookieConfig:Settings|undefined; let clearOnFailure=false; let rotated:AuthToken|undefined;
 try{
  const path=new URL(request.url).pathname.replace(/\/$/,''); const method=request.method;
  if(path==='/api/v1/health'&&method==='GET')return json(200,{status:'ok',stage:7,release:'1.0.0-rc.16.1'},requestId);
  if(path==='/api/v1/ready'&&method==='GET'){const cfg=config??settings();return json(200,{status:'ok',configuration:'basic-valid',database:'not-tested',origin:cfg.origin},requestId);}
  const manifest=/^\/api\/v1\/public-manifest\/([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(path);if(manifest&&manifest[1]!.length<=80&&method==='GET')return new Response(JSON.stringify(publicManifest(manifest[1]!)),{headers:{'Content-Type':'application/manifest+json','Cache-Control':'public, max-age=300','X-Content-Type-Options':'nosniff'}});
  const marketingRoute=/^\/api\/v1\/marketing\/(page|public|sitemap|robots|admin|lead)$/.exec(path);
  if(marketingRoute){
   const action=marketingRoute[1]!;
   if(['page','public','sitemap','robots'].includes(action)){if(method!=='GET')throw new HttpError(405,'METHOD','Método não permitido.');return await marketingPublic(request,config??settings(),transport,action as 'page'|'public'|'sitemap'|'robots');}
   if(method!=='POST')throw new HttpError(405,'METHOD','Método não permitido.');
   const cfg=config??settings();cookieConfig=cfg;
   if(request.headers.get('origin')!==cfg.origin||request.headers.get('sec-fetch-site')==='cross-site')throw forbidden();
   const data=await body(request,action==='admin'?150000:8192);
   if(action==='lead')return await marketingLead(request,cfg,transport,data);
   const token=readCookies(request,cfg).access;if(!token)throw unauthorized();
   const db=new Supabase(cfg,transport),c=await context(db,token,cfg.contextRpc,cfg.contextRpcV15);requireAdmin(c);
   if(c.profile.must_change_password)throw forbidden();
   if(cfg.legalGate&&c.legal?.required)throw new HttpError(428,'LEGAL_REQUIRED','Aceite os documentos vigentes.');
   return await marketingAdmin(request,cfg,transport,c.user.id,String(data.action??''),object(data.p??{}));
  }
  const known=['/api/v1/auth/login','/api/v1/auth/session','/api/v1/auth/logout','/api/v1/auth/password','/api/v1/auth/email','/api/v1/me','/api/v1/organizations','/api/v1/units','/api/v1/admin/context','/api/v1/legal/public','/api/v1/legal/command'];
  const commandPath=/^\/api\/v1\/commands\/(home|workspace_preferences|attendance_items|checkout|benefits|business|workspace|admin|oper|page|public|owner_units|finance|commission|pos|mixed_payment|relationship|club|reports)$/.exec(path);
  const unitPath=/^\/api\/v1\/units\/([0-9a-f-]{36})$/i.exec(path);
  if(!known.includes(path)&&!unitPath&&!commandPath)throw new HttpError(404,'NOT_FOUND','Rota não encontrada.');
  if(((path.includes('/auth/')||path==='/api/v1/legal/command'||commandPath)&&method!=='POST')||(!path.includes('/auth/')&&path!=='/api/v1/legal/command'&&!commandPath&&method!=='GET'))throw new HttpError(405,'METHOD','Método não permitido.');
  const cfg=config??settings(); cookieConfig=cfg; const db=new Supabase(cfg,transport);
  if(method==='POST'&&(request.headers.get('origin')!==cfg.origin||request.headers.get('sec-fetch-site')==='cross-site'))throw forbidden();
  if(path==='/api/v1/legal/public')return json(200,await db.call('/rest/v1/rpc/barberos_legal_public',{method:'POST',body:{}}),requestId);
  if(commandPath?.[1]==='public')return json(200,await publicCommand(await body(request),request,cfg,transport),requestId);
  // Credentials are accepted only from host-only HttpOnly cookies; no JS bearer fallback.
  if(path==='/api/v1/auth/login'||path==='/api/v1/auth/session'){
   const pending=pendingRevocation(request,cfg);
   if(pending.access||pending.refresh)throw new HttpError(409,'LOGOUT_REVOCATION','Conclua o encerramento da sessão anterior.');
  }
  if(path==='/api/v1/auth/login'){
   const data=await body(request);const address=email(field(data,'email',3,254));const password=field(data,'password',1,256);
   const reservation=await reserveLogin(cfg,address,transport);let auth:AuthToken;
   try{auth=validateTokens(await db.call<AuthToken>('/auth/v1/token?grant_type=password',{method:'POST',body:{email:address,password},authFailure:true}));}
   catch(error){const failed=error instanceof HttpError&&error.status===401;const wait=reservation?await reservation.finish(failed?'failure':'cancelled'):0;if(failed&&wait>0)throw new HttpError(429,'RATE_LIMIT','Aguarde antes de tentar novamente.',wait);if(failed)throw new HttpError(401,'INVALID_CREDENTIALS','E-mail ou senha incorretos. Confira os dados e tente novamente.');throw error;}
   if(reservation)await reservation.finish('success');
   try{const c=await context(db,auth.access_token,cfg.contextRpc,cfg.contextRpcV15);return issueCookies(json(200,loginResult(c,cfg),requestId),auth,cfg);}catch(error){await revoke(db,auth.access_token).catch(()=>{});throw error;}
  }
  if(path==='/api/v1/auth/logout'){
   await body(request); clearOnFailure=true;
   const current=readCookies(request,cfg), pending=pendingRevocation(request,cfg);
   const retry=!!(pending.access||pending.refresh);
   let {access,refresh}=retry?pending:current;
   const ended=(revoked:boolean)=>{
    const response=clearCookies(json(200,{ok:true,revoked},requestId),cfg);
    return retry?rememberRevocation(response,cfg):response;
   };
   try{
    if(access){
     try{await revoke(db,access);return ended(true);}
     catch(e){if(!isAuthError(e))throw e;}
    }
    if(!refresh)return ended(false);
    const fresh=await rotate(db,refresh);
    access=fresh.access_token;
    refresh=fresh.refresh_token;
    await revoke(db,access);
    return ended(true);
   }catch(e){
    if(isAuthError(e))return ended(false);
    const failure=json(503,{error:{code:'LOGOUT_REVOCATION',message:'Acesso bloqueado. O servidor ainda não confirmou o encerramento. Tente novamente.'}},requestId);
    return rememberRevocation(clearCookies(failure,cfg),cfg,access,refresh);
   }
  }
  if(path==='/api/v1/auth/session'){
   await body(request);clearOnFailure=true;
   const cookies=readCookies(request,cfg);
   if(cookies.access){try{return json(200,loginResult(await context(db,cookies.access,cfg.contextRpc,cfg.contextRpcV15),cfg),requestId);}catch(e){if(e instanceof HttpError&&e.status===403)await revoke(db,cookies.access).catch(()=>{});if(!isAuthError(e))throw e;}}
   if(!cookies.refresh)throw unauthorized();
   rotated=await rotate(db,cookies.refresh);
   let c;try{c=await context(db,rotated.access_token,cfg.contextRpc,cfg.contextRpcV15);}catch(e){if(e instanceof HttpError&&[401,403].includes(e.status))await revoke(db,rotated.access_token).catch(()=>{});throw e;}
   return issueCookies(json(200,loginResult(c,cfg),requestId),rotated,cfg);
  }
  const token=readCookies(request,cfg).access;
  if(!token)throw unauthorized();
  if(path==='/api/v1/legal/command'){const data=await body(request,150000);const action=field(data,'action',1,40);if(!['status','accept','request_list','request_create','admin_list','identity_save','document_save','publish','request_update'].includes(action))throw new HttpError(400,'INVALID_ACTION','Operação inválida.');return json(200,await db.call('/rest/v1/rpc/barberos_legal',{method:'POST',token,body:{action,p:object(data.p??{})}}),requestId);}
  const c=await context(db,token,cfg.contextRpc,cfg.contextRpcV15).catch(error=>{
   if(error instanceof HttpError && error.status===403)
    throw new HttpError(403,'SESSION_INVALID','Acesso interrompido. Entre novamente para validar sua conta.');
   throw error;
  });
  if(cfg.legalGate&& !path.startsWith('/api/v1/auth/')){const legal=c.legal??await db.call<{required:boolean}>('/rest/v1/rpc/barberos_legal',{method:'POST',token,body:{action:'gate',p:{}}});if(legal.required)throw new HttpError(428,'LEGAL_REQUIRED','Leia e aceite os documentos vigentes antes de continuar.');}
  if(commandPath){const domain=commandPath[1] as 'home'|'workspace_preferences'|'attendance_items'|'checkout'|'benefits'|'business'|'workspace'|'admin'|'oper'|'page'|'owner_units'|'finance'|'commission'|'pos'|'mixed_payment'|'relationship'|'club'|'reports';return json(200,await privateCommand(domain,await body(request,domain==='page'?1400000:domain==='admin'?65536:domain==='business'?32768:8192),c,db,token,cfg,transport),requestId);}
  if(path==='/api/v1/me')return json(200,c,requestId);
  if(path==='/api/v1/admin/context'){requireAdmin(c);return json(200,c,requestId);}
  if(path==='/api/v1/organizations'){if(c.admin)throw forbidden();return json(200,c.organization?[c.organization]:[],requestId);}
  if(path==='/api/v1/units'){if(c.admin)throw forbidden();return json(200,c.units,requestId);}
  if(unitPath){requirePermission(c,'unit.view',unitPath[1]!);return json(200,requireUnit(c,unitPath[1]!),requestId);}
  if(path==='/api/v1/auth/password'||path==='/api/v1/auth/email'){
   const data=await body(request);const current=field(data,'currentPassword',1,256);
   const value=path.endsWith('/password')?field(data,'newPassword',c.admin?12:8,256):email(field(data,'newEmail',3,254));
   if(path.endsWith('/password')&&Buffer.byteLength(value,'utf8')>72)throw new HttpError(400,'PASSWORD_TOO_LONG','A senha deve ter no máximo 72 bytes em UTF-8.');
   if(path.endsWith('/password')&&value===current)throw new HttpError(400,'SAME_PASSWORD','Escolha uma senha diferente.');
   if(path.endsWith('/email')&&value===c.user.email.toLowerCase())throw new HttpError(400,'SAME_EMAIL','Escolha outro e-mail.');
   const fresh=validateTokens(await db.call<AuthToken>('/auth/v1/token?grant_type=password',{method:'POST',body:{email:c.user.email,password:current},authFailure:true}));
   try{
    if(fresh.user.id!==c.user.id)throw forbidden();
    await context(db,fresh.access_token,cfg.contextRpc,cfg.contextRpcV15);
    await db.call(`/auth/v1/user${path.endsWith('/email')?'?redirect_to='+encodeURIComponent(cfg.origin+'/login'):''}`,{method:'PUT',token:fresh.access_token,body:path.endsWith('/password')?{password:value}:{email:value}});
    if(path.endsWith('/password')){try{await db.call('/auth/v1/logout?scope=global',{method:'POST',token:fresh.access_token});}catch{await revoke(db,token).catch(()=>{});return clearCookies(json(200,{ok:true,reauthenticate:true,revocationPending:true},requestId),cfg);}}
    const result=json(200,{ok:true,reauthenticate:path.endsWith('/password'),verificationRequired:path.endsWith('/email')},requestId);return path.endsWith('/password')?clearCookies(result,cfg):result;
   }finally{await db.call('/auth/v1/logout?scope=local',{method:'POST',token:fresh.access_token}).catch(()=>{});}
  }
  throw new HttpError(404,'NOT_FOUND','Rota não encontrada.');
 }catch(e){const error=e instanceof HttpError?e:new HttpError(500,'INTERNAL','Não foi possível concluir a operação.');if(error.status>=500)console.warn('barberos_api_error',{code:error.code,status:error.status,request_id:requestId});const result=json(error.status,{error:{code:error.code,message:error.message},request_id:requestId},requestId);if(error.status===429&&error.retryAfter!==undefined)result.headers.set('Retry-After',String(error.retryAfter));if(cookieConfig&&clearOnFailure&&[401,403].includes(error.status))return clearCookies(result,cookieConfig);if(cookieConfig&&rotated&&!([401,403].includes(error.status)))return issueCookies(result,rotated,cookieConfig);return result;}
}
