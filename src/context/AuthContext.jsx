import React, { createContext, useCallback, useContext, useState } from 'react';
import { STORAGE_KEYS } from '../config/constants';
import { apiService } from '../services/apiService';

const AuthContext = createContext(null);

function readStoredSession() {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEYS.SESSION);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [session, setSessionState] = useState(() => readStoredSession());

  const persistSession = useCallback((nextSession) => {
    setSessionState(nextSession);
    if (!nextSession) {
      sessionStorage.removeItem(STORAGE_KEYS.SESSION);
    } else {
      sessionStorage.setItem(STORAGE_KEYS.SESSION, JSON.stringify(nextSession));
    }
  }, []);

  const login = useCallback(
    async (username, password) => {
      const auth = await apiService.login(username, password);
      const nextSession = {
        type: auth.user?.type || 'teacher',
        userId: auth.user?.id || '',
        name: auth.user?.name || username,
        username: auth.user?.username || username,
        token: auth.token,
        loginAt: new Date().toISOString()
      };
      persistSession(nextSession);
      try {
        const adminRes = await apiService.getAdminData(auth.token);
        const resolvedUser = adminRes.user || auth.user;
        const enrichedSession = {
          ...nextSession,
          name: resolvedUser?.name || nextSession.name,
          username: resolvedUser?.username || nextSession.username
        };
        persistSession(enrichedSession);
        return { session: enrichedSession, user: resolvedUser, data: adminRes.data };
      } catch (err) {
        persistSession(null);
        throw err;
      }
    },
    [persistSession]
  );

  const logout = useCallback(async () => {
    const token = session?.token;
    persistSession(null);
    if (token) {
      try {
        await apiService.logout(token);
      } catch {
        // Sesi mungkin sudah kedaluwarsa di server
      }
    }
  }, [session, persistSession]);

  return (
    <AuthContext.Provider
      value={{
        session,
        isAuthenticated: Boolean(session?.token),
        isSuperAdmin: session?.type === 'superadmin',
        login,
        logout,
        clearSession: () => persistSession(null)
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
