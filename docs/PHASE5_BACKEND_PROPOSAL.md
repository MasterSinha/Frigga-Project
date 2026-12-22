# OrbitFlow — Phase 5 Backend Implementation Proposal

> **Status:** Proposal Only (Backend not yet modified)  
> **Scope:** Comments, `@Mentions`, Notifications, Audit Logs, and Analytics Aggregation

---

## 1. Backend Contract Audit Summary

Inspection of `server/src/` confirms that **Modules 1–7** (Auth, Sessions, Workspaces, RBAC, Projects, Tasks, Kanban Reordering) are implemented, while all five Phase 5 collaboration/analytics capabilities are currently **missing** from the backend:

| Capability | Current Status | Missing Components |
| :--- | :--- | :--- |
| **Comments** | Missing | `Comment` model, validator, service, controller, routes |
| **@Mentions** | Missing | Mention parser + `WorkspaceMember` validation in comment service |
| **Notifications** | Missing | `Notification` model, service, controller, `/api/v1/notifications` routes |
| **Audit Logs** | Missing | `AuditLog` model, `audit.service.js`, `GET /workspaces/:workspaceId/audit-logs`, hooks in workspace/project/task services |
| **Analytics** | Missing | `analytics.service.js`, `analytics.controller.js`, `GET /workspaces/:workspaceId/analytics` |

---

## 2. Proposed Models

1. **`Comment` (`server/src/models/Comment.js`)**
   - Fields: `workspaceId` (ObjectId, ref `Workspace`, required), `taskId` (ObjectId, ref `Task`, required), `authorId` (ObjectId, ref `User`, required), `body` (String, trim, 1–3000 chars), `mentions` (`[ObjectId]` ref `User`), `isEdited` (Boolean, default `false`), `timestamps: true`.
   - Index: `{ workspaceId: 1, taskId: 1, createdAt: 1 }`.

2. **`Notification` (`server/src/models/Notification.js`)**
   - Fields: `workspaceId` (ObjectId), `recipientId` (ObjectId, ref `User`, required), `actorId` (ObjectId, ref `User`, required), `type` (`'task_assigned' | 'task_status_changed' | 'comment_added' | 'mention' | 'workspace_invite' | 'project_updated'`), `title`, `message`, `entityType` (`'workspace' | 'project' | 'task' | 'comment'`), `entityId` (ObjectId), `isRead` (Boolean, default `false`), `readAt` (Date).
   - Indexes: `{ recipientId: 1, isRead: 1, createdAt: -1 }`, `{ workspaceId: 1, recipientId: 1 }`.

3. **`AuditLog` (`server/src/models/AuditLog.js`)**
   - Fields: `workspaceId` (ObjectId, required), `actorId` (ObjectId, ref `User`, required), `action` (String, required), `entityType` (`'workspace' | 'member' | 'project' | 'task' | 'comment'`), `entityId` (ObjectId, required), `metadata` (Mixed, sanitized), `ipAddress` (String), `timestamps: true`.
   - Indexes: `{ workspaceId: 1, createdAt: -1 }`, `{ workspaceId: 1, entityType: 1, entityId: 1 }`.

---

## 3. Proposed Routes, Validation & Authorization

### Comments & Mentions (`/api/v1/workspaces/:workspaceId/tasks/:taskId/comments`)
- `GET /` — `requireWorkspaceMembership` (`viewer`+)
- `POST /` — `requireWorkspaceRole('owner', 'admin', 'member')`, Zod `.strict()` `{ body, mentions? }`; validates `taskId` belongs to `workspaceId` and all `mentions` belong to `WorkspaceMember` in `workspaceId`. Emits `mention` and `comment_added` notifications.
- `PATCH /:commentId` — `owner`/`admin` or `comment.authorId.equals(req.userId)`.
- `DELETE /:commentId` — `owner`/`admin` or `comment.authorId.equals(req.userId)`.

### Notifications (`/api/v1/notifications`)
- `GET /` — `authenticate`; scoped strictly to `{ recipientId: req.userId }` with `unreadOnly`, `workspaceId`, `page`, `limit`.
- `PATCH /:notificationId/read` — `authenticate`; scoped to `{ _id: notificationId, recipientId: req.userId }`.
- `PATCH /read-all` — `authenticate`; updates `{ recipientId: req.userId, isRead: false }`.

### Audit Logs (`/api/v1/workspaces/:workspaceId/audit-logs`)
- `GET /` — `requireWorkspaceMembership`, `requireWorkspaceRole('owner', 'admin')`; supports `page`, `limit`, `entityType`, `action`.

### Analytics (`/api/v1/workspaces/:workspaceId/analytics`)
- `GET /` — `requireWorkspaceMembership` (`viewer`+); runs MongoDB `$facet` / `$group` aggregations scoped to `{ workspaceId: req.workspaceId }` for:
  - `summary` (`totalProjects`, `activeProjects`, `totalTasks`, `completedTasks`, `pendingTasks`, `overdueTasks`, `completionRate`)
  - `tasksByStatus` (`backlog`, `todo`, `in_progress`, `review`, `done`)
  - `tasksByPriority` (`low`, `medium`, `high`, `urgent`)
  - `projectCompletion` (per-project completion rates)
  - `teamProductivity` (assigned vs completed per member)

---

## 4. Proposed Backend Test Suite
- Comment CRUD + cross-workspace `taskId` IDOR (`404`) + author-only mutation for `member` (`403`).
- Mention validation rejecting non-workspace users (`400`) + notification creation on mention/assignment.
- Notification recipient isolation (User A cannot mark User B's notification read -> `404`).
- Audit log creation on workspace/project/task mutations + `owner`/`admin`-only read (`403` for `member`/`viewer`).
- Analytics aggregation accuracy & strict workspace isolation.
