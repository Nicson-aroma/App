# Firebase Emulator Suite

Recommended local services:

- Auth
- Firestore
- Realtime Database
- Functions
- Hosting
- Storage

Default ports are defined in `firebase.json`.

Typical local workflow:

1. install dependencies
2. copy example env files
3. start emulators
4. start `apps/web`
5. run seed scripts as needed

## Security Rules Testing

Rule files used by the emulators:

- Firestore: [firestore.rules](/D:/App/firestore.rules)
- Realtime Database: [database.rules.json](/D:/App/database.rules.json)

Recommended local test flow:

1. Copy `.firebaserc.example` to `.firebaserc`
2. Set your local Firebase project alias
3. Start emulators:

```powershell
firebase emulators:start
```

4. In a separate terminal, start the web app:

```powershell
npm --workspace apps/web run dev
```

5. Sign in as an admin test user through the Auth emulator
6. Verify that:
   - admin reads work only for allowed collections
   - direct client writes to Firestore fail
   - direct client writes to RTDB fail
   - public reads to `/activeRound` and `/roundPublicHistory` succeed
   - reads to `apiKeys`, `launchSessions`, `idempotencyKeys`, `systemLocks`, and `connectedPlayers` fail

## Manual Rule Checks

### Firestore

Expected allowed:

- signed-in admin reads allowed admin-scoped documents

Expected denied:

- unauthenticated reads of private collections
- any browser write to operators, rounds, bets, transactions, audit logs, sessions, idempotency keys, or secrets

### Realtime Database

Expected allowed:

- unauthenticated read of `/activeRound`
- unauthenticated read of `/roundPublicHistory`

Expected denied:

- any client write to `/activeRound`
- any client write to round history or round result paths
- any client write to bet or cashout state
- reads and writes to `/connectedPlayers` from normal clients

## Notes

- Cloud Functions using the Admin SDK bypass rules by design.
- That is required for round engine updates, wallet transactions, audit logging, and session issuance.
- Bet placement and cashout must be tested through Cloud Functions endpoints, not by direct client writes.
