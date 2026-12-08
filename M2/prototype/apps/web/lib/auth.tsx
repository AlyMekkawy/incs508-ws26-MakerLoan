'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, setToken, getToken, UNAUTHORIZED_EVENT } from './api';

export type Role = 'STUDENT' | 'LOAN_DESK' | 'SAFETY_OFFICER' | 'FINANCE_OFFICER' | 'IT_ADMIN';

export const ROLES: Role[] = [
  'STUDENT',
  'LOAN_DESK',
  'SAFETY_OFFICER',
  'FINANCE_OFFICER',
  'IT_ADMIN',
];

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
  /** true while the signed-in user is the dev mock (NEXT_PUBLIC_MOCK_ROLE), not a real login. */
  isMock: boolean;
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

/** Fake users matching the seed accounts, used only by the dev mock below. */
const MOCK_USERS: Record<Role, User> = {
  STUDENT: mock('S1001', 'STUDENT_ID', 'Sara Student', 'STUDENT'),
  LOAN_DESK: mock('T2001', 'STAFF_ID', 'Laila LoanDesk', 'LOAN_DESK'),
  SAFETY_OFFICER: mock('T2002', 'STAFF_ID', 'Samir Safety', 'SAFETY_OFFICER'),
  FINANCE_OFFICER: mock('T2003', 'STAFF_ID', 'Fatma Finance', 'FINANCE_OFFICER'),
  IT_ADMIN: mock('T2004', 'STAFF_ID', 'Adel Admin', 'IT_ADMIN'),
};

function mock(universityId: string, idType: User['idType'], name: string, role: Role): User {
  return {
    id: `mock-${universityId}`,
    universityId,
    idType,
    name,
    email: `${universityId.toLowerCase()}@uni.example`,
    role,
  };
}

/**
 * Dev-only stand-in user while nobody is logged in.
 * Set NEXT_PUBLIC_MOCK_ROLE=LOAN_DESK (etc.) in apps/web/.env.local and restart `npm run dev`.
 * Only the UI is fooled: the mock has no token, so the API still answers 401/403 (R03).
 * Never active in production builds.
 */
export function getMockUser(): User | null {
  if (process.env.NODE_ENV === 'production') return null;
  const role = process.env.NEXT_PUBLIC_MOCK_ROLE as Role | undefined;
  return role && ROLES.includes(role) ? MOCK_USERS[role] : null;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [realUser, setRealUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const mockUser = getMockUser();

  useEffect(() => {
    if (!getToken()) return setLoading(false);
    api<User>('/auth/me')
      .then(setRealUser)
      .catch(() => setToken(null))
      .finally(() => setLoading(false));
  }, []);

  const login = useCallback(async (universityId: string, password: string) => {
    const res = await api<{ accessToken: string; user: User }>('/auth/login', {
      method: 'POST',
      json: { universityId, password },
    });
    setToken(res.accessToken);
    setRealUser(res.user);
    return res.user;
  }, []);

  const logout = useCallback(() => {
    setToken(null);
    setRealUser(null);
  }, []);

  // token expired or was rejected somewhere in the app → drop the session
  useEffect(() => {
    const onUnauthorized = () => setRealUser(null);
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, []);

  const user = realUser ?? mockUser;

  const hasRole = useCallback(
    (...roles: Role[]) => !!user && (user.role === 'IT_ADMIN' || roles.includes(user.role)),
    [user],
  );

  return (
    <AuthContext.Provider
      value={{ user, loading, isMock: !realUser && !!mockUser, login, logout, hasRole }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

/**
 * The one function pages should use to ask "who is signed in?".
 * Returns the real user after login, or the dev mock user (see getMockUser) when set.
 */
export function useCurrentUser() {
  const { user, loading, hasRole, isMock } = useAuth();
  return { user, loading, hasRole, isMock };
}
