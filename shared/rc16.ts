import { cents } from './br.ts';

export function productDiscount(raw: string, subtotal: number) {
  try {
    const value = cents(raw.trim() || '0');
    if (value > subtotal) return { value: 0, error: 'O desconto de produtos excede o subtotal.' };
    return { value, error: '' };
  } catch {
    return { value: 0, error: 'Informe um desconto válido, igual ou maior que zero.' };
  }
}

export function usageExhausted(period: Record<string, unknown>) {
  const plan = period.snapshot as Record<string, unknown> | undefined;
  return (
    (plan?.max_visits != null && Number(period.visits_used) >= Number(plan.max_visits)) ||
    (plan?.max_services != null && Number(period.services_used) >= Number(plan.max_services))
  );
}

const statuses = new Map(
  Object.entries({
    scheduled: 'Agendado',
    arrived: 'Chegou',
    waiting: 'Aguardando',
    in_progress: 'Em atendimento',
    in_service: 'Em atendimento',
    completed: 'Concluído',
    cancelled: 'Cancelado',
    no_show: 'Faltou',
  }),
);
export const statusText = (value: unknown) =>
  statuses.get(String(value)) ?? (value ? 'Não informado' : 'Criado');
