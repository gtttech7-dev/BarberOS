import test from 'node:test';
import assert from 'node:assert/strict';
import { businessDay,formatDateBR,formatDateTimeBR,validDate,isISODate,dateFromBR,addCalendarDays,safeTimezone } from '../../shared/dates.ts';
import { whatsappLink,whatsappMessage,whatsappPhone } from '../../shared/whatsapp.ts';
import {mobileShortcuts,reorderShortcut} from '../../shared/mobile-navigation.ts';
test('RC15 agenda numeric updatedAt is formatted without the RC14 RangeError',()=>{
 const epoch=Date.parse('2026-12-11T18:30:00Z');
 assert.throws(()=>new Intl.DateTimeFormat('pt-BR').format(new Date(String(epoch))),RangeError);
 assert.equal(formatDateTimeBR(epoch,'America/Sao_Paulo'),'11/12/2026 15:30');
 assert.equal(formatDateTimeBR(new Date(epoch),'America/Sao_Paulo'),'11/12/2026 15:30');
});
test('RC15 dates reject impossible dates and do not shift date-only business values',()=>{
 assert.equal(formatDateBR('2026-12-11','America/Rio_Branco'),'11/12/2026');
 assert.equal(formatDateBR('2026-02-30'),'Data inválida');assert.equal(validDate('2026-02-30T12:00:00Z'),null);
 assert.equal(formatDateTimeBR(null),'—');assert.equal(formatDateTimeBR('broken'),'Data inválida');
 assert.equal(isISODate('2024-02-29'),true);assert.equal(isISODate('2026-02-29'),false);
 assert.equal(dateFromBR('11/12/2026'),'2026-12-11');assert.equal(dateFromBR('31/02/2026'),null);
});
test('RC15 business day and calendar navigation follow timezone and leap years',()=>{
 const midnight=Date.parse('2026-12-12T02:30:00Z');assert.equal(businessDay('America/Sao_Paulo',midnight),'2026-12-11');
 assert.equal(businessDay('America/Noronha',midnight),'2026-12-12');assert.equal(addCalendarDays('2024-02-28',1),'2024-02-29');
 assert.equal(addCalendarDays('',1),'');assert.equal(safeTimezone('not/a-zone'),'America/Sao_Paulo');
});
test('RC15 WhatsApp accepts Brazilian numbers with DDD and encodes editable text',()=>{
 assert.equal(whatsappPhone('(62) 99900-1001'),'5562999001001');assert.equal(whatsappPhone('+55 62 99900-1001'),'5562999001001');
 assert.equal(whatsappPhone('999001001'),null);assert.equal(whatsappPhone('javascript:alert(1)'),null);
 const link=whatsappLink('(62) 99900-1001','Olá & até amanhã!');assert.equal(new URL(link!).origin,'https://wa.me');assert.equal(new URL(link!).searchParams.get('text'),'Olá & até amanhã!');
 assert.equal(whatsappLink('62999001001',''),null);
});
test('RC15 reminder renders known values and marks missing data without inventing it',()=>{
 const data={customer_name:'Gabriel',unit_name:'Demo',professional_name:'Lucas',services:'Corte',starts_at:'2026-12-11T18:30:00Z',timezone:'America/Sao_Paulo',public_path:'/b/demo'};
 const message=whatsappMessage('confirmation',data,'https://example.invalid');assert.deepEqual(message.missing,[]);assert.match(message.text,/11\/12\/2026, às 15:30/);
 const unknown=whatsappMessage('address',data,'https://example.invalid');assert.deepEqual(unknown.missing,['endereco']);assert.match(unknown.text,/\{endereco\}/);
 const hostile=whatsappMessage('booking_link',{...data,public_path:'//evil.invalid'},'https://example.invalid');assert.deepEqual(hostile.missing,['link']);
});
test('RC15 mobile shortcuts preserve order, limit four and remove unauthorized environments',()=>{
 const allowed=['/app','/app/agenda','/app/clientes','/app/financeiro','/app/estoque'];
 assert.deepEqual(mobileShortcuts(['/app/estoque','/admin','/app/agenda','/app/agenda','/app/clientes','/app/financeiro','/app'],allowed,false),['/app/estoque','/app/agenda','/app/clientes','/app/financeiro']);
 assert.deepEqual(mobileShortcuts(['/app/financeiro'],['/app','/app/agenda'],false),['/app']);
 assert.deepEqual(mobileShortcuts(['/app'],['/admin','/admin/barbearias'],true),['/admin']);
 assert.deepEqual(reorderShortcut(['/app','/app/agenda'],'/app',1),['/app/agenda','/app']);
});
