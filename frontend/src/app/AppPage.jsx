import React from "react";
import { AuthScreen } from "../features/auth/AuthScreen.jsx";
import { PointPicker } from "../features/points/PointPicker.jsx";
import { Dashboard } from "../features/schedule/Dashboard.jsx";
import { SupportDialog } from "../features/support/SupportDialog.jsx";
import { PointMembershipDialog } from "../features/team/PointMemberships.jsx";

export function AppPage({ actions, showServiceLink }) {
  return (
    <>
      <div className="page">
        <header className="topbar" aria-label="По графику">
          <div className="brand">
            <span className="brand-symbol" aria-hidden="true">
              <svg viewBox="0 0 52 52" width="42" height="42" fill="none" xmlns="http://www.w3.org/2000/svg">
                <rect x="7" y="9" width="34" height="34" rx="8" fill="#0F2D3D" />
                <rect x="7" y="16" width="34" height="7" fill="#22C998" />
                <path d="M16 7v7M33 7v7" stroke="#22C998" strokeWidth="5" strokeLinecap="round" />
                <rect x="14" y="27" width="6" height="6" rx="1.5" fill="#22C998" />
                <rect x="25" y="27" width="6" height="6" rx="1.5" fill="#22C998" />
                <rect x="14" y="36" width="6" height="5" rx="1.5" fill="#22C998" />
                <circle cx="36" cy="37" r="12" fill="#22C998" stroke="white" strokeWidth="2" />
                <path d="m30.5 37 4 4 7-8" stroke="white" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            <div>
              <div className="brandname">По графику</div>
              <span className="brandhint">Смены и выплаты без лишних хлопот</span>
            </div>
          </div>
          <div className="header-tools">
            {showServiceLink && <a id="serviceAdminLink" className="help-top-link hide" href="/admin.html" style={{ textDecoration: "none" }}>▥ Панель сервиса</a>}
            <a id="installAppHeader" className="header-install hide" href="/install.html" target="_blank" rel="noopener" aria-label="Установить приложение" aria-description="Открывается в новой вкладке" title="Установить приложение">
              <span className="header-install-icon" aria-hidden="true">↓</span>
              <span className="header-install-label">Установить<span className="header-install-detail"> приложение</span></span>
            </a>
            <button type="button" className="help-top-link help-access-link" id="helpHeader" aria-label="Вход и доступ" onClick={() => actions.openHelp('guide')}><span aria-hidden="true">❔ </span><span id="helpHeaderLabel">Вход и доступ</span></button>
            <button type="button" id="accountLogoutBtn" className="header-logout hide" aria-label="Выйти из аккаунта" onClick={() => actions.accountLogout()}>
              Выйти<span className="header-logout-detail"> из аккаунта</span>
            </button>
          </div>
        </header>
        <AuthScreen actions={actions} />
        <PointPicker />
        <Dashboard actions={actions} />
      </div>
      <button type="button" className="help-fab hide" id="helpFab" onClick={() => actions.openHelp('guide')}><span aria-hidden="true">❔</span> <span>Помощь</span></button>
      <SupportDialog actions={actions} />
      <div id="previewConfirmation" className="member-credentials-overlay hide">
        <section className="member-credentials-dialog" role="dialog" aria-modal="true" aria-labelledby="previewConfirmationTitle">
          <h2 id="previewConfirmationTitle">Подтвердите действие</h2>
          <p id="previewConfirmationText" />
          <div className="member-credentials-actions">
            <button className="primary" type="button" onClick={() => actions.settleConfirmation(true)}>Продолжить</button>
            <button id="previewConfirmationCancel" type="button" onClick={() => actions.settleConfirmation(false)}>Отмена</button>
          </div>
        </section>
      </div>
      <div id="previewNotice" hidden role="status" style={{ position: "fixed", bottom: "20px", left: "16px", right: "16px", zIndex: "350", padding: "16px", borderRadius: "12px", background: "#0F2D3D", color: "white", pointerEvents: "none" }} />
      <PointMembershipDialog actions={actions} />
      <div id="updateNotice" hidden role="status">
        <span>Доступна новая версия «По графику».</span>
        <button type="button" onClick={() => actions.updateAppNow()}>Обновить</button>
      </div>
    </>
  );
}
