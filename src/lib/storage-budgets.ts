// RC15 expanded cache. Budgets count payload bytes, not browser/DB overhead.
// 1,900 MiB is approximately 2 GB decimal, split across the three stores.
export const MIB=1024*1024;
export const RAM_BUDGET=40*MIB;
export const RAM_ENTRIES=1000;
export const RAM_ENTRY_BUDGET=5*MIB;
export const PRIVATE_ACCOUNT_BUDGET=750*MIB;
export const PRIVATE_GLOBAL_BUDGET=1200*MIB;
export const PRIVATE_ENTRY_BUDGET=5*MIB;
// AES-GCM adds a 16-byte tag; reserve 512 bytes for routing metadata.
export const PRIVATE_ENTRY_OVERHEAD=16+512;
export const PUBLIC_MAX_ENTRIES=160;
export const PUBLIC_MAX_ENTRY_BYTES=1280*1024;
export const PUBLIC_CATALOG_BUDGET=200*MIB;
// public/sw.js is a standalone classic worker; its constants are checked by tests.
export const STATIC_BUDGET=500*MIB;
export const STATIC_ENTRIES=2400;
export const TOTAL_PERSISTENT_BUDGET=PRIVATE_GLOBAL_BUDGET+PUBLIC_CATALOG_BUDGET+STATIC_BUDGET;

export type BudgetRow={id:string;account:string;scope:string;schema:number;until:number;lastUsed:number;bytes:number;domain:string;action:string;query:string};
// Pure planner; never loads/decrypts data. Reclaim only the current account if
// its cap is exceeded, then reclaim global LRU across accounts if needed.
export function privateEvictions(rows:BudgetRow[],entry:Pick<BudgetRow,'id'|'account'|'bytes'>,now:number){
 const remove=new Set<string>();const valid:BudgetRow[]=[];let account=entry.bytes,global=entry.bytes;
 for(const row of rows){
  if(row.id===entry.id||row.schema!==1||!Number.isFinite(row.until)||row.until<=now||!Number.isFinite(row.lastUsed)||!Number.isSafeInteger(row.bytes)||row.bytes<=0||row.bytes>PRIVATE_ENTRY_BUDGET+PRIVATE_ENTRY_OVERHEAD){remove.add(row.id);continue;}
  valid.push(row);global+=row.bytes;if(row.account===entry.account)account+=row.bytes;
 }
 valid.sort((a,b)=>a.lastUsed-b.lastUsed||a.id.localeCompare(b.id));
 for(const row of valid){if(account<=PRIVATE_ACCOUNT_BUDGET)break;if(row.account!==entry.account)continue;remove.add(row.id);account-=row.bytes;global-=row.bytes;}
 for(const row of valid){if(global<=PRIVATE_GLOBAL_BUDGET)break;if(remove.has(row.id))continue;remove.add(row.id);global-=row.bytes;if(row.account===entry.account)account-=row.bytes;}
 return [...remove];
}
