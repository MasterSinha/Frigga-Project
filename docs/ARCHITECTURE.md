# NEXUS — System & Technical Architecture

> **Version:** 1.0.0  
> **Product:** NEXUS – Intelligent Workspace & Project Management Platform  
> **Stack:** MongoDB · Express 5 · React 19 (Vite) · Node.js 22  

---

## 1. System Overview & High-Level Architecture

NEXUS is a multi-tenant, workspace-isolated SaaS project management platform. Every operational resource (`Project`, `Task`, `Comment`, `Notification`, `AuditLog`) is strictly scoped to a `Workspace` and guarded by both authentication (`JWT`) and workspace-level Role-Based Access Control (`RBAC`).

```mermaid
flowchart TB
    subgraph Client["Frontend (React 19 + Vite + Tailwind CSS)"]
        UI["Pages & UI Components"]
        RQ["TanStack Query Cache"]
        CTX["AuthContext / WorkspaceContext / ThemeContext"]
        AX["Axios Client (Silent 401 Refresh Queue)"]
        UI --> RQ
        UI --> CTX
        RQ --> AX
        CTX --> AX
    end

    subgraph Server["Backend (Node.js 22 + Express 5)"]
        MW["Security & Request Pipeline\n(Helmet, CORS, RateLimit, Morgan, CookieParser)"]
        AUTH["Auth Middleware\n(JWT Access Verification)"]
        RBAC["Workspace & Object RBAC Middleware"]
        VAL["Zod Request Validation"]
        CTRL["Controllers (Thin HTTP Layer)"]
        SVC["Services (Business Logic & Isolation)"]
        MDL["Mongoose Models"]

        MW --> AUTH --> RBAC --> VAL --> CTRL --> SVC --> MDL
    end

    subgraph Data["Data & Persistence"]
        MDB[("MongoDB 8.x")]
    end

    AX -- "HTTPS / JSON + HttpOnly Refresh Cookie" --> MW
    MDL --> MDB
```

### Frontend-to-Backend Request Flow

1. **Public / Auth Bootstrap:** On initial load, `AuthContext` calls `POST /api/v1/auth/refresh` with `withCredentials: true`. If a valid `HttpOnly` refresh cookie is present, the server rotates the refresh token, sets a new cookie, and returns a short-lived `accessToken` + `user` profile.
2. **Authenticated Request:** The Axios request interceptor attaches `Authorization: Bearer <accessToken>` from in-memory state (never `localStorage`).
3. **Server Pipeline:**
   - `helmet` sets security headers; `cors` validates origin and allows credentials; `express-rate-limit` throttles abusive traffic.
   - `authenticate` verifies the JWT signature and expiry, attaching `req.user`.
   - `requireWorkspaceMember` / `requireWorkspaceRole(...)` resolves membership from `WorkspaceMember` using `workspaceId` (from route params or resolved from the target resource) and enforces role permissions.
   - `validate(schema)` parses `body`, `query`, and `params` with Zod, stripping unknown fields.
   - Controller delegates to Service, which executes Mongoose queries always constrained by `workspaceId`.
4. **Token Expiry Handling:** If an API call returns `401 TOKEN_EXPIRED`, the Axios response interceptor queues concurrent failed requests, triggers a single `POST /api/v1/auth/refresh`, updates the in-memory token, and replays all queued requests seamlessly.

---

## 2. Database Design (MongoDB + Mongoose)

### Entity-Relationship Diagram

```mermaid
erDiagram
    User ||--o{ RefreshToken : "owns"
    User ||--o{ WorkspaceMember : "belongs to"
    Workspace ||--o{ WorkspaceMember : "has"
    Workspace ||--o{ Project : "contains"
    Workspace ||--o{ Task : "scopes"
    Workspace ||--o{ AuditLog : "records"
    Project ||--o{ Task : "contains"
    Task ||--o{ Comment : "has"
    User ||--o{ Notification : "receives"

    User {
        ObjectId _id
        string name
        string email UK
        string passwordHash
        string avatarUrl
        string jobTitle
        boolean isActive
        date lastLoginAt
    }

    RefreshToken {
        ObjectId _id
        ObjectId userId FK
        string tokenHash UK
        string familyId
        boolean isRevoked
        ObjectId replacedByTokenId
        date expiresAt
    }

    Workspace {
        ObjectId _id
        string name
        string slug UK
        string description
        ObjectId ownerId FK
        object settings
    }

    WorkspaceMember {
        ObjectId _id
        ObjectId workspaceId FK
        ObjectId userId FK
        string role
        ObjectId invitedBy FK
        date joinedAt
    }

    Project {
        ObjectId _id
        ObjectId workspaceId FK
        string name
        string key
        string description
        string status
        ObjectId ownerId FK
        ObjectId[] memberIds
        date startDate
        date dueDate
    }

    Task {
        ObjectId _id
        ObjectId workspaceId FK
        ObjectId projectId FK
        string title
        string description
        string status
        string priority
        number position
        ObjectId assigneeId FK
        ObjectId reporterId FK
        date dueDate
        string[] tags
    }

    Comment {
        ObjectId _id
        ObjectId workspaceId FK
        ObjectId taskId FK
        ObjectId authorId FK
        string body
        ObjectId[] mentions
        boolean isEdited
    }

    Notification {
        ObjectId _id
        ObjectId workspaceId FK
        ObjectId recipientId FK
        ObjectId actorId FK
        string type
        string title
        string message
        string entityType
        ObjectId entityId
        boolean isRead
    }

    AuditLog {
        ObjectId _id
        ObjectId workspaceId FK
        ObjectId actorId FK
        string action
        string entityType
        ObjectId entityId
        object metadata
        string ipAddress
    }
```

### Schema Specifications & Indexes

#### 2.1 `User`
- **Fields:**
  - `name`: `String`, required, trim, minlength 2, maxlength 80
  - `email`: `String`, required, lowercase, trim, unique
  - `passwordHash`: `String`, required, `select: false`
  - `avatarUrl`: `String`, default `null`
  - `jobTitle`: `String`, maxlength 80, default `""`
  - `preferences`: `{ theme: { type: String, enum: ['light', 'dark', 'system'], default: 'dark' }, emailNotifications: { type: Boolean, default: true } }`
  - `isActive`: `Boolean`, default `true`
  - `lastLoginAt`: `Date`
  - `timestamps: true`
- **Indexes:** `{ email: 1 }` (unique)

#### 2.2 `RefreshToken`
- **Fields:**
  - `userId`: `ObjectId` ref `User`, required
  - `tokenHash`: `String`, required (SHA-256 hash of opaque random token)
  - `familyId`: `String`, required (UUID grouping a login session's rotation chain)
  - `isRevoked`: `Boolean`, default `false`
  - `revokedAt`: `Date`, default `null`
  - `replacedByTokenHash`: `String`, default `null`
  - `userAgent`: `String`
  - `ipAddress`: `String`
  - `expiresAt`: `Date`, required
  - `timestamps: true`
- **Indexes:**
  - `{ tokenHash: 1 }` (unique)
  - `{ userId: 1, familyId: 1 }`
  - `{ expiresAt: 1 }` with `expireAfterSeconds: 0` (MongoDB TTL auto-cleanup)

#### 2.3 `Workspace`
- **Fields:**
  - `name`: `String`, required, trim, minlength 2, maxlength 80
  - `slug`: `String`, required, lowercase, trim, unique
  - `description`: `String`, maxlength 500, default `""`
  - `ownerId`: `ObjectId` ref `User`, required
  - `timestamps: true`
- **Indexes:** `{ slug: 1 }` (unique), `{ ownerId: 1 }`

#### 2.4 `WorkspaceMember`
- **Fields:**
  - `workspaceId`: `ObjectId` ref `Workspace`, required
  - `userId`: `ObjectId` ref `User`, required
  - `role`: `String`, enum `['owner', 'admin', 'member', 'viewer']`, required, default `'member'`
  - `invitedBy`: `ObjectId` ref `User`
  - `joinedAt`: `Date`, default `Date.now`
  - `timestamps: true`
- **Indexes:**
  - `{ workspaceId: 1, userId: 1 }` (unique compound — prevents duplicate memberships)
  - `{ userId: 1 }` (fast lookup of user's workspaces)

#### 2.5 `Project`
- **Fields:**
  - `workspaceId`: `ObjectId` ref `Workspace`, required
  - `name`: `String`, required, trim, minlength 2, maxlength 120
  - `key`: `String`, required, uppercase, trim, minlength 2, maxlength 10 (e.g., `NEX`)
  - `description`: `String`, maxlength 2000, default `""`
  - `status`: `String`, enum `['planned', 'active', 'on_hold', 'completed', 'archived']`, default `'active'`
  - `ownerId`: `ObjectId` ref `User`, required
  - `memberIds`: `[{ type: ObjectId, ref: 'User' }]`
  - `startDate`: `Date`
  - `dueDate`: `Date`
  - `timestamps: true`
- **Indexes:**
  - `{ workspaceId: 1, key: 1 }` (unique compound — project keys unique per workspace)
  - `{ workspaceId: 1, status: 1, updatedAt: -1 }`

#### 2.6 `Task`
- **Fields:**
  - `workspaceId`: `ObjectId` ref `Workspace`, required (denormalized for strict isolation & fast aggregation)
  - `projectId`: `ObjectId` ref `Project`, required
  - `taskNumber`: `Number`, required (sequential per project, e.g., `NEX-12`)
  - `title`: `String`, required, trim, minlength 2, maxlength 200
  - `description`: `String`, maxlength 5000, default `""`
  - `status`: `String`, enum `['backlog', 'todo', 'in_progress', 'review', 'done']`, default `'todo'`
  - `priority`: `String`, enum `['low', 'medium', 'high', 'urgent']`, default `'medium'`
  - `position`: `Number`, required, default `0` (ordering within Kanban column)
  - `assigneeId`: `ObjectId` ref `User`, default `null`
  - `reporterId`: `ObjectId` ref `User`, required
  - `dueDate`: `Date`, default `null`
  - `completedAt`: `Date`, default `null`
  - `tags`: `[{ type: String, trim: true, maxlength: 30 }]`
  - `timestamps: true`
- **Indexes:**
  - `{ workspaceId: 1, projectId: 1, status: 1, position: 1 }` (Kanban board queries)
  - `{ workspaceId: 1, assigneeId: 1, status: 1 }` (My Tasks / workload)
  - `{ workspaceId: 1, dueDate: 1 }` (Overdue analytics)
  - `{ projectId: 1, taskNumber: 1 }` (unique compound)
  - Text index on `{ title: 'text', description: 'text' }` for search

#### 2.7 `Comment`
- **Fields:**
  - `workspaceId`: `ObjectId` ref `Workspace`, required
  - `taskId`: `ObjectId` ref `Task`, required
  - `authorId`: `ObjectId` ref `User`, required
  - `body`: `String`, required, trim, minlength 1, maxlength 3000
  - `mentions`: `[{ type: ObjectId, ref: 'User' }]`
  - `isEdited`: `Boolean`, default `false`
  - `timestamps: true`
- **Indexes:** `{ workspaceId: 1, taskId: 1, createdAt: 1 }`

#### 2.8 `Notification`
- **Fields:**
  - `workspaceId`: `ObjectId` ref `Workspace`, required
  - `recipientId`: `ObjectId` ref `User`, required
  - `actorId`: `ObjectId` ref `User`, required
  - `type`: `String`, enum `['task_assigned', 'task_status_changed', 'comment_added', 'mention', 'workspace_invite', 'project_updated']`, required
  - `title`: `String`, required, maxlength 160
  - `message`: `String`, required, maxlength 500
  - `entityType`: `String`, enum `['workspace', 'project', 'task', 'comment']`
  - `entityId`: `ObjectId`
  - `isRead`: `Boolean`, default `false`
  - `readAt`: `Date`, default `null`
  - `timestamps: true`
- **Indexes:**
  - `{ recipientId: 1, isRead: 1, createdAt: -1 }`
  - `{ workspaceId: 1, recipientId: 1 }`

#### 2.9 `AuditLog`
- **Fields:**
  - `workspaceId`: `ObjectId` ref `Workspace`, required
  - `actorId`: `ObjectId` ref `User`, required
  - `action`: `String`, required (e.g., `workspace.updated`, `member.role_changed`, `project.deleted`, `task.status_changed`)
  - `entityType`: `String`, enum `['workspace', 'member', 'project', 'task', 'comment']`, required
  - `entityId`: `ObjectId`, required
  - `metadata`: `mongoose.Schema.Types.Mixed` (sanitized diff/context; never secrets)
  - `ipAddress`: `String`
  - `timestamps: true`
- **Indexes:**
  - `{ workspaceId: 1, createdAt: -1 }`
  - `{ workspaceId: 1, entityType: 1, entityId: 1 }`

### Data Ownership, Workspace Isolation & Cascading Cleanup

- **Workspace Isolation:** Every `Project`, `Task`, `Comment`, `Notification`, and `AuditLog` stores `workspaceId`. Every service query filters by `{ _id: resourceId, workspaceId: req.workspaceId }`. Even if a user guesses a valid `taskId` from Workspace B while authenticated in Workspace A, the query returns `null` -> `404 Not Found` (preventing cross-tenant IDOR).
- **Cascading Cleanup Strategy:**
  - **Delete Task:** Deletes associated `Comment` documents (`Comment.deleteMany({ taskId, workspaceId })`) and logs an `AuditLog` entry.
  - **Delete Project:** Deletes all `Task` documents in the project, all `Comment` documents on those tasks, and logs an `AuditLog` entry.
  - **Delete Workspace (Owner only):** Executed in a cleanup service: deletes `Comment`, `Task`, `Project`, `Notification`, `AuditLog`, `WorkspaceMember`, and finally `Workspace`.
  - **Remove Workspace Member:** Removes `WorkspaceMember`, unassigns open tasks in that workspace (`Task.updateMany({ workspaceId, assigneeId: userId }, { $set: { assigneeId: null } })`), and removes the user from `Project.memberIds` in that workspace.

---

## 3. RBAC & Object-Level Authorization Design

### Role Hierarchy
`owner` (level 4) > `admin` (level 3) > `member` (level 2) > `viewer` (level 1)

### Permission Matrix

| Resource / Action | Owner | Admin | Member | Viewer |
| :--- | :---: | :---: | :---: | :---: |
| **Workspace:** View details | Yes | Yes | Yes | Yes |
| **Workspace:** Update settings / name | Yes | Yes | No | No |
| **Workspace:** Delete workspace | Yes | No | No | No |
| **Members:** View roster | Yes | Yes | Yes | Yes |
| **Members:** Invite / Add member | Yes | Yes | No | No |
| **Members:** Change member role (`admin`/`member`/`viewer`) | Yes | Yes* | No | No |
| **Members:** Promote to `owner` / transfer ownership | Yes | No | No | No |
| **Members:** Remove member | Yes | Yes* | No (self-leave only) | No (self-leave only) |
| **Projects:** List & view | Yes | Yes | Yes | Yes |
| **Projects:** Create project | Yes | Yes | Yes (self-owned) | No |
| **Projects:** Update project | Yes | Yes | Owner or Creator only | No |
| **Projects:** Assign / transfer project owner | Yes | Yes | No | No |
| **Projects:** Delete project | Yes | Yes | No | No |
| **Tasks:** List, view, search, filter | Yes | Yes | Yes | Yes |
| **Tasks:** Create task | Yes | Yes | Yes | No |
| **Tasks:** Update task / move Kanban status | Yes | Yes | Yes | No |
| **Tasks:** Assign / unassign task | Yes | Yes | Yes | No |
| **Tasks:** Delete task | Yes | Yes | Reporter / Project Owner only | No |
| **Comments:** View comments | Yes | Yes | Yes | Yes |
| **Comments:** Create comment | Yes | Yes | Yes | No |
| **Comments:** Edit / Delete comment | Yes (any) | Yes (any) | Own comment only | No |
| **Analytics:** View workspace analytics | Yes | Yes | Yes | Yes |
| **Audit Logs:** View workspace audit logs | Yes | Yes | No | No |

*\*Admin cannot modify or remove an `owner`, and cannot assign the `owner` role.*

### Object-Level Authorization Rules
1. **Workspace Boundary Check:** Every workspace-scoped route resolves `workspaceId` (from `:workspaceId`, or by looking up the `Project`/`Task`/`Comment` and reading its `workspaceId`).
2. **Membership Verification:** `WorkspaceMember.findOne({ workspaceId, userId: req.user.id })` must exist; otherwise return `403 Forbidden`.
3. **Self-Protection Invariant:** The sole `owner` of a workspace cannot leave or be downgraded until ownership is transferred to another member.
4. **Comment Mutation Rule:** `Member` can only edit/delete comments where `comment.authorId.equals(req.user.id)`.
5. **Project Member Scoping:** When `assigneeId` is set on a task, the service verifies that `assigneeId` is a valid member of the same `workspaceId`.

---

## 4. Frontend Architecture

### Feature-Based Folder Structure

```text
client/src/
├── api/
│   ├── axios.js              # Axios instance + 401 refresh queue
│   ├── auth.api.js
│   ├── workspaces.api.js
│   ├── projects.api.js
│   ├── tasks.api.js
│   ├── notifications.api.js
│   └── analytics.api.js
├── context/
│   ├── AuthContext.jsx       # In-memory accessToken, user, login/logout/refresh
│   ├── WorkspaceContext.jsx  # Active workspace, membership role, switcher
│   └── ThemeContext.jsx      # Dark/light theme state + document class sync
├── hooks/
│   ├── usePermissions.js     # Role-based UI capability helpers
│   └── useDebounce.js
├── components/
│   ├── ui/                   # Button, Input, Select, Modal, Drawer, Badge, Card, Skeleton, EmptyState, Toast
│   ├── layout/               # AppShell, Sidebar, Topbar, WorkspaceSwitcher, NotificationBell
│   ├── auth/                 # ProtectedRoute, GuestRoute
│   ├── kanban/               # KanbanBoard, KanbanColumn, TaskCard (dnd-kit)
│   └── tasks/                # TaskDrawer, TaskFormModal, CommentThread
├── pages/
│   ├── LoginPage.jsx
│   ├── RegisterPage.jsx
│   ├── DashboardPage.jsx
│   ├── WorkspaceOverviewPage.jsx
│   ├── ProjectsPage.jsx
│   ├── ProjectDetailPage.jsx
│   ├── KanbanBoardPage.jsx
│   ├── TeamManagementPage.jsx
│   ├── NotificationsPage.jsx
│   ├── AnalyticsPage.jsx
│   └── SettingsPage.jsx
├── utils/
│   ├── formatters.js
│   └── constants.js
├── App.jsx
└── main.jsx
```

### State Management & API Client Strategy
- **Server State:** `@tanstack/react-query` manages caching, background refetching, optimistic Kanban updates (with rollback on error), and query invalidation keyed by `['workspace', workspaceId, ...]`.
- **Auth State:** `AuthContext` holds `accessToken` in memory (React state + module-level token ref for Axios) and never persists tokens in `localStorage`. On app mount, it calls `/auth/refresh` once to restore the session via `HttpOnly` cookie.
- **Theme Architecture:** Tailwind CSS v4 with CSS custom properties (`--bg-canvas`, `--bg-surface`, `--text-primary`, `--border-subtle`, `--accent-primary`) toggled via `.dark` on `<html>`, persisted in `localStorage` (`nexus-theme`).
- **Route Guards & Permission Rendering:**
  - `<ProtectedRoute />` redirects unauthenticated users to `/login`.
  - `usePermissions()` exposes `canManageWorkspace`, `canManageMembers`, `canCreateProject`, `canEditTask`, `canViewAuditLogs` based on `WorkspaceContext.currentRole` to disable/hide unauthorized actions cleanly while the backend enforces the authoritative check.

---

## 5. Key Engineering Decisions & Trade-offs

1. **Denormalized `workspaceId` on `Task` & `Comment`:**
   - *Decision:* Store `workspaceId` directly on `Task` and `Comment` in addition to `projectId`/`taskId`.
   - *Trade-off:* Slight redundancy on creation, but eliminates multi-hop lookups for authorization, enables single-query workspace isolation, and makes MongoDB analytics aggregations fast and index-backed.
2. **Separate `WorkspaceMember` Collection vs. Embedded Array:**
   - *Decision:* Store memberships in a dedicated `WorkspaceMember` collection with a unique `(workspaceId, userId)` index.
   - *Trade-off:* Avoids 16MB document growth limits on `Workspace` and allows O(1) lookup of all workspaces a user belongs to.
3. **In-Memory Access Token + HttpOnly Refresh Cookie:**
   - *Decision:* Keep JWT access tokens in memory only; store refresh tokens in an `HttpOnly`, `SameSite=Lax` cookie backed by hashed tokens in MongoDB.
   - *Trade-off:* Requires a `/auth/refresh` call on full page reload, but eliminates XSS token theft from `localStorage`.
4. **Express 5 Native Async Error Handling:**
   - *Decision:* Leverage `express@^5.3.0` already installed in `server/package.json`, which automatically forwards rejected async promises to the centralized error middleware.

---

## 6. Modular Development Plan

### Implementation Order (Independently Testable Modules)
1. **Module 1 — Config, DB, Error & Security Middleware:** `env.js`, `db.js`, `AppError`, `errorHandler`, `security` (Helmet, CORS, RateLimit), `logger`.
2. **Module 2 — Auth & Refresh Token Rotation:** `User`, `RefreshToken`, `authService`, `authController`, `authRoutes`, `authenticate` middleware + Auth tests.
3. **Module 3 — Workspaces & RBAC:** `Workspace`, `WorkspaceMember`, `AuditLog`, `workspaceService`, `rbac` middleware + Isolation/RBAC tests.
4. **Module 4 — Projects & Tasks (Kanban):** `Project`, `Task`, `projectService`, `taskService`, pagination/filter/sort + CRUD/isolation tests.
5. **Module 5 — Collaboration & Analytics:** `Comment`, `Notification`, `@mention` parsing, `analyticsService`, `notificationService`.
6. **Module 6 — Frontend Foundation:** Tailwind v4, Design System primitives, Axios refresh client, `AuthContext`, `ThemeContext`, `WorkspaceContext`, Login/Register, `AppShell`.
7. **Module 7 — Frontend Core Screens:** Dashboard, Workspace Overview, Projects List, Project Details, Kanban Board (`dnd-kit`), Task Details Drawer.
8. **Module 8 — Frontend Advanced Screens & Tests:** Team Management, Notifications, Analytics (`Recharts`), User Settings, Vitest + RTL tests.

### Potential Integration Risks & Mitigations
- **React 19 Peer Dependencies:** Some libraries (e.g., `recharts`, `@dnd-kit/*`, `@testing-library/react`) may emit peer dependency warnings on React 19. Verify compatibility during installation and pin compatible versions.
- **CORS + Cookies in Local Dev:** Vite runs on `http://localhost:5173` and Express on `http://localhost:5000`. Configure Vite proxy (`/api` -> `http://localhost:5000`) and `cors({ origin: CLIENT_URL, credentials: true })` with `sameSite: 'lax'` so cookies work reliably on `localhost`.
- **Express 5 Breaking Changes:** `req.query` in Express 5 is read-only/getter-based; Zod validation middleware must attach parsed query params to `req.validatedQuery` (or `res.locals`) rather than mutating `req.query` directly.
