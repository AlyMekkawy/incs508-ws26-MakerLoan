# MakerLoan prototype

NestJS API (`apps/api`) + Next.js web (`apps/web`) in one npm workspace.

## Install and run

```bash
cd M1/prototype
npm install
npm run dev        # API on http://localhost:4000, web on http://localhost:3000 (or 3001 if 3000 is busy; see the [web] log line)
```

Optional: copy `.env.example` to `.env` and fill in values. Never commit `.env`.

## Scripts

| Script             | What it does                                                             |
| ------------------ | ------------------------------------------------------------------------ |
| `npm run dev`      | API + web in watch mode                                                  |
| `npm run build`    | Build both apps                                                          |
| `npm run lint`     | ESLint + Prettier check                                                  |
| `npm test`         | API unit + e2e tests                                                     |
| `npm run test:e2e` | Browser tests (Playwright; first run: `npx playwright install chromium`) |
| `npm run seed`     | Reset and seed the database                                              |

## Database

- **No setup needed:** if `MONGODB_URI` is unset, the API starts an embedded in-memory MongoDB and seeds it on every start.
- **Atlas:** put `MONGODB_URI=<atlas uri>` in `.env` (shared in private chat only) and run `npm run seed` to reset and fill it.

## Demo logins

Password for every demo account: `password123`

| University ID | ID type    | Role            | Notes                                      |
| ------------- | ---------- | --------------- | ------------------------------------------ |
| S1001         | STUDENT_ID | STUDENT         | Safety-trained on _Laser Cutter 60W_       |
| S1002         | STUDENT_ID | STUDENT         | Has an overdue loan (Digital Multimeter)   |
| T2001         | STAFF_ID   | LOAN_DESK       |                                            |
| T2002         | STAFF_ID   | SAFETY_OFFICER  |                                            |
| T2003         | STAFF_ID   | FINANCE_OFFICER |                                            |
| T2004         | STAFF_ID   | IT_ADMIN        |                                            |
| T2005         | STAFF_ID   | STUDENT         | Staff account to promote in the admin demo |

## Schema note

Defined in `apps/api/src/database/schemas.ts`, enums in `enums.ts`. JSON responses use `id` (not `_id`).

| Collection     | Key fields                                                                                                                                                              | Indexes                                                 |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| User           | universityId, idType (STUDENT_ID \| STAFF_ID), name, email, passwordHash (never returned), role (STUDENT \| LOAN_DESK \| SAFETY_OFFICER \| FINANCE_OFFICER \| IT_ADMIN) | universityId unique                                     |
| Item           | name, category, status (AVAILABLE \| BORROWED \| RESERVED), requiresSafetyBriefing, maxBorrowDays, gpsLat/gpsLng, updatedAt                                             | category, status                                        |
| BorrowRequest  | itemId, userId, universityId, startDate, endDate, status (PENDING \| APPROVED \| DENIED \| FULFILLED \| EXPIRED), decidedById, decisionReason, createdAt                | userId, status                                          |
| Loan           | itemId, borrowerId, borrowerUniversityId, requestId?, checkedOutAt, dueAt, returnedAt?, checkedOutById, status (ACTIVE \| RETURNED \| OVERDUE), remindersSent (4D, 12H) | itemId, borrowerId, borrowerUniversityId, dueAt, status |
| Fine           | loanId, borrowerId, amountEgp, lateDays, paidAt?                                                                                                                        | loanId unique, borrowerId                               |
| SafetyTraining | userId, itemId, recordedById, recordedAt                                                                                                                                | (userId, itemId) unique                                 |
| Notification   | userId, type, message, createdAt, readAt?                                                                                                                               | userId                                                  |
| EmailOutbox    | toUserId, subject, body, createdAt                                                                                                                                      | toUserId                                                |

Every model is registered globally by `DatabaseModule`, so any module can `@InjectModel(Loan.name)` without re-registering.

## Demo: reminders, overdue and fines (F4)

The demo clock moves the server's time forward so time-based behaviour can be shown without waiting. Open `/demo` (signed in) or call `POST /demo/advance-time {"hours": 24}`. Checks run right after each step and every minute anyway. `POST /demo/reset-time` goes back to real time. Disabled when `NODE_ENV=production`.

1. Log in as `S1002`, open **My fines**: the seeded overdue Digital Multimeter has a fine and new requests are blocked.
2. Log in as `T2003` (Finance Officer), open **Fines**, click **Record payment**: S1002 is unblocked at once. A Loan Desk worker (`T2001`) gets 403 here.
3. Loan Desk checks an item out (for example Arduino Uno Kit, 14 days) to `S1001`. On `/demo`, advance to 4 days before the deadline: one 4-day reminder: the bell in the top bar shows 1, **Notifications** lists it and **Simulated email** (`/outbox`) shows the email; the API console prints the same email. Advance again to 12 hours before: one 12-hour reminder. Past the deadline the loan turns OVERDUE and the fine starts (100 EGP day 1, +50 per extra day).

## Web shell and shared components (P4-01)

Every page renders inside `AppShell` (top bar + role-based sidebar), mounted once in `apps/web/app/layout.tsx`. Use these instead of writing your own:

| Need                   | Use                                                                                                                                                                                       | File                            |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| Call the API           | `apiGet<T>(path, query?)`, `apiPost<T>(path, body?)`, `apiPatch`, `apiDelete` (or `api()`): token added, errors thrown as `ApiError` with a readable message and `status` / `isForbidden` | `lib/api.ts`                    |
| Who is signed in       | `useCurrentUser()` → `{ user, loading, hasRole, isMock }`                                                                                                                                 | `lib/auth.tsx`                  |
| Protect a page         | `<RequireRole roles={['LOAN_DESK']}>…</RequireRole>`                                                                                                                                      | `components/RequireRole.tsx`    |
| Success / error popups | `const toast = useToast(); toast.success('Saved'); toast.error(err)`                                                                                                                      | `components/ui/Toast.tsx`       |
| Status pill            | `<StatusBadge status="PENDING" />` (items, requests, loans, PAID/UNPAID)                                                                                                                  | `components/ui/StatusBadge.tsx` |
| Table                  | `<DataTable columns={…} rows={…} rowKey={(r) => r.id} empty="No requests." />` (loading + empty states built in)                                                                          | `components/ui/DataTable.tsx`   |
| Form fields            | `<TextField>`, `<SelectField options={…}>`, `<TextAreaField>`, `<Button variant="danger" loading={busy}>`                                                                                 | `components/ui/FormField.tsx`   |

Import UI pieces from `@/components/ui`.

**Add a menu entry:** add a row to `NAV` in `apps/web/lib/nav.ts` with its `audience` (`'public'`, `'signed-in'` or a list of roles). Entries marked `soon: true` are placeholders for pages not built yet; remove the flag when your page lands. Hiding an entry is only for convenience: the API is the real protection (R03), so pages must still use `RequireRole` and handle 403.

**Mock signed-in user (dev only):** to build a role's pages without logging in, create `apps/web/.env.local` with `NEXT_PUBLIC_MOCK_ROLE=LOAN_DESK` (or any role) and restart `npm run dev`. The top bar shows a "Mock user" badge. The mock has no token, so API calls that need a login still get 401/403. A real login takes priority. Ignored in production builds.

## Approved pickups

The desk may check out a reserved item from the approved start time up to, but excluding, its end time. Dates are interpreted at midnight UTC. An uncollected reservation expires at the end of its period. The item becomes available again and the borrower sees Expired in My requests.

## Notifications (P4-02)

`NotificationsService.send(userId, type, message)` is the **only** way to notify a user. One call stores the in-app notification (bell + `/notifications`), stores a simulated email in `EmailOutbox` (`/outbox`) and logs that email to the API console (the demo "delivery channel"; no real email or SMS is sent). `NotificationsModule` is global, so any module can inject it:

```ts
import { NotificationsService, NotificationType } from '../notifications/notifications.service';

constructor(private notifications: NotificationsService) {}

await this.notifications.send(request.userId, NotificationType.REQUEST_APPROVED, `Your request for ${item.name} was approved.`);
```

Types (and their email subjects) live in `NotificationType` / `subjectFor` in `notifications.service.ts`: `REQUEST_APPROVED`, `REQUEST_DENIED`, `RETURN_REMINDER`, `OVERDUE`, `FINE_PAID`. Add a new type there. F4's `Notifier` already forwards to this service through the `NOTIFICATIONS_SERVICE` token.

Endpoints (any signed-in user, own data only): `GET /notifications`, `GET /notifications/unread-count`, `POST /notifications/:id/read`, `POST /notifications/read-all`, `GET /outbox`. The bell polls the unread count every 15 s.
