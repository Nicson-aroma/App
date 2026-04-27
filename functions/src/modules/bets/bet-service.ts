import crypto from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { adminDatabase, adminFirestore } from "../../core/firebase";
import { ApiError } from "../../core/errors";
import { nowIso } from "../../core/time";
import { env } from "../../config/env";
import { idempotencyService } from "../idempotency/idempotency-service";
import { transactionService } from "../transactions/transaction-service";
import { walletAdapterService } from "../wallet/wallet-adapter-service";
import { auditLogService } from "../audit/audit-log-service";
import { operatorService } from "../operators/operator-service";
import { playerService } from "../players/player-service";
import { playerBalanceService } from "../wallet/player-balance-service";

type PlaceBetInput = {
  operatorId: string;
  playerId: string;
  sessionId: string;
  currency: string;
  amount: number;
  autoCashoutMultiplier?: number;
  idempotencyKey: string;
};

class BetService {
  async place(input: PlaceBetInput) {
    const [operatorValidation] = await Promise.all([
      operatorService.validateOperatorAndConfig(input.operatorId, input.currency),
      playerService.validatePlayerForSession({
        playerId: input.playerId,
        operatorId: input.operatorId,
        currency: input.currency,
      }),
    ]);

    if (input.amount < operatorValidation.config.betMin) {
      throw new ApiError(
        400,
        "bet_below_minimum",
        "Bet amount is below the minimum allowed bet.",
      );
    }

    if (input.amount > operatorValidation.config.betMax) {
      throw new ApiError(
        400,
        "bet_above_maximum",
        "Bet amount is above the maximum allowed bet.",
      );
    }

    const activeRoundSnapshot = await adminDatabase.ref("activeRound").get();
    if (!activeRoundSnapshot.exists()) {
      throw new ApiError(409, "round_unavailable", "No active round is available.");
    }

    const activeRound = activeRoundSnapshot.val() as {
      roundId: string;
      nonce: number;
      status: string;
    };

    if (activeRound.status !== "countdown") {
      throw new ApiError(
        409,
        "betting_closed",
        "Bet placement is only allowed during countdown.",
      );
    }

    const countdownEndsAt =
      new Date(activeRound.countdownStartedAt).getTime() + env.roundCountdownMs;
    if (Date.now() >= countdownEndsAt) {
      throw new ApiError(
        409,
        "betting_closed",
        "Bet placement is only allowed before the countdown expires.",
      );
    }

    const betId = crypto.randomUUID();
    const transactionId = crypto.randomUUID();
    const rollbackTransactionId = crypto.randomUUID();
    const walletId = `${input.operatorId}_${input.playerId}_${input.currency}`;
    const requestHash = crypto
      .createHash("sha256")
      .update(JSON.stringify(input))
      .digest("hex");

    const mode = operatorValidation.operator.mode;
    let liveDebitResult:
      | {
          balance?: number;
          operatorReference?: string | null;
        }
      | undefined;

    if (mode !== "sandbox") {
      liveDebitResult = await walletAdapterService.debit(
        {
          tx: null as never,
          walletId,
          operatorId: input.operatorId,
          playerId: input.playerId,
          currency: input.currency,
          betId,
          roundId: activeRound.roundId,
        },
        input.amount,
        transactionId,
        mode,
        input.idempotencyKey,
      );
    }

    try {
      const result = await adminFirestore.runTransaction(async (tx) => {
        const idempotency = await idempotencyService.begin({
          tx,
          key: input.idempotencyKey,
          scope: "bet",
          operatorId: input.operatorId,
          requestHash,
          expiresAt: new Date(Date.now() + 1000 * 60 * 15).toISOString(),
        });

        if (idempotency.state === "completed" && idempotency.responseReference) {
          const existingBet = await adminFirestore
            .collection("bets")
            .doc(idempotency.responseReference)
            .get();
          return existingBet.data();
        }

        const existingBetQuery = adminFirestore
          .collection("bets")
          .where("roundId", "==", activeRound.roundId)
          .where("playerId", "==", input.playerId)
          .where("status", "in", ["pending_debit", "placed", "cashout_pending"])
          .limit(1);
        const existingBetSnapshot = await tx.get(existingBetQuery);
        if (!existingBetSnapshot.empty) {
          throw new ApiError(409, "bet_exists", "Player already has an active bet for this round.");
        }

        if (mode === "sandbox") {
          await walletAdapterService.debit(
            {
              tx,
              walletId,
              operatorId: input.operatorId,
              playerId: input.playerId,
              currency: input.currency,
              betId,
              roundId: activeRound.roundId,
            },
            input.amount,
            transactionId,
            mode,
            input.idempotencyKey,
          );
        }

        transactionService.create({
          tx,
          transactionId,
          operatorId: input.operatorId,
          playerId: input.playerId,
          roundId: activeRound.roundId,
          betId,
          walletAction: "bet_debit",
          amount: input.amount,
          currency: input.currency,
          status: "succeeded",
          idempotencyKey: input.idempotencyKey,
          providerReference: transactionId,
          operatorReference: liveDebitResult?.operatorReference ?? null,
        });

        const timestamp = nowIso();
        const betDoc = {
          betId,
          roundId: activeRound.roundId,
          operatorId: input.operatorId,
          playerId: input.playerId,
          sessionId: input.sessionId,
          currency: input.currency,
          stakeAmount: input.amount,
          placedAt: timestamp,
          status: "placed",
          autoCashoutMultiplier: input.autoCashoutMultiplier ?? null,
          requestedCashoutAt: null,
          settledAt: null,
          authoritativeCashoutMultiplier: null,
          payoutAmount: 0,
          debitTransactionId: transactionId,
          creditTransactionId: null,
          idempotencyKey: input.idempotencyKey,
          roundNonce: activeRound.nonce,
          createdAt: timestamp,
          updatedAt: timestamp,
        };

        tx.set(adminFirestore.collection("bets").doc(betId), betDoc);
        tx.set(
          adminFirestore.collection("gameRounds").doc(activeRound.roundId),
          {
            totalBetsAmount: FieldValue.increment(input.amount),
            totalBetCount: FieldValue.increment(1),
            updatedAt: timestamp,
          },
          { merge: true },
        );

        idempotencyService.complete(tx, input.idempotencyKey, betId);
        return betDoc;
      });

      await auditLogService.write({
        actorType: "system",
        actorId: input.playerId,
        action: "bet.placed",
        targetCollection: "bets",
        targetId: betId,
        operatorId: input.operatorId,
        metadata: {
          roundId: activeRound.roundId,
          amount: input.amount,
          mode,
        },
      });

      const balance =
        typeof liveDebitResult?.balance === "number"
          ? await playerBalanceService.publishBalance({
              operatorId: input.operatorId,
              playerId: input.playerId,
              currency: input.currency,
              overrideBalance: liveDebitResult.balance,
            })
          : await playerBalanceService.publishBalance({
              operatorId: input.operatorId,
              playerId: input.playerId,
              currency: input.currency,
            });

      return {
        ...result,
        playerBalance: balance,
      };
    } catch (error) {
      if (mode !== "sandbox") {
        await walletAdapterService.rollback({
          operatorId: input.operatorId,
          playerId: input.playerId,
          currency: input.currency,
          transactionId: rollbackTransactionId,
          relatedTransactionId: transactionId,
          idempotencyKey: `${input.idempotencyKey}:rollback`,
          mode,
          roundId: activeRound.roundId,
          betId,
        });
      }

      throw error;
    }
  }
}

export const betService = new BetService();
