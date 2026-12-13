import {createHmac} from 'node:crypto';
import {Supabase,type Settings} from '../integrations/supabase.ts';
import {HttpError} from '../http/errors.ts';
type Reservation={attempt_id:string|null;retry_after:number};
export async function reserveLogin(cfg:Settings,address:string,transport:typeof fetch){
 if(!cfg.loginRateLimit)return null;
 if(!cfg.adminKey)throw new HttpError(503,'CONFIGURATION','A proteção de acesso precisa ser configurada no servidor.');
 if(!cfg.adminKey.startsWith('sb_secret_')){try{if(JSON.parse(Buffer.from(cfg.adminKey.split('.')[1]??'','base64url').toString()).role!=='service_role')throw new Error();}catch{throw new HttpError(503,'ADMIN_CONFIG','A proteção de acesso precisa de uma chave administrativa válida no servidor.');}}
 const identifier=createHmac('sha256',cfg.adminKey).update('barberos:login-limit:v1:'+address.toLowerCase()).digest('hex');
 const admin=new Supabase({...cfg,key:cfg.adminKey},transport);
 const token=cfg.adminKey.startsWith('sb_secret_')?undefined:cfg.adminKey;
 const result=await admin.call<Reservation>('/rest/v1/rpc/barberos_rc15_login_limit',{method:'POST',token,body:{action:'reserve',identifier,attempt:null,outcome:null}});
 if(!result.attempt_id)throw new HttpError(429,'RATE_LIMIT','Aguarde antes de tentar novamente.',Math.max(1,Math.min(3600,Number(result.retry_after)||1)));
 return {finish:async(outcome:'success'|'failure'|'cancelled')=>{const finished=await admin.call<{retry_after:number}>('/rest/v1/rpc/barberos_rc15_login_limit',{method:'POST',token,body:{action:'finish',identifier,attempt:result.attempt_id,outcome}});return Math.max(0,Math.min(3600,Number(finished.retry_after)||0));}};
}
