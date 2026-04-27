import crypto from "node:crypto";
import { initializeApp, getApps } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { getDatabase } from "firebase-admin/database";

type SeedConfig = {
  projectId: string;
  databaseURL: string;
  useEmulators: boolean;
  demoAdminEmail: string;
  demoAdminPassword: string;
  demoOperatorId: string;
  demoPlayerExternalId: string;
  demoPlayerCurrency: string;
  demoSandboxBalance: number;
  demoApiSecret: string;
};

function readEnv(name: string, fallback?: string) {
  const value = process.env[name] ?? fallback;
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }

  return value;
}

function readConfig(): SeedConfig {
  return {
    projectId: readEnv("FIREBASE_PROJECT_ID", "demo-firebase-project"),
    databaseURL: readEnv(
      "FIREBASE_DATABASE_URL",
      "http://127.0.0.1:9000?ns=demo-firebase-project",
    ),
    useEmulators: (process.env.FIREBASE_USE_EMULATORS ?? "true") === "true",
    demoAdminEmail: readEnv("DEMO_ADMIN_EMAIL", "demo-admin@example.com"),
    demoAdminPassword: readEnv("DEMO_ADMIN_PASSWORD", "DemoAdmin123!"),
    demoOperatorId: readEnv("DEMO_OPERATOR_ID", "demo-operator"),
    demoPlayerExternalId: readEnv("DEMO_PLAYER_EXTERNAL_ID", "demo-player-001"),
    demoPlayerCurrency: readEnv("DEMO_PLAYER_CURRENCY", "USD"),
    demoSandboxBalance: Number(process.env.DEMO_SANDBOX_BALANCE ?? "10000"),
    demoApiSecret: readEnv("DEMO_API_SECRET", "demo-secret-change-me"),
  };
}

function configureEmulators(config: SeedConfig) {
  if (!config.useEmulators) {
    return;
  }

  process.env.FIRESTORE_EMULATOR_HOST =
    process.env.FIRESTORE_EMULATOR_HOST ?? "127.0.0.1:8080";
  process.env.FIREBASE_DATABASE_EMULATOR_HOST =
    process.env.FIREBASE_DATABASE_EMULATOR_HOST ?? "127.0.0.1:9000";
  process.env.FIREBASE_AUTH_EMULATOR_HOST =
    process.env.FIREBASE_AUTH_EMULATOR_HOST ?? "127.0.0.1:9099";
}

function createPlayerId(operatorId: string, externalPlayerId: string) {
  return crypto
    .createHash("sha256")
    .update(`${operatorId}:${externalPlayerId}`)
    .digest("hex");
}

async function upsertDemoAdmin(config: SeedConfig) {
  const auth = getAuth();
  let user;

  try {
    user = await auth.getUserByEmail(config.demoAdminEmail);
    await auth.updateUser(user.uid, {
      password: config.demoAdminPassword,
      emailVerified: true,
    });
  } catch {
    user = await auth.createUser({
      email: config.demoAdminEmail,
      password: config.demoAdminPassword,
      emailVerified: true,
      displayName: "Demo Admin",
    });
  }

  await auth.setCustomUserClaims(user.uid, {
    role: "super_admin",
  });

  const createdAt = new Date().toISOString();
  await getFirestore().collection("admins").doc(user.uid).set(
    {
      uid: user.uid,
      email: config.demoAdminEmail,
      role: "super_admin",
      operatorId: null,
      status: "active",
      lastLoginAt: null,
      createdAt,
      updatedAt: createdAt,
    },
    { merge: true },
  );

  return user.uid;
}

async function seedOperator(config: SeedConfig) {
  const firestore = getFirestore();
  const createdAt = new Date().toISOString();
  const operatorId = config.demoOperatorId;

  await firestore.collection("operators").doc(operatorId).set(
    {
      operatorId,
      name: "Demo Operator",
      code: "DEMO",
      status: "active",
      mode: "sandbox",
      allowedCurrencies: [config.demoPlayerCurrency],
      launchBaseUrl: "http://localhost:3000/game",
      callbackBaseUrl: "https://operator.example.com",
      brandName: "Demo Casino",
      createdAt,
      updatedAt: createdAt,
    },
    { merge: true },
  );

  await firestore.collection("operatorConfigs").doc(operatorId).set(
    {
      operatorId,
      betMin: 1,
      betMax: 100,
      maxPayoutMultiplier: 1000,
      maxExposurePerRound: 1000,
      callbackTimeoutMs: 5000,
      callbackRetryLimit: 2,
      responsiblePlayEnabled: true,
      autoCashoutEnabled: true,
      ipWhitelist: ["127.0.0.1", "::1"],
      walletBaseUrl: "https://operator.example.com",
      walletDebitPath: "/wallet/debit",
      walletCreditPath: "/wallet/credit",
      walletRollbackPath: "/wallet/rollback",
      walletBalancePath: "/wallet/balance",
      walletAuthToken: "demo-wallet-token",
      supportedCurrencies: [config.demoPlayerCurrency],
      createdAt,
      updatedAt: createdAt,
    },
    { merge: true },
  );

  await firestore.collection("apiKeys").doc(`${operatorId}-primary`).set(
    {
      keyId: `${operatorId}-primary`,
      operatorId,
      label: "Demo Primary Key",
      status: "active",
      keyPrefix: operatorId,
      apiSecretValue: config.demoApiSecret,
      apiSecretDigest: crypto
        .createHash("sha256")
        .update(config.demoApiSecret)
        .digest("hex"),
      apiSecretHash: crypto
        .createHash("sha256")
        .update(config.demoApiSecret)
        .digest("hex"),
      secretHash: crypto
        .createHash("sha256")
        .update(config.demoApiSecret)
        .digest("hex"),
      lastUsedAt: null,
      expiresAt: null,
      createdAt,
      updatedAt: createdAt,
    },
    { merge: true },
  );
}

async function seedPlayerAndWallet(config: SeedConfig) {
  const firestore = getFirestore();
  const createdAt = new Date().toISOString();
  const operatorId = config.demoOperatorId;
  const playerId = createPlayerId(operatorId, config.demoPlayerExternalId);
  const walletId = `${operatorId}_${playerId}_${config.demoPlayerCurrency}`;

  await firestore.collection("players").doc(playerId).set(
    {
      playerId,
      operatorId,
      externalPlayerId: config.demoPlayerExternalId,
      currency: config.demoPlayerCurrency,
      status: "active",
      countryCode: "US",
      tags: ["demo", "sandbox"],
      lastSeenAt: createdAt,
      createdAt,
      updatedAt: createdAt,
    },
    { merge: true },
  );

  await firestore.collection("sandboxWallets").doc(walletId).set(
    {
      walletId,
      operatorId,
      playerId,
      currency: config.demoPlayerCurrency,
      balance: config.demoSandboxBalance,
      lastTransactionId: null,
      createdAt,
      updatedAt: createdAt,
    },
    { merge: true },
  );

  await getDatabase().ref(`connectedPlayers/${playerId}/balance`).set({
    playerId,
    operatorId,
    currency: config.demoPlayerCurrency,
    balance: config.demoSandboxBalance,
    updatedAt: createdAt,
  });

  return { playerId, walletId };
}

async function seedGameConfig() {
  const firestore = getFirestore();
  const createdAt = new Date().toISOString();

  await firestore.collection("gameConfigs").doc("default").set(
    {
      configId: "default",
      environment: "local",
      active: true,
      roundCountdownSeconds: 15,
      settlementDelayMs: 5000,
      publicHistoryLimit: 20,
      presenceTrackingEnabled: true,
      responsiblePlayMessage:
        "Demo environment only. Set limits and play responsibly.",
      createdAt,
      updatedAt: createdAt,
    },
    { merge: true },
  );
}

async function seedPublicRoundState() {
  const database = getDatabase();
  const now = new Date().toISOString();

  await database.ref("activeRound").set({
    roundId: "demo-round-countdown",
    roundCode: "R-DEMO-001",
    status: "countdown",
    countdownStartedAt: now,
    roundStartedAt: null,
    crashAt: null,
    serverSeedHash:
      "3d2f1e5b4f3a2c1d0e9f8a7b6c5d4e3f1234567890abcdef1234567890abcdef",
    nonce: 1,
    publicMultiplierFormula: "multiplier = exp(0.00006 * elapsedMs)",
    createdAt: now,
    updatedAt: now,
  });

  await database.ref("roundPublicHistory/demo-round-history-001").set({
    roundId: "demo-round-history-001",
    roundCode: "R-DEMO-HISTORY-001",
    crashMultiplier: 2.34,
    crashedAt: now,
    serverSeedHash:
      "abcdefabcdefabcdefabcdefabcdefabcdefabcdefabcdefabcdefabcdefabcd",
    nonce: 91,
  });
}

async function main() {
  const config = readConfig();
  configureEmulators(config);

  if (!getApps().length) {
    initializeApp({
      projectId: config.projectId,
      databaseURL: config.databaseURL,
    });
  }

  const adminUid = await upsertDemoAdmin(config);
  await seedOperator(config);
  const { playerId, walletId } = await seedPlayerAndWallet(config);
  await seedGameConfig();
  await seedPublicRoundState();

  console.log("Sandbox/demo seed completed.");
  console.log(`Admin email: ${config.demoAdminEmail}`);
  console.log(`Admin password: ${config.demoAdminPassword}`);
  console.log(`Admin UID: ${adminUid}`);
  console.log(`Operator ID: ${config.demoOperatorId}`);
  console.log(`API key (X-Operator-Id): ${config.demoOperatorId}`);
  console.log(`API secret: ${config.demoApiSecret}`);
  console.log(`Player external ID: ${config.demoPlayerExternalId}`);
  console.log(`Player hashed ID: ${playerId}`);
  console.log(`Sandbox wallet ID: ${walletId}`);
  console.log("Demo game URL: http://localhost:3000/game");
  console.log("Demo verify URL: http://localhost:3000/verify");
  console.log("Demo admin URL: http://localhost:3000/admin/login");
}

main().catch((error) => {
  console.error("Sandbox seed failed.");
  console.error(error);
  process.exitCode = 1;
});
