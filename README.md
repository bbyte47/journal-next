# Journal Next

A private, single-user full-stack journal application built with **Next.js 16**, **Bun**, **SQLite**, and **better-auth**.

This app is designed for **local-first use** and eventual deployment to a **private home server**. It is **not intended for public multi-user use** and does **not use cloud-hosted storage or databases**.

## Stack

- **Framework:** Next.js 16 (App Router)
- **Runtime / Package Manager:** Bun
- **Database:** SQLite with `better-sqlite3`
- **Authentication:** `better-auth`
- **Image Storage:** Local filesystem
- **Deployment Target:** Private home server

## Features

- Single-user authentication
- Journal entry creation and editing
- Search
- Image upload and delete
- SQLite-backed persistent storage
- Local-first architecture
- Portable repo structure for self-hosted deployment

## Project Structure

```text
.
├─ data/
│  └─ journal-next.db          # local SQLite database (not committed)
├─ public/
│  └─ uploads/
│     └─ journal_images/       # uploaded images (not committed unless strategy changes)
├─ src/
│  └─ app/                     # Next.js App Router application
├─ .env.example                # safe environment template (committed)
├─ .env.local                  # local secrets (not committed)
├─ package.json
├─ bun.lock
└─ README.md
