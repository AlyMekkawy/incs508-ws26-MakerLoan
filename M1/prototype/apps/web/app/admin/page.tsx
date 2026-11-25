'use client';

import { ReqTag } from '@/lib/ui';
import { useState } from 'react';
import { api } from '@/lib/api';
import { ROLE_LABEL, Role, User, useAuth } from '@/lib/auth';
import RequireRole from '@/components/RequireRole';

export default function AdminPage() {
  return (
    <RequireRole roles={['IT_ADMIN']}>
      <RoleAssignment />
    </RequireRole>
  );
}

function RoleAssignment() {
  const { user: me } = useAuth();
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<User | null>(null);
  const [role, setRole] = useState<Role>('STUDENT');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function search(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    setFound(null);
    try {
      const [u] = await api<User[]>(`/users?universityId=${encodeURIComponent(query.trim())}`);
      if (!u) return setMsg({ ok: false, text: `No user with university ID ${query}.` });
      setFound(u);
      setRole(u.role);
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message });
    }
  }

  async function save() {
    if (!found) return;
    try {
      const u = await api<User>(`/users/${found.id}/role`, { method: 'PATCH', json: { role } });
      setFound(u);
      setMsg({
        ok: true,
        text: `${u.universityId} is now ${ROLE_LABEL[u.role]}. Takes effect on their next login.`,
      });
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message });
    }
  }

  return (
    <>
      <h1>
        Role assignment <ReqTag ids="R04 R03" />
      </h1>
      <form className="stack" onSubmit={search}>
        <label>
          University ID
          <input value={query} onChange={(e) => setQuery(e.target.value)} required />
        </label>
        <button>Search</button>
      </form>
      {found && (
        <section style={{ marginTop: 24 }}>
          <p>
            <strong>{found.name}</strong> ({found.universityId},{' '}
            {found.idType === 'STAFF_ID' ? 'staff ID' : 'student ID'}) — current role:{' '}
            <strong>{ROLE_LABEL[found.role]}</strong>
          </p>
          {found.idType === 'STUDENT_ID' && (
            <p className="muted">Student IDs always keep the Student role.</p>
          )}
          <div style={{ display: 'flex', gap: 8 }}>
            <select
              aria-label="New role"
              value={role}
              onChange={(e) => setRole(e.target.value as Role)}
            >
              {(Object.keys(ROLE_LABEL) as Role[]).map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABEL[r]}
                </option>
              ))}
            </select>
            <button onClick={save} disabled={role === found.role || found.id === me?.id}>
              Save role
            </button>
          </div>
        </section>
      )}
      {msg && (
        <p className={msg.ok ? '' : 'error'} role="alert">
          {msg.text}
        </p>
      )}
    </>
  );
}
