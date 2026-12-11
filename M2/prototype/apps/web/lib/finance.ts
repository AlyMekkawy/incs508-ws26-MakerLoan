/** One row of GET /fines/payments (R17). `paidAt` is a YYYY-MM-DD date. */
export interface PaymentRow {
  borrowerUniversityId: string;
  amountEgp: number;
  paidAt: string;
}

/** Item fields added for Finance Officers by PATCH /items/:id/costs (R16). */
export interface ItemCosts {
  purchaseCostEgp?: number | null;
  purchaseDate?: string | null;
  replacementCostEgp?: number | null;
}

/** Query for the report and its CSV export: both use the same filter, so they show the same data (R18). */
export const paymentQuery = (from: string, to: string) => ({
  from: from || undefined,
  to: to || undefined,
});

/** Parses a form value to a non-negative number, or undefined when blank. NaN signals bad input. */
export const parseEgp = (value: string): number | undefined =>
  value.trim() === '' ? undefined : Number(value);

export function downloadCsv(filename: string, csv: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
