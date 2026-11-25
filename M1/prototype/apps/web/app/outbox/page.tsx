'use client';

import { ReqTag } from '@/lib/ui';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { apiGet, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatDate } from '@/lib/fines';
import { OutboxEmail } from '@/lib/notifications';

/** Simulated email inbox: every email MakerLoan would have sent to the signed-in user. */
export default function OutboxPage() {
  const { user, loading } = useAuth();
  const [emails, setEmails] = useState<OutboxEmail[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user) return;
    apiGet<OutboxEmail[]>('/outbox').then(setEmails, (e) => setError(errorMessage(e)));
  }, [user]);

  if (loading) return <p className="muted">Loading…</p>;
  if (!user)
    return (
      <p>
        Please <Link href="/login">log in</Link> to see your simulated email inbox.
      </p>
    );

  return (
    <>
      <h1>
        Simulated email inbox <ReqTag ids="R10 R11" />
      </h1>
      <p className="muted">
        The prototype does not send real email. Every notification is also written here, exactly as
        it would have been emailed to <strong>{user.email}</strong>.
      </p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {!emails ? (
        !error && <p className="muted">Loading…</p>
      ) : emails.length === 0 ? (
        <p className="muted">No emails yet.</p>
      ) : (
        <ul className="outbox" data-testid="outbox">
          {emails.map((e) => (
            <li key={e.id}>
              <details>
                <summary>
                  <span className="outbox-subject">{e.subject}</span>
                  <span className="muted">{formatDate(e.createdAt)}</span>
                </summary>
                <div className="outbox-body">
                  <div className="muted">
                    From: MakerLoan &lt;no-reply@makerloan.example&gt; · To: {user.email}
                  </div>
                  <p>{e.body}</p>
                </div>
              </details>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
