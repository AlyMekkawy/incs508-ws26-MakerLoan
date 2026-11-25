'use client';

import { useEffect, useState } from 'react';
import { api } from './api';

/** Demo traceability tag, e.g. <ReqTag ids="R08 R15" />. Hidden when <html> has .hide-req (toggle in TopBar). */
export function ReqTag({ ids }: { ids: string }) {
  return (
    <span className="req-tags">
      {ids.split(' ').map((id) => (
        <span key={id} className="req" title={`Requirement ${id} (see docs/TRACEABILITY.md)`}>
          {id}
        </span>
      ))}
    </span>
  );
}

export const REQ_TAGS_KEY = 'makerloan.hideReqTags';

export const CATEGORY_ICON: Record<string, string> = {
  Fabrication: '🛠️',
  Electronics: '🔌',
  'Power Tools': '🪚',
  'Hand Tools': '🔧',
  Measurement: '📏',
  Media: '📷',
};
export const categoryIcon = (c: string) => CATEGORY_ICON[c] ?? '📦';

// The API's clock can be moved ahead by the demo (/demo/clock), so countdowns use its offset, not the browser's.
let offsetPromise: Promise<number> | null = null;
function serverOffset() {
  offsetPromise ??= api<{ now: string }>('/demo/clock').then(
    (c) => Date.parse(c.now) - Date.now(),
    () => 0,
  );
  return offsetPromise;
}
/** Call after the demo clock moves so countdowns pick up the new time. */
export const resetServerClock = () => (offsetPromise = null);

/** Today's date (YYYY-MM-DD, UTC) on the API's clock; starts with the browser's date until the API answers. */
export function useServerToday() {
  const [offset, setOffset] = useState(0);
  useEffect(() => {
    serverOffset().then(setOffset);
  }, []);
  return new Date(Date.now() + offset).toISOString().slice(0, 10);
}

const HOUR = 3_600_000;

/** "Due in 3 days" / "Due in 5 h" / "Overdue 2 days". Late days round up, like the fine rule (any started day counts). */
export function dueLabel(dueAt: string, now: number): { text: string; tone: string } {
  const ms = Date.parse(dueAt) - now;
  const hours = Math.abs(ms) / HOUR;
  const span =
    hours < 24 ? `${Math.max(1, Math.ceil(hours))} h` : plural(Math.ceil(hours / 24), 'day');
  if (ms < 0) return { text: `Overdue ${hours < 24 ? plural(1, 'day') : span}`, tone: 'bad' };
  return { text: `Due in ${span}`, tone: hours <= 12 ? 'bad' : hours <= 96 ? 'warn' : 'ok' };
}
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

export function DueBadge({ dueAt }: { dueAt: string }) {
  const [offset, setOffset] = useState<number | null>(null);
  useEffect(() => {
    serverOffset().then(setOffset);
  }, []);
  if (offset === null) return null;
  const { text, tone } = dueLabel(dueAt, Date.now() + offset);
  return <span className={`badge tone-${tone}`}>{text}</span>;
}
