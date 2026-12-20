export const weekdays = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'];

export const defaultHours = { opens: '10:00', closes: '22:00' };

export function hoursForDate(workHours, date) {
  const day = (new Date(date + 'T12:00:00').getDay() + 6) % 7;
  return workHours.find(hours => hours.day === day);
}
