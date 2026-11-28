import React from 'react';

export function SignIn({ actions }) {
  return <>
    <div className="formfield wide" id="emailLoginWrap">
      <label htmlFor="emailLogin">Электронная почта владельца</label>
      <input id="emailLogin" type="email" autoComplete="username" inputMode="email" autoCapitalize="none" spellCheck={false} />
    </div>
    <h2 className="formtitle">С возвращением!</h2>
    <p className="formnote">Войдите, чтобы управлять сменами и выплатами.</p>
    <div className="grid-form">
      <div className="formfield wide" id="staffCodeWrap">
        <label htmlFor="signinCode">ID точки</label>
        <input id="signinCode" placeholder="pg-000001" autoCapitalize="none" autoComplete="off" disabled />
      </div>
      <div className="formfield wide hide" id="memberLoginWrap">
        <label htmlFor="memberLoginName">Личный логин сотрудника</label>
        <input id="memberLoginName" autoComplete="username" autoCapitalize="none" spellCheck={false} placeholder="Например, u7a3b" />
        <p className="formnote">Логин выдаёт владелец. Это не email и не имя сотрудника в графике.</p>
      </div>
      <div className="formfield wide">
        <label htmlFor="role">Роль</label>
        <select id="role" defaultValue="owner"><option value="owner">Владелец</option><option value="staff">Сотрудник / Администратор</option></select>
      </div>
      <div className="formfield wide">
        <label htmlFor="pass">Пароль</label>
        <div className="pass-wrap">
          <input id="pass" type="password" autoComplete="current-password" />
          <button type="button" aria-label="Показать пароль" onClick={event => actions.togglePassword('pass', event.currentTarget)}>◉</button>
        </div>
      </div>
    </div>
    <p id="ownerLoginHint" className="formnote">Используйте пароль, который вы задали при регистрации <b>email-аккаунта</b>, а не пароль точки. Если Safari подставил другой пароль, выберите нужную запись в «Паролях».</p>
    <button id="signinSubmitBtn" type="button" className="primary buttonwide" onClick={() => actions.login()}>Войти в график →</button>
    <button id="forgotPasswordBtn" className="text-link" type="button" onClick={() => actions.emailReset()}>Забыли пароль владельца?</button>
    <p id="staffLoginHint" className="formnote hide">Код точки, личный логин и пароль выдаёт владелец. Права определяются вашим аккаунтом.</p>
  </>;
}
