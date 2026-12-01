/**
 * IntelliProc API bridge.
 * Load before workflow-store.js. The server owns the session and the procurement
 * records; localStorage only caches who is signed in and a short list of the
 * records for the sidebar and notifications.
 */
(function () {
  const SESSION_KEY = 'intelliproc_auth_session';
  const ROLE_KEY = 'intelliproc_active_role';
  // Resolved from this script's own URL, so subfolder hosting works too.
  const BASE = new URL('../', document.currentScript.src);
  const LOGIN_URL = new URL('index.html', BASE).href;

  const isLoginPage = () => {
    const path = window.location.pathname;
    return path === BASE.pathname || path === new URL(LOGIN_URL).pathname;
  };

  function xsrfToken() {
    const match = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]*)/);
    return match ? decodeURIComponent(match[1]) : '';
  }

  function request(method, path, body, extra) {
    const headers = { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' };
    const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
    if (body && !isForm) headers['Content-Type'] = 'application/json'; // the browser sets it for files
    if (method !== 'GET') headers['X-XSRF-TOKEN'] = xsrfToken();
    return fetch(new URL(path, BASE).href, {
      method,
      headers,
      credentials: 'same-origin',
      body: !body ? undefined : (isForm ? body : JSON.stringify(body)),
      ...extra
    });
  }

  function readSession() {
    try {
      return JSON.parse(localStorage.getItem(SESSION_KEY));
    } catch (e) {
      return null;
    }
  }

  function saveSession(user) {
    const previous = readSession();
    const session = {
      authenticated: true,
      userId: user.id,
      email: user.email,
      roleId: user.roleId,
      home: user.home,
      loginAt: (previous && previous.userId === user.id && previous.loginAt) || new Date().toISOString(),
      user: {
        name: user.name,
        avatar: user.avatar,
        department: user.department || null
      }
    };
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    localStorage.setItem(ROLE_KEY, user.roleId);
    return session;
  }

  function clearSession() {
    localStorage.removeItem(SESSION_KEY);
    localStorage.removeItem('intelliproc_server_cache');
  }

  async function login(email, password) {
    const offline = 'Cannot reach the IntelliProc server. Please try again.';
    try {
      await request('GET', 'sanctum/csrf-cookie');
      const response = await request('POST', 'api/auth/login', { email, password });
      const data = await response.json().catch(() => ({}));
      if (response.ok && data.user) {
        return { ok: true, session: saveSession(data.user) };
      }
      if (response.status === 422) {
        return { ok: false, status: 422, message: 'Invalid credentials. Select a role chip below or use an authorized IntelliProc account.' };
      }
      return { ok: false, status: response.status, message: data.message || offline };
    } catch (e) {
      return { ok: false, status: 0, message: offline };
    }
  }

  function logout() {
    clearSession();
    // keepalive lets the request finish although the page navigates away at once.
    return request('POST', 'api/auth/logout', null, { keepalive: true }).catch(() => null);
  }

  function showOfflineNotice() {
    const show = () => {
      const box = document.createElement('div');
      box.setAttribute('role', 'alert');
      box.textContent = 'Cannot reach the IntelliProc server. Reload the page to try again.';
      box.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:10000;max-width:340px;padding:12px 16px;border-radius:8px;background:#991B1B;color:#fff;font:600 13px/1.4 sans-serif;';
      document.body.appendChild(box);
    };
    if (document.body) show();
    else document.addEventListener('DOMContentLoaded', show);
  }

  // Confirms the cached session against the server on every protected page.
  async function bootstrap() {
    if (isLoginPage()) return null;
    let response;
    try {
      response = await request('GET', 'api/bootstrap');
    } catch (e) {
      showOfflineNotice();
      return null;
    }
    if (response.status === 401 || response.status === 419) {
      clearSession();
      window.location.replace(LOGIN_URL);
      return null;
    }
    if (!response.ok) {
      showOfflineNotice();
      return null;
    }
    const data = await response.json();
    const cached = readSession();
    saveSession(data.user);
    // The page rendered for someone else (or a stale role): render it again.
    if (cached && (cached.userId !== data.user.id || cached.roleId !== data.user.roleId)) {
      window.location.reload();
    }
    if (window.workflowStore) window.workflowStore.cacheServerData(data);
    return data;
  }

  // Back/Forward can restore a signed-out page from memory without running scripts.
  window.addEventListener('pageshow', (event) => {
    if (event.persisted && !isLoginPage()) window.location.reload();
  });

  window.IntelliProcApi = { request, login, logout };
  window.IntelliProcReady = bootstrap();
})();
