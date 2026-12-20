import { E } from '../../shared/dom.js';
import { esc } from '../../shared/format.js';
import { pointRoleLabel } from '../team/memberAccess.js';

export function renderOwnerPoints(points, selectedId) {
  const selector = E('pointSelect');
  selector.replaceChildren(...points.map(point => new Option(point.name, point.id)));
  selector.value = selectedId ?? '';
  const noPoints = points.length === 0;
  selector.disabled = noPoints;
  E('pointChoice').classList.toggle('hide', noPoints);
  E('pointSections').classList.toggle('hide', noPoints);
}

export function renderPoints(points) {
  const login = points.find(point => point.login)?.login;
  E('employeePointLogin').classList.toggle('hide', !login);
  E('employeePointLogin').textContent = login ? 'Личный логин ' + login : '';
  E('pointsList').innerHTML = points.map(point => {
    const name = esc(point.name);
    const code = esc(point.code);
    return `<article class="card cabinet-point">
      <h2>${name}</h2>
      <p class="muted">${pointRoleLabel(point.role)}</p>
      <p class="muted point-code">Код точки <code>${code}</code></p>
      <div class="cabinet-point-actions">
        <button type="button" class="primary" data-schedule-click="enterPoint" data-point="${esc(point.id)}" aria-label="Открыть точку ${name}">Открыть</button>
      </div>
    </article>`;
  }).join('');
  if (!points.length) {
    E('pointsList').innerHTML = '<div class="card cabinet-empty"><p>У вас пока нет доступных точек.</p></div>';
  }
}
