export function iso(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}

export function add(day, offset) {
  const date = new Date(day + 'T12:00:00');
  date.setDate(date.getDate() + offset);
  return iso(date);
}

export function monday(day) {
  return add(day, -(new Date(day + 'T12:00:00').getDay() + 6) % 7);
}

const htmlEntities = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function esc(value) {
  return String(value).replace(/[&<>"']/g, character => htmlEntities[character]);
}

export function rub(value) {
  return Number(value).toLocaleString('ru-RU') + ' ₽';
}
