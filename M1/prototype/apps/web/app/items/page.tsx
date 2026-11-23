'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Item, STATUS_LABEL, StatusBadge, ItemStatus } from '@/lib/items';

export default function CataloguePage() {
  const { loading } = useAuth();
  const [items, setItems] = useState<Item[] | null>(null);
  const [categories, setCategories] = useState<string[]>([]);
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    api<string[]>('/items/categories').then(setCategories, () => {});
  }, []);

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
      <h1>Catalogue</h1>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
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
        <table>
          <thead>
            <tr>
              <th>Item</th>
              <th>Category</th>
              <th>Status</th>
              <th>Safety briefing</th>
            </tr>
          </thead>
          <tbody>
            {items.map((it) => (
              <tr key={it.id}>
                <td>
                  <Link href={`/items/${it.id}`}>{it.name}</Link>
                </td>
                <td>{it.category}</td>
                <td>
                  <StatusBadge status={it.status} />
                </td>
                <td>{it.requiresSafetyBriefing ? 'Required' : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
