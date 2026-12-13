export class HttpError extends Error { status:number; code:string; retryAfter?:number; constructor(status:number, code:string, message:string,retryAfter?:number){super(message);this.status=status;this.code=code;this.retryAfter=retryAfter} }
export const unauthorized = () => new HttpError(401,'UNAUTHORIZED','Sessão inválida ou expirada. Entre novamente.');
export const forbidden = () => new HttpError(403,'FORBIDDEN','Acesso não autorizado ou suspenso.');
export function object(value:unknown):Record<string,unknown>{if(!value||typeof value!=='object'||Array.isArray(value)) throw new HttpError(400,'INVALID_BODY','Dados inválidos.');return value as Record<string,unknown>}
export function field(body:Record<string,unknown>,key:string,min:number,max:number):string{const v=body[key];if(typeof v!=='string'||v.length<min||v.length>max)throw new HttpError(400,'INVALID_FIELD','Confira os dados informados.');return v}
export function email(value:string):string{const v=value.trim().toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v))throw new HttpError(400,'INVALID_EMAIL','E-mail inválido.');return v}
