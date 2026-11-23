'use client';

import Link from 'next/link';
import { Role, useAuth } from '@/lib/auth';

/** Renders children only for the given roles (IT Admin always passes). The API enforces it too. */
export default function RequireRole({
  roles,
  children,
}: {
  roles: Role[];
  children: React.ReactNode;
}) {
  const { user, loading, hasRole } = useAuth();
  if (loading) return <p className="muted">Loading…</p>;
  if (!user)
    return (
      <p>
        Please <Link href="/login">log in</Link> to open this page.
      </p>
    );
  if (!hasRole(...roles))
    return (
      <p className="error" role="alert">
        Your role is not permitted to open this page.
      </p>
    );
  return <>{children}</>;
}
