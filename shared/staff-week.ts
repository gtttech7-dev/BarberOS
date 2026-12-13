import {workingSegments,initialStaffSchedule} from './rc121.ts';
export type WorkDay={off:boolean;entry:string;exit:string;breaks:{start:string;end:string}[]};
export type StaffWeek=Record<string,WorkDay[]>;
export function defaultWeek():WorkDay[]{return Array.from({length:7},(_,day)=>({off:day===0||day===6,entry:'08:00',exit:'18:00',breaks:[]}));}
export function normalizeStaffWeek(value:unknown,units:unknown){
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Configure os horários de trabalho.');
 if(!Array.isArray(units)||!units.length||units.some(u=>typeof u!=='string'))throw Error('Selecione as unidades.');
 const map=value as Record<string,unknown>,ids=[...new Set(units as string[])];
 return {weeks:ids.map(unit_id=>{const week=map[unit_id]??defaultWeek();if(!Array.isArray(week)||week.length!==7)throw Error('Configure os sete dias da semana.');const days=week.map((d:WorkDay,weekday)=>{if(!d||typeof d.off!=='boolean'||!Array.isArray(d.breaks)||d.breaks.length>10)throw Error('Jornada inválida.');return {weekday,segments:d.off?[]:workingSegments(d.entry,d.exit,d.breaks)}});if(!days.some(d=>d.segments.length))throw Error('Informe pelo menos um dia de trabalho em cada unidade.');return {unit_id,days}})};
}
export function normalizeInitialHours(value:unknown,units:unknown){if(value&&typeof value==='object'&&'by_unit' in value){if('pending' in value&&value.pending)throw Error('Aplique a alteração de horários antes de salvar.');return normalizeStaffWeek((value as {by_unit:unknown}).by_unit,units);}return initialStaffSchedule(value);}
