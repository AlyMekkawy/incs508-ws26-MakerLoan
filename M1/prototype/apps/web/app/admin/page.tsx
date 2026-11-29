'use client';

import { ReqTag } from '@/lib/ui';
import { useCallback, useEffect, useState } from 'react';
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
  const [staffList, setStaffList] = useState<User[]>([]);
  const [role, setRole] = useState<Role>('STUDENT');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const loadStaff = useCallback(async () => {
    try {
      const all = await api<User[]>('/users');
      setStaffList(all.filter((u) => u.idType === 'STAFF_ID'));
    } catch {
      /* handled on search/action */
    }
  }, []);

  useEffect(() => {
    loadStaff();
  }, [loadStaff]);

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

  function selectUser(u: User) {
    setMsg(null);
    setQuery(u.universityId);
    setFound(u);
    setRole(u.role);
  }

  async function save() {
    if (!found) return;
    try {
      const u = await api<User>(`/users/${found.id}/role`, { method: 'PATCH', json: { role } });
      setFound(u);
      setMsg({
        ok: true,
        text: `${u.universityId} is now ${ROLE_LABEL[u.role]}.`,
      });
      await loadStaff();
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
              {role === 'FINANCE_OFFICER' && (
                <option value="FINANCE_OFFICER" disabled>
                  Finance Officer (current role)
                </option>
              )}
              {(['STUDENT', 'LOAN_DESK', 'SAFETY_OFFICER', 'IT_ADMIN'] as const).map((r) => (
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
      {staffList.length > 0 && (
        <section style={{ marginTop: 32 }}>
          <h2>Staff accounts</h2>
          <table>
            <thead>
              <tr>
                <th>University ID</th>
                <th>Name</th>
                <th>Role</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {staffList.map((u) => (
                <tr key={u.id}>
                  <td>
                    <code>{u.universityId}</code>
                  </td>
                  <td>{u.name}</td>
                  <td>{ROLE_LABEL[u.role]}</td>
                  <td>
                    <button
                      type="button"
                      className="button secondary"
                      onClick={() => selectUser(u)}
                    >
                      Select
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </>
  );
}
