import {createHash,createHmac} from 'node:crypto';
import type {Context,LocalCacheGrant,LoginResult} from '../../shared/contracts.ts';
import type {Settings} from '../integrations/supabase.ts';

// This dedicated backend secret never leaves the server. Different authorization
// contexts receive independent derived keys; the response is always no-store.
export function cacheAuthorizationFingerprint(c:Context):string {
 const scopes=c.units.map(u=>({id:u.id,organization_id:u.organization_id,status:u.status})).sort((a,b)=>a.id.localeCompare(b.id));
 const overrides=[...c.overrides].sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
 return createHash('sha256').update(JSON.stringify({schema:1,user:c.user.id,profile:c.profile.status,passwordChange:c.profile.must_change_password===true,admin:c.admin,membership:c.membership,organization:c.organization?.id,organizationStatus:c.organization?.status,scopes,overrides,legal:c.legal?.revision})).digest('hex');
}
export function createLocalCacheGrant(c:Context,cfg:Settings,now=Date.now()):LocalCacheGrant|undefined {
 if(!cfg.contextRpcV15||!cfg.cacheSecret||Buffer.byteLength(cfg.cacheSecret)<32||!c.legal?.configured||c.legal.required||c.profile.must_change_password)return undefined;
 const sign=(value:string)=>createHmac('sha256',cfg.cacheSecret!).update(value).digest();
 const account=sign('barberos:local-cache:account:v1:'+c.user.id).toString('hex');
 const scope=sign('barberos:local-cache:scope:v1:'+cacheAuthorizationFingerprint(c)).toString('hex');
 return {schema:1,scope,account,key:sign('barberos:local-cache:key:v1:'+scope).toString('base64url'),issuedAt:now,expiresAt:now+300_000};
}
export function loginResult(c:Context,cfg:Settings):LoginResult {const localCache=createLocalCacheGrant(c,cfg);return {context:c,...(localCache?{localCache}:{})};}
