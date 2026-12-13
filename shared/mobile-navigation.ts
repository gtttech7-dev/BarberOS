export const mobileDefaults = (admin: boolean) => admin
  ? ['/admin','/admin/barbearias','/admin/cobrancas','/admin/financeiro']
  : ['/app','/app/agenda','/app/pdv','/app/financeiro'];
export function mobileShortcuts(selected: readonly string[] | null, allowed: readonly string[], admin: boolean): string[] {
  const candidates = selected ?? mobileDefaults(admin);
  const result = [...new Set(candidates)].filter(path => allowed.includes(path) && path.startsWith(admin ? '/admin' : '/app')).slice(0,4);
  return result.length ? result : allowed.slice(0,1);
}
export function reorderShortcut(paths: readonly string[], path: string, delta: number): string[] {
  const result=[...paths];const index=result.indexOf(path),target=index+delta;
  if(index<0||target<0||target>=result.length)return result;
  result[index]=result[target]!;result[target]=path;return result;
}
