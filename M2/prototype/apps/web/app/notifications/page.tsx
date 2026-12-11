'use client';

import { ReqTag } from '@/lib/ui';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { apiGet, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatDate } from '@/lib/fines';
import { AppNotification, markAllRead, markRead } from '@/lib/notifications';
import { Button, Column, DataTable, humanize, StatusBadge, useToast } from '@/components/ui';

const TONE: Record<string, 'ok' | 'bad' | 'warn' | 'info'> = {
  REQUEST_APPROVED: 'ok',
  REQUEST_DENIED: 'bad',
  RESERVATION_CANCELLED: 'bad',
  RETURN_REMINDER: 'warn',
  OVERDUE: 'bad',
  FINE_PAID: 'ok',
};

/** R10, R11: the signed-in user's notifications (request decisions, reminders, fines). */
export default function NotificationsPage() {
  const { user, loading } = useAuth();
  const toast = useToast();
  const [list, setList] = useState<AppNotification[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    () =>
      apiGet<AppNotification[]>('/notifications').then(
        (l) => {
          setList(l);
          setError('');
        },
        (e) => setError(errorMessage(e)),
      ),
    [],
  );

  useEffect(() => {
    if (!user) return;
    load();
    // New reminders can arrive while the page is open (the bell polls; follow it).
    const timer = setInterval(load, 15_000);
    return () => clearInterval(timer);
  }, [user, load]);

  async function readOne(n: AppNotification) {
    try {
      const updated = await markRead(n.id);
      setList((l) => l?.map((x) => (x.id === n.id ? updated : x)) ?? l);
    } catch (e) {
      toast.error(e);
    }
  }

  async function readAll() {
    setBusy(true);
    try {
      await markAllRead();
      await load();
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <p className="muted">Loading…</p>;
  if (!user)
    return (
      <p>
        Please <Link href="/login">log in</Link> to see your notifications.
      </p>
    );

  const unread = list?.filter((n) => !n.read).length ?? 0;
  const columns: Column<AppNotification>[] = [
    {
      key: 'type',
      header: 'Type',
      width: '160px',
      render: (n) => (
        <StatusBadge status={n.type} label={humanize(n.type)} tone={TONE[n.type] ?? 'info'} />
      ),
    },
    {
      key: 'message',
      header: 'Message',
      render: (n) => (n.read ? n.message : <strong>{n.message}</strong>),
    },
    {
      key: 'createdAt',
      header: 'Received',
      width: '170px',
      render: (n) => formatDate(n.createdAt),
    },
    {
      key: 'action',
      header: '',
      width: '110px',
      align: 'right',
      render: (n) =>
        n.read ? (
          <span className="muted">Read</span>
        ) : (
          <Button variant="secondary" onClick={() => readOne(n)}>
            Mark read
          </Button>
        ),
    },
  ];

  return (
    <>
      <h1>
        Notifications <ReqTag ids="R10 R11" />
      </h1>
      <p className="muted">
        Decisions on your borrow requests and return reminders (4 days and 12 hours before the
        deadline). Each one is also sent to your <Link href="/outbox">simulated email inbox</Link>.
      </p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {unread > 0 && (
        <p>
          <Button variant="secondary" loading={busy} onClick={readAll}>
            Mark all {unread} as read
          </Button>
        </p>
      )}
      <DataTable
        columns={columns}
        rows={list}
        rowKey={(n) => n.id}
        loading={!list && !error}
        empty="No notifications yet."
        rowClassName={(n) => (n.read ? undefined : 'unread')}
        caption="Your notifications"
      />
    </>
  );
}
