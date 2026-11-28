import React from "react";
import { PayrollPanel } from "../payroll/PayrollPanel.jsx";
import { PointSettingsPanel } from "../points/PointSettingsPanel.jsx";

export function Dashboard({ actions }) {
  return (
    <main id="app" className="dashboard hide">
      <div className="dashboard-shell">
        <aside className="desktop-sidebar" aria-label="Разделы приложения">
          <div className="side-heading">РАБОЧЕЕ ПРОСТРАНСТВО</div>
          <div id="sidebarCompany" className="side-point" />
          <nav className="side-nav" aria-label="Навигация">
            <button className="nav-current" onClick={() => actions.navTo('calendarSection')}>
              <span className="side-icon">▦</span>
              <span>График</span>
            </button>
            <button className="owner-only hide" onClick={() => actions.navTo('editNames')}>
              <span className="side-icon">♙</span>
              <span>Сотрудники</span>
            </button>
            <button className="owner-only hide" onClick={() => actions.navTo('paySection')}>
              <span className="side-icon">₽</span>
              <span>Начисления и выплаты</span>
            </button>
            <button className="owner-only hide" onClick={() => actions.navTo('owner')}>
              <span className="side-icon">⚙</span>
              <span>Настройки</span>
            </button>
            <button onClick={() => actions.openHelp('guide')}>
              <span className="side-icon">?</span>
              <span>Помощь и поддержка</span>
            </button>
            <button id="sidePoints" className="hide" onClick={() => actions.loadPoints()}>
              <span className="side-icon">⌂</span>
              <span>Мои точки</span>
            </button>
          </nav>
          <div className="sidebar-promo">
            <span className="promo-accent">✓</span>
            <strong>Меньше рутины — больше контроля</strong>
            <p>График, команда и выплаты всегда под рукой.</p>
          </div>
          <div className="side-bottom">По графику · Версия 2.0</div>
        </aside>
        <div className="dashboard-content">
          <div className="hero">
            <div>
              <p className="kicker">Рабочая панель · По графику</p>
              <h1 id="company" />
              <p id="summary" className="subtitle" />
              <div className="sync-bar">
                <span id="syncDot" className="sync-dot" aria-hidden="true" />
                <span id="syncState" role="status">Данные загружены</span>
                <button className="sync-button" id="syncNowBtn" onClick={() => actions.syncNow(true)} title="Получить изменения с других устройств">↻ Обновить</button>
              </div>
            </div>
            <div className="hero-actions">
              <button id="backPoints" className="hide" onClick={() => actions.loadPoints()}>← Мои точки</button>
              <button id="settingsBtn" className="hide" onClick={() => actions.toggleSettings()}>⚙ Настройки точки</button>
              <button className="ghost" onClick={() => actions.logout()}>Выйти ↗</button>
            </div>
          </div>
          <div id="metrics" className="metrics" aria-label="Сводка по выбранной неделе" />
          <section className="card" id="calendarSection">
            <div className="card-header">
              <div>
                <h2>График смен</h2>
                <p>Выбирайте свободное место для назначения сотрудника</p>
              </div>
              <div className="week-nav">
                <button aria-label="Предыдущая неделя" onClick={() => actions.moveWeek(-1)}>←</button>
                <label htmlFor="week">Неделя</label>
                <input id="week" type="date" />
                <button aria-label="Следующая неделя" onClick={() => actions.moveWeek(1)}>→</button>
                <button onClick={() => actions.currentWeek()}>Сегодня</button>
              </div>
            </div>
            <div id="period" className="week-range" />
            <div id="calendar" className="calendar" aria-label="Календарь смен" />
            <div id="mobileDays" className="mobile-days" aria-label="Смены по дням" />
            <div className="table-hint">
              <span><i className="legenddot" />Свободно</span>
              <span><i className="legenddot busy-dot" />Назначено</span>
              <span><i className="legenddot off-dot" />Выходной</span>
            </div>
            <p id="status" role="status" />
          </section>
          <aside className="dash-assist owner-only hide" aria-label="Быстрые действия">
            <div className="assist-header">
              <span className="kicker">УПРАВЛЕНИЕ ТОЧКОЙ</span>
              <h3>Всё под рукой</h3>
              <p>Основные действия владельца</p>
            </div>
            <button className="quick-action" onClick={() => actions.navTo('calendarSection')}>
              <span className="quick-icon">▦</span>
              <span>
                <strong>График смен</strong>
                <small>Назначить сотрудника</small>
              </span>
              <span className="quick-arrow">›</span>
            </button>
            <button className="quick-action" onClick={() => actions.navTo('editNames')}>
              <span className="quick-icon">♙</span>
              <span>
                <strong>Сотрудники</strong>
                <small>Изменить состав команды</small>
              </span>
              <span className="quick-arrow">›</span>
            </button>
            <button className="quick-action" onClick={() => actions.navTo('paySection')}>
              <span className="quick-icon">₽</span>
              <span>
                <strong>Выплаты</strong>
                <small>Отметить расчёты за неделю</small>
              </span>
              <span className="quick-arrow">›</span>
            </button>
            <button className="quick-action" onClick={() => actions.openHelp('contact')}>
              <span className="quick-icon">?</span>
              <span>
                <strong>Есть вопрос или ошибка?</strong>
                <small>Написать в поддержку</small>
              </span>
              <span className="quick-arrow">›</span>
            </button>
            <div className="quick-summary">
              <span>Начисления за неделю</span>
              <strong id="quickOwed">—</strong>
              <span id="quickSlots">Нет назначений</span>
            </div>
          </aside>
          <div id="assignmentOverlay" className="assignment-overlay hide" onClick={event => { if (event.target === event.currentTarget) actions.closeAssignment(); }}>
            <section id="assignment" className="card work-card assignment-dialog" role="dialog" aria-modal="true" aria-labelledby="assignmentTitle" tabIndex="-1">
              <div className="card-header">
                <div>
                  <h2 id="assignmentTitle">Назначить сотрудника</h2>
                  <p>Выберите сотрудника, ставку и часы работы</p>
                </div>
                <button type="button" onClick={() => actions.closeAssignment()} aria-label="Закрыть окно назначения">Закрыть ×</button>
              </div>
              <div className="grid-form">
                <div className="formfield">
                  <label htmlFor="date">Дата</label>
                  <input id="date" type="date" />
                </div>
                <div className="formfield">
                  <label htmlFor="position">Место</label>
                  <select id="position" />
                </div>
                <div className="formfield">
                  <label htmlFor="employee">Сотрудник</label>
                  <select id="employee" />
                </div>
                <div className="formfield">
                  <label htmlFor="jobRole">Должность</label>
                  <select id="jobRole" onChange={() => actions.showRoleRate()} />
                </div>
                <div className="formfield">
                  <label htmlFor="kind">Расчёт оплаты</label>
                  <select id="kind">
                    <option value="shift">Полная смена</option>
                    <option value="half">Полсмены</option>
                    <option value="hour">Почасовая ставка</option>
                  </select>
                </div>
                <div className="formfield">
                  <label htmlFor="start">Начало</label>
                  <input id="start" type="time" />
                </div>
                <div className="formfield">
                  <label htmlFor="end">Окончание</label>
                  <input id="end" type="time" />
                </div>
              </div>
              <p id="roleRatePreview" className="formnote" />
              <p id="assignmentError" className="error" role="alert" aria-live="assertive" />
              <div className="work-actions">
                <button id="assignmentSave" type="button" className="primary" onClick={() => actions.saveAssignment()}>Сохранить назначение</button>
                <button type="button" onClick={() => actions.closeAssignment()}>Отмена</button>
              </div>
            </section>
          </div>
          <PayrollPanel actions={actions} />

          <PointSettingsPanel actions={actions} />
          <nav id="mobileNav" className="mobile-nav hide" aria-label="Разделы">
            <button onClick={() => actions.mobileJump('calendarSection')}><span className="nav-icon">▦</span>График</button>
            <button onClick={() => actions.mobileJumpPayment()}><span className="nav-icon">₽</span>Выплаты</button>
            <button onClick={() => actions.mobileJump('owner')}><span className="nav-icon">⚙</span>Настройки</button>
            <button onClick={() => actions.openHelp('guide')}><span className="nav-icon">?</span>Помощь</button>
          </nav>
          <footer className="foot">По графику · Смены и выплаты без лишних хлопот</footer>
        </div>
      </div>
    </main>
  );
}
