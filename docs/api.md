# Operator Integration API

This document describes the Firebase Cloud Functions API for licensed operator integration.

## Authentication

Operator-authenticated requests must include:

- `X-Operator-Id`
- `X-Timestamp`
- `X-Signature`
- `X-Idempotency-Key` for endpoints that mutate state

Signature algorithm:

- `HMAC_SHA256`
- signing secret source: operator backend secret stored in Firestore `apiKeys.apiSecretValue`
- audit/reference digest fields: `apiSecretDigest`, `apiSecretHash`, `secretHash`

Canonical payload:

```text
X-Operator-Id.X-Timestamp.X-Idempotency-Key.HTTP_METHOD.REQUEST_PATH.RAW_JSON_BODY
```

Production notes:

- requests with stale timestamps are rejected
- IP allowlisting is enforced when `operatorConfigs.ipWhitelist` is configured
- failed authentication attempts are logged to `auditLogs`

## Endpoints

### 1. `POST /api/v1/game/launch`

Creates a short-lived launch session and returns a secure game URL.

Headers:

```http
X-Operator-Id: op_demo
X-Timestamp: 1760000000000
X-Signature: <hex-hmac-signature>
X-Idempotency-Key: launch-001
Content-Type: application/json
```

Request:

```json
{
  "player_id": "player-123",
  "currency": "USD",
  "language": "en",
  "return_url": "https://operator.example.com/casino"
}
```

Response:

```json
{
  "data": {
    "sessionId": "7a8b1b1e-2d9c-44f5-9bb0-67a7e53395c8",
    "playerId": "f57a6f5f5f4f7d...",
    "launchToken": "7f9d7a6c...",
    "expiresAt": "2026-04-27T12:00:00.000Z",
    "gameUrl": "http://localhost:3000/game?launch_token=7f9d7a6c..."
  }
}
```

Behavior:

- validates operator status
- creates `launchSessions` document
- session expires after 5 minutes

### 2. `POST /api/v1/game/session/validate`

Frontend-facing validation step for a launch token.

Request:

```json
{
  "launchToken": "7f9d7a6c..."
}
```

Response:

```json
{
  "data": {
    "sessionId": "7a8b1b1e-2d9c-44f5-9bb0-67a7e53395c8",
    "operatorId": "op_demo",
    "playerId": "f57a6f5f5f4f7d...",
    "currency": "USD",
    "locale": "en",
    "expiresAt": "2026-04-27T12:00:00.000Z",
    "returnUrl": "https://operator.example.com/casino"
  }
}
```

### 3. `GET /api/v1/player/balance`

Session-authenticated endpoint used by the hosted game frontend.

Headers:

```http
X-Session-Token: <launch-token>
```

Response:

```json
{
  "data": {
    "playerId": "f57a6f5f5f4f7d...",
    "balance": 985.5,
    "currency": "USD"
  }
}
```

Behavior:

- sandbox mode reads `sandboxWallets`
- `production_callback` / `live` mode calls operator balance endpoint

### 4. `POST /api/v1/bets/place`

Session-authenticated endpoint for hosted gameplay.

Headers:

```http
X-Session-Token: <launch-token>
X-Idempotency-Key: bet-001
Content-Type: application/json
```

Request:

```json
{
  "amount": 10,
  "autoCashoutMultiplier": 2.5,
  "idempotencyKey": "bet-001"
}
```

Behavior:

- allowed only while `/activeRound.status === "countdown"`
- validates operator, player, session, min/max bet
- uses Firestore idempotency
- debits sandbox wallet or operator callback wallet
- stores bet and transaction

### 5. `POST /api/v1/bets/cashout`

Session-authenticated endpoint for hosted gameplay.

Headers:

```http
X-Session-Token: <launch-token>
X-Idempotency-Key: cashout-001
Content-Type: application/json
```

Request:

```json
{
  "betId": "bet-123",
  "idempotencyKey": "cashout-001"
}
```

Behavior:

- allowed only while `/activeRound.status === "running"`
- reads `/activeRound` from Realtime Database
- calculates authoritative multiplier server-side
- rejects if crash threshold has been reached
- uses Firestore transaction to prevent duplicate cashout
- credits sandbox wallet or operator callback wallet
- updates player balance signal
- stores audit log and transaction

### 6. `GET /api/v1/rounds/history`

Returns recent public round results from Realtime Database.

Response:

```json
{
  "data": [
    {
      "roundId": "round-1",
      "roundCode": "R-ABC123",
      "crashMultiplier": 3.14,
      "crashedAt": "2026-04-27T12:01:00.000Z",
      "serverSeedHash": "c1f2...",
      "nonce": 176000000001
    }
  ]
}
```

### 7. `GET /api/v1/fairness/verify/:roundId`

Verifies a completed round after the server seed has been revealed.

Response:

```json
{
  "data": {
    "roundId": "round-1",
    "serverSeedHash": "c1f2...",
    "revealedServerSeed": "d94f...",
    "nonce": 176000000001,
    "crashMultiplier": 3.14,
    "verification": {
      "hashMatches": true,
      "multiplierMatches": true,
      "recomputedHash": "c1f2...",
      "recomputedCrashMultiplier": 3.14
    },
    "publicMultiplierFormula": "multiplier = exp(0.00006 * elapsedMs)",
    "fairnessVersion": "crash_v1"
  }
}
```

## Wallet Modes

### Sandbox Mode

- source of truth: Firestore `sandboxWallets`
- debit and credit are handled internally

### Production Callback Mode

Operator wallet callbacks are driven by values in `operatorConfigs`:

- `walletBaseUrl`
- `walletDebitPath`
- `walletCreditPath`
- `walletRollbackPath`
- `walletBalancePath`
- `walletAuthToken`
- `callbackTimeoutMs`
- `callbackRetryLimit`

Supported callback actions:

- debit
- credit
- rollback
- balance

Behavior:

- request and response payloads are logged to `walletCallbackLogs`
- timeout and retry handling are applied
- callback requests are protected by idempotency keys
- if a live wallet debit or credit succeeds but Firestore persistence fails afterward, a rollback is attempted

## Error Shape

```json
{
  "error": {
    "code": "validation_error",
    "message": "Human-readable error message.",
    "details": null
  }
}
```

## Operational Notes

- game outcome is never controlled by operator endpoints
- fairness verification is read-only
- round history is public summary data only
- critical financial actions are logged to `transactions`, `walletCallbackLogs`, and `auditLogs`
