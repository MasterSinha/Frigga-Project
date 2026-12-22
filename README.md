# OrbitFlow — Intelligent Workspace & Project Management Platform

OrbitFlow is a full-stack, multi-tenant SaaS workspace and project management platform built with **MongoDB, Express 5, React 19, Vite, and Node.js 22**.

---

## Project Description & Features

OrbitFlow helps teams organize multi-tenant workspaces, manage projects, collaborate on tasks with an interactive Kanban board, and monitor workspace productivity through real-time analytics and audit logs.

- **Authentication & Session Security:** Registration, login, logout, silent single-flight JWT refresh, SHA-256 hashed `HttpOnly` refresh cookies with rotation and family-based reuse detection, active session listing & revocation, and password updates.
- **Multi-Tenant Workspaces & RBAC:** Create and switch between workspaces, invite members by email, enforce 4-tier workspace roles (`owner`, `admin`, `member`, `viewer`), protect the last remaining owner, and transfer ownership atomically.
- **Project Management:** Create, filter, search, sort, paginate, and track projects with status, priority, date-range validation, and aggregated task completion statistics.
- **Interactive Kanban & Task Workflows:** 5-column Kanban board (`Backlog`, `To Do`, `In Progress`, `Review`, `Done`) powered by `@dnd-kit` with optimistic updates, serialized reorder mutations, rollback on failure, and task detail drawer.
- **Collaboration & Persistent Notification Outbox:** Task comments with `@mentions` validated against active workspace members, in-app notification center with unread counts and read/unread controls, and a persistent `NotificationOutbox` with bounded exponential-backoff retries and atomic worker claiming.
- **Audit Logs & Analytics:** Immutable workspace audit trail (`owner`/`admin` only) with metadata redaction, plus Recharts analytics powered by MongoDB aggregation pipelines.
- **Theme & Responsive Design:** Polished dark and light themes with Tailwind CSS v4, accessible dialogs/drawers, and route-level code splitting.

---

## Technology Stack

- **Frontend:** React 19, Vite 8, Tailwind CSS v4, React Router DOM, TanStack Query, Axios, React Hook Form, Zod, Recharts, Lucide React, `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`.
- **Backend:** Node.js 22, Express 5, MongoDB 8, Mongoose 9, `jsonwebtoken`, `bcryptjs`, `zod`, `helmet`, `express-rate-limit`, `cors`, `morgan`, `cookie-parser`.
- **Testing:** Vitest, Supertest, React Testing Library, `@testing-library/jest-dom`, `jsdom`.

---

## Architecture Overview

```text
React 19 + TanStack Query + Axios (In-memory Access JWT + Single-Flight Refresh)
        │
        │ HTTPS / JSON + HttpOnly Cookie (nexus_refresh_token)
        ▼
Express 5 Pipeline (RequestId → Helmet → CORS → RateLimiter → CookieParser)
        │
        ├── Auth & RBAC Middleware (JWT Verification + WorkspaceMember Lookup)
        ├── Zod Validation Middleware (Strict Body / Params / Query)
        ├── Thin Controllers → Domain Services → Mongoose Models
        └── Persistent Notification Outbox Worker (Atomic Claim + Bounded Retries)
        │
        ▼
MongoDB 8 (Workspace-Scoped Indexes + Aggregation Pipelines)
```

For detailed architecture, API contracts, and security design, see:
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- [docs/API.md](docs/API.md)
- [docs/SECURITY.md](docs/SECURITY.md)
- [docs/SECURITY_AUDIT.md](docs/SECURITY_AUDIT.md)
- [docs/TESTING.md](docs/TESTING.md)

---

## Directory Structure

```text
Frigg/
├── client/                     # React 19 + Vite frontend
│   ├── src/
│   │   ├── api/                # Axios client, tokenStore, queryKeys, endpoint modules
│   │   ├── components/         # Reusable UI primitives (ui/) and AppShell (layout/)
│   │   ├── context/            # AuthContext, WorkspaceContext, ThemeContext
│   │   ├── features/           # auth, workspaces, projects, tasks, notifications, audit, analytics, settings
│   │   ├── hooks/              # useAuth, useWorkspace, usePermissions, useDebounce
│   │   ├── pages/              # DashboardPage
│   │   └── routes/             # ProtectedRoute, GuestRoute
│   └── vite.config.js
├── server/                     # Express 5 + Mongoose backend
│   ├── src/
│   │   ├── config/             # Zod env validation & MongoDB connection lifecycle
│   │   ├── controllers/        # Thin HTTP request handlers
│   │   ├── middleware/         # authenticate, workspaceRbac, validate, rateLimiter, errorHandler
│   │   ├── models/             # User, RefreshToken, Workspace, WorkspaceMember, Project, Task, Comment, Notification, NotificationOutbox, AuditLog
│   │   ├── routes/             # /api/v1/* Express routers
│   │   ├── services/           # Business logic & workspace isolation
│   │   ├── utils/              # AppError, asyncHandler, tokens, logger, queryBuilder, transaction
│   │   └── validators/         # Strict Zod schemas
│   └── tests/                  # Vitest + Supertest integration suites
└── docs/                       # Architecture, API, Security, and Testing docs
```

---

## Prerequisites & Setup

- **Node.js:** `v22.17+`
- **MongoDB:** `v7+` / `v8+` running locally or MongoDB Atlas

### 1. Environment Variables

Copy `server/.env.example` to `server/.env` and configure strong random secrets (32+ characters):

```env
NODE_ENV=development
PORT=5000
MONGODB_URI=mongodb://127.0.0.1:27017/nexus_dev
MONGODB_TEST_URI=mongodb://127.0.0.1:27017/nexus_test
JWT_ACCESS_SECRET=replace_with_at_least_32_characters_random_access_secret
JWT_REFRESH_SECRET=replace_with_at_least_32_characters_random_refresh_secret
ACCESS_TOKEN_EXPIRES_IN=15m
REFRESH_TOKEN_EXPIRES_IN=7d
CLIENT_URL=http://localhost:5173
COOKIE_SECURE=false
```

Copy `client/.env.example` to `client/.env` if customizing the API URL (defaults to `/api/v1` via Vite proxy):

```env
VITE_API_BASE_URL=/api/v1
```

### 2. Installation

```bash
# Install backend dependencies
cd server
npm install

# Install frontend dependencies
cd ../client
npm install
```

### 3. Development Commands

```bash
# Start backend API (http://localhost:5000)
cd server
npm run dev

# Start frontend dev server (http://localhost:5173)
cd client
npm run dev
```

### 4. Testing, Verification & Known Limitations

```bash
# Backend integration & security tests (uses isolated nexus_test DB)
cd server
npm test
npm audit --omit=dev

# Frontend unit/integration tests, lint & production build
cd client
npm test
npm run lint
npm run build
```

**Verified Results:**
- **Backend (`server/`):** `13 passed (13)` test files, `55 passed (55)` integration & security tests; `npm audit --omit=dev` reported `0` vulnerabilities.
- **Frontend (`client/`):** `9 passed (9)` test files, `37 passed (37)` unit & integration tests; `npm run lint` reported `0` errors; `vite build` succeeded with route-level code splitting.

---

## Screenshots & Demonstration

Key screens implemented in OrbitFlow:
1. **Authentication:** Login and Registration with Zod validation and password visibility toggles.
2. **Overview Dashboard:** Workspace KPI summary cards, recent projects with completion progress, and live audit activity.
3. **Projects & Interactive Kanban:** Search/filter/sort project cards, project details, 5-column `@dnd-kit` Kanban board (`Backlog → To Do → In Progress → Review → Done`), and Task Detail Drawer with comments and `@mentions`.
4. **Collaboration & Governance:** Topbar Notification Center, Team & RBAC management, Owner/Admin Audit Activity feed, Recharts Analytics dashboard, and User Settings with Active Sessions management.

> **Demo / Screenshots:** Add captured screenshots under `docs/screenshots/` (e.g., `overview.png`, `projects.png`, `kanban.png`, `analytics.png`) or link a short walkthrough video before submitting.

---

## API Overview (`/api/v1`)

- **Auth & Sessions:** `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me`, `GET /auth/sessions`, `DELETE /auth/sessions/:sessionId`, `DELETE /auth/sessions`
- **User Settings:** `PATCH /users/me`, `PATCH /users/me/password`
- **Workspaces & Members:** `GET/POST /workspaces`, `GET/PATCH/DELETE /workspaces/:workspaceId`, `GET/POST /workspaces/:workspaceId/members`, `PATCH/DELETE /workspaces/:workspaceId/members/:memberId`
- **Projects:** `GET/POST /workspaces/:workspaceId/projects`, `GET/PATCH/DELETE /workspaces/:workspaceId/projects/:projectId`
- **Tasks & Kanban:** `GET /workspaces/:workspaceId/tasks`, `GET/POST /workspaces/:workspaceId/projects/:projectId/tasks`, `PATCH /workspaces/:workspaceId/projects/:projectId/tasks/reorder`, `GET/PATCH/DELETE /workspaces/:workspaceId/tasks/:taskId`
- **Comments:** `GET/POST /workspaces/:workspaceId/tasks/:taskId/comments`, `PATCH/DELETE /workspaces/:workspaceId/tasks/:taskId/comments/:commentId`
- **Notifications:** `GET /notifications`, `PATCH /notifications/:notificationId/read`, `PATCH /notifications/read-all`
- **Audit & Analytics:** `GET /workspaces/:workspaceId/audit-logs`, `GET /workspaces/:workspaceId/analytics`

---

## Deployment Notes

1. Set `NODE_ENV=production` and `COOKIE_SECURE=true` behind an HTTPS reverse proxy (`trust proxy = 1` is enabled in production).
2. Use a MongoDB Replica Set / Atlas cluster so `withTransaction` executes multi-document ACID transactions.
3. Build the frontend (`cd client && npm run build`) and serve `client/dist/` via CDN or static host with `CLIENT_URL` matching the deployed origin.

## Known Limitations

- **Standalone MongoDB Transactions:** On standalone MongoDB (local development), `withTransaction` falls back to sequential writes; multi-document rollback and outbox atomicity require a replica set in production.
- **Test-Mode Rate Limiting:** Express rate limiters are skipped when `NODE_ENV=test` so automated suites do not exhaust per-IP thresholds.
- **Audit Log Delivery:** Audit persistence is best-effort and isolated from primary domain writes so an audit DB failure never blocks user operations.

---

## Code0 Usage Experience (5 Specific Development Activities)

Throughout building OrbitFlow, AI-assisted development (Code0 workflow) was used to scaffold modules, diagnose test failures, and verify security/architecture contracts. Below are 5 specific development activities with what was generated, what was independently verified, and what was changed:

1. **Standalone MongoDB Transaction Fallback (`server/src/utils/transaction.js`)**
   - **Generated:** Implemented a `withTransaction` helper wrapping Mongoose sessions/transactions for workspace creation and cascading deletes.
   - **Independently Checked:** Ran `npm test` (`vitest run`) against local standalone MongoDB `v8.2.1`; all 4 tests in `module5.workspace.test.js` failed (`500`) with `"This MongoDB deployment does not support retryable writes"`.
   - **Changed:** Updated `withTransaction` to detect `"does not support retryable writes"` alongside replica-set transaction errors and fall back cleanly to sequential writes on standalone MongoDB while preserving ACID transactions on replica sets. Re-running `npm test` passed all 31 tests across 5 files.

2. **Test Database Race Condition Fix (`server/vitest.config.js`, `server/src/services/auth.service.js`)**
   - **Generated:** Initial Vitest configuration ran backend test suites in parallel against `nexus_test`.
   - **Independently Checked:** Observed 3 intermittent failures (`DocumentNotFoundError` / `INVALID_REFRESH_TOKEN`) between `module3.auth.test.js` and `module4.refresh.test.js` due to concurrent `deleteMany({})` calls, plus Mongoose deprecation warnings on `new: false`.
   - **Changed:** Set `fileParallelism: false` in `server/vitest.config.js` and replaced `new: false` with `returnDocument: 'before'` in `auth.service.js`. All 27 tests across 4 files passed with zero warnings.

3. **Express 5 & Dependency Compatibility Verification (`server/src/middleware/validate.js`, `rateLimiter.js`, `client/package.json`)**
   - **Generated:** Initial request validation, rate-limiting middleware, and frontend testing dependencies.
   - **Independently Checked:** Verified that Express 5 exposes `req.query` as a read-only getter (preventing direct reassignment), noticed `express-rate-limit` default-export deprecation warnings in test logs, and hit a peer-dependency conflict between `@testing-library/jest-dom@8.0.0` and `vitest@3.2.7`.
   - **Changed:** Stored parsed query data in `req.validatedQuery`, switched to named `{ rateLimit }` import, and pinned `@testing-library/jest-dom@^6.6.3`.

4. **Phase 5 Backend Contract Audit (`docs/PHASE5_BACKEND_PROPOSAL.md`)**
   - **Generated:** Planned frontend collaboration and analytics screens (`Comments`, `@Mentions`, `Notifications`, `AuditLog`, `Analytics`).
   - **Independently Checked:** Audited `server/src/` before writing frontend code and confirmed those backend endpoints did not exist yet—avoiding mocked or broken API calls.
   - **Changed:** Documented the missing contracts in `docs/PHASE5_BACKEND_PROPOSAL.md` and implemented each backend module (`Comment`, `Notification`, `NotificationOutbox`, `AuditLog`, `Analytics`) with Supertest coverage before integrating the frontend UI.

5. **Post-Integration Regression Bug Catches (`server/src/services/task.service.js`, `analytics.service.js`)**
   - **Generated:** Integrated audit logging hooks and MongoDB analytics aggregation pipelines across existing services.
   - **Independently Checked:** Executed the full `npm test` regression suite immediately after integration and caught two `ReferenceError` bugs: `actorUserId` referenced inside `getTaskById`, and `unassignedTasks` vs. `unassignedCount` in `analytics.service.js`.
   - **Changed:** Fixed both defects and verified `12 passed (12)` test files (`53 passed (53)` tests) before completing Phase 6 (`55 passed (55)` tests across `13` files).

See [AI_USAGE.md](AI_USAGE.md) for the full development log.
