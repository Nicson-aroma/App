import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { adminDatabase, adminFirestore } from "../../core/firebase";
import { createApiApp } from "../../server/app";
import {
  createLaunchSession,
  resetEmulators,
  seedActiveRound,
  seedGameRound,
  seedOperator,
} from "../../test/helpers";

describe("bets and cashout", () => {
  beforeEach(async () => {
    await resetEmulators();
    await seedOperator();
  });

  it("allows bets only in countdown", async () => {
    const session = await createLaunchSession();
    await seedActiveRound({
      roundId: "round-1",
      status: "countdown",
    });
    await seedGameRound({
      roundId: "round-1",
      status: "countdown",
    });

    const app = createApiApp();
    const response = await request(app)
      .post("/api/v1/bets/place")
      .set("X-Session-Token", session.launchToken)
      .set("X-Idempotency-Key", "bet-idempo-1")
      .send({ amount: 10 });

    expect(response.status).toBe(201);
    expect(response.body.data.status).toBe("placed");

    const wallet = (
      await adminFirestore
        .collection("sandboxWallets")
        .doc(`demo_operator_${session.playerId}_USD`)
        .get()
    ).data() as { balance: number };
    expect(wallet.balance).toBe(9990);
  });

  it("rejects bets while the round is running", async () => {
    const session = await createLaunchSession();
    await seedActiveRound({
      roundId: "round-2",
      status: "running",
      roundStartedAt: new Date().toISOString(),
    });
    await seedGameRound({
      roundId: "round-2",
      status: "running",
      plannedCrashMultiplier: 4,
      plannedCrashAt: new Date(Date.now() + 10_000).toISOString(),
    });

    const app = createApiApp();
    const response = await request(app)
      .post("/api/v1/bets/place")
      .set("X-Session-Token", session.launchToken)
      .set("X-Idempotency-Key", "bet-idempo-2")
      .send({ amount: 10 });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("betting_closed");
  });

  it("uses idempotency keys to prevent duplicate bet transactions", async () => {
    const session = await createLaunchSession();
    await seedActiveRound({
      roundId: "round-idempo",
      status: "countdown",
    });
    await seedGameRound({
      roundId: "round-idempo",
      status: "countdown",
    });

    const app = createApiApp();
    const firstResponse = await request(app)
      .post("/api/v1/bets/place")
      .set("X-Session-Token", session.launchToken)
      .set("X-Idempotency-Key", "bet-idempo-duplicate")
      .send({ amount: 10 });

    const secondResponse = await request(app)
      .post("/api/v1/bets/place")
      .set("X-Session-Token", session.launchToken)
      .set("X-Idempotency-Key", "bet-idempo-duplicate")
      .send({ amount: 10 });

    const transactions = await adminFirestore.collection("transactions").get();

    expect(firstResponse.status).toBe(201);
    expect(secondResponse.status).toBe(201);
    expect(secondResponse.body.data.betId).toBe(firstResponse.body.data.betId);
    expect(transactions.size).toBe(1);
  });

  it("allows cashout before crash and ignores frontend multiplier claims", async () => {
    const session = await createLaunchSession();
    await seedActiveRound({
      roundId: "round-3",
      status: "countdown",
    });
    await seedGameRound({
      roundId: "round-3",
      status: "countdown",
      plannedCrashMultiplier: 9,
    });

    const app = createApiApp();
    const betResponse = await request(app)
      .post("/api/v1/bets/place")
      .set("X-Session-Token", session.launchToken)
      .set("X-Idempotency-Key", "bet-idempo-3")
      .send({ amount: 10 });

    expect(betResponse.status).toBe(201);

    await adminDatabase.ref("activeRound").update({
      status: "running",
      roundStartedAt: new Date(Date.now() - 1_000).toISOString(),
    });
    await adminFirestore.collection("gameRounds").doc("round-3").set(
      {
        status: "running",
        plannedCrashAt: new Date(Date.now() + 10_000).toISOString(),
      },
      { merge: true },
    );

    const cashoutResponse = await request(app)
      .post("/api/v1/bets/cashout")
      .set("X-Session-Token", session.launchToken)
      .set("X-Idempotency-Key", "cashout-idempo-1")
      .send({
        betId: betResponse.body.data.betId,
        frontendMultiplier: 99.99,
      });

    expect(cashoutResponse.status).toBe(200);
    expect(cashoutResponse.body.data.status).toBe("cashed_out");
    expect(cashoutResponse.body.data.authoritativeCashoutMultiplier).toBeLessThan(5);
    expect(cashoutResponse.body.data.playerBalance).toBeGreaterThan(10000);

    const balanceSignal = await adminDatabase
      .ref(`connectedPlayers/${session.playerId}/balance`)
      .get();
    expect(balanceSignal.val()).toBe(cashoutResponse.body.data.playerBalance);
  });

  it("rejects cashout after crash", async () => {
    const session = await createLaunchSession();
    await seedActiveRound({
      roundId: "round-4",
      status: "countdown",
    });
    await seedGameRound({
      roundId: "round-4",
      status: "countdown",
      plannedCrashMultiplier: 1.5,
    });

    const app = createApiApp();
    const betResponse = await request(app)
      .post("/api/v1/bets/place")
      .set("X-Session-Token", session.launchToken)
      .set("X-Idempotency-Key", "bet-idempo-4")
      .send({ amount: 10 });

    await adminDatabase.ref("activeRound").update({
      status: "running",
      roundStartedAt: new Date(Date.now() - 20_000).toISOString(),
    });
    await adminFirestore.collection("gameRounds").doc("round-4").set(
      {
        status: "running",
        plannedCrashAt: new Date(Date.now() - 1_000).toISOString(),
      },
      { merge: true },
    );

    const cashoutResponse = await request(app)
      .post("/api/v1/bets/cashout")
      .set("X-Session-Token", session.launchToken)
      .set("X-Idempotency-Key", "cashout-idempo-2")
      .send({ betId: betResponse.body.data.betId });

    expect(cashoutResponse.status).toBe(409);
    expect(cashoutResponse.body.error.code).toBe("round_crashed");
  });

  it("rejects duplicate cashout attempts", async () => {
    const session = await createLaunchSession();
    await seedActiveRound({
      roundId: "round-5",
      status: "countdown",
    });
    await seedGameRound({
      roundId: "round-5",
      status: "countdown",
      plannedCrashMultiplier: 8,
    });

    const app = createApiApp();
    const betResponse = await request(app)
      .post("/api/v1/bets/place")
      .set("X-Session-Token", session.launchToken)
      .set("X-Idempotency-Key", "bet-idempo-5")
      .send({ amount: 10 });

    await adminDatabase.ref("activeRound").update({
      status: "running",
      roundStartedAt: new Date(Date.now() - 1_000).toISOString(),
    });
    await adminFirestore.collection("gameRounds").doc("round-5").set(
      {
        status: "running",
        plannedCrashAt: new Date(Date.now() + 10_000).toISOString(),
      },
      { merge: true },
    );

    const firstCashout = await request(app)
      .post("/api/v1/bets/cashout")
      .set("X-Session-Token", session.launchToken)
      .set("X-Idempotency-Key", "cashout-idempo-3")
      .send({ betId: betResponse.body.data.betId });

    const duplicateCashout = await request(app)
      .post("/api/v1/bets/cashout")
      .set("X-Session-Token", session.launchToken)
      .set("X-Idempotency-Key", "cashout-idempo-4")
      .send({ betId: betResponse.body.data.betId });

    expect(firstCashout.status).toBe(200);
    expect(duplicateCashout.status).toBe(409);
    expect(duplicateCashout.body.error.code).toBe("bet_not_cashoutable");
  });
});
