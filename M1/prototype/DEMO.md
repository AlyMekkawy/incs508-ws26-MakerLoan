# MakerLoan Prototype: Demo Walkthrough Script (P4-08)

This script provides a step-by-step ≈10-minute walkthrough touching all 15 requirements (**R01–R15**) in order.

---

## 1. Setup & Starting the Prototype

```bash
cd M1/prototype
npm install
npm run dev
```

- Web App: `http://localhost:3000`
- API Backend: `http://localhost:4000`
- Seeded Database: In-memory MongoDB is seeded automatically on startup (no setup needed).

### Demo Credentials (All passwords: `password123`)

| University ID | Role            | Person         | Seeded State                                    |
| ------------- | --------------- | -------------- | ----------------------------------------------- |
| `S1001`       | STUDENT         | Sara Student   | Safety-trained on _Laser Cutter 60W_ only       |
| `S1002`       | STUDENT         | Omar Overdue   | Has overdue loan on _Digital Multimeter_ + fine |
| `T2001`       | LOAN_DESK       | Laila LoanDesk | Loan desk staff                                 |
| `T2002`       | SAFETY_OFFICER  | Samir Safety   | Safety officer                                  |
| `T2003`       | FINANCE_OFFICER | Fatma Finance  | Finance officer                                 |
| `T2004`       | IT_ADMIN        | Adel Admin     | Full permissions                                |
| `T2005`       | STUDENT         | Tarek Staff    | Staff ID with default student role              |

---

## 2. Walkthrough: All 15 Requirements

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
   - The UI displays access denied ("You do not have permission to view this page").
   - Probing the API directly returns `403 Forbidden`.

4. **R04 – Role assignment by IT Admin:**
   - Log in as `T2004` (IT Admin), navigate to `/admin`.
   - Search for `T2005` (Staff ID).
   - Show that elevated roles (`LOAN_DESK`, `SAFETY_OFFICER`, etc.) can only be assigned to staff IDs.
   - Change `T2005`'s role to `LOAN_DESK` and click **Save role**.

---

### Phase 2: Item Tracking & Live Status (F2: R05–R07, R09)

5. **R06 – Public catalogue & item status:**
   - Log out (Visitor mode).
   - Open `/items`. Show that anyone, even unauthenticated visitors, can browse all items and see their live statuses (`AVAILABLE`, `BORROWED`, `RESERVED`).

6. **R07 – Safety briefing notice:**
   - In `/items`, click **Laser Cutter 60W** (`/items/[id]`).
   - Point out the warning banner: `⚠ Safety briefing required before borrowing`.
   - Click back to `/items` and click **Arduino Uno Kit**: no safety warning is present (`requiresSafetyBriefing: false`).

7. **R03 – GPS visibility restriction:**
   - On the item detail page as a visitor/student, GPS location is completely absent.
   - Log in as `T2002` (Safety Officer) and refresh `/items/[id]`: GPS coordinates (`30.0444, 31.2357`) are now visible.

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
   - Set duration to 7 days and submit.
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
      _Use `S1099`, not `S1001`: this loan goes overdue in step 12, and the resulting fine would block Sara from the safety requests in steps 14–16._
    - Open `/demo` (Demo clock).
    - Advance time to 4 days before deadline (+72 hours) → scheduler triggers the 4-day reminder.
    - Advance time to 12 hours before deadline (+84 hours) → scheduler triggers the 12-hour reminder.
    - Log in as `S1099` and check `/notifications` and `/outbox` to view both reminders. On `/fines`, S1099 now sees a "Due in …" countdown.

12. **R12 & R13 – Overdue marking and fine calculation:**
    - On `/demo`, advance time past the deadline (+24 hours).
    - The loan flips to `OVERDUE` and an overdue notice is sent.
    - A fine is generated: 100 EGP for day 1, +50 EGP per additional late day (`R13`).

13. **R12 – Borrow request blocking on unpaid fine & unblocking:**
    - Log in as `S1002` (seeded overdue borrower with unreturned Digital Multimeter).
    - Open `/fines`: see the red blocked banner stating new borrow requests are blocked.
    - Try to submit a new request on `/requests/new`: request is rejected with a 403 error explaining the unpaid fine.
    - Log in as `T2003` (Finance Officer). Open `/finance/fines`.
    - Click **Record payment** for `S1002`, entering the amount shown (it has grown with the clock skips above, e.g. 550 EGP), currency `EGP`.
    - Log back in as `S1002`: the blocked banner disappears and borrow requests are unblocked immediately.

---

### Phase 5: Safety Compliance (F5: R14, R15)

14. **R15 – Safety item borrow request rejection:**
    - Log in as `S1001` (Sara Student).
    - Sara is trained on _Laser Cutter 60W_, but **not** on _3D Printer Prusa MK4_ or _Cordless Drill_.
    - Open `/requests/new?itemId=<printerId>`. Select **3D Printer Prusa MK4** (`requiresSafetyBriefing: true`).
    - Click **Submit request**.
    - **Result:** The request is rejected with `403 Forbidden`. The UI displays the prominent red alert:
      `"Safety briefing required: you have not completed safety training for 3D Printer Prusa MK4."`

15. **R14 – Safety Officer records training & user becomes qualified:**
    - Log in as `T2002` (Safety Officer).
    - Navigate to `/safety` (Safety training management).
    - In the search bar, enter `S1001` and click **Search**.
    - User details appear: _Sara Student (S1001)_.
    - In the item dropdown, select **3D Printer Prusa MK4**.
    - The training indicator displays: `⚠ User is NOT trained on 3D Printer Prusa MK4.`
    - Click **Record training**.
    - Success notice appears: _"Safety training recorded for Sara Student (S1001) on 3D Printer Prusa MK4."_
    - The indicator turns green: `✔ User is TRAINED on 3D Printer Prusa MK4.`
    - The record appears in the **Recent Safety Training Records** table.

16. **R15 – Post-training request acceptance & per-item rule check:**
    - Log back in as `S1001`.
    - Open `/requests/new` and select **3D Printer Prusa MK4** again.
    - Click **Submit request**.
    - **Result:** Request is **accepted with 201 Created**!
    - Navigate to `/requests`: the request is now `PENDING` and ready for Loan Desk approval.
    - Try requesting **Cordless Drill** (another safety item): rejected because safety training is strictly recorded **per item**.

---

## 3. Automated Test Verification

Run all automated unit and end-to-end tests:

```bash
cd M1/prototype
npm test
```

Expected output:

```
Test Suites: 21 passed, 21 total
Tests:       115 passed, 115 total
```

All 15 requirements (R01–R15) are fully verified across the UI, API, and automated test suite.
