'use client';

import { ReqTag, DueBadge } from '@/lib/ui';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { days, Fine, formatDate, formatDay, unpaidTotal } from '@/lib/fines';

/** R12, R13: the borrower's overdue items, fine amounts and whether new requests are blocked. */
export default function MyFinesPage() {
  const { user, loading } = useAuth();
  const [fines, setFines] = useState<Fine[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user) return;
    api<Fine[]>('/fines/mine').then(setFines, (e) => setError(e.message));
  }, [user]);

  if (loading) return <p className="muted">Loading…</p>;
  if (!user)
    return (
      <p>
        Please <Link href="/login">log in</Link> to see your fines.
      </p>
    );

  const owed = fines ? unpaidTotal(fines) : 0;

  return (
    <>
      <h1>
        My fines <ReqTag ids="R12 R13" />
      </h1>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {fines && owed > 0 && (
        <div className="banner blocked" role="alert" data-testid="blocked-banner">
          You owe <strong>{owed} EGP</strong> in overdue fines. New borrow requests are blocked
          until a Finance Officer records your payment.
        </div>
      )}
      {fines && owed === 0 && (
        <div className="banner clear" data-testid="not-blocked-banner">
          You have no unpaid fines. You can make borrow requests.
        </div>
      )}

      <p className="muted">
        Fines (P4): 100 EGP for the first late day, plus 50 EGP for each additional late day. Any
        started late day counts as a full day.
      </p>

      {!fines ? (
        !error && <p className="muted">Loading…</p>
      ) : fines.length === 0 ? (
        <p className="muted">No overdue items.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Item</th>
              <th>Was due</th>
              <th>Returned</th>
              <th>Late</th>
              <th>Fine</th>
              <th>Payment</th>
            </tr>
          </thead>
          <tbody>
            {fines.map((f) => (
              <tr key={f.id} className={f.paid ? '' : 'overdue'}>
                <td>{f.itemName}</td>
                <td>
                  {formatDate(f.dueAt)} {f.dueAt && !f.returnedAt && <DueBadge dueAt={f.dueAt} />}
                </td>
                <td>{f.returnedAt ? formatDate(f.returnedAt) : <strong>Not yet</strong>}</td>
                <td>{days(f.lateDays)}</td>
                <td>
                  <strong>{f.amountEgp} EGP</strong>
                  {!f.returnedAt && !f.paid && (
                    <div className="muted">grows daily until returned</div>
                  )}
                </td>
                <td>
                  {f.paid ? (
                    <>
                      Paid {f.paidAmount} {f.paidCurrency} on {formatDay(f.paidAt)}
                    </>
                  ) : (
                    <span className="error">Unpaid</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
