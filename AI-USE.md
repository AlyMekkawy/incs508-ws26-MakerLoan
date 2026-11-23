# AI Use Disclosure

AI was used for the prototype only. The SRS (`M1/SRS.md`) is hand-written.

| Date | Tool | Member | Purpose | Output | Verification |
| --- | --- | --- | --- | --- | --- |
| 2026-11-23 | Claude Code (Claude Opus 5.5) | Khaled Elmasry (Member 1) | P1-01: scaffold npm workspace (NestJS API + Next.js web, ESLint, Prettier, CORS, .env.example) | `M1/prototype/` scaffold files | Ran `npm install` and `npm run build`; both apps build. Reviewed every file. |
| 2026-11-23 | Claude Code (Claude Opus 5.5) | Khaled Elmasry (Member 1) | P1-02: Mongoose schemas for all 8 entities, in-memory MongoDB fallback, seed script | `apps/api/src/database/*`, `apps/api/src/seed/*`, seed test | Seed test passes (repeatable, all roles, 5+ categories); API booted with no MONGODB_URI and answered /health. Checked enums against the Team Plan. |
