'use client';

import { ReqTag } from '@/lib/ui';
import { useCallback, useEffect, useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import RequireRole from '@/components/RequireRole';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Button, TextAreaField, useToast } from '@/components/ui';

interface DeskRequest {
  id: string;
  itemId: string;
  itemName?: string;
  itemStatus?: string;
  userId: string;
  universityId: string;
  userName?: string;
  startDate: string;
  endDate: string;
  status: string;
  decisionReason?: string;
  createdAt: string;
}

type Filter = 'PENDING' | 'APPROVED' | 'DENIED' | 'CANCELLED' | 'ALL';
const FILTERS: { value: Filter; label: string }[] = [
  { value: 'PENDING', label: 'Pending' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'DENIED', label: 'Denied' },
  { value: 'CANCELLED', label: 'Cancelled' },
  { value: 'ALL', label: 'All' },
];

const date = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { timeZone: 'UTC' });

export default function DeskRequestsPage() {
  return (
    <RequireRole roles={['LOAN_DESK']}>
      <DeskRequests />
    </RequireRole>
  );
}

function DeskRequests() {
  const toast = useToast();
  const [filter, setFilter] = useState<Filter>('PENDING');
  const [requests, setRequests] = useState<DeskRequest[] | null>(null);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [denyId, setDenyId] = useState<string | null>(null);
  const [denyReason, setDenyReason] = useState('');
  const [denyError, setDenyError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const query = filter === 'ALL' ? undefined : { status: filter };
      setRequests(await api<DeskRequest[]>('/requests', { query }));
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [filter]);

  useEffect(() => {
    setRequests(null);
    load();
  }, [load]);

  /** Runs one decision, shows the result and refreshes the list. */
  async function act(id: string, action: () => Promise<unknown>, success: string) {
    setBusyId(id);
    try {
      await action();
      toast.success(success);
      return true;
    } catch (e) {
      toast.error(e);
      return false;
    } finally {
      setBusyId(null);
      await load();
    }
  }

  const approve = (r: DeskRequest) =>
    act(
      r.id,
      () => api(`/requests/${r.id}/approve`, { method: 'POST' }),
      `Approved: ${r.itemName} is now RESERVED for ${r.universityId}, who has been notified.`,
    );

  async function deny(e: React.FormEvent, r: DeskRequest) {
    e.preventDefault();
    const reason = denyReason.trim();
    if (!reason) {
      setDenyError('A reason is required to deny a request.');
      return;
    }
    const ok = await act(
      r.id,
      () => api(`/requests/${r.id}/deny`, { method: 'POST', json: { reason } }),
      `Denied the request from ${r.universityId}, who has been notified.`,
    );
    if (ok) closeDeny();
  }

  function cancel(r: DeskRequest) {
    if (!confirm(`Cancel the approved request for ${r.itemName}? The item becomes AVAILABLE.`)) {
      return;
    }
    act(
      r.id,
      () => api(`/requests/${r.id}/cancel`, { method: 'POST' }),
      `Cancelled: ${r.itemName} is AVAILABLE again and ${r.universityId} has been notified.`,
    );
  }

  function openDeny(id: string) {
    setDenyId(id);
    setDenyReason('');
    setDenyError('');
  }

  function closeDeny() {
    setDenyId(null);
    setDenyReason('');
    setDenyError('');
  }

  return (
    <>
      <h1>
        Borrow requests <ReqTag ids="R10" />
      </h1>
      <p className="muted">
        Approving sets the item to RESERVED for the borrower. Denying needs a reason. Both notify
        the borrower, and decisions are final. An approved request nobody picked up can be
        cancelled, which makes the item available again.
      </p>

      <div role="tablist" style={{ display: 'flex', gap: 8, margin: '16px 0', flexWrap: 'wrap' }}>
        {FILTERS.map((f) => (
          <Button
            key={f.value}
            type="button"
            role="tab"
            aria-selected={filter === f.value}
            variant={filter === f.value ? 'primary' : 'secondary'}
            onClick={() => setFilter(f.value)}
          >
            {f.label}
          </Button>
        ))}
      </div>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {!requests && !error ? (
        <p className="muted">Loading requests…</p>
      ) : requests?.length === 0 ? (
        <p className="muted">No {filter === 'ALL' ? '' : `${filter.toLowerCase()} `}requests.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Borrower (university ID)</th>
              <th>Item</th>
              <th>Period</th>
              <th>Requested on</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {requests?.map((r) => (
              <tr key={r.id} data-testid={`request-${r.id}`}>
                <td>
                  <code>{r.universityId}</code>
                  {r.userName && <div className="muted">{r.userName}</div>}
                </td>
                <td>{r.itemName}</td>
                <td>
                  {date(r.startDate)} – {date(r.endDate)}
                </td>
                <td>{date(r.createdAt)}</td>
                <td>
                  <StatusBadge status={r.status} />
                </td>
                <td>
                  {r.status === 'PENDING' && denyId !== r.id && (
                    <div style={{ display: 'flex', gap: 6 }}>
                      <Button
                        type="button"
                        loading={busyId === r.id}
                        disabled={!!busyId}
                        onClick={() => approve(r)}
                      >
                        Approve
                      </Button>
                      <Button
                        type="button"
                        variant="danger"
                        disabled={!!busyId}
                        onClick={() => openDeny(r.id)}
                      >
                        Deny
                      </Button>
                    </div>
                  )}
                  {r.status === 'PENDING' && denyId === r.id && (
                    <form className="stack" onSubmit={(e) => deny(e, r)}>
                      <TextAreaField
                        label="Reason for denial"
                        rows={2}
                        value={denyReason}
                        onChange={(e) => {
                          setDenyReason(e.target.value);
                          setDenyError('');
                        }}
                        placeholder="e.g. Item booked for a scheduled lab"
                        error={denyError}
                        autoFocus
                      />
                      <div style={{ display: 'flex', gap: 6 }}>
                        <Button variant="danger" loading={busyId === r.id}>
                          Confirm denial
                        </Button>
                        <Button type="button" variant="secondary" onClick={closeDeny}>
                          Back
                        </Button>
                      </div>
                    </form>
                  )}
                  {r.status === 'APPROVED' && (
                    <Button
                      type="button"
                      variant="secondary"
                      loading={busyId === r.id}
                      disabled={!!busyId}
                      onClick={() => cancel(r)}
                    >
                      Cancel (not picked up)
                    </Button>
                  )}
                  {r.status === 'DENIED' && (
                    <span className="muted">Reason: {r.decisionReason}</span>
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
