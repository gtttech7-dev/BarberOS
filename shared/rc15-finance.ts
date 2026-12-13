import {isISODate} from './dates.ts';

export type ExpenseState = 'paid' | 'pending';

/** DATE values stay ISO in transport. The business date comes from the unit's timezone. */
export function prepareExpense(values:Record<string,unknown>, today:string) {
  if (!isISODate(today)) throw new Error('Não foi possível identificar a data da unidade.');
  const state = values.payment_state;
  if (state !== 'paid' && state !== 'pending') throw new Error('Selecione Paga ou Pendente.');
  const due = String(values.due_on ?? '').trim();
  const paid = state === 'paid' ? String(values.paid_on || today).trim() : '';
  if (due && !isISODate(due)) throw new Error('Informe um vencimento válido.');
  if (state === 'pending' && !due) throw new Error('Informe o vencimento da despesa pendente.');
  if (state === 'paid' && (!isISODate(paid) || paid > today)) throw new Error('A data de pagamento deve ser válida e não pode estar no futuro.');
  return {...values, payment_state:state, due_on:due || paid, paid_on:paid || null,
    due_is_reference:!due, payment_method:state === 'paid' ? values.payment_method || null : null};
}

export function cashResult(metrics:Record<string,unknown>):number|null {
  if (metrics.can_profit !== true || metrics.expenses == null || metrics.commissions_paid == null) return null;
  return Number(metrics.received ?? 0) - Number(metrics.expenses) - Number(metrics.commissions_paid);
}

const internalId=/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;
export function stockMovementLabel(reason:unknown, delta:unknown = 0):string {
  const raw=String(reason ?? '').trim();
  if (/^venda\s/i.test(raw)) return 'Venda de produto';
  if (/^transfer[eê]ncia\s/i.test(raw)) return 'Transferência entre unidades';
  if (/^estoque inicial/i.test(raw)) return 'Estoque inicial';
  if (/^entrada/i.test(raw)) return 'Entrada de estoque';
  if (/^consumo/i.test(raw)) return 'Consumo interno';
  if (/^(perda|avaria)/i.test(raw)) return 'Perda ou avaria';
  if (/^devolu[cç][aã]o/i.test(raw)) return 'Devolução';
  if (/^cancelamento.*venda/i.test(raw)) return 'Cancelamento de venda';
  if (/^ajuste/i.test(raw)) return 'Ajuste manual';
  if (/^sa[ií]da/i.test(raw)) return 'Saída manual';
  return raw.replace(internalId,'').replace(/\s+/g,' ').trim() || (Number(delta)>0?'Entrada de estoque':'Saída de estoque');
}

export function stockMovementDetail(reason:unknown):string {
  const raw=String(reason ?? '').replace(internalId,'').replace(/\s+/g,' ').trim();
  const separator=raw.indexOf(' — ');
  return separator>=0?raw.slice(separator+3):'';
}

export const weekdaysBR=['Domingo','Segunda','Terça','Quarta','Quinta','Sexta','Sábado'];

export function demandRate(value:unknown,total:unknown):string {
  const denominator=Number(total), numerator=Number(value);
  return denominator>0 && Number.isFinite(numerator)?new Intl.NumberFormat('pt-BR',{style:'percent',maximumFractionDigits:1}).format(numerator/denominator):'—';
}
