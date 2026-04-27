# Firebase Data Models

This document defines the initial Firebase data model for the crash-style B2B provider MVP.

## Realtime Database

Use Realtime Database only for low-latency public or session-adjacent live state. Do not store a multiplier tick every 50ms. Store timestamps and the public formula, then let clients animate locally while the backend remains authoritative for bet acceptance and cashout.

### `/activeRound`

Fields:

- `roundId: string`
- `roundCode: string`
- `status: "countdown" | "running" | "crashed" | "settlement"`
- `countdownStartedAt: string`
- `roundStartedAt: string | null`
- `crashAt: string | null`
- `serverSeedHash: string`
- `nonce: number`
- `publicMultiplierFormula: string`
- `createdAt: string`
- `updatedAt: string`

Rules:

- Public read allowed
- No client writes
- Written only by backend game engine functions

Writers:

- `roundScheduler`
- `startRound`
- `crashRound`
- `settleRound`

Readers:

- Game frontend
- Admin dashboard

### `/roundPublicHistory`

Fields per child:

- `roundId: string`
- `roundCode: string`
- `crashMultiplier: number`
- `crashedAt: string`
- `serverSeedHash: string`
- `nonce: number`

Rules:

- Public read allowed
- No client writes
- Keep only recent N public rounds

Writers:

- `archiveRound`
- `prunePublicHistory`

Readers:

- Game frontend
- Admin dashboard
- Public verifier UI if exposed

### `/connectedPlayers`

Optional presence node.

Fields per child:

- `presenceId: string`
- `operatorId: string`
- `playerId: string`
- `sessionId: string`
- `connectedAt: string`
- `lastSeenAt: string`
- `userAgent?: string`
- `region?: string`

Rules:

- No public read
- No direct client write in initial strategy
- If presence is enabled later, use narrowly scoped session auth instead of open writes

Writers:

- `refreshSessionHeartbeat`
- `closeLaunchSession`

Readers:

- Admin dashboard
- Internal support tools only through backend

## Firestore Collections

All collections below are top-level collections.

### `admins`

Fields:

- `uid: string`
- `email: string`
- `role: "super_admin" | "operator_admin" | "support_analyst"`
- `operatorId?: string | null`
- `status: "active" | "inactive" | "disabled" | "archived"`
- `lastLoginAt?: string | null`
- `createdAt: string`
- `updatedAt: string`

Indexes:

- Usually queried by direct UID
- No composite index required initially

Security assumptions:

- Admins authenticate with Firebase Auth
- Roles come from custom claims plus this document
- Only super admin can create or modify admin records

Cloud Functions that can write:

- `setAdminClaims`
- `bootstrapAdmin`
- `recordAdminLogin`

Frontend users who can read:

- Signed-in admin can read own record
- Super admin can read all through backend or privileged UI query

### `operators`

Fields:

- `operatorId: string`
- `name: string`
- `code: string`
- `status: "active" | "inactive" | "disabled" | "archived"`
- `mode: "sandbox" | "live"`
- `allowedCurrencies: string[]`
- `launchBaseUrl: string`
- `callbackBaseUrl: string`
- `brandName: string`
- `createdAt: string`
- `updatedAt: string`

Indexes:

- `status ASC, createdAt DESC`

Security assumptions:

- Operator docs are internal control-plane records
- Operator admins read only their own operator
- Writes happen only via backend admin functions

Cloud Functions that can write:

- `createOperator`
- `updateOperator`
- `setOperatorStatus`

Frontend users who can read:

- Super admin
- Scoped operator admin
- Support analyst read-only

### `operatorConfigs`

Fields:

- `operatorId: string`
- `betMin: number`
- `betMax: number`
- `maxPayoutMultiplier: number`
- `maxExposurePerRound: number`
- `callbackTimeoutMs: number`
- `callbackRetryLimit: number`
- `responsiblePlayEnabled: boolean`
- `autoCashoutEnabled: boolean`
- `createdAt: string`
- `updatedAt: string`

Indexes:

- `operatorId ASC, updatedAt DESC`

Security assumptions:

- Strictly internal and operator-scoped
- No direct client mutation

Cloud Functions that can write:

- `updateOperatorConfig`
- `syncResponsiblePlayConfig`

Frontend users who can read:

- Super admin
- Scoped operator admin
- Support analyst

### `players`

Fields:

- `playerId: string`
- `operatorId: string`
- `externalPlayerId: string`
- `currency: string`
- `status: "active" | "inactive" | "disabled" | "archived"`
- `countryCode?: string | null`
- `tags?: string[]`
- `lastSeenAt?: string | null`
- `createdAt: string`
- `updatedAt: string`

Indexes:

- `operatorId ASC, lastSeenAt DESC`

Security assumptions:

- Provider-side player registry, not a public player auth store
- Reads limited by operator scope
- Consider pseudonymization if compliance requires it

Cloud Functions that can write:

- `createLaunchSession`
- `upsertPlayerProfile`
- `recordPlayerActivity`

Frontend users who can read:

- Super admin
- Scoped operator admin
- Support analyst

### `gameRounds`

Fields:

- `roundId: string`
- `operatorId: string`
- `roundCode: string`
- `status: "countdown" | "running" | "crashed" | "settlement" | "settled" | "cancelled"`
- `countdownStartedAt: string`
- `roundStartedAt: string | null`
- `crashedAt: string | null`
- `crashMultiplier: number | null`
- `serverSeedHash: string`
- `revealedServerSeed?: string | null`
- `nonce: number`
- `publicMultiplierFormula: string`
- `fairnessVersion: "crash_v1"`
- `totalBetsAmount: number`
- `totalPayoutAmount: number`
- `totalBetCount: number`
- `totalCashoutCount: number`
- `createdAt: string`
- `updatedAt: string`

Indexes:

- `status ASC, createdAt DESC`
- `operatorId ASC, createdAt DESC`

Security assumptions:

- Historical source of truth for rounds
- Public history summary should stay in RTDB, not via open Firestore reads
- Full round docs are admin/operator scoped

Cloud Functions that can write:

- `startRound`
- `crashRound`
- `settleRound`
- `archiveRound`
- `revealRoundSeed`

Frontend users who can read:

- Super admin
- Scoped operator admin
- Support analyst

### `bets`

Fields:

- `betId: string`
- `roundId: string`
- `operatorId: string`
- `playerId: string`
- `sessionId: string`
- `currency: string`
- `stakeAmount: number`
- `placedAt: string`
- `status: "pending_debit" | "placed" | "cashout_pending" | "cashed_out" | "lost" | "refund_pending" | "refunded" | "void"`
- `autoCashoutMultiplier?: number | null`
- `requestedCashoutAt?: string | null`
- `settledAt?: string | null`
- `authoritativeCashoutMultiplier?: number | null`
- `payoutAmount: number`
- `debitTransactionId?: string | null`
- `creditTransactionId?: string | null`
- `idempotencyKey: string`
- `roundNonce: number`
- `createdAt: string`
- `updatedAt: string`

Indexes:

- `operatorId ASC, status ASC, placedAt DESC`
- `operatorId ASC, placedAt DESC`
- `playerId ASC, placedAt DESC`

Security assumptions:

- Money-affecting record
- Backend only writes
- Reads are operator-scoped

Cloud Functions that can write:

- `placeBet`
- `cashoutBet`
- `settleRound`
- `refundBet`
- `reconcileUnsettledBets`

Frontend users who can read:

- Super admin
- Scoped operator admin
- Support analyst

### `transactions`

Fields:

- `transactionId: string`
- `operatorId: string`
- `playerId: string`
- `roundId?: string | null`
- `betId?: string | null`
- `walletAction: "bet_debit" | "cashout_credit" | "refund" | "adjustment"`
- `amount: number`
- `currency: string`
- `status: "pending" | "processing" | "succeeded" | "failed" | "reversed"`
- `providerReference: string`
- `operatorReference?: string | null`
- `idempotencyKey: string`
- `errorCode?: string | null`
- `createdAt: string`
- `updatedAt: string`

Indexes:

- `operatorId ASC, status ASC, createdAt DESC`
- `walletAction ASC, createdAt DESC`

Security assumptions:

- Immutable-ish financial ledger records
- No direct client writes
- Support read-only access is acceptable

Cloud Functions that can write:

- `sandboxDebit`
- `sandboxCredit`
- `operatorDebitCallback`
- `operatorCreditCallback`
- `refundBet`
- `reconcileTransactions`

Frontend users who can read:

- Super admin
- Scoped operator admin
- Support analyst

### `walletCallbackLogs`

Fields:

- `logId: string`
- `operatorId: string`
- `transactionId?: string | null`
- `callbackType: "debit" | "credit" | "refund" | "balance" | "launch"`
- `direction: "outbound" | "inbound"`
- `requestBody: map`
- `responseBody?: map | null`
- `httpStatus?: number | null`
- `latencyMs?: number | null`
- `success: boolean`
- `createdAt: string`
- `updatedAt: string`

Indexes:

- `operatorId ASC, callbackType ASC, createdAt DESC`

Security assumptions:

- Sensitive operational records
- Read-only in frontend
- Backend and admins use for reconciliation and disputes

Cloud Functions that can write:

- `operatorDebitCallback`
- `operatorCreditCallback`
- `retryWalletCallback`
- `refundBet`

Frontend users who can read:

- Super admin
- Scoped operator admin
- Support analyst

### `auditLogs`

Fields:

- `logId: string`
- `actorType: "admin" | "system" | "operator"`
- `actorId: string`
- `action: string`
- `targetCollection: string`
- `targetId: string`
- `operatorId?: string | null`
- `metadata?: map`
- `createdAt: string`
- `updatedAt: string`

Indexes:

- `actorType ASC, createdAt DESC`

Security assumptions:

- Append-only
- Never directly writable by frontend
- Read access should be narrower than business data

Cloud Functions that can write:

- `auditLogger`
- Any privileged mutation function through shared logging helper

Frontend users who can read:

- Super admin
- Support analyst

### `apiKeys`

Fields:

- `keyId: string`
- `operatorId: string`
- `label: string`
- `status: "active" | "rotating" | "revoked"`
- `keyPrefix: string`
- `secretHash: string`
- `lastUsedAt?: string | null`
- `expiresAt?: string | null`
- `createdAt: string`
- `updatedAt: string`

Indexes:

- `operatorId ASC, status ASC`

Security assumptions:

- Secrets must never be exposed to browser clients
- Read access should normally be backend-only
- UI can show masked metadata through backend if needed

Cloud Functions that can write:

- `createApiKey`
- `rotateOperatorKeys`
- `revokeApiKey`

Frontend users who can read:

- No direct frontend read in initial strategy
- Super admin via backend-mediated masked view only

### `gameConfigs`

Fields:

- `configId: string`
- `environment: "local" | "dev" | "staging" | "prod"`
- `active: boolean`
- `roundCountdownSeconds: number`
- `settlementDelayMs: number`
- `publicHistoryLimit: number`
- `presenceTrackingEnabled: boolean`
- `responsiblePlayMessage: string`
- `createdAt: string`
- `updatedAt: string`

Indexes:

- `environment ASC, updatedAt DESC`

Security assumptions:

- Low-volume control plane config
- Writable only by super admin

Cloud Functions that can write:

- `updateGameConfig`

Frontend users who can read:

- Super admin
- Scoped operator admin
- Support analyst

### `sandboxWallets`

Fields:

- `walletId: string`
- `operatorId: string`
- `playerId: string`
- `currency: string`
- `balance: number`
- `lastTransactionId?: string | null`
- `createdAt: string`
- `updatedAt: string`

Indexes:

- `operatorId ASC, updatedAt DESC`

Security assumptions:

- Only relevant for sandbox mode
- Backend-only writes
- Readable for operator/admin reconciliation views

Cloud Functions that can write:

- `sandboxDebit`
- `sandboxCredit`
- `resetSandboxWallet`

Frontend users who can read:

- Super admin
- Scoped operator admin
- Support analyst

### `idempotencyKeys`

Fields:

- `key: string`
- `scope: "bet" | "cashout" | "wallet" | "launch"`
- `operatorId: string`
- `requestHash: string`
- `status: "in_progress" | "completed" | "expired"`
- `responseReference?: string | null`
- `expiresAt: string`
- `createdAt: string`

Indexes:

- `scope ASC, expiresAt ASC`

Security assumptions:

- Internal backend coordination only
- Not user-facing
- Read access should be operational only

Cloud Functions that can write:

- `createLaunchSession`
- `placeBet`
- `cashoutBet`
- `operatorDebitCallback`
- `operatorCreditCallback`
- `cleanupExpiredIdempotencyKeys`

Frontend users who can read:

- None directly
- Super admin/support only if exposed through backend tooling

### `launchSessions`

Fields:

- `sessionId: string`
- `operatorId: string`
- `playerId: string`
- `externalPlayerId: string`
- `status: "created" | "active" | "expired" | "closed"`
- `currency: string`
- `locale?: string | null`
- `launchTokenHash: string`
- `ipAddress?: string | null`
- `userAgent?: string | null`
- `expiresAt: string`
- `lastActivityAt?: string | null`
- `createdAt: string`
- `updatedAt: string`

Indexes:

- `operatorId ASC, status ASC, expiresAt ASC`

Security assumptions:

- Session proof and lifecycle record
- No public reads
- Writes only through backend

Cloud Functions that can write:

- `createLaunchSession`
- `validateLaunchToken`
- `refreshSessionHeartbeat`
- `closeLaunchSession`

Frontend users who can read:

- Super admin
- Scoped operator admin
- Support analyst

## Initial Security Rules Strategy

### Firestore

- Treat Firestore as internal or admin-scoped data only
- Do not allow direct client writes for money-affecting collections
- Use Firebase Auth only for admin-side access
- Enforce operator scoping from custom claims such as `role` and `operatorId`
- Keep `apiKeys` and `idempotencyKeys` unreadable to normal frontend users

### Realtime Database

- `activeRound` and `roundPublicHistory` are safe for public read
- `connectedPlayers` is not public
- No client writes anywhere in RTDB initially
- All authoritative live state writes come from Admin SDK in Cloud Functions
