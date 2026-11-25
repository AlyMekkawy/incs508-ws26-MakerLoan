'use client';

import { ReqTag } from '@/lib/ui';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import RequireRole from '@/components/RequireRole';
import { StatusBadge } from '@/components/ui/StatusBadge';

interface RequestItem {
  id: string;
  itemId: string;
  itemName: string;
  userId: string;
  universityId: string;
  userName?: string;
  startDate: string;
  endDate: string;
  status: string;
  decisionReason?: string;
  createdAt: string;
}

export default function DeskRequestsPage() {
  return (
    <RequireRole roles={['LOAN_DESK']}>
      <DeskRequests />
    </RequireRole>
  );
}

function DeskRequests() {
  const [requests, setRequests] = useState<RequestItem[]>([]);
  const [filter, setFilter] = useState<string>('PENDING');
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [denyId, setDenyId] = useState<string | null>(null);
  const [denyReason, setDenyReason] = useState<string>('');

  const loadRequests = useCallback(async () => {
    try {
      const url = filter === 'ALL' ? '/requests' : `/requests?status=${filter}`;
      const list = await api<RequestItem[]>(url);
      setRequests(list);
    } catch (err: any) {
      setMsg({ ok: false, text: err.message });
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  async function handleApprove(id: string) {
    setMsg(null);
    try {
      await api(`/requests/${id}/approve`, { method: 'POST' });
      setMsg({
        ok: true,
        text: 'Request approved. Item is now RESERVED and borrower has been notified.',
      });
      loadRequests();
    } catch (err: any) {
      setMsg({ ok: false, text: err.message });
    }
  }

  async function handleDeny(e: React.FormEvent) {
    e.preventDefault();
    if (!denyId) return;
    setMsg(null);
    try {
      await api(`/requests/${denyId}/deny`, {
        method: 'POST',
        json: { reason: denyReason },
      });
      setMsg({ ok: true, text: 'Request denied and borrower has been notified.' });
      setDenyId(null);
      setDenyReason('');
      loadRequests();
    } catch (err: any) {
      setMsg({ ok: false, text: err.message });
    }
  }

  return (
    <>
      <h1>
        Borrow requests <ReqTag ids="R10" />
      </h1>
      <p className="muted">
        Review pending requests from students. Approving sets the item to RESERVED. Denying notifies
        the student.
      </p>

      {msg && (
        <p className={msg.ok ? 'notice' : 'error'} role="alert">
          {msg.text}
        </p>
      )}

      <div style={{ display: 'flex', gap: 8, margin: '16px 0' }}>
        <button
          type="button"
          onClick={() => setFilter('PENDING')}
          style={{ fontWeight: filter === 'PENDING' ? 700 : 400 }}
        >
          Pending
        </button>
        <button
          type="button"
          onClick={() => setFilter('APPROVED')}
          style={{ fontWeight: filter === 'APPROVED' ? 700 : 400 }}
        >
          Approved
        </button>
        <button
          type="button"
          onClick={() => setFilter('DENIED')}
          style={{ fontWeight: filter === 'DENIED' ? 700 : 400 }}
        >
          Denied
        </button>
        <button
          type="button"
          onClick={() => setFilter('ALL')}
          style={{ fontWeight: filter === 'ALL' ? 700 : 400 }}
        >
          All
        </button>
      </div>

      {loading ? (
        <p className="muted">Loading requests…</p>
      ) : requests.length === 0 ? (
        <p className="muted">No {filter.toLowerCase()} requests.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Borrower</th>
              <th>Item</th>
              <th>Period</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {requests.map((r) => (
              <tr key={r.id}>
                <td>
                  <strong>{r.userName || r.universityId}</strong> (<code>{r.universityId}</code>)
                </td>
                <td>{r.itemName}</td>
                <td>
                  {new Date(r.startDate).toLocaleDateString('en-GB')} –{' '}
                  {new Date(r.endDate).toLocaleDateString('en-GB')}
                </td>
                <td>
                  <StatusBadge status={r.status} />
                </td>
                <td>
                  {r.status === 'PENDING' && (
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        onClick={() => handleApprove(r.id)}
                        style={{
                          fontSize: '0.85em',
                          background: '#137333',
                          color: '#fff',
                          border: 'none',
                          borderRadius: 4,
                          padding: '4px 8px',
                        }}
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDenyId(r.id);
                          setDenyReason('');
                        }}
                        style={{
                          fontSize: '0.85em',
                          background: '#c5221f',
                          color: '#fff',
                          border: 'none',
                          borderRadius: 4,
                          padding: '4px 8px',
                        }}
                      >
                        Deny
                      </button>
                    </div>
                  )}
                  {r.status === 'DENIED' && r.decisionReason && (
                    <span className="muted">Reason: {r.decisionReason}</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {/* Deny Reason Modal / Form */}
      {denyId && (
        <div
          style={{
            marginTop: 24,
            padding: 16,
            border: '1px solid #fad2cf',
            background: '#fffbfa',
            borderRadius: 8,
          }}
        >
          <h3>Deny Request</h3>
          <form className="stack" onSubmit={handleDeny}>
            <label>
              Reason for denial
              <input
                placeholder="e.g. Item reserved for scheduled lab or missing requirements"
                value={denyReason}
                onChange={(e) => setDenyReason(e.target.value)}
                required
              />
            </label>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="submit" style={{ background: '#c5221f', color: '#fff' }}>
                Confirm denial
              </button>
              <button type="button" onClick={() => setDenyId(null)}>
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
