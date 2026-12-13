/** Salary references remain monthly until the payroll model supports other periods. */
export function teamAmounts(row:Record<string,unknown>,primary:boolean){
 const salary=primary&&row.salary_cents!=null?Math.max(0,Number(row.salary_cents)-Number(row.salary_paid_cents??0)):0;
 const commission=Math.max(0,Number(row.commission_pending_cents??0));
 return {salary,commission,total:salary+commission};
}
export function dueStatus(due:string,paid:unknown,today:string){
 if(paid)return 'Paga';if(due<today)return 'Atrasada';if(due===today)return 'Vence hoje';
 const tomorrow=new Date(Date.parse(today+'T00:00:00Z')+86400000).toISOString().slice(0,10);
 return due===tomorrow?'Vence amanhã':'Próximos vencimentos';
}
export function rankingPeriod(today:string,preset:string){const date=new Date(today+'T00:00:00Z');if(preset==='week')date.setUTCDate(date.getUTCDate()-(date.getUTCDay()+6)%7);if(preset==='month')date.setUTCDate(1);if(preset==='year')date.setUTCMonth(0,1);return {from:date.toISOString().slice(0,10),to:today};}
