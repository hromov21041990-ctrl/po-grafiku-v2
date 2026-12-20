const pointSections = { schedule: 'schedule', jobs: 'jobs', payroll: 'pay', settings: 'settings' };

export function readRoute() {
  const path = location.pathname.replace(/\/$/, '');
  if (path === '/employees') return { section: 'employees' };
  if (path === '/points/new') return { section: 'create' };
  if (path === '/points') return { section: 'picker' };
  const match = /^\/points\/([^/]+)\/(schedule|jobs|payroll|settings)$/.exec(path);
  if (match) return { section: pointSections[match[2]], pointId: match[1] };
  return null;
}

export function sectionPath(section, pointId) {
  if (section === 'employees') return '/employees';
  if (section === 'create') return '/points/new';
  if (section === 'picker') return '/points';
  const slug = section === 'pay' ? 'payroll' : section;
  return '/points/' + encodeURIComponent(pointId) + '/' + slug;
}

export function writeRoute(path, replace = false) {
  if (location.pathname === path) return;
  if (replace) history.replaceState(null, '', path);
  else history.pushState(null, '', path);
}
