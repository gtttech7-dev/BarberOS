/** Calendar calculations use the establishment timezone, never the device timezone. */
import {addCalendarDays,isISODate,safeTimezone,validDate} from './dates.ts';
const formatters=new Map<string,Intl.DateTimeFormat>();
export function localParts(iso:string,tz:string){
 if(!validDate(iso))return {date:'',minute:NaN};
 tz=safeTimezone(tz);
 let formatter=formatters.get(tz);
 if(!formatter){formatter=new Intl.DateTimeFormat('en-CA',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});formatters.set(tz,formatter)}
 const p=formatter.formatToParts(new Date(iso));const v=(k:string)=>p.find(x=>x.type===k)?.value??'';return {date:`${v('year')}-${v('month')}-${v('day')}`,minute:Number(v('hour'))*60+Number(v('minute'))}}
export const calendarDayAdd=addCalendarDays;
export function clipEvent(start:string,end:string,date:string,tz:string){if(!isISODate(date)||!validDate(start)||!validDate(end)||Date.parse(end)<=Date.parse(start))return null;const a=localParts(start,tz),b=localParts(end,tz);if(a.date>date||b.date<date)return null;const from=a.date<date?0:a.minute,to=b.date>date?1440:b.minute;return to>from?{from,to}:null}
export const minuteLabel=(minute:number)=>`${String(Math.floor(minute/60)).padStart(2,'0')}:${String(minute%60).padStart(2,'0')}`;
export function agendaTicks(start:number,end:number,interval:number){const step=[15,30,60].includes(interval)?interval:15;return Array.from({length:Math.max(0,Math.floor((end-start)/step)+1)},(_,i)=>start+i*step)}
