export type RoundEngineLockDocument = {
  lockOwner: string;
  expiresAt: string;
  updatedAt: string;
};

export function claimRoundEngineLockState(
  currentLock: RoundEngineLockDocument | null,
  nowMs: number,
  requestedOwner: string,
  ttlMs: number,
) {
  if (currentLock) {
    const expiresAtMs = new Date(currentLock.expiresAt).getTime();
    if (Number.isFinite(expiresAtMs) && expiresAtMs > nowMs) {
      if (currentLock.lockOwner === requestedOwner) {
        const updatedAt = new Date(nowMs).toISOString();
        return {
          acquired: true as const,
          lock: {
            lockOwner: requestedOwner,
            expiresAt: new Date(nowMs + ttlMs).toISOString(),
            updatedAt,
          },
        };
      }

      return {
        acquired: false as const,
        lock: currentLock,
      };
    }
  }

  const updatedAt = new Date(nowMs).toISOString();
  return {
    acquired: true as const,
    lock: {
      lockOwner: requestedOwner,
      expiresAt: new Date(nowMs + ttlMs).toISOString(),
      updatedAt,
    },
  };
}

