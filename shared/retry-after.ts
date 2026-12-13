// Parse only a real Retry-After value from the server. No client-side security decision.
export function retryAfterSeconds(header:string|null,now=Date.now()):number|undefined{
 if(!header)return undefined;
 const seconds=/^\d+$/.test(header.trim())?Number(header):Math.ceil((Date.parse(header)-now)/1000);
 return Number.isFinite(seconds)&&seconds>=0?Math.min(3600,Math.ceil(seconds)):undefined;
}
