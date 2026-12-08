'use client';

import Link from 'next/link';
import { useUnreadCount } from '@/lib/notifications';

/** Top-bar bell with the unread count; opens /notifications (R10, R11). */
export default function NotificationBell() {
  const unread = useUnreadCount();
  const label = unread ? `Notifications, ${unread} unread` : 'Notifications, none unread';

  return (
    <Link
      href="/notifications"
      className="bell"
      aria-label={label}
      title={label}
      data-testid="bell"
    >
      <span aria-hidden="true">🔔</span>
      {unread > 0 && (
        <span className="bell-count" data-testid="bell-count">
          {unread > 99 ? '99+' : unread}
        </span>
      )}
    </Link>
  );
}
