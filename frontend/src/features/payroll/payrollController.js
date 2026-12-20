import { E } from '../../shared/dom.js';
import { iso, add, monday, esc, rub } from '../../shared/format.js';

const formatDate = date => date ? date.split('-').reverse().join('.') : '';
const periodLabel = entry => entry.from && entry.to
  ? formatDate(entry.from) + ' — ' + formatDate(entry.to) : 'Весь период';
const amount = value => value == null ? '—' : rub(value);
const net = row => row.gross == null ? null : Number(row.gross) - Number(row.adjustment || 0);
const hours = row => row.hourMinutes == null ? '—' : Number((row.hourMinutes / 60).toFixed(2));
const totals = entry => {
  const rows = entry.employees;
  const due = entry.legacy ? null : rows.reduce((sum, row) => sum + (net(row) || 0), 0);
  const knownPaid = rows.reduce((sum, row) => sum + Number(row.paidAmount || 0), 0);
  const unknown = rows.some(row => row.paidAt && row.paidAmount == null);
  return { due, paid: unknown ? (knownPaid ? rub(knownPaid) + ' + неизвестная сумма' : 'Сумма неизвестна') : rub(knownPaid) };
};

function paidText(row) {
  return row.paidAt ? (row.paidAmount == null ? 'Сумма неизвестна' : rub(row.paidAmount)) : '—';
}

function employeeTable(entry) {
  const items = entry.employees.map(row => {
    const member = esc(row.memberId);
    const adjustment = entry.legacy ? '—' : row.paidAt ? rub(row.adjustment) :
      '<input class="payroll-adjustment" type="number" step=".01" min="-1000000" max="1000000" value="' +
      esc(row.adjustment) + '" data-payroll-fine="' + member + '" aria-label="Штраф или возврат — ' + esc(row.name) + '">';
    const action = entry.legacy ? '' : row.paidAt ?
      '<button type="button" class="small" data-payroll-action="unmark" data-member="' + member + '">Снять отметку</button>' :
      net(row) > 0 ? '<button type="button" class="small" data-payroll-action="mark" data-member="' + member +
      '">Отметить выплату</button>' : '—';
    return '<tr><td>' + esc(row.name) + '</td><td>' + (row.shifts ?? '—') + ' / ' + hours(row) + '</td>' +
      '<td>' + amount(row.gross) + '</td><td>' + adjustment + '</td><td>' + amount(net(row)) + '</td>' +
      '<td class="payroll-paid-cell">' + esc(paidText(row)) + (row.paidAt ?
        '<small>' + esc(new Date(row.paidAt).toLocaleDateString('ru-RU')) + '</small>' : '') + '</td><td>' + action + '</td></tr>';
  }).join('');
  return '<table class="payroll-detail-table"><thead><tr><th>Сотрудник</th><th>Смен / часов</th><th>Начислено</th>' +
    '<th>Штраф / возврат</th><th>К выплате</th><th>Выплачено</th><th></th></tr></thead><tbody>' +
    (items || '<tr><td colspan="7">За этот период нет сотрудников в расчёте.</td></tr>') + '</tbody></table>';
}

export function createPayrollController({ state, api, syncNow, syncLabel, syncClock, appConfirm }) {
  const journal = E('pay');
  const status = E('payrollJournalStatus');
  const createButton = E('payrollCreate');
  const expanded = new Set();
  let activePoint;
  let pendingCalculation = null;

  function setStatus(message = '', error = false) {
    status.textContent = message;
    status.classList.toggle('error', error);
  }

  function records() {
    return state.point?.payrollCalculations || [];
  }

  function renderPayroll() {
    if (state.point?.role !== 'owner') return;
    if (activePoint !== state.point.id) {
      activePoint = state.point.id;
      expanded.clear();
      pendingCalculation = null;
      const from = monday(E('week').value || iso(new Date()));
      E('payrollFrom').value = from;
      E('payrollTo').value = add(from, 6);
      E('payrollNote').value = '';
      setStatus();
    }
    const rows = records().map(entry => {
      const id = esc(entry.id);
      const open = expanded.has(entry.id);
      const total = totals(entry);
      const period = periodLabel(entry);
      return '<tr class="payroll-summary-row" data-payroll-row="' + id + '">' +
        '<td><button type="button" class="payroll-expand" data-payroll-action="toggle" aria-expanded="' + open +
        '" aria-controls="payroll-detail-' + id + '">' +
        '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
        'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>' +
        '<span>' + esc(period) + '</span></button>' + (entry.legacy ? '<small class="payroll-legacy-label">Ранее отмеченная выплата</small>' : '') +
        '</td><td><input data-payroll-note="' + id + '" class="payroll-row-note" maxLength="250" value="' + esc(entry.note) +
        '" placeholder="Назначение выплаты" aria-label="Назначение выплаты за ' + esc(period) + '"></td>' +
        '<td class="payroll-money">' + amount(total.due) + '</td><td class="payroll-money">' + esc(total.paid) + '</td></tr>' +
        '<tr id="payroll-detail-' + id + '" class="payroll-detail-row" data-payroll-detail="' + id + '"' + (open ? '' : ' hidden') + '>' +
        '<td colspan="4"><div class="payroll-detail-heading"><strong>Детализация по сотрудникам</strong>' +
        '<button type="button" class="small" data-payroll-action="export">Скачать CSV</button></div>' +
        employeeTable(entry) + '</td></tr>';
    }).join('');
    journal.innerHTML = '<table class="payroll-journal-table"><thead><tr><th>Период</th><th>Назначение выплаты</th>' +
      '<th>К выплате</th><th>Выплачено</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="4" class="muted">Расчётов пока нет.</td></tr>') + '</tbody></table>';
  }

  function toggle(entryId) {
    const details = E('payroll-detail-' + entryId);
    if (!details) return;
    const open = details.hidden;
    details.hidden = !open;
    const button = details.previousElementSibling.querySelector('.payroll-expand');
    button.setAttribute('aria-expanded', String(open));
    if (open) expanded.add(entryId);
    else expanded.delete(entryId);
  }

  async function change(operation, payload, onSuccess) {
    if (state.saving || state.point?.role !== 'owner') return;
    const revision = state.pointRevision;
    state.saving = true;
    createButton.disabled = true;
    journal.querySelectorAll('input, button[data-payroll-action="mark"], button[data-payroll-action="unmark"]')
      .forEach(control => { control.disabled = true; });
    let refresh = false;
    try {
      const response = await api('payrollCalculation', { operation, ...payload, expectedVersion: state.point.version });
      if (revision !== state.pointRevision) return;
      state.point = { ...state.point, payrollCalculations: response.result.calculations, version: Number(response.result.version) };
      onSuccess?.();
      renderPayroll();
      syncLabel('Сохранено · ' + syncClock(), 'ok');
      setStatus(operation === 'create' ? 'Расчёт сохранён.' : 'Изменения сохранены.');
    } catch (error) {
      if (revision === state.pointRevision) {
        setStatus(error.message, true);
        refresh = true;
      }
    } finally {
      state.saving = false;
      createButton.disabled = false;
      journal.querySelectorAll('input, button[data-payroll-action="mark"], button[data-payroll-action="unmark"]')
        .forEach(control => { control.disabled = false; });
    }
    if (refresh) await syncNow(true);
  }

  async function createCalculation(event) {
    event.preventDefault();
    if (state.saving || state.point?.role !== 'owner') return;
    const from = E('payrollFrom').value;
    const to = E('payrollTo').value;
    const note = E('payrollNote').value.trim();
    if (!from || !to || from > to) {
      setStatus('Проверьте начало и конец периода расчёта.', true);
      return;
    }
    const signature = JSON.stringify([state.point.id, from, to, note]);
    if (pendingCalculation?.signature !== signature) {
      pendingCalculation = { signature, id: crypto.randomUUID() };
    }
    const id = pendingCalculation.id;
    await change('create', { id, from, to, note }, () => {
      pendingCalculation = null;
      expanded.add(id);
      E('payrollNote').value = '';
    });
    if (pendingCalculation?.id === id && records().some(entry => entry.id === id)) {
      pendingCalculation = null;
      if (!expanded.has(id)) toggle(id);
      E('payrollNote').value = '';
      setStatus('Расчёт сохранён.');
    }
  }

  async function mark(entry, memberId, operation) {
    const row = entry.employees.find(item => item.memberId === memberId);
    if (!row || state.saving) return;
    const revision = state.pointRevision;
    const message = operation === 'mark' ? 'Подтвердить выплату ' + row.name + ' на сумму ' + rub(net(row)) + '?' :
      'Снять отметку выплаты для сотрудника ' + row.name + '?';
    if (await appConfirm(message) && revision === state.pointRevision) {
      await change(operation, { id: entry.id, memberId });
    }
  }

  function exportCalculation(entry) {
    const rows = [
      ['Период', periodLabel(entry)],
      ['Назначение выплаты', entry.note],
      ['Сотрудник', 'Смены', 'Почасовая работа, ч', 'Начислено', 'Штраф / возврат', 'К выплате', 'Выплачено', 'Дата выплаты'],
      ...entry.employees.map(row => [row.name, row.shifts ?? '', hours(row), row.gross ?? '', row.adjustment,
        net(row) ?? '', row.paidAmount ?? '', row.paidAt ?? ''])
    ];
    const quote = value => {
      const text = String(value ?? '');
      const safe = typeof value === 'string' && /^[=+@-]/.test(text) ? "'" + text : text;
      return '"' + safe.replace(/"/g, '""') + '"';
    };
    const blob = new Blob(['\ufeff' + rows.map(row => row.map(quote).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'Выплаты_' + (entry.from || 'архив') + '_' + (entry.to || '') + '.csv';
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  journal.addEventListener('click', event => {
    const control = event.target.closest('[data-payroll-action]');
    const summary = event.target.closest('[data-payroll-row]');
    const detail = event.target.closest('[data-payroll-detail]');
    if (!control) {
      if (summary && !event.target.closest('input,button')) toggle(summary.dataset.payrollRow);
      return;
    }
    const id = summary?.dataset.payrollRow || detail?.dataset.payrollDetail;
    const entry = records().find(item => item.id === id);
    if (!entry) return;
    const operation = control.dataset.payrollAction;
    if (operation === 'toggle') toggle(id);
    else if (operation === 'export') exportCalculation(entry);
    else mark(entry, control.dataset.member, operation);
  });

  journal.addEventListener('change', event => {
    const input = event.target;
    if (input.dataset.payrollNote) {
      const entry = records().find(item => item.id === input.dataset.payrollNote);
      if (entry && input.value.trim() !== entry.note) change('note', { id: entry.id, note: input.value.trim() });
    } else if (input.dataset.payrollFine) {
      const value = Number(input.value);
      if (!Number.isFinite(value) || Math.abs(value) > 1000000 || Math.abs(value * 100 - Math.round(value * 100)) > .001) {
        setStatus('Укажите сумму от −1 000 000 до 1 000 000 ₽ с точностью до копеек.', true);
        renderPayroll();
        return;
      }
      const id = input.closest('[data-payroll-detail]').dataset.payrollDetail;
      change('fine', { id, memberId: input.dataset.payrollFine, amount: value });
    }
  });

  function renderMyPay() {
    if (!state.point || state.point.role === 'owner') return;
    const who = state.point.myEmployee || '';
    const week = monday(E('week').value || iso(new Date()));
    const last = add(week, 6);
    const shifts = (state.point.schedule || []).filter(row => row.employee === who && row.date >= week && row.date <= last);
    const gross = shifts.reduce((sum, row) => sum + Number(row.pay || 0), 0);
    const rows = records().map(entry => {
      const member = entry.employees[0];
      if (!member) return '';
      return '<tr><td>' + esc(periodLabel(entry)) + '</td><td>' + esc(entry.note || '—') + '</td><td>' +
        amount(net(member)) + '</td><td>' + esc(paidText(member)) + '</td></tr>';
    }).join('');
    E('myPayBody').innerHTML = '<p class="formnote">' + esc(who) + ' · ' + formatDate(week) + ' — ' + formatDate(last) +
      '</p><p><b>Начислено по графику за неделю:</b> ' + rub(gross) +
      '</p><div class="payroll-journal-scroll"><table class="payroll-personal-table"><thead><tr><th>Период</th>' +
      '<th>Назначение выплаты</th><th>К выплате</th><th>Выплачено</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="4">Расчётов пока нет.</td></tr>') + '</tbody></table></div>';
  }

  return { createCalculation, renderMyPay, renderPayroll };
}
