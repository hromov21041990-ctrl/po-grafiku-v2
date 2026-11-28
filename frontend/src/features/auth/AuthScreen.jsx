import React from "react";
import { SignIn } from "./SignIn.jsx";

export function AuthScreen({ actions }) {
  return (
    <div id="auth" className="auth-layout">
      <div className="auth-story">
        <div className="kicker">По графику · Для владельцев бизнеса</div>
        <h1>Весь бизнес<br /><em>под контролем.</em></h1>
        <p className="muted">Смены и выплаты без лишних хлопот. Управляйте графиком, командой и начислениями в одном месте — без таблиц и путаницы.</p>
        <section className="mobile-install" aria-labelledby="mobileInstallTitle">
          <h2 id="mobileInstallTitle">«По графику» всегда под рукой</h2>
          <p>Установите приложение на телефон.</p>
          <p className="mobile-install-warning" id="androidInstallHint"><strong>Android · установка через Chrome.</strong> Откройте сайт в Chrome и добавьте его на главный экран. Если в меню доступен только пункт «Создать ярлык», выберите его. Ярлык откроет актуальную версию сайта.</p>
          <div className="mobile-install-actions">
            <a className="mobile-install-button mobile-install-android" href="install.html#android" aria-describedby="androidInstallHint">Установить на Android</a>
            <a className="mobile-install-button mobile-install-iphone" href="install.html#iphone">Установить на iPhone</a>
          </div>
          <p className="mobile-install-note">Android: Chrome. iPhone: веб-приложение через Safari.</p>
          <a className="mobile-install-guide" href="install.html">Инструкция по установке →</a>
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
        <div id="emailSignup" className="hide">
          <h2>Аккаунт владельца</h2>
          <p className="formnote">Одна почта для всех ваших точек.</p>
          <label htmlFor="ownerEmail">Электронная почта</label>
          <input id="ownerEmail" type="email" autoComplete="email" inputMode="email" autoCapitalize="none" spellCheck="false" />
          <label htmlFor="accountPassword">Пароль аккаунта (от 10 символов)</label>
          <div className="pass-wrap">
            <input id="accountPassword" type="password" autoComplete="new-password" />
            <button type="button" onClick={event => actions.togglePassword('accountPassword',event.currentTarget)}>◉</button>
          </div>
          <button className="primary buttonwide" onClick={() => actions.signupEmail()}>Зарегистрировать владельца</button>
          <p id="emailStatus" className="formnote" />
        </div>
        <div id="authTabs" className="auth-tabs">
          <button id="regTab" onClick={() => actions.mode(false)}>Регистрация</button>
          <button id="signinTab" className="is-active" onClick={() => actions.mode(true)}>Войти</button>
        </div>
        <div id="reg" className="hide">
          <h2 className="formtitle">Настройте свою точку</h2>
          <p className="formnote">Достаточно нескольких параметров, чтобы начать пользоваться графиком.</p>
          <div className="grid-form">
            <div className="formfield">
              <label htmlFor="name">Название компании или точки</label>
              <input id="name" placeholder="Например, Магазин на Ленина" autoComplete="organization" />
            </div>
            <div className="formfield wide">
              <p className="formnote" style={{ margin: "2px 0 0" }}><strong>ID точки создаётся автоматически.</strong> После регистрации он появится в «Моих точках» и будет использоваться сотрудниками для входа.</p>
            </div>
            <p className="formnote">Личные пароли сотрудников выдаются после создания точки в настройках доступа.</p>
          </div>
          <div className="formgroup">
            <h3>Команда и график</h3>
            <div className="grid-form">
              <div className="formfield">
                <label htmlFor="count">Сотрудников в команде</label>
                <input id="count" type="number" min="1" max="50" defaultValue="6" />
              </div>
              <div className="formfield">
                <label htmlFor="positions">Мест в смене</label>
                <input id="positions" type="number" min="1" max="10" defaultValue="2" />
              </div>
              <div className="formfield">
                <label htmlFor="opens">Начало работы</label>
                <input id="opens" type="time" defaultValue="10:00" />
              </div>
              <div className="formfield">
                <label htmlFor="closes">Окончание работы</label>
                <input id="closes" type="time" defaultValue="22:00" />
              </div>
              <div className="formfield wide">
                <label htmlFor="names">Сотрудники — каждое имя с новой строки</label>
                <textarea id="names" rows="4" onInput={() => actions.renderCreateEmployeeRoles()} />
              </div>
              <div className="formfield">
                <label htmlFor="createPayMode">Период расчёта зарплаты</label>
                <select id="createPayMode">
                  <option value="weekly">Еженедельно</option>
                  <option value="monthly">Ежемесячно (аванс + зарплата)</option>
                </select>
              </div>
              <div className="formfield wide">
                <label>Рабочие дни</label>
                <div id="days" className="day-checks" />
              </div>
            </div>
          </div>
          <div className="formgroup">
            <h3>Должности и оплата труда</h3>
            <p className="formnote">Укажите ставки для каждой должности: за смену, полсмены и час.</p>
            <div id="createJobRoles" className="job-rows" />
            <button type="button" onClick={() => actions.addCreateJobRole()}>+ Добавить должность</button>
            <div className="formfield wide" style={{ marginTop: "12px" }}>
              <label>Должность каждого сотрудника</label>
              <div id="createEmployeeRoles" className="job-mapping" />
            </div>
          </div>
          <button className="primary buttonwide" onClick={() => actions.register()}>Создать точку и открыть график →</button>
          <button type="button" className="text-link" onClick={() => actions.loadPoints()}>← Вернуться к моим точкам</button>
          <p className="formnote">После регистрации сохраните резервный код для восстановления доступа.</p>
        </div>
        <div id="signin"><SignIn actions={actions} /></div>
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
              <div className="pass-wrap">
                <input id="recoverPassword" type="password" autoComplete="new-password" />
                <button type="button" aria-label="Показать пароль" onClick={event => actions.togglePassword('recoverPassword',event.currentTarget)}>◉</button>
              </div>
            </div>
          </div>
          <button className="primary buttonwide" onClick={() => actions.recoverPassword()}>Установить новый пароль</button>
          <button className="text-link" onClick={() => actions.showRecovery(false)}>Назад ко входу</button>
        </div>
        <div id="recoveryResult" className="recovery-panel hide" />
        <div id="emailPasswordReset" className="hide">
          <h2>Создать новый пароль</h2>
          <p className="formnote">Ссылка восстановления подтверждена. Придумайте новый пароль для входа по email.</p>
          <label htmlFor="emailNewPassword">Новый пароль (от 10 символов)</label>
          <div className="pass-wrap">
            <input id="emailNewPassword" type="password" autoComplete="new-password" />
            <button type="button" onClick={event => actions.togglePassword('emailNewPassword',event.currentTarget)}>◉</button>
          </div>
          <label htmlFor="emailNewPasswordConfirm" style={{ marginTop: "12px" }}>Повторите новый пароль</label>
          <div className="pass-wrap">
            <input id="emailNewPasswordConfirm" type="password" autoComplete="new-password" />
            <button type="button" onClick={event => actions.togglePassword('emailNewPasswordConfirm',event.currentTarget)}>◉</button>
          </div>
          <button className="primary buttonwide" onClick={() => actions.applyEmailPassword()}>Сохранить новый пароль</button>
          <p id="emailPasswordStatus" className="formnote" role="status" />
        </div>
        <p id="error" className="error" role="alert" />
      </section>
    </div>
  );
}
