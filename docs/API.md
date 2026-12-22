# OrbitFlow — REST API Contracts (`/api/v1`)

> **Base URL:** `/api/v1`  
> **Content-Type:** `application/json`  
> **Authentication:** `Authorization: Bearer <accessToken>` (and `HttpOnly` cookie `nexus_refresh_token` for refresh/logout)

---

## 1. Standard Response Envelope & Conventions

### Success Response
```json
{
  "success": true,
  "message": "Tasks retrieved successfully",
  "data": { },
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 42,
    "totalPages": 3
  }
}
```
*(The `meta` object is included on paginated endpoints.)*

### Error Response
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid request parameters",
    "details": [
      { "field": "email", "message": "Invalid email address" }
    ]
  }
}
```

### Standard HTTP Status Codes
- `200 OK` — Successful read, update, or action
- `201 Created` — Resource created
- `400 Bad Request` — Validation failure or malformed input (`VALIDATION_ERROR`, `BAD_REQUEST`)
- `401 Unauthorized` — Missing, invalid, or expired access/refresh token (`UNAUTHORIZED`, `TOKEN_EXPIRED`)
- `403 Forbidden` — Authenticated, but lacks workspace membership or required role (`FORBIDDEN`)
- `404 Not Found` — Resource does not exist or belongs to another workspace (`NOT_FOUND`)
- `409 Conflict` — Duplicate email, workspace slug, or project key (`CONFLICT`)
- `429 Too Many Requests` — Rate limit exceeded (`RATE_LIMITED`)
- `500 Internal Server Error` — Unexpected server error (`INTERNAL_ERROR`)

### Pagination, Filtering, Sorting & Search Conventions
All list endpoints support:
- `page` (default `1`, min `1`)
- `limit` (default `20`, min `1`, max `100`)
- `search` (trimmed text query)
- `sortBy` (whitelisted field name, e.g., `createdAt`, `dueDate`, `priority`, `position`)
- `sortOrder` (`asc` | `desc`, default `desc`)

---

## 2. Authentication Endpoints (`/api/v1/auth`)

### `POST /api/v1/auth/register`
- **Access:** Public (Rate limited)
- **Body:** `{ "name": "string", "email": "string", "password": "string" }`
- **Response (`201`):** Sets `HttpOnly` `nexus_refresh_token` cookie. Returns `{ user, accessToken }`.

### `POST /api/v1/auth/login`
- **Access:** Public (Rate limited)
- **Body:** `{ "email": "string", "password": "string" }`
- **Response (`200`):** Sets `HttpOnly` `nexus_refresh_token` cookie. Returns `{ user, accessToken }`.

### `POST /api/v1/auth/refresh`
- **Access:** Public (Requires valid `nexus_refresh_token` cookie)
- **Behavior:** Verifies token hash in `RefreshToken`, detects reuse (revokes entire token family on reuse), rotates token, issues new `accessToken` + new cookie.
- **Response (`200`):** `{ user, accessToken }`
- **Errors:** `401` if missing, expired, or revoked.

### `POST /api/v1/auth/logout`
- **Access:** Public / Authenticated (Reads cookie)
- **Behavior:** Revokes the current refresh token family in DB and clears `nexus_refresh_token` cookie.
- **Response (`200`):** `{ message: "Logged out successfully" }`

### `GET /api/v1/auth/me`
- **Access:** Authenticated
- **Response (`200`):** Current user profile.

### `GET /api/v1/auth/sessions`
- **Access:** Authenticated
- **Response (`200`):** `{ sessions: [{ id, familyId, userAgent, ipAddress, createdAt, expiresAt, isCurrent }] }` (never exposes `tokenHash` or raw tokens).

### `DELETE /api/v1/auth/sessions/:sessionId`
- **Access:** Authenticated
- **Behavior:** Revokes the target session's token family for the current user; clears cookie if it is the current session.
- **Response (`200`):** `{ message: "Session revoked successfully" }`

### `DELETE /api/v1/auth/sessions`
- **Access:** Authenticated
- **Behavior:** Revokes all active sessions for the current user and clears the refresh cookie.
- **Response (`200`):** `{ revokedCount }`

### Frontend Refresh Coordination Contract
- Access tokens are held exclusively in in-memory React state (never `localStorage` or `sessionStorage`).
- Refresh requests (`POST /api/v1/auth/refresh`) must be sent with `withCredentials: true` (`credentials: 'include'`).
- Concurrent `401 TOKEN_EXPIRED` responses in the Axios interceptor must share a single in-flight refresh promise (`refreshPromise`) so only one `/auth/refresh` request is sent to the server, avoiding false-positive reuse detection.
- On refresh failure (`401`), the client clears in-memory auth state and redirects cleanly to `/login`.

---

## 3. User Settings Endpoints (`/api/v1/users`)

### `PATCH /api/v1/users/me`
- **Access:** Authenticated
- **Body:** `{ "name"?, "jobTitle"?, "avatarUrl"?, "preferences"?: { "theme"?, "emailNotifications"? } }`
- **Response (`200`):** Updated user profile.

### `PATCH /api/v1/users/me/password`
- **Access:** Authenticated
- **Body:** `{ "currentPassword": "string", "newPassword": "string" }`
- **Behavior:** Verifies `currentPassword`, hashes `newPassword`, revokes all existing refresh tokens for the user.
- **Response (`200`):** `{ message: "Password updated. Please sign in again." }`

---

## 4. Workspace & Membership Endpoints (`/api/v1/workspaces`)

### `GET /api/v1/workspaces`
- **Access:** Authenticated
- **Response (`200`):** List of workspaces the user belongs to, including their `role` in each.

### `POST /api/v1/workspaces`
- **Access:** Authenticated
- **Body:** `{ "name": "string", "description"?: "string" }`
- **Behavior:** Creates `Workspace` and `WorkspaceMember` (`role: 'owner'`).
- **Response (`201`):** Created workspace + membership.

### `GET /api/v1/workspaces/:workspaceId`
- **Access:** Workspace Member (`viewer`+)
- **Response (`200`):** Workspace details + current user's role + summary counts.

### `PATCH /api/v1/workspaces/:workspaceId`
- **Access:** `owner` | `admin`
- **Body:** `{ "name"?, "description"? }`
- **Response (`200`):** Updated workspace.

### `DELETE /api/v1/workspaces/:workspaceId`
- **Access:** `owner` only
- **Response (`200`):** Cascades cleanup and deletes workspace.

### `GET /api/v1/workspaces/:workspaceId/members`
- **Access:** Workspace Member (`viewer`+)
- **Query:** `page`, `limit`, `search`, `role`
- **Response (`200`):** Paginated list of workspace members with user details and roles.

### `POST /api/v1/workspaces/:workspaceId/members`
- **Access:** `owner` | `admin`
- **Body:** `{ "email": "string", "role": "admin" | "member" | "viewer" }`
- **Response (`201`):** Added `WorkspaceMember` + creates notification for invited user.

### `PATCH /api/v1/workspaces/:workspaceId/members/:memberId`
- **Access:** `owner` | `admin` (Admin cannot change owner or assign `owner`)
- **Body:** `{ "role": "owner" | "admin" | "member" | "viewer" }`
- **Behavior:** Updates member role. When an `owner` assigns `role: "owner"` to another member, ownership is transferred atomically (the target becomes `owner`, `Workspace.ownerId` updates, and the previous owner becomes `admin`). Last remaining owner cannot be demoted (`400 LAST_OWNER_PROTECTED`).
- **Response (`200`):** Updated membership.

### `DELETE /api/v1/workspaces/:workspaceId/members/:memberId`
- **Access:** `owner` | `admin` (or self-leave if not sole owner)
- **Response (`200`):** Member removed, tasks unassigned.

### `GET /api/v1/workspaces/:workspaceId/audit-logs`
- **Access:** `owner` | `admin`
- **Query:** `page`, `limit`, `entityType`, `action`
- **Response (`200`):** Paginated audit logs for the workspace.

---

## 5. Project Endpoints (`/api/v1/workspaces/:workspaceId/projects`)

### `GET /api/v1/workspaces/:workspaceId/projects`
- **Access:** Workspace Member (`viewer`+)
- **Query:** `page`, `limit`, `search`, `status` (`planning` | `active` | `on_hold` | `completed` | `archived`), `priority` (`low` | `medium` | `high` | `urgent`), `ownerId`, `sortBy` (`createdAt` | `dueDate` | `priority` | `name` | `updatedAt`), `sortOrder` (`asc` | `desc`)
- **Response (`200`):** Paginated projects list.

### `POST /api/v1/workspaces/:workspaceId/projects`
- **Access:** `owner` | `admin` | `member` (`member` defaults to self as `ownerId` and cannot assign another user as owner)
- **Body:** `{ "name", "description"?, "status"?, "priority"?, "ownerId"?, "members"?, "startDate"?, "dueDate"? }`
- **Response (`201`):** Created project.

### `GET /api/v1/workspaces/:workspaceId/projects/:projectId`
- **Access:** Workspace Member (`viewer`+)
- **Response (`200`):** Project details with populated `ownerId`, `createdBy`, and `members`.

### `PATCH /api/v1/workspaces/:workspaceId/projects/:projectId`
- **Access:** `owner` | `admin` | `member` (only if project `ownerId` or `createdBy`; `member` cannot transfer `ownerId`)
- **Body:** `{ "name"?, "description"?, "status"?, "priority"?, "ownerId"?, "members"?, "startDate"?, "dueDate"? }`
- **Response (`200`):** Updated project.

### `DELETE /api/v1/workspaces/:workspaceId/projects/:projectId`
- **Access:** `owner` | `admin`
- **Response (`200`):** Deletes project (scoped to `workspaceId`).

---

## 6. Task & Comment Endpoints

### `GET /api/v1/workspaces/:workspaceId/projects/:projectId/tasks`
- **Access:** Workspace Member (`viewer`+)
- **Query:** `page`, `limit`, `status`, `priority`, `assignedTo`, `overdue` (`true`|`false`), `dueBefore`, `dueAfter`, `search`, `groupBy` (`status`), `sortBy` (`position`|`createdAt`|`dueDate`|`priority`|`updatedAt`|`title`), `sortOrder` (`asc`|`desc`)
- **Response (`200`):** Paginated tasks (plus `columns` map `{ backlog, todo, in_progress, review, done }` when `groupBy=status`).

### `GET /api/v1/workspaces/:workspaceId/tasks`
- **Access:** Workspace Member (`viewer`+)
- **Query:** Same as above plus optional `projectId`.
- **Response (`200`):** Paginated tasks across the workspace.

### `POST /api/v1/workspaces/:workspaceId/projects/:projectId/tasks`
- **Access:** `owner` | `admin` | `member`
- **Body:** `{ "title", "description"?, "status"?, "priority"?, "assignedTo"?, "startDate"?, "dueDate"?, "labels"? }`
- **Response (`201`):** Created task with sequential column `position`.

### `PATCH /api/v1/workspaces/:workspaceId/projects/:projectId/tasks/reorder`
- **Access:** `owner` | `admin` | `member` (authorized by project ownership, creator, or assignee)
- **Body:** `{ "taskId", "targetStatus": "backlog"|"todo"|"in_progress"|"review"|"done", "targetPosition": number }`
- **Response (`200`):** Atomically re-indexes source and target Kanban columns with zero duplicate positions.

### `GET /api/v1/workspaces/:workspaceId/tasks/:taskId`
- **Access:** Workspace Member (`viewer`+)
- **Response (`200`):** Task details with populated `assignedTo`, `createdBy`, and `projectId`.

### `PATCH /api/v1/workspaces/:workspaceId/tasks/:taskId`
- **Access:** `owner` | `admin` | `member` (creator, assignee, or project owner)
- **Body:** `{ "title"?, "description"?, "status"?, "priority"?, "position"?, "assignedTo"?, "startDate"?, "dueDate"?, "labels"? }`
- **Response (`200`):** Updated task (automatically manages `completedAt` on `done` transitions).

### `DELETE /api/v1/workspaces/:workspaceId/tasks/:taskId`
- **Access:** `owner` | `admin` | `member` (task creator or project owner)
- **Response (`200`):** Deletes task and re-indexes remaining column positions.

### `GET /api/v1/workspaces/:workspaceId/tasks/:taskId/comments`
- **Access:** Workspace Member (`viewer`+)
- **Response (`200`):** Ordered list of comments on the task.

### `POST /api/v1/workspaces/:workspaceId/tasks/:taskId/comments`
- **Access:** `owner` | `admin` | `member`
- **Body:** `{ "body": "string", "mentions"?: ["userId"] }`
- **Behavior:** Parses `@mentions` / `mentions`, creates `mention` and `comment_added` notifications.
- **Response (`201`):** Created comment.

### `PATCH /api/v1/workspaces/:workspaceId/tasks/:taskId/comments/:commentId`
- **Access:** Comment Author (`member`+) | `owner` | `admin`
- **Body:** `{ "body": "string" }`
- **Response (`200`):** Updated comment (`isEdited: true`).

### `DELETE /api/v1/workspaces/:workspaceId/tasks/:taskId/comments/:commentId`
- **Access:** Comment Author (`member`+) | `owner` | `admin`
- **Response (`200`):** Deleted comment.

---

## 7. Analytics & Notification Endpoints

### `GET /api/v1/workspaces/:workspaceId/analytics`
- **Access:** Workspace Member (`viewer`+)
- **Response (`200`):**
  ```json
  {
    "summary": {
      "totalProjects": 6,
      "activeProjects": 4,
      "totalTasks": 48,
      "completedTasks": 19,
      "pendingTasks": 29,
      "overdueTasks": 3,
      "completionRate": 39.6
    },
    "tasksByStatus": [
      { "status": "backlog", "count": 8 },
      { "status": "todo", "count": 10 }
    ],
    "tasksByPriority": [
      { "priority": "high", "count": 12 }
    ],
    "projectCompletion": [
      { "projectId": "...", "name": "Nexus Core", "total": 20, "completed": 14, "rate": 70 }
    ],
    "teamProductivity": [
      { "userId": "...", "name": "Alex", "assigned": 10, "completed": 7 }
    ],
    "recentActivities": []
  }
  ```

### `GET /api/v1/notifications`
- **Access:** Authenticated
- **Query:** `page`, `limit`, `unreadOnly` (`true`|`false`), `workspaceId`
- **Response (`200`):** Paginated notifications for `req.user.id` + `unreadCount`.

### `PATCH /api/v1/notifications/:notificationId/read`
- **Access:** Authenticated (Recipient only)
- **Response (`200`):** Marks notification as read.

### `PATCH /api/v1/notifications/read-all`
- **Access:** Authenticated
- **Response (`200`):** Marks all notifications for `req.user.id` as read.
