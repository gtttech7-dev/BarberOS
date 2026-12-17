// Only loopback and synthetic records. No connection to hosted Auth or Storage.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import assert from 'node:assert/strict';
const origin = 'http://127.0.0.1:5173';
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
      e.stack
        .split('\n')
        .filter((x) => x.includes('rc161.mjs'))
        .slice(0, 3),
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
const sizes = [
  [360, 800],
  [375, 812],
  [390, 844],
  [768, 1024],
  [1366, 768],
  [1920, 1080],
];
const signedOut = (p) => p.getByLabel('E-mail', { exact: true }).waitFor();
const main = (p) => p.locator('#main').waitFor();
const leave = (p) => button(p, 'Sair da conta').click();
async function staff(p) {
  await login(p, 'owner-a');
  await accept(p);
  await p.goto(origin + '/app/equipe');
  const trigger = p.locator('#staff-toggle'),
    panel = p.locator('#staff-panel');
  const name = panel.locator('input').first();
  const close = () => panel.waitFor({ state: 'detached' });
  await button(p, 'Editar').first().waitFor();
  for (const [width, height] of sizes) {
    await p.setViewportSize({ width, height });
    await p.emulateMedia({ reducedMotion: width === 375 ? 'reduce' : 'no-preference' });
    assert.equal(await panel.count(), 0);
    await p.evaluate(() => document.fonts.ready);
    assert.ok(
      await p
        .locator('.staff-list .table-wrap')
        .evaluate((node) => node.scrollWidth <= node.clientWidth),
      'employee list overflow ' + width,
    );
    assert.equal(await trigger.getAttribute('aria-expanded'), 'false');
    await trigger.focus();
    await p.keyboard.press('Enter');
    await name.waitFor();
    assert.ok(await name.evaluate((el) => document.activeElement === el));
    assert.equal(await trigger.getAttribute('aria-expanded'), 'true');
    await panel.locator('summary').first().click();
    await panel
      .getByText(/Personalizar permissões/)
      .first()
      .click();
    await panel.locator('details.permission-category summary').first().click();
    await p.evaluate(() => document.fonts.ready);
    assert.equal(
      await p.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
      0,
      'overflow ' + width,
    );
    await button(p, 'Cancelar').click();
    await close();
    console.log('PASS Equipe keyboard, expand, cancel, width', width);
  }
  await trigger.click();
  await name.fill('Teste de descarte');
  p.once('dialog', (d) => d.dismiss());
  await button(p, 'Cancelar').click();
  assert.equal(await name.inputValue(), 'Teste de descarte');
  p.once('dialog', (d) => d.accept());
  await button(p, 'Fechar painel de cadastro').click();
  await close();
  await trigger.click();
  assert.equal(await name.inputValue(), '');
  await name.fill('Pessoa de teste');
  await panel.locator('input[type=email]').fill('novo@example.invalid');
  await panel.locator('input[type=password]').fill('TesteRC16!2026');
  await panel.locator('select').first().selectOption('barber');
  if (await panel.locator('.multi-chip').count()) await panel.locator('.multi-chip').first().click();
  await panel.locator('summary').first().click();
  await panel
    .getByLabel(/Comissão de serviços/)
    .first()
    .selectOption('percent');
  await panel.getByLabel(/Comissão de serviços \(%\)/).fill('40');
  await panel
    .getByLabel(/Comissão de produtos/)
    .first()
    .selectOption('percent');
  await panel.getByLabel(/Comissão de produtos \(%\)/).fill('10');
  await button(p, 'Aplicar aos dias selecionados').click();
  const save = button(p, 'Salvar funcionário');
  let attempts = 0;
  await p.route('**/api/v1/commands/admin', async (r) => {
    if (r.request().postDataJSON()?.action === 'staff_create' && ++attempts === 1)
      return r.fulfill({ status: 503, json: { error: { message: 'Falha controlada de cadastro.' } } });
    return r.continue();
  });
  await save.click();
  await panel.getByText('Falha controlada de cadastro.').waitFor();
  assert.equal(await name.inputValue(), 'Pessoa de teste');
  await save.click();
  await p.getByText('Funcionário cadastrado com sucesso.').waitFor();
  await close();
  assert.equal(attempts, 2);
  const person = p.locator('tbody tr').filter({ hasText: 'Pessoa de teste' });
  await person.waitFor();
  assert.equal(await person.count(), 1);
  await person.getByText('Editar', { exact: true }).click();
  await panel.getByText('Editar funcionário', { exact: true }).waitFor();
  assert.equal(await name.inputValue(), 'Pessoa de teste');
  assert.equal(await panel.getByLabel(/Comissão de produtos \(%\)/).inputValue(), '10');
  await name.fill('Pessoa atualizada');
  await save.click();
  await p.getByText('Funcionário atualizado com sucesso.').waitFor();
  await close();
  await p.reload();
  await p.getByText('Pessoa atualizada', { exact: true }).waitFor();
  assert.equal(await panel.count(), 0);
  await leave(p);
  await signedOut(p);
}
try {
  await start('tests/isolated-db/http-harness.mjs', 'LOCAL_FIXTURE_READY');
  await start('tests/browser/app-static.mjs', 'APP_STATIC_READY');
  browser = await chromium.launch({
    executablePath: process.env.RC15_CHROMIUM_EXECUTABLE || undefined,
  });
  const owner = await page();
  await test('Equipe: owner, failed save, create, edit, reload', async () => {
    try {
      await staff(owner);
    } catch (e) {
      console.error(
        'Form',
        await owner.locator('[role=alert]').allTextContents(),
        (
          await owner
            .locator('#staff-panel')
            .innerText({ timeout: 500 })
            .catch(() => '')
        ).slice(0, 700),
      );
      throw e;
    }
  });
  await owner.context().close();
  for (const count of [1, 2, 5, 10])
    await test('login/logout in ' + count + ' tabs', async () => {
      const context = await browser.newContext();
      try {
        const pages = await Promise.all(Array.from({ length: count }, () => page(context)));
        const first = pages[0],
          last = pages.at(-1);
        await Promise.all(
          pages.map(async (p) => {
            await p.goto(origin + '/login');
            await signedOut(p);
          }),
        );
        await login(first, 'owner-a');
        await Promise.all(pages.map(main));
        if (count === 5) {
          await first.evaluate(
            () =>
              new Promise((resolve) => {
                void navigator.locks.request(
                  'barberos-session-v2',
                  () =>
                    new Promise((release) => {
                      window.releaseLock = release;
                      resolve();
                    }),
                );
              }),
          );
        }
        await leave(last);
        await Promise.all(pages.map(signedOut));
        if (count === 5) await first.evaluate(() => window.releaseLock());
        await login(last, 'owner-a');
        await Promise.all(pages.map(main));
        await leave(first);
        await Promise.all(pages.map(signedOut));
      } finally {
        await context.close();
      }
    });
  await test('interruption, retry, back/forward, unavailable BroadcastChannel', async () => {
    const p = await page();
    await p.route('**/api/v1/auth/login', (r) => r.abort(), { times: 1 });
    await login(p, 'owner-a');
    await p.getByText(/Sem comunicação/).waitFor();
    assert.ok(await button(p, 'Entrar').isEnabled());
    await button(p, 'Entrar').click();
    await main(p);
    await p.goto(origin + '/app/equipe');
    await main(p);
    await p.route('**/api/v1/auth/logout', (r) => r.abort(), { times: 1 });
    await leave(p);
    await p.getByText(/Não foi possível comunicar/).waitFor();
    assert.equal(await p.locator('#main').count(), 0);
    await button(p, 'Tentar novamente').click();
    await signedOut(p);
    await p.goBack();
    await signedOut(p);
    await p.goForward();
    await signedOut(p);
    await p.addInitScript(() => {
      Object.defineProperty(window, 'BroadcastChannel', { value: undefined });
    });
    await login(p, 'owner-a');
    await main(p);
    await leave(p);
    await signedOut(p);
    await p.context().close();
  });
  await test('refresh in flight and logout in a second tab', async () => {
    const p = await page(),
      other = await page(p.context());
    await login(p, 'owner-a');
    await main(p);
    let held, release;
    const started = new Promise((r) => {
        held = r;
      }),
      gate = new Promise((r) => {
        release = r;
      });
    await other.route(
      '**/api/v1/auth/session',
      async (route) => {
        const response = await route.fetch();
        held();
        await gate;
        await route.fulfill({ response }).catch(() => {});
      },
      { times: 1 },
    );
    await other.goto(origin + '/app');
    await started;
    await leave(p);
    await Promise.all([signedOut(p), signedOut(other)]);
    release();
    await other.reload();
    await signedOut(other);
    await p.context().close();
  });
  await test('two tabs, Web Lock contention on login and recovery', async () => {
    const p = await page(),
      other = await page(p.context());
    await other.goto(origin + '/login');
    await signedOut(other);
    await p.goto(origin + '/login');
    await signedOut(p);
    await other.evaluate(
      () =>
        new Promise((resolve) => {
          void navigator.locks.request(
            'barberos-session-v2',
            () =>
              new Promise((release) => {
                window.releaseLock = release;
                resolve();
              }),
          );
        }),
    );
    await p.getByLabel('E-mail', { exact: true }).fill('owner-a@example.invalid');
    await p.getByLabel('Senha', { exact: true }).fill('TesteRC15!2026');
    await button(p, 'Entrar').click();
    await p.getByText(/Outra aba está atualizando/).waitFor();
    assert.equal(await button(p, 'Entrar').isEnabled(), true);
    await other.evaluate(() => window.releaseLock());
    await button(p, 'Entrar').click();
    await Promise.all([main(p), main(other)]);
    await leave(other);
    await signedOut(p);
    await p.context().close();
  });
  await test('delegated manager, revoked permissions, suspension and account switch', async () => {
    const p = await page(),
      other = await page(p.context());
    const control = async (data) => {
      const response = await fetch('http://127.0.0.1:8787/__fixture/control', {
        method: 'POST',
        headers: {
          Origin: origin,
          'Content-Type': 'application/json',
          'x-barberos-fixture': 'local-test',
        },
        body: JSON.stringify({ ...data, email: 'manager-a@example.invalid' }),
      });
      assert.equal((await response.json()).ok, true);
    };
    await control({ action: 'set_permission', permission: 'team.delegate', allowed: true });
    await login(p, 'manager-a');
    await accept(p);
    await p.goto(origin + '/app/equipe');
    await p.locator('#staff-toggle').waitFor();
    assert.equal(await p.locator('#staff-panel').count(), 0);
    await p.locator('#staff-toggle').click();
    await p.locator('#staff-panel input').first().waitFor();
    await button(p, 'Cancelar').click();
    await other.goto(origin + '/app');
    await main(other);
    await control({ action: 'set_permission', permission: 'team.delegate', allowed: false });
    await other.reload();
    await Promise.all([signedOut(p), signedOut(other)]);
    await login(p, 'manager-a');
    await main(p);
    await p.goto(origin + '/app/equipe');
    await main(p);
    await p.getByText('Acesso restrito', { exact: true }).waitFor();
    assert.equal(await p.locator('#staff-toggle').count(), 0);
    await control({ action: 'set_member_status', status: 'suspended' });
    await p.reload();
    await signedOut(p);
    await signedOut(other);
    await control({ action: 'set_member_status', status: 'active' });
    await other.reload();
    await signedOut(other);
    await login(p, 'barber-a');
    await other.getByRole('heading', { name: 'Termos, privacidade e este dispositivo' }).waitFor();
    await accept(p);
    await main(other);
    await p.goto(origin + '/app/equipe');
    await main(p);
    assert.equal(await p.locator('#staff-toggle').count(), 0);
    await leave(p);
    await signedOut(other);
    await p.context().close();
  });
  await test('offline logout survives reload and reconnect', async () => {
    const p = await page();
    await login(p, 'owner-a');
    await main(p);
    await p.context().setOffline(true);
    await leave(p);
    await p.getByText(/Não foi possível comunicar/).waitFor();
    assert.equal(await p.locator('#main').count(), 0);
    await p.context().setOffline(false);
    await signedOut(p);
    await p.reload();
    await signedOut(p);
    await p.context().close();
  });
  await test('no page errors', () => assert.deepEqual(pageErrors, []));
} finally {
  await browser?.close();
  for (const proc of workers)
    if (proc.exitCode === null) {
      const exit = once(proc, 'exit');
      proc.kill();
      await exit;
    }
}
if (failed) process.exitCode = 1;
