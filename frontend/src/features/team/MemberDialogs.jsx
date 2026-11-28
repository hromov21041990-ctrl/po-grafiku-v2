import React from "react";

export function FirstPasswordDialog({ actions }) {
  return (
    <div id="firstPasswordOverlay" className="hide" role="presentation">
      <section className="pw-dialog" role="dialog" aria-modal="true" aria-labelledby="firstPasswordTitle">
        <h2 id="firstPasswordTitle">Создайте личный пароль</h2>
        <p>Вы вошли с временным паролем для сотрудника <strong id="firstPasswordEmployee" />. Сначала установите новый пароль. После этого откроется график.</p>
        <label htmlFor="firstPasswordNew">Новый пароль (от 10 символов)</label>
        <input id="firstPasswordNew" type="password" minLength="10" maxLength="128" autoComplete="new-password" placeholder="Придумайте новый пароль" />
        <label htmlFor="firstPasswordRepeat">Повторите пароль</label>
        <input id="firstPasswordRepeat" type="password" minLength="10" maxLength="128" autoComplete="new-password" placeholder="Повторите новый пароль" />
        <p id="firstPasswordError" className="pw-error" role="alert" />
        <div className="pw-actions">
          <button className="primary" type="button" id="firstPasswordSave" onClick={() => actions.saveFirstPassword()}>Сохранить и войти</button>
          <button type="button" onClick={() => actions.logout()}>Выйти</button>
        </div>
      </section>
    </div>
  );
}

export function MemberCredentialsDialog({ actions }) {
  return (
    <div id="memberCredentialsOverlay" className="member-credentials-overlay hide" role="presentation">
      <section className="member-credentials-dialog" role="dialog" aria-modal="true" aria-labelledby="memberCredentialsTitle" aria-describedby="memberCredentialsDescription">
        <span className="member-credentials-eyebrow">ДОСТУП СОТРУДНИКА СОЗДАН</span>
        <h2 id="memberCredentialsTitle">Логин и временный пароль</h2>
        <p id="memberCredentialsDescription">Данные для <strong id="memberCredentialsName" />. Передайте их сотруднику лично. При первом входе ему потребуется создать свой пароль.</p>
        <div className="member-credentials-fields">
          <div>
            <label htmlFor="memberCredentialPoint">1. Код точки</label>
            <div className="member-credential-line">
              <input id="memberCredentialPoint" readOnly autoComplete="off" spellCheck="false" aria-label="Код точки" />
              <button type="button" onClick={() => actions.copySingleMemberCredential('memberCredentialPoint')} aria-label="Скопировать код точки">Копировать</button>
            </div>
          </div>
          <div>
            <label htmlFor="memberCredentialLogin">2. Логин сотрудника</label>
            <div className="member-credential-line">
              <input id="memberCredentialLogin" readOnly autoComplete="off" spellCheck="false" aria-label="Логин сотрудника" />
              <button type="button" onClick={() => actions.copySingleMemberCredential('memberCredentialLogin')} aria-label="Скопировать логин">Копировать</button>
            </div>
            <small>Логин указан в настройках доступа. Входить нужно именно по нему.</small>
          </div>
          <div>
            <label htmlFor="memberCredentialPassword">3. Временный пароль</label>
            <div className="member-credential-line">
              <input id="memberCredentialPassword" readOnly type="text" autoComplete="off" autoCapitalize="none" spellCheck="false" aria-label="Временный пароль сотрудника" />
              <button type="button" onClick={() => actions.copySingleMemberCredential('memberCredentialPassword')} aria-label="Скопировать пароль">Копировать</button>
            </div>
            <small>Старый пароль больше не действует. При первом входе сотрудник обязан выбрать собственный пароль.</small>
          </div>
        </div>
        <p className="member-credentials-warning">Сохраните пароль сейчас: после закрытия окна он больше не отображается. Чтобы получить новый, придётся повторно нажать «Новый пароль».</p>
        <p id="memberCredentialCopyStatus" className="security-message" role="status" aria-live="polite" />
        <div id="memberManualCopy" className="hide">
          <label htmlFor="memberManualCopyText">Данные для ручного копирования</label>
          <textarea id="memberManualCopyText" readOnly rows="6" autoComplete="off" spellCheck="false" aria-label="Данные для ручного копирования" />
          <p className="formnote">Выделите текст и выберите «Копировать» в меню устройства.</p>
        </div>
        <div className="member-credentials-actions">
          <button className="primary" type="button" id="copyAllMemberCredentials" onClick={() => actions.copyMemberCredentials()}>Скопировать все данные</button>
          <button type="button" onClick={() => actions.closeMemberCredentials()}>Закрыть</button>
        </div>
      </section>
    </div>
  );
}
