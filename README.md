# Firebase Crash Provider MVP

Firebase-based B2B crash-style game provider monorepo for an MVP using:

- Next.js + TypeScript + Tailwind CSS in `apps/web`
- Firebase Cloud Functions in `functions`
- Shared TypeScript contracts in `packages/shared`
- Seed/setup utilities in `scripts`
- Architecture and API documentation in `docs`

## Included Platform Capabilities

- Game frontend
- Admin dashboard
- Firebase Auth for admin access
- Cloud Firestore for permanent records
- Realtime Database for live round state
- Cloud Functions for operator API and backend workflows
- Sandbox wallet
- Provably fair verification hooks
- Firebase Emulator Suite
- Firebase Hosting or Vercel deployment path for the web app

## Monorepo Layout

```text
apps/web          Next.js app for game frontend and admin dashboard
functions         Firebase backend
packages/shared   Shared types and API contracts
scripts           Local setup and seed scripts
docs              Architecture, API, emulator, and deployment docs
```

## Quick Start

1. Copy `.firebaserc.example` to `.firebaserc` and set your Firebase project IDs.
2. Copy `.env.example` to `.env` if you want root-level seed defaults.
2. Copy `apps/web/.env.example` to `apps/web/.env.local`.
3. Copy `functions/.env.example` to `functions/.env`.
4. Install dependencies from the repo root.
5. Start the Firebase emulators.
6. Start the Next.js app in `apps/web`.

## Sandbox / Demo Commands

```powershell
npm install
firebase login
firebase use <project-id>
npm run emulators
npm run seed
npm run dev
```

Open:

- Demo game URL: `http://localhost:3000/game`
- Demo verify URL: `http://localhost:3000/verify`
- Demo admin URL: `http://localhost:3000/admin/login`

See also:

- [Sandbox / Demo Mode](/D:/App/docs/sandbox-demo-mode.md)
- [Firebase Project Setup Guide](/D:/App/docs/firebase-project-setup.md)

## Automated Tests

The backend test suite uses:

- Vitest
- Supertest
- Firebase Emulator Suite
- Firestore emulator
- Realtime Database emulator
- Auth emulator for admin/session auth coverage

Start the emulators first, then run the functions tests:

```powershell
npm install
firebase login
firebase use <project-id>
npm run test:functions:emulators
```

The tests expect these emulator hosts, which are set automatically in the Vitest setup when not provided:

- Firestore: `127.0.0.1:8080`
- Realtime Database: `127.0.0.1:9000`
- Auth: `127.0.0.1:9099`

Covered test areas:

- Fairness and RNG
- Operator HMAC authentication
- Round engine lifecycle and lock protection
- Bet placement and cashout rules
- Sandbox and callback wallet behavior
- Admin authentication and privileged endpoints

## Deployment Notes

- The Next.js app should be deployed either to Vercel or to Firebase Hosting using framework-aware hosting from `apps/web`.
- The previous static `apps/web/out` hosting target was removed because this app is not a static export.

## Deployment Targets

### Web

- Firebase Hosting
- Vercel

### Backend

- Firebase Cloud Functions
- Firestore
- Realtime Database
- Firebase Auth

## Notes

- No Docker is used.
- No PostgreSQL, Redis, or MongoDB are included.
- Realtime state belongs in Realtime Database.
- Durable records belong in Firestore.
- Money-affecting writes should flow through Cloud Functions only.
