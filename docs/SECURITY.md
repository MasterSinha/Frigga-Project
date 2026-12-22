# OrbitFlow — Security Architecture

> **Principle:** Security is enforced at every layer — transport, authentication, authorization, validation, database isolation, and logging.

---

## 1. Authentication & Token Lifecycle

### Dual-Token Architecture
| Token | Lifetime | Storage (Client) | Purpose |
| :--- | :--- | :--- | :--- |
| **Access Token (JWT)** | `15m` | In-memory React state only | Authorizes API requests via `Authorization: Bearer <token>` |
| **Refresh Token (Opaque)** | `7d` | `HttpOnly`, `SameSite=Lax`, `Path=/api/v1/auth` cookie | Rotates access tokens without re-login |

### Refresh Token Rotation & Reuse Detection

```mermaid
sequenceDiagram
    participant C as Client
    participant S as Auth Server
    participant DB as MongoDB (RefreshToken)

    C->>S: POST /api/v1/auth/refresh (Cookie: token_1)
    S->>DB: Find tokenHash(token_1)
    alt Token valid & not revoked
        S->>DB: Mark token_1 isRevoked=true, replacedBy=hash(token_2)
        S->>DB: Insert token_2 (same familyId)
        S-->>C: 200 OK + Set-Cookie(token_2) + new AccessToken
    else Token already revoked (REUSE DETECTED!)
        S->>DB: Revoke ALL tokens in familyId
        S-->>C: 401 Unauthorized + Clear-Cookie
    end
```

1. **Hashing at Rest:** Raw refresh tokens are 64-byte cryptographically random hex strings (`crypto.randomBytes(64).toString('hex')`). Only their `SHA-256` hash is stored in MongoDB.
2. **Rotation:** Every `/auth/refresh` call atomically consumes the presented token via `RefreshToken.findOneAndUpdate({ tokenHash, isRevoked: false, expiresAt: { $gt: now } }, { $set: { isRevoked: true, revokedAt: now, replacedByTokenHash: nextHash } })` and issues a new token in the same `familyId`.
3. **Reuse Detection:** If an attacker or stale client replays an already-rotated token (`isRevoked === true`), the server immediately revokes the entire `familyId`, clears the refresh cookie, logs a security warning (without logging any token or hash), and returns `401 REFRESH_TOKEN_REUSED`.
4. **Concurrency Policy (Zero Grace Period):** Backend rotation enforces strict single-use atomic consumption—two simultaneous requests presenting the same token cannot both succeed. To prevent legitimate parallel UI requests from triggering false-positive reuse detection, the frontend Axios interceptor serializes refresh calls behind a single shared in-flight promise.
5. **Revocation:** Logout (`/auth/logout`), individual/bulk session revocation (`DELETE /api/v1/auth/sessions`), and password change revoke the active family (or all families for the user) and clear the cookie.

---

## 2. Password & Transport Security

- **Password Hashing:** `bcryptjs` with cost factor `12`. Password minimum length `8` characters with uppercase, lowercase, and numeric complexity enforced by Zod.
- **No Secret Leakage:** `User.passwordHash` has `select: false` in Mongoose and is stripped in `toJSON` transforms.
- **Security Headers (`helmet`):** Sets `X-Content-Type-Options`, `X-Frame-Options`, `Strict-Transport-Security` (in production), and disables `X-Powered-By`.
- **CORS:** Strict origin allowlist (`CLIENT_URL` from environment), `credentials: true`, explicit allowed methods and headers.
- **Cookie Configuration:**
  - `httpOnly: true` (inaccessible to `document.cookie` / XSS)
  - `secure: NODE_ENV === 'production'` (HTTPS only in production; works on HTTP `localhost` in dev)
  - `sameSite: 'lax'` (mitigates CSRF while allowing top-level navigation)
  - `path: '/api/v1/auth'` (cookie is never sent to non-auth endpoints)

---

## 3. Input Validation & Rate Limiting

- **Zod Validation Middleware:** Every `POST`, `PATCH`, `PUT`, and query-driven `GET` endpoint validates `body`, `params`, and `query` against strict Zod schemas. Unknown keys are stripped (preventing mass-assignment / prototype pollution).
- **MongoDB ObjectId Validation:** All `:workspaceId`, `:projectId`, `:taskId`, `:memberId`, `:commentId`, `:notificationId` params are validated as 24-char hex ObjectIds before querying Mongoose.
- **Rate Limiting (`express-rate-limit`):**
  - **Global API Limiter:** 200 requests per 15 minutes per IP on `/api/v1/*`.
  - **Auth Limiter:** 15 requests per 15 minutes per IP on `/api/v1/auth/login`, `/register`, and `/refresh` to mitigate brute-force and credential stuffing.

---

## 4. Workspace Isolation & Threat Mitigations

| Threat / Attack Scenario | Mitigation in OrbitFlow |
| :--- | :--- |
| **IDOR (Cross-Workspace Resource Access)** | Every resource stores `workspaceId`. Services query `{ _id, workspaceId: req.workspaceId }` after `requireWorkspaceMember` verifies `WorkspaceMember` existence. Cross-workspace IDs return `404`. |
| **Privilege Escalation (Role Tampering)** | `role` is never accepted on registration/profile update. Member role changes require `owner`/`admin`; `admin` cannot promote to `owner` or modify an `owner`; last remaining `owner` cannot be demoted or removed (`400 LAST_OWNER_PROTECTED`); ownership transfer is explicit and `owner`-only. |
| **XSS Token Theft** | Access tokens are stored in memory only (never `localStorage`); refresh tokens are in `HttpOnly` cookies. |
| **CSRF on Token Refresh** | `SameSite=Lax` cookie + strict CORS origin check + explicit `Content-Type: application/json`. |
| **NoSQL Injection** | Zod strips object/operator payloads (`$gt`, `$ne`) from string/ObjectId fields before they reach Mongoose. |
| **Brute-Force Login** | Strict rate limiting on auth routes + generic `"Invalid email or password"` error message (no user enumeration). |
| **Sensitive Data in Logs** | Custom logger & Morgan config never log `Authorization` headers, cookies, passwords, or tokens. Production error responses omit stack traces. |
| **Secrets in Source Code** | All secrets (`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `MONGODB_URI`) are loaded from `.env` and validated at startup via Zod; `.env` is gitignored. |
