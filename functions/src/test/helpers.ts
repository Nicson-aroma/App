import crypto from "node:crypto";
import { adminAuth, adminDatabase, adminFirestore } from "../core/firebase";
import { gameLaunchService } from "../modules/game/game-launch-service";

export const testProjectId =
  process.env.FIREBASE_PROJECT_ID ?? "demo-firebase-project";
export const firestoreEmulatorHost =
  process.env.FIRESTORE_EMULATOR_HOST ?? "127.0.0.1:8081";
export const authEmulatorHost =
  process.env.FIREBASE_AUTH_EMULATOR_HOST ?? "127.0.0.1:9099";

function emulatorUrl(path: string) {
  return `http://${path}`;
}

export async function resetEmulators() {
  const firestoreResponse = await fetch(
    emulatorUrl(
      `${firestoreEmulatorHost}/emulator/v1/projects/${testProjectId}/databases/(default)/documents`,
    ),
    { method: "DELETE" },
  );

  if (!firestoreResponse.ok) {
    throw new Error(`Failed to clear Firestore emulator: ${firestoreResponse.status}`);
  }

  const authResponse = await fetch(
    emulatorUrl(`${authEmulatorHost}/emulator/v1/projects/${testProjectId}/accounts`),
    { method: "DELETE" },
  );

  if (!authResponse.ok) {
    throw new Error(`Failed to clear Auth emulator: ${authResponse.status}`);
  }

  await adminDatabase.ref().set(null);
}

type SeedOperatorInput = {
  operatorId?: string;
  mode?: "sandbox" | "production_callback";
  currencies?: string[];
  betMin?: number;
  betMax?: number;
  maxWin?: number;
  callbackBaseUrl?: string;
  ipWhitelist?: string[];
  apiSecret?: string;
};

export async function seedOperator(input: SeedOperatorInput = {}) {
  const operatorId = input.operatorId ?? "demo_operator";
  const createdAt = new Date().toISOString();
  const currencies = input.currencies ?? ["USD"];
  const apiSecret = input.apiSecret ?? "demo-operator-secret";

  await adminFirestore.collection("operators").doc(operatorId).set({
    operatorId,
    name: "Demo Operator",
    code: "DEMO",
    status: "active",
    mode: input.mode ?? "sandbox",
    allowedCurrencies: currencies,
    launchBaseUrl: "",
    callbackBaseUrl: input.callbackBaseUrl ?? "https://operator.example.test",
    brandName: "Demo Operator",
    createdAt,
    updatedAt: createdAt,
  });

  await adminFirestore.collection("operatorConfigs").doc(operatorId).set({
    operatorId,
    betMin: input.betMin ?? 1,
    betMax: input.betMax ?? 100,
    maxPayoutMultiplier: input.maxWin ?? 1000,
    maxExposurePerRound: input.maxWin ?? 1000,
    callbackTimeoutMs: 50,
    callbackRetryLimit: 1,
    responsiblePlayEnabled: true,
    autoCashoutEnabled: true,
    ipWhitelist: input.ipWhitelist ?? [],
    walletBaseUrl: input.callbackBaseUrl ?? "https://operator.example.test",
    walletDebitPath: "/wallet/debit",
    walletCreditPath: "/wallet/credit",
    walletRollbackPath: "/wallet/rollback",
    walletBalancePath: "/wallet/balance",
    supportedCurrencies: currencies,
    createdAt,
    updatedAt: createdAt,
  });

  await adminFirestore.collection("apiKeys").doc(`${operatorId}_primary`).set({
    keyId: `${operatorId}_primary`,
    operatorId,
    label: "Primary key",
    status: "active",
    keyPrefix: operatorId,
    apiSecretValue: apiSecret,
    apiSecretDigest: crypto.createHash("sha256").update(apiSecret).digest("hex"),
    apiSecretHash: crypto.createHash("sha256").update(apiSecret).digest("hex"),
    secretHash: crypto.createHash("sha256").update(apiSecret).digest("hex"),
    lastUsedAt: null,
    expiresAt: null,
    createdAt,
    updatedAt: createdAt,
  });

  return {
    operatorId,
    apiSecret,
    currencies,
  };
}

export async function createLaunchSession(params?: {
  operatorId?: string;
  externalPlayerId?: string;
  currency?: string;
}) {
  return gameLaunchService.createLaunchSession({
    operatorId: params?.operatorId ?? "demo_operator",
    externalPlayerId: params?.externalPlayerId ?? "player-1",
    currency: params?.currency ?? "USD",
    locale: "en",
    returnUrl: "https://operator.example.test/return",
    ipAddress: "127.0.0.1",
    userAgent: "vitest",
  });
}

export async function seedActiveRound(params?: {
  roundId?: string;
  status?: "countdown" | "running" | "crashed" | "settlement";
  countdownStartedAt?: string;
  roundStartedAt?: string | null;
  crashAt?: string | null;
  nonce?: number;
  serverSeedHash?: string;
  publicMultiplierFormula?: string;
}) {
  const now = Date.now();
  const roundId = params?.roundId ?? "round-1";
  const activeRound = {
    roundId,
    roundCode: "R-TEST",
    status: params?.status ?? "countdown",
    countdownStartedAt:
      params?.countdownStartedAt ?? new Date(now - 5_000).toISOString(),
    roundStartedAt: params?.roundStartedAt ?? null,
    crashAt: params?.crashAt ?? null,
    serverSeedHash: params?.serverSeedHash ?? "hash-value",
    nonce: params?.nonce ?? 101,
    publicMultiplierFormula:
      params?.publicMultiplierFormula ?? "multiplier = exp(0.00006 * elapsedMs)",
    createdAt: new Date(now - 5_000).toISOString(),
    updatedAt: new Date(now - 5_000).toISOString(),
  };

  await adminDatabase.ref("activeRound").set(activeRound);
  return activeRound;
}

export async function seedGameRound(params?: {
  roundId?: string;
  status?: string;
  plannedCrashMultiplier?: number;
  plannedCrashAt?: string | null;
  hiddenServerSeed?: string;
  revealedServerSeed?: string | null;
  crashMultiplier?: number | null;
  nonce?: number;
}) {
  const now = new Date().toISOString();
  const roundId = params?.roundId ?? "round-1";
  await adminFirestore.collection("gameRounds").doc(roundId).set({
    roundId,
    operatorId: "global",
    roundCode: "R-TEST",
    status: params?.status ?? "countdown",
    countdownStartedAt: now,
    roundStartedAt: null,
    crashedAt: null,
    crashMultiplier: params?.crashMultiplier ?? null,
    plannedCrashMultiplier: params?.plannedCrashMultiplier ?? 2.5,
    plannedCrashAt: params?.plannedCrashAt ?? null,
    serverSeedHash: "hash-value",
    revealedServerSeed: params?.revealedServerSeed ?? null,
    hiddenServerSeed: params?.hiddenServerSeed ?? "seed-value",
    nonce: params?.nonce ?? 101,
    publicMultiplierFormula: "multiplier = exp(0.00006 * elapsedMs)",
    fairnessVersion: "crash_v1",
    totalBetsAmount: 0,
    totalPayoutAmount: 0,
    totalBetCount: 0,
    totalCashoutCount: 0,
    createdAt: now,
    updatedAt: now,
  });
}

export async function createAdminIdToken(params?: {
  uid?: string;
  email?: string;
  password?: string;
  role?: string;
  operatorId?: string | null;
}) {
  const uid = params?.uid ?? "admin-user";
  const email = params?.email ?? "admin@example.com";
  const password = params?.password ?? "Password123!";
  const role = params?.role ?? "super_admin";

  try {
    await adminAuth.createUser({
      uid,
      email,
      password,
      emailVerified: true,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!message.includes("already exists")) {
      throw error;
    }
  }

  await adminAuth.setCustomUserClaims(uid, {
    role,
    operatorId: params?.operatorId ?? null,
  });

  await adminFirestore.collection("admins").doc(uid).set({
    uid,
    email,
    role,
    operatorId: params?.operatorId ?? null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });

  const response = await fetch(
    `http://${authEmulatorHost}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake-api-key`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        password,
        returnSecureToken: true,
      }),
    },
  );

  if (!response.ok) {
    throw new Error(`Failed to sign in admin test user: ${response.status}`);
  }

  const payload = (await response.json()) as { idToken?: string };
  if (!payload.idToken) {
    throw new Error("Admin test sign-in did not return an idToken.");
  }

  return payload.idToken;
}

export function buildOperatorSignature(params: {
  operatorId: string;
  timestamp: string;
  idempotencyKey?: string;
  method: string;
  path: string;
  rawBody: string;
  apiSecret: string;
}) {
  const canonicalPayload = [
    params.operatorId,
    params.timestamp,
    params.idempotencyKey ?? "",
    params.method.toUpperCase(),
    params.path,
    params.rawBody,
  ].join(".");

  return crypto
    .createHmac("sha256", params.apiSecret)
    .update(canonicalPayload)
    .digest("hex");
}
