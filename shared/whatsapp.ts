import { formatDateBR, formatTimeBR, validDate } from './dates.ts';
export const whatsappKinds = ['confirmation','reminder','reschedule','cancellation','address','booking_link','return'] as const;
export type WhatsappKind = typeof whatsappKinds[number];
export const whatsappLabels: Record<WhatsappKind,string> = {
  confirmation:'Confirmar agendamento', reminder:'Lembrar horário', reschedule:'Avisar reagendamento', cancellation:'Avisar cancelamento', address:'Enviar endereço', booking_link:'Compartilhar link de agendamento', return:'Convidar para retornar'
};
export const whatsappDefaults: Record<WhatsappKind,string> = {
  confirmation:'Olá, {cliente}! Seu horário na {barbearia} está marcado para {data}, às {horario}, com {profissional}. Serviço: {servico}. Esperamos você!',
  reminder:'Olá, {cliente}! Passando para lembrar do seu horário na {barbearia}: {data}, às {horario}, com {profissional}. Até lá!',
  reschedule:'Olá, {cliente}! Seu horário na {barbearia} foi reagendado para {data}, às {horario}, com {profissional}.',
  cancellation:'Olá, {cliente}. Informamos o cancelamento do seu horário de {data}, às {horario}, na {barbearia}. Para escolher outro horário: {link}.',
  address:'Olá, {cliente}! O endereço da {barbearia} é: {endereco}.',
  booking_link:'Olá, {cliente}! Você pode escolher um horário na {barbearia} por aqui: {link}.',
  return:'Olá, {cliente}! Que tal reservar seu próximo atendimento na {barbearia}? Confira os horários: {link}.'
};
export function whatsappPhone(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  let phone=value.replace(/\D/g,'');
  if (phone.startsWith('55')&&(phone.length===12||phone.length===13)) phone=phone.slice(2);
  if (!/^[1-9]\d[2-9]\d{7,8}$/.test(phone)) return null;
  return '55'+phone;
}
export function whatsappLink(phone: unknown,message: string): string | null {
  const normalized=whatsappPhone(phone);
  return normalized&&message.trim()&&message.length<=4000?'https://wa.me/'+normalized+'?text='+encodeURIComponent(message):null;
}
export function whatsappMessage(kind: WhatsappKind, data: Record<string,unknown>, origin: string): {text:string;missing:string[]} {
  const timezone=String(data.timezone??'America/Sao_Paulo');
  const starts=validDate(data.starts_at);
  const path=typeof data.public_path==='string'&&/^\/b\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(data.public_path)?data.public_path:'';
  const templates=data.templates&&typeof data.templates==='object'?data.templates as Record<string,unknown>:{};
  const template=typeof templates[kind]==='string'&&String(templates[kind]).trim()?String(templates[kind]):whatsappDefaults[kind];
  const values:Record<string,string>={cliente:String(data.customer_name??'').trim(),barbearia:String(data.unit_name??''),profissional:String(data.professional_name??''),servico:String(data.services??''),data:starts?formatDateBR(starts,timezone):'',horario:starts?formatTimeBR(starts,timezone):'',endereco:String(data.address??''),link:path?new URL(path,origin).href:''};
  const missing=new Set<string>();
  const text=template.replace(/\{([a-z_]+)\}/g,(token,key:string)=>{if(!values[key]){missing.add(key);return token}return values[key]!});
  return {text,missing:[...missing]};
}
