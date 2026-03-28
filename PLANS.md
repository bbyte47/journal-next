# Journal Next Execution Plan (V3)

Runtime-first incremental build for Codex.

This plan defines how Codex must build the Journal Next application.

The build follows a **runtime-first strategy**. The Next.js development server must start successfully before backend infrastructure is expanded. The application must be runnable with:

`bun run dev`

after every milestone.

---

# Core Stack

- Next.js 16 (App Router)
- SQLite (better-sqlite3)
- Bun
- Markdown (react-markdown)
- better-auth (single-user mode)

---

# Product Rules

- This is a **new application**, not a migration
- Only **one user (admin)** exists
- No registration, no public access
- Journal content is **one unified markdown body**
- Users can write for **past, present, and future dates**
- Server Components for reads
- Server Actions for writes

---

# Phase 1 — Runtime Boot

## J1 — Initialize Next.js Runtime
(Complete)

## J2 — Repository Structure
(Complete)

---

# Phase 2 — UI Replica

## J3 — Journal Shell
(Complete)

## J4 — Static Page Replica
(Complete)

---

# Phase 3 — Routing & Navigation

## J5 — Date Routing
(Complete)

## J6 — Navigation Controls
(Complete)

## J7 — Jump to Date
(Complete)

---

# Phase 4 — Database

## J8 — SQLite Client
(Complete)

## J9 — Migrations + Schema
(Complete)

---

# Phase 5 — Journal Content

## J10 — Read Entries
(Complete)

## J11 — Create/Update Entries
(Complete)

## J12 — Unified Content Panel
(Complete)

## J13 — Copy Previous Day
(Complete)

---

# Phase 6 — Images

## J15 — Image Storage Layer
(Complete)

## J16 — Upload + Display
(Complete)

## J17 — Delete Images (with confirmation + overlay)
(Complete)

---

# Phase 7 — Search

## J18 — Search Repository
(Complete)

## J19 — Search UI
(Complete)

Features:
- Case-insensitive search
- Wildcard support (`*`)
- Persistent results
- Clear Search button
- Navigation preserves search
- Result click navigation

---

# Phase 8 — Authentication (Single User)

## J20 — Single Admin Auth Setup

Goal:
Add authentication for a single private user.

Rules:
- No registration
- No multiple users
- No public access
- One admin user only

Implementation:
- Use `better-auth`
- Cookie-based sessions
- Create:
  - src/lib/auth.ts
  - src/lib/session.ts

Admin Seeding:
- Use environment variables:

ADMIN_EMAIL=
ADMIN_PASSWORD=

- On startup or via script:
  - if no user exists → create admin
  - must be idempotent

Security:
- Hash password securely
- Never store plain text
- Never commit credentials

Validation:
- App boots
- Admin user created once
- No duplicates

---

## J21 — Login + Route Protection

Goal:
Lock the entire app behind authentication.

Routes:
- /login

Behavior:

1. Unauthenticated:
   - redirect /journal/* → /login

2. Authenticated:
   - /login → redirect to today

3. Login:
   - email + password
   - create session
   - redirect to /journal/[today]

4. Logout:
   - destroy session
   - redirect /login

Protection:
- Server-side session validation
- No client-only auth

Validation:
- Cannot access journal without login
- Login works
- Logout works
- Session persists

---

# Phase 9 — Security & Polish

## J22 — Validation Layer
- Input validation
- error handling

## J23 — Security Hardening
- headers
- origin checks
- upload validation

## J24 — Seed Data + Tests
- seed script
- test coverage

---

# Global Rules

Codex must:

1. Follow milestones in order
2. Run `bun run dev` after each step
3. Fix errors before continuing
4. Not expand scope
5. Use Server Components for reads
6. Use Server Actions for writes
7. Keep UI close to legacy design
8. Maintain single-user model
9. Keep markdown as content format
10. Preserve working features

---

# Acceptance Criteria

The app is complete when:

- Login required for all access
- One admin user only
- Journal entries:
  - created, edited, saved
  - for any date
- Markdown renders correctly
- Images:
  - upload
  - display
  - delete safely
- Search:
  - case-insensitive
  - wildcard support (`Mol*`)
  - persistent results
- Copy previous day works
- UI matches legacy feel
- App boots cleanly
