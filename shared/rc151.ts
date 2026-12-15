/** RC15.1: conservative, client-side coverage estimate. The database rechecks every limit and price atomically. */
type Row = Record<string,unknown>;
const obj=(v:unknown):Row=>v&&typeof v==='object'&&!Array.isArray(v)?v as Row:{};
export function clubCoverage(period:Row,items:Row[],start:Date,end:Date,tz:string):number {
 const snapshot=obj(period.snapshot);
 if(!Number.isFinite(start.getTime())||!Number.isFinite(end.getTime()))return 0;
 const local=(date:Date)=>{const fmt=new Intl.DateTimeFormat('en-CA',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});const parts=fmt.formatToParts(date);const get=(k:string)=>parts.find(p=>p.type===k)?.value??'';const day=`${get('year')}-${get('month')}-${get('day')}`;return {day,time:`${get('hour')}:${get('minute')}`,weekday:new Date(day+'T12:00:00Z').getUTCDay()}};
 const s=local(start),e=local(end);
 if(s.day!==e.day||s.day<String(period.starts_on??'')||s.day>=String(period.ends_on??'')||!Array.isArray(snapshot.weekdays)||!snapshot.weekdays.map(Number).includes(s.weekday)||s.time<String(snapshot.starts??'00:00').slice(0,5)||e.time>String(snapshot.ends??'24:00').slice(0,5))return 0;
 if(!Array.isArray(snapshot.service_ids))return 0;
 const covered=items.filter(i=>(snapshot.service_ids as unknown[]).includes(i.service_id??i.id)&&Number(i.price_cents)>0);
 if(!covered.length||snapshot.max_visits!=null&&Number(period.visits_used??0)+1>Number(snapshot.max_visits)||snapshot.max_services!=null&&Number(period.services_used??0)+covered.length>Number(snapshot.max_services))return 0;
 return covered.reduce((sum,i)=>sum+Number(i.price_cents),0);
}
export function validSlotForSelection<T extends Row>(rows:T[]|undefined,slot:string,loading:boolean,error:string):T|undefined{return !loading&&!error?rows?.find(r=>r.status==='free'&&r.starts_at===slot):undefined;}
