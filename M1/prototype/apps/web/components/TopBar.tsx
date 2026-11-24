'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ROLE_LABEL, useAuth } from '@/lib/auth';
import NotificationBell from './NotificationBell';

export default function TopBar({
  menuOpen,
  onToggleMenu,
}: {
  menuOpen: boolean;
  onToggleMenu(): void;
}) {
  const { user, logout, isMock } = useAuth();
  const router = useRouter();

  return (
    <header className="topbar">
      <button
        className="menu-toggle"
        aria-label={menuOpen ? 'Close menu' : 'Open menu'}
        aria-expanded={menuOpen}
        aria-controls="sidebar"
        onClick={onToggleMenu}
      >
        ☰
      </button>
      <Link href="/" className="brand">
        MakerLoan
      </Link>
      <div className="who">
        {user ? (
          <>
            <NotificationBell />
            {/* R02: the signed-in university ID is always visible */}
            <span data-testid="header-university-id">
              <strong>{user.universityId}</strong> ·{' '}
              {user.idType === 'STAFF_ID' && user.role === 'STUDENT'
                ? 'Staff (no role assigned yet)'
                : ROLE_LABEL[user.role]}
            </span>
            {isMock ? (
              <span className="badge tone-warn" title="NEXT_PUBLIC_MOCK_ROLE is set">
                Mock user
              </span>
            ) : (
              <button
                className="button secondary"
                onClick={() => {
                  logout();
                  router.push('/login');
                }}
              >
                Log out
              </button>
            )}
            {isMock && <Link href="/login">Log in</Link>}
          </>
        ) : (
          <>
            <Link href="/login">Log in</Link>
            <Link href="/signup">Sign up</Link>
          </>
        )}
      </div>
    </header>
  );
}
