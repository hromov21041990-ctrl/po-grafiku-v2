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
  };
  const events = [{ id: randomUUID(), kind: 'created', sender: 'user', created_at: date, status: 'new' }];
  let submitted = false;
  let replies = 0;
  let signedIn = false;
  let supportRequests = 0;
  const ownerPoints = [];
  let employee;
  let failNextSwitch = false;
  let failNextGrant = true;
  let resets = 0;
  const resetPassword = 'Test-Reset2!';

  await page.route('**/api/account', route => {
    const request = route.request().postDataJSON();
    if (request.action === 'signup') {
      if (request.email === 'retry@example.invalid') {
        return route.fulfill({ status: 503, json: { error: 'Тестовая ошибка регистрации' } });
      }
      return route.fulfill({ json: {} });
    }
    if (request.action === 'login') signedIn = true;
    else if (request.action === 'logout') signedIn = false;
    else assert.equal(request.action, 'session');
    return route.fulfill({ json: { session: signedIn ? { user: { id: 'test-owner' } } : null } });
  });
  await page.route('**/api/schedule', route => {
    const request = route.request().postDataJSON();
    if (request.action === 'emailPoints') return route.fulfill({ json: { points: ownerPoints, canCreate: true } });
    if (request.action === 'emailCreate') {
      assert.deepEqual(request.jobRoles, []);
      assert.equal(Object.hasOwn(request.config, 'payrollMode'), false);
      const first = !ownerPoints.length;
      const point = {
        id: first ? 'point-one' : 'point-two', code: first ? 'pg-000321' : 'pg-000322',
        role: 'owner', name: request.name, config: { ...request.config, payrollMode: 'weekly' }, employees: [], version: 1,
        schedule: first ? [
          { id: 'old-1', employee: 'Анна', date: '2026-10-19', position: 0, kind: 'shift', start: '08:00', end: '16:00', pay: 1250 },
          { id: 'old-2', employee: 'Анна', date: '2026-10-26', position: 0, kind: 'shift', start: '08:00', end: '16:00', pay: 800 },
        ] : [],
      };
      ownerPoints.push(point);
      return route.fulfill({ json: { point } });
    }
    const company = ownerPoints.find(point => point.id === request.pointId);
    assert.ok(company);
    if (request.action === 'payrollCalculation') {
      assert.equal(request.operation, 'create');
      assert.equal(request.expectedVersion, company.version);
      const source = company.schedule.filter(shift => shift.date >= request.from && shift.date <= request.to);
      const entry = {
        id: request.id, from: request.from, to: request.to, note: request.note, legacy: false,
        employees: [...new Set(source.map(shift => shift.employee))].map(name => ({
          memberId: 'test-member', name, shifts: source.filter(shift => shift.employee === name).length,
          hourMinutes: 0, gross: source.filter(shift => shift.employee === name).reduce((sum, shift) => sum + shift.pay, 0),
          adjustment: 0, paidAmount: null, paidAt: null,
        })),
      };
      company.payrollCalculations = [entry, ...(company.payrollCalculations || [])];
      company.version++;
      return route.fulfill({ json: { result: { calculations: company.payrollCalculations, version: company.version } } });
    }
    if (request.action === 'emailEnter' && failNextSwitch) {
      failNextSwitch = false;
      return route.fulfill({ status: 503, json: { error: 'Ошибка загрузки точки' } });
    }
    if (request.action === 'settings') {
      assert.equal(request.expectedVersion, company.version);
      assert.equal(Object.hasOwn(request.config, 'payrollMode'), false);
      company.config = { ...company.config, ...request.config };
      company.jobRoles = request.jobRoles;
      company.version++;
    } else assert.ok(['emailEnter', 'load'].includes(request.action));
    return route.fulfill({ json: { company } });
  });
  await page.route('**/api/team', route => {
    const request = route.request().postDataJSON();
    assert.equal(request.pointId, undefined);
    if (request.action === 'list') return route.fulfill({ json: { employees: employee ? [employee] : [] } });
    if (request.action === 'create') {
      assert.equal(ownerPoints.length, 0);
      assert.equal(Object.hasOwn(request, 'grants'), false);
      assert.equal(Object.hasOwn(request, 'email'), false);
      employee = { accountId: 'test-employee', name: request.name, login: request.login, canChangeCredentials: true, points: [] };
      return route.fulfill({ json: { credentials: { signIn: { login: employee.login }, password: request.password } } });
    }
    if (request.action === 'options') {
      const current = request.accountId ? employee : { name: '', login: '' };
      const points = ownerPoints.map(({ id, name, code }) => ({
        ...(current.points?.find(point => point.pointId === id) || { pointId: id, name, code, role: 'staff', active: false }),
        jobs: [{ id: 'test-job', name: 'Продавец' }],
      }));
      return route.fulfill({ json: { ...current, canSetPassword: true, points } });
    }
    assert.equal(request.accountId, employee.accountId);
    const signInDetails = () => ({ login: employee.login });
    if (request.action === 'changeDetails') {
      employee.name = request.name;
      employee.login = request.login;
      return route.fulfill({ json: {} });
    }
    if (request.action === 'setBlocked') {
      employee.blocked = request.blocked;
      return route.fulfill({ json: {} });
    }
    if (request.action === 'resetPassword') {
      assert.equal(Object.hasOwn(request, 'password'), false);
      resets++;
      return route.fulfill({ json: { credentials: { signIn: signInDetails(), password: resetPassword } } });
    }
    assert.equal(request.action, 'save');
    assert.equal(Object.hasOwn(request, 'password'), false);
    if (failNextGrant) {
      failNextGrant = false;
      return route.fulfill({ status: 409, json: { error: 'Доступ не сохранён' } });
    }
    for (const grant of request.grants) {
      if (grant.active) assert.equal(grant.jobId, 'test-job');
      const point = ownerPoints.find(point => point.id === grant.pointId);
      employee.points = employee.points.filter(item => item.pointId !== point.id);
      employee.points.push({ name: point.name, code: point.code, ...grant, jobName: grant.active ? 'Продавец' : null });
    }
    return route.fulfill({ json: {} });
  });
  await page.route('**/api/admin', route => {
    const request = route.request().postDataJSON();
    if (request.action === 'access') return route.fulfill({ json: admin });
    assert.equal(request.action, 'dashboard');
    return route.fulfill({ json: {
      points: [], accounts: 1, owners: 1, unconfirmed: 0, new_accounts: 1,
      registrations: [{ day: '2026-10-15', count: 1 }], updated_at: date, month: '2026-10',
      login_attempts: [
        { createdAt: date, loginKind: 'owner', identifier: 'owner@example.test', ipAddress: '203.0.113.12', outcome: 'rejected' },
        { createdAt: date, loginKind: 'member', identifier: '<img src=x>', pointCode: 'pg-000321', ipAddress: '203.0.113.18', outcome: 'rate_limited' },
      ],
    } });
  });
  await page.route('**/api/support', route => {
    const request = route.request().postDataJSON();
    supportRequests++;
    assert.equal(new URL(route.request().url()).origin, base.origin);
    assert.equal(admin, request.action.startsWith('admin'));
    assert.ok(admin || signedIn);
    assert.equal(request.guestKey, undefined);
    assert.ok(['supportSubmit', 'supportList', 'supportRead', 'supportReply', 'adminList', 'adminRead', 'adminReply'].includes(request.action));

    let result = { ok: true };
    if (request.action === 'supportSubmit') {
      assert.ok(request.requestId);
      submitted = true;
      result = { ok: true, ticketId };
    } else if (request.action.endsWith('List')) {
      result = { tickets: admin || submitted ? [ticket] : [], total: admin || submitted ? 1 : 0 };
    } else if (request.action.endsWith('Read')) {
      result = { ticket, events, eventTotal: events.length };
    } else if (request.action.endsWith('Reply')) {
      assert.ok(request.requestId);
      assert.equal(request.version, undefined);
      assert.equal(request.status, admin && replies === 0 ? 'resolved' : undefined);
      replies++;
      ticket.status = request.status || ticket.status;
      events.push({ id: randomUUID(), kind: 'reply', sender: admin ? 'admin' : 'user', body: request.message, created_at: date });
    }
    return route.fulfill({ json: result });
  });

  try {
    await page.goto(new URL(entry, base).href);
    if (admin) {
      const attempts = page.locator('#loginAttempts');
      await attempts.getByText('owner@example.test', { exact: true }).waitFor();
      assert.equal(await attempts.getByText('pg-000321', { exact: true }).count(), 1);
      assert.equal(await attempts.getByText('Превышен лимит', { exact: true }).count(), 1);
      assert.equal(await attempts.locator('img').count(), 0);
    }
    if (!admin) {
      const tabs = page.locator('#authTabs');
      const tabOffset = () => tabs.evaluate(node => node.getBoundingClientRect().top - node.parentElement.getBoundingClientRect().top);
      const ownerTab = tabs.getByRole('button', { name: 'Владелец', exact: true });
      const staffTab = tabs.getByRole('button', { name: 'Сотрудник', exact: true });
      const signupLink = page.getByRole('button', { name: 'Создать аккаунт владельца', exact: true });
      assert.deepEqual(await tabs.locator('button').allTextContents(), ['Сотрудник', 'Владелец']);
      const initialOffset = await tabOffset();
      assert.equal(await staffTab.getAttribute('aria-pressed'), 'true');
      assert.equal(await ownerTab.getAttribute('aria-pressed'), 'false');
      assert.equal(await page.locator('#signinCode').count(), 0);
      assert.equal(await page.locator('#memberLoginName').isVisible(), true);
      assert.equal(await page.locator('#emailLogin').isVisible(), false);
      assert.equal(await signupLink.isVisible(), false);
      assert.equal(await page.locator('#forgotPasswordBtn').isVisible(), false);
      await ownerTab.click();
      assert.equal(await ownerTab.getAttribute('aria-pressed'), 'true');
      assert.equal(await page.locator('#emailLogin').isVisible(), true);
      assert.equal(await page.locator('#signinCode').isVisible(), false);
      assert.equal(await tabOffset(), initialOffset);
      await signupLink.click();
      await page.locator('#emailSignup').waitFor();
      assert.equal(await tabs.isVisible(), false);
      const signupEmail = page.locator('#ownerEmail');
      const signupPassword = page.locator('#accountPassword');
      const submitSignup = page.locator('#signupEmailBtn');
      await signupEmail.fill('retry@example.invalid');
      await signupPassword.fill('Testpassword1');
      await submitSignup.click();
      await page.getByText('Тестовая ошибка регистрации', { exact: true }).waitFor();
      assert.equal(await page.locator('#signupConfirmation').isVisible(), false);

      await signupEmail.fill('qa@example.invalid');
      await submitSignup.click();
      await page.getByRole('heading', { name: 'Подтвердите почту' }).waitFor();
      assert.equal(await page.locator('#signupConfirmationEmail').textContent(), 'qa@example.invalid');
      assert.equal(await page.locator('#emailSignup').isVisible(), false);
      assert.equal(await signupPassword.inputValue(), '');

      const confirmation = page.locator('#signupConfirmation');
      assert.equal(await confirmation.getByRole('button').count(), 1);
      await confirmation.getByRole('button', { name: '← Назад', exact: true }).click();
      await page.locator('#signin').waitFor();
      assert.equal(await ownerTab.getAttribute('aria-pressed'), 'true');
      assert.equal(await page.locator('#emailLogin').inputValue(), 'qa@example.invalid');
      assert.equal(await tabOffset(), initialOffset);
      assert.equal(await page.locator('#helpHeader').getAttribute('aria-label'), 'Вход и доступ');
      assert.equal(await page.getByRole('button', { name: 'Вход и доступ', exact: true }).count(), 1);
      assert.equal(await page.locator('#helpFab').isVisible(), false);
      assert.equal(await page.locator('#accountLogoutBtn').isVisible(), false);
      assert.equal(await page.locator('#installAppHeader').isVisible(), false);
      assert.equal(await page.locator('#guestInstall').isVisible(), true);
      assert.equal(await page.getByText('Версия 2.0 · Бета', { exact: true }).count(), 0);
      await page.locator('#helpHeader').click();
      await page.getByRole('heading', { name: 'Как войти и начать работу' }).waitFor();
      assert.deepEqual(await page.locator('#helpTopics summary').allTextContents(), [
        'Как зарегистрироваться владельцу?',
        'Что делать, если письмо подтверждения не пришло?',
        'Как войти сотруднику?',
        'Как восстановить доступ?',
      ]);
      assert.equal(await page.getByRole('tab', { name: 'Написать в поддержку' }).count(), 0);
      assert.equal(await page.getByRole('tab', { name: 'Мои обращения' }).count(), 0);
      assert.equal(await page.locator('#helpContact').isVisible(), false);
      assert.equal(await page.locator('#helpTickets').isVisible(), false);
      assert.equal(supportRequests, 0);
      await page.locator('.help-x').click();
      assert.equal(await page.locator('#helpHeader').evaluate(button => button === document.activeElement), true);
      await page.locator('#emailLogin').fill('qa@example.invalid');
      await page.locator('#pass').fill('test-only-password');
      await page.locator('#signinSubmitBtn').click();
      await page.locator('#pointSetupTitle').waitFor();
      assert.equal(await page.locator('.topbar').getByRole('button', { name: 'Выйти из аккаунта', exact: true }).isVisible(), true);
      assert.equal(await page.locator('#app').getByRole('button', { name: 'Выйти из аккаунта', exact: true }).count(), 0);
      assert.equal(await page.locator('#helpHeader').getAttribute('aria-label'), 'Помощник и поддержка');
      await page.reload();
      await page.locator('#pointSetupTitle').waitFor();
      async function openMenu() {
        if (!await page.locator('#cabinetNav').isVisible()) await page.locator('#menuToggle').click();
      }
      await openMenu();
      assert.equal(await page.getByText('Мои точки', { exact: true }).count(), 0);
      assert.equal(await page.locator('#pointChoice').isVisible(), false);
      assert.equal(await page.locator('#pointChoice + #addPointActions').isVisible(), true);
      await page.locator('#cabinetEmployeesTab').click();
      const employeeTable = page.getByRole('table', { name: 'Сотрудники' });
      await employeeTable.waitFor();
      assert.deepEqual(await employeeTable.getByRole('columnheader').allInnerTexts(), [
        'ФИО', 'Логин', 'Доступ к точкам', 'Действия',
      ]);
      assert.equal(await employeeTable.locator('tbody tr').count(), 0);
      assert.equal(await page.getByText('Сотрудников пока нет').count(), 0);
      await page.locator('#addEmployeeBtn').click();
      const newEmployeeDialog = page.getByRole('dialog', { name: 'Новый сотрудник' });
      const nameField = newEmployeeDialog.getByLabel('ФИО сотрудника');
      const loginField = newEmployeeDialog.getByRole('textbox', { name: 'Логин', exact: true });
      const passwordField = newEmployeeDialog.getByLabel('Пароль для входа');
      await nameField.waitFor();
      assert.equal(await newEmployeeDialog.locator('input[type=email]').count(), 0);
      const generateCredentials = newEmployeeDialog.getByRole('button', { name: 'Сгенерировать логин и пароль', exact: true });
      await generateCredentials.click();
      await newEmployeeDialog.getByText('Сначала введите имя сотрудника.', { exact: true }).waitFor();
      assert.equal(await passwordField.inputValue(), '');
      await nameField.fill('  Жан Ёлкин  ');
      await generateCredentials.click();
      assert.match(await loginField.inputValue(), /^zhan-yolkin-[a-z0-9]{4}$/);
      await nameField.fill('Анна');
      await generateCredentials.click();
      assert.match(await loginField.inputValue(), /^anna-[a-z0-9]{4}$/);
      const generatedPassword = await passwordField.inputValue();
      assert.match(generatedPassword, /^(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])[A-Za-z0-9_-]{16}$/);
      assert.equal(await passwordField.getAttribute('type'), 'password');
      assert.equal(await nameField.inputValue(), 'Анна');
      assert.equal(await newEmployeeDialog.getByRole('button', { name: /Сгенерировать/ }).count(), 1);
      assert.equal(await newEmployeeDialog.getByRole('button', { name: /Скопировать/ }).count(), 0);
      await newEmployeeDialog.getByRole('button', { name: 'Показать пароль' }).click();
      assert.equal(await passwordField.getAttribute('type'), 'text');
      if (desktop) {
        await loginField.fill('anna');
        await passwordField.fill('Testpassword1');
      }
      const submittedLogin = await loginField.inputValue();
      const submittedPassword = await passwordField.inputValue();
      const [creationRequest] = await Promise.all([
        page.waitForRequest(request => request.url().endsWith('/api/team') && request.postDataJSON().action === 'create'),
        newEmployeeDialog.getByRole('button', { name: 'Добавить', exact: true }).click(),
      ]);
      assert.equal(creationRequest.postDataJSON().password, submittedPassword);
      const issued = page.getByRole('dialog', { name: 'Данные для входа' });
      await issued.waitFor();
      const firstMessage = await issued.getByLabel('Сообщение для сотрудника').inputValue();
      assert.ok(firstMessage.includes('Пароль: ' + submittedPassword));
      const link = new URL(firstMessage.match(/^Вход: (.+)$/m)[1]);
      assert.equal(link.pathname, '/login.html');
      assert.equal(link.searchParams.get('login'), submittedLogin);
      assert.equal(link.searchParams.has('point'), false);
      await page.evaluate(() => {
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async value => { window.copiedPointCode = value; } } });
      });
      await issued.getByRole('button', { name: 'Скопировать реквизиты' }).click();
      assert.equal(await page.evaluate(() => window.copiedPointCode), firstMessage);
      await issued.getByRole('button', { name: 'Закрыть' }).click();
      const employeeRow = employeeTable.locator('tbody tr');
      await employeeRow.getByRole('rowheader', { name: 'Анна' }).waitFor();
      await employeeRow.getByRole('cell', { name: submittedLogin }).waitFor();
      await employeeRow.getByText('Без привязки к точке').waitFor();
      assert.equal(await employeeRow.getByRole('button').count(), 4);
      assert.equal(await employeeRow.getByRole('button', { name: /Скопировать/ }).count(), 0);
      assert.equal(await employeeRow.getByRole('button', { name: /Сбросить пароль/ }).isEnabled(), true);
      assert.equal(await page.locator('#employeeSignInText').inputValue(), '');
      await openMenu();
      await page.locator('#addPointActions').click();
      await page.getByRole('heading', { name: 'Новая точка', exact: true }).waitFor();
      const pointName = page.locator('#name');
      await pointName.fill('Тестовая точка');
      assert.equal(await page.locator('#guestInstall').isVisible(), false);
      const installLink = page.locator('.topbar').getByRole('link', { name: 'Установить приложение', exact: true });
      const [guide] = await Promise.all([page.waitForEvent('popup'), installLink.click()]);
      await guide.getByRole('heading', { name: 'Установить на Android', exact: true }).waitFor();
      assert.equal(await guide.getByRole('heading', { name: 'Установить на iPhone', exact: true }).isVisible(), true);
      await guide.close();
      assert.equal(await pointName.inputValue(), 'Тестовая точка');
      const createHours = page.locator('#createWorkHours');
      assert.equal(await page.locator('#reg details').count(), 0);
      assert.equal(await page.locator('#reg select').count(), 0);
      assert.equal(await createHours.locator('[data-work-day]').count(), 7);
      await createHours.getByLabel('Понедельник, открытие', { exact: true }).fill('08:00');
      await createHours.getByLabel('Понедельник, закрытие', { exact: true }).fill('16:00');
      await createHours.getByLabel('Вторник, открытие', { exact: true }).fill('11:00');
      await createHours.getByRole('checkbox', { name: 'Воскресенье' }).uncheck();
      assert.equal(await createHours.getByLabel('Воскресенье, открытие', { exact: true }).isDisabled(), true);
      await pointName.fill('Ленина');
      await page.locator('#pointSetupSubmit').click();
      await page.locator('#calendarSection').waitFor();
      assert.equal(await page.locator('#pointHeader h1').textContent(), 'Ленина');
      assert.equal(await page.locator('#pointHeader code').textContent(), 'pg-000321');
      assert.equal(await page.locator('#pointHeader .kicker, #summary, #syncNowBtn, #pointChecklist, #metrics').count(), 0);
      assert.equal(await page.locator('#period').count(), 0);
      await page.locator('#week').fill('2026-12-30');
      await page.locator('#weekRange').filter({ hasText: '28.12.2026 – 03.01.2027' }).waitFor();
      await page.getByRole('button', { name: 'Следующая неделя' }).click();
      await page.locator('#weekRange').filter({ hasText: '04.01 – 10.01.2027' }).waitFor();
      await page.getByRole('button', { name: 'Предыдущая неделя' }).click();
      assert.equal(await page.locator('#week').inputValue(), '2026-12-28');
      await page.getByRole('button', { name: 'Сегодня', exact: true }).click();
      assert.deepEqual(ownerPoints[0].config.workHours[0], { day: 0, opens: '08:00', closes: '16:00' });
      assert.deepEqual(ownerPoints[0].config.workHours[1], { day: 1, opens: '11:00', closes: '22:00' });
      assert.equal(ownerPoints[0].config.workHours.some(day => day.day === 6), false);
      const schedulePanel = page.locator(desktop ? '#calendar' : '#mobileDays');
      await schedulePanel.getByText(/08:00–16:00/).waitFor();
      await openMenu();
      await page.locator('#pointSections [data-section="jobs"]').click();
      await page.locator('#jobSettings').waitFor();
      assert.equal(new URL(page.url()).pathname, '/points/point-one/jobs');
      await page.reload();
      await page.locator('#jobSettings').waitFor();
      await page.goBack();
      await page.locator('#calendarSection').waitFor();
      assert.equal(new URL(page.url()).pathname, '/points/point-one/schedule');
      await page.goForward();
      await page.locator('#jobSettings').waitFor();
      assert.equal(await page.locator('#generalSettings').isVisible(), false);
      assert.equal(await page.locator('#editJobRoles tr').count(), 0);
      assert.equal(await page.locator('#editEmployeeRoles').count(), 0);
      await page.getByRole('button', { name: '+ Добавить должность' }).click();
      await page.locator('#jobNameInput').fill('Продавец');
      await page.locator('#jobShiftInput').fill('2000');
      await page.locator('#jobHalfInput').fill('1000');
      await page.locator('#jobHourInput').fill('180');
      await page.locator('#jobRoleSave').click();
      await page.locator('#editJobRoles').getByText('Продавец').waitFor();
      await page.locator('#jobRoleDialog').waitFor({ state: 'hidden' });
      assert.equal(ownerPoints[0].jobRoles[0].name, 'Продавец');
      await openMenu();
      await page.locator('#addPointActions').click();
      await pointName.fill('Садовая');
      await page.locator('#pointSetupSubmit').click();
      await page.locator('#company').filter({ hasText: 'Садовая' }).waitFor();
      await page.reload();
      await page.locator('#company').filter({ hasText: 'Садовая' }).waitFor();
      await openMenu();
      assert.equal(await page.getByLabel('Выбранная точка').isVisible(), true);
      assert.equal(await page.locator('#pointSelect option').count(), 2);
      failNextSwitch = true;
      await page.locator('#pointSelect').selectOption('point-one');
      await page.locator('#previewNotice').filter({ hasText: 'Ошибка загрузки точки' }).waitFor();
      assert.equal(await page.locator('#pointSelect').inputValue(), 'point-two');
      assert.equal(await page.locator('#company').textContent(), 'Садовая');
      assert.equal(await page.locator('#app').getAttribute('aria-busy'), 'false');
      await page.locator('#pointSelect').selectOption('point-one');
      await page.locator('#company').filter({ hasText: 'Ленина' }).waitFor();
      assert.equal(await page.locator('#calendarSection').isVisible(), true);
      await openMenu();
      await page.locator('#addPointActions').click();
      await pointName.fill('Отменённая точка');
      await page.locator('#cancelPointSetup').click();
      assert.equal(await pointName.inputValue(), '');
      assert.equal(await page.locator('#pointSelect').inputValue(), 'point-one');
      assert.equal(await page.locator('#calendarSection').isVisible(), true);
      for (const [section, panel] of [['pay', '#paySection'], ['settings', '#generalSettings']]) {
        await openMenu();
        await page.locator(`#pointSections [data-section="${section}"]`).click();
        await page.locator(panel).waitFor();
        assert.equal(await page.locator('#calendarSection').isVisible(), false);
        assert.equal(await page.locator('#jobSettings').isVisible(), false);
        if (section === 'pay') {
          await page.locator('#payrollFrom').fill('2026-10-19');
          await page.locator('#payrollTo').fill('2026-10-25');
          await page.locator('#payrollNote').fill('Первый расчёт');
          await page.getByRole('button', { name: 'Рассчитать', exact: true }).click();
          await page.locator('.payroll-summary-row').first().getByText(/1\s250 ₽/).waitFor();
          await page.locator('#payrollFrom').fill('2026-10-26');
          await page.locator('#payrollTo').fill('2026-10-31');
          await page.getByRole('button', { name: 'Рассчитать', exact: true }).click();
          await page.locator('.payroll-summary-row').first().getByText('800 ₽', { exact: true }).waitFor();
          assert.equal(await page.locator('.payroll-summary-row').count(), 2);
        } else {
          const settingsHours = page.locator('#editWorkHours');
          const monday = settingsHours.getByLabel('Понедельник, открытие', { exact: true });
          assert.equal(await monday.inputValue(), '08:00');
          assert.equal(await settingsHours.getByRole('checkbox', { name: 'Воскресенье' }).isChecked(), false);
          await monday.fill('09:00');
          await page.locator('#pointSettingsActions button.primary').click();
          await schedulePanel.getByText(/09:00–16:00/).waitFor();
          assert.equal(ownerPoints[0].config.workHours[0].opens, '09:00');
          assert.equal(ownerPoints[0].config.payrollMode, 'weekly');
        }
      }
      await page.evaluate(() => {
        Object.defineProperty(navigator, 'clipboard', { value: { writeText: async value => { window.copiedPointCode = value; } } });
      });
      await page.getByRole('button', { name: 'Скопировать код точки Ленина' }).click();
      assert.equal(await page.evaluate(() => window.copiedPointCode), 'pg-000321');
      await page.getByText('Код скопирован.', { exact: true }).waitFor();
      await openMenu();
      await page.locator('#cabinetEmployeesTab').click();
      await employeeRow.getByText('Без привязки к точке').waitFor();
      assert.equal(await employeeRow.count(), 1);
      const openAccess = () => employeeRow.getByRole('button', { name: 'Привязать к точкам · Анна' }).click();
      await openAccess();
      const accessDialog = page.getByRole('dialog', { name: 'Привязка к точкам' });
      assert.equal(await accessDialog.locator('#pointMembershipLogin').isVisible(), false);
      assert.equal(await accessDialog.locator('input[type=password]:visible').count(), 0);
      const lenina = accessDialog.getByRole('group', { name: /Ленина/ });
      const sadovaya = accessDialog.getByRole('group', { name: /Садовая/ });
      await lenina.getByRole('checkbox', { name: 'Доступ к точке' }).check();
      await sadovaya.getByRole('checkbox', { name: 'Доступ к точке' }).check();
      await sadovaya.getByRole('checkbox', { name: 'Администратор' }).check();
      await accessDialog.getByRole('button', { name: 'Сохранить', exact: true }).click();
      assert.equal(await lenina.getByRole('combobox').evaluate(node => node.validity.valueMissing), true);
      await lenina.getByRole('combobox').selectOption('test-job');
      await sadovaya.getByRole('combobox').selectOption('test-job');
      await accessDialog.getByRole('button', { name: 'Сохранить', exact: true }).click();
      await accessDialog.getByText('Доступ не сохранён', { exact: true }).waitFor();
      assert.equal(await page.locator('#employeeSignInText').inputValue(), '');
      assert.equal(await page.getByRole('button', { name: 'Скопировать реквизиты' }).count(), 0);
      await accessDialog.getByRole('button', { name: 'Сохранить', exact: true }).click();
      await accessDialog.waitFor({ state: 'hidden' });
      assert.equal(await page.locator('#employeeSignInText').inputValue(), '');
      await employeeRow.getByText('Администратор точки').waitFor();
      assert.equal(await employeeRow.getByText('Должность: Продавец', { exact: true }).count(), 2);
      assert.equal(await employeeRow.locator('li').count(), 2);
      await openAccess();
      await sadovaya.getByRole('checkbox', { name: 'Доступ к точке' }).uncheck();
      await accessDialog.getByRole('button', { name: 'Сохранить', exact: true }).click();
      await accessDialog.waitFor({ state: 'hidden' });
      await employeeRow.getByRole('button', { name: 'Изменить данные · Анна' }).click();
      const loginDialog = page.getByRole('dialog', { name: 'Изменить данные сотрудника' });
      await loginDialog.getByLabel('Логин', { exact: true }).fill('anna-updated');
      await loginDialog.getByLabel('ФИО сотрудника').fill('Анна Иванова');
      await loginDialog.getByRole('button', { name: 'Сохранить', exact: true }).click();
      await employeeRow.getByRole('cell', { name: 'anna-updated' }).waitFor();
      const openReset = () => employeeRow.getByRole('button', { name: 'Сбросить пароль · Анна Иванова' }).click();
      await openReset();
      const resetDialog = page.getByRole('dialog', { name: 'Сбросить пароль' });
      assert.equal(await resetDialog.locator('input:visible').count(), 1);
      assert.equal(await resetDialog.getByRole('button', { name: 'Сбросить пароль' }).isDisabled(), true);
      await resetDialog.getByRole('checkbox', { name: 'Подтверждаю сброс пароля' }).check();
      await resetDialog.getByRole('button', { name: 'Закрыть' }).click();
      assert.equal(resets, 0);
      await openReset();
      assert.equal(await resetDialog.getByRole('checkbox', { name: 'Подтверждаю сброс пароля' }).isChecked(), false);
      await resetDialog.getByRole('checkbox', { name: 'Подтверждаю сброс пароля' }).check();
      await resetDialog.getByRole('button', { name: 'Сбросить пароль' }).click();
      await issued.waitFor();
      const resetMessage = await issued.getByLabel('Сообщение для сотрудника').inputValue();
      assert.ok(resetMessage.includes('Пароль: ' + resetPassword));
      assert.ok(!resetMessage.includes(submittedPassword));
      assert.equal(resets, 1);
      await issued.getByRole('button', { name: 'Закрыть' }).click();
      assert.equal(await page.locator('#employeeSignInText').inputValue(), '');
      await employeeRow.getByRole('button', { name: 'Заблокировать · Анна Иванова' }).click();
      await page.getByRole('dialog', { name: 'Заблокировать сотрудника' }).getByRole('button', { name: 'Заблокировать', exact: true }).click();
      await employeeRow.getByText('Заблокирован', { exact: true }).waitFor();
      await employeeRow.getByRole('button', { name: 'Разблокировать · Анна Иванова' }).click();
      await page.getByRole('dialog', { name: 'Разблокировать сотрудника' }).getByRole('button', { name: 'Разблокировать', exact: true }).click();
      await employeeRow.getByText('Заблокирован', { exact: true }).waitFor({ state: 'hidden' });
      assert.equal(new URL(page.url()).pathname, '/employees');
      await page.goto(new URL('/points/foreign-point/jobs', base).href);
      await page.getByText('У вас нет доступа к этой точке.', { exact: true }).waitFor();
      await page.locator('#calendarSection').waitFor();
      assert.ok(new URL(page.url()).pathname.endsWith('/schedule'));
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      assert.equal(await page.locator('#helpFab').isVisible(), desktop);
      await page.locator(desktop ? '#helpFab' : '#helpHeader').click();
      await page.getByRole('heading', { name: 'Помощник и поддержка' }).waitFor();
      assert.equal(await page.locator('#helpTopics summary').getByText('Как назначить сотрудника на смену?').isVisible(), true);
      assert.equal(await page.locator('#helpTicketsTab').isVisible(), true);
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
    assert.equal(await inbox.locator('.support-unread, .support-summary').count(), 0);
    await card.click();
    const reply = admin ? 'Попробуйте обновить страницу.' : 'Дополнительные подробности обращения.';
    const draft = inbox.locator('.support-reply textarea');
    await draft.fill(reply);
    if (admin) await inbox.locator('.support-status-select').selectOption('resolved');
    await inbox.locator('.support-reply [type=submit]').click();
    await inbox.locator('.support-history').getByText(reply, { exact: true }).waitFor();
    assert.equal(replies, 1);
    if (admin) {
      assert.equal(await inbox.locator('.support-status-select').inputValue(), 'resolved');
      const followUp = 'Дополнительная информация от поддержки.';
      await draft.fill(followUp);
      await inbox.locator('.support-reply [type=submit]').click();
      await inbox.locator('.support-history').getByText(followUp, { exact: true }).waitFor();
      assert.equal(replies, 2);
      assert.equal(await inbox.locator('.support-status-select').inputValue(), 'resolved');
    }

    await draft.fill('Черновик должен сохраниться');
    await Promise.all([
      page.waitForResponse(response => response.url().endsWith('/api/support') && response.request().postDataJSON().action.endsWith('Read')),
      inbox.locator('[data-action=reload-ticket]').click(),
    ]);
    await page.waitForFunction(selector => document.querySelector(selector)?.value === 'Черновик должен сохраниться',
      `${admin ? '#supportInbox' : '#helpTickets'} .support-reply textarea`);
    if (!admin) {
      await page.locator('#helpClose').click();
      await page.getByRole('button', { name: 'Выйти из аккаунта' }).click();
      await page.locator('#signin').waitFor();
      assert.equal(await page.locator('#accountLogoutBtn').isVisible(), false);
      assert.equal(await page.locator('#installAppHeader').isVisible(), false);
      assert.equal(await page.locator('#guestInstall').isVisible(), true);
      assert.equal(await page.locator('#staffSignInTab').getAttribute('aria-pressed'), 'true');
      assert.equal(await page.locator('#helpFab').isVisible(), false);
      await page.locator('#helpHeader').click();
      await page.getByRole('heading', { name: 'Как войти и начать работу' }).waitFor();
      assert.equal(await page.locator('#helpContactTab').isVisible(), false);
      assert.equal(await page.locator('#helpTicketsTab').isVisible(), false);
    }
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
