'use client';

import { useCallback, useEffect, useState } from 'react';
import RequireRole from '@/components/RequireRole';
import { Button } from '@/components/ui';
import { apiGet, apiPatch } from '@/lib/api';
import { ItemCosts, parseEgp } from '@/lib/finance';
import { Item } from '@/lib/items';
import { ReqTag } from '@/lib/ui';

type CostItem = Item & ItemCosts;

/** R16: Finance Officers record purchase cost, purchase date and replacement cost (EGP) per item. */
export default function EquipmentCostsPage() {
  return (
    <RequireRole roles={['FINANCE_OFFICER']}>
      <EquipmentCosts />
    </RequireRole>
  );
}

function EquipmentCosts() {
  const [items, setItems] = useState<CostItem[] | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      setItems(await apiGet<CostItem[]>('/items'));
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const replace = (updated: CostItem) =>
    setItems((list) => list?.map((i) => (i.id === updated.id ? updated : i)) ?? null);

  return (
    <>
      <h1>
        Equipment costs <ReqTag ids="R16" />
      </h1>
      {msg && (
        <p className={msg.ok ? '' : 'error'} role="alert">
          {msg.text}
        </p>
      )}
      {!items ? (
        <p className="muted">Loading…</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Item</th>
              <th>Purchase cost (EGP)</th>
              <th>Purchase date</th>
              <th>Replacement cost (EGP)</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <CostRow key={item.id} item={item} onSaved={replace} onMessage={setMsg} />
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}

interface RowProps {
  item: CostItem;
  onSaved: (item: CostItem) => void;
  onMessage: (msg: { ok: boolean; text: string }) => void;
}

/** Emptying a field that has a saved value clears it (null); one that was never set is left out. */
const cleared = (saved?: number | string | null) => (saved == null ? undefined : null);

function CostRow({ item, onSaved, onMessage }: RowProps) {
  const [purchase, setPurchase] = useState(String(item.purchaseCostEgp ?? ''));
  const [date, setDate] = useState(item.purchaseDate ?? '');
  const [replacement, setReplacement] = useState(String(item.replacementCostEgp ?? ''));
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    try {
      const updated = await apiPatch<CostItem>(`/items/${item.id}/costs`, {
        purchaseCostEgp: parseEgp(purchase) ?? cleared(item.purchaseCostEgp),
        purchaseDate: date || cleared(item.purchaseDate),
        replacementCostEgp: parseEgp(replacement) ?? cleared(item.replacementCostEgp),
      });
      onSaved(updated);
      onMessage({ ok: true, text: `Costs saved for ${item.name}.` });
    } catch (e) {
      onMessage({ ok: false, text: `${item.name}: ${(e as Error).message}` });
    } finally {
      setBusy(false);
    }
  }

  return (
    <tr>
      <td>
        <strong>{item.name}</strong>
        <div className="muted">{item.category}</div>
      </td>
      <td>
        <input
          aria-label={`Purchase cost of ${item.name}`}
          type="number"
          min={0}
          value={purchase}
          onChange={(e) => setPurchase(e.target.value)}
        />
      </td>
      <td>
        <input
          aria-label={`Purchase date of ${item.name}`}
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
      </td>
      <td>
        <input
          aria-label={`Replacement cost of ${item.name}`}
          type="number"
          min={0}
          value={replacement}
          onChange={(e) => setReplacement(e.target.value)}
        />
      </td>
      <td>
        <Button type="button" loading={busy} disabled={busy} onClick={save}>
          Save
        </Button>
      </td>
    </tr>
  );
}
