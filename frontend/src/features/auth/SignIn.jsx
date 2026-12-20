import React from 'react';
import { PasswordInput } from '../../shared/PasswordInput.jsx';

export function SignIn({ actions }) {
  return <>
    <h2 className="formtitle signin-heading">Вход</h2>
    <div id="authTabs" className="auth-tabs" role="group" aria-label="Способ входа">
      <button type="button" id="staffSignInTab" aria-pressed="true" className="is-active" onClick={() => actions.mode('staff')}>Сотрудник</button>
      <button type="button" id="ownerSignInTab" aria-pressed="false" onClick={() => actions.mode('owner')}>Владелец</button>
    </div>
    <div className="grid-form">
      <div className="formfield wide hide" id="emailLoginWrap">
        <label htmlFor="emailLogin">Электронная почта</label>
        <input id="emailLogin" type="email" autoComplete="username" inputMode="email" autoCapitalize="none" spellCheck={false} disabled />
      </div>
      <div className="formfield wide" id="memberLoginWrap">
        <label htmlFor="memberLoginName">Логин</label>
        <input id="memberLoginName" autoComplete="username" autoCapitalize="none" spellCheck={false} />
      </div>
      <div className="formfield wide">
        <label htmlFor="pass">Пароль</label>
        <PasswordInput id="pass" autoComplete="current-password" />
      </div>
    </div>
    <button id="signinSubmitBtn" type="button" className="primary auth-submit" onClick={() => actions.login()}>Войти в график →</button>
    <div id="ownerSignInLinks" className="signin-links hide">
      <button id="forgotPasswordBtn" className="text-link" type="button" onClick={() => actions.emailReset()}>Забыли пароль?</button>
      <button className="text-link" type="button" onClick={() => actions.mode('signup')}>Создать аккаунт владельца</button>
    </div>
    <p id="staffLoginHint" className="formnote signin-hint">Данные для входа выдаёт владелец.</p>
  </>;
}
