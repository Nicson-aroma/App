import crypto from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { adminDatabase, adminFirestore } from "../../core/firebase";
import { ApiError } from "../../core/errors";
import { nowIso } from "../../core/time";
import { fairnessService } from "../fairness/fairness-service";
import { idempotencyService } from "../idempotency/idempotency-service";
import { transactionService } from "../transactions/transaction-service";
import { walletAdapterService } from "../wallet/wallet-adapter-service";
import { auditLogService } from "../audit/audit-log-service";
import { operatorService } from "../operators/operator-service";
import { playerService } from "../players/player-service";
import { playerBalanceService } from "../wallet/player-balance-service";

type CashoutInput = {
  operatorId: string;
  playerId: string;
  sessionId: string;
  currency: string;
  betId: string;
  idempotencyKey: string;
};

class CashoutService {
  async cashout(input: CashoutInput) {
    const [operatorValidation] = await Promise.all([
      operatorService.validateOperatorAndConfig(input.operatorId, input.currency),
      playerService.validatePlayerForSession({
        playerId: input.playerId,
        operatorId: input.operatorId,
        currency: input.currency,
      }),
    ]);

    const activeRoundSnapshot = await adminDatabase.ref("activeRound").get();
    if (!activeRoundSnapshot.exists()) {
      throw new ApiError(409, "round_unavailable", "No active round is available.");
    }

    const activeRound = activeRoundSnapshot.val() as {
      roundId: string;
      status: string;
      roundStartedAt: string | null;
      crashAt: string | null;
    };

    if (activeRound.status !== "running" || !activeRound.roundStartedAt) {
      throw new ApiError(409, "cashout_closed", "Cashout is only allowed while the round is running.");
    }

    const roundSnapshot = await adminFirestore
      .collection("gameRounds")
      .doc(activeRound.roundId)
      .get();

    if (!roundSnapshot.exists) {
      throw new ApiError(404, "round_not_found", "Active round record was not found.");
    }

    const round = roundSnapshot.data() as {
      plannedCrashMultiplier: number;
      plannedCrashAt?: string | null;
    };

    const serverTimeMs = Date.now();
    const authoritativeMultiplier = fairnessService.calculateMultiplier(
      activeRound.roundStartedAt,
      serverTimeMs,
    );

    if (
      (round.plannedCrashAt &&
        serverTimeMs >= new Date(round.plannedCrashAt).getTime()) ||
      authoritativeMultiplier >= round.plannedCrashMultiplier
    ) {
      throw new ApiError(409, "round_crashed", "Cashout is no longer available.");
    }

    const requestHash = crypto
      .createHash("sha256")
      .update(JSON.stringify(input))
      .digest("hex");
    const transactionId = crypto.randomUUID();
    const rollbackTransactionId = crypto.randomUUID();
    const walletId = `${input.operatorId}_${input.playerId}_${input.currency}`;
    const mode = operatorValidation.operator.mode;

    const existingBetSnapshot = await adminFirestore.collection("bets").doc(input.betId).get();
    if (!existingBetSnapshot.exists) {
      throw new ApiError(404, "bet_not_found", "Bet not found.");
    }
    const existingBet = existingBetSnapshot.data() as {
      stakeAmount: number;
      roundId: string;
      playerId: string;
      status: string;
    };

    if (existingBet.playerId !== input.playerId || existingBet.roundId !== activeRound.roundId) {
      throw new ApiError(403, "bet_scope_invalid", "Bet does not belong to the active player session.");
    }

    if (existingBet.status !== "placed") {
      throw new ApiError(409, "bet_not_cashoutable", "Bet is not in a cashoutable state.");
    }

    const payoutAmount = Number(
      (existingBet.stakeAmount * authoritativeMultiplier).toFixed(2),
    );

    let liveCreditResult:
      | {
          balance?: number;
          operatorReference?: string | null;
        }
      | undefined;

    if (mode !== "sandbox") {
      liveCreditResult = await walletAdapterService.credit(
        {
          tx: null as never,
          walletId,
          operatorId: input.operatorId,
          playerId: input.playerId,
          currency: input.currency,
          betId: input.betId,
          roundId: activeRound.roundId,
        },
        payoutAmount,
        transactionId,
        mode,
        input.idempotencyKey,
      );
    }

    try {
      const bet = await adminFirestore.runTransaction(async (tx) => {
        const idempotency = await idempotencyService.begin({
          tx,
          key: input.idempotencyKey,
          scope: "cashout",
          operatorId: input.operatorId,
          requestHash,
          expiresAt: new Date(Date.now() + 1000 * 60 * 15).toISOString(),
        });

        if (idempotency.state === "completed" && idempotency.responseReference) {
          const previousBet = await adminFirestore
            .collection("bets")
            .doc(idempotency.responseReference)
            .get();
          return previousBet.data();
        }

        const betRef = adminFirestore.collection("bets").doc(input.betId);
        const betSnapshot = await tx.get(betRef);
        if (!betSnapshot.exists) {
          throw new ApiError(404, "bet_not_found", "Bet not found.");
        }

        const betData = betSnapshot.data() as {
          playerId: string;
          roundId: string;
          status: string;
        };

        if (betData.playerId !== input.playerId || betData.roundId !== activeRound.roundId) {
          throw new ApiError(403, "bet_scope_invalid", "Bet does not belong to the active player session.");
        }

        if (betData.status !== "placed") {
          throw new ApiError(409, "bet_not_cashoutable", "Bet is not in a cashoutable state.");
        }

        if (mode === "sandbox") {
          await walletAdapterService.credit(
            {
              tx,
              walletId,
              operatorId: input.operatorId,
              playerId: input.playerId,
              currency: input.currency,
              betId: input.betId,
              roundId: activeRound.roundId,
            },
            payoutAmount,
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
          betId: input.betId,
          walletAction: "cashout_credit",
          amount: payoutAmount,
          currency: input.currency,
          status: "succeeded",
          idempotencyKey: input.idempotencyKey,
          providerReference: transactionId,
          operatorReference: liveCreditResult?.operatorReference ?? null,
        });

        const timestamp = nowIso();
        tx.set(
          betRef,
          {
            status: "cashed_out",
            requestedCashoutAt: timestamp,
            settledAt: timestamp,
            authoritativeCashoutMultiplier: authoritativeMultiplier,
            payoutAmount,
            creditTransactionId: transactionId,
            updatedAt: timestamp,
          },
          { merge: true },
        );

        tx.set(
          adminFirestore.collection("gameRounds").doc(activeRound.roundId),
          {
            totalPayoutAmount: FieldValue.increment(payoutAmount),
            totalCashoutCount: FieldValue.increment(1),
            updatedAt: timestamp,
          },
          { merge: true },
        );

        idempotencyService.complete(tx, input.idempotencyKey, input.betId);

        return {
          ...betData,
          status: "cashed_out",
          authoritativeCashoutMultiplier: authoritativeMultiplier,
          payoutAmount,
        };
      });

      await auditLogService.write({
        actorType: "system",
        actorId: input.playerId,
        action: "bet.cashed_out",
        targetCollection: "bets",
        targetId: input.betId,
        operatorId: input.operatorId,
        metadata: {
          multiplier: authoritativeMultiplier,
          payoutAmount,
          mode,
        },
      });

      const balance =
        typeof liveCreditResult?.balance === "number"
          ? await playerBalanceService.publishBalance({
              operatorId: input.operatorId,
              playerId: input.playerId,
              currency: input.currency,
              overrideBalance: liveCreditResult.balance,
            })
          : await playerBalanceService.publishBalance({
              operatorId: input.operatorId,
              playerId: input.playerId,
              currency: input.currency,
            });

      return {
        ...bet,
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
          betId: input.betId,
        });
      }

      throw error;
    }
  }
}

export const cashoutService = new CashoutService();

