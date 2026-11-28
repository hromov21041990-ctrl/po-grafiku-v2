import React from "react";

export function PayrollPanel({ actions }) {
  return (
    <>
      <section id="myPaySection" className="card pay-card hide">
        <div className="card-header">
          <div>
            <h2>Мои начисления</h2>
            <p>Личный расчёт по назначенным сменам. Только просмотр.</p>
          </div>
        </div>
        <div id="myPayBody" />
      </section>
      <section id="paySection" className="card pay-card hide">
        <div className="card-header">
          <div>
            <h2 id="payrollTitle">Еженедельные выплаты</h2>
            <p id="payrollSubtitle">Начисления по назначенным сменам выбранной недели</p>
          </div>
        </div>
        <div className="payroll-mode-row">
          <label htmlFor="payrollModeQuick">Система выплат</label>
          <select id="payrollModeQuick" onChange={event => actions.changePayrollMode(event.currentTarget)}>
            <option value="weekly">Еженедельно</option>
            <option value="monthly">Ежемесячно — аванс и зарплата</option>
          </select>
          <small>Выбор сохраняется отдельно для этой точки.</small>
        </div>
        <div className="payroll-toolbar">
          <label htmlFor="payrollMonth" id="payrollMonthBox" className="hide">Месяц расчёта <input id="payrollMonth" type="month" /></label>
          <label htmlFor="payrollWeek" id="payrollWeekBox">Неделя расчёта <select id="payrollWeek" onChange={() => actions.renderPayroll()}><option value="current">Текущая неделя графика</option><option value="all">Весь период</option></select></label>
          <button type="button" onClick={() => actions.exportPayroll()}>Скачать CSV</button>
        </div>
        <p className="payroll-note" id="payrollPeriod" />
        <div id="pay" className="table-scroll" />
      </section>
    </>
  );
}
