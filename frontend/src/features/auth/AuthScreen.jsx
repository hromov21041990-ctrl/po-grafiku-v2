import React from "react";
import { PasswordInput } from "../../shared/PasswordInput.jsx";
import { passwordHint } from "../../shared/password.js";
import { SignIn } from "./SignIn.jsx";

export function AuthScreen({ actions }) {
  return (
    <div id="auth" className="auth-layout">
      <div className="auth-story">
        <div className="kicker">По графику · Для владельцев бизнеса</div>
        <h1>Весь бизнес<br /><em>под контролем.</em></h1>
        <p className="muted">Смены и выплаты без лишних хлопот. Управляйте графиком, командой и начислениями в одном месте — без таблиц и путаницы.</p>
        <section id="guestInstall" className="mobile-install" aria-labelledby="mobileInstallTitle">
          <h2 id="mobileInstallTitle">«По графику» всегда под рукой</h2>
          <p>Установите приложение на телефон.</p>
          <div className="mobile-install-actions">
            <a className="mobile-install-button mobile-install-android" href="/install.html#android">Установить на Android</a>
            <a className="mobile-install-button mobile-install-iphone" href="/install.html#iphone">Установить на iPhone</a>
          </div>
          <a className="mobile-install-guide" href="/install.html">Инструкция по установке →</a>
        </section>
        <div className="benefits">
          <div className="benefit">
            <div className="benefit-icon">▦</div>
            <div>
              <b>Понятный график</b>
              <small>Видно, кто работает, а где свободные места</small>
            </div>
          </div>
          <div className="benefit">
            <div className="benefit-icon">₽</div>
            <div>
              <b>Ставки и выплаты</b>
              <small>Оплата за смену или отработанные часы</small>
            </div>
          </div>
          <div className="benefit">
            <div className="benefit-icon">⌂</div>
            <div>
              <b>Несколько точек</b>
              <small>У каждой компании собственные данные и настройки</small>
            </div>
          </div>
        </div>
      </div>
      <section className="card auth-card" aria-label="Вход и регистрация">
        <div id="signin"><SignIn actions={actions} /></div>
        <div id="emailSignup" className="hide">
          <h2>Аккаунт владельца</h2>
          <p className="formnote">Одна почта для всех ваших точек.</p>
          <label htmlFor="ownerEmail">Электронная почта</label>
          <input id="ownerEmail" type="email" autoComplete="email" inputMode="email" autoCapitalize="none" spellCheck="false" />
          <label htmlFor="accountPassword">Пароль аккаунта</label>
          <PasswordInput id="accountPassword" autoComplete="new-password" aria-describedby="accountPasswordHint emailStatus" />
          <p id="accountPasswordHint" className="formnote password-hint">{passwordHint}</p>
          <button type="button" id="signupEmailBtn" className="primary auth-submit signup-button" aria-busy="false" onClick={() => actions.signupEmail()}>
            <span className="signup-spinner" aria-hidden="true" />
            Зарегистрировать владельца
          </button>
          <p id="emailStatus" className="formnote" role="status" />
          <button className="text-link" type="button" onClick={() => actions.mode('owner')}>← Назад ко входу</button>
        </div>
        <section id="signupConfirmation" className="hide" aria-labelledby="signupConfirmationTitle">
          <h2 id="signupConfirmationTitle" tabIndex={-1}>Подтвердите почту</h2>
          <p>Откройте письмо со ссылкой подтверждения для <strong id="signupConfirmationEmail" />.</p>
          <p className="formnote">Если письма нет, проверьте папку «Спам». Если почта уже подтверждена, можно сразу войти.</p>
          <button type="button" className="primary auth-submit" onClick={() => actions.signInAfterSignup()}>← Назад</button>
        </section>
        <div id="recoveryForm" className="hide">
          <h2>Восстановление доступа</h2>
          <p className="formnote">Введите код точки, резервный код владельца и новый пароль. Резервный код выдаётся при регистрации или в настройках.</p>
          <div className="grid-form">
            <div className="formfield wide">
              <label htmlFor="recoverCompany">Код точки</label>
              <input id="recoverCompany" autoComplete="off" />
            </div>
            <div className="formfield wide">
              <label htmlFor="recoverCode">Резервный код</label>
              <input id="recoverCode" autoComplete="off" />
            </div>
            <div className="formfield wide">
              <label htmlFor="recoverPassword">Новый пароль владельца</label>
              <PasswordInput id="recoverPassword" autoComplete="new-password" aria-describedby="recoverPasswordHint error" />
              <p id="recoverPasswordHint" className="formnote password-hint">{passwordHint}</p>
            </div>
          </div>
          <button className="primary auth-submit" onClick={() => actions.recoverPassword()}>Установить новый пароль</button>
          <button className="text-link" onClick={() => actions.showRecovery(false)}>Назад ко входу</button>
        </div>
        <div id="recoveryResult" className="recovery-panel hide" />
        <div id="emailPasswordReset" className="hide">
          <h2>Создать новый пароль</h2>
          <p className="formnote">Ссылка восстановления подтверждена. Придумайте новый пароль для входа по email.</p>
          <label htmlFor="emailNewPassword">Новый пароль</label>
          <PasswordInput id="emailNewPassword" autoComplete="new-password" aria-describedby="emailPasswordHint emailPasswordStatus" />
          <p id="emailPasswordHint" className="formnote password-hint">{passwordHint}</p>
          <label htmlFor="emailNewPasswordConfirm" style={{ marginTop: "12px" }}>Повторите новый пароль</label>
          <PasswordInput id="emailNewPasswordConfirm" autoComplete="new-password" aria-describedby="emailPasswordStatus" />
          <button className="primary auth-submit" onClick={() => actions.applyEmailPassword()}>Сохранить новый пароль</button>
          <p id="emailPasswordStatus" className="formnote" role="status" />
        </div>
        <p id="error" className="error" role="alert" />
      </section>
    </div>
  );
}
