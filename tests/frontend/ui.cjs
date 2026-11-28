const { chromium } = require(process.env.PG_PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');

const base = new URL(process.env.PG_BASE_URL || 'http://127.0.0.1:5173');
const ticketId = '12345678-1234-4234-8234-123456789012';
const date = '2026-10-15T12:00:00.000Z';

async function checkSupport(browser, entry, width) {
  const admin = entry === 'admin.html';
  const desktop = width > 480;
  const context = await browser.newContext({ viewport: { width, height: desktop ? 960 : 844 }, isMobile: !desktop });
  const page = await context.newPage();
  const errors = [];
  const external = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    if (new URL(route.request().url()).origin === base.origin) return route.continue();
    external.push(route.request().url());
    return route.abort();
  });

  const ticket = {
    id: ticketId, company_code: '100123', category: 'bug', title: 'Не сохраняется смена <img src=x>',
    message: 'При сохранении смены появляется ошибка. Подробное описание ситуации.',
    status: 'new', contact_email: 'qa@example.invalid', created_at: date, updated_at: date,
    support_version: 0, last_user_at: date, admin_unread: true,
  };
  const events = [{ id: randomUUID(), kind: 'created', sender: 'user', created_at: date, status: 'new' }];
  let submitted = false;
  let replies = 0;

  await page.route('**/api/account', route => {
    const request = route.request().postDataJSON();
    assert.equal(request.action, 'session');
    return route.fulfill({ json: { session: admin ? { user: { id: 'test-admin' } } : null } });
  });
  await page.route('**/api/admin', route => {
    const request = route.request().postDataJSON();
    if (request.action === 'access') return route.fulfill({ json: admin });
    assert.equal(request.action, 'dashboard');
    return route.fulfill({ json: {
      points: [], owners: 1, unconfirmed: 0, active_points_7d: 0, new_accounts: 1,
      registrations: [{ day: '2026-10-15', count: 1 }], updated_at: date, month: '2026-10',
    } });
  });
  await page.route('**/api/support', route => {
    const request = route.request().postDataJSON();
    assert.equal(new URL(route.request().url()).origin, base.origin);
    assert.equal(admin, request.action.startsWith('admin'));
    if (admin) {
      assert.equal(request.guestKey, undefined);
    } else {
      assert.match(request.guestKey, /^[a-f0-9]{64}$/);
    }

    let result = { ok: true };
    if (request.action === 'supportSubmit') {
      assert.ok(request.requestId);
      submitted = true;
      result = { ok: true, ticketId };
    } else if (request.action.endsWith('List')) {
      result = { tickets: admin || submitted ? [ticket] : [], total: admin || submitted ? 1 : 0 };
    } else if (request.action === 'adminCount') {
      result = { unread: Number(ticket.admin_unread) };
    } else if (request.action.endsWith('Read')) {
      result = { ticket, events, eventTotal: events.length };
    } else if (request.action.endsWith('Seen') && admin) {
      ticket.admin_unread = false;
    } else if (request.action.endsWith('Reply')) {
      assert.ok(request.requestId);
      replies++;
      ticket.support_version++;
      ticket.status = request.status || 'in_progress';
      events.push({ id: randomUUID(), kind: 'reply', sender: admin ? 'admin' : 'user', body: request.message, created_at: date });
    }
    return route.fulfill({ json: result });
  });

  try {
    await page.goto(new URL(entry, base).href);
    if (!admin) {
      await page.locator('#helpFab').click();
      await page.locator('#helpContactTab').click();
      await page.locator('#supportEmail').fill('qa@example.invalid');
      await page.locator('#supportTitle').fill('Не сохраняется смена');
      await page.locator('#supportMessage').fill('При сохранении смены появляется ошибка.');
      await page.locator('#supportSendBtn').click();
      await page.locator('#supportResult').filter({ hasText: 'сохранено' }).waitFor();
      await page.locator('#helpTicketsTab').click();
    }

    const inbox = page.locator(admin ? '#supportInbox' : '#helpTickets');
    const card = inbox.locator('.support-card');
    await card.waitFor();
    assert.equal(await card.locator('img').count(), 0);
    await card.click();
    const reply = admin ? 'Попробуйте обновить страницу.' : 'Дополнительные подробности обращения.';
    const draft = inbox.locator('.support-reply textarea');
    await draft.fill(reply);
    if (admin) await inbox.locator('.support-status-select').selectOption('resolved');
    await inbox.locator('.support-reply [type=submit]').click();
    await inbox.locator('.support-history').getByText(reply, { exact: true }).waitFor();
    assert.equal(replies, 1);

    await draft.fill('Черновик должен сохраниться');
    await Promise.all([
      page.waitForResponse(response => response.url().endsWith('/api/support') && response.request().postDataJSON().action.endsWith('Read')),
      inbox.locator('[data-action=reload-ticket]').click(),
    ]);
    await page.waitForFunction(selector => document.querySelector(selector)?.value === 'Черновик должен сохраниться',
      `${admin ? '#supportInbox' : '#helpTickets'} .support-reply textarea`);
    assert.deepEqual(errors, []);
    assert.deepEqual(external, []);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    console.log(`${entry}, ${width}px: support flow passed`);
  } finally {
    await context.close();
  }
}

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PG_CHROME_EXECUTABLE });
  try {
    for (const width of [390, 1440]) {
      for (const entry of ['index.html', 'login.html', 'admin.html']) await checkSupport(browser, entry, width);
    }
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
