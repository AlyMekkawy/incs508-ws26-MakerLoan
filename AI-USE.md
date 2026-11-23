# AI Use Disclosure

AI was used for the prototype only. The SRS (`M1/SRS.md`) is hand-written.

| Date | Tool | Member | Purpose | Output | Verification |
| --- | --- | --- | --- | --- | --- |
| 2026-11-23 | Claude Code (Claude Opus 5.5) | Khaled Elmasry (Member 1) | P1-01: scaffold npm workspace (NestJS API + Next.js web, ESLint, Prettier, CORS, .env.example) | `M1/prototype/` scaffold files | Ran `npm install` and `npm run build`; both apps build. Reviewed every file. |
| 2026-11-23 | Claude Code (Claude Opus 5.5) | Khaled Elmasry (Member 1) | P1-02: Mongoose schemas for all 8 entities, in-memory MongoDB fallback, seed script | `apps/api/src/database/*`, `apps/api/src/seed/*`, seed test | Seed test passes (repeatable, all roles, 5+ categories); API booted with no MONGODB_URI and answered /health. Checked enums against the Team Plan. |
| 2026-11-23 | Claude Code (Claude Opus 5.5) | Khaled Elmasry (Member 1) | P1-03: register/login/me API with P1 ID-type validation, bcrypt, JWT | `apps/api/src/auth/*`, unit + e2e tests | Unit + e2e tests pass (PASSPORT rejected, student/staff sign-up + login, duplicate 409). Read through validation messages. |
| 2026-11-23 | Claude Code (Claude Opus 5.5) | Khaled Elmasry (Member 1) | P1-04: global JwtAuthGuard + @Public, @Roles + RolesGuard (IT Admin passes all), @CurrentUser, docs/PERMISSIONS.md | `apps/api/src/auth/*`, guard e2e tests | e2e tests: pass + fail case for every role, student 403 on all privileged probes, Loan Desk 403 on Finance. |
| 2026-11-23 | Claude Code (Claude Opus 5.5) | Khaled Elmasry (Member 1) | P2-01: items list/detail/filter (public), create/edit (Loan Desk), ItemsService.setStatus, GPS stripped for non-Safety/Admin | `apps/api/src/items/*`, items e2e tests | e2e: visitor + every role see status, filters, GPS absent for Student/Desk/Finance, 403 for student edits. |
| 2026-11-23 | Claude Code (Claude Opus 5.5) | Khaled Elmasry (Member 1) | P2-03: check-out/return API against university ID, atomic setStatus, FinesService.onReturn hook | `apps/api/src/loans/*`, loans e2e tests, ObjectId fix in schemas | e2e: BORROWED->AVAILABLE + history, unknown ID 404, double checkout 409, reserved item only to approved borrower, non-desk 403. A failing test exposed wrong ObjectId type in schemas; fixed. |
