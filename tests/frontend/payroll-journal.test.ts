// Saved calculation amounts and actual marked payments are shown independently.
const check = (condition: unknown, label: string) => {
  if (!condition) throw Error(label);
};

Deno.test('payroll journal totals and per-employee payment state', async () => {
  const source = await Deno.readTextFile(new URL('../../frontend/src/features/payroll/payrollController.js', import.meta.url));
  const start = source.indexOf('const formatDate');
  const end = source.indexOf('export function createPayrollController');
  check(start >= 0 && end > start, 'Cannot find journal rendering helpers');
  const helpers = new Function('rub', 'esc', source.slice(start, end) +
    '\nreturn { totals, employeeTable, periodLabel };')(
    (value: number) => value + ' ₽', (value: unknown) => String(value ?? '')
  );
  const entry = {
    from: '2026-10-02', to: '2026-10-19', legacy: false,
    employees: [
      { memberId: 'one', name: 'Анна', shifts: 1, hourMinutes: 120, gross: 4500, adjustment: 150, paidAmount: 4350, paidAt: '2026-10-20T12:00:00Z' },
      { memberId: 'two', name: 'Борис', shifts: 1, hourMinutes: 0, gross: 1800, adjustment: -200, paidAmount: null, paidAt: null },
    ],
  };
  const total = helpers.totals(entry);
  check(total.due === 6350, 'Incorrect accrued amount after fine and refund');
  check(total.paid === '4350 ₽', 'Unpaid employee should not be included in the paid total');
  check(helpers.periodLabel(entry) === '02.10.2026 — 19.10.2026', 'Wrong selected period');
  const table = helpers.employeeTable(entry);
  check(table.includes('Анна') && table.includes('Борис') && table.includes('1 / 2'), 'Missing employee details');
  check(table.includes('Отметить выплату') && table.includes('Снять отметку'), 'Missing payment actions');
  const archived = { from: null, to: null, legacy: true, employees: [{ paidAt: '2026-01-01', paidAmount: null }] };
  check(helpers.totals(archived).due === null && helpers.totals(archived).paid === 'Сумма неизвестна',
    'Unknown legacy amounts must not be presented as zero');
});
