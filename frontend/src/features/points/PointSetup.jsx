import React from "react";
import { WorkHoursFields } from "./WorkHoursFields.jsx";

export function PointSetup({ actions }) {
  return (
    <section id="reg" className="point-setup hide" aria-labelledby="pointSetupTitle">
      <form className="card point-setup-form" onSubmit={event => { event.preventDefault(); actions.register(); }}>
        <h1 id="pointSetupTitle" tabIndex={-1}>Новая точка</h1>
        <div className="formfield">
          <label htmlFor="name">Название точки</label>
          <input id="name" minLength={2} maxLength={100} placeholder="Например, Магазин на Ленина" autoComplete="organization" required />
          <p className="formnote point-name-note">После создания точки вы сможете добавить должности и сотрудников.</p>
        </div>
        <div className="formgroup point-schedule-fields">
          <div className="formfield point-positions">
            <label htmlFor="positions">Мест в смене</label>
            <input id="positions" type="number" min="1" max="10" defaultValue="2" required />
          </div>
          <WorkHoursFields id="createWorkHours" />
        </div>
        <p id="pointSetupError" className="error cabinet-status" role="alert" />
        <div className="work-actions">
          <button type="submit" id="pointSetupSubmit" className="primary">Создать точку</button>
          <button type="button" id="cancelPointSetup" onClick={() => actions.showCabinetSection('schedule')}>Отмена</button>
        </div>
      </form>
    </section>
  );
}
