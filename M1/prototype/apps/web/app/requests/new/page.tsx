'use client';

import { ReqTag } from '@/lib/ui';
import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Item, SAFETY_NOTICE, StatusBadge } from '@/lib/items';

export default function NewRequestPageWrapper() {
  return (
    <Suspense fallback={<p className="muted">Loading request form…</p>}>
      <NewRequestPage />
    </Suspense>
  );
}

function NewRequestPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const itemIdParam = searchParams.get('itemId');

  const { user, loading } = useAuth();
  const [items, setItems] = useState<Item[]>([]);
  const [selectedItemId, setSelectedItemId] = useState<string>(itemIdParam || '');
  const [startDate, setStartDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [rejectionReason, setRejectionReason] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    api<Item[]>('/items').then((list) => {
      const available = list.filter((i) => i.status === 'AVAILABLE');
      setItems(available);
      if (!selectedItemId && available.length > 0) {
        setSelectedItemId(available[0].id);
      }
    });
  }, [selectedItemId]);

  const selectedItem = items.find((i) => i.id === selectedItemId);

  // Set default end date based on item's maxBorrowDays
  useEffect(() => {
    if (selectedItem && startDate) {
      const start = new Date(startDate);
      const end = new Date(start.getTime() + selectedItem.maxBorrowDays * 24 * 60 * 60 * 1000);
      setEndDate(end.toISOString().slice(0, 10));
    }
  }, [selectedItem, startDate]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setRejectionReason(null);
    setSuccessMsg(null);
    if (!selectedItemId) return;

    setSubmitting(true);
    try {
      await api('/requests', {
        method: 'POST',
        json: {
          itemId: selectedItemId,
          startDate: new Date(startDate).toISOString(),
          endDate: new Date(endDate).toISOString(),
        },
      });
      setSuccessMsg('Your request has been submitted and is pending Loan Desk approval.');
      setTimeout(() => router.push('/requests'), 1500);
    } catch (err: any) {
      // P4-05: Make sure the UI shows the rejection reason clearly
      setRejectionReason(err.message || 'Request failed.');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <p className="muted">Loading…</p>;
  if (!user) {
    return (
      <div>
        <h1>Request Item</h1>
        <p>
          Please <Link href="/login">log in</Link> to make a borrow request.
        </p>
      </div>
    );
  }

  return (
    <>
      <p>
        <Link href="/items">← Back to catalogue</Link>
      </p>
      <h1>
        Request equipment <ReqTag ids="R08 R02 R12 R15" />
      </h1>

      {rejectionReason && (
        <div
          role="alert"
          style={{
            background: '#fce8e6',
            color: '#c5221f',
            border: '1px solid #fad2cf',
            borderRadius: 8,
            padding: 16,
            marginBottom: 20,
            fontWeight: 500,
          }}
          data-testid="rejection-reason"
        >
          <strong>Request Rejected:</strong>
          <p style={{ margin: '8px 0 0 0' }}>{rejectionReason}</p>
        </div>
      )}

      {successMsg && (
        <p className="notice" role="status" style={{ marginBottom: 20 }}>
          {successMsg}
        </p>
      )}

      <form className="stack" onSubmit={handleSubmit} style={{ maxWidth: 500 }}>
        <label>
          Item
          <select
            value={selectedItemId}
            onChange={(e) => setSelectedItemId(e.target.value)}
            disabled={submitting}
          >
            {items.map((i) => (
              <option key={i.id} value={i.id}>
                {i.name} ({i.category}) — max {i.maxBorrowDays} day
                {i.maxBorrowDays === 1 ? '' : 's'}
              </option>
            ))}
          </select>
        </label>

        {selectedItem && (
          <div
            style={{
              margin: '8px 0',
              padding: 12,
              border: '1px solid var(--border, #eee)',
              borderRadius: 6,
            }}
          >
            <p style={{ margin: 0 }}>
              Status: <StatusBadge status={selectedItem.status} /> | Max borrow:{' '}
              {selectedItem.maxBorrowDays} day(s)
            </p>
            {selectedItem.requiresSafetyBriefing && (
              <p style={{ margin: '8px 0 0 0', color: '#b06000', fontWeight: 600 }}>
                ⚠ {SAFETY_NOTICE}
              </p>
            )}
          </div>
        )}

        <label>
          Start date
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            required
            disabled={submitting}
          />
        </label>

        <label>
          End date
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            required
            disabled={submitting}
          />
        </label>

        <button type="submit" disabled={submitting || !selectedItemId}>
          {submitting ? 'Submitting…' : 'Submit request'}
        </button>
      </form>
    </>
  );
}
