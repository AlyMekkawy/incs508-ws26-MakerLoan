'use client';

import { ReqTag, useServerToday } from '@/lib/ui';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { api, ApiError, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Item, SAFETY_NOTICE, StatusBadge } from '@/lib/items';
import { Button, SelectField, TextField, useToast } from '@/components/ui';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Dates are handled as YYYY-MM-DD (UTC), the same way the API reads them. */
const addDays = (iso: string, days: number) =>
  new Date(Date.parse(iso) + days * DAY_MS).toISOString().slice(0, 10);
const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);
const formatDate = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { timeZone: 'UTC' });
const plural = (n: number) => `${n} day${n === 1 ? '' : 's'}`;

type Field = 'item' | 'start' | 'end' | 'form';
type Errors = Partial<Record<Field, string>>;

/** Which field each API rejection code (POST /requests) belongs under. */
const FIELD_FOR_CODE: Record<string, Field> = {
  INVALID_ITEM: 'item',
  ITEM_UNAVAILABLE: 'item',
  SAFETY_TRAINING_REQUIRED: 'item',
  START_IN_PAST: 'start',
  INVALID_DATES: 'end',
  PERIOD_TOO_LONG: 'end',
  FINE_BLOCKED: 'form',
};

export default function NewRequestPageWrapper() {
  return (
    <Suspense fallback={<p className="muted">Loading request form…</p>}>
      <NewRequestPage />
    </Suspense>
  );
}

function NewRequestPage() {
  const router = useRouter();
  const toast = useToast();
  const itemIdParam = useSearchParams().get('itemId');
  const { user, loading } = useAuth();

  const [items, setItems] = useState<Item[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [itemId, setItemId] = useState(itemIdParam ?? '');
  // "Today" follows the API's demo clock, so the default start is not rejected after a time skip.
  const today = useServerToday();
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [blockedByFine, setBlockedByFine] = useState(false);

  // Load the catalogue once: available items, plus the one linked from the item page.
  useEffect(() => {
    api<Item[]>('/items').then(
      (list) => {
        const choices = list.filter((i) => i.status === 'AVAILABLE' || i.id === itemIdParam);
        setItems(choices);
        setItemId((current) => current || choices.find((i) => i.status === 'AVAILABLE')?.id || '');
      },
      (e) => setLoadError(errorMessage(e)),
    );
  }, [itemIdParam]);

  useEffect(() => {
    setStartDate((s) => (s && s < today ? today : s || today));
  }, [today]);

  const item = items?.find((i) => i.id === itemId);
  const latestEnd = item && startDate ? addDays(startDate, item.maxBorrowDays) : '';

  // Default the end date to the longest allowed period whenever item or start changes.
  useEffect(() => {
    if (latestEnd) setEndDate(latestEnd);
  }, [latestEnd]);

  // Live client-side checks; the API runs the same rules and has the final say.
  const liveErrors = useMemo<Errors>(() => {
    const e: Errors = {};
    if (item && item.status !== 'AVAILABLE') {
      e.item = `${item.name} is not available (currently ${item.status.toLowerCase()}).`;
    }
    if (!startDate) e.start = 'Choose a start date.';
    else if (startDate < today) e.start = 'The start date cannot be in the past.';

    if (!endDate) e.end = 'Choose an end date.';
    else if (startDate) {
      const days = daysBetween(startDate, endDate);
      if (days <= 0) e.end = 'The end date must be after the start date.';
      else if (item && days > item.maxBorrowDays) {
        e.end =
          `Requested period of ${plural(days)} exceeds the maximum borrow period of ` +
          `${plural(item.maxBorrowDays)} for ${item.name}.`;
      }
    }
    return e;
  }, [item, startDate, endDate, today]);

  const shown: Errors = { ...liveErrors, ...errors };
  const period = startDate && endDate ? daysBetween(startDate, endDate) : 0;

  function clearServerErrors() {
    setErrors({});
    setBlockedByFine(false);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    clearServerErrors();
    if (!itemId) {
      setErrors({ item: 'Choose an item to request.' });
      return;
    }
    if (Object.keys(liveErrors).length) return;

    setSubmitting(true);
    try {
      await api('/requests', { method: 'POST', json: { itemId, startDate, endDate } });
      toast.success(`Request for ${item?.name ?? 'the item'} sent. The Loan Desk will review it.`);
      router.push('/requests');
    } catch (err) {
      const code =
        err instanceof ApiError ? (err.body as { code?: string } | null)?.code : undefined;
      const field = (code && FIELD_FOR_CODE[code]) || 'form';
      setErrors({ [field]: errorMessage(err) });
      setBlockedByFine(code === 'FINE_BLOCKED');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <p className="muted">Loading…</p>;
  if (!user) {
    return (
      <div>
        <h1>
          Request an item <ReqTag ids="R08 R02 R12 R15" />
        </h1>
        <p>
          Please <Link href="/login">log in</Link> to make a borrow request.
        </p>
      </div>
    );
  }

  return (
    <>
      <p>
        <Link href={itemIdParam ? `/items/${itemIdParam}` : '/items'}>
          ← Back to {itemIdParam ? 'item' : 'catalogue'}
        </Link>
      </p>
      <h1>
        Request an item <ReqTag ids="R08 R02 R12 R15" />
      </h1>
      <p className="muted">
        The Loan Desk reviews every request. You will get a notification when it is approved or
        denied.
      </p>

      {loadError && <p className="error">{loadError}</p>}

      {shown.form && (
        <div className="error" role="alert" data-testid="rejection-reason">
          <strong>Request rejected:</strong> {shown.form}
          {blockedByFine && (
            <>
              {' '}
              <Link href="/fines">See my fines</Link>
            </>
          )}
        </div>
      )}

      <form className="stack" onSubmit={handleSubmit} style={{ maxWidth: 520 }} noValidate>
        <SelectField
          label="Item"
          name="itemId"
          value={itemId}
          onChange={(e) => {
            setItemId(e.target.value);
            clearServerErrors();
          }}
          disabled={submitting || !items}
          placeholder={items ? 'Choose an item' : 'Loading items…'}
          options={(items ?? []).map((i) => ({
            value: i.id,
            label: `${i.name} (${i.category}) — max ${plural(i.maxBorrowDays)}`,
            disabled: i.status !== 'AVAILABLE',
          }))}
          error={shown.item}
          hint={
            item ? (
              <>
                <StatusBadge status={item.status} />
                {item.requiresSafetyBriefing && <> ⚠ {SAFETY_NOTICE}</>}
              </>
            ) : undefined
          }
        />

        <TextField
          label="Start date"
          type="date"
          name="startDate"
          value={startDate}
          min={today}
          onChange={(e) => {
            setStartDate(e.target.value);
            clearServerErrors();
          }}
          required
          disabled={submitting}
          error={shown.start}
        />

        <TextField
          label="End date"
          type="date"
          name="endDate"
          value={endDate}
          min={startDate ? addDays(startDate, 1) : undefined}
          max={latestEnd || undefined}
          onChange={(e) => {
            setEndDate(e.target.value);
            clearServerErrors();
          }}
          required
          disabled={submitting}
          error={shown.end}
          hint={
            item ? (
              <span data-testid="max-period-hint">
                Maximum {plural(item.maxBorrowDays)}
                {latestEnd && <> — latest end date {formatDate(latestEnd)}</>}
                {period > 0 && <> (you picked {plural(period)})</>}
              </span>
            ) : (
              'Choose an item to see its maximum borrow period.'
            )
          }
        />

        <Button type="submit" loading={submitting} disabled={!itemId}>
          Submit request
        </Button>
      </form>
    </>
  );
}
