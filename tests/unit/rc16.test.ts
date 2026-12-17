import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { inventoryQuantity } from '../../shared/rc121.ts';
import { productDiscount, usageExhausted, statusText } from '../../shared/rc16.ts';
import { DEFAULT_MARKETING, marketingQuote, messageFor } from '../../shared/marketing.ts';
import { marketingAdmin } from '../../server/features/marketing.ts';
import { handle } from '../../server/http/router.ts';
const cfg = {
  url: 'https://fixture.supabase.invalid',
  key: 'sb_publishable_test',
  adminKey: 'sb_secret_test',
  origin: 'https://app.invalid',
};
test('B01 password rejection is generic and differs from an expired session', async () => {
  const res = await handle(
    new Request(cfg.origin + '/api/v1/auth/login', {
      method: 'POST',
      headers: { Origin: cfg.origin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'test@example.invalid', password: 'invalid' }),
    }),
    cfg,
    async () => Response.json({ error: 'invalid_credentials' }, { status: 400 }),
  );
  assert.equal(res.status, 401);
  const data = await res.json();
  assert.equal(data.error.code, 'INVALID_CREDENTIALS');
  assert.doesNotMatch(data.error.message, /expirada|test@/i);
});
test('B04 service value never subsidizes an excessive product discount', () => {
  for (const v of ['12', '-1', '0,001', 'texto']) assert.ok(productDiscount(v, 1000).error);
  assert.equal(productDiscount('2', 1000).value, 200);
  assert.equal(productDiscount('2', 1000).error, '');
  assert.ok(productDiscount('2', 0).error);
  assert.equal(productDiscount('10', 1000).value, 1000);
});
test('B05 sign, unit precision, invalid input and authorized adjustments', () => {
  assert.throws(() => inventoryQuantity(-1, 'un'), /negativa/);
  assert.throws(() => inventoryQuantity('1,5', 'un'), /inteiras/);
  assert.throws(() => inventoryQuantity('abc', 'un'), /válida/);
  assert.equal(inventoryQuantity(-1, 'un', true), -1);
});
test('manual club limits apply independently, including a zero limit', () => {
  for (const [visits, services, expected] of [
    [1, 1, false],
    [2, 1, true],
    [1, 3, true],
  ] as const)
    assert.equal(
      usageExhausted({
        snapshot: { max_visits: 2, max_services: 3 },
        visits_used: visits,
        services_used: services,
      }),
      expected,
    );
  assert.ok(usageExhausted({ snapshot: { max_services: 0 }, services_used: 0 }));
  assert.ok(!usageExhausted({ snapshot: {}, services_used: 25 }));
});
test('reservation and report status labels', () => {
  assert.equal(statusText('cancelled'), 'Cancelado');
  assert.equal(statusText('in_service'), 'Em atendimento');
});
test('B07 singular, price ranges and custom incremental pricing', () => {
  assert.match(messageFor(DEFAULT_MARKETING.contact.testMessage, 1, '1', 2990), /1 profissional\b/);
  const p = structuredClone(DEFAULT_MARKETING.pricing);
  assert.throws(() => marketingQuote(p, 11, '1'));
  assert.throws(() => marketingQuote(p, 0, '1'));
  assert.deepEqual(
    (['1', '3', '12'] as const).map((t) => marketingQuote(p, 1, t).totalCents),
    [2990, 8252, 29900],
  );
  p.bands[0]!.incrementCents = 1000;
  assert.equal(marketingQuote(p, 4, '1').totalCents, 4990);
});
function sign(mime: string, size: number, mode = 'relative') {
  const transport: typeof fetch = async (input) => {
    const url = new URL(String(input));
    if (url.pathname.includes('marketing_site')) return Response.json([{}]);
    const relative = url.pathname.replace('/storage/v1', '') + '?token=fake';
    return Response.json({
      url:
        mode === 'relative'
          ? relative
          : mode === 'full'
            ? url.href + '?token=fake'
            : mode === 'path'
              ? url.pathname + '?token=fake'
              : mode === 'missing'
                ? url.pathname
                : 'https://other.invalid' + url.pathname + '?token=fake',
    });
  };
  return marketingAdmin(new Request(cfg.origin), cfg, transport, 'test', 'upload_sign', { mime, size });
}
test('B08 allowed formats and exact byte limits', async () => {
  for (const [mime, mib] of [
    ['image/jpeg', 4],
    ['image/webp', 4],
    ['image/png', 4],
    ['video/webm', 25],
    ['video/mp4', 25],
  ] as const) {
    const max = mib * 1024 * 1024;
    const signed = await (await sign(mime, max)).json();
    assert.equal(new URL(signed.signedUrl).origin, cfg.url);
    assert.ok(!signed.url.includes('?'));
    await assert.rejects(sign(mime, max + 1), /inválido/);
  }
  await assert.rejects(sign('image/svg+xml', 42));
  await assert.rejects(sign('image/png', 0));
  await assert.rejects(sign('video/mp4', 1.5));
});
test('B08 rejects missing token and wrong Storage origin', async () => {
  for (const mode of ['path', 'full']) assert.equal((await sign('image/png', 1, mode)).status, 200);
  for (const mode of ['missing', 'foreign'])
    await assert.rejects(sign('image/png', 1, mode), /autorização inválida/);
});
test('B08 Vercel CSP limits uploads and video to one HTTPS storage host', () => {
  const policy = JSON.parse(readFileSync('vercel.json', 'utf8')).headers[0].headers.find(
    (h: { key: string }) => h.key === 'Content-Security-Policy',
  ).value as string;
  const origin = policy.match(/connect-src 'self' (https:\/\/[a-z0-9]+\.supabase\.co);/)?.[1];
  assert.ok(origin);
  assert.ok(policy.includes("media-src 'self' " + origin + ';'));
});
test('marketing route handles rejected async calls with a structured error', async () => {
  const res = await handle(new Request(cfg.origin + '/api/v1/marketing/page'), cfg, async () =>
    Response.json([]),
  );
  assert.equal(res.status, 503);
  assert.equal((await res.json()).error.code, 'MARKETING_SETUP');
});

test('RC16.1 maps every appointment state to Portuguese',()=>{
  assert.deepEqual(['scheduled','arrived','waiting','in_service','completed','cancelled','no_show'].map(statusText),
    ['Agendado','Chegou','Aguardando','Em atendimento','Concluído','Cancelado','Faltou']);
});
test('RC16.1 a failed signing request gives a safe error and no upload',async()=>{
  const signWith=(answer:()=>Promise<Response>)=>marketingAdmin(new Request(cfg.origin),cfg,
    async input=>String(input).includes('marketing_site')?Response.json([{}]):answer(),
    'test','upload_sign',{mime:'image/png',size:256});
  await assert.rejects(signWith(async()=>{throw new TypeError('Failed to fetch');}),/Falha de conexão/);
  await assert.rejects(signWith(async()=>new Response(null,{status:403})),/recusou/);
  await assert.rejects(signWith(async()=>new Response('not-json')),/não retornou/);
});
