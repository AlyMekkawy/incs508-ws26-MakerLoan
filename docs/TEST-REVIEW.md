# Test review against R01–R15

**Date:** 2026-11-30

**Scope:** every automated test in the MakerLoan prototype:
- API e2e tests (`M1/prototype/apps/api/test/`, Jest + supertest)
- unit specs (`apps/api/src/**/*.spec.ts`)
- browser stories (`M1/prototype/e2e/app.spec.ts`, Playwright)

**Criteria:**
1. Cases are derived from the SRS requirements and P1–P5.
2. No test passes leniently.
3. Tests follow real user stories.

**Rule:** if behaviour is wrong, the test stays strict and fails. Application code was **not** changed.

## Results

| Suite | Before | After |
| --- | --- | --- |
| API (`npm test`) | 28 suites, 157 tests, all pass | 30 suites, **357 tests: 356 pass, 1 fails (expected)** |
| Browser (`npm run test:e2e`) | 13 stories | **14 stories: 13 pass, 1 fails (expected)** |
| Lint (`eslint`, `prettier --check`) | clean | clean |

### Defect found: R12, an unpaid fine does not stop a desk check-out

R12 says a borrower with an overdue fine is blocked until the payment is recorded. `POST /requests` enforces this. `POST /loans/checkout` does not: `LoansService.checkout` never calls `FinesService`. A Loan Desk worker can therefore hand a new item straight to a fine-blocked borrower.

Two tests show this, and both are left failing on purpose:

- `fines.e2e-spec.ts` › *R12: the Loan Desk cannot check an item out directly to a borrower with an unpaid fine*. It expects 403 and receives 201.
- `e2e/app.spec.ts` › *a borrower blocked by an unpaid fine cannot be handed an item at the desk either (R12)*. The page shows "Checked out Raspberry Pi 5 Kit to S1001" instead of a fine-block error.

**Suggested fix (not applied):** in `LoansService.checkout`, call `FinesService.isBlocked(borrower._id)`, or the `assertCanRequest` path, before changing item status, and return 403 with the same message `POST /requests` uses.

## Coverage by requirement

| Req | Main tests | Status |
| --- | --- | --- |
| R01 | auth.e2e (P1 types, 7 invalid idTypes, no account created, role in body ignored), story.e2e step 1/3, browser sign-up story | ✅ |
| R02 | requests-validation.e2e (stored ID, body spoofing ignored), loans.e2e (canonical ID on check-out), guards.e2e, story.e2e step 6, browser desk queue | ✅ |
| R03 | **permissions.e2e** (26 endpoints × 6 callers, bad tokens), guards.e2e, gps.e2e, browser role menus | ✅ |
| R04 | users.e2e (all P5 roles, students refused, takes effect on existing token, 404/401/403), story.e2e step 1–2, browser admin story | ✅ |
| R05 | loans.e2e (check-out/return, overdue return, 404s, reserved pickup), story.e2e step 8/11, browser desk story | ✅ |
| R06 | items.e2e (P2 status on every item for every role), story.e2e step 7, browser catalogue + Reserved for visitor | ✅ |
| R07 | safety-flag.e2e (every item, visitor + student), browser "Required before borrowing" | ✅ |
| R08 | requests-validation.e2e (max period boundary, past start, reserved/borrowed item, bad dates), requests-decisions.e2e (competing requests), browser request form | ✅ |
| R09 | live.e2e (check-out **and** return under 5 s), browser two-tab live status | ✅ |
| R10 | requests-decisions.e2e, notifications.e2e (real approve/deny → bell + email, requester only), story.e2e step 7, browser desk story | ✅ |
| R11 | reminder.rules.spec, reminders.e2e (both offsets, no duplicates, approved-request loan, borrower only), story.e2e step 9, browser demo clock | ✅ |
| R12 | fines.e2e, requests-validation.e2e, story.e2e step 10/12, browser overdue story | ⚠️ request block ✅; **desk check-out block ❌ (defect above)** |
| R13 | fine.calculator.spec (P4 boundaries), fines.e2e (growth, fixed at return), story.e2e step 10–11 | ✅ |
| R14 | safety.e2e (record, duplicate, case-insensitive ID, 400/404, permissions), story.e2e step 5, browser safety story | ✅ |
| R15 | requests-safety.e2e (per item, per user, no role bypass), loans.e2e (check-out), story.e2e step 4, browser safety story | ✅ |

## Review per test file

Each spec file also ends with a short `/* REVIEW */` block that repeats its verdict.

### New files

**`apps/api/test/permissions.e2e-spec.ts`** (R03), new.
- *Gap it fills:* each module checked only a sample of its endpoints.
- *What it does:* encodes docs/PERMISSIONS.md as a table and checks all 26 endpoints × {anonymous, Student, Loan Desk, Safety Officer, Finance Officer, IT Admin}. A denied caller must get exactly 401 or 403. An allowed caller must get past both guards; dummy ids keep these calls free of side effects. It also checks that a tampered payload, a token signed with another secret, and an expired token each get 401, with a valid control token first.
- *Result:* 157 cases, all pass. No permission gap.

**`apps/api/test/story.e2e-spec.ts`** (R01–R15), new.
- *Gap it fills:* no test followed one user across modules through HTTP alone.
- *The journey:*
  1. A new staff member signs up and the admin promotes them to Loan Desk.
  2. A new student signs up and is refused the Jigsaw (no briefing).
  3. The Safety Officer records the training, and the student's request is then pending under their ID.
  4. The new desk worker approves. The student is notified, and visitors see the item as RESERVED.
  5. The desk checks it out, due at the approved end date.
  6. A 12-hour reminder arrives, then the loan goes overdue with a 100 EGP fine and the student is blocked.
  7. The late return frees the item while the fine stays fixed.
  8. Finance records the payment and the student can request again.
- *Result:* 12 steps, all pass.

### Changed files

**`auth.e2e-spec.ts`** (R01)
- *Before:* adequate; tested only PASSPORT as an invalid type.
- *Missing cases added:*
  - missing, blank, lowercase and unknown `idType` (7 values) return 400 **and** leave no account behind (login → 401);
  - `role: 'IT_ADMIN'` in the sign-up body is ignored.
- *Result:* changed, all pass.

**`users.e2e-spec.ts`** (R04)
- *Before:* only LOAN_DESK was ever assigned.
- *Missing cases added:*
  - SAFETY_OFFICER and IT_ADMIN assignment, each taking effect on the user's existing token;
  - demotion back to Student;
  - a freshly signed-up staff ID starting as Student and then promoted;
  - unknown or malformed id → 404; anonymous → 401.
- *Result:* changed, all pass.

**`items.e2e-spec.ts`** (R06)
- *Before:* **lenient.** "every role sees status" only asserted that `body[0].status` was defined.
- *Change:* every item, for every role, must now have a P2 status that matches the visitor view and the detail endpoint.
- *Result:* changed, passes.

**`safety-flag.e2e-spec.ts`** (R07)
- *Before:* weak; checked 2 items.
- *Change:* all 15 detail pages, as a visitor and as a student, must expose a boolean that matches the catalogue (6 required, 9 not).
- *Result:* changed, passes.

**`live.e2e-spec.ts`** (R09)
- *Before:* only the *return* push was timed.
- *Change:* added the *check-out* push (AVAILABLE→BORROWED in under 5 s on the stream and on `GET /items/:id`).
- *Result:* changed, passes.

**`notifications.e2e-spec.ts`** (R10, R11)
- *Before:* **lenient.** The R10 test called `NotificationsService.send()` itself, so it would pass even if approve or deny sent nothing.
- *Change:* rewritten so the Loan Desk really approves one request and denies another. It then checks:
  - the borrower's bell messages, including the denial reason;
  - the unread count;
  - the two email subjects;
  - that another user received nothing.
- *Result:* changed, passes.

**`loans.e2e-spec.ts`** (R05, R02)
- *Before:* good. The RESERVED-pickup test inserts the approved request straight into the DB; it is kept, and the story spec now covers the same flow through HTTP.
- *Missing cases added:*
  - `" s1001 "` is stored as `S1001`;
  - returning an OVERDUE loan sets the item back to AVAILABLE;
  - an unknown or malformed loan id → 404.
- *Result:* changed, all pass.

**`requests-validation.e2e-spec.ts`** (R02, R08, R12, R15)
- *Before:* strong.
- *Missing cases added:*
  - a BORROWED item is refused with ITEM_UNAVAILABLE;
  - an unknown item → 404;
  - a body naming another user's `universityId`/`userId` still records the caller (R02 anti-spoofing).
- *Result:* changed, all pass.

**`requests-decisions.e2e-spec.ts`** (R10, R08)
- *Before:* strong.
- *Missing cases added:*
  - two borrowers request the same item; after the first approval, the second approval → 409, the item stays RESERVED and the loser's request stays PENDING;
  - the approval notification reaches only the requester;
  - the decision emails appear in the outbox;
  - an unknown request id → 404.
- *Result:* changed, all pass.

**`requests-safety.e2e-spec.ts`** (R15)
- *Before:* good.
- *Missing cases added:*
  - training recorded for T2005 does not let S1001 request;
  - untrained Loan Desk, Safety Officer and IT Admin are all refused (no role bypass).
- *Result:* changed, all pass.

**`safety.e2e-spec.ts`** (R14)
- *Before:* strong.
- *Missing cases added:*
  - a lowercase or padded university ID is recorded against the right user;
  - a malformed or missing `itemId`/`universityId` → 400.
- *Result:* changed, passes.

**`reminders.e2e-spec.ts`** (R11)
- *Before:* strong.
- *Missing case added:* a loan picked up from an approved request gets only the 12-hour reminder (it was checked out inside the 4-day window), timed to its own deadline and sent only to its borrower.
- *Result:* changed, passes.

**`fines.e2e-spec.ts`** (R12, R13)
- *Before:* strong.
- *Missing cases added:*
  - a loan returned on time is never marked overdue or fined;
  - an overdue item stays BORROWED, so others cannot request it;
  - with two unpaid fines, paying one keeps the borrower blocked (with the "still have other unpaid fines" notice), and paying both unblocks them;
  - **the desk must not check out to a fine-blocked borrower.**
- *Result:* changed. 3 pass and **1 fails as expected**, because of the defect above.

**`e2e/app.spec.ts`** (browser, R01–R15)
- *Before:* strong, serial and story-shaped.
- *Added:*
  - R07: the item page reads "Required before borrowing";
  - R02: the desk queue shows S1001 on the request;
  - R06: a logged-out visitor sees the approved Arduino as Reserved in the catalogue and on its detail page;
  - a new last story, R12: S1001, whose Arduino loan was left overdue by the demo-clock story, sees the blocked banner, but the desk can still check out a Raspberry Pi to her. This story **fails as expected**. It runs last so that serial mode skips nothing.
- *Result:* changed. 13 pass, 1 expected failure.

### Unchanged files

| File | Req | Verdict |
| --- | --- | --- |
| `guards.e2e-spec.ts` | R02, R03 | Adequate: probe routes test the guards independently. Pass. |
| `gps.e2e-spec.ts` | R03 (GPS rule) | Adequate: list, detail and SSE stream for every role. Pass. |
| `requests.e2e-spec.ts` | R08, R10 | Adequate smoke coverage; the detail is in the validation and decision specs. Pass. |
| `seed.e2e-spec.ts` | (fixtures) | Keeps the demo data the other tests rely on. Pass. |
| `fine.calculator.spec.ts` | R13 | Strong P4 boundary table (deadline, 1 ms, 24 h, 25 h, day 7, day 8). Pass. |
| `reminder.rules.spec.ts` | R11 | Strong: both P3 offsets and the edge cases. Pass. |
| `auth.service.spec.ts` | R01, R04 | Adequate unit test with a mocked model. Pass. |
| `requests.service.spec.ts` | R08, R12, R15 | Adequate, but fines and safety are mocked to pass by default, so these tests cannot prove those rules. The e2e specs do. Pass. |
| `safety.service.spec.ts` | R14, R15 | The "training on one item does not count for another" test is **circular** (its mock implements the rule). Kept; the real proof is in requests-safety.e2e. Pass. |
| `loans.service.spec.ts` | R05 | Adequate. There is no R12 case because the service has no such rule (see defect). Pass. |
| `fines.service.spec.ts`, `notifications.service.spec.ts`, `items.service.spec.ts`, `clock.service.spec.ts`, `auth.module.spec.ts` | various | Adequate unit tests of the wiring. Pass. |

## How to reproduce

```bash
cd M1/prototype
npm test             # API: 356 pass, 1 expected failure (fines.e2e R12 desk check-out)
npm run test:e2e     # browser: 13 pass, 1 expected failure (last R12 story)
npm run lint
```

Playwright needs its browser installed once: `npx playwright install chromium`.
