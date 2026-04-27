import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { createApiApp } from "../server/app";
import {
  buildOperatorSignature,
  resetEmulators,
  seedOperator,
} from "../test/helpers";

describe("operator hmac auth", () => {
  beforeEach(async () => {
    await resetEmulators();
    await seedOperator({
      operatorId: "demo_operator",
      apiSecret: "demo-operator-secret",
      ipWhitelist: ["127.0.0.1"],
    });
  });

  it("accepts a valid signature", async () => {
    const app = createApiApp();
    const rawBody = JSON.stringify({
      player_id: "player-1",
      currency: "USD",
      language: "en",
      return_url: "https://operator.example.test/return",
    });
    const timestamp = String(Date.now());
    const signature = buildOperatorSignature({
      operatorId: "demo_operator",
      timestamp,
      method: "POST",
      path: "/api/v1/game/launch",
      rawBody,
      apiSecret: "demo-operator-secret",
    });

    const response = await request(app)
      .post("/api/v1/game/launch")
      .set("Content-Type", "application/json")
      .set("X-Operator-Id", "demo_operator")
      .set("X-Timestamp", timestamp)
      .set("X-Signature", signature)
      .set("X-Forwarded-For", "127.0.0.1")
      .send(rawBody);

    expect(response.status).toBe(201);
    expect(response.body.data.sessionId).toBeTruthy();
  });

  it("rejects an invalid signature", async () => {
    const app = createApiApp();
    const response = await request(app)
      .post("/api/v1/game/launch")
      .set("Content-Type", "application/json")
      .set("X-Operator-Id", "demo_operator")
      .set("X-Timestamp", String(Date.now()))
      .set("X-Signature", "deadbeef")
      .set("X-Forwarded-For", "127.0.0.1")
      .send(
        JSON.stringify({
          player_id: "player-1",
          currency: "USD",
        }),
      );

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("operator_signature_invalid");
  });

  it("rejects an expired timestamp", async () => {
    const app = createApiApp();
    const rawBody = JSON.stringify({
      player_id: "player-1",
      currency: "USD",
    });
    const timestamp = String(Date.now() - 600_000);
    const signature = buildOperatorSignature({
      operatorId: "demo_operator",
      timestamp,
      method: "POST",
      path: "/api/v1/game/launch",
      rawBody,
      apiSecret: "demo-operator-secret",
    });

    const response = await request(app)
      .post("/api/v1/game/launch")
      .set("Content-Type", "application/json")
      .set("X-Operator-Id", "demo_operator")
      .set("X-Timestamp", timestamp)
      .set("X-Signature", signature)
      .set("X-Forwarded-For", "127.0.0.1")
      .send(rawBody);

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("stale_signature");
  });
});
