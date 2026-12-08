import type { Role, User } from './auth';

/**
 * Who may see a menu entry:
 * - 'public'    everyone, also when logged out
 * - 'signed-in' any logged-in user
 * - Role[]      only those roles (IT Admin always passes, same as hasRole and the API)
 *
 * Hiding an entry is only for convenience. The real protection is the API (R03):
 * every page must still handle 401/403, e.g. by wrapping its content in <RequireRole>.
 */
export type NavAudience = 'public' | 'signed-in' | Role[];

export interface NavItem {
  href: string;
  label: string;
  section: NavSection;
  audience: NavAudience;
  /** Page not built yet: shown greyed out, not clickable. Remove the flag when the page lands. */
  soon?: boolean;
}

export type NavSection = 'Browse' | 'My account' | 'Loan Desk' | 'Finance' | 'Admin' | 'Demo';

export const NAV_SECTIONS: NavSection[] = [
  'Browse',
  'My account',
  'Loan Desk',
  'Finance',
  'Admin',
  'Demo',
];

/** Add your page here to get it into the sidebar. */
export const NAV: NavItem[] = [
  { href: '/items', label: 'Catalogue', section: 'Browse', audience: 'public' },

  {
    href: '/requests',
    label: 'My requests',
    section: 'My account',
    audience: 'signed-in',
  },
  { href: '/fines', label: 'My fines', section: 'My account', audience: 'signed-in' },
  {
    href: '/notifications',
    label: 'Notifications',
    section: 'My account',
    audience: 'signed-in',
  },
  { href: '/outbox', label: 'Simulated email', section: 'My account', audience: 'signed-in' },

  { href: '/desk', label: 'Check-out & returns', section: 'Loan Desk', audience: ['LOAN_DESK'] },
  {
    href: '/desk/requests',
    label: 'Borrow requests',
    section: 'Loan Desk',
    audience: ['LOAN_DESK'],
  },

  {
    href: '/finance/fines',
    label: 'Fines & payments',
    section: 'Finance',
    audience: ['FINANCE_OFFICER'],
  },
  {
    href: '/finance/payments',
    label: 'Payments report',
    section: 'Finance',
    audience: ['FINANCE_OFFICER'],
  },
  {
    href: '/finance/equipment',
    label: 'Equipment costs',
    section: 'Finance',
    audience: ['FINANCE_OFFICER'],
  },

  { href: '/admin', label: 'User roles', section: 'Admin', audience: ['IT_ADMIN'] },

  { href: '/demo', label: 'Demo clock', section: 'Demo', audience: 'public' },
];

export function canSee(
  item: Pick<NavItem, 'audience'>,
  user: User | null,
  hasRole: (...roles: Role[]) => boolean,
): boolean {
  if (item.audience === 'public') return true;
  if (item.audience === 'signed-in') return !!user;
  return hasRole(...item.audience);
}

/** The menu for this user, grouped by section in NAV_SECTIONS order; empty sections are dropped. */
export function visibleNav(user: User | null, hasRole: (...roles: Role[]) => boolean) {
  const items = NAV.filter((i) => canSee(i, user, hasRole));
  return NAV_SECTIONS.map((section) => ({
    section,
    items: items.filter((i) => i.section === section),
  })).filter((g) => g.items.length > 0);
}

/** true when `pathname` is this entry's page or a sub-page of it, preferring the longest match. */
export function isActive(href: string, pathname: string, allHrefs: string[]): boolean {
  const matches = (h: string) => pathname === h || pathname.startsWith(`${h}/`);
  if (!matches(href)) return false;
  return !allHrefs.some((h) => h !== href && h.length > href.length && matches(h));
}
