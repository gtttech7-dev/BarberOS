import type { PerformanceMode } from './performance-mode.ts';
import type { Role, Override } from './permissions.ts';
export interface Organization { multiunit_enabled?:boolean; id:string; name:string; status:'active'|'suspended'|'archived' }
export interface Unit { is_primary?:boolean; id:string; organization_id:string; name:string; slug:string; timezone:string; status:'active'|'suspended'|'archived' }
export interface Membership { id:string; organization_id:string; role:Role; status:'active'|'suspended'|'archived' }
export interface Profile { must_change_password?:boolean; id:string; display_name:string; status:'active'|'suspended'|'archived' }
export interface LegalContext { configured:boolean; required:boolean; revision:string }
export interface LocalCacheGrant { schema:1; scope:string; account:string; key:string; issuedAt:number; expiresAt:number }
export interface Context { user:{id:string;email:string}; profile:Profile; admin:boolean; membership:Membership|null; organization:Organization|null; units:Unit[]; overrides:Override[]; performanceMode?:PerformanceMode; legal?:LegalContext }
export interface LoginResult { context:Context; localCache?:LocalCacheGrant }
