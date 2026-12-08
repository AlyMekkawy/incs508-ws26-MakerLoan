# Test review against R01–R15

**Date:** 2026-11-30

**Scope:** every automated test in the MakerLoan prototype:

- API e2e tests (`M2/prototype/apps/api/test/`, Jest + supertest)
- unit specs (`apps/api/src/**/*.spec.ts`)
- browser stories (`M2/prototype/e2e/app.spec.ts`, Playwright)

**Criteria:**

1. Cases are derived from the SRS requirements and P1–P5.
2. No test passes leniently.
3. Tests follow real user stories.

**Rule:** if behaviour is wrong, the test stays strict and the application is fixed. Test assertions are never loosened to pass.

## Results

| Suite                               | Before                         | After                              |
| ----------------------------------- | ------------------------------ | ---------------------------------- |
| API (`npm test`)                    | 28 suites, 157 tests, all pass | 30 suites, **358 tests, all pass** |
| Browser (`npm run test:e2e`)        | 13 stories                     | **14 stories, all pass**           |
| Lint (`eslint`, `prettier --check`) | clean                          | clean                              |

### Defect found and fixed: R12, an unpaid fine did not stop a desk check-out

R12 says a borrower with an overdue fine is blocked until the payment is recorded. `POST /requests` enforces this. `POST /loans/checkout` did not: `LoansService.checkout` never called `FinesService`. A Loan Desk worker could therefore hand a new item straight to a fine-blocked borrower.

Two new tests caught this. Both failed until the app was fixed:

- `fines.e2e-spec.ts` › _R12: the Loan Desk cannot check an item out directly to a borrower with an unpaid fine_. It expected 403 and received 201.
- `e2e/app.spec.ts` › _a borrower blocked by an unpaid fine cannot be handed an item at the desk either (R12)_. The page showed "Checked out Raspberry Pi 5 Kit to S1001" instead of a fine-block error.

**Fix (in this PR):**

- `FinesService.assertCanBorrow` brings overdue loans up to date, the same way `assertCanRequest` does. It then returns 403 with "`<ID>` has an unpaid overdue fine of X EGP. Check-outs are blocked until a Finance Officer records the payment."
- `LoansService.checkout` calls it through the existing `FINES_SERVICE` hook. The call comes after the safety and item-availability checks, so those keep their 403/409 responses. It comes before the reservation is claimed and before the item status changes.
- A new unit case in `loans.service.spec.ts` checks that a blocked check-out changes nothing.
- The two tests above were not changed and now pass.

## Coverage by requirement

| Req | Main tests                                                                                                                                                      | Status                                                                  |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| R01 | auth.e2e (P1 types, 7 invalid idTypes, no account created, role in body ignored), story.e2e step 1/3, browser sign-up story                                     | ✅                                                                      |
| R02 | requests-validation.e2e (stored ID, body spoofing ignored), loans.e2e (canonical ID on check-out), guards.e2e, story.e2e step 6, browser desk queue             | ✅                                                                      |
| R03 | **permissions.e2e** (26 endpoints × 6 callers, bad tokens), guards.e2e, gps.e2e, browser role menus                                                             | ✅                                                                      |
| R04 | users.e2e (all P5 roles, students refused, takes effect on existing token, 404/401/403), story.e2e step 1–2, browser admin story                                | ✅                                                                      |
| R05 | loans.e2e (check-out/return, overdue return, 404s, reserved pickup), story.e2e step 8/11, browser desk story                                                    | ✅                                                                      |
| R06 | items.e2e (P2 status on every item for every role), story.e2e step 7, browser catalogue + Reserved for visitor                                                  | ✅                                                                      |
| R07 | safety-flag.e2e (every item, visitor + student), browser "Required before borrowing"                                                                            | ✅                                                                      |
| R08 | requests-validation.e2e (max period boundary, past start, reserved/borrowed item, bad dates), requests-decisions.e2e (competing requests), browser request form | ✅                                                                      |
| R09 | live.e2e (check-out **and** return under 5 s), browser two-tab live status                                                                                      | ✅                                                                      |
| R10 | requests-decisions.e2e, notifications.e2e (real approve/deny → bell + email, requester only), story.e2e step 7, browser desk story                              | ✅                                                                      |
| R11 | reminder.rules.spec, reminders.e2e (both offsets, no duplicates, approved-request loan, borrower only), story.e2e step 9, browser demo clock                    | ✅                                                                      |
| R12 | fines.e2e, requests-validation.e2e, story.e2e step 10/12, browser overdue story                                                                                 | ✅ (request block and desk check-out block; check-out fixed in this PR) |
| R13 | fine.calculator.spec (P4 boundaries), fines.e2e (growth, fixed at return), story.e2e step 10–11                                                                 | ✅                                                                      |
| R14 | safety.e2e (record, duplicate, case-insensitive ID, 400/404, permissions), story.e2e step 5, browser safety story                                               | ✅                                                                      |
| R15 | requests-safety.e2e (per item, per user, no role bypass), loans.e2e (check-out), story.e2e step 4, browser safety story                                         | ✅                                                                      |

## Review per test file

Each spec file also ends with a short `/* REVIEW */` block that repeats its verdict.

### New files

**`apps/api/test/permissions.e2e-spec.ts`** (R03), new.

- _Gap it fills:_ each module checked only a sample of its endpoints.
- _What it does:_ encodes docs/PERMISSIONS.md as a table and checks all 26 endpoints × {anonymous, Student, Loan Desk, Safety Officer, Finance Officer, IT Admin}. A denied caller must get exactly 401 or 403. An allowed caller must get past both guards; dummy ids keep these calls free of side effects. It also checks that a tampered payload, a token signed with another secret, and an expired token each get 401, with a valid control token first.
- _Result:_ 157 cases, all pass. No permission gap.

**`apps/api/test/story.e2e-spec.ts`** (R01–R15), new.

- _Gap it fills:_ no test followed one user across modules through HTTP alone.
- _The journey:_
  1. A new staff member signs up and the admin promotes them to Loan Desk.
  2. A new student signs up and is refused the Jigsaw (no briefing).
  3. The Safety Officer records the training, and the student's request is then pending under their ID.
  4. The new desk worker approves. The student is notified, and visitors see the item as RESERVED.
  5. The desk checks it out, due at the approved end date.
  6. A 12-hour reminder arrives, then the loan goes overdue with a 100 EGP fine and the student is blocked.
  7. The late return frees the item while the fine stays fixed.
  8. Finance records the payment and the student can request again.
- _Result:_ 12 steps, all pass.

### Changed files

**`auth.e2e-spec.ts`** (R01)

- _Before:_ adequate; tested only PASSPORT as an invalid type.
- _Missing cases added:_
  - missing, blank, lowercase and unknown `idType` (7 values) return 400 **and** leave no account behind (login → 401);
  - `role: 'IT_ADMIN'` in the sign-up body is ignored.
- _Result:_ changed, all pass.

**`users.e2e-spec.ts`** (R04)

- _Before:_ only LOAN_DESK was ever assigned.
- _Missing cases added:_
  - SAFETY_OFFICER and IT_ADMIN assignment, each taking effect on the user's existing token;
  - demotion back to Student;
  - a freshly signed-up staff ID starting as Student and then promoted;
  - unknown or malformed id → 404; anonymous → 401.
- _Result:_ changed, all pass.

**`items.e2e-spec.ts`** (R06)

- _Before:_ **lenient.** "every role sees status" only asserted that `body[0].status` was defined.
- _Change:_ every item, for every role, must now have a P2 status that matches the visitor view and the detail endpoint.
- _Result:_ changed, passes.

**`safety-flag.e2e-spec.ts`** (R07)

- _Before:_ weak; checked 2 items.
- _Change:_ all 15 detail pages, as a visitor and as a student, must expose a boolean that matches the catalogue (6 required, 9 not).
- _Result:_ changed, passes.

**`live.e2e-spec.ts`** (R09)

- _Before:_ only the _return_ push was timed.
- _Change:_ added the _check-out_ push (AVAILABLE→BORROWED in under 5 s on the stream and on `GET /items/:id`).
- _Result:_ changed, passes.

**`notifications.e2e-spec.ts`** (R10, R11)

- _Before:_ **lenient.** The R10 test called `NotificationsService.send()` itself, so it would pass even if approve or deny sent nothing.
- _Change:_ rewritten so the Loan Desk really approves one request and denies another. It then checks:
  - the borrower's bell messages, including the denial reason;
  - the unread count;
  - the two email subjects;
  - that another user received nothing.
- _Result:_ changed, passes.

**`loans.e2e-spec.ts`** (R05, R02)

- _Before:_ good. The RESERVED-pickup test inserts the approved request straight into the DB; it is kept, and the story spec now covers the same flow through HTTP.
- _Missing cases added:_
  - `" s1001 "` is stored as `S1001`;
  - returning an OVERDUE loan sets the item back to AVAILABLE;
  - an unknown or malformed loan id → 404.
- _Result:_ changed, all pass.

**`requests-validation.e2e-spec.ts`** (R02, R08, R12, R15)

- _Before:_ strong.
- _Missing cases added:_
  - a BORROWED item is refused with ITEM_UNAVAILABLE;
  - an unknown item → 404;
  - a body naming another user's `universityId`/`userId` still records the caller (R02 anti-spoofing).
- _Result:_ changed, all pass.

**`requests-decisions.e2e-spec.ts`** (R10, R08)

- _Before:_ strong.
- _Missing cases added:_
  - two borrowers request the same item; after the first approval, the second approval → 409, the item stays RESERVED and the loser's request stays PENDING;
  - the approval notification reaches only the requester;
  - the decision emails appear in the outbox;
  - an unknown request id → 404.
- _Result:_ changed, all pass.

**`requests-safety.e2e-spec.ts`** (R15)

- _Before:_ good.
- _Missing cases added:_
  - training recorded for T2005 does not let S1001 request;
  - untrained Loan Desk, Safety Officer and IT Admin are all refused (no role bypass).
- _Result:_ changed, all pass.

**`safety.e2e-spec.ts`** (R14)

- _Before:_ strong.
- _Missing cases added:_
  - a lowercase or padded university ID is recorded against the right user;
  - a malformed or missing `itemId`/`universityId` → 400.
- _Result:_ changed, passes.

**`reminders.e2e-spec.ts`** (R11)

- _Before:_ strong.
- _Missing case added:_ a loan picked up from an approved request gets only the 12-hour reminder (it was checked out inside the 4-day window), timed to its own deadline and sent only to its borrower.
- _Result:_ changed, passes.

**`fines.e2e-spec.ts`** (R12, R13)

- _Before:_ strong.
- _Missing cases added:_
  - a loan returned on time is never marked overdue or fined;
  - an overdue item stays BORROWED, so others cannot request it;
  - with two unpaid fines, paying one keeps the borrower blocked (with the "still have other unpaid fines" notice), and paying both unblocks them;
  - **the desk must not check out to a fine-blocked borrower.**
- _Result:_ changed, all pass. The desk check-out test failed until the app fix above.

**`e2e/app.spec.ts`** (browser, R01–R15)

- _Before:_ strong, serial and story-shaped.
- _Added:_
  - R07: the item page reads "Required before borrowing";
  - R02: the desk queue shows S1001 on the request;
  - R06: a logged-out visitor sees the approved Arduino as Reserved in the catalogue and on its detail page;
  - a new last story, R12: S1001, whose Arduino loan was left overdue by the demo-clock story, sees the blocked banner, but the desk can still check out a Raspberry Pi to her. This story failed until the app fix above. It runs last because it relies on the fine the demo-clock story leaves behind.
- _Result:_ changed, all 14 pass.

### Unchanged files

| File                                                                                                                              | Req            | Verdict                                                                                                                                                          |
| --------------------------------------------------------------------------------------------------------------------------------- | -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `guards.e2e-spec.ts`                                                                                                              | R02, R03       | Adequate: probe routes test the guards independently. Pass.                                                                                                      |
| `gps.e2e-spec.ts`                                                                                                                 | R03 (GPS rule) | Adequate: list, detail and SSE stream for every role. Pass.                                                                                                      |
| `requests.e2e-spec.ts`                                                                                                            | R08, R10       | Adequate smoke coverage; the detail is in the validation and decision specs. Pass.                                                                               |
| `seed.e2e-spec.ts`                                                                                                                | (fixtures)     | Keeps the demo data the other tests rely on. Pass.                                                                                                               |
| `fine.calculator.spec.ts`                                                                                                         | R13            | Strong P4 boundary table (deadline, 1 ms, 24 h, 25 h, day 7, day 8). Pass.                                                                                       |
| `reminder.rules.spec.ts`                                                                                                          | R11            | Strong: both P3 offsets and the edge cases. Pass.                                                                                                                |
| `auth.service.spec.ts`                                                                                                            | R01, R04       | Adequate unit test with a mocked model. Pass.                                                                                                                    |
| `requests.service.spec.ts`                                                                                                        | R08, R12, R15  | Adequate, but fines and safety are mocked to pass by default, so these tests cannot prove those rules. The e2e specs do. Pass.                                   |
| `safety.service.spec.ts`                                                                                                          | R14, R15       | The "training on one item does not count for another" test is **circular** (its mock implements the rule). Kept; the real proof is in requests-safety.e2e. Pass. |
| `loans.service.spec.ts`                                                                                                           | R05, R12       | Adequate. Changed: added the R12 blocked check-out case. Pass.                                                                                                   |
| `fines.service.spec.ts`, `notifications.service.spec.ts`, `items.service.spec.ts`, `clock.service.spec.ts`, `auth.module.spec.ts` | various        | Adequate unit tests of the wiring. Pass.                                                                                                                         |

## How to reproduce

```bash
cd M2/prototype
npm test             # API: 358 tests, all pass
npm run test:e2e     # browser: 14 stories, all pass
npm run lint
```

Playwright needs its browser installed once: `npx playwright install chromium`.

## Milestone 2 changes

- **Removed with F5 and R07/R14/R15:** `safety.e2e-spec.ts`, `safety-flag.e2e-spec.ts`, `requests-safety.e2e-spec.ts`, `safety.service.spec.ts`, and every safety assertion in the other specs (loans, reminders, requests, story, permissions, guards, users, seed, browser stories). Sections above that describe them are historical.
- **GPS:** now IT Admin only (`gps.e2e`, `items.e2e`, `items.service.spec`).
- **R12 / R19 / R20:** `fines.e2e` and `fines.service.spec` cover partial, excess, missing and malformed payments, duplicate settlement, a fine that grew before payment, and the two-fines unblock case.
- **New specs:** `finance-costs.e2e-spec.ts` (R16), `finance-payments.e2e-spec.ts` (R17, R18), `csv.spec.ts`, `dates.spec.ts`; `permissions.e2e-spec.ts` gained the new endpoints. The Playwright suite covers the finance pages.
- **Totals:** 346 API tests, 15 browser tests, all passing.
