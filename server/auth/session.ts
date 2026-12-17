import type {Settings} from '../integrations/supabase.ts';
import {HttpError,unauthorized} from '../http/errors.ts';
export interface AuthToken {access_token:string;refresh_token:string;expires_in:number;user:{id:string}}
const duration=30*24*60*60;
function names(cfg:Settings,pending=false){const prefix=(cfg.origin.startsWith('https://')?'__Host-':'')+(pending?'logout_':'');return {access:prefix+'barberos_access',refresh:prefix+'barberos_refresh'};}
function valueOk(value:unknown):value is string{return typeof value==='string'&&value.length>0&&value.length<=3500&&/^[A-Za-z0-9._~+\/=\-]+$/.test(value);}
export function validateTokens(auth:AuthToken):AuthToken{if(!auth||!valueOk(auth.access_token)||!valueOk(auth.refresh_token)||!Number.isFinite(auth.expires_in)||auth.expires_in<=0||!auth.user?.id)throw new HttpError(503,'AUTH_RESPONSE','Resposta de autenticação inválida.');return auth;}
export function readCookies(request:Request,cfg:Settings,pending=false){const n=names(cfg,pending);const map=new Map<string,string>();for(const part of (request.headers.get('cookie')??'').split(';')){const i=part.indexOf('=');if(i<0)continue;const key=part.slice(0,i).trim(),val=part.slice(i+1).trim();if(key!==n.access&&key!==n.refresh)continue;if(map.has(key)||!valueOk(val))throw unauthorized();map.set(key,val);}return {access:map.get(n.access),refresh:map.get(n.refresh)};}
function cookie(name:string,value:string,age:number,cfg:Settings){return `${name}=${value}; Path=/; Max-Age=${age}; HttpOnly; SameSite=Strict${cfg.origin.startsWith('https://')?'; Secure':''}`;}
export function issueCookies(response:Response,auth:AuthToken,cfg:Settings){const n=names(cfg);response.headers.append('Set-Cookie',cookie(n.access,auth.access_token,Math.max(1,Math.min(duration,Math.floor(auth.expires_in))),cfg));response.headers.append('Set-Cookie',cookie(n.refresh,auth.refresh_token,duration,cfg));return response;}
export function clearCookies(response:Response,cfg:Settings){const n=names(cfg);response.headers.append('Set-Cookie',cookie(n.access,'',0,cfg));response.headers.append('Set-Cookie',cookie(n.refresh,'',0,cfg));return response;}

// These short-lived, HttpOnly cookies are consumed only by the logout route.
// They are never accepted as access credentials by readCookies().
export function pendingRevocation(request:Request,cfg:Settings) {
  return readCookies(request,cfg,true);
}
export function rememberRevocation(response:Response,cfg:Settings,access?:string,refresh?:string) {
  const n=names(cfg,true);
  for(const [name,value] of [[n.access,access],[n.refresh,refresh]] as const)
    response.headers.append('Set-Cookie',cookie(name,value??'',value?600:0,cfg));
  return response;
}
