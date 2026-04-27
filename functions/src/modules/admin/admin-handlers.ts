import crypto from "node:crypto";
import { asyncHandler } from "../../core/http";
import { ApiError } from "../../core/errors";
import { adminDatabase, adminFirestore } from "../../core/firebase";
import { auditLogService } from "../audit/audit-log-service";
import { nowIso } from "../../core/time";
import { assertObject, readBoolean, readNumber, readString } from "../../core/validation";

function applyOperatorScope<T extends Record<string, unknown>>(
  docs: T[],
  operatorId: string | null,
) {
  if (!operatorId) {
    return docs;
  }

  return docs.filter((doc) => doc.operatorId === operatorId);
}

function ensureSuperAdmin(req: Express.Request) {
  if (req.adminContext.role !== "super_admin") {
    throw new ApiError(
      403,
      "admin_forbidden",
      "This action requires super admin privileges.",
    );
  }
}

async function getOperatorConfigByOperatorId(operatorId: string) {
  const snapshot = await adminFirestore
    .collection("operatorConfigs")
    .where("operatorId", "==", operatorId)
    .limit(1)
    .get();

  if (snapshot.empty) {
    return null;
  }

  return {
    id: snapshot.docs[0].id,
    ...snapshot.docs[0].data(),
  };
}

function buildCsv(rows: Record<string, unknown>[]) {
  if (rows.length === 0) {
    return "";
  }

  const headers = Array.from(
    rows.reduce((set, row) => {
      Object.keys(row).forEach((key) => set.add(key));
      return set;
    }, new Set<string>()),
  );

  const escapeValue = (value: unknown) => {
    const stringValue =
      typeof value === "string" ? value : JSON.stringify(value ?? "");
    return `"${stringValue.replace(/"/g, '""')}"`;
  };

  const lines = [
    headers.join(","),
    ...rows.map((row) => headers.map((header) => escapeValue(row[header])).join(",")),
  ];

  return lines.join("\n");
}

function sanitizeRoundDocument(round: Record<string, unknown>) {
  const hiddenServerSeed =
    typeof round.hiddenServerSeed === "string" ? round.hiddenServerSeed : null;
  const revealedServerSeed =
    typeof round.revealedServerSeed === "string" ? round.revealedServerSeed : null;

  const sanitized = { ...round };
  delete sanitized.hiddenServerSeed;

  if (hiddenServerSeed && !revealedServerSeed) {
    sanitized.revealedServerSeed = null;
  }

  return sanitized;
}

export const getDashboardOverviewHandler = asyncHandler(async (req, res) => {
  const [
    operatorsSnapshot,
    playersSnapshot,
    betsSnapshot,
    transactionsSnapshot,
    callbackLogsSnapshot,
    activeRoundSnapshot,
  ] = await Promise.all([
    adminFirestore.collection("operators").get(),
    adminFirestore.collection("players").get(),
    adminFirestore.collection("bets").get(),
    adminFirestore.collection("transactions").get(),
    adminFirestore.collection("walletCallbackLogs").get(),
    adminDatabase.ref("activeRound").get(),
  ]);

  const scopedOperators = applyOperatorScope(
    operatorsSnapshot.docs.map((doc) => doc.data() as Record<string, unknown>),
    req.adminContext.operatorId,
  );
  const scopedPlayers = applyOperatorScope(
    playersSnapshot.docs.map((doc) => doc.data() as Record<string, unknown>),
    req.adminContext.operatorId,
  );
  const scopedBets = applyOperatorScope(
    betsSnapshot.docs.map((doc) => doc.data() as Record<string, unknown>),
    req.adminContext.operatorId,
  );
  const scopedTransactions = applyOperatorScope(
    transactionsSnapshot.docs.map((doc) => doc.data() as Record<string, unknown>),
    req.adminContext.operatorId,
  );
  const scopedCallbackLogs = applyOperatorScope(
    callbackLogsSnapshot.docs.map((doc) => doc.data() as Record<string, unknown>),
    req.adminContext.operatorId,
  );

  const totalBetAmount = scopedBets.reduce((sum, bet) => {
    return sum + (typeof bet.stakeAmount === "number" ? bet.stakeAmount : 0);
  }, 0);
  const totalPayoutAmount = scopedBets.reduce((sum, bet) => {
    return sum + (typeof bet.payoutAmount === "number" ? bet.payoutAmount : 0);
  }, 0);

  res.json({
    data: {
      totalOperators: scopedOperators.length,
      activePlayers: scopedPlayers.filter((player) => player.status === "active").length,
      totalBets: totalBetAmount,
      totalPayouts: totalPayoutAmount,
      ggrEstimate: Number((totalBetAmount - totalPayoutAmount).toFixed(2)),
      failedCallbacks: scopedCallbackLogs.filter((log) => log.success === false).length,
      activeRoundStatus: activeRoundSnapshot.exists()
        ? (activeRoundSnapshot.val() as { status?: string }).status ?? null
        : null,
    },
  });
});

export const listOperatorsHandler = asyncHandler(async (req, res) => {
  const snapshot = await adminFirestore.collection("operators").limit(100).get();
  const operators = snapshot.docs.map((doc) => ({
    id: doc.id,
    ...doc.data(),
  }));
  res.json({ data: applyOperatorScope(operators, req.adminContext.operatorId) });
});

export const createOperatorHandler = asyncHandler(async (req, res) => {
  ensureSuperAdmin(req);
  const body = assertObject(req.body);
  const operatorId = readString(body, "operatorId", { minLength: 2, maxLength: 64 }) as string;
  const name = readString(body, "name", { minLength: 2, maxLength: 120 }) as string;
  const code = readString(body, "code", { minLength: 2, maxLength: 32 }) as string;
  const walletMode = readString(body, "walletMode", {
    minLength: 7,
    maxLength: 20,
  }) as string;
  const callbackBaseUrl = readString(body, "webhookUrl", {
    optional: true,
    minLength: 4,
  });
  const brandName = readString(body, "brandName", {
    optional: true,
    minLength: 2,
    maxLength: 120,
  });
  const betMin = readNumber(body, "betMin", { min: 0.01 }) as number;
  const betMax = readNumber(body, "betMax", { min: betMin }) as number;
  const maxWin = readNumber(body, "maxWin", { min: 1 }) as number;
  const allowedIps = Array.isArray(body.allowedIps)
    ? body.allowedIps.filter((value): value is string => typeof value === "string")
    : [];
  const supportedCurrencies = Array.isArray(body.supportedCurrencies)
    ? body.supportedCurrencies.filter((value): value is string => typeof value === "string")
    : [];
  const createdAt = nowIso();

  if (!["sandbox", "production_callback"].includes(walletMode)) {
    throw new ApiError(400, "validation_error", "walletMode must be sandbox or production_callback.");
  }

  await adminFirestore.runTransaction(async (tx) => {
    const operatorRef = adminFirestore.collection("operators").doc(operatorId);
    const configRef = adminFirestore.collection("operatorConfigs").doc(operatorId);
    const existing = await tx.get(operatorRef);
    if (existing.exists) {
      throw new ApiError(409, "operator_exists", "Operator already exists.");
    }

    tx.set(operatorRef, {
      operatorId,
      name,
      code,
      status: "active",
      mode: walletMode,
      allowedCurrencies: supportedCurrencies,
      launchBaseUrl: "",
      callbackBaseUrl: callbackBaseUrl ?? "",
      brandName: brandName ?? name,
      createdAt,
      updatedAt: createdAt,
    });

    tx.set(configRef, {
      operatorId,
      betMin,
      betMax,
      maxPayoutMultiplier: maxWin,
      maxExposurePerRound: maxWin,
      callbackTimeoutMs: 5000,
      callbackRetryLimit: 2,
      responsiblePlayEnabled: true,
      autoCashoutEnabled: true,
      ipWhitelist: allowedIps,
      walletBaseUrl: callbackBaseUrl ?? "",
      walletDebitPath: "/wallet/debit",
      walletCreditPath: "/wallet/credit",
      walletRollbackPath: "/wallet/rollback",
      walletBalancePath: "/wallet/balance",
      supportedCurrencies,
      createdAt,
      updatedAt: createdAt,
    });
  });

  await auditLogService.write({
    actorType: "admin",
    actorId: req.adminContext.uid,
    action: "admin.operator_created",
    targetCollection: "operators",
    targetId: operatorId,
    operatorId,
    metadata: {
      walletMode,
    },
  });

  res.status(201).json({
    data: {
      operatorId,
    },
  });
});

export const updateOperatorHandler = asyncHandler(async (req, res) => {
  ensureSuperAdmin(req);
  const operatorId = String(req.params.operatorId);
  const body = assertObject(req.body);
  const operatorRef = adminFirestore.collection("operators").doc(operatorId);
  const config = await getOperatorConfigByOperatorId(operatorId);
  if (!config) {
    throw new ApiError(404, "operator_config_not_found", "Operator config not found.");
  }

  const updateTimestamp = nowIso();
  const operatorUpdate: Record<string, unknown> = {
    updatedAt: updateTimestamp,
  };
  const configUpdate: Record<string, unknown> = {
    updatedAt: updateTimestamp,
  };

  if (typeof body.name === "string") {
    operatorUpdate.name = body.name;
  }
  if (typeof body.code === "string") {
    operatorUpdate.code = body.code;
  }
  if (typeof body.brandName === "string") {
    operatorUpdate.brandName = body.brandName;
  }
  if (typeof body.webhookUrl === "string") {
    operatorUpdate.callbackBaseUrl = body.webhookUrl;
    configUpdate.walletBaseUrl = body.webhookUrl;
  }
  if (typeof body.walletMode === "string") {
    if (!["sandbox", "production_callback"].includes(body.walletMode)) {
      throw new ApiError(400, "validation_error", "walletMode must be sandbox or production_callback.");
    }
    operatorUpdate.mode = body.walletMode;
  }
  if (typeof body.enabled === "boolean") {
    operatorUpdate.status = body.enabled ? "active" : "disabled";
  }
  if (typeof body.betMin === "number") {
    configUpdate.betMin = body.betMin;
  }
  if (typeof body.betMax === "number") {
    configUpdate.betMax = body.betMax;
  }
  if (typeof body.maxWin === "number") {
    configUpdate.maxPayoutMultiplier = body.maxWin;
    configUpdate.maxExposurePerRound = body.maxWin;
  }
  if (Array.isArray(body.allowedIps)) {
    configUpdate.ipWhitelist = body.allowedIps.filter((value): value is string => typeof value === "string");
  }
  if (Array.isArray(body.supportedCurrencies)) {
    const currencies = body.supportedCurrencies.filter((value): value is string => typeof value === "string");
    operatorUpdate.allowedCurrencies = currencies;
    configUpdate.supportedCurrencies = currencies;
  }

  await Promise.all([
    operatorRef.set(operatorUpdate, { merge: true }),
    adminFirestore.collection("operatorConfigs").doc(config.id).set(configUpdate, {
      merge: true,
    }),
  ]);

  await auditLogService.write({
    actorType: "admin",
    actorId: req.adminContext.uid,
    action: "admin.operator_updated",
    targetCollection: "operators",
    targetId: operatorId,
    operatorId,
    metadata: {
      fields: Object.keys(body),
    },
  });

  res.json({
    data: {
      operatorId,
      updated: true,
    },
  });
});

export const listApiKeysHandler = asyncHandler(async (req, res) => {
  const snapshot = await adminFirestore.collection("apiKeys").limit(100).get();
  const keys = snapshot.docs.map((doc) => {
    const data = doc.data();
    return {
      id: doc.id,
      operatorId: data.operatorId,
      label: data.label,
      status: data.status,
      createdAt: data.createdAt,
      updatedAt: data.updatedAt,
      lastUsedAt: data.lastUsedAt ?? null,
    };
  });

  res.json({ data: applyOperatorScope(keys, req.adminContext.operatorId) });
});

export const createApiKeyHandler = asyncHandler(async (req, res) => {
  ensureSuperAdmin(req);
  const operatorId = String(req.params.operatorId);
  const body = assertObject(req.body);
  const label = readString(body, "label", { optional: true, minLength: 2, maxLength: 60 });
  const createdAt = nowIso();
  const apiSecret = crypto.randomBytes(32).toString("hex");
  const keyId = crypto.randomUUID();

  await adminFirestore.collection("apiKeys").doc(keyId).set({
    keyId,
    operatorId,
    label: label ?? "Primary key",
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

  await auditLogService.write({
    actorType: "admin",
    actorId: req.adminContext.uid,
    action: "admin.api_key_created",
    targetCollection: "apiKeys",
    targetId: keyId,
    operatorId,
  });

  res.status(201).json({
    data: {
      keyId,
      apiKey: operatorId,
      apiSecret,
    },
  });
});

export const rotateApiSecretHandler = asyncHandler(async (req, res) => {
  ensureSuperAdmin(req);
  const keyId = String(req.params.keyId);
  const apiSecret = crypto.randomBytes(32).toString("hex");
  const updatedAt = nowIso();

  await adminFirestore.collection("apiKeys").doc(keyId).set(
    {
      status: "active",
      apiSecretValue: apiSecret,
      apiSecretDigest: crypto.createHash("sha256").update(apiSecret).digest("hex"),
      apiSecretHash: crypto.createHash("sha256").update(apiSecret).digest("hex"),
      secretHash: crypto.createHash("sha256").update(apiSecret).digest("hex"),
      updatedAt,
    },
    { merge: true },
  );

  await auditLogService.write({
    actorType: "admin",
    actorId: req.adminContext.uid,
    action: "admin.api_secret_rotated",
    targetCollection: "apiKeys",
    targetId: keyId,
  });

  res.json({
    data: {
      keyId,
      apiSecret,
    },
  });
});

export const getGameConfigurationHandler = asyncHandler(async (_req, res) => {
  const snapshot = await adminFirestore.collection("gameConfigs").limit(20).get();
  res.json({
    data: snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    })),
  });
});

export const updateGameConfigurationHandler = asyncHandler(async (req, res) => {
  ensureSuperAdmin(req);
  const body = assertObject(req.body);
  const configId = readString(body, "configId", { minLength: 1 }) as string;
  const updateTimestamp = nowIso();
  const nextValues: Record<string, unknown> = {
    updatedAt: updateTimestamp,
  };

  const roundCountdownSeconds = readNumber(body, "roundCountdownSeconds", {
    optional: true,
    min: 1,
  });
  const settlementDelayMs = readNumber(body, "settlementDelayMs", {
    optional: true,
    min: 0,
  });
  const publicHistoryLimit = readNumber(body, "publicHistoryLimit", {
    optional: true,
    min: 1,
  });
  const presenceTrackingEnabled = readBoolean(body, "presenceTrackingEnabled", {
    optional: true,
  });
  const responsiblePlayMessage = readString(body, "responsiblePlayMessage", {
    optional: true,
    minLength: 2,
  });

  if (roundCountdownSeconds !== undefined) {
    nextValues.roundCountdownSeconds = roundCountdownSeconds;
  }
  if (settlementDelayMs !== undefined) {
    nextValues.settlementDelayMs = settlementDelayMs;
  }
  if (publicHistoryLimit !== undefined) {
    nextValues.publicHistoryLimit = publicHistoryLimit;
  }
  if (presenceTrackingEnabled !== undefined) {
    nextValues.presenceTrackingEnabled = presenceTrackingEnabled;
  }
  if (responsiblePlayMessage !== undefined) {
    nextValues.responsiblePlayMessage = responsiblePlayMessage;
  }

  await adminFirestore.collection("gameConfigs").doc(configId).set(
    nextValues,
    { merge: true },
  );

  await auditLogService.write({
    actorType: "admin",
    actorId: req.adminContext.uid,
    action: "admin.game_config_updated",
    targetCollection: "gameConfigs",
    targetId: configId,
  });

  res.json({
    data: {
      configId,
      updated: true,
    },
  });
});

export const getActiveRoundHandler = asyncHandler(async (_req, res) => {
  const snapshot = await adminDatabase.ref("activeRound").get();
  res.json({
    data: snapshot.exists() ? snapshot.val() : null,
  });
});

export const listRoundsHandler = asyncHandler(async (req, res) => {
  const snapshot = await adminFirestore
    .collection("gameRounds")
    .orderBy("createdAt", "desc")
    .limit(100)
    .get();
  const rounds = snapshot.docs.map((doc) =>
    sanitizeRoundDocument({
      id: doc.id,
      ...doc.data(),
    }),
  );
  res.json({ data: applyOperatorScope(rounds, req.adminContext.operatorId) });
});

export const listBetsHandler = asyncHandler(async (req, res) => {
  const snapshot = await adminFirestore
    .collection("bets")
    .orderBy("placedAt", "desc")
    .limit(200)
    .get();
  const bets = snapshot.docs.map((doc) => ({
    id: doc.id,
    ...doc.data(),
  }));
  res.json({ data: applyOperatorScope(bets, req.adminContext.operatorId) });
});

export const listTransactionsHandler = asyncHandler(async (req, res) => {
  const snapshot = await adminFirestore
    .collection("transactions")
    .orderBy("createdAt", "desc")
    .limit(200)
    .get();
  const transactions = snapshot.docs.map((doc) => ({
    id: doc.id,
    ...doc.data(),
  }));
  res.json({ data: applyOperatorScope(transactions, req.adminContext.operatorId) });
});

export const listWalletCallbackLogsHandler = asyncHandler(async (req, res) => {
  const snapshot = await adminFirestore
    .collection("walletCallbackLogs")
    .orderBy("createdAt", "desc")
    .limit(200)
    .get();
  const logs = snapshot.docs.map((doc) => ({
    id: doc.id,
    ...doc.data(),
  }));
  res.json({ data: applyOperatorScope(logs, req.adminContext.operatorId) });
});

export const listAuditLogsHandler = asyncHandler(async (req, res) => {
  const snapshot = await adminFirestore
    .collection("auditLogs")
    .orderBy("createdAt", "desc")
    .limit(200)
    .get();
  const logs = snapshot.docs.map((doc) => ({
    id: doc.id,
    ...doc.data(),
  }));
  res.json({ data: applyOperatorScope(logs, req.adminContext.operatorId) });
});

export const exportReportsHandler = asyncHandler(async (req, res) => {
  const format = String(req.query.format ?? "json");
  const scope = String(req.query.scope ?? "transactions");

  const collectionMap: Record<string, string> = {
    rounds: "gameRounds",
    bets: "bets",
    transactions: "transactions",
    callbacks: "walletCallbackLogs",
    audits: "auditLogs",
  };

  const collectionName = collectionMap[scope];
  if (!collectionName) {
    throw new ApiError(400, "invalid_scope", "Invalid export scope.");
  }

  const snapshot = await adminFirestore
    .collection(collectionName)
    .orderBy("createdAt", "desc")
    .limit(500)
    .get();

  const rows = applyOperatorScope(
    snapshot.docs.map((doc) => {
      const row = {
        id: doc.id,
        ...doc.data(),
      };

      return collectionName === "gameRounds"
        ? sanitizeRoundDocument(row)
        : row;
    }),
    req.adminContext.operatorId,
  );

  if (format === "csv") {
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.send(buildCsv(rows));
    return;
  }

  res.json({
    data: rows,
  });
});
