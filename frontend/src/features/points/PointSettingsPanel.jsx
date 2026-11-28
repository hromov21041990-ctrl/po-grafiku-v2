import React from "react";
import { MemberAccessPanel } from "../team/MemberAccessPanel.jsx";

export function PointSettingsPanel({ actions }) {
  return (
    <section id="owner" className="card settings-card hide">
      <div className="card-header">
        <div>
          <h2>Настройки точки</h2>
          <p>Изменить рабочие дни, команду и ставки оплаты</p>
        </div>
        <button onClick={() => actions.toggleSettings()}>Закрыть ×</button>
      </div>
      <div className="grid-form">
        <div className="formfield">
          <label htmlFor="editName">Название точки</label>
          <input id="editName" />
        </div>
        <div className="formfield">
          <label htmlFor="editPositions">Мест в смене</label>
          <input id="editPositions" type="number" min="1" max="10" />
        </div>
        <div className="formfield">
          <label htmlFor="editOpens">Начало работы</label>
          <input id="editOpens" type="time" />
        </div>
        <div className="formfield">
          <label htmlFor="editCloses">Окончание работы</label>
          <input id="editCloses" type="time" />
        </div>
        <div className="formfield">
          <label htmlFor="payMode">Период расчёта зарплаты</label>
          <select id="payMode">
            <option value="weekly">Еженедельно</option>
            <option value="monthly">Ежемесячно — аванс и зарплата</option>
          </select>
        </div>
        <div className="formfield wide">
          <label>Рабочие дни</label>
          <div id="editDays" className="day-checks" />
        </div>
        <div className="formfield wide">
          <label htmlFor="editNames">Сотрудники (каждое имя с новой строки)</label>
          <textarea id="editNames" rows="4" onInput={() => actions.renderEmployeeRoleMapping()} />
        </div>
        <div className="formfield wide">
          <div className="job-head">
            <label htmlFor="editJobRoles">Должности и ставки</label>
            <button type="button" onClick={() => actions.addJobRoleRow()}>+ Добавить должность</button>
          </div>
          <p className="formnote">Должности не заданы заранее. Укажите название, ставки за смену, полсмены и час. Можно назначить каждому сотруднику должность по умолчанию.</p>
          <div id="editJobRoles" className="job-rows" />
        </div>
        <div className="formfield wide">
          <label>Должность сотрудника по умолчанию</label>
          <div id="editEmployeeRoles" className="job-mapping" />
          <p className="formnote">При назначении смены владелец может выбрать другую должность. Ставка берётся из выбранной должности и сохраняется в смене.</p>
        </div>
      </div>
      <div className="work-actions">
        <button className="primary" onClick={() => actions.savePointSettings()}>Сохранить настройки</button>
        <button onClick={() => actions.toggleSettings()}>Отмена</button>
      </div>
      <MemberAccessPanel />
      <div className="security-box">
        <h3>Безопасность и доступ</h3>
        <p className="formnote">Пароль владельца email-аккаунта восстанавливается по почте. Здесь можно обновить резервный код точки.</p>
        <div className="grid-form">
          <div className="formfield">
            <label htmlFor="newOwnerPassword">Новый пароль email-аккаунта</label>
            <div className="pass-wrap">
              <input id="newOwnerPassword" type="password" autoComplete="new-password" placeholder="Не менее 10 символов" />
              <button type="button" aria-label="Показать пароль" onClick={event => actions.togglePassword('newOwnerPassword',event.currentTarget)}>◉</button>
            </div>
          </div>
          <p className="formnote">Пароль каждого сотрудника переиздаётся отдельно в разделе выше.</p>
        </div>
        <div className="work-actions">
          <button onClick={() => actions.changePasswords()}>Изменить пароль аккаунта</button>
          <button onClick={() => actions.rotateRecovery()}>Создать новый резервный код</button>
        </div>
        <p id="securityStatus" className="security-message" role="status" />
        <div id="ownerRecoveryResult" className="recovery-panel hide" />
      </div>
    </section>
  );
}
