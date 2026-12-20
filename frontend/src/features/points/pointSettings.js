import { E } from '../../shared/dom.js';
import { esc, rub } from '../../shared/format.js';
import { defaultHours, weekdays } from '../schedule/workHours.js';

export function createPointSettings({ getPoint, mutate, appConfirm, appNotice, isSaving }) {
  let editVersion = null;
  let jobDraft = null;
  let jobSaving = false;
  const jobDialog = E('jobRoleDialog');

  function rows(id) {
    return [...E(id).querySelectorAll('[data-work-day]')];
  }

  function toggleDay(row, enabled) {
    row.querySelectorAll('input[type=time]').forEach(input => { input.disabled = !enabled; });
  }

  for (const id of ['createWorkHours', 'editWorkHours']) {
    E(id).addEventListener('change', event => {
      if (event.target.matches('.work-hours-enabled')) {
        toggleDay(event.target.closest('[data-work-day]'), event.target.checked);
      }
    });
  }

  function showWorkHours(id, workHours) {
    for (const row of rows(id)) {
      const hours = workHours.find(item => item.day === Number(row.dataset.workDay));
      const enabled = Boolean(hours);
      row.querySelector('.work-hours-enabled').checked = enabled;
      row.querySelector('.work-hours-open').value = hours?.opens ?? defaultHours.opens;
      row.querySelector('.work-hours-close').value = hours?.closes ?? defaultHours.closes;
      toggleDay(row, enabled);
    }
  }

  function pointConfig(positionsId, hoursId) {
    const positions = Number(E(positionsId).value);
    if (!Number.isInteger(positions) || positions < 1 || positions > 10) {
      throw Error('Укажите от 1 до 10 мест в смене.');
    }
    const workHours = rows(hoursId).filter(row => row.querySelector('.work-hours-enabled').checked).map(row => {
      const day = Number(row.dataset.workDay);
      const opens = row.querySelector('.work-hours-open').value;
      const closes = row.querySelector('.work-hours-close').value;
      if (!opens || !closes || opens >= closes) {
        throw Error(weekdays[day] + '. Время закрытия должно быть позже времени открытия.');
      }
      return { day, opens, closes };
    });
    if (!workHours.length) throw Error('Выберите хотя бы один рабочий день.');
    return { positions, workHours };
  }

  function initializePointForm() {
    showWorkHours('createWorkHours', weekdays.map((_, day) => ({ day, ...defaultHours })));
  }

  function createPointPayload() {
    return {
      name: E('name').value,
      config: pointConfig('positions', 'createWorkHours'),
      jobRoles: [],
    };
  }

  function loadPointSettings() {
    const point = getPoint();
    editVersion = point.version;
    E('editName').value = point.name;
    E('editPositions').value = point.config.positions;
    renderJobRoles();
    showWorkHours('editWorkHours', point.config.workHours);
  }

  function renderJobRoles() {
    E('editJobRoles').innerHTML = getPoint().jobRoles.map(role => `
      <tr>
        <td>${esc(role.name)}</td>
        <td>${rub(role.shift)}</td>
        <td>${rub(role.half)}</td>
        <td>${rub(role.hour)}</td>
        <td><div class="job-row-actions">
          <button type="button" class="employee-action" data-job-edit="${esc(role.id)}" aria-label="Редактировать должность ${esc(role.name)}" title="Редактировать должность">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4 16 12-12a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Zm10-10 3 3"/></svg>
          </button>
          <button type="button" class="employee-action" data-job-delete="${esc(role.id)}" aria-label="Удалить должность ${esc(role.name)}" title="Удалить должность">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5"/></svg>
          </button>
        </div></td>
      </tr>`).join('');
  }

  function addJobRoleRow(role = null) {
    const point = getPoint();
    if (!point || isSaving() || jobDialog.open) return;
    jobDraft = { pointId: point.id, version: point.version, roleId: role?.id };
    E('jobRoleTitle').textContent = role ? 'Редактировать должность' : 'Добавить должность';
    E('jobRoleSave').textContent = role ? 'Сохранить' : 'Добавить';
    E('jobNameInput').value = role?.name ?? '';
    E('jobShiftInput').value = role?.shift ?? '';
    E('jobHalfInput').value = role?.half ?? '';
    E('jobHourInput').value = role?.hour ?? '';
    E('jobRoleError').textContent = '';
    jobDialog.showModal();
    E('jobNameInput').focus();
  }

  function currentDraft(point, draft) {
    return point && point.id === draft.pointId && point.version === draft.version;
  }

  function saveJobs(point, roles) {
    return mutate('settings', {
      name: point.name,
      config: { positions: point.config.positions, workHours: point.config.workHours },
      jobRoles: roles,
      employeeRoles: collectEmployeeRoles(point, roles),
    });
  }

  E('jobRoleForm').addEventListener('submit', async event => {
    event.preventDefault();
    if (!jobDraft || jobSaving || isSaving()) return;
    const point = getPoint();
    if (!currentDraft(point, jobDraft)) {
      E('jobRoleError').textContent = 'Данные точки изменились. Откройте окно заново.';
      return;
    }
    const role = {
      id: jobDraft.roleId || 'job-' + crypto.randomUUID(),
      name: E('jobNameInput').value.trim(),
      shift: Number(E('jobShiftInput').value),
      half: Number(E('jobHalfInput').value),
      hour: Number(E('jobHourInput').value),
    };
    if (role.name.length < 2) {
      E('jobRoleError').textContent = 'Название должно содержать хотя бы два символа.';
      return;
    }
    const others = point.jobRoles.filter(item => item.id !== role.id);
    if (others.some(item => item.name.toLocaleLowerCase('ru') === role.name.toLocaleLowerCase('ru'))) {
      E('jobRoleError').textContent = 'Должность с таким названием уже существует.';
      return;
    }
    const roles = jobDraft.roleId ? point.jobRoles.map(item => item.id === role.id ? role : item) : [...others, role];
    jobSaving = true;
    E('jobRoleSave').disabled = true;
    E('jobRoleCancel').disabled = true;
    try {
      if (await saveJobs(point, roles)) jobDialog.close();
      else if (jobDialog.open) E('jobRoleError').textContent = E('status').textContent || 'Не удалось сохранить должность.';
    } finally {
      jobSaving = false;
      E('jobRoleSave').disabled = false;
      E('jobRoleCancel').disabled = false;
    }
  });

  jobDialog.addEventListener('close', () => { jobDraft = null; });
  jobDialog.addEventListener('cancel', event => { if (jobSaving) event.preventDefault(); });
  E('jobRoleCancel').addEventListener('click', () => { if (!jobSaving) jobDialog.close(); });
  E('editJobRoles').addEventListener('click', async event => {
    const button = event.target.closest('[data-job-edit], [data-job-delete]');
    const point = getPoint();
    if (!button || !point || isSaving()) return;
    const role = point.jobRoles.find(item => item.id === (button.dataset.jobEdit ?? button.dataset.jobDelete));
    if (!role) return;
    if (button.dataset.jobEdit) {
      addJobRoleRow(role);
      return;
    }
    const snapshot = { pointId: point.id, version: point.version };
    if (!await appConfirm('Удалить должность «' + role.name + '»?')) return;
    if (!currentDraft(getPoint(), snapshot)) {
      appNotice('Данные точки изменились. Повторите действие.');
      return;
    }
    if (!isSaving() && !await saveJobs(point, point.jobRoles.filter(item => item.id !== role.id))) {
      appNotice(E('status').textContent || 'Не удалось удалить должность.');
    }
  });

  function collectEmployeeRoles(point, roles){
    const roleIds = new Set(roles.map(role => role.id));
    return Object.fromEntries(Object.entries(point.employeeRoles ?? {})
      .filter(([name, roleId]) => point.employees.includes(name) && roleIds.has(roleId)));
  }

  function savePointSettings() {
    const point = getPoint();
    if (editVersion !== point.version) {
      E('status').textContent = 'Данные точки изменились. Откройте раздел заново.';
      return;
    }
    try {
      const roles = point.jobRoles;
      const mapping = collectEmployeeRoles(point, roles);
      mutate('settings', {
        name: E('editName').value,
        config: pointConfig('editPositions', 'editWorkHours'),
        jobRoles: roles,
        employeeRoles: mapping,
      });
    } catch (error) {
      E('status').textContent = error.message;
    }
  }

  return {
    addJobRoleRow, createPointPayload, initializePointForm, loadPointSettings,
    renderJobRoles, savePointSettings,
  };
}
