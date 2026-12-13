import {cents} from './br.ts';
export type PaymentMode='full'|'partial'|'pending';
export const paymentMethods=[{value:'pix',label:'PIX'},{value:'dinheiro',label:'Dinheiro'},{value:'credito',label:'Crédito'},{value:'debito',label:'Débito'},{value:'transferencia',label:'Transferência'}] as const;
export type PaymentInput={method:string;amount:string};
export type PaymentAmount={method:string;amount_cents:number};
export function resolvePayments(total:number,mode:PaymentMode,method:string,amount:string,lines:PaymentInput[]):PaymentAmount[]{
 if(!Number.isSafeInteger(total)||total<0)throw Error('Confira o total da operação.');
 if(total===0||mode==='pending')return [];
 const valid=(m:string)=>paymentMethods.some(x=>x.value===m);
 if(method!=='mixed'&&!valid(method))throw Error('Selecione a forma de pagamento.');
 const payments=method==='mixed'?lines.map(l=>{if(!valid(l.method))throw Error('Selecione a forma de pagamento.');return {method:l.method,amount_cents:cents(l.amount)}}):[{method,amount_cents:mode==='full'?total:cents(amount)}];
 if(!payments.length||payments.some(p=>p.amount_cents<=0)||payments.length>5)throw Error('Informe um valor recebido válido.');
 const paid=payments.reduce((s,p)=>s+p.amount_cents,0);
 if(paid>total)throw Error('O valor recebido excede o total.');
 if(mode==='full'&&paid!==total)throw Error('Os pagamentos devem somar o total da venda.');
 if(mode==='partial'&&paid>=total)throw Error('O pagamento parcial deve ser menor que o total.');
 return payments;
}
