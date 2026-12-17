/** The only fractional inventory measures are explicit mass/volume units. */
const fractionalMeasures = new Set(['mg','g','gr','grama','gramas','kg','quilo','quilos','quilograma','quilogramas','ml','mililitro','mililitros','l','litro','litros']);
export const fractionalMeasure=(measure:unknown)=>fractionalMeasures.has(String(measure??'un').trim().toLowerCase());
export function inventoryQuantity(value:unknown,measure:unknown,negative=false){
 const raw=String(value??'').trim();
 if(!/^-?\d+(?:[.,]\d{1,3})?$/.test(raw))throw Error('Informe uma quantidade válida.');
 const n=Number(raw.replace(',','.'));
 if(!Number.isFinite(n)||Math.abs(n)>=100000000000)throw Error('Informe uma quantidade válida.');
 if(!negative&&n<0)throw Error('A quantidade não pode ser negativa.');
 if(!fractionalMeasure(measure)&&!Number.isInteger(n))throw Error('Produtos por unidade exigem quantidades inteiras.');
 return n;
}
export function workingSegments(entry:string,exit:string,breaks:{start:string;end:string}[]){
 const minute=(v:string)=>{if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(v))throw Error('Informe horários válidos.');return Number(v.slice(0,2))*60+Number(v.slice(3));};
 const st=minute(entry),en=minute(exit);if(en<=st)throw Error('A saída deve ser posterior à entrada.');
 const ordered=[...breaks].sort((a,b)=>a.start.localeCompare(b.start));
 let previous=entry;const result:{starts:string;ends:string}[]=[];
 for(const b of ordered){const a=minute(b.start),z=minute(b.end);if(a<minute(previous)||z<=a||z>en)throw Error('Intervalos devem ser válidos, dentro da jornada e sem sobreposição.');if(previous<b.start)result.push({starts:previous,ends:b.start});previous=b.end;}
 if(previous<exit)result.push({starts:previous,ends:exit});if(!result.length)throw Error('A jornada precisa ter algum tempo de trabalho.');return result;
}
/** Canvas and published image use the same aspect ratio; never distort the original. */
export function imageFrame(iw:number,ih:number,w:number,h:number,fit:'fill'|'fit',zoom:number,x:number,y:number){
 if([iw,ih,w,h,zoom,x,y].some(v=>!Number.isFinite(v))||Math.min(iw,ih,w,h,zoom)<=0)throw Error('Dimensões inválidas.');
 const scale=(fit==='fit'?Math.min(w/iw,h/ih):Math.max(w/iw,h/ih))*zoom;
 const dw=iw*scale,dh=ih*scale;const clamp=(v:number)=>Math.min(100,Math.max(0,v))/100;
 return {x:(w-dw)*clamp(x),y:(h-dh)*clamp(y),width:dw,height:dh};
}
export function publicSiteUrl(origin:string,slug:string){if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))return '';return new URL('/b/'+slug,origin).href;}

/** A complete first-week schedule must be validated before provisioning Auth. */
export function initialStaffSchedule(value:unknown){
 if(value==null)return undefined;
 if(typeof value!=='object'||Array.isArray(value))throw Error('Jornada inválida.');
 const p=value as Record<string,unknown>;
 if(!Array.isArray(p.days)||p.days.length<1||p.days.length>7||!p.days.every(d=>Number.isInteger(d)&&d>=0&&d<=6)||new Set(p.days).size!==p.days.length||!Array.isArray(p.breaks)||p.breaks.length>10)throw Error('Confira os dias e os intervalos.');
 const breaks=p.breaks.map(b=>{if(!b||typeof b!=='object'||typeof b.start!=='string'||typeof b.end!=='string')throw Error('Intervalo inválido.');return {start:b.start,end:b.end}});
 return {days:[...p.days].sort((a,b)=>a-b),segments:workingSegments(String(p.entry??''),String(p.exit??''),breaks)};
}
