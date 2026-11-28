const assert = (value: unknown, message: string) => { if (!value) throw Error(message); };

Deno.test('Mobile calendar restores expanded dates and renders every position', async () => {
  const calendar = await Deno.readTextFile(new URL('../../frontend/src/features/schedule/Calendar.jsx', import.meta.url));
  const schedule = await Deno.readTextFile(new URL('../../frontend/src/app/workspace.js', import.meta.url));
  assert(schedule.includes("E('mobileDays').dataset.week=''"), 'Login must reset the previously expanded week');
  assert(calendar.includes("mobileDays.querySelectorAll('details[open]')"), 'Refresh loses expanded-day tracking');
  assert(calendar.includes('if (!sameWeek) calendarRevision++'), 'New week should start collapsed');
  assert(calendar.includes('positions.map(position =>'), 'Missing independent shift positions');
  assert(calendar.includes('day.byPosition.get(position)'), 'Positions must be rendered separately');
});

Deno.test('Choosing an employee updates their role and the update notice can reload the app', async () => {
  const schedule = await Deno.readTextFile(new URL('../../frontend/src/app/workspace.js', import.meta.url));
  const updateNotice = await Deno.readTextFile(new URL('../../frontend/src/app/updateNotice.js', import.meta.url));
  function section(source: string, startMarker: string, endMarker: string) {
    const start = source.indexOf(startMarker);
    const end = source.indexOf(endMarker, start + startMarker.length);
    assert(start >= 0 && end > start, 'Missing function ' + startMarker);
    return source.slice(start, end);
  }

  const role = section(schedule, 'function renderRoleSelect(reset=false){', 'function showRoleRate(');
  assert(role.includes('rememberedEmployeeRole(who)'), 'Employee job role not automatically selected');
  assert(schedule.includes("E('employee').addEventListener('change',()=>renderRoleSelect(true))"),
    'Switching employees does not refresh role');
  const update = section(updateNotice, 'async function checkAppUpdate(force=false){', 'function updateAppNow(){');
  assert(update.includes('data.build!==CURRENT_BUILD'), 'Update notice not based on build comparison');
  assert(update.includes('notice.hidden=!'), 'Update notice cannot hide when version matches');
  const apply = section(updateNotice, 'function updateAppNow(){', "window.addEventListener('pageshow'");
  assert(apply.includes('notice.hidden=true'), 'Update notice not hidden on click');
  assert(apply.includes('location.replace('), 'Update does not reload the app');
});
