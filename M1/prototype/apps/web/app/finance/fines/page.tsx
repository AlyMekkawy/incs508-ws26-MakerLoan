'use client';

import { ReqTag } from '@/lib/ui';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import RequireRole from '@/components/RequireRole';
import { Button } from '@/components/ui';
import { days, Fine, formatDate, formatDay } from '@/lib/fines';

/** R12: Finance Officers list unpaid fines and record fine payment completion to lift borrow blocks. */
export default function FinanceFinesPage() {
  return (
    <RequireRole roles={['FINANCE_OFFICER']}>
      <FinanceFines />
    </RequireRole>
  );
}

type Show = 'unpaid' | 'paid' | 'all';

function FinanceFines() {
  const [show, setShow] = useState<Show>('unpaid');
  const [borrower, setBorrower] = useState('');
  const [fines, setFines] = useState<Fine[] | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const refresh = useCallback(async () => {
    const params = new URLSearchParams();
    if (show !== 'all') params.set('status', show);
    if (borrower.trim()) params.set('borrowerUniversityId', borrower.trim());
    setFines(await api<Fine[]>(`/fines?${params}`));
  }, [show, borrower]);

  useEffect(() => {
    const t = setTimeout(() => refresh().catch((e) => setMsg({ ok: false, text: e.message })), 200);
    return () => clearTimeout(t);
  }, [refresh]);

  async function onPay(fine: Fine) {
    setBusyId(fine.id);
    setMsg(null);
    try {
      await api<Fine>(`/fines/${fine.id}/pay`, { method: 'POST' });
      setMsg({
        ok: true,
        text: `Fine payment recorded for ${fine.borrowerUniversityId}. They can make borrow requests again unless other fines are unpaid.`,
      });
      await refresh();
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <h1>
        Fines <ReqTag ids="R12 R13" />
      </h1>
      {msg && (
        <p className={msg.ok ? '' : 'error'} role="alert">
          {msg.text}
        </p>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
        <select aria-label="Show" value={show} onChange={(e) => setShow(e.target.value as Show)}>
          <option value="unpaid">Unpaid</option>
          <option value="paid">Paid</option>
          <option value="all">All</option>
        </select>
        <input
          aria-label="Borrower university ID"
          placeholder="Borrower university ID"
          value={borrower}
          onChange={(e) => setBorrower(e.target.value)}
        />
      </div>

      {!fines ? (
        <p className="muted">Loading…</p>
      ) : fines.length === 0 ? (
        <p className="muted">No {show === 'all' ? '' : show} fines.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Borrower</th>
              <th>Item</th>
              <th>Was due</th>
              <th>Late</th>
              <th>Fine</th>
              <th>Payment</th>
            </tr>
          </thead>
          <tbody>
            {fines.map((f) => (
              <tr key={f.id}>
                <td>
                  <strong>{f.borrowerUniversityId}</strong>
                  <div className="muted">{f.borrowerName}</div>
                </td>
                <td>
                  {f.itemName}
                  <div className="muted">{f.returnedAt ? 'Returned' : 'Still out'}</div>
                </td>
                <td>{formatDate(f.dueAt)}</td>
                <td>{days(f.lateDays)}</td>
                <td>
                  <strong>{f.amountEgp} EGP</strong>
                </td>
                <td>
                  {f.paid ? (
                    <>Paid on {formatDay(f.paidAt)}</>
                  ) : (
                    <Button
                      type="button"
                      loading={busyId === f.id}
                      disabled={!!busyId}
                      onClick={() => onPay(f)}
                    >
                      Record payment
                    </Button>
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
