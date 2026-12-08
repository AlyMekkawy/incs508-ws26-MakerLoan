'use client';

import { useCallback, useEffect, useState } from 'react';
import RequireRole from '@/components/RequireRole';
import { Button } from '@/components/ui';
import { apiGet } from '@/lib/api';
import { downloadCsv, PaymentRow, paymentQuery } from '@/lib/finance';
import { ReqTag } from '@/lib/ui';

/** R17: fine-payment report by payment date. R18: CSV export of the same rows. */
export default function PaymentsReportPage() {
  return (
    <RequireRole roles={['FINANCE_OFFICER']}>
      <PaymentsReport />
    </RequireRole>
  );
}

function PaymentsReport() {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [rows, setRows] = useState<PaymentRow[] | null>(null);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState(false);

  const load = useCallback(async () => {
    setError('');
    try {
      setRows(await apiGet<PaymentRow[]>('/fines/payments', paymentQuery(from, to)));
    } catch (e) {
      setRows(null);
      setError((e as Error).message);
    }
  }, [from, to]);

  useEffect(() => {
    void load();
  }, [load]);

  async function exportCsv() {
    setExporting(true);
    setError('');
    try {
      const csv = await apiGet<string>('/fines/payments/export', paymentQuery(from, to));
      downloadCsv('fine-payments.csv', csv);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setExporting(false);
    }
  }

  const total = (rows ?? []).reduce((sum, r) => sum + r.amountEgp, 0);

  return (
    <>
      <h1>
        Fine payments report <ReqTag ids="R17 R18" />
      </h1>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <div
        style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16, alignItems: 'end' }}
      >
        <label>
          Paid from
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label>
          Paid to
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
        <Button type="button" loading={exporting} disabled={exporting || !rows} onClick={exportCsv}>
          Export CSV
        </Button>
      </div>

      {!rows ? (
        !error && <p className="muted">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="muted">No payments in this period.</p>
      ) : (
        <table data-testid="payments-table">
          <thead>
            <tr>
              <th>University ID</th>
              <th>Amount (EGP)</th>
              <th>Payment date</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                <td>{r.borrowerUniversityId}</td>
                <td>{r.amountEgp}</td>
                <td>{r.paidAt}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th>Total</th>
              <th>{total}</th>
              <th />
            </tr>
          </tfoot>
        </table>
      )}
    </>
  );
}
