import crypto from "node:crypto";
import { adminDatabase, adminFirestore } from "../../core/firebase";
import { env } from "../../config/env";
import { nowIso } from "../../core/time";
import { fairnessService } from "../fairness/fairness-service";
import { auditLogService } from "../audit/audit-log-service";
import { roundEngineLockService } from "./round-engine-lock-service";
import { roundSettlementService } from "./round-settlement-service";

type ActiveRoundState = {
  roundId: string;
  roundCode: string;
  status: "countdown" | "running" | "crashed" | "settlement";
  countdownStartedAt: string;
  roundStartedAt: string | null;
  crashAt: string | null;
  serverSeedHash: string;
  nonce: number;
  publicMultiplierFormula: string;
  createdAt: string;
  updatedAt: string;
};

class RoundEngineService {
  private activeRoundRef = adminDatabase.ref("activeRound");
  private roundPublicHistoryRef = adminDatabase.ref("roundPublicHistory");

  private buildRoundCode() {
    return `R-${Date.now().toString(36).toUpperCase()}`;
  }

  async getActiveRound(): Promise<ActiveRoundState | null> {
    const snapshot = await this.activeRoundRef.get();
    return snapshot.exists() ? (snapshot.val() as ActiveRoundState) : null;
  }

  async getRoundDocument(roundId: string) {
    const snapshot = await adminFirestore.collection("gameRounds").doc(roundId).get();
    return snapshot.exists ? snapshot.data() as Record<string, unknown> : null;
  }

  private async transitionActiveRound(
    roundId: string,
    expectedStatus: ActiveRoundState["status"] | null,
    update: Partial<ActiveRoundState>,
  ) {
    const result = await this.activeRoundRef.transaction((currentValue) => {
      const currentRound = currentValue as ActiveRoundState | null;

      if (!currentRound) {
        if (expectedStatus !== null) {
          return;
        }

        return update;
      }

      if (currentRound.roundId !== roundId) {
        return;
      }

      if (expectedStatus !== null && currentRound.status !== expectedStatus) {
        return;
      }

      return {
        ...currentRound,
        ...update,
      };
    });

    return result.committed;
  }

  async createRound() {
    const existingRound = await this.getActiveRound();
    if (existingRound) {
      return {
        action: "noop_active_round_exists",
        roundId: existingRound.roundId,
      };
    }

    const roundId = crypto.randomUUID();
    const nonce = Date.now();
    const fairRound = fairnessService.generateRound(roundId, nonce);
    const createdAt = nowIso();
    const activeRound: ActiveRoundState = {
      roundId,
      roundCode: this.buildRoundCode(),
      status: "countdown",
      countdownStartedAt: createdAt,
      roundStartedAt: null,
      crashAt: null,
      serverSeedHash: fairRound.serverSeedHash,
      nonce: fairRound.nonce,
      publicMultiplierFormula: fairRound.publicMultiplierFormula,
      createdAt,
      updatedAt: createdAt,
    };

    await adminFirestore.collection("gameRounds").doc(roundId).set({
      roundId,
      operatorId: "global",
      roundCode: activeRound.roundCode,
      status: "countdown",
      countdownStartedAt: createdAt,
      roundStartedAt: null,
      crashedAt: null,
      crashMultiplier: null,
      plannedCrashMultiplier: fairRound.plannedCrashMultiplier,
      plannedCrashAt: null,
      serverSeedHash: fairRound.serverSeedHash,
      revealedServerSeed: null,
      hiddenServerSeed: fairRound.serverSeed,
      nonce: fairRound.nonce,
      publicMultiplierFormula: fairRound.publicMultiplierFormula,
      fairnessVersion: "crash_v1",
      totalBetsAmount: 0,
      totalPayoutAmount: 0,
      totalBetCount: 0,
      totalCashoutCount: 0,
      createdAt,
      updatedAt: createdAt,
    });

    const committed = await this.transitionActiveRound(roundId, null, activeRound);
    if (!committed) {
      return {
        action: "noop_active_round_race_lost",
        roundId,
      };
    }

    await auditLogService.write({
      actorType: "system",
      actorId: "round_engine",
      action: "round.created",
      targetCollection: "gameRounds",
      targetId: roundId,
      metadata: {
        roundCode: activeRound.roundCode,
      },
    });

    return {
      action: "created_round",
      roundId,
    };
  }

  async startRound(activeRound: ActiveRoundState) {
    const roundStartedAt = nowIso();
    const roundRef = adminFirestore.collection("gameRounds").doc(activeRound.roundId);
    const roundSnapshot = await roundRef.get();
    if (!roundSnapshot.exists) {
      return;
    }

    const round = roundSnapshot.data() as {
      plannedCrashMultiplier: number;
    };

    const plannedCrashAt = fairnessService.calculateCrashAt(
      roundStartedAt,
      round.plannedCrashMultiplier,
    );

    if ((roundSnapshot.data() as { status?: string }).status !== "countdown") {
      return {
        action: "noop_round_not_in_countdown",
        roundId: activeRound.roundId,
      };
    }

    await roundRef.set(
      {
        status: "running",
        roundStartedAt,
        plannedCrashAt,
        updatedAt: nowIso(),
      },
      { merge: true },
    );

    const committed = await this.transitionActiveRound(activeRound.roundId, "countdown", {
      status: "running",
      roundStartedAt,
      updatedAt: nowIso(),
    });

    if (!committed) {
      return {
        action: "noop_active_round_status_changed",
        roundId: activeRound.roundId,
      };
    }

    return {
      action: "started_round",
      roundId: activeRound.roundId,
      crashAt: plannedCrashAt,
    };
  }

  async crashRound(activeRound: ActiveRoundState) {
    const roundRef = adminFirestore.collection("gameRounds").doc(activeRound.roundId);
    const snapshot = await roundRef.get();
    if (!snapshot.exists) {
      return;
    }

    const round = snapshot.data() as {
      status?: string;
      plannedCrashMultiplier: number;
      hiddenServerSeed: string;
    };

    if (round.status !== "running") {
      return {
        action: "noop_round_not_running",
        roundId: activeRound.roundId,
      };
    }

    const crashedAt = nowIso();
    await roundRef.set(
      {
        status: "crashed",
        crashedAt,
        crashMultiplier: round.plannedCrashMultiplier,
        revealedServerSeed: round.hiddenServerSeed,
        updatedAt: crashedAt,
      },
      { merge: true },
    );

    const committed = await this.transitionActiveRound(activeRound.roundId, "running", {
      status: "crashed",
      crashAt: crashedAt,
      updatedAt: crashedAt,
    });

    if (!committed) {
      return {
        action: "noop_active_round_not_running",
        roundId: activeRound.roundId,
      };
    }

    await this.roundPublicHistoryRef.child(activeRound.roundId).set({
      roundId: activeRound.roundId,
      roundCode: activeRound.roundCode,
      crashMultiplier: round.plannedCrashMultiplier,
      crashedAt,
      serverSeedHash: activeRound.serverSeedHash,
      nonce: activeRound.nonce,
    });

    return {
      action: "crashed_round",
      roundId: activeRound.roundId,
      crashMultiplier: round.plannedCrashMultiplier,
    };
  }

  async settleRound(activeRound: ActiveRoundState) {
    const settledAt = nowIso();
    const unresolvedResult = await roundSettlementService.settleUnresolvedBets(
      activeRound.roundId,
    );
    await adminFirestore.collection("gameRounds").doc(activeRound.roundId).set(
      {
        status: "settled",
        updatedAt: settledAt,
      },
      { merge: true },
    );

    const committed = await this.transitionActiveRound(activeRound.roundId, "crashed", {
      status: "settlement",
      updatedAt: settledAt,
    });

    if (!committed) {
      return {
        action: "noop_active_round_not_crashed",
        roundId: activeRound.roundId,
      };
    }

    await auditLogService.write({
      actorType: "system",
      actorId: "round_engine",
      action: "round.settled",
      targetCollection: "gameRounds",
      targetId: activeRound.roundId,
      metadata: {
        unresolvedBetCount: unresolvedResult.totalSettled,
      },
    });

    return {
      action: "settled_round",
      roundId: activeRound.roundId,
      unresolvedBetCount: unresolvedResult.totalSettled,
    };
  }

  async tick() {
    const lockOwner = roundEngineLockService.createOwner();
    const lock = await roundEngineLockService.acquire(
      lockOwner,
      env.roundEngineLockTtlMs,
    );

    if (!lock.acquired) {
      return {
        action: "lock_skipped",
        lockOwner: lock.lockOwner,
        expiresAt: lock.expiresAt,
      };
    }

    try {
      const activeRound = await this.getActiveRound();

      if (!activeRound) {
        return await this.createRound();
      }

      if (activeRound.status === "countdown") {
        const countdownEndsAt =
          new Date(activeRound.countdownStartedAt).getTime() +
          env.roundCountdownMs;
        if (Date.now() >= countdownEndsAt) {
          return await this.startRound(activeRound);
        }

        return {
          action: "waiting_for_countdown",
          roundId: activeRound.roundId,
        };
      }

      if (activeRound.status === "running") {
        const round = await this.getRoundDocument(activeRound.roundId);
        const plannedCrashAt =
          typeof round?.plannedCrashAt === "string" ? round.plannedCrashAt : null;

        if (plannedCrashAt && Date.now() >= new Date(plannedCrashAt).getTime()) {
          return await this.crashRound(activeRound);
        }

        return {
          action: "waiting_for_crash",
          roundId: activeRound.roundId,
          plannedCrashAt,
        };
      }

      if (activeRound.status === "crashed") {
        const crashAtMs = activeRound.crashAt
          ? new Date(activeRound.crashAt).getTime()
          : Date.now();
        if (Date.now() >= crashAtMs + env.roundSettlementDelayMs) {
          return await this.settleRound(activeRound);
        }

        return {
          action: "waiting_for_settlement",
          roundId: activeRound.roundId,
        };
      }

      if (activeRound.status === "settlement") {
        const updatedAtMs = new Date(activeRound.updatedAt).getTime();
        if (Date.now() >= updatedAtMs + env.nextRoundDelayMs) {
          const removed = await this.activeRoundRef.transaction((currentValue) => {
            const currentRound = currentValue as ActiveRoundState | null;
            if (
              !currentRound ||
              currentRound.roundId !== activeRound.roundId ||
              currentRound.status !== "settlement"
            ) {
              return;
            }

            return null;
          });

          if (!removed.committed) {
            return {
              action: "noop_active_round_not_ready_for_remove",
              roundId: activeRound.roundId,
            };
          }

          return await this.createRound();
        }

        return {
          action: "waiting_for_next_round",
          roundId: activeRound.roundId,
        };
      }

      return {
        action: "noop_unknown_state",
        roundId: activeRound.roundId,
      };
    } finally {
      await roundEngineLockService.release(lockOwner);
    }
  }
}

export const roundEngineService = new RoundEngineService();
