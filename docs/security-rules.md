# Firebase Security Rules

This project uses a deny-by-default security model.

## Design Principles

- Firestore is not a public gameplay database.
- Realtime Database is used only for limited public round state and recent public history.
- All money-affecting actions such as bet placement, cashout, wallet debit, wallet credit, rollback, and reconciliation go through Cloud Functions.
- Cloud Functions use the Firebase Admin SDK, which bypasses Firebase Security Rules. This is intentional for privileged backend workflows.

## Firestore Rules Summary

The active rule file is [firestore.rules](/D:/App/firestore.rules).

### Allowed client reads

- `admins/{userId}`
  - the signed-in admin can read their own profile
  - super admin can read admin profiles

No other Firestore collections are directly readable by browser clients. Admin and gameplay reads are served through Cloud Functions instead.

### Denied client reads

- `apiKeys`
- `idempotencyKeys`
- `launchSessions`
- `systemLocks`
- any unknown collection

This ensures:

- `apiSecretValue`, `apiSecretDigest`, and `apiSecretHash` are never exposed to browser clients
- server session tokens and token hashes are never exposed from Firestore
- internal lock documents are never exposed
- idempotency and backend coordination documents stay private

### Denied client writes

All Firestore client writes are denied.

This ensures:

- no direct frontend writes to operators, rounds, bets, transactions, callback logs, audits, seeds, or config
- all sensitive writes must go through Cloud Functions and Admin SDK

## Realtime Database Rules Summary

The active rule file is [database.rules.json](/D:/App/database.rules.json).

### Public reads allowed

- `/activeRound`
- `/roundPublicHistory`

This supports:

- public live round display
- public recent round history
- client-side visual multiplier calculation from `roundStartedAt`

### Reads denied

- `/connectedPlayers`
- any unknown path

### Writes denied

All client writes are denied, including:

- `/activeRound`
- `/roundPublicHistory`
- `/connectedPlayers`
- any round result path

This ensures:

- no client can write live state
- no client can write round outcomes
- no client can place bets or cash out by writing directly to Firebase
- only Cloud Functions/Admin SDK can write game state

## Seed and Secret Exposure

These rules are designed so that:

- `serverSeedHash` can be public through RTDB live state
- `revealedServerSeed` can be returned only through verified backend endpoints after round end
- `serverSeed` or hidden seed storage in Firestore is never directly exposed to clients
- API secret material is never directly readable

## Admin Role Model

The rules rely on Firebase Auth and custom claims:

- `role = super_admin`
- `role = operator_admin`
- `role = support_analyst`
- `operatorId` for scoped operator admins

The browser client must authenticate with Firebase Auth first. The backend still enforces additional access control in Cloud Functions.

## Important Restriction

Security Rules cannot validate non-Firebase session tokens used by the hosted game client. Because of that:

- launch session validation happens in Cloud Functions
- bet placement and cashout happen in Cloud Functions
- gameplay clients do not read private Firestore session or wallet documents directly
