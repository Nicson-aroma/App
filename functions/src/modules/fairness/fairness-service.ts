import { env } from "../../config/env";
import {
  createFairRound,
  deriveCrashMultiplier,
  hashServerSeed,
  verifyFairRound,
} from "./fairness-algorithm";

class FairnessService {
  generateRound(roundId: string, nonce: number) {
    // In production gambling software, the RNG and fairness implementation
    // must be independently reviewed and certified by an approved testing lab.
    const fairRound = createFairRound({
      roundId,
      nonce,
      multiplierGrowthRate: env.multiplierGrowthRate,
      maxCrashMultiplier: env.maxCrashMultiplier,
    });

    return {
      ...fairRound,
      plannedCrashMultiplier: fairRound.crashMultiplier,
    };
  }

  calculateMultiplier(roundStartedAtIso: string, serverTimeMs = Date.now()) {
    const elapsedMs = Math.max(
      0,
      serverTimeMs - new Date(roundStartedAtIso).getTime(),
    );
    const multiplier = Math.exp(env.multiplierGrowthRate * elapsedMs);
    return Number(Math.max(1, multiplier).toFixed(2));
  }

  calculateCrashDelayMs(plannedCrashMultiplier: number) {
    return Math.max(
      0,
      Math.floor(Math.log(plannedCrashMultiplier) / env.multiplierGrowthRate),
    );
  }

  calculateCrashAt(roundStartedAtIso: string, plannedCrashMultiplier: number) {
    const roundStartedAtMs = new Date(roundStartedAtIso).getTime();
    const crashAtMs =
      roundStartedAtMs + this.calculateCrashDelayMs(plannedCrashMultiplier);
    return new Date(crashAtMs).toISOString();
  }

  hashServerSeed(serverSeed: string) {
    return hashServerSeed(serverSeed);
  }

  deriveCrashMultiplier(serverSeed: string, nonce: number) {
    return deriveCrashMultiplier(serverSeed, nonce, env.maxCrashMultiplier);
  }

  verifyRound(params: {
    serverSeed: string;
    serverSeedHash: string;
    nonce: number;
    expectedCrashMultiplier: number;
  }) {
    return verifyFairRound({
      ...params,
      maxCrashMultiplier: env.maxCrashMultiplier,
    });
  }
}

export const fairnessService = new FairnessService();

