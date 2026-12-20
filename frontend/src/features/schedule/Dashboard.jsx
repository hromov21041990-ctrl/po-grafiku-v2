import React from "react";
import { PayrollPanel } from "../payroll/PayrollPanel.jsx";
import { PointSettingsPanel } from "../points/PointSettingsPanel.jsx";
import { OwnerMenu } from "../points/OwnerMenu.jsx";
import { PointSetup } from "../points/PointSetup.jsx";
import { MemberAccessPanel } from "../team/MemberAccessPanel.jsx";

export function Dashboard({ actions }) {
  return (
    <main id="app" className="dashboard hide">
      <div className="dashboard-shell">
        <OwnerMenu actions={actions} />
        <aside id="staffMenu" className="desktop-sidebar hide" aria-label="Разделы приложения">
          <div className="side-heading">РАБОЧЕЕ ПРОСТРАНСТВО</div>
          <div id="sidebarCompany" className="side-point" />
          <nav className="side-nav" aria-label="Навигация">
            <button className="nav-current" onClick={() => actions.mobileJump('calendarSection')}>График</button>
            <button onClick={() => actions.mobileJump('myPaySection')}>Мои начисления</button>
            <button onClick={() => actions.openHelp('guide')}>Помощь и поддержка</button>
            <button onClick={() => actions.loadPoints()}>Сменить точку</button>
          </nav>
        </aside>
        <div className="dashboard-content">
          <PointSetup actions={actions} />
          <MemberAccessPanel actions={actions} />
          <div className="hero" id="pointHeader">
            <h1 id="company" />
            <div className="hero-actions">
              <button id="backPoints" className="hide" onClick={() => actions.loadPoints()}>← Сменить точку</button>
              <div id="pointCodeInfo">
                <button type="button" id="copyPointCode" data-schedule-click="copyPointCode">
                  Код точки <code id="selectedCode" />
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <rect x="8" y="8" width="13" height="13" rx="2" /><path d="M16 5V3H3v13h2" />
                  </svg>
                </button>
                <span className="point-code-status" role="status" />
              </div>
            </div>
          </div>
          <p id="syncState" className="sync-error" role="status" hidden />
          <section className="card" id="calendarSection">
            <div className="card-header">
              <div>
                <h2>График смен</h2>
                <p>Выбирайте свободное место для назначения сотрудника</p>
              </div>
              <div className="week-nav">
                <button aria-label="Предыдущая неделя" onClick={() => actions.moveWeek(-1)}>←</button>
                <label className="week-range-picker">
                  <input id="week" type="date" aria-label="Выбрать неделю" aria-describedby="weekRange"
                    onKeyDown={event => {
                      if (/^([0-9]|Arrow(Left|Right|Up|Down)|Backspace|Delete)$/.test(event.key)) {
                        event.currentTarget.dataset.editing = "true";
                      }
                    }}
                    onBlur={event => { delete event.currentTarget.dataset.editing; }}
                    onClick={event => {
                      delete event.currentTarget.dataset.editing;
                      try { event.currentTarget.showPicker?.(); } catch { /* The native input remains available. */ }
                    }} />
                  <span id="weekRange" />
                </label>
                <button aria-label="Следующая неделя" onClick={() => actions.moveWeek(1)}>→</button>
                <button onClick={() => actions.currentWeek()}>Сегодня</button>
              </div>
            </div>
            <div id="calendar" className="calendar" aria-label="Календарь смен" />
            <div id="mobileDays" className="mobile-days" aria-label="Смены по дням" />
            <div className="table-hint">
              <span><i className="legenddot" />Свободно</span>
              <span><i className="legenddot busy-dot" />Назначено</span>
              <span><i className="legenddot off-dot" />Выходной</span>
            </div>
          </section>
          <div id="assignmentOverlay" className="assignment-overlay hide" onClick={event => { if (event.target === event.currentTarget) actions.closeAssignment(); }}>
            <section id="assignment" className="card work-card assignment-dialog" role="dialog" aria-modal="true" aria-labelledby="assignmentTitle" aria-describedby="assignmentContext" tabIndex="-1">
              <div className="card-header">
                <div>
                  <h2 id="assignmentTitle">Назначить сотрудника</h2>
                  <p id="assignmentContext" className="assignment-context" />
                </div>
              </div>
              <div className="grid-form">
                <div className="formfield">
                  <label htmlFor="employee">Сотрудник</label>
                  <select id="employee" />
                </div>
                <div className="formfield">
                  <label htmlFor="kind">Расчёт оплаты</label>
                  <select id="kind">
                    <option value="shift">Полная смена</option>
                    <option value="half">Полсмены</option>
                    <option value="hour">Почасовая ставка</option>
                  </select>
                </div>
                <div id="assignmentStartField" className="formfield hide">
                  <label htmlFor="start">Начало</label>
                  <input id="start" type="time" disabled />
                </div>
                <div id="assignmentEndField" className="formfield hide">
                  <label htmlFor="end">Окончание</label>
                  <input id="end" type="time" disabled />
                </div>
              </div>
              <p id="assignmentRatePreview" className="formnote" />
              <p id="assignmentError" className="error" role="alert" aria-live="assertive" />
              <div className="work-actions">
                <button id="assignmentSave" type="button" className="primary" onClick={() => actions.saveAssignment()}>Сохранить назначение</button>
                <button type="button" onClick={() => actions.closeAssignment()}>Отмена</button>
              </div>
            </section>
          </div>
          <PayrollPanel actions={actions} />

          <PointSettingsPanel actions={actions} />
          <p id="status" role="status" />
          <nav id="mobileNav" className="mobile-nav hide" aria-label="Разделы">
            <button onClick={() => actions.mobileJump('calendarSection')}><span className="nav-icon">▦</span>График</button>
            <button onClick={() => actions.mobileJump('myPaySection')}><span className="nav-icon">₽</span>Выплаты</button>
            <button onClick={() => actions.openHelp('guide')}><span className="nav-icon">?</span>Помощь</button>
          </nav>
          <footer className="foot">По графику · Смены и выплаты без лишних хлопот</footer>
        </div>
      </div>
    </main>
  );
}
