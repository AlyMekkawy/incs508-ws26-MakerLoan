'use client';

import { ReqTag } from '@/lib/ui';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api, API_URL, getToken } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Item, SAFETY_NOTICE, StatusBadge } from '@/lib/items';

export default function ItemDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { loading } = useAuth();
  const [item, setItem] = useState<Item | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (loading) return;
    api<Item>(`/items/${id}`).then(setItem, (e) => setError(e.message));

    // R09: live updates via Server-Sent Events; if the stream fails, poll every 2 s.
    const token = getToken();
    const es = new EventSource(
      `${API_URL}/items/${id}/stream${token ? `?token=${encodeURIComponent(token)}` : ''}`,
    );
    let poll: ReturnType<typeof setInterval> | undefined;
    es.onmessage = (e) => setItem(JSON.parse(e.data));
    es.onerror = () => {
      es.close();
      poll ??= setInterval(() => api<Item>(`/items/${id}`).then(setItem, () => {}), 2000);
    };
    return () => {
      es.close();
      clearInterval(poll);
    };
  }, [id, loading]);

  if (error) return <p className="error">{error}</p>;
  if (!item) return <p className="muted">Loading…</p>;

  return (
    <>
      <p>
        <Link href="/items">← Catalogue</Link>
      </p>
      <h1>
        {item.name} <ReqTag ids="R06 R07 R09" />
      </h1>
      <p>
        <StatusBadge status={item.status} />{' '}
        <span className="muted" data-testid="last-updated">
          Last updated {new Date(item.updatedAt).toLocaleTimeString()}
        </span>
      </p>
      {item.requiresSafetyBriefing && (
        <p className="notice" role="note" data-testid="safety-notice">
          ⚠ {SAFETY_NOTICE}
        </p>
      )}
      <dl>
        <dt>Category</dt>
        <dd>{item.category}</dd>
        <dt>Maximum borrow period</dt>
        <dd>
          {item.maxBorrowDays} day{item.maxBorrowDays === 1 ? '' : 's'}
        </dd>
        <dt>Where it can be used</dt>
        <dd>{item.takeHome ? 'Can be taken home' : 'Makerspace only'}</dd>
        {/* The API only sends GPS to Safety Officers and IT Admins. */}
        {item.gpsLat !== undefined && item.gpsLng !== undefined && (
          <>
            <dt>GPS location (Safety Officer only)</dt>
            <dd data-testid="item-gps">
              {item.gpsLat.toFixed(5)}, {item.gpsLng.toFixed(5)}
            </dd>
          </>
        )}
      </dl>
      {item.status === 'AVAILABLE' && (
        // Member 2's request form (P3) reads ?itemId=
        <Link href={`/requests/new?itemId=${item.id}`} className="btn">
          Request this item
        </Link>
      )}
    </>
  );
}
