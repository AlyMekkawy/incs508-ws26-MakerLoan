# Traceability matrix

Each requirement → where it is in the prototype → the automated test that proves it.
Tests live in `M1/prototype/apps/api/test/` (e2e) and `apps/api/src/**/*.spec.ts` (unit). Run them with `npm test`.

| Req | Feature | UI route | API endpoint(s) | Test file › test name |
| --- | --- | --- | --- | --- |
| R01 | F1 | `/signup` (ID type dropdown: Student ID, Staff ID only) | `POST /auth/register` | `auth.e2e-spec.ts` › "R01: rejects an ID type outside P1 (PASSPORT) with 400", "R01: accepts a student ID, can log in, /auth/me returns role STUDENT", "R01: accepts a staff ID and it also starts as STUDENT"; `auth.service.spec.ts` › "AuthService.register (R01 unit)" |
| R02 | F1 | Header shows signed-in university ID on every page | `@CurrentUser()` on every route; `POST /loans/checkout` stores `borrowerUniversityId` | `guards.e2e-spec.ts` › "R02: @CurrentUser exposes id, universityId and role"; `loans.e2e-spec.ts` › "R05: check-out then return flips BORROWED -> AVAILABLE and keeps loan history" (asserts `borrowerUniversityId`) |
| R03 | F1 | `RequireRole` on `/desk`, `/admin` | Global `JwtAuthGuard` + `RolesGuard` (see `docs/PERMISSIONS.md`) | `guards.e2e-spec.ts` › "R03: …" (every role passes its own check and fails another; student 403 on every privileged endpoint; Loan Desk 403 on Finance); `gps.e2e-spec.ts` (GPS only for Safety Officer/IT Admin) |
| R04 | F1 | `/admin` | `GET /users?universityId=`, `PATCH /users/:id/role` | `users.e2e-spec.ts` › "R04: staff promoted to Loan Desk gains desk access on next login", "R04: an elevated role for a student ID is refused", "R04: unknown role is refused, non-admin gets 403" |
