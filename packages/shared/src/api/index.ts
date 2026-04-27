export type LaunchSessionRequest = {
  player_id: string;
  currency: string;
  language?: string;
  return_url?: string;
};

export type LaunchSessionResponse = {
  sessionId: string;
  playerId: string;
  launchToken: string;
  expiresAt: string;
  gameUrl: string;
};

export type BalanceResponse = {
  playerId: string;
  balance: number;
  currency: string;
};

export type PlaceBetRequest = {
  amount: number;
  autoCashoutMultiplier?: number;
  idempotencyKey: string;
};

export type CashoutRequest = {
  betId: string;
  idempotencyKey: string;
};

export type FairnessVerificationResponse = {
  roundId: string;
  serverSeedHash: string;
  revealedServerSeed: string;
  nonce: number;
  crashMultiplier: number;
  verification: {
    hashMatches: boolean;
    multiplierMatches: boolean;
    recomputedHash: string;
    recomputedCrashMultiplier: number;
  };
  publicMultiplierFormula: string;
  fairnessVersion: string;
};

export type ValidateLaunchSessionRequest = {
  launchToken: string;
};

export type ValidateLaunchSessionResponse = {
  sessionId: string;
  operatorId: string;
  playerId: string;
  currency: string;
  locale: string | null;
  expiresAt: string;
  returnUrl: string | null;
};
