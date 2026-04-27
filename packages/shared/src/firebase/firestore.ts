export type DocumentStatus =
  | "active"
  | "inactive"
  | "disabled"
  | "archived";

export type AdminRole = "super_admin" | "operator_admin" | "support_analyst";
export type OperatorMode = "sandbox" | "live" | "production_callback";
export type RoundStatus =
  | "countdown"
  | "running"
  | "crashed"
  | "settlement"
  | "settled"
  | "cancelled";
export type BetStatus =
  | "pending_debit"
  | "placed"
  | "cashout_pending"
  | "cashed_out"
  | "lost"
  | "refund_pending"
  | "refunded"
  | "void";
export type TransactionStatus =
  | "pending"
  | "processing"
  | "succeeded"
  | "failed"
  | "reversed";
export type CallbackDirection = "outbound" | "inbound";
export type CallbackType = "debit" | "credit" | "refund" | "balance" | "launch";
export type ApiKeyStatus = "active" | "rotating" | "revoked";
export type LaunchSessionStatus = "created" | "active" | "expired" | "closed";
export type IdempotencyStatus = "in_progress" | "completed" | "expired";
export type WalletAction = "bet_debit" | "cashout_credit" | "refund" | "adjustment";
export type AuditActorType = "admin" | "system" | "operator";
export type FairnessVersion = "crash_v1";

export interface TimestampFields {
  createdAt: string;
  updatedAt: string;
}

export interface AdminDocument extends TimestampFields {
  uid: string;
  email: string;
  role: AdminRole;
  operatorId?: string | null;
  status: DocumentStatus;
  lastLoginAt?: string | null;
}

export interface OperatorDocument extends TimestampFields {
  operatorId: string;
  name: string;
  code: string;
  status: DocumentStatus;
  mode: OperatorMode;
  allowedCurrencies: string[];
  launchBaseUrl: string;
  callbackBaseUrl: string;
  brandName: string;
}

export interface OperatorConfigDocument extends TimestampFields {
  operatorId: string;
  betMin: number;
  betMax: number;
  maxPayoutMultiplier: number;
  maxExposurePerRound: number;
  callbackTimeoutMs: number;
  callbackRetryLimit: number;
  responsiblePlayEnabled: boolean;
  autoCashoutEnabled: boolean;
}

export interface PlayerDocument extends TimestampFields {
  playerId: string;
  operatorId: string;
  externalPlayerId: string;
  currency: string;
  status: DocumentStatus;
  countryCode?: string | null;
  tags?: string[];
  lastSeenAt?: string | null;
}

export interface GameRoundDocument extends TimestampFields {
  roundId: string;
  operatorId: string;
  roundCode: string;
  status: RoundStatus;
  countdownStartedAt: string;
  roundStartedAt: string | null;
  crashedAt: string | null;
  crashMultiplier: number | null;
  plannedCrashMultiplier: number;
  plannedCrashAt?: string | null;
  serverSeedHash: string;
  revealedServerSeed?: string | null;
  hiddenServerSeed?: string | null;
  nonce: number;
  publicMultiplierFormula: string;
  fairnessVersion: FairnessVersion;
  totalBetsAmount: number;
  totalPayoutAmount: number;
  totalBetCount: number;
  totalCashoutCount: number;
}

export interface BetDocument extends TimestampFields {
  betId: string;
  roundId: string;
  operatorId: string;
  playerId: string;
  sessionId: string;
  currency: string;
  stakeAmount: number;
  placedAt: string;
  status: BetStatus;
  autoCashoutMultiplier?: number | null;
  requestedCashoutAt?: string | null;
  settledAt?: string | null;
  authoritativeCashoutMultiplier?: number | null;
  payoutAmount: number;
  debitTransactionId?: string | null;
  creditTransactionId?: string | null;
  idempotencyKey: string;
  roundNonce: number;
}

export interface TransactionDocument extends TimestampFields {
  transactionId: string;
  operatorId: string;
  playerId: string;
  roundId?: string | null;
  betId?: string | null;
  walletAction: WalletAction;
  amount: number;
  currency: string;
  status: TransactionStatus;
  providerReference: string;
  operatorReference?: string | null;
  idempotencyKey: string;
  errorCode?: string | null;
}

export interface WalletCallbackLogDocument extends TimestampFields {
  logId: string;
  operatorId: string;
  transactionId?: string | null;
  callbackType: CallbackType;
  direction: CallbackDirection;
  requestBody: Record<string, unknown>;
  responseBody?: Record<string, unknown> | null;
  httpStatus?: number | null;
  latencyMs?: number | null;
  success: boolean;
}

export interface AuditLogDocument extends TimestampFields {
  logId: string;
  actorType: AuditActorType;
  actorId: string;
  action: string;
  targetCollection: string;
  targetId: string;
  operatorId?: string | null;
  metadata?: Record<string, unknown>;
}

export interface ApiKeyDocument extends TimestampFields {
  keyId: string;
  operatorId: string;
  label: string;
  status: ApiKeyStatus;
  keyPrefix: string;
  apiSecretValue?: string;
  apiSecretDigest?: string;
  apiSecretHash?: string;
  secretHash: string;
  lastUsedAt?: string | null;
  expiresAt?: string | null;
}

export interface GameConfigDocument extends TimestampFields {
  configId: string;
  environment: "local" | "dev" | "staging" | "prod";
  active: boolean;
  roundCountdownSeconds: number;
  settlementDelayMs: number;
  publicHistoryLimit: number;
  presenceTrackingEnabled: boolean;
  responsiblePlayMessage: string;
}

export interface SandboxWalletDocument extends TimestampFields {
  walletId: string;
  operatorId: string;
  playerId: string;
  currency: string;
  balance: number;
  lastTransactionId?: string | null;
}

export interface IdempotencyKeyDocument {
  key: string;
  scope: "bet" | "cashout" | "wallet" | "launch";
  operatorId: string;
  requestHash: string;
  status: IdempotencyStatus;
  responseReference?: string | null;
  expiresAt: string;
  createdAt: string;
}

export interface LaunchSessionDocument extends TimestampFields {
  sessionId: string;
  operatorId: string;
  playerId: string;
  externalPlayerId: string;
  status: LaunchSessionStatus;
  currency: string;
  locale?: string | null;
  launchTokenHash: string;
  ipAddress?: string | null;
  userAgent?: string | null;
  expiresAt: string;
  lastActivityAt?: string | null;
}
