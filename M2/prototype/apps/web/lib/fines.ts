/** Shape of a fine from GET /fines/mine and GET /fines. Amounts come from the API's calculateFine (R13). */
export interface Fine {
  id: string;
  loanId: string;
  borrowerId: string;
  amountEgp: number;
  lateDays: number;
  paid: boolean;
  /** Payment date, YYYY-MM-DD (R19). */
  paidAt?: string;
  paidAmountEgp?: number;
  itemName?: string;
  dueAt?: string;
  returnedAt?: string;
  loanStatus?: 'ACTIVE' | 'RETURNED' | 'OVERDUE';
  borrowerUniversityId?: string;
  borrowerName?: string;
}

export const formatDate = (iso?: string) =>
  iso ? new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—';

export const formatDay = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString(undefined, { dateStyle: 'medium' }) : '—';

export const unpaidTotal = (fines: Fine[]) =>
  fines.filter((f) => !f.paid).reduce((sum, f) => sum + f.amountEgp, 0);

/** "3 days" / "1 day" */
export const days = (n: number) => `${n} day${n === 1 ? '' : 's'}`;
