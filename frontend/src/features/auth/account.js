const listeners = new Set();
const link = new URLSearchParams(location.hash.slice(1));
let recoveryToken = link.get('type') === 'recovery' ? link.get('token') : null;
let confirmation;

async function call(action, input = {}, endpoint = '/api/account') {
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, ...input }),
      signal: AbortSignal.timeout(15000),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw Object.assign(new Error(data.error || 'Сервер авторизации временно недоступен.'), { code: data.code, status: response.status });
    }
    return { data, error: null };
  } catch (error) {
    if (error.name === 'TimeoutError') {
      return { data: { session: null }, error: new Error('Сервер не ответил за 15 секунд. Проверьте подключение и повторите попытку.') };
    }
    return { data: { session: null }, error };
  }
}

async function getSession() {
  if (link.get('type') === 'confirm' && link.get('token')) {
    confirmation ??= call('confirm', { token: link.get('token') }).then(result => {
      if (!result.error) {
        history.replaceState(null, '', location.pathname + location.search);
        document.getElementById('error').textContent = 'Email подтверждён. Теперь можно войти.';
      }
      return result;
    });
    const result = await confirmation;
    if (result.error) return result;
  }
  return call('session', recoveryToken ? { token: recoveryToken } : {});
}

function notify(event, session) {
  for (const listener of listeners) listener(event, session);
}

export default {
  adminAccess: () => call('access', {}, '/api/admin'),
  adminDashboard: month => call('dashboard', { month: `${month}-01` }, '/api/admin'),
  signInServiceAdmin: (login, password) => call('login', { login, password }, '/api/admin/session'),
  signOutServiceAdmin: () => call('logout', {}, '/api/admin/session'),
  auth: {
    getSession,
    getSignedInSession: () => call('session'),
    signUp: ({ email, password }) => call('signup', { email, password }),
    async signInWithPassword({ email, password }) {
      const result = await call('login', { email, password });
      if (!result.error) notify('SIGNED_IN', result.data.session);
      return result;
    },
    async signOut() {
      const result = await call('logout');
      if (!result.error) notify('SIGNED_OUT', null);
      return result;
    },
    resetPasswordForEmail: email => call('resetRequest', { email }),
    async updateUser({ password }) {
      const result = await call('password', { password, ...(recoveryToken ? { token: recoveryToken } : {}) });
      if (!result.error) recoveryToken = null;
      return result;
    },
    onAuthStateChange(listener) {
      listeners.add(listener);
      return { data: { subscription: { unsubscribe: () => listeners.delete(listener) } } };
    },
  },
};
