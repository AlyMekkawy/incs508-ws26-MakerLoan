'use client';

import { ReqTag } from '@/lib/ui';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { HOME_BY_ROLE, useAuth } from '@/lib/auth';

// R01: only the ID types listed in P1.
const ID_TYPES = [
  { value: 'STUDENT_ID', label: 'Student ID' },
  { value: 'STAFF_ID', label: 'Staff ID' },
];

export default function SignupPage() {
  const { login } = useAuth();
  const router = useRouter();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    setBusy(true);
    setError('');
    try {
      await api('/auth/register', { method: 'POST', json: body });
      const user = await login(body.universityId, body.password);
      router.push(HOME_BY_ROLE[user.role]);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h1>
        Sign up <ReqTag ids="R01" />
      </h1>
      <form className="stack" onSubmit={onSubmit}>
        <label>
          ID type
          <select name="idType" required defaultValue="STUDENT_ID">
            {ID_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          ID number
          <input name="universityId" required />
        </label>
        <label>
          Full name
          <input name="name" required autoComplete="name" />
        </label>
        <label>
          Email
          <input name="email" type="email" required autoComplete="email" />
        </label>
        <label>
          Password (at least 8 characters)
          <input
            name="password"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
          />
        </label>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button disabled={busy}>{busy ? 'Creating account…' : 'Create account'}</button>
      </form>
    </>
  );
}
