// Only memory; never write cart, client ID or financial details to persistent storage.
// A single draft is scoped to the authenticated account and active barbershop.
export type PosDraft={cart:Record<string,string>;serviceIds:string[];customer:string;appointment:string;professional:string;discount:string;paymentMode:'full'|'partial'|'pending';paymentMethod:string;partialAmount:string;payments:{key:string;method:string;amount:string}[];cashTender:string;clubPeriod:string;rid:string;pending:Record<string,unknown>|null};
let current:{scope:string;draft:PosDraft}|undefined;
export function readPosDraft(scope:string){return current?.scope===scope?current.draft:undefined;}
export function writePosDraft(scope:string,draft:PosDraft){if(scope)current={scope,draft};}
export function clearPosDraft(){current=undefined;}
