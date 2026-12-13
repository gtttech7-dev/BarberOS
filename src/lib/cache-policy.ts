import {PRIVATE_ENTRY_BUDGET} from './storage-budgets.ts';
import type {PerformanceMode} from '../../shared/performance-mode.ts';
// Read freshness is not commercial authorization. Never cache critical quotes/availability.
let profile:PerformanceMode='balanced';
export function setPerformanceMode(next:PerformanceMode='balanced'){profile=next;}
export const SESSION_INTERVAL_MS = 300_000;
export const SESSION_FOCUS_COOLDOWN_MS = 60_000;
export const SESSION_RECONNECT_COOLDOWN_MS = 5_000;
export function sessionCheckDue(now: number, last: number, reason: 'interval'|'focus'|'online', visible: boolean, online: boolean, signedOut: boolean) {
  if (!visible || !online || signedOut) return false;
  const wait = reason === 'interval' ? (profile==='performance'?120_000:SESSION_INTERVAL_MS) : reason === 'focus' ? (profile==='economy'?120_000:profile==='performance'?30_000:SESSION_FOCUS_COOLDOWN_MS) : SESSION_RECONNECT_COOLDOWN_MS;
  return last === 0 || now < last || now - last >= wait;
}
function baseReadTtl(domain: string, action: string): number {
  if (domain === 'public') return action === 'catalog' ? 60_000 : 0;
  if (['finance','commission','pos','mixed_payment','checkout','benefits'].includes(domain)) return 0;
  if (action === 'customer_detail') return 0;
  if (['slots','agenda','queue_list','preview','calendar','finance_summary','exception_preview','receipt_details'].includes(action)) return 0;
  if (domain === 'oper' && action === 'catalog') return 1_800_000;
  if (domain === 'oper' && action === 'categories_list') return 3_600_000;
  if (domain === 'business' && action === 'notifications') return 180_000;
  if (domain === 'home' && action === 'summary') return 120_000;
  if (domain === 'oper' && action === 'customers') return 300_000;
  if (domain === 'workspace' && action === 'customer_history') return 60_000;
  if (domain === 'reports') return 30_000;
  return 15_000;
}

export function readTtl(domain:string,action:string):number{const ttl=baseReadTtl(domain,action);if(!ttl||domain==='public')return ttl;return Math.round(ttl*(profile==='economy'?2:profile==='performance'?0.5:1));}

// Explicit allowlist: a new command never becomes persistent by default.
// Financial balances, receipts, authorization, quotes and availability stay online/RAM.
const persistence:Record<string,Record<string,number>>={
 home:{message_list:180_000},
 workspace_preferences:{multiunit_get:7_200_000},
 oper:{catalog:7_200_000,categories_list:86_400_000,customers:1_800_000,agenda:900_000,schedule_list:1_800_000,hours_week_get:7_200_000,exception_list:600_000,setup_progress:120_000},
 workspace:{calendar:900_000},
 business:{customers_page:1_800_000,setup_checklist:120_000,whatsapp_templates:7_200_000,inventory:300_000,inventory_history:900_000,module_list:1_800_000,recurring_list:300_000},
 benefits:{commission_rules:600_000,club_options:300_000},
 finance:{financial_categories:7_200_000,categories_list:7_200_000,products:1_800_000},
 relationship:{loyalty_list:300_000,reviews_list:300_000},
 club:{list:300_000},
 reports:{summary:300_000,ranking:300_000,history:1_800_000,history_page:1_800_000,goals:600_000,demand:600_000,forecast:120_000},
 owner_units:{list:7_200_000},
 page:{get:600_000,revisions:600_000},
 // The legacy admin_list also contains invoices, receipts and current balances.
 // Keep that entire aggregate in RAM; only narrower admin projections persist.
 admin:{admin_directory:300_000,module_visibility_get:1_800_000,page_get:600_000}
};
export function persistentTtl(domain:string,action:string){const base=persistence[domain]?.[action]??0;return Math.round(base*(profile==='economy'?1.5:profile==='performance'?0.5:1));}
export function manualSnapshot(domain:string,action:string){return domain==='oper'&&action==='agenda'||domain==='workspace'&&action==='calendar';}
export function persistentPayloadAllowed(domain:string,action:string,value:unknown){
 if(!persistentTtl(domain,action))return false;
 let serialized:string;try{serialized=JSON.stringify(value);}catch{return false;}
 if(!serialized||new TextEncoder().encode(serialized).byteLength>PRIVATE_ENTRY_BUDGET||/"(?:password(?:_[a-z]+)?|encrypted_password|(?:access|refresh|auth)_?token|token|service_?role|api_?key|card_number|cvv|secret)"\s*:/i.test(serialized))return false;
 if(domain==='business'&&action==='customers_page'){
  const data=value&&typeof value==='object'?value as Record<string,unknown>:{};
  if(!Array.isArray(data.items)||data.items.length>50)return false;
  const allowed=new Set(['id','first_name','last_name','phone','origin','active','visits','last_visit','created_at','suggestions']);
  if(data.items.some(item=>!item||typeof item!=='object'||Object.keys(item).some(key=>!allowed.has(key))))return false;
 }
 if(domain==='oper'&&action==='customers'){
  // Notes can contain sensitive free text. Do not silently remove them: the edit
  // form needs the intact payload. These particular pages remain in RAM only.
  const data=value&&typeof value==='object'?value as Record<string,unknown>:{};
  if(Array.isArray(data.customers)&&data.customers.some(c=>c&&typeof c==='object'&&String((c as Record<string,unknown>).notes??'').trim()))return false;
 }
 return true;
}
