export const performanceModes=['economy','balanced','performance'] as const;
export type PerformanceMode=typeof performanceModes[number];
export function isPerformanceMode(value:unknown):value is PerformanceMode{return typeof value==='string'&&(performanceModes as readonly string[]).includes(value);}
