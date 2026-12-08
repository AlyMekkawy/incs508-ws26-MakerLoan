'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ROLE_LABEL, useAuth } from '@/lib/auth';
import { useEffect, useState } from 'react';
import { REQ_TAGS_KEY, ReqTag } from '@/lib/ui';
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
  const [showReq, setShowReqState] = useState(true);

  useEffect(() => {
    try {
      setShowReqState(localStorage.getItem(REQ_TAGS_KEY) !== '1');
    } catch {
      // storage blocked (private mode): keep the in-memory setting
    }
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle('hide-req', !showReq);
  }, [showReq]);
  function setShowReq(on: boolean) {
    setShowReqState(on);
    try {
      localStorage.setItem(REQ_TAGS_KEY, on ? '0' : '1');
    } catch {
      // storage blocked (private mode): keep the in-memory setting
    }
  }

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
        <span className="brand-mark" aria-hidden="true">
          ML
        </span>
        MakerLoan
      </Link>
      <div className="who">
        <button
          className="req-toggle"
          aria-pressed={showReq}
          title="Show which requirement (R01–R15) each part of the page demonstrates"
          onClick={() => setShowReq(!showReq)}
        >
          R-tags {showReq ? 'on' : 'off'}
        </button>
        {user ? (
          <>
            <NotificationBell />
            {/* R02: the signed-in university ID is always visible */}
            <span data-testid="header-university-id" className="who-id">
              <strong>{user.universityId}</strong> ·{' '}
              {user.idType === 'STAFF_ID' && user.role === 'STUDENT'
                ? 'Staff (no role assigned yet)'
                : ROLE_LABEL[user.role]}{' '}
              <ReqTag ids="R02" />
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
