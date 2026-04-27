import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { adminFirestore } from "../../core/firebase";
import { createApiApp } from "../../server/app";
import {
  createAdminIdToken,
  resetEmulators,
  seedOperator,
} from "../../test/helpers";

describe("admin api", () => {
  beforeEach(async () => {
    await resetEmulators();
  });

  it("accepts authenticated admin access", async () => {
    const token = await createAdminIdToken();
    const app = createApiApp();
    const response = await request(app)
      .get("/api/v1/admin/overview")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveProperty("totalOperators");
  });

  it("creates operators and audit logs", async () => {
    const token = await createAdminIdToken();
    const app = createApiApp();
    const response = await request(app)
      .post("/api/v1/admin/operators")
      .set("Authorization", `Bearer ${token}`)
      .send({
        operatorId: "operator_a",
        name: "Operator A",
        code: "OPA",
        walletMode: "sandbox",
        webhookUrl: "https://operator-a.example.test",
        allowedIps: ["127.0.0.1"],
        supportedCurrencies: ["USD"],
        betMin: 1,
        betMax: 100,
        maxWin: 1000,
      });

    expect(response.status).toBe(201);

    const operator = await adminFirestore.collection("operators").doc("operator_a").get();
    expect(operator.exists).toBe(true);

    const auditLogs = await adminFirestore.collection("auditLogs").get();
    expect(auditLogs.docs.some((doc) => doc.data().action === "admin.operator_created")).toBe(true);
  });

  it("rotates api keys", async () => {
    const token = await createAdminIdToken();
    await seedOperator({ operatorId: "operator_b" });
    const app = createApiApp();

    const createResponse = await request(app)
      .post("/api/v1/admin/operators/operator_b/api-keys")
      .set("Authorization", `Bearer ${token}`)
      .send({ label: "Secondary key" });

    expect(createResponse.status).toBe(201);
    const keyId = createResponse.body.data.keyId as string;

    const rotateResponse = await request(app)
      .post(`/api/v1/admin/api-keys/${keyId}/rotate`)
      .set("Authorization", `Bearer ${token}`)
      .send({});

    expect(rotateResponse.status).toBe(200);
    expect(rotateResponse.body.data.apiSecret).toBeTruthy();
  });

  it("does not expose any admin endpoint to edit crash outcomes", async () => {
    const token = await createAdminIdToken();
    const app = createApiApp();
    const response = await request(app)
      .patch("/api/v1/admin/rounds/round-1")
      .set("Authorization", `Bearer ${token}`)
      .send({ crashMultiplier: 50 });

    expect(response.status).toBe(404);
  });
});
