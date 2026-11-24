'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiGet, apiPost } from './api';
import { useAuth } from './auth';

/** From GET /notifications (R10, R11). */
export interface AppNotification {
  id: string;
  userId: string;
  type: string;
  message: string;
  read: boolean;
  readAt?: string;
  createdAt: string;
}

/** From GET /outbox: what would have been emailed. No real email is sent. */
export interface OutboxEmail {
  id: string;
  toUserId: string;
  subject: string;
  body: string;
  createdAt: string;
}

/** Fired on window after notifications are marked read, so the bell refreshes at once. */
export const NOTIFICATIONS_CHANGED = 'makerloan:notifications-changed';
const POLL_MS = 15_000;

const changed = () => window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED));

export async function markRead(id: string) {
  const n = await apiPost<AppNotification>(`/notifications/${id}/read`);
  changed();
  return n;
}

export async function markAllRead() {
  await apiPost('/notifications/read-all');
  changed();
}

/** Unread count for the bell: polls every 15 s while signed in, and on NOTIFICATIONS_CHANGED. */
export function useUnreadCount(): number {
  const { user } = useAuth();
  const [count, setCount] = useState(0);

  const refresh = useCallback(() => {
    apiGet<{ count: number }>('/notifications/unread-count').then(
      (r) => setCount(r.count),
      () => {
        /* offline or signed out: keep the last value; the next poll retries */
      },
    );
  }, []);

  useEffect(() => {
    if (!user) {
      setCount(0);
      return;
    }
    refresh();
    const timer = setInterval(refresh, POLL_MS);
    window.addEventListener(NOTIFICATIONS_CHANGED, refresh);
    window.addEventListener('focus', refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener(NOTIFICATIONS_CHANGED, refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [user, refresh]);

  return count;
}
