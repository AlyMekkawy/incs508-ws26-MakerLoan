'use client';

import { ReqTag } from '@/lib/ui';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { StatusBadge } from '@/components/ui/StatusBadge';

interface RequestItem {
  id: string;
  itemId: string;
  itemName: string;
  itemStatus?: string;
  startDate: string;
  endDate: string;
  status: string;
  decisionReason?: string;
  createdAt: string;
}

export default function MyRequestsPage() {
  const { user, loading } = useAuth();
  const [requests, setRequests] = useState<RequestItem[]>([]);
  const [fetching, setFetching] = useState(true);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function loadRequests() {
    try {
      const list = await api<RequestItem[]>('/requests/mine');
      setRequests(list);
    } catch (err: any) {
      setMsg({ ok: false, text: err.message });
    } finally {
      setFetching(false);
    }
  }

  useEffect(() => {
    if (user) loadRequests();
  }, [user]);

  async function cancelRequest(id: string) {
    if (!confirm('Are you sure you want to cancel this request?')) return;
    try {
      await api(`/requests/${id}/cancel`, { method: 'POST' });
      setMsg({ ok: true, text: 'Request cancelled.' });
      loadRequests();
    } catch (err: any) {
      setMsg({ ok: false, text: err.message });
    }
  }

  if (loading) return <p className="muted">Loading…</p>;
  if (!user) {
    return (
      <div>
        <h1>My requests</h1>
        <p>
          Please <Link href="/login">log in</Link> to view your requests.
        </p>
      </div>
    );
  }

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h1>
          My requests <ReqTag ids="R08 R10" />
        </h1>
        <Link href="/requests/new" className="btn">
          + New request
        </Link>
      </div>

      {msg && (
        <p className={msg.ok ? 'notice' : 'error'} role="alert">
          {msg.text}
        </p>
      )}

      {fetching ? (
        <p className="muted">Loading requests…</p>
      ) : requests.length === 0 ? (
        <p className="muted">You have no borrow requests yet.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Item</th>
              <th>Period</th>
              <th>Status</th>
              <th>Details</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {requests.map((r) => (
              <tr key={r.id}>
                <td>
                  <strong>{r.itemName}</strong>
                </td>
                <td>
                  {new Date(r.startDate).toLocaleDateString('en-GB')} –{' '}
                  {new Date(r.endDate).toLocaleDateString('en-GB')}
                </td>
                <td>
                  <StatusBadge status={r.status} />
                </td>
                <td>
                  {r.status === 'DENIED' && r.decisionReason && (
                    <span style={{ color: '#c5221f' }}>Reason: {r.decisionReason}</span>
                  )}
                  {r.status === 'APPROVED' && (
                    <span style={{ color: '#137333' }}>Ready for collection at Loan Desk</span>
                  )}
                </td>
                <td>
                  {r.status === 'PENDING' && (
                    <button
                      type="button"
                      onClick={() => cancelRequest(r.id)}
                      style={{ fontSize: '0.85em', padding: '4px 8px' }}
                    >
                      Cancel
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
