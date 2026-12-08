'use client';

import { ReqTag } from '@/lib/ui';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api, API_URL } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Item, StatusBadge } from '@/lib/items';

export default function ItemDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { loading, user } = useAuth();
  const [item, setItem] = useState<Item | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (loading) return;
    let active = true;
    let poll: ReturnType<typeof setInterval> | undefined;
    let sequence = 0;
    setItem(null);
    setError('');
    async function refresh() {
      const version = ++sequence;
      try {
        const loaded = await api<Item>(`/items/${id}`);
        if (active && version === sequence) {
          setItem(loaded);
          setError('');
        }
      } catch (e) {
        if (active && version === sequence) setError((e as Error).message);
      }
    }
    void refresh();
    const es = new EventSource(`${API_URL}/items/${id}/stream`);
    es.onopen = refresh;
    es.onmessage = refresh;
    es.onerror = () => {
      es.close();
      poll ??= setInterval(refresh, 2000);
    };

    return () => {
      active = false;
      es.close();
      clearInterval(poll);
    };
  }, [id, loading, user]);

  if (error) return <p className="error">{error}</p>;
  if (!item) return <p className="muted">Loading…</p>;

  return (
    <>
      <p>
        <Link href="/items">← Catalogue</Link>
      </p>
      <h1>
        {item.name} <ReqTag ids="R06 R09" />
      </h1>
      <p>
        <StatusBadge status={item.status} />{' '}
        <span className="muted" data-testid="last-updated">
          Last updated {new Date(item.updatedAt).toLocaleTimeString()}
        </span>
      </p>
      <dl>
        <dt>Category</dt>
        <dd>{item.category}</dd>
        <dt>Maximum borrow period</dt>
        <dd>
          {item.maxBorrowDays} day{item.maxBorrowDays === 1 ? '' : 's'}
        </dd>
        {/* The API only sends GPS to IT Admins. */}
        {item.gpsLat !== undefined && item.gpsLng !== undefined && (
          <>
            <dt>GPS location (IT Admin only)</dt>
            <dd data-testid="item-gps">
              {item.gpsLat.toFixed(5)}, {item.gpsLng.toFixed(5)}
            </dd>
          </>
        )}
      </dl>
      {item.status === 'AVAILABLE' && (
        <Link href={`/requests/new?itemId=${item.id}`} className="btn">
          Request this item
        </Link>
      )}
    </>
  );
}
