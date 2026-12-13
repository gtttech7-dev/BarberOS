import {HttpError,field,email,object} from '../http/errors.ts';
import {phoneDigits} from '../../shared/br.ts';
import {Supabase} from '../integrations/supabase.ts';
import type {Context} from '../../shared/contracts.ts';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function onboardingPayload(p:Record<string,unknown>){
 const required=(key:string,max=120)=>field(p,key,1,max).trim();
 const id=(key:string)=>{const s=required(key,36);if(!uuid.test(s))throw new HttpError(400,'INVALID_FIELD',`Seleção inválida: ${key==='plan_id'?'plano':'cadastro'}.`);return s};
 const phone=(key:string)=>{if(!p[key])return '';try{return phoneDigits(String(p[key]))}catch{throw new HttpError(400,'INVALID_PHONE','Informe um telefone brasileiro com DDD.')}};
 const date=(key:string,optional=false)=>{const v=String(p[key]??'');if(optional&&!v)return '';if(!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v)throw new HttpError(400,'INVALID_DATES','Confira as datas do contrato.');return v};
 const starts_on=date('starts_on'),due_on=date('due_on'),trial_until=date('trial_until',true);if(due_on<starts_on||(trial_until&&(trial_until<starts_on||trial_until>due_on)))throw new HttpError(400,'INVALID_DATES','Vencimento e teste devem respeitar o início do contrato.');
 const slug=required('slug',80);if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))throw new HttpError(400,'INVALID_SLUG','Use apenas letras minúsculas, números e hífens no endereço público.');
 const existing=p.organization_id?id('organization_id'):null;
 const unit_name=required('unit_name');if(!unit_name)throw new HttpError(400,'INVALID_FIELD','Informe o nome da barbearia.');
 const result={request_id:id('request_id'),organization_id:existing,plan_id:id('plan_id'),unit_name,slug,starts_on,due_on,trial_until,address:String(p.address??'').trim().slice(0,500),whatsapp:phone('whatsapp'),...(existing?{}:{name:required('name'),organization_name:required('organization_name'),email:email(required('email',254)),phone:phone('phone')})};
 if(!existing&&(!result.name||!result.organization_name))throw new HttpError(400,'INVALID_FIELD','Informe o proprietário e o nome comercial.');return result;
}
export async function onboard(p:Record<string,unknown>,c:Context,db:Supabase,token:string,privileged:()=>{db:Supabase;token?:string}){
 if(!c.admin)throw new HttpError(403,'FORBIDDEN','Acesso não autorizado.');
 const safe=onboardingPayload(p);const call=(action:string,data:unknown)=>db.call('/rest/v1/rpc/barberos_onboarding',{method:'POST',token,body:{action,p:data}});
 const pre=object(await call('preflight',safe));if(pre.completed===true)return pre;
 let uid=typeof pre.user_id==='string'&&uuid.test(pre.user_id)?pre.user_id:undefined;
 if(!safe.organization_id&&!uid){const password=field(p,'password',8,256);if(Buffer.byteLength(password,'utf8')>72)throw new HttpError(400,'INVALID_PASSWORD','A senha excede o limite de 72 bytes.');const a=privileged();const created=await a.db.call<{id?:string;user?:{id:string}}>('/auth/v1/admin/users',{method:'POST',token:a.token,body:{email:safe.email,password,email_confirm:true,app_metadata:{barberos_provision_actor:c.user.id,barberos_provision_nonce:safe.request_id,barberos_provision_kind:'onboard'}}});uid=created.id??created.user?.id;if(!uid||!uuid.test(uid))throw new HttpError(503,'PROVISION_RECONCILE','Criação não confirmada. Retome o mesmo rascunho antes de repetir.');}
 // Auth is external to PostgreSQL. A retry with the same request id recovers the account via server-owned metadata.
 return call('commit',{...safe,user_id:uid});
}
