'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Item } from '@/lib/items';
import { categoryIcon, ReqTag } from '@/lib/ui';

/** Landing page: live availability per category, visible without signing in (BG2, R06). */
export default function Home() {
  const { user, loading } = useAuth();
  const [items, setItems] = useState<Item[] | null>(null);

  useEffect(() => {
    if (!loading) api<Item[]>('/items').then(setItems, () => setItems([]));
  }, [loading]);

  const byCategory = new Map<string, { total: number; free: number }>();
  for (const it of items ?? []) {
    const c = byCategory.get(it.category) ?? { total: 0, free: 0 };
    c.total++;
    if (it.status === 'AVAILABLE') c.free++;
    byCategory.set(it.category, c);
  }
  const free = (items ?? []).filter((i) => i.status === 'AVAILABLE').length;

  return (
    <>
      <section className="hero">
        <p className="eyebrow">University Makerspace · Equipment loans</p>
        <h1>Check it. Request it. Make it.</h1>
        <p className="lede">
          See what is on the shelf right now and request equipment without walking to the loan desk.
          Safety-relevant tools are only handed out to people with a recorded briefing.
        </p>
        <div className="hero-actions">
          <Link href="/items" className="btn">
            Browse equipment
          </Link>
          {!user && (
            <Link href="/login" className="btn ghost">
              Log in
            </Link>
          )}
        </div>
      </section>

      <h2>
        Live availability <ReqTag ids="R06" />
      </h2>
      {!items ? (
        <p className="muted">Loading…</p>
      ) : (
        <>
          <p className="muted">
            <strong>{free}</strong> of {items.length} items available right now.
          </p>
          <ul className="category-grid">
            {[...byCategory].map(([cat, c]) => (
              <li key={cat}>
                <Link href={`/items?category=${encodeURIComponent(cat)}`} className="category-tile">
                  <span className="category-icon" aria-hidden="true">
                    {categoryIcon(cat)}
                  </span>
                  <span className="category-name">{cat}</span>
                  <span className={`tag ${c.free ? 'tag-ok' : 'tag-bad'}`}>
                    {c.free}/{c.total} free
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
