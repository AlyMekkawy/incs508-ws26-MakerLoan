export type BadgeTone = 'ok' | 'warn' | 'bad' | 'info' | 'neutral';

/** Colour per status value used by the API (items, requests, loans, fines). */
const TONE: Record<string, BadgeTone> = {
  // items
  AVAILABLE: 'ok',
  BORROWED: 'bad',
  RESERVED: 'warn',
  // borrow requests
  PENDING: 'warn',
  APPROVED: 'ok',
  DENIED: 'bad',
  CANCELLED: 'neutral',
  FULFILLED: 'info',
  // loans
  ACTIVE: 'info',
  RETURNED: 'neutral',
  OVERDUE: 'bad',
  // fines
  PAID: 'ok',
  UNPAID: 'bad',
};

/** "OVERDUE" → "Overdue", "LOAN_DESK" → "Loan desk" */
export function humanize(status: string) {
  const s = status.replace(/_/g, ' ').toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/**
 * <StatusBadge status="PENDING" />
 * Unknown values get a neutral colour. Pass `tone` or `label` to override.
 */
export function StatusBadge({
  status,
  label,
  tone,
  testId,
}: {
  status: string;
  label?: string;
  tone?: BadgeTone;
  testId?: string;
}) {
  return (
    <span
      className={`badge tone-${tone ?? TONE[status] ?? 'neutral'} ${status}`}
      data-testid={testId}
      data-status={status}
    >
      {label ?? humanize(status)}
    </span>
  );
}
