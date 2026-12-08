'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import { isActive, NAV, visibleNav } from '@/lib/nav';

/** Menu built from lib/nav.ts. Entries the user's role may not use are hidden; the API still enforces it (R03). */
export default function Sidebar({ open, onNavigate }: { open: boolean; onNavigate(): void }) {
  const { user, hasRole } = useAuth();
  const pathname = usePathname() ?? '/';
  const groups = visibleNav(user, hasRole);
  const allHrefs = NAV.map((i) => i.href);

  return (
    <nav id="sidebar" className={`sidebar${open ? ' open' : ''}`} aria-label="Main menu">
      {groups.map((g) => (
        <div key={g.section} className="nav-group">
          <div className="nav-heading">{g.section}</div>
          <ul>
            {g.items.map((item) => (
              <li key={item.href}>
                {item.soon ? (
                  <span className="nav-link soon" aria-disabled="true" title="Coming soon">
                    {item.label} <small>soon</small>
                  </span>
                ) : (
                  <Link
                    href={item.href}
                    className={`nav-link${isActive(item.href, pathname, allHrefs) ? ' active' : ''}`}
                    aria-current={isActive(item.href, pathname, allHrefs) ? 'page' : undefined}
                    onClick={onNavigate}
                  >
                    {item.label}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}
