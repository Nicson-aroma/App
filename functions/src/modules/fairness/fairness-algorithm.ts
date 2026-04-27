import crypto from "node:crypto";

export type FairnessVersion = "crash_v1";

export type GeneratedFairRound = {
  roundId: string;
  serverSeed: string;
  serverSeedHash: string;
  nonce: number;
  crashMultiplier: number;
  publicMultiplierFormula: string;
  fairnessVersion: FairnessVersion;
};

export function generateServerSeed() {
  return crypto.randomBytes(32).toString("hex");
}

export function hashServerSeed(serverSeed: string) {
  return crypto.createHash("sha256").update(serverSeed).digest("hex");
}

export function deriveCrashMultiplier(
  serverSeed: string,
  nonce: number,
  maxCrashMultiplier: number,
) {
  const digest = crypto
    .createHash("sha256")
    .update(`${serverSeed}:${nonce}`)
    .digest("hex");

  const entropy = Number.parseInt(digest.slice(0, 13), 16);
  const normalized = entropy / 0x1fffffffffffff;
  const raw = 1 + normalized * maxCrashMultiplier;

  return Number(Math.max(1.01, raw).toFixed(2));
}

export function createFairRound(params: {
  roundId: string;
  nonce: number;
  multiplierGrowthRate: number;
  maxCrashMultiplier: number;
}) {
  const serverSeed = generateServerSeed();
  const serverSeedHash = hashServerSeed(serverSeed);
  const crashMultiplier = deriveCrashMultiplier(
    serverSeed,
    params.nonce,
    params.maxCrashMultiplier,
  );

  return {
    roundId: params.roundId,
    serverSeed,
    serverSeedHash,
    nonce: params.nonce,
    crashMultiplier,
    publicMultiplierFormula: `multiplier = exp(${params.multiplierGrowthRate} * elapsedMs)`,
    fairnessVersion: "crash_v1" as const,
  } satisfies GeneratedFairRound;
}

export function verifyFairRound(params: {
  serverSeed: string;
  serverSeedHash: string;
  nonce: number;
  expectedCrashMultiplier: number;
  maxCrashMultiplier: number;
}) {
  const recomputedHash = hashServerSeed(params.serverSeed);
  const recomputedCrashMultiplier = deriveCrashMultiplier(
    params.serverSeed,
    params.nonce,
    params.maxCrashMultiplier,
  );

  return {
    hashMatches: recomputedHash === params.serverSeedHash,
    multiplierMatches:
      recomputedCrashMultiplier === params.expectedCrashMultiplier,
    recomputedHash,
    recomputedCrashMultiplier,
  };
}

