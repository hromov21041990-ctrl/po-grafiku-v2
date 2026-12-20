import React from "react";
import { defaultHours, weekdays } from "../schedule/workHours.js";

const shortWeekdays = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

export function WorkHoursFields({ id }) {
  return (
    <fieldset id={id} className="work-hours-fields">
      <legend>Рабочие дни и часы</legend>
      <div className="work-hours-heading" aria-hidden="true">
        <span>День</span>
        <span>Открытие</span>
        <span>Закрытие</span>
      </div>
      {weekdays.map((weekday, index) => (
        <div className="work-hours-row" data-work-day={index} key={weekday}>
          <label className="work-hours-day">
            <input type="checkbox" className="work-hours-enabled" aria-label={weekday} defaultChecked />
            <span className="work-hours-day-name">{weekday}</span>
            <abbr className="work-hours-day-short" title={weekday}>{shortWeekdays[index]}</abbr>
          </label>
          <input type="time" className="work-hours-open" aria-label={weekday + ', открытие'} defaultValue={defaultHours.opens} required />
          <input type="time" className="work-hours-close" aria-label={weekday + ', закрытие'} defaultValue={defaultHours.closes} required />
        </div>
      ))}
    </fieldset>
  );
}
