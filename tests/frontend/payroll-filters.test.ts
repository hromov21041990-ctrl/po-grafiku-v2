// Periods are explicit date ranges and stay selected while the same point is open.
const assert = (condition: unknown, message: string) => {
  if (!condition) throw new Error(message);
};

Deno.test('payroll calculation uses start and end dates', async () => {
  const panel = await Deno.readTextFile(new URL('../../frontend/src/features/payroll/PayrollPanel.jsx', import.meta.url));
  assert(panel.includes('id="payrollFrom" type="date"') && panel.includes('id="payrollTo" type="date"'),
    'Both dates must be selectable');
  assert(!panel.includes('payrollModeQuick') && !panel.includes('payrollWeek') && !panel.includes('payrollMonth'),
    'Recurring payroll modes must not appear');

  const source = await Deno.readTextFile(new URL('../../frontend/src/features/payroll/payrollController.js', import.meta.url));
  const start = source.indexOf('function renderPayroll() {');
  const end = source.indexOf('function toggle(', start);
  assert(start >= 0 && end > start, 'Cannot find payroll rendering');
  const fields = new Map<string, { value: string }>();
  const E = (id: string) => {
    if (!fields.has(id)) fields.set(id, { value: '' });
    return fields.get(id)!;
  };
  E('week').value = '2026-10-19';
  const journal = { innerHTML: '' };
  const state = { point: { id: 'point-one', role: 'owner' } };
  const render = new Function(
    'state', 'E', 'journal', 'expanded', 'records', 'monday', 'add', 'iso', 'setStatus',
    'let activePoint; let pendingCalculation;\n' + source.slice(start, end) + '\nreturn renderPayroll;'
  )(state, E, journal, new Set(), () => [], (date: string) => date,
    () => '2026-10-25', () => '2026-10-19', () => {}) as () => void;

  render();
  assert(E('payrollFrom').value === '2026-10-19' && E('payrollTo').value === '2026-10-25',
    'Initial dates should follow the selected week');
  E('payrollFrom').value = '2026-10-02';
  E('payrollTo').value = '2026-10-23';
  render();
  assert(E('payrollFrom').value === '2026-10-02' && E('payrollTo').value === '2026-10-23',
    'Rendering must preserve the custom date range');
  state.point.id = 'point-two';
  render();
  assert(E('payrollFrom').value === '2026-10-19' && E('payrollTo').value === '2026-10-25',
    'Changing points must initialize the range again');
});
