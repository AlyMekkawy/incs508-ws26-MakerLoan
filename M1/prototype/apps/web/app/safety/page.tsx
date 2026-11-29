'use client';

import { ReqTag } from '@/lib/ui';
import { useCallback, useEffect, useState } from 'react';
import { api, apiGet } from '@/lib/api';
import { User } from '@/lib/auth';
import { Item } from '@/lib/items';
import RequireRole from '@/components/RequireRole';

interface SafetyRecord {
  id: string;
  universityId: string;
  userName: string;
  itemId: string;
  itemName: string;
  recordedByName?: string;
  recordedByUniversityId?: string;
  recordedAt: string;
}

export default function SafetyPage() {
  return (
    <RequireRole roles={['SAFETY_OFFICER']}>
      <SafetyManager />
    </RequireRole>
  );
}

function SafetyManager() {
  const [queryId, setQueryId] = useState('');
  const [user, setUser] = useState<Pick<
    User,
    'id' | 'universityId' | 'idType' | 'name' | 'role'
  > | null>(null);
  const [safetyItems, setSafetyItems] = useState<Item[]>([]);
  const [selectedItemId, setSelectedItemId] = useState<string>('');
  const [isTrained, setIsTrained] = useState<boolean | null>(null);
  const [records, setRecords] = useState<SafetyRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Load safety-required items and recent records
  const loadInitialData = useCallback(async () => {
    try {
      const [items, recs] = await Promise.all([
        api<Item[]>('/items'),
        api<SafetyRecord[]>('/safety-trainings'),
      ]);
      const required = items.filter((it) => it.requiresSafetyBriefing);
      setSafetyItems(required);
      if (required.length > 0) {
        setSelectedItemId(required[0].id);
      }
      setRecords(recs);
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message });
    }
  }, []);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  // Check if current user is trained on selected item
  const checkTrainingStatus = useCallback(async (uId: string, itemId: string) => {
    if (!uId || !itemId) {
      setIsTrained(null);
      return;
    }
    try {
      const results = await api<SafetyRecord[]>(
        `/safety-trainings?universityId=${encodeURIComponent(uId)}&itemId=${encodeURIComponent(itemId)}`,
      );
      setIsTrained(results.length > 0);
    } catch {
      setIsTrained(null);
    }
  }, []);

  useEffect(() => {
    if (user && selectedItemId) {
      checkTrainingStatus(user.universityId, selectedItemId);
    } else {
      setIsTrained(null);
    }
  }, [user, selectedItemId, checkTrainingStatus]);

  async function searchUser(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    setUser(null);
    setIsTrained(null);
    const trimmed = queryId.trim();
    if (!trimmed) return;

    setLoading(true);
    try {
      const found = await apiGet<Pick<User, 'id' | 'universityId' | 'idType' | 'name' | 'role'>>(
        '/safety-trainings/lookup',
        { universityId: trimmed },
      );
      setUser(found);
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message });
    } finally {
      setLoading(false);
    }
  }

  async function handleRecordTraining() {
    if (!user || !selectedItemId) return;
    setMsg(null);
    setLoading(true);
    try {
      const res = await api<SafetyRecord>('/safety-trainings', {
        method: 'POST',
        json: { universityId: user.universityId, itemId: selectedItemId },
      });
      setMsg({
        ok: true,
        text: `Safety training recorded for ${user.name} (${user.universityId}) on ${res.itemName}.`,
      });
      setIsTrained(true);
      const recs = await api<SafetyRecord[]>('/safety-trainings');
      setRecords(recs);
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message });
    } finally {
      setLoading(false);
    }
  }

  const selectedItem = safetyItems.find((it) => it.id === selectedItemId);

  return (
    <>
      <h1>
        Safety training <ReqTag ids="R14 R15" />
      </h1>
      <p className="muted">
        Record and verify completed safety briefings and training for equipment requiring safety
        qualification.
      </p>

      {msg && (
        <p className={msg.ok ? 'notice' : 'error'} role="alert">
          {msg.text}
        </p>
      )}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
          gap: 24,
          marginTop: 24,
        }}
      >
        {/* Verification and Recording Card */}
        <section style={{ border: '1px solid var(--border, #ccc)', borderRadius: 8, padding: 20 }}>
          <h2>Record Safety Training</h2>
          <form className="stack" onSubmit={searchUser}>
            <label>
              <strong>Search Student / Staff by University ID</strong>
              <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                <input
                  placeholder="e.g. S1001, S1002"
                  value={queryId}
                  onChange={(e) => setQueryId(e.target.value)}
                  required
                />
                <button type="submit" disabled={loading}>
                  {loading ? 'Searching…' : 'Search'}
                </button>
              </div>
            </label>
          </form>

          {user && (
            <div
              style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid var(--border, #eee)' }}
            >
              <p>
                <strong>User:</strong> {user.name} (<code>{user.universityId}</code>, {user.role})
              </p>

              <label style={{ display: 'block', marginTop: 12 }}>
                <strong>Select Safety-Required Item:</strong>
                <select
                  style={{ width: '100%', marginTop: 4 }}
                  value={selectedItemId}
                  onChange={(e) => setSelectedItemId(e.target.value)}
                >
                  {safetyItems.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} ({item.category})
                    </option>
                  ))}
                </select>
              </label>

              {/* Training Status Indicator */}
              <div
                style={{
                  marginTop: 16,
                  padding: 12,
                  borderRadius: 6,
                  background: isTrained ? '#e6f4ea' : '#fce8e6',
                }}
              >
                {isTrained === true && (
                  <p style={{ margin: 0, color: '#137333', fontWeight: 600 }}>
                    ✔ User is TRAINED on {selectedItem?.name}.
                  </p>
                )}
                {isTrained === false && (
                  <p style={{ margin: 0, color: '#c5221f', fontWeight: 600 }}>
                    ⚠ User is NOT trained on {selectedItem?.name}.
                  </p>
                )}
                {isTrained === null && (
                  <p style={{ margin: 0 }} className="muted">
                    Checking training status…
                  </p>
                )}
              </div>

              <div style={{ marginTop: 16 }}>
                <button
                  type="button"
                  className="btn"
                  onClick={handleRecordTraining}
                  disabled={loading || isTrained === true}
                >
                  {isTrained === true ? 'Already Trained' : 'Record training'}
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Safety-Required Items Summary */}
        <section style={{ border: '1px solid var(--border, #ccc)', borderRadius: 8, padding: 20 }}>
          <h2>Safety-Required Items ({safetyItems.length})</h2>
          <p className="muted" style={{ fontSize: '0.9em' }}>
            These items strictly require completed safety training before any borrow request is
            accepted (R15).
          </p>
          <ul style={{ paddingLeft: 20, margin: '12px 0' }}>
            {safetyItems.map((item) => (
              <li key={item.id} style={{ marginBottom: 6 }}>
                <strong>{item.name}</strong>{' '}
                <span className="muted">
                  ({item.category}, max {item.maxBorrowDays}d)
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* Recent Training Records Table */}
      <section style={{ marginTop: 32 }}>
        <h2>Recent Safety Training Records</h2>
        {records.length === 0 ? (
          <p className="muted">No safety training records found.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>University ID</th>
                <th>Name</th>
                <th>Item Qualified</th>
                <th>Recorded By</th>
                <th>Date & Time</th>
              </tr>
            </thead>
            <tbody>
              {records.map((r) => (
                <tr key={r.id}>
                  <td>
                    <code>{r.universityId}</code>
                  </td>
                  <td>{r.userName}</td>
                  <td>
                    <strong>{r.itemName}</strong>
                  </td>
                  <td>{r.recordedByName || r.recordedByUniversityId || 'Safety Officer'}</td>
                  <td>{new Date(r.recordedAt).toLocaleString('en-GB')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
