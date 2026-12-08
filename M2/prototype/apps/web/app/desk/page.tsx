'use client';

import { ReqTag, DueBadge, useServerOffset } from '@/lib/ui';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { Item } from '@/lib/items';
import RequireRole from '@/components/RequireRole';
import { Fine } from '@/lib/fines';

interface Loan {
  id: string;
  itemId: string;
  itemName?: string;
  borrowerUniversityId: string;
  checkedOutAt: string;
  dueAt: string;
  status: 'ACTIVE' | 'RETURNED' | 'OVERDUE';
}

export default function DeskPage() {
  return (
    <RequireRole roles={['LOAN_DESK']}>
      <Desk />
    </RequireRole>
  );
}

function Desk() {
  const [loans, setLoans] = useState<Loan[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [fineByLoan, setFineByLoan] = useState<Record<string, Fine>>({});
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const offset = useServerOffset();

  const refresh = useCallback(async () => {
    const [all, its, fines] = await Promise.all([
      api<Loan[]>('/loans'),
      api<Item[]>('/items'),
      api<Fine[]>('/fines?status=unpaid'), // R13: current fine per overdue loan (F4)
    ]);
    setLoans(all.filter((l) => l.status !== 'RETURNED'));
    setItems(its);
    setFineByLoan(Object.fromEntries(fines.map((f) => [f.loanId, f])));
  }, []);

  useEffect(() => {
    refresh().catch((e) => setMsg({ ok: false, text: e.message }));
  }, [refresh]);

  async function run(action: () => Promise<string>) {
    setBusy(true);
    setMsg(null);
    try {
      setMsg({ ok: true, text: await action() });
      await refresh();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  function onCheckout(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = Object.fromEntries(new FormData(form)) as Record<string, string>;
    run(async () => {
      const loan = await api<Loan>('/loans/checkout', {
        method: 'POST',
        json: { borrowerUniversityId: f.borrowerUniversityId, itemId: f.itemId },
      });
      form.reset();
      return `Checked out ${loan.itemName} to ${loan.borrowerUniversityId}, due ${fmt(loan.dueAt)}.`;
    });
  }

  function onReturn(loan: Loan) {
    run(async () => {
      await api(`/loans/${loan.id}/return`, { method: 'POST' });
      return `Returned ${loan.itemName} from ${loan.borrowerUniversityId}.`;
    });
  }

  const now = Date.now() + (offset ?? 0);
  const s = search.trim().toLowerCase();
  const shown = loans.filter(
    (l) =>
      !s ||
      l.borrowerUniversityId.toLowerCase().includes(s) ||
      (l.itemName ?? '').toLowerCase().includes(s),
  );
  const checkoutable = items.filter((i) => i.status !== 'BORROWED');

  return (
    <>
      <h1>
        Loan Desk <ReqTag ids="R05 R02" />
      </h1>
      {msg && (
        <p className={msg.ok ? '' : 'error'} role="alert">
          {msg.text}
        </p>
      )}

      <h2>Check out</h2>
      <form className="stack" onSubmit={onCheckout}>
        <label>
          Borrower university ID
          <input name="borrowerUniversityId" required disabled={busy} />
        </label>
        <label>
          Item
          <select name="itemId" required defaultValue="" disabled={busy}>
            <option value="" disabled>
              Choose an item
            </option>
            {checkoutable.map((i) => (
              <option key={i.id} value={i.id}>
                {i.name} {i.status === 'RESERVED' ? '(reserved — approved borrower only)' : ''}
              </option>
            ))}
          </select>
        </label>
        <button disabled={busy}>{busy ? 'Working…' : 'Check out'}</button>
      </form>

      <h2>Active loans</h2>
      <input
        aria-label="Search loans by borrower ID or item name"
        placeholder="Search by borrower ID or item name"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        style={{ marginBottom: 8 }}
      />
      {shown.length === 0 ? (
        <p className="muted">No active loans.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Item</th>
              <th>Borrower</th>
              <th>Checked out</th>
              <th>Due</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {shown.map((l) => {
              const overdue = l.status === 'OVERDUE' || Date.parse(l.dueAt) < now;
              return (
                <tr key={l.id} className={overdue ? 'overdue' : ''}>
                  <td>{l.itemName}</td>
                  <td>{l.borrowerUniversityId}</td>
                  <td>{fmt(l.checkedOutAt)}</td>
                  <td>
                    {fmt(l.dueAt)} <DueBadge dueAt={l.dueAt} />
                    {fineByLoan[l.id] && (
                      <div className="error">Fine so far: {fineByLoan[l.id].amountEgp} EGP</div>
                    )}
                  </td>
                  <td>
                    <button disabled={busy} onClick={() => onReturn(l)}>
                      Record return
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </>
  );
}

const fmt = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
