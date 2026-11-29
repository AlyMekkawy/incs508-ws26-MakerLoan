'use client';

import Link from 'next/link';
import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Item, STATUS_LABEL, StatusBadge, ItemStatus } from '@/lib/items';
import { categoryIcon, ReqTag } from '@/lib/ui';

export default function CataloguePageWrapper() {
  return (
    <Suspense fallback={<p className="muted">Loading…</p>}>
      <CataloguePage />
    </Suspense>
  );
}

function CataloguePage() {
  const { loading } = useAuth();
  const searchParams = useSearchParams();
  const urlCategory = searchParams.get('category') ?? '';
  const [items, setItems] = useState<Item[] | null>(null);
  const [categories, setCategories] = useState<string[]>([]);
  const [q, setQ] = useState('');
  const [category, setCategory] = useState(urlCategory);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    api<string[]>('/items/categories').then(setCategories, () => {});
  }, []);

  useEffect(() => {
    setCategory(urlCategory);
  }, [urlCategory]);

  useEffect(() => {
    if (loading) return; // wait so the token (if any) is sent
    const params = new URLSearchParams(
      Object.entries({ q, category, status }).filter(([, v]) => v),
    );
    const t = setTimeout(() => {
      api<Item[]>(`/items?${params}`).then(
        (r) => {
          setItems(r);
          setError('');
        },
        (e) => setError(e.message),
      );
    }, 200);
    return () => clearTimeout(t);
  }, [q, category, status, loading]);

  return (
    <>
      <h1>
        Equipment catalogue <ReqTag ids="R06 R07" />
      </h1>
      <div className="filters">
        <input
          aria-label="Search by name"
          placeholder="Search by name"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <select
          aria-label="Category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Any status</option>
          {(Object.keys(STATUS_LABEL) as ItemStatus[]).map((s) => (
            <option key={s} value={s}>
              {STATUS_LABEL[s]}
            </option>
          ))}
        </select>
      </div>
      {error && <p className="error">{error}</p>}
      {!items ? (
        <p className="muted">Loading…</p>
      ) : items.length === 0 ? (
        <p className="muted">No items match.</p>
      ) : (
        <ul className="item-grid">
          {items.map((it) => (
            <li key={it.id} className="item-card">
              <div className="item-card-top">
                <span className="category-icon" aria-hidden="true">
                  {categoryIcon(it.category)}
                </span>
                <span className="item-category">{it.category}</span>
              </div>
              <Link href={`/items/${it.id}`} className="item-name">
                {it.name}
              </Link>
              <div className="item-tags">
                <StatusBadge status={it.status} />
                {it.requiresSafetyBriefing && (
                  <span className="tag tag-warn">⚠ Safety briefing</span>
                )}
              </div>
              <div className="item-card-foot">
                <span className="muted">Max {it.maxBorrowDays} d</span>
                {it.status === 'AVAILABLE' ? (
                  <Link href={`/requests/new?itemId=${it.id}`} className="btn small">
                    Request
                  </Link>
                ) : (
                  <Link href={`/items/${it.id}`} className="btn small ghost">
                    Details
                  </Link>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
