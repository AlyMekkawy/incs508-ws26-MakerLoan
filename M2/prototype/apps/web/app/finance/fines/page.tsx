'use client';

import { ReqTag } from '@/lib/ui';
import { useCallback, useEffect, useState } from 'react';
import { api, apiPost } from '@/lib/api';
import RequireRole from '@/components/RequireRole';
import { Button } from '@/components/ui';
import { days, Fine, formatDate, formatDay } from '@/lib/fines';

/** R12, R19, R20: Finance Officers record the full payment (amount + date) of a fine; the borrow block lifts once no unpaid fine is left. */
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
  const [today, setToday] = useState('');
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

  useEffect(() => {
    api<{ now: string }>('/demo/clock')
      .then((c) => setToday(c.now.slice(0, 10)))
      .catch(() => undefined);
  }, []);

  async function onPay(fine: Fine, amountEgp: number, paidAt: string) {
    setBusyId(fine.id);
    setMsg(null);
    try {
      await apiPost<Fine>(`/fines/${fine.id}/pay`, { amountEgp, paidAt });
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
        Fines <ReqTag ids="R12 R13 R19 R20" />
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
                    <>
                      Paid {f.paidAmountEgp} EGP on {formatDay(f.paidAt)}
                    </>
                  ) : (
                    <PayForm
                      fine={f}
                      today={today}
                      busy={busyId === f.id}
                      disabled={!!busyId}
                      onPay={onPay}
                    />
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

interface PayFormProps {
  fine: Fine;
  today: string;
  busy: boolean;
  disabled: boolean;
  onPay: (fine: Fine, amountEgp: number, paidAt: string) => void;
}

/** R19: amount and date; the API rejects anything but the full amount (partial, excess). */
function PayForm({ fine, today, busy, disabled, onPay }: PayFormProps) {
  const [amount, setAmount] = useState(String(fine.amountEgp));
  const [date, setDate] = useState('');

  return (
    <form
      style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}
      onSubmit={(e) => {
        e.preventDefault();
        onPay(fine, Number(amount), date || today);
      }}
    >
      <input
        aria-label={`Amount paid by ${fine.borrowerUniversityId} (EGP)`}
        type="number"
        min={0}
        required
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
      />
      <input
        aria-label={`Payment date for ${fine.borrowerUniversityId}`}
        type="date"
        value={date || today}
        onChange={(e) => setDate(e.target.value)}
      />
      <Button type="submit" loading={busy} disabled={disabled}>
        Record payment
      </Button>
    </form>
  );
}
