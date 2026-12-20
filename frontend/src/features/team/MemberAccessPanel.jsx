import React from "react";

export function MemberAccessPanel({ actions }) {
  return (
    <section id="cabinetEmployees" className="hide" aria-labelledby="cabinetEmployeesTitle">
      <div className="cabinet-heading">
        <h1 id="cabinetEmployeesTitle" tabIndex={-1}>Сотрудники</h1>
        <button type="button" id="addEmployeeBtn" className="primary" data-schedule-click="openPointMemberships">+ Добавить сотрудника</button>
      </div>
      <p id="memberAccessStatus" className="cabinet-status" role="status" />
      <div className="employee-table-frame" role="region" aria-label="Таблица сотрудников" tabIndex={0}>
        <table className="employee-table" aria-labelledby="cabinetEmployeesTitle">
          <colgroup><col /><col /><col /><col /></colgroup>
          <thead>
            <tr>
              <th scope="col">ФИО</th>
              <th scope="col" className="employee-login-column">Логин</th>
              <th scope="col">Доступ к точкам</th>
              <th scope="col">Действия</th>
            </tr>
          </thead>
          <tbody id="memberAccessRows" />
        </table>
      </div>
      <button type="button" id="retryEmployees" className="hide" onClick={() => actions.showCabinetSection('employees')}>Повторить загрузку</button>
    </section>
  );
}
