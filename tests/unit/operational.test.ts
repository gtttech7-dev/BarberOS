import {test} from 'node:test';import assert from 'node:assert/strict';import {eligibleServices,preferredProfessional,minuteTime,formatDateBR,auditLabel} from '../../shared/operational.ts';
test('filter services by actual professional link and active status',()=>assert.deepEqual(eligibleServices([{id:'a',active:true},{id:'b',active:false},{id:'c',active:true}],[{service_id:'a',professional_id:'p'},{service_id:'b',professional_id:'p'},{service_id:'c',professional_id:'q'}],'p').map(s=>s.id),['a']));
test('preferred professional is own eligible barber or owner',()=>assert.equal(preferredProfessional([{id:'o',role:'owner'},{id:'b',role:'barber'}],'b'),'b'));
test('receptionist is not automatically assigned as performer',()=>assert.equal(preferredProfessional([{id:'b',role:'barber'},{id:'o',role:'owner'}],'r'),''));
test('single eligible professional or explicit valid preset',()=>{assert.equal(preferredProfessional([{id:'b',role:'barber'}],'r'),'b');assert.equal(preferredProfessional([{id:'b',role:'barber'},{id:'o',role:'owner'}],'b','o'),'o')});
test('invalid preset never selects unknown membership',()=>assert.equal(preferredProfessional([{id:'b',role:'barber'},{id:'o',role:'owner'}],'r','foreign'),''));
test('slot labels and Brazilian dates',()=>{assert.equal(minuteTime(555),'09:15');assert.equal(formatDateBR('2026-11-27'),'27/11/2026')});
test('audit uses human labels without leaking unknown internal command',()=>{assert.equal(auditLabel('commission.pay'),'Registrou repasse');assert.equal(auditLabel('unknown_secret'),'Atividade registrada')});
