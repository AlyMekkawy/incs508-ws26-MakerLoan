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

| Script          | What it does                |
| --------------- | --------------------------- |
| `npm run dev`   | API + web in watch mode     |
| `npm run build` | Build both apps             |
| `npm run lint`  | ESLint + Prettier check     |
| `npm test`      | API unit + e2e tests        |
| `npm run seed`  | Reset and seed the database |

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
| Item           | name, category, status (AVAILABLE \| BORROWED \| RESERVED), requiresSafetyBriefing, maxBorrowDays, takeHome, gpsLat/gpsLng, updatedAt                                   | category, status                                        |
| BorrowRequest  | itemId, userId, universityId, startDate, endDate, status (PENDING \| APPROVED \| DENIED \| CANCELLED \| FULFILLED), decidedById, decisionReason, createdAt              | userId, status                                          |
| Loan           | itemId, borrowerId, borrowerUniversityId, requestId?, checkedOutAt, dueAt, returnedAt?, checkedOutById, status (ACTIVE \| RETURNED \| OVERDUE), remindersSent (4D, 12H) | itemId, borrowerId, borrowerUniversityId, dueAt, status |
| Fine           | loanId, borrowerId, amountEgp, lateDays, paidAt?, paidAmount?, paidCurrency?                                                                                            | loanId unique, borrowerId                               |
| SafetyTraining | userId, itemId, recordedById, recordedAt                                                                                                                                | (userId, itemId) unique                                 |
| Notification   | userId, type, message, createdAt, readAt?                                                                                                                               | userId                                                  |
| EmailOutbox    | toUserId, subject, body, createdAt                                                                                                                                      | toUserId                                                |

Every model is registered globally by `DatabaseModule`, so any module can `@InjectModel(Loan.name)` without re-registering.

## Demo: reminders, overdue and fines (F4)

The demo clock moves the server's time forward so time-based behaviour can be shown without waiting. Open `/demo` (signed in) or call `POST /demo/advance-time {"hours": 24}`. Checks run right after each step and every minute anyway. `POST /demo/reset-time` goes back to real time. Disabled when `NODE_ENV=production`.

1. Log in as `S1002`, open **My fines**: the seeded overdue Digital Multimeter has a fine and new requests are blocked.
2. Log in as `T2003` (Finance Officer), open **Fines**, click **Record payment**: S1002 is unblocked at once. A Loan Desk worker (`T2001`) gets 403 here.
3. Loan Desk checks an item out (for example Arduino Uno Kit, 14 days) to `S1001`. On `/demo`, advance to 4 days before the deadline: one 4-day reminder (in-app + simulated email). Advance again to 12 hours before: one 12-hour reminder. Past the deadline the loan turns OVERDUE and the fine starts (100 EGP day 1, +50 per extra day).
