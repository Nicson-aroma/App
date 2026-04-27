import { beforeEach, describe, expect, it, vi, afterEach } from "vitest";
import { adminFirestore } from "../../core/firebase";
import { operatorCallbackService } from "./operator-callback-service";
import { walletAdapterService } from "./wallet-adapter-service";
import { resetEmulators, seedOperator } from "../../test/helpers";

describe("wallet", () => {
  beforeEach(async () => {
    await resetEmulators();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("supports sandbox debit success", async () => {
    await seedOperator();
    const result = await adminFirestore.runTransaction(async (tx) => {
      return walletAdapterService.debit(
        {
          tx,
          walletId: "demo_operator_player-1_USD",
          operatorId: "demo_operator",
          playerId: "player-1",
          currency: "USD",
          roundId: "round-1",
          betId: "bet-1",
        },
        25,
        "tx-1",
        "sandbox",
        "wallet-idempo-1",
      );
    });

    expect(result.balance).toBe(9975);
  });

  it("supports sandbox credit success", async () => {
    await seedOperator();
    await adminFirestore.runTransaction(async (tx) => {
      await walletAdapterService.debit(
        {
          tx,
          walletId: "demo_operator_player-1_USD",
          operatorId: "demo_operator",
          playerId: "player-1",
          currency: "USD",
          roundId: "round-1",
          betId: "bet-1",
        },
        25,
        "tx-1",
        "sandbox",
        "wallet-idempo-2",
      );
    });

    const result = await adminFirestore.runTransaction(async (tx) => {
      return walletAdapterService.credit(
        {
          tx,
          walletId: "demo_operator_player-1_USD",
          operatorId: "demo_operator",
          playerId: "player-1",
          currency: "USD",
          roundId: "round-1",
          betId: "bet-1",
        },
        40,
        "tx-2",
        "sandbox",
        "wallet-idempo-3",
      );
    });

    expect(result.balance).toBe(10015);
  });

  it("supports rollback success in sandbox mode", async () => {
    await seedOperator();

    await expect(
      walletAdapterService.rollback({
        operatorId: "demo_operator",
        playerId: "player-1",
        currency: "USD",
        transactionId: "rollback-1",
        relatedTransactionId: "tx-1",
        idempotencyKey: "wallet-idempo-4",
        mode: "sandbox",
        roundId: "round-1",
        betId: "bet-1",
      }),
    ).resolves.toBeUndefined();

    const logs = await adminFirestore.collection("auditLogs").get();
    expect(logs.docs.some((doc) => doc.data().action === "wallet.sandbox_rollback_not_required")).toBe(true);
  });

  it("logs failed callback attempts", async () => {
    await seedOperator({
      operatorId: "callback_operator",
      mode: "production_callback",
      callbackBaseUrl: "https://operator.example.test",
    });

    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new Error("network down")),
    );

    await expect(
      operatorCallbackService.call({
        operatorId: "callback_operator",
        callbackType: "debit",
        idempotencyKey: "wallet-idempo-5",
        transactionId: "tx-5",
        playerId: "player-1",
        currency: "USD",
        amount: 10,
      }),
    ).rejects.toMatchObject({ code: "wallet_callback_timeout" });

    const logs = await adminFirestore.collection("walletCallbackLogs").get();
    expect(logs.size).toBeGreaterThan(0);
    expect(logs.docs.every((doc) => doc.data().success === false)).toBe(true);
  });
});
