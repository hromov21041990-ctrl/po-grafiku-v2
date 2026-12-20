import { E } from '../../shared/dom.js';
import { esc } from '../../shared/format.js';
import { generatePassword, validateNewPassword } from '../../shared/password.js';

const cyrillicToLatin = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'zh',
  з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o',
  п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts',
  ч: 'ch', ш: 'sh', щ: 'shch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
};

function loginFromName(name) {
  const maxPrefixLength = 35; // Leave five characters for the hyphen and suffix.
  const prefix = name.toLowerCase().normalize('NFC')
    .replace(/[а-яё]/g, letter => cyrillicToLatin[letter])
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, maxPrefixLength)
    .replace(/-$/, '');
  if (!prefix) return '';

  const [random] = crypto.getRandomValues(new Uint32Array(1));
  const suffix = (random % (36 ** 4)).toString(36).padStart(4, '0');
  return `${prefix}-${suffix}`;
}

export async function requestTeam(action, payload) {
  const response = await fetch('/api/team', {
    method: 'POST',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...payload }),
    signal: AbortSignal.timeout(20000),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw Error(result.error || 'Не удалось выполнить запрос к списку сотрудников.');
  return result;
}

function signInMessage(details, password) {
  const url = new URL('/login.html', location.origin);
  url.searchParams.set('role', 'staff');
  url.searchParams.set('login', details.login);
  return ['По графику · Вход сотрудника', 'Вход: ' + url.href,
    'Логин: ' + details.login, 'Пароль: ' + password].join('\n');
}

const dialogTitles = {
  create: 'Новый сотрудник',
  access: 'Привязка к точкам',
  details: 'Изменить данные сотрудника',
  reset: 'Сбросить пароль',
  block: 'Заблокировать сотрудника',
  issued: 'Данные для входа',
};
const submitTitles = {
  create: 'Добавить',
  access: 'Сохранить',
  details: 'Сохранить',
  reset: 'Сбросить пароль',
  block: 'Заблокировать',
  issued: 'Скопировать реквизиты',
};

export function createPointMemberships({ canManageEmployees, refreshMembers }) {
  const dialog = E('pointMembershipDialog');
  const rows = E('pointMembershipRows');
  const fields = E('pointMembershipFields');
  const name = E('pointMembershipName');
  const login = E('pointMembershipLogin');
  const password = E('pointMembershipPassword');
  const preview = E('employeeSignInText');
  const hint = E('pointMembershipHint');
  const status = E('pointMembershipStatus');
  const saveButton = E('pointMembershipSave');
  const closeButton = E('closePointMembershipDialog');
  const resetConfirmed = E('employeeResetConfirmed');
  let mode;
  let draft;
  let accountId;
  let blocked;
  let requestNumber = 0;
  let saving = false;

  function setStatus(message = '', error = false) {
    status.textContent = message;
    status.classList.toggle('error', error);
  }

  function clearDraft() {
    password.value = '';
    preview.value = '';
    draft = null;
    requestNumber++;
  }

  function showMode(nextMode) {
    mode = nextMode;
    dialog.dataset.mode = mode;
    E('pointMembershipTitle').textContent = dialogTitles[mode];
    saveButton.textContent = submitTitles[mode];
    closeButton.textContent = mode === 'access' ? 'Отмена' : 'Закрыть';
    if (mode === 'access') saveButton.before(closeButton);
    else saveButton.after(closeButton);
    if (mode === 'block' && blocked) {
      E('pointMembershipTitle').textContent = 'Разблокировать сотрудника';
      saveButton.textContent = 'Разблокировать';
    }
    E('pointMembershipEmployee').classList.toggle('hide', mode === 'create');
    const editable = mode === 'create' || mode === 'details';
    fields.classList.toggle('hide', !editable);
    name.disabled = login.disabled = !editable;
    password.disabled = mode !== 'create';
    password.required = mode === 'create';
    E('pointMembershipPasswordField').classList.toggle('hide', mode !== 'create');
    E('generateEmployeeCredentials').classList.toggle('hide', mode !== 'create');
    E('employeeResetPrompt').classList.toggle('hide', mode !== 'reset');
    E('employeeResetConfirmation').classList.toggle('hide', mode !== 'reset');
    resetConfirmed.checked = false;
    resetConfirmed.disabled = mode !== 'reset';
    resetConfirmed.required = mode === 'reset';
    E('employeeBlockPrompt').classList.toggle('hide', mode !== 'block');
    if (mode === 'block') E('employeeBlockPrompt').textContent = blocked
      ? 'Сотрудник снова сможет войти с текущим паролем.'
      : 'Сотрудник потеряет возможность входа. Текущие сеансы завершатся.';
    E('employeeSignInPreview').classList.toggle('hide', mode !== 'issued');
    E('employeeIssuedHint').classList.toggle('hide', mode !== 'issued');
    rows.classList.toggle('hide', mode !== 'access');
    hint.classList.add('hide');
  }

  function showMessage(details, issuedPassword) {
    password.value = '';
    showMode('issued');
    preview.value = signInMessage(details, issuedPassword);
    preview.rows = Math.min(12, preview.value.split('\n').length);
    setStatus();
    preview.focus();
  }

  dialog.addEventListener('cancel', event => { if (saving) event.preventDefault(); });
  resetConfirmed.addEventListener('change', () => {
    if (mode === 'reset' && !saving) saveButton.disabled = !resetConfirmed.checked;
  });
  dialog.addEventListener('close', () => { if (!dialog.open) clearDraft(); });
  window.addEventListener('pagehide', () => {
    clearDraft();
    if (dialog.open) dialog.close();
  });

  E('generateEmployeeCredentials').addEventListener('click', () => {
    if (mode !== 'create' || saving) return;
    if (!name.value.trim()) {
      setStatus('Сначала введите имя сотрудника.', true);
      name.focus();
      return;
    }
    setStatus();
    password.value = generatePassword();
    const suggestedLogin = loginFromName(name.value);
    if (suggestedLogin) {
      login.value = suggestedLogin;
    } else if (!login.value.trim()) {
      setStatus('Введите логин вручную латинскими буквами.');
      login.focus();
    }
  });

  rows.addEventListener('change', event => {
    if (event.target.name !== 'active') return;
    const row = event.target.closest('[data-point-id]');
    const active = event.target.checked;
    row.classList.toggle('is-selected', active);
    row.querySelector('.point-membership-options').hidden = !active;
    row.querySelector('[name=admin]').disabled = !active;
    const job = row.querySelector('[name=jobId]');
    job.disabled = !active;
    job.required = active;
  });

  function renderPointOptions() {
    rows.innerHTML = draft.points.map((option, index) => {
      const nameId = 'membership-point-name-' + index;
      const optionsId = 'membership-point-options-' + index;
      const unavailableId = 'membership-point-unavailable-' + index;
      const noJobs = option.jobs.length === 0;
      const jobs = option.jobs.map(job =>
        `<option value="${esc(job.id)}"${option.jobId === job.id ? ' selected' : ''}>${esc(job.name)}</option>`).join('');
      return `
        <div class="point-membership-row${option.active ? ' is-selected' : ''}" data-point-id="${esc(option.pointId)}"
          role="group" aria-labelledby="${nameId}">
          <label class="point-membership-choice">
            <input type="checkbox" name="active" aria-label="Доступ к точке" aria-controls="${optionsId}"
              ${option.active ? 'checked' : ''} ${noJobs && !option.active ? 'disabled' : ''} ${noJobs ? 'aria-describedby="' + unavailableId + '"' : ''}>
            <span class="point-membership-name" id="${nameId}">
              <strong>${esc(option.name)}</strong><span class="point-membership-code">${esc(option.code)}</span>
            </span>
          </label>
          ${noJobs ? `<p class="point-membership-unavailable" id="${unavailableId}">Нет доступных должностей</p>` : ''}
          <div class="point-membership-options" id="${optionsId}" ${option.active ? '' : 'hidden'}>
            <label class="point-membership-job">Должность
              <select name="jobId" ${option.active ? 'required' : 'disabled'}>
                <option value="">Выберите должность</option>
                ${jobs}
              </select>
            </label>
            <label class="point-membership-check">
              <input type="checkbox" name="admin" ${option.active && option.role === 'point_admin' ? 'checked' : ''} ${option.active ? '' : 'disabled'}>
              Администратор
            </label>
          </div>
        </div>`;
    }).join('');
    if (draft.points.length === 0) {
      hint.textContent = 'Точек пока нет. Доступ можно настроить после их создания.';
      hint.classList.remove('hide');
    }
  }

  async function openPointMemberships(control) {
    if (!canManageEmployees() || dialog.open || saving || control.getAttribute('aria-disabled') === 'true') return;
    clearDraft();
    const currentRequest = requestNumber;
    accountId = control.dataset.account || null;
    blocked = control.dataset.blocked === 'true';
    const requestedMode = accountId ? control.dataset.memberAction : 'create';
    E('pointMembershipEmployee').textContent = control.dataset.employee || '';
    name.value = '';
    login.value = '';
    rows.replaceChildren();
    showMode(requestedMode);
    saveButton.disabled = true;
    setStatus();
    dialog.showModal();
    if (mode === 'reset' || mode === 'block' || mode === 'create') {
      saveButton.disabled = mode === 'reset';
      if (mode === 'create') name.focus();
      else E('closePointMembershipDialog').focus();
      return;
    }

    // Hide the editable sections until current account data arrives.
    fields.classList.add('hide');
    E('employeeSignInPreview').classList.add('hide');
    setStatus('Загружаем данные…');
    try {
      const options = await requestTeam('options', { accountId });
      if (currentRequest !== requestNumber || !dialog.open) return;
      draft = options;
      showMode(requestedMode);
      if (mode === 'details') {
        if (!draft.canSetPassword) throw Error('У вас нет доступа к изменению данных.');
        name.value = draft.name;
        login.value = draft.login;
        name.focus();
      } else {
        renderPointOptions();
      }
      setStatus();
      saveButton.disabled = false;
    } catch (error) {
      if (currentRequest === requestNumber && dialog.open) setStatus(error.message, true);
    }
  }

  function selectedGrants() {
    return [...rows.querySelectorAll('[data-point-id]')].map(row => ({
      pointId: row.dataset.pointId,
      role: row.querySelector('[name=admin]').checked ? 'point_admin' : 'staff',
      jobId: row.querySelector('[name=jobId]').value || null,
      active: row.querySelector('[name=active]').checked,
    }));
  }

  function closePointMemberships() {
    if (!saving && dialog.open) {
      clearDraft();
      dialog.close();
    }
  }

  async function copyPreview() {
    const currentRequest = requestNumber;
    try {
      await navigator.clipboard.writeText(preview.value);
      if (currentRequest === requestNumber && dialog.open) setStatus('Сообщение скопировано.');
    } catch {
      if (currentRequest !== requestNumber || !dialog.open) return;
      preview.focus();
      preview.select();
      setStatus('Сообщение выделено. Скопируйте его из поля.');
    }
  }

  async function savePointMemberships(event) {
    event.preventDefault();
    if (saving || saveButton.disabled) return;
    if (mode === 'reset' && !resetConfirmed.checked) return;
    if (mode === 'issued') {
      await copyPreview();
      return;
    }

    const currentRequest = requestNumber;
    const submittingMode = mode;
    const messages = {
      create: 'Сотрудник добавлен.',
      access: 'Доступ к точкам обновлён.',
      details: 'Данные сотрудника изменены.',
      reset: 'Пароль сброшен.',
      block: blocked ? 'Сотрудник разблокирован.' : 'Сотрудник заблокирован.',
    };
    saving = true;
    saveButton.disabled = true;
    if (submittingMode === 'reset') resetConfirmed.disabled = true;
    setStatus('Сохраняем…');
    let result;
    try {
      switch (submittingMode) {
        case 'create':
          validateNewPassword(password.value);
          result = await requestTeam('create', {
            name: name.value.trim(), login: login.value.trim(), password: password.value,
          });
          break;
        case 'access':
          result = await requestTeam('save', { accountId, grants: selectedGrants() });
          break;
        case 'details':
          result = await requestTeam('changeDetails', { accountId, name: name.value.trim(), login: login.value.trim() });
          break;
        case 'reset':
          result = await requestTeam('resetPassword', { accountId });
          break;
        case 'block':
          result = await requestTeam('setBlocked', { accountId, blocked: !blocked });
          break;
      }
    } catch (error) {
      if (currentRequest === requestNumber && dialog.open) setStatus(error.message, true);
      return;
    } finally {
      saving = false;
      if (currentRequest === requestNumber && dialog.open) {
        if (mode === 'reset') resetConfirmed.disabled = false;
        saveButton.disabled = mode === 'reset' && !resetConfirmed.checked;
      }
    }
    if (currentRequest !== requestNumber || !dialog.open) return;
    if (result?.credentials?.signIn?.login && result.credentials.password) {
      showMessage(result.credentials.signIn, result.credentials.password);
      result = null;
    } else {
      closePointMemberships();
    }
    await refreshMembers(messages[submittingMode]);
  }

  return { openPointMemberships, closePointMemberships, savePointMemberships };
}
