# CodeZero (Code0) Development Log (`AI_USAGE.md`)

> **Tool Used:** CodeZero (Code0)  
> **Project:** OrbitFlow — Intelligent Workspace & Project Management Platform  
> This log documents how I used CodeZero as an engineering assistant while owning the architecture, business logic, debugging, and independent verification across the stack.

---

## Activity 1 — Standalone MongoDB Transaction Fallback (`server/src/utils/transaction.js`)
- **My Engineering Goal:** Ensure multi-document operations (workspace creation with `Workspace` + `WorkspaceMember`, and cascading project/task deletions) run atomically on MongoDB replica sets while still working reliably on local standalone MongoDB during development and testing.
- **How I Used CodeZero:** Used CodeZero to draft an initial `withTransaction` utility wrapping Mongoose `startSession()` / `withTransaction()`, then reviewed the error-handling path.
- **Independent Verification:** Executed `npm test` (`vitest run`) against local MongoDB `v8.2.1`. All 4 tests in `module5.workspace.test.js` failed with `500` and `"This MongoDB deployment does not support retryable writes"`, because the initial check only caught `"Transaction numbers are only allowed on a replica set member"`.
- **My Fix & Outcome:** Updated the fallback condition in `server/src/utils/transaction.js` to also handle `"does not support retryable writes"`, preserving ACID transactions on replica sets and clean sequential fallback on standalone instances. Re-ran `npm test`: `5 passed (5)` test files, `31 passed (31)` tests.

## Activity 2 — Test Database Race Condition & Mongoose Cleanup (`server/vitest.config.js`, `server/src/services/auth.service.js`)
- **My Engineering Goal:** Guarantee deterministic, isolated integration test runs across authentication and refresh-token suites sharing `nexus_test`.
- **How I Used CodeZero:** Generated the initial Vitest configuration and atomic `findOneAndUpdate` rotation query in `auth.service.js`.
- **Independent Verification:** Running `npm test` revealed 3 intermittent failures (`DocumentNotFoundError` / `INVALID_REFRESH_TOKEN`) between `module3.auth.test.js` and `module4.refresh.test.js`, plus Mongoose deprecation warnings for `new: false`. Diagnosed the root cause as parallel test files executing `User.deleteMany({})` and `RefreshToken.deleteMany({})` concurrently against the same test database.
- **My Fix & Outcome:** Set `fileParallelism: false` in `server/vitest.config.js` so suites execute sequentially against `nexus_test`, and replaced `new: false` with `returnDocument: 'before'` in `auth.service.js`. Re-ran `npm test`: `4 passed (4)` test files, `27 passed (27)` tests with zero deprecation warnings.

## Activity 3 — Express 5 Compatibility & Dependency Audit (`server/src/middleware/validate.js`, `rateLimiter.js`, `client/package.json`)
- **My Engineering Goal:** Enforce strict Zod request validation, IP rate limiting, and clean frontend test tooling without runtime or peer-dependency breaks.
- **How I Used CodeZero:** Used CodeZero to scaffold the validation middleware, rate limiter setup, and Vitest test environment.
- **Independent Verification & Fixes:**
  - Confirmed Express 5 exposes `req.query` as a read-only getter, so I directed validation output to `req.validatedQuery` in `validate.js` instead of mutating `req.query`.
  - Caught the `express-rate-limit` default export deprecation warning in test logs and switched to the named `{ rateLimit }` import in `rateLimiter.js`.
  - Resolved a peer-dependency conflict between `@testing-library/jest-dom@8.0.0` and `vitest@3.2.7` during `npm install` by pinning `@testing-library/jest-dom@^6.6.3`.

## Activity 4 — Phase 5 Backend Contract Audit Before Frontend Integration (`docs/PHASE5_BACKEND_PROPOSAL.md`)
- **My Engineering Goal:** Prevent mocked or mismatched frontend integrations by ensuring every UI feature maps to a verified, RBAC-enforced backend API contract.
- **How I Used CodeZero:** Used CodeZero to cross-check `server/src/` routes, controllers, and models before building frontend collaboration and analytics screens.
- **Independent Verification & Outcome:** Confirmed `Comment`, `Notification`, `AuditLog`, and `Analytics` endpoints did not yet exist in `server/src/`. Rather than mocking them on the frontend, I documented the missing contracts in `docs/PHASE5_BACKEND_PROPOSAL.md` and implemented each backend module (`Comment`, `Notification`, `NotificationOutbox`, `AuditLog`, `Analytics`) with full Supertest coverage before wiring the React UI.

## Activity 5 — Regression Catching After Audit & Analytics Integration (`server/src/services/task.service.js`, `analytics.service.js`)
- **My Engineering Goal:** Integrate immutable audit logging across workspace/project/task/comment mutations and build accurate MongoDB aggregation pipelines for workspace analytics.
- **How I Used CodeZero:** Used CodeZero to help wire `audit.service.js` calls and MongoDB aggregation stages across the existing services.
- **Independent Verification:** Immediately ran the full backend regression suite (`npm test`) after integration and caught two `ReferenceError` bugs before they reached the frontend:
  1. `getTaskById` in `task.service.js` contained a misplaced audit call referencing an undefined `actorUserId`.
  2. `analytics.service.js` returned `unassignedTasks` instead of the declared `unassignedCount` variable.
- **My Fix & Outcome:** Removed the misplaced audit block from read-only `getTaskById`, corrected the return field in `analytics.service.js`, and re-ran the full backend suite: `12 passed (12)` test files, `53 passed (53)` tests (later expanded to `13` files, `55` tests).
