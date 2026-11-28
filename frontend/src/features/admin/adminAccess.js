import client from '../auth/account.js';

export function initializeAdminLink() {
  const button = document.getElementById('serviceAdminLink');
  if (!client || !button) return;

  let revision = 0;
  async function check() {
    const current = ++revision;
    button.classList.add('hide');
    const { data, error } = await client.adminAccess();
    if (current === revision && !error && data === true) button.classList.remove('hide');
  }

  client.auth.onAuthStateChange(check);
  check();
}
