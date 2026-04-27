export type ActiveRoundStatus =
  | "countdown"
  | "running"
  | "crashed"
  | "settlement";

export interface ActiveRoundRealtime {
  roundId: string;
  roundCode: string;
  status: ActiveRoundStatus;
  countdownStartedAt: string;
  roundStartedAt: string | null;
  crashAt: string | null;
  serverSeedHash: string;
  nonce: number;
  publicMultiplierFormula: string;
  createdAt: string;
  updatedAt: string;
}

export interface RoundPublicHistoryEntry {
  roundId: string;
  roundCode: string;
  crashMultiplier: number;
  crashedAt: string;
  serverSeedHash: string;
  nonce: number;
}

export interface ConnectedPlayerPresence {
  presenceId: string;
  operatorId: string;
  playerId: string;
  sessionId: string;
  connectedAt: string;
  lastSeenAt: string;
  userAgent?: string;
  region?: string;
}

