import { StatusBadge as Badge } from '@/components/ui/StatusBadge';

export type ItemStatus = 'AVAILABLE' | 'BORROWED' | 'RESERVED';

export interface Item {
  id: string;
  name: string;
  category: string;
  status: ItemStatus;
  requiresSafetyBriefing: boolean;
  maxBorrowDays: number;
  takeHome: boolean;
  gpsLat?: number;
  gpsLng?: number;
  updatedAt: string;
}

export const STATUS_LABEL: Record<ItemStatus, string> = {
  AVAILABLE: 'Available',
  BORROWED: 'Borrowed',
  RESERVED: 'Reserved',
};

/** R07: one fixed wording so it is testable. */
export const SAFETY_NOTICE = 'Safety briefing required before you can borrow this item.';

/** Item status badge; uses the shared StatusBadge (components/ui). */
export function StatusBadge({ status }: { status: ItemStatus }) {
  return <Badge status={status} label={STATUS_LABEL[status]} testId="item-status" />;
}
