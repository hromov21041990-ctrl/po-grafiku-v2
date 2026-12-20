import React from "react";
import { PasswordInput } from "../../shared/PasswordInput.jsx";
import { passwordHint } from "../../shared/password.js";

export function PointMembershipDialog({ actions }) {
  return (
    <dialog id="pointMembershipDialog" className="member-credentials-dialog point-membership-dialog" aria-labelledby="pointMembershipTitle">
      <form onSubmit={event => actions.savePointMemberships(event)}>
        <h2 id="pointMembershipTitle">Доступ к точкам</h2>
        <p id="pointMembershipEmployee" className="muted hide" />
        <div className="point-membership-fields hide" id="pointMembershipFields">
          <div className="formfield">
            <label htmlFor="pointMembershipName">ФИО сотрудника</label>
            <input id="pointMembershipName" autoComplete="off" maxLength="80" required />
          </div>
          <div className="formfield">
            <label htmlFor="pointMembershipLogin">Логин</label>
            <input id="pointMembershipLogin" autoComplete="off" autoCapitalize="none" spellCheck={false} minLength="3" maxLength="40" required />
          </div>
          <div className="formfield" id="pointMembershipPasswordField">
            <label htmlFor="pointMembershipPassword" id="pointMembershipPasswordLabel">Пароль для входа</label>
            <PasswordInput id="pointMembershipPassword" autoComplete="new-password" maxLength={128}
              aria-describedby="pointMemberPasswordHint pointMembershipStatus" />
            <p id="pointMemberPasswordHint" className="formnote password-hint">{passwordHint}</p>
          </div>
          <button type="button" id="generateEmployeeCredentials">Сгенерировать логин и пароль</button>
        </div>
        <p id="employeeResetPrompt" className="formnote hide">
          Старый пароль перестанет действовать. Текущие сеансы сотрудника завершатся, а новый пароль появится после подтверждения.
        </p>
        <label id="employeeResetConfirmation" className="employee-reset-confirmation hide">
          <input type="checkbox" id="employeeResetConfirmed" />
          Подтверждаю сброс пароля
        </label>
        <p id="employeeBlockPrompt" className="formnote hide" />
        <section id="employeeSignInPreview" className="hide">
          <label htmlFor="employeeSignInText">Сообщение для сотрудника</label>
          <textarea id="employeeSignInText" readOnly autoComplete="off" spellCheck={false} />
          <p id="employeeIssuedHint" className="formnote password-hint hide">
            Пароль действует до следующей смены. Скопируйте сообщение перед закрытием. При новом сбросе будет выдан другой пароль.
          </p>
        </section>
        <p id="pointMembershipHint" className="formnote hide" />
        <div id="pointMembershipRows" className="point-membership-list" />
        <p id="pointMembershipStatus" role="status" />
        <div className="member-credentials-actions">
          <button type="submit" className="primary" id="pointMembershipSave">Сохранить</button>
          <button type="button" id="closePointMembershipDialog" onClick={() => actions.closePointMemberships()}>Закрыть</button>
        </div>
      </form>
    </dialog>
  );
}
