import {localParts} from './agenda-grid.ts';
// Convert wall time in the unit's timezone, not the browser's. Reject non-existent local times.
export function unitInstant(date:string,time:string,tz:string){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!/^\d{2}:\d{2}$/.test(time))throw Error('Informe data e horário válidos.');
 const base=Date.parse(date+'T'+time+':00Z');if(!Number.isFinite(base)||new Date(base).toISOString().slice(0,16)!==date+'T'+time)throw Error('Data inválida.');
 const wanted=Number(time.slice(0,2))*60+Number(time.slice(3));let current=base;
 for(let i=0;i<3;i++){const p=localParts(new Date(current).toISOString(),tz);const delta=(Date.parse(date)-Date.parse(p.date))/86400000*1440+wanted-p.minute;if(!delta)return new Date(current).toISOString();current+=delta*60000;}
 throw Error('O horário informado não existe no fuso da unidade.');
}
export function comparison(current:unknown,previous:unknown){const a=Number(current),b=Number(previous);return current==null||previous==null||!Number.isFinite(a)||!Number.isFinite(b)||b<=0?null:(a-b)/b*100;}
export function featuredServices<T extends {id?:unknown}>(services:T[],configured:unknown){if(configured===undefined||configured===null||configured==='')return services.slice(0,6);const ids=String(configured).split(',').map(s=>s.trim()).filter(Boolean);return [...new Set(ids)].flatMap(id=>services.filter(s=>s.id===id));}
export function groupServices<T extends {category?:unknown}>(services:T[]){const groups=new Map<string,T[]>();for(const s of services){const category=String(s.category??'').trim()||'Sem categoria';groups.set(category,[...(groups.get(category)??[]),s]);}return [...groups.entries()];}
