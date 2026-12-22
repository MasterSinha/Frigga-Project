# OrbitFlow — Backend Testing Documentation

## 1. Test Stack & Environment
- **Runner:** Vitest `3.2.7`
- **HTTP Assertions:** Supertest
- **Isolated Database:** `MONGODB_TEST_URI` (`mongodb://127.0.0.1:27017/nexus_test`), selected automatically when `NODE_ENV=test` via [env.js](file:///d:/Frigg/server/src/config/env.js).
- **Execution Mode:** `fileParallelism: false` in [vitest.config.js](file:///d:/Frigg/server/vitest.config.js) so integration suites run sequentially against the isolated test database without cross-file cleanup interference.

## 2. Commands

```bash
cd server
npm test          # Run all backend test suites once (vitest run)
npm run test:watch # Watch mode during development
```

### Local Setup Requirements
- Node.js `v22+`
- MongoDB `8.x` running locally (`mongodb://127.0.0.1:27017`)
- `server/.env` configured from `server/.env.example` with 32+ character `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET`

## 3. Verified Test Suite Results

Last full run: **`8 passed (8)` test files, `41 passed (41)` tests** (0 failures, 0 skipped).

| Suite | Tests | Scope Covered |
| :--- | :---: | :--- |
| [module1.db.test.js](file:///d:/Frigg/server/tests/module1.db.test.js) | 5 | Zod env validation, invalid URI rejection, URI/log secret redaction, MongoDB connect/disconnect |
| [module2.app.test.js](file:///d:/Frigg/server/tests/module2.app.test.js) | 7 | `/api/v1/health`, correlation ID, 404 envelope, malformed JSON, Zod validation, CORS allow/reject, Mongoose/JWT error normalization, production 500 sanitization |
| [module3.auth.test.js](file:///d:/Frigg/server/tests/module3.auth.test.js) | 8 | Registration, SHA-256 refresh token storage, `HttpOnly` cookie flags, duplicate email `409`, invalid payload `400`, login, generic `401`, inactive user `403`, `/me` JWT claims, logout revocation |
| [module4.refresh.test.js](file:///d:/Frigg/server/tests/module4.refresh.test.js) | 7 | Atomic refresh rotation, family preservation, missing/invalid/expired tokens, reuse detection + family revocation, concurrent refresh race (`[200, 401]`), inactive user, logout after rotation, session list & individual/bulk revocation |
| [module5.workspace.test.js](file:///d:/Frigg/server/tests/module5.workspace.test.js) | 4 | Multi-workspace creation + unique slugs, joined-only listing, RBAC read/update/delete, duplicate membership `409`, role escalation prevention, last-owner protection, ownership transfer, cross-workspace IDOR, invalid IDs, inactive users |
| [module6.project.test.js](file:///d:/Frigg/server/tests/module6.project.test.js) | 3 | Project CRUD, pagination/search/filter/semantic priority & dueDate sorting, `owner`/`admin`/`member`/`viewer`/`outsider` permissions, cross-workspace IDOR, invalid dates, mass assignment |
| [module7.task.test.js](file:///d:/Frigg/server/tests/module7.task.test.js) | 4 | Task CRUD, assignment/unassignment, invalid assignee `400`, `completedAt` transitions, project stats aggregation, intra/cross-column Kanban reordering, overdue/search/filter/sort, RBAC, IDOR, cascading project deletion |
| [module8.security.e2e.test.js](file:///d:/Frigg/server/tests/module8.security.e2e.test.js) | 3 | Expired/invalid-signature/wrong-audience JWTs, cross-workspace & cross-project task/reorder IDOR, full 13-step E2E workflow, cascading workspace deletion |

## 4. Known Test Limitations
- Rate limiting (`express-rate-limit`) is skipped when `NODE_ENV=test` so integration suites do not exhaust per-IP thresholds.
- Local MongoDB runs as a standalone instance rather than a replica set; multi-document transaction rollback on partial failures is only active when deployed on a MongoDB replica set / Atlas.
