// Thin fetch wrapper around the backend API.
// Auth is a shared secret stored in localStorage (single-athlete app).

const BASE = import.meta.env.VITE_API_URL || '/api';

export function getSecret() {
  return localStorage.getItem('training_os_secret') || '';
}

export function setSecret(s) {
  localStorage.setItem('training_os_secret', s);
}

async function request(path, opts = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...(getSecret() && { Authorization: `Bearer ${getSecret()}` }),
    ...(opts.headers || {})
  };

  // Don't set Content-Type for FormData — let the browser set the boundary
  if (opts.body instanceof FormData) delete headers['Content-Type'];

  const res = await fetch(`${BASE}${path}`, { ...opts, headers });
  if (!res.ok) {
    let err;
    try { err = await res.json(); } catch { err = { error: res.statusText }; }
    const e = new Error(err.error || `HTTP ${res.status}`);
    e.status = res.status;
    e.body = err;
    throw e;
  }
  if (res.status === 204) return null;
  return res.json();
}

export const api = {
  get: (p) => request(p),
  post: (p, body) => request(p, { method: 'POST', body: JSON.stringify(body) }),
  patch: (p, body) => request(p, { method: 'PATCH', body: JSON.stringify(body) }),
  put: (p, body) => request(p, { method: 'PUT', body: JSON.stringify(body) }),
  del: (p) => request(p, { method: 'DELETE' }),
  upload: (p, formData) => request(p, { method: 'POST', body: formData }),

  health: () => request('/health')
};
