'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ROLE_LABEL, useAuth } from '@/lib/auth';

export default function Header() {
  const { user, logout, hasRole } = useAuth();
  const router = useRouter();

  return (
    <header className="header">
      <Link href="/" className="brand">
        MakerLoan
      </Link>
      <nav>
        <Link href="/items">Catalogue</Link>
        {hasRole('LOAN_DESK') && <Link href="/desk">Loan Desk</Link>}
        {hasRole('IT_ADMIN') && <Link href="/admin">Admin</Link>}
        {hasRole('FINANCE_OFFICER') && <Link href="/finance/fines">Fines</Link>}
        {user && <Link href="/fines">My fines</Link>}
        <Link href="/demo">Demo clock</Link>
      </nav>
      <div className="who">
        {user ? (
          <>
            {/* R02: the signed-in university ID is always visible */}
            <span data-testid="header-university-id">
              <strong>{user.universityId}</strong> ·{' '}
              {user.idType === 'STAFF_ID' && user.role === 'STUDENT'
                ? 'Staff (no role assigned yet)'
                : ROLE_LABEL[user.role]}
            </span>
            <button
              onClick={() => {
                logout();
                router.push('/login');
              }}
            >
              Log out
            </button>
          </>
        ) : (
          <>
            <Link href="/login">Log in</Link>
            <Link href="/signup">Sign up</Link>
          </>
        )}
      </div>
    </header>
  );
}
