# MakerLoan Prototype: Demo Walkthrough Script (P4-08)

This script provides a step-by-step ≈10-minute walkthrough touching all 17 current requirements (**R01–R20**; R07, R14 and R15 were removed in Milestone 2).

---

## 1. Setup & Starting the Prototype

```bash
cd M2/prototype
npm install
npm run dev
```

- Web App: `http://localhost:3000`
- API Backend: `http://localhost:4000`
- Seeded Database: In-memory MongoDB is seeded automatically on startup (no setup needed).

### Demo Credentials (All passwords: `password123`)

| University ID | Role            | Person         | Seeded State                                    |
| ------------- | --------------- | -------------- | ----------------------------------------------- |
| `S1001`       | STUDENT         | Sara Student   | Regular student                                 |
| `S1002`       | STUDENT         | Omar Overdue   | Has overdue loan on _Digital Multimeter_ + fine |
| `T2001`       | LOAN_DESK       | Laila LoanDesk | Loan desk staff                                 |
| `T2003`       | FINANCE_OFFICER | Fatma Finance  | Finance officer                                 |
| `T2004`       | IT_ADMIN        | Adel Admin     | Full permissions                                |
| `T2005`       | STUDENT         | Tarek Staff    | Staff ID with default student role              |

---

## 2. Walkthrough: All 17 Requirements

### Phase 1: Authentication & Identity (F1: R01–R04)

1. **R01 – Allowed ID types on sign-up:**
   - Open `/signup`.
   - Show the **ID Type** dropdown: only `Student ID` and `Staff ID` are selectable (as defined in P1).
   - Sign up a test student with university ID `S1099`, name `Test User`, email `test@uni.example`, password `password123`.
   - Successfully created with default role `STUDENT`.

_Tip: every page heading carries small `R..` tags showing which requirement it demonstrates. Use **R-tags on/off** in the top bar to hide them._

2. **R02 – University ID recorded on session:**
   - Log in as `S1001`.
   - Point to the top bar header: university ID `S1001` is displayed across all pages.

3. **R03 – Permission enforcement (Deny by default):**
   - While logged in as `S1001` (Student), attempt to navigate to `/admin` or `/desk`.
   - The UI displays access denied ("Your role is not permitted to open this page.").
   - Probing the API directly returns `403 Forbidden`.

4. **R04 – Role assignment by IT Admin:**
   - Log in as `T2004` (IT Admin), navigate to `/admin`.
   - Search for `T2005` (Staff ID).
   - Show that elevated roles (`LOAN_DESK`, `FINANCE_OFFICER`, `IT_ADMIN`) can only be assigned to staff IDs.
   - Change `T2005`'s role to `LOAN_DESK` and click **Save role**.

---

### Phase 2: Item Tracking & Live Status (F2: R05, R06, R09)

5. **R06 – Public catalogue & item status:**
   - Log out (Visitor mode).
   - Open `/items`. Show that anyone, even unauthenticated visitors, can browse all items and see their live statuses (`AVAILABLE`, `BORROWED`, `RESERVED`).

6. **R07 removed:** open any item (e.g. **Laser Cutter 60W**): its details page no longer shows a safety-briefing notice or indicator, and `/items` shows no safety tags.

7. **R03 – GPS visibility restriction:**
   - Open the **Laser Cutter 60W** item details as a visitor or student. The page omits the GPS location.
   - Log in as `T2004` (IT Admin) and reopen the **Laser Cutter 60W** details. The saved coordinates are visible.

8. **R05 & R09 – Loan check-out, return & live update in < 5 seconds:**
   - Open two browser tabs side-by-side:
     - **Tab 1:** `/items/[id]` for _Laser Distance Meter_ (showing status `AVAILABLE`).
     - **Tab 2:** Logged in as `T2001` (Loan Desk) on `/desk`.
   - On Tab 2 (`/desk`), enter Borrower ID `S1001`, select _Laser Distance Meter_, click **Check out**.
   - Watch Tab 1: within 2–3 seconds (via SSE stream), the status badge flips automatically from `AVAILABLE` to `BORROWED` with "Last updated" refreshed (`R09`).
   - On Tab 2, click **Record return**: Tab 1 flips back to `AVAILABLE`.

---

### Phase 3: Inventory Management & Borrow Requests (F3: R08, R10)

9. **R08 – Request available item within max period:**
   - Log in as `S1001`.
   - Open `/requests/new`. Select **Raspberry Pi 5 Kit** (max borrow period: 14 days).
   - Choose a start date and an end date seven days later, then submit.
   - Navigate to `/requests` (My requests): the request appears with status badge `PENDING`.
   - _(Optional check)_: Attempting to submit a request exceeding 14 days fails with a validation error.

10. **R10 – Loan Desk approval & borrower notification:**
    - Log in as `T2001` (Loan Desk).
    - Navigate to `/desk/requests`.
    - Locate the pending request from `S1001` for the _Raspberry Pi 5 Kit_.
    - Click **Approve**: the request turns `APPROVED` and the item status flips to `RESERVED`.
    - Log back in as `S1001`:
      - Notification bell in the top bar displays unread count `1`.
      - Navigate to `/notifications`: "Your borrow request for Raspberry Pi 5 Kit was approved."
      - Navigate to `/outbox`: view the simulated email delivered to S1001.

---

### Phase 4: Overdue Handling, Reminders & Fines (F4: R11–R13)

11. **R11 – Return reminders at 4 days and 12 hours:**
    - Log in as `T2001` (Loan Desk). Check out _Precision Screwdriver Set_ (7 days) to `S1099`, the user created in step 1.
      _Use `S1099`, not `S1001`: this loan goes overdue in step 12, and the resulting fine would block Sara from the finance steps below._
    - Open `/demo` (Demo clock).
    - Advance time to 4 days before deadline (+72 hours) → scheduler triggers the 4-day reminder.
    - Advance time to 12 hours before deadline (+84 hours) → scheduler triggers the 12-hour reminder.
    - Log in as `S1099` and check `/notifications` and `/outbox` to view both reminders.

12. **R12 & R13 – Overdue marking and fine calculation:**
    - On `/demo`, advance time past the deadline (+24 hours).
    - The loan flips to `OVERDUE` and an overdue notice is sent.
    - A fine is generated: 100 EGP for day 1, +50 EGP per additional late day (`R13`).

13. **R12 – Borrow request blocking on unpaid fine & unblocking:**
    - Log in as `S1002` (seeded overdue borrower with unreturned Digital Multimeter).
    - Open `/fines`: see the red blocked banner stating new borrow requests are blocked.
    - Try to submit a new request on `/requests/new`: request is rejected with a 403 error explaining the unpaid fine.
    - Log in as `T2003` (Finance Officer). Open `/finance/fines`.
    - Click **Record payment** for `S1002` (see Phase 5 for the full-payment rules).
    - Log back in as `S1002`: the blocked banner disappears and borrow requests are unblocked immediately.

---

### Phase 5: Financial Management (F6: R16–R20)

14. **R19 – Full payment only (amount and date):**
    - Log in as `T2003` (Finance Officer) and open `/finance/fines`; filter the borrower to `S1002`.
    - Enter an amount **below** the fine (e.g. `1`) and click **Record payment**: rejected, "Only the full amount can be recorded".
    - Enter an amount **above** the fine: also rejected.
    - Enter the exact fine amount (shown in the Fine column), keep the default date and click **Record payment**: accepted. The row now reads "Paid <amount> EGP on <date>".
    - Trying to settle the same fine again is rejected (409, duplicate settlement).

15. **R20 – Restriction lifted immediately, only when nothing is left unpaid:**
    - If a borrower has two unpaid fines, paying one keeps them blocked ("You still have other unpaid fines").
    - Paying the last one unblocks them at once: log in as that borrower and submit a request on `/requests/new`.

16. **R16 – Equipment costs:**
    - As `T2003`, open `/finance/equipment`.
    - For **CNC Router** enter purchase cost `50000`, purchase date `2025-09-01`, replacement cost `65000` EGP and click **Save**.
    - A negative cost or a future date is rejected. Emptying a saved field and clicking **Save** clears it. Log in as `S1001` or `T2001`: the costs never appear (Finance Officer and IT Admin only).

17. **R17 – Fine-payment report:**
    - As `T2003`, open `/finance/payments`: each payment shows university ID, amount in EGP and payment date.
    - Set **Paid from** to a future date: "No payments in this period." Clear it to list payments again.

18. **R18 – CSV export:**
    - On `/finance/payments` click **Export CSV**: `fine-payments.csv` downloads with the same filter, columns, rows and total as the table.

---

## 3. Automated Test Verification

Run all automated unit and end-to-end tests:

```bash
cd M2/prototype
npm test
npm run test:e2e
```

The API tests cover R01–R06, R08–R13 and R16–R20 (R07, R14 and R15 were removed). The Playwright suite exercises the browser workflows against a throwaway database.
