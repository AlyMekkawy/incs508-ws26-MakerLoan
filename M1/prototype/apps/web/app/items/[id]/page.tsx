'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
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
  }, [id, loading]);

  if (error) return <p className="error">{error}</p>;
  if (!item) return <p className="muted">Loading…</p>;

  return (
    <>
      <p>
        <Link href="/items">← Catalogue</Link>
      </p>
      <h1>{item.name}</h1>
      <p>
        <StatusBadge status={item.status} />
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
