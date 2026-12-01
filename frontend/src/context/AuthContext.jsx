import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  apiFetch,
  clearStoredAuth,
  getStoredTokens,
  getStoredUser,
  setStoredAuth,
} from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => getStoredUser());
  const [accessToken, setAccessToken] = useState(() => getStoredTokens().accessToken);
  const [loading, setLoading] = useState(true);

  const syncMe = useCallback(async () => {
    const { accessToken: token, refreshToken } = getStoredTokens();
    if (!token && !refreshToken) {
      setLoading(false);
      return;
    }
    try {
      const data = await apiFetch('/api/auth/me');
      setUser(data.user);
      setAccessToken(getStoredTokens().accessToken);
      setStoredAuth({ user: data.user });
    } catch {
      clearStoredAuth();
      setUser(null);
      setAccessToken(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    syncMe();
  }, [syncMe]);

  const register = async ({ name, email, password, role }) => {
    const data = await apiFetch('/api/auth/register', {
      method: 'POST',
      body: { name, email, password, role },
    });
    setStoredAuth({
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
      user: data.user,
    });
    setUser(data.user);
    setAccessToken(data.accessToken);
    return data.user;
  };

  const login = async ({ email, password }) => {
    const data = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    setStoredAuth({
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
      user: data.user,
    });
    setUser(data.user);
    setAccessToken(data.accessToken);
    return data.user;
  };

  const logout = async () => {
    const { refreshToken } = getStoredTokens();
    try {
      await apiFetch('/api/auth/logout', {
        method: 'POST',
        body: { refreshToken },
      });
    } catch {
      // Ignore network errors during logout
    }
    clearStoredAuth();
    setUser(null);
    setAccessToken(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        accessToken,
        loading,
        register,
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
