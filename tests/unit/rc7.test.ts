import test from 'node:test';import assert from 'node:assert/strict';import {resolvePayments} from '../../shared/payment-selection.ts';
const sum=(p:ReturnType<typeof resolvePayments>)=>p.reduce((n,x)=>n+x.amount_cents,0);
for(const [name,total] of [['serviço',2000],['dois produtos',6000],['venda mista',8000],['mista com desconto',7500]] as const){test(`RC7 cálculo de pagamento integral: ${name}`,()=>assert.equal(sum(resolvePayments(total,'full','pix','',[])),total))}
test('RC7 parcial mantém diferença a receber',()=>assert.equal(8000-sum(resolvePayments(8000,'partial','pix','30',[])),5000));
test('RC7 misto integral soma ambas as formas',()=>assert.equal(sum(resolvePayments(8000,'full','mixed','',[{method:'pix',amount:'60'},{method:'dinheiro',amount:'20'}])),8000));
test('RC7 misto incompleto não pode ser declarado integral',()=>assert.throws(()=>resolvePayments(8000,'full','mixed','',[{method:'pix',amount:'60'}])));
