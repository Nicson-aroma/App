# Sandbox / Demo Mode

The sandbox mode is intended for operator demo flows and local development.

## Seeded Demo Objects

The seed script creates:

- demo admin user
- demo operator in `operators`
- demo operator config in `operatorConfigs`
- demo API key in `apiKeys`
- demo player in `players`
- demo sandbox wallet in `sandboxWallets`
- default `gameConfigs/default`
- sample `/activeRound`
- sample `/roundPublicHistory`

## Demo Credentials

Defaults come from `.env.example`:

- Admin email: `demo-admin@example.com`
- Admin password: `DemoAdmin123!`
- Operator ID / API key header value: `demo-operator`
- API secret: `demo-secret-change-me`
- Player external id: `demo-player-001`
- Currency: `USD`

## Demo Flow

1. Launch the game with the demo operator request
2. Validate the launch token
3. Fetch balance
4. Place bet
5. Cash out
6. Observe sandbox wallet balance updates in Firestore and RTDB

## Sample Operator Launch Request

`POST /api/v1/game/launch`

Headers:

```http
X-Operator-Id: demo-operator
X-Timestamp: 1760000000000
X-Signature: <computed-hmac>
X-Idempotency-Key: launch-demo-001
Content-Type: application/json
```

Body:

```json
{
  "player_id": "demo-player-001",
  "currency": "USD",
  "language": "en",
  "return_url": "https://operator.example.com/lobby"
}
```

The API responds with a secure game URL and a short-lived launch token.

## Sample HMAC Notes

The canonical payload is:

```text
X-Operator-Id.X-Timestamp.X-Idempotency-Key.HTTP_METHOD.REQUEST_PATH.RAW_JSON_BODY
```

The HMAC secret is the seeded demo API secret.

