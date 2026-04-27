# Firebase Project Setup Guide

This guide shows how to run the sandbox/demo mode locally and how to point it at a hosted Firebase project.

## 1. Install Dependencies

```powershell
npm install
```

## 2. Authenticate Firebase CLI

```powershell
firebase login
```

## 3. Select a Firebase Project

```powershell
firebase use <project-id>
```

For local-only emulator work, you can still keep `.firebaserc` aligned with a demo project id.

## 4. Copy Environment Files

Copy:

- `.env.example` to `.env` if you want root-level seed values
- `apps/web/.env.example` to `apps/web/.env.local`
- `functions/.env.example` to `functions/.env`

Recommended local values:

- `FIREBASE_USE_EMULATORS=true`
- `FIREBASE_PROJECT_ID=demo-firebase-project`
- `FIREBASE_DATABASE_URL=http://127.0.0.1:9000?ns=demo-firebase-project`

## 5. Start Emulators

```powershell
npm run emulators
```

## 6. Seed Demo Data

```powershell
npm run seed
```

This creates:

- demo admin in Firebase Auth and Firestore
- demo operator
- demo API key / secret
- demo player
- demo sandbox wallet balance
- default game config
- sample public active round and round history

## 7. Start the Web App

```powershell
npm run dev
```

## 8. Open Demo URLs

- Demo game URL: `http://localhost:3000/game`
- Demo verify URL: `http://localhost:3000/verify`
- Demo admin URL: `http://localhost:3000/admin/login`

## Hosted Firebase Notes

To seed a hosted Firebase project instead of emulators:

1. Set `FIREBASE_USE_EMULATORS=false`
2. Set `FIREBASE_PROJECT_ID=<project-id>`
3. Set `FIREBASE_DATABASE_URL=https://<project-id>-default-rtdb.firebaseio.com`
4. Ensure your environment has Google application credentials available for Admin SDK access
5. Run:

```powershell
npm run seed
```

Use caution:

- this writes demo data into the selected Firebase project
- use a dev or staging project, not production

