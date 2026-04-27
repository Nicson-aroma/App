import request from "supertest";
import { describe, expect, it, beforeEach } from "vitest";
import {
  createFairRound,
  deriveCrashMultiplier,
  hashServerSeed,
  verifyFairRound,
} from "./fairness-algorithm";
import { createApiApp } from "../../server/app";
import { adminFirestore } from "../../core/firebase";
import { resetEmulators } from "../../test/helpers";

describe("fairness / rng", () => {
  beforeEach(async () => {
    await resetEmulators();
  });

  it("generates a stable seed hash", () => {
    const serverSeed = "a".repeat(64);
    expect(hashServerSeed(serverSeed)).toBe(hashServerSeed(serverSeed));
    expect(hashServerSeed(serverSeed)).toHaveLength(64);
  });

  it("derives the same crash multiplier for the same seed and nonce", () => {
    const serverSeed = "b".repeat(64);
    const nonce = 12345;
    expect(deriveCrashMultiplier(serverSeed, nonce, 20)).toBe(
      deriveCrashMultiplier(serverSeed, nonce, 20),
    );
  });

  it("keeps the crash multiplier deterministic", () => {
    const serverSeed = "c".repeat(64);
    const nonce = 777;
    const result = deriveCrashMultiplier(serverSeed, nonce, 20);
    expect(result).toBe(deriveCrashMultiplier(serverSeed, nonce, 20));
  });

  it("verifies a revealed round from the verification endpoint", async () => {
    const generated = createFairRound({
      roundId: "round-1",
      nonce: 91,
      multiplierGrowthRate: 0.00006,
      maxCrashMultiplier: 20,
    });

    const verification = verifyFairRound({
      serverSeed: generated.serverSeed,
      serverSeedHash: generated.serverSeedHash,
      nonce: generated.nonce,
      expectedCrashMultiplier: generated.crashMultiplier,
      maxCrashMultiplier: 20,
    });

    expect(verification.hashMatches).toBe(true);
    expect(verification.multiplierMatches).toBe(true);

    await adminFirestore.collection("gameRounds").doc(generated.roundId).set({
      roundId: generated.roundId,
      serverSeedHash: generated.serverSeedHash,
      revealedServerSeed: generated.serverSeed,
      nonce: generated.nonce,
      crashMultiplier: generated.crashMultiplier,
      publicMultiplierFormula: generated.publicMultiplierFormula,
      fairnessVersion: generated.fairnessVersion,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    const app = createApiApp();
    const response = await request(app).get(
      `/api/v1/fairness/verify/${generated.roundId}`,
    );

    expect(response.status).toBe(200);
    expect(response.body.data.verification.hashMatches).toBe(true);
    expect(response.body.data.verification.multiplierMatches).toBe(true);
  });
});
