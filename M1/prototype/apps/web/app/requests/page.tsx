'use client';

import { ReqTag } from '@/lib/ui';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { StatusBadge } from '@/components/ui/StatusBadge';

interface MyRequest {
  id: string;
  itemId: string;
  itemName?: string;
  startDate: string;
  endDate: string;
  status: 'PENDING' | 'APPROVED' | 'DENIED' | 'CANCELLED' | 'FULFILLED';
  decisionReason?: string;
  createdAt: string;
}

const date = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { timeZone: 'UTC' });

/** What the borrower should know about each status (R08, R10). */
function decision(r: MyRequest) {
  switch (r.status) {
    case 'PENDING':
      return <span className="muted">Waiting for the Loan Desk</span>;
    case 'APPROVED':
      return <span>Approved — collect it from the Loan Desk</span>;
    case 'DENIED':
      return (
        <span data-testid="decision-reason">Denied: {r.decisionReason || 'no reason given'}</span>
      );
    case 'CANCELLED':
      return <span className="muted">Cancelled by the Loan Desk (not picked up)</span>;
    case 'FULFILLED':
      return <span className="muted">Picked up</span>;
  }
}

export default function MyRequestsPage() {
  const { user, loading } = useAuth();
  const [requests, setRequests] = useState<MyRequest[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user) return;
    api<MyRequest[]>('/requests/mine').then(setRequests, (e) => setError(errorMessage(e)));
  }, [user]);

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

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {!requests && !error ? (
        <p className="muted">Loading requests…</p>
      ) : requests?.length === 0 ? (
        <p className="muted">
          You have no borrow requests yet. Find something in the{' '}
          <Link href="/items">catalogue</Link>.
        </p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Item</th>
              <th>Period</th>
              <th>Requested on</th>
              <th>Status</th>
              <th>Decision</th>
            </tr>
          </thead>
          <tbody>
            {requests?.map((r) => (
              <tr key={r.id}>
                <td>
                  <Link href={`/items/${r.itemId}`}>{r.itemName ?? 'Item'}</Link>
                </td>
                <td>
                  {date(r.startDate)} – {date(r.endDate)}
                </td>
                <td>{date(r.createdAt)}</td>
                <td>
                  <StatusBadge status={r.status} />
                </td>
                <td>{decision(r)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
