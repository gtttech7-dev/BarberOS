// Only loopback and synthetic records. No connection to hosted Auth or Storage.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { businessDay, addCalendarDays, formatDateBR } from '../../shared/dates.ts';
const day = addCalendarDays(businessDay('America/Sao_Paulo'), 4);
const origin = 'http://127.0.0.1:5173',
  unit_id = '40000000-0000-0000-0000-000000000001',
  barber = '50000000-0000-0000-0000-000000000003';
const workers = [],
  pageErrors = [];
process.env.BARBEROS_TEST_STORAGE = 'synthetic';
async function start(file, mark) {
  const proc = spawn(process.execPath, ['--experimental-strip-types', file], {
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  workers.push(proc);
  const timeout = setTimeout(() => proc.kill(), 45000);
  try {
    for await (const chunk of proc.stdout) {
      if (String(chunk).includes(mark)) return;
    }
    throw Error('startup failed');
  } finally {
    clearTimeout(timeout);
  }
}
let browser,
  failed = 0;
async function test(label, fn) {
  try {
    await fn();
    console.log('PASS', label);
  } catch (e) {
    failed++;
    console.error(
      'FAIL',
      label,
      e.message.slice(0, 650),
      e.stack.split('\n').find((x) => x.includes('rc16.mjs')),
    );
  }
}
async function page(context) {
  const c = context ?? (await browser.newContext());
  const p = await c.newPage();
  p.setDefaultTimeout(10000);
  await p.route('**/*', (r) =>
    new URL(r.request().url()).origin === origin ? r.continue() : r.abort(),
  );
  p.on('pageerror', (e) => pageErrors.push(e.message.slice(0, 110)));
  return p;
}
const button = (p, name) => p.getByRole('button', { name, exact: true });
async function login(p, user, secret = 'TesteRC15!2026') {
  await p.goto(origin + '/login');
  await p.getByLabel('E-mail', { exact: true }).fill(user + '@example.invalid');
  await p.getByLabel('Senha', { exact: true }).fill(secret);
  await button(p, 'Entrar').click();
}
async function accept(p) {
  await p.locator('input[type=checkbox]').first().waitFor();
  for (let i = 0; i < 3; i++) await p.locator('input[type=checkbox]').nth(i).check();
  await button(p, 'Continuar').click();
  await p.locator('#main').waitFor();
}
async function api(p, path, action, data = {}) {
  const [status, result] = await p.evaluate(
    async ([path, action, data]) => {
      const r = await fetch('/api/v1/' + path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, p: data }),
      });
      return [r.status, await r.json()];
    },
    [path, action, data],
  );
  assert.equal(status, 200, action + ': ' + result.error?.message);
  return result;
}
const sizes = [
  [360, 800],
  [375, 812],
  [390, 844],
  [768, 1024],
  [1366, 768],
  [1920, 1080],
];
async function screen(p, path, ready) {
  await p.goto(origin + path);
  await p.locator(ready).first().waitFor();
  await p.waitForLoadState('networkidle');
  const issues = [];
  for (const [width, height] of sizes) {
    await p.setViewportSize({ width, height });
    await p.evaluate(async () => {
      await document.fonts.ready;
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    const extra = await p.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    if (extra) issues.push([width, extra]);
  }
  assert.deepEqual(issues, [], path + ' overflow ' + JSON.stringify(issues));
  console.log('SCREEN', path, sizes.length);
}
try {
  await start('tests/isolated-db/http-harness.mjs', 'LOCAL_FIXTURE_READY');
  await start('tests/browser/app-static.mjs', 'APP_STATIC_READY');
  browser = await chromium.launch({ executablePath: process.env.RC15_CHROMIUM_EXECUTABLE || undefined });
  const owner = await page(),
    other = await page(owner.context());
  await test('invalid credentials and session rotation in two tabs', async () => {
    await other.goto(origin + '/login');
    await other.getByLabel('E-mail', { exact: true }).waitFor();
    await login(owner, 'owner-a', 'invalida');
    await owner.getByText(/E-mail ou senha incorretos/).waitFor();
    await login(owner, 'owner-a');
    await accept(owner);
    await other.reload();
    await other.locator('#main').waitFor();
    await button(other, 'Sair da conta').click();
    for (const p of [owner, other]) await p.getByLabel('E-mail', { exact: true }).waitFor();
    await login(other, 'owner-b');
    await accept(other);
    await owner.reload();
    await owner.locator('#main').waitFor();
    assert.equal((await api(owner, 'auth/session', '')).context.user.id.slice(-1), '6');
    await button(owner, 'Sair da conta').click();
    await other.getByLabel('E-mail', { exact: true }).waitFor();
    await login(owner, 'owner-a');
    await owner.locator('#main').waitFor();
    await other.locator('#main').waitFor();
    assert.equal((await api(other, 'auth/session', '')).context.user.id.slice(-1), '1');
  });
  const a = await page(),
    b = await page();
  let reservation;
  async function prepare(p, suffix) {
    await p.goto(origin + '/b/test-a1');
    await button(p, /Corte de teste/).click();
    await button(p, 'Continuar').click();
    await p.getByRole('combobox', { name: 'Profissional', exact: true }).selectOption(barber);
    await p.getByRole('textbox', { name: 'Data', exact: true }).fill(formatDateBR(day));
    const slot = p.locator('.booking-slots button:not([disabled])').first();
    await slot.click();
    await button(p, 'Continuar').click();
    await p.getByLabel('Nome', { exact: true }).fill('Teste');
    await p.getByLabel('Sobrenome', { exact: true }).fill('Isolado');
    await p.getByLabel('Telefone / WhatsApp', { exact: true }).fill('6299900220' + suffix);
  }
  await test('two independent contexts, conflict, disabled slot and retained contact', async () => {
    await Promise.all([prepare(a, 1), prepare(b, 2)]);
    const booked = a.waitForResponse(
      (r) => r.url().endsWith('commands/public') && r.request().postDataJSON()?.action === 'book',
    );
    await button(a, 'Confirmar reserva').click();
    reservation = await (await booked).json();
    assert.ok(reservation.id);
    const refreshed = b.waitForResponse(
      (r) => r.url().endsWith('commands/public') && r.request().postDataJSON().action === 'slots',
    );
    await button(b, 'Confirmar reserva').click();
    await b.getByText(/mais disponível/).waitFor();
    const updated = await refreshed;
    assert.equal(updated.status(), 200);
    assert.notEqual(
      (await updated.json()).find((s) => s.starts_at === reservation.starts_at).status,
      'free',
    );
    await b.locator('.booking-slots button:disabled').first().waitFor();
    assert.ok(await button(b, 'Continuar').isDisabled());
    await b.locator('.booking-slots button:not([disabled])').first().click();
    await button(b, 'Continuar').click();
    assert.equal(await b.getByLabel('Nome', { exact: true }).inputValue(), 'Teste');
  });
  await test('public booking through checkout, product discount and lost response', async () => {
    assert.ok(reservation?.id);
    for (const status of ['in_service', 'completed'])
      await api(owner, 'commands/oper', 'appointment_status', {
        unit_id,
        id: reservation.id,
        status,
        early_confirmed: true,
      });
    await owner.goto(origin + '/app/pdv?appointment=' + reservation.id);
    await button(owner, /Pomada de teste/).click();
    const professional = owner.getByLabel(/^Profissional responsável/);
    assert.equal(await professional.inputValue(), barber);
    const discount = owner.getByLabel(/^Desconto de produtos/);
    await discount.fill('26');
    assert.ok(await button(owner, /^Confirmar venda/).isDisabled());
    assert.equal(await owner.getByRole('dialog').count(), 0);
    await discount.fill('2');
    assert.equal(await owner.getByText(/excede o subtotal/).count(), 0);
    await button(owner, 'Dinheiro').click();
    await owner.getByLabel(/^Dinheiro entregue/).fill('100');
    await owner.getByText(/Troco:.*37,00/).waitFor();
    await button(owner, 'PIX').click();
    await button(owner, /^Confirmar venda/).click();
    let sent = 0,
      rid;
    await owner.route('**/api/v1/commands/checkout', async (r) => {
      const { action, p } = r.request().postDataJSON();
      if (action === 'create') {
        sent++;
        rid = p.request_id;
        assert.equal(p.professional_id, barber);
        const saved = await r.fetch();
        assert.equal(saved.status(), 200);
        return r.abort('connectionfailed');
      }
      return r.continue();
    });
    await button(owner.getByRole('dialog'), 'Confirmar venda').click();
    await button(owner, 'Verificar e concluir a operação').click();
    await owner
      .getByText(/Operação registrada/)
      .first()
      .waitFor();
    const saved = await api(owner, 'commands/checkout', 'status', { unit_id, request_id: rid });
    assert.equal(sent, 1);
    assert.equal(saved.result.received_cents, 6300);
    assert.equal(saved.result.appointment_id, reservation.id);
  });
  await test('public reschedule and cancellation on the second booking', async () => {
    const [confirmed] = await Promise.all([
      b.waitForResponse(
        (r) => r.url().endsWith('commands/public') && r.request().postDataJSON()?.action === 'book',
      ),
      button(b, 'Confirmar reserva').click(),
    ]);
    const { token, starts_at } = await confirmed.json();
    const pub = (action, values = {}) => api(b, 'commands/public', action, { token, ...values });
    const slots = await pub('manage_slots', { day });
    const next = slots.filter((s) => s.status === 'free' && s.starts_at !== starts_at).at(-1);
    await pub('reschedule', { starts_at: next.starts_at });
    assert.equal((await pub('manage')).starts_at, next.starts_at);
    await b.goto(origin + '/reserva/' + token);
    b.once('dialog', (dialog) => dialog.accept());
    await button(b, 'Cancelar reserva').click();
    await b.getByRole('heading', { name: 'Reserva cancelada' }).waitFor();
    await b.getByText('Status: Cancelado').waitFor();
  });
  await test('stock movement errors and mobile dialog', async () => {
    await owner.goto(origin + '/app/estoque');
    await owner.setViewportSize({ width: 360, height: 800 });
    await button(owner, 'Movimentar estoque').click();
    const modal = owner.getByRole('dialog', { name: 'Movimentar estoque' });
    const product = modal.getByLabel(/^Produto/);
    await product.selectOption('72000000-0000-0000-0000-000000000001');
    for (const [kind, quantity, msg] of [
      ['entry', '-1', /maior que zero/],
      ['entry', '1.5', /quantidades inteiras/],
      ['exit', '1000', /excede o estoque/],
    ]) {
      await modal.getByLabel(/^Tipo de movimento/).selectOption(kind);
      await modal.getByLabel(/^Quantidade/).fill(quantity);
      await button(modal, 'Salvar').click();
      await modal.getByText(msg).waitFor();
    }
    const box = await modal.boundingBox();
    assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= 360 && box.y + box.height <= 800);
  });
  await test('stock exactly at minimum and one above it', async () => {
    const product_id = '72000000-0000-0000-0000-000000000001';
    const move = (delta) =>
      api(owner, 'commands/finance', 'stock_move', {
        unit_id,
        product_id,
        request_id: crypto.randomUUID(),
        delta,
        kind: 'adjust',
        reason: 'RC16',
      });
    const products = () => api(owner, 'commands/finance', 'products', { unit_id });
    const product = (await products()).find((x) => x.id === product_id);
    const current = Number(product.quantity);
    assert.ok(current > product.minimum);
    for (const [delta, expected] of [
      [Number(product.minimum) - current, 1],
      [1, 0],
    ]) {
      await move(delta);
      await owner.reload();
      const indicator = owner
        .locator('section.panel')
        .filter({ hasText: 'No mínimo ou abaixo' })
        .locator('strong.big-number');
      await indicator.waitFor();
      assert.equal(await indicator.innerText(), String(expected));
    }
  });
  await test('exhausted paid period disappears from available manual actions', async () => {
    await owner.setViewportSize({ width: 1366, height: 768 });
    const command = (d, a, p = {}) => api(owner, 'commands/' + d, a, { unit_id, ...p });
    const club = (a, p) => command('club', a, p);
    await club('settings', { enabled: true });
    await club('plan_save', {
      name: 'Clube local',
      price_cents: 6500,
      period_days: 30,
      max_services: 1,
      max_visits: 2,
      service_ids: ['60000000-0000-0000-0000-000000000001'],
      weekdays: [1, 2, 3, 4, 5],
      starts: '08:00',
      ends: '18:00',
    });
    const plan_id = (await club('list')).plans.find((p) => p.name === 'Clube local').id;
    const { sale_id } = await club('subscribe', {
      customer_id: '71000000-0000-0000-0000-000000000001',
      plan_id,
      starts_on: businessDay('America/Sao_Paulo'),
      request_id: crypto.randomUUID(),
    });
    await command('finance', 'receive', {
      sale_id,
      request_id: crypto.randomUUID(),
      amount_cents: 6500,
      method: 'pix',
    });
    await owner.goto(origin + '/app/clube');
    await button(owner, 'Assinantes').click();
    await button(owner, 'Registrar utilização').click();
    await button(owner, 'Confirmar uma utilização').click();
    await owner.getByText('Limite atingido', { exact: true }).first().waitFor();
    assert.equal(await button(owner, 'Registrar utilização').count(), 0);
  });
  const anon = await page();
  await test('landing plus singular and six viewport sizes', async () => {
    await screen(anon, '/', '#mk-staff');
    await anon.locator('#mk-staff').press('Home');
    assert.equal(await anon.locator('#mk-staff-label').innerText(), '1 profissional');
  });
  await test('login and booking sizes', async () => {
    await screen(anon, '/login', 'input[type=email]');
    await screen(anon, '/b/test-a1', '.booking-service');
  });
  for (const path of [
    '/app/agenda',
    '/app/pdv',
    '/app/financeiro',
    '/app/estoque',
    '/app/relatorios',
    '/app/clientes',
  ])
    await test(path, () => screen(owner, path, '#main h1'));
  const admin = await page();
  await test('admin access', async () => {
    await login(admin, 'admin');
    await accept(admin);
  });
  for (const path of [
    '/admin',
    '/admin/barbearias',
    '/admin/barbearias/nova',
    '/admin/planos',
    '/admin/site-comercial',
  ])
    await test(path, () => screen(admin, path, '#main h1'));
  await test('draft, order, publish, revisions, restore and preview', async () => {
    const market = (action, p) => api(admin, 'marketing/admin', action, p);
    const old = await market('get');
    const settings = structuredClone(old.draft);
    settings.hero.title = 'Prévia isolada RC16';
    settings.sectionOrder.reverse();
    await market('save', { settings });
    await admin.reload();
    const record = await market('get');
    assert.deepEqual(record.draft, settings);
    assert.deepEqual(record.published, old.published);
    await button(admin, 'Prévia do rascunho').click();
    await admin.frameLocator('iframe').locator('h1').waitFor();
    await button(admin, 'Celular').click();
    await button(admin, 'Desktop').click();
    const published = await market('publish');
    assert.equal(published.version, old.version + 1);
    assert.equal((await market('revisions')).revisions[0].version, published.version);
    await market('save', { settings: old.draft });
    await market('restore', { version: published.version });
    assert.deepEqual((await market('get')).draft, settings);
  });
  await test('editor handles synthetic image and video PUT, expiry and invalid file', async () => {
    await admin.goto(origin + '/admin/site-comercial');
    await button(admin, /Fotos e vídeos/).click();
    const file = admin.locator('input[type=file]');
    let uploads = 0;
    await admin.route('https://fixture.supabase.invalid/**', async (r) => {
      const headers = {
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Methods': 'PUT,OPTIONS',
        'Access-Control-Allow-Headers': 'content-type,x-upsert',
      };
      if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers });
      if (r.request().method() !== 'PUT') return r.abort();
      uploads++;
      if (uploads === 4) return r.abort();
      return r.fulfill({ status: uploads === 3 ? 403 : 200, headers, body: '{}' });
    });
    for (const [name, mimeType] of [
      ['um.png', 'image/png'],
      ['dois.mp4', 'video/mp4'],
      ['tres.webp', 'image/webp'],
      ['quatro.txt', 'text/plain'],
      ['interrompido.png', 'image/png'],
    ]) {
      await file.setInputFiles({ name, mimeType, buffer: Buffer.from('synthetic-only') });
      if (['um.png', 'dois.mp4'].includes(name)) await admin.getByText(/Upload concluído/).waitFor();
      await file.waitFor();
      await admin.waitForFunction(() => !document.querySelector('input[type=file]').disabled);
      if (name === 'tres.webp') await admin.getByText(/recusada ou expirada/).waitFor();
      if (name === 'interrompido.png') await admin.getByText(/Falha de conexão no envio/).waitFor();
      if (name === 'quatro.txt') await admin.getByText(/Arquivo inválido/).waitFor();
    }
    assert.equal(uploads, 4);
    for (const [mimeType,mib] of [['image/jpeg',4],['image/png',4],['image/webp',4],['video/mp4',25],['video/webm',25]]) {
      const size=mib*1024*1024;
      const before=uploads;
      await file.setInputFiles({name:'acima',mimeType,buffer:Buffer.alloc(size+1)});
      await admin.getByText(/Arquivo inválido/).waitFor();
      assert.equal(uploads,before);
      await file.setInputFiles({name:'limite',mimeType,buffer:Buffer.alloc(size)});
      await admin.getByText(/Upload concluído/).waitFor();
      assert.equal(uploads,before+1);
    }
    await button(admin, 'Salvar rascunho').click();
    await admin.getByText('Alteração salva.', { exact: true }).waitFor();
    const draft = (await api(admin, 'marketing/admin', 'get')).draft;
    assert.deepEqual(
      draft.media.slice(-7).map((m) => m.type),
      ['image','video','image','image','image','video','video'],
    );
  });
  await test('no uncaught exceptions', async () => assert.deepEqual(pageErrors, []));
} finally {
  await browser?.close();
  for (const proc of workers) {
    if (proc.exitCode === null) {
      const exit = once(proc, 'exit');
      proc.kill();
      await exit;
    }
  }
}
if (failed) process.exitCode = 1;
