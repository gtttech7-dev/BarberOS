export const roles = ['owner','manager','barber','receptionist'] as const;
export type Role = typeof roles[number];
export const defaults = {
  owner: ['*'],
  manager: ['unit.view','agenda.view','agenda.manage','customers.view','customers.manage','queue.manage','attendance.manage','services.view','services.manage','inventory.view','inventory.manage','sales.view','sales.manage','payments.receive','commission.own'],
  barber: ['unit.view','agenda.view','agenda.manage','customers.view','customers.manage','attendance.own','services.view','commission.own','loyalty.use'],
  receptionist: ['unit.view','agenda.view','agenda.manage','customers.view','customers.manage','queue.manage','services.view']
} as const satisfies Record<Role, readonly string[]>;
export const restricted = ['team.manage','permissions.manage','organization.manage','modules.manage'] as const;
export const capabilities = [...new Set([...Object.values(defaults).flat().filter(x=>x!=='*'), 'availability.own','payments.receive','sales.manage','cash.open','cash.close','cash.adjust','payments.refund','discount.apply','finance.view','finance.cost','finance.profit','commission.other','commission.pay','inventory.cost','loyalty.manage','club.manage','reviews.manage','recovery.manage','reports.view','ranking.finance','team.delegate','reports.export','goals.manage','audit.view',...restricted])];
export type Override = { permission:string; allowed:boolean; unit_id:string|null };
export function can(role: Role, permission: string, overrides: Override[], unitId: string|null): boolean {
  if (!capabilities.includes(permission)) return false;
  if (role === 'owner') return true;
  if (unitId === null) return false;
  if (permission === 'team.delegate' && role !== 'manager') return false;
  if ((restricted as readonly string[]).includes(permission) || permission === 'unit.view') return permission === 'unit.view';
  const exact = overrides.find(o=>o.permission===permission && o.unit_id===unitId);
  const global = overrides.find(o=>o.permission===permission && o.unit_id===null);
  return (exact ?? global)?.allowed ?? (defaults[role] as readonly string[]).includes(permission);
}
export function isRole(value: unknown): value is Role { return typeof value === 'string' && (roles as readonly string[]).includes(value); }
