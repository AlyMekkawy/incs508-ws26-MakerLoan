'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatDate } from '@/lib/fines';
import { ReqTag, resetServerClock } from '@/lib/ui';

interface ClockState {
  enabled?: boolean;
  now: string;
  offsetHours: number;
  remindersSent?: number;
  markedOverdue?: number;
  finesUpdated?: number;
}

const STEPS: [string, number][] = [
  ['+1 hour', 1],
  ['+12 hours', 12],
  ['+1 day', 24],
  ['+3 days', 72],
  ['+1 week', 168],
];

/** P3-05: the demo clock, to show reminders (R11), overdue marking (R12) and fines (R13) live. */
export default function DemoClockPage() {
  const { user } = useAuth();
  const [clock, setClock] = useState<ClockState | null>(null);
  const [last, setLast] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(() => api<ClockState>('/demo/clock').then(setClock), []);
  useEffect(() => {
    load().catch((e) => setError(e.message));
  }, [load]);

  async function advance(label: string, hours: number) {
    setError('');
    try {
      const r = await api<ClockState>('/demo/advance-time', { method: 'POST', json: { hours } });
      setClock((c) => ({ ...c, ...r }));
      resetServerClock();
      setLast(
        `${label}: ${r.remindersSent} reminder(s) sent, ${r.markedOverdue} loan(s) marked overdue, ${r.finesUpdated} fine(s) updated.`,
      );
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function reset() {
    setError('');
    try {
      await api('/demo/reset-time', { method: 'POST' });
      resetServerClock();
      await load();
      setLast('Clock back to real time. Fines already charged keep their amount.');
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <>
      <h1>
        Demo clock <ReqTag ids="R11 R12 R13" />
      </h1>
      <p className="muted">
        Moves the system clock forward so the 4-day and 12-hour reminders, overdue marking and fines
        can be shown without waiting. Checks run immediately after each step (and every minute
        anyway). Disabled in production.
      </p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {clock && (
        <p>
          System time: <strong data-testid="demo-now">{formatDate(clock.now)}</strong>
          {clock.offsetHours > 0 && <> ({clock.offsetHours} h ahead of real time)</>}
        </p>
      )}
      {clock?.enabled === false ? (
        <p className="error">The demo clock is disabled on this server.</p>
      ) : !user ? (
        <p>
          Please <Link href="/login">log in</Link> to move the clock.
        </p>
      ) : (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {STEPS.map(([label, hours]) => (
            <button key={label} onClick={() => advance(label, hours)}>
              {label}
            </button>
          ))}
          <button onClick={reset}>Reset to real time</button>
        </div>
      )}
      {last && <p role="status">{last}</p>}
      <p className="muted">
        Then check <Link href="/fines">My fines</Link>, the in-app notifications and the simulated
        email inbox.
      </p>
    </>
  );
}
