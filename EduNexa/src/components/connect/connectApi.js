// Isolated API client for EduNexa Connect (/api/connect/*)
// Never imports SaaS api.js or reads edunexa_token.

const API_BASE = (import.meta.env.VITE_API_URL || '/api').replace(/\/+$/, '');
export const CONNECT_TOKEN_KEY = 'connect_token';

export function getConnectToken() {
  try {
    return localStorage.getItem(CONNECT_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setConnectToken(token) {
  try {
    if (token) localStorage.setItem(CONNECT_TOKEN_KEY, token);
    else localStorage.removeItem(CONNECT_TOKEN_KEY);
  } catch {
    // ignore storage errors
  }
}

export async function connectRequest(path, options = {}) {
  const token = getConnectToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const res = await fetch(`${API_BASE}/connect${path}`, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({ success: false, message: 'Invalid server response.' }));

  if (!res.ok) {
    const err = new Error(data.message || 'Request failed');
    err.status = res.status;
    err.data = data;
    throw err;
  }

  return data;
}
