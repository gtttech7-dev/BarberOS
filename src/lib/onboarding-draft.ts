export type DraftFields={request_id:string;organization_id:string;name:string;email:string;phone:string;organization_name:string;unit_name:string;address:string;whatsapp:string;slug:string;plan_id:string;starts_on:string;due_on:string;trial_until:string};
const keys=['request_id','organization_id','name','email','phone','organization_name','unit_name','address','whatsapp','slug','plan_id','starts_on','due_on','trial_until'] as const;
export const draftPrefix='barberos:onboarding:';
export const draftTTL=24*60*60*1000;
export function draftRecord(fields:DraftFields,step:number,now=Date.now()){return {fields:Object.fromEntries(keys.map(k=>[k,String(fields[k]??'').slice(0,500)])) as DraftFields,step:Math.max(0,Math.min(4,step)),saved:now};}
export function parseDraft(value:string|null,now=Date.now()){try{const d=JSON.parse(value??'null');if(!d||typeof d.saved!=='number'||d.saved>now||now-d.saved>draftTTL||!d.fields||typeof d.fields.request_id!=='string')return null;return draftRecord(d.fields,Number(d.step)||0,d.saved);}catch{return null}}
// RC15 keeps onboarding only in RAM. Remove every legacy plaintext draft,
// including the current user's, even when an older caller supplies its id.
export function clearPrivateDrafts(_except?:string){try{for(let i=localStorage.length-1;i>=0;i--){const k=localStorage.key(i);if(k?.startsWith(draftPrefix))localStorage.removeItem(k)}}catch{/* storage unavailable */}}
