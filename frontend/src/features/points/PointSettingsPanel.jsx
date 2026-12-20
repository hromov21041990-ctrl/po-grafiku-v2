import React from "react";
import { PasswordInput } from "../../shared/PasswordInput.jsx";
import { passwordHint } from "../../shared/password.js";
import { WorkHoursFields } from "./WorkHoursFields.jsx";

export function PointSettingsPanel({ actions }) {
  return (
    <section id="owner" className="card settings-card hide">
      <div className="card-header">
        <h2 id="settingsTitle">Настройки точки</h2>
      </div>
      <div className="point-schedule-fields" id="generalSettings">
        <div className="formfield">
          <label htmlFor="editName">Название точки</label>
          <input id="editName" />
        </div>
        <div className="formfield point-positions">
          <label htmlFor="editPositions">Мест в смене</label>
          <input id="editPositions" type="number" min="1" max="10" />
        </div>
        <WorkHoursFields id="editWorkHours" />
      </div>
      <div id="jobSettings">
        <div className="job-head">
          <button type="button" onClick={() => actions.addJobRoleRow()}>+ Добавить должность</button>
        </div>
        <div className="job-table-frame" role="region" aria-label="Таблица должностей и ставок" tabIndex={0}>
          <table className="job-table">
            <thead>
            <tr><th scope="col">Должность</th><th scope="col">Смена, ₽</th><th scope="col">Полсмены, ₽</th><th scope="col">Час, ₽</th><th scope="col">Действия</th></tr>
            </thead>
            <tbody id="editJobRoles" />
          </table>
        </div>
      </div>
      <dialog id="jobRoleDialog" className="member-credentials-dialog point-membership-dialog" aria-labelledby="jobRoleTitle">
        <form id="jobRoleForm">
          <h2 id="jobRoleTitle">Должность</h2>
          <div className="point-membership-fields">
            <div className="formfield">
              <label htmlFor="jobNameInput">Название должности</label>
              <input id="jobNameInput" minLength={2} maxLength={80} required />
            </div>
            <div className="formfield">
              <label htmlFor="jobShiftInput">Смена, ₽</label>
              <input id="jobShiftInput" type="number" min="1" max="1000000" step="0.01" required />
            </div>
            <div className="formfield">
              <label htmlFor="jobHalfInput">Полсмены, ₽</label>
              <input id="jobHalfInput" type="number" min="1" max="1000000" step="0.01" required />
            </div>
            <div className="formfield">
              <label htmlFor="jobHourInput">Час, ₽</label>
              <input id="jobHourInput" type="number" min="1" max="1000000" step="0.01" required />
            </div>
          </div>
          <p id="jobRoleError" className="error cabinet-status" role="alert" />
          <div className="member-credentials-actions">
            <button type="submit" className="primary" id="jobRoleSave">Сохранить</button>
            <button type="button" id="jobRoleCancel">Отмена</button>
          </div>
        </form>
      </dialog>
      <div className="work-actions" id="pointSettingsActions">
        <button className="primary" onClick={() => actions.savePointSettings()}>Сохранить</button>
        <button onClick={() => actions.showCabinetSection("schedule")}>Отмена</button>
      </div>
      <div className="security-box" id="securitySettings">
        <h3>Безопасность и доступ</h3>
        <p className="formnote">Пароль владельца email-аккаунта восстанавливается по почте. Здесь можно обновить резервный код точки.</p>
        <div className="grid-form">
          <div className="formfield">
            <label htmlFor="newOwnerPassword">Новый пароль email-аккаунта</label>
            <PasswordInput id="newOwnerPassword" autoComplete="new-password" aria-describedby="ownerPasswordHint securityStatus" />
            <p id="ownerPasswordHint" className="formnote password-hint">{passwordHint}</p>
          </div>
          <p className="formnote">Пароли сотрудников можно обновить в разделе «Сотрудники» кабинета владельца.</p>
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
