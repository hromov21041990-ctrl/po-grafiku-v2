import { E } from '../../shared/dom.js';
import { esc } from '../../shared/format.js';
import { requestTeam } from './pointMemberships.js';

export function pointRoleLabel(role) {
  return role === 'point_admin' ? 'Администратор точки' : 'Сотрудник';
}

const employeeActions = [
  ['details', 'Изменить данные', 'm4 16 12-12a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Zm10-10 3 3'],
  ['access', 'Привязать к точкам', 'M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z'],
  ['reset', 'Сбросить пароль', 'M16 3a5 5 0 0 0-5 6L3 17v4h4v-3h3v-3h3l2-2a5 5 0 1 0 1-10Zm1 5h.01'],
  ['block', 'Заблокировать', 'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3'],
];

function renderActions(employee, name) {
  return employeeActions.map(([action, title, icon]) => {
    const unlock = action === 'block' && employee.blocked;
    const label = unlock ? 'Разблокировать' : title;
    const iconPath = unlock ? 'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0M12 14v3' : icon;
    const reason = action !== 'access' && !employee.canChangeCredentials ? 'Доступно владельцу, который создал аккаунт' : '';
    return `<button type="button" class="employee-action employee-text-action" data-account="${esc(employee.accountId)}" data-employee="${name}"
      data-blocked="${Boolean(employee.blocked)}"
      data-schedule-click="openPointMemberships" data-member-action="${action}"
      aria-label="${label} · ${name}" title="${reason || label}" ${reason ? 'aria-disabled="true"' : ''}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="${iconPath}" /></svg>
      ${label}
    </button>`;
  }).join('');
}

function renderEmployee(employee) {
  const points = employee.points.filter(point => point.active).map(point => {
    const job = point.jobName ? 'Должность: ' + esc(point.jobName) : 'Должность не указана';
    return `<li><strong>${esc(point.name)}</strong><span class="point-role">${pointRoleLabel(point.role)}</span><span class="point-job">${job}</span></li>`;
  }).join('');
  const name = esc(employee.name);
  const login = esc(employee.login);
  const access = points ? `<ul aria-label="Точки, роли и должности">${points}</ul>` : '<span class="muted">Без привязки к точке</span>';
  return `<tr>
    <th scope="row">${name}${employee.blocked ? '<small class="employee-blocked">Заблокирован</small>' : ''}</th>
    <td class="employee-login employee-login-column">${login}</td>
    <td>${access}</td>
    <td><div class="employee-actions" role="group" aria-label="Действия · ${name}">${renderActions(employee, name)}</div></td>
  </tr>`;
}

export function createMemberAccess(isVisible) {
  const rows = E('memberAccessRows');
  const status = E('memberAccessStatus');
  const retry = E('retryEmployees');
  let latestRequest = 0;

  function resetMemberAccess() {
    latestRequest++;
    rows.replaceChildren();
    retry.classList.add('hide');
    status.classList.remove('error');
    status.textContent = '';
  }

  async function renderMemberAccess(message) {
    resetMemberAccess();
    if (!isVisible()) return;
    const request = latestRequest;
    status.textContent = message || 'Загружаем сотрудников…';
    try {
      const { employees } = await requestTeam('list');
      if (request !== latestRequest || !isVisible()) return;
      rows.innerHTML = employees.map(renderEmployee).join('');
      status.textContent = message || '';
    } catch (error) {
      if (request !== latestRequest || !isVisible()) return;
      status.classList.add('error');
      status.textContent = error.message;
      retry.classList.remove('hide');
    }
  }

  return { renderMemberAccess, resetMemberAccess };
}
