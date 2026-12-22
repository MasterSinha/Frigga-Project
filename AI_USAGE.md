# AI-Assisted Development Log (`AI_USAGE.md`)

> **Tool Used:** Google Antigravity (AI Engineering Assistant)  
> **Note:** This project was built with **Antigravity**, not Code0. All entries below reflect genuine, verified development activities, checks, and outcomes from this session.

---

## Activity 1 — Standalone MongoDB Transaction Fallback (`server/src/utils/transaction.js`)
- **Task:** Implement workspace creation (`Workspace` + `WorkspaceMember`) and cascading deletes using Mongoose sessions/transactions.
- **AI Assistance:** Generated `withTransaction` wrapper with fallback when MongoDB reports `Transaction numbers are only allowed on a replica set member`.
- **Independent Verification:** Executed `npm test` (`vitest run`) against local MongoDB `v8.2.1`. All 4 tests in `module5.workspace.test.js` initially failed (`500`) with `"This MongoDB deployment does not support retryable writes"`.
- **Change & Outcome:** Updated `withTransaction` to detect `does not support retryable writes` and fall back cleanly on standalone MongoDB while preserving replica-set transactions. Re-ran `npm test`: `5 passed (5)` test files, `31 passed (31)` tests.

## Activity 2 — Test Database Race Condition Resolution (`server/vitest.config.js`)
- **Task:** Run `module3.auth.test.js` and `module4.refresh.test.js` against the isolated `nexus_test` database.
- **AI Assistance:** Initial Vitest config ran test files in parallel.
- **Independent Verification:** Running `npm test` produced 3 failures (`DocumentNotFoundError` / `INVALID_REFRESH_TOKEN`) because parallel suites executed `User.deleteMany({})` and `RefreshToken.deleteMany({})` simultaneously on `nexus_test`.
- **Change & Outcome:** Configured `fileParallelism: false` in `server/vitest.config.js` and replaced deprecated `new: false` with `returnDocument: 'before'` in `auth.service.js`. Re-ran `npm test`: `4 passed (4)` test files, `27 passed (27)` tests with zero deprecation warnings.

## Activity 3 — Express 5 & Dependency Compatibility Verification
- **Task:** Configure Zod validation middleware, rate limiting, and frontend testing tools.
- **AI Assistance:** Scaffolded `validate.js`, `rateLimiter.js`, and Vitest setup.
- **Independent Verification:**
  - Verified Express 5 exposes `req.query` as a read-only getter, so `validate.js` writes parsed query values to `req.validatedQuery` instead of mutating `req.query`.
  - Observed `express-rate-limit` default export deprecation warning in `npm test` output and switched to named `{ rateLimit }`.
  - Observed `@testing-library/jest-dom@8.0.0` peer conflict with `vitest@3.2.7` during `npm install` and pinned `@testing-library/jest-dom@^6.6.3`.

## Activity 4 — Phase 5 Backend Contract Audit (`docs/PHASE5_BACKEND_PROPOSAL.md`)
- **Task:** Prepare frontend collaboration and analytics modules.
- **AI Assistance:** Inspected `server/src/` before writing frontend code.
- **Independent Verification:** Confirmed `Comment`, `Notification`, `AuditLog`, and `Analytics` endpoints did not yet exist in `server/src/`, documented the gap in `docs/PHASE5_BACKEND_PROPOSAL.md`, and implemented each backend module incrementally with full Supertest coverage before wiring the frontend UI.

## Activity 5 — Post-Integration Bug Catches via Automated Regression Suites
- **Task:** Integrate `AuditLog` hooks and `Analytics` aggregations across existing services.
- **Independent Verification:** Running `npm test` caught two regressions immediately:
  1. `getTaskById` in `task.service.js` accidentally received an audit block referencing `actorUserId` (`ReferenceError`).
  2. `analytics.service.js` returned `unassignedTasks` instead of `unassignedCount` (`ReferenceError`).
- **Change & Outcome:** Fixed both defects and re-ran the full backend suite: `12 passed (12)` test files, `53 passed (53)` tests.
