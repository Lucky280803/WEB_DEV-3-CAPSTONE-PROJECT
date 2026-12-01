import { handleStandaloneApi } from './standaloneEngine';

const ACCESS_KEY = 'quizblitz_access_token';
const REFRESH_KEY = 'quizblitz_refresh_token';
const USER_KEY = 'quizblitz_user';

export const API_BASE_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

export function isStandaloneMode() {
  if (API_BASE_URL) return false;
  if (typeof window === 'undefined') return false;
  return !['localhost', '127.0.0.1'].includes(window.location.hostname);
}

function apiUrl(path) {
  if (path.startsWith('http://') || path.startsWith('https://')) {
    return path;
  }
  return `${API_BASE_URL}${path}`;
}

function authStorage() {
  return isStandaloneMode() ? sessionStorage : localStorage;
}

export function getStoredTokens() {
  const store = authStorage();
  return {
    accessToken: store.getItem(ACCESS_KEY),
    refreshToken: store.getItem(REFRESH_KEY),
  };
}

export function setStoredAuth({ accessToken, refreshToken, user }) {
  const store = authStorage();
  if (accessToken) store.setItem(ACCESS_KEY, accessToken);
  if (refreshToken) store.setItem(REFRESH_KEY, refreshToken);
  if (user) store.setItem(USER_KEY, JSON.stringify(user));
}

export function clearStoredAuth() {
  const store = authStorage();
  store.removeItem(ACCESS_KEY);
  store.removeItem(REFRESH_KEY);
  store.removeItem(USER_KEY);
}

export function getStoredUser() {
  const raw = authStorage().getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

let refreshPromise = null;

async function refreshAccessToken() {
  if (refreshPromise) return refreshPromise;

  const { refreshToken } = getStoredTokens();
  if (!refreshToken) {
    throw new Error('No refresh token available');
  }

  refreshPromise = fetch(apiUrl('/api/auth/refresh'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken }),
  })
    .then(async (res) => {
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        clearStoredAuth();
        throw new Error(data.message || 'Session expired');
      }
      setStoredAuth({
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
        user: data.user,
      });
      return data.accessToken;
    })
    .finally(() => {
      refreshPromise = null;
    });

  return refreshPromise;
}

/**
 * Fetch API wrapper that automatically attaches the JWT access token
 * and transparently refreshes on 401 before retrying once.
 */
export async function apiFetch(path, options = {}, retry = true) {
  const { accessToken } = getStoredTokens();
  if (isStandaloneMode()) {
    return handleStandaloneApi(path, options, accessToken);
  }

  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  const res = await fetch(apiUrl(path), {
    ...options,
    headers,
    body:
      options.body && typeof options.body !== 'string'
        ? JSON.stringify(options.body)
        : options.body,
  });

  if (res.status === 401 && retry && getStoredTokens().refreshToken) {
    try {
      const newToken = await refreshAccessToken();
      return apiFetch(
        path,
        {
          ...options,
          headers: { ...(options.headers || {}), Authorization: `Bearer ${newToken}` },
        },
        false
      );
    } catch {
      // Fall through to error handling below
    }
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }

  return data;
}
