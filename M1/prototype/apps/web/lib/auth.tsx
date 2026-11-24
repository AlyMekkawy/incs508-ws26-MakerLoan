'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, setToken, getToken } from './api';

export type Role = 'STUDENT' | 'LOAN_DESK' | 'SAFETY_OFFICER' | 'FINANCE_OFFICER' | 'IT_ADMIN';

export interface User {
  id: string;
  universityId: string;
  idType: 'STUDENT_ID' | 'STAFF_ID';
  name: string;
  email: string;
  role: Role;
}

interface AuthState {
  user: User | null;
  loading: boolean;
  login(universityId: string, password: string): Promise<User>;
  logout(): void;
  /** true if the user has one of the roles (IT Admin always passes, like the API). */
  hasRole(...roles: Role[]): boolean;
}

const AuthContext = createContext<AuthState | null>(null);

export const ROLE_LABEL: Record<Role, string> = {
  STUDENT: 'Student',
  LOAN_DESK: 'Loan-Desk Worker',
  SAFETY_OFFICER: 'Safety Officer',
  FINANCE_OFFICER: 'Finance Officer',
  IT_ADMIN: 'IT Admin',
};

/** Where each role lands after login. */
export const HOME_BY_ROLE: Record<Role, string> = {
  STUDENT: '/items',
  LOAN_DESK: '/desk',
  SAFETY_OFFICER: '/items',
  FINANCE_OFFICER: '/finance/fines',
  IT_ADMIN: '/admin',
};

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!getToken()) return setLoading(false);
    api<User>('/auth/me')
      .then(setUser)
      .catch(() => setToken(null))
      .finally(() => setLoading(false));
  }, []);

  const login = useCallback(async (universityId: string, password: string) => {
    const res = await api<{ accessToken: string; user: User }>('/auth/login', {
      method: 'POST',
      json: { universityId, password },
    });
    setToken(res.accessToken);
    setUser(res.user);
    return res.user;
  }, []);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
  }, []);

  const hasRole = useCallback(
    (...roles: Role[]) => !!user && (user.role === 'IT_ADMIN' || roles.includes(user.role)),
    [user],
  );

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, hasRole }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
