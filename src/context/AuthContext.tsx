import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authApi } from '../api/services';
import { extractApiError, SESSION_EXPIRED_EVENT } from '../api/client';
import type { SessionUser } from '../types/api';
import { hasEffectivePermission, resolveEffectivePermissions } from '../utils/permissions';

interface AuthContextValue {
  user: SessionUser | null;
  loading: boolean;
  sessionExpired: boolean;
  effectivePermissions: Set<string>;
  can: (permission: string | string[], mode?: 'any' | 'all') => boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: (reason?: 'manual' | 'expired') => void;
  refreshSession: () => Promise<void>;
  clearExpiredNotice: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [sessionExpired, setSessionExpired] = useState<boolean>(false);

  const refreshSession = useCallback(async () => {
    const token = sessionStorage.getItem('accessToken');
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const current = await authApi.getSession();
      setUser(current);
      setSessionExpired(false);
    } catch (error) {
      const parsed = extractApiError(error);
      if (parsed.isUnauthorized) {
        sessionStorage.removeItem('accessToken');
        setUser(null);
        setSessionExpired(true);
      } else {
        setUser(null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  useEffect(() => {
    const onExpired = () => {
      setUser(null);
      setSessionExpired(true);
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const res = await authApi.login(email, password);
    const token = res.accessToken || res.token;
    if (!token) {
      throw new Error('Backend did not return an access token.');
    }
    sessionStorage.setItem('accessToken', token);
    const sessionUser = await authApi.getSession();
    setUser({
      ...sessionUser,
      email: sessionUser.email || res.user?.email || email,
    });
    setSessionExpired(false);
  }, []);

  const logout = useCallback((reason: 'manual' | 'expired' = 'manual') => {
    sessionStorage.removeItem('accessToken');
    setUser(null);
    setSessionExpired(reason === 'expired');
  }, []);

  const clearExpiredNotice = useCallback(() => setSessionExpired(false), []);

  const effectivePermissions = useMemo(() => resolveEffectivePermissions(user), [user]);

  const can = useCallback(
    (permission: string | string[], mode: 'any' | 'all' = 'any') =>
      hasEffectivePermission(effectivePermissions, permission, mode),
    [effectivePermissions],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      sessionExpired,
      effectivePermissions,
      can,
      login,
      logout,
      refreshSession,
      clearExpiredNotice,
    }),
    [user, loading, sessionExpired, effectivePermissions, can, login, logout, refreshSession, clearExpiredNotice],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
