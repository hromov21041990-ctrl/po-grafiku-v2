import React from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { weekdays } from './workHours.js';

let desktop;
let mobile;
let calendarRevision = 0;

export function renderCalendar({ workdays, all, today, from, settings, formatDate, formatMoney, chooseShift, removeShift }) {
  const mobileDays = document.getElementById('mobileDays');
  desktop ??= createRoot(document.getElementById('calendar'));
  mobile ??= createRoot(mobileDays);
  const sameWeek = mobileDays.dataset.week === from;
  const opened = new Set(sameWeek ? [...mobileDays.querySelectorAll('details[open]')].map(details => details.dataset.date) : []);
  if (!sameWeek) calendarRevision++;
  mobileDays.dataset.week = from;

  const rows = workdays.map(day => {
    const shifts = all.filter(shift => shift.date === day.date);
    return { ...day, shifts, byPosition: new Map(shifts.map(shift => [shift.position, shift])) };
  });
  const positions = Array.from({ length: settings.config.positions }, (_, index) => index);
  const slot = { role: settings.role, employee: settings.myEmployee, formatMoney, chooseShift, removeShift };
  flushSync(() => {
    desktop.render(<table className="weektable">
      <thead><tr><th>Дата</th>{positions.map(position => <th key={position}>Смена №{position + 1}</th>)}</tr></thead>
      <tbody>{rows.map(day => <tr key={day.date} className={`${!day.open ? 'offrow ' : day.dow >= 5 ? 'weekend ' : ''}${day.date === today ? 'todayrow' : ''}`}>
        <td className="daycell"><strong>{weekdays[day.dow]}</strong><small>{formatDate(day.date)}{day.date === today ? ' · сегодня' : ''}</small>
          {day.hours && <small>{day.hours.opens}–{day.hours.closes}</small>}
        </td>
        {positions.map(position => <td key={position} data-slot={`Смена №${position + 1}`}>
          <Slot {...slot} day={day} position={position} />
        </td>)}
      </tr>)}</tbody>
    </table>);
    mobile.render(<MobileDays key={calendarRevision} {...{ rows, today, opened, positions, formatDate, slot }} />);
  });
}

function MobileDays({ rows, today, opened, positions, formatDate, slot }) {
  return rows.map(day => {
    const used = day.shifts.length;
    const available = Math.max(0, positions.length - used);
    const status = day.open ? `${used} из ${positions.length} смен занято` : 'Выходной';
    const remaining = day.open ? (available ? `${available} свободно` : 'Все занято') : (used ? `${used} назначено ранее` : 'Нет смен');
    const visiblePositions = day.open ? positions : positions.filter(position => day.byPosition.has(position));
    return <details key={day.date} className={`mobile-day${day.dow >= 5 ? ' mobile-weekend' : ''}${day.date === today ? ' mobile-today' : ''}`}
      data-date={day.date} open={opened.has(day.date)}>
      <summary>
        <span className="mobile-day-date"><strong>{weekdays[day.dow]}</strong><small>
          {formatDate(day.date)}{day.hours && ` · ${day.hours.opens}–${day.hours.closes}`}
        </small></span>
        <span className="mobile-day-count"><b>{status}</b><small>{remaining}</small></span>
        <span className="mobile-chevron" aria-hidden="true">›</span>
      </summary>
      <div className="mobile-day-content">
        {visiblePositions.length ? visiblePositions.map(position => <div className="mobile-slot" key={position}>
          <b>Смена №{position + 1}</b><Slot {...slot} day={day} position={position} compact />
        </div>) : <div className="mobile-no-work">В этот день точка не работает</div>}
      </div>
    </details>;
  });
}

function Slot({ day, position, role, employee, formatMoney, chooseShift, removeShift, compact }) {
  const shift = day.byPosition.get(position);
  const maySchedule = role === 'owner' || role === 'point_admin';
  if (!shift) {
    if (!day.open) return 'Выходной';
    return maySchedule
      ? <button type={compact ? 'button' : undefined} className="slotbtn" onClick={() => chooseShift(day.date, position)}>Свободно<small>＋ Назначить</small></button>
      : <div className="slotbtn" style={{ cursor: 'default' }}>Свободно</div>;
  }
  const canSeePay = role === 'owner' || shift.employee === employee && Number.isFinite(shift.pay);
  return <div className="slot busy">
    <div className="slot-heading">
      <span className="person">{shift.employee}</span>
      {shift.jobRoleName && <small className="job-shift-tag">{shift.jobRoleName}</small>}
    </div>
    <div className="slot-details">
      <span className="shift-time">{shift.start}–{shift.end}{shift.kind === 'half' ? ' · полсмены' : ''}</span>
      {canSeePay && <span className="shift-pay">{formatMoney(shift.pay)}</span>}
      {maySchedule && <button type="button" className="remove-btn" onClick={() => removeShift(shift.id)}>Снять запись</button>}
    </div>
  </div>;
}
