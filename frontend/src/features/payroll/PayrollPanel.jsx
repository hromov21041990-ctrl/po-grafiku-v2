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
            <h2>Выплаты</h2>
          </div>
        </div>
        <form className="payroll-calculation-form" onSubmit={event => actions.createCalculation(event)}>
          <label htmlFor="payrollFrom">Начало периода
            <input id="payrollFrom" type="date" required />
          </label>
          <label htmlFor="payrollTo">Конец периода
            <input id="payrollTo" type="date" required />
          </label>
          <label className="payroll-description" htmlFor="payrollNote">Назначение выплаты
            <input id="payrollNote" placeholder="Например, зарплата за декабрь" maxLength="250" />
          </label>
          <button type="submit" className="primary" id="payrollCreate">Рассчитать</button>
        </form>
        <p id="payrollJournalStatus" className="formnote" role="status" />
        <div id="pay" className="payroll-journal-scroll" role="region" aria-label="Журнал расчётов" tabIndex={0} />
      </section>
    </>
  );
}
