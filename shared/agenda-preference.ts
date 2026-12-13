export type AgendaInterval=15|30|60;
export function agendaInterval(value:unknown):AgendaInterval{const n=Number(value);return n===30||n===60?n:15}
