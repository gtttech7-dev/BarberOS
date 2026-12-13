import {isPerformanceMode} from '../../shared/performance-mode.ts';
import type { Context, Membership, Organization, Profile, Unit, LegalContext } from '../../shared/contracts.ts';
import type { Override } from '../../shared/permissions.ts';
import {isRole,can} from '../../shared/permissions.ts';
import {forbidden, unauthorized} from '../http/errors.ts';
import {Supabase} from '../integrations/supabase.ts';
type ContextRows={performance_mode?:unknown;legal?:LegalContext;user_id:string;profiles:Profile[];admins:{user_id:string}[];members:Membership[];orgs:Organization[];units:Unit[];overrides:Override[]};
export async function context(db:Supabase,token:string,consolidated=false,rc15=false):Promise<Context>{
 const user=await db.call<{id:string;email?:string}>('/auth/v1/user',{token,authFailure:true});
 if(!user.id||!user.email)throw unauthorized();
 const snapshot=consolidated||rc15?await db.call<ContextRows>('/rest/v1/rpc/'+(rc15?'barberos_rc15_context':'barberos_rc14_context'),{method:'POST',token,body:{}}):undefined;
 if((consolidated||rc15)&&(!snapshot||snapshot.user_id!==user.id||!Array.isArray(snapshot.profiles)||!Array.isArray(snapshot.admins)||!Array.isArray(snapshot.members)||!Array.isArray(snapshot.orgs)||!Array.isArray(snapshot.units)||!Array.isArray(snapshot.overrides)))throw forbidden();
 if(rc15&&(!snapshot?.legal||typeof snapshot.legal.configured!=='boolean'||typeof snapshot.legal.required!=='boolean'||typeof snapshot.legal.revision!=='string'))throw forbidden();
 const mode={...(isPerformanceMode(snapshot?.performance_mode)?{performanceMode:snapshot.performance_mode}:{}),...(rc15?{legal:snapshot!.legal}:{})};
 const [profiles,admins,members]=snapshot?[snapshot.profiles,snapshot.admins,snapshot.members]:await Promise.all([
 db.select<Profile>('profiles',{select:'id,display_name,status,must_change_password',id:`eq.${user.id}`},token),
 db.select<{user_id:string}>('platform_admins',{select:'user_id',user_id:`eq.${user.id}`},token),
 db.select<Membership>('memberships',{select:'id,organization_id,role,status',user_id:`eq.${user.id}`},token)]);
 const profile=profiles[0]; if(profiles.length!==1||!profile||profile.id!==user.id||profile.status!=='active')throw forbidden();
 const admin=admins.length===1; if(admin){if(members.length)throw forbidden();return {user:{id:user.id,email:user.email},profile,admin:true,membership:null,organization:null,units:[],overrides:[],...mode};}
 const membership=members[0]; if(members.length!==1||!membership||membership.status!=='active'||!isRole(membership.role))throw forbidden();
 const [orgs,units,overrides]=snapshot?[snapshot.orgs,snapshot.units,snapshot.overrides]:await Promise.all([
 db.select<Organization>('organizations',{select:'id,name,status,multiunit_enabled',id:`eq.${membership.organization_id}`},token),
 db.select<Unit>('barbershops',{select:'id,organization_id,name,slug,timezone,status,is_primary',organization_id:`eq.${membership.organization_id}`,order:'name.asc'},token),
 db.select<Override>('permission_overrides',{select:'permission,allowed,unit_id',membership_id:`eq.${membership.id}`},token)]);
 const organization=orgs[0];if(orgs.length!==1||!organization||organization.id!==membership.organization_id||organization.status!=='active')throw forbidden();
 return {user:{id:user.id,email:user.email},profile,admin:false,membership,organization,units:units.filter(u=>u.organization_id===membership.organization_id&&u.status==='active'),overrides,...mode};
}
export function requireAdmin(c:Context){if(!c.admin)throw forbidden();}
export function requireUnit(c:Context,id:string):Unit{if(c.admin||!c.membership)throw forbidden();const unit=c.units.find(u=>u.id===id&&u.organization_id===c.membership?.organization_id&&u.status==='active');if(!unit)throw forbidden();return unit;}

export function requirePermission(c:Context,permission:string,unitId:string|null){if(c.admin||!c.membership)throw forbidden();if(unitId!==null)requireUnit(c,unitId);if(!can(c.membership.role,permission,c.overrides,unitId))throw forbidden();}
